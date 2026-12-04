import pg from 'pg';

/** The SQL migrations among `files`, in the order they apply. */
export function migrationNames(files: string[]) {
  return files.filter((name) => name.endsWith('.sql')).sort();
}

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
    for (const name of migrationNames(files)) {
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

type Queryable = Pick<pg.Pool, 'query'>;

/** The migrations not yet recorded in schema_migrations. Read-only: it never creates or changes anything. */
export async function pendingMigrations(db: Queryable, files: string[]): Promise<string[]> {
  const table = await db.query<{ t: string | null }>(
    "SELECT to_regclass('schema_migrations')::text AS t"
  );
  const applied = table.rows[0]?.t
    ? (await db.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map(
        (row) => row.name
      )
    : [];
  const done = new Set(applied);
  return migrationNames(files).filter((name) => !done.has(name));
}

export class SchemaBehindError extends Error {
  constructor(readonly pending: string[]) {
    super(
      `Database schema is behind: ${pending.length} migration(s) not applied (${pending.join(', ')}). ` +
        'The web server never runs DDL with its runtime login (DATABASE_URL); apply them with the ' +
        'owner login: MIGRATIONS_DATABASE_URL=… node migrate.cjs (the pod\'s initContainer "migrate", ' +
        'docs/deploy.md).'
    );
  }
}

/**
 * Makes sure the schema is current before the pool is used. With an owner connection (`migrations`) it applies
 * what is missing first; without one it only checks, and throws SchemaBehindError when anything is pending, so
 * the runtime login never attempts DDL.
 */
export async function ensureSchema(options: {
  db: Queryable;
  files: string[];
  migrations?: { config: pg.ClientConfig; readSQL: (name: string) => Promise<string> };
  run?: typeof migrate;
}) {
  const { db, files, migrations, run = migrate } = options;
  if (!migrationNames(files).length) throw new Error('Missing migrations');
  if (migrations) await run(migrations.config, files, migrations.readSQL);
  const pending = await pendingMigrations(db, files);
  if (pending.length) throw new SchemaBehindError(pending);
}
