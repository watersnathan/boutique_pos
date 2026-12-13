import { useMemo, useState } from 'react';
import { Button, ChipSelect, Field, Modal } from './ui';
import { api } from '../lib/api';
import { useToast } from '../context';
import { buildSku } from '../../shared/sku';
import { BASE_BRANDS, CATEGORIES, COLORS, SIZES, SLEEVES, colorHex } from '../lib/constants';
import type { Product } from '../lib/types';

const blank = { name: '', category: '', brand: '', style_detail: '', color: '', size: '', cost_price: '', selling_price: '', stock_qty: '', low_stock_threshold: '3', sku: '' };

export default function ProductForm({ product, knownBrands, onClose, onSaved }: {
  product?: Product; knownBrands: string[]; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const editing = !!product;
  const [f, setF] = useState(() => product ? {
    name: product.name, category: product.category, brand: product.brand, style_detail: product.style_detail, color: product.color,
    size: product.size, cost_price: String(product.cost_price ?? ''), selling_price: String(product.selling_price),
    stock_qty: String(product.stock_qty), low_stock_threshold: String(product.low_stock_threshold), sku: product.sku,
  } : blank);
  const [skuManual, setSkuManual] = useState(editing);
  const [nameManual, setNameManual] = useState(editing);
  const [busy, setBusy] = useState(false);
  const brands = useMemo(() => Array.from(new Set([...BASE_BRANDS, ...knownBrands])).sort(), [knownBrands]);

  const autoSku = buildSku(f);
  const autoName = [f.brand, f.style_detail, f.category.replace(/s$/, '')].filter(Boolean).join(' ');
  const set = (k: keyof typeof blank) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const skuShown = skuManual ? f.sku : autoSku;
  const nameShown = nameManual ? f.name : autoName;
  const margin = Number(f.selling_price) > 0 ? ((Number(f.selling_price) - Number(f.cost_price || 0)) / Number(f.selling_price)) * 100 : 0;

  async function save(another: boolean) {
    setBusy(true);
    try {
      const body = { ...f, name: nameShown, sku: skuShown, id: product?.id, is_active: product?.is_active ?? true };
      await api('products', { method: editing ? 'PUT' : 'POST', body });
      toast.ok(editing ? 'Product updated' : `Saved ${skuShown}`);
      onSaved();
      if (another) {
        // keep what the variants share; clear what changes between sizes/colours
        setF((p) => ({ ...p, size: '', color: '', stock_qty: '', sku: '' }));
        setSkuManual(false);
      } else onClose();
    } catch (e: any) { toast.err(e.message); } finally { setBusy(false); }
  }

  return (
    <Modal wide title={editing ? 'Edit product' : 'Add product'} onClose={onClose}
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        {!editing && <Button variant="secondary" loading={busy} onClick={() => save(true)}>Save & add another variant</Button>}
        <Button loading={busy} onClick={() => save(false)}>{editing ? 'Save changes' : 'Save product'}</Button>
      </>}>
      <div className="space-y-5">
        <Field label="Category"><ChipSelect value={f.category} onChange={set('category')} options={CATEGORIES} /></Field>
        <Field label="Brand"><ChipSelect value={f.brand} onChange={set('brand')} options={brands} /></Field>
        <Field label="Sleeve / style" hint="Optional. Leave empty for shoes and accessories."><ChipSelect value={f.style_detail} onChange={set('style_detail')} options={SLEEVES} /></Field>
        <Field label="Size"><ChipSelect value={f.size} onChange={set('size')} options={SIZES} /></Field>
        <Field label="Color"><ChipSelect value={f.color} onChange={set('color')} options={COLORS} swatch={colorHex} /></Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Name" hint={nameManual ? undefined : 'Built from brand, style and category. Type to change it.'}>
            <input className="input" value={nameShown} onChange={(e) => { setNameManual(true); set('name')(e.target.value); }} placeholder="e.g. Satin Slip Dress" />
          </Field>
          <Field label="SKU" hint={skuManual ? 'Custom SKU. Clear it to go back to automatic.' : 'Live preview from the attributes above. Type to override.'}>
            <input className="input font-mono uppercase" value={skuShown} onChange={(e) => { const v = e.target.value; setSkuManual(v !== ''); set('sku')(v); }} />
          </Field>
          <Field label="Cost price"><input className="input" inputMode="decimal" value={f.cost_price} onChange={(e) => set('cost_price')(e.target.value.replace(/[^\d.]/g, ''))} /></Field>
          <Field label="Selling price" hint={f.selling_price ? `Margin ${margin.toFixed(0)}%` : undefined}>
            <input className="input" inputMode="decimal" value={f.selling_price} onChange={(e) => set('selling_price')(e.target.value.replace(/[^\d.]/g, ''))} />
          </Field>
          {!editing && <Field label="Opening stock"><input className="input" inputMode="numeric" value={f.stock_qty} onChange={(e) => set('stock_qty')(e.target.value.replace(/\D/g, ''))} /></Field>}
          <Field label="Low-stock alert at"><input className="input" inputMode="numeric" value={f.low_stock_threshold} onChange={(e) => set('low_stock_threshold')(e.target.value.replace(/\D/g, ''))} /></Field>
        </div>
      </div>
    </Modal>
  );
}
