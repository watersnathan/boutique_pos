# Boutique POS

Stock, sales, accounting and commission system for a clothing boutique.
React + Vite + TypeScript + Tailwind (UI) · Netlify Functions (Node/TypeScript) · Netlify Database (PostgreSQL, `pg` driver).

## What's inside

```
boutique_pos/
├─ netlify.toml                  build, functions dir, /api/* redirects
├─ schema.sql                    full PostgreSQL schema (same SQL as the migration below)
├─ seed.sql                      optional demo data (19 products, 3 users)
├─ netlify/
│  ├─ database/migrations/       20261214000000_init_boutique.sql  (applied automatically on deploy)
│  └─ functions/
│     ├─ _db.ts                  connection, transactions, sessions, PIN throttling, helpers
│     ├─ auth-pin.ts             sign-in, first-run owner setup, owner-PIN override check, change PIN
│     ├─ products.ts             catalogue + add/edit/hide (cost price only sent to owner)
│     ├─ restock.ts              new delivery / stocktake adjustment (owner)
│     ├─ checkout.ts             the sale: one transaction, row locks, discounts, profit, commission
│     ├─ sales.ts                sales + line items (staff see only their own)
│     ├─ commissions.ts          staff summary; owner per-employee table; mark paid/unpaid
│     ├─ expenses.ts             operating expenses (owner)
│     ├─ reports.ts              accounting summary, payments by method, inventory valuation, low/dead stock
│     └─ users.ts                team members, PINs, commission %, discount limits (owner)
├─ shared/sku.ts                 SKU builder used by both form preview and server
├─ scripts/db-init.mjs           runs schema.sql / seed.sql on any Postgres (optional)
└─ src/                          React app (checkout, inventory, sales, commissions, accounting, team)
```

## How the money is calculated (per line, server-side)

```
gross_line_total = unit_selling_price * qty
net_line_total   = gross_line_total - discount_amount
line_profit      = net_line_total - (unit_cost * qty)
line_commission  = max(0, line_profit * commission_rate)     // default 5%, never negative
```

Checkout runs inside `BEGIN … COMMIT`, locks the product rows with `SELECT … FOR UPDATE`
(ordered by id, so no deadlocks), rejects overselling, then writes the sale, line items,
stock deduction and stock movement. Any error rolls the whole sale back.

**Discount control.** Staff may discount up to their limit (per-person, else the shop default, 10% to start).
If a line exceeds it, or the net price falls below cost, the server answers `OVERRIDE_REQUIRED`;
the screen asks for an Owner/Manager PIN, which is verified on the server (bcrypt in the server code,
5 wrong tries → 10-minute lock). The approving owner is stored on the sale (`override_by`).
Owners can discount freely.

---

## 1. Run it locally

**Prerequisites:** Node.js 20.6+ (https://nodejs.org), Git optional, and the Netlify CLI:

```powershell
npm install -g netlify-cli
```

> Tip: OneDrive syncs every file in `node_modules`, which is slow. After installing, right-click
> `node_modules` → "Free up space", or keep the project outside OneDrive (e.g. `C:\dev\boutique_pos`).

```powershell
cd C:\Users\watab\OneDrive\Desktop\boutique_pos
npm install
copy .env.example .env
```

Edit `.env`: set `JWT_SECRET` to a long random string (generate one with
`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`),
and set `VITE_SHOP_NAME` / `VITE_CURRENCY`.

### Option A: Netlify Database (recommended)

```powershell
netlify login
netlify link            # or: netlify init   (creates the site)
netlify database init   # installs/configures Netlify Database for this project (choose raw SQL, not Drizzle)
netlify dev             # starts the app on http://localhost:8888 with a local Postgres
```

In a second terminal, apply the schema to the local database:

```powershell
netlify database migrations apply
```

When prompted by `netlify database init` to scaffold a starter migration, you can skip or delete it:
this project already ships `netlify/database/migrations/20261214000000_init_boutique.sql`.

### Option B: your own Postgres (Docker, Neon, Supabase…)

Put the URL in `.env` as `DATABASE_URL=postgres://…`, then:

```powershell
npm run db:init         # creates tables
npm run db:seed         # optional: demo products + users
netlify dev
```

### First sign-in

- **Empty database:** the sign-in screen shows "Create the owner account". Enter your name and a PIN. Do this right after deploying.
- **With demo data (`seed.sql`):** Owner `1234`, Amina `1111`, Grace `2222`. Change them in **Team** before real use.

## 2. Test a checkout

1. Sign in as **Amina** (staff). On **Checkout**, tap *Classic Oxford Shirt (M)* twice, enter `5` (%) as the discount, choose *Cash*, **Complete sale**.
   Expect: total 123,500 · receipt appears with "Your earnings": profit 67,500, commission 3,375.
2. Add the same shirt with a `30` % discount → the **Owner PIN** screen appears. A wrong PIN is refused; the owner PIN (`1234` in demo) completes it.
3. Open **My commission**: today/month totals, unpaid total, and each sale with its items, discount, profit and commission.
4. Sign in as **Owner**: **Inventory** (valuation, low stock, dead stock, add/restock), **Commissions** (mark Amina paid → a "Commissions" expense is created), **Accounting** (gross revenue, discounts, COGS, gross profit, expenses, net operating profit, payments by method; *Print summary* for the end-of-day sheet).
5. Print/share: on any receipt use **Print** (80 mm friendly), **Share** or **WhatsApp**.

## 3. Deploy to Netlify

```powershell
git init && git add . && git commit -m "Boutique POS"      # push to GitHub/GitLab (recommended)
netlify init                                               # connect repo + create the site (first time only)
```

Set the environment variables (Site configuration → Environment variables, or CLI):

```powershell
netlify env:set JWT_SECRET "<your long random string>"
netlify env:set SHOP_TZ "Africa/Kampala"
netlify env:set VITE_SHOP_NAME "Your Boutique"
netlify env:set VITE_CURRENCY "UGX"
netlify env:set VITE_SHOP_TZ "Africa/Kampala"
```

(`VITE_*` values are baked in at build time, so redeploy after changing them.)

Deploy: push to your Git branch, or run `netlify deploy --prod --build`.
Netlify provisions the database and applies `netlify/database/migrations/*` before publishing.
Open the site and **create the owner account immediately** (the first visitor on an empty database can claim it).

Add staff under **Team**, set the discount limit and each person's commission %.

## 4. Custom domain

Netlify → Domain management → **Add a domain** → enter `shop.yourdomain.com` (or the apex domain).
- If Netlify DNS manages your domain it configures records for you.
- Otherwise add the CNAME (subdomain) or A/ALIAS record Netlify shows at your registrar.
HTTPS (Let's Encrypt) is issued automatically after DNS propagates.

## 5. Keeping Netlify usage low

- Each function call opens **one** short-lived connection and always closes it (`finally { client.end() }`).
- The catalogue is loaded once per Checkout visit and filtered in the browser, so searching costs no calls.
- Reports are computed with a handful of aggregate queries, only when the owner opens Accounting.

## 6. Notes & next steps

- Prices are stored as `numeric(12,2)`; display uses `VITE_CURRENCY` (UGX shows no decimals).
- "Today" and daily reports use `SHOP_TZ`, so late-evening sales land on the right day.
- Hiding a product keeps its sales history; products are never hard-deleted.
- Not included (easy additions): sale voids/returns, barcode scanner input, multi-branch stock, customer accounts.
- Sign-in shows staff names so tablets are quick to use. For extra privacy on a public domain, use 6–8 digit PINs (wrong tries are rate-limited).
