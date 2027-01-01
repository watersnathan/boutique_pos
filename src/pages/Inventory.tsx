import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, PackagePlus, Pencil, Trash2, AlertTriangle, Hourglass, Boxes } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../context';
import { Badge, Button, Empty, Segmented, Spinner, Stat } from '../components/ui';
import ProductForm from '../components/ProductForm';
import RestockModal from '../components/RestockModal';
import { money, plain } from '../lib/format';
import type { Product } from '../lib/types';

interface Inv {
  valuation: { units: number; skus: number; cost_value: number; retail_value: number };
  low_stock: { id: number }[];
  dead_stock: { id: number; sku: string; name: string; brand: string; size: string; color: string; stock_qty: number; tied_up: number; last_sold: string | null }[];
}

export default function Inventory() {
  const toast = useToast();
  const [products, setProducts] = useState<Product[] | null>(null);
  const [inv, setInv] = useState<Inv | null>(null);
  const [tab, setTab] = useState<'all' | 'low' | 'dead'>('all');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<{ product?: Product } | null>(null);
  const [restock, setRestock] = useState<Product | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const load = useCallback(() => {
    api<{ products: Product[] }>('products', { query: { include_inactive: 1 } }).then((r) => setProducts(r.products)).catch((e) => toast.err(e.message));
    api<Inv>('reports', { query: { view: 'inventory' } }).then(setInv).catch(() => undefined);
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const lowIds = useMemo(() => new Set(inv?.low_stock.map((l) => l.id)), [inv]);
  const rows = useMemo(() => {
    const t = q.toLowerCase().split(/\s+/).filter(Boolean);
    return (products ?? []).filter((p) => {
      if (tab === 'low' && !(p.is_active && p.stock_qty <= p.low_stock_threshold)) return false;
      const hay = `${p.sku} ${p.name} ${p.brand} ${p.color} ${p.size} ${p.style_detail} ${p.category}`.toLowerCase();
      return t.every((x) => hay.includes(x));
    });
  }, [products, q, tab]);

  async function toggleActive(p: Product) {
    try { await api('products', { method: 'PUT', body: { ...p, is_active: !p.is_active } }); load(); toast.ok(p.is_active ? 'Hidden from checkout' : 'Back on sale'); }
    catch (e: any) { toast.err(e.message); }
  }

  async function deleteProduct(p: Product) {
    if (!window.confirm(`Permanently delete "${p.name}" (${p.sku})? Products with sales history cannot be deleted; hide them instead.`)) return;
    setDeletingId(p.id);
    try {
      await api('products', { method: 'DELETE', query: { id: p.id } });
      toast.ok('Product deleted');
      load();
    } catch (e) {
      toast.err(e instanceof Error ? e.message : 'Could not delete product.');
    } finally {
      setDeletingId(null);
    }
  }

  if (!products) return <Spinner />;
  const v = inv?.valuation;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Inventory</h1>
        <Button onClick={() => setForm({})}><Plus size={18} /> Add product</Button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Stock at cost" value={money(v?.cost_value)} sub={`${plain(v?.units)} units · ${plain(v?.skus)} variants`} />
        <Stat label="Stock at retail" value={money(v?.retail_value)} tone="plum" sub={v ? `Potential margin ${money(v.retail_value - v.cost_value)}` : undefined} />
        <Stat label="Low or out of stock" value={String(inv?.low_stock.length ?? 0)} tone={inv?.low_stock.length ? 'red' : 'default'} sub="At or below alert level" />
        <Stat label="Slow movers" value={String(inv?.dead_stock.length ?? 0)} sub="Not sold in 60+ days" />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={tab} onChange={setTab} options={[{ id: 'all', label: 'All items' }, { id: 'low', label: 'Low stock' }, { id: 'dead', label: 'Dead stock' }]} />
        {tab !== 'dead' && (
          <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-mute" />
            <input className="input !pl-9" placeholder="Search inventory…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        )}
      </div>

      {tab === 'dead' ? (
        <div className="card overflow-x-auto">
          {inv?.dead_stock.length ? (
            <table className="w-full text-sm">
              <thead className="text-left text-ink-mute"><tr><th className="p-3">Item</th><th className="p-3">SKU</th><th className="p-3 text-right">Units</th><th className="p-3 text-right">Cash tied up</th><th className="p-3">Last sold</th></tr></thead>
              <tbody>{inv.dead_stock.map((d) => (
                <tr key={d.id} className="border-t border-plum-50">
                  <td className="p-3 font-medium">{d.name}<div className="text-xs text-ink-mute">{[d.brand, d.size, d.color].filter(Boolean).join(' · ')}</div></td>
                  <td className="p-3 font-mono text-xs">{d.sku}</td><td className="tabular p-3 text-right">{d.stock_qty}</td>
                  <td className="tabular p-3 text-right font-semibold">{money(d.tied_up)}</td><td className="p-3">{d.last_sold ?? 'Never'}</td>
                </tr>))}</tbody>
            </table>
          ) : <Empty icon={<Hourglass size={40} />} title="No dead stock" text="Everything in stock has sold in the last 60 days." />}
        </div>
      ) : (
        <div className="card overflow-x-auto">
          {rows.length === 0 ? <Empty icon={<Boxes size={40} />} title={tab === 'low' ? 'Nothing is running low' : 'No products found'} text={tab === 'all' ? 'Add your first product to start selling.' : undefined} /> : (
            <table className="w-full min-w-[760px] text-sm">
              <thead className="text-left text-ink-mute">
                <tr><th className="p-3">Item</th><th className="p-3">Variant</th><th className="p-3 text-right">Cost</th><th className="p-3 text-right">Price</th><th className="p-3 text-right">Margin</th><th className="p-3 text-right">Stock</th><th className="p-3" /></tr>
              </thead>
              <tbody>
                {rows.map((p) => {
                  const low = p.is_active && p.stock_qty <= p.low_stock_threshold;
                  const margin = p.selling_price ? ((p.selling_price - (p.cost_price ?? 0)) / p.selling_price) * 100 : 0;
                  return (
                    <tr key={p.id} className={`border-t border-plum-50 ${p.is_active ? '' : 'opacity-50'}`}>
                      <td className="p-3"><div className="font-semibold">{p.name}</div><div className="font-mono text-xs text-ink-mute">{p.sku}</div></td>
                      <td className="p-3"><div className="flex flex-wrap gap-1">{[p.brand, p.style_detail, p.size, p.color].filter(Boolean).map((x) => <Badge key={x} tone="grey">{x}</Badge>)}</div></td>
                      <td className="tabular p-3 text-right">{money(p.cost_price)}</td>
                      <td className="tabular p-3 text-right font-semibold">{money(p.selling_price)}</td>
                      <td className="tabular p-3 text-right">{margin.toFixed(0)}%</td>
                      <td className="p-3 text-right">
                        <Badge tone={p.stock_qty === 0 ? 'red' : lowIds.has(p.id) || low ? 'amber' : 'mint'}>{p.stock_qty === 0 ? 'Out' : p.stock_qty}</Badge>
                        {low && p.stock_qty > 0 && <AlertTriangle size={14} className="ml-1 inline text-amber-600" aria-label="Low stock" />}
                      </td>
                      <td className="whitespace-nowrap p-3 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button size="sm" variant="secondary" onClick={() => setRestock(p)}><PackagePlus size={15} /> Stock</Button>
                          <Button size="sm" variant="ghost" onClick={() => setForm({ product: p })} aria-label={`Edit ${p.name}`} title="Edit"><Pencil size={15} /></Button>
                          <Button size="sm" variant="ghost" onClick={() => deleteProduct(p)} loading={deletingId === p.id} disabled={deletingId !== null} aria-label={`Delete ${p.name}`} title="Delete" className="text-red-600 hover:bg-red-50 hover:text-red-700"><Trash2 size={15} /></Button>
                          <Button size="sm" variant="ghost" onClick={() => toggleActive(p)}>{p.is_active ? 'Hide' : 'Show'}</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {form && <ProductForm product={form.product} knownBrands={(products ?? []).map((p) => p.brand).filter(Boolean)} onClose={() => setForm(null)} onSaved={load} />}
      {restock && <RestockModal product={restock} onClose={() => setRestock(null)} onSaved={load} />}
    </div>
  );
}
