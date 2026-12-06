import { isCalculationRoute } from './bodyLimit';

/** What is known of an error that is about to be answered */
export interface Refusal {
  /** Path of the request, with its query */
  path: string;
  statusCode?: number;
  statusMessage?: string;
  /** Response headers set so far */
  remaining?: unknown;
  reset?: unknown;
  retryAfter?: unknown;
}

/**
 * Retry-After of the 429 of the rate limiter (nuxt-security names none and has no option for
 * it): the seconds until its interval ends, at least one. Only for its own refusal on a
 * calculation route: the routes where it sets `x-ratelimit-*` (`headers: true` in
 * nuxt.config.ts), with no tokens left and the time its interval ends (ms). undefined for
 * everything else: the 429 of another handler (the admin login names its own time), another
 * route, a refusal that has its Retry-After already, or no usable reset time. Nothing is made
 * up for those.
 */
export const rateLimitRetryAfter = (refusal: Refusal, now: number) => {
  if (refusal.statusCode !== 429 || refusal.statusMessage !== 'Too Many Requests') return undefined;
  if (!isCalculationRoute(refusal.path)) return undefined;
  if (refusal.retryAfter !== undefined) return undefined;
  if (refusal.remaining === undefined || Number(refusal.remaining) !== 0) return undefined;
  if (refusal.reset === undefined || refusal.reset === '') return undefined;
  const seconds = Math.ceil((Number(refusal.reset) - now) / 1000);
  if (!Number.isFinite(seconds)) return undefined;
  return Math.max(seconds, 1);
};
