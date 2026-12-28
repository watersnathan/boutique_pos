# Boutique POS

Stock, sales, accounting and commission system for a clothing boutique.
React + Vite + TypeScript + Tailwind (UI) · Vercel Functions (Node/TypeScript) · Neon PostgreSQL (`pg` driver).

## What's inside

```
boutique_pos/
├─ vercel.json                   framework + function region
├─ schema.sql                    full PostgreSQL schema (applied on every Vercel deploy)
├─ seed.sql                      optional demo data (19 products, 3 users)
├─ api/                          each file is one endpoint: api/sales.ts -> /api/sales
│  ├─ _db.ts                     connection, transactions, sessions, PIN throttling, helpers
│  ├─ auth/pin.ts                sign-in, first-run owner setup, owner-PIN override check, change PIN
│  ├─ products.ts                catalogue + add/edit/hide (cost price only sent to owner)
│  ├─ restock.ts                 new delivery / stocktake adjustment (owner)
│  ├─ checkout.ts                the sale: one transaction, row locks, discounts, profit, commission
│  ├─ sales.ts                   sales + line items (staff see only their own)
│  ├─ commissions.ts             staff summary; owner per-employee table; mark paid/unpaid
│  ├─ expenses.ts                operating expenses (owner)
│  ├─ reports.ts                 accounting summary, payments by method, inventory valuation, low/dead stock
│  └─ users.ts                   team members, PINs, commission %, discount limits (owner)
├─ shared/sku.ts                 SKU builder used by both form preview and server
├─ scripts/db-init.mjs           runs schema.sql / seed.sql on any Postgres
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

## 1. Deploy to Vercel

1. Push the project to GitHub. In Vercel choose **Add New → Project** and import it.
2. In the project, open **Storage**, add **Neon** (Postgres) and connect it. Pick the **Frankfurt** region
   to match `regions` in `vercel.json`. This sets `DATABASE_URL` for you.
3. Under **Settings → Environment Variables** add:
   - `JWT_SECRET` (generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `SHOP_TZ` = `Africa/Kampala`
   - `VITE_SHOP_NAME`, `VITE_CURRENCY` = `UGX`, `VITE_SHOP_TZ` = `Africa/Kampala`
4. **Redeploy.** The build creates the tables, then builds the app.
5. Open the site and **create the owner account immediately** (the first visitor on an empty database can claim it).

Vercel's Hobby plan is for non-commercial use only, so a live shop needs the Pro plan.

Preview deployments use whatever database is connected to the Preview environment. Give Preview its own
Neon branch so test sales don't land in the shop's real records.

## 2. Run it locally

Needs Node.js 22.

```powershell
npm install
npm install -g vercel
vercel link
vercel env pull .env      # or copy .env.example to .env and fill it in
npm run db:init           # creates tables (db:seed adds demo data: use a test database)
vercel dev                # http://localhost:3000
```

`npm run dev` starts only the screens, without `/api`.

### First sign-in

- **Empty database:** the sign-in screen shows "Create the owner account". Enter your name and a PIN. Do this right after deploying.
- **With demo data (`seed.sql`):** Owner `1234`, Amina `1111`, Grace `2222`. Change them in **Team** before real use.

### Test a checkout

1. Sign in as **Amina** (staff). On **Checkout**, tap *Classic Oxford Shirt (M)* twice, enter `5` (%) as the discount, choose *Cash*, **Complete sale**.
   Expect: total 123,500 · receipt appears with "Your earnings": profit 67,500, commission 3,375.
2. Add the same shirt with a `30` % discount → the **Owner PIN** screen appears. A wrong PIN is refused; the owner PIN (`1234` in demo) completes it.
3. Open **My commission**: today/month totals, unpaid total, and each sale with its items, discount, profit and commission.
4. Sign in as **Owner**: **Inventory** (valuation, low stock, dead stock, add/restock), **Commissions** (mark Amina paid → a "Commissions" expense is created), **Accounting** (gross revenue, discounts, COGS, gross profit, expenses, net operating profit, payments by method; *Print summary* for the end-of-day sheet).
5. Print/share: on any receipt use **Print** (80 mm friendly), **Share** or **WhatsApp**.

## 3. Custom domain

Vercel → project → **Settings → Domains** → add your domain and create the DNS record Vercel shows.
HTTPS is issued automatically.

## 4. Notes & next steps

- Prices are stored as `numeric(12,2)`; display uses `VITE_CURRENCY` (UGX shows no decimals).
- "Today" and daily reports use `SHOP_TZ`, so late-evening sales land on the right day.
- Hiding a product keeps its sales history; products are never hard-deleted.
- Not included (easy additions): partial returns, barcode scanner input, multi-branch stock, customer accounts.
- Sign-in shows staff names so tablets are quick to use. For extra privacy on a public domain, use 6–8 digit PINs (wrong tries are rate-limited).
