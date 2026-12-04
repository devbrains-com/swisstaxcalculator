import { describe, expect, it, vi } from 'vitest';
import { ensureSchema, pendingMigrations, SchemaBehindError } from '../../server/lib/migrations';

const files = ['001_a.sql', '002_b.sql', 'README.md'];

/** A runtime-login stand-in that records every statement it is sent. */
function fakeDb(applied: string[] | null) {
  const sent: string[] = [];
  return {
    sent,
    query: vi.fn(async (sql: string) => {
      sent.push(sql);
      if (sql.includes('to_regclass')) return { rows: [{ t: applied ? 'schema_migrations' : null }] };
      if (sql.startsWith('SELECT name FROM schema_migrations'))
        return { rows: (applied ?? []).map((name) => ({ name })) };
      throw new Error('unexpected statement: ' + sql);
    })
  };
}

const ddl = /\b(create|alter|drop|insert|update|delete|grant|truncate)\b/i;

describe('ensureSchema without MIGRATIONS_DATABASE_URL (the web container)', () => {
  it('only reads, and refuses when migrations are pending', async () => {
    const db = fakeDb(['001_a.sql']);
    const run = vi.fn();
    const err = await ensureSchema({ db: db as never, files, run }).catch((e) => e);
    expect(err).toBeInstanceOf(SchemaBehindError);
    expect(err.pending).toEqual(['002_b.sql']);
    expect(err.message).toMatch(/never runs DDL/);
    expect(run).not.toHaveBeenCalled();
    expect(db.sent.filter((sql) => ddl.test(sql))).toEqual([]);
  });

  it('treats a database without schema_migrations as entirely behind, still without DDL', async () => {
    const db = fakeDb(null);
    await expect(ensureSchema({ db: db as never, files })).rejects.toMatchObject({
      pending: ['001_a.sql', '002_b.sql']
    });
    expect(db.sent.filter((sql) => ddl.test(sql))).toEqual([]);
  });

  it('passes when every migration is applied', async () => {
    const db = fakeDb(['001_a.sql', '002_b.sql']);
    await expect(ensureSchema({ db: db as never, files })).resolves.toBeUndefined();
    await expect(pendingMigrations(db as never, files)).resolves.toEqual([]);
  });
});

describe('ensureSchema with an owner connection (the initContainer, local dev)', () => {
  it('runs the migrations with the owner config, then checks', async () => {
    const db = fakeDb(['001_a.sql', '002_b.sql']);
    const run = vi.fn(async () => {});
    const config = { connectionString: 'postgres://owner@localhost/x' };
    const readSQL = async () => '';
    await ensureSchema({ db: db as never, files, run, migrations: { config, readSQL } });
    expect(run).toHaveBeenCalledWith(config, files, readSQL);
  });
});
