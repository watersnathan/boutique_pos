import { useCallback, useEffect, useState } from 'react';
import { Printer, Trash2, Plus, Wallet } from 'lucide-react';
import { api } from '../lib/api';
import { useToast } from '../context';
import DateRange, { presetRange, type Preset } from '../components/DateRange';
import { Badge, Button, Empty, Field, Segmented, Spinner, Stat } from '../components/ui';
import { EXPENSE_CATEGORIES, methodLabel, SHOP_NAME } from '../lib/constants';
import { money, plain, shortDate, todayStr } from '../lib/format';
import type { Expense } from '../lib/types';

interface Report {
  totals: { sales_count: number; gross_revenue: number; discounts: number; net_sales: number; cogs: number; gross_profit: number; commissions: number; commissions_unpaid: number; expenses: number; net_operating_profit: number };
  by_method: { method: string; count: number; net: number }[];
  daily: { date: string; net: number; profit: number; sales: number }[];
  top_products: { name: string; detail: string; qty: number; net: number; profit: number }[];
  by_category: { category: string; net: number; profit: number }[];
}

export default function Accounting() {
  const toast = useToast();
  const [tab, setTab] = useState<'overview' | 'expenses'>('overview');
  const [preset, setPreset] = useState<Preset>('today');
  const [[from, to], setRange] = useState<[string, string]>(presetRange('today'));
  const [rep, setRep] = useState<Report | null>(null);
  const [exp, setExp] = useState<Expense[] | null>(null);
  const [form, setForm] = useState({ expense_date: todayStr(), category: 'Rent', description: '', amount: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Report>('reports', { query: { view: 'summary', from, to } }).then(setRep).catch((e) => toast.err(e.message));
    api<{ expenses: Expense[] }>('expenses', { query: { from, to } }).then((r) => setExp(r.expenses)).catch((e) => toast.err(e.message));
  }, [from, to, toast]);
  useEffect(() => { setRep(null); setExp(null); load(); }, [load]);

  async function addExpense() {
    setBusy(true);
    try {
      await api('expenses', { body: { ...form, amount: Number(form.amount) } });
      toast.ok('Expense saved'); setForm({ ...form, description: '', amount: '' }); load();
    } catch (e: any) { toast.err(e.message); } finally { setBusy(false); }
  }
  async function del(id: number) {
    if (!confirm('Delete this expense?')) return;
    try { await api('expenses', { method: 'DELETE', query: { id } }); load(); } catch (e: any) { toast.err(e.message); }
  }

  const t = rep?.totals;
  const maxDay = Math.max(1, ...(rep?.daily ?? []).map((d) => d.net));
  const period = from === to ? from : `${from} to ${to}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <h1 className="text-2xl font-bold">Accounting</h1>
        <Button variant="secondary" onClick={() => window.print()}><Printer size={16} /> Print summary</Button>
      </div>
      <div className="flex flex-wrap items-center gap-3 no-print">
        <Segmented value={tab} onChange={setTab} options={[{ id: 'overview', label: 'Overview & shift summary' }, { id: 'expenses', label: 'Expenses' }]} />
        <DateRange preset={preset} from={from} to={to} onChange={(p, f, t2) => { setPreset(p); setRange([f, t2]); }} />
      </div>

      {tab === 'overview' && (!rep || !t ? <Spinner /> : (
        <div id="print-area" className="space-y-4">
          <div className="hidden print:block"><b>{SHOP_NAME}</b> · Summary for {period}</div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Gross revenue" value={money(t.gross_revenue)} sub={`${t.sales_count} sales`} />
            <Stat label="Discounts given" value={money(t.discounts)} />
            <Stat label="Net sales" value={money(t.net_sales)} tone="plum" />
            <Stat label="Cost of goods sold" value={money(t.cogs)} />
            <Stat label="Gross profit" value={money(t.gross_profit)} tone="plum" />
            <Stat label="Operating expenses" value={money(t.expenses)} />
            <Stat label="Net operating profit" value={money(t.net_operating_profit)} tone={t.net_operating_profit < 0 ? 'red' : 'mint'} sub="Gross profit − expenses" />
            <Stat label="Commissions earned" value={money(t.commissions)} sub={`${money(t.commissions_unpaid)} still unpaid`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="card p-4">
              <h2 className="mb-3 font-bold">Payments received</h2>
              {rep.by_method.length === 0 ? <Empty icon={<Wallet size={32} />} title="No payments in this period" /> : rep.by_method.map((m) => (
                <div key={m.method} className="flex items-center justify-between border-t border-plum-50 py-2 first:border-0">
                  <span>{methodLabel(m.method)} <span className="text-xs text-ink-mute">· {m.count} sales</span></span>
                  <span className="tabular font-semibold">{money(m.net)}</span>
                </div>
              ))}
            </div>
            <div className="card p-4">
              <h2 className="mb-3 font-bold">Best sellers</h2>
              {rep.top_products.length === 0 ? <div className="py-6 text-center text-sm text-ink-mute">Nothing sold yet.</div> : rep.top_products.map((p, i) => (
                <div key={i} className="flex items-center justify-between gap-3 border-t border-plum-50 py-2 first:border-0">
                  <span className="min-w-0 truncate">{p.name} <span className="text-xs text-ink-mute">{p.detail}</span></span>
                  <span className="tabular shrink-0 text-sm"><b>{plain(p.qty)}</b> sold · {money(p.net)}</span>
                </div>
              ))}
            </div>
          </div>

          {rep.daily.length > 1 && (
            <div className="card p-4">
              <h2 className="mb-3 font-bold">Daily net sales</h2>
              <div className="flex h-40 items-end gap-1.5 overflow-x-auto">
                {rep.daily.map((d) => (
                  <div key={d.date} className="flex min-w-[28px] flex-1 flex-col items-center justify-end gap-1" title={`${d.date}: ${money(d.net)} (profit ${money(d.profit)})`}>
                    <div className="w-full rounded-t-md bg-plum-600" style={{ height: `${Math.max(3, (d.net / maxDay) * 120)}px` }} />
                    <span className="text-[10px] text-ink-mute">{shortDate(d.date)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {rep.by_category.length > 0 && (
            <div className="card p-4">
              <h2 className="mb-3 font-bold">By category</h2>
              {rep.by_category.map((c) => (
                <div key={c.category} className="flex justify-between border-t border-plum-50 py-2 first:border-0">
                  <span>{c.category}</span><span className="tabular text-sm">{money(c.net)} · profit <b>{money(c.profit)}</b></span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {tab === 'expenses' && (
        <>
          <div className="card grid items-end gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[150px_170px_1fr_150px_auto]">
            <Field label="Date"><input type="date" className="input" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} /></Field>
            <Field label="Category">
              <select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{EXPENSE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
            </Field>
            <Field label="Description"><input className="input" value={form.description} maxLength={200} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="e.g. June shop rent" /></Field>
            <Field label="Amount"><input className="input" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
            <Button loading={busy} disabled={!Number(form.amount)} onClick={addExpense}><Plus size={16} /> Add</Button>
          </div>
          <div className="card overflow-x-auto">
            {!exp ? <Spinner /> : exp.length === 0 ? <Empty icon={<Wallet size={40} />} title="No expenses in this period" text="Log rent, packaging, transport and other shop costs above." /> : (
              <table className="w-full min-w-[560px] text-sm">
                <thead className="text-left text-ink-mute"><tr><th className="p-3">Date</th><th className="p-3">Category</th><th className="p-3">Description</th><th className="p-3 text-right">Amount</th><th className="p-3" /></tr></thead>
                <tbody>{exp.map((e) => (
                  <tr key={e.id} className="border-t border-plum-50">
                    <td className="p-3">{e.expense_date}</td><td className="p-3"><Badge tone={e.category === 'Commissions' ? 'mint' : 'plum'}>{e.category}</Badge></td>
                    <td className="p-3 text-ink-soft">{e.description}</td><td className="tabular p-3 text-right font-semibold">{money(e.amount)}</td>
                    <td className="p-3 text-right"><button onClick={() => del(e.id)} aria-label="Delete expense" className="p-1 text-ink-mute hover:text-red-600"><Trash2 size={16} /></button></td>
                  </tr>))}
                </tbody>
                <tfoot><tr className="border-t border-plum-100 font-bold"><td className="p-3" colSpan={3}>Total</td><td className="tabular p-3 text-right">{money(exp.reduce((a, e) => a + e.amount, 0))}</td><td /></tr></tfoot>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
