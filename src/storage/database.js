import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { hashPassword } from "./passwords";
import { SAMPLE_TENANTS } from "./sampleData";

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS tenants (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tenant_settings (
    tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
    strict_rules INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES tenants(id),
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'member')),
    password_hash TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS profiles (
    tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
    data TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS plans (
    tenant_id TEXT PRIMARY KEY REFERENCES tenants(id),
    data TEXT NOT NULL,
    source TEXT NOT NULL,
    warnings TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS completions (
    tenant_id TEXT NOT NULL REFERENCES tenants(id),
    week_start TEXT NOT NULL,
    day TEXT NOT NULL,
    exercise_id TEXT NOT NULL,
    PRIMARY KEY (tenant_id, week_start, day, exercise_id)
  );
`;

export function openDatabase(path) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });

  const database = new DatabaseSync(path);
  database.exec("PRAGMA foreign_keys = ON;");
  database.exec(SCHEMA);
  insertSampleData(database);
  return database;
}

// Users are looked up before the tenant is known (login, session check), so these are not tenant-scoped.
export function findUserForLogin(database, login) {
  const row = database.prepare("SELECT id, password_hash FROM users WHERE id = ?").get(login);
  return row ? { id: row.id, passwordHash: row.password_hash } : null;
}

export function findUser(database, userId) {
  const row = database.prepare("SELECT id, tenant_id, name, role FROM users WHERE id = ?").get(userId);
  return row ? { id: row.id, tenantId: row.tenant_id, name: row.name, role: row.role } : null;
}

function insertSampleData(database) {
  const insertTenant = database.prepare(
    "INSERT INTO tenants (id, name, description) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description",
  );
  const insertSettings = database.prepare("INSERT OR IGNORE INTO tenant_settings (tenant_id) VALUES (?)");
  const insertUser = database.prepare(
    "INSERT OR IGNORE INTO users (id, tenant_id, name, role, password_hash) VALUES (?, ?, ?, ?, ?)",
  );
  const userExists = database.prepare("SELECT 1 FROM users WHERE id = ?");
  const insertProfile = database.prepare("INSERT OR IGNORE INTO profiles (tenant_id, data) VALUES (?, ?)");
  const insertPlan = database.prepare(
    "INSERT OR IGNORE INTO plans (tenant_id, data, source, warnings) VALUES (?, ?, 'manual', '[]')",
  );

  for (const tenant of SAMPLE_TENANTS) {
    insertTenant.run(tenant.id, tenant.name, tenant.description);
    insertSettings.run(tenant.id);
    for (const user of tenant.users) {
      if (!userExists.get(user.login)) insertUser.run(user.login, tenant.id, user.name, user.role, hashPassword(user.password));
    }
    insertProfile.run(tenant.id, JSON.stringify(tenant.profile));
    if (tenant.plan) insertPlan.run(tenant.id, JSON.stringify(tenant.plan));
  }
}
