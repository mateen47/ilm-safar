/**
 * Constitution of Pakistan: its history drawn as a GitHub-style commit graph (martial-law periods are side
 * branches that merge back), the 1973 Constitution as a file tree of Parts and Articles, and quizzes made from both.
 * It reuses the Atlas helpers for screens, memory, results and XP.
 */
import { shuffle, onKey } from '../games/arcade';
import { load, learn, pickKeys, frame, toast, results, setEnv, env, E, type AtlasEnv } from '../atlas/atlas';
import { pictures, figure, wireFigures, type Pic } from '../atlas/more';

type Kind = 'root' | 'enact' | 'amend' | 'abrogate' | 'restore' | 'merge' | 'event';
interface Commit {
  id: string; date: string; y: number; title: string; branch: string; kind: Kind; summary: string;
  diff: ['+' | '-' | '~', string][]; facts: string[]; who: string; tag: string;
}
interface Art { n: string; t: string; s: string }
interface Part { id: string; title: string; chapters: { title: string; arts: Art[] }[] }
interface Data { reviewed: string; commits: Commit[]; tree: Part[] }

const COLOR = '#ffb74d';
const BRANCH = '#ff6b6b';
const KIND: Record<Kind, { c: string; label: string }> = {
  root: { c: '#90a4ae', label: 'Before 1947' },
  enact: { c: '#66bb6a', label: 'Constitution or founding act' },
  amend: { c: '#4fc3f7', label: 'Amendment' },
  abrogate: { c: BRANCH, label: 'Martial law or abeyance' },
  restore: { c: '#ffca28', label: 'Restored by order' },
  merge: { c: '#ba68c8', label: 'Approved by Parliament' },
  event: { c: '#b0bec5', label: 'Event' },
};
const FILTERS: [string, string, (c: Commit) => boolean][] = [
  ['all', 'All', () => true],
  ['cons', 'Constitutions', (c) => c.kind === 'enact' || c.kind === 'root'],
  ['amend', 'Amendments', (c) => c.kind === 'amend' || c.kind === 'merge'],
  ['ml', 'Martial law', (c) => c.branch !== 'main' || c.kind === 'abrogate'],
];
/** What governed Pakistan when: used for "what was in force in 1980?" questions (boundary years are never asked). */
const ERAS: [number, number, string][] = [
  [1948, 1955, 'Government of India Act 1935 (adapted)'],
  [1957, 1957, 'Constitution of 1956'],
  [1959, 1961, 'Martial law'],
  [1963, 1968, 'Constitution of 1962'],
  [1970, 1971, 'Martial law'],
  [1974, 1976, 'Constitution of 1973'],
  [1978, 1984, 'Martial law'],
  [1986, 1998, 'Constitution of 1973'],
  [2000, 2001, 'Constitution held in abeyance (Musharraf)'],
  [2003, 2006, 'Constitution of 1973'],
  [2009, 2026, 'Constitution of 1973'],
];

let data: Data;
let pics: Record<string, Pic> = {};
const artKey = (n: string) => n.replace(/^Article\s+/i, '');
/** Every Article mentioned by a commit, with whether it was added (+). */
let touched: Map<string, { c: Commit; sign: string }[]>;

function index() {
  touched = new Map();
  const known = new Set(data.tree.flatMap((p) => p.chapters.flatMap((ch) => ch.arts.map((a) => a.n))));
  for (const c of data.commits) {
    for (const [sign, text] of c.diff) {
      for (const m of text.matchAll(/Article\s+(\d+[A-Z]*)/g)) {
        const n = m[1];
        if (!known.has(n)) continue;
        const list = touched.get(n) ?? [];
        if (!list.some((x) => x.c === c)) list.push({ c, sign });
        touched.set(n, list);
      }
    }
  }
}
const allArts = () => data.tree.flatMap((p) => p.chapters.flatMap((ch) => ch.arts.map((a) => ({ a, p, ch: ch.title }))));
const artLabel = (n: string) => (/^\d/.test(n) ? `Article ${n}` : n);
const addedIn = (n: string) => touched.get(n)?.find((x) => x.sign === '+')?.c;

// ---------------- home ----------------
export async function openConstitution(e: AtlasEnv) {
  setEnv(e);
  env.show(`<main class="atlas" style="--c:${COLOR}"><div class="loading">Loading the Constitution…</div></main>`, 'menu');
  try { [data, pics] = await Promise.all([load<Data>('constitution.json'), pictures()]); }
  catch { env.show(`<main class="atlas"><p>Couldn't load the Constitution. <button id="back">Back</button></p></main>`, 'menu'); document.getElementById('back')!.onclick = env.home; return; }
  index();
  home();
}

function home() {
  const branches = new Set(data.commits.filter((c) => c.branch !== 'main').map((c) => c.branch)).size;
  const arts = allArts().length;
  env.show(`
    <main class="atlas cn" style="--c:${COLOR}">
      <button class="back" id="back">← Home</button>
      <section class="at-hero"><h1>📜 Constitution of Pakistan</h1>
        <p class="lead">From the Government of India Act 1935 to the latest amendment, drawn like a GitHub history: every change is a commit, and martial law is a branch that merges back.</p></section>
      <div class="cn-repo">
        <div class="cn-repohead"><b>📦 pakistan / constitution</b><span class="cn-chip">⑂ main</span></div>
        <div class="cn-stats"><span><b>${data.commits.length}</b> commits</span><span><b>${branches}</b> branches</span><span><b>3</b> releases</span><span><b>${arts}</b> articles</span></div>
      </div>
      <div class="at-modes two">
        <button class="mode" id="graph"><b>🌿 History graph</b><span>Every constitution, amendment and martial law in order. Tap one to see what it added (+) and removed (−).</span></button>
        <button class="mode" id="tree"><b>📁 Browse the 1973 Constitution</b><span>Parts are folders and Articles are files, each in plain words, with the amendment that changed it.</span></button>
      </div>
      <button class="at-quizall" id="mix">❓ <b>Constitution quiz</b><span>When was the Objectives Resolution passed? Which amendment removed 58(2)(b)? What is Article 25A?</span></button>
      <div class="at-modes two">
        <button class="mode" id="order"><b>🔀 Put them in order</b><span>Tap the events from oldest to newest.</span></button>
        <button class="mode" id="artq"><b>📄 Articles quiz</b><span>Match Articles to what they say.</span></button>
      </div>
      <p class="fine">Summaries are in plain words for study, not the legal text. Reviewed ${E(data.reviewed)}. For the exact wording, see the official text of the Constitution.</p>
    </main>`, 'menu');
  document.getElementById('back')!.onclick = env.home;
  document.getElementById('graph')!.onclick = () => graph();
  document.getElementById('tree')!.onclick = () => tree();
  document.getElementById('mix')!.onclick = () => quiz('mix');
  document.getElementById('artq')!.onclick = () => quiz('art');
  document.getElementById('order')!.onclick = () => orderGame();
}

// ---------------- the history graph ----------------
const LANE = [16, 38];
function graph(openId?: string) {
  const cs = data.commits;
  let filter = 'all';
  frame('🌿 History graph', COLOR, `
    <div class="cn-filters" id="filters">${FILTERS.map(([k, t]) => `<button data-f="${k}" class="${k === 'all' ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="cn-legend">${(['enact', 'amend', 'abrogate', 'restore', 'merge'] as Kind[]).map((k) => `<span><s style="background:${KIND[k].c}"></s>${KIND[k].label}</span>`).join('')}</div>
    <div class="cn-log" id="log">
      <svg class="cn-svg" id="svg"></svg>
      ${cs.map((c, i) => {
        const prev = cs[i - 1];
        const decade = !prev || Math.floor(prev.y / 10) !== Math.floor(c.y / 10) ? `<div class="cn-dec">${Math.floor(c.y / 10) * 10}s</div>` : '';
        const forked = c.branch !== 'main' && prev?.branch !== c.branch;
        return `${decade}<div class="cn-row ${c.branch !== 'main' ? 'br' : ''}" data-i="${i}" id="r-${c.id}">
          <button class="cn-head" data-i="${i}"><i class="cn-dot" style="--k:${KIND[c.kind].c}"></i>
            <div><b>${E(c.title)}</b>
              <span>${fmtDate(c.date)}${c.who ? ` · ${E(c.who)}` : ''}</span>
              <u>${c.tag ? `<em class="cn-tag">🏷 ${E(c.tag)}</em>` : ''}${forked ? `<em class="cn-br">⑂ martial-law-${c.y}</em>` : ''}${c.kind === 'merge' ? '<em class="cn-mg">⤴ merged into main</em>' : ''}
              ${pics[`constitution/${c.id}`] ? '<em class="cn-pic">📷</em>' : ''}
              ${c.diff.length ? `<em class="cn-n"><ins>+${c.diff.filter((d) => d[0] === '+').length}</ins> <del>−${c.diff.filter((d) => d[0] === '-').length}</del></em>` : ''}</u></div></button>
          <div class="cn-body"></div>
        </div>`;
      }).join('')}
    </div>`);
  document.getElementById('quit')!.onclick = () => home();
  const log = document.getElementById('log')!;
  const svg = document.getElementById('svg') as unknown as SVGSVGElement;
  const draw = () => {
    const rows = [...log.querySelectorAll<HTMLElement>('.cn-row')];
    const pts = rows.map((r) => { const d = r.querySelector<HTMLElement>('.cn-dot')!; return d.offsetTop + r.offsetTop + d.offsetHeight / 2; });
    const lane = (c: Commit) => LANE[c.branch === 'main' ? 0 : 1];
    svg.setAttribute('height', String(log.scrollHeight));
    let out = '';
    const mains = cs.map((c, i) => [c, i] as const).filter(([c]) => c.branch === 'main');
    for (let k = 1; k < mains.length; k++) {
      const [, a] = mains[k - 1], [, b] = mains[k];
      const gap = cs.slice(a + 1, b).some((c) => c.branch !== 'main'); // a branch ran in between: main was suspended
      out += `<line x1="${LANE[0]}" y1="${pts[a]}" x2="${LANE[0]}" y2="${pts[b]}" class="${gap ? 'gap' : ''}"/>`;
    }
    for (let i = 0; i < cs.length; i++) {
      const c = cs[i];
      if (c.branch === 'main') continue;
      const prev = cs[i - 1], next = cs[i + 1];
      const y = pts[i];
      if (prev && prev.branch !== c.branch) out += curve(LANE[0], pts[i - 1], LANE[1], y, 'br'); // fork off main
      if (next && next.branch === c.branch) out += `<line x1="${LANE[1]}" y1="${y}" x2="${LANE[1]}" y2="${pts[i + 1]}" class="br"/>`;
      if (next && next.branch !== c.branch) out += curve(LANE[1], y, LANE[0], pts[i + 1], 'br'); // merge back
    }
    out += cs.map((c, i) => `<circle cx="${lane(c)}" cy="${pts[i]}" r="${c.tag ? 7 : 5.5}" style="fill:${KIND[c.kind].c}" class="${c.tag ? 'rel' : ''}"/>`).join('');
    svg.innerHTML = out;
  };
  const open = (i: number, scroll = false) => {
    const row = log.querySelector<HTMLElement>(`.cn-row[data-i="${i}"]`)!;
    const body = row.querySelector<HTMLElement>('.cn-body')!;
    const isOpen = row.classList.toggle('open');
    body.innerHTML = isOpen ? commitView(cs[i]) : '';
    body.querySelectorAll<HTMLButtonElement>('[data-art]').forEach((b) => (b.onclick = () => tree(b.dataset.art)));
    wireFigures(body);
    draw();
    if (scroll) row.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  log.querySelectorAll<HTMLButtonElement>('.cn-head').forEach((b) => (b.onclick = () => open(Number(b.dataset.i))));
  document.querySelectorAll<HTMLButtonElement>('#filters [data-f]').forEach((b) => (b.onclick = () => {
    filter = b.dataset.f!;
    document.querySelectorAll('#filters button').forEach((x) => x.classList.toggle('on', x === b));
    const f = FILTERS.find((x) => x[0] === filter)![2];
    log.querySelectorAll<HTMLElement>('.cn-row').forEach((r) => r.classList.toggle('fade', !f(cs[Number(r.dataset.i)])));
  }));
  requestAnimationFrame(draw);
  window.addEventListener('resize', draw, { once: true });
  const at = openId ? cs.findIndex((c) => c.id === openId) : -1;
  if (at >= 0) requestAnimationFrame(() => open(at, true));
}
const curve = (x1: number, y1: number, x2: number, y2: number, cls: string) => {
  const m = (y1 + y2) / 2;
  return `<path d="M${x1} ${y1} C${x1} ${m} ${x2} ${m} ${x2} ${y2}" class="${cls}"/>`;
};
function fmtDate(d: string) {
  const [y, m, day] = d.split('-').map(Number);
  return `${day} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]} ${y}`;
}
function commitView(c: Commit) {
  const arts = [...touched.entries()].filter(([, l]) => l.some((x) => x.c === c)).map(([n]) => n);
  return `
    ${figure(pics[`constitution/${c.id}`])}
    <p class="cn-sum">${E(c.summary)}</p>
    ${c.diff.length ? `<div class="cn-diff"><div class="cn-file">📄 constitution${c.y >= 1973 ? '-1973' : ''}.md</div>${c.diff.map(([s, t]) =>
      `<div class="${s === '+' ? 'add' : s === '-' ? 'rem' : 'chg'}"><b>${s === '-' ? '−' : s}</b>${E(t)}</div>`).join('')}</div>` : ''}
    ${arts.length ? `<div class="cn-arts">Open: ${arts.map((n) => `<button data-art="${E(n)}">📄 ${E(artLabel(n))}</button>`).join('')}</div>` : ''}
    <ul class="at-factlist">${c.facts.map((f) => `<li>${E(f)}</li>`).join('')}</ul>`;
}

// ---------------- the 1973 Constitution as a file tree ----------------
function tree(openArt?: string) {
  const last = data.commits.filter((c) => c.kind === 'amend').slice(-1)[0];
  frame('📁 Constitution of 1973', COLOR, `
    <div class="cn-repohead small"><b>📦 constitution-1973</b><span class="cn-chip">⑂ main</span></div>
    <div class="cn-lastc">⟲ Latest: <b>${E(last.title)}</b> · ${fmtDate(last.date)}</div>
    <input class="cn-search" id="search" type="search" placeholder="Search: 25A, education, Senate…" autocomplete="off">
    <div class="cn-tree" id="tree"></div>`);
  document.getElementById('quit')!.onclick = () => home();
  const host = document.getElementById('tree')!;
  const search = document.getElementById('search') as HTMLInputElement;
  const openParts = new Set<string>();
  const fileRow = (a: Art, crumb = '') => {
    const add = addedIn(a.n);
    return `<button class="cn-file-row" data-art="${E(a.n)}"><i>📄</i><b>${E(artLabel(a.n))}</b><span>${E(a.t)}${crumb ? ` <small>${E(crumb)}</small>` : ''}</span>${add ? `<em>+${add.y}</em>` : ''}</button>`;
  };
  const list = () => {
    const q = search.value.trim().toLowerCase();
    if (q) {
      const hits = allArts().filter(({ a }) => `${a.n} ${a.t} ${a.s}`.toLowerCase().includes(q) || `article ${a.n}`.toLowerCase() === q);
      host.innerHTML = hits.length ? hits.map(({ a, p }) => fileRow(a, p.title.split(' · ')[0])).join('') : '<p class="dim">No Article matches. Try a number like 19A or a word like "Senate".</p>';
    } else {
      host.innerHTML = data.tree.map((p) => {
        const n = p.chapters.reduce((s, ch) => s + ch.arts.length, 0);
        const on = openParts.has(p.id);
        return `<div class="cn-folder ${on ? 'open' : ''}">
          <button class="cn-dir" data-p="${p.id}"><i>${on ? '📂' : '📁'}</i><b>${E(p.title)}</b><em>${n}</em></button>
          ${on ? `<div class="cn-kids">${p.chapters.map((ch) => ch.title
            ? `<div class="cn-sub"><div class="cn-subt">📁 ${E(ch.title)}</div>${ch.arts.map((a) => fileRow(a)).join('')}</div>`
            : ch.arts.map((a) => fileRow(a)).join('')).join('')}</div>` : ''}
        </div>`;
      }).join('');
    }
    host.querySelectorAll<HTMLButtonElement>('[data-p]').forEach((b) => (b.onclick = () => {
      const id = b.dataset.p!; if (openParts.has(id)) openParts.delete(id); else openParts.add(id); list();
    }));
    host.querySelectorAll<HTMLButtonElement>('[data-art]').forEach((b) => (b.onclick = () => file(b.dataset.art!)));
  };
  const file = (n: string) => {
    const arts = allArts();
    const k = arts.findIndex((x) => x.a.n === n);
    if (k < 0) return list();
    const { a, p, ch } = arts[k];
    const hist = touched.get(n) ?? [];
    learn(`cn:seen:${n}`, true);
    host.innerHTML = `
      <div class="cn-crumb"><button id="up">constitution-1973</button> / ${E(p.title.split(' · ')[0])}${ch ? ` / ${E(ch.split(' · ')[0])}` : ''} / <b>${E(artLabel(n))}</b></div>
      <article class="cn-doc">
        <h2>${E(artLabel(n))} · ${E(a.t)}</h2>
        <p>${E(a.s)}</p>
        <div class="cn-in">In <b>${E(p.title)}</b>${ch ? `, ${E(ch)}` : ''}</div>
      </article>
      <h3 class="cn-h">⟲ History of this ${/^\d/.test(n) ? 'Article' : 'section'}</h3>
      ${hist.length ? hist.map(({ c, sign }) => `<button class="cn-hist" data-c="${c.id}"><i class="cn-dot" style="--k:${KIND[c.kind].c}"></i><b>${E(c.title)}</b><span>${sign === '+' ? 'added' : sign === '-' ? 'removed' : 'changed'} · ${c.y}</span></button>`).join('')
        : `<p class="dim">Part of the Constitution since 14 August 1973${/2A|9A|10A|19A|25A|140A|175A/.test(n) ? '' : ', as far as this guide covers'}.</p>`}
      <div class="cn-pn">${k > 0 ? `<button id="prev">← ${E(artLabel(arts[k - 1].a.n))}</button>` : '<span></span>'}${k + 1 < arts.length ? `<button id="next">${E(artLabel(arts[k + 1].a.n))} →</button>` : ''}</div>`;
    document.getElementById('up')!.onclick = () => { openParts.add(p.id); list(); };
    document.getElementById('prev')?.addEventListener('click', () => file(arts[k - 1].a.n));
    document.getElementById('next')?.addEventListener('click', () => file(arts[k + 1].a.n));
    host.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => (b.onclick = () => graph(b.dataset.c)));
    host.scrollIntoView({ block: 'start' });
  };
  search.oninput = list;
  list();
  if (openArt) file(artKey(openArt));
}

// ---------------- quizzes ----------------
interface Q { q: string; opts: string[]; ans: number; key: string; miss: string; why: string }
const take = <T>(pool: T[], n: number, not: (t: T) => boolean) => shuffle(pool.filter((t) => !not(t))).slice(0, n);
function mk(q: string, right: string, wrong: string[], key: string, miss: string, why: string): Q | null {
  const w = [...new Set(wrong.filter((x) => x !== right))].slice(0, 3);
  if (w.length < 2) return null;
  const opts = shuffle([right, ...w]);
  return { q, opts, ans: opts.indexOf(right), key, miss, why };
}

/** Words that say what a change is about, for telling two similar changes apart. */
const words = (t: string) => new Set(t.toLowerCase().replace(/[^a-z0-9() ]/g, ' ').split(/\s+/).filter((w) => w.length > 3 && !['article', 'with', 'from', 'that', 'their', 'into'].includes(w)));
const refs = (t: string): string[] => t.match(/\d+[A-Z]?(\(\d+\))?(\([a-z]\))?/g) ?? [];
/** Does commit x make a change like this one (same Article, or half the words in common)? Then it can't be a wrong answer. */
function alike(x: Commit, sign: string, line: string) {
  const r = refs(line), w = words(line);
  return x.diff.some(([s, t]) => {
    if (sign === '+' ? s === '-' : s === '+') return false;
    if (r.some((ref) => /[A-Z(]/.test(ref) && refs(t).includes(ref))) return true;
    const v = words(t);
    const common = [...w].filter((k) => v.has(k)).length;
    return common > 0 && common >= Math.min(w.size, v.size) / 2;
  });
}

function questions(kind: 'mix' | 'art'): Q[] {
  const cs = data.commits;
  const arts = allArts().filter(({ a }) => /^\d/.test(a.n)).map((x) => x.a);
  const out: Q[] = [];
  // Articles both ways
  for (const a of arts) {
    out.push(mk(`Article ${a.n} of the 1973 Constitution is about:`, a.t, take(arts, 3, (b) => b === a).map((b) => b.t), `cn:a:${a.n}`, `Article ${a.n}: ${a.t}`, a.s)!);
    out.push(mk(`Which Article: “${a.t}”?`, `Article ${a.n}`, take(arts, 3, (b) => b === a || b.n.replace(/\D/g, '') === a.n.replace(/\D/g, '')).map((b) => `Article ${b.n}`), `cn:an:${a.n}`, `Article ${a.n}: ${a.t}`, a.s)!);
  }
  if (kind === 'art') return out.filter(Boolean);
  const out2: Q[] = [];
  for (const c of cs) {
    // the year, unless the title gives it away
    if (!/\d{4}/.test(c.title)) {
      const near = shuffle([...new Set(cs.map((x) => x.y).filter((y) => y !== c.y && Math.abs(y - c.y) <= 15))]);
      const q = mk(`In which year: ${c.title}?`, String(c.y), near.map(String), `cn:y:${c.id}`, `${c.title}: ${c.y}`, `${fmtDate(c.date)}. ${c.summary}`);
      if (q) out2.push(q);
    }
    // which change brought this in?
    const own = [...words(c.title)].filter((w) => w !== 'constitution' && !/^\d+$/.test(w));
    const givesAway = (t: string) => own.some((w) => words(t).has(w)); // "Interim Constitution" for the Interim Constitution
    const adds = c.diff.filter((d) => d[0] === '+' && !/Martial law/.test(d[1]) && !givesAway(d[1]));
    if (adds.length) {
      const [, line] = adds[Math.floor(Math.random() * adds.length)];
      const unique = cs.filter((x) => x.diff.some((d) => d[1] === line)).length === 1;
      if (unique) {
        const others = take(cs, 3, (x) => x === c || x.kind === 'root' || alike(x, '+', line)).map((x) => x.title);
        const q = mk(`Which brought in: “${line}”?`, c.title, others, `cn:d:${c.id}`, `${c.title}: ${line}`, c.summary);
        if (q) out2.push(q);
      }
    }
    const rems = c.diff.filter((d) => d[0] === '-' && /Article|Concurrent|NWFP|FATA|One Unit|parity|58/.test(d[1]) && !givesAway(d[1]));
    for (const [, line] of rems) {
      const others = take(cs, 3, (x) => x === c || x.kind === 'root' || alike(x, '-', line)).map((x) => x.title);
      const q = mk(`Which removed: “${line}”?`, c.title, others, `cn:r:${c.id}`, `${c.title} removed ${line}`, c.summary);
      if (q) out2.push(q);
    }
  }
  // what was in force in a given year
  const labels = [...new Set(ERAS.map((e) => e[2]))];
  for (const [a, b, what] of ERAS) {
    const y = a + Math.floor(Math.random() * (b - a + 1));
    const q = mk(`In ${y}, Pakistan was governed under:`, what, take(labels, 3, (l) => l === what || (what.includes('abeyance') && l === 'Martial law') || (what === 'Martial law' && l.includes('abeyance'))),
      `cn:e:${a}`, `${y}: ${what}`, `From ${a} to ${b}, Pakistan was under: ${what}.`);
    if (q) out2.push(q);
  }
  // mostly history, some Articles
  return [...out2, ...shuffle(out.filter(Boolean)).slice(0, 12)];
}

function quiz(kind: 'mix' | 'art') {
  const pool = questions(kind);
  const qs = pickKeys(pool, (q) => q.key, 10);
  const title = kind === 'art' ? '📄 Articles quiz' : '❓ Constitution quiz';
  frame(title, COLOR, `
    <div class="at-bar"><span id="at-n"></span><span></span><b id="at-score">0</b></div>
    <div class="at-toast cn-toast" id="at-toast"></div>
    <div class="at-q cn-q" id="q"></div>
    <div class="at-opts cn-opts" id="opts"></div>
    <div class="at-names" id="names"></div>`);
  document.getElementById('quit')!.onclick = () => home();
  const $q = document.getElementById('q')!, $o = document.getElementById('opts')!, $n = document.getElementById('names')!;
  let i = 0, right = 0, busy = false;
  const missed: string[] = [];
  const show = () => {
    if (i >= qs.length) return finish();
    busy = false;
    const q = qs[i];
    document.getElementById('at-n')!.textContent = `${i + 1} / ${qs.length}`;
    $q.innerHTML = `<span>${E(q.q)}</span>`;
    $o.innerHTML = q.opts.map((t, k) => `<button data-k="${k}"><b>${'ABCD'[k]}</b>${E(t)}</button>`).join('');
    $n.innerHTML = '';
    $o.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => answer(Number(b.dataset.k))));
    onKey((e) => { const k = '1234'.indexOf(e.key); if (k >= 0) $o.querySelectorAll<HTMLButtonElement>('button')[k]?.click(); });
  };
  const answer = (k: number) => {
    if (busy) return; busy = true;
    const q = qs[i], ok = k === q.ans;
    if (ok) right++; else missed.push(q.miss);
    learn(q.key, ok);
    const btns = $o.querySelectorAll<HTMLButtonElement>('button');
    btns[k].classList.add(ok ? 'good' : 'bad'); btns[q.ans].classList.add('good');
    document.getElementById('at-score')!.textContent = String(right * 100);
    toast(ok ? '✓ Right' : '✕ Not quite', ok ? 'good' : 'bad');
    $n.innerHTML = `<p class="cn-why">${E(q.why)}</p><button class="primary at-next" id="next">${i + 1 >= qs.length ? 'See results' : 'Next →'}</button>`;
    document.getElementById('next')!.onclick = () => { i++; show(); };
    onKey((e) => { if (e.key === 'Enter') document.getElementById('next')?.click(); });
  };
  const finish = () => results({
    section: ['📜', 'Constitution'],
    title: title.replace(/^\S+\s/, ''), color: COLOR, headline: right === qs.length ? 'Perfect round!' : `${right} of ${qs.length} right`,
    stats: [[`${right}/${qs.length}`, 'Right'], [String(right * 100), 'Score'], [String(qs.length - right), 'To practise']],
    xp: right * 12, missed: [...new Set(missed)], again: () => quiz(kind), back: () => home(),
  });
  show();
}

/** Tap the events from oldest to newest: three rounds of five. */
function orderGame() {
  const ROUNDS = 3, N = 5;
  let round = 0, mistakes = 0, perfect = 0;
  const missed: string[] = [];
  frame('🔀 Put them in order', COLOR, `
    <div class="at-bar"><span id="at-n"></span><span>Oldest first</span><b id="at-score">0</b></div>
    <div class="at-toast cn-toast" id="at-toast"></div>
    <div class="cn-order" id="ord"></div>
    <div class="at-names" id="names"></div>`);
  document.getElementById('quit')!.onclick = () => home();
  const host = document.getElementById('ord')!, $n = document.getElementById('names')!;
  const next = () => {
    if (round >= ROUNDS) return finish();
    $n.innerHTML = '';
    document.getElementById('at-n')!.textContent = `Round ${round + 1} / ${ROUNDS}`;
    // distinct years so the order is never a tie
    const pick: Commit[] = [];
    for (const c of shuffle(data.commits.filter((c) => c.kind !== 'root'))) if (pick.length < N && !pick.some((p) => p.y === c.y)) pick.push(c);
    const order = [...pick].sort((a, b) => a.date.localeCompare(b.date));
    let at = 0, slips = 0;
    host.innerHTML = shuffle(pick).map((c) => `<button data-id="${c.id}"><i></i><b>${E(c.title)}</b><span></span></button>`).join('');
    host.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => {
      if (b.classList.contains('done') || at >= N) return;
      const c = pick.find((x) => x.id === b.dataset.id)!;
      if (c === order[at]) {
        at++;
        b.classList.add('done');
        b.querySelector('i')!.textContent = String(at);
        b.querySelector('span')!.textContent = fmtDate(c.date);
        learn(`cn:o:${c.id}`, true);
        if (at === N) {
          if (!slips) perfect++;
          document.getElementById('at-score')!.textContent = String((round + 1) * 100 - mistakes * 20);
          toast(slips ? `✓ Done, ${slips} slip${slips > 1 ? 's' : ''}` : '✓ Perfect order', 'good');
          $n.innerHTML = `<button class="primary at-next" id="next">${round + 1 >= ROUNDS ? 'See results' : 'Next round →'}</button>`;
          document.getElementById('next')!.onclick = () => { round++; next(); };
        }
      } else {
        slips++; mistakes++;
        learn(`cn:o:${c.id}`, false);
        missed.push(`${c.title} (${c.y})`);
        b.classList.add('bad'); window.setTimeout(() => b.classList.remove('bad'), 500);
        toast(`✕ Something came before ${c.y >= 1900 ? 'this' : 'it'}`, 'bad');
      }
    }));
  };
  const finish = () => results({
    section: ['📜', 'Constitution'],
    title: 'Put them in order', color: COLOR, headline: perfect === ROUNDS ? 'Perfect history!' : `${perfect} of ${ROUNDS} rounds without a slip`,
    stats: [[`${perfect}/${ROUNDS}`, 'Perfect rounds'], [String(mistakes), 'Slips'], [String(ROUNDS * N), 'Events']],
    xp: Math.max(5, ROUNDS * N * 3 - mistakes * 3), missed: [...new Set(missed)], again: () => orderGame(), back: () => home(),
  });
  next();
}
