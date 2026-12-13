import { api, HttpError, isDate, num, tx, TZ } from './_db';

// GET            staff: own summary (today / month / unpaid / paid)        owner: per-employee table for ?from&to
// POST (owner)   { user_id, from, to, status: 'paid'|'unpaid', record_expense? } bulk-mark commissions
export const handler = api({ methods: ['GET', 'POST'] }, async ({ db, user, q, body, method }) => {
  const today = `(now() AT TIME ZONE '${TZ}')::date`;
  const day = `(s.created_at AT TIME ZONE '${TZ}')::date`;

  if (method === 'GET' && user.role === 'staff') {
    const { rows } = await db.query(
      `SELECT
         COALESCE(SUM(commission_total) FILTER (WHERE ${day} = ${today}), 0)                            AS today,
         COALESCE(SUM(commission_total) FILTER (WHERE ${day} >= date_trunc('month', ${today})), 0)       AS month,
         COALESCE(SUM(commission_total) FILTER (WHERE commission_status='unpaid'), 0)                    AS unpaid,
         COALESCE(SUM(commission_total) FILTER (WHERE commission_status='paid'), 0)                      AS paid,
         COALESCE(SUM(profit_total)     FILTER (WHERE ${day} >= date_trunc('month', ${today})), 0)       AS month_profit,
         COUNT(*) FILTER (WHERE ${day} = ${today})                                                       AS today_sales
       FROM sales s WHERE s.user_id = $1`,
      [user.id],
    );
    return { summary: rows[0], rate: user.commission_rate };
  }

  if (user.role !== 'owner') throw new HttpError(403, 'Owner/Manager access required.');

  if (method === 'GET') {
    const from = isDate(q.from) ? q.from : null;
    const to = isDate(q.to) ? q.to : null;
    const { rows } = await db.query(
      `SELECT u.id AS user_id, u.name, u.commission_rate,
              COUNT(s.id) AS sales_count,
              COALESCE(SUM(s.net_total),0)        AS net_sales,
              COALESCE(SUM(s.profit_total),0)     AS profit,
              COALESCE(SUM(s.commission_total),0) AS commission_total,
              COALESCE(SUM(s.commission_total) FILTER (WHERE s.commission_status='unpaid'),0) AS unpaid,
              COALESCE(SUM(s.commission_total) FILTER (WHERE s.commission_status='paid'),0)   AS paid
         FROM users u
         LEFT JOIN sales s ON s.user_id = u.id
              AND ($1::date IS NULL OR ${day} >= $1::date)
              AND ($2::date IS NULL OR ${day} <= $2::date)
        WHERE u.is_active
        GROUP BY u.id ORDER BY u.name`,
      [from, to],
    );
    return { employees: rows };
  }

  // POST: mark paid / unpaid
  if (!isDate(body.from) || !isDate(body.to)) throw new HttpError(400, 'Choose a date range.');
  const uid = num(body.user_id, 'employee', { int: true, min: 1 });
  const status = body.status === 'unpaid' ? 'unpaid' : 'paid';
  return tx(db, async () => {
    const { rows } = await db.query(
      `UPDATE sales s SET commission_status=$1, commission_paid_at = CASE WHEN $1='paid' THEN now() ELSE NULL END
        WHERE s.user_id=$2 AND s.commission_status <> $1 AND ${day} BETWEEN $3::date AND $4::date
        RETURNING commission_total`,
      [status, uid, body.from, body.to],
    );
    const amount = rows.reduce((a: number, r: any) => a + r.commission_total, 0);
    if (status === 'paid' && body.record_expense !== false && amount > 0) {
      const { rows: u } = await db.query('SELECT name FROM users WHERE id=$1', [uid]);
      await db.query(
        `INSERT INTO expenses (expense_date, category, description, amount, created_by) VALUES (${today}, 'Commissions', $1, $2, $3)`,
        [`Commission paid to ${u[0]?.name ?? 'staff'} (${body.from} to ${body.to})`, amount, user.id],
      );
    }
    return { ok: true, sales_updated: rows.length, amount };
  });
});
