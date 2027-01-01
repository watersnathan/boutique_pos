import { api, HttpError, isDate, num, str, TZ } from './_db';

// owner only. GET ?from&to  | POST {expense_date,category,description,amount} | DELETE ?id=
export const handler = api({ roles: ['owner'], methods: ['GET', 'POST', 'DELETE'] }, async ({ db, user, q, body, method }) => {
  if (method === 'GET') {
    const from = isDate(q.from) ? q.from : null;
    const to = isDate(q.to) ? q.to : null;
    const limit = q.all === '1' ? '' : 'LIMIT 500';
    const { rows } = await db.query(
      `SELECT id, expense_date::text, category, description, amount FROM expenses
        WHERE ($1::date IS NULL OR expense_date >= $1::date) AND ($2::date IS NULL OR expense_date <= $2::date)
        ORDER BY expense_date DESC, id DESC ${limit}`,
      [from, to],
    );
    return { expenses: rows };
  }
  if (method === 'POST') {
    const amount = num(body.amount, 'amount', { min: 0.01 });
    const category = str(body.category, 'Category', { max: 40 });
    const description = str(body.description, 'Description', { required: false, max: 200 });
    const date = isDate(body.expense_date) ? body.expense_date : null;
    const { rows } = await db.query(
      `INSERT INTO expenses (expense_date, category, description, amount, created_by)
       VALUES (COALESCE($1::date, (now() AT TIME ZONE '${TZ}')::date), $2, $3, $4, $5) RETURNING id`,
      [date, category, description, amount, user.id],
    );
    return { id: rows[0].id };
  }
  const id = num(q.id, 'id', { int: true, min: 1 });
  const { rowCount } = await db.query('DELETE FROM expenses WHERE id=$1', [id]);
  if (!rowCount) throw new HttpError(404, 'Expense not found.');
  return { ok: true };
});
