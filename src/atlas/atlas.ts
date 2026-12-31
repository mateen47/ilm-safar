/**
 * Atlas: learn countries, capitals, Pakistan's provinces and cities, and world organisations on an interactive map.
 * Games: Explore (tap to learn), Place it (drag names onto the map), Find it (tap against the clock),
 * Capitals, Pin the city (Pakistan), and for organisations a member tour, Build the bloc, and a quiz.
 * Places you miss come back sooner (a small Leitner box per place, kept in localStorage).
 */
import { MapView, type Shape, type Line } from './map';
import { riversScreen, passesScreen, flagsScreen, orgHistory, historyHome, islamHome, flagImg } from './more';
import { later, every, shuffle, onKey } from '../games/arcade';

export interface AtlasEnv {
  show(html: string, cls?: string): void;
  home(): void;
  esc(s: string): string;
  /** Adds XP to the profile; returns a promotion line if the rank changed. */
  addXp(n: number): string | null;
}

export interface Country extends Shape { cont: string; sub: string; cap?: string; cp?: [number, number] }
export interface River extends Line { fact: string }
export interface World { w: number; h: number; disputed: { d: string; label: string }; countries: Country[]; rivers?: River[] }
interface Region extends Shape { cap?: string }
export interface City { n: string; xy: [number, number]; ll: [number, number] }
export interface Pass { n: string; xy: [number, number]; links: string; fact: string }
export interface Pak { w: number; h: number; kmPerUnit: number; regions: Region[]; around: Shape[]; cities: City[]; rivers?: River[]; passes?: Pass[] }
export interface TimelineStep { y: number; add: string[]; left: string[]; note: string }
export interface Bloc { id: string; name: string; full: string; color: string; founded: string; hq: string; pakistan: string; members: string[]; facts: string[]; timeline?: TimelineStep[] }
export interface Blocs { reviewed: string; blocs: Bloc[] }

const base = import.meta.env.BASE_URL;
const cache = new Map<string, Promise<unknown>>();
export const load = <T>(f: string) => {
  if (!cache.has(f)) cache.set(f, fetch(`${base}atlas/${f}`).then((r) => { if (!r.ok) throw new Error(f); return r.json(); }));
  return cache.get(f) as Promise<T>;
};

// ---------------- memory: which places you know ----------------
const MEM_KEY = 'ilm.atlas.v1';
let mem: Record<string, number> = (() => { try { return JSON.parse(localStorage.getItem(MEM_KEY) || '{}'); } catch { return {}; } })();
const saveMem = () => { try { localStorage.setItem(MEM_KEY, JSON.stringify(mem)); } catch { /* full */ } };
const box = (k: string) => mem[k] ?? -1; // -1 = never seen
export function learn(k: string, right: boolean) { mem[k] = right ? Math.min(5, Math.max(0, box(k)) + 1) : 0; saveMem(); }
/** Unseen and missed places first, with some shuffle so rounds differ. */
export function pickKeys<T>(items: T[], key: (t: T) => string, n: number): T[] {
  return items.map((t) => ({ t, s: box(key(t)) + Math.random() * 1.6 })).sort((a, b) => a.s - b.s).slice(0, n).map((x) => x.t);
}
export const mastery = (keys: string[]) => keys.length ? keys.reduce((a, k) => a + Math.min(3, Math.max(0, box(k))) / 3, 0) / keys.length : 0;

// ---------------- the maps ----------------
export interface MapDef { id: string; title: string; icon: string; blurb: string; set?: (c: Country) => boolean; /** left out when zooming to fit */ noFit?: string[] }
export const MAPS: MapDef[] = [
  { id: 'pakistan', title: 'Pakistan', icon: '🏔️', blurb: 'Provinces, territories and cities' },
  { id: 'south-asia', title: 'South Asia', icon: '🧭', blurb: 'Pakistan and its neighbours', set: (c) => c.sub === 'Southern Asia' },
  { id: 'middle-east', title: 'Middle East', icon: '🕌', blurb: 'Gulf, Levant, Turkey and the Caucasus', set: (c) => c.sub === 'Western Asia' || c.id === 'EGY' },
  { id: 'asia', title: 'Asia', icon: '🌏', blurb: 'From Turkey to Japan', set: (c) => c.cont === 'Asia' },
  { id: 'africa', title: 'Africa', icon: '🌍', blurb: 'From Egypt to South Africa', set: (c) => c.cont === 'Africa' },
  { id: 'europe', title: 'Europe', icon: '🏰', blurb: 'From Iceland to Russia', set: (c) => c.cont === 'Europe', noFit: ['RUS'] },
  { id: 'americas', title: 'Americas', icon: '🌎', blurb: 'North, Central and South America', set: (c) => c.cont === 'North America' || c.cont === 'South America' },
  { id: 'oceania', title: 'Oceania', icon: '🏝️', blurb: 'Australia and the Pacific islands', set: (c) => c.cont === 'Oceania' },
  { id: 'world', title: 'Whole world', icon: '🗺️', blurb: 'Every country, for the brave', set: () => true },
];
export const COLOR = '#4dd0e1';
const fitOf = (def: MapDef, set: Country[]) => (def.id === 'world' ? undefined : set.filter((c) => !def.noFit?.includes(c.id)).map((c) => c.id));

export let env!: AtlasEnv;
/** For sections outside the Atlas (the Constitution) that reuse its screens, memory and results. */
export function setEnv(e: AtlasEnv) { env = e; }
export const E = (s: string) => env.esc(s);

/** Entry point: the Atlas screen. */
export async function openAtlas(e: AtlasEnv) {
  env = e;
  env.show(`<main class="atlas" style="--c:${COLOR}"><div class="loading">Loading maps…</div></main>`, 'menu');
  let world: World, blocs: Blocs;
  try { [world, blocs] = await Promise.all([load<World>('world.json'), load<Blocs>('blocs.json')]); }
  catch { env.show(`<main class="atlas"><p>Couldn't load the maps. <button id="back">Back</button></p></main>`, 'menu'); document.getElementById('back')!.onclick = env.home; return; }
  const pak = await load<Pak>('pakistan.json').catch(() => null);
  const quiz = world.countries.filter((c) => !c.x);
  const pct = (m: MapDef) => m.id === 'pakistan'
    ? mastery([...(pak?.regions.filter((r) => !r.x).map((r) => `pk:${r.id}`) ?? []), ...(pak?.cities.map((c) => `city:${c.n}`) ?? [])])
    : mastery(quiz.filter(m.set!).map((c) => `w:${c.id}`));
  env.show(`
    <main class="atlas" style="--c:${COLOR}">
      <button class="back" id="back">← Home</button>
      <section class="at-hero"><h1>🌍 Atlas</h1>
        <p class="lead">Learn where places are by playing: drag names onto the map, tap against the clock, pin cities, and build world organisations country by country.</p></section>
      <h2>Maps</h2>
      <div class="at-maps">${MAPS.map((m) => { const p = pct(m); return `
        <button class="at-card" data-map="${m.id}"><i>${m.icon}</i><div><b>${m.title}</b><span>${m.blurb} · ${m.id === 'pakistan' ? `${pak?.cities.length ?? 0} cities` : `${quiz.filter(m.set!).length} countries`}</span>
          <div class="ex-prog"><u style="width:${Math.max(2, p * 100)}%"></u></div><small>${p > 0 ? `${Math.round(p * 100)}% learned` : 'Not started'}</small></div></button>`; }).join('')}
      </div>
      <h2>Rivers, passes and flags</h2>
      <div class="at-maps">
        ${[['rivers-pk', '🌊', 'Rivers of Pakistan', `The Indus and its tributaries · ${pak?.rivers?.length ?? 0} rivers`, mastery((pak?.rivers ?? []).map((r) => `rv:${r.id}`))],
           ['passes', '⛰️', 'Mountain passes', `Khyber, Khunjerab, Bolan and more · ${pak?.passes?.length ?? 0} passes`, mastery((pak?.passes ?? []).map((x) => `ps:${x.n}`))],
           ['rivers-world', '🏞️', 'World rivers', `Nile, Amazon, Yangtze and more · ${world.rivers?.length ?? 0} rivers`, mastery((world.rivers ?? []).map((r) => `rvw:${r.id}`))],
           ['flags', '🏳️', 'Flags', `${quiz.length} countries: name them, find them`, mastery(quiz.map((c) => `fl:${c.id}`))]]
          .map(([id, i, t, sub, p]) => `<button class="at-card" data-more="${id}"><i>${i}</i><div><b>${t}</b><span>${sub}</span>
          <div class="ex-prog"><u style="width:${Math.max(2, (p as number) * 100)}%"></u></div><small>${(p as number) > 0 ? `${Math.round((p as number) * 100)}% learned` : 'Not started'}</small></div></button>`).join('')}
      </div>
      <h2>World organisations</h2>
      <p class="fine at-note">See each bloc on the map, tour its members, then build it from memory.</p>
      <button class="at-quizall" id="blocquiz">❓ <b>Organisations quiz</b><span>Which bloc has its HQ in Jakarta? Which one is Azerbaijan in?</span></button>
      <div class="at-blocs">${blocs.blocs.map((b) => `
        <button class="at-bloc" data-bloc="${b.id}" style="--bc:${b.color}"><b>${E(b.name)}</b><span>${b.members.length} members${b.members.includes('PAK') ? ' · 🇵🇰 member' : ''}</span></button>`).join('')}
      </div>
      <h2>Organisation history</h2>
      <p class="fine at-note">Watch each organisation grow on the map, year by year, then test yourself on who joined when.</p>
      <div class="at-blocs">${blocs.blocs.filter((b) => b.timeline).map((b) => `
        <button class="at-bloc" data-hist="${b.id}" style="--bc:${b.color}"><b>${E(b.name)}</b><span>${b.timeline![0].y} → today</span></button>`).join('')}
      </div>
      <h2>Islamic history</h2>
      <button class="at-quizall isl" id="islam">🕌 <b>Islamic history on the map</b><span>The Hijrah, Badr, Uhud and Khandaq, the caliphates, Muhammad bin Qasim, the Mughals and the Ottomans</span></button>
      <h2>History and wars</h2>
      <button class="at-quizall" id="history">⚔️ <b>History and wars on the map</b><span>Partition, 1965, 1971, the world wars, the Cold War pacts and more: see who was on which side</span></button>
      <p class="fine">Maps: Natural Earth (public domain), Pakistan's official view of borders. Flags: flag-icons (MIT). Organisations reviewed ${E(blocs.reviewed)}.</p>
    </main>`, 'menu');
  document.getElementById('back')!.onclick = env.home;
  document.querySelectorAll<HTMLButtonElement>('[data-map]').forEach((b) => (b.onclick = () => mapScreen(b.dataset.map!)));
  document.querySelectorAll<HTMLButtonElement>('[data-bloc]').forEach((b) => (b.onclick = () => blocScreen(blocs.blocs.find((x) => x.id === b.dataset.bloc)!)));
  document.getElementById('blocquiz')!.onclick = () => blocQuiz();
  document.querySelectorAll<HTMLButtonElement>('[data-hist]').forEach((b) => (b.onclick = () => orgHistory(blocs.blocs.find((x) => x.id === b.dataset.hist)!)));
  document.querySelectorAll<HTMLButtonElement>('[data-more]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.more!;
    if (k === 'rivers-pk') void riversScreen('pk'); else if (k === 'rivers-world') void riversScreen('world');
    else if (k === 'passes') void passesScreen(); else void flagsScreen();
  }));
  document.getElementById('history')!.onclick = () => historyHome();
  document.getElementById('islam')!.onclick = () => islamHome();
}

// ---------------- shared screen bits ----------------
export function frame(title: string, color: string, body: string, side = '') {
  env.show(`
    <div class="arcade atlas-game" style="--c:${color}">
      <div class="ar-top"><button class="icon" id="quit" title="Back">✕</button><div class="ar-title">${title}</div>${side}</div>
      ${body}
    </div>`, 'menu arcade-on');
}
export async function worldMap(host: HTMLElement, fitIds?: string[], dimOthers?: Set<string>) {
  const w = await load<World>('world.json');
  const m = new MapView(host, { w: w.w, h: w.h, shapes: w.countries, disputed: w.disputed });
  if (fitIds?.length) m.fit(fitIds);
  if (dimOthers) for (const c of w.countries) if (!c.x && !dimOthers.has(c.id)) m.mark(c.id, 'dim');
  return { m, w };
}
export async function pakMap(host: HTMLElement) {
  const p = await load<Pak>('pakistan.json');
  const m = new MapView(host, { w: p.w, h: p.h, shapes: p.regions, context: p.around });
  return { m, p };
}
export function toast(text: string, kind: 'good' | 'bad' | '' = '') {
  const t = document.getElementById('at-toast'); if (!t) return;
  t.textContent = text; t.className = `at-toast show ${kind}`;
  clearTimeout((t as any)._h); (t as any)._h = window.setTimeout(() => (t.className = 'at-toast'), 1500);
}

export interface Outcome { title: string; color: string; section?: [icon: string, name: string]; headline: string; stats: [string, string][]; xp: number; missed: string[]; again: () => void; back: () => void }
export function results(o: Outcome) {
  const promo = env.addXp(o.xp);
  env.show(`
    <main class="results" style="--c:${o.color}">
      <div class="res-card">
        <div class="res-icon">${o.section?.[0] ?? '🌍'}</div>
        <h1>${E(o.headline)}</h1>
        <div class="res-sub">${E(o.section?.[1] ?? 'Atlas')} · ${E(o.title)}</div>
        <div class="res-stats">${o.stats.map(([v, l]) => `<div><b>${E(v)}</b><span>${E(l)}</span></div>`).join('')}</div>
        <div class="promo">+${o.xp} XP</div>
        ${promo ? `<div class="promo">Promoted to <b>${E(promo)}</b></div>` : ''}
        ${o.missed.length ? `<div class="at-missed"><small>To practise (they'll come back sooner)</small><div>${o.missed.map((n) => `<span>${E(n)}</span>`).join('')}</div></div>` : ''}
        <div class="res-actions"><button class="primary" id="again">Play again</button><button id="menu">Back</button></div>
      </div>
    </main>`, 'menu');
  document.getElementById('again')!.onclick = o.again;
  document.getElementById('menu')!.onclick = o.back;
}

// ---------------- one map: pick a game ----------------
async function mapScreen(id: string) {
  const def = MAPS.find((m) => m.id === id)!;
  const pk = id === 'pakistan';
  const modes = pk
    ? [['explore', '👆', 'Explore', 'Tap provinces and cities to learn them'], ['place', '🧩', 'Place it', 'Drag each province onto the map'],
       ['find', '🎯', 'Find it', 'Tap the province, against the clock'], ['capital', '🏛️', 'Capitals', 'Which province has this capital?'],
       ['pin', '📍', 'Pin the city', 'Drop a pin where the city is; closer scores more']]
    : [['explore', '👆', 'Explore', 'Tap any country to see its name, capital and blocs'], ['place', '🧩', 'Place it', 'Drag each name onto the right country'],
       ['find', '🎯', 'Find it', 'Tap the country, against the clock'], ['capital', '🏛️', 'Capitals', 'Tap the country whose capital is shown']];
  frame(`${def.icon} ${def.title}`, COLOR, `
    <p class="at-lead">${E(def.blurb)}. Drag to move the map, pinch or use + − to zoom.</p>
    <div class="at-mapbox" id="mapbox"></div>
    <div class="at-modes">${modes.map(([k, i, t, s]) => `<button class="mode" data-mode="${k}"><b>${i} ${t}</b><span>${s}</span></button>`).join('')}</div>`);
  document.getElementById('quit')!.onclick = () => openAtlas(env);
  const host = document.getElementById('mapbox')!;
  if (pk) { const { m } = await pakMap(host); m.onTap = (rid) => { if (rid) m.flash(rid, 'hi', 700); }; }
  else {
    const w = await load<World>('world.json');
    const set = w.countries.filter((c) => !c.x && def.set!(c));
    const { m } = await worldMap(host, fitOf(def, set), new Set(set.map((c) => c.id)));
    m.onTap = (cid) => { if (cid) m.flash(cid, 'hi', 700); };
  }
  document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => (b.onclick = () => {
    const k = b.dataset.mode!;
    if (k === 'explore') void explore(def);
    else if (k === 'pin') void pinCity();
    else void placeOrFind(def, k as 'place' | 'find' | 'capital');
  }));
}

// ---------------- Explore ----------------
async function explore(def: MapDef) {
  const pk = def.id === 'pakistan';
  frame(`👆 Explore · ${def.title}`, COLOR, `
    <div class="at-mapbox tall" id="mapbox"></div>
    ${pk ? '<label class="at-toggle"><input type="checkbox" id="cities" checked> Show cities</label>' : ''}
    <div class="at-info" id="info"><p class="dim">Tap a ${pk ? 'province or city' : 'country'} to learn about it.</p></div>`);
  document.getElementById('quit')!.onclick = () => mapScreen(def.id);
  const host = document.getElementById('mapbox')!;
  const info = document.getElementById('info')!;
  if (pk) {
    const { m, p } = await pakMap(host);
    const drawCities = (on: boolean) => { m.clearPins(); if (on) for (const c of p.cities) m.pin({ id: c.n, xy: c.xy, label: c.n }, `city r${cityRank(c.n)}`); };
    drawCities(true);
    (document.getElementById('cities') as HTMLInputElement).onchange = (e) => drawCities((e.target as HTMLInputElement).checked);
    m.onTap = (rid, pt) => {
      // nearest city within a finger's reach wins over the province under it
      const near = p.cities.map((c) => ({ c, d: Math.hypot(c.xy[0] - pt[0], c.xy[1] - pt[1]) })).sort((a, b) => a.d - b.d)[0];
      const reach = 14 * (m.svg.viewBox.baseVal.width / m.svg.getBoundingClientRect().width);
      if ((document.getElementById('cities') as HTMLInputElement).checked && near && near.d < reach) {
        const where = p.regions.find((r) => r.id === rid);
        info.innerHTML = `<h3>📍 ${E(near.c.n)}</h3><p>${where ? `In ${E(where.n)}. ` : ''}${near.c.ll[0].toFixed(2)}° N, ${near.c.ll[1].toFixed(2)}° E</p>`;
        learn(`city:${near.c.n}`, true);
        return;
      }
      const r = p.regions.find((x) => x.id === rid);
      if (!r) return;
      m.clearMarks('sel'); m.mark(r.id, 'sel');
      info.innerHTML = r.dis
        ? `<h3>${E(r.n)}</h3><p>Disputed territory. Its final status is to be decided in line with the relevant UN Security Council resolutions.</p>`
        : `<h3>${E(r.n)}</h3><p>Capital: <b>${E(r.cap ?? '')}</b></p>`;
    };
    // the disputed area is not "playable" but should still explain itself
    m.svg.querySelector('[data-id="IIOJK"]')?.setAttribute('class', 'dis');
    return;
  }
  const w = await load<World>('world.json');
  const blocs = (await load<Blocs>('blocs.json')).blocs;
  const set = w.countries.filter((c) => !c.x && def.set!(c));
  const { m } = await worldMap(host, fitOf(def, set), new Set(set.map((c) => c.id)));
  m.onTap = (cid) => {
    const c = w.countries.find((x) => x.id === cid) as Country | undefined;
    if (!c) return;
    m.clearMarks('sel'); m.mark(c.id, 'sel'); m.clearLabels(); m.labelPlace(c.id);
    const mine = blocs.filter((b) => b.members.includes(c.id));
    info.innerHTML = `<h3>${flagImg(c.id, 'at-flag-s')}${E(c.n)}</h3><p>${c.cap ? `Capital: <b>${E(c.cap)}</b> · ` : ''}${E(c.sub)}</p>
      ${mine.length ? `<div class="at-chips">${mine.map((b) => `<button data-bloc="${b.id}" style="--bc:${b.color}">${E(b.name)}</button>`).join('')}</div>` : ''}`;
    info.querySelectorAll<HTMLButtonElement>('[data-bloc]').forEach((b) => (b.onclick = () => blocScreen(blocs.find((x) => x.id === b.dataset.bloc)!)));
    learn(`w:${c.id}`, true);
  };
}

/** 1 = always labelled, 2 = labelled once zoomed in a little, 3 = only when zoomed in a lot. */
const MAJOR = ['Karachi', 'Lahore', 'Islamabad', 'Peshawar', 'Quetta', 'Gilgit', 'Muzaffarabad', 'Multan', 'Gwadar', 'Faisalabad', 'Hyderabad', 'Skardu', 'Turbat', 'Zhob', 'Dalbandin'];
const MID = ['Sukkur', 'Bahawalpur', 'Chitral', 'Dera Ismail Khan', 'Sialkot', 'Abbottabad', 'Larkana', 'Khuzdar', 'Nok Kundi', 'Panjgur', 'Chaman', 'Sibi', 'Dera Ghazi Khan', 'Rahim Yar Khan', 'Nawabshah', 'Mingora (Swat)', 'Hunza', 'Pasni', 'Gujranwala', 'Sargodha', 'Bannu', 'Badin'];
export const cityRank = (n: string) => (MAJOR.includes(n) ? 1 : MID.includes(n) ? 2 : 3);

// ---------------- Place it / Find it / Capitals ----------------
interface Target { id: string; name: string; key: string; prompt: string }
async function placeOrFind(def: MapDef, mode: 'place' | 'find' | 'capital') {
  const pk = def.id === 'pakistan';
  const titles = { place: '🧩 Place it', find: '🎯 Find it', capital: '🏛️ Capitals' };
  const N = mode === 'place' ? 8 : 10;
  frame(`${titles[mode]} · ${def.title}`, COLOR, `
    <div class="at-bar"><span id="at-n"></span><span id="at-clock"></span><b id="at-score">0</b></div>
    <div class="at-mapbox tall" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    <div class="at-tray" id="tray"></div>`);
  document.getElementById('quit')!.onclick = () => mapScreen(def.id);
  const host = document.getElementById('mapbox')!;
  let m: MapView; let all: Target[];
  if (pk) {
    ({ m } = await pakMap(host));
    const p = await load<Pak>('pakistan.json');
    all = p.regions.filter((r) => !r.x).map((r) => ({ id: r.id, name: r.n, key: mode === 'capital' ? `pkc:${r.id}` : `pk:${r.id}`, prompt: mode === 'capital' ? `Capital: ${r.cap}` : r.n }));
  } else {
    const w = await load<World>('world.json');
    const set = w.countries.filter((c) => !c.x && def.set!(c) && (mode !== 'capital' || c.cap));
    ({ m } = await worldMap(host, fitOf(def, set), new Set(set.map((c) => c.id))));
    all = set.map((c) => ({ id: c.id, name: c.n, key: mode === 'capital' ? `cap:${c.id}` : `w:${c.id}`, prompt: mode === 'capital' ? `Capital: ${c.cap}` : c.n }));
  }
  const round = pickKeys(all, (t) => t.key, Math.min(N, all.length));
  const tray = document.getElementById('tray')!;
  let i = 0, score = 0, firstTry = 0, tries = 0, t0 = Date.now(), left = 0, over = false;
  const missed: string[] = [];
  const PER = 12; // seconds per question in Find it / Capitals
  const nameOf = (id: string | null) => (id ? m.shape(id)?.n ?? '' : '');
  const $n = document.getElementById('at-n')!, $s = document.getElementById('at-score')!, $c = document.getElementById('at-clock')!;

  const next = () => {
    if (i >= round.length) return finish();
    const t = round[i];
    tries = 0; left = PER; t0 = Date.now();
    $n.textContent = `${i + 1} / ${round.length}`;
    $c.textContent = mode === 'place' ? '' : `⏱ ${PER}s`;
    tray.innerHTML = mode === 'place'
      ? `<div class="at-chip" id="chip" role="button" tabindex="0"><small>Drag onto the map, or tap the place</small><b>${E(t.prompt)}</b></div>`
      : `<div class="at-ask"><small>${mode === 'capital' ? (pk ? 'Tap the province with this capital' : 'Tap the country with this capital') : 'Tap on the map'}</small><b>${E(t.prompt)}</b></div>`;
    if (mode === 'place') dragChip(document.getElementById('chip')!, m, (id) => judge(id));
  };
  const judge = (id: string | null) => {
    if (over || i >= round.length) return;
    const t = round[i];
    if (!id) { toast('Drop it on a place on the map'); return; }
    if (id === t.id) {
      const pts = mode === 'place' ? (tries === 0 ? 100 : 50) : 60 + Math.round(40 * Math.max(0, left) / PER);
      score += pts; if (tries === 0) firstTry++;
      learn(t.key, tries === 0);
      m.mark(id, 'ok'); m.labelPlace(id, 'ok', t.name);
      toast(`✓ ${t.name}${pts >= 100 ? ' · +100' : ` · +${pts}`}`, 'good');
      $s.textContent = String(score);
      i++; later(next, 650);
      return;
    }
    tries++;
    m.flash(id, 'bad', 800);
    toast(`✕ That's ${nameOf(id)}`, 'bad');
    if (mode !== 'place' || tries >= 3) reveal(t);
  };
  const reveal = (t: Target) => {
    learn(t.key, false); missed.push(t.name);
    m.mark(t.id, 'miss'); m.labelPlace(t.id, 'miss', t.name); m.flash(t.id, 'pulse', 1500);
    i++; later(next, 1500);
  };
  m.onTap = (id) => judge(id);
  if (mode !== 'place') every(() => {
    if (over || i >= round.length) return;
    left = PER - (Date.now() - t0) / 1000;
    $c.textContent = `⏱ ${Math.max(0, Math.ceil(left))}s`;
    $c.classList.toggle('low', left < 4);
    if (left <= 0 && tries === 0) { tries = 1; toast("⏱ Time's up", 'bad'); reveal(round[i]); }
  }, 250);
  const finish = () => {
    over = true;
    const total = round.length;
    results({
      title: `${titles[mode].slice(3)} · ${def.title}`, color: COLOR,
      headline: firstTry === total ? 'Perfect round!' : `${firstTry} of ${total} first time`,
      stats: [[String(score), 'Score'], [`${firstTry}/${total}`, 'First try'], [String(missed.length), 'To practise']],
      xp: Math.round(score / 10), missed,
      again: () => placeOrFind(def, mode), back: () => mapScreen(def.id),
    });
  };
  next();
}

/** Drag a chip (name tag or pin) and drop it on the map; `drop` gets the place under the finger (or null). */
function dragChip(chip: HTMLElement, m: MapView, drop: (id: string | null, pt: [number, number]) => void) {
  chip.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { chip.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    const ghost = chip.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('id');
    ghost.classList.add('at-ghost');
    document.body.append(ghost);
    const r = chip.getBoundingClientRect();
    const off: [number, number] = [r.width / 2, r.height + 18]; // keep the tag above the finger so the target stays visible
    const move = (x: number, y: number) => { ghost.style.transform = `translate(${x - off[0]}px, ${y - off[1]}px)`; };
    move(e.clientX, e.clientY);
    chip.classList.add('lifted');
    let last: string | null = null;
    const mv = (ev: PointerEvent) => {
      move(ev.clientX, ev.clientY);
      const id = m.over(ev.clientX, ev.clientY) ? m.idAt(ev.clientX, ev.clientY - 0) : null;
      if (id !== last) { if (last) m.mark(last, 'hover', false); if (id) m.mark(id, 'hover'); last = id; }
    };
    const up = (ev: PointerEvent) => {
      chip.removeEventListener('pointermove', mv); chip.removeEventListener('pointerup', up); chip.removeEventListener('pointercancel', up);
      ghost.remove(); chip.classList.remove('lifted');
      if (last) m.mark(last, 'hover', false);
      if (ev.type === 'pointercancel') return;
      const moved = Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 10;
      if (!moved) return; // a plain tap on the chip does nothing; tapping the map works too
      if (m.over(ev.clientX, ev.clientY)) drop(m.idAt(ev.clientX, ev.clientY), m.toMap(ev.clientX, ev.clientY));
    };
    chip.addEventListener('pointermove', mv); chip.addEventListener('pointerup', up); chip.addEventListener('pointercancel', up);
  });
}

// ---------------- Pin the city ----------------
async function pinCity() {
  const N = 10;
  frame('📍 Pin the city', COLOR, `
    <div class="at-bar"><span id="at-n"></span><span></span><b id="at-score">0</b></div>
    <div class="at-mapbox tall" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    <div class="at-tray" id="tray"></div>`);
  document.getElementById('quit')!.onclick = () => mapScreen('pakistan');
  const { m, p } = await pakMap(document.getElementById('mapbox')!);
  const round = pickKeys(p.cities, (c) => `city:${c.n}`, N);
  const tray = document.getElementById('tray')!;
  let i = 0, score = 0, close = 0, busy = false;
  const missed: string[] = [], dists: number[] = [];
  const next = () => {
    if (i >= round.length) return finish();
    busy = false;
    m.clearPins(); m.clearLabels();
    document.getElementById('at-n')!.textContent = `${i + 1} / ${round.length}`;
    tray.innerHTML = `<div class="at-chip pin" id="chip" role="button"><small>Drag the pin onto the map, or tap the spot</small><b>📍 ${E(round[i].n)}</b></div>`;
    dragChip(document.getElementById('chip')!, m, (_id, pt) => guess(pt));
  };
  const guess = (pt: [number, number]) => {
    if (busy || i >= round.length) return;
    busy = true;
    const c = round[i];
    const km = Math.round(Math.hypot(pt[0] - c.xy[0], pt[1] - c.xy[1]) * p.kmPerUnit);
    const pts = Math.round(100 * Math.max(0, 1 - Math.max(0, km - 25) / 300));
    score += pts; dists.push(km);
    if (km <= 75) close++;
    learn(`city:${c.n}`, km <= 75);
    if (km > 75) missed.push(c.n);
    m.pin({ id: 'guess', xy: pt }, 'guess');
    m.pin({ id: c.n, xy: c.xy, label: c.n }, 'truth');
    m.line(pt, c.xy);
    toast(km <= 25 ? `🎯 Spot on! ${km} km · +${pts}` : `${km} km away · +${pts}`, km <= 75 ? 'good' : 'bad');
    document.getElementById('at-score')!.textContent = String(score);
    i++; later(next, 1700);
  };
  m.onTap = (_id, pt) => guess(pt);
  const finish = () => {
    const avg = Math.round(dists.reduce((a, b) => a + b, 0) / Math.max(1, dists.length));
    results({
      title: 'Pin the city', color: COLOR, headline: close === round.length ? 'Every pin within 75 km!' : `${close} of ${round.length} within 75 km`,
      stats: [[String(score), 'Score'], [`${avg} km`, 'Average miss'], [String(close), 'Close pins']],
      xp: Math.round(score / 10), missed, again: () => pinCity(), back: () => mapScreen('pakistan'),
    });
  };
  next();
}

// ---------------- organisations ----------------
export async function blocScreen(b: Bloc) {
  frame(`${E(b.name)}`, b.color, `
    <p class="at-lead"><b>${E(b.full)}</b></p>
    <div class="at-mapbox" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    <div class="at-facts">
      <div><small>Founded</small><b>${E(b.founded)}</b></div>
      <div><small>Headquarters</small><b>${E(b.hq)}</b></div>
      <div><small>Members</small><b>${b.members.length}</b></div>
      <div><small>Pakistan</small><b>${E(b.pakistan)}</b></div>
    </div>
    <ul class="at-factlist">${b.facts.map((f) => `<li>${E(f)}</li>`).join('')}</ul>
    <div class="at-modes two">
      <button class="mode" id="tour"><b>▶ Tour the members</b><span>Each member lights up on the map</span></button>
      <button class="mode" id="build"><b>🧩 Build the bloc</b><span>Tap every member from memory</span></button>
      ${b.timeline ? '<button class="mode" id="hist"><b>📜 History</b><span>Watch it grow, year by year</span></button>' : ''}
    </div>
    <h3 class="at-h3">Members</h3>
    <div class="at-chips" id="members"></div>`);
  document.getElementById('quit')!.onclick = () => openAtlas(env);
  const { m, w } = await worldMap(document.getElementById('mapbox')!, b.members);
  m.root.style.setProperty('--bc', b.color);
  for (const id of b.members) { m.mark(id, 'bloc'); m.labelPlace(id, 'small'); }
  const name = (id: string) => w.countries.find((c) => c.id === id)?.n ?? id;
  const sorted = [...b.members].sort((x, y) => name(x).localeCompare(name(y)));
  const list = document.getElementById('members')!;
  list.innerHTML = sorted.map((id) => `<button data-c="${id}" style="--bc:${b.color}">${E(name(id))}</button>`).join('');
  const relabel = (top?: string) => { m.clearLabels(); for (const id of b.members) m.labelPlace(id, 'small'); if (top) m.labelPlace(top, 'top', undefined, 1e9); };
  list.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((x) => (x.onclick = () => { relabel(x.dataset.c!); m.flash(x.dataset.c!, 'pulse', 1400); }));
  m.onTap = (id) => {
    if (!id) return;
    relabel(id);
    toast(b.members.includes(id) ? `✓ ${name(id)} is a member` : `${name(id)} is not a member`, b.members.includes(id) ? 'good' : '');
  };
  let touring = false;
  document.getElementById('tour')!.onclick = () => {
    if (touring) return;
    touring = true;
    for (const id of b.members) m.mark(id, 'bloc', false);
    m.clearLabels();
    sorted.forEach((id, k) => later(() => {
      m.mark(id, 'bloc'); m.flash(id, 'pulse', 700);
      m.unlabel(id); m.labelPlace(id, k === sorted.length - 1 ? 'small' : 'top', undefined, 1e6 + k);
      list.querySelector(`[data-c="${id}"]`)?.classList.add('lit');
      if (k === sorted.length - 1) later(() => (touring = false), 600);
    }, 250 + k * (b.members.length > 20 ? 380 : 650)));
    list.querySelectorAll('.lit').forEach((x) => x.classList.remove('lit'));
  };
  document.getElementById('build')!.onclick = () => buildBloc(b);
  const h = document.getElementById('hist'); if (h) h.onclick = () => orgHistory(b);
}

async function buildBloc(b: Bloc) {
  const hearts = b.members.length > 20 ? 5 : 3;
  frame(`🧩 Build ${E(b.name)}`, b.color, `
    <div class="at-bar"><span id="at-n"></span><span id="at-h"></span><button class="at-give" id="give">Show the rest</button></div>
    <div class="at-mapbox tall" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    <div class="at-ask"><small>Tap every member of</small><b>${E(b.full)}</b></div>`);
  document.getElementById('quit')!.onclick = () => blocScreen(b);
  const { m, w } = await worldMap(document.getElementById('mapbox')!, b.members);
  m.root.style.setProperty('--bc', b.color);
  const name = (id: string) => w.countries.find((c) => c.id === id)?.n ?? id;
  const found = new Set<string>();
  let lives = hearts, wrong = 0, over = false;
  const draw = () => {
    document.getElementById('at-n')!.textContent = `${found.size} / ${b.members.length} found`;
    document.getElementById('at-h')!.textContent = '♥'.repeat(lives) + '♡'.repeat(hearts - lives);
  };
  draw();
  const end = (gaveUp: boolean) => {
    if (over) return; over = true;
    const missed = b.members.filter((id) => !found.has(id));
    for (const id of missed) { m.mark(id, 'miss'); learn(`bloc:${b.id}:${id}`, false); }
    missed.forEach((id) => m.labelPlace(id, 'miss', undefined, 2e6));
    toast(missed.length ? `${missed.length} left: shown in red` : 'All members found!', missed.length ? 'bad' : 'good');
    later(() => results({
      title: `Build ${b.name}`, color: b.color,
      headline: !missed.length ? `You built all of ${b.name}!` : gaveUp ? `${found.size} of ${b.members.length} found` : `Out of hearts · ${found.size} of ${b.members.length}`,
      stats: [[`${found.size}/${b.members.length}`, 'Members'], [String(wrong), 'Wrong taps'], [String(missed.length), 'Missed']],
      xp: found.size * 10 + (missed.length ? 0 : 50), missed: missed.map(name).sort(), again: () => buildBloc(b), back: () => blocScreen(b),
    }), missed.length ? 2600 : 1200);
  };
  m.onTap = (id) => {
    if (over || !id || found.has(id)) return;
    if (b.members.includes(id)) {
      found.add(id); learn(`bloc:${b.id}:${id}`, true);
      m.mark(id, 'bloc'); m.labelPlace(id, 'ok', undefined, 1e6 + found.size);
      toast(`✓ ${name(id)}`, 'good');
      draw();
      if (found.size === b.members.length) end(false);
    } else {
      wrong++; lives--;
      m.flash(id, 'bad', 800);
      toast(`✕ ${name(id)} isn't a member`, 'bad');
      draw();
      if (lives <= 0) end(false);
    }
  };
  document.getElementById('give')!.onclick = () => end(true);
}

/** Ten mixed questions about the organisations; the map shows the answer's members after each one. */
async function blocQuiz() {
  const [w, { blocs }] = await Promise.all([load<World>('world.json'), load<Blocs>('blocs.json')]);
  const name = (id: string) => w.countries.find((c) => c.id === id)?.n ?? id;
  type Q = { q: string; ans: Bloc; opts: Bloc[]; focus?: string; key: string };
  const pickOthers = (ans: Bloc, bad: (b: Bloc) => boolean) => shuffle(blocs.filter((b) => b !== ans && !bad(b))).slice(0, 3);
  const make = (): Q => {
    const kind = Math.floor(Math.random() * 4);
    const ans = blocs[Math.floor(Math.random() * blocs.length)];
    if (kind === 0) {
      const c = ans.members[Math.floor(Math.random() * ans.members.length)];
      return { q: `${name(c)} is a member of which organisation?`, ans, opts: pickOthers(ans, (b) => b.members.includes(c)), focus: c, key: `bq:${ans.id}:m` };
    }
    if (kind === 1) return { q: `Which organisation has its headquarters in ${ans.hq.split(';')[0].replace(/^No headquarters$/, '—')}?`, ans, opts: pickOthers(ans, (b) => b.hq === ans.hq), key: `bq:${ans.id}:hq` };
    if (kind === 2) return { q: `Founded: ${ans.founded}. Which organisation is it?`, ans, opts: pickOthers(ans, () => false), key: `bq:${ans.id}:f` };
    return { q: `Which organisation is "${ans.full}"?`, ans, opts: pickOthers(ans, () => false), key: `bq:${ans.id}:n` };
  };
  const qs: Q[] = [];
  for (let k = 0; qs.length < 10 && k < 200; k++) {
    const q = make();
    if (q.ans.hq.startsWith('No headquarters') && q.q.includes('headquarters')) continue;
    if (!qs.some((x) => x.q === q.q) && q.opts.length === 3) qs.push(q);
  }
  frame('❓ Organisations quiz', COLOR, `
    <div class="at-bar"><span id="at-n"></span><span></span><b id="at-score">0</b></div>
    <div class="at-mapbox" id="mapbox"><div class="at-toast" id="at-toast"></div></div>
    <div class="at-q" id="q"></div>
    <div class="at-opts" id="opts"></div>
    <div class="at-names" id="names"></div>`);
  document.getElementById('quit')!.onclick = () => openAtlas(env);
  const { m } = await worldMap(document.getElementById('mapbox')!);
  const $names = document.getElementById('names')!;
  let i = 0, right = 0, busy = false;
  const missed: string[] = [];
  const show = () => {
    if (i >= qs.length) return finish();
    busy = false;
    const q = qs[i];
    m.clearMarks('bloc', 'sel', 'pick'); m.clearLabels(); $names.innerHTML = '';
    if (q.focus) { m.fit([q.focus], 0.9, 140); m.mark(q.focus, 'sel'); m.labelPlace(q.focus, 'top', undefined, 1e9); }
    document.getElementById('at-n')!.textContent = `${i + 1} / ${qs.length}`;
    document.getElementById('q')!.textContent = q.q;
    const opts = shuffle([q.ans, ...q.opts]);
    const box = document.getElementById('opts')!;
    box.innerHTML = opts.map((b, k) => `<button data-k="${k}"><b>${'ABCD'[k]}</b>${E(b.name)}</button>`).join('');
    box.querySelectorAll<HTMLButtonElement>('button').forEach((btn) => (btn.onclick = () => pick(opts[Number(btn.dataset.k)], btn)));
    onKey((e) => { const k = '1234'.indexOf(e.key); if (k >= 0) box.querySelectorAll<HTMLButtonElement>('button')[k]?.click(); });
  };
  const pick = (b: Bloc, btn: HTMLButtonElement) => {
    if (busy) return; busy = true;
    const q = qs[i];
    const ok = b === q.ans;
    if (ok) right++; else missed.push(q.ans.name);
    learn(q.key, ok);
    btn.classList.add(ok ? 'good' : 'bad');
    if (!ok) document.querySelectorAll<HTMLButtonElement>('#opts button').forEach((x) => { if (x.textContent?.endsWith(q.ans.name)) x.classList.add('good'); });
    document.getElementById('at-score')!.textContent = String(right * 100);
    // show the right bloc on the map
    m.root.style.setProperty('--bc', q.ans.color);
    m.clearLabels();
    for (const id of q.ans.members) { m.mark(id, 'bloc'); m.labelPlace(id, 'small'); }
    if (q.focus) m.labelPlace(q.focus, 'top', undefined, 1e9);
    // a wrong pick: show that bloc's members too, outlined, so the two can be compared
    if (!ok) for (const id of b.members) if (!q.ans.members.includes(id)) m.mark(id, 'pick');
    m.fit(q.ans.members);
    $names.innerHTML = `<small><b style="color:${q.ans.color}">${E(q.ans.name)}</b> · ${q.ans.members.length} members${ok ? '' : ` · outlined: ${E(b.name)}`}</small>`
      + `<div>${q.ans.members.map(name).sort().map((n) => `<span>${E(n)}</span>`).join('')}</div>`
      + `<button class="primary at-next" id="next">${i + 1 >= qs.length ? 'See results' : 'Next →'}</button>`;
    document.getElementById('next')!.onclick = () => { i++; show(); };
    onKey((e) => { if (e.key === 'Enter') document.getElementById('next')?.click(); });
    toast(`${ok ? '✓' : '✕'} ${q.ans.name}: ${q.ans.members.length} members`, ok ? 'good' : 'bad');
  };
  const finish = () => results({
    title: 'Organisations quiz', color: COLOR, headline: `${right} of ${qs.length} right`,
    stats: [[`${right}/${qs.length}`, 'Right'], [String(right * 100), 'Score'], [String(qs.length - right), 'To practise']],
    xp: right * 12, missed: [...new Set(missed)], again: () => blocQuiz(), back: () => openAtlas(env),
  });
  show();
}
