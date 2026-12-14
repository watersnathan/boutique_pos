import { api, hashPin, HttpError, num, str, tx } from './_db';

// owner only. GET -> {users, settings}   POST -> create   PUT -> update (incl. PIN reset)   PUT {action:'settings'} -> default staff discount cap
export const handler = api({ roles: ['owner'], methods: ['GET', 'POST', 'PUT'] }, async ({ db, user, body, method }) => {
  if (method === 'GET') {
    const { rows } = await db.query(
      `SELECT id, name, role, commission_rate, discount_cap_pct, is_active FROM users ORDER BY is_active DESC, role DESC, name`);
    const { rows: s } = await db.query(`SELECT value FROM settings WHERE key='default_staff_discount_pct'`);
    return { users: rows, settings: { default_staff_discount_pct: parseFloat(s[0]?.value ?? '10') } };
  }

  if (method === 'PUT' && body.action === 'settings') {
    const pct = num(body.default_staff_discount_pct, 'discount cap', { min: 0 });
    if (pct > 100) throw new HttpError(400, 'Cap cannot exceed 100%.');
    await db.query(`INSERT INTO settings (key,value) VALUES ('default_staff_discount_pct',$1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [String(pct)]);
    return { ok: true };
  }

  const rate = (v: unknown) => { const n = num(v ?? 5, 'commission %', { min: 0 }); if (n > 100) throw new HttpError(400, 'Commission cannot exceed 100%.'); return n / 100; };
  const cap = (v: unknown) => (v === '' || v == null ? null : Math.min(100, num(v, 'discount cap', { min: 0 })));
  const pin = (v: unknown, required: boolean) => {
    const s = String(v ?? '');
    if (!s && !required) return null;
    if (!/^\d{4,8}$/.test(s)) throw new HttpError(400, 'PIN must be 4–8 digits.');
    return s;
  };

  if (method === 'POST') {
    const role = body.role === 'owner' ? 'owner' : 'staff';
    const pinHash = await hashPin(pin(body.pin, true)!);
    const { rows } = await db.query(
      `INSERT INTO users (name, role, pin_hash, commission_rate, discount_cap_pct)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [str(body.name, 'Name', { max: 40 }), role, pinHash, rate(body.commission_pct), cap(body.discount_cap_pct)],
    );
    return { id: rows[0].id };
  }

  const id = num(body.id, 'user', { int: true, min: 1 });
  const active = body.is_active !== false;
  if (id === user.id && !active) throw new HttpError(400, "You can't deactivate your own account.");
  const newPin = pin(body.pin, false);
  const pinHash = newPin ? await hashPin(newPin) : null;
  return tx(db, async () => {
    await db.query(
      `UPDATE users SET name=$1, role=$2, commission_rate=$3, discount_cap_pct=$4, is_active=$5,
              pin_hash = COALESCE($6, pin_hash) WHERE id=$7`,
      [str(body.name, 'Name', { max: 40 }), body.role === 'owner' ? 'owner' : 'staff', rate(body.commission_pct), cap(body.discount_cap_pct), active, pinHash, id],
    );
    // never leave the shop without an active owner
    const { rows: o } = await db.query(`SELECT count(*) AS n FROM users WHERE role='owner' AND is_active`);
    if (!o[0].n) throw new HttpError(400, 'At least one active owner is required.');
    return { ok: true };
  });
});
