import { useEffect, useRef, useState } from 'react';
import { ShoppingBag, Boxes, Receipt, BadgeDollarSign, Calculator, Users, LogOut, Bell, type LucideIcon } from 'lucide-react';
import { useAuth, useToast } from './context';
import { api } from './lib/api';
import { SHOP_NAME } from './lib/constants';
import { Spinner } from './components/ui';
import type { Product } from './lib/types';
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
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('checkout');
  const [alerts, setAlerts] = useState<Product[] | null>(null);
  const [alertError, setAlertError] = useState('');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const alertLoadFailed = useRef(false);

  useEffect(() => {
    if (!user) return;
    let active = true;
    let firstCheck = true;
    const loadAlerts = () => {
      api<{ products: Product[] }>('products')
        .then(({ products }) => {
          if (!active) return;
          const lowStock = products.filter((p) => p.is_active && p.stock_qty <= p.low_stock_threshold)
            .sort((a, b) => a.stock_qty - b.stock_qty);
          setAlerts(lowStock);
          setAlertError('');
          alertLoadFailed.current = false;
          if (firstCheck && user.role === 'owner' && lowStock.length > 0) setAlertsOpen(true);
          firstCheck = false;
        })
        .catch((e) => {
          if (!active) return;
          setAlertError(e.message);
          if (!alertLoadFailed.current) toast.err(e.message);
          alertLoadFailed.current = true;
        });
    };
    loadAlerts();
    const timer = window.setInterval(loadAlerts, 60_000);
    window.addEventListener('focus', loadAlerts);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', loadAlerts);
    };
  }, [user, toast]);

  if (loading) return <Spinner />;
  if (!user) return <Login />;

  const owner = user.role === 'owner';
  const alertCount = alerts?.length ?? 0;
  const nav: { id: Tab; label: string; mobileLabel: string; icon: LucideIcon }[] = owner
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
          <img src="/logo.jpeg" alt="Boutique logo" className="h-11 w-11 rounded-xl bg-white object-contain p-0.5" />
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
        <header className="no-print sticky top-0 z-20 flex items-center justify-between bg-plum-800 px-4 py-2.5 text-white lg:justify-end lg:px-6">
          <span className="flex min-w-0 items-center gap-2 lg:hidden">
            <img src="/logo.jpeg" alt="Boutique logo" className="h-9 w-9 rounded-lg bg-white object-contain p-0.5" />
            <span className="truncate font-display font-bold">{SHOP_NAME}</span>
          </span>
          <div className="relative flex items-center gap-3">
            <button type="button" onClick={() => setAlertsOpen((open) => !open)} aria-label={`Stock alerts${alertCount ? `: ${alertCount} active` : ''}`} aria-expanded={alertsOpen} aria-controls="stock-alerts"
              className="relative rounded-lg p-2 text-white hover:bg-white/10">
              <Bell size={18} />
              {alertCount > 0 && <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-amber-300 px-1 text-center text-[10px] font-bold leading-5 text-ink">{alertCount > 99 ? '99+' : alertCount}</span>}
            </button>
            <button onClick={logout} className="flex items-center gap-1.5 text-sm font-semibold text-plum-100 lg:hidden"><span className="max-w-24 truncate">{user.name}</span><LogOut size={16} /></button>
            {alertsOpen && (
              <section id="stock-alerts" aria-label="Stock alerts" className="absolute right-0 top-full z-40 mt-2 w-[calc(100vw_-_1.5rem)] max-w-sm overflow-hidden rounded-xl border border-plum-100 bg-white text-ink shadow-xl">
                <div className="flex items-center justify-between border-b border-plum-50 px-4 py-3">
                  <h2 className="font-bold">Stock alerts</h2>
                  <span className="text-xs text-ink-mute">{alertCount} active</span>
                </div>
                {alertError ? <p role="alert" className="px-4 py-5 text-sm text-red-600">Alerts could not be loaded.</p>
                  : alerts === null ? <p className="px-4 py-5 text-sm text-ink-mute">Loading alerts…</p>
                    : alertCount === 0 ? <p className="px-4 py-5 text-sm text-ink-mute">No low-stock items right now.</p>
                      : <ul className="max-h-72 overflow-y-auto divide-y divide-plum-50">
                        {alerts.map((p) => (
                          <li key={p.id}>
                            <button type="button" onClick={() => { if (owner) setTab('inventory'); setAlertsOpen(false); }}
                              className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-plum-50">
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold">{p.name}</span>
                                <span className="block truncate text-xs text-ink-mute">{p.stock_qty === 0 ? 'Out of stock' : 'Low stock'} · {p.sku}</span>
                              </span>
                              <span className={`shrink-0 text-sm font-bold ${p.stock_qty === 0 ? 'text-red-600' : 'text-amber-700'}`}>{p.stock_qty} left</span>
                            </button>
                          </li>
                        ))}
                      </ul>}
              </section>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-[1400px] p-4 pb-28 lg:p-6 lg:pb-6">
          {tab === 'checkout' && <Checkout />}
          {tab === 'inventory' && owner && <Inventory />}
          {tab === 'sales' && <Sales />}
          {tab === 'commission' && <Commission />}
          {tab === 'accounting' && owner && <Accounting />}
          {tab === 'team' && owner && <Team />}
        </main>
        <nav className="no-print fixed inset-x-0 bottom-0 z-30 flex overflow-x-auto border-t border-plum-100 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
          {nav.map((n) => (
            <button key={n.id} onClick={() => setTab(n.id)} aria-label={n.label} title={n.label} className={`flex min-w-[64px] flex-1 flex-col items-center gap-0.5 px-1 py-2 text-[10px] font-semibold ${tab === n.id ? 'text-plum-700' : 'text-ink-mute'}`}>
              <n.icon size={21} /><span className="max-w-full truncate text-center leading-tight">{n.mobileLabel}</span>
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}
