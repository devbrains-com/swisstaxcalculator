import { getHeader, type H3Event } from 'h3';
import type { TaxMapResult } from '../../lib/taxes/taxMap';
import { database } from '../lib/database';

// Reserve pool connections for interactive admin requests. Analytics never queues a backlog.
const maxInFlight = 2;
let inFlight = 0;
let retryAt = 0;

export function logCalculation(event: H3Event, result: TaxMapResult, responseMs: number) {
  if (!process.env.DATABASE_URL || inFlight >= maxInFlight || Date.now() < retryAt) return;
  const clientKind = /mobile|android|iphone|ipad|ipod/i.test(getHeader(event, 'user-agent') || '')
    ? 'mobile'
    : 'desktop';
  const values = [
    result.year,
    result.home,
    Math.round(result.income / 1000) * 1000,
    result.relationship,
    result.children,
    clientKind,
    responseMs,
    // "Mehr Angaben": only how many fields were adjusted, never their values
    Math.min(result.adjusted, 32767)
  ];
  // Nitro can drain the background write on shutdown without delaying the HTTP response.
  inFlight++;
  event.waitUntil(
    (async () => {
      const db = await database();
      await db.query(
        `INSERT INTO calculation_log
      (year, bfs, income, relationship, children, client_kind, response_ms, adjusted)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        values
      );
    })()
      .catch(() => {
        retryAt = Date.now() + 5000;
        console.warn('Calculation log unavailable; dropping writes during cooldown');
      })
      .finally(() => {
        inFlight--;
      })
  );
}
