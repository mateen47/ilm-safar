/**
 * A pannable, zoomable SVG map. Shapes come pre-projected from public/atlas/*.json (see scripts/atlas/build-maps.mjs).
 * One finger drags the map, two fingers (or the wheel, or the +/- buttons) zoom, and a tap without movement picks a place.
 */
export interface Shape {
  id: string;
  n: string;
  d: string;
  c: [number, number];
  /** Main-part bounding box [x0, y0, x1, y1]; used to zoom and to spot places too small to tap. */
  b?: [number, number, number, number];
  /** Not playable: drawn as context only. */
  x?: 1;
  dis?: 1;
}
export interface Pin { id: string; xy: [number, number]; label?: string }
/** A line feature such as a river (pre-projected path). */
export interface Line { id: string; n: string; d: string }
type Box = [number, number, number, number]; // x, y, w, h

const NS = 'http://www.w3.org/2000/svg';
const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
};
/** A place smaller than this (in map units at full view) gets a round tap target. */
const TINY = 9;

export class MapView {
  readonly root: HTMLDivElement;
  readonly svg: SVGSVGElement;
  private land: SVGGElement;
  private dots: SVGGElement;
  private pinsG: SVGGElement;
  private labels: SVGGElement;
  private linesG: SVGGElement;
  private lineEls = new Map<string, SVGPathElement>();
  private shapes = new Map<string, Shape>();
  private paths = new Map<string, SVGPathElement>();
  private dotEls = new Map<string, SVGCircleElement>();
  private view: Box;
  private full: Box;
  onTap: (id: string | null, pt: [number, number], screen: [number, number]) => void = () => {};

  constructor(host: HTMLElement, opts: { w: number; h: number; shapes: Shape[]; context?: Shape[]; disputed?: { d: string; label: string }; fit?: Box }) {
    this.full = [0, 0, opts.w, opts.h];
    this.view = opts.fit ?? this.full;
    this.root = document.createElement('div');
    this.root.className = 'amap';
    this.svg = el('svg', { preserveAspectRatio: 'xMidYMid meet' });
    const defs = el('defs');
    defs.innerHTML = `<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill="rgba(255,209,102,.10)"/><line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,209,102,.55)" stroke-width="1.6"/></pattern>`;
    this.svg.append(defs);
    const ctx = el('g', { class: 'am-ctx' });
    for (const s of opts.context ?? []) ctx.append(el('path', { d: s.d, 'data-ctx': s.n }));
    this.land = el('g', { class: 'am-land' });
    for (const s of opts.shapes) {
      this.shapes.set(s.id, s);
      const p = el('path', { d: s.d, 'data-id': s.id, class: s.x ? 'off' : '' });
      if (s.dis) p.setAttribute('class', 'dis');
      this.paths.set(s.id, p);
      this.land.append(p);
    }
    if (opts.disputed) this.land.append(el('path', { d: opts.disputed.d, class: 'dis', 'data-dis': opts.disputed.label }));
    this.dots = el('g', { class: 'am-dots' });
    for (const s of opts.shapes) {
      if (s.x || !s.b || Math.max(s.b[2] - s.b[0], s.b[3] - s.b[1]) > TINY) continue;
      const c = el('circle', { cx: s.c[0], cy: s.c[1], r: 4, 'data-id': s.id });
      this.dotEls.set(s.id, c);
      this.dots.append(c);
    }
    this.linesG = el('g', { class: 'am-rivers' });
    this.pinsG = el('g', { class: 'am-pins' });
    this.labels = el('g', { class: 'am-labels' });
    this.svg.append(ctx, this.land, this.linesG, this.dots, this.pinsG, this.labels);
    const zoom = document.createElement('div');
    zoom.className = 'am-zoom';
    zoom.innerHTML = '<button data-z="in" aria-label="Zoom in">+</button><button data-z="out" aria-label="Zoom out">−</button><button data-z="fit" aria-label="Fit">⤢</button>';
    zoom.addEventListener('click', (e) => {
      const z = (e.target as HTMLElement).closest('button')?.dataset.z;
      if (z === 'in') this.zoomBy(1 / 1.6);
      else if (z === 'out') this.zoomBy(1.6);
      else if (z === 'fit') this.setView(this.home);
    });
    this.root.append(this.svg, zoom);
    host.append(this.root);
    this.home = this.view;
    this.bind();
    this.apply();
    new ResizeObserver(() => this.apply()).observe(this.root);
  }

  private home: Box;

  // ---------------- view ----------------
  /** Zoom to fit these places (their main parts), with some room around them. */
  fit(ids: string[], pad = 0.12, minW = 60) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const id of ids) {
      const s = this.shapes.get(id); if (!s) continue;
      const b = s.b ?? [s.c[0] - 5, s.c[1] - 5, s.c[0] + 5, s.c[1] + 5];
      x0 = Math.min(x0, b[0]); y0 = Math.min(y0, b[1]); x1 = Math.max(x1, b[2]); y1 = Math.max(y1, b[3]);
    }
    if (!isFinite(x0)) return;
    let w = Math.max(minW, x1 - x0), h = Math.max(minW * 0.6, y1 - y0);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    w *= 1 + pad * 2; h *= 1 + pad * 2;
    this.home = this.clamp([cx - w / 2, cy - h / 2, w, h]);
    this.setView(this.home);
  }
  private setView(b: Box, animate = true) {
    const from = this.view, to = this.clamp(b);
    if (!animate || matchMedia('(prefers-reduced-motion: reduce)').matches) { this.view = to; this.apply(); return; }
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / 320), e = 1 - (1 - k) ** 3;
      this.view = from.map((v, i) => v + (to[i] - v) * e) as Box;
      this.apply();
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  private clamp([x, y, w, h]: Box): Box {
    const [, , W, H] = this.full;
    w = Math.min(Math.max(w, 12), W * 1.1); h = Math.min(Math.max(h, 8), H * 1.3);
    x = Math.min(Math.max(x, -w * 0.4), W - w * 0.6); y = Math.min(Math.max(y, -h * 0.4), H - h * 0.6);
    return [x, y, w, h];
  }
  /** Map units per screen pixel for the current view. */
  private upp() {
    const r = this.svg.getBoundingClientRect();
    if (!r.width || !r.height) return 1;
    return Math.max(this.view[2] / r.width, this.view[3] / r.height);
  }
  private apply() {
    this.svg.setAttribute('viewBox', this.view.map((v) => v.toFixed(2)).join(' '));
    const u = this.upp();
    this.svg.style.setProperty('--u', String(u));
    // Zoom level 1-3, so crowded labels (small cities) can appear only once there is room for them.
    const ratio = this.full[2] / this.view[2];
    this.root.dataset.z = ratio > 3.2 ? '3' : ratio > 1.7 ? '2' : '1';
    // Round targets stay a finger wide on screen; they hide once the real shape is big enough to tap.
    for (const [id, c] of this.dotEls) {
      const b = this.shapes.get(id)!.b!;
      const px = Math.max(b[2] - b[0], b[3] - b[1]) / u;
      // smaller when zoomed out (many tiny islands on screen), finger-sized once zoomed in
      const zoomed = this.full[2] / this.view[2];
      c.setAttribute('r', ((zoomed > 2.5 ? Math.max(7, 11 - px / 3) : 4.5) * u).toFixed(2));
      c.style.display = px > 26 ? 'none' : '';
    }
    for (const t of this.labels.querySelectorAll<SVGGElement>('g')) t.setAttribute('transform', `translate(${t.dataset.x} ${t.dataset.y}) scale(${u})`);
    for (const t of this.pinsG.querySelectorAll<SVGGElement>('g')) t.setAttribute('transform', `translate(${t.dataset.x} ${t.dataset.y}) scale(${u})`);
    this.queueDeclutter();
  }
  private dq = 0;
  private queueDeclutter() {
    if (this.dq) return;
    this.dq = requestAnimationFrame(() => { this.dq = 0; this.declutter(); });
  }
  /** Hide labels that would overlap a more important one; zooming in brings them back. */
  private declutter() {
    const gs = [...this.labels.querySelectorAll<SVGGElement>('g')];
    if (gs.length < 2) { gs.forEach((g) => (g.style.visibility = '')); return; }
    const boxes = gs.map((g) => ({ g, p: Number(g.dataset.p || 0), r: g.getBoundingClientRect() })).sort((a, b) => b.p - a.p);
    const kept: DOMRect[] = [];
    for (const { g, r } of boxes) {
      const hit = kept.some((k) => r.left < k.right + 2 && r.right > k.left - 2 && r.top < k.bottom && r.bottom > k.top);
      g.style.visibility = hit ? 'hidden' : '';
      if (!hit) kept.push(r);
    }
  }
  private zoomBy(f: number, at?: [number, number]) {
    const [x, y, w, h] = this.view;
    const [ax, ay] = at ?? [x + w / 2, y + h / 2];
    this.view = this.clamp([ax - (ax - x) * f, ay - (ay - y) * f, w * f, h * f]);
    this.apply();
  }
  /** Screen point -> map units. */
  toMap(cx: number, cy: number): [number, number] {
    const m = this.svg.getScreenCTM();
    if (!m) return [0, 0];
    const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
    return [p.x, p.y];
  }

  // ---------------- input ----------------
  private bind() {
    const pts = new Map<number, [number, number]>();
    let moved = 0, start: [number, number] = [0, 0], pinch0 = 0;
    this.svg.addEventListener('pointerdown', (e) => {
      try { this.svg.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) { moved = 0; start = [e.clientX, e.clientY]; }
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; }
    });
    this.svg.addEventListener('pointermove', (e) => {
      const prev = pts.get(e.pointerId); if (!prev) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) {
        moved = Math.max(moved, Math.hypot(e.clientX - start[0], e.clientY - start[1]));
        if (moved < 6) return;
        const u = this.upp();
        this.view = this.clamp([this.view[0] - (e.clientX - prev[0]) * u, this.view[1] - (e.clientY - prev[1]) * u, this.view[2], this.view[3]]);
        this.apply();
      } else if (pts.size === 2) {
        const [a, b] = [...pts.values()];
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch0 > 0 && d > 0) this.zoomBy(pinch0 / d, this.toMap((a[0] + b[0]) / 2, (a[1] + b[1]) / 2));
        pinch0 = d;
      }
    });
    const up = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (pts.size === 0 && moved < 6) this.onTap(this.idAt(e.clientX, e.clientY), this.toMap(e.clientX, e.clientY), [e.clientX, e.clientY]);
      if (pts.size === 0) pinch0 = 0;
    };
    this.svg.addEventListener('pointerup', up);
    this.svg.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); moved = 99; });
    this.svg.addEventListener('wheel', (e) => { e.preventDefault(); this.zoomBy(e.deltaY > 0 ? 1.2 : 1 / 1.2, this.toMap(e.clientX, e.clientY)); }, { passive: false });
  }
  /** The playable place under a screen point, if any. Round targets win over the shapes under them. */
  idAt(cx: number, cy: number): string | null {
    for (const e of document.elementsFromPoint(cx, cy)) {
      if (!this.svg.contains(e)) continue;
      const id = (e as Element).getAttribute('data-id');
      if (id && !this.shapes.get(id)?.x) return id;
    }
    return null;
  }
  /** True if the point is over this map at all (for drops that miss every place). */
  over(cx: number, cy: number) { const r = this.svg.getBoundingClientRect(); return cx >= r.left && cx <= r.right && cy >= r.top && cy <= r.bottom; }

  // ---------------- marks ----------------
  shape(id: string) { return this.shapes.get(id); }
  mark(id: string, cls: string, on = true) {
    this.paths.get(id)?.classList.toggle(cls, on);
    this.dotEls.get(id)?.classList.toggle(cls, on);
  }
  clearMarks(...cls: string[]) {
    for (const p of [...this.paths.values(), ...this.dotEls.values()]) p.classList.remove(...cls);
  }
  flash(id: string, cls: string, ms = 900) {
    this.mark(id, cls);
    window.setTimeout(() => this.mark(id, cls, false), ms);
  }
  /** A text label pinned to a place (or a point); it keeps its screen size while zooming. */
  label(key: string, text: string, at: [number, number], cls = '', prio = 0) {
    this.unlabel(key);
    const g = el('g', { 'data-k': key, class: cls });
    g.dataset.x = String(at[0]); g.dataset.y = String(at[1]); g.dataset.p = String(prio);
    const t = el('text', { 'text-anchor': 'middle', y: 4 });
    t.textContent = text;
    g.append(t);
    this.labels.append(g);
    this.apply();
  }
  /** Label a place at its centre. Bigger places win when labels collide, unless `prio` says otherwise. */
  labelPlace(id: string, cls = '', text?: string, prio?: number) {
    const s = this.shapes.get(id); if (!s) return;
    const area = s.b ? (s.b[2] - s.b[0]) * (s.b[3] - s.b[1]) : 0;
    this.label(id, text ?? s.n, s.c, cls, prio ?? area);
  }
  unlabel(key: string) { this.labels.querySelector(`[data-k="${CSS.escape(key)}"]`)?.remove(); }
  clearLabels() { this.labels.replaceChildren(); }
  pin(p: Pin, cls = '') {
    const g = el('g', { class: `pin ${cls}`, 'data-k': p.id });
    g.dataset.x = String(p.xy[0]); g.dataset.y = String(p.xy[1]);
    g.innerHTML = `<circle r="6"/>${p.label ? `<text x="10" y="4">${p.label.replace(/[<&]/g, '')}</text>` : ''}`;
    this.pinsG.append(g);
    this.apply();
    return g;
  }
  line(a: [number, number], b: [number, number], cls = 'am-line') {
    const l = el('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], class: cls });
    this.pinsG.prepend(l);
  }
  clearPins() { this.pinsG.replaceChildren(); }
  /** The tappable pin (class `tap`) nearest to a screen point, within a finger's reach. */
  pinAt(cx: number, cy: number, reachPx = 24): string | null {
    const [x, y] = this.toMap(cx, cy), reach = reachPx * this.upp();
    let best: string | null = null, bd = reach;
    for (const g of this.pinsG.querySelectorAll<SVGGElement>('g.tap')) {
      const d = Math.hypot(Number(g.dataset.x) - x, Number(g.dataset.y) - y);
      if (d < bd) { bd = d; best = g.dataset.k ?? null; }
    }
    return best;
  }
  /** Add or replace the text next to a pin. */
  pinText(id: string, text: string) {
    const g = this.pinsG.querySelector(`[data-k="${CSS.escape(id)}"]`); if (!g) return;
    g.querySelector('text')?.remove();
    const t = el('text', { x: 10, y: 4 }); t.textContent = text; g.append(t);
  }
  /** Fill a place with its own colour (for maps with several groups, such as the sides in a war). */
  paint(id: string, color: string | null) {
    for (const e of [this.paths.get(id), this.dotEls.get(id)]) {
      if (!e) continue;
      if (color) { e.style.setProperty('--pc', color); e.classList.add('paint'); } else e.classList.remove('paint');
    }
  }
  pinMark(id: string, cls: string, on = true) { this.pinsG.querySelector(`[data-k="${CSS.escape(id)}"]`)?.classList.toggle(cls, on); }

  // ---------------- lines (rivers) ----------------
  setLines(lines: Line[]) {
    this.linesG.replaceChildren(); this.lineEls.clear();
    for (const l of lines) {
      const g = el('g');
      const vis = el('path', { d: l.d, class: 'vis' });
      g.append(vis, el('path', { d: l.d, class: 'hit', 'data-rv': l.id }));
      this.lineEls.set(l.id, vis);
      this.linesG.append(g);
    }
  }
  /** The line under a screen point (lines have a wide invisible edge so they are easy to tap). */
  lineAt(cx: number, cy: number): string | null {
    for (const e of document.elementsFromPoint(cx, cy)) { const id = e.getAttribute('data-rv'); if (id && this.svg.contains(e)) return id; }
    return null;
  }
  lineMark(id: string, cls: string, on = true) { this.lineEls.get(id)?.classList.toggle(cls, on); }
  clearLineMarks(...cls: string[]) { for (const p of this.lineEls.values()) p.classList.remove(...cls); }
  /** A point half-way along the line, for its label. */
  lineMid(id: string): [number, number] | null {
    const p = this.lineEls.get(id); if (!p) return null;
    const q = p.getPointAtLength(p.getTotalLength() * 0.5);
    return [q.x, q.y];
  }
  /** Zoom so the whole line is in view. */
  fitLine(id: string, pad = 0.15) {
    const p = this.lineEls.get(id); if (!p) return;
    const b = p.getBBox();
    const w = Math.max(40, b.width) * (1 + pad * 2), h = Math.max(30, b.height) * (1 + pad * 2);
    this.setView([b.x + b.width / 2 - w / 2, b.y + b.height / 2 - h / 2, w, h]);
  }
  /** Make this box the starting view (what ⤢ returns to) and zoom to it. */
  fitBox(b: [number, number, number, number]) { this.home = this.clamp(b); this.setView(this.home); }
  /** Zoom to a box, or back to the starting view; the ⤢ button still returns to the start. */
  reset(box?: [number, number, number, number]) { this.setView(box ?? this.home); }
  get homeBox(): [number, number, number, number] { return [...this.home] as [number, number, number, number]; }
}
