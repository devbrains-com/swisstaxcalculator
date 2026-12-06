import { retryAfterOfReset } from '~~/lib/taxes/bodyLimit';

/**
 * The 429 of the rate limiter (nuxt-security) names no time to retry, and the module has no
 * option for it. With `headers: true` (nuxt.config.ts) it sets `x-ratelimit-reset`, the time its
 * interval ends, before it throws; Retry-After is derived from that here, before the error is
 * answered. The hook runs synchronously: the header is set when the error handler writes.
 */
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('error', (error, context) => {
    const event = context?.event;
    if (!event || (error as { statusCode?: number }).statusCode !== 429) return;
    if (event.node.res.headersSent || getResponseHeader(event, 'retry-after') !== undefined) return;
    setResponseHeader(
      event,
      'Retry-After',
      retryAfterOfReset(getResponseHeader(event, 'x-ratelimit-reset'), Date.now())
    );
  });
});
