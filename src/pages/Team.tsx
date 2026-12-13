import { useCallback, useEffect, useState } from 'react';
import { Plus, Pencil, KeyRound } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth, useToast } from '../context';
import { Badge, Button, Field, Modal, Spinner } from '../components/ui';

interface U { id: number; name: string; role: 'owner' | 'staff'; commission_rate: number; discount_cap_pct: number | null; is_active: boolean }

export default function Team() {
  const toast = useToast();
  const { user } = useAuth();
  const [users, setUsers] = useState<U[] | null>(null);
  const [cap, setCap] = useState('10');
  const [edit, setEdit] = useState<Partial<U> & { pin?: string; new?: boolean } | null>(null);
  const [pinModal, setPinModal] = useState(false);
  const [mine, setMine] = useState({ old: '', next: '' });

  const load = useCallback(() => {
    api<{ users: U[]; settings: { default_staff_discount_pct: number } }>('users').then((r) => { setUsers(r.users); setCap(String(r.settings.default_staff_discount_pct)); }).catch((e) => toast.err(e.message));
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  async function saveUser() {
    if (!edit) return;
    try {
      const body = { ...edit, commission_pct: (edit.commission_rate ?? 0.05) * 100 };
      await api('users', { method: edit.new ? 'POST' : 'PUT', body });
      toast.ok('Saved'); setEdit(null); load();
    } catch (e: any) { toast.err(e.message); }
  }
  async function saveCap() {
    try { await api('users', { method: 'PUT', body: { action: 'settings', default_staff_discount_pct: Number(cap) } }); toast.ok('Discount limit saved'); }
    catch (e: any) { toast.err(e.message); }
  }
  async function changePin() {
    try { await api('auth/pin', { body: { action: 'change_pin', old_pin: mine.old, new_pin: mine.next } }); toast.ok('PIN changed'); setPinModal(false); setMine({ old: '', next: '' }); }
    catch (e: any) { toast.err(e.message); }
  }

  if (!users) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Team & settings</h1>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setPinModal(true)}><KeyRound size={16} /> Change my PIN</Button>
          <Button onClick={() => setEdit({ new: true, role: 'staff', commission_rate: 0.05, is_active: true, name: '', pin: '' })}><Plus size={16} /> Add person</Button>
        </div>
      </div>

      <div className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Default staff discount limit (%)" hint="Above this, or below cost price, staff need your PIN.">
          <input className="input !w-32" inputMode="decimal" value={cap} onChange={(e) => setCap(e.target.value.replace(/[^\d.]/g, ''))} />
        </Field>
        <Button onClick={saveCap}>Save limit</Button>
      </div>

      <div className="card divide-y divide-plum-50">
        {users.map((u) => (
          <div key={u.id} className={`flex items-center gap-3 p-4 ${u.is_active ? '' : 'opacity-50'}`}>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-plum-100 font-display font-bold text-plum-700">{u.name[0]}</span>
            <div className="flex-1">
              <div className="font-semibold">{u.name} {u.id === user!.id && <span className="text-xs font-normal text-ink-mute">(you)</span>}</div>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                <Badge tone={u.role === 'owner' ? 'plum' : 'grey'}>{u.role === 'owner' ? 'Owner / Manager' : 'Sales staff'}</Badge>
                {u.role === 'staff' && <Badge tone="mint">{(u.commission_rate * 100).toFixed(0)}% commission</Badge>}
                {u.role === 'staff' && <Badge tone="amber">{u.discount_cap_pct == null ? 'Default' : u.discount_cap_pct + '%'} discount limit</Badge>}
                {!u.is_active && <Badge tone="red">Inactive</Badge>}
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setEdit({ ...u, pin: '' })} aria-label="Edit"><Pencil size={16} /></Button>
          </div>
        ))}
      </div>

      {edit && (
        <Modal title={edit.new ? 'Add person' : `Edit ${edit.name}`} onClose={() => setEdit(null)}
          footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button onClick={saveUser}>Save</Button></>}>
          <div className="space-y-4">
            <Field label="Name"><input className="input" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></Field>
            <Field label="Role">
              <select className="input" value={edit.role} onChange={(e) => setEdit({ ...edit, role: e.target.value as U['role'] })}>
                <option value="staff">Sales staff</option><option value="owner">Owner / Manager</option>
              </select>
            </Field>
            <Field label={edit.new ? 'PIN (4–8 digits)' : 'New PIN (leave empty to keep)'}>
              <input className="input" inputMode="numeric" value={edit.pin ?? ''} onChange={(e) => setEdit({ ...edit, pin: e.target.value.replace(/\D/g, '').slice(0, 8) })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Commission % of profit"><input className="input" inputMode="decimal" value={String(+(((edit.commission_rate ?? 0.05) * 100).toFixed(2)))} onChange={(e) => setEdit({ ...edit, commission_rate: (parseFloat(e.target.value) || 0) / 100 })} /></Field>
              <Field label="Discount limit %" hint="Empty = shop default"><input className="input" inputMode="decimal" value={edit.discount_cap_pct ?? ''} onChange={(e) => setEdit({ ...edit, discount_cap_pct: e.target.value === '' ? null : Number(e.target.value) })} /></Field>
            </div>
            {!edit.new && <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={edit.is_active !== false} onChange={(e) => setEdit({ ...edit, is_active: e.target.checked })} /> Can sign in</label>}
          </div>
        </Modal>
      )}
      {pinModal && (
        <Modal title="Change my PIN" onClose={() => setPinModal(false)} footer={<><Button variant="ghost" onClick={() => setPinModal(false)}>Cancel</Button><Button onClick={changePin} disabled={mine.next.length < 4}>Change PIN</Button></>}>
          <div className="space-y-4">
            <Field label="Current PIN"><input type="password" inputMode="numeric" className="input" value={mine.old} onChange={(e) => setMine({ ...mine, old: e.target.value.replace(/\D/g, '') })} /></Field>
            <Field label="New PIN (4–8 digits)"><input type="password" inputMode="numeric" className="input" value={mine.next} onChange={(e) => setMine({ ...mine, next: e.target.value.replace(/\D/g, '').slice(0, 8) })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
