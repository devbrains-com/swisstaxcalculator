import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const url = process.env.COMMENTS_TEST_DATABASE_URL;

describe.skipIf(!url)('built Nitro server with a DML-only runtime role', () => {
  const schema = 'http_' + randomUUID().replaceAll('-', '');
  const role = schema + '_app';
  const token = randomUUID();
  let control: pg.Pool;
  let app: ChildProcess;
  let exit: Promise<unknown>;
  let origin: string;
  let errors = '';

  beforeAll(async () => {
    if (!url || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname))
      throw new Error('COMMENTS_TEST_DATABASE_URL must be local');
    const ownerUrl = new URL(url);
    ownerUrl.searchParams.set('options', '-c search_path=' + schema);
    control = new pg.Pool({ connectionString: ownerUrl.href });
    const runtime = new URL(ownerUrl);
    runtime.username = role;
    runtime.password = randomUUID();
    await control.query('CREATE SCHEMA ' + schema);
    await control.query(`CREATE ROLE ${role} LOGIN PASSWORD '${runtime.password}'`);
    await control.query(`GRANT USAGE ON SCHEMA ${schema} TO ${role}`);

    // Always build this checkout, including its prerendered pages and bundled SQL assets.
    await promisify(execFile)('yarn', ['build'], {
      env: { ...process.env, DATABASE_URL: '', MIGRATIONS_DATABASE_URL: '', ADMIN_TOKEN: '' },
      maxBuffer: 8 * 1024 * 1024
    });
    const listener = createServer().listen(0, '127.0.0.1');
    await once(listener, 'listening');
    const address = listener.address();
    if (!address || typeof address === 'string') throw new Error('Missing test port');
    const port = String(address.port);
    origin = 'http://127.0.0.1:' + port;
    await new Promise<void>((done) => listener.close(() => done()));
    app = spawn(process.execPath, ['server/index.mjs'], {
      cwd: resolve('.output'),
      env: {
        NODE_ENV: 'production',
        NITRO_HOST: '127.0.0.1',
        NITRO_PORT: port,
        ADMIN_TOKEN: token,
        DATABASE_URL: runtime.href,
        MIGRATIONS_DATABASE_URL: ownerUrl.href
      },
      stdio: ['ignore', 'ignore', 'pipe']
    });
    exit = once(app, 'exit');
    app.stderr?.on('data', (chunk) => {
      errors += chunk;
    });
    // The server migrates with the owner login on its first use of the database.
    await vi.waitFor(
      async () => {
        expect((await fetch(origin + '/api/admin/session')).ok).toBe(true);
        await fetch(origin + '/api/admin/comments', {
          headers: { authorization: 'Bearer ' + token }
        });
        const applied = (await control.query('SELECT name FROM schema_migrations')).rows.map(
          (row) => row.name
        );
        // the optional home municipality of the tax map (calculation_log.bfs may be NULL)
        expect(applied).toContain('004_optional_home.sql');
        // "Mehr Angaben": the number of adjusted fields (calculation_log.adjusted)
        expect(applied).toContain('005_adjusted_inputs.sql');
        // the capital map: the type of a calculation and its staggering
        expect(applied).toContain('006_calculation_type.sql');
        // the marriage map: calculation_log.type 'marriage'
        expect(applied).toContain('007_marriage_type.sql');
        // the year comparison: calculation_log.type 'years' and the earlier year
        expect(applied).toContain('008_year_comparison.sql');
        expect(applied).toContain('009_reform_type.sql');
      },
      { timeout: 12000 }
    );
    // The runtime login only reads the applied migrations (schema check) and has DML on the tables.
    await control.query(`GRANT SELECT ON schema_migrations TO ${role}`);
    await control.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON design_comment TO ${role}`);
    await control.query(`GRANT SELECT, INSERT ON calculation_log TO ${role}`);
    // Before the grants the schema check of the runtime login failed: the server retries after 5 seconds.
    await vi.waitFor(
      async () => {
        const response = await fetch(origin + '/api/admin/comments', {
          headers: { authorization: 'Bearer ' + token }
        });
        expect(response.status).toBe(200);
      },
      { timeout: 15000, interval: 500 }
    );
  }, 150_000);

  afterAll(async () => {
    if (app) {
      app.kill();
      await exit;
    }
    if (control) {
      try {
        await control.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
        await control.query('DROP ROLE IF EXISTS ' + role);
      } finally {
        await control.end();
      }
    }
  });

  function post(path: string, body: unknown, headers: Record<string, string> = {}) {
    return fetch(origin + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body)
    });
  }

  it('signs in through the API, serves prerendered HTML, and gates cookie and bearer writes', async () => {
    const admin = await fetch(origin + '/admin');
    expect(admin.status).toBe(200);
    expect(admin.headers.get('x-robots-tag')).toContain('noindex');
    expect(await admin.text()).not.toContain('type="password"');
    const anonymous = await fetch(origin + '/');
    expect(anonymous.status).toBe(200);
    expect(anonymous.headers.get('set-cookie')).toBeNull();
    expect(
      (await post('/api/admin/login', { token }, { origin: 'https://outside.example' })).status
    ).toBe(403);
    expect((await post('/api/admin/login', { token: 'invalid' }, { origin })).status).toBe(403);
    const login = await post('/api/admin/login', { token }, { origin });
    expect(login.status).toBe(200);
    const raw = login.headers.get('set-cookie')!;
    for (const attr of ['HttpOnly', 'Secure', 'SameSite=Strict']) expect(raw).toContain(attr);
    expect(raw).not.toContain(token);
    const cookie = raw.split(';')[0];
    const signed = await fetch(origin + '/', { headers: { cookie } });
    expect(signed.status).toBe(200);
    expect(await signed.text()).toContain('<!DOCTYPE html>');
    expect(
      await (await fetch(origin + '/api/admin/session', { headers: { cookie } })).json()
    ).toEqual({ admin: true });

    const endpoint = '/api/admin/comments';
    const body = { page: '/', body: 'Review the title' };
    for (const headers of [
      { cookie },
      { cookie, origin: 'https://outside.example' },
      { cookie, origin, 'sec-fetch-site': 'cross-site' }
    ]) {
      expect((await post(endpoint, body, headers as Record<string, string>)).status).toBe(403);
    }
    const root = await post(endpoint, body, { cookie, origin, 'sec-fetch-site': 'same-origin' });
    expect(root.status).toBe(200);
    const reply = { ...body, parentId: (await root.json()).id, author: 'agent' };
    const authorization = 'Bearer ' + token;
    expect((await post(endpoint, reply, { authorization })).status).toBe(200);
    expect(
      (await (await fetch(origin + endpoint, { headers: { authorization } })).json()).comments
    ).toHaveLength(2);
    const logout = await post('/api/admin/logout', {}, { cookie, origin });
    expect(logout.headers.get('set-cookie')).toContain('Max-Age=0');
    expect(errors).not.toContain('ERR_HTTP_HEADERS_SENT');
  });

  it('stores an hourly timestamp and rounded income and keeps the original calculation response', async () => {
    const res = await post('/api/tax-map', { year: 2026, bfs: 261, income: 105501, children: 1 });
    expect(res.status).toBe(200);
    expect((await res.json()).income).toBe(105501);
    await vi.waitFor(async () => {
      const rows = (
        await control.query(
          "SELECT income, bfs, children, created_at = date_trunc('hour', created_at, 'UTC') AS hourly FROM calculation_log"
        )
      ).rows;
      expect(rows).toEqual([{ income: 106000, bfs: 261, children: 1, hourly: true }]);
    });
  });

  it('logs a calculation without a home municipality (quick start of the tax map)', async () => {
    const res = await post('/api/tax-map', { year: 2026, income: 80000 });
    expect(res.status).toBe(200);
    expect((await res.json()).home).toBeNull();
    await vi.waitFor(async () => {
      const rows = (
        await control.query('SELECT income, bfs FROM calculation_log WHERE bfs IS NULL')
      ).rows;
      expect(rows).toEqual([{ income: 80000, bfs: null }]);
    });
  });

  it('stores only the number of adjusted advanced inputs, never their values', async () => {
    const more = {
      persons: [{ age: 51, confession: 'roman', pillar3a: 7000 }, { income: 40000 }],
      wealth: 765432
    };
    const res = await post('/api/tax-map', {
      year: 2026,
      bfs: 351,
      income: 123000,
      relationship: 'm',
      more
    });
    expect(res.status).toBe(200);
    expect((await res.json()).adjusted).toBe(5);
    await vi.waitFor(async () => {
      const rows = (
        await control.query(
          "SELECT to_jsonb(calculation_log) - 'id' - 'created_at' - 'response_ms' AS row FROM calculation_log WHERE bfs = 351"
        )
      ).rows;
      expect(rows).toEqual([
        {
          row: {
            year: 2026,
            bfs: 351,
            income: 123000,
            relationship: 'm',
            children: 0,
            client_kind: 'desktop',
            adjusted: 5,
            type: 'income',
            years: null,
            year_from: null
          }
        }
      ]);
    });
  });

  it('logs a capital map calculation with its type and staggering, never the advanced inputs', async () => {
    const res = await post('/api/capital-map', {
      year: 2026,
      bfs: 1323,
      amount: 499600,
      relationship: 'm',
      years: 3,
      age: 63,
      sex: 'f',
      confession: 'roman',
      partner: { capital: 100000, confession: 'protestant' }
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('server-timing')).toMatch(/^calc;dur=[\d.]+;desc="batch",total;dur=/);
    const body = await res.json();
    expect(body.amount).toBe(499600);
    expect(body.adjusted).toBe(5);
    await vi.waitFor(async () => {
      const rows = (
        await control.query(
          "SELECT to_jsonb(calculation_log) - 'id' - 'created_at' - 'response_ms' AS row FROM calculation_log WHERE type = 'capital'"
        )
      ).rows;
      expect(rows).toEqual([
        {
          row: {
            year: 2026,
            bfs: 1323,
            // the capital, rounded to CHF 1'000 like an income
            income: 500000,
            relationship: 'm',
            children: 0,
            client_kind: 'desktop',
            adjusted: 5,
            type: 'capital',
            years: 3,
            year_from: null
          }
        }
      ]);
    });
    // unknown fields are rejected, and so is a body above the size cap
    expect((await post('/api/capital-map', { amount: 500000, income: 1 })).status).toBe(400);
    expect((await post('/api/capital-map', { pad: 'x'.repeat(5000) })).status).toBe(413);
  });

  it('logs a year comparison with both years, and rejects a year that is not complete', async () => {
    const res = await post('/api/year-map', { bfs: 1711, income: 91400, from: 2020 });
    expect(res.status).toBe(200);
    expect(res.headers.get('server-timing')).toMatch(/^calc;dur=[\d.]+;desc="batch \d",total;dur=/);
    const body = await res.json();
    expect([body.year, body.from]).toEqual([2026, 2020]);
    await vi.waitFor(async () => {
      const rows = (
        await control.query(
          "SELECT to_jsonb(calculation_log) - 'id' - 'created_at' - 'response_ms' AS row FROM calculation_log WHERE type = 'years'"
        )
      ).rows;
      expect(rows).toEqual([
        {
          row: {
            year: 2026,
            bfs: 1711,
            income: 91000,
            relationship: 's',
            children: 0,
            client_kind: 'desktop',
            adjusted: 0,
            type: 'years',
            years: null,
            year_from: 2020
          }
        }
      ]);
    });
    expect((await post('/api/year-map', { to: 2027 })).status).toBe(400);
    expect((await post('/api/year-map', { from: 2027 })).status).toBe(400);
    expect((await post('/api/year-map', { year: 2026 })).status).toBe(400);
    expect((await post('/api/year-map/detail', { bfs: 1711, from: 2020 })).status).toBe(200);
    expect((await post('/api/year-map', { pad: 'x'.repeat(5000) })).status).toBe(413);
  });

  it('logs a calculation of the imputed rental value map without the home, and rejects a wrong purchase year', async () => {
    const home = { rentalValue: 24000, interest: 9000 };
    const res = await post('/api/reform-map', {
      bfs: 1711,
      income: 91400,
      more: { home },
      firstBuyer: 2027
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('server-timing')).toMatch(/^calc;dur=[\d.]+;desc="batch \d",total;dur=/);
    const body = await res.json();
    expect([body.year, body.reformYear, body.firstBuyer]).toEqual([2026, 2029, 2027]);
    await vi.waitFor(async () => {
      const rows = (
        await control.query(
          "SELECT to_jsonb(calculation_log) - 'id' - 'created_at' - 'response_ms' AS row FROM calculation_log WHERE type = 'reform'"
        )
      ).rows;
      expect(rows).toEqual([
        {
          row: {
            year: 2026,
            bfs: 1711,
            income: 91000,
            relationship: 's',
            children: 0,
            client_kind: 'desktop',
            adjusted: 1,
            type: 'reform',
            years: null,
            year_from: null
          }
        }
      ]);
    });
    expect((await post('/api/reform-map', { bfs: 1711, income: 91400 })).status).toBe(400);
    expect((await post('/api/reform-map', { more: { home }, firstBuyer: 2029 })).status).toBe(400);
    expect((await post('/api/reform-map/detail', { bfs: 1711, more: { home } })).status).toBe(200);
    expect((await post('/api/reform-map', { pad: 'x'.repeat(5000) })).status).toBe(413);
  });

  it('drops excess analytics while inserts are blocked', async () => {
    const blocker = await control.connect();
    const initial = (await blocker.query('SELECT count(*)::int AS n FROM calculation_log')).rows[0]
      .n;
    try {
      await blocker.query('BEGIN');
      await blocker.query('LOCK TABLE calculation_log IN ACCESS EXCLUSIVE MODE');
      const responses = await Promise.all(
        Array.from({ length: 8 }, () => post('/api/tax-map', { year: 2026, bfs: 261 }))
      );
      expect(responses.map((r) => r.status)).toEqual(Array(8).fill(200));
      const waiting = await blocker.query(
        "SELECT count(*)::int AS n FROM pg_stat_activity WHERE usename = $1 AND wait_event_type = 'Lock'",
        [role]
      );
      expect(waiting.rows[0].n).toBeLessThanOrEqual(2);
    } finally {
      await blocker.query('ROLLBACK');
      blocker.release();
    }
    await vi.waitFor(async () => {
      const result = await control.query('SELECT count(*)::int AS n FROM calculation_log');
      expect(result.rows[0].n).toBe(initial + 2);
    });
  });

  it('limits repeated login attempts', async () => {
    let response: Response | undefined;
    for (let i = 0; i < 11; i++)
      response = await post('/api/admin/login', { token: 'invalid' }, { origin });
    expect(response?.status).toBe(429);
    expect(Number(response?.headers.get('retry-after'))).toBeGreaterThan(0);
  });
});
