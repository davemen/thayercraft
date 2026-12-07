// The Excel workbook the owner downloads, edits and uploads at /admin/sheet/.
// Plain TypeScript with no astro: imports, so the Pages Function (functions/admin/sheet/api.ts) and the
// round-trip test (scripts/sheet-test.ts) share it. The style .md files stay the store: an upload
// rewrites only the files whose data changed, and keeps what the sheet doesn't hold (description
// text, photos, legacy_pages). Fields and allowed values mirror src/content.config.ts.
import { parseDocument, stringify } from 'yaml';
import * as XLSX from 'xlsx';

export type SourceFile = { name: string; text: string }; // "106.md" + raw contents
export type Shelf = { key: string; title: string; order: number };
export type FieldChange = { field: string; from: string; to: string };
export type StyleChange = { id: string; style: string; created: boolean; fields: FieldChange[] };
export type Outcome = { errors: string[]; changes: StyleChange[]; files: { path: string; text: string }[]; notes: string[] };

export const STYLES_DIR = 'src/content/styles';
const ID_HEAD = 'Row ID';
const YAML_OUT = { lineWidth: 0, defaultStringType: 'QUOTE_DOUBLE', defaultKeyType: 'PLAIN' } as const;

type Kind = 'text' | 'num' | 'num?' | 'bool' | 'shelf' | 'status';
type Col = { key: string; head: string; kind: Kind; width: number; required?: boolean; fallback?: string };
const col = (key: string, head: string, kind: Kind, width: number, extra: Partial<Col> = {}): Col => ({ key, head, kind, width, ...extra });

const STYLE_COLS: Col[] = [
  col('id', ID_HEAD, 'text', 14), col('style', 'Style', 'text', 12, { required: true }), col('name', 'Name', 'text', 22, { required: true }),
  col('shelf', 'Shelf', 'shelf', 22, { required: true }), col('status', 'Status', 'status', 12),
  col('stock_yards', 'Stock (yards)', 'num?', 13), col('stock_note', 'Stock note', 'text', 24),
  col('weight_oz', 'Weight (oz)', 'num?', 11), col('widths_in', 'Widths (in)', 'text', 12), col('finish', 'Finish', 'text', 18),
  col('weave', 'Weave', 'text', 14), col('kind', 'Fiber', 'text', 11, { fallback: 'E-Glass' }), col('spec', 'Spec', 'text', 50),
  col('headline', 'Headline', 'text', 30), col('summary', 'Summary', 'text', 30),
  col('featured', 'Featured', 'bool', 10), col('hidden', 'Hidden', 'bool', 9), col('sort', 'Sort order', 'num', 10, { fallback: '999' }),
];
const PRICE_COLS: Col[] = [
  col('id', ID_HEAD, 'text', 14), col('style', 'Style', 'text', 12), col('yards', 'Yards', 'num?', 9),
  col('width_in', 'Width (in)', 'num?', 11), col('finish', 'Finish', 'text', 18),
  col('usd', 'Price (USD)', 'num', 12, { required: true }), col('label', 'Label', 'text', 40),
];
export const STATUS: Record<string, string> = { in_stock: 'In stock', low: 'Low', ask: 'Ask', sold_out: 'Sold out' };
const KEY_ORDER = ['style', 'name', 'headline', 'summary', 'shelf', 'kind', 'weave', 'weight_oz', 'widths_in', 'finish', 'spec',
  'stock_yards', 'stock_note', 'status', 'featured', 'hidden', 'prices', 'photos', 'sort', 'legacy_pages'];

// ---------- the .md files ----------

function splitFrontmatter(text: string) {
  const m = text.replace(/^﻿/, '').match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/);
  if (!m) throw new Error('no frontmatter');
  return { fm: m[1], body: m[2] };
}
type Entry = { id: string; data: Record<string, any>; fm: string; body: string };
function readEntries(files: SourceFile[]) {
  const out = new Map<string, Entry>();
  for (const f of files) if (f.name.endsWith('.md')) {
    const { fm, body } = splitFrontmatter(f.text), id = f.name.slice(0, -3);
    out.set(id, { id, data: (parseDocument(fm).toJS() ?? {}) as Record<string, any>, fm, body });
  }
  return out;
}
export function readShelves(files: SourceFile[]): Shelf[] {
  return files.filter((f) => f.name.endsWith('.md')).map((f) => {
    const d = parseDocument(splitFrontmatter(f.text).fm).toJS() as any;
    return { key: f.name.slice(0, -3), title: String(d.title), order: Number(d.order ?? 99) };
  }).sort((a, b) => a.order - b.order);
}

// What the site shows for a field once content.config.ts defaults apply.
function current(data: Record<string, any>, c: Col): any {
  const v = data[c.key];
  if (c.kind === 'bool') return v === true;
  if (c.kind === 'num' || c.kind === 'num?') return typeof v === 'number' ? v : c.fallback ? Number(c.fallback) : null;
  if (c.kind === 'status') return v ?? 'ask';
  return v == null || v === '' ? c.fallback ?? '' : String(v);
}
const priceLines = (data: Record<string, any>) => (Array.isArray(data.prices) ? data.prices : []).map((p: any) => ({
  label: String(p.label ?? ''), yards: typeof p.yards === 'number' ? p.yards : null,
  width_in: typeof p.width_in === 'number' ? p.width_in : null, finish: p.finish == null ? '' : String(p.finish), usd: Number(p.usd),
}));

// ---------- download ----------

function dataSheet(cols: Col[], rows: any[][]) {
  const ws = XLSX.utils.aoa_to_sheet([cols.map((c) => c.head), ...rows]);
  ws['!cols'] = cols.map((c) => ({ wch: c.width }));
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: cols.length - 1 } }) };
  // Text format on text columns, so Excel keeps "106" and "38, 50" as typed.
  cols.forEach((c, ci) => {
    if (c.kind === 'text') for (let r = 1; r <= rows.length; r++) {
      const cell = ws[XLSX.utils.encode_cell({ r, c: ci })];
      if (cell) { cell.t = 's'; cell.v = String(cell.v); cell.z = '@'; }
    }
  });
  return ws;
}

export function buildWorkbook(styleFiles: SourceFile[], shelves: Shelf[]): Uint8Array {
  const title = new Map(shelves.map((s) => [s.key, s.title])), order = new Map(shelves.map((s) => [s.key, s.order]));
  const entries = [...readEntries(styleFiles).values()].sort((a, b) =>
    (order.get(a.data.shelf) ?? 99) - (order.get(b.data.shelf) ?? 99) || (a.data.sort ?? 999) - (b.data.sort ?? 999) ||
    String(a.data.style).localeCompare(String(b.data.style), 'en', { numeric: true }));
  const styleRows = entries.map((e) => STYLE_COLS.map((c) => {
    if (c.key === 'id') return e.id;
    const v = current(e.data, c);
    if (c.kind === 'shelf') return title.get(v) ?? v;
    if (c.kind === 'status') return STATUS[v] ?? v;
    if (c.kind === 'bool') return v ? 'Yes' : '';
    return v ?? '';
  }));
  const priceRows = entries.flatMap((e) => priceLines(e.data).map((p: any) => [e.id, String(e.data.style), p.yards ?? '', p.width_in ?? '', p.finish, p.usd, p.label]));
  const help = [
    ['Thayercraft cloth catalogue'], [''],
    ['1. Change cells on the Styles and Prices sheets, then save this file (keep it as .xlsx).'],
    ['2. Go to https://thayercraft.pages.dev/admin/sheet/, choose the file, and click Check. You see every change before anything is published.'],
    ['3. Click Publish. The site updates in about a minute.'], [''],
    ['Rules'],
    ["Row ID ties a row to its page on the site. Don't change it. For a new style, add a row and leave Row ID empty."],
    ['Deleting a row does not remove the style from the site. To take a style off the site, put Yes in Hidden.'],
    ['Deleting a whole column leaves that field as it is on the site.'],
    ['Each Prices row is one roll you sell. A style shows exactly the Prices rows that carry its Row ID; delete a row to drop that price.'],
    ['Leave Label empty and it is written for you from Yards, Width and Finish.'],
    ['Descriptions and photos are not in this file. Edit those at https://thayercraft.pages.dev/admin/.'],
    ['Download a fresh copy before each round of edits, so you never upload over a newer change.'], [''],
    ['Allowed values'],
    ['Status', Object.values(STATUS).join(', ')],
    ['Shelf', shelves.map((s) => s.title).join('; ')],
    ['Featured, Hidden', 'Yes or empty'],
    ['Stock, Weight, Sort order, Yards, Width, Price', 'Numbers only. Leave Stock or Weight empty if unknown.'],
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, dataSheet(STYLE_COLS, styleRows), 'Styles');
  XLSX.utils.book_append_sheet(wb, dataSheet(PRICE_COLS, priceRows), 'Prices');
  const hs = XLSX.utils.aoa_to_sheet(help);
  hs['!cols'] = [{ wch: 44 }, { wch: 90 }];
  XLSX.utils.book_append_sheet(wb, hs, 'How to use');
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
}

// ---------- upload ----------

type Cell = string | number | boolean | Date | null | undefined;
const blank = (v: Cell) => v == null || (typeof v === 'string' && v.trim() === '');
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
type Parsed = { ok: true; value: any } | { ok: false; why: string };

function parseCell(v: Cell, c: Col, shelves: Shelf[]): Parsed {
  if (c.kind === 'bool') {
    if (blank(v)) return { ok: true, value: false };
    if (typeof v === 'boolean') return { ok: true, value: v };
    const s = norm(String(v));
    if (['yes', 'y', 'true', 'x', '1'].includes(s)) return { ok: true, value: true };
    if (['no', 'n', 'false', '0'].includes(s)) return { ok: true, value: false };
    return { ok: false, why: `${c.head} must be Yes or empty, not "${v}"` };
  }
  if (c.kind === 'num' || c.kind === 'num?') {
    if (blank(v)) return c.required ? { ok: false, why: `${c.head} is empty` } : { ok: true, value: c.fallback ? Number(c.fallback) : null };
    const n = typeof v === 'number' ? v : Number(String(v).replace(/[$,\s]/g, ''));
    return Number.isFinite(n) ? { ok: true, value: n } : { ok: false, why: `${c.head} must be a number, not "${v}"` };
  }
  const s = v instanceof Date ? v.toISOString().slice(0, 10) : blank(v) ? '' : String(v).trim();
  if (c.kind === 'shelf') {
    const hit = shelves.find((x) => norm(x.key) === norm(s) || norm(x.title) === norm(s));
    return hit ? { ok: true, value: hit.key } : { ok: false, why: `Shelf "${s}" is not one of: ${shelves.map((x) => x.title).join('; ')}` };
  }
  if (c.kind === 'status') {
    if (!s) return { ok: true, value: 'ask' };
    const hit = Object.entries(STATUS).find(([k, label]) => norm(k) === norm(s) || norm(label) === norm(s));
    return hit ? { ok: true, value: hit[0] } : { ok: false, why: `Status "${s}" is not one of: ${Object.values(STATUS).join(', ')}` };
  }
  if (c.required && !s) return { ok: false, why: `${c.head} is empty` };
  return { ok: true, value: s || c.fallback || '' };
}

// Header row → column index per field. A column the owner deleted is absent, so that field is left alone.
function readTable(ws: XLSX.WorkSheet, cols: Col[], sheet: string, errors: string[]) {
  const grid = XLSX.utils.sheet_to_json<Cell[]>(ws, { header: 1, raw: true, defval: null, blankrows: true });
  const h = grid.findIndex((r) => r.some((v) => typeof v === 'string' && norm(v) === norm(ID_HEAD)));
  if (h < 0) { errors.push(`${sheet} sheet: can't find the header row (the one that starts with "${ID_HEAD}").`); return null; }
  const at = new Map<string, number>();
  grid[h].forEach((v, i) => {
    const c = typeof v === 'string' ? cols.find((c) => norm(c.head) === norm(v)) : undefined;
    if (c && !at.has(c.key)) at.set(c.key, i);
  });
  const rows = grid.slice(h + 1).map((cells, i) => ({ n: h + i + 2, get: (k: string) => (at.has(k) ? cells[at.get(k)!] : undefined), cells }))
    .filter((r) => r.cells.some((v) => !blank(v)));
  return { at, rows };
}

const display = (v: any) => (v == null || v === '' ? '(empty)' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v));
const priceText = (p: any) => `${p.yards ?? '?'} yd${p.width_in ? ` × ${p.width_in}"` : ''}${p.finish ? ' ' + p.finish : ''} $${p.usd}`;
const autoLabel = (p: any, style: string) =>
  [p.yards != null ? `${p.yards} yards` : 'Yards of', style, p.width_in != null ? `${p.width_in}"` : '', p.finish].filter(Boolean).join(' ');
const slugify = (s: string) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function applyWorkbook(bytes: Uint8Array, styleFiles: SourceFile[], shelves: Shelf[]): Outcome {
  const errors: string[] = [], notes: string[] = [], changes: StyleChange[] = [], files: Outcome['files'] = [];
  const fail = () => ({ errors, changes: [], files: [], notes });
  let wb: XLSX.WorkBook;
  try { wb = XLSX.read(bytes, { type: 'array', cellDates: true }); } catch { errors.push('That file is not an Excel workbook (.xlsx).'); return fail(); }
  if (!wb.Sheets.Styles) { errors.push('The workbook has no sheet named "Styles". Download a fresh copy and edit that.'); return fail(); }

  const entries = readEntries(styleFiles);
  const st = readTable(wb.Sheets.Styles, STYLE_COLS, 'Styles', errors);
  if (!st) return fail();
  for (const k of ['style', 'name', 'shelf']) if (!st.at.has(k)) errors.push(`Styles sheet: the "${STYLE_COLS.find((c) => c.key === k)!.head}" column is missing.`);
  if (errors.length) return fail();

  // Pass 1: Styles rows → id + parsed values.
  type Row = { n: number; id: string; values: Map<string, any> };
  const rows: Row[] = [], seen = new Map<string, number>(), byStyle = new Map<string, string[]>();
  for (const r of st.rows) {
    const values = new Map<string, any>();
    for (const c of STYLE_COLS) if (c.key !== 'id' && st.at.has(c.key)) {
      const p = parseCell(r.get(c.key), c, shelves);
      if (p.ok) values.set(c.key, p.value); else errors.push(`Styles row ${r.n}: ${p.why}.`);
    }
    let id = blank(r.get('id')) ? '' : String(r.get('id')).trim();
    if (!id) {
      id = slugify(String(values.get('style') ?? ''));
      if (!id) { errors.push(`Styles row ${r.n}: a new style needs a Style number.`); continue; }
      if (entries.has(id)) { errors.push(`Styles row ${r.n}: style "${values.get('style')}" already exists as Row ID "${id}". Put that Row ID in the row to edit it.`); continue; }
    } else if (!entries.has(id)) { errors.push(`Styles row ${r.n}: Row ID "${id}" doesn't match any style. Leave Row ID empty to add a new style.`); continue; }
    if (seen.has(id)) { errors.push(`Styles row ${r.n}: Row ID "${id}" is also on row ${seen.get(id)}. Each style can appear once.`); continue; }
    seen.set(id, r.n);
    rows.push({ n: r.n, id, values });
    const key = norm(String(values.get('style') ?? entries.get(id)?.data.style ?? ''));
    byStyle.set(key, [...(byStyle.get(key) ?? []), id]);
  }
  const styleOf = (id: string) => String(rows.find((r) => r.id === id)?.values.get('style') ?? entries.get(id)?.data.style ?? id);

  // Pass 2: Prices rows grouped by Row ID (or by Style when Row ID is empty and the style is on one row only).
  let prices: Map<string, any[]> | null = null;
  if (!wb.Sheets.Prices) notes.push('No Prices sheet in the file, so prices were left as they are.');
  else {
    const pt = readTable(wb.Sheets.Prices, PRICE_COLS, 'Prices', errors);
    if (pt) {
      prices = new Map(rows.map((r) => [r.id, []]));
      for (const r of pt.rows) {
        let id = blank(r.get('id')) ? '' : String(r.get('id')).trim();
        if (!id && !blank(r.get('style'))) {
          const ids = byStyle.get(norm(String(r.get('style')))) ?? [];
          if (ids.length > 1) { errors.push(`Prices row ${r.n}: style "${r.get('style')}" is on more than one Styles row. Fill in Row ID.`); continue; }
          id = ids[0] ?? '';
        }
        if (!id) { errors.push(`Prices row ${r.n}: fill in Row ID (or Style) so the price knows which style it belongs to.`); continue; }
        if (!prices.has(id)) { errors.push(`Prices row ${r.n}: Row ID "${id}" is not on the Styles sheet.`); continue; }
        const line: Record<string, any> = {};
        for (const c of PRICE_COLS) if (c.key !== 'id' && c.key !== 'style') {
          const p = parseCell(r.get(c.key), c, shelves);
          if (p.ok) line[c.key] = p.value; else errors.push(`Prices row ${r.n}: ${p.why}.`);
        }
        prices.get(id)!.push({ label: line.label || autoLabel(line, styleOf(id)), yards: line.yards ?? null, width_in: line.width_in ?? null, finish: line.finish ?? '', usd: line.usd });
      }
    }
  }
  if (errors.length) return fail();

  // Pass 3: compare with the files; rewrite only those that differ, editing just the changed keys.
  for (const r of rows) {
    const e = entries.get(r.id), data = e?.data ?? {};
    const set: [string, any][] = [], fields: FieldChange[] = [];
    for (const c of STYLE_COLS) if (r.values.has(c.key)) {
      const after = r.values.get(c.key);
      if (!e) { set.push([c.key, after]); continue; }
      const before = current(data, c);
      if (before !== after) { set.push([c.key, after]); fields.push({ field: c.head, from: display(before), to: display(after) }); }
    }
    if (prices?.has(r.id)) {
      const before = e ? priceLines(data) : [], after = prices.get(r.id)!;
      if (JSON.stringify(before) !== JSON.stringify(after)) {
        set.push(['prices', after]);
        if (e) fields.push({ field: 'Prices', from: before.map(priceText).join('; ') || '(none)', to: after.map(priceText).join('; ') || '(none)' });
      }
    }
    if (e && !set.length) continue;
    let text: string;
    if (e) {
      const doc = parseDocument(e.fm);
      for (const [k, v] of set) doc.set(k, v);
      text = `---\n${doc.toString(YAML_OUT).trimEnd()}\n---\n${e.body}`;
    } else {
      const fresh: Record<string, any> = { prices: [], photos: [], legacy_pages: [], ...Object.fromEntries(set) };
      text = `---\n${stringify(Object.fromEntries(KEY_ORDER.filter((k) => k in fresh).map((k) => [k, fresh[k]])), YAML_OUT).trimEnd()}\n---\n`;
    }
    // The rewritten file must read back to exactly the values meant for it.
    const back = parseDocument(splitFrontmatter(text).fm).toJS() as Record<string, any>;
    for (const [k, v] of set) if (JSON.stringify(back[k]) !== JSON.stringify(v)) errors.push(`Internal check failed for ${r.id} (${k}); nothing was published.`);
    files.push({ path: `${STYLES_DIR}/${r.id}.md`, text });
    changes.push({ id: r.id, style: styleOf(r.id), created: !e, fields });
  }
  if (errors.length) return fail();

  const missing = [...entries.keys()].filter((id) => !seen.has(id));
  if (missing.length) notes.push(`${missing.length} style(s) are not in the sheet and were left as they are: ${missing.slice(0, 12).join(', ')}${missing.length > 12 ? ', …' : ''}. To take a style off the site, set Hidden to Yes.`);
  return { errors, changes, files, notes };
}
