import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { X, Loader2, Plus } from 'lucide-react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'mint';
const V: Record<Variant, string> = {
  primary: 'bg-plum-700 text-white hover:bg-plum-800 shadow-sm',
  secondary: 'bg-white text-ink border border-plum-100 hover:bg-plum-50',
  ghost: 'text-ink-soft hover:bg-plum-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  mint: 'bg-mint-600 text-white hover:bg-mint-700 shadow-sm',
};
export function Button({ variant = 'primary', size = 'md', loading, className = '', children, disabled, ...p }:
  ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; loading?: boolean }) {
  const s = size === 'sm' ? 'px-3 py-1.5 text-sm' : size === 'lg' ? 'px-5 py-3.5 text-base' : 'px-4 py-2.5 text-[15px]';
  return (
    <button {...p} disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition active:scale-[.98] disabled:cursor-not-allowed disabled:opacity-50 ${V[variant]} ${s} ${className}`}>
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

export function Badge({ tone = 'plum', children, className = '' }: { tone?: 'plum' | 'mint' | 'amber' | 'red' | 'grey'; children: ReactNode; className?: string }) {
  const t = { plum: 'bg-plum-50 text-plum-700', mint: 'bg-mint-50 text-mint-700', amber: 'bg-amber-100 text-amber-800', red: 'bg-red-100 text-red-700', grey: 'bg-slate-100 text-slate-600' }[tone];
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${t} ${className}`}>{children}</span>;
}

export function Modal({ title, onClose, children, wide, footer }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean; footer?: ReactNode }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 backdrop-blur-[2px] sm:items-center sm:p-4 no-print" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title}
        className={`flex max-h-[94vh] w-full flex-col rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-plum-50 px-5 py-4">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-ink-mute hover:bg-plum-50"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-plum-50 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {hint && <p className="mt-1 text-xs text-ink-mute">{hint}</p>}
    </div>
  );
}

/** Quick-select chips with an "Other" box, so naming stays consistent but new values are still possible. */
export function ChipSelect({ value, onChange, options, allowOther = true, swatch }: {
  value: string; onChange: (v: string) => void; options: string[]; allowOther?: boolean; swatch?: (v: string) => string;
}) {
  const [other, setOther] = useState(false);
  const custom = value && !options.includes(value);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button type="button" key={o} onClick={() => { setOther(false); onChange(value === o ? '' : o); }}
          className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition ${value === o ? 'border-plum-700 bg-plum-700 text-white' : 'border-plum-100 bg-white text-ink-soft hover:bg-plum-50'}`}>
          {swatch && <span className="h-3 w-3 rounded-full ring-1 ring-black/15" style={{ background: swatch(o) }} />}
          {o}
        </button>
      ))}
      {allowOther && (other || custom ? (
        <input autoFocus={other && !custom} className="input !w-36 !rounded-full !py-1.5" placeholder="Type new…" value={custom ? value : undefined}
          onChange={(e) => onChange(e.target.value)} onBlur={() => !value && setOther(false)} />
      ) : (
        <button type="button" onClick={() => setOther(true)} className="flex items-center gap-1 rounded-full border border-dashed border-plum-200 px-3 py-1.5 text-sm text-plum-700 hover:bg-plum-50">
          <Plus size={14} /> Other
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, sub, tone = 'default' }: { label: string; value: string; sub?: string; tone?: 'default' | 'mint' | 'plum' | 'red' }) {
  const c = { default: 'text-ink', mint: 'text-mint-700', plum: 'text-plum-700', red: 'text-red-600' }[tone];
  return (
    <div className="card p-4">
      <div className="text-sm font-medium text-ink-mute">{label}</div>
      <div className={`tabular mt-1 font-display text-2xl font-bold ${c}`}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-ink-mute">{sub}</div>}
    </div>
  );
}

export function Empty({ icon, title, text }: { icon: ReactNode; title: string; text?: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-14 text-center text-ink-mute">
      <div className="text-plum-200">{icon}</div>
      <div className="font-semibold text-ink-soft">{title}</div>
      {text && <div className="max-w-xs text-sm">{text}</div>}
    </div>
  );
}

export const Spinner = () => <div className="flex justify-center py-16 text-plum-600"><Loader2 className="animate-spin" /></div>;

export function RangePicker({ from, to, onChange }: { from: string; to: string; onChange: (f: string, t: string) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input type="date" className="input !w-auto" value={from} max={to} onChange={(e) => onChange(e.target.value, to)} aria-label="From date" />
      <span className="text-ink-mute">to</span>
      <input type="date" className="input !w-auto" value={to} min={from} onChange={(e) => onChange(from, e.target.value)} aria-label="To date" />
    </div>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { id: T; label: string }[] }) {
  return (
    <div className="inline-flex rounded-xl bg-plum-50 p-1">
      {options.map((o) => (
        <button key={o.id} onClick={() => onChange(o.id)}
          className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold transition ${value === o.id ? 'bg-white text-plum-700 shadow-sm' : 'text-ink-soft'}`}>{o.label}</button>
      ))}
    </div>
  );
}
