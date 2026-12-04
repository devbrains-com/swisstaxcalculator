import { requireAdmin } from '../../../lib/admin';
import { id } from '../../../lib/comments';
import { database } from '../../../lib/database';

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const commentId = Number(getRouterParam(event, 'id'));
  if (!id.safeParse(commentId).success)
    throw createError({ statusCode: 400, statusMessage: 'Invalid ID' });
  const db = await database();
  const result = await db.query('DELETE FROM design_comment WHERE id = $1', [commentId]);
  if (!result.rowCount) throw createError({ statusCode: 404, statusMessage: 'Comment not found' });
  return { deleted: commentId };
});
