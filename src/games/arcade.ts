// Study games that play differently from the 3D runner: Match Up, Tug of War and Climb K2,
// each with its own variants. They are plain HTML (no WebGL), use the same question packs,
// and feed the same spaced repetition: answers a player actually gives go through ctx.answer().
import type { Question } from '../content/types';

export type StudyKind = 'match' | 'tug' | 'ladder' | 'mock';
export interface Answered { q: Question; chosen: number; correct: boolean; chosenText?: string }
export interface GameResult {
  kind: StudyKind;
  headline: string;
  score: number;
  stats: [string, string][];
  xp: number;
  answered: Answered[];
  /** Extra HTML at the top of the results card (the Mock Paper's score ring). */
  hero?: string;
  /** Saved per exam if `value` beats the stored one. */
  best: { key: string; value: number; text: (v: number) => string };
  again: () => void;
}
export interface Ctx {
  /** Exam id, e.g. 'css'. */
  exam: string;
  pool: Question[];
  title: string;
  color: string;
  render(html: string): HTMLElement;
  quit(): void;
  answer(q: Question, correct: boolean): void;
  done(r: GameResult): void;
  esc(s: string): string;
  ur(q: Question): string;
  /** Spaced-repetition order (due, then new), options shuffled. */
  pick(n: number, keep?: (q: Question) => boolean): Question[];
  stats(ids: string[]): Promise<Record<string, { seen: number; correct: number }>>;
  best(key: string): number;
}

export const STUDY: Record<StudyKind, { title: string; icon: string; color: string; blurb: string }> = {
  match: { title: 'Match Up', icon: '🧩', color: '#7c9cff', blurb: 'Link questions to answers. Classic, 90-second Rush or face-down Memory.' },
  tug: { title: 'Tug of War', icon: '🪢', color: '#ffa94d', blurb: 'Race Ustad Bot to the right answer. Single match, Best of 3 or Sudden death.' },
  mock: { title: 'Mock Paper', icon: '📝', color: '#e0b973', blurb: 'A timed paper in exam format, past-paper style questions mixed with the rest. Marked at the end.' },
  ladder: { title: 'Climb K2', icon: '🏔️', color: '#5cff9d', blurb: '12 questions to 8,611 m, harder each step. Classic, Alpine style or Speed climb.' },
};

// ---------------- timers and keys, cleared whenever the game screen goes away ----------------
let timers: number[] = [];
let keyHandler: ((e: KeyboardEvent) => void) | null = null;
export const later = (fn: () => void, ms: number) => { const t = window.setTimeout(fn, ms); timers.push(t); return t; };
export const every = (fn: () => void, ms: number) => { const t = window.setInterval(fn, ms); timers.push(t); return t; };
export const onKey = (fn: (e: KeyboardEvent) => void) => { keyHandler = fn; };
window.addEventListener('keydown', (e) => keyHandler?.(e));
export function stopArcade() {
  timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
  timers = [];
  keyHandler = null;
}

export function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const LETTERS = ['A', 'B', 'C', 'D'];

export function frame(ctx: Ctx, kind: StudyKind, body: string, side = '') {
  const s = STUDY[kind];
  return ctx.render(`
    <div class="arcade ${kind}" style="--c:${s.color}">
      <div class="ar-top"><button class="icon" id="quit" title="Quit">✕</button>
        <div class="ar-title">${s.icon} ${s.title} <small>${ctx.esc(ctx.title)}</small></div>${side}</div>
      ${body}
    </div>`);
}

interface VariantCard { id: string; name: string; blurb: string; best?: string }
/** The first screen of each study game: pick how to play it. */
export function chooser(ctx: Ctx, kind: StudyKind, list: VariantCard[], go: (id: string) => void, intro = '') {
  const el = frame(ctx, kind, `<div class="ar-choose">${intro}
    <div class="tug-levels">${list.map((v) => `<button class="mode" data-v="${v.id}"><b>${v.name}</b><span>${v.blurb}</span>${v.best ? `<em>${v.best}</em>` : ''}</button>`).join('')}</div></div>`);
  el.querySelector('#quit')!.addEventListener('click', ctx.quit);
  el.querySelectorAll<HTMLButtonElement>('[data-v]').forEach((b) => b.addEventListener('click', () => go(b.dataset.v!)));
}

export function notEnough(ctx: Ctx, kind: StudyKind) {
  const el = frame(ctx, kind, `<p class="ar-empty">Not enough questions here for ${STUDY[kind].title}. Try another exam.</p>`);
  el.querySelector('#quit')!.addEventListener('click', ctx.quit);
}

// =====================================================================================
// 🧩 Match Up: questions on the left, shuffled answers on the right. Tap one of each.
//   classic  one board of 6, against the clock
//   rush     90 seconds, boards of 4 one after another
//   memory   12 face-down cards (6 questions, 6 answers): find the pairs
// =====================================================================================
type MatchV = 'classic' | 'rush' | 'memory';
const RUSH_T = 90;
const matchable = (x: Question) => x.q.length <= 120 && x.options[x.answer].length <= 48;

/** Takes up to n questions from the front of `list` whose answers all differ. */
function takeBoard(list: Question[], n: number): Question[] {
  const out: Question[] = [];
  const used = new Set<string>();
  for (let i = 0; i < list.length && out.length < n;) {
    const a = list[i].options[list[i].answer].trim().toLowerCase();
    if (used.has(a)) { i++; continue; } // two cards with the same answer would be ambiguous
    used.add(a);
    out.push(list.splice(i, 1)[0]);
  }
  return out;
}

export function matchUp(ctx: Ctx, v?: MatchV) {
  stopArcade();
  if (!v) {
    const b = (k: string, f: (n: number) => string) => { const n = ctx.best(k); return n ? f(n) : undefined; };
    return chooser(ctx, 'match', [
      { id: 'classic', name: '🧩 Classic', blurb: 'One board of 6 pairs. Fast and few mistakes scores most.', best: b('match', (n) => `Best ${n}`) },
      { id: 'rush', name: '⏱️ Rush', blurb: `${RUSH_T} seconds. Clear boards of 4 one after another. Every pair counts.`, best: b('match-rush', (n) => `Best ${n} pairs`) },
      { id: 'memory', name: '🃏 Memory', blurb: '12 cards face down: 6 questions, 6 answers. Flip two at a time to find the pairs.', best: b('match-memory', (n) => `Best ${n}`) },
    ], (id) => matchUp(ctx, id as MatchV));
  }
  if (v === 'memory') return memoryMatch(ctx);
  const rush = v === 'rush';
  const deck = ctx.pick(rush ? 200 : 80, matchable);
  if (deck.length < 4) return notEnough(ctx, 'match');

  const answered: Answered[] = [];
  let mistakes = 0, pairs = 0, boards = 0;
  const start = Date.now();
  const secs = () => Math.floor((Date.now() - start) / 1000);
  let qs: Question[] = [];
  let missed = new Map<number, string>(); // question index on this board -> first wrong answer picked
  let done = new Set<number>();

  const el = frame(ctx, 'match', `<p class="ar-lead">Tap a question, then its answer.</p><div id="mu-board"></div>`,
    `<div class="ar-meta">${rush ? '<span id="mu-p">0 pairs</span>' : ''}<span id="mu-t">${rush ? `${RUSH_T}s` : '0s'}</span><span id="mu-m">0 mistakes</span></div>`);
  el.querySelector('#quit')!.addEventListener('click', () => { stopArcade(); ctx.quit(); });
  every(() => {
    const t = el.querySelector('#mu-t');
    if (!t) return;
    if (!rush) { t.textContent = `${secs()}s`; return; }
    const left = RUSH_T - secs();
    t.textContent = `${Math.max(0, left)}s`;
    t.classList.toggle('low', left <= 10);
    if (left <= 0) finish();
  }, 250);

  const board = () => {
    qs = takeBoard(deck, rush ? 4 : 6);
    if (qs.length < 2) return finish();
    boards++;
    missed = new Map();
    done = new Set();
    let selQ: number | null = null, selA: number | null = null;
    const order = shuffle(qs.map((_, i) => i));
    const host = el.querySelector('#mu-board')!;
    host.innerHTML = `<div class="mu-grid">
      <div class="mu-col">${qs.map((q, i) => `<button class="mu-card mq${ctx.ur(q)}" data-q="${i}" dir="auto">${ctx.esc(q.q)}</button>`).join('')}</div>
      <div class="mu-col">${order.map((i) => `<button class="mu-card ma" data-a="${i}" dir="auto">${ctx.esc(qs[i].options[qs[i].answer])}</button>`).join('')}</div>
    </div>`;
    const card = (sel: string) => host.querySelector<HTMLButtonElement>(sel)!;
    const mark = () => {
      host.querySelectorAll('.mu-card.sel').forEach((c) => c.classList.remove('sel'));
      if (selQ !== null) card(`[data-q="${selQ}"]`).classList.add('sel');
      if (selA !== null) card(`[data-a="${selA}"]`).classList.add('sel');
    };
    const check = () => {
      if (selQ === null || selA === null) return mark();
      const qi = selQ, ai = selA;
      selQ = selA = null;
      const qc = card(`[data-q="${qi}"]`), ac = card(`[data-a="${ai}"]`);
      if (qi === ai) {
        done.add(qi);
        pairs++;
        qc.classList.add('ok'); ac.classList.add('ok');
        qc.disabled = ac.disabled = true;
        ctx.answer(qs[qi], !missed.has(qi));
        answered.push({ q: qs[qi], chosen: qs[qi].answer, correct: !missed.has(qi), chosenText: missed.get(qi) });
        const p = el.querySelector('#mu-p');
        if (p) p.textContent = `${pairs} pair${pairs === 1 ? '' : 's'}`;
        mark();
        if (done.size === qs.length) later(rush ? board : finish, rush ? 350 : 600);
      } else {
        mistakes++;
        if (!missed.has(qi)) missed.set(qi, qs[ai].options[qs[ai].answer]);
        el.querySelector('#mu-m')!.textContent = `${mistakes} mistake${mistakes === 1 ? '' : 's'}`;
        qc.classList.add('bad'); ac.classList.add('bad');
        later(() => { qc.classList.remove('bad'); ac.classList.remove('bad'); }, 650);
        mark();
      }
    };
    host.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) => b.addEventListener('click', () => {
      selQ = selQ === Number(b.dataset.q) ? null : Number(b.dataset.q); check();
    }));
    host.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => b.addEventListener('click', () => {
      selA = selA === Number(b.dataset.a) ? null : Number(b.dataset.a); check();
    }));
  };
  board();

  let over = false;
  function finish() {
    if (over) return;
    over = true;
    const t = Math.min(secs(), rush ? RUSH_T : Infinity);
    stopArcade();
    // A question you got wrong but hadn't matched when time ran out still goes into revision and the review.
    missed.forEach((wrong, i) => {
      if (!done.has(i)) { ctx.answer(qs[i], false); answered.push({ q: qs[i], chosen: -1, correct: false, chosenText: wrong }); }
    });
    const firstTry = answered.filter((a) => a.correct).length;
    if (rush) {
      const score = Math.max(0, pairs * 100 - mistakes * 25);
      return ctx.done({
        kind: 'match', headline: `${pairs} pair${pairs === 1 ? '' : 's'} in ${RUSH_T} seconds`, score,
        stats: [[`${pairs}`, 'pairs'], [`${boards}`, 'boards'], [`${mistakes}`, 'mistakes'], [`${score}`, 'score']],
        xp: Math.round(score / 6), answered,
        best: { key: 'match-rush', value: pairs, text: (n) => `Best (Rush): ${n} pairs` },
        again: () => matchUp(ctx, 'rush'),
      });
    }
    // 100 a pair, up to 600 for speed (5 a second under two minutes), 40 off per mistake.
    const score = Math.max(0, qs.length * 100 + Math.max(0, 120 - t) * 5 - mistakes * 40);
    ctx.done({
      kind: 'match',
      headline: mistakes === 0 ? 'Perfect match' : `All ${qs.length} matched`,
      score,
      stats: [[`${score}`, 'score'], [`${t}s`, 'time'], [`${mistakes}`, 'mistakes'], [`${firstTry}/${qs.length}`, 'first try']],
      xp: Math.round(score / 6),
      answered,
      best: { key: 'match', value: score, text: (n) => `Best: ${n}` },
      again: () => matchUp(ctx, 'classic'),
    });
  }
}

/** Memory: pairs are only seen when flipped, so finding them is memory, not knowledge.
 *  Every pair is shown in the review, but this variant doesn't touch spaced repetition. */
function memoryMatch(ctx: Ctx) {
  const qs = takeBoard(ctx.pick(80, matchable), 6);
  if (qs.length < 4) return notEnough(ctx, 'match');
  const cards = shuffle([...qs.map((_, i) => ({ t: 'q' as const, i })), ...qs.map((_, i) => ({ t: 'a' as const, i }))]);
  const start = Date.now();
  const secs = () => Math.floor((Date.now() - start) / 1000);
  let moves = 0, open: number[] = [], found = 0, busy = false;

  const el = frame(ctx, 'match', `<p class="ar-lead">Flip two cards. A question and its answer make a pair.</p>
    <div class="mem-grid">${cards.map((c, k) => `<button class="mem-card ${c.t}" data-c="${k}"><span class="back">${c.t === 'q' ? 'Q' : 'A'}</span>
      <span class="face${c.t === 'q' ? ctx.ur(qs[c.i]) : ''}" dir="auto">${ctx.esc(c.t === 'q' ? qs[c.i].q : qs[c.i].options[qs[c.i].answer])}</span></button>`).join('')}</div>`,
    `<div class="ar-meta"><span id="mm-t">0s</span><span id="mm-m">0 moves</span></div>`);
  el.querySelector('#quit')!.addEventListener('click', () => { stopArcade(); ctx.quit(); });
  every(() => { const t = el.querySelector('#mm-t'); if (t) t.textContent = `${secs()}s`; }, 250);
  const btn = (k: number) => el.querySelector<HTMLButtonElement>(`[data-c="${k}"]`)!;
  el.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => b.addEventListener('click', () => {
    const k = Number(b.dataset.c);
    if (busy || open.includes(k) || b.classList.contains('ok')) return;
    b.classList.add('up');
    open.push(k);
    if (open.length < 2) return;
    moves++;
    el.querySelector('#mm-m')!.textContent = `${moves} moves`;
    const [x, y] = open.map((n) => cards[n]);
    if (x.i === y.i && x.t !== y.t) {
      open.forEach((n) => { btn(n).classList.add('ok'); btn(n).disabled = true; });
      open = [];
      if (++found === qs.length) later(finish, 700);
    } else {
      busy = true;
      later(() => { open.forEach((n) => btn(n).classList.remove('up')); open = []; busy = false; }, 1100);
    }
  }));

  function finish() {
    const t = secs();
    stopArcade();
    // A perfect game takes 6 moves; each extra move costs 40, each second 2.
    const score = Math.max(0, 1000 - Math.max(0, moves - qs.length) * 40 - t * 2);
    ctx.done({
      kind: 'match', headline: moves <= qs.length + 2 ? 'Photographic memory' : `All ${qs.length} pairs found`, score,
      stats: [[`${score}`, 'score'], [`${moves}`, 'moves'], [`${t}s`, 'time'], [`${qs.length}`, 'pairs']],
      xp: Math.round(score / 10),
      answered: qs.map((q) => ({ q, chosen: q.answer, correct: true })),
      best: { key: 'match-memory', value: score, text: (n) => `Best (Memory): ${n}` },
      again: () => matchUp(ctx, 'memory'),
    });
  }
}

// =====================================================================================
// 🪢 Tug of War against Ustad Bot. First right answer pulls the rope one step.
//   single   first to pull the rope 4 steps (15 questions at most)
//   bo3      best of three rounds, each to 3 steps
//   sudden   no rope limit: keep scoring until your first wrong answer
// =====================================================================================
const LEVELS = {
  easy: { name: 'Easy', acc: 0.55, t: [8, 13] },
  medium: { name: 'Medium', acc: 0.7, t: [6, 10] },
  hard: { name: 'Hard', acc: 0.85, t: [4, 7] },
} as const;
type Level = keyof typeof LEVELS;
const LIMIT = 20;
type TugV = 'single' | 'bo3' | 'sudden';
const TUG_V: Record<TugV, { name: string; blurb: string; key: string; best: (n: number) => string }> = {
  single: { name: '🪢 Single', blurb: 'Pull the rope 4 steps your way to win.', key: 'tug', best: (n) => `won ${n}×` },
  bo3: { name: '🏆 Best of 3', blurb: 'Three rounds, each to 3 steps. Win two to take the series.', key: 'tug3', best: (n) => `${n} series won` },
  sudden: { name: '💀 Sudden death', blurb: 'One wrong answer and it\'s over. How many points can you take off Ustad first?', key: 'tugsd', best: (n) => `best ${n}` },
};

export function tugOfWar(ctx: Ctx, level?: Level, v: TugV = 'single') {
  stopArcade();
  if (!level) {
    const el = frame(ctx, 'tug', `
      <div class="tug-intro">
        <div class="tug-faces"><span>🧑‍🎓</span><b>vs</b><span>🤖</span></div>
        <p>Each question goes to whoever answers it right <b>first</b>: you or Ustad Bot. Every point pulls the rope one step.
          A wrong answer hands Ustad the question.</p>
        <div class="seg tug-v">${(Object.keys(TUG_V) as TugV[]).map((k) => `<button data-tv="${k}" class="${k === v ? 'on' : ''}">${TUG_V[k].name}</button>`).join('')}</div>
        <p class="tug-vb">${TUG_V[v].blurb}</p>
        <div class="tug-levels">${(Object.keys(LEVELS) as Level[]).map((k) => {
          const n = ctx.best(`${TUG_V[v].key}-${k}`);
          return `<button class="mode" data-level="${k}"><b>${LEVELS[k].name}</b>
            <span>Ustad gets about ${Math.round(LEVELS[k].acc * 100)}% right${n ? ` · ${TUG_V[v].best(n)}` : ''}</span></button>`;
        }).join('')}</div>
      </div>`);
    el.querySelector('#quit')!.addEventListener('click', ctx.quit);
    el.querySelectorAll<HTMLButtonElement>('[data-tv]').forEach((b) => b.addEventListener('click', () => tugOfWar(ctx, undefined, b.dataset.tv as TugV)));
    el.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((b) => b.addEventListener('click', () => tugOfWar(ctx, b.dataset.level as Level, v)));
    return;
  }

  const L = LEVELS[level];
  const WIN = v === 'bo3' ? 3 : 4;
  const PER_ROUND = v === 'bo3' ? 8 : 15;
  const queue = ctx.pick(v === 'single' ? 15 : v === 'bo3' ? 24 : 80);
  if (queue.length < 5) return notEnough(ctx, 'tug');
  const answered: Answered[] = [];
  let rope = 0, mine = 0, theirs = 0, qn = 0, roundQ = 0, round = 1, roundsMe = 0, roundsBot = 0, dead = false, counted = false;
  const sideLabel = v === 'bo3' ? '<span id="tg-r">Round 1 · 0–0</span>' : v === 'sudden' ? '<span>💀</span>' : '';

  const el = frame(ctx, 'tug', `
    <div class="tug-field">
      <div class="tug-side me"><span>🧑‍🎓</span><b id="tg-me">0</b></div>
      <div class="tug-rope"><div class="tug-mid"></div><div class="tug-knot" id="tg-knot">🎗️</div>
        <i class="tug-line l"></i><i class="tug-line r"></i></div>
      <div class="tug-side bot"><span>🤖</span><b id="tg-bot">0</b></div>
    </div>
    <div class="ar-q" id="tg-q"></div>
    <div class="ar-opts" id="tg-opts"></div>
    <div class="tug-status" id="tg-st"></div>`,
    `<div class="ar-meta"><span>${L.name}</span>${sideLabel}<span id="tg-n">${v === 'sudden' ? '#1' : `1/${PER_ROUND}`}</span><span id="tg-t"></span></div>`);
  el.querySelector('#quit')!.addEventListener('click', () => { stopArcade(); ctx.quit(); });
  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;

  const draw = () => {
    $('#tg-knot').style.left = `${50 - (Math.max(-WIN, Math.min(WIN, rope)) / WIN) * 42}%`;
    $('#tg-me').textContent = String(mine);
    $('#tg-bot').textContent = String(theirs);
    el.querySelector('.tug-field')!.classList.toggle('winning', rope > 0);
    el.querySelector('.tug-field')!.classList.toggle('losing', rope < 0);
  };
  draw();

  /** Best of 3: bank the round that just ended. */
  const bankRound = () => {
    if (counted) return;
    counted = true;
    if (rope > 0) roundsMe++; else if (rope < 0) roundsBot++;
  };

  const next = () => {
    stopArcade(); // the last question's bot and clock
    if (dead) return finish();
    if (v !== 'sudden' && (rope >= WIN || rope <= -WIN || roundQ >= PER_ROUND)) {
      if (v === 'single') return finish();
      bankRound();
      if (roundsMe === 2 || roundsBot === 2 || round === 3 || qn >= queue.length) return finish();
      $('#tg-st').innerHTML = `${rope > 0 ? `💪 <b>You take round ${round}.</b>` : rope < 0 ? `🤖 <b>Ustad takes round ${round}.</b>` : `🤝 <b>Round ${round} is a draw.</b>`} Round ${round + 1} next.`;
      round++; rope = 0; roundQ = 0; counted = false;
      $('#tg-r').textContent = `Round ${round} · ${roundsMe}–${roundsBot}`;
      $('#tg-q').textContent = '';
      $('#tg-opts').innerHTML = '';
      draw();
      later(next, 2200);
      return;
    }
    if (qn >= queue.length) return finish();
    const q = queue[qn++];
    roundQ++;
    $('#tg-n').textContent = v === 'sudden' ? `#${qn}` : `${roundQ}/${PER_ROUND}`;
    $('#tg-q').className = `ar-q${ctx.ur(q)}`;
    $('#tg-q').textContent = q.q;
    $('#tg-st').textContent = '🤖 Ustad is thinking…';
    $('#tg-opts').innerHTML = q.options.map((o, i) => `<button data-i="${i}" dir="auto"><b>${LETTERS[i]}</b>${ctx.esc(o)}</button>`).join('');
    let open = true, botOut = false;
    const startAt = Date.now();
    // Ustad reads longer questions more slowly, like a person would.
    const botMs = (L.t[0] + Math.random() * (L.t[1] - L.t[0])) * (0.8 + Math.min(q.q.length, 200) / 250) * 1000;
    const botRight = Math.random() < L.acc;
    const reveal = (chosen?: number) => {
      el.querySelectorAll<HTMLButtonElement>('#tg-opts button').forEach((b) => {
        b.disabled = true;
        const i = Number(b.dataset.i);
        if (i === q.answer) b.classList.add('ok');
        else if (i === chosen) b.classList.add('bad');
      });
    };
    const pull = (dir: number, msg: string, wait: number) => {
      open = false;
      rope += dir;
      if (dir > 0) mine++; else if (dir < 0) theirs++;
      $('#tg-st').innerHTML = msg;
      const r = el.querySelector<HTMLElement>('.tug-rope')!;
      r.classList.remove('pull-l', 'pull-r');
      void r.offsetWidth;
      if (dir) r.classList.add(dir > 0 ? 'pull-l' : 'pull-r');
      draw();
      later(next, wait);
    };
    const choose = (i: number) => {
      if (!open) return;
      const correct = i === q.answer;
      ctx.answer(q, correct);
      answered.push({ q, chosen: i, correct });
      reveal(i);
      if (correct) return pull(1, '💪 <b>You pulled!</b>', 1300);
      if (v === 'sudden') { dead = true; return pull(0, `💀 <b>That's the end.</b> <span class="dim">${ctx.esc(q.explain)}</span>`, 3600); }
      if (botOut) return pull(0, `✕ Not quite. Nobody scores. <span class="dim">${ctx.esc(q.explain)}</span>`, 3600);
      pull(-1, `✕ Not quite, so Ustad takes it. <span class="dim">${ctx.esc(q.explain)}</span>`, 3600);
    };
    el.querySelectorAll<HTMLButtonElement>('#tg-opts button').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.i))));
    onKey((e) => { if (e.key >= '1' && e.key <= String(q.options.length)) choose(Number(e.key) - 1); });

    later(() => {
      if (!open) return;
      if (botRight) {
        answered.push({ q, chosen: -1, correct: false, chosenText: 'Ustad answered first' });
        reveal();
        pull(-1, `🤖 <b>Ustad got there first.</b> <span class="dim">${ctx.esc(q.explain)}</span>`, 3400);
      } else {
        botOut = true;
        $('#tg-st').innerHTML = '🤖 Ustad answered wrong. <b>Your chance, no rush.</b>';
      }
    }, botMs);
    every(() => {
      const left = LIMIT - Math.floor((Date.now() - startAt) / 1000);
      const t = el.querySelector('#tg-t');
      if (t) { t.textContent = `⏱ ${Math.max(0, left)}s`; t.classList.toggle('low', left <= 5); }
      if (left <= 0 && open) {
        answered.push({ q, chosen: -1, correct: false, chosenText: 'Out of time' });
        reveal();
        if (v === 'sudden') dead = true;
        pull(0, `⏱ Time's up${v === 'sudden' ? ', and that\'s the end' : ''}. <span class="dim">${ctx.esc(q.explain)}</span>`, 3200);
      }
    }, 250);
  };
  later(next, 400);

  function finish() {
    stopArcade();
    if (v === 'bo3') bankRound();
    const lv = Object.keys(LEVELS).indexOf(level!) + 1;
    const key = `${TUG_V[v].key}-${level}`;
    const prev = ctx.best(key);
    const right = answered.filter((a) => a.correct).length;
    const base = { kind: 'tug' as const, answered, again: () => tugOfWar(ctx, level, v) };
    if (v === 'sudden') {
      return ctx.done({
        ...base, headline: `${mine} point${mine === 1 ? '' : 's'} before the end`, score: mine,
        stats: [[`${mine}–${theirs}`, 'points'], [`${qn}`, 'questions'], ['💀', 'sudden death'], [L.name, 'level']],
        xp: 20 + mine * 15 * lv,
        best: { key, value: mine, text: (n) => `Best on ${L.name}: ${n}` },
      });
    }
    const won = v === 'bo3' ? roundsMe > roundsBot : rope > 0;
    const tie = v === 'bo3' ? roundsMe === roundsBot : rope === 0;
    ctx.done({
      ...base,
      headline: v === 'bo3'
        ? won ? `Series won ${roundsMe}–${roundsBot}` : tie ? `Series drawn ${roundsMe}–${roundsBot}` : `Ustad takes the series ${roundsBot}–${roundsMe}`
        : won ? `You beat Ustad (${L.name})` : tie ? 'A draw' : `Ustad wins (${L.name})`,
      score: mine,
      stats: v === 'bo3'
        ? [[`${roundsMe}–${roundsBot}`, 'rounds'], [`${mine}–${theirs}`, 'pulls'], [`${right}`, 'right'], [L.name, 'level']]
        : [[`${mine}–${theirs}`, 'pulls'], [`${right}`, 'right'], [`${qn}`, 'questions'], [L.name, 'level']],
      xp: (won ? 60 + 60 * lv * (v === 'bo3' ? 2 : 1) : 20) + right * 10,
      best: { key, value: won ? prev + 1 : prev, text: (n) => (n ? `${v === 'bo3' ? 'Series' : 'Wins'} on ${L.name}: ${n}` : '') },
    });
  }
}

// =====================================================================================
// 🏔️ Climb K2: 12 questions, easiest first (by how other players did), two safe camps.
//   classic  three lifelines, 45 s a question
//   alpine   no lifelines (like climbing without fixed ropes or bottled oxygen)
//   speed    15 s a question, lifelines allowed
// =====================================================================================
const STEPS = [3000, 3600, 4300, 5000, 5500, 6000, 6500, 7000, 7400, 7800, 8200, 8611];
const CAMPS: Record<number, string> = { 3: 'Base Camp', 7: 'Camp 3', 11: 'Summit' };
const fmtM = (m: number) => `${m.toLocaleString('en-US')} m`;
type K2V = 'classic' | 'alpine' | 'speed';
const K2_V: Record<K2V, { name: string; short: string; blurb: string; key: string; time: number; life: boolean }> = {
  classic: { name: '🏔️ Classic', short: 'Classic', blurb: '45 s a question. 50:50, Hint and Swap, once each.', key: 'ladder', time: 45, life: true },
  alpine: { name: '🧗 Alpine style', short: 'Alpine', blurb: 'No lifelines at all. Just you and the mountain.', key: 'ladder-alpine', time: 45, life: false },
  speed: { name: '⚡ Speed climb', short: 'Speed', blurb: 'Only 15 s a question. Lifelines allowed.', key: 'ladder-speed', time: 15, life: true },
};

export async function climbK2(ctx: Ctx, v?: K2V) {
  stopArcade();
  if (!v) {
    return chooser(ctx, 'ladder', (Object.keys(K2_V) as K2V[]).map((k) => {
      const n = ctx.best(K2_V[k].key);
      return { id: k, name: K2_V[k].name, blurb: K2_V[k].blurb, best: n ? `Best ${fmtM(n)}` : undefined };
    }), (id) => void climbK2(ctx, id as K2V),
    '<p class="ar-lead">12 questions from 3,000 m to the 8,611 m summit, harder each step. Base Camp (5,000 m) and Camp 3 (7,000 m) are safe: slip above one and you fall back to it.</p>');
  }
  const V = K2_V[v];
  const Q_TIME = V.time;
  const cand = ctx.pick(40);
  if (cand.length < 14) return notEnough(ctx, 'ladder');
  const el0 = frame(ctx, 'ladder', '<p class="ar-lead">Packing ropes…</p>');
  el0.querySelector('#quit')!.addEventListener('click', ctx.quit);
  // Order by how other players did, so the climb gets harder. Unknown questions sit in the middle.
  const st = await ctx.stats(cand.map((q) => q.id)).catch(() => ({} as Record<string, { seen: number; correct: number }>));
  if (!el0.isConnected || !el0.querySelector('.ladder')) return;
  const ease = (q: Question) => { const s = st[q.id]; return s && s.seen >= 5 ? s.correct / s.seen : 0.6 + Math.random() * 0.1; };
  const sorted = [...cand].sort((a, b) => ease(b) - ease(a));
  const climb = sorted.slice(0, STEPS.length);
  const spares = sorted.slice(STEPS.length);
  const answered: Answered[] = [];
  const life = { half: V.life, hint: V.life, swap: V.life };
  let step = 0;

  const el = frame(ctx, 'ladder', `
    <div class="k2">
      <ol class="k2-steps" id="k2-steps">${STEPS.map((m, i) => `<li data-s="${i}" class="${CAMPS[i] ? 'camp' : ''}">
        <span>${fmtM(m)}</span>${CAMPS[i] ? `<em>${CAMPS[i]}</em>` : ''}</li>`).reverse().join('')}</ol>
      <div class="k2-play">
        <div class="k2-now" id="k2-now"></div>
        <div class="ar-q" id="k2-q"></div>
        <div class="ar-opts" id="k2-opts"></div>
        <div class="k2-help" id="k2-help"></div>
        <div class="k2-life">
          ${V.life ? '<button id="lf-half">✂️ 50:50</button><button id="lf-hint">💡 Hint</button><button id="lf-swap">🔄 Swap</button>'
            : '<span class="dim">🧗 Alpine style: no lifelines</span>'}
          <button id="lf-stop" class="k2-stop">⛺ Camp here</button>
        </div>
      </div>
    </div>`, `<div class="ar-meta">${v === 'classic' ? '' : `<span>${V.short}</span>`}<span id="k2-t"></span></div>`);
  el.querySelector('#quit')!.addEventListener('click', () => { stopArcade(); ctx.quit(); });
  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
  const lb = (id: string) => el.querySelector<HTMLButtonElement>(id);
  let q: Question;
  let open = false;
  let hidden = new Set<number>();

  const safe = () => { let m = 0; for (const i of [3, 7]) if (step > i) m = STEPS[i]; return m; };
  const show = () => {
    stopArcade();
    hidden = new Set();
    open = true;
    el.querySelectorAll<HTMLElement>('#k2-steps li').forEach((li) => {
      const i = Number(li.dataset.s);
      li.classList.toggle('done', i < step);
      li.classList.toggle('now', i === step);
    });
    $('#k2-now').innerHTML = `Question ${step + 1} of ${STEPS.length} · for <b>${fmtM(STEPS[step])}</b>${safe() ? ` · safe at ${fmtM(safe())}` : ''}`;
    $('#k2-q').className = `ar-q${ctx.ur(q)}`;
    $('#k2-q').textContent = q.q;
    $('#k2-help').innerHTML = '';
    drawOpts();
    if (lb('#lf-half')) lb('#lf-half')!.disabled = !life.half;
    if (lb('#lf-hint')) lb('#lf-hint')!.disabled = !life.hint;
    if (lb('#lf-swap')) lb('#lf-swap')!.disabled = !life.swap || !spares.length;
    lb('#lf-stop')!.disabled = step === 0;
    const startAt = Date.now();
    every(() => {
      const left = Q_TIME - Math.floor((Date.now() - startAt) / 1000);
      const t = el.querySelector('#k2-t');
      if (t) { t.textContent = `⏱ ${Math.max(0, left)}s`; t.classList.toggle('low', left <= Math.min(10, Q_TIME / 3)); }
      if (left <= 0 && open) choose(-1);
    }, 250);
    onKey((e) => { if (e.key >= '1' && e.key <= String(q.options.length)) choose(Number(e.key) - 1); });
  };
  const drawOpts = () => {
    $('#k2-opts').innerHTML = q.options.map((o, i) => `<button data-i="${i}" dir="auto" ${hidden.has(i) ? 'disabled class="gone"' : ''}><b>${LETTERS[i]}</b>${ctx.esc(o)}</button>`).join('');
    el.querySelectorAll<HTMLButtonElement>('#k2-opts button').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.i))));
  };
  const removeWrong = (n: number) => {
    const wrong = shuffle(q.options.map((_, i) => i).filter((i) => i !== q.answer && !hidden.has(i)));
    wrong.slice(0, n).forEach((i) => hidden.add(i));
    drawOpts();
  };
  lb('#lf-half')?.addEventListener('click', () => { if (!open || !life.half) return; life.half = false; lb('#lf-half')!.disabled = true; removeWrong(2); });
  lb('#lf-hint')?.addEventListener('click', () => {
    if (!open || !life.hint) return;
    life.hint = false;
    lb('#lf-hint')!.disabled = true;
    // The memory hook often gives the answer away, so it's used only when it doesn't name it outright.
    const ans = q.options[q.answer].toLowerCase();
    if (q.hook && !q.hook.toLowerCase().includes(ans)) $('#k2-help').innerHTML = `💡 ${ctx.esc(q.hook)}`;
    else { removeWrong(1); $('#k2-help').textContent = '💡 One wrong answer removed.'; }
  });
  lb('#lf-swap')?.addEventListener('click', () => {
    if (!open || !life.swap || !spares.length) return;
    life.swap = false;
    q = spares.shift()!;
    show();
  });
  lb('#lf-stop')!.addEventListener('click', () => { if (open && step > 0) { open = false; end('camp'); } });

  const choose = (i: number) => {
    if (!open) return;
    open = false;
    stopArcade();
    const correct = i === q.answer;
    ctx.answer(q, correct);
    answered.push({ q, chosen: i, correct, ...(i < 0 ? { chosenText: 'Out of time' } : {}) });
    el.querySelectorAll<HTMLButtonElement>('.k2-life button').forEach((b) => (b.disabled = true));
    el.querySelectorAll<HTMLButtonElement>('#k2-opts button').forEach((b) => {
      b.disabled = true;
      const k = Number(b.dataset.i);
      if (k === q.answer) b.classList.add('ok');
      else if (k === i) b.classList.add('bad');
    });
    if (correct) {
      step++;
      $('#k2-help').innerHTML = step === STEPS.length ? '🏔️ <b>Summit!</b>' : CAMPS[step - 1] ? `⛺ <b>${CAMPS[step - 1]} reached.</b> You can't fall below ${fmtM(STEPS[step - 1])} now.` : '✓ Up you go.';
      later(() => (step === STEPS.length ? end('summit') : (q = climb[step], show())), CAMPS[step - 1] ? 1800 : 1000);
    } else {
      $('#k2-help').innerHTML = `✕ ${i < 0 ? 'Out of time.' : 'You slipped.'} <span class="dim">${ctx.esc(q.explain)}</span>
        <button class="primary" id="k2-end">See where you landed</button>`;
      $('#k2-end').addEventListener('click', () => end('fall'));
    }
  };

  function end(how: 'summit' | 'camp' | 'fall') {
    stopArcade();
    const height = how === 'fall' ? safe() : STEPS[step - 1] ?? 0;
    const right = answered.filter((a) => a.correct).length;
    ctx.done({
      kind: 'ladder',
      headline: how === 'summit' ? (v === 'alpine' ? 'Summited K2, alpine style' : 'You summited K2')
        : how === 'camp' ? `Camped at ${fmtM(height)}` : height ? `Slipped back to ${fmtM(height)}` : 'Slipped at the start',
      score: height,
      stats: [[height ? fmtM(height) : '0 m', 'height'], [`${right}/${STEPS.length}`, 'right'],
        V.life ? [`${3 - Object.values(life).filter(Boolean).length}`, 'lifelines used'] : ['none', 'lifelines'], [V.short, 'variant']],
      xp: Math.round((height / 25) * (v === 'classic' ? 1 : 1.3)) + right * 10,
      answered,
      best: { key: V.key, value: height, text: (n) => (n ? `Best (${V.short}): ${fmtM(n)}` : '') },
      again: () => void climbK2(ctx, v),
    });
  }

  q = climb[0];
  show();
}
