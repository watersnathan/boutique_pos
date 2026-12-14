import { useState } from 'react';
import { ShoppingBag, Boxes, Receipt, BadgeDollarSign, Calculator, Users, LogOut, Shirt } from 'lucide-react';
import { useAuth } from './context';
import { SHOP_NAME } from './lib/constants';
import { Spinner } from './components/ui';
import Login from './pages/Login';
import Checkout from './pages/Checkout';
import Inventory from './pages/Inventory';
import Sales from './pages/Sales';
import Commission from './pages/Commission';
import Accounting from './pages/Accounting';
import Team from './pages/Team';

type Tab = 'checkout' | 'inventory' | 'sales' | 'commission' | 'accounting' | 'team';

export default function App() {
  const { user, loading, logout } = useAuth();
  const [tab, setTab] = useState<Tab>('checkout');
  if (loading) return <Spinner />;
  if (!user) return <Login />;

  const owner = user.role === 'owner';
  const nav: { id: Tab; label: string; mobileLabel: string; icon: typeof Shirt }[] = owner
    ? [
        { id: 'checkout', label: 'Checkout', mobileLabel: 'Checkout', icon: ShoppingBag }, { id: 'inventory', label: 'Inventory', mobileLabel: 'Stock', icon: Boxes },
        { id: 'sales', label: 'Sales', mobileLabel: 'Sales', icon: Receipt }, { id: 'commission', label: 'Commissions', mobileLabel: 'Commission', icon: BadgeDollarSign },
        { id: 'accounting', label: 'Accounting', mobileLabel: 'Reports', icon: Calculator }, { id: 'team', label: 'Team', mobileLabel: 'Team', icon: Users },
      ]
    : [{ id: 'checkout', label: 'Checkout', mobileLabel: 'Checkout', icon: ShoppingBag }, { id: 'commission', label: 'My commission', mobileLabel: 'My pay', icon: BadgeDollarSign }, { id: 'sales', label: 'My sales', mobileLabel: 'My sales', icon: Receipt }];

  return (
    <div className="min-h-screen lg:flex">
      <aside className="no-print hidden w-60 shrink-0 flex-col bg-plum-800 p-4 text-white lg:flex">
        <div className="mb-6 flex items-center gap-2.5 px-2 pt-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><Shirt size={20} /></span>
          <span className="font-display text-lg font-bold leading-tight">{SHOP_NAME}</span>
        </div>
        <nav className="flex-1 space-y-1">
          {nav.map((n) => (
            <button key={n.id} onClick={() => setTab(n.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold transition ${tab === n.id ? 'bg-white text-plum-800' : 'text-plum-100 hover:bg-white/10'}`}>
              <n.icon size={19} /> {n.label}
            </button>
          ))}
        </nav>
        <div className="border-t border-white/15 pt-3">
          <div className="px-2 pb-2 text-sm"><div className="font-semibold">{user.name}</div><div className="text-plum-200">{owner ? 'Owner / Manager' : 'Sales staff'}</div></div>
          <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-plum-100 hover:bg-white/10"><LogOut size={18} /> Sign out</button>
        </div>
      </aside>

      <div className="flex-1 min-w-0">
        <header className="no-print sticky top-0 z-20 flex items-center justify-between bg-plum-800 px-4 py-2.5 text-white lg:hidden">
          <span className="font-display font-bold">{SHOP_NAME}</span>
          <button onClick={logout} className="flex items-center gap-1.5 text-sm font-semibold text-plum-100"><span>{user.name}</span><LogOut size={16} /></button>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 pb-28 lg:p-6 lg:pb-6">
          {tab === 'checkout' && <Checkout />}
          {tab === 'inventory' && owner && <Inventory />}
          {tab === 'sales' && <Sales />}
          {tab === 'commission' && <Commission />}
          {tab === 'accounting' && owner && <Accounting />}
          {tab === 'team' && owner && <Team />}
        </main>
        <nav className="no-print fixed inset-x-0 bottom-0 z-30 flex border-t border-plum-100 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          {nav.map((n) => (
            <button key={n.id} onClick={() => setTab(n.id)} aria-label={n.label} title={n.label} className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-semibold ${tab === n.id ? 'text-plum-700' : 'text-ink-mute'}`}>
              <n.icon size={21} /><span className="max-w-full truncate text-center leading-tight">{n.mobileLabel}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
