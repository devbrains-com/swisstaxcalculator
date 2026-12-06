import { defu } from 'defu';
import {
  createApp,
  createError,
  createRouter as createAppRouter,
  eventHandler,
  getQuery,
  getResponseHeader,
  setResponseHeader,
  toWebHandler,
  type H3Event
} from 'h3';
import { createRouter, toRouteMatcher } from 'radix3';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
import { isCalculationRoute } from '../bodyLimit';
import { rateLimitRetryAfter, type Refusal } from '../rateLimit';

const now = 1_800_000_000_000;

describe('Retry-After of the rate limit', () => {
  /** The refusal of the rate limiter on a calculation route, as it reaches the error hook */
  const limited = (over: Partial<Refusal> = {}): Refusal => ({
    path: '/api/taxes',
    statusCode: 429,
    statusMessage: 'Too Many Requests',
    routed: false,
    remaining: 0,
    reset: now + 300_000,
    ...over
  });

  test('the seconds until the interval ends, at least one', () => {
    expect(rateLimitRetryAfter(limited(), now)).toBe(300);
    expect(rateLimitRetryAfter(limited({ reset: String(now + 12_001) }), now)).toBe(13);
    expect(rateLimitRetryAfter(limited({ remaining: '0', reset: now + 400 }), now)).toBe(1);
    // the interval is just over: ask again in a second
    expect(rateLimitRetryAfter(limited({ reset: now - 5000 }), now)).toBe(1);
  });

  test('on every calculation route, with a trailing slash or a query', () => {
    for (const path of [
      '/api/taxes',
      '/api/taxes/',
      '/api/taxes?x=1',
      '/api/tax-map',
      '/api/tax-map/detail',
      '/api/tax-map/ledger',
      '/api/capital-map',
      '/api/marriage-map',
      '/api/year-map',
      '/api/year-map/detail',
      '/api/reform-map',
      '/api/reform-map/detail'
    ]) {
      expect(isCalculationRoute(path)).toBe(true);
      expect(rateLimitRetryAfter(limited({ path }), now)).toBe(300);
    }
  });

  test('nothing for another route, even with the headers of the rate limiter', () => {
    for (const path of [
      '/api/health',
      '/api/locations',
      '/api/inputdata',
      '/api/tax-map/locations',
      '/api/admin/login',
      '/api/admin/comments',
      '/',
      '/rechner'
    ]) {
      expect(isCalculationRoute(path)).toBe(false);
      expect(rateLimitRetryAfter(limited({ path }), now)).toBeUndefined();
    }
  });

  test('nothing for the 429 of another handler: no time is derived or made up', () => {
    // the admin login: its own message, its own Retry-After, another route
    expect(
      rateLimitRetryAfter(
        {
          path: '/api/admin/login',
          statusCode: 429,
          statusMessage: 'Too many login attempts',
          routed: true,
          retryAfter: 42
        },
        now
      )
    ).toBeUndefined();
    // a handler of a calculation route that refuses on its own: no headers of the rate limiter
    expect(
      rateLimitRetryAfter(
        { path: '/api/taxes', statusCode: 429, statusMessage: 'Slow down', routed: true },
        now
      )
    ).toBeUndefined();
    expect(
      rateLimitRetryAfter(limited({ remaining: undefined, reset: undefined }), now)
    ).toBeUndefined();
    // the request passed the rate limiter (tokens left), something later refused it
    expect(rateLimitRetryAfter(limited({ remaining: 37 }), now)).toBeUndefined();
    // no usable reset time
    expect(rateLimitRetryAfter(limited({ reset: undefined }), now)).toBeUndefined();
    expect(rateLimitRetryAfter(limited({ reset: '' }), now)).toBeUndefined();
    expect(rateLimitRetryAfter(limited({ reset: 'soon' }), now)).toBeUndefined();
  });

  test('nothing for the 429 of a route handler on the last request the rate limiter lets pass', () => {
    // that request carries x-ratelimit-remaining: 0 and the reset time like a refusal, and the
    // handler may use the same status and message: only that it was routed tells them apart
    for (const path of ['/api/taxes', '/api/tax-map', '/api/year-map/detail']) {
      expect(rateLimitRetryAfter(limited({ path, routed: true }), now)).toBeUndefined();
      expect(rateLimitRetryAfter(limited({ path, routed: false }), now)).toBe(300);
    }
  });

  test('a Retry-After that is set already stays, and other statuses get none', () => {
    expect(rateLimitRetryAfter(limited({ retryAfter: 7 }), now)).toBeUndefined();
    expect(rateLimitRetryAfter(limited({ retryAfter: '7' }), now)).toBeUndefined();
    for (const statusCode of [200, 400, 408, 413, 500, 503, undefined]) {
      expect(rateLimitRetryAfter(limited({ statusCode }), now)).toBeUndefined();
    }
  });
});

/**
 * The plugin itself (server/plugins/retryAfter.ts) behind a real h3 app: a middleware that counts
 * like the rate limiter of nuxt-security 2.4 (runtime/server/middleware/rateLimiter.js: the first
 * request of an interval only stores the count, every later one takes a token, the headers go on
 * passed and refused requests alike), then the router, as Nitro builds it.
 */
describe('the error hook behind the router (server/plugins/retryAfter.ts)', () => {
  type Hook = (error: unknown, context: { event?: H3Event }) => void;
  let hook: Hook;
  const interval = 300_000;
  const tooMany = () => createError({ statusCode: 429, statusMessage: 'Too Many Requests' });

  beforeAll(async () => {
    vi.stubGlobal('defineNitroPlugin', (plugin: unknown) => plugin);
    vi.stubGlobal('getResponseHeader', getResponseHeader);
    vi.stubGlobal('setResponseHeader', setResponseHeader);
    const plugin = (await import('../../../server/plugins/retryAfter'))
      .default as unknown as (nitro: {
      hooks: { hook: (name: string, run: Hook) => void };
    }) => void;
    plugin({
      hooks: {
        hook: (name, run) => {
          expect(name).toBe('error');
          hook = run;
        }
      }
    });
  });
  afterAll(() => vi.unstubAllGlobals());

  const serve = (tokens: number) => {
    let bucket: { value: number; date: number } | undefined;
    const app = createApp({ onError: (error, event) => hook(error, { event }) });
    app.use(
      eventHandler((event) => {
        if (!bucket) {
          bucket = { value: tokens, date: Date.now() };
          return;
        }
        const headers = (remaining: number) => {
          setResponseHeader(event, 'x-ratelimit-remaining', remaining);
          setResponseHeader(event, 'x-ratelimit-limit', tokens);
          setResponseHeader(event, 'x-ratelimit-reset', bucket!.date + interval);
        };
        if (bucket.value === 0) {
          headers(0);
          throw tooMany();
        }
        bucket.value -= 1;
        headers(bucket.value);
      })
    );
    const router = createAppRouter();
    router.post(
      '/api/taxes',
      eventHandler((event) => {
        // a handler that refuses on its own, with the status and message of the rate limiter
        if (getQuery(event).refuse !== undefined) throw tooMany();
        return { ok: true };
      })
    );
    app.use(router);
    const handle = toWebHandler(app);
    return async (url: string) => {
      const answer = await handle(new Request(`http://localhost${url}`, { method: 'POST' }));
      return {
        status: answer.status,
        remaining: answer.headers.get('x-ratelimit-remaining'),
        retryAfter: answer.headers.get('retry-after')
      };
    };
  };

  test('a handler 429 on the last allowed request gets no Retry-After, the refusal after it does', async () => {
    const post = serve(2);
    expect(await post('/api/taxes')).toEqual({ status: 200, remaining: null, retryAfter: null });
    expect(await post('/api/taxes')).toEqual({ status: 200, remaining: '1', retryAfter: null });
    // the last token: the rate limiter lets it pass with remaining 0, the handler refuses
    expect(await post('/api/taxes?refuse')).toEqual({
      status: 429,
      remaining: '0',
      retryAfter: null
    });
    // no token left: the rate limiter refuses, the request never reaches the router
    expect(await post('/api/taxes?refuse')).toEqual({
      status: 429,
      remaining: '0',
      retryAfter: '300'
    });
    expect(await post('/api/taxes')).toEqual({ status: 429, remaining: '0', retryAfter: '300' });
  });

  test('a handler 429 with tokens left gets none either', async () => {
    const post = serve(5);
    await post('/api/taxes');
    expect(await post('/api/taxes?refuse')).toEqual({
      status: 429,
      remaining: '4',
      retryAfter: null
    });
  });
});

/**
 * The route rules of nuxt.config.ts, resolved the way the security module does it
 * (nuxt-security: runtime/nitro/plugins/00-routeRules.js and runtime/nitro/context/index.js):
 * the rules of all matching routes are merged, the most specific first, over the global options
 * at '/**'; the count of the rate limiter is kept per address and per most specific route.
 */
describe('rate limits of the routes (nuxt.config.ts)', () => {
  interface Limiter {
    tokensPerInterval: number;
    interval: number;
    headers: boolean;
  }
  type Rules = Record<string, { rateLimiter?: Limiter | false }>;
  let options: Rules;
  let globalSecurity: { rateLimiter?: Partial<Limiter> | false } | undefined;

  beforeAll(async () => {
    vi.stubGlobal('defineNuxtConfig', (config: unknown) => config);
    const config = (await import('../../../nuxt.config')).default as unknown as {
      routeRules: Record<string, { security?: Rules[string] }>;
      security?: typeof globalSecurity;
    };
    vi.unstubAllGlobals();
    globalSecurity = config.security;
    // the defaults of the module (defaultConfig.js) below the options of the app
    const moduleDefaults = {
      rateLimiter: { tokensPerInterval: 150, interval: 300_000, headers: false }
    };
    options = { '/**': defu(config.security ?? {}, moduleDefaults) as Rules[string] };
    for (const [route, rule] of Object.entries(config.routeRules)) {
      if (rule.security) options[route] = defu(rule.security, options[route] ?? {});
    }
  });

  const path = (url: string) => url.split('?')[0];
  const rulesOf = (url: string) => {
    const matcher = toRouteMatcher(createRouter({ routes: structuredClone(options) }));
    return defu({}, ...matcher.matchAll(path(url)).reverse()) as Rules[string];
  };
  const bucketOf = (url: string) => {
    const names = Object.fromEntries(Object.keys(options).map((name) => [name, { name }]));
    return createRouter({ routes: names }).lookup(path(url))?.name ?? '';
  };

  test('/api/health is not rate limited, and counts in no bucket of the calculator', () => {
    for (const url of ['/api/health', '/api/health/', '/api/health?probe=1']) {
      expect(rulesOf(url).rateLimiter).toBe(false);
      expect(bucketOf(url)).toBe('/api/health');
    }
    // the calculator and the lists do not count there either
    expect(bucketOf('/api/taxes')).not.toBe(bucketOf('/api/health'));
    expect(bucketOf('/api/locations')).not.toBe(bucketOf('/api/health'));
  });

  test('the calculation routes: their own count each, with the headers of the rate limiter', () => {
    const limits: Record<string, number> = {
      '/api/taxes': 150,
      '/api/tax-map': 600,
      '/api/tax-map/detail': 120,
      '/api/tax-map/ledger': 600,
      '/api/capital-map': 600,
      '/api/marriage-map': 900,
      '/api/year-map': 600,
      '/api/year-map/detail': 600,
      '/api/reform-map': 600,
      '/api/reform-map/detail': 600
    };
    for (const [route, tokensPerInterval] of Object.entries(limits)) {
      for (const url of [route, `${route}/`, `${route}?x=1`]) {
        expect(isCalculationRoute(url)).toBe(true);
        expect(rulesOf(url).rateLimiter).toMatchObject({
          tokensPerInterval,
          interval: 300_000,
          headers: true
        });
        expect(bucketOf(url)).toBe(route);
      }
    }
  });

  test('no headers of the rate limiter anywhere else, and none globally', () => {
    expect(globalSecurity?.rateLimiter).toBeUndefined();
    for (const url of [
      '/api/locations',
      '/api/inputdata',
      '/api/tax-map/locations',
      '/api/admin/login',
      '/api/admin/comments',
      '/api/admin/session',
      '/',
      '/rechner',
      '/admin'
    ]) {
      expect(isCalculationRoute(url)).toBe(false);
      const limiter = rulesOf(url).rateLimiter;
      expect(limiter).toMatchObject({ tokensPerInterval: 150, headers: false });
    }
    // every rule that turns the headers on is a calculation route
    for (const [route, rule] of Object.entries(options)) {
      if (rule.rateLimiter && rule.rateLimiter.headers) {
        expect(isCalculationRoute(route)).toBe(true);
      }
    }
  });

  test('the other /api routes share one count, apart from the calculator', () => {
    for (const url of ['/api/locations', '/api/inputdata', '/api/tax-map/locations']) {
      expect(bucketOf(url)).toBe('/api/**');
    }
    expect(bucketOf('/api/admin/login')).toBe('/api/admin/login');
  });
});
