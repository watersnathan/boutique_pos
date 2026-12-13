import { api, HttpError, num, str, tx } from './_db';

// POST (owner) { product_id, mode: 'restock' | 'adjust', qty, note?, new_cost_price? }
//   restock: qty = units received (adds)         adjust: qty = counted quantity on the shelf (sets)
export const handler = api({ roles: ['owner'], methods: ['POST'] }, async ({ db, user, body }) => {
  const id = num(body.product_id, 'product', { int: true, min: 1 });
  const mode = body.mode === 'adjust' ? 'adjust' : 'restock';
  const qty = num(body.qty, 'quantity', { int: true, min: mode === 'restock' ? 1 : 0 });
  const note = str(body.note, 'Note', { required: false, max: 200 });
  const newCost = body.new_cost_price === '' || body.new_cost_price == null ? null : num(body.new_cost_price, 'cost price');

  return tx(db, async () => {
    const { rows } = await db.query('SELECT id, stock_qty FROM products WHERE id=$1 FOR UPDATE', [id]);
    if (!rows[0]) throw new HttpError(404, 'Product not found.');
    const before = rows[0].stock_qty as number;
    const after = mode === 'restock' ? before + qty : qty;
    await db.query('UPDATE products SET stock_qty=$1, cost_price=COALESCE($2, cost_price) WHERE id=$3', [after, newCost, id]);
    await db.query(
      `INSERT INTO stock_movements (product_id,kind,qty_change,qty_after,note,user_id) VALUES ($1,$2,$3,$4,$5,$6)`,
      [id, mode === 'restock' ? 'restock' : 'adjustment', after - before, after, note, user.id],
    );
    return { ok: true, stock_qty: after };
  });
});
