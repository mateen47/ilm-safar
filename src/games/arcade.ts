// Study games that play differently from the 3D runner: Match Up, Tug of War and Climb K2.
// They are plain HTML (no WebGL), use the same question packs, and feed the same spaced
// repetition: every answer a player actually gives is recorded through ctx.answer().
import type { Question } from '../content/types';

export type StudyKind = 'match' | 'tug' | 'ladder';
export interface Answered { q: Question; chosen: number; correct: boolean; chosenText?: string }
export interface GameResult {
  kind: StudyKind;
  headline: string;
  score: number;
  stats: [string, string][];
  xp: number;
  answered: Answered[];
  /** Saved per exam if `value` beats the stored one. */
  best: { key: string; value: number; text: (v: number) => string };
  again: () => void;
}
export interface Ctx {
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
  match: { title: 'Match Up', icon: '🧩', color: '#7c9cff', blurb: 'Link 6 questions to their answers. Fast and few mistakes scores most.' },
  tug: { title: 'Tug of War', icon: '🪢', color: '#ffa94d', blurb: 'Race Ustad Bot. Answer right first to pull the rope your way.' },
  ladder: { title: 'Climb K2', icon: '🏔️', color: '#5cff9d', blurb: '12 questions, harder each step. Safe camps, three lifelines, 8,611 m.' },
};

// ---------------- timers and keys, cleared whenever the game screen goes away ----------------
let timers: number[] = [];
let keyHandler: ((e: KeyboardEvent) => void) | null = null;
const later = (fn: () => void, ms: number) => { const t = window.setTimeout(fn, ms); timers.push(t); return t; };
const every = (fn: () => void, ms: number) => { const t = window.setInterval(fn, ms); timers.push(t); return t; };
const onKey = (fn: (e: KeyboardEvent) => void) => { keyHandler = fn; };
window.addEventListener('keydown', (e) => keyHandler?.(e));
export function stopArcade() {
  timers.forEach((t) => { clearTimeout(t); clearInterval(t); });
  timers = [];
  keyHandler = null;
}

function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const LETTERS = ['A', 'B', 'C', 'D'];

function frame(ctx: Ctx, kind: StudyKind, body: string, side = '') {
  const s = STUDY[kind];
  return ctx.render(`
    <div class="arcade ${kind}" style="--c:${s.color}">
      <div class="ar-top"><button class="icon" id="quit" title="Quit">✕</button>
        <div class="ar-title">${s.icon} ${s.title} <small>${ctx.esc(ctx.title)}</small></div>${side}</div>
      ${body}
    </div>`);
}

function notEnough(ctx: Ctx, kind: StudyKind) {
  const el = frame(ctx, kind, `<p class="ar-empty">Not enough questions here for ${STUDY[kind].title}. Try another exam.</p>`);
  el.querySelector('#quit')!.addEventListener('click', ctx.quit);
}

// =====================================================================================
// 🧩 Match Up: questions on the left, shuffled answers on the right. Tap one of each.
// =====================================================================================
export function matchUp(ctx: Ctx) {
  stopArcade();
  const N = 6;
  const qs: Question[] = [];
  const used = new Set<string>();
  for (const q of ctx.pick(80, (x) => x.q.length <= 120 && x.options[x.answer].length <= 48)) {
    const a = q.options[q.answer].trim().toLowerCase();
    if (used.has(a)) continue; // two cards with the same answer would be ambiguous
    used.add(a);
    qs.push(q);
    if (qs.length === N) break;
  }
  if (qs.length < 4) return notEnough(ctx, 'match');

  const order = shuffle(qs.map((_, i) => i));
  const missed = new Map<number, string>(); // question index -> first wrong answer picked
  const done = new Set<number>();
  let selQ: number | null = null, selA: number | null = null, mistakes = 0;
  const start = Date.now();
  const secs = () => Math.floor((Date.now() - start) / 1000);

  const el = frame(ctx, 'match', `
    <p class="ar-lead">Tap a question, then its answer.</p>
    <div class="mu-grid">
      <div class="mu-col">${qs.map((q, i) => `<button class="mu-card mq${ctx.ur(q)}" data-q="${i}" dir="auto">${ctx.esc(q.q)}</button>`).join('')}</div>
      <div class="mu-col">${order.map((i) => `<button class="mu-card ma" data-a="${i}" dir="auto">${ctx.esc(qs[i].options[qs[i].answer])}</button>`).join('')}</div>
    </div>`, `<div class="ar-meta"><span id="mu-t">0s</span><span id="mu-m">0 mistakes</span></div>`);
  el.querySelector('#quit')!.addEventListener('click', () => { stopArcade(); ctx.quit(); });
  every(() => { const t = el.querySelector('#mu-t'); if (t) t.textContent = `${secs()}s`; }, 250);

  const card = (sel: string) => el.querySelector<HTMLButtonElement>(sel)!;
  const mark = () => {
    el.querySelectorAll('.mu-card.sel').forEach((c) => c.classList.remove('sel'));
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
      qc.classList.add('ok'); ac.classList.add('ok');
      qc.disabled = ac.disabled = true;
      ctx.answer(qs[qi], !missed.has(qi));
      mark();
      if (done.size === qs.length) later(finish, 600);
    } else {
      mistakes++;
      if (!missed.has(qi)) missed.set(qi, qs[ai].options[qs[ai].answer]);
      el.querySelector('#mu-m')!.textContent = `${mistakes} mistake${mistakes === 1 ? '' : 's'}`;
      qc.classList.add('bad'); ac.classList.add('bad');
      later(() => { qc.classList.remove('bad'); ac.classList.remove('bad'); }, 650);
      mark();
    }
  };
  el.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) => b.addEventListener('click', () => {
    selQ = selQ === Number(b.dataset.q) ? null : Number(b.dataset.q); check();
  }));
  el.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) => b.addEventListener('click', () => {
    selA = selA === Number(b.dataset.a) ? null : Number(b.dataset.a); check();
  }));

  function finish() {
    const t = secs();
    stopArcade();
    // 100 a pair, up to 600 for speed (5 a second under two minutes), 40 off per mistake.
    const score = Math.max(0, qs.length * 100 + Math.max(0, 120 - t) * 5 - mistakes * 40);
    const clean = qs.length - missed.size;
    ctx.done({
      kind: 'match',
      headline: mistakes === 0 ? 'Perfect match' : `All ${qs.length} matched`,
      score,
      stats: [[`${score}`, 'score'], [`${t}s`, 'time'], [`${mistakes}`, 'mistakes'], [`${clean}/${qs.length}`, 'first try']],
      xp: Math.round(score / 6),
      answered: qs.map((q, i) => ({ q, chosen: q.answer, correct: !missed.has(i), chosenText: missed.get(i) })),
      best: { key: 'match', value: score, text: (v) => `Best: ${v}` },
      again: () => matchUp(ctx),
    });
  }
}

// =====================================================================================
// 🪢 Tug of War against Ustad Bot. First right answer pulls the rope one step.
// =====================================================================================
const LEVELS = {
  easy: { name: 'Easy', acc: 0.55, t: [8, 13] },
  medium: { name: 'Medium', acc: 0.7, t: [6, 10] },
  hard: { name: 'Hard', acc: 0.85, t: [4, 7] },
} as const;
type Level = keyof typeof LEVELS;
const WIN = 4, MAX_Q = 15, LIMIT = 20;

export function tugOfWar(ctx: Ctx, level?: Level) {
  stopArcade();
  if (!level) {
    const el = frame(ctx, 'tug', `
      <div class="tug-intro">
        <div class="tug-faces"><span>🧑‍🎓</span><b>vs</b><span>🤖</span></div>
        <p>Each question goes to whoever answers it right <b>first</b>: you or Ustad Bot. Every point pulls the rope one step.
          Pull it ${WIN} steps your way to win. A wrong answer hands Ustad the question.</p>
        <div class="tug-levels">${(Object.keys(LEVELS) as Level[]).map((k) => {
          const wins = ctx.best(`tug-${k}`);
          return `<button class="mode" data-level="${k}"><b>${LEVELS[k].name}</b>
            <span>Ustad gets about ${Math.round(LEVELS[k].acc * 100)}% right${wins ? ` · you've won ${wins}×` : ''}</span></button>`;
        }).join('')}</div>
      </div>`);
    el.querySelector('#quit')!.addEventListener('click', ctx.quit);
    el.querySelectorAll<HTMLButtonElement>('[data-level]').forEach((b) => b.addEventListener('click', () => tugOfWar(ctx, b.dataset.level as Level)));
    return;
  }

  const L = LEVELS[level];
  const queue = ctx.pick(MAX_Q);
  if (queue.length < 5) return notEnough(ctx, 'tug');
  const answered: Answered[] = [];
  let rope = 0, mine = 0, theirs = 0, qn = 0;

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
    `<div class="ar-meta"><span>${L.name}</span><span id="tg-n">1/${MAX_Q}</span><span id="tg-t"></span></div>`);
  el.querySelector('#quit')!.addEventListener('click', () => { stopArcade(); ctx.quit(); });
  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;

  const draw = () => {
    $('#tg-knot').style.left = `${50 - (rope / WIN) * 42}%`;
    $('#tg-me').textContent = String(mine);
    $('#tg-bot').textContent = String(theirs);
    el.querySelector('.tug-field')!.classList.toggle('winning', rope > 0);
    el.querySelector('.tug-field')!.classList.toggle('losing', rope < 0);
  };
  draw();

  const next = () => {
    stopArcade(); // the last question's bot and clock
    if (rope >= WIN || rope <= -WIN || qn >= queue.length) return finish();
    const q = queue[qn++];
    $('#tg-n').textContent = `${qn}/${queue.length}`;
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
      el.querySelector('.tug-rope')!.classList.remove('pull-l', 'pull-r');
      void (el.querySelector('.tug-rope') as HTMLElement).offsetWidth;
      if (dir) el.querySelector('.tug-rope')!.classList.add(dir > 0 ? 'pull-l' : 'pull-r');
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
        pull(0, `⏱ Time's up. <span class="dim">${ctx.esc(q.explain)}</span>`, 3200);
      }
    }, 250);
  };
  later(next, 400);

  function finish() {
    stopArcade();
    const won = rope > 0;
    const tie = rope === 0;
    const key = `tug-${level}`;
    const prev = ctx.best(key);
    const right = answered.filter((a) => a.correct).length;
    ctx.done({
      kind: 'tug',
      headline: won ? `You beat Ustad (${L.name})` : tie ? 'A draw' : `Ustad wins (${L.name})`,
      score: mine,
      stats: [[`${mine}–${theirs}`, 'pulls'], [`${right}`, 'right'], [`${qn}`, 'questions'], [L.name, 'level']],
      xp: won ? 60 + 60 * (Object.keys(LEVELS).indexOf(level!) + 1) + right * 10 : 20 + right * 10,
      answered,
      best: { key, value: won ? prev + 1 : prev, text: (v) => v ? `Wins on ${L.name}: ${v}` : '' },
      again: () => tugOfWar(ctx, level),
    });
  }
}

// =====================================================================================
// 🏔️ Climb K2: 12 questions, easiest first (by how other players did), two safe camps.
// =====================================================================================
const STEPS = [3000, 3600, 4300, 5000, 5500, 6000, 6500, 7000, 7400, 7800, 8200, 8611];
const CAMPS: Record<number, string> = { 3: 'Base Camp', 7: 'Camp 3', 11: 'Summit' };
const Q_TIME = 45;
const fmtM = (m: number) => `${m.toLocaleString('en-US')} m`;

export async function climbK2(ctx: Ctx) {
  stopArcade();
  const cand = ctx.pick(40);
  if (cand.length < 14) return notEnough(ctx, 'ladder');
  const el0 = frame(ctx, 'ladder', '<p class="ar-lead">Packing ropes…</p>');
  el0.querySelector('#quit')!.addEventListener('click', ctx.quit);
  // Order by how other players did, so the climb gets harder. Unknown questions sit in the middle.
  const st = await ctx.stats(cand.map((q) => q.id)).catch(() => ({} as Record<string, { seen: number; correct: number }>));
  if (!el0.isConnected) return;
  const ease = (q: Question) => { const s = st[q.id]; return s && s.seen >= 5 ? s.correct / s.seen : 0.6 + Math.random() * 0.1; };
  const sorted = [...cand].sort((a, b) => ease(b) - ease(a));
  const climb = sorted.slice(0, STEPS.length);
  const spares = sorted.slice(STEPS.length);
  const answered: Answered[] = [];
  const life = { half: true, hint: true, swap: true };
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
          <button id="lf-half">✂️ 50:50</button><button id="lf-hint">💡 Hint</button><button id="lf-swap">🔄 Swap</button>
          <button id="lf-stop" class="k2-stop">⛺ Camp here</button>
        </div>
      </div>
    </div>`, `<div class="ar-meta"><span id="k2-t"></span></div>`);
  el.querySelector('#quit')!.addEventListener('click', () => { stopArcade(); ctx.quit(); });
  const $ = (s: string) => el.querySelector<HTMLElement>(s)!;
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
    ($('#lf-half') as HTMLButtonElement).disabled = !life.half;
    ($('#lf-hint') as HTMLButtonElement).disabled = !life.hint;
    ($('#lf-swap') as HTMLButtonElement).disabled = !life.swap || !spares.length;
    ($('#lf-stop') as HTMLButtonElement).disabled = step === 0;
    const startAt = Date.now();
    every(() => {
      const left = Q_TIME - Math.floor((Date.now() - startAt) / 1000);
      const t = el.querySelector('#k2-t');
      if (t) { t.textContent = `⏱ ${Math.max(0, left)}s`; t.classList.toggle('low', left <= 10); }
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
  $('#lf-half').addEventListener('click', () => { if (!open || !life.half) return; life.half = false; ($('#lf-half') as HTMLButtonElement).disabled = true; removeWrong(2); });
  $('#lf-hint').addEventListener('click', () => {
    if (!open || !life.hint) return;
    life.hint = false;
    ($('#lf-hint') as HTMLButtonElement).disabled = true;
    // The memory hook often gives the answer away, so it's used only when it doesn't name it outright.
    const ans = q.options[q.answer].toLowerCase();
    if (q.hook && !q.hook.toLowerCase().includes(ans)) $('#k2-help').innerHTML = `💡 ${ctx.esc(q.hook)}`;
    else { removeWrong(1); $('#k2-help').textContent = '💡 One wrong answer removed.'; }
  });
  $('#lf-swap').addEventListener('click', () => {
    if (!open || !life.swap || !spares.length) return;
    life.swap = false;
    q = spares.shift()!;
    show();
  });
  $('#lf-stop').addEventListener('click', () => { if (open && step > 0) { open = false; end('camp'); } });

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
      headline: how === 'summit' ? 'You summited K2' : how === 'camp' ? `Camped at ${fmtM(height)}` : height ? `Slipped back to ${fmtM(height)}` : 'Slipped at the start',
      score: height,
      stats: [[height ? fmtM(height) : '0 m', 'height'], [`${right}/${STEPS.length}`, 'right'], [`${3 - Object.values(life).filter(Boolean).length}`, 'lifelines used'], [how === 'summit' ? '🏔️' : how === 'camp' ? '⛺' : '🧗', 'finish']],
      xp: Math.round(height / 25) + right * 10,
      answered,
      best: { key: 'ladder', value: height, text: (v) => (v ? `Best: ${fmtM(v)}` : '') },
      again: () => void climbK2(ctx),
    });
  }

  q = climb[0];
  show();
}
