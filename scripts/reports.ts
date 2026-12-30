// Review what players reported, grouped by question, next to the question itself.
//
//   npm run reports                       live reports (token from ~/.config/ilm-safar/admin.env)
//   npm run reports -- --local            the local dev Worker
//   npm run reports -- --fixed 12 13      mark reports as fixed after editing the pack
//   npm run reports -- --dismiss 14       mark reports as not a real problem
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { readJson, type Pack } from './lib/ai';

// The deploy step saved the admin token here (readable only by you).
const saved = path.join(homedir(), '.config/ilm-safar/admin.env');
if (existsSync(saved)) {
  for (const line of readFileSync(saved, 'utf8').split('\n')) {
    const m = line.match(/^(\w+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
const LOCAL = process.argv.includes('--local');
const API = (LOCAL ? 'http://localhost:8799' : process.env.ILM_API_URL ?? 'https://ilm-safar-api.mateen47.workers.dev').replace(/\/+$/, '');
const TOKEN = LOCAL ? 'dev-admin' : process.env.ILM_ADMIN_TOKEN ?? '';
const auth = { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json' };

interface Report { id: number; qid: string; reason: string; note: string | null; chosen: string | null; version: number | null; created: string }

async function setStatus(ids: string[], status: string) {
  for (const id of ids) {
    const res = await fetch(`${API}/v1/reports/${id}`, { method: 'POST', headers: auth, body: JSON.stringify({ status }) });
    console.log(`#${id} → ${status}: ${res.ok ? 'ok' : res.status}`);
  }
}

async function main() {
  const fi = process.argv.indexOf('--fixed');
  const di = process.argv.indexOf('--dismiss');
  if (fi > 0) return setStatus(process.argv.slice(fi + 1).filter((a) => /^\d+$/.test(a)), 'fixed');
  if (di > 0) return setStatus(process.argv.slice(di + 1).filter((a) => /^\d+$/.test(a)), 'dismissed');

  const res = await fetch(`${API}/v1/reports`, { headers: auth });
  if (!res.ok) throw new Error(`API ${res.status}: check ILM_API_URL and ILM_ADMIN_TOKEN`);
  const reports = (await res.json()) as Report[];
  if (!reports.length) return console.log('No open reports. 🎉');

  const manifest = readJson<{ packs: { id: string; file: string }[] }>('manifest.json');
  const where = new Map<string, { pack: string; q: Pack['questions'][number] }>();
  for (const ref of manifest.packs) {
    const p = readJson<Pack>(ref.file);
    for (const q of p.questions) where.set(q.id, { pack: ref.file, q });
  }

  const byQ = new Map<string, Report[]>();
  for (const r of reports) byQ.set(r.qid, [...(byQ.get(r.qid) ?? []), r]);
  const sorted = [...byQ.entries()].sort((a, b) => b[1].length - a[1].length);

  for (const [qid, rs] of sorted) {
    const w = where.get(qid);
    console.log(`\n━━ ${qid}  (${rs.length} report${rs.length > 1 ? 's' : ''})  ${w ? 'public/content/' + w.pack : '(question no longer exists)'}`);
    if (w) {
      console.log(`   Q: ${w.q.q}`);
      console.log(`   ✓ ${w.q.options[w.q.answer]}   ✗ ${w.q.options.filter((_, i) => i !== w.q.answer).join(' | ')}`);
      if (w.q.source) console.log(`   source: ${w.q.source}`);
    }
    for (const r of rs) {
      console.log(`   #${r.id} [${r.reason}] ${r.created.slice(0, 10)}${r.chosen ? ` (picked "${r.chosen}")` : ''}${r.note ? `: ${r.note}` : ''}`);
    }
  }
  console.log(`\n${reports.length} open reports on ${byQ.size} questions.`);
}

main().catch((e) => { console.error(e.message ?? e); process.exit(1); });
