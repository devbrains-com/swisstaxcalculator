import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import {
  createError,
  getCookie,
  getHeader,
  getRequestURL,
  getMethod,
  setResponseHeader,
  type H3Event
} from 'h3';

export const adminCookie = 'swisstax_admin';
const digest = (value: string) => createHash('sha256').update(value).digest();
export const matches = (value: string | undefined, expected: string) =>
  Boolean(value && expected && timingSafeEqual(digest(value), digest(expected)));

export const sessionValue = (token: string) =>
  createHmac('sha256', token).update('swisstax/admin-session/v2').digest('hex');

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

export function isDirectLoopback(host: string, peer: string | undefined, headerNames: string[]) {
  if (headerNames.some((name) => /^(forwarded$|x-forwarded(?:-|$)|x-real-ip$|via$)/i.test(name)))
    return false;
  return (
    ['localhost', '127.0.0.1', '[::1]'].includes(host) &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer || '')
  );
}

export const cookieOptions = {
  httpOnly: true,
  secure: !import.meta.dev,
  sameSite: 'strict' as const,
  path: '/'
};

function originAllowed(event: H3Event, requireProof: boolean) {
  const origin = getHeader(event, 'origin');
  const site = getHeader(event, 'sec-fetch-site');
  if (origin !== undefined && origin !== getRequestURL(event).origin) return false;
  if (site === 'cross-site' || (requireProof && site && site !== 'same-origin')) return false;
  return !requireProof || Boolean(origin || site === 'same-origin');
}

export function requireSameOrigin(event: H3Event) {
  if (!originAllowed(event, true))
    throw createError({ statusCode: 403, statusMessage: 'Same-origin request required' });
}

export function adminAccess(event: H3Event) {
  setResponseHeader(event, 'Cache-Control', 'private, no-store');
  const access = accessKind({
    token: process.env.ADMIN_TOKEN,
    cookie: getCookie(event, adminCookie),
    authorization: getHeader(event, 'authorization'),
    localDev:
      import.meta.dev &&
      isDirectLoopback(
        getRequestURL(event).hostname,
        event.node.req.socket.remoteAddress,
        Object.keys(event.node.req.headers)
      )
  });
  const browserWrite = access !== 'bearer' && !['GET', 'HEAD'].includes(getMethod(event));
  return originAllowed(event, browserWrite) ? access : null;
}

export function requireAdmin(event: H3Event) {
  const access = adminAccess(event);
  if (!access) throw createError({ statusCode: 403, statusMessage: 'Admin access required' });
  return access;
}
