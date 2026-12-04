import { getHeader, type H3Event } from 'h3';
import type { TaxMapResult } from '../../lib/taxes/taxMap';
import { database } from '../lib/database';

export function logCalculation(event: H3Event, result: TaxMapResult, responseMs: number) {
  if (!process.env.DATABASE_URL) return;
  const clientKind = /mobile|android|iphone|ipad|ipod/i.test(getHeader(event, 'user-agent') || '')
    ? 'mobile'
    : 'desktop';
  const values = [
    result.year,
    result.home,
    result.income,
    result.relationship,
    result.children,
    clientKind,
    responseMs
  ];
  // Nitro can drain the background write on shutdown without delaying the HTTP response.
  event.waitUntil(
    (async () => {
      const db = await database();
      await db.query(
        `INSERT INTO calculation_log
      (year, bfs, income, relationship, children, client_kind, response_ms)
      VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        values
      );
    })().catch(() => console.warn('Calculation log write failed'))
  );
}
