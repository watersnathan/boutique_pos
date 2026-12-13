import { useState } from 'react';
import { Button, Modal, Segmented, Field } from './ui';
import { api } from '../lib/api';
import { useToast } from '../context';
import type { Product } from '../lib/types';

export default function RestockModal({ product, onClose, onSaved }: { product: Product; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<'restock' | 'adjust'>('restock');
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const n = parseInt(qty, 10);
  const after = Number.isFinite(n) ? (mode === 'restock' ? product.stock_qty + n : n) : null;

  async function save() {
    setBusy(true);
    try {
      await api('restock', { body: { product_id: product.id, mode, qty: n, note, new_cost_price: mode === 'restock' ? cost : '' } });
      toast.ok(mode === 'restock' ? 'Stock added' : 'Stock count saved');
      onSaved(); onClose();
    } catch (e: any) { toast.err(e.message); } finally { setBusy(false); }
  }

  return (
    <Modal title="Update stock" onClose={onClose}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!Number.isFinite(n) || (mode === 'restock' && n < 1)} onClick={save}>{mode === 'restock' ? 'Add to stock' : 'Save count'}</Button></>}>
      <div className="space-y-4">
        <div>
          <div className="font-semibold">{product.name}</div>
          <div className="text-sm text-ink-mute">{[product.brand, product.style_detail, product.size, product.color].filter(Boolean).join(' · ')} · {product.sku}</div>
          <div className="mt-1 text-sm">In stock now: <b>{product.stock_qty}</b></div>
        </div>
        <Segmented value={mode} onChange={setMode} options={[{ id: 'restock', label: 'New delivery' }, { id: 'adjust', label: 'Stocktake (set count)' }]} />
        <Field label={mode === 'restock' ? 'Units received' : 'Counted on the shelf'} hint={after != null ? `Stock will be ${after}` : undefined}>
          <input autoFocus className="input" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ''))} />
        </Field>
        {mode === 'restock' && (
          <Field label="New cost price (optional)" hint={`Currently ${product.cost_price ?? 0}. Only affects future sales.`}>
            <input className="input" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value.replace(/[^\d.]/g, ''))} />
          </Field>
        )}
        <Field label="Note"><input className="input" value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} placeholder={mode === 'restock' ? 'Supplier / invoice' : 'Reason (damaged, miscount…)'} /></Field>
      </div>
    </Modal>
  );
}
