import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Undo2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth, useToast } from '../context';
import DateRange, { presetRange, type Preset } from '../components/DateRange';
import SalesList from '../components/SalesList';
import { Badge, Button, Empty, Spinner, Stat } from '../components/ui';
import { money } from '../lib/format';
import type { Sale } from '../lib/types';

export default function Commission() {
  const { user } = useAuth();
  return user!.role === 'owner' ? <OwnerView /> : <StaffView />;
}

function StaffView() {
  const { user } = useAuth();
  const toast = useToast();
  const [sum, setSum] = useState<any>(null);
  const [preset, setPreset] = useState<Preset>('month');
  const [[from, to], setRange] = useState<[string, string]>(presetRange('month'));
  const [sales, setSales] = useState<Sale[] | null>(null);

  useEffect(() => { api('commissions').then(setSum).catch((e) => toast.err(e.message)); }, [toast]);
  useEffect(() => {
    setSales(null);
    api<{ sales: Sale[] }>('sales', { query: { from, to } }).then((r) => setSales(r.sales)).catch((e) => toast.err(e.message));
  }, [from, to, toast]);

  const s = sum?.summary;
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">My sales & commission</h1>
        <p className="text-sm text-ink-mute">You earn {(user!.commission_rate * 100).toFixed(0)}% of the profit on every sale you make.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Earned today" value={money(s?.today)} tone="mint" sub={s ? `${s.today_sales} sale${s.today_sales === 1 ? '' : 's'}` : undefined} />
        <Stat label="Earned this month" value={money(s?.month)} tone="mint" sub={s ? `On ${money(s.month_profit)} profit` : undefined} />
        <Stat label="Waiting to be paid" value={money(s?.unpaid)} />
        <Stat label="Already paid" value={money(s?.paid)} />
      </div>
      <DateRange preset={preset} from={from} to={to} onChange={(p, f, t) => { setPreset(p); setRange([f, t]); }} />
      {!sales ? <Spinner /> : <SalesList sales={sales} />}
    </div>
  );
}

interface Emp { user_id: number; name: string; commission_rate: number; sales_count: number; net_sales: number; profit: number; commission_total: number; unpaid: number; paid: number }

function OwnerView() {
  const toast = useToast();
  const [preset, setPreset] = useState<Preset>('month');
  const [[from, to], setRange] = useState<[string, string]>(presetRange('month'));
  const [rows, setRows] = useState<Emp[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(() => {
    api<{ employees: Emp[] }>('commissions', { query: { from, to } }).then((r) => setRows(r.employees)).catch((e) => toast.err(e.message));
  }, [from, to, toast]);
  useEffect(() => { setRows(null); load(); }, [load]);

  async function mark(e: Emp, status: 'paid' | 'unpaid') {
    const msg = status === 'paid'
      ? `Mark ${money(e.unpaid)} as paid to ${e.name}? A "Commissions" expense will be recorded.`
      : `Mark ${e.name}'s commissions in this period as unpaid again?`;
    if (!confirm(msg)) return;
    setBusy(e.user_id);
    try {
      const r = await api<{ amount: number }>('commissions', { body: { user_id: e.user_id, from, to, status, record_expense: true } });
      toast.ok(status === 'paid' ? `Recorded ${money(r.amount)} paid to ${e.name}` : 'Marked unpaid');
      load();
    } catch (err: any) { toast.err(err.message); } finally { setBusy(null); }
  }

  const total = (k: keyof Emp) => (rows ?? []).reduce((a, r) => a + Number(r[k]), 0);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Staff commissions</h1>
      <DateRange preset={preset} from={from} to={to} onChange={(p, f, t) => { setPreset(p); setRange([f, t]); }} />
      {!rows ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Commission earned" value={money(total('commission_total'))} tone="mint" />
            <Stat label="Still to pay" value={money(total('unpaid'))} tone={total('unpaid') ? 'red' : 'default'} />
            <Stat label="Paid out" value={money(total('paid'))} />
            <Stat label="Profit behind it" value={money(total('profit'))} tone="plum" />
          </div>
          <div className="card overflow-x-auto">
            {rows.length === 0 ? <Empty icon={<BadgeCheck size={40} />} title="No staff yet" /> : (
              <table className="w-full min-w-[720px] text-sm">
                <thead className="text-left text-ink-mute"><tr><th className="p-3">Employee</th><th className="p-3 text-right">Sales</th><th className="p-3 text-right">Net sales</th><th className="p-3 text-right">Profit</th><th className="p-3 text-right">Commission</th><th className="p-3 text-right">Unpaid</th><th className="p-3" /></tr></thead>
                <tbody>{rows.map((e) => (
                  <tr key={e.user_id} className="border-t border-plum-50">
                    <td className="p-3 font-semibold">{e.name} <Badge tone="grey">{(e.commission_rate * 100).toFixed(0)}%</Badge></td>
                    <td className="tabular p-3 text-right">{e.sales_count}</td>
                    <td className="tabular p-3 text-right">{money(e.net_sales)}</td>
                    <td className="tabular p-3 text-right">{money(e.profit)}</td>
                    <td className="tabular p-3 text-right font-semibold text-mint-700">{money(e.commission_total)}</td>
                    <td className="tabular p-3 text-right">{e.unpaid > 0 ? <Badge tone="amber">{money(e.unpaid)}</Badge> : <Badge tone="mint">Settled</Badge>}</td>
                    <td className="whitespace-nowrap p-3 text-right">
                      {e.unpaid > 0 && <Button size="sm" variant="mint" loading={busy === e.user_id} onClick={() => mark(e, 'paid')}><BadgeCheck size={15} /> Mark paid</Button>}
                      {e.paid > 0 && <Button size="sm" variant="ghost" onClick={() => mark(e, 'unpaid')} aria-label="Undo paid"><Undo2 size={15} /></Button>}
                    </td>
                  </tr>))}
                </tbody>
              </table>
            )}
          </div>
          <p className="text-xs text-ink-mute">Marking paid applies to every sale by that person in the date range above and adds a Commissions expense, so Net Operating Profit reflects what you paid out.</p>
        </>
      )}
    </div>
  );
}
