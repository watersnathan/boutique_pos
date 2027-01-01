import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth, useToast } from '../context';
import { SHOP_NAME } from '../lib/constants';
import { PinPad } from '../components/PinPad';
import type { User } from '../lib/types';

export default function Login() {
  const { login } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState<{ id: number; name: string; role: string }[] | null>(null);
  const [setup, setSetup] = useState(false);
  const [ownerName, setOwnerName] = useState('');
  const [picked, setPicked] = useState<{ id: number; name: string } | null>(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    setLoadError('');
    api<{ users: any[]; needs_setup: boolean }>('auth/pin')
      .then((r) => { setUsers(r.users); setSetup(r.needs_setup); })
      .catch((e) => { setLoadError(e.message); toast.err(e.message); });
  }, [toast]);

  async function createOwner() {
    setBusy(true);
    try {
      const r = await api<{ token: string; user: User }>('auth/pin', { body: { action: 'setup', name: ownerName, pin } });
      login(r.token, r.user);
    } catch (e: any) { toast.err(e.message); setPin(''); } finally { setBusy(false); }
  }

  async function submit() {
    if (!picked) return;
    setBusy(true);
    try {
      const r = await api<{ token: string; user: User }>('auth/pin', { body: { user_id: picked.id, pin } });
      login(r.token, r.user);
    } catch (e: any) {
      toast.err(e.message); setPin('');
    } finally { setBusy(false); }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-7 text-center">
          <img src="/logo.jpeg" alt="Boutique logo" className="mx-auto mb-3 h-20 w-20 rounded-2xl bg-white object-contain shadow-sm" />
          <h1 className="text-2xl font-bold">{SHOP_NAME}</h1>
          <p className="text-sm text-ink-mute">{setup ? 'Welcome! Create the owner account to begin.' : picked ? `Hi ${picked.name}, enter your PIN` : 'Who is working today?'}</p>
        </div>
        {setup ? (
          <div className="space-y-4">
            <input className="input" placeholder="Your name" value={ownerName} maxLength={40} onChange={(e) => setOwnerName(e.target.value)} />
            <p className="text-center text-sm text-ink-mute">Choose a PIN (4–8 digits). You'll use it to sign in and approve discounts.</p>
            <PinPad value={pin} onChange={setPin} onSubmit={createOwner} submitLabel="Create owner account" busy={busy || !ownerName.trim()} />
          </div>
        ) : !picked ? (
          <div className="grid gap-2.5">
            {loadError && (
              <div className="card p-4 text-center">
                <p className="mb-3 text-sm text-red-700">{loadError}</p>
                <button
                  onClick={() => window.location.reload()}
                  className="rounded-xl bg-plum-700 px-4 py-2 text-sm font-semibold text-white"
                >
                  Retry
                </button>
              </div>
            )}
            {users === null && !loadError && <div className="py-8 text-center text-ink-mute">Loading…</div>}
            {users?.map((u) => (
              <button key={u.id} onClick={() => { setPicked(u); setPin(''); }}
                className="card flex items-center gap-3 p-4 text-left transition hover:bg-plum-50 active:scale-[.99]">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-plum-100 font-display font-bold text-plum-700">{u.name[0]}</span>
                <span className="flex-1 font-semibold">{u.name}</span>
                <span className="text-xs text-ink-mute">{u.role === 'owner' ? 'Owner / Manager' : 'Sales staff'}</span>
              </button>
            ))}
          </div>
        ) : (
          <>
            <button onClick={() => setPicked(null)} className="mb-4 flex items-center gap-1 text-sm font-medium text-ink-soft"><ChevronLeft size={16} /> Not {picked.name}?</button>
            <PinPad value={pin} onChange={setPin} onSubmit={submit} submitLabel="Sign in" busy={busy} />
          </>
        )}
      </div>
    </div>
  );
}
