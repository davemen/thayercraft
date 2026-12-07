// Cloudflare Pages Function behind /admin/sheet/ (public/admin/sheet/index.html).
//   GET  /admin/sheet/api                 → the current catalogue as an .xlsx, read live from GitHub
//   POST /admin/sheet/api?mode=check      → body: the edited .xlsx; returns what would change
//   POST /admin/sheet/api?mode=publish&expect=<oid> → commits those changes to main in one commit;
//        the Deploy action then rebuilds the site (about a minute).
// Every call needs the x-sheet-password header. Secrets (Pages project settings):
//   UPLOAD_PASSWORD  the password the owner types
//   GITHUB_TOKEN     fine-grained token, Contents read/write on davemen/thayercraft only
import { applyWorkbook, buildWorkbook, readShelves, STYLES_DIR, type SourceFile } from '../../../src/lib/sheet.ts';

type Env = { UPLOAD_PASSWORD?: string; GITHUB_TOKEN?: string };
type Ctx = { request: Request; env: Env };
const OWNER = 'davemen', REPO = 'thayercraft', BRANCH = 'main';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function sha(s: string) { return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))); }
async function allowed(req: Request, env: Env) {
  const [a, b] = await Promise.all([sha(req.headers.get('x-sheet-password') ?? ''), sha(env.UPLOAD_PASSWORD!)]);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function gql(env: Env, query: string, variables: Record<string, unknown>) {
  const r = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${env.GITHUB_TOKEN}`, 'content-type': 'application/json', 'user-agent': 'thayercraft-sheet' },
    body: JSON.stringify({ query, variables }),
  });
  const out: any = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error("GitHub refused the site's access key (GITHUB_TOKEN); it has probably expired and needs renewing");
  if (!r.ok || out.errors) throw new Error(out.errors?.map((e: any) => e.message).join('; ') || `GitHub said ${r.status}`);
  return out.data;
}

// One consistent snapshot of the style and shelf files at the branch's current commit.
async function snapshot(env: Env) {
  const head = await gql(env, `query($o:String!,$n:String!,$r:String!){repository(owner:$o,name:$n){ref(qualifiedName:$r){target{oid}}}}`,
    { o: OWNER, n: REPO, r: `refs/heads/${BRANCH}` });
  const oid: string = head.repository.ref.target.oid;
  const tree = `entries{name object{...on Blob{text isTruncated}}}`;
  const d = await gql(env, `query($o:String!,$n:String!,$s:String!,$h:String!){repository(owner:$o,name:$n){
      styles:object(expression:$s){...on Tree{${tree}}} shelves:object(expression:$h){...on Tree{${tree}}}}}`,
    { o: OWNER, n: REPO, s: `${oid}:${STYLES_DIR}`, h: `${oid}:src/content/shelves` });
  const files = (t: any): SourceFile[] => t.entries.filter((e: any) => e.name.endsWith('.md')).map((e: any) => {
    if (e.object?.text == null || e.object.isTruncated) throw new Error(`could not read ${e.name}`);
    return { name: e.name, text: e.object.text };
  });
  return { oid, styles: files(d.repository.styles), shelves: readShelves(files(d.repository.shelves)) };
}

function base64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function onRequest({ request, env }: Ctx): Promise<Response> {
  if (!env.UPLOAD_PASSWORD || !env.GITHUB_TOKEN) return json({ errors: ['The spreadsheet upload is not set up yet (missing secrets).'] }, 503);
  if (!(await allowed(request, env))) {
    await new Promise((r) => setTimeout(r, 800));
    return json({ errors: ['Wrong password.'] }, 401);
  }
  const url = new URL(request.url);
  try {
    if (request.method === 'GET') {
      const snap = await snapshot(env);
      const day = new Date().toISOString().slice(0, 10);
      return new Response(buildWorkbook(snap.styles, snap.shelves), {
        headers: {
          'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'content-disposition': `attachment; filename="thayercraft-cloth-${day}.xlsx"`,
          'cache-control': 'no-store',
        },
      });
    }
    if (request.method !== 'POST') return json({ errors: ['Use GET or POST.'] }, 405);

    const bytes = new Uint8Array(await request.arrayBuffer());
    if (!bytes.length) return json({ errors: ['No file was sent.'] }, 400);
    if (bytes.length > 5_000_000) return json({ errors: ['That file is over 5 MB, which is far bigger than the catalogue. Is it the right file?'] }, 413);
    const snap = await snapshot(env);
    const out = applyWorkbook(bytes, snap.styles, snap.shelves);
    const summary = { changes: out.changes, notes: out.notes, head: snap.oid };
    if (out.errors.length) return json({ errors: out.errors, ...summary }, 422);
    if (url.searchParams.get('mode') !== 'publish') return json(summary);

    if (url.searchParams.get('expect') !== snap.oid) {
      return json({ errors: ['The site changed since you clicked Check (someone saved in the editor, or another upload went in). Click Check again to see the changes against the latest version.'], ...summary }, 409);
    }
    if (!out.files.length) return json({ ...summary, commit: null });
    const n = out.changes.length;
    const headline = `Spreadsheet upload: ${n} cloth style${n === 1 ? '' : 's'} changed`;
    const body = out.changes.map((c) => c.created ? `${c.style}: new style` : `${c.style}: ${c.fields.map((f) => `${f.field} ${f.from} → ${f.to}`).join(', ')}`).join('\n');
    const d = await gql(env, `mutation($i:CreateCommitOnBranchInput!){createCommitOnBranch(input:$i){commit{oid url}}}`, {
      i: {
        branch: { repositoryNameWithOwner: `${OWNER}/${REPO}`, branchName: BRANCH },
        expectedHeadOid: snap.oid,
        message: { headline, body: body.slice(0, 60_000) },
        fileChanges: { additions: out.files.map((f) => ({ path: f.path, contents: base64(f.text) })) },
      },
    });
    return json({ ...summary, commit: d.createCommitOnBranch.commit });
  } catch (e: any) {
    return json({ errors: [`GitHub problem: ${e?.message ?? e}. Nothing was published. If it keeps happening, tell Dave.`] }, 502);
  }
}
