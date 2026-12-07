// Round-trip test for src/lib/sheet.ts against the real content files. Run: node scripts/sheet-test.ts
import { readdirSync, readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { applyWorkbook, buildWorkbook, readShelves, type SourceFile } from '../src/lib/sheet.ts';

const load = (dir: string): SourceFile[] => readdirSync(dir).filter((n) => n.endsWith('.md')).map((name) => ({ name, text: readFileSync(`${dir}/${name}`, 'utf8') }));
const styles = load('src/content/styles'), shelves = readShelves(load('src/content/shelves'));
let failed = 0;
const check = (what: string, ok: boolean, detail?: unknown) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; if (detail) console.log(detail); } };

// Edit a workbook the way Excel would: read, change cells, write.
function edit(bytes: Uint8Array, fn: (wb: XLSX.WorkBook) => void) {
  const wb = XLSX.read(bytes, { type: 'array' });
  fn(wb);
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
}
const grid = (wb: XLSX.WorkBook, s: string) => XLSX.utils.sheet_to_json<any[]>(wb.Sheets[s], { header: 1, defval: null });
const put = (wb: XLSX.WorkBook, s: string, rows: any[][]) => { wb.Sheets[s] = XLSX.utils.aoa_to_sheet(rows); };

const book = buildWorkbook(styles, shelves);
const wb0 = XLSX.read(book, { type: 'array' });
check('190 style rows', grid(wb0, 'Styles').length - 1 === styles.length, grid(wb0, 'Styles').length);
const nPrices = styles.reduce((n, f) => n + (f.text.match(/^\s*- label:/gm)?.length ?? 0), 0);
check(`${nPrices} price rows`, grid(wb0, 'Prices').length - 1 === nPrices, grid(wb0, 'Prices').length);

const same = applyWorkbook(book, styles, shelves);
check('untouched upload changes nothing', same.errors.length === 0 && same.files.length === 0, same);

// Stock change on 106 and one price change on the first priced style.
const firstPriced = grid(wb0, 'Prices')[1];
const edited = edit(book, (wb) => {
  const s = grid(wb, 'Styles'), p = grid(wb, 'Prices');
  const h = s[0], i106 = s.findIndex((r) => r[0] === '106');
  s[i106][h.indexOf('Stock (yards)')] = 6500;
  s[i106][h.indexOf('Status')] = 'low';
  p[1][p[0].indexOf('Price (USD)')] = 99.99;
  put(wb, 'Styles', s); put(wb, 'Prices', p);
});
const r1 = applyWorkbook(edited, styles, shelves);
check('two files change', r1.errors.length === 0 && r1.files.length === (firstPriced[0] === '106' ? 1 : 2), r1);
const f106 = r1.files.find((f) => f.path.endsWith('/106.md'))!;
const before = readFileSync('src/content/styles/106.md', 'utf8').split('\n'), after = f106.text.split('\n');
const diff = after.filter((l, i) => l !== before[i]);
check('106.md: only stock and status lines differ', before.length === after.length && diff.length === 2 && diff.includes('stock_yards: 6500') && diff.some((l) => /^status: "?low"?$/.test(l)), diff);
const pf = r1.files.find((f) => f.path.endsWith(`/${firstPriced[0]}.md`))!;
check('price file keeps its body and photos', pf.text.includes('usd: 99.99') && pf.text.split('---').slice(2).join('---') === readFileSync(pf.path, 'utf8').split('---').slice(2).join('---'));

// New style, bad status, unknown Row ID, and a deleted Prices sheet.
const added = edit(book, (wb) => { const s = grid(wb, 'Styles'); s.push([null, '9999', 'Style 9999', 'Light', 'In stock', 120]); put(wb, 'Styles', s); });
const r2 = applyWorkbook(added, styles, shelves);
check('new style creates 9999.md', r2.errors.length === 0 && r2.files.length === 1 && r2.files[0].path.endsWith('/9999.md') && r2.changes[0].created, r2);
console.log(r2.files[0]?.text);
const bad = edit(book, (wb) => { const s = grid(wb, 'Styles'); s[1][s[0].indexOf('Status')] = 'maybe'; s[2][0] = 'nope'; put(wb, 'Styles', s); });
const r3 = applyWorkbook(bad, styles, shelves);
check('bad cells are refused with row numbers', r3.files.length === 0 && r3.errors.some((e) => e.includes('row 2') && e.includes('Status')) && r3.errors.some((e) => e.includes('"nope"')), r3.errors);
const noPrices = edit(book, (wb) => { delete wb.Sheets.Prices; wb.SheetNames = wb.SheetNames.filter((n) => n !== 'Prices'); });
const r4 = applyWorkbook(noPrices, styles, shelves);
check('deleting the Prices sheet leaves prices alone', r4.errors.length === 0 && r4.files.length === 0, r4);
const r5 = applyWorkbook(new TextEncoder().encode('hello'), styles, shelves);
check('a non-Excel file is refused', r5.errors.length > 0 && r5.files.length === 0, r5);

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
