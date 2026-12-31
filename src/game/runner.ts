import * as THREE from 'three';
import type { Question } from '../content/types';
import { gateTexture } from './gateTexture';

export interface RunStats {
  index: number;
  total: number;
  score: number;
  combo: number;
  bestCombo: number;
  hearts: number;
  correct: number;
  focus: number; // 0..1
  focusing: boolean;
  progress: number; // 0..1 how close the gates are
  timeLeft: number; // seconds, Blitz only
  bossHp: number;
  bossMax: number;
}

/** How a run plays. The game variants (Blitz, Survival, Fact or Fake, Boss Battle) are presets of this. */
export interface RunMode {
  hearts: number;
  /** Stop time on a miss to show the explanation. Off in Blitz, where it would break the clock. */
  freezeOnWrong: boolean;
  /** Seconds on the clock (Blitz). Right/wrong answers add or remove time. */
  timeLimit?: number;
  timeRight?: number;
  timeWrong?: number;
  /** Multiplies reading time. Lower is harder. */
  readK: number;
  /** Each combo step shortens reading time by this fraction (Survival), down to 55%. */
  readDecay?: number;
  /** Extra speed per combo step. */
  ramp: number;
  /** Boss Battle: the guardian's hit points. */
  bossHp?: number;
}

export const NORMAL_MODE: RunMode = { hearts: 3, freezeOnWrong: true, readK: 1, ramp: 0.7 };

export interface RunCallbacks {
  onQuestion(q: Question, stats: RunStats): void;
  onAnswer(q: Question, chosen: number, correct: boolean, stats: RunStats): void;
  onHud(stats: RunStats): void;
  onEnd(stats: RunStats, cleared: boolean): void;
}

type Phase = 'idle' | 'gap' | 'gates' | 'paused' | 'ended';
interface Bolt { mesh: THREE.Mesh; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; onHit: () => void }
const BOSS_POS = new THREE.Vector3(0, 27, -135);
const BOSS_SCALE = 1.3;
type Face = 'idle' | 'angry' | 'hurt' | 'smug' | 'defeated';

const LANE_W = 2.25;
const PLAYER_Z = 0;
const TRACK_LEN = 260;
const RING_GAP = 13;

interface Gate { group: THREE.Group; panels: THREE.Mesh[]; frames: THREE.Mesh[]; q: Question }
interface Orb { mesh: THREE.Mesh; lane: number; alive: boolean }

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export class Runner {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(62, 1, 0.1, 400);
  private clock = new THREE.Clock();

  private accent = new THREE.Color('#38e1ff');
  private trackTex!: THREE.CanvasTexture;
  private trackMat!: THREE.MeshBasicMaterial;
  private rings: THREE.Mesh[] = [];
  private ringMat!: THREE.MeshBasicMaterial;
  private laneLines: THREE.Mesh[] = [];
  private player = new THREE.Group();
  private shell!: THREE.Mesh;
  private playerLight = new THREE.PointLight('#38e1ff', 18, 14, 1.6);

  private particles!: THREE.Points;
  private pPos!: Float32Array;
  private pVel!: Float32Array;
  private pLife!: Float32Array;
  private pCol!: Float32Array;
  private pNext = 0;
  private readonly P_MAX = 900;

  private phase: Phase = 'idle';
  private next: () => Question | undefined = () => undefined;
  private mode: RunMode = NORMAL_MODE;
  private endPending: { t: number; cleared: boolean } | null = null;
  private boss: THREE.Group | null = null;
  private bossCore!: THREE.Mesh;
  private bossShell!: THREE.Mesh;
  private bossHit = 0;
  private bossFace: THREE.Group | null = null;
  private faceNow: Face = 'idle';
  private faceUntil = 0; // seconds of a passing expression (hurt, smug) left
  private blink = 0;
  private bolts: Bolt[] = [];
  private cb: RunCallbacks | null = null;
  private gate: Gate | null = null;
  private orbs: Orb[] = [];
  private lanes = 4;
  private laneTarget = 1.5;
  private playerX = 0;
  private speed = 7;
  private phaseT = 0;
  private gateStartZ = -100;
  private shake = 0;
  private flash: { el: HTMLElement | null; t: number } = { el: null, t: 0 };
  private focusHeld = false;
  private camDist = 6.4;
  private camY = 3.6;

  stats: RunStats = this.freshStats(0);

  constructor(canvas: HTMLCanvasElement, flashEl: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.flash.el = flashEl;
    this.build();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.renderer.setAnimationLoop(() => this.tick());
  }

  private freshStats(total: number): RunStats {
    const m = this.mode;
    return { index: 0, total, score: 0, combo: 0, bestCombo: 0, hearts: m.hearts, correct: 0, focus: 0.6, focusing: false, progress: 0,
      timeLeft: m.timeLimit ?? 0, bossHp: m.bossHp ?? 0, bossMax: m.bossHp ?? 0 };
  }

  // ---------- scene ----------
  private build() {
    const s = this.scene;
    s.background = new THREE.Color('#050816');
    s.fog = new THREE.Fog('#050816', 40, 170);
    s.add(new THREE.HemisphereLight('#6a7dff', '#0a0a20', 1.2));

    // Scrolling grid floor
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    this.trackTex = new THREE.CanvasTexture(c);
    this.trackTex.wrapS = this.trackTex.wrapT = THREE.RepeatWrapping;
    this.trackTex.repeat.set(4, TRACK_LEN / 6);
    this.trackMat = new THREE.MeshBasicMaterial({ map: this.trackTex, transparent: true });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(26, TRACK_LEN), this.trackMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.z = -TRACK_LEN / 2 + 20;
    s.add(floor);

    // Tunnel rings
    this.ringMat = new THREE.MeshBasicMaterial({ color: this.accent, transparent: true, opacity: 0.55 });
    const ringGeo = new THREE.TorusGeometry(11, 0.07, 6, 64);
    for (let z = 10; z > -TRACK_LEN + 20; z -= RING_GAP) {
      const r = new THREE.Mesh(ringGeo, this.ringMat);
      r.position.set(0, 3, z);
      r.scale.y = 0.62;
      this.rings.push(r);
      s.add(r);
    }

    // Stars
    const starGeo = new THREE.BufferGeometry();
    const sp = new Float32Array(1500 * 3);
    for (let i = 0; i < 1500; i++) {
      const a = Math.random() * Math.PI * 2, rr = 30 + Math.random() * 90;
      sp[i * 3] = Math.cos(a) * rr;
      sp[i * 3 + 1] = Math.abs(Math.sin(a) * rr) * 0.7 + 4;
      sp[i * 3 + 2] = -Math.random() * 300;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    s.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: '#aab8ff', size: 0.35, fog: false })));

    // Player: a glowing core inside a spinning wire shell
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#7fefff', emissiveIntensity: 2.2 }),
    );
    this.shell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.62, 1),
      new THREE.MeshBasicMaterial({ color: this.accent, wireframe: true, transparent: true, opacity: 0.8 }),
    );
    this.player.add(core, this.shell, this.playerLight);
    this.player.position.set(0, 0.9, PLAYER_Z);
    s.add(this.player);

    // Particle pool (bursts + trail)
    const g = new THREE.BufferGeometry();
    this.pPos = new Float32Array(this.P_MAX * 3);
    this.pVel = new Float32Array(this.P_MAX * 3);
    this.pLife = new Float32Array(this.P_MAX);
    this.pCol = new Float32Array(this.P_MAX * 3);
    for (let i = 0; i < this.P_MAX; i++) this.pPos[i * 3 + 1] = -999;
    g.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.pCol, 3));
    this.particles = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.12, map: dotTexture(), alphaTest: 0.01, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.particles.frustumCulled = false;
    s.add(this.particles);

    this.camera.position.set(0, this.camY, this.camDist);
    this.camera.lookAt(0, 1.4, -18);
    this.setAccent('#38e1ff');
    this.setLanes(4);
  }

  private drawGrid(color: string) {
    const c = this.trackTex.image as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = 'rgba(5,8,22,0.96)';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 256, 256);
    ctx.globalAlpha = 0.15;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(128, 0); ctx.lineTo(128, 256); ctx.moveTo(0, 128); ctx.lineTo(256, 128); ctx.stroke();
    ctx.globalAlpha = 1;
    this.trackTex.needsUpdate = true;
  }

  setAccent(hex: string) {
    this.accent.set(hex);
    this.ringMat.color.set(hex);
    (this.shell.material as THREE.MeshBasicMaterial).color.set(hex);
    this.playerLight.color.set(hex);
    this.laneLines.forEach((l) => (l.material as THREE.MeshBasicMaterial).color.set(hex));
    this.drawGrid(hex);
  }

  private setLanes(n: number) {
    this.lanes = n;
    this.laneLines.forEach((l) => this.scene.remove(l));
    this.laneLines = [];
    const geo = new THREE.BoxGeometry(0.05, 0.02, TRACK_LEN);
    for (let i = 0; i <= n; i++) {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: this.accent, transparent: true, opacity: 0.6 }));
      m.position.set((i - n / 2) * LANE_W, 0.02, -TRACK_LEN / 2 + 20);
      this.laneLines.push(m);
      this.scene.add(m);
    }
  }

  private laneX(i: number) { return (i - (this.lanes - 1) / 2) * LANE_W; }

  private resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    // Pull the camera back until every lane fits, so portrait phones work too.
    const a = w / h;
    this.camera.fov = a < 0.8 ? 72 : 62;
    const halfSpan = 2 * LANE_W + 1.1;
    const tanH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * a;
    this.camDist = Math.max(6.4, halfSpan / tanH);
    this.camY = 3.6 + (this.camDist - 6.4) * 0.25;
    this.camera.updateProjectionMatrix();
  }

  // ---------- input ----------
  nudge(dir: number) {
    if (this.phase === 'idle' || this.phase === 'ended' || this.phase === 'paused') return;
    this.laneTarget = THREE.MathUtils.clamp(Math.round(this.laneTarget) + dir, 0, this.lanes - 1);
  }
  setLane(i: number) {
    if (this.phase === 'idle' || this.phase === 'ended' || this.phase === 'paused') return;
    this.laneTarget = THREE.MathUtils.clamp(i, 0, this.lanes - 1);
  }
  /** Map a screen x (0..1) to the lane under it at the gate line. */
  laneFromScreen(nx: number) {
    const v = new THREE.Vector3((nx * 2 - 1), 0, 0.5).unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const t = (0.9 - this.camera.position.y) / dir.y;
    const x = this.camera.position.x + dir.x * t;
    return Math.round(x / LANE_W + (this.lanes - 1) / 2);
  }
  setFocus(on: boolean) { this.focusHeld = on; }

  // ---------- run flow ----------
  /** questions: a fixed list, or a function that hands out the next question (endless modes). */
  start(questions: Question[] | (() => Question | undefined), cb: RunCallbacks, mode: RunMode = NORMAL_MODE) {
    this.clearGate();
    this.clearExtras();
    if (Array.isArray(questions)) { const q = [...questions]; this.next = () => q.shift(); }
    else this.next = questions;
    this.mode = mode;
    this.cb = cb;
    this.stats = this.freshStats(Array.isArray(questions) ? questions.length : 0);
    this.speed = 12;
    this.endPending = null;
    if (mode.bossHp) this.buildBoss();
    this.enter('gap');
  }

  stop() {
    this.clearGate();
    this.clearExtras();
    this.endPending = null;
    this.phase = 'idle';
    this.cb = null;
  }

  private clearExtras() {
    this.orbs.forEach((o) => this.scene.remove(o.mesh));
    this.orbs = [];
    this.bolts.forEach((b) => this.dropBolt(b));
    this.bolts = [];
    if (this.boss) {
      this.scene.remove(this.boss);
      this.boss.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
      this.boss = null;
      this.bossFace = null;
    }
  }

  private dropBolt(b: Bolt) {
    this.scene.remove(b.mesh);
    b.mesh.geometry.dispose();
    (b.mesh.material as THREE.Material).dispose();
  }

  // ---------- boss ----------
  private buildBoss() {
    const g = new THREE.Group();
    this.bossCore = new THREE.Mesh(
      new THREE.DodecahedronGeometry(6.5, 0),
      new THREE.MeshBasicMaterial({ color: '#b388ff', fog: false, toneMapped: false }),
    );
    this.bossShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(12, 1),
      new THREE.MeshBasicMaterial({ color: '#ff4dd2', wireframe: true, transparent: true, opacity: 0.7, fog: false }),
    );
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(17, 0.35, 8, 64),
      new THREE.MeshBasicMaterial({ color: '#ff4dd2', transparent: true, opacity: 0.6, fog: false }),
    );
    this.bossFace = new THREE.Group();
    this.bossFace.position.z = 6.2;
    g.add(this.bossCore, this.bossShell, halo, this.bossFace);
    g.position.copy(BOSS_POS);
    this.boss = g;
    this.scene.add(g);
    this.faceUntil = 0;
    this.setFace('idle');
  }

  /** The Guardian's face: dark strokes drawn over the glowing core, emoji style. */
  private setFace(f: Face) {
    const face = this.bossFace;
    if (!face) return;
    this.faceNow = f;
    face.children.forEach((c) => { const m = c as THREE.Mesh; m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
    face.clear();
    const ink = f === 'hurt' ? '#ffffff' : '#14052a';
    const mat = () => new THREE.MeshBasicMaterial({ color: ink, fog: false, depthTest: false, toneMapped: false });
    const stroke = (pts: [number, number][], r = 0.32) => {
      const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)));
      const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, r, 6, false), mat());
      m.renderOrder = 10;
      face.add(m);
    };
    const dot = (x: number, y: number, rx: number, ry: number) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 24), mat());
      m.position.set(x, y, 0); m.scale.set(rx, ry, 1); m.renderOrder = 10; m.name = 'eye';
      face.add(m);
    };
    const E = 2.1, EY = 1.4; // eye spacing and height
    if (f === 'idle') {
      dot(-E, EY, 0.75, 1.05); dot(E, EY, 0.75, 1.05);
      stroke([[-2.2, -1.6], [-1, -2.3], [1, -2.3], [2.2, -1.6]]);
    } else if (f === 'angry') {
      dot(-E, EY - 0.2, 0.75, 0.8); dot(E, EY - 0.2, 0.75, 0.8);
      stroke([[-3.3, 3.0], [-1, 2.0]], 0.38); stroke([[3.3, 3.0], [1, 2.0]], 0.38);
      stroke([[-2.2, -2.5], [-1, -1.8], [1, -1.8], [2.2, -2.5]]);
    } else if (f === 'hurt') {
      stroke([[-3, 2.3], [-1.4, 1.4], [-3, 0.5]], 0.34); stroke([[3, 2.3], [1.4, 1.4], [3, 0.5]], 0.34);
      stroke([[-2.4, -2.0], [-1.6, -1.5], [-0.8, -2.0], [0, -1.5], [0.8, -2.0], [1.6, -1.5], [2.4, -2.0]], 0.28);
    } else if (f === 'smug') {
      stroke([[-3, 1.2], [-2.1, 2.1], [-1.2, 1.2]], 0.34); stroke([[1.2, 1.2], [2.1, 2.1], [3, 1.2]], 0.34);
      stroke([[-2.8, -1.0], [-1.6, -2.6], [0, -3.0], [1.6, -2.6], [2.8, -1.0]], 0.36);
      stroke([[-2.8, -1.0], [0, -1.4], [2.8, -1.0]], 0.2);
    } else {
      for (const sx of [-1, 1]) { stroke([[sx * E - 0.9, EY + 0.9], [sx * E + 0.9, EY - 0.9]], 0.32); stroke([[sx * E - 0.9, EY - 0.9], [sx * E + 0.9, EY + 0.9]], 0.32); }
      const o = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.3, 8, 24), mat());
      o.position.set(0, -2.1, 0); o.renderOrder = 10; face.add(o);
    }
  }

  /** A passing expression, then back to the resting one. */
  private flashFace(f: Face, secs: number) {
    if (this.faceNow === 'defeated') return;
    this.setFace(f);
    this.faceUntil = secs;
  }

  private fire(from: THREE.Vector3, to: THREE.Vector3, hex: string, dur: number, onHit: () => void) {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), new THREE.MeshBasicMaterial({ color: hex, fog: false, toneMapped: false }));
    mesh.position.copy(from);
    this.scene.add(mesh);
    this.bolts.push({ mesh, from: from.clone(), to: to.clone(), t: 0, dur, onHit });
  }

  /** End after a short beat so the last hit or the clock's final second can be seen. */
  private finish(cleared: boolean, delay = 1.1) {
    if (this.endPending || this.phase === 'ended') return;
    this.clearGate();
    this.endPending = { t: delay, cleared };
    this.enter('gap');
  }

  resume() {
    if (this.phase !== 'paused') return;
    this.afterAnswer();
  }

  private enter(p: Phase) { this.phase = p; this.phaseT = 0; }

  private spawnGate(q: Question) {
    this.setLanes(q.options.length);
    this.laneTarget = THREE.MathUtils.clamp(Math.round(this.laneTarget), 0, this.lanes - 1);
    const group = new THREE.Group();
    const panels: THREE.Mesh[] = [];
    const frames: THREE.Mesh[] = [];
    const postGeo = new THREE.BoxGeometry(0.12, 2.1, 0.12);
    q.options.forEach((opt, i) => {
      const x = this.laneX(i);
      const tex = gateTexture(i, opt, '#' + this.accent.getHexString());
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(2.08, 1.3),
        new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, fog: false, toneMapped: false }),
      );
      panel.position.set(x, 2.75, 0);
      const fm = new THREE.MeshBasicMaterial({ color: this.accent });
      const l = new THREE.Mesh(postGeo, fm); l.position.set(x - 1.0, 1.05, 0);
      const r = new THREE.Mesh(postGeo, fm); r.position.set(x + 1.0, 1.05, 0);
      group.add(panel, l, r);
      panels.push(panel);
      frames.push(l, r);
    });
    // Reading time scales with how much there is to read, and with the mode.
    const words = (q.q + ' ' + q.options.join(' ')).split(/\s+/).length;
    const decay = Math.max(0.55, 1 - (this.mode.readDecay ?? 0) * this.stats.combo);
    const readSec = THREE.MathUtils.clamp(3 + words * 0.14, 4.5, 9) * this.mode.readK * decay;
    this.gateStartZ = -Math.min(readSec * this.speed, 165);
    group.position.z = this.gateStartZ;
    this.scene.add(group);
    this.gate = { group, panels, frames, q };

    // A few knowledge orbs between you and the gates refill Focus.
    for (let k = 0; k < 3; k++) {
      const lane = Math.floor(Math.random() * this.lanes);
      const mesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.26, 0),
        new THREE.MeshBasicMaterial({ color: '#ffd166' }),
      );
      mesh.position.set(this.laneX(lane), 0.9, this.gateStartZ * (0.3 + k * 0.17));
      this.scene.add(mesh);
      this.orbs.push({ mesh, lane, alive: true });
    }
  }

  private clearGate() {
    if (!this.gate) return;
    this.scene.remove(this.gate.group);
    this.gate.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        const mat = m.material as THREE.MeshBasicMaterial;
        mat.map?.dispose();
        mat.dispose();
        if (m.geometry.type === 'PlaneGeometry') m.geometry.dispose();
      }
    });
    this.gate = null;
  }

  private resolve() {
    const g = this.gate!;
    const chosen = THREE.MathUtils.clamp(Math.round(this.playerX / LANE_W + (this.lanes - 1) / 2), 0, this.lanes - 1);
    const correct = chosen === g.q.answer;
    const st = this.stats;
    const m = this.mode;
    st.index++;
    if (correct) {
      st.correct++;
      st.combo++;
      st.bestCombo = Math.max(st.bestCombo, st.combo);
      st.score += 100 + 25 * Math.min(st.combo - 1, 8);
      this.speed = Math.min(12 + st.combo * m.ramp, m.ramp > 0.7 ? 26 : 21);
      if (m.timeLimit) st.timeLeft += m.timeRight ?? 0;
      if (this.boss && st.bossHp > 0) {
        st.bossHp--;
        const last = st.bossHp === 0;
        this.fire(new THREE.Vector3(this.playerX, 1.2, PLAYER_Z - 1), this.boss.position, '#5cff9d', 0.55, () => {
          this.bossHit = 0.3;
          if (last) this.setFace('defeated'); else this.flashFace('hurt', 1.1);
          this.burst(this.boss!.position.x, this.boss!.position.y, this.boss!.position.z, '#5cff9d', last ? 200 : 120);
          if (last) {
            // Let the defeated face show for a moment before it bursts.
            const b = this.boss;
            setTimeout(() => {
              if (!this.boss || this.boss !== b) return; // a new run has started since
              this.burst(this.boss.position.x, this.boss.position.y, this.boss.position.z, '#ffffff', 600);
              this.boss.visible = false;
              this.screenFlash('rgba(255,255,255,0.5)');
            }, 700);
          }
        });
        if (st.bossHp === m.bossHp! / 2) this.enrage();
      }
      this.burst(this.laneX(chosen), 2.9, g.panels[chosen].position.z + g.group.position.z, '#5cff9d', 140);
      this.screenFlash('rgba(92,255,157,0.25)');
    } else {
      st.combo = 0;
      if (!m.timeLimit) st.hearts--;
      else st.timeLeft = Math.max(0, st.timeLeft - (m.timeWrong ?? 0));
      this.speed = 12;
      if (this.boss) {
        this.flashFace('smug', 1.8);
        this.fire(this.boss.position, new THREE.Vector3(this.playerX, 1, PLAYER_Z), '#ff4d6d', 0.45, () => { this.shake = 0.6; });
      }
      this.shake = 0.5;
      this.burst(this.laneX(chosen), 2.9, g.group.position.z, '#ff4d6d', 90);
      this.burst(this.laneX(g.q.answer), 2.9, g.group.position.z, '#5cff9d', 50);
      this.screenFlash('rgba(255,60,90,0.35)');
    }
    this.clearGate();
    this.cb?.onAnswer(g.q, chosen, correct, { ...st });
    if (correct || !m.freezeOnWrong) this.afterAnswer();
    else this.enter('paused');
  }

  private enrage() {
    (this.bossCore.material as THREE.MeshBasicMaterial).color.set('#ff4d6d');
    (this.bossShell.material as THREE.MeshBasicMaterial).color.set('#ffb347');
    this.mode = { ...this.mode, readK: this.mode.readK * 0.8 };
    if (this.faceUntil <= 0) this.setFace('angry');
  }

  private afterAnswer() {
    const st = this.stats;
    if (this.boss && st.bossHp <= 0) return this.finish(true, 1.6);
    if (st.hearts <= 0) return this.finish(false, this.mode.freezeOnWrong ? 0 : 0.8);
    if (this.mode.timeLimit && st.timeLeft <= 0) return this.finish(true, 0.6);
    this.enter('gap');
  }

  // ---------- fx ----------
  private emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, col: THREE.Color, life: number) {
    const i = this.pNext;
    this.pNext = (this.pNext + 1) % this.P_MAX;
    this.pPos.set([x, y, z], i * 3);
    this.pVel.set([vx, vy, vz], i * 3);
    this.pCol.set([col.r, col.g, col.b], i * 3);
    this.pLife[i] = life;
  }

  private burst(x: number, y: number, z: number, hex: string, n: number) {
    const col = new THREE.Color(hex);
    for (let k = 0; k < n; k++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2, sp = 3 + Math.random() * 7;
      this.emit(x, y, z, Math.cos(a) * Math.cos(b) * sp, Math.sin(b) * sp, Math.sin(a) * Math.cos(b) * sp, col, 0.8 + Math.random() * 0.6);
    }
  }

  private screenFlash(css: string) {
    if (!this.flash.el) return;
    this.flash.el.style.background = css;
    this.flash.el.style.opacity = '1';
    this.flash.t = 0.35;
  }

  // ---------- loop ----------
  private tick() {
    const rawDt = Math.min(this.clock.getDelta(), 0.05);
    const st = this.stats;
    const running = this.phase === 'gap' || this.phase === 'gates';

    // Focus: hold to slow time while reading. Costs focus energy.
    st.focusing = running && this.focusHeld && st.focus > 0.01;
    if (st.focusing) st.focus = Math.max(0, st.focus - rawDt * 0.3);
    const timeScale = this.phase === 'paused' ? 0.05 : st.focusing ? 0.35 : 1;
    const dt = rawDt * timeScale;
    const t = this.clock.elapsedTime;

    const worldSpeed = this.phase === 'idle' || this.phase === 'ended' ? 6 : this.speed;
    const move = worldSpeed * dt;

    this.trackTex.offset.y += move / 6;
    for (const r of this.rings) {
      r.position.z += move;
      if (r.position.z > 12) r.position.z -= this.rings.length * RING_GAP;
    }
    this.ringMat.opacity = st.focusing ? 0.9 : 0.55;

    // Player
    if (this.phase === 'idle') this.laneTarget = (this.lanes - 1) / 2 + Math.sin(t * 0.6) * 0.8;
    const targetX = this.laneX(this.laneTarget);
    this.playerX += (targetX - this.playerX) * Math.min(1, rawDt * 12);
    this.player.position.x = this.playerX;
    this.player.position.y = 0.9 + Math.sin(t * 3) * 0.08;
    this.player.rotation.z = (targetX - this.playerX) * -0.15;
    this.shell.rotation.x += rawDt * 1.4;
    this.shell.rotation.y += rawDt * 2.1;
    if (Math.random() < 0.9) {
      this.emit(this.playerX + (Math.random() - 0.5) * 0.3, this.player.position.y, PLAYER_Z + 0.4,
        0, (Math.random() - 0.5) * 0.4, 2 + worldSpeed * 0.3, this.accent, 0.5);
    }

    // Phases
    this.phaseT += dt;
    if (this.endPending) {
      this.endPending.t -= rawDt;
      if (this.endPending.t <= 0) {
        const { cleared } = this.endPending;
        this.endPending = null;
        this.enter('ended');
        this.cb?.onEnd({ ...st }, cleared);
      }
    } else if (this.phase === 'gap' && this.phaseT > 0.9) {
      const q = this.next();
      if (!q) this.finish(st.hearts > 0, 0);
      else {
        this.spawnGate(q);
        this.enter('gates');
        this.cb?.onQuestion(q, { ...st });
      }
    }
    // Blitz clock runs on real time, so holding Focus still costs seconds.
    if (this.mode.timeLimit && running && !this.endPending) {
      st.timeLeft = Math.max(0, st.timeLeft - rawDt);
      if (st.timeLeft <= 0) this.finish(true, 0.6);
    }
    if (this.phase === 'gates' && this.gate) {
      this.gate.group.position.z += move;
      st.progress = 1 - this.gate.group.position.z / this.gateStartZ;
      // Far away the answer signs float high, big and spread out so they can be
      // read early; they glide down onto their gates as they arrive.
      // Scale with distance so they stay a little larger than their close-up screen size.
      const dist = PLAYER_Z - this.gate.group.position.z;
      const k = Math.max(1, (1.1 * (dist + this.camDist)) / (this.camDist + 8));
      const near = Math.round(this.playerX / LANE_W + (this.lanes - 1) / 2);
      const pulse = 1 + Math.sin(t * 6) * 0.05;
      this.gate.panels.forEach((p, i) => {
        p.position.x = this.laneX(i) * k;
        p.position.y = 2.75 + (k - 1) * 1.1;
        p.scale.setScalar(k * (i === near ? 1.1 * pulse : 1));
      });
      if (this.gate.group.position.z >= PLAYER_Z) this.resolve();
    }

    // Orbs
    for (const o of this.orbs) {
      if (!o.alive) continue;
      if (this.phase !== 'paused') o.mesh.position.z += move;
      o.mesh.rotation.y += rawDt * 3;
      if (Math.abs(o.mesh.position.z - PLAYER_Z) < 0.7 && Math.abs(o.mesh.position.x - this.playerX) < 1.0) {
        o.alive = false;
        st.focus = Math.min(1, st.focus + 0.22);
        st.score += 10;
        this.burst(o.mesh.position.x, 0.9, PLAYER_Z, '#ffd166', 30);
      } else if (o.mesh.position.z > 8) o.alive = false;
      if (!o.alive) this.scene.remove(o.mesh);
    }
    this.orbs = this.orbs.filter((o) => o.alive);

    // Boss and bolts
    if (this.boss) {
      const angry = st.bossHp <= st.bossMax / 2;
      // Portrait screens show less sky above the gates, so the Guardian floats lower there.
      const baseY = this.camera.aspect < 0.8 ? 17 : BOSS_POS.y;
      this.boss.position.y = baseY + Math.sin(t * (angry ? 2.2 : 1.2)) * 1.2;
      this.boss.position.x = Math.sin(t * (angry ? 0.9 : 0.5)) * 8;
      this.bossShell.rotation.x += rawDt * (angry ? 1.6 : 0.6);
      this.bossShell.rotation.y += rawDt * (angry ? 2.0 : 0.8);
      this.bossCore.rotation.y -= rawDt * 1.2;
      this.bossHit = Math.max(0, this.bossHit - rawDt);
      this.boss.scale.setScalar(BOSS_SCALE * (1 + this.bossHit * 0.5));
      // Expressions: passing ones wear off; the resting face is calm, then angry from half HP.
      if (this.faceUntil > 0) {
        this.faceUntil -= rawDt;
        if (this.faceUntil <= 0 && this.faceNow !== 'defeated') this.setFace(angry ? 'angry' : 'idle');
      }
      if (this.bossFace) {
        // A little wobble so the face feels alive, and a blink every few seconds.
        this.bossFace.rotation.z = Math.sin(t * (angry ? 3 : 1.5)) * (this.faceNow === 'hurt' ? 0.25 : 0.06);
        this.blink -= rawDt;
        if (this.blink < -3 - Math.random() * 2) this.blink = 0.14;
        const shut = this.blink > 0 && (this.faceNow === 'idle' || this.faceNow === 'angry');
        this.bossFace.children.forEach((c) => { if (c.name === 'eye') c.scale.y = shut ? 0.08 : this.faceNow === 'angry' ? 0.8 : 1.05; });
      }
    }
    for (const b of this.bolts) {
      b.t += rawDt / b.dur;
      b.mesh.position.lerpVectors(b.from, b.to, Math.min(1, b.t));
      b.mesh.position.y += Math.sin(Math.min(1, b.t) * Math.PI) * 3;
      if (Math.random() < 0.8) this.emit(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z, 0, 0, 0, (b.mesh.material as THREE.MeshBasicMaterial).color, 0.35);
      if (b.t >= 1) { this.dropBolt(b); b.onHit(); }
    }
    this.bolts = this.bolts.filter((b) => b.t < 1);

    // Particles
    for (let i = 0; i < this.P_MAX; i++) {
      if (this.pLife[i] <= 0) continue;
      this.pLife[i] -= rawDt;
      const j = i * 3;
      this.pPos[j] += this.pVel[j] * rawDt;
      this.pPos[j + 1] += this.pVel[j + 1] * rawDt;
      this.pPos[j + 2] += this.pVel[j + 2] * rawDt + move;
      this.pVel[j + 1] -= 4 * rawDt;
      const f = Math.max(0, 1 - rawDt * 1.5);
      this.pCol[j] *= f; this.pCol[j + 1] *= f; this.pCol[j + 2] *= f;
      if (this.pLife[i] <= 0) this.pPos[j + 1] = -999;
    }
    this.particles.geometry.attributes.position.needsUpdate = true;
    this.particles.geometry.attributes.color.needsUpdate = true;

    // Camera: gentle follow + shake + focus zoom
    const baseZ = this.camDist;
    this.shake = Math.max(0, this.shake - rawDt);
    const sh = this.shake * 0.5;
    this.camera.position.x += (this.playerX * 0.35 - this.camera.position.x) * Math.min(1, rawDt * 4) + (Math.random() - 0.5) * sh;
    this.camera.position.y = this.camY + (Math.random() - 0.5) * sh;
    this.camera.position.z += ((st.focusing ? baseZ - 1.2 : baseZ) - this.camera.position.z) * Math.min(1, rawDt * 3);
    this.camera.lookAt(this.playerX * 0.2, 1.4, -18);

    if (this.flash.el && this.flash.t > 0) {
      this.flash.t -= rawDt;
      if (this.flash.t <= 0) this.flash.el.style.opacity = '0';
    }

    // Re-check the phase: the run may have ended (and the results screen replaced the HUD) during this frame.
    const p = this.phase as Phase;
    if (p === 'gap' || p === 'gates' || p === 'paused') this.cb?.onHud(st);
    this.renderer.render(this.scene, this.camera);
  }
}
