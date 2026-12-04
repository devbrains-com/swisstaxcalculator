import { z } from 'zod';
import { requireAdmin } from '../../../lib/admin';
import { pagePath } from '../../../lib/comments';
import { database } from '../../../lib/database';
import type { PageComment } from '../../../../lib/comments/threads';

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const { page } = await getValidatedQuery(event, z.object({ page: pagePath.optional() }).parse);
  const db = await database();
  const result = await db.query<PageComment>(
    'SELECT * FROM design_comment WHERE ($1::text IS NULL OR page_path = $1) ORDER BY id',
    [page]
  );
  return { comments: result.rows };
});
