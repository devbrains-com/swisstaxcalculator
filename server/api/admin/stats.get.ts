import { requireAdmin } from '../../lib/admin';
import { database } from '../../lib/database';

export default defineEventHandler(async (event) => {
  requireAdmin(event);
  const db = await database();
  const [days, municipalities, incomes] = await Promise.all([
    db.query(`SELECT to_char(created_at AT TIME ZONE 'Europe/Zurich', 'YYYY-MM-DD') AS day,
      count(*)::int AS count FROM calculation_log GROUP BY day ORDER BY day DESC`),
    // calculations without a home municipality (bfs is null) are not a municipality
    db.query(`SELECT bfs, count(*)::int AS count FROM calculation_log
      WHERE bfs IS NOT NULL GROUP BY bfs ORDER BY count DESC, bfs LIMIT 10`),
    // the capital map logs the withdrawn capital in `income`: not an income
    db.query(`SELECT (income / 50000) * 50000 AS lower_chf, count(*)::int AS count
      FROM calculation_log WHERE type = 'income' GROUP BY lower_chf ORDER BY lower_chf`)
  ]);
  return { perDay: days.rows, topMunicipalities: municipalities.rows, incomeBuckets: incomes.rows };
});
