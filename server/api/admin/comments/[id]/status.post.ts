import { requireAdmin } from '../../../../lib/admin';
import { id, statusBody } from '../../../../lib/comments';
import { database } from '../../../../lib/database';

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const threadId = Number(getRouterParam(event, 'id'));
  if (!id.safeParse(threadId).success)
    throw createError({ statusCode: 400, statusMessage: 'Invalid ID' });
  const { status } = await readValidatedBody(event, statusBody.parse);
  const db = await database();
  const result = await db.query(
    `UPDATE design_comment SET status = $2, updated_at = now(),
    resolved_at = CASE WHEN $2 = 'resolved' THEN coalesce(resolved_at, now()) END
    WHERE id = $1 AND parent_id IS NULL RETURNING *`,
    [threadId, status]
  );
  if (!result.rowCount) throw createError({ statusCode: 404, statusMessage: 'Thread not found' });
  return result.rows[0];
});
