import { api, HttpError, num, r2, tx, TZ, verifyOwnerPin, loadSales } from './_db';

interface LineIn { product_id: number; qty: number; discount_type?: 'amount' | 'percent'; discount_value?: number }

// POST { items: LineIn[], payment_method, customer_note?, override_pin? }
// One transaction: lock product rows (FOR UPDATE) -> validate stock -> compute -> insert sale -> deduct stock.
export const handler = api({ methods: ['POST'] }, async ({ db, user, body }) => {
  const items: LineIn[] = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw new HttpError(400, 'Cart is empty.');
  if (items.length > 100) throw new HttpError(400, 'Too many lines.');
  const method = String(body.payment_method);
  if (!['cash', 'mobile_money', 'card', 'bank_transfer'].includes(method)) throw new HttpError(400, 'Choose a payment method.');
  const note = typeof body.customer_note === 'string' ? body.customer_note.trim().slice(0, 200) : '';

  const ids = items.map((i) => num(i.product_id, 'product', { int: true, min: 1 }));
  if (new Set(ids).size !== ids.length) throw new HttpError(400, 'Duplicate product lines. Merge quantities.');

  // Verify the override PIN (if any) BEFORE the transaction so failed attempts are still recorded.
  let overrideBy: number | null = null;
  if (body.override_pin) overrideBy = await verifyOwnerPin(db, user, String(body.override_pin));

  const { rows: cfg } = await db.query(`SELECT value FROM settings WHERE key='default_staff_discount_pct'`);
  const capPct = user.discount_cap_pct ?? parseFloat(cfg[0]?.value ?? '10');

  return tx(db, async () => {
    const { rows: prods } = await db.query(
      'SELECT * FROM products WHERE id = ANY($1::int[]) ORDER BY id FOR UPDATE',
      [ids],
    );
    const byId = new Map<number, any>(prods.map((p) => [p.id, p]));

    const reasons: string[] = [];
    let needsOverride = false;
    const lines = items.map((it) => {
      const p = byId.get(it.product_id);
      if (!p || !p.is_active) throw new HttpError(400, 'An item in the cart is no longer available.');
      const qty = num(it.qty, 'quantity', { int: true, min: 1 });
      if (p.stock_qty < qty) throw new HttpError(409, `Only ${p.stock_qty} left of ${p.name} (${p.sku}).`, { code: 'INSUFFICIENT_STOCK' });

      const gross = r2(p.selling_price * qty);
      const dv = Math.max(0, Number(it.discount_value) || 0);
      let discount = it.discount_type === 'percent' ? r2((gross * Math.min(dv, 100)) / 100) : r2(dv);
      discount = Math.min(discount, gross);
      const net = r2(gross - discount);
      const cost = r2(p.cost_price * qty);
      const profit = r2(net - cost);
      const commission = r2(Math.max(0, profit * user.commission_rate));

      if (user.role === 'staff' && discount > 0) {
        const pct = gross > 0 ? (discount / gross) * 100 : 0;
        if (pct > capPct + 1e-9) { needsOverride = true; reasons.push(`${p.name}: ${pct.toFixed(1)}% is above your ${capPct}% limit`); }
      }
      if (user.role === 'staff' && net < cost) { needsOverride = true; reasons.push(`${p.name}: price would be below cost`); }

      return { p, qty, gross, discount, net, cost, profit, commission };
    });

    if (needsOverride && !overrideBy) {
      throw new HttpError(403, 'Owner/Manager PIN needed for this discount.', { code: 'OVERRIDE_REQUIRED', reasons });
    }

    const sum = (k: 'gross' | 'discount' | 'net' | 'cost' | 'profit' | 'commission') => r2(lines.reduce((a, l) => a + l[k], 0));
    const { rows: rn } = await db.query(
      `SELECT 'R' || to_char(now() AT TIME ZONE $1, 'YYMMDD') || '-' || lpad(nextval('receipt_seq')::text, 4, '0') AS no`,
      [TZ],
    );
    const { rows: sale } = await db.query(
      `INSERT INTO sales (receipt_no,user_id,payment_method,gross_total,discount_total,net_total,cogs_total,profit_total,commission_total,override_by,customer_note)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
      [rn[0].no, user.id, method, sum('gross'), sum('discount'), sum('net'), sum('cost'), sum('profit'), sum('commission'), overrideBy, note],
    );
    const saleId = sale[0].id as number;

    for (const l of lines) {
      const p = l.p;
      const detail = [p.brand, p.style_detail, p.size, p.color].filter(Boolean).join(' · ');
      await db.query(
        `INSERT INTO sale_items (sale_id,product_id,sku,name,detail,qty,unit_price,unit_cost,discount_amount,gross_line_total,net_line_total,line_profit,line_commission)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
        [saleId, p.id, p.sku, p.name, detail, l.qty, p.selling_price, p.cost_price, l.discount, l.gross, l.net, l.profit, l.commission],
      );
      const { rows: upd } = await db.query('UPDATE products SET stock_qty = stock_qty - $1 WHERE id=$2 RETURNING stock_qty', [l.qty, p.id]);
      await db.query(
        `INSERT INTO stock_movements (product_id,kind,qty_change,qty_after,note,user_id) VALUES ($1,'sale',$2,$3,$4,$5)`,
        [p.id, -l.qty, upd[0].stock_qty, rn[0].no, user.id],
      );
    }

    const [created] = await loadSales(db, 'WHERE s.id = $1', [saleId], user, 1);
    return { sale: created };
  });
});
