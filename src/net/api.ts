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
