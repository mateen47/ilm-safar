// Shared helpers for the question generators: Claude call, pack I/O, checks.
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
export const CONTENT = path.resolve(here, '../../public/content');

export const MODEL = 'claude-opus-5-5';

export const GenQuestion = z.object({
  q: z.string().describe('The question stem, ending with ":" or "?"'),
  correct: z.string().describe('The single correct option'),
  distractors: z.array(z.string()).describe('Exactly three plausible but clearly wrong options'),
  explain: z.string().describe('2-3 sentences: why the answer is right and what the trap options confuse'),
  hook: z.string().describe('Optional short memory trick; empty string if none'),
  difficulty: z.number().int().describe('1 easy, 2 medium, 3 hard'),
  source: z.string().describe('For current affairs: the exact source link used; otherwise empty string'),
});
export const GenBatch = z.object({ questions: z.array(GenQuestion) });
export type GenQuestionT = z.infer<typeof GenQuestion>;

export interface Question {
  id: string; q: string; options: string[]; answer: number; explain: string;
  hook?: string; difficulty?: number; source?: string; asOf?: string;
}
export interface Pack { id: string; title: string; icon: string; color: string; reviewed: string; questions: Question[] }

export function readJson<T>(rel: string): T {
  return JSON.parse(readFileSync(path.join(CONTENT, rel), 'utf8')) as T;
}
export function writeJson(rel: string, data: unknown) {
  writeFileSync(path.join(CONTENT, rel), JSON.stringify(data, null, 2) + '\n');
}

export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Rejects malformed questions and near-duplicates of what the pack already has. */
export function accept(g: GenQuestionT, existing: Question[]): string | null {
  if (g.distractors.length !== 3) return 'needs exactly 3 distractors';
  const opts = [g.correct, ...g.distractors].map(norm);
  if (new Set(opts).size !== 4) return 'duplicate options';
  if (opts.some((o) => !o)) return 'empty option';
  if (g.q.length < 10 || g.explain.length < 30) return 'too short';
  const stem = norm(g.q);
  if (existing.some((e) => norm(e.q) === stem)) return 'duplicate question';
  return null;
}

export function toQuestion(g: GenQuestionT, id: string, extra: Partial<Question> = {}): Question {
  const q: Question = {
    id, q: g.q.trim(), options: [g.correct.trim(), ...g.distractors.map((d) => d.trim())], answer: 0,
    explain: g.explain.trim(), difficulty: Math.min(3, Math.max(1, g.difficulty)), ...extra,
  };
  if (g.hook.trim()) q.hook = g.hook.trim();
  return q;
}

export function bumpManifest(packId: string) {
  const m = readJson<{ version: number; updated: string; packs: { id: string; version: number }[] }>('manifest.json');
  m.version++;
  m.updated = today();
  const ref = m.packs.find((p) => p.id === packId);
  if (ref) ref.version++;
  writeJson('manifest.json', m);
  return m.version;
}

const client = new Anthropic();

export async function generate(system: string, prompt: string): Promise<GenQuestionT[]> {
  const res = await client.beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'high', format: betaZodOutputFormat(GenBatch) },
    system,
    messages: [{ role: 'user', content: prompt }],
  });
  if (res.stop_reason === 'refusal') throw new Error('Model declined the request');
  if (res.stop_reason === 'max_tokens') throw new Error('Output cut off: ask for fewer questions per call');
  if (!res.parsed_output) throw new Error('Could not parse model output');
  return res.parsed_output.questions;
}

export const WRITER_SYSTEM = `You write multiple-choice questions for Pakistani competitive exams (PMS, CSS, MDCAT, ECAT).
Rules:
- Original wording. Never copy questions or explanations from prep websites or books.
- Exactly one option must be correct; the three distractors must be plausible to an underprepared student but unambiguously wrong.
- Never use "All of the above" or "None of these" unless the question genuinely needs it.
- Facts must be ones you are certain of. If unsure about a fact, skip it rather than guess.
- Explanations teach the concept, not just restate the answer, and name the common confusion.
- Use plain English a Pakistani student would understand. Use Pakistani context where natural.`;
