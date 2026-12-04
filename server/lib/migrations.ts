import type { Pool } from 'pg';

export async function migrate(
  pool: Pool,
  files: string[],
  readSQL: (name: string) => Promise<string>
) {
  const client = await pool.connect();
  let discard = false;
  try {
    await client.query('SELECT pg_advisory_lock(7411092)');
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    )`);
    const applied = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
    const done = new Set(applied.rows.map((row) => row.name));
    for (const name of files.filter((name) => name.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      const sql = await readSQL(name);
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  } finally {
    try {
      await client.query('SELECT pg_advisory_unlock(7411092)');
    } catch {
      discard = true;
    }
    client.release(discard);
  }
}
