// 📝 Mock Paper: a timed paper in exam format. No right/wrong is shown until you submit,
// like the real thing. To keep it encouraging without giving answers away, it celebrates
// progress (milestones, a pace streak, a finish burst) rather than correctness.
//   full    the exam's scaled-down format, about a minute a question
//   half    half the length, same pace
//   pp      past-paper style questions only
import type { Question } from '../content/types';
import { type Answered, type Ctx, chooser, every, frame, LETTERS, later, notEnough, onKey, shuffle, stopArcade } from './arcade';

type MockV = 'full' | 'half' | 'pp';
/** Questions and minutes for a full mock of each exam: a scaled-down version of the real paper's pace. */
const FORMAT: Record<string, { n: number; min: number }> = {
  css: { n: 40, min: 40 },
  pms: { n: 40, min: 40 },
  nts: { n: 50, min: 45 },
  mdcat: { n: 60, min: 63 },
  ecat: { n: 50, min: 50 },
};
const isPP = (q: Question) => q.id.startsWith('pp');
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, Math.floor(s % 60))).padStart(2, '0')}`;

function plan(ctx: Ctx, v: MockV) {
  const f = FORMAT[ctx.exam] ?? { n: 40, min: 40 };
  const ppCount = ctx.pool.filter(isPP).length;
  if (v === 'pp') { const n = Math.min(25, ppCount); return { n, secs: Math.round(n * f.min / f.n * 60) }; }
  const n = Math.min(v === 'half' ? Math.round(f.n / 2) : f.n, ctx.pool.length);
  return { n, secs: Math.round(n * f.min / f.n * 60) };
}

export function mockPaper(ctx: Ctx, v?: MockV) {
  stopArcade();
  if (!v) {
    const card = (id: MockV, name: string, blurb: string) => {
      const p = plan(ctx, id);
      const b = ctx.best(`mock-${id}`);
      return { id, name, blurb: `${p.n} questions · ${Math.round(p.secs / 60)} minutes. ${blurb}`, best: b ? `Best ${b}%` : undefined };
    };
    return chooser(ctx, 'mock', [
      card('full', '📝 Full paper', 'Past-paper style and the rest of the bank, mixed.'),
      card('half', '⏳ Half paper', 'Same pace, half the length.'),
      card('pp', '📜 Past-paper set', 'Only past-paper style questions.'),
    ], (id) => mockPaper(ctx, id as MockV),
    '<p class="ar-lead">Answers are marked when you submit, like the real exam. Skip, flag and come back any time before the clock runs out.</p>');
  }

  const { n, secs } = plan(ctx, v);
  let qs: Question[];
  if (v === 'pp') qs = ctx.pick(n, isPP);
  else {
    // About 40% past-paper style, the rest from the subject banks (weak and due questions first).
    const pp = ctx.pick(Math.round(n * 0.4), isPP);
    const ids = new Set(pp.map((q) => q.id));
    qs = shuffle([...pp, ...ctx.pick(n - pp.length, (q) => !ids.has(q.id))]);
  }
  if (qs.length < 5) return notEnough(ctx, 'mock');
  const N = qs.length;
  const pace = secs / N; // seconds a question at the paper's pace
  const chosen: number[] = qs.map(() => -1);
  const flagged = new Set<number>();
  const deadline = Date.now() + secs * 1000;
  const startedAt = Date.now();
  let at = 0, shownAt = Date.now(), streak = 0, bestStreak = 0, over = false;
  const hit = new Set<number>(); // milestones already celebrated

  const el = frame(ctx, 'mock', `
    <div class="mk">
      <div class="mk-bar"><i id="mk-fill"></i></div>
      <div class="mk-head"><span id="mk-n"></span><span id="mk-tag"></span><button class="mk-flag" id="mk-flag">⚑ Flag</button></div>
      <div class="mk-q" id="mk-q"></div>
      <div class="mk-opts" id="mk-opts"></div>
      <div class="mk-nav">
        <button id="mk-prev">← Prev</button>
        <button id="mk-grid">▦ <span id="mk-done">0</span>/${N}</button>
        <button id="mk-next">Next →</button>
      </div>
      <div class="mk-pal hidden" id="mk-pal"></div>
      <div class="mk-toast" id="mk-toast"></div>
      <div class="mk-fx" id="mk-fx"></div>
    </div>`,
  `<div class="ar-meta"><span class="mk-streak" id="mk-s"></span><span id="mk-t">${mmss(secs)}</span><button class="primary mk-submit" id="mk-submit">Submit</button></div>`);
  const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;

  const toast = (msg: string, big = false) => {
    const t = $('#mk-toast');
    t.textContent = msg;
    t.className = `mk-toast show${big ? ' big' : ''}`;
    later(() => { t.className = 'mk-toast'; }, big ? 2200 : 1600);
  };
  const answeredCount = () => chosen.filter((c) => c >= 0).length;

  function draw() {
    const q = qs[at];
    $('#mk-n').textContent = `Question ${at + 1} of ${N}`;
    $('#mk-tag').innerHTML = isPP(q) ? '<span class="mk-pp">📜 Past-paper style</span>' : '';
    const fl = $('#mk-flag');
    fl.classList.toggle('on', flagged.has(at));
    fl.textContent = flagged.has(at) ? '⚑ Flagged' : '⚑ Flag';
    const qe = $('#mk-q');
    qe.textContent = q.q;
    qe.className = `mk-q${ctx.ur(q)}`;
    $('#mk-opts').innerHTML = q.options.map((o, i) =>
      `<button class="mk-opt${chosen[at] === i ? ' on' : ''}${ctx.ur(q)}" data-i="${i}"><b>${LETTERS[i]}</b><span>${ctx.esc(o)}</span></button>`).join('');
    $('#mk-opts').querySelectorAll<HTMLButtonElement>('[data-i]').forEach((b) => b.addEventListener('click', () => choose(Number(b.dataset.i))));
    ($('#mk-prev') as HTMLButtonElement).disabled = at === 0;
    $('#mk-next').textContent = at === N - 1 ? 'Review ▦' : 'Next →';
    const done = answeredCount();
    $('#mk-done').textContent = String(done);
    $('#mk-fill').style.width = `${(done / N) * 100}%`;
    $('#mk-pal').innerHTML = qs.map((_, i) =>
      `<button data-j="${i}" class="${chosen[i] >= 0 ? 'done' : ''}${flagged.has(i) ? ' flag' : ''}${i === at ? ' here' : ''}">${i + 1}</button>`).join('');
    $('#mk-pal').querySelectorAll<HTMLButtonElement>('[data-j]').forEach((b) => b.addEventListener('click', () => go(Number(b.dataset.j))));
    const s = $('#mk-s');
    s.textContent = streak >= 3 ? `🔥 On pace ×${streak}` : '';
    el.querySelector('.mk')!.classList.toggle('glow', streak >= 3);
    $('#mk-submit').classList.toggle('pulse', done === N);
  }

  function go(i: number) {
    at = Math.max(0, Math.min(N - 1, i));
    shownAt = Date.now();
    draw();
  }

  function burst(n: number) {
    const fx = $('#mk-fx');
    const colors = ['#e0b973', '#5cff9d', '#38e1ff', '#ff4dd2', '#ffd166'];
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.style.left = `${50 + (Math.random() - 0.5) * 30}%`;
      p.style.setProperty('--dx', `${(Math.random() - 0.5) * 520}px`);
      p.style.setProperty('--dy', `${-120 - Math.random() * 320}px`);
      p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = `${Math.random() * 0.15}s`;
      fx.appendChild(p);
      later(() => p.remove(), 1700);
    }
  }

  function milestone() {
    const pct = answeredCount() / N;
    const steps: [number, string, number][] = [
      [0.25, 'A quarter done. Good start!', 0],
      [0.5, 'Halfway there! Keep going 💪', 40],
      [0.75, 'Final stretch. You\'ve got this!', 0],
      [1, 'Every question answered 🎉 Check your flags, then submit.', 70],
    ];
    for (const [at, msg, fx] of steps) {
      if (pct >= at && !hit.has(at)) {
        hit.add(at);
        toast(msg, fx > 0);
        if (fx) burst(fx);
        el.querySelector('.mk-bar')!.classList.remove('pop');
        void (el.querySelector('.mk-bar') as HTMLElement).offsetWidth; // restart the animation
        el.querySelector('.mk-bar')!.classList.add('pop');
      }
    }
  }

  function choose(i: number) {
    if (over) return;
    const first = chosen[at] < 0;
    chosen[at] = i;
    if (first) {
      // The pace streak rewards steady work, not right answers, so it gives nothing away.
      if ((Date.now() - shownAt) / 1000 <= pace) { streak++; bestStreak = Math.max(bestStreak, streak); if (streak === 3 || streak % 5 === 0) toast(`🔥 ${streak} on pace in a row`); }
      else streak = 0;
    }
    draw();
    const btn = $('#mk-opts').querySelector(`[data-i="${i}"]`);
    btn?.classList.add('lock');
    if (first) {
      milestone();
      // Move on to the next unanswered question, as on paper.
      const next = chosen.findIndex((c, j) => c < 0 && j > at);
      const wrap = chosen.findIndex((c) => c < 0);
      later(() => { if (!over) go(next >= 0 ? next : wrap >= 0 ? wrap : at); }, 380);
    }
  }

  function submit(timeUp = false) {
    if (over) return;
    over = true;
    stopArcade();
    const answered: Answered[] = qs.map((q, i) => ({ q, chosen: chosen[i], correct: chosen[i] === q.answer }));
    for (const a of answered) if (a.chosen >= 0) ctx.answer(a.q, a.correct);
    const right = answered.filter((a) => a.correct).length;
    const skipped = answered.filter((a) => a.chosen < 0).length;
    const pct = Math.round((right / N) * 100);
    const used = Math.min(secs, Math.round((Date.now() - startedAt) / 1000));
    const headline = pct >= 80 ? 'Outstanding paper!' : pct >= 60 ? 'Strong paper!' : pct >= 40 ? 'Solid attempt' : 'Every paper makes you sharper';
    const r = 54, c = 2 * Math.PI * r;
    ctx.done({
      kind: 'mock',
      headline: timeUp ? `Time's up · ${headline}` : headline,
      score: right,
      stats: [[`${right}/${N}`, 'Marks'], [mmss(used), 'Time used'], [String(skipped), 'Unanswered'], [String(bestStreak), 'Best pace streak']],
      xp: right * 12 + (skipped === 0 ? 20 : 0),
      answered,
      hero: `<div class="mk-score" style="--pct:${pct}">
          <svg viewBox="0 0 128 128"><circle cx="64" cy="64" r="${r}" class="bg"/><circle cx="64" cy="64" r="${r}" class="fg" style="--c-len:${c};--c-off:${c * (1 - pct / 100)}"/></svg>
          <b data-count="${pct}">0</b><small>%</small>
        </div>
        <div class="mk-fx end" data-burst="${pct >= 60 ? 90 : pct >= 40 ? 50 : 25}"></div>`,
      best: { key: `mock-${v}`, value: pct, text: (x) => `Best ${x}%` },
      again: () => mockPaper(ctx, v),
    });
  }

  function leave() {
    if (answeredCount() === 0) { stopArcade(); ctx.quit(); return; }
    confirmBox(`Leave this paper? ${answeredCount() === 1 ? 'Your answer' : `Your ${answeredCount()} answers`} won't be marked.`, 'Leave', () => { over = true; stopArcade(); ctx.quit(); });
  }

  function confirmBox(msg: string, yes: string, ok: () => void) {
    const box = document.createElement('div');
    box.className = 'mk-confirm';
    box.innerHTML = `<div><p>${ctx.esc(msg)}</p><div class="res-actions"><button class="primary" data-y>${ctx.esc(yes)}</button><button data-n>Keep going</button></div></div>`;
    (el.querySelector('.arcade') ?? el).appendChild(box);
    box.querySelector('[data-y]')!.addEventListener('click', () => { box.remove(); ok(); });
    box.querySelector('[data-n]')!.addEventListener('click', () => box.remove());
  }

  $('#quit').addEventListener('click', leave);
  $('#mk-prev').addEventListener('click', () => go(at - 1));
  $('#mk-next').addEventListener('click', () => (at === N - 1 ? $('#mk-pal').classList.remove('hidden') : go(at + 1)));
  $('#mk-grid').addEventListener('click', () => $('#mk-pal').classList.toggle('hidden'));
  $('#mk-flag').addEventListener('click', () => { if (flagged.has(at)) flagged.delete(at); else flagged.add(at); draw(); });
  $('#mk-submit').addEventListener('click', () => {
    const left = N - answeredCount();
    const parts = [left ? `${left} unanswered` : '', flagged.size ? `${flagged.size} flagged` : ''].filter(Boolean).join(', ');
    if (!left && !flagged.size) return submit();
    confirmBox(`Submit now?${parts ? ` You have ${parts}.` : ''}`, 'Submit', () => submit());
  });
  onKey((e) => {
    if (over) return;
    const k = e.key.toLowerCase();
    const i = ['1', '2', '3', '4'].indexOf(k) >= 0 ? Number(k) - 1 : ['a', 'b', 'c', 'd'].indexOf(k);
    if (i >= 0 && i < qs[at].options.length) choose(i);
    else if (e.key === 'ArrowRight') go(at + 1);
    else if (e.key === 'ArrowLeft') go(at - 1);
    else if (k === 'f') $('#mk-flag').click();
  });
  every(() => {
    const left = (deadline - Date.now()) / 1000;
    const t = el.querySelector('#mk-t');
    if (!t) return;
    t.textContent = mmss(Math.max(0, left));
    t.classList.toggle('warn', left <= 300 && left > 60);
    t.classList.toggle('low', left <= 60);
    if (left <= 300 && secs > 600 && !hit.has(-300)) { hit.add(-300); toast('5 minutes left'); }
    if (left <= 60 && !hit.has(-60)) { hit.add(-60); toast('1 minute left'); }
    if (left <= 0) submit(true);
  }, 500);
  draw();
}

/** Animates a results card's Mock Paper hero: counts the score up and fires the finish burst. */
export function playMockHero(root: HTMLElement) {
  const b = root.querySelector<HTMLElement>('.mk-score b[data-count]');
  if (b) {
    const to = Number(b.dataset.count);
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 1200);
      b.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1 && b.isConnected) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const fx = root.querySelector<HTMLElement>('.mk-fx.end');
  if (fx) {
    const colors = ['#e0b973', '#5cff9d', '#38e1ff', '#ff4dd2', '#ffd166'];
    for (let i = 0; i < Number(fx.dataset.burst); i++) {
      const p = document.createElement('i');
      p.style.left = `${50 + (Math.random() - 0.5) * 20}%`;
      p.style.setProperty('--dx', `${(Math.random() - 0.5) * 600}px`);
      p.style.setProperty('--dy', `${-100 - Math.random() * 300}px`);
      p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = `${0.6 + Math.random() * 0.3}s`;
      fx.appendChild(p);
    }
  }
}
