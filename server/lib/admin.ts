import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  createError,
  getCookie,
  getHeader,
  getRequestURL,
  getRequestIP,
  setResponseHeader,
  type H3Event
} from 'h3';

export const adminCookie = 'swisstax_admin';
const digest = (value: string) => createHash('sha256').update(value).digest();
export const matches = (value: string | undefined, expected: string) =>
  Boolean(value && expected && timingSafeEqual(digest(value), digest(expected)));

export const sessionValue = (token: string) =>
  createHmac('sha256', token).update('swisstax/admin-session/v1').digest('hex');

interface Credentials {
  token?: string;
  cookie?: string;
  authorization?: string;
  localDev: boolean;
}

export function accessKind({ token, cookie, authorization, localDev }: Credentials) {
  if (!token) return localDev ? 'local' : null;
  if (authorization?.startsWith('Bearer ') && matches(authorization.slice(7), token))
    return 'bearer';
  return matches(cookie, sessionValue(token)) ? 'cookie' : null;
}

export function isLoopback(host: string, peer?: string) {
  return (
    ['localhost', '127.0.0.1', '[::1]'].includes(host) &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer || '')
  );
}

export function adminAccess(event: H3Event) {
  setResponseHeader(event, 'Cache-Control', 'private, no-store');
  const url = getRequestURL(event);
  const origin = getHeader(event, 'origin');
  // Browsers may reach a local dev server from another site. Never grant that site local access.
  if ((origin && origin !== url.origin) || getHeader(event, 'sec-fetch-site') === 'cross-site')
    return null;
  return accessKind({
    token: process.env.ADMIN_TOKEN,
    cookie: getCookie(event, adminCookie),
    authorization: getHeader(event, 'authorization'),
    localDev:
      import.meta.dev &&
      process.env.SWISSTAX_LOOPBACK_LISTENER === 'true' &&
      isLoopback(url.hostname, getRequestIP(event, { xForwardedFor: true }))
  });
}

export function requireAdmin(event: H3Event) {
  const access = adminAccess(event);
  if (!access) throw createError({ statusCode: 403, statusMessage: 'Admin access required' });
  return access;
}
