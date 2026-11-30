export class TenantStore {
  #database;
  #tenantId;

  constructor(database, tenantId) {
    this.#database = database;
    this.#tenantId = tenantId;
  }

  findTenant() {
    const row = this.#database.prepare("SELECT id, name, description FROM tenants WHERE id = ?").get(this.#tenantId);
    return row ? { id: row.id, name: row.name, description: row.description } : null;
  }

  findSettings() {
    const row = this.#database.prepare("SELECT strict_rules FROM tenant_settings WHERE tenant_id = ?").get(this.#tenantId);
    return { strictRules: row?.strict_rules === 1 };
  }

  saveSettings({ strictRules }) {
    this.#database
      .prepare(`
        INSERT INTO tenant_settings (tenant_id, strict_rules) VALUES (?, ?)
        ON CONFLICT(tenant_id) DO UPDATE SET strict_rules = excluded.strict_rules
      `)
      .run(this.#tenantId, strictRules ? 1 : 0);
  }

  findProfile() {
    const row = this.#database.prepare("SELECT data FROM profiles WHERE tenant_id = ?").get(this.#tenantId);
    return row ? JSON.parse(row.data) : null;
  }

  saveProfile(profile) {
    this.#database
      .prepare("INSERT INTO profiles (tenant_id, data) VALUES (?, ?) ON CONFLICT(tenant_id) DO UPDATE SET data = excluded.data")
      .run(this.#tenantId, JSON.stringify(profile));
  }

  findPlan() {
    const row = this.#database
      .prepare("SELECT data, source, warnings FROM plans WHERE tenant_id = ?")
      .get(this.#tenantId);
    if (!row) return null;
    return { plan: JSON.parse(row.data), source: row.source, warnings: JSON.parse(row.warnings) };
  }

  savePlan({ plan, source, warnings }) {
    this.#database
      .prepare(`
        INSERT INTO plans (tenant_id, data, source, warnings) VALUES (?, ?, ?, ?)
        ON CONFLICT(tenant_id) DO UPDATE SET data = excluded.data, source = excluded.source, warnings = excluded.warnings
      `)
      .run(this.#tenantId, JSON.stringify(plan), source, JSON.stringify(warnings));
  }

  deletePlan() {
    this.#database.prepare("DELETE FROM plans WHERE tenant_id = ?").run(this.#tenantId);
  }

  listCompletions(weekStart) {
    return this.#database
      .prepare("SELECT day, exercise_id FROM completions WHERE tenant_id = ? AND week_start = ?")
      .all(this.#tenantId, weekStart)
      .map((row) => ({ day: row.day, exerciseId: row.exercise_id }));
  }

  markDone(weekStart, day, exerciseIds) {
    const insert = this.#database.prepare(
      "INSERT OR IGNORE INTO completions (tenant_id, week_start, day, exercise_id) VALUES (?, ?, ?, ?)",
    );
    for (const exerciseId of exerciseIds) insert.run(this.#tenantId, weekStart, day, exerciseId);
  }

  unmarkDone(weekStart, day, exerciseIds) {
    const remove = this.#database.prepare(
      "DELETE FROM completions WHERE tenant_id = ? AND week_start = ? AND day = ? AND exercise_id = ?",
    );
    for (const exerciseId of exerciseIds) remove.run(this.#tenantId, weekStart, day, exerciseId);
  }
}
