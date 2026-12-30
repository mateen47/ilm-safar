// Ilm Safar API: question reports and anonymous answer stats.
//
//   POST /v1/report          { qid, reason, note?, chosen?, version? }
//   POST /v1/answers         { answers: [{ qid, correct }] }   (max 50)
//   GET  /v1/stats?ids=a,b   -> { a: { seen, correct }, ... }   (max 50 ids)
//   GET  /v1/reports         admin: open reports           (Bearer ADMIN_TOKEN)
//   POST /v1/reports/:id     admin: { status: fixed|dismissed }
//
// No accounts and no personal data: clients are only rate-limited by a
// salted hash of their IP that changes every day.

interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
  ADMIN_TOKEN?: string;
  SALT?: string;
}

const REASONS = new Set(['wrong-answer', 'confusing', 'outdated', 'typo', 'other']);
const QID = /^[a-z0-9-]{3,40}$/;
const LIMITS = { report: 30, answers: 300 }; // per client per day

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  return allowed.includes(origin)
    ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET,POST,OPTIONS',
        'access-control-allow-headers': 'content-type,authorization', 'access-control-max-age': '86400', vary: 'origin' }
    : {};
}

function json(data: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', ...headers } });
}

async function sha256(s: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Returns false once this client has used up today's allowance for `kind`. */
async function allow(req: Request, env: Env, kind: keyof typeof LIMITS): Promise<boolean> {
  const day = new Date().toISOString().slice(0, 10);
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';
  const key = (await sha256(`${env.SALT ?? 'dev'}|${day}|${ip}`)).slice(0, 32) + ':' + kind;
  const row = await env.DB.prepare(
    `INSERT INTO rate (key, count, day) VALUES (?1, 1, ?2)
     ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count`,
  ).bind(key, day).first<{ count: number }>();
  if (Math.random() < 0.01) await env.DB.prepare('DELETE FROM rate WHERE day < ?1').bind(day).run();
  return (row?.count ?? 0) <= LIMITS[kind];
}

async function body<T>(req: Request): Promise<T | null> {
  if (Number(req.headers.get('content-length') ?? 0) > 16_000) return null;
  try { return (await req.json()) as T; } catch { return null; }
}

function isAdmin(req: Request, env: Env) {
  return !!env.ADMIN_TOKEN && req.headers.get('authorization') === `Bearer ${env.ADMIN_TOKEN}`;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '');

    try {
      if (req.method === 'GET' && path === '/v1/health') return json({ ok: true }, 200, h);

      if (req.method === 'POST' && path === '/v1/report') {
        const b = await body<{ qid?: string; reason?: string; note?: string; chosen?: string; version?: number }>(req);
        if (!b || !b.qid || !QID.test(b.qid) || !b.reason || !REASONS.has(b.reason)) return json({ error: 'bad request' }, 400, h);
        if (!(await allow(req, env, 'report'))) return json({ error: 'too many reports today' }, 429, h);
        await env.DB.prepare(
          'INSERT INTO reports (qid, reason, note, chosen, version, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)',
        ).bind(b.qid, b.reason, (b.note ?? '').slice(0, 500) || null, (b.chosen ?? '').slice(0, 200) || null,
          Number.isInteger(b.version) ? b.version : null, new Date().toISOString()).run();
        return json({ ok: true }, 201, h);
      }

      if (req.method === 'POST' && path === '/v1/answers') {
        const b = await body<{ answers?: { qid: string; correct: boolean }[] }>(req);
        const list = (b?.answers ?? []).filter((a) => a && QID.test(a.qid)).slice(0, 50);
        if (!list.length) return json({ error: 'bad request' }, 400, h);
        if (!(await allow(req, env, 'answers'))) return json({ ok: true, ignored: true }, 200, h);
        const stmt = env.DB.prepare(
          `INSERT INTO stats (qid, seen, correct) VALUES (?1, 1, ?2)
           ON CONFLICT(qid) DO UPDATE SET seen = seen + 1, correct = correct + ?2`,
        );
        await env.DB.batch(list.map((a) => stmt.bind(a.qid, a.correct ? 1 : 0)));
        return json({ ok: true }, 200, h);
      }

      if (req.method === 'GET' && path === '/v1/stats') {
        const ids = (url.searchParams.get('ids') ?? '').split(',').filter((id) => QID.test(id)).slice(0, 50);
        if (!ids.length) return json({}, 200, h);
        const { results } = await env.DB.prepare(
          `SELECT qid, seen, correct FROM stats WHERE qid IN (${ids.map((_, i) => `?${i + 1}`).join(',')})`,
        ).bind(...ids).all<{ qid: string; seen: number; correct: number }>();
        const out: Record<string, { seen: number; correct: number }> = {};
        for (const r of results) out[r.qid] = { seen: r.seen, correct: r.correct };
        return json(out, 200, { ...h, 'cache-control': 'public, max-age=300' });
      }

      if (path === '/v1/reports' && req.method === 'GET') {
        if (!isAdmin(req, env)) return json({ error: 'unauthorized' }, 401, h);
        const status = url.searchParams.get('status') ?? 'open';
        const { results } = await env.DB.prepare(
          'SELECT * FROM reports WHERE status = ?1 ORDER BY qid, created LIMIT 500',
        ).bind(status).all();
        return json(results, 200, h);
      }

      const m = path.match(/^\/v1\/reports\/(\d+)$/);
      if (m && req.method === 'POST') {
        if (!isAdmin(req, env)) return json({ error: 'unauthorized' }, 401, h);
        const b = await body<{ status?: string }>(req);
        if (!b?.status || !['fixed', 'dismissed', 'open'].includes(b.status)) return json({ error: 'bad request' }, 400, h);
        await env.DB.prepare('UPDATE reports SET status = ?1 WHERE id = ?2').bind(b.status, Number(m[1])).run();
        return json({ ok: true }, 200, h);
      }

      return json({ error: 'not found' }, 404, h);
    } catch (e) {
      console.error(e);
      return json({ error: 'server error' }, 500, h);
    }
  },
} satisfies ExportedHandler<Env>;
