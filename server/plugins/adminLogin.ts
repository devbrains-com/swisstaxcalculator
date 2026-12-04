import { adminCookie, matches, sessionValue } from '../lib/admin';

export default defineNitroPlugin((app) => {
  // This hook runs before Nitro serves prerendered HTML, including the public homepage.
  app.hooks.hook('request', async (event) => {
    if (event.method !== 'GET' || !event.path.includes('?')) return;
    const url = getRequestURL(event);
    if (!url.searchParams.has('admin') || url.pathname.startsWith('/api/')) return;
    const token = process.env.ADMIN_TOKEN;
    if (token && matches(url.searchParams.get('admin') || undefined, token)) {
      setCookie(event, adminCookie, sessionValue(token), {
        httpOnly: true,
        secure: !import.meta.dev,
        sameSite: 'lax',
        path: '/'
      });
    }
    url.searchParams.delete('admin');
    setResponseHeader(event, 'Cache-Control', 'private, no-store');
    setResponseHeader(event, 'Referrer-Policy', 'no-referrer');
    await sendRedirect(event, '/' + url.pathname.replace(/^\/+/, '') + url.search, 303);
  });
});
