import { expect, it } from 'vitest';
import { buildThreads, type PageComment } from '../../lib/comments/threads';

const row = (id: number, data: Partial<PageComment> = {}): PageComment => ({
  id,
  parent_id: null,
  author: 'owner',
  body: 'Kommentar',
  status: 'open',
  page_path: '/',
  created_at: '2026-12-04T09:00:00Z',
  anchor: null,
  ...data
});

it('groups replies in order, omits orphans, and uses the root ID across pages', () => {
  const threads = buildThreads([
    row(5),
    row(6, { page_path: '/rechner' }),
    row(7, { parent_id: 5 }),
    row(8, { parent_id: 99 }),
    row(9, { parent_id: 5 })
  ]);
  expect(threads.map((t) => [t.root.id, t.replies.map((r) => r.id)])).toEqual([
    [5, [7, 9]],
    [6, []]
  ]);
});

it('uses the latest author and question prefix until a thread is resolved', () => {
  const rows = [row(1)];
  const stage = () => buildThreads(rows)[0].stage;
  expect(stage()).toBe('claude');
  rows.push(row(2, { parent_id: 1, author: 'agent' }));
  expect(stage()).toBe('review');
  rows.push(row(3, { parent_id: 1, author: 'agent', body: '  Frage: Welche Farbe?' }));
  expect(stage()).toBe('question');
  rows.push(row(4, { parent_id: 1 }));
  expect(stage()).toBe('claude');
  rows[0].status = 'resolved';
  expect(stage()).toBe('done');
});
