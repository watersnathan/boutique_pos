import { Printer, Share2, MessageCircle, TrendingUp } from 'lucide-react';
import { Modal, Button, Badge } from './ui';
import { money, longDateTime } from '../lib/format';
import { methodLabel, SHOP_NAME } from '../lib/constants';
import { useAuth, useToast } from '../context';
import type { Sale } from '../lib/types';

function summaryText(s: Sale) {
  const lines = s.items.map((i) => `${i.qty} x ${i.name} (${i.detail}) = ${money(i.net_line_total)}`);
  return [`${SHOP_NAME} receipt ${s.receipt_no}`, longDateTime(s.created_at), '', ...lines, '',
    s.discount_total > 0 ? `Discount: -${money(s.discount_total)}` : '', `TOTAL: ${money(s.net_total)} (${methodLabel(s.payment_method)})`, 'Thank you!']
    .filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}

export default function Receipt({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const mine = user?.id === sale.user_id || user?.role === 'owner';
  const text = summaryText(sale);

  async function share() {
    try {
      if (navigator.share) await navigator.share({ title: `Receipt ${sale.receipt_no}`, text });
      else { await navigator.clipboard.writeText(text); toast.ok('Receipt copied'); }
    } catch { /* cancelled */ }
  }

  return (
    <Modal title={`Receipt ${sale.receipt_no}`} onClose={onClose}
      footer={<>
        <Button variant="secondary" onClick={share}><Share2 size={16} /> Share</Button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-xl border border-plum-100 px-4 py-2.5 text-[15px] font-semibold text-mint-700 hover:bg-mint-50"><MessageCircle size={16} /> WhatsApp</a>
        <Button onClick={() => window.print()}><Printer size={16} /> Print</Button>
      </>}>
      <div id="print-area" className="mx-auto max-w-sm rounded-xl border border-dashed border-plum-200 bg-white p-5 text-[13px] leading-relaxed text-black">
        <div className="text-center">
          <img src="/logo.jpeg" alt="Boutique logo" className="mx-auto mb-2 h-16 w-16 rounded-lg object-contain" />
          <div className="font-display text-lg font-bold">{SHOP_NAME}</div>
          <div>{longDateTime(sale.created_at)}</div>
          <div>Receipt {sale.receipt_no} · Served by {sale.staff_name}</div>
        </div>
        <div className="my-3 border-t border-dashed border-black/40" />
        {sale.items.map((i) => (
          <div key={i.id} className="mb-2">
            <div className="flex justify-between gap-3 font-semibold"><span>{i.qty} × {i.name}</span><span className="tabular">{money(i.gross_line_total)}</span></div>
            <div className="text-black/60">{i.detail}</div>
            {i.discount_amount > 0 && <div className="flex justify-between text-black/70"><span>Discount</span><span className="tabular">-{money(i.discount_amount)}</span></div>}
          </div>
        ))}
        <div className="my-3 border-t border-dashed border-black/40" />
        {sale.discount_total > 0 && <>
          <Row l="Subtotal" r={money(sale.gross_total)} />
          <Row l="Discounts" r={`-${money(sale.discount_total)}`} />
        </>}
        <div className="flex justify-between text-base font-bold"><span>TOTAL</span><span className="tabular">{money(sale.net_total)}</span></div>
        <Row l="Paid by" r={methodLabel(sale.payment_method)} />
        {sale.customer_note && <div className="mt-2 text-black/60">Note: {sale.customer_note}</div>}
        <div className="mt-4 text-center">Thank you for shopping with us!</div>
      </div>

      {mine && (
        <div className="no-print mx-auto mt-4 max-w-sm rounded-xl bg-mint-50 p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-bold text-mint-700"><TrendingUp size={16} /> {user?.role === 'owner' && user.id !== sale.user_id ? `${sale.staff_name}'s earnings` : 'Your earnings on this sale'}</div>
          <div className={`grid ${user?.role === 'owner' ? 'grid-cols-2' : 'grid-cols-1'} gap-3 text-sm`}>
            {user?.role === 'owner' && <div><div className="text-ink-mute">Net profit</div><div className="tabular font-bold">{money(sale.profit_total)}</div></div>}
            <div><div className="text-ink-mute">Commission</div><div className="tabular font-bold text-mint-700">{money(sale.commission_total)}</div></div>
          </div>
          <Badge tone={sale.commission_status === 'paid' ? 'mint' : 'amber'} className="mt-2">{sale.commission_status === 'paid' ? 'Paid out' : 'Unpaid'}</Badge>
        </div>
      )}
    </Modal>
  );
}
const Row = ({ l, r }: { l: string; r: string }) => <div className="flex justify-between"><span>{l}</span><span className="tabular">{r}</span></div>;
