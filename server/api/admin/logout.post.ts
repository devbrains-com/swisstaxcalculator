import { adminCookie, requireAdmin } from '../../lib/admin';

export default defineEventHandler((event) => {
  requireAdmin(event);
  deleteCookie(event, adminCookie, {
    path: '/',
    secure: !import.meta.dev,
    sameSite: 'lax',
    httpOnly: true
  });
  return { ok: true };
});
