import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';

export const GET: APIRoute = async ({ site }) => {
  const styles = await getCollection('styles', (e) => !e.data.hidden);
  const shelves = await getCollection('shelves');
  const guides = await getCollection('guides');
  const paths = [
    '/', '/cloth/', '/learn/', '/learn/finish-codes/', '/about/', '/order/', '/also-for-sale/',
    ...styles.map((s) => `/cloth/${s.id}/`),
    ...shelves.map((s) => `/shelves/${s.id}/`),
    ...guides.filter((g) => g.id !== 'story').map((g) => (['learn', 'weaves', 'finishes'].includes(g.data.section) ? `/learn/${g.id}/` : `/about/${g.id}/`)),
  ];
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths
    .map((p) => `  <url><loc>${new URL(p, site).href}</loc></url>`).join('\n')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
};
