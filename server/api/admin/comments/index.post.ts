import { requireAdmin } from '../../../lib/admin';
import { addComment, commentBody } from '../../../lib/comments';
import { database } from '../../../lib/database';

export default defineEventHandler(async (event) => {
  const access = requireAdmin(event);
  const input = await readValidatedBody(event, commentBody.parse);
  if (input.author === 'agent' && (!input.parentId || access === 'cookie')) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Use an agent credential to reply to a thread'
    });
  }
  return addComment(await database(), input);
});
