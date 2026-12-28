import { api, isDate, TZ } from './_db.js';

// owner only. GET ?view=summary&from&to   |   ?view=inventory
export default api({ roles: ['owner'], methods: ['GET'] }, async ({ db, q }) => {
  const day = `(s.created_at AT TIME ZONE '${TZ}')::date`;

  if (q.view === 'inventory') {
    const { rows: val } = await db.query(
      `SELECT COALESCE(SUM(stock_qty),0) AS units, COUNT(*) AS skus,
              COALESCE(SUM(stock_qty*cost_price),0) AS cost_value, COALESCE(SUM(stock_qty*selling_price),0) AS retail_value
         FROM products WHERE is_active`,
    );
    const { rows: low } = await db.query(
      `SELECT id, sku, name, brand, size, color, stock_qty, low_stock_threshold FROM products
        WHERE is_active AND stock_qty <= low_stock_threshold ORDER BY stock_qty, name LIMIT 200`,
    );
    const { rows: dead } = await db.query(
      `SELECT p.id, p.sku, p.name, p.brand, p.size, p.color, p.stock_qty, p.cost_price,
              (p.stock_qty*p.cost_price) AS tied_up, MAX(s.created_at)::date::text AS last_sold
         FROM products p
         LEFT JOIN sale_items i ON i.product_id = p.id LEFT JOIN sales s ON s.id = i.sale_id AND s.voided_at IS NULL
        WHERE p.is_active AND p.stock_qty > 0
        GROUP BY p.id
       HAVING COALESCE(MAX(s.created_at), p.created_at) < now() - interval '60 days'
        ORDER BY tied_up DESC LIMIT 200`,
    );
    return { valuation: val[0], low_stock: low, dead_stock: dead };
  }

  const from = isDate(q.from) ? q.from : null;
  const to = isDate(q.to) ? q.to : null;
  const range = `AND s.voided_at IS NULL AND ($1::date IS NULL OR ${day} >= $1::date) AND ($2::date IS NULL OR ${day} <= $2::date)`;
  const p = [from, to];

  const { rows: tot } = await db.query(
    `SELECT COUNT(*) AS sales_count, COALESCE(SUM(gross_total),0) AS gross_revenue, COALESCE(SUM(discount_total),0) AS discounts,
            COALESCE(SUM(net_total),0) AS net_sales, COALESCE(SUM(cogs_total),0) AS cogs, COALESCE(SUM(profit_total),0) AS gross_profit,
            COALESCE(SUM(commission_total),0) AS commissions,
            COALESCE(SUM(commission_total) FILTER (WHERE commission_status='unpaid'),0) AS commissions_unpaid
       FROM sales s WHERE true ${range}`, p);
  const { rows: exp } = await db.query(
    `SELECT COALESCE(SUM(amount),0) AS total FROM expenses
      WHERE ($1::date IS NULL OR expense_date >= $1::date) AND ($2::date IS NULL OR expense_date <= $2::date)`, p);
  const { rows: byMethod } = await db.query(
    `SELECT payment_method AS method, COUNT(*) AS count, SUM(net_total) AS net FROM sales s WHERE true ${range}
      GROUP BY payment_method ORDER BY net DESC`, p);
  const { rows: daily } = await db.query(
    `SELECT ${day}::text AS date, SUM(net_total) AS net, SUM(profit_total) AS profit, COUNT(*) AS sales
       FROM sales s WHERE true ${range} GROUP BY 1 ORDER BY 1`, p);
  const { rows: top } = await db.query(
    `SELECT i.name, i.detail, SUM(i.qty) AS qty, SUM(i.net_line_total) AS net, SUM(i.line_profit) AS profit
       FROM sale_items i JOIN sales s ON s.id = i.sale_id WHERE true ${range}
      GROUP BY i.name, i.detail ORDER BY qty DESC, net DESC LIMIT 8`, p);
  const { rows: byCat } = await db.query(
    `SELECT pr.category, SUM(i.net_line_total) AS net, SUM(i.line_profit) AS profit
       FROM sale_items i JOIN sales s ON s.id = i.sale_id JOIN products pr ON pr.id = i.product_id WHERE true ${range}
      GROUP BY pr.category ORDER BY net DESC`, p);

  const t = tot[0];
  return {
    totals: { ...t, expenses: exp[0].total, net_operating_profit: Math.round((t.gross_profit - exp[0].total) * 100) / 100 },
    by_method: byMethod, daily, top_products: top, by_category: byCat,
  };
});
