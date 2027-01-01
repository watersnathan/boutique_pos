import { api, HttpError, num, str, tx } from './_db.js';
import { buildSku } from '../shared/sku.js';

// GET  (?include_inactive=1 owner only)  -> catalogue. Cost price is only sent to the owner.
// POST (owner) create    PUT (owner) update fields    DELETE ?id= (owner) delete if no sales history
export default api({ methods: ['GET', 'POST', 'PUT', 'DELETE'] }, async ({ db, user, body, q, method }) => {
  const owner = user.role === 'owner';

  if (method === 'GET') {
    const inactive = owner && q.include_inactive === '1' ? '' : 'WHERE p.is_active';
    const { rows } = await db.query(
      `SELECT p.id, p.sku, p.name, p.category, p.brand, p.style_detail, p.color, p.size,
              ${owner ? 'p.cost_price,' : ''} p.selling_price, p.stock_qty, p.low_stock_threshold, p.is_active, p.created_at,
              COALESCE(s.sold, 0) AS sold_qty
         FROM products p
         LEFT JOIN (SELECT product_id, SUM(i.qty) AS sold FROM sale_items i JOIN sales x ON x.id = i.sale_id AND x.voided_at IS NULL GROUP BY product_id) s ON s.product_id = p.id
         ${inactive}
        ORDER BY p.name, p.size`,
    );
    return { products: rows };
  }

  if (!owner) throw new HttpError(403, 'Owner/Manager access required.');

  const read = (b: any) => ({
    name: str(b.name, 'Name'),
    category: str(b.category, 'Category', { max: 40 }),
    brand: str(b.brand, 'Brand', { required: false, max: 40 }),
    style_detail: str(b.style_detail, 'Style', { required: false, max: 40 }),
    color: str(b.color, 'Color', { required: false, max: 30 }),
    size: str(b.size, 'Size', { required: false, max: 20 }),
    cost_price: num(b.cost_price, 'cost price'),
    selling_price: num(b.selling_price, 'selling price'),
    low_stock_threshold: num(b.low_stock_threshold ?? 3, 'low-stock threshold', { int: true }),
  });

  if (method === 'POST') {
    const f = read(body);
    const sku = (str(body.sku, 'SKU', { required: false, max: 60 }) || buildSku(f)).toUpperCase();
    if (!sku) throw new HttpError(400, 'Could not build a SKU. Add brand/category or type one.');
    const qty = num(body.stock_qty ?? 0, 'stock quantity', { int: true });
    await db.query('BEGIN');
    try {
      const { rows } = await db.query(
        `INSERT INTO products (sku,name,category,brand,style_detail,color,size,cost_price,selling_price,stock_qty,low_stock_threshold)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
        [sku, f.name, f.category, f.brand, f.style_detail, f.color, f.size, f.cost_price, f.selling_price, qty, f.low_stock_threshold],
      );
      if (qty > 0) {
        await db.query(
          `INSERT INTO stock_movements (product_id,kind,qty_change,qty_after,note,user_id) VALUES ($1,'initial',$2,$2,'Opening stock',$3)`,
          [rows[0].id, qty, user.id],
        );
      }
      await db.query('COMMIT');
      return { product: rows[0] };
    } catch (e) {
      await db.query('ROLLBACK').catch(() => undefined);
      throw e;
    }
  }

  if (method === 'PUT') {
    const id = num(body.id, 'id', { int: true, min: 1 });
    const f = read(body);
    const sku = str(body.sku, 'SKU', { max: 60 }).toUpperCase();
    const active = body.is_active === false ? false : true;
    const { rows } = await db.query(
      `UPDATE products SET sku=$1,name=$2,category=$3,brand=$4,style_detail=$5,color=$6,size=$7,
              cost_price=$8,selling_price=$9,low_stock_threshold=$10,is_active=$11 WHERE id=$12 RETURNING *`,
      [sku, f.name, f.category, f.brand, f.style_detail, f.color, f.size, f.cost_price, f.selling_price, f.low_stock_threshold, active, id],
    );
    if (!rows[0]) throw new HttpError(404, 'Product not found.');
    return { product: rows[0] };
  }

  const id = num(q.id, 'id', { int: true, min: 1 });
  return tx(db, async () => {
    const { rows: product } = await db.query('SELECT id FROM products WHERE id=$1 FOR UPDATE', [id]);
    if (!product[0]) throw new HttpError(404, 'Product not found.');

    const { rows: sales } = await db.query('SELECT 1 FROM sale_items WHERE product_id=$1 LIMIT 1', [id]);
    if (sales.length) throw new HttpError(409, 'This product has sales history and cannot be deleted. Hide it instead.');

    await db.query('DELETE FROM stock_movements WHERE product_id=$1', [id]);
    await db.query('DELETE FROM products WHERE id=$1', [id]);
    return { ok: true };
  });
});
