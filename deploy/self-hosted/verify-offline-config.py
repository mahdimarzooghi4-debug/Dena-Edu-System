"""Read-only acceptance checks for Dena's initial offline Stage configuration."""
import json
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import unquote, urlsplit

HERE = Path(__file__).resolve().parent
REVISION = re.compile(r"[0-9a-f]{40}")
DNS = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?", re.I)
FLAGS = """
DENA_SMS_ENABLED DENA_MEDIA_ENABLED DENA_INGEST_ENABLED
DENA_MEDIA_PROCESSOR_ENABLED DENA_MEDIA_ATTESTATION_ENABLED
DENA_MEDIA_CLEANUP_ENABLED DENA_SUPPORT_ATTACHMENTS_ENABLED
DENA_SUPPORT_ATTACHMENT_SCANNER_ENABLED DENA_LIVEKIT_ENABLED
DENA_LIVEKIT_ROOM_CONTROL_ENABLED DENA_MULTIPART_PLANNING_ENABLED
DENA_LOCAL_QWEN_ENABLED
""".split()


class Rejected(ValueError):
    """Fixed diagnostic only; values from Compose are never included."""


def need(condition, diagnostic):
    if not condition:
        raise Rejected(diagnostic)


def check(config, revision, domain):
    services = config["services"]
    db, web, migrate, caddy = (services[name] for name in ("db", "web", "migrate", "caddy"))
    for name, service in (("postgres", db), ("web", web), ("migrate", migrate), ("caddy", caddy)):
        need(service.get("image") == f"dena-offline-{name}:{revision}", "IMAGE_REVISION")
        need(service.get("pull_policy") == "never" and service.get("platform") == "linux/amd64", "IMAGE_POLICY")
    need(config["networks"]["backend"].get("internal") is True
         and not any(s.get("ports") for s in (db, web, migrate)), "PRIVATE_PORTS")

    need(caddy["environment"].get("DENA_DOMAIN") == domain, "EDGE_DOMAIN")
    db_env = db["environment"]
    password = db_env.get("POSTGRES_PASSWORD", "")
    need(isinstance(password, str) and len(password) >= 32
         and not password.lower().startswith("replace-with-"), "DB_PASSWORD")
    for service in (web, migrate):
        env = service["environment"]
        need(env.get("BETTER_AUTH_URL") == f"https://{domain}", "AUTH_ORIGIN")
        key = env.get("BETTER_AUTH_SECRET", "")
        need(isinstance(key, str) and len(key) >= 32 and key != password
             and not key.lower().startswith("replace-with-"), "AUTH_SECRET")
        try:
            url = urlsplit(env["DATABASE_URL"])
            connection = (url.scheme, url.hostname, url.port, url.query, url.fragment)
            same_login = (unquote(url.username or ""), unquote(url.password or ""), unquote(url.path))
        except (KeyError, TypeError, ValueError):
            raise Rejected("DB_CONNECTION") from None
        need(connection == ("postgresql", "db", 5432, "sslmode=verify-full", "")
             and same_login == (db_env["POSTGRES_USER"], password, "/" + db_env["POSTGRES_DB"]), "DB_CONNECTION")
        ca = "/run/secrets/postgres-ca.crt"
        need(env.get("DATABASE_SSL_CA") == ca and any(
            mount.get("target") == ca and mount.get("read_only") is True
            for mount in service.get("volumes", [])
        ), "DB_CA")
        need(all(env.get(flag) == "0" for flag in FLAGS), "BASELINE_FLAGS_OFF")


def main(argv):
    if (len(argv) != 2 or not REVISION.fullmatch(argv[0])
            or len(argv[1]) > 253 or not DNS.fullmatch(argv[1])):
        print("Usage: verify-offline-config.py VERIFIED_COMMIT STAGE_HOSTNAME", file=sys.stderr)
        return 2
    try:
        # Docker Compose resolves interpolation and env_file using the actual
        # invocation environment. Consume the rendered secrets in memory only.
        command = ["docker", "compose", "--env-file", str(HERE / ".env"), "-f",
                   str(HERE / "compose.yaml"), "-f", str(HERE / "compose.offline.yaml"),
                   "--profile", "ops", "config", "--format", "json"]
        result = subprocess.run(command, cwd=HERE.parent.parent, capture_output=True, timeout=30, check=False)
        need(result.returncode == 0, "COMPOSE_CONFIG")
        check(json.loads(result.stdout), *argv)
    except Rejected as exc:
        print(f"Offline configuration rejected: {exc}", file=sys.stderr)
        return 1
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError):
        print("Offline configuration rejected: COMPOSE_CONFIG", file=sys.stderr)
        return 1
    print("Offline Stage configuration verified locally. No services started.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
