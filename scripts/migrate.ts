/**
 * Standalone migration run, the pod's initContainer "migrate" (docs/deploy.md):
 *
 *   MIGRATIONS_DATABASE_URL=postgres://swisstax_owner:…  node migrate.cjs
 *
 * Bundled by `yarn build:migrate` to .output/migrate.cjs (pg included); the SQL comes from ./migrations
 * (MIGRATIONS_DIR), copied beside it in the image. Reuses server/lib/migrations.ts, the same code the dev server
 * runs. Only this process ever holds the owner login; the web container gets the runtime login alone.
 *
 * Exit 0: applied, nothing to do, or no MIGRATIONS_DATABASE_URL (nothing configured).
 * Exit 0 with an error line: the database stayed unreachable for about a minute. The calculator must not go down
 * with the database: the web server starts, refuses its database features while the schema is behind
 * (SchemaBehindError) and the next rollout applies them.
 * Exit 1: a migration failed (bad SQL, permissions): the rollout stops and the old pod keeps serving.
 */
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { migrate, migrationNames } from '../server/lib/migrations';

const TRANSIENT = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EHOSTUNREACH',
  'ENETUNREACH',
  'ENOTFOUND',
  'EAI_AGAIN',
  '57P03', // cannot_connect_now (starting up, shutting down)
  '53300' // too_many_connections
]);

function isTransient(err: unknown) {
  const e = err as { code?: string; message?: string };
  return TRANSIENT.has(e?.code ?? '') || /timeout|terminated unexpectedly/i.test(e?.message ?? '');
}

async function main() {
  const url = process.env.MIGRATIONS_DATABASE_URL;
  if (!url) {
    console.log('migrate: MIGRATIONS_DATABASE_URL is not set; nothing to do');
    return 0;
  }
  const dir = resolve(process.env.MIGRATIONS_DIR || 'migrations');
  const files = migrationNames(await readdir(dir));
  if (!files.length) {
    console.error(`migrate: no .sql files in ${dir}`);
    return 1;
  }
  const config = {
    connectionString: url,
    connectionTimeoutMillis: 5000,
    lock_timeout: 30_000,
    statement_timeout: 60_000,
    query_timeout: 65_000
  };
  const attempts = 6;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      await migrate(config, files, (name) => readFile(resolve(dir, name), 'utf8'));
      console.log(`migrate: schema current (${files.length} migrations known)`);
      return 0;
    } catch (err) {
      const e = err as { code?: string; message?: string };
      if (!isTransient(err)) {
        console.error(`migrate: FAILED (${e.code ?? 'error'}): ${e.message ?? String(err)}`);
        return 1;
      }
      console.warn(`migrate: database unreachable (${e.code ?? e.message}), attempt ${attempt}/${attempts}`);
      if (attempt < attempts) await new Promise((r) => setTimeout(r, 10_000));
    }
  }
  console.error(
    'migrate: MIGRATIONS NOT APPLIED, the database stayed unreachable. Starting the web server anyway; ' +
      'its database features stay off while the schema is behind.'
  );
  return 0;
}

main().then(
  (code) => process.exit(code),
  (err) => {
    console.error(`migrate: FAILED: ${(err as Error)?.message ?? String(err)}`);
    process.exit(1);
  }
);
