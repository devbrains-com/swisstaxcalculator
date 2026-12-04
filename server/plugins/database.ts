import { closeDatabase, database } from '../lib/database';

export default defineNitroPlugin((app) => {
  if (!process.env.DATABASE_URL || import.meta.prerender) return;
  void database().catch(() =>
    console.warn('Postgres migrations unavailable; will retry on demand')
  );
  app.hooks.hook('close', closeDatabase);
});
