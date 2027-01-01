import { useState } from 'react';
import { ChevronDown, Receipt as ReceiptIcon } from 'lucide-react';
import { Badge, Empty } from './ui';
import Receipt from './Receipt';
import { api } from '../lib/api';
import { useToast } from '../context';
import { money, dateTime } from '../lib/format';
import { methodLabel } from '../lib/constants';
import type { Sale } from '../lib/types';

/** Expandable sales list: item breakdown, discount, profit and commission per sale. */
export default function SalesList({ sales, showStaff, showProfit = false, onVoided }: { sales: Sale[]; showStaff?: boolean; showProfit?: boolean; onVoided?: () => void }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const voidSale = async (id: number) => {
    setBusy(true);
    try {
      const r = await api<{ commission_was_paid: boolean }>('sales', { body: { id, reason } });
      toast.ok(r.commission_was_paid ? 'Sale voided. Its commission was already paid: recover it from the staff member.' : 'Sale voided and stock restored');
      setReason('');
      onVoided?.();
    } catch (e: any) { toast.err(e.message); } finally { setBusy(false); }
  };
  const [open, setOpen] = useState<number | null>(null);
  const [receipt, setReceipt] = useState<Sale | null>(null);
  if (!sales.length) return <div className="card"><Empty icon={<ReceiptIcon size={40} />} title="No sales in this period" text="Sales appear here as soon as they are completed." /></div>;
  return (
    <div className="card divide-y divide-plum-50">
      {sales.map((s) => (
        <div key={s.id}>
          <button onClick={() => { setOpen(open === s.id ? null : s.id); setReason(''); }} className="flex w-full items-center gap-3 p-4 text-left hover:bg-plum-50/50">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{s.receipt_no}</span>
                <Badge tone="grey">{methodLabel(s.payment_method)}</Badge>
                {s.voided_at && <Badge tone="amber">VOIDED: {s.void_reason}</Badge>}
                {showStaff && <Badge>{s.staff_name}</Badge>}
                {s.discount_total > 0 && <Badge tone="amber">-{money(s.discount_total)} off</Badge>}
              </div>
              <div className="text-xs text-ink-mute">{dateTime(s.created_at)} · {s.items.reduce((a, i) => a + i.qty, 0)} items</div>
            </div>
            <div className="text-right">
              <div className="tabular font-bold">{money(s.net_total)}</div>
              <div className="tabular text-xs font-semibold text-mint-700">Commission {money(s.commission_total)}</div>
            </div>
            <ChevronDown size={18} className={`shrink-0 text-ink-mute transition ${open === s.id ? 'rotate-180' : ''}`} />
          </button>
          {open === s.id && (
            <div className="bg-plum-50/40 px-4 pb-4">
              <div className="-mx-4 overflow-x-auto px-4">
                <table className="w-full min-w-[560px] text-sm">
                  <thead className="text-left text-xs text-ink-mute"><tr><th className="py-2">Item</th><th className="py-2 text-right">Qty</th><th className="py-2 text-right">Discount</th><th className="py-2 text-right">Net</th>{showProfit && <th className="py-2 text-right">Profit</th>}<th className="py-2 text-right">Commission</th></tr></thead>
                  <tbody>{s.items.map((i) => (
                    <tr key={i.id} className="border-t border-plum-100/60 align-top">
                      <td className="py-2 pr-2 font-medium">{i.name}<div className="text-xs font-normal text-ink-mute">{i.detail}</div></td>
                      <td className="tabular py-2 text-right">{i.qty}</td>
                      <td className="tabular py-2 text-right">{i.discount_amount > 0 ? `-${money(i.discount_amount)}` : '—'}</td>
                      <td className="tabular py-2 text-right">{money(i.net_line_total)}</td>
                      {showProfit && <td className="tabular py-2 text-right">{money(i.line_profit)}</td>}
                      <td className="tabular py-2 text-right font-semibold text-mint-700">{money(i.line_commission)}</td>
                    </tr>))}
                  </tbody>
                </table>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <div>{showProfit && <>Sale profit <b className="tabular">{money(s.profit_total)}</b> · </>}Commission <b className="tabular text-mint-700">{money(s.commission_total)}</b> <Badge tone={s.commission_status === 'paid' ? 'mint' : 'amber'}>{s.commission_status}</Badge></div>
                <button className="font-semibold text-plum-700 underline" onClick={() => setReceipt(s)}>View receipt</button>
              </div>
              {onVoided && !s.voided_at && (
                <div className="mt-3 flex gap-2">
                  <input className="input" placeholder="Reason for voiding (return, mistake…)" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} />
                  <button className="shrink-0 font-semibold text-plum-700 underline disabled:opacity-40" disabled={busy || !reason.trim()} onClick={() => voidSale(s.id)}>Void sale</button>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
      {receipt && <Receipt sale={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}
