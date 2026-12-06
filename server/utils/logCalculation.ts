import { getHeader, type H3Event } from 'h3';
import type { CapitalMapResult } from '../../lib/taxes/capitalMap';
import type { MarriageMapResult } from '../../lib/taxes/marriageMap';
import type { ReformMapResult } from '../../lib/taxes/reformMap';
import type { TaxMapResult } from '../../lib/taxes/taxMap';
import type { YearMapResult } from '../../lib/taxes/yearMap';
import { database } from '../lib/database';

// Reserve pool connections for interactive admin requests. Analytics never queues a backlog.
const maxInFlight = 2;
let inFlight = 0;
let retryAt = 0;

/** A row of the usage log: what was calculated, never who calculated or the advanced inputs */
interface CalculationLogEntry {
  type: 'income' | 'capital' | 'marriage' | 'years' | 'reform';
  year: number;
  bfs: number | null;
  /**
   * Gross income (marriage map: of both partners together), or the withdrawn capital of the
   * capital map (stored rounded to CHF 1'000)
   */
  amount: number;
  relationship: 's' | 'm';
  children: number;
  /** "Mehr Angaben": only how many fields were adjusted, never their values */
  adjusted: number;
  /** Capital map: number of yearly withdrawals shown on the map */
  years: number | null;
  /** Year comparison: the earlier tax year (`year` is the later one) */
  yearFrom?: number;
}

function log(event: H3Event, entry: CalculationLogEntry, responseMs: number) {
  if (!process.env.DATABASE_URL || inFlight >= maxInFlight || Date.now() < retryAt) return;
  const clientKind = /mobile|android|iphone|ipad|ipod/i.test(getHeader(event, 'user-agent') || '')
    ? 'mobile'
    : 'desktop';
  const values = [
    entry.year,
    entry.bfs,
    Math.round(entry.amount / 1000) * 1000,
    entry.relationship,
    entry.children,
    clientKind,
    responseMs,
    Math.min(entry.adjusted, 32767),
    entry.type,
    entry.years,
    entry.yearFrom ?? null
  ];
  // Nitro can drain the background write on shutdown without delaying the HTTP response.
  inFlight++;
  event.waitUntil(
    (async () => {
      const db = await database();
      await db.query(
        `INSERT INTO calculation_log
      (year, bfs, income, relationship, children, client_kind, response_ms, adjusted, type, years,
       year_from)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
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

export function logCalculation(event: H3Event, result: TaxMapResult, responseMs: number) {
  log(
    event,
    {
      type: 'income',
      year: result.year,
      bfs: result.home,
      amount: result.income,
      relationship: result.relationship,
      children: result.children,
      adjusted: result.adjusted,
      years: null
    },
    responseMs
  );
}

/** A calculation of the capital map: the capital instead of the income, and the staggering */
export function logCapitalCalculation(
  event: H3Event,
  result: CapitalMapResult,
  responseMs: number
) {
  log(
    event,
    {
      type: 'capital',
      year: result.year,
      bfs: result.home,
      amount: result.amount,
      relationship: result.relationship,
      children: result.children,
      adjusted: result.adjusted,
      years: result.years
    },
    responseMs
  );
}

/**
 * A calculation of the marriage map (/heirat): the income of both partners together, as a
 * married couple. How it is split between them, the wealth and the confession are never stored.
 */
export function logMarriageCalculation(
  event: H3Event,
  result: MarriageMapResult,
  responseMs: number
) {
  log(
    event,
    {
      type: 'marriage',
      year: result.year,
      bfs: result.home,
      amount: result.incomes[0] + result.incomes[1],
      relationship: 'm',
      children: result.children,
      adjusted: result.adjusted,
      years: null
    },
    responseMs
  );
}

/**
 * A calculation of the year comparison (/jahresvergleich): the household like the income map, the
 * later tax year in `year` and the earlier one in `year_from`.
 */
export function logYearCalculation(event: H3Event, result: YearMapResult, responseMs: number) {
  log(
    event,
    {
      type: 'years',
      year: result.year,
      bfs: result.home,
      amount: result.income,
      relationship: result.relationship,
      children: result.children,
      adjusted: result.adjusted,
      years: null,
      yearFrom: result.from
    },
    responseMs
  );
}

/**
 * A calculation of the map of the imputed rental value (/eigenmietwert): the household like the
 * income map. The values of the home and the year of the first purchase are never stored, only
 * how many inputs were adjusted.
 */
export function logReformCalculation(event: H3Event, result: ReformMapResult, responseMs: number) {
  log(
    event,
    {
      type: 'reform',
      year: result.year,
      bfs: result.home,
      amount: result.income,
      relationship: result.relationship,
      children: result.children,
      adjusted: result.adjusted,
      years: null
    },
    responseMs
  );
}
