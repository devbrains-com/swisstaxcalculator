import pg from 'pg';

export async function migrate(
  config: pg.ClientConfig,
  files: string[],
  readSQL: (name: string) => Promise<string>
) {
  // A dedicated owner connection holds the session advisory lock until disconnect.
  const client = new pg.Client(config);
  client.on('error', () => console.warn('Migration connection lost'));
  try {
    await client.connect();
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
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
      await client.query('COMMIT');
    }
  } finally {
    // PostgreSQL rolls back any open transaction and releases session locks.
    await client.end();
  }
}
