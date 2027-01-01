/**
 * More Atlas sections: rivers, mountain passes, flags, organisation timelines, and history and wars.
 * They share the Atlas helpers (maps, memory, results) from ./atlas.
 */
import type { MapView } from './map';
import { later, shuffle, onKey } from '../games/arcade';
import {
  load, learn, pickKeys, frame, toast, results, worldMap, pakMap, openAtlas, blocScreen, env, E, COLOR, MAPS, cityRank,
  type World, type Pak, type Bloc, type River, type Pass, type Country,
} from './atlas';

const base = import.meta.env.BASE_URL;
/** Escape, and keep the ﷺ ligature the size of the text around it (some fonts draw it very tall). */
const EI = (t: string) => E(t).replace(/ﷺ/g, '<span class="saw">ﷺ</span>');
export const flagImg = (id: string, cls = 'at-flag') => `<img class="${cls}" src="${base}atlas/flags/${id}.svg" alt="" loading="lazy" draggable="false">`;
const pick = <T>(a: T[]) => a[Math.floor(Math.random() * a.length)];
/** Shuffled options with the right one somewhere among them. */
function options<T>(right: T, wrong: T[], n = 4) {
  const opts = shuffle([right, ...shuffle(wrong.filter((w) => w !== right)).slice(0, n - 1)]);
  return { opts, ans: opts.indexOf(right) };
}

// ---------------- pictures: a captioned photo beside the map ----------------
export interface Pic { src: string; caption: string; credit: string; license: string; page: string; ratio?: number }
let picsP: Promise<Record<string, Pic>> | null = null;
/** images.json: "history/war-1965" → picture. Missing file or entry just means no picture. */
export const pictures = () => (picsP ??= load<Record<string, Pic>>('images.json').catch(() => ({} as Record<string, Pic>)));
export function figure(p: Pic | undefined) {
  if (!p) return '';
  return `<figure class="at-fig${(p.ratio ?? 1.5) < 1.25 ? ' tall' : ''}"><button class="at-figimg" aria-label="Enlarge picture"><img src="${base}atlas/${p.src}" alt="${E(p.caption)}" loading="lazy" draggable="false"><i>⤢</i></button>
    <figcaption><span>${EI(p.caption)}</span><small class="at-credit">${E(p.credit || 'Unknown author')} · ${E(p.license)} · <a href="${E(p.page)}" target="_blank" rel="noopener">Wikimedia Commons</a></small></figcaption></figure>`;
}
/** Tap a picture to see it full screen with its caption; tap again to close. */
export function wireFigures(root: ParentNode = document) {
  root.querySelectorAll<HTMLButtonElement>('.at-figimg').forEach((b) => (b.onclick = () => {
    const fig = b.closest('figure')!;
    const z = document.createElement('div');
    z.className = 'at-zoom';
    z.innerHTML = `<img src="${b.querySelector('img')!.src}" alt=""><p>${fig.querySelector('figcaption span')!.innerHTML}</p><button class="icon" aria-label="Close">✕</button>`;
    z.onclick = () => z.remove();
    document.body.appendChild(z);
  }));
}

// ---------------- a multiple-choice round with a map ----------------
interface MQ {
  q: string;
  /** Optional HTML shown above the question (the flag to name). */
  qHtml?: string;
  opts: string[];
  /** Optional HTML for each option (flags); otherwise the text is shown. */
  optHtml?: string[];
  ans: number;
  key: string;
  /** Name to list under "To practise" if missed. */
  miss: string;
  setup?: (m: MapView) => void;
  /** Called after the answer; returns HTML to show under the options. */
  after?: (m: MapView, ok: boolean) => string;
}
async function mcq(o: { title: string; color: string; make: (host: HTMLElement) => Promise<MapView>; qs: MQ[]; again: () => void; back: () => void }) {
  frame(o.title, o.color, `
    <div class="at-bar"><span id="at-n"></span><span></span><b id="at-score">0</b></div>
    <div class="at-mapbox" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    <div class="at-q" id="q"></div>
    <div class="at-opts" id="opts"></div>
    <div class="at-names" id="names"></div>`);
  document.getElementById('quit')!.onclick = o.back;
  const m = await o.make(document.getElementById('mapbox')!);
  const home = m.homeBox;
  const $q = document.getElementById('q')!, $o = document.getElementById('opts')!, $names = document.getElementById('names')!;
  let i = 0, right = 0, busy = false;
  const missed: string[] = [];
  const show = () => {
    if (i >= o.qs.length) return finish();
    busy = false;
    const q = o.qs[i];
    m.clearMarks('sel', 'ok', 'miss', 'bad', 'pick', 'bloc', 'paint'); m.clearLineMarks('sel', 'ok', 'miss', 'bad'); m.clearLabels(); m.clearPins();
    m.reset(home);
    $names.innerHTML = '';
    q.setup?.(m);
    document.getElementById('at-n')!.textContent = `${i + 1} / ${o.qs.length}`;
    $q.innerHTML = `${q.qHtml ?? ''}<span>${EI(q.q)}</span>`;
    $o.className = `at-opts${q.optHtml ? ' flags' : ''}${q.opts.length < 4 ? ' few' : ''}`;
    $o.innerHTML = q.opts.map((t, k) => `<button data-k="${k}" aria-label="${EI(t)}"><b>${'ABCD'[k]}</b>${q.optHtml ? q.optHtml[k] : EI(t)}</button>`).join('');
    $o.querySelectorAll<HTMLButtonElement>('button').forEach((b) => (b.onclick = () => answer(Number(b.dataset.k))));
    onKey((e) => { const k = '1234'.indexOf(e.key); if (k >= 0) $o.querySelectorAll<HTMLButtonElement>('button')[k]?.click(); });
  };
  const answer = (k: number) => {
    if (busy) return; busy = true;
    const q = o.qs[i];
    const ok = k === q.ans;
    if (ok) right++; else missed.push(q.miss);
    learn(q.key, ok);
    const btns = $o.querySelectorAll<HTMLButtonElement>('button');
    btns[k].classList.add(ok ? 'good' : 'bad');
    btns[q.ans].classList.add('good');
    if (q.optHtml) btns.forEach((b, j) => b.insertAdjacentHTML('beforeend', `<i>${EI(q.opts[j])}</i>`)); // name each flag once answered
    document.getElementById('at-score')!.textContent = String(right * 100);
    toast(ok ? '✓ Right' : `✕ It's ${q.opts[q.ans]}`, ok ? 'good' : 'bad');
    $names.innerHTML = (q.after?.(m, ok) ?? '') + `<button class="primary at-next" id="next">${i + 1 >= o.qs.length ? 'See results' : 'Next →'}</button>`;
    document.getElementById('next')!.onclick = () => { i++; show(); };
    onKey((e) => { if (e.key === 'Enter') document.getElementById('next')?.click(); });
  };
  const finish = () => results({
    title: o.title.replace(/^\S+\s/, ''), color: o.color, headline: right === o.qs.length ? 'Perfect round!' : `${right} of ${o.qs.length} right`,
    stats: [[`${right}/${o.qs.length}`, 'Right'], [String(right * 100), 'Score'], [String(o.qs.length - right), 'To practise']],
    xp: right * 12, missed: [...new Set(missed)], again: o.again, back: o.back,
  });
  show();
}

// ---------------- rivers and passes: one engine for both ----------------
interface Feature { id: string; n: string; fact: string; sub?: string }
interface Kit {
  title: string; icon: string; noun: string; prefix: string; items: Feature[];
  make: (host: HTMLElement, labelled: boolean) => Promise<MapView>;
  at: (m: MapView, screen: [number, number]) => string | null;
  mark: (m: MapView, id: string, cls: string, on?: boolean) => void;
  label: (m: MapView, id: string, cls: string) => void;
  focus?: (m: MapView, id: string) => void;
  back: () => void;
}

function featureHome(k: Kit) {
  frame(`${k.icon} ${k.title}`, COLOR, `
    <div class="at-mapbox tall" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    <div class="at-info" id="info"><p class="dim">Tap a ${k.noun} on the map, or pick one below.</p></div>
    <div class="at-chips" id="list">${[...k.items].sort((a, b) => a.n.localeCompare(b.n)).map((f) => `<button data-f="${EI(f.id)}">${EI(f.n)}</button>`).join('')}</div>
    <div class="at-modes two">
      <button class="mode" id="find"><b>🎯 Find it</b><span>Tap the ${k.noun} named</span></button>
      <button class="mode" id="name"><b>❓ Name it</b><span>Which ${k.noun} is lit up?</span></button>
    </div>`);
  document.getElementById('quit')!.onclick = k.back;
  const info = document.getElementById('info')!;
  void k.make(document.getElementById('mapbox')!, true).then((m) => {
    const select = (id: string, zoom: boolean) => {
      const f = k.items.find((x) => x.id === id); if (!f) return;
      for (const x of k.items) k.mark(m, x.id, 'sel', false);
      k.mark(m, id, 'sel'); m.clearLabels(); k.label(m, id, 'top');
      if (zoom) k.focus?.(m, id);
      info.innerHTML = `<h3>${EI(f.n)}</h3>${f.sub ? `<p><b>${EI(f.sub)}</b></p>` : ''}<p>${EI(f.fact)}</p>`;
      document.querySelectorAll('#list .lit').forEach((x) => x.classList.remove('lit'));
      document.querySelector(`#list [data-f="${CSS.escape(id)}"]`)?.classList.add('lit');
      learn(`${k.prefix}:${id}`, true);
    };
    m.onTap = (_id, _pt, scr) => { const id = k.at(m, scr); if (id) select(id, false); };
    document.querySelectorAll<HTMLButtonElement>('#list [data-f]').forEach((b) => (b.onclick = () => select(b.dataset.f!, true)));
  });
  document.getElementById('find')!.onclick = () => featureFind(k);
  document.getElementById('name')!.onclick = () => featureName(k);
}

async function featureFind(k: Kit) {
  frame(`🎯 Find it · ${k.title}`, COLOR, `
    <div class="at-bar"><span id="at-n"></span><span></span><b id="at-score">0</b></div>
    <div class="at-mapbox tall" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    <div class="at-tray" id="tray"></div>`);
  document.getElementById('quit')!.onclick = () => featureHome(k);
  const m = await k.make(document.getElementById('mapbox')!, false);
  const round = pickKeys(k.items, (f) => `${k.prefix}:${f.id}`, Math.min(8, k.items.length));
  const tray = document.getElementById('tray')!;
  let i = 0, score = 0, first = 0, tries = 0, busy = false;
  const missed: string[] = [];
  const next = () => {
    if (i >= round.length) return finish();
    tries = 0; busy = false;
    document.getElementById('at-n')!.textContent = `${i + 1} / ${round.length}`;
    const f = round[i];
    // passes are sometimes asked by what they link, which is how exams ask
    const byLinks = f.sub && Math.random() < 0.5;
    tray.innerHTML = `<div class="at-ask"><small>${byLinks ? `Tap the ${k.noun} that links` : `Tap the ${k.noun}`}</small><b>${EI(byLinks ? f.sub! : f.n)}</b></div>`;
  };
  m.onTap = (_id, _pt, scr) => {
    if (busy || i >= round.length) return;
    const id = k.at(m, scr);
    if (!id) { toast(`Tap on a ${k.noun}`); return; }
    const f = round[i];
    if (id === f.id) {
      busy = true;
      const pts = tries === 0 ? 100 : 50;
      score += pts; if (tries === 0) first++;
      learn(`${k.prefix}:${f.id}`, tries === 0);
      k.mark(m, id, 'ok'); k.label(m, id, 'ok');
      toast(`✓ ${f.n} · +${pts}`, 'good');
      document.getElementById('at-score')!.textContent = String(score);
      i++; later(next, 900);
      return;
    }
    tries++;
    k.mark(m, id, 'bad'); later(() => k.mark(m, id, 'bad', false), 800);
    toast(`✕ That's the ${k.items.find((x) => x.id === id)?.n ?? id}`, 'bad');
    if (tries >= 2) {
      busy = true;
      learn(`${k.prefix}:${f.id}`, false); missed.push(f.n);
      k.mark(m, f.id, 'miss'); k.label(m, f.id, 'miss');
      i++; later(next, 1600);
    }
  };
  const finish = () => results({
    title: `Find it · ${k.title}`, color: COLOR, headline: first === round.length ? 'Perfect round!' : `${first} of ${round.length} first time`,
    stats: [[String(score), 'Score'], [`${first}/${round.length}`, 'First try'], [String(missed.length), 'To practise']],
    xp: Math.round(score / 10), missed, again: () => featureFind(k), back: () => featureHome(k),
  });
  next();
}

function featureName(k: Kit) {
  const round = pickKeys(k.items, (f) => `${k.prefix}:${f.id}`, Math.min(8, k.items.length));
  const names = k.items.map((f) => f.n);
  void mcq({
    title: `❓ Name it · ${k.title}`, color: COLOR, make: (h) => k.make(h, false),
    qs: round.map((f) => {
      const { opts, ans } = options(f.n, names);
      return {
        q: `Which ${k.noun} is lit up?`, opts, ans, key: `${k.prefix}:${f.id}`, miss: f.n,
        setup: (m) => { k.mark(m, f.id, 'sel'); k.focus?.(m, f.id); },
        after: (m, ok) => { k.mark(m, f.id, 'sel', false); k.mark(m, f.id, ok ? 'ok' : 'miss'); k.label(m, f.id, ok ? 'ok' : 'miss'); return `<p class="at-fact"><b>${EI(f.n)}</b>${f.sub ? ` · ${EI(f.sub)}` : ''}. ${EI(f.fact)}</p>`; },
      };
    }),
    again: () => featureName(k), back: () => featureHome(k),
  });
}

/** Big cities shown on the Pakistan river and pass maps, so learners can tell where they are. */
const LANDMARKS = ['Karachi', 'Lahore', 'Islamabad', 'Peshawar', 'Quetta', 'Gilgit', 'Multan', 'Hyderabad', 'Sukkur', 'Muzaffarabad', 'Skardu', 'Chitral', 'Dera Ismail Khan'];
function landmarks(m: MapView, p: Pak) {
  for (const c of p.cities) if (LANDMARKS.includes(c.n)) m.pin({ id: `c:${c.n}`, xy: c.xy, label: c.n }, `city r${Math.min(2, cityRank(c.n))} ctx`);
}

export async function riversScreen(kind: 'pk' | 'world') {
  const pk = kind === 'pk';
  const rivers: River[] = pk ? (await load<Pak>('pakistan.json')).rivers ?? [] : (await load<World>('world.json')).rivers ?? [];
  const kit: Kit = {
    title: pk ? 'Rivers of Pakistan' : 'World rivers', icon: pk ? '🌊' : '🏞️', noun: 'river', prefix: pk ? 'rv' : 'rvw',
    items: rivers.map((r) => ({ id: r.id, n: r.n, fact: r.fact })),
    make: async (host) => {
      if (pk) { const { m, p } = await pakMap(host); m.setLines(rivers); landmarks(m, p); return m; }
      const { m } = await worldMap(host, undefined, new Set()); m.setLines(rivers); return m;
    },
    at: (m, [x, y]) => m.lineAt(x, y),
    mark: (m, id, cls, on = true) => m.lineMark(id, cls, on),
    label: (m, id, cls) => { const at = m.lineMid(id); if (at) m.label(`rv:${id}`, rivers.find((r) => r.id === id)?.n ?? id, at, cls, 1e9); },
    focus: pk ? undefined : (m, id) => m.fitLine(id),
    back: () => openAtlas(env),
  };
  featureHome(kit);
}

export async function passesScreen() {
  const p = await load<Pak>('pakistan.json');
  const passes: Pass[] = p.passes ?? [];
  const kit: Kit = {
    title: 'Mountain passes', icon: '⛰️', noun: 'pass', prefix: 'ps',
    items: passes.map((x) => ({ id: x.n, n: x.n, fact: x.fact, sub: x.links })),
    make: async (host, labelled) => {
      const { m } = await pakMap(host);
      landmarks(m, p);
      for (const x of passes) m.pin({ id: x.n, xy: x.xy, label: labelled ? x.n.replace(/ Pass$/, '') : undefined }, 'pass tap');
      return m;
    },
    at: (m, [x, y]) => m.pinAt(x, y),
    mark: (m, id, cls, on = true) => m.pinMark(id, cls, on),
    label: (m, id) => m.pinText(id, id),
    focus: (m, id) => { const x = passes.find((q) => q.n === id); if (x) m.reset([x.xy[0] - 130, x.xy[1] - 110, 260, 220]); },
    back: () => openAtlas(env),
  };
  featureHome(kit);
}

// ---------------- flags ----------------
const FLAG_SETS = ['world', 'asia', 'middle-east', 'south-asia', 'africa', 'europe', 'americas', 'oceania'];
export async function flagsScreen(setId = 'world') {
  const w = await load<World>('world.json');
  const def = MAPS.find((m) => m.id === setId)!;
  const set = w.countries.filter((c) => !c.x && def.set!(c)).sort((a, b) => a.n.localeCompare(b.n));
  frame('🏳️ Flags', COLOR, `
    <div class="at-tabs" id="sets">${FLAG_SETS.map((id) => { const d = MAPS.find((m) => m.id === id)!; return `<button data-s="${id}" class="${id === setId ? 'on' : ''}">${id === 'world' ? 'All' : EI(d.title)}</button>`; }).join('')}</div>
    <div class="at-modes two">
      <button class="mode" id="nameit"><b>❓ Name the flag</b><span>See a flag, pick the country</span></button>
      <button class="mode" id="findit"><b>🔎 Find the flag</b><span>See the country, pick its flag</span></button>
    </div>
    <div class="at-mapbox short" id="mapbox"></div>
    <div class="at-info" id="info"><p class="dim">Tap a flag to see where the country is.</p></div>
    <div class="at-flaggrid" id="grid">${set.map((c) => `<button data-c="${c.id}">${flagImg(c.id)}<span>${EI(c.n)}</span></button>`).join('')}</div>`);
  document.getElementById('quit')!.onclick = () => openAtlas(env);
  document.querySelectorAll<HTMLButtonElement>('#sets [data-s]').forEach((b) => (b.onclick = () => flagsScreen(b.dataset.s)));
  document.getElementById('nameit')!.onclick = () => flagQuiz(setId, 'name');
  document.getElementById('findit')!.onclick = () => flagQuiz(setId, 'find');
  const fitIds = setId === 'world' ? undefined : set.filter((c) => c.id !== 'RUS' || setId !== 'europe').map((c) => c.id);
  const { m } = await worldMap(document.getElementById('mapbox')!, fitIds, new Set(set.map((c) => c.id)));
  const home = m.homeBox;
  const info = document.getElementById('info')!;
  const select = (id: string, fromMap: boolean) => {
    const c = w.countries.find((x) => x.id === id); if (!c || c.x) return;
    m.clearMarks('sel'); m.mark(id, 'sel'); m.clearLabels(); m.labelPlace(id, 'top', undefined, 1e9);
    if (!fromMap) { m.reset(home); m.fit([id], 1.2, 120); }
    info.innerHTML = `<h3>${flagImg(id, 'at-flag-s')}${EI(c.n)}</h3><p>${c.cap ? `Capital: <b>${EI(c.cap)}</b> · ` : ''}${EI(c.sub)}</p>`;
    learn(`fl:${id}`, true);
  };
  m.onTap = (id) => { if (id) select(id, true); };
  document.querySelectorAll<HTMLButtonElement>('#grid [data-c]').forEach((b) => (b.onclick = () => { select(b.dataset.c!, false); document.getElementById('mapbox')!.scrollIntoView({ behavior: 'smooth', block: 'center' }); }));
}

async function flagQuiz(setId: string, mode: 'name' | 'find') {
  const w = await load<World>('world.json');
  const def = MAPS.find((m) => m.id === setId)!;
  const set = w.countries.filter((c) => !c.x && def.set!(c));
  const round = pickKeys(set, (c) => `fl:${c.id}`, Math.min(10, set.length));
  // wrong answers from the same region look alike, which is the point
  const near = (c: Country) => { const s = set.filter((x) => x.sub === c.sub && x !== c); return s.length >= 3 ? s : set.filter((x) => x.cont === c.cont && x !== c).length >= 3 ? set.filter((x) => x.cont === c.cont) : set; };
  void mcq({
    title: `${mode === 'name' ? '❓ Name the flag' : '🔎 Find the flag'} · ${setId === 'world' ? 'All' : def.title}`, color: COLOR,
    make: async (h) => (await worldMap(h, setId === 'world' ? undefined : set.filter((c) => !(setId === 'europe' && c.id === 'RUS')).map((c) => c.id), new Set(set.map((c) => c.id)))).m,
    qs: round.map((c) => {
      const { opts, ans } = options(c, near(c));
      const after = (m: MapView, ok: boolean) => { m.mark(c.id, ok ? 'ok' : 'miss'); m.labelPlace(c.id, ok ? 'ok' : 'miss', undefined, 1e9); m.fit([c.id], 1.2, 120); return `<p class="at-fact">${flagImg(c.id, 'at-flag-s')}<b>${EI(c.n)}</b>${c.cap ? ` · capital ${EI(c.cap)}` : ''}</p>`; };
      return mode === 'name'
        ? { q: 'Which country has this flag?', qHtml: flagImg(c.id, 'at-bigflag'), opts: opts.map((x) => x.n), ans, key: `fl:${c.id}`, miss: c.n, after }
        : { q: `Which is the flag of ${c.n}?`, opts: opts.map((x) => x.n), optHtml: opts.map((x) => flagImg(x.id)), ans, key: `fl:${c.id}`, miss: c.n,
            setup: (m: MapView) => { m.mark(c.id, 'sel'); m.labelPlace(c.id, 'top', undefined, 1e9); m.fit([c.id], 1.2, 120); }, after };
    }),
    again: () => flagQuiz(setId, mode), back: () => flagsScreen(setId),
  });
}
// ---------------- organisation timelines ----------------
export async function orgHistory(b: Bloc) {
  const steps = b.timeline ?? [];
  const w = await load<World>('world.json');
  const name = (id: string) => w.countries.find((c) => c.id === id)?.n ?? id;
  const ever = [...new Set(steps.flatMap((s) => [...s.add, ...s.left]))];
  frame(`📜 ${EI(b.name)} history`, b.color, `
    <div class="at-year"><b id="yr"></b><span id="cnt"></span></div>
    <div class="at-mapbox" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    <input class="at-slide" type="range" id="slide" min="0" max="${steps.length - 1}" value="0" aria-label="Year">
    <div class="at-step"><button id="prev" aria-label="Earlier">◀</button><button class="primary" id="play">▶ Play</button><button id="fwd" aria-label="Later">▶</button></div>
    <div class="at-info" id="info"></div>
    <div class="at-modes two">
      <button class="mode" id="quiz"><b>❓ Who joined when?</b><span>Years and members</span></button>
      <button class="mode" id="today"><b>🗺️ ${EI(b.name)} today</b><span>Members, facts and games</span></button>
    </div>`);
  document.getElementById('quit')!.onclick = () => openAtlas(env);
  document.getElementById('today')!.onclick = () => blocScreen(b);
  document.getElementById('quiz')!.onclick = () => orgQuiz(b);
  const { m } = await worldMap(document.getElementById('mapbox')!, ever, new Set());
  m.root.style.setProperty('--bc', b.color);
  const slide = document.getElementById('slide') as HTMLInputElement;
  const info = document.getElementById('info')!;
  let k = 0, timer = 0;
  const draw = () => {
    const now = new Set<string>();
    for (let j = 0; j <= k; j++) { for (const id of steps[j].add) now.add(id); for (const id of steps[j].left) now.delete(id); }
    const s = steps[k];
    m.clearMarks('bloc', 'new', 'gone'); m.clearLabels();
    for (const id of now) { m.mark(id, 'bloc'); m.labelPlace(id, 'small'); }
    for (const id of s.add) { m.mark(id, 'new'); m.labelPlace(id, 'top', undefined, 1e9); }
    for (const id of s.left) { m.mark(id, 'gone'); m.labelPlace(id, 'miss', `${name(id)} left`, 1e9); }
    document.getElementById('yr')!.textContent = String(s.y);
    document.getElementById('cnt')!.textContent = `${now.size} member${now.size === 1 ? '' : 's'}`;
    slide.value = String(k);
    info.innerHTML = `${s.note ? `<p>${EI(s.note)}</p>` : ''}
      ${s.add.length ? `<p><b>${k === 0 ? 'Founders' : 'Joined'}:</b> ${s.add.map(name).map(E).join(', ')}</p>` : ''}
      ${s.left.length ? `<p class="bad"><b>Left:</b> ${s.left.map(name).map(E).join(', ')}</p>` : ''}`;
  };
  const go = (to: number) => { k = Math.max(0, Math.min(steps.length - 1, to)); draw(); };
  const stop = () => { clearInterval(timer); timer = 0; document.getElementById('play')!.textContent = '▶ Play'; };
  slide.oninput = () => { stop(); go(Number(slide.value)); };
  document.getElementById('prev')!.onclick = () => { stop(); go(k - 1); };
  document.getElementById('fwd')!.onclick = () => { stop(); go(k + 1); };
  document.getElementById('play')!.onclick = () => {
    if (timer) return stop();
    if (k >= steps.length - 1) go(0);
    document.getElementById('play')!.textContent = '⏸ Pause';
    timer = window.setInterval(() => { if (!document.getElementById('slide')) return clearInterval(timer); if (k >= steps.length - 1) stop(); else go(k + 1); }, 1800);
  };
  m.onTap = (id) => {
    if (!id) return;
    const j = steps.findIndex((s) => s.add.includes(id));
    const l = steps.find((s) => s.left.includes(id));
    toast(j < 0 ? `${name(id)} has never been a member` : `${name(id)}: ${j === 0 ? 'founding member' : 'joined'} ${steps[j].y}${l ? `, left ${l.y}` : ''}`, j < 0 ? '' : 'good');
  };
  draw();
}

/** How to name each organisation in a sentence, including what it was called when early members joined. */
const ORG_NAME: Record<string, string> = {
  eu: 'the EU (the EEC until 1993)', sco: 'the SCO (the Shanghai Five until 2001)', eco: 'ECO', gcc: 'the GCC', arab: 'the Arab League',
  g7: 'the G7', brics: 'BRICS', oic: 'the OIC',
};
function orgQuiz(b: Bloc) {
  const steps = b.timeline ?? [];
  void load<World>('world.json').then((w) => {
    const name = (id: string) => w.countries.find((c) => c.id === id)?.n ?? id;
    const ever = new Set(steps.flatMap((s) => [...s.add, ...s.left]));
    const firstStep = steps.findIndex((s) => s.add.length);
    const joins = steps.flatMap((s, j) => s.add.map((id) => ({ id, y: s.y, first: j === firstStep })));
    const the = ORG_NAME[b.id] ?? b.name;
    // countries that were never members, from the same parts of the world, make fair wrong answers
    const subs = new Set([...ever].map((id) => w.countries.find((c) => c.id === id)?.sub));
    const outsiders = w.countries.filter((c) => !c.x && !ever.has(c.id) && subs.has(c.sub)).map((c) => c.id);
    const years = [...new Set(steps.filter((s) => s.add.length).map((s) => s.y))];
    const qs: MQ[] = [];
    for (const j of shuffle(joins)) {
      if (qs.length >= 8) break;
      const sameYear = new Set(joins.filter((x) => x.y === j.y).map((x) => x.id));
      const useYear = years.length >= 3 && Math.random() < 0.5;
      const reveal = (m: MapView, ok: boolean) => {
        m.mark(j.id, ok ? 'ok' : 'miss'); m.labelPlace(j.id, ok ? 'ok' : 'miss', `${name(j.id)} · ${j.y}`, 1e9);
        return `<p class="at-fact"><b>${EI(name(j.id))}</b> ${j.first ? `was a founding member (${j.y})` : `joined in ${j.y}`}.</p>`;
      };
      if (useYear) {
        const { opts, ans } = options(String(j.y), years.filter((y) => y !== j.y).map(String));
        qs.push({ q: `When did ${name(j.id)} join ${the}?`, opts, ans, key: `bh:${b.id}:${j.id}`, miss: name(j.id),
          setup: (m) => { m.mark(j.id, 'sel'); m.labelPlace(j.id, 'top', undefined, 1e9); }, after: reveal });
      } else {
        const wrong = shuffle([...joins.filter((x) => !sameYear.has(x.id)).map((x) => x.id), ...outsiders]);
        const { opts, ans } = options(j.id, wrong);
        qs.push({ q: j.first ? `Which of these was a founding member of ${the} (${j.y})?` : `Which country joined ${the} in ${j.y}?`,
          opts: opts.map(name), ans, key: `bh:${b.id}:${j.id}`, miss: name(j.id), after: reveal });
      }
    }
    void mcq({ title: `❓ ${b.name}: who joined when?`, color: b.color, make: async (h) => { const { m } = await worldMap(h, [...ever], new Set()); m.root.style.setProperty('--bc', b.color); return m; },
      qs, again: () => orgQuiz(b), back: () => orgHistory(b) });
  });
}

// ---------------- history and wars ----------------
interface Side { name: string; color: string; members: string[] }
interface HEvent { id: string; kind: 'war' | 'history' | 'alliance'; era: string; title: string; years: string; start: number; sides: Side[]; summary: string; facts: string[]; note?: string }
const KIND_ICON = { war: '⚔️', history: '📜', alliance: '🤝' };

export async function historyHome() {
  const { events } = await load<{ reviewed: string; events: HEvent[] }>('history.json');
  const eras = [...new Set(events.map((e) => e.era))];
  env.show(`
    <main class="atlas" style="--c:${COLOR}">
      <button class="back" id="back">← Atlas</button>
      <section class="at-hero"><h1>⚔️ History and wars</h1>
        <p class="lead">See each event on the map: who fought, who allied, who became independent. Then sort countries onto the right side.</p></section>
      <button class="at-quizall" id="hq">❓ <b>History quiz</b><span>Which war does the map show? When did it start? Which side was Turkey on?</span></button>
      ${eras.map((era) => `<h2>${EI(era)}</h2><div class="at-events">${events.filter((e) => e.era === era).map((e) => `
        <button class="at-event" data-e="${e.id}"><i>${KIND_ICON[e.kind]}</i><div><b>${EI(e.title)}</b><span>${EI(e.years)}</span></div>
          <u>${e.sides.map((s) => `<s style="background:${s.color}"></s>`).join('')}</u></button>`).join('')}</div>`).join('')}
      <p class="fine">Countries are drawn on today's borders, so old empires and states are shown roughly.</p>
    </main>`, 'menu');
  document.getElementById('back')!.onclick = () => openAtlas(env);
  document.getElementById('hq')!.onclick = () => historyQuiz(events);
  document.querySelectorAll<HTMLButtonElement>('[data-e]').forEach((b) => (b.onclick = () => eventScreen(events.find((e) => e.id === b.dataset.e)!)));
}

function paintEvent(m: MapView, e: HEvent, labels = true) {
  for (const s of e.sides) for (const id of s.members) { m.paint(id, s.color); if (labels) m.labelPlace(id, 'small'); }
}

async function eventScreen(e: HEvent) {
  const [w, pics] = await Promise.all([load<World>('world.json'), pictures()]);
  const name = (id: string) => w.countries.find((c) => c.id === id)?.n ?? id;
  const all = e.sides.flatMap((s) => s.members);
  frame(`${KIND_ICON[e.kind]} ${EI(e.title)}`, e.sides[0].color, `
    <p class="at-lead"><b>${EI(e.years)}</b> · ${EI(e.summary)}</p>
    ${figure(pics[`history/${e.id}`])}
    <div class="at-mapbox" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    <div class="at-legend" id="legend">${e.sides.map((s, k) => `<button data-s="${k}"><s style="background:${s.color}"></s><b>${EI(s.name)}</b><span>${s.members.length}</span></button>`).join('')}</div>
    <div class="at-info" id="info"><p class="dim">Tap a country, or a side above to list its countries.</p></div>
    <ul class="at-factlist">${e.facts.map((f) => `<li>${EI(f)}</li>`).join('')}</ul>
    ${e.note ? `<p class="fine">${EI(e.note)}</p>` : ''}
    ${e.kind !== 'history' && e.sides.length > 1 && all.length >= 6 ? `<div class="at-modes two"><button class="mode" id="sides"><b>🧩 Pick the side</b><span>Each country lights up: which side was it on?</span></button></div>` : ''}`);
  document.getElementById('quit')!.onclick = () => historyHome();
  wireFigures();
  const { m } = await worldMap(document.getElementById('mapbox')!, all, new Set());
  paintEvent(m, e);
  const info = document.getElementById('info')!;
  const sideOf = (id: string) => e.sides.find((s) => s.members.includes(id));
  m.onTap = (id) => {
    if (!id) return;
    const s = sideOf(id);
    m.clearLabels(); paintEvent(m, e); m.labelPlace(id, 'top', undefined, 1e9);
    info.innerHTML = s ? `<h3>${EI(name(id))}</h3><p><s class="sw" style="background:${s.color}"></s>${EI(s.name)}</p>` : `<h3>${EI(name(id))}</h3><p class="dim">Not shown as taking part.</p>`;
  };
  document.querySelectorAll<HTMLButtonElement>('#legend [data-s]').forEach((b) => (b.onclick = () => {
    const s = e.sides[Number(b.dataset.s)];
    m.clearLabels();
    for (const id of s.members) { m.labelPlace(id, 'top'); m.flash(id, 'pulse', 1400); }
    info.innerHTML = `<h3><s class="sw" style="background:${s.color}"></s>${EI(s.name)}</h3><div class="at-namelist">${s.members.map(name).sort().map((n) => `<span>${EI(n)}</span>`).join('')}</div>`;
  }));
  document.getElementById('sides')?.addEventListener('click', () => pickSide(e));
}

async function pickSide(e: HEvent) {
  const w = await load<World>('world.json');
  const name = (id: string) => w.countries.find((c) => c.id === id)?.n ?? id;
  const all = e.sides.flatMap((s) => s.members.map((id) => ({ id, s })));
  // every side gets asked about, then the rest at random
  const round = shuffle([...e.sides.map((s) => all.find((x) => x.s === s)!), ...shuffle(all)].filter((x, k, a) => a.findIndex((y) => y.id === x.id) === k).slice(0, 10));
  void mcq({
    title: `🧩 Pick the side · ${e.title}`, color: e.sides[0].color,
    make: async (h) => (await worldMap(h, all.map((x) => x.id), new Set())).m,
    qs: round.map((x) => ({
      q: `${name(x.id)} was on which side?`, opts: e.sides.map((s) => s.name), ans: e.sides.indexOf(x.s), key: `hs:${e.id}:${x.id}`, miss: `${name(x.id)} (${x.s.name})`,
      setup: (m: MapView) => { m.mark(x.id, 'sel'); m.labelPlace(x.id, 'top', undefined, 1e9); },
      after: (m: MapView) => { m.mark(x.id, 'sel', false); m.paint(x.id, x.s.color); return `<p class="at-fact"><s class="sw" style="background:${x.s.color}"></s><b>${EI(name(x.id))}</b>: ${EI(x.s.name)}</p>`; },
    })),
    again: () => pickSide(e), back: () => eventScreen(e),
  });
}

function historyQuiz(events: HEvent[]) {
  void load<World>('world.json').then((w) => {
    const name = (id: string) => w.countries.find((c) => c.id === id)?.n ?? id;
    const qs: MQ[] = [];
    const used = new Set<string>();
    for (let t = 0; qs.length < 8 && t < 100; t++) {
      const e = pick(events), kind = Math.floor(Math.random() * 3);
      const key = `hq:${e.id}:${kind}`;
      if (used.has(key)) continue;
      const shown = (m: MapView) => { paintEvent(m, e, false); m.fit(e.sides.flatMap((s) => s.members)); };
      const after = (m: MapView) => { paintEvent(m, e); m.fit(e.sides.flatMap((s) => s.members)); return `<p class="at-fact"><b>${EI(e.title)}</b> (${EI(e.years)}). ${EI(e.summary)}</p>`; };
      if (kind === 0) {
        // events that colour the same countries (the Indo-Pakistan wars) can't be told apart on the map, so never offer them together
        const look = (x: HEvent) => x.sides.flatMap((s) => s.members).sort().join();
        const { opts, ans } = options(e.title, events.filter((x) => x.title !== e.title && look(x) !== look(e)).map((x) => x.title));
        qs.push({ q: 'Which event does the map show?', opts, ans, key, miss: e.title, setup: shown, after });
      } else if (kind === 1) {
        if (e.kind === 'alliance' || /\d{4}/.test(e.title)) continue; // "War of 1971" would give the answer away
        const yrs = [...new Set(events.map((x) => String(x.start)))];
        if (yrs.length < 4) continue;
        const { opts, ans } = options(String(e.start), yrs);
        qs.push({ q: `${e.title}: in which year did it ${e.kind === 'war' ? 'begin' : 'happen'}?`, opts, ans, key, miss: e.title, after });
      } else {
        if (e.kind === 'history' || e.sides.length < 2 || e.sides.flatMap((x) => x.members).length < 6) continue;
        const s = pick(e.sides), id = pick(s.members);
        const { opts, ans } = options(s.name, e.sides.map((x) => x.name), e.sides.length);
        qs.push({ q: `${e.title} (${e.years}): which side was ${name(id)} on?`, opts, ans, key, miss: e.title,
          setup: (m) => { m.mark(id, 'sel'); m.labelPlace(id, 'top', undefined, 1e9); m.fit(e.sides.flatMap((x) => x.members)); }, after });
      }
      used.add(key);
    }
    void mcq({ title: '❓ History quiz', color: COLOR, make: async (h) => (await worldMap(h, undefined, new Set())).m, qs, again: () => historyQuiz(events), back: () => historyHome() });
  });
}

// ---------------- Islamic history ----------------
interface Site { n: string; ll: [number, number]; xy: [number, number] }
interface IEvent { id: string; era: string; title: string; when: string; y: number; sites: string[]; route?: string[]; paint?: Side[]; summary: string; facts: string[]; note?: string }
interface Islam { reviewed: string; sites: Site[]; events: IEvent[] }
const GREEN = '#2fbf71';

/** A box around some map points, at least `min` units wide so a single city still shows its region. */
function boxAround(pts: [number, number][], min = 70): [number, number, number, number] {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = Math.max(min, (x1 - x0) * 1.5), h = Math.max(min * 0.75, (y1 - y0) * 1.5);
  return [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h];
}

/** Draw one event: territory, places and the route between them. */
function drawIslamEvent(m: MapView, isl: Islam, e: IEvent, labels = true) {
  const site = (n: string) => isl.sites.find((s) => s.n === n)!;
  m.clearPins(); m.clearMarks('paint'); m.clearLabels();
  for (const s of e.paint ?? []) for (const id of s.members) m.paint(id, s.color);
  const r = e.route ?? [];
  for (let k = 1; k < r.length; k++) m.line(site(r[k - 1]).xy, site(r[k]).xy, 'am-route');
  e.sites.forEach((n, k) => m.pin({ id: n, xy: site(n).xy, label: labels ? n : undefined }, `site tap${k === 0 ? ' main' : ''}`));
  const pts = e.sites.map((n) => site(n).xy);
  if (e.paint?.length) m.fit(e.paint.flatMap((s) => s.members), 0.1);
  else m.fitBox(boxAround(pts));
}

export async function islamHome() {
  const isl = await load<Islam>('islam.json');
  const eras = [...new Set(isl.events.map((e) => e.era))];
  env.show(`
    <main class="atlas" style="--c:${GREEN}">
      <button class="back" id="back">← Atlas</button>
      <section class="at-hero"><h1>🕌 Islamic history</h1>
        <p class="lead">From the life of the Prophet ﷺ to the Mughals and Ottomans: each event on the map, with its places, routes and territory.</p></section>
      <div class="at-modes two">
        <button class="mode" id="places"><b>📍 Places</b><span>Makkah, Badr, Karbala, Debal and more</span></button>
        <button class="mode" id="iq"><b>❓ Islamic history quiz</b><span>Which event, when, and where?</span></button>
      </div>
      ${eras.map((era) => `<h2>${EI(era)}</h2><div class="at-events">${isl.events.filter((e) => e.era === era).map((e) => `
        <button class="at-event" data-e="${e.id}"><i>${e.route ? '🧭' : e.paint ? '🗺️' : '📍'}</i><div><b>${EI(e.title)}</b><span>${EI(e.when)}</span></div></button>`).join('')}</div>`).join('')}
      <p class="fine">Places are marked at their approximate locations. Old empires are coloured on today's countries, so their extent is approximate.</p>
    </main>`, 'menu');
  document.getElementById('back')!.onclick = () => openAtlas(env);
  document.getElementById('places')!.onclick = () => islamPlaces(isl);
  document.getElementById('iq')!.onclick = () => islamQuiz(isl);
  document.querySelectorAll<HTMLButtonElement>('[data-e]').forEach((b) => (b.onclick = () => islamEvent(isl, b.dataset.e!)));
}

async function islamEvent(isl: Islam, id: string) {
  const list = isl.events;
  const k = list.findIndex((e) => e.id === id), e = list[k];
  const prev = list[k - 1], next = list[k + 1];
  const pics = await pictures();
  frame(`🕌 ${EI(e.title)}`, GREEN, `
    <p class="at-lead"><b>${EI(e.when)}</b> · ${EI(e.summary)}</p>
    ${figure(pics[`islam/${e.id}`])}
    <div class="at-mapbox" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    ${e.paint?.length ? `<div class="at-legend">${e.paint.map((s) => `<button><s style="background:${s.color}"></s><b>${EI(s.name)}</b></button>`).join('')}</div>` : ''}
    <ul class="at-factlist">${e.facts.map((f) => `<li>${EI(f)}</li>`).join('')}</ul>
    ${e.note ? `<p class="fine">${EI(e.note)}</p>` : ''}
    <div class="at-step story">
      <button id="prev" ${prev ? '' : 'disabled'} aria-label="Earlier event">◀</button>
      <span>${prev && prev.era !== e.era ? `Next era: ${EI(e.era)}` : EI(e.era)}</span>
      <button id="next" ${next ? '' : 'disabled'} aria-label="Later event">▶</button>
    </div>`);
  document.getElementById('quit')!.onclick = () => islamHome();
  wireFigures();
  if (prev) document.getElementById('prev')!.onclick = () => islamEvent(isl, prev.id);
  if (next) document.getElementById('next')!.onclick = () => islamEvent(isl, next.id);
  const { m } = await worldMap(document.getElementById('mapbox')!, undefined, new Set());
  drawIslamEvent(m, isl, e);
  m.onTap = (_id, _pt, [x, y]) => {
    const n = m.pinAt(x, y); if (!n) return;
    const others = list.filter((o) => o.sites.includes(n) && o.id !== e.id).map((o) => o.title);
    toast(others.length ? `${n}: also ${others.slice(0, 2).join(', ')}` : n);
  };
  learn(`is:${e.id}`, true);
}

function islamPlaces(isl: Islam) {
  const items = isl.sites.map((s) => {
    const evs = isl.events.filter((e) => e.sites[0] === s.n || (e.sites.includes(s.n) && e.sites.length <= 2));
    return { id: s.n, n: s.n, fact: evs.length ? evs.map((e) => `${e.title} (${e.when})`).join(' · ') : 'A centre of Islamic history.' };
  });
  const xy = (n: string) => isl.sites.find((s) => s.n === n)!.xy;
  featureHome({
    title: 'Places of Islamic history', icon: '📍', noun: 'place', prefix: 'isp', items,
    make: async (host, labelled) => {
      const { m } = await worldMap(host, undefined, new Set());
      for (const s of isl.sites) m.pin({ id: s.n, xy: s.xy, label: labelled ? s.n : undefined }, 'site tap');
      m.fitBox(boxAround(isl.sites.map((s) => s.xy)));
      return m;
    },
    at: (m, [x, y]) => m.pinAt(x, y),
    mark: (m, id, cls, on = true) => m.pinMark(id, cls, on),
    label: (m, id) => m.pinText(id, id),
    focus: (m, id) => m.reset(boxAround([xy(id)], 90)),
    back: () => islamHome(),
  });
}

function islamQuiz(isl: Islam) {
  const evs = isl.events;
  const look = (e: IEvent) => `${e.sites.join()}|${e.route?.join() ?? ''}|${(e.paint ?? []).flatMap((s) => s.members).sort().join()}`;
  const qs: MQ[] = [];
  const used = new Set<string>();
  const sitesAll = isl.sites.map((s) => s.n);
  for (let t = 0; qs.length < 10 && t < 200; t++) {
    const e = pick(evs), kind = Math.floor(Math.random() * 3), key = `iq:${e.id}:${kind}`;
    if (used.has(key)) continue;
    const after = (m: MapView) => { drawIslamEvent(m, isl, e); return `<p class="at-fact"><b>${EI(e.title)}</b> (${EI(e.when)}). ${EI(e.summary)}</p>`; };
    if (kind === 0) {
      if (!e.route && !e.paint) continue; // a lone city marker doesn't say which event it is
      const { opts, ans } = options(e.title, evs.filter((x) => x.id !== e.id && look(x) !== look(e)).map((x) => x.title));
      qs.push({ q: 'Which event does the map show?', opts, ans, key, miss: e.title, setup: (m) => drawIslamEvent(m, isl, e, false), after });
    } else if (kind === 1) {
      const { opts, ans } = options(e.when, evs.filter((x) => x.when !== e.when && Math.abs(x.y - e.y) < 400).map((x) => x.when));
      qs.push({ q: `When was this: ${e.title}?`, opts, ans, key, miss: e.title, after });
    } else {
      const where = e.sites[0];
      if (where === 'Madinah' || where === 'Makkah') continue; // too many events there to make a fair question
      const { opts, ans } = options(where, sitesAll.filter((n) => n !== where && !e.sites.includes(n)));
      qs.push({ q: /^(Battle|Conquest|Expedition|Treaty|Karbala|Journey|Migration)/.test(e.title) ? `Where did this take place: ${e.title}?` : `Which place is linked to this: ${e.title}?`, opts, ans, key, miss: e.title, after });
    }
    used.add(key);
  }
  void mcq({ title: '❓ Islamic history quiz', color: GREEN, make: async (h) => (await worldMap(h, undefined, new Set())).m, qs, again: () => islamQuiz(isl), back: () => islamHome() });
}
