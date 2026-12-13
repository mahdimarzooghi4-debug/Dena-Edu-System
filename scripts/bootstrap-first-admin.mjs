import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import postgres from "postgres";

const confirmation = "CREATE_FIRST_DENA_ADMIN";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const approvalPattern = /^[A-Za-z0-9._:/-]{8,120}$/;

function required(env, name) {
  const value = env[name]?.trim();
  if (!value) throw new Error("configuration_missing");
  return value;
}

export function readConfig(env = process.env, readTextFile = readFileSync) {
  const databaseUrl = required(env, "DATABASE_URL");
  const parsedUrl = new URL(databaseUrl);
  if (parsedUrl.searchParams.get("sslmode") !== "verify-full") {
    throw new Error("tls_verification_required");
  }
  const caPath = required(env, "DATABASE_SSL_CA");
  const ca = readTextFile(caPath, "utf8");
  if (!ca.trim()) throw new Error("ca_certificate_missing");

  if (required(env, "DENA_ADMIN_BOOTSTRAP_CONFIRM") !== confirmation) {
    throw new Error("explicit_confirmation_required");
  }
  const operatorId = required(env, "DENA_ADMIN_OPERATOR_ID");
  const targetUserId = required(env, "DENA_ADMIN_TARGET_USER_ID");
  const approvalReference = required(env, "DENA_ADMIN_APPROVAL_REFERENCE");
  if (!uuidPattern.test(operatorId) || !uuidPattern.test(targetUserId) ||
      operatorId === targetUserId) {
    throw new Error("invalid_operator_or_target");
  }
  if (!approvalPattern.test(approvalReference)) {
    throw new Error("invalid_approval_reference");
  }
  return { databaseUrl, ca, operatorId, targetUserId, approvalReference };
}

export async function bootstrapFirstAdmin(config, postgresClient = postgres) {
  const sql = postgresClient(config.databaseUrl, {
    max: 1,
    prepare: false,
    ssl: { ca: config.ca, rejectUnauthorized: true },
  });

  try {
    await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(2048210601, 5)`;

      const priorAdmins = await tx`
        select id
        from dena_memberships
        where role = 'admin'
        limit 1
      `;
      const priorBootstrapEvents = await tx`
        select id
        from dena_audit_logs
        where action = 'admin.bootstrap.created'
          and entity_type = 'SYSTEM'
        limit 1
      `;
      if (priorAdmins.length > 0 || priorBootstrapEvents.length > 0) {
        throw new Error("admin_already_bootstrapped");
      }

      const eligibleUsers = await tx`
        select u.id
        from "user" as u
        join dena_memberships as m on m.user_id = u.id
        where u.id = any(${tx.array([config.operatorId, config.targetUserId])}::uuid[])
          and u."phoneNumberVerified" = true
          and m.role = 'student'
          and m.status = 'active'
        group by u.id
      `;
      if (eligibleUsers.length !== 2) throw new Error("operator_or_target_not_eligible");

      const [membership] = await tx`
        insert into dena_memberships (
          user_id, role, status, can_handle_technical_support
        ) values (
          ${config.targetUserId}::uuid, 'admin', 'active', false
        )
        returning id
      `;

      await tx`
        insert into dena_audit_logs (
          actor_id, actor_role, action, entity_type, entity_id
        ) values (
          ${config.operatorId}::uuid,
          'student',
          'admin.bootstrap.created',
          'SYSTEM',
          ${membership.id}::uuid
        )
      `;
    });
  } finally {
    await sql.end({ timeout: 5 });
  }

  return { approvalReference: config.approvalReference };
}

async function main() {
  const config = readConfig();
  const result = await bootstrapFirstAdmin(config);
  process.stdout.write(`First admin bootstrap completed. Approved change reference: ${result.approvalReference}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    // Keep credentials, connection strings, SQL, and host details out of logs,
    // while making the failure actionable for operators.
    const rawReason = error && typeof error === "object" && "code" in error
      ? String(error.code)
      : error instanceof Error ? error.message : "unknown_error";
    const reason = /^[A-Za-z0-9_]{1,48}$/.test(rawReason)
      ? rawReason
      : "operation_failed";
    process.stderr.write(`First admin bootstrap failed (${reason}); no database details were written to the log. Check configuration and eligibility, then review the restricted operations record.\n`);
    process.exitCode = 1;
  });
}
