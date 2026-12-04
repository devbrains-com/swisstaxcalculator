import {
  adminCookie,
  cookieOptions,
  matches,
  requireSameOrigin,
  sessionValue
} from '../../lib/admin';

// One shared credential. Limit attempts per server instance without trusting proxy identity.
const interval = 60_000;
let resetAt = 0;
let attempts = 0;

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'Cache-Control', 'private, no-store');
  requireSameOrigin(event);
  const now = Date.now();
  if (now >= resetAt) {
    attempts = 0;
    resetAt = now + interval;
  }
  if (attempts >= 10) {
    setResponseHeader(event, 'Retry-After', Math.ceil((resetAt - now) / 1000));
    throw createError({ statusCode: 429, statusMessage: 'Too many login attempts' });
  }
  attempts++;
  const body = await readBody(event);
  const token = process.env.ADMIN_TOKEN;
  if (!token || typeof body?.token !== 'string' || !matches(body.token, token))
    throw createError({ statusCode: 403, statusMessage: 'Invalid credential' });
  setCookie(event, adminCookie, sessionValue(token), cookieOptions);
  return { ok: true };
});
