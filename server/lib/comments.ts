import { createError } from 'h3';
import { z } from 'zod';
import type { Pool } from 'pg';
import type { PageComment } from '../../lib/comments/threads';

export const pagePath = z
  .string()
  .max(2048)
  .regex(/^\/(?!\/)[^?#\\\s]*$/);
export const id = z.number().int().min(1).max(2147483647);
export const statusBody = z.object({ status: z.enum(['open', 'resolved']) });
const fraction = z.number().min(0).max(1);
const dimension = z.number().int().positive();
export const commentBody = z.object({
  page: pagePath,
  parentId: id.optional(),
  body: z.string().trim().min(1).max(4000),
  author: z.enum(['owner', 'agent']).default('owner'),
  anchor: z
    .object({
      selector: z.string().min(1).max(4000),
      label: z.string().min(1).max(200),
      fingerprint: z.string().min(1).max(200).optional(),
      pagePosition: z.object({ x: fraction, y: fraction }).optional(),
      x: fraction,
      y: fraction,
      viewport: z.object({ width: dimension, height: dimension })
    })
    .optional()
});

export async function addComment(db: Pool, input: z.infer<typeof commentBody>) {
  const { page, parentId, author, body, anchor } = input;
  // Updating the root takes the row lock. Reopening and appending the reply commit together.
  const result = parentId
    ? await db.query<PageComment>(
        `
        WITH parent AS (
          UPDATE design_comment SET status = 'open', resolved_at = NULL, updated_at = now()
          WHERE id = $1 AND page_path = $2 AND parent_id IS NULL RETURNING id, page_path
        )
        INSERT INTO design_comment(page_path, parent_id, author, body)
        SELECT page_path, id, $3, $4 FROM parent RETURNING *`,
        [parentId, page, author, body]
      )
    : await db.query<PageComment>(
        `INSERT INTO design_comment(page_path, author, body, anchor)
        VALUES ($1, $2, $3, $4) RETURNING *`,
        [page, author, body, anchor]
      );
  if (!result.rowCount) throw createError({ statusCode: 404, statusMessage: 'Thread not found' });
  return result.rows[0];
}
