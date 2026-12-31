import './style.css';
import { Runner, NORMAL_MODE, type RunStats, type RunMode } from './game/runner';
import { loadContent, getSource, setSource, type LoadedContent } from './content/loader';
import type { ExamDef, Pack, Question } from './content/types';
import { openAtlas } from './atlas/atlas';
import { openConstitution } from './constitution/constitution';
import { STUDY, matchUp, tugOfWar, climbK2, stopArcade, type StudyKind, type GameResult, type Answered as ArcadeAnswered } from './games/arcade';
import { mockPaper, playMockHero } from './games/mock';
import { Capacitor } from '@capacitor/core';
import { App as NativeApp } from '@capacitor/app';
import {
  apiEnabled, sendReport, queueAnswer, flushAnswers, fetchStats, getNick, setNick, nickLooksOk, leaveBoards, submitScore,
  flushScores, fetchBoard, type QStat, type ReportReason, type BoardKind, type Rank, type Period,
} from './net/api';
import {
  loadProfile, saveProfile, record, mastery, dueCount, pickRun, pickDaily, today, finishDaily, rankFor, ladderFor,
  type Profile,
} from './learn/progress';

const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const LETTERS = ['A', 'B', 'C', 'D'];
/** ' ur' for Urdu questions: Nastaliq needs taller lines (see .ur in style.css). */
const ur = (q: Question) => (/[\u0600-\u06FF]/.test(q.q) ? ' ur' : '');
let stats: Record<string, QStat> = {};
// Load the bundled Urdu font early: gate labels are drawn on a canvas, which won't wait for a font.
document.fonts?.load('700 40px Urdu', 'اردو').catch(() => {});

/** "71% of players got this right", once enough people have answered it. */
function statLine(q: Question): string {
  const s = stats[q.id];
  if (!s || s.seen < 10) return '';
  return `<p class="stat">👥 ${Math.round((s.correct / s.seen) * 100)}% of ${s.seen} players got this right</p>`;
}

function reportBtn(q: Question, chosen?: number): string {
  if (!apiEnabled) return '';
  return `<button class="report-btn" data-report="${esc(q.id)}" data-chosen="${chosen ?? ''}">⚑ Report a problem</button>`;
}

const REASONS: [ReportReason, string][] = [
  ['wrong-answer', 'The answer is wrong'],
  ['outdated', 'Out of date'],
  ['confusing', 'Question is confusing'],
  ['typo', 'Spelling or typo'],
  ['other', 'Something else'],
];

function openReport(q: Question, chosen?: number) {
  document.querySelector('.report-modal')?.remove();
  const m = document.createElement('div');
  m.className = 'report-modal';
  m.innerHTML = `
    <form class="rp-card">
      <div class="ins-k">Report a problem</div>
      <div class="rp-q${ur(q)}">${esc(q.q)}</div>
      <div class="rp-reasons">
        ${REASONS.map(([v, label], i) => `<label><input type="radio" name="reason" value="${v}" ${i === 0 ? 'checked' : ''}/> ${label}</label>`).join('')}
      </div>
      <textarea name="note" maxlength="500" rows="3" placeholder="What's wrong? e.g. the correct answer is 1957, see the 1956 Constitution. Please don't include personal details."></textarea>
      <div class="rp-actions"><button type="button" class="rp-cancel">Cancel</button><button class="primary" type="submit">Send report</button></div>
      <div class="rp-status"></div>
    </form>`;
  document.body.appendChild(m);
  const form = m.querySelector('form')!;
  const close = () => m.remove();
  m.querySelector('.rp-cancel')!.addEventListener('click', close);
  m.addEventListener('pointerdown', (e) => { if (e.target === m) close(); });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const btn = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    btn.disabled = true;
    const ok = await sendReport({
      qid: q.id, reason: fd.get('reason') as ReportReason, note: String(fd.get('note') ?? ''),
      chosen: chosen !== undefined ? q.options[chosen] : undefined, version: content.manifest.version,
    });
    form.querySelector('.rp-status')!.textContent = ok ? 'Thanks! We will check it.' : 'Could not send. Try again when online.';
    if (ok) setTimeout(close, 1200);
    else btn.disabled = false;
  });
  form.querySelector('textarea')!.focus();
}

// One listener for every report button the screens render.
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-report]');
  if (!b) return;
  e.preventDefault();
  const q = run?.answered.map((a) => a.q).find((x) => x.id === b.dataset.report) ?? [...content.packs.values()].flatMap((p) => p.questions).find((x) => x.id === b.dataset.report);
  if (q) openReport(q, b.dataset.chosen ? Number(b.dataset.chosen) : undefined);
});
function sourceLine(q: Question): string {
  if (!q.source) return '';
  let host = q.source;
  try { host = new URL(q.source).hostname.replace(/^www\./, ''); } catch { /* keep raw */ }
  const safe = /^https?:\/\//.test(q.source) ? q.source : '#';
  return `<p class="src">Source: <a href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${esc(host)}</a>${q.asOf ? ` · as of ${esc(q.asOf)}` : ''}</p>`;
}
const RUN_LEN = 10;

const ui = $('#ui');
/** Some old phones and outdated Android System WebViews have no WebGL; without this check they'd see a blank screen. */
function webglOk(): boolean {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch { return false; }
}
let runner!: Runner;
let noGl = !webglOk();
if (!noGl) {
  try { runner = new Runner($<HTMLCanvasElement>('#view'), $('#flash')); }
  catch { noGl = true; }
}
// The GPU can drop the 3D context (memory pressure, driver reset). Offer a reload instead of a frozen screen.
$('#view').addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  show(`<div class="loading">The 3D view stopped. Your progress is saved.<br><button class="primary" id="reload">Restart</button></div>`, 'menu');
  $('#reload').addEventListener('click', () => location.reload());
});
let content: LoadedContent;
// Dev builds only: lets tests step the game frame by frame from the console.
if (import.meta.env.DEV) Object.assign(window, { __ilm: { get runner() { return runner; }, get run() { return run; } } });
let profile: Profile = loadProfile();
let exam: ExamDef | null = null;

type Answered = ArcadeAnswered;
interface RunCtx { title: string; color: string; answered: Answered[]; daily: boolean; day?: string; kind: Kind; mode: RunMode; again: () => void }

// ---------------- game variants ----------------
type Kind = 'normal' | 'blitz' | 'survival' | 'fof' | 'boss';
interface Variant { title: string; icon: string; color: string; blurb: string; mode: RunMode }
const VARIANTS: Record<Exclude<Kind, 'normal'>, Variant> = {
  blitz: { title: 'Blitz', icon: '⚡', color: '#ffd166', blurb: '60 seconds on the clock. Right +2 s, wrong −5 s.',
    mode: { hearts: 1, freezeOnWrong: false, timeLimit: 60, timeRight: 2, timeWrong: 5, readK: 0.7, ramp: 0.5 } },
  survival: { title: 'Survival', icon: '🔥', color: '#ff4d6d', blurb: 'One heart, endless questions. It keeps getting faster.',
    mode: { hearts: 1, freezeOnWrong: true, readK: 1, readDecay: 0.03, ramp: 0.9 } },
  fof: { title: 'Fact or Fake', icon: '⚖️', color: '#4dd0e1', blurb: 'Is the claimed answer right? Two lanes, 15 calls.',
    mode: { hearts: 3, freezeOnWrong: true, readK: 0.75, ramp: 0.7 } },
  boss: { title: 'Boss Battle', icon: '👾', color: '#ff4dd2', blurb: 'Every right answer strikes the Guardian. 8 hits to win.',
    mode: { hearts: 3, freezeOnWrong: true, readK: 1, ramp: 0.6, bossHp: 8 } },
};
const bestKey = (kind: string, examId?: string) => `${kind}:${examId ?? 'all'}`;

/** Endless question supply: weakest and unseen first, reshuffled each time the pool runs out. */
function endless(pool: Question[]): { next: () => Question | undefined; first: Question[] } {
  let bag = pickRun(profile, pool, pool.length);
  const first = bag.slice(0, 50);
  return {
    first,
    next: () => {
      if (!pool.length) return undefined;
      if (!bag.length) bag = pickRun(profile, pool, pool.length);
      return shuffleOptions(bag.shift()!);
    },
  };
}

/** Fact or Fake: show the question with one answer (right half the time) and ask True or False. */
function factOrFake(q: Question): Question {
  const real = Math.random() < 0.5;
  const wrong = q.options.map((_, i) => i).filter((i) => i !== q.answer);
  const claim = q.options[real ? q.answer : wrong[Math.floor(Math.random() * wrong.length)]];
  return {
    ...q,
    q: `${q.q}\n➜ ${claim}`,
    options: ['✓ Fact', '✗ Fake'],
    answer: real ? 0 : 1,
    explain: `${real ? 'That claim is right.' : `The right answer is ${q.options[q.answer]}.`} ${q.explain}`,
    fof: true,
  } as Question;
}
const isFof = (q: Question) => !!(q as Question & { fof?: boolean }).fof;
let run: RunCtx | null = null;

function packsOf(e: ExamDef): Pack[] {
  return e.packs.map((id) => content.packs.get(id)).filter((p): p is Pack => !!p);
}
function packOfQuestion(qid: string): Pack | undefined {
  for (const p of content.packs.values()) if (p.questions.some((q) => q.id === qid)) return p;
}

// ---------------- screens ----------------
function show(html: string, cls = '') {
  stopArcade();
  ui.className = cls;
  ui.innerHTML = html;
}

function ring(pct: number, color: string) {
  const r = 26, c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="${r}" stroke="rgba(255,255,255,.12)" />
    <circle cx="32" cy="32" r="${r}" stroke="${color}" stroke-dasharray="${c * pct} ${c}" transform="rotate(-90 32 32)" />
    <text x="32" y="37">${Math.round(pct * 100)}%</text></svg>`;
}

function header() {
  const rk = rankFor(profile.xp, ladderFor(exam?.id));
  const pct = rk.next > profile.xp ? Math.min(1, profile.xp / rk.next) : 1;
  return `<header class="top">
    <div class="brand"><span class="logo">◆</span> Ilm <b>Safar</b></div>
    <div class="me">
      <div class="rank">${esc(rk.name)} · ${profile.xp} XP</div>
      <div class="xpbar"><i style="width:${pct * 100}%"></i></div>
    </div>
    <div class="streak" title="Daily Gauntlet streak">🔥 ${profile.streak}</div>
    <button class="icon" id="settings" title="Settings">⚙</button>
  </header>`;
}

/** How each exam looks on the home screen. Titles and subtitles stay short for phones. */
const EXAM_LOOK: Record<string, { icon: string; color: string; name?: string; short: string }> = {
  pms: { icon: '🏛️', color: '#38e1ff', short: 'Provincial service · PPSC, SPSC, KPPSC, BPSC' },
  css: { icon: '🎖️', color: '#b388ff', short: 'Federal civil service · FPSC' },
  mdcat: { icon: '🩺', color: '#5cff9d', short: 'Medical & dental entry test' },
  ecat: { icon: '⚙️', color: '#ffa94d', short: 'UET engineering entry test' },
  nts: { icon: '💼', color: '#ffd166', name: 'Job Tests', short: 'PPSC, FPSC & NTS job tests' },
};
const look = (e: ExamDef) => EXAM_LOOK[e.id] ?? { icon: '📘', color: '#38e1ff', short: e.subtitle };

/** Your mastery of an exam, 0 to 1. Shown instead of the size of the question bank. */
function examMastery(e: ExamDef) {
  const packs = packsOf(e);
  const total = packs.reduce((n, p) => n + p.questions.length, 0);
  return total ? packs.reduce((n, p) => n + mastery(profile, p) * p.questions.length, 0) / total : 0;
}

const LAST_EXAM = 'ilm.lastExam';
function openExam(e: ExamDef) {
  exam = e;
  try { localStorage.setItem(LAST_EXAM, e.id); } catch { /* private mode */ }
  examScreen();
}

function home() {
  runner.stop();
  runner.setAccent('#38e1ff');
  const exams = content.manifest.exams;
  const lastId = localStorage.getItem(LAST_EXAM);
  const last = exams.find((e) => e.id === lastId && e.status !== 'soon');
  const rk = rankFor(profile.xp, ladderFor(last?.id));
  const dailyDone = profile.lastDaily === today();
  let contNote = dailyDone ? 'Daily Gauntlet done ✓ · pick a game' : "Today's Daily Gauntlet is ready";
  if (last && localStorage.getItem(`ilm.mock.${last.id}`)) contNote = 'You have a Mock Paper in progress';
  const games = [['🏃', 'Run'], ['📝', 'Mock Paper'], ['🧩', 'Match Up'], ['🪢', 'Tug of War'], ['🏔️', 'Climb K2'], ['🔥', 'Daily Gauntlet'], ['🌍', 'Atlas']];
  show(`${header()}
    <main class="home">
      <section class="hello">
        <h1>Study by playing.</h1>
        <p class="lead">Exam questions for PMS, CSS, MDCAT, ECAT and job tests, turned into games. What you miss comes back until you know it.</p>
        <div class="chips">${games.map(([i, t]) => `<span>${i} ${t}</span>`).join('')}</div>
      </section>
      ${profile.xp > 0 ? `<div class="mystats">
        <div><b>${profile.xp.toLocaleString('en-US')}</b><span>XP</span></div>
        <div class="wide"><b>${esc(rk.name)}</b><span>Your rank${last ? ` · ${esc(look(last).name ?? last.title)}` : ''}</span></div>
      </div>` : ''}
      ${last ? `<button class="continue" id="cont-exam" style="--c:${look(last).color}">
        <i>${look(last).icon}</i>
        <div><small>Continue</small><b>${esc(look(last).name ?? last.title)}</b><span>${contNote}</span></div>
        ${ring(examMastery(last), look(last).color)}
      </button>` : ''}
      <h2>${last ? 'All exams' : 'Choose your exam'}</h2>
      <div class="exams">
        ${exams.map((e) => {
          const L = look(e);
          const pct = examMastery(e);
          return `<button class="exam ${e.status}" data-exam="${e.id}" style="--c:${L.color}" ${e.status === 'soon' ? 'disabled' : ''}>
            <i>${L.icon}</i>
            <div class="ex-txt">
              <div class="et">${esc(L.name ?? e.title)}</div>
              <div class="es">${esc(L.short)}</div>
              ${e.status === 'soon' ? '<span class="tag">Coming soon</span>'
                : `<div class="ex-prog"><u style="width:${Math.max(2, pct * 100)}%"></u></div><div class="ex-pct">${pct > 0 ? `${Math.round(pct * 100)}% mastered` : 'Not started'}</div>`}
            </div>
            <em>›</em>
          </button>`;
        }).join('')}
        <button class="exam live atlas-row" id="atlas" style="--c:#4dd0e1">
          <i>🌍</i>
          <div class="ex-txt">
            <div class="et">Atlas</div>
            <div class="es">Maps, capitals, Pakistan's cities, and SAARC, ECO, OIC and other blocs</div>
            <span class="tag">Drag · drop · tap</span>
          </div>
          <em>›</em>
        </button>
        <button class="exam live atlas-row" id="constitution" style="--c:#ffb74d">
          <i>📜</i>
          <div class="ex-txt">
            <div class="et">Constitution</div>
            <div class="es">1935 to today as a GitHub-style history, and the 1973 Constitution article by article</div>
            <span class="tag">Explore · tap · quiz</span>
          </div>
          <em>›</em>
        </button>
      </div>
      <p class="fine">Content ${esc(content.manifest.updated)} · v${content.manifest.version} · ${content.origin === 'remote' ? 'synced online' : content.origin === 'cache' ? 'offline copy' : 'built-in'}</p>
    </main>`, 'menu');
  ui.querySelectorAll<HTMLButtonElement>('[data-exam]').forEach((b) =>
    b.addEventListener('click', () => openExam(exams.find((e) => e.id === b.dataset.exam)!)));
  document.getElementById('cont-exam')?.addEventListener('click', () => last && openExam(last));
  const sectionEnv = {
    show, home, esc,
    addXp(n: number) {
      const lad = ladderFor(localStorage.getItem(LAST_EXAM) ?? undefined);
      const before = rankFor(profile.xp, lad).name;
      profile.xp += n;
      saveProfile(profile);
      const after = rankFor(profile.xp, lad).name;
      return after !== before ? after : null;
    },
  };
  $('#atlas').addEventListener('click', () => { runner.stop(); void openAtlas(sectionEnv); });
  $('#constitution').addEventListener('click', () => { runner.stop(); void openConstitution(sectionEnv); });
  $('#settings').addEventListener('click', settings);
}

/** Best line for a game card on the exam screen: the best of any of its variants. */
function gameBest(k: StudyKind | 'run', examId: string): string {
  const b = (key: string) => profile.best[bestKey(key, examId)] ?? 0;
  if (k === 'run') { const n = Math.max(0, ...(Object.keys(VARIANTS) as string[]).map(b)); return n ? `Best ${n}` : ''; }
  if (k === 'ladder') { const n = Math.max(b('ladder'), b('ladder-alpine'), b('ladder-speed')); return n ? `Best ${n.toLocaleString('en-US')} m` : ''; }
  if (k === 'tug') { const n = b('tug-hard'); return n ? `Beat Hard ${n}×` : ''; }
  if (k === 'mock') { const n = Math.max(b('mock-full'), b('mock-half'), b('mock-pp'), b('mock-long60'), b('mock-long120'), b('mock-long180')); return n ? `Best ${n}%` : ''; }
  const n = b('match'); return n ? `Best ${n}` : '';
}

/** One line per game on the exam screen; the variants show once you tap it. */
const GAME_LINE: Record<StudyKind | 'run', string> = {
  run: 'Steer into the right answer in 3D',
  mock: 'Timed papers, marked at the end',
  match: 'Link questions to their answers',
  tug: 'Race Ustad Bot to each answer',
  ladder: '12 questions to the 8,611 m summit',
};
const RUN_CARD = { title: 'Run', icon: '🏃', color: '#38e1ff', blurb: 'Steer through answer gates in 3D. Sprint, Blitz, Survival, Fact or Fake, Boss Battle and more.' };

function examScreen() {
  const e = exam!;
  runner.stop();
  runner.setAccent('#38e1ff');
  const packs = packsOf(e);
  const all = packs.flatMap((p) => p.questions);
  const total = all.length;
  const pct = total ? packs.reduce((n, p) => n + mastery(profile, p) * p.questions.length, 0) / total : 0;
  const dailyDone = profile.lastDaily === today();
  const games: [StudyKind | 'run', { title: string; icon: string; color: string; blurb: string }][] =
    [['run', RUN_CARD], ...(['mock', 'match', 'tug', 'ladder'] as StudyKind[]).map((k) => [k, STUDY[k]] as [StudyKind, typeof STUDY[StudyKind]])];
  show(`${header()}
    <main class="exam-screen">
      <button class="back" id="back">← Exams</button>
      <div class="ex-head" style="--c:${look(e).color}"><i>${look(e).icon}</i><div><h1>${esc(look(e).name ?? e.title)}</h1><p>${esc(look(e).short)}</p></div>${ring(pct, look(e).color)}</div>
      <button class="daily-cta" id="daily" ${dailyDone ? 'disabled' : ''}>
        <i>🔥</i>
        <div><b>Daily Gauntlet</b><span>${dailyDone ? 'Done for today ✓ New questions at midnight.' : `10 questions, the same for everyone today${apiEnabled ? '. Compete on the leaderboard' : ''}.`}</span></div>
        ${dailyDone ? '' : '<u>Play ▶</u>'}
      </button>
      <div class="h2row"><h2>Games</h2>${apiEnabled ? '<button class="lb-btn" id="boards">🏆 Leaderboards</button>' : ''}</div>
      <div class="games">
        ${games.map(([k, g]) => {
          const best = k === 'mock' && localStorage.getItem(`ilm.mock.${e.id}`) ? '▶ Paper in progress' : gameBest(k, e.id);
          return `<button class="game" data-game="${k}" style="--c:${g.color}">
            <i>${g.icon}</i><b>${g.title}</b><span>${GAME_LINE[k]}</span>${best ? `<em>${best}</em>` : ''}<u>›</u></button>`;
        }).join('')}
      </div>
    </main>`, 'menu');
  $('#back').addEventListener('click', home);
  $('#settings').addEventListener('click', settings);
  document.getElementById('boards')?.addEventListener('click', () => leaderboard('daily', 'day', examScreen));
  $('#daily').addEventListener('click', () =>
    startRun({ title: 'Daily Gauntlet', color: '#ff7a59', pool: all, fixed: pickDaily(all, today(), RUN_LEN), daily: true }));
  ui.querySelectorAll<HTMLButtonElement>('[data-game]').forEach((b) =>
    b.addEventListener('click', () => (b.dataset.game === 'run' ? runScreen() : startStudy(b.dataset.game as StudyKind))));
}

/** The 3D Run's variants, then its subjects. */
function runScreen() {
  const e = exam!;
  runner.stop();
  runner.setAccent('#38e1ff');
  const packs = packsOf(e);
  const all = packs.flatMap((p) => p.questions);
  const due = dueCount(profile, all);
  show(`${header()}
    <main class="exam-screen">
      <button class="back" id="back">← ${esc(e.title)}</button>
      <h1>🏃 Run <small class="h-sub">${esc(e.title)}</small></h1>
      <div class="modes variants">
        <button class="mode variant" id="mixed" style="--c:#b388ff"><b><i>🌀</i> Mixed Sprint</b><span>All subjects, weakest first. Miss, and time freezes to show you why.</span></button>
        <button class="mode variant" id="revise" style="--c:#ffd166" ${due ? '' : 'disabled'}><b><i>🔁</i> Revision Run${due ? ` · ${due}` : ''}</b><span>${due ? 'Questions due for review.' : 'Nothing due. Play more to fill this.'}</span></button>
        ${(Object.keys(VARIANTS) as (keyof typeof VARIANTS)[]).map((k) => {
          const v = VARIANTS[k];
          const best = profile.best[bestKey(k, e.id)];
          return `<button class="mode variant" data-kind="${k}" style="--c:${v.color}">
            <b><i>${v.icon}</i> ${v.title}</b><span>${v.blurb}</span>${best ? `<em>Best ${best}</em>` : ''}</button>`;
        }).join('')}
      </div>
      <h2>By subject</h2>
      <div class="planets">
        ${packs.map((p) => `
          <button class="planet" data-pack="${p.id}" style="--c:${p.color}">
            <div class="pi">${p.icon}</div>
            <div class="pt">${esc(p.title)}</div>
            <div class="ps">Checked ${esc(p.reviewed)}</div>
            ${ring(mastery(profile, p), p.color)}
          </button>`).join('')}
      </div>
    </main>`, 'menu');
  $('#back').addEventListener('click', examScreen);
  $('#settings').addEventListener('click', settings);
  $('#mixed').addEventListener('click', () => startRun({ title: `${e.title} · Mixed Sprint`, color: '#b388ff', pool: all }));
  $('#revise').addEventListener('click', () => {
    const now = Date.now();
    startRun({ title: 'Revision Run', color: '#ffd166', pool: all.filter((q) => profile.cards[q.id] && profile.cards[q.id].due <= now) });
  });
  ui.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach((b) => {
    const kind = b.dataset.kind as keyof typeof VARIANTS;
    const v = VARIANTS[kind];
    b.addEventListener('click', () => startRun({ title: `${e.title} · ${v.title}`, color: v.color, pool: all, kind }));
  });
  ui.querySelectorAll<HTMLButtonElement>('[data-pack]').forEach((b) =>
    b.addEventListener('click', () => {
      const p = content.packs.get(b.dataset.pack!)!;
      startRun({ title: p.title, color: p.color, pool: p.questions });
    }));
}

/** Where a run goes back to: the Daily Gauntlet lives on the exam screen, everything else on the Run screen. */
const afterRun = () => (!exam ? home() : run?.daily ? examScreen() : runScreen());

// ---------------- run ----------------
function shuffleOptions(q: Question): Question {
  const order = q.options.map((_, i) => i).sort(() => Math.random() - 0.5);
  return { ...q, options: order.map((i) => q.options[i]), answer: order.indexOf(q.answer) };
}

function startRun(o: { title: string; color: string; pool: Question[]; fixed?: Question[]; daily?: boolean; kind?: Kind }) {
  const kind = o.kind ?? 'normal';
  const mode = kind === 'normal' ? NORMAL_MODE : VARIANTS[kind].mode;
  let source: Question[] | (() => Question | undefined);
  let preview: Question[];
  if (kind === 'blitz' || kind === 'survival' || kind === 'boss') {
    const e = endless(o.pool);
    source = e.next;
    preview = e.first;
  } else if (kind === 'fof') {
    source = preview = pickRun(profile, o.pool, 15).map(factOrFake);
  } else {
    source = preview = (o.fixed ?? pickRun(profile, o.pool, RUN_LEN)).map(shuffleOptions);
  }
  if (!preview.length) return;
  run = { title: o.title, color: o.color, answered: [], daily: !!o.daily, ...(o.daily ? { day: today() } : {}), kind, mode, again: () => startRun(o) };
  stats = {};
  if (kind !== 'fof') fetchStats(preview.map((q) => q.id)).then((s) => (stats = s));
  runner.setAccent(o.color);
  show(`
    <div class="hud" style="--c:${o.color}">
      <div class="hud-top">
        <button class="icon" id="quit" title="Quit">✕</button>
        <div class="hearts" id="hearts"></div>
        <div class="count" id="count"></div>
        <div class="score"><b id="score">0</b><span id="combo"></span></div>
      </div>
      ${mode.bossHp ? `<div class="bossbar" id="bossbar"><span>👾 Guardian</span><div><i id="bosshp"></i></div></div>` : ''}
      <div class="qcard" id="qcard"><div class="qtitle">${esc(o.title)}</div><div class="qtext" id="qtext">Get ready…</div>
        <div class="qbar"><i id="qbar"></i></div></div>
      <div class="toast" id="toast"></div>
      <div class="bottom">
        <div class="lanes" id="lanes"></div>
        <div class="focus">
          <button id="focusBtn">⏳ Hold to Focus</button>
          <div class="fmeter"><i id="fmeter"></i></div>
        </div>
        <div class="hint">← → or A/D to steer · 1–4 jump to lane · hold Space to slow time · tap a lane on phone</div>
      </div>
      <div class="insight hidden" id="insight"></div>
    </div>`, 'playing');

  $('#quit').addEventListener('click', () => { runner.stop(); afterRun(); });
  const fb = $('#focusBtn');
  const on = (e: Event) => { e.preventDefault(); runner.setFocus(true); };
  const off = () => runner.setFocus(false);
  fb.addEventListener('pointerdown', on);
  fb.addEventListener('pointerup', off);
  fb.addEventListener('pointerleave', off);

  runner.start(source, {
    onQuestion(q) {
      $('#toast').className = 'toast';
      $('#qtext').textContent = q.q;
      $('#qtext').className = 'qtext' + ur(q);
      $('#lanes').innerHTML = q.options.map((op, i) => `<button data-lane="${i}"><b>${LETTERS[i]}</b>${esc(op)}</button>`).join('');
      $('#lanes').querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
        b.addEventListener('pointerdown', (e) => { e.stopPropagation(); runner.setLane(Number(b.dataset.lane)); }));
    },
    onHud: hud,
    onAnswer(q, chosen, correct, st) {
      hud(st);
      run!.answered.push({ q, chosen, correct });
      // A true/false call is weaker evidence than picking from four, so Fact or Fake only
      // counts misses towards revision and stays out of the shared per-question stats.
      if (!isFof(q)) { record(profile, q.id, correct); queueAnswer(q.id, correct); }
      else if (!correct) record(profile, q.id, false);
      saveProfile(profile);
      $('#lanes').innerHTML = '';
      if (!correct && !run!.mode.freezeOnWrong) {
        // Blitz: no freeze. Flash the answer and keep moving; explanations wait for the results.
        const t = $('#toast');
        t.innerHTML = `<b>✕ −${run!.mode.timeWrong ?? 0}s</b>${esc(q.options[q.answer])}`;
        t.className = 'toast show bad';
        clearTimeout((t as any)._h);
        (t as any)._h = setTimeout(() => (t.className = 'toast'), 1500);
      } else if (correct) {
        const t = $('#toast');
        // Short on purpose: the explanation waits for the results screen so it never covers the next gates.
        const bonus = run!.mode.timeRight ? ` · +${run!.mode.timeRight}s` : '';
        const hit = run!.mode.bossHp ? (st.bossHp ? ' · Hit!' : ' · Guardian down!') : '';
        t.innerHTML = `<b>✓ Correct${st.combo > 1 ? ` · ${st.combo}× combo` : ''}${bonus}${hit}</b>`;
        t.className = 'toast show good';
        clearTimeout((t as any)._h);
        (t as any)._h = setTimeout(() => (t.className = 'toast'), 1300);
      } else {
        $('#toast').className = 'toast';
        const ins = $('#insight');
        ins.innerHTML = `
          <div class="ins-card${ur(q)}">
            <div class="ins-k">Time freeze · Insight</div>
            <div class="ins-q">${esc(q.q)}</div>
            <div class="ins-row bad">You chose: <b>${esc(q.options[chosen])}</b></div>
            <div class="ins-row good">Answer: <b>${esc(q.options[q.answer])}</b></div>
            <p class="ins-why">${esc(q.explain)}</p>
            ${q.hook ? `<p class="ins-hook">💡 ${esc(q.hook)}</p>` : ''}
            ${sourceLine(q)}
            ${statLine(q)}
            <div class="ins-foot">This one will come back in your Revision Run. ${reportBtn(q, chosen)}</div>
            <button class="primary" id="cont">${st.hearts > 0 ? 'Got it, continue' : 'See results'} <small>(Enter)</small></button>
          </div>`;
        ins.classList.remove('hidden');
        $('#cont').addEventListener('click', cont);
      }
    },
    onEnd(st, cleared) { results(st, cleared); },
  }, mode);
}

function cont() {
  const ins = document.getElementById('insight');
  if (!ins || ins.classList.contains('hidden')) return;
  ins.classList.add('hidden');
  runner.resume();
}

let lastHud = '';
function hud(st: RunStats) {
  if (!document.getElementById('count')) return;
  const key = `${st.hearts}|${st.score}|${st.combo}|${st.index}`;
  if (key !== lastHud) {
    lastHud = key;
    const m = run?.mode ?? NORMAL_MODE;
    $('#hearts').innerHTML = m.timeLimit ? '' : Array.from({ length: m.hearts }, (_, i) => `<span class="${i < st.hearts ? '' : 'lost'}">♥</span>`).join('');
    $('#count').textContent = st.total ? `${Math.min(st.index + 1, st.total)} / ${st.total}` : m.timeLimit ? '' : `#${st.index + 1}`;
    const hp = document.getElementById('bosshp');
    if (hp) { hp.style.width = `${(st.bossHp / st.bossMax) * 100}%`; hp.parentElement!.parentElement!.classList.toggle('angry', st.bossHp <= st.bossMax / 2); }
    $('#score').textContent = String(st.score);
    $('#combo').textContent = st.combo > 1 ? `${st.combo}×` : '';
  }
  if (run?.mode.timeLimit) {
    const c = $('#count');
    const secs = Math.ceil(st.timeLeft);
    if (c.textContent !== `⏱ ${secs}s`) { c.textContent = `⏱ ${secs}s`; c.classList.toggle('low', secs <= 10); }
  }
  const bar = document.getElementById('qbar');
  if (bar) bar.style.width = `${Math.max(0, Math.min(1, st.progress)) * 100}%`;
  const fm = document.getElementById('fmeter');
  if (fm) fm.style.width = `${st.focus * 100}%`;
  document.querySelector('.hud')?.classList.toggle('focusing', st.focusing);
}

function reviewHtml(list: Answered[]) {
  return list.map((a) => {
    const you = a.chosenText ?? a.q.options[a.chosen] ?? '';
    return `
          <details class="rv ${a.correct ? 'ok' : 'no'}${ur(a.q)}" ${a.correct ? '' : 'open'}>
            <summary><span>${a.correct ? '✓' : '✕'}</span>${esc(a.q.q)}</summary>
            ${a.correct || !you ? '' : `<div class="ins-row bad">You: ${esc(you)}</div>`}
            <div class="ins-row good">Answer: ${esc(a.q.options[a.q.answer])}</div>
            <p>${esc(a.q.explain)}</p>
            ${a.q.hook ? `<p class="ins-hook">💡 ${esc(a.q.hook)}</p>` : ''}
            ${sourceLine(a.q)}
            ${statLine(a.q)}
            <div class="rv-foot"><small>${esc(packOfQuestion(a.q.id)?.title ?? '')}</small>${reportBtn(a.q, a.chosen >= 0 ? a.chosen : undefined)}</div>
          </details>`;
  }).join('');
}

// ---------------- study games (2D) ----------------
function startStudy(kind: StudyKind) {
  const e = exam!;
  const s = STUDY[kind];
  const pool = packsOf(e).flatMap((p) => p.questions);
  runner.stop();
  runner.setAccent(s.color);
  stats = {};
  const ctx = {
    exam: e.id, pool, title: e.title, color: s.color,
    render(html: string) { ui.className = 'menu arcade-on'; ui.innerHTML = html; ui.scrollTop = 0; return ui; },
    quit: () => examScreen(),
    answer(q: Question, correct: boolean) { record(profile, q.id, correct); queueAnswer(q.id, correct); saveProfile(profile); },
    done: studyResults,
    esc, ur,
    pick: (n: number, keep?: (q: Question) => boolean) => pickRun(profile, keep ? pool.filter(keep) : pool, n).map(shuffleOptions),
    stats: fetchStats,
    best: (key: string) => profile.best[bestKey(key, e.id)] ?? 0,
  };
  if (kind === 'match') matchUp(ctx);
  else if (kind === 'tug') tugOfWar(ctx);
  else if (kind === 'mock') mockPaper(ctx);
  else void climbK2(ctx);
}

function studyResults(r: GameResult) {
  const s = STUDY[r.kind];
  const key = bestKey(r.best.key, exam?.id);
  const prev = profile.best[key] ?? 0;
  const newBest = r.best.value > prev;
  if (newBest) profile.best[key] = r.best.value;
  const prevRank = rankFor(profile.xp, ladderFor(exam?.id)).name;
  profile.xp += r.xp;
  saveProfile(profile);
  const newRank = rankFor(profile.xp, ladderFor(exam?.id)).name;
  void flushAnswers();
  stats = {};
  void fetchStats(r.answered.map((a) => a.q.id)).then((x) => (stats = x));
  const bestLine = newBest ? `<div class="promo">🏆 ${esc(r.best.text(r.best.value))}${r.kind === 'tug' ? '' : ' · new personal best'}</div>`
    : prev && r.best.text(prev) ? `<div class="promo dim">${esc(r.best.text(prev))}</div>` : '';
  show(`
    <main class="results" style="--c:${s.color}">
      <div class="res-card">
        <div class="res-icon">${s.icon}</div>
        <h1>${esc(r.headline)}</h1>
        <div class="res-sub">${esc(exam?.title ?? '')} · ${esc(s.title)}</div>
        ${r.hero ?? ''}
        <div class="res-stats">
          ${r.stats.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}
        </div>
        <div class="promo">+${r.xp} XP</div>
        ${bestLine}
        ${newRank !== prevRank ? `<div class="promo">Promoted to <b>${esc(newRank)}</b></div>` : ''}
        <div class="res-actions">
          <button class="primary" id="again">Play again</button>
          <button id="menu">Back</button>
        </div>
      </div>
      ${r.answered.length ? `<h2>Review</h2><div class="review">${reviewHtml(r.answered)}</div>` : ''}
    </main>`, 'menu');
  $('#again').addEventListener('click', r.again);
  $('#menu').addEventListener('click', () => (exam ? startStudy(r.kind) : home()));
  if (r.hero) playMockHero(ui);
}

function results(st: RunStats, cleared: boolean) {
  const r = run!;
  const acc = st.index ? st.correct / st.index : 0;
  const stars = !cleared ? 0 : acc >= 0.9 ? 3 : acc >= 0.7 ? 2 : 1;
  const endless = r.kind === 'blitz' || r.kind === 'survival';
  const key = bestKey(r.kind, exam?.id);
  const prevBest = profile.best[key] ?? 0;
  const newBest = r.kind !== 'normal' && st.score > prevBest;
  if (newBest) profile.best[key] = st.score;
  const headline = r.kind === 'blitz' ? `Time's up · ${st.correct} right`
    : r.kind === 'survival' ? `Survived ${st.correct} question${st.correct === 1 ? '' : 's'}`
    : r.kind === 'boss' ? (cleared ? 'Guardian defeated' : 'The Guardian won')
    : cleared ? 'Stage cleared' : 'Out of hearts';
  const xp = Math.round(st.score / 4) + (r.daily && cleared ? 150 : 0);
  const prevRank = rankFor(profile.xp, ladderFor(exam?.id)).name;
  profile.xp += xp;
  profile.bestScore = Math.max(profile.bestScore, st.score);
  if (r.daily) finishDaily(profile);
  saveProfile(profile);
  const newRank = rankFor(profile.xp, ladderFor(exam?.id)).name;
  void flushAnswers();
  show(`
    <main class="results" style="--c:${r.color}">
      <div class="res-card">
        ${endless ? '' : `<div class="stars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}">★</span>`).join('')}</div>`}
        <h1>${esc(headline)}</h1>
        <div class="res-sub">${esc(r.title)}</div>
        <div class="res-stats">
          <div><b>${st.score}</b><span>score</span></div>
          <div><b>${Math.round(acc * 100)}%</b><span>accuracy</span></div>
          <div><b>${st.bestCombo}×</b><span>best combo</span></div>
          <div><b>+${xp}</b><span>XP</span></div>
        </div>
        ${newBest ? `<div class="promo">🏆 New personal best${prevBest ? ` (was ${prevBest})` : ''}</div>` : r.kind !== 'normal' && prevBest ? `<div class="promo dim">Best: ${prevBest}</div>` : ''}
        ${apiEnabled && (r.daily || (r.kind !== 'normal' && st.score > 0)) ? '<div id="lbres"></div>' : ''}
        ${newRank !== prevRank ? `<div class="promo">Promoted to <b>${esc(newRank)}</b></div>` : ''}
        ${r.daily ? `<div class="promo">🔥 Streak: ${profile.streak} day${profile.streak === 1 ? '' : 's'}</div>` : ''}
        <div class="res-actions">
          ${r.daily ? '' : '<button class="primary" id="again">Run again</button>'}
          <button id="menu">Back</button>
        </div>
      </div>
      <h2>Review</h2>
      <div class="review">
        ${reviewHtml(r.answered)}
      </div>
    </main>`, 'menu');
  document.getElementById('again')?.addEventListener('click', r.again);
  if (apiEnabled && r.daily) resultsBoard('daily', st, r.day);
  else if (apiEnabled && r.kind !== 'normal' && st.score > 0) resultsBoard(r.kind, st);
  $('#menu').addEventListener('click', afterRun);
}

// ---------------- leaderboards ----------------
const BOARD_KINDS: BoardKind[] = ['daily', ...(Object.keys(VARIANTS) as BoardKind[])];
const DAILY_TAB = { title: 'Daily Gauntlet', icon: '📅', color: '#ff7a59' };
const boardInfo = (k: BoardKind) => (k === 'daily' ? DAILY_TAB : VARIANTS[k]);
/** The two periods each board shows. */
const periodsOf = (k: BoardKind): [Period, string][] =>
  k === 'daily' ? [['day', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week']] : [['week', 'This week'], ['all', 'All time']];
/** "#3 of 41" */
const rankText = (r: Rank, total?: number) => `#${r.rank}${total ? ` of ${total}` : ''}`;

function weekLabel(monday: string) {
  const d = new Date(`${monday}T00:00:00Z`);
  const end = new Date(d.getTime() + 6 * 86400_000);
  const f = (x: Date) => x.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return `${f(d)} – ${f(end)}`;
}

const dayLabel = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });

function leaderboard(kind: BoardKind, period: Period, back: () => void) {
  const e = exam!;
  const v = boardInfo(kind);
  if (!periodsOf(kind).some(([p]) => p === period)) period = periodsOf(kind)[0][0];
  const dailyDone = profile.lastDaily === today();
  runner.setAccent(v.color);
  show(`${header()}
    <main class="boards" style="--c:${v.color}">
      <button class="back" id="back">← Back</button>
      <h1>🏆 ${esc(e.title)} leaderboards</h1>
      <div class="tabs">${BOARD_KINDS.map((k) => `<button data-k="${k}" class="${k === kind ? 'on' : ''}" style="--c:${boardInfo(k).color}">${boardInfo(k).icon} ${boardInfo(k).title}</button>`).join('')}</div>
      <div class="seg">${periodsOf(kind).map(([p, label]) => `<button data-p="${p}" class="${p === period ? 'on' : ''}">${label}</button>`).join('')}</div>
      <div id="board"><p class="fine">Loading…</p></div>
      ${getNick() ? `<p class="fine">You play as <b>${esc(getNick())}</b>. Change it in Settings.</p>`
        : '<p class="fine">Finish a game mode run to put your own score here.</p>'}
      ${kind === 'daily' && dailyDone ? '<p class="fine">You\'ve played today\'s Gauntlet. New questions at midnight, Pakistan time.</p>'
        : `<button class="primary" id="play">Play ${v.icon} ${v.title}</button>`}
    </main>`, 'menu');
  $('#back').addEventListener('click', back);
  $('#settings').addEventListener('click', settings);
  ui.querySelectorAll<HTMLButtonElement>('[data-k]').forEach((b) => b.addEventListener('click', () => leaderboard(b.dataset.k as BoardKind, period, back)));
  ui.querySelectorAll<HTMLButtonElement>('[data-p]').forEach((b) => b.addEventListener('click', () => leaderboard(kind, b.dataset.p as Period, back)));
  document.getElementById('play')?.addEventListener('click', () => {
    const all = packsOf(e).flatMap((p) => p.questions);
    if (kind === 'daily') startRun({ title: 'Daily Gauntlet', color: DAILY_TAB.color, pool: all, fixed: pickDaily(all, today(), RUN_LEN), daily: true });
    else startRun({ title: `${e.title} · ${v.title}`, color: v.color, pool: all, kind });
  });
  void fetchBoard(e.id, kind, period).then((b) => {
    const el = document.getElementById('board');
    if (!el || !ui.querySelector('.boards')) return;
    if (!b) { el.innerHTML = '<p class="fine">Can\'t reach the leaderboard. Check your connection.</p>'; return; }
    const when = kind === 'daily'
      ? period === 'week' ? `Week of ${weekLabel(b.period)} · total of each day's score` : `${dayLabel(b.period)} · same 10 questions for everyone, first try counts`
      : period === 'week' ? `Week of ${weekLabel(b.period)} · resets Monday` : 'All time';
    const sub = `${when} · ${b.total} player${b.total === 1 ? '' : 's'}`;
    el.innerHTML = `<p class="fine">${sub}</p>${b.top.length ? `<ol class="lb">${b.top.map((r) => `
      <li class="${r.me ? 'me' : ''}${r.rank <= 3 ? ` p${r.rank}` : ''}"><span class="rk">${r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</span>
        <span class="nm" dir="auto">${esc(r.name)}</span><span class="cr">${r.correct} ✓</span><b>${r.score}</b></li>`).join('')}</ol>
      ${b.me ? `<p class="lb-me">You: ${rankText(b.me, b.total)} · ${b.me.score}</p>` : ''}`
      : `<p class="empty">No scores yet${period === 'week' ? ' this week' : period === 'day' ? ' today' : ''}.${period === 'yesterday' ? '' : ' Be the first.'}</p>`}`;
  });
}

/** The leaderboard part of the results card for game modes: rank, or an invite to join. */
function resultsBoard(kind: BoardKind, st: RunStats, day?: string) {
  const el = document.getElementById('lbres');
  if (!el || !exam) return;
  const e = exam;
  const entry = { exam: e.id, kind, score: st.score, correct: st.correct, answered: st.index, ...(day ? { day } : {}) };
  const send = async () => {
    el.innerHTML = '<p class="fine">Posting your score…</p>';
    const r = await submitScore(entry);
    if (!document.getElementById('lbres')) return;
    const line = !r ? '<p class="fine">Saved. Your score will go up when you\'re back online.</p>'
      : kind === 'daily'
        ? r.counted === false ? '<p class="fine">Only your first Gauntlet of the day counts, so this run wasn\'t added.</p>'
          : `<div class="promo">🏆 Today: <b>${r.day ? rankText(r.day) : '–'}</b> · this week: <b>${r.week ? rankText(r.week) : '–'}</b></div>`
        : r.week || r.all ? `<div class="promo">🏆 Best this week: <b>${r.week ? rankText(r.week) : '–'}</b> · all time: <b>${r.all ? rankText(r.all) : '–'}</b></div>` : '';
    el.innerHTML = `${line}<button class="lb-btn" id="lbopen">See leaderboard</button>`;
    $('#lbopen').addEventListener('click', () => leaderboard(kind, kind === 'daily' ? 'day' : 'week', () => (exam ? examScreen() : home())));
  };
  if (getNick()) { void send(); return; }
  // Asked once: after "Not now" the form stays away; joining is still possible from Settings or the leaderboards.
  if (localStorage.getItem('ilm.nickSkip')) {
    el.innerHTML = '<p class="fine">Want your scores on the leaderboard? Pick a nickname in Settings.</p>';
    return;
  }
  el.innerHTML = `<form class="join">
      <b>Put this score on the ${esc(e.title)} ${kind === 'daily' ? 'Daily Gauntlet ' : ''}leaderboard?</b>
      <span>Pick a nickname. It's shown publicly next to your scores, so don't use your full name or phone number.</span>
      <div class="row"><input name="nick" maxlength="16" placeholder="Nickname" dir="auto" autocomplete="off" />
        <button class="primary">Join</button></div>
      <div class="join-st"></div>
      <button type="button" class="link" id="nothanks">Not now</button>
    </form>`;
  const form = el.querySelector('form')!;
  $('#nothanks').addEventListener('click', () => { try { localStorage.setItem('ilm.nickSkip', '1'); } catch { /* private mode */ } el.innerHTML = ''; });
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const name = (new FormData(form).get('nick') as string).trim();
    const status = form.querySelector('.join-st')!;
    if (!nickLooksOk(name)) { status.textContent = 'Use 3–16 letters, numbers, spaces, dots or dashes.'; return; }
    status.textContent = 'Checking…';
    const r = await setNick(name);
    if (r === 'name') status.textContent = 'That nickname isn\'t allowed. Try another.';
    else if (r === 'offline') status.textContent = 'Can\'t reach the leaderboard right now. Try again later.';
    else void send();
  });
}

function settings() {
  show(`${header()}
    <main class="settings">
      <button class="back" id="back">← Back</button>
      <h1>Settings</h1>
      <section>
        <h2>Content updates</h2>
        <p>Questions live in JSON packs. Point this at a folder that has a <code>manifest.json</code> (for example a GitHub Pages or raw URL) and the game pulls new and corrected questions on every launch, with no app update needed. Leave it empty to use the built-in packs.</p>
        <input id="src" placeholder="https://example.com/ilm-content/" value="${esc(getSource())}" />
        <div class="row"><button class="primary" id="save">Save & check now</button><span id="status"></span></div>
      </section>
      <section>
        <h2>Progress</h2>
        <p>${Object.keys(profile.cards).length} questions seen · best score ${profile.bestScore}</p>
        <button class="danger" id="reset">Reset all progress</button>
      </section>
      ${apiEnabled ? `<section>
        <h2>Leaderboards</h2>
        ${getNick() ? `<p>You appear on leaderboards as <b dir="auto">${esc(getNick())}</b>.</p>
          <div class="row"><input id="nick" maxlength="16" value="${esc(getNick())}" dir="auto" autocomplete="off" /><button id="nicksave">Rename</button></div>
          <div class="row"><button class="danger" id="leave">Remove me from leaderboards</button></div>`
          : `<p>You're not on any leaderboard. Pick a nickname to put your Daily Gauntlet, Blitz, Survival, Fact or Fake and Boss Battle scores on them. It's shown publicly, so don't use your full name or phone number.</p>
          <div class="row"><input id="nick" maxlength="16" placeholder="Nickname" dir="auto" autocomplete="off" /><button class="primary" id="nicksave">Join</button></div>`}
        <span id="nickst" class="fine"></span>
      </section>` : ''}
      <section>
        <h2>About</h2>
        <p>No accounts, ads or trackers. Your progress stays on this device; only anonymous per-question totals and reports you send leave it.
          <a href="https://mateen47.github.io/ilm-safar/privacy.html" target="_blank" rel="noopener">Privacy policy</a></p>
        <p><small>Urdu font: Noto Nastaliq Urdu (SIL Open Font License). Who's Who facts from Wikipedia (CC BY-SA), linked on each question. Content ${esc(content.manifest.updated)} · v${content.manifest.version}.</small></p>
      </section>
    </main>`, 'menu');
  $('#back').addEventListener('click', () => (exam ? examScreen() : home()));
  $('#save').addEventListener('click', async () => {
    setSource($<HTMLInputElement>('#src').value);
    $('#status').textContent = 'Checking…';
    try {
      content = await loadContent();
      $('#status').textContent = `Loaded v${content.manifest.version} (${content.origin}).`;
    } catch {
      $('#status').textContent = 'Could not load content.';
    }
  });
  document.getElementById('nicksave')?.addEventListener('click', async () => {
    const name = $<HTMLInputElement>('#nick').value.trim();
    const st = $('#nickst');
    if (!nickLooksOk(name)) { st.textContent = 'Use 3–16 letters, numbers, spaces, dots or dashes.'; return; }
    const r = await setNick(name);
    if (r === 'ok') { try { localStorage.removeItem('ilm.nickSkip'); } catch { /* private mode */ } }
    st.textContent = r === 'ok' ? 'Saved. Your next scores will go on the leaderboards.' : r === 'name' ? 'That nickname isn\'t allowed. Try another.' : 'Can\'t reach the server. Try again later.';
  });
  document.getElementById('leave')?.addEventListener('click', async () => {
    if (!confirm('Delete your nickname and every score you posted? This can\'t be undone.')) return;
    if (await leaveBoards()) settings();
    else $('#nickst').textContent = 'Can\'t reach the server. Try again later.';
  });
  $('#reset').addEventListener('click', () => {
    if (!confirm('Erase XP, streak and all learning history on this device?')) return;
    localStorage.removeItem('ilm.progress.v1');
    profile = loadProfile();
    settings();
  });
}

// ---------------- input ----------------
window.addEventListener('keydown', (e) => {
  if (ui.className !== 'playing' || document.querySelector('.report-modal')) return;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') runner.nudge(-1);
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') runner.nudge(1);
  else if (e.key >= '1' && e.key <= '4') runner.setLane(Number(e.key) - 1);
  else if (e.key === ' ') { e.preventDefault(); runner.setFocus(true); }
  else if (e.key === 'Enter') cont();
});
window.addEventListener('keyup', (e) => { if (e.key === ' ') runner.setFocus(false); });

// Tap / drag on the 3D view steers to the lane under your finger.
const view = $('#view');
let dragging = false;
const steer = (e: PointerEvent) => runner.setLane(runner.laneFromScreen(e.clientX / window.innerWidth));
ui.addEventListener('pointerdown', (e) => {
  if (ui.className !== 'playing' || (e.target as HTMLElement).closest('button, .insight, .qcard')) return;
  dragging = true;
  steer(e);
});
window.addEventListener('pointermove', (e) => { if (dragging) steer(e); });
window.addEventListener('pointerup', () => (dragging = false));
view.addEventListener('contextmenu', (e) => e.preventDefault());

// Android back button: close a dialog, else press the screen's own back/quit button, else leave the app.
if (Capacitor.isNativePlatform()) {
  void NativeApp.addListener('backButton', () => {
    const modal = document.querySelector('.report-modal');
    if (modal) return modal.remove();
    const btn = document.querySelector<HTMLButtonElement>('#quit, #back, #menu');
    if (btn) return btn.click();
    void NativeApp.exitApp();
  });
}

// ---------------- boot ----------------
(async () => {
  if (noGl) {
    show(`<div class="loading">This device can't show Ilm Safar's 3D graphics.<br>
      <small>On Android, update <b>Android System WebView</b> and <b>Chrome</b> from the Play Store, then open the app again.</small></div>`, 'menu');
    return;
  }
  show('<div class="loading">Loading knowledge packs…</div>', 'menu');
  try {
    content = await loadContent();
    home();
    void flushAnswers();
    void flushScores();
  } catch (e) {
    show(`<div class="loading">Could not load content.<br><small>${esc(String(e))}</small></div>`, 'menu');
  }
})();
