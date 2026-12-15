#!/usr/bin/env bash
# Pull-request-only proof. Never serves a public port, sends SMS, or publishes an APK.
set -euo pipefail
umask 077
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_EVENT_NAME:-}" == pull_request && "${DENA_ANDROID_OFFLINE_FIXTURE:-}" == 1 ]]
[[ "$(git rev-parse HEAD)" == "$GITHUB_SHA" && "$GITHUB_SHA" =~ ^[0-9a-f]{40}$ ]]
repo="$(pwd)"
install="$RUNNER_TEMP/dena-webview-install"
dir="$install/deploy/self-hosted"
fixture="$(mktemp -d "$RUNNER_TEMP/dena-webview-fixture.XXXXXX")"
debug="$repo/android-student/app/src/debug"
test ! -e "$debug"
test -f "$dir/compose.offline.yaml"
domain=student.example.test
port=9222
proxy_pid=
original_proxy=
proxy_changed=false
compose_started=false
compose=(docker compose --project-name dena-android-offline-ci --env-file "$dir/.env" -f "$dir/compose.yaml" -f "$dir/compose.offline.yaml" -f "$fixture/no-ports.yaml")
cleanup() {
  if "$proxy_changed"; then
    case "$original_proxy" in
      null|"") adb shell settings put global http_proxy :0 >/dev/null 2>&1 || true ;;
      *) adb shell settings put global http_proxy "$original_proxy" >/dev/null 2>&1 || true ;;
    esac
    adb shell pm uninstall ir.dena.student.debug >/dev/null 2>&1 || true
    adb forward --remove "tcp:$port" >/dev/null 2>&1 || true
  fi
  test -z "$proxy_pid" || kill "$proxy_pid" 2>/dev/null || true
  if "$compose_started"; then "${compose[@]}" down -v --remove-orphans || true; fi
  rm -rf "$fixture" "$debug" "$install" "$repo/android-student/app/build/outputs/apk/debug"
}
trap cleanup EXIT

mkdir -p "$dir/secrets/edge" "$debug/res/xml" "$debug/res/raw"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=Dena offline Android CI CA' \
  -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' \
  -addext 'keyUsage=critical,keyCertSign,cRLSign' \
  -keyout "$fixture/ca.key" -out "$debug/res/raw/ci_ca.pem" 2>/dev/null
openssl req -new -newkey rsa:2048 -nodes -subj "/CN=$domain" \
  -keyout "$dir/secrets/edge/privkey.pem" -out "$fixture/edge.csr" 2>/dev/null
openssl x509 -req -in "$fixture/edge.csr" -CA "$debug/res/raw/ci_ca.pem" -CAkey "$fixture/ca.key" \
  -CAserial "$fixture/ca.srl" -CAcreateserial -days 1 -extfile <(printf '%s\n' 'basicConstraints=critical,CA:FALSE' 'extendedKeyUsage=serverAuth' "subjectAltName=DNS:$domain") \
  -out "$dir/secrets/edge/fullchain.pem" 2>/dev/null
chmod 644 "$dir/secrets/edge/fullchain.pem"
chmod 600 "$dir/secrets/edge/privkey.pem"
cat > "$debug/AndroidManifest.xml" <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:networkSecurityConfig="@xml/ci_trust" />
</manifest>
XML
cat > "$debug/res/xml/ci_trust.xml" <<'XML'
<network-security-config>
  <debug-overrides><trust-anchors><certificates src="@raw/ci_ca" /></trust-anchors></debug-overrides>
</network-security-config>
XML
# Build dependencies may be fetched before app startup; the installed APK and
# application runtime below use only the fixed local test edge.
gradle -p android-student --no-daemon "-PdenaStudentUrl=https://$domain/student" assembleDebug

cd "$install"
bash "$dir/generate-postgres-tls.sh"
sudo chown 999:999 "$dir/secrets/postgres/server.key"
chmod 644 "$dir/secrets/postgres/ca.crt" "$dir/secrets/postgres/server.crt"
db_password="$(openssl rand -hex 32)"
auth_secret="$(openssl rand -hex 32)"
fixture_token="$(openssl rand -hex 32)"
printf '::add-mask::%s\n' "$db_password" "$auth_secret" "$fixture_token"
sed -e "s|^DENA_DOMAIN=.*|DENA_DOMAIN=$domain|" \
  -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$db_password|" "$dir/.env.example" > "$dir/.env"
printf '\nDENA_OFFLINE_REVISION=%s\n' "$GITHUB_SHA" >> "$dir/.env"
sed -e "s|^BETTER_AUTH_URL=.*|BETTER_AUTH_URL=https://$domain|" \
  -e "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=$auth_secret|" \
  -e "s|URL_ENCODED_PASSWORD|$db_password|" "$dir/app.env.example" > "$dir/app.env"
bash "$dir/verify-edge-tls.sh" "$domain" "$debug/res/raw/ci_ca.pem"
python3 "$dir/verify-offline-config.py" "$GITHUB_SHA" "$domain"
cat > "$fixture/no-ports.yaml" <<'YAML'
services:
  caddy:
    ports: !reset []
networks:
  edge:
    internal: true
YAML
"${compose[@]}" --profile ops config --format json | python3 -c '
import json, sys
c = json.load(sys.stdin)
assert all(n.get("internal") is True for n in c["networks"].values())
assert all(not s.get("ports") for s in c["services"].values())
for service in ("db", "migrate", "web", "caddy"):
    assert c["services"][service]["pull_policy"] == "never"
'
compose_started=true
"${compose[@]}" up -d --wait --wait-timeout 90 --no-build --pull never db
"${compose[@]}" run --rm -T --pull never migrate
"${compose[@]}" exec -T db psql -U dena_app -d dena -X -v ON_ERROR_STOP=1 -v "fixture_token=$fixture_token" <<'SQL'
INSERT INTO "user" (id, name, email, "phoneNumber", "phoneNumberVerified")
  VALUES ('11111111-1111-4111-8111-111111111111', 'Dena synthetic CI student', 'offline.android@example.invalid', '+989000000001', true);
INSERT INTO dena_memberships (user_id, role, status)
  VALUES ('11111111-1111-4111-8111-111111111111', 'student', 'active');
INSERT INTO "session" (token, "expiresAt", "userId")
  VALUES (:'fixture_token', NOW() + INTERVAL '15 minutes', '11111111-1111-4111-8111-111111111111');
SQL
"${compose[@]}" up -d --wait --wait-timeout 120 --no-build --pull never web caddy
caddy="$("${compose[@]}" ps -q caddy)"
test -n "$caddy"
edge="$(docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$caddy")"
python3 "$repo/android-student/scripts/tunnel-offline-edge.py" "$edge" &
proxy_pid=$!
origin="https://$domain"
probe=(curl --noproxy "" --proxy http://127.0.0.1:18888 --cacert "$debug/res/raw/ci_ca.pem" --silent --show-error --max-time 8)
for retry in {1..20}; do
  if "${probe[@]}" --fail "$origin/api/health/ready" > "$fixture/probe.json"; then break; fi
  sleep 1
done
python3 -c 'import json,sys; assert json.load(sys.stdin)["status"] == "ready"' < "$fixture/probe.json"
denial="$("${probe[@]}" -w '%{http_connect}' -o /dev/null https://outside.example.test/ 2>/dev/null || true)"
test "$denial" = 403
if curl --noproxy "" --proxy http://127.0.0.1:18888 --fail --silent --max-time 8 "$origin/api/health/ready" >/dev/null; then
  echo 'Unexpectedly trusted the disposable CA without the explicit test certificate' >&2
  exit 1
fi

cd "$repo"
original_proxy="$(adb shell settings get global http_proxy | tr -d '\r')"
adb shell settings put global http_proxy 10.0.2.2:18888
proxy_changed=true
timeout 180 adb install --no-streaming -r android-student/app/build/outputs/apk/debug/app-debug.apk
package=ir.dena.student.debug
adb shell pm clear "$package" >/dev/null
adb shell am start -S -W -n "$package/ir.dena.student.MainActivity"
for attempt in {1..30}; do
  device_pid="$(adb shell pidof "$package" | tr -d '\r' || true)"
  if [[ "$device_pid" =~ ^[0-9]+$ ]]; then
    adb forward "tcp:$port" "localabstract:webview_devtools_remote_$device_pid" >/dev/null
    if curl --max-time 2 --silent --fail "http://127.0.0.1:$port/json/list" >/dev/null 2>&1; then
      DENA_FIXTURE_SESSION_TOKEN="$fixture_token" DENA_FIXTURE_AUTH_SECRET="$auth_secret" \
        node android-student/scripts/assert-offline-webview.mjs
      exit
    fi
  fi
  sleep 2
done
echo 'Android WebView debugger never became ready' >&2
exit 1
