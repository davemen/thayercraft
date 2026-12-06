import settings from '../data/settings.json';

type Line = { label: string; yards: number | null; width_in: number | null; finish: string; usd: number };
type StyleData = { style: string; prices: Line[]; weave: string };

export const site = settings;
export const usd = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const usd0 = (n: number) => '$' + Math.round(n).toLocaleString('en-US');

export function sqftValue(l: Line): number | null {
  if (!l.yards || !l.width_in) return null;
  return l.usd / (l.yards * 3 * (l.width_in / 12));
}
export function sqft(l: Line): string | null {
  const v = sqftValue(l);
  return v == null ? null : `$${v.toFixed(2)} / sq ft`;
}
export function fromPrice(s: StyleData): number | null {
  return s.prices.length ? Math.min(...s.prices.map((p) => p.usd)) : null;
}
export const statusLabel = (s: string) =>
  ({ in_stock: 'In stock', low: 'Low stock', ask: 'Ask for stock', sold_out: 'Sold out' } as Record<string, string>)[s] ?? s;

export function mailto(subject: string, body = '') {
  return `mailto:${settings.email}?subject=${encodeURIComponent(subject)}${body ? '&body=' + encodeURIComponent(body) : ''}`;
}
export const tel = () => 'tel:+1' + settings.phone.replace(/\D/g, '');

export function orderMail(s: StyleData, l: Line) {
  const subject = `Roll request: ${s.style} ${l.width_in ? l.width_in + '"' : ''} ${l.finish} ${l.yards ?? ''}${l.yards ? ' yd' : ''}`
    .replace(/\s+/g, ' ').trim();
  const body = `Hi Steve,\n\nI'd like this roll: ${l.label} (${usd(l.usd)}).\nShip to (ZIP): \nName: \n\nThanks`;
  return mailto(subject, body);
}

/** Pick a weave texture for typographic tiles. */
export function texFor(weave: string) {
  const w = weave.toLowerCase();
  if (w.includes('satin')) return '/img/tex-satin.webp';
  if (w.includes('twill')) return '/img/tex-twill.webp';
  if (w.includes('leno')) return '/img/tex-leno.webp';
  if (w.includes('uni') || w.includes('stitch')) return '/img/tex-uni.webp';
  return '/img/tex-plain.webp';
}
export const yards = (n: number | null) => (n == null ? '' : n.toLocaleString('en-US') + ' yd');
export const excerpt = (md: string, n = 140) => {
  const t = md.replace(/[#*_>\[\]`]/g, '').replace(/\(([^)]*)\)/g, '').replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, t.lastIndexOf(' ', n)) + '…' : t;
};
