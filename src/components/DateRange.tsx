import { RangePicker, Segmented } from './ui';
import { addDays, monthStart, todayStr } from '../lib/format';

export type Preset = 'today' | 'week' | 'month' | 'custom';
export function presetRange(p: Exclude<Preset, 'custom'>): [string, string] {
  const t = todayStr();
  return p === 'today' ? [t, t] : p === 'week' ? [addDays(t, -6), t] : [monthStart(t), t];
}

export default function DateRange({ preset, from, to, onChange }: {
  preset: Preset; from: string; to: string; onChange: (p: Preset, f: string, t: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Segmented value={preset} onChange={(p) => (p === 'custom' ? onChange('custom', from, to) : onChange(p, ...presetRange(p)))}
        options={[{ id: 'today', label: 'Today' }, { id: 'week', label: '7 days' }, { id: 'month', label: 'This month' }, { id: 'custom', label: 'Custom' }]} />
      {preset === 'custom' && <RangePicker from={from} to={to} onChange={(f, t) => onChange('custom', f, t)} />}
    </div>
  );
}
