import pg from 'pg';
import { createError } from 'h3';
import { ensureSchema, SchemaBehindError } from './migrations';

const timeouts = {
  connectionTimeoutMillis: 3000,
  lock_timeout: 3000,
  statement_timeout: 10_000,
  query_timeout: 12_000
};

let pool: pg.Pool | undefined;
let ready: Promise<pg.Pool> | undefined;
let retryAfter = 0;

export function database(): Promise<pg.Pool> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString)
    throw createError({ statusCode: 503, statusMessage: 'DATABASE_URL is missing' });
  if (Date.now() < retryAfter)
    throw createError({ statusCode: 503, statusMessage: 'Database unavailable' });
  if (!ready) {
    if (!pool) {
      pool = new pg.Pool({ connectionString, max: 5, ...timeouts });
      pool.on('error', () => console.warn('Postgres connection lost'));
    }
    // Migrations only with the owner login: in production the initContainer has it, the web container never.
    ready = prepare(pool, process.env.MIGRATIONS_DATABASE_URL).catch((err) => {
      if (err instanceof SchemaBehindError) console.error(err.message);
      ready = undefined;
      retryAfter = Date.now() + 5000;
      throw createError({ statusCode: 503, statusMessage: 'Database initialization failed' });
    });
  }
  return ready;
}

async function prepare(pool: pg.Pool, migrationsUrl: string | undefined) {
  const files = useStorage('assets:migrations');
  const names = await files.getKeys();
  await ensureSchema({
    db: pool,
    files: names,
    migrations: migrationsUrl
      ? {
          config: {
            connectionString: migrationsUrl,
            ...timeouts,
            statement_timeout: 60_000,
            query_timeout: 65_000
          },
          readSQL: async (name) => {
            const sql = await files.getItem<string>(name);
            if (typeof sql !== 'string') throw new Error('Missing migration SQL');
            return sql;
          }
        }
      : undefined
  });
  return pool;
}

export async function closeDatabase() {
  await pool?.end();
  pool = undefined;
  ready = undefined;
}
