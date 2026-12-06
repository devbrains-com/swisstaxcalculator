import { rateLimitRetryAfter } from '~~/lib/taxes/rateLimit';

/**
 * Retry-After for the 429 of the rate limiter on the calculation routes
 * (lib/taxes/rateLimit.ts: its own refusal only, from the reset time it sets). The hook runs
 * synchronously: the header is set when the error handler writes the answer.
 */
export default defineNitroPlugin((nitro) => {
  nitro.hooks.hook('error', (error, context) => {
    const event = context?.event;
    if (!event || event.node.res.headersSent) return;
    const { statusCode, statusMessage } = error as { statusCode?: number; statusMessage?: string };
    const seconds = rateLimitRetryAfter(
      {
        path: event.path,
        statusCode,
        statusMessage,
        remaining: getResponseHeader(event, 'x-ratelimit-remaining'),
        reset: getResponseHeader(event, 'x-ratelimit-reset'),
        retryAfter: getResponseHeader(event, 'retry-after')
      },
      Date.now()
    );
    if (seconds !== undefined) setResponseHeader(event, 'Retry-After', seconds);
  });
});
