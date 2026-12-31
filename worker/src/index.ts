// Ilm Safar API: question reports and anonymous answer stats.
//
//   POST /v1/report          { qid, reason, note?, chosen?, version? }
//   POST /v1/answers         { answers: [{ qid, correct }] }   (max 50)
//   GET  /v1/stats?ids=a,b   -> { a: { seen, correct }, ... }   (max 50 ids)
//   GET  /v1/reports         admin: open reports           (Bearer ADMIN_TOKEN)
//   POST /v1/reports/:id     admin: { status: fixed|dismissed }
//
// Leaderboards (opt-in, one board per exam and game mode, weekly and all time):
//   POST /v1/score           { player, name, exam, kind, score, correct, answered, day? } -> { week, all } ranks
//   GET  /v1/leaderboard?exam=&kind=&period=week|all|day&player=   -> top 50 (+ your rank)
// The Daily Gauntlet (kind "daily") is different: everyone gets the same 10 questions, only the
// first run of the day counts (period = that day), and "week" adds up the days of the week.
//   POST /v1/player          { player, name }   rename
//   POST /v1/player/delete   { player }         remove every score and the nickname
//   GET  /v1/admin/scores?exam=&kind=&period=   admin: top 100 with player ids
//   POST /v1/admin/ban       admin: { player, banned: true|false }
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
const LIMITS = { report: 30, answers: 300, score: 200, player: 20 }; // per client per day

// ---------------- leaderboards ----------------
const PLAYER = /^[a-f0-9]{32}$/;
const EXAM = /^[a-z0-9-]{2,20}$/;
const KINDS = new Set(['blitz', 'survival', 'fof', 'boss', 'daily']);
/** Most questions a run of each mode can have, and how many of them can be right. */
const RUN_CAP: Record<string, { answered: number; correct: number }> = {
  blitz: { answered: 120, correct: 120 },
  survival: { answered: 400, correct: 400 },
  fof: { answered: 15, correct: 15 },
  boss: { answered: 10, correct: 8 },
  daily: { answered: 10, correct: 10 },
};
// Each right answer scores at most 300 (100 + 8 combo steps of 25) and each question
// has 3 orbs worth 10, so anything above this was not played.
const maxScore = (correct: number, answered: number) => correct * 300 + answered * 30;

// Names are checked after folding look-alike characters, so "b4d", "B.A.D" and "baaad" match "bad".
// Kept short on purpose; extend it as reports come in. Admins can also ban a player.
const BLOCKED = [
  'fuck', 'shit', 'bitch', 'cunt', 'dick', 'pussy', 'whore', 'slut', 'bastard', 'asshole', 'nigg', 'fag', 'porn', 'sex',
  'nazi', 'hitler', 'kutta', 'kutti', 'kamina', 'kameena', 'harami', 'haramzada', 'gandu', 'chutiya', 'chutia', 'bhenchod',
  'behenchod', 'madarchod', 'maderchod', 'lund', 'randi', 'gashti', 'kanjar', 'bhosdi', 'khanzir', 'admin',
  'moderator', 'ilmsafar',
];
const fold = (s: string) => s.toLowerCase()
  .replace(/[0@4]/g, (c) => ({ '0': 'o', '@': 'a', '4': 'a' })[c]!).replace(/[1!|]/g, 'i').replace(/3/g, 'e').replace(/[5$]/g, 's')
  .replace(/7/g, 't').replace(/[^\p{L}]/gu, '')
  .replace(/(.)\1+/gu, '$1').replace(/o/g, 'u'); // "fuuuck" -> "fuck", "chotiya" -> "chutiya"
const BLOCKED_KEYS = BLOCKED.map(fold);

/** A tidy nickname, or null if it is not allowed. */
function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  // Six or more digits looks like a phone number.
  if (!/^[\p{L}\p{M}\p{N} _.-]{3,16}$/u.test(name) || (name.match(/\d/g) ?? []).length >= 6) return null;
  const f = fold(name);
  return BLOCKED_KEYS.some((w) => f.includes(w)) ? null : name;
}

/** Today in Pakistan time (UTC+5), as YYYY-MM-DD. */
const dayOf = (d = new Date()) => new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10);

/** The Monday (Pakistan time) that starts the week of `d`, as YYYY-MM-DD. */
function weekOf(d = new Date()) {
  const pk = new Date(d.getTime() + 5 * 3600_000);
  pk.setUTCDate(pk.getUTCDate() - ((pk.getUTCDay() + 6) % 7));
  return pk.toISOString().slice(0, 10);
}

async function rankOf(env: Env, board: string, period: string, player: string) {
  const mine = await env.DB.prepare('SELECT score, created FROM scores WHERE board = ?1 AND period = ?2 AND player = ?3')
    .bind(board, period, player).first<{ score: number; created: string }>();
  if (!mine) return null;
  const r = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM scores s JOIN players p ON p.player = s.player
     WHERE s.board = ?1 AND s.period = ?2 AND p.banned = 0 AND (s.score > ?3 OR (s.score = ?3 AND s.created < ?4))`,
  ).bind(board, period, mine.score, mine.created).first<{ n: number }>();
  return { rank: (r?.n ?? 0) + 1, score: mine.score };
}

async function boardSize(env: Env, board: string, period: string) {
  const r = await env.DB.prepare(
    'SELECT COUNT(*) AS n FROM scores s JOIN players p ON p.player = s.player WHERE s.board = ?1 AND s.period = ?2 AND p.banned = 0',
  ).bind(board, period).first<{ n: number }>();
  return r?.n ?? 0;
}

function boardParams(url: URL) {
  const exam = url.searchParams.get('exam') ?? '', kind = url.searchParams.get('kind') ?? '';
  const want = url.searchParams.get('period');
  if (!EXAM.test(exam) || !KINDS.has(kind)) return null;
  const period = kind === 'daily'
    ? (want === 'week' ? weekOf() : want === 'yesterday' ? dayOf(new Date(Date.now() - 86_400_000)) : dayOf())
    : want === 'all' ? 'all' : weekOf();
  return { board: `${exam}:${kind}`, period };
}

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

      if (req.method === 'POST' && path === '/v1/score') {
        const b = await body<{ player?: string; name?: string; exam?: string; kind?: string; score?: number; correct?: number; answered?: number }>(req);
        const name = cleanName(b?.name);
        if (!b || !PLAYER.test(b.player ?? '') || !EXAM.test(b.exam ?? '') || !KINDS.has(b.kind ?? '')) return json({ error: 'bad request' }, 400, h);
        if (!name) return json({ error: 'name' }, 400, h);
        const { score, correct, answered } = b as { score: number; correct: number; answered: number };
        const cap = RUN_CAP[b.kind!];
        if (![score, correct, answered].every((n) => Number.isInteger(n) && n >= 0) || correct > answered
          || answered > cap.answered || correct > cap.correct || score > maxScore(correct, answered)) {
          return json({ error: 'bad score' }, 400, h);
        }
        if (!(await allow(req, env, 'score'))) return json({ error: 'too many scores today' }, 429, h);
        const player = b.player!, board = `${b.exam}:${b.kind}`, now = new Date().toISOString(), week = weekOf();
        const savePlayer = env.DB.prepare(
          `INSERT INTO players (player, name, created) VALUES (?1, ?2, ?3) ON CONFLICT(player) DO UPDATE SET name = excluded.name`,
        ).bind(player, name, now);

        if (b.kind === 'daily') {
          // The run is for the day its questions were picked (sent by the app), which may be
          // yesterday if it was played across midnight. Only the first run of a day counts.
          const day = (b as { day?: string }).day ?? dayOf();
          const at = Date.parse(`${day}T12:00:00Z`);
          if (![dayOf(), dayOf(new Date(Date.now() - 86_400_000))].includes(day)) return json({ error: 'bad day' }, 400, h);
          const first = await env.DB.batch([
            savePlayer,
            env.DB.prepare(
              `INSERT INTO scores (board, period, player, score, correct, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
               ON CONFLICT(board, period, player) DO NOTHING RETURNING player`,
            ).bind(board, day, player, score, correct, now),
          ]);
          const dayWeek = weekOf(new Date(at - 5 * 3600_000));
          if (first[1].results.length) {
            await env.DB.prepare(
              `INSERT INTO scores (board, period, player, score, correct, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
               ON CONFLICT(board, period, player) DO UPDATE SET score = score + excluded.score, correct = correct + excluded.correct,
               created = excluded.created`,
            ).bind(board, dayWeek, player, score, correct, now).run();
          }
          const [d, w] = await Promise.all([rankOf(env, board, day, player), rankOf(env, board, dayWeek, player)]);
          return json({ day: d, week: w, counted: first[1].results.length > 0 }, 200, h);
        }

        const up = env.DB.prepare(
          `INSERT INTO scores (board, period, player, score, correct, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
           ON CONFLICT(board, period, player) DO UPDATE SET score = excluded.score, correct = excluded.correct, created = excluded.created
           WHERE excluded.score > scores.score`,
        );
        await env.DB.batch([
          savePlayer,
          ...(score > 0 ? [up.bind(board, week, player, score, correct, now), up.bind(board, 'all', player, score, correct, now)] : []),
        ]);
        const [w, a] = await Promise.all([rankOf(env, board, week, player), rankOf(env, board, 'all', player)]);
        return json({ week: w, all: a }, 200, h);
      }

      if (req.method === 'GET' && path === '/v1/leaderboard') {
        const p = boardParams(url);
        if (!p) return json({ error: 'bad request' }, 400, h);
        const { results } = await env.DB.prepare(
          `SELECT p.name, s.score, s.correct, s.player FROM scores s JOIN players p ON p.player = s.player
           WHERE s.board = ?1 AND s.period = ?2 AND p.banned = 0 ORDER BY s.score DESC, s.created LIMIT 50`,
        ).bind(p.board, p.period).all<{ name: string; score: number; correct: number; player: string }>();
        const me = url.searchParams.get('player') ?? '';
        const top = results.map((r, i) => ({ rank: i + 1, name: r.name, score: r.score, correct: r.correct, ...(r.player === me ? { me: true } : {}) }));
        const mine = PLAYER.test(me) && !top.some((r) => r.me) ? await rankOf(env, p.board, p.period, me) : null;
        return json({ period: p.period, total: await boardSize(env, p.board, p.period), top, me: mine }, 200, h);
      }

      if (req.method === 'POST' && path === '/v1/player') {
        const b = await body<{ player?: string; name?: string }>(req);
        if (!b || !PLAYER.test(b.player ?? '')) return json({ error: 'bad request' }, 400, h);
        const name = cleanName(b.name);
        if (!name) return json({ error: 'name' }, 400, h);
        if (!(await allow(req, env, 'player'))) return json({ error: 'too many changes today' }, 429, h);
        await env.DB.prepare('INSERT INTO players (player, name, created) VALUES (?1, ?2, ?3) ON CONFLICT(player) DO UPDATE SET name = excluded.name')
          .bind(b.player, name, new Date().toISOString()).run();
        return json({ ok: true, name }, 200, h);
      }

      if (req.method === 'POST' && path === '/v1/player/delete') {
        const b = await body<{ player?: string }>(req);
        if (!b || !PLAYER.test(b.player ?? '')) return json({ error: 'bad request' }, 400, h);
        // A banned player stays on record (without scores) so the ban holds if they rejoin.
        await env.DB.batch([
          env.DB.prepare('DELETE FROM scores WHERE player = ?1').bind(b.player),
          env.DB.prepare('DELETE FROM players WHERE player = ?1 AND banned = 0').bind(b.player),
        ]);
        return json({ ok: true }, 200, h);
      }

      if (req.method === 'GET' && path === '/v1/admin/scores') {
        if (!isAdmin(req, env)) return json({ error: 'unauthorized' }, 401, h);
        const p = boardParams(url);
        if (!p) return json({ error: 'bad request' }, 400, h);
        const { results } = await env.DB.prepare(
          `SELECT s.player, p.name, p.banned, s.score, s.correct, s.created FROM scores s JOIN players p ON p.player = s.player
           WHERE s.board = ?1 AND s.period = ?2 ORDER BY s.score DESC LIMIT 100`,
        ).bind(p.board, p.period).all();
        return json(results, 200, h);
      }

      if (req.method === 'POST' && path === '/v1/admin/ban') {
        if (!isAdmin(req, env)) return json({ error: 'unauthorized' }, 401, h);
        const b = await body<{ player?: string; banned?: boolean }>(req);
        if (!b || !PLAYER.test(b.player ?? '')) return json({ error: 'bad request' }, 400, h);
        await env.DB.prepare('UPDATE players SET banned = ?1 WHERE player = ?2').bind(b.banned === false ? 0 : 1, b.player).run();
        return json({ ok: true }, 200, h);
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
