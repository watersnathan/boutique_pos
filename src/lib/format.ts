import { CURRENCY, SHOP_TZ } from './constants';

const nf = new Intl.NumberFormat('en-US', { maximumFractionDigits: CURRENCY === 'UGX' ? 0 : 2, minimumFractionDigits: CURRENCY === 'UGX' ? 0 : 2 });
export const money = (n: number | string | undefined | null) => `${CURRENCY} ${nf.format(Number(n) || 0)}`;
export const plain = (n: number | string | undefined | null) => nf.format(Number(n) || 0);

export const todayStr = () => new Date().toLocaleDateString('en-CA', { timeZone: SHOP_TZ });
export function addDays(date: string, days: number) {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export const monthStart = (date = todayStr()) => date.slice(0, 8) + '01';

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { timeZone: SHOP_TZ, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
export const longDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { timeZone: SHOP_TZ, dateStyle: 'medium', timeStyle: 'short' });
export const shortDate = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short' });
