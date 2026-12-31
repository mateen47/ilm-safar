// Client for the Ilm Safar Worker API. Everything here is optional: with no
// VITE_API_URL configured, reports and stats are simply hidden.
const API = ((import.meta.env.VITE_API_URL as string | undefined) ?? '').replace(/\/+$/, '');
const QUEUE_KEY = 'ilm.answerQueue';

export const apiEnabled = !!API;

export type ReportReason = 'wrong-answer' | 'confusing' | 'outdated' | 'typo' | 'other';
export interface QStat { seen: number; correct: number }

export async function sendReport(r: { qid: string; reason: ReportReason; note: string; chosen?: string; version: number }) {
  if (!API) return false;
  try {
    const res = await fetch(`${API}/v1/report`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Answers are queued locally and sent in batches, so offline play still counts later. */
export function queueAnswer(qid: string, correct: boolean) {
  if (!API) return;
  const q = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as { qid: string; correct: boolean }[];
  q.push({ qid, correct });
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q.slice(-500)));
}

export async function flushAnswers() {
  if (!API) return;
  const q = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]') as { qid: string; correct: boolean }[];
  while (q.length) {
    const batch = q.slice(0, 50);
    try {
      const res = await fetch(`${API}/v1/answers`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers: batch }),
      });
      if (!res.ok) break;
    } catch {
      break;
    }
    q.splice(0, batch.length);
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
  }
}

export async function fetchStats(ids: string[]): Promise<Record<string, QStat>> {
  if (!API || !ids.length) return {};
  try {
    const res = await fetch(`${API}/v1/stats?ids=${encodeURIComponent(ids.slice(0, 50).join(','))}`);
    return res.ok ? ((await res.json()) as Record<string, QStat>) : {};
  } catch {
    return {};
  }
}

// ---------------- leaderboards ----------------
// Opt-in: nothing is sent until the player picks a nickname. The player id is random,
// made on this device, and only ever used to keep that player's best score.
const PLAYER_KEY = 'ilm.player';
const NICK_KEY = 'ilm.nick';
const SCORE_QUEUE = 'ilm.scoreQueue';

export type BoardKind = 'daily' | 'blitz' | 'survival' | 'fof' | 'boss';
export type Period = 'day' | 'yesterday' | 'week' | 'all';
export interface Rank { rank: number; score: number }
export interface BoardRow { rank: number; name: string; score: number; correct: number; me?: boolean }
export interface Board { period: string; total: number; top: BoardRow[]; me: Rank | null }
interface PendingScore { exam: string; kind: BoardKind; score: number; correct: number; answered: number; day?: string }
/** Ranks after posting. Game modes fill week and all; the Daily Gauntlet fills day and week. */
export interface Posted { day?: Rank | null; week: Rank | null; all?: Rank | null; counted?: boolean }

function playerId() {
  let id = localStorage.getItem(PLAYER_KEY);
  if (!id || !/^[a-f0-9]{32}$/.test(id)) {
    id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(PLAYER_KEY, id);
  }
  return id;
}

export const getNick = () => localStorage.getItem(NICK_KEY) ?? '';
/** Same shape the server accepts; the server also filters offensive names. */
export const nickLooksOk = (n: string) => /^[\p{L}\p{M}\p{N} _.-]{3,16}$/u.test(n.replace(/\s+/g, ' ').trim());

/** 'ok', 'name' (not allowed), or 'offline'. */
export async function setNick(name: string): Promise<'ok' | 'name' | 'offline'> {
  if (!API) return 'offline';
  try {
    const res = await fetch(`${API}/v1/player`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ player: playerId(), name }),
    });
    if (res.status === 400) return 'name';
    if (!res.ok) return 'offline';
    localStorage.setItem(NICK_KEY, ((await res.json()) as { name: string }).name);
    return 'ok';
  } catch {
    return 'offline';
  }
}

/** Removes every score and the nickname from the server, then forgets them here. */
export async function leaveBoards(): Promise<boolean> {
  if (!API) return false;
  try {
    const res = await fetch(`${API}/v1/player/delete`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ player: playerId() }),
    });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  localStorage.removeItem(NICK_KEY);
  localStorage.removeItem(SCORE_QUEUE);
  localStorage.removeItem(PLAYER_KEY);
  return true;
}

async function postScore(s: PendingScore): Promise<Posted | 'retry' | 'drop'> {
  try {
    const res = await fetch(`${API}/v1/score`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ player: playerId(), name: getNick(), ...s }),
    });
    if (res.status === 400) return 'drop';
    if (!res.ok) return 'retry';
    return (await res.json()) as Posted;
  } catch {
    return 'retry';
  }
}

/** Sends a finished run. Offline runs wait in a small queue and go with the next one. */
export async function submitScore(s: PendingScore) {
  if (!API || !getNick()) return null;
  await flushScores();
  const r = await postScore(s);
  if (r === 'retry') {
    const q = JSON.parse(localStorage.getItem(SCORE_QUEUE) ?? '[]') as PendingScore[];
    q.push(s);
    localStorage.setItem(SCORE_QUEUE, JSON.stringify(q.slice(-20)));
    return null;
  }
  return r === 'drop' ? null : r;
}

export async function flushScores() {
  if (!API || !getNick()) return;
  const q = JSON.parse(localStorage.getItem(SCORE_QUEUE) ?? '[]') as PendingScore[];
  while (q.length) {
    if ((await postScore(q[0])) === 'retry') break;
    q.shift();
    localStorage.setItem(SCORE_QUEUE, JSON.stringify(q));
  }
}

export async function fetchBoard(exam: string, kind: BoardKind, period: Period): Promise<Board | null> {
  if (!API) return null;
  try {
    const p = new URLSearchParams({ exam, kind, period });
    if (getNick()) p.set('player', playerId());
    const res = await fetch(`${API}/v1/leaderboard?${p}`);
    return res.ok ? ((await res.json()) as Board) : null;
  } catch {
    return null;
  }
}
