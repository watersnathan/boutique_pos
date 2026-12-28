import pg from 'pg';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

/** The request shape Vercel's Node.js runtime passes to a function. */
export type ApiRequest = IncomingMessage & { query: Record<string, string | string[] | undefined>; body?: unknown };
export type ApiHandler = (req: ApiRequest, res: ServerResponse) => Promise<void>;

// NUMERIC -> number, BIGINT (counts/sums) -> number
pg.types.setTypeParser(1700, (v) => parseFloat(v));
pg.types.setTypeParser(20, (v) => parseInt(v, 10));

export type Role = 'owner' | 'staff';
export interface AuthUser {
  id: number;
  name: string;
  role: Role;
  commission_rate: number;
  discount_cap_pct: number | null;
}

export class HttpError extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) {
    super(message);
  }
}

export const hashPin = (pin: string) => bcrypt.hash(pin, 10);
export const verifyPin = (pin: string, hash: string) => bcrypt.compare(pin, hash);

export const TZ = process.env.SHOP_TZ || 'Africa/Kampala';
export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Set by the Neon integration on Vercel (POSTGRES_URL is the older name). */
const dbUrl = () => process.env.DATABASE_URL || process.env.POSTGRES_URL;

/** One short-lived connection per invocation, always closed (keeps Neon usage minimal). */
export async function withDb<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const url = dbUrl();
  if (!url) throw new HttpError(500, 'Database is not configured. Set DATABASE_URL.');
  const local = /localhost|127\.0\.0\.1/.test(url);
  const client = new pg.Client({
    connectionString: url,
    ssl: local ? false : { rejectUnauthorized: true },
    connectionTimeoutMillis: 8000,
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end().catch(() => undefined);
  }
}

export async function tx<T>(c: pg.Client, fn: () => Promise<T>): Promise<T> {
  await c.query('BEGIN');
  try {
    const out = await fn();
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => undefined);
    throw e;
  }
}

// ---------- signed session tokens (HMAC-SHA256, no extra deps) ----------
const b64 = (b: Buffer | string) => Buffer.from(b).toString('base64url');
function secret() {
  const s = process.env.JWT_SECRET;
  if (!s || s.length < 16) throw new HttpError(500, 'JWT_SECRET is missing or too short.');
  return s;
}
export function signToken(userId: number, hours = 12) {
  const payload = b64(JSON.stringify({ uid: userId, exp: Date.now() + hours * 3600_000 }));
  const sig = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function readToken(token: string): number | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expect = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(expect);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const { uid, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return typeof uid === 'number' && exp > Date.now() ? uid : null;
  } catch {
    return null;
  }
}

export async function authenticate(db: pg.Client, req: ApiRequest): Promise<AuthUser> {
  const h = req.headers.authorization || '';
  const uid = h.startsWith('Bearer ') ? readToken(h.slice(7)) : null;
  if (!uid) throw new HttpError(401, 'Please sign in again.');
  const { rows } = await db.query(
    'SELECT id, name, role, commission_rate, discount_cap_pct FROM users WHERE id=$1 AND is_active',
    [uid],
  );
  if (!rows[0]) throw new HttpError(401, 'Account is inactive.');
  return rows[0] as AuthUser;
}

// ---------- PIN throttling: 5 failures / 10 min per (user, kind) ----------
/** Counts the attempt before the PIN is checked, so parallel guesses can't slip past the limit. */
export async function claimPinAttempt(db: pg.Client, userId: number, kind: string) {
  await db.query('INSERT INTO pin_failures (user_id, kind) VALUES ($1,$2)', [userId, kind]);
  const { rows } = await db.query(
    `SELECT count(*) AS n FROM pin_failures WHERE user_id=$1 AND kind=$2 AND created_at > now() - interval '10 minutes'`,
    [userId, kind],
  );
  if (rows[0].n > 5) throw new HttpError(429, 'Too many wrong PINs. Wait 10 minutes and try again.');
}
export async function clearPinFailures(db: pg.Client, userId: number, kind: string) {
  await db.query('DELETE FROM pin_failures WHERE user_id=$1 AND kind=$2', [userId, kind]);
}

/** Verifies an Owner/Manager PIN server-side. Returns the approving owner's id, or throws. */
export async function verifyOwnerPin(db: pg.Client, actor: AuthUser, pin: string): Promise<number> {
  if (!/^\d{4,8}$/.test(pin || '')) throw new HttpError(400, 'Enter the owner PIN (4–8 digits).');
  await claimPinAttempt(db, actor.id, 'override');
  const { rows } = await db.query(
    `SELECT id, pin_hash FROM users WHERE role='owner' AND is_active ORDER BY id`,
  );
  let approvedOwner: number | undefined;
  for (const owner of rows) {
    if (await verifyPin(pin, owner.pin_hash)) {
      approvedOwner = owner.id as number;
      break;
    }
  }
  if (!approvedOwner) {
    throw new HttpError(403, 'Wrong owner PIN.', { code: 'BAD_OVERRIDE_PIN' });
  }
  await clearPinFailures(db, actor.id, 'override');
  return approvedOwner;
}

// ---------- handler wrapper ----------
export interface Ctx {
  db: pg.Client;
  user: AuthUser;
  req: ApiRequest;
  body: any;
  q: Record<string, string>;
  method: string;
}
interface Opts {
  roles?: Role[];
  methods?: string[];
  public?: boolean; // skip auth (login endpoint only)
}

export function api(opts: Opts, fn: (ctx: Ctx) => Promise<unknown>): ApiHandler {
  return async (req, res) => {
    const send = (status: number, data: unknown) => {
      res.statusCode = status;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(data));
    };
    try {
      const method = (req.method ?? 'GET').toUpperCase();
      if (opts.methods && !opts.methods.includes(method)) throw new HttpError(405, 'Method not allowed');
      let body: any = {};
      try {
        // Vercel parses JSON lazily: reading req.body throws if it is malformed.
        const raw = req.body;
        if (raw) body = typeof raw === 'string' ? JSON.parse(raw) : raw;
      } catch {
        throw new HttpError(400, 'Invalid JSON body');
      }
      const q: Record<string, string> = {};
      for (const [k, v] of Object.entries(req.query ?? {})) q[k] = String(Array.isArray(v) ? v[0] : v ?? '');
      const result = await withDb(async (db) => {
        let user = undefined as unknown as AuthUser;
        if (!opts.public) {
          user = await authenticate(db, req);
          if (opts.roles && !opts.roles.includes(user.role)) throw new HttpError(403, 'Owner/Manager access required.');
        }
        return fn({ db, user, req, body, q, method });
      });
      send(200, result ?? { ok: true });
    } catch (e: any) {
      if (e instanceof HttpError) return send(e.status, { error: e.message, ...e.extra });
      if (e?.code === '23505') return send(409, { error: 'That value already exists (duplicate SKU?).' });
      console.error(e);
      send(500, { error: 'Server error. Please try again.' });
    }
  };
}

// ---------- shared helpers ----------
export const num = (v: unknown, field: string, { min = 0, int = false } = {}) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || (int && !Number.isInteger(n))) throw new HttpError(400, `Invalid ${field}.`);
  return n;
};
export const str = (v: unknown, field: string, { required = true, max = 120 } = {}) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if (required && !s) throw new HttpError(400, `${field} is required.`);
  if (s.length > max) throw new HttpError(400, `${field} is too long.`);
  return s;
};
export const isDate = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Load sales with their line items. Staff never see unit_cost. */
export async function loadSales(
  db: pg.Client,
  where: string,
  params: unknown[],
  user: AuthUser,
  limit = 300,
) {
  const { rows } = await db.query(
    `SELECT s.*, u.name AS staff_name,
            (s.created_at AT TIME ZONE '${TZ}')::date::text AS sale_date,
            COALESCE((SELECT json_agg(i ORDER BY i.id) FROM sale_items i WHERE i.sale_id = s.id), '[]') AS items
       FROM sales s JOIN users u ON u.id = s.user_id
      ${where} ORDER BY s.created_at DESC LIMIT ${limit}`,
    params,
  );
  if (user.role !== 'owner') {
    for (const s of rows) for (const i of s.items) delete i.unit_cost;
  }
  return rows;
}
