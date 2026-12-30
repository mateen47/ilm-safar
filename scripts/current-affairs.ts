// Weekly: read recent headlines from news RSS feeds and draft new Current
// Affairs MCQs grounded ONLY in those items. Output goes to a pull request,
// where a person reviews it before anything reaches students.
//
//   npx tsx scripts/current-affairs.ts [--days 8] [--count 12] [--dry]
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  CONTENT, WRITER_SYSTEM, accept, bumpManifest, generate, readJson, toQuestion, today, writeJson, type Pack,
} from './lib/ai';

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const DAYS = Number(arg('days', '8'));
const COUNT = Number(arg('count', '12'));
const DRY = process.argv.includes('--dry');
const PACK = 'current-affairs';

interface Item { title: string; summary: string; link: string; date: Date; feed: string }

const decode = (s: string) => s
  .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&#0?39;|&apos;|&#8217;|&#8216;/g, "'").replace(/&#8220;|&#8221;/g, '"').replace(/&#\d+;/g, ' ')
  .replace(/\s+/g, ' ').trim();
const tag = (xml: string, t: string) => decode(xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1] ?? '');

async function readFeed(name: string, url: string): Promise<Item[]> {
  try {
    const res = await fetch(url, { headers: { 'user-agent': 'IlmSafarBot/1.0 (education; rss)' }, signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(String(res.status));
    const xml = await res.text();
    return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)].map((m) => ({
      title: tag(m[0], 'title'),
      summary: tag(m[0], 'description').slice(0, 400),
      link: tag(m[0], 'link'),
      date: new Date(tag(m[0], 'pubDate') || Date.now()),
      feed: name,
    }));
  } catch (e) {
    console.warn(`! ${name}: ${(e as Error).message}`);
    return [];
  }
}

async function main() {
  const sources = JSON.parse(readFileSync(path.join(CONTENT, '../../scripts/news-sources.json'), 'utf8')) as {
    feeds: { name: string; url: string }[];
  };
  const cutoff = Date.now() - DAYS * 86_400_000;
  const all = (await Promise.all(sources.feeds.map((f) => readFeed(f.name, f.url)))).flat();
  const seen = new Set<string>();
  const items = all
    .filter((i) => i.title && i.link && i.date.getTime() >= cutoff)
    .filter((i) => { const k = i.title.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 160);
  console.log(`Read ${all.length} items, ${items.length} recent unique headlines.`);
  if (items.length < 10) throw new Error('Too few headlines to work from; check feeds.');

  const pack = readJson<Pack>(`packs/${PACK}.json`);
  const digest = items.map((i, n) =>
    `[${n}] (${i.feed}, ${i.date.toISOString().slice(0, 10)}) ${i.title}${i.summary ? ' — ' + i.summary : ''}\n    ${i.link}`).join('\n');

  const prompt = `Today is ${today()}. Below are news headlines from the last ${DAYS} days.

Write up to ${COUNT} current-affairs MCQs of the kind PPSC/FPSC/CSS examiners set: appointments to major offices, new laws and constitutional amendments, treaties and agreements, summits and the cities hosting them, international organisations, major economic figures (budget, IMF programmes), awards, sports results of national importance, census or survey results, records and firsts.

Strict grounding rules:
- Every question must be answerable from ONE item below. Put that item's exact link in "source".
- Use only facts stated in the item. You may add widely known background (e.g. what an organisation is) to the explanation, never to the answer.
- Skip crime, celebrity, opinion, rumours, local incidents, and anything still uncertain or disputed.
- Do not ask about things that may change within weeks (e.g. "current price of petrol").
- Distractors must be the same type as the answer (other countries, other years, other officials).
- If fewer than ${COUNT} items are exam-worthy, return fewer questions.

Questions already in the pack (do not repeat):
${pack.questions.map((q) => '- ' + q.q).join('\n')}

Headlines:
${digest}`;

  const drafts = await generate(WRITER_SYSTEM, prompt);
  const links = new Set(items.map((i) => i.link));
  const stamp = today().replace(/-/g, '');
  let n = 0;
  const added = [];
  for (const g of drafts) {
    const why = !links.has(g.source) ? 'source link not from the feed list' : accept(g, [...pack.questions, ...added]);
    if (why) { console.warn(`  skipped: ${why} — ${g.q}`); continue; }
    added.push(toQuestion(g, `ca-${stamp}-${String(++n).padStart(2, '0')}`, { source: g.source, asOf: today() }));
  }
  console.log(`Drafted ${drafts.length}, accepted ${added.length}.`);
  if (!added.length) return;
  for (const q of added) console.log(`  + ${q.q}  →  ${q.options[0]}`);
  if (DRY) return;

  pack.questions.push(...added);
  pack.reviewed = today();
  writeJson(`packs/${PACK}.json`, pack);
  console.log(`Manifest is now v${bumpManifest(PACK)}.`);
}

main().catch((e) => { console.error(e); process.exit(1); });
