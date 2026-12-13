import { api, loadSales, isDate, num } from './_db';

// GET ?id= | ?from=YYYY-MM-DD&to=YYYY-MM-DD&user_id=   Staff only ever see their own sales.
export const handler = api({ methods: ['GET'] }, async ({ db, user, q }) => {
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
