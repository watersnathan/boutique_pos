import { useCallback, useEffect, useMemo, useState } from 'react';
import { Search, Minus, Plus, Trash2, ShoppingBag, ShieldCheck, X, PackageX } from 'lucide-react';
import { api, ApiError } from '../lib/api';
import { useAuth, useToast } from '../context';
import { Badge, Button, Empty, Modal, Spinner } from '../components/ui';
import { PinPad } from '../components/PinPad';
import Receipt from '../components/Receipt';
import { colorHex, CURRENCY, PAYMENT_METHODS } from '../lib/constants';
import { money } from '../lib/format';
import type { PaymentMethod, Product, Sale } from '../lib/types';

interface Line { qty: number; dtype: 'amount' | 'percent'; dvalue: string }
type Sort = 'stock' | 'best' | 'name';

export default function Checkout() {
  const { user } = useAuth();
  const toast = useToast();
  const owner = user!.role === 'owner';
  const [products, setProducts] = useState<Product[] | null>(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('All');
  const [brand, setBrand] = useState('All');
  const [sort, setSort] = useState<Sort>('stock');
  const [cart, setCart] = useState<Record<number, Line>>({});
  const [method, setMethod] = useState<PaymentMethod>('cash');
  const [note, setNote] = useState('');
  const [cartOpen, setCartOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pinAsk, setPinAsk] = useState<string[] | null>(null);
  const [pin, setPin] = useState('');
  const [receipt, setReceipt] = useState<Sale | null>(null);

  const load = useCallback(() => api<{ products: Product[] }>('products').then((r) => setProducts(r.products)).catch((e) => toast.err(e.message)), [toast]);
  useEffect(() => { load(); }, [load]);

  const categories = useMemo(() => ['All', ...Array.from(new Set((products ?? []).map((p) => p.category))).sort()], [products]);
  const brands = useMemo(() => ['All', ...Array.from(new Set((products ?? []).map((p) => p.brand).filter(Boolean))).sort()], [products]);

  const shown = useMemo(() => {
    const tokens = q.toLowerCase().split(/\s+/).filter(Boolean);
    const list = (products ?? []).filter((p) => {
      if (cat !== 'All' && p.category !== cat) return false;
      if (brand !== 'All' && p.brand !== brand) return false;
      const hay = `${p.sku} ${p.name} ${p.brand} ${p.color} ${p.size} ${p.style_detail} ${p.category}`.toLowerCase();
      return tokens.every((t) => hay.includes(t));
    });
    return list.sort((a, b) => {
      if (sort === 'best') return b.sold_qty - a.sold_qty || a.name.localeCompare(b.name);
      if (sort === 'name') return a.name.localeCompare(b.name) || a.size.localeCompare(b.size);
      return Number(b.stock_qty > 0) - Number(a.stock_qty > 0) || a.name.localeCompare(b.name);
    });
  }, [products, q, cat, brand, sort]);

  const lines = useMemo(() => Object.entries(cart).flatMap(([id, l]) => {
    const p = products?.find((x) => x.id === Number(id));
    if (!p) return [];
    const gross = p.selling_price * l.qty;
    const dv = Math.max(0, parseFloat(l.dvalue) || 0);
    const discount = Math.min(gross, l.dtype === 'percent' ? (gross * Math.min(dv, 100)) / 100 : dv);
    const net = gross - discount;
    const pct = gross ? (discount / gross) * 100 : 0;
    const belowCost = owner && p.cost_price != null && net < p.cost_price * l.qty;
    const overCap = !owner && pct > user!.cap_pct + 1e-9;
    return [{ p, l, gross, discount, net, pct, belowCost, overCap, profit: owner && p.cost_price != null ? net - p.cost_price * l.qty : null }];
  }), [cart, products, owner, user]);

  const totals = useMemo(() => ({
    gross: lines.reduce((a, x) => a + x.gross, 0), discount: lines.reduce((a, x) => a + x.discount, 0),
    net: lines.reduce((a, x) => a + x.net, 0), count: lines.reduce((a, x) => a + x.l.qty, 0),
    profit: lines.reduce((a, x) => a + (x.profit ?? 0), 0),
    needsPin: lines.some((x) => x.overCap),
  }), [lines]);

  const add = (p: Product) => {
    if (p.stock_qty <= 0) return;
    setCart((c) => {
      const cur = c[p.id];
      if (cur && cur.qty >= p.stock_qty) { toast.err(`Only ${p.stock_qty} in stock`); return c; }
      return { ...c, [p.id]: cur ? { ...cur, qty: cur.qty + 1 } : { qty: 1, dtype: 'percent', dvalue: '' } };
    });
  };
  const setLine = (id: number, patch: Partial<Line>) => setCart((c) => ({ ...c, [id]: { ...c[id], ...patch } }));
  const bump = (p: Product, d: number) => {
    const next = (cart[p.id]?.qty ?? 0) + d;
    if (next <= 0) return setCart((c) => { const n = { ...c }; delete n[p.id]; return n; });
    if (next > p.stock_qty) return toast.err(`Only ${p.stock_qty} in stock`);
    setLine(p.id, { qty: next });
  };

  async function submit(overridePin?: string) {
    setBusy(true);
    try {
      const r = await api<{ sale: Sale }>('checkout', {
        body: {
          payment_method: method, customer_note: note, override_pin: overridePin,
          items: lines.map((x) => ({ product_id: x.p.id, qty: x.l.qty, discount_type: x.l.dtype, discount_value: parseFloat(x.l.dvalue) || 0 })),
        },
      });
      setReceipt(r.sale); setCart({}); setNote(''); setCartOpen(false); setPinAsk(null); setPin('');
      toast.ok(`Sale ${r.sale.receipt_no} saved`);
      load();
    } catch (e) {
      const err = e as ApiError;
      if (err.data?.code === 'OVERRIDE_REQUIRED') { setPinAsk(err.data.reasons ?? []); setPin(''); }
      else { toast.err(err.message); if (err.data?.code === 'INSUFFICIENT_STOCK') load(); if (err.data?.code === 'BAD_OVERRIDE_PIN') setPin(''); }
    } finally { setBusy(false); }
  }

  const cartPanel = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4">
        <h2 className="min-w-0 flex-1 text-lg font-bold">Current sale</h2>
        <div className="flex shrink-0 items-center gap-3">
          {lines.length > 0 && <button onClick={() => setCart({})} className="text-sm font-medium text-red-600">Clear</button>}
          {cartOpen && <button type="button" onClick={() => setCartOpen(false)} className="text-sm font-semibold text-plum-700">Close</button>}
        </div>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-3">
        {lines.length === 0 && <Empty icon={<ShoppingBag size={40} />} title="Nothing here yet" text="Tap an item to add it to this sale." />}
        {lines.map(({ p, l, gross, discount, net, overCap, belowCost, profit }) => (
          <div key={p.id} className="rounded-xl border border-plum-100 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-semibold">{p.name}</div>
                <div className="text-xs text-ink-mute">{[p.brand, p.style_detail, p.size, p.color].filter(Boolean).join(' · ')}</div>
              </div>
              <button onClick={() => setCart((c) => { const n = { ...c }; delete n[p.id]; return n; })} aria-label="Remove" className="p-1 text-ink-mute hover:text-red-600"><Trash2 size={16} /></button>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <div className="flex items-center gap-1 rounded-lg bg-plum-50">
                <button onClick={() => bump(p, -1)} className="p-2" aria-label="Less"><Minus size={16} /></button>
                <span className="tabular w-7 text-center font-bold">{l.qty}</span>
                <button onClick={() => bump(p, 1)} className="p-2" aria-label="More"><Plus size={16} /></button>
              </div>
              <div className="text-right">
                {discount > 0 && <div className="tabular text-xs text-ink-mute line-through">{money(gross)}</div>}
                <div className="tabular font-bold">{money(net)}</div>
              </div>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-xs font-semibold text-ink-mute">Discount</span>
              <input inputMode="decimal" value={l.dvalue} onChange={(e) => setLine(p.id, { dvalue: e.target.value.replace(/[^\d.]/g, '') })}
                placeholder="0" className="input !w-24 !px-2.5 !py-1.5 text-right" aria-label="Discount" />
              <div className="inline-flex rounded-lg bg-plum-50 p-0.5 text-xs font-bold">
                {(['percent', 'amount'] as const).map((t) => (
                  <button key={t} onClick={() => setLine(p.id, { dtype: t })} className={`rounded-md px-2.5 py-1.5 ${l.dtype === t ? 'bg-white text-plum-700 shadow-sm' : 'text-ink-mute'}`}>{t === 'percent' ? '%' : CURRENCY}</button>
                ))}
              </div>
            </div>
            {overCap && <div className="mt-2 flex items-center gap-1 text-xs font-medium text-amber-700"><ShieldCheck size={14} /> Above your {user!.cap_pct}% limit. Owner PIN needed.</div>}
            {belowCost && <div className="mt-2 text-xs font-medium text-red-600">Below cost price.</div>}
            {owner && profit != null && <div className="mt-1 text-xs text-ink-mute">Profit on line: {money(profit)}</div>}
          </div>
        ))}
      </div>
      {lines.length > 0 && (
        <div className="space-y-3 border-t border-plum-50 p-4">
          <div className="grid grid-cols-2 gap-2">
            {PAYMENT_METHODS.map((m) => (
              <button key={m.id} onClick={() => setMethod(m.id)}
                className={`rounded-xl border px-3 py-2 text-sm font-semibold ${method === m.id ? 'border-plum-700 bg-plum-700 text-white' : 'border-plum-100 text-ink-soft hover:bg-plum-50'}`}>{m.label}</button>
            ))}
          </div>
          <input className="input" placeholder="Customer note (optional)" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} />
          <div className="space-y-1 text-sm">
            {totals.discount > 0 && <>
              <div className="flex justify-between text-ink-soft"><span>Subtotal</span><span className="tabular">{money(totals.gross)}</span></div>
              <div className="flex justify-between text-ink-soft"><span>Discounts</span><span className="tabular">-{money(totals.discount)}</span></div>
            </>}
            <div className="flex items-baseline justify-between"><span className="font-semibold">Total · {totals.count} item{totals.count === 1 ? '' : 's'}</span><span className="tabular font-display text-2xl font-bold">{money(totals.net)}</span></div>
          </div>
          <Button size="lg" className="w-full" variant="mint" loading={busy} onClick={() => (totals.needsPin ? (setPinAsk(['Discount is above your limit.']), setPin('')) : submit())}>Complete sale</Button>
        </div>
      )}
    </div>
  );

  if (!products) return <Spinner />;

  return (
    <div className="lg:grid lg:grid-cols-[1fr_380px] lg:gap-5">
      <div className="min-w-0 pb-24 lg:pb-0">
        <div className="sticky top-0 z-10 -mx-4 space-y-3 bg-paper/95 px-4 pb-3 pt-1 backdrop-blur lg:-mx-0 lg:px-0">
          <div className="relative">
            <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-mute" />
            <input className="input !pl-10 !py-3" placeholder="Search SKU, name, brand, color or size…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
            {q && <button onClick={() => setQ('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-mute" aria-label="Clear search"><X size={18} /></button>}
          </div>
          <Pills items={categories} value={cat} onChange={setCat} />
          {brands.length > 2 && <Pills items={brands} value={brand} onChange={setBrand} small />}
          <div className="flex items-center gap-2 text-sm">
            <span className="text-ink-mute">Sort</span>
            {([['stock', 'In stock first'], ['best', 'Best selling'], ['name', 'Name']] as const).map(([id, label]) => (
              <button key={id} onClick={() => setSort(id)} className={`rounded-lg px-2.5 py-1 font-semibold ${sort === id ? 'bg-plum-100 text-plum-800' : 'text-ink-soft hover:bg-plum-50'}`}>{label}</button>
            ))}
            <span className="ml-auto text-ink-mute">{shown.length} items</span>
          </div>
        </div>

        {shown.length === 0 ? <Empty icon={<PackageX size={40} />} title="No matching items" text="Try fewer words, or clear the category and brand filters." /> : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {shown.map((p) => {
              const out = p.stock_qty <= 0;
              const low = !out && p.stock_qty <= p.low_stock_threshold;
              const inCart = cart[p.id]?.qty;
              return (
                <button key={p.id} onClick={() => add(p)} disabled={out}
                  className={`card relative overflow-hidden pl-4 pr-3 py-3 text-left transition active:scale-[.98] ${out ? 'opacity-50' : 'hover:shadow-lg'} ${inCart ? 'ring-2 ring-plum-600' : ''}`}>
                  <span className="absolute inset-y-0 left-0 w-2.5" style={{ background: colorHex(p.color) }} aria-hidden />
                  <div className="flex items-start justify-between gap-1">
                    <div className="line-clamp-2 text-[15px] font-semibold leading-snug">{p.name}</div>
                    {inCart && <span className="rounded-full bg-plum-700 px-2 text-xs font-bold text-white">{inCart}</span>}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {p.brand && <Badge>{p.brand}</Badge>}
                    {p.style_detail && <Badge tone="grey">{p.style_detail}</Badge>}
                    {p.size && <Badge tone="grey">Size {p.size}</Badge>}
                    {p.color && <Badge tone="grey">{p.color}</Badge>}
                  </div>
                  <div className="mt-2 flex items-end justify-between">
                    <span className="tabular font-display text-lg font-bold">{money(p.selling_price)}</span>
                    {out ? <Badge tone="red">Sold out</Badge> : <Badge tone={low ? 'amber' : 'mint'}>{p.stock_qty} left</Badge>}
                  </div>
                  <div className="mt-1 text-[11px] text-ink-mute">{p.sku}</div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* desktop / tablet cart */}
      <aside className="card sticky top-4 hidden h-[calc(100vh-2rem)] lg:block">{cartPanel}</aside>

      {/* phone cart bar + sheet */}
      {lines.length > 0 && !cartOpen && (
        <button onClick={() => setCartOpen(true)} className="fixed inset-x-3 bottom-[4.5rem] z-30 flex items-center justify-between rounded-2xl bg-plum-700 px-5 py-3.5 text-white shadow-xl lg:hidden">
          <span className="flex items-center gap-2 font-semibold"><ShoppingBag size={18} /> {totals.count} item{totals.count === 1 ? '' : 's'}</span>
          <span className="tabular font-display text-lg font-bold">{money(totals.net)}</span>
        </button>
      )}
      {cartOpen && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end bg-ink/50 lg:hidden" onMouseDown={(e) => e.target === e.currentTarget && setCartOpen(false)}>
          <div className="relative h-[88vh] rounded-t-3xl bg-white">
            {cartPanel}
          </div>
        </div>
      )}

      {pinAsk && (
        <Modal title="Owner / Manager approval" onClose={() => setPinAsk(null)}>
          <p className="mb-1 text-sm text-ink-soft">This sale needs an owner PIN before it can be saved:</p>
          <ul className="mb-4 list-disc pl-5 text-sm text-ink-soft">{pinAsk.map((r, i) => <li key={i}>{r}</li>)}</ul>
          <PinPad value={pin} onChange={setPin} onSubmit={() => submit(pin)} submitLabel="Approve & complete sale" busy={busy} />
        </Modal>
      )}
      {receipt && <Receipt sale={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

function Pills({ items, value, onChange, small }: { items: string[]; value: string; onChange: (v: string) => void; small?: boolean }) {
  return (
    <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-0.5 lg:mx-0 lg:px-0">
      {items.map((i) => (
        <button key={i} onClick={() => onChange(i)}
          className={`shrink-0 rounded-full border font-semibold transition ${small ? 'px-3 py-1 text-xs' : 'px-4 py-1.5 text-sm'} ${value === i ? 'border-plum-700 bg-plum-700 text-white' : 'border-plum-100 bg-white text-ink-soft hover:bg-plum-50'}`}>{i}</button>
      ))}
    </div>
  );
}
