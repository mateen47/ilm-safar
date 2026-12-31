import type { Pack, Question } from '../content/types';

/**
 * Leitner-style spaced repetition. A card climbs a box each time you get it
 * right and falls back to box 1 when you miss it. Higher boxes come back later.
 */
const INTERVAL_DAYS = [0, 1, 3, 7, 16, 35];
const KEY = 'ilm.progress.v1';
const DAY = 86_400_000;

export interface Card { box: number; due: number; seen: number; right: number }

export interface Profile {
  xp: number;
  bestScore: number;
  streak: number;
  lastDaily: string; // YYYY-MM-DD
  cards: Record<string, Card>;
  /** Personal best score per game mode and exam, e.g. "blitz:pms". */
  best: Record<string, number>;
}

function blank(): Profile {
  return { xp: 0, bestScore: 0, streak: 0, lastDaily: '', cards: {}, best: {} };
}

export function loadProfile(): Profile {
  try {
    return { ...blank(), ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Profile>) };
  } catch {
    return blank();
  }
}

export function saveProfile(p: Profile) {
  localStorage.setItem(KEY, JSON.stringify(p));
}

export function record(p: Profile, qid: string, correct: boolean) {
  const c = p.cards[qid] ?? { box: 0, due: 0, seen: 0, right: 0 };
  c.seen++;
  if (correct) { c.right++; c.box = Math.min(c.box + 1, INTERVAL_DAYS.length - 1); }
  else c.box = 1;
  c.due = Date.now() + INTERVAL_DAYS[c.box] * DAY;
  p.cards[qid] = c;
}

/** 0..1 mastery of a pack: average box height across all its questions. */
export function mastery(p: Profile, pack: Pack): number {
  const max = INTERVAL_DAYS.length - 1;
  let sum = 0;
  for (const q of pack.questions) sum += (p.cards[q.id]?.box ?? 0) / max;
  return pack.questions.length ? sum / pack.questions.length : 0;
}

export function dueCount(p: Profile, qs: Question[]): number {
  const now = Date.now();
  return qs.filter((q) => p.cards[q.id] && p.cards[q.id].due <= now && p.cards[q.id].box < 5).length;
}

function shuffle<T>(a: T[], rnd: () => number = Math.random): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Due cards first, then unseen ones, then the rest: always useful practice. */
export function pickRun(p: Profile, qs: Question[], n: number): Question[] {
  const now = Date.now();
  const due = shuffle(qs.filter((q) => p.cards[q.id] && p.cards[q.id].due <= now));
  const fresh = shuffle(qs.filter((q) => !p.cards[q.id]));
  const rest = shuffle(qs.filter((q) => p.cards[q.id] && p.cards[q.id].due > now));
  return [...due, ...fresh, ...rest].slice(0, n);
}

export function pickDaily(qs: Question[], day: string, n: number): Question[] {
  const seed = [...day].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7);
  return shuffle([...qs].sort((a, b) => a.id.localeCompare(b.id)), seeded(seed)).slice(0, n);
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function finishDaily(p: Profile) {
  const t = today();
  if (p.lastDaily === t) return;
  const y = new Date(Date.now() - DAY);
  const yStr = `${y.getFullYear()}-${String(y.getMonth() + 1).padStart(2, '0')}-${String(y.getDate()).padStart(2, '0')}`;
  p.streak = p.lastDaily === yStr ? p.streak + 1 : 1;
  p.lastDaily = t;
}

const LADDERS: Record<string, string[]> = {
  civil: ['Aspirant', 'Candidate', 'Assistant Commissioner', 'Deputy Commissioner', 'Commissioner', 'Chief Secretary'],
  medical: ['Pre-Med Student', 'MBBS Aspirant', 'House Officer', 'Medical Officer', 'Registrar', 'Consultant'],
  engineering: ['Pre-Eng Student', 'ECAT Aspirant', 'Trainee Engineer', 'Engineer', 'Senior Engineer', 'Chief Engineer'],
};
const THRESHOLDS = [0, 500, 1500, 3500, 7000, 12000];

/** Rank titles follow the exam you're preparing for. */
export function ladderFor(examId: string | undefined): string {
  return examId === 'mdcat' ? 'medical' : examId === 'ecat' ? 'engineering' : 'civil';
}

export function rankFor(xp: number, ladder = 'civil'): { name: string; next: number } {
  const names = LADDERS[ladder] ?? LADDERS.civil;
  const ranks: [number, string][] = THRESHOLDS.map((t, i) => [t, names[i]]);
  let name = ranks[0][1];
  let next = ranks[1][0];
  for (let i = 0; i < ranks.length; i++) {
    if (xp >= ranks[i][0]) { name = ranks[i][1]; next = ranks[i + 1]?.[0] ?? ranks[i][0]; }
  }
  return { name, next };
}
