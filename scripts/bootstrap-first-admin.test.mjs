import assert from "node:assert/strict";
import test from "node:test";
import { bootstrapFirstAdmin, readConfig } from "./bootstrap-first-admin.mjs";

const OPERATOR = "11111111-1111-4111-8111-111111111111";
const TARGET = "22222222-2222-4222-8222-222222222222";
const MEMBERSHIP = "33333333-3333-4333-8333-333333333333";
const APPROVAL = "CHG-2026-287";

function validEnvironment(overrides = {}) {
  return {
    DATABASE_URL: "postgresql://dena@db.example/dena?sslmode=verify-full",
    DATABASE_SSL_CA: "/run/secrets/dena-db-ca.pem",
    DENA_ADMIN_BOOTSTRAP_CONFIRM: "CREATE_FIRST_DENA_ADMIN",
    DENA_ADMIN_OPERATOR_ID: OPERATOR,
    DENA_ADMIN_TARGET_USER_ID: TARGET,
    DENA_ADMIN_APPROVAL_REFERENCE: APPROVAL,
    ...overrides,
  };
}

function validConfig() {
  return readConfig(validEnvironment(), () => "synthetic CA certificate");
}

function fakePostgres({ admins = [], auditEvents = [], eligible = [OPERATOR, TARGET] } = {}) {
  const calls = [];
  const writes = [];
  let ended = false;
  let connection;
  const tx = async (strings, ...values) => {
    const query = strings.join(" ").replace(/\s+/g, " ").trim();
    calls.push({ query, values });
    if (query.includes("pg_advisory_xact_lock")) return [];
    if (query.includes("from dena_memberships")) return admins;
    if (query.includes("from dena_audit_logs")) return auditEvents;
    if (query.includes('from "user" as u')) return eligible.map(id => ({ id }));
    if (query.includes("insert into dena_memberships")) {
      writes.push("membership");
      return [{ id: MEMBERSHIP }];
    }
    if (query.includes("insert into dena_audit_logs")) {
      writes.push("audit");
      return [];
    }
    throw new Error("unexpected_test_query");
  };
  tx.array = value => value;
  const sql = {
    begin: callback => callback(tx),
    end: async () => { ended = true; },
  };
  return {
    calls,
    writes,
    get ended() { return ended; },
    get connection() { return connection; },
    client(databaseUrl, options) {
      connection = { databaseUrl, options };
      return sql;
    },
  };
}

test("configuration fails closed for missing input, weak TLS, CA, and confirmation", () => {
  assert.throws(() => readConfig({}), /configuration_missing/);
  assert.throws(() => readConfig(validEnvironment({
    DATABASE_URL: "postgresql://dena@db.example/dena?sslmode=require",
  }), () => "synthetic CA certificate"), /tls_verification_required/);
  assert.throws(() => readConfig(validEnvironment(), () => "  "), /ca_certificate_missing/);
  assert.throws(() => readConfig(validEnvironment({
    DENA_ADMIN_BOOTSTRAP_CONFIRM: "yes",
  }), () => "synthetic CA certificate"), /explicit_confirmation_required/);
});

test("configuration rejects identical accounts, malformed UUIDs, and invalid approval references", () => {
  assert.throws(() => readConfig(validEnvironment({
    DENA_ADMIN_TARGET_USER_ID: OPERATOR,
  }), () => "synthetic CA certificate"), /invalid_operator_or_target/);
  assert.throws(() => readConfig(validEnvironment({
    DENA_ADMIN_OPERATOR_ID: "not-a-uuid",
  }), () => "synthetic CA certificate"), /invalid_operator_or_target/);
  assert.throws(() => readConfig(validEnvironment({
    DENA_ADMIN_APPROVAL_REFERENCE: "contains spaces",
  }), () => "synthetic CA certificate"), /invalid_approval_reference/);
});

test("bootstrap refuses any existing admin membership before writes", async () => {
  const fake = fakePostgres({ admins: [{ id: MEMBERSHIP }] });
  await assert.rejects(bootstrapFirstAdmin(validConfig(), fake.client), /admin_already_bootstrapped/);
  assert.deepEqual(fake.writes, []);
  assert.ok(fake.calls.some(call => call.query.includes("pg_advisory_xact_lock")));
  assert.equal(fake.ended, true);
});

test("bootstrap refuses an earlier bootstrap audit event before writes", async () => {
  const fake = fakePostgres({ auditEvents: [{ id: MEMBERSHIP }] });
  await assert.rejects(bootstrapFirstAdmin(validConfig(), fake.client), /admin_already_bootstrapped/);
  assert.deepEqual(fake.writes, []);
  assert.equal(fake.ended, true);
});

test("bootstrap refuses ineligible identities and creates no membership", async () => {
  const fake = fakePostgres({ eligible: [OPERATOR] });
  await assert.rejects(bootstrapFirstAdmin(validConfig(), fake.client), /operator_or_target_not_eligible/);
  assert.deepEqual(fake.writes, []);
  assert.equal(fake.ended, true);
});

test("bootstrap creates one admin membership and its operator audit event under verified TLS", async () => {
  const config = validConfig();
  const fake = fakePostgres();
  const result = await bootstrapFirstAdmin(config, fake.client);
  assert.deepEqual(result, { approvalReference: APPROVAL });
  assert.deepEqual(fake.writes, ["membership", "audit"]);
  assert.deepEqual(fake.connection, {
    databaseUrl: config.databaseUrl,
    options: {
      max: 1,
      prepare: false,
      ssl: { ca: "synthetic CA certificate", rejectUnauthorized: true },
    },
  });
  const membershipInsert = fake.calls.find(call => call.query.includes("insert into dena_memberships"));
  const auditInsert = fake.calls.find(call => call.query.includes("insert into dena_audit_logs"));
  assert.deepEqual(membershipInsert.values, [TARGET]);
  assert.deepEqual(auditInsert.values, [OPERATOR, MEMBERSHIP]);
  assert.equal(fake.ended, true);
});
