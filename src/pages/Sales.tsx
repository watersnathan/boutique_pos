import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { useAuth, useToast } from '../context';
import DateRange, { presetRange, type Preset } from '../components/DateRange';
import SalesList from '../components/SalesList';
import { Spinner, Stat } from '../components/ui';
import { money } from '../lib/format';
import type { Sale } from '../lib/types';

export default function Sales() {
  const { user } = useAuth();
  const toast = useToast();
  const owner = user!.role === 'owner';
  const [preset, setPreset] = useState<Preset>('today');
  const [[from, to], setRange] = useState<[string, string]>(presetRange('today'));
  const [staff, setStaff] = useState('');
  const [staffList, setStaffList] = useState<{ id: number; name: string }[]>([]);
  const [sales, setSales] = useState<Sale[] | null>(null);

  useEffect(() => { if (owner) api<{ users: any[] }>('auth/pin').then((r) => setStaffList(r.users)).catch(() => undefined); }, [owner]);
  const load = useCallback(() => {
    setSales(null);
    api<{ sales: Sale[] }>('sales', { query: { from, to, user_id: staff } }).then((r) => setSales(r.sales)).catch((e) => toast.err(e.message));
  }, [from, to, staff, toast]);
  useEffect(() => { load(); }, [load]);

  const live = (sales ?? []).filter((s) => !s.voided_at);
  const exportCsv = () => {
    // Prefix formula characters so spreadsheet apps treat typed text as text.
    const cell = (v: unknown) => `"${String(v ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['Receipt', 'Date', 'Staff', 'Payment', 'Gross', 'Discount', 'Net', 'Profit', 'Commission', 'Voided'],
      ...(sales ?? []).map((s) => [s.receipt_no, s.sale_date, s.staff_name, s.payment_method, s.gross_total, s.discount_total, s.net_total, s.profit_total, s.commission_total, s.voided_at ? 'yes' : ''])];
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
    a.download = `sales_${from}_${to}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const sum = (k: keyof Sale) => live.reduce((a, s) => a + (Number(s[k]) || 0), 0);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{owner ? 'Sales' : 'My sales'}</h1>
      <div className="flex flex-wrap items-center gap-3">
        <DateRange preset={preset} from={from} to={to} onChange={(p, f, t) => { setPreset(p); setRange([f, t]); }} />
        {owner && (
          <select className="input !w-auto" value={staff} onChange={(e) => setStaff(e.target.value)} aria-label="Staff">
            <option value="">All staff</option>
            {staffList.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
        )}
        {owner && !!sales?.length && <button className="font-semibold text-plum-700 underline" onClick={exportCsv}>Export CSV</button>}
      </div>
      {!sales ? <Spinner /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Sales" value={String(live.length)} />
            <Stat label="Net sales" value={money(sum('net_total'))} />
            {owner && <Stat label="Profit" value={money(sum('profit_total'))} tone="plum" />}
            <Stat label="Commission" value={money(sum('commission_total'))} tone="mint" />
          </div>
          <SalesList sales={sales} showStaff={owner} showProfit={owner} onVoided={owner ? load : undefined} />
        </>
      )}
    </div>
  );
}
