// "Who's Who" current affairs without AI: reads who currently holds each office
// in scripts/facts/offices.json from the Wikipedia article's infobox, then builds
// the whos-who question pack from templates. Runs weekly in GitHub Actions; any
// change opens a pull request listing old → new for a person to confirm.
//
//   npm run facts            refresh from Wikipedia and rebuild the pack
//   npm run facts -- --dry   show what changed, write nothing
//   npm run facts -- --build rebuild the pack from offices.json only (offline)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const FACTS = path.join(here, 'facts/offices.json');
const CONTENT = path.resolve(here, '../public/content');
const PACK_ID = 'whos-who';
const UA = 'IlmSafarBot/1.0 (exam-prep quiz; https://github.com/mateen47/ilm-safar)';
const args = process.argv.slice(2);
const DRY = args.includes('--dry');
const BUILD_ONLY = args.includes('--build');
const today = new Date().toISOString().slice(0, 10);

interface Office { id: string; group: string; office: string; page: string; holder?: string; since?: string; checked?: string }
interface Facts { _about: string; offices: Office[] }
interface Question { id: string; q: string; options: string[]; answer: number; explain: string; difficulty?: number; source?: string; asOf?: string }

const facts: Facts = JSON.parse(readFileSync(FACTS, 'utf8'));
const readJson = (rel: string) => JSON.parse(readFileSync(path.join(CONTENT, rel), 'utf8'));
const writeJson = (file: string, data: unknown) => writeFileSync(file, JSON.stringify(data, null, 2) + '\n');

// ---------- reading infoboxes ----------

/** Section 0 wikitext for up to 50 pages per request, following redirects. */
async function fetchLeads(pages: string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (let i = 0; i < pages.length; i += 50) {
    const batch = pages.slice(i, i + 50);
    const url = 'https://en.wikipedia.org/w/api.php?' + new URLSearchParams({
      action: 'query', prop: 'revisions', rvprop: 'content', rvslots: 'main', rvsection: '0',
      titles: batch.join('|'), redirects: '1', format: 'json', formatversion: '2',
    });
    let res: Response | undefined;
    for (let attempt = 0; attempt < 4; attempt++) {
      res = await fetch(url, { headers: { 'user-agent': UA } });
      if (res.status !== 429) break;
      await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
    }
    if (!res?.ok) throw new Error(`Wikipedia ${res?.status}`);
    const d = await res.json() as any;
    // Map requested titles through normalisation and redirects back to the page we read.
    const alias = new Map<string, string>();
    for (const n of [...(d.query.normalized ?? []), ...(d.query.redirects ?? [])]) alias.set(n.from, n.to);
    const resolve = (t: string) => { let x = t; for (let k = 0; k < 3 && alias.has(x); k++) x = alias.get(x)!; return x; };
    const byTitle = new Map<string, string>();
    for (const p of d.query.pages) if (p.revisions) byTitle.set(p.title, p.revisions[0].slots.main.content);
    for (const t of batch) { const w = byTitle.get(resolve(t)); if (w) out.set(t, w); }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return out;
}

/** Value of an infobox field, joined across lines until the next "| field =". */
function field(wikitext: string, name: string): string | null {
  const m = wikitext.match(new RegExp(`\\n\\s*\\|\\s*${name}\\s*=([^\\n]*(?:\\n(?!\\s*\\||\\s*\\}\\}).*)*)`, 'i'));
  return m ? m[1].trim() : null;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

/** The person named in the "incumbent" field: the last wiki link that is not a rank, title or file. */
function parseHolder(raw: string | null): string | null {
  if (!raw) return null;
  const v = raw.replace(/<ref[^>]*\/>/g, '').replace(/<ref[\s\S]*?<\/ref>/g, '').replace(/<!--[\s\S]*?-->/g, '');
  if (/^\s*(vacant|none|position abolished)\b/i.test(v.replace(/\[\[|\]\]/g, ''))) return null;
  const links = [...v.matchAll(/\[\[([^\]|#]+)(?:\|([^\]]+))?\]\]/g)]
    .map((m) => ({ target: m[1].trim(), label: (m[2] ?? m[1]).trim() }))
    .filter((l) => !/^(file|image|category):/i.test(l.target))
    .filter((l) => !/\b(field marshal|general|admiral|air chief marshal|marshal|justice|sir|dr\.?|honourable|acting|caretaker|lieutenant|mian|chaudhry rank)\b/i.test(l.target) || l.target.split(' ').length > 3);
  if (links.length) return links[links.length - 1].label.replace(/\s*\(.*?\)\s*$/, '');
  const plain = v.replace(/\{\{[^}]*\}\}/g, '').replace(/<[^>]+>/g, ' ').replace(/'''?/g, '').trim();
  return plain && plain.length < 50 ? plain : null;
}

function parseSince(raw: string | null): string | undefined {
  if (!raw) return undefined;
  const v = raw.replace(/<ref[\s\S]*?(\/>|<\/ref>)/g, '');
  const t = v.match(/\{\{\s*(?:start date|start date and age|start-date)\s*(?:\|\s*df=\w+)?\s*\|\s*(\d{4})\s*(?:\|\s*(\d{1,2}))?\s*(?:\|\s*(\d{1,2}))?/i);
  if (t) return [t[1], t[2]?.padStart(2, '0'), t[3]?.padStart(2, '0')].filter(Boolean).join('-');
  const d = v.match(/(\d{1,2})\s+([A-Z][a-z]+)\s+(\d{4})/) ?? v.match(/([A-Z][a-z]+)\s+(\d{1,2}),\s+(\d{4})/);
  if (d) {
    const [day, mon] = /^\d/.test(d[1]) ? [d[1], d[2]] : [d[2], d[1]];
    const mi = MONTHS.indexOf(mon.toLowerCase());
    if (mi >= 0) return `${d[3]}-${String(mi + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
  }
  const y = v.match(/\b(19|20)\d{2}\b/);
  return y ? y[0] : undefined;
}

// ---------- building questions ----------

const wikiUrl = (page: string) => 'https://en.wikipedia.org/wiki/' + encodeURIComponent(page.replace(/ /g, '_'));

function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; }

/** Three wrong options, preferring the same group, chosen stably so weekly diffs stay small. */
function pick<T>(pool: T[], key: (t: T) => string, seed: string, n = 3): T[] {
  return [...pool].sort((a, b) => hash(seed + key(a)) - hash(seed + key(b))).slice(0, n);
}

function sinceText(since?: string) {
  if (!since) return '';
  const [y, m, d] = since.split('-');
  if (!m) return ` since ${y}`;
  const month = MONTHS[Number(m) - 1][0].toUpperCase() + MONTHS[Number(m) - 1].slice(1);
  return ` since ${d ? Number(d) + ' ' : ''}${month} ${y}`;
}

function buildPack(offices: Office[]) {
  const known = offices.filter((o) => o.holder);
  const questions: Question[] = [];
  for (const o of known) {
    const same = known.filter((x) => x.id !== o.id && x.holder !== o.holder);
    const near = same.filter((x) => x.group === o.group);
    const far = same.filter((x) => x.group !== o.group && x.group.split('-')[0] === o.group.split('-')[0]);
    const people = [...pick(near, (x) => x.id, o.id), ...pick(far, (x) => x.id, o.id)]
      .map((x) => x.holder!).filter((h, i, a) => a.indexOf(h) === i).slice(0, 3);
    if (people.length < 3) continue;
    const order = hash(o.id) % 4; // put the right answer in a stable but varied slot
    const opts = [...people]; opts.splice(order, 0, o.holder!);
    const base = { source: wikiUrl(o.page), asOf: o.checked ?? today };
    questions.push({
      id: `ww-${o.id}`, q: `Who is the current ${o.office}?`, options: opts, answer: order,
      explain: `${o.holder} has been ${o.office}${sinceText(o.since)}. The other names hold different offices, a common exam trap.`,
      difficulty: o.group.startsWith('world') ? 2 : 1, ...base,
    });
    // Reverse question: which office does this person hold?
    const otherOffices = pick(offices.filter((x) => x.id !== o.id && x.group === o.group), (x) => x.id, 'r' + o.id)
      .concat(pick(offices.filter((x) => x.group !== o.group && x.group.split('-')[0] === o.group.split('-')[0]), (x) => x.id, 'r' + o.id))
      .map((x) => x.office).filter((t, i, a) => a.indexOf(t) === i && t !== o.office).slice(0, 3);
    // Skip when the person holds two offices (e.g. a minister with two portfolios): the answer would be ambiguous.
    if (otherOffices.length === 3 && known.filter((x) => x.holder === o.holder).length === 1) {
      const ro = hash('r' + o.id) % 4; const ropts = [...otherOffices]; ropts.splice(ro, 0, o.office);
      questions.push({
        id: `ww-${o.id}-r`, q: `${o.holder} currently serves as:`, options: ropts, answer: ro,
        explain: `${o.holder} has been ${o.office}${sinceText(o.since)}.`, difficulty: 2, ...base,
      });
    }
  }
  return {
    id: PACK_ID, title: "Who's Who", icon: '🏛️', color: '#4dd0e1', reviewed: today,
    note: 'Generated by scripts/update-facts.ts from Wikipedia infoboxes. Edit scripts/facts/offices.json, not this file.',
    questions,
  };
}

// ---------- main ----------

async function main() {
  const changes: string[] = [];
  const problems: string[] = [];
  if (!BUILD_ONLY) {
    const leads = await fetchLeads(facts.offices.map((o) => o.page));
    for (const o of facts.offices) {
      const w = leads.get(o.page);
      if (!w) { problems.push(`${o.office}: page "${o.page}" not found`); continue; }
      const holder = parseHolder(field(w, 'incumbent'));
      const since = parseSince(field(w, 'incumbentsince') ?? field(w, 'incumbent_since'));
      if (!holder) { problems.push(`${o.office}: couldn't read the incumbent (vacant or unusual infobox): ${wikiUrl(o.page)}`); continue; }
      if (holder !== o.holder) {
        changes.push(`- **${o.office}**: ${o.holder ?? '(new)'} → **${holder}**${since ? ` (since ${since})` : ''}. [Check on Wikipedia](${wikiUrl(o.page)})`);
        o.holder = holder; o.since = since;
      } else if (since && since !== o.since) o.since = since;
      o.checked = today;
    }
  }
  const pack = buildPack(facts.offices);
  console.log(changes.length ? `Changes:\n${changes.join('\n')}` : 'No office changes.');
  if (problems.length) console.log(`\nCould not check:\n${problems.map((p) => '- ' + p).join('\n')}`);
  console.log(`\n${pack.questions.length} questions from ${facts.offices.filter((o) => o.holder).length} offices.`);
  if (DRY) return;

  writeJson(FACTS, facts);
  const file = path.join(CONTENT, `packs/${PACK_ID}.json`);
  let old: { questions: Question[] } | null = null;
  try { old = JSON.parse(readFileSync(file, 'utf8')); } catch { /* first run */ }
  // Only the questions matter for "did it change" (checked/asOf dates move every week).
  const strip = (qs: Question[]) => JSON.stringify(qs.map(({ asOf, ...q }) => q));
  if (old && strip(old.questions) === strip(pack.questions)) return;
  writeJson(file, pack);
  const m = readJson('manifest.json');
  m.version++; m.updated = today;
  const ref = m.packs.find((p: { id: string }) => p.id === PACK_ID);
  if (ref) ref.version++; else m.packs.push({ id: PACK_ID, file: `packs/${PACK_ID}.json`, version: 1 });
  // First run: offer the pack in the civil-service exams.
  for (const e of m.exams) if (['pms', 'css'].includes(e.id) && !e.packs.includes(PACK_ID)) e.packs.splice(2, 0, PACK_ID);
  writeJson(path.join(CONTENT, 'manifest.json'), m);
  // For the workflow's PR body.
  writeFileSync(path.join(here, 'facts/.last-changes.md'),
    (changes.length ? changes.join('\n') : '- Questions rebuilt (no holder changes).') +
    (problems.length ? `\n\n**Could not check** (fix the page title in offices.json, or leave it):\n${problems.map((p) => '- ' + p).join('\n')}` : ''));
}

main().catch((e) => { console.error(e); process.exit(1); });
