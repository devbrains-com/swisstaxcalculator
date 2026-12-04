import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { addComment } from '../../server/lib/comments';
import { migrate } from '../../server/lib/migrations';

const url = process.env.COMMENTS_TEST_DATABASE_URL;
// Only an explicitly supplied loopback test database. Each run owns a fresh schema.
describe.skipIf(!url)('Postgres comments', () => {
  const schema = 'test_' + randomUUID().replaceAll('-', '');
  let control: pg.Pool;
  let db: pg.Pool;
  beforeAll(async () => {
    if (!url || !['127.0.0.1', 'localhost', '[::1]'].includes(new URL(url).hostname))
      throw new Error('COMMENTS_TEST_DATABASE_URL must be local');
    control = new pg.Pool({ connectionString: url });
    await control.query('CREATE SCHEMA ' + schema);
    db = new pg.Pool({ connectionString: url, options: '-c search_path=' + schema });
  });
  afterAll(async () => {
    await db?.end();
    if (control) {
      try {
        await control.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE');
      } finally {
        await control.end();
      }
    }
  });
  it('serializes concurrent boot, reopens on replies and cascades deletion', async () => {
    const dir = resolve('migrations');
    const files = await readdir(dir);
    const run = () =>
      migrate(
        { connectionString: url, options: '-c search_path=' + schema, lock_timeout: 3000 },
        files,
        (name) => readFile(resolve(dir, name), 'utf8')
      );
    await Promise.all([run(), run()]);
    expect(
      (await db.query('SELECT name FROM schema_migrations ORDER BY name')).rows.map((r) => r.name)
    ).toEqual(files.sort());
    const root = await addComment(db, { page: '/', body: 'Titel kürzen?', author: 'owner' });
    await db.query("UPDATE design_comment SET status='resolved', resolved_at=now() WHERE id=$1", [
      root.id
    ]);
    const input = { page: '/', body: 'Geändert.', author: 'agent' as const, parentId: root.id };
    const reply = await addComment(db, input);
    expect(reply.parent_id).toBe(root.id);
    const refreshed = (await db.query('SELECT * FROM design_comment WHERE id=$1', [root.id]))
      .rows[0];
    expect(refreshed).toMatchObject({ status: 'open', resolved_at: null });
    await expect(addComment(db, { ...input, page: '/rechner' })).rejects.toMatchObject({
      statusCode: 404
    });
    await expect(addComment(db, { ...input, parentId: reply.id })).rejects.toMatchObject({
      statusCode: 404
    });
    await db.query('DELETE FROM design_comment WHERE id=$1', [root.id]);
    expect((await db.query('SELECT id FROM design_comment')).rows).toEqual([]);
  });
});
