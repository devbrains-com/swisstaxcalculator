import { adminCookie, cookieOptions, requireAdmin } from '../../lib/admin';

export default defineEventHandler((event) => {
  requireAdmin(event);
  deleteCookie(event, adminCookie, cookieOptions);
  return { ok: true };
});
