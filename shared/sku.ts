// Shared by the product form (live preview) and the server (auto-generate when blank).
const clean = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '');
const abbr = (s: string, n: number) => clean(s).slice(0, n);

const SLEEVE_CODES: Record<string, string> = {
  'LONG SLEEVE': 'LS', 'SHORT SLEEVE': 'SS', SLEEVELESS: 'SL', CROPPED: 'CRP', TAILORED: 'TLR',
};

export function buildSku(a: { brand?: string; category?: string; style_detail?: string; color?: string; size?: string }): string {
  const sleeve = a.style_detail ? (SLEEVE_CODES[a.style_detail.toUpperCase()] ?? abbr(a.style_detail, 3)) : '';
  return [abbr(a.brand ?? '', 3), abbr(a.category ?? '', 3), sleeve, abbr(a.color ?? '', 3), clean(a.size ?? '')]
    .filter(Boolean)
    .join('-');
}
