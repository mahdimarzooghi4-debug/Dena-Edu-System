/** Disposable synthetic database only. Do not treat roster provisioning or this
 * notice acknowledgment as lawful authority to disclose real student grades. */
export function organizationGradePilotEnabled(env = process.env) {
  if (env.DENA_DB_INTEGRATION !== "1" || env.DENA_ORG_GRADE_REPORT_FIXTURE !== "1") return false;
  try {
    const db = new URL(env.DATABASE_URL ?? "");
    return db.protocol === "postgresql:" && db.hostname === "127.0.0.1" &&
      db.pathname === "/dena_integration" && db.username === "dena_app_ci";
  } catch {
    return false;
  }
}
