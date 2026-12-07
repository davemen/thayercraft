// Drives functions/admin/sheet/api.ts with a fake GitHub that serves the local content files and records the
// commit it would make. No token, no network. Run: node scripts/sheet-api-test.ts
import { readdirSync, readFileSync } from 'node:fs';
import * as XLSX from 'xlsx';
import { onRequest } from '../functions/admin/sheet/api.ts';

const files = (dir: string) => readdirSync(dir).filter((n) => n.endsWith('.md')).map((name) => ({ name, object: { text: readFileSync(`${dir}/${name}`, 'utf8'), isTruncated: false } }));
let head = 'aaa111', commits: any[] = [];
globalThis.fetch = (async (url: string, init: any) => {
  if (!String(url).startsWith('https://api.github.com/graphql')) throw new Error('unexpected fetch ' + url);
  if (!init.headers.authorization.startsWith('bearer ')) return new Response('{}', { status: 401 });
  const { query, variables } = JSON.parse(init.body);
  if (query.includes('createCommitOnBranch')) {
    if (variables.i.expectedHeadOid !== head) return Response.json({ errors: [{ message: 'head moved' }] });
    commits.push(variables.i);
    return Response.json({ data: { createCommitOnBranch: { commit: { oid: 'bbb222', url: 'https://github.com/x/commit/bbb222' } } } });
  }
  if (query.includes('ref(qualifiedName')) return Response.json({ data: { repository: { ref: { target: { oid: head } } } } });
  if (!variables.s.startsWith(head + ':')) throw new Error('tree read not pinned to head');
  return Response.json({ data: { repository: { styles: { entries: files('src/content/styles') }, shelves: { entries: files('src/content/shelves') } } } });
}) as any;

const env = { UPLOAD_PASSWORD: 'pw', GITHUB_TOKEN: 'fake' };
const req = (method: string, q: string, body?: Uint8Array, pw = 'pw') =>
  onRequest({ request: new Request(`https://x/admin/sheet/api${q}`, { method, body, headers: { 'x-sheet-password': pw } }), env });
let failed = 0;
const check = (what: string, ok: boolean, detail?: unknown) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) { failed++; console.log(detail); } };

check('wrong password → 401', (await req('GET', '', undefined, 'nope')).status === 401);
check('missing secrets → 503', (await onRequest({ request: new Request('https://x/admin/sheet/api'), env: {} })).status === 503);

const dl = await req('GET', '');
const book = new Uint8Array(await dl.arrayBuffer());
check('download is an xlsx', dl.status === 200 && /attachment; filename="thayercraft-cloth-\d{4}-\d\d-\d\d\.xlsx"/.test(dl.headers.get('content-disposition') ?? '') && book[0] === 0x50);

const wb = XLSX.read(book, { type: 'array' });
const s = XLSX.utils.sheet_to_json<any[]>(wb.Sheets.Styles, { header: 1, defval: null });
const i = s.findIndex((r) => r[0] === '106');
s[i][s[0].indexOf('Stock (yards)')] = 6500;
wb.Sheets.Styles = XLSX.utils.aoa_to_sheet(s);
const edited = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));

const c = await req('POST', '?mode=check', edited), cj: any = await c.json();
check('check lists one change for 106', c.status === 200 && cj.changes.length === 1 && cj.changes[0].fields[0].to === '6500' && cj.head === head && commits.length === 0, cj);

head = 'ccc333';
const stale = await req('POST', '?mode=publish&expect=aaa111', edited);
check('publish after the site moved → 409, no commit', stale.status === 409 && commits.length === 0);

const p = await req('POST', `?mode=publish&expect=${head}`, edited), pj: any = await p.json();
const add = commits[0]?.fileChanges.additions ?? [];
const text = add[0] ? new TextDecoder().decode(Uint8Array.from(atob(add[0].contents), (ch) => ch.charCodeAt(0))) : '';
check('publish makes one commit with one file', p.status === 200 && pj.commit?.oid === 'bbb222' && commits.length === 1 && add.length === 1 && add[0].path === 'src/content/styles/106.md', pj);
check('committed 106.md has the new stock', text.includes('stock_yards: 6500') && text.startsWith('---\nstyle: "106"'), text);
check('commit message names the change', commits[0]?.message.headline === 'Spreadsheet upload: 1 cloth style changed' && commits[0].message.body.includes('106: Stock (yards) 7000 → 6500'), commits[0]?.message);

const bad = await req('POST', '?mode=check', new TextEncoder().encode('not excel'));
check('non-Excel upload → 422', bad.status === 422);

console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
