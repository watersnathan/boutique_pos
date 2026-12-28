import { api, loadSales, isDate, num, str, tx, HttpError } from './_db.js';

// GET ?id= | ?from=YYYY-MM-DD&to=YYYY-MM-DD&user_id=   Staff only ever see their own sales.
export default api({ methods: ['GET', 'POST'] }, async ({ db, user, q, body, method }) => {
  // POST (owner) { id, reason }: void a sale and put the items back in stock.
  if (method === 'POST') {
    if (user.role !== 'owner') throw new HttpError(403, 'Owner/Manager access required.');
    const id = num(body.id, 'sale', { int: true, min: 1 });
    const reason = str(body.reason, 'Reason', { max: 200 });
    return tx(db, async () => {
      const { rows } = await db.query(
        `UPDATE sales SET voided_at=now(), voided_by=$1, void_reason=$2 WHERE id=$3 AND voided_at IS NULL
         RETURNING receipt_no, commission_status`, [user.id, reason, id]);
      if (!rows[0]) throw new HttpError(409, 'Sale not found or already voided.');
      const { rows: items } = await db.query('SELECT product_id, qty FROM sale_items WHERE sale_id=$1 ORDER BY product_id', [id]);
      for (const i of items) {
        const { rows: p } = await db.query('UPDATE products SET stock_qty=stock_qty+$1 WHERE id=$2 RETURNING stock_qty', [i.qty, i.product_id]);
        await db.query(`INSERT INTO stock_movements (product_id,kind,qty_change,qty_after,note,user_id) VALUES ($1,'void',$2,$3,$4,$5)`,
          [i.product_id, i.qty, p[0].stock_qty, rows[0].receipt_no, user.id]);
      }
      return { ok: true, commission_was_paid: rows[0].commission_status === 'paid' };
    });
  }
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (sql: string, v: unknown) => { params.push(v); where.push(sql.replace('?', `$${params.length}`)); };

  if (user.role !== 'owner') add('s.user_id = ?', user.id);
  else if (q.user_id) add('s.user_id = ?', num(q.user_id, 'user', { int: true, min: 1 }));
  if (q.id) add('s.id = ?', num(q.id, 'id', { int: true, min: 1 }));
  if (isDate(q.from)) add(`(s.created_at AT TIME ZONE '${process.env.SHOP_TZ || 'Africa/Kampala'}')::date >= ?::date`, q.from);
  if (isDate(q.to)) add(`(s.created_at AT TIME ZONE '${process.env.SHOP_TZ || 'Africa/Kampala'}')::date <= ?::date`, q.to);

  const sales = await loadSales(db, where.length ? `WHERE ${where.join(' AND ')}` : '', params, user);
  return { sales };
});
