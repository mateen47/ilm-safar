// Bulk question bank builder for the stable subjects (Biology, Pakistan Affairs, …).
// Walks the syllabus topics for a pack and drafts N questions per topic.
// Run it in GitHub Actions (opens a PR for review) or locally:
//
//   npx tsx scripts/generate-bank.ts --pack mdcat-biology --per-topic 10
//   npx tsx scripts/generate-bank.ts --pack pak-affairs --per-topic 8 --topics "Constitutional history,Wars"
//   npx tsx scripts/generate-bank.ts --all --per-topic 5
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  CONTENT, WRITER_SYSTEM, accept, bumpManifest, generate, readJson, toQuestion, today, writeJson,
  type Pack, type Question,
} from './lib/ai';

const arg = (k: string, d = '') => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const PER_TOPIC = Math.min(15, Number(arg('per-topic', '8')));
const ONLY = arg('topics').split(',').map((s) => s.trim()).filter(Boolean);
const DRY = process.argv.includes('--dry');

interface Syllabus { [packId: string]: { exam: string; subject: string; topics: string[] } }
const syllabus = JSON.parse(readFileSync(path.join(CONTENT, '../../scripts/syllabus.json'), 'utf8')) as Syllabus;

function nextId(pack: Pack): () => string {
  const prefix = pack.questions[0]?.id.split('-')[0] ?? pack.id.slice(0, 2);
  let n = Math.max(0, ...pack.questions.map((q) => Number(q.id.split('-').pop()) || 0));
  return () => `${prefix}-${String(++n).padStart(3, '0')}`;
}

async function buildPack(packId: string) {
  const spec = syllabus[packId];
  if (!spec) throw new Error(`No syllabus entry for ${packId}`);
  const pack = readJson<Pack>(`packs/${packId}.json`);
  const id = nextId(pack);
  const topics = ONLY.length ? spec.topics.filter((t) => ONLY.some((o) => t.toLowerCase().includes(o.toLowerCase()))) : spec.topics;
  const added: Question[] = [];

  for (const topic of topics) {
    const pool = [...pack.questions, ...added];
    const prompt = `Exam: ${spec.exam}. Subject: ${spec.subject}. Topic: ${topic}.

Write ${PER_TOPIC} MCQs on this topic at the level of the real ${spec.exam} paper. Mix difficulty: about a third each of 1, 2 and 3.
Cover different sub-points of the topic; do not ask the same fact twice.
Prefer understanding over trivia: causes, comparisons, applications, "which is NOT", short calculations where the subject uses them.
Leave "source" as an empty string.

Questions already in this pack (do not repeat or rephrase these):
${pool.map((q) => '- ' + q.q).join('\n')}`;
    try {
      const drafts = await generate(WRITER_SYSTEM, prompt);
      let ok = 0;
      for (const g of drafts) {
        const why = accept(g, [...pack.questions, ...added]);
        if (why) { console.warn(`    skipped (${why}): ${g.q}`); continue; }
        added.push(toQuestion(g, id()));
        ok++;
      }
      console.log(`  ${topic}: +${ok}`);
    } catch (e) {
      console.warn(`  ${topic}: failed (${(e as Error).message})`);
    }
  }

  console.log(`${packId}: ${added.length} new questions (pack had ${pack.questions.length}).`);
  if (DRY || !added.length) return;
  pack.questions.push(...added);
  pack.reviewed = today();
  writeJson(`packs/${packId}.json`, pack);
  console.log(`Manifest is now v${bumpManifest(packId)}.`);
}

async function main() {
  const ids = process.argv.includes('--all') ? Object.keys(syllabus) : [arg('pack')];
  if (!ids[0]) throw new Error('Pass --pack <id> or --all');
  for (const p of ids) await buildPack(p);
}

main().catch((e) => { console.error(e); process.exit(1); });
