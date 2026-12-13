import { Delete } from 'lucide-react';

export function PinPad({ value, onChange, onSubmit, submitLabel = 'Continue', busy }: {
  value: string; onChange: (v: string) => void; onSubmit: () => void; submitLabel?: string; busy?: boolean;
}) {
  const press = (d: string) => value.length < 8 && onChange(value + d);
  return (
    <div className="mx-auto w-full max-w-[280px]">
      <div className="mb-5 flex h-6 items-center justify-center gap-2.5" aria-label={`${value.length} digits entered`}>
        {Array.from({ length: Math.max(4, value.length) }).map((_, i) => (
          <span key={i} className={`h-3.5 w-3.5 rounded-full border-2 transition ${i < value.length ? 'border-plum-700 bg-plum-700' : 'border-plum-200'}`} />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <button key={d} onClick={() => press(d)} className="h-14 rounded-2xl bg-white font-display text-xl font-bold shadow-card active:bg-plum-50">{d}</button>
        ))}
        <button onClick={() => onChange('')} className="h-14 rounded-2xl text-sm font-semibold text-ink-mute active:bg-plum-50">Clear</button>
        <button onClick={() => press('0')} className="h-14 rounded-2xl bg-white font-display text-xl font-bold shadow-card active:bg-plum-50">0</button>
        <button onClick={() => onChange(value.slice(0, -1))} aria-label="Backspace" className="flex h-14 items-center justify-center rounded-2xl text-ink-mute active:bg-plum-50"><Delete size={22} /></button>
      </div>
      <button onClick={onSubmit} disabled={value.length < 4 || busy}
        className="mt-4 h-12 w-full rounded-xl bg-plum-700 font-semibold text-white transition hover:bg-plum-800 disabled:opacity-40">
        {busy ? 'Checking…' : submitLabel}
      </button>
    </div>
  );
}
