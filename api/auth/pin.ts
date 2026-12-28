import type { Client } from 'pg';
import { api, authenticate, signToken, claimPinAttempt, clearPinFailures, verifyOwnerPin, hashPin, verifyPin, HttpError, str } from '../_db.js';

// GET            -> list of active users for the sign-in screen (no auth)
// GET ?me=1      -> current user (auth)
// POST {user_id, pin}                    -> sign in
// POST {action:'verify_override', pin}   -> check an Owner/Manager PIN (auth)
// POST {action:'change_pin', old_pin, new_pin} -> change own PIN (auth)
async function withCap<T extends { discount_cap_pct: number | null }>(db: Client, u: T) {
  const { rows } = await db.query(`SELECT value FROM settings WHERE key='default_staff_discount_pct'`);
  return { ...u, cap_pct: u.discount_cap_pct ?? parseFloat(rows[0]?.value ?? '10') };
}

export default api({ public: true, methods: ['GET', 'POST'] }, async ({ db, req, body, q, method }) => {
  if (method === 'GET') {
    if (q.me) {
      const u = await authenticate(db, req);
      return { user: await withCap(db, u) };
    }
    const { rows } = await db.query(`SELECT id, name, role FROM users WHERE is_active ORDER BY role DESC, name`);
    const { rows: n } = await db.query(`SELECT count(*) AS n FROM users`);
    return { users: rows, needs_setup: n[0].n === 0 };
  }

  if (body.action === 'setup') {
    // First-run only: creates the owner account when no users exist yet.
    const pin = String(body.pin ?? '');
    if (!/^\d{4,8}$/.test(pin)) throw new HttpError(400, 'PIN must be 4–8 digits.');
    const pinHash = await hashPin(pin);
    const { rows } = await db.query(
      `INSERT INTO users (name, role, pin_hash) SELECT $1, 'owner', $2
        WHERE NOT EXISTS (SELECT 1 FROM users) RETURNING id, name, role, commission_rate, discount_cap_pct`,
      [str(body.name, 'Name', { max: 40 }), pinHash],
    );
    if (!rows[0]) throw new HttpError(403, 'This shop is already set up.');
    return { token: signToken(rows[0].id), user: await withCap(db, rows[0]) };
  }

  if (body.action === 'verify_override') {
    const actor = await authenticate(db, req);
    const approvedBy = await verifyOwnerPin(db, actor, String(body.pin ?? ''));
    return { ok: true, approved_by: approvedBy };
  }

  if (body.action === 'change_pin') {
    const me = await authenticate(db, req);
    const next = str(body.new_pin, 'New PIN', { max: 8 });
    if (!/^\d{4,8}$/.test(next)) throw new HttpError(400, 'New PIN must be 4–8 digits.');
    await claimPinAttempt(db, me.id, 'change_pin');
    const { rows } = await db.query(`SELECT pin_hash FROM users WHERE id=$1`, [me.id]);
    if (!rows[0] || !(await verifyPin(String(body.old_pin ?? ''), rows[0].pin_hash))) {
      throw new HttpError(403, 'Current PIN is wrong.');
    }
    await clearPinFailures(db, me.id, 'change_pin');
    const pinHash = await hashPin(next);
    await db.query(`UPDATE users SET pin_hash=$1 WHERE id=$2`, [pinHash, me.id]);
    return { ok: true };
  }

  // sign in
  const userId = Number(body.user_id);
  const pin = String(body.pin ?? '');
  if (!Number.isInteger(userId) || !/^\d{4,8}$/.test(pin)) throw new HttpError(400, 'Choose your name and enter your PIN.');
  await claimPinAttempt(db, userId, 'login');
  const { rows } = await db.query(
    `SELECT id, name, role, commission_rate, discount_cap_pct, pin_hash FROM users
      WHERE id=$1 AND is_active`,
    [userId],
  );
  if (!rows[0] || !(await verifyPin(pin, rows[0].pin_hash))) {
    throw new HttpError(401, 'Wrong PIN.');
  }
  await clearPinFailures(db, userId, 'login');
  const { pin_hash: _pinHash, ...user } = rows[0];
  return { token: signToken(userId), user: await withCap(db, user) };
});
