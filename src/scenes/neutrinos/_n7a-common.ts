/**
 * Shared helpers for the wave-7 neutrino 3D walkthroughs of track W7-nu-a (nu.radiochem, nu.ibd, nu.lartpc).
 * Private module (leading underscore: not registered as a scene).
 *
 *   camera tween   : log-radius zoom between two OrbitPoses (scale changes are camera moves, rule 4), keeps the destination in
 *                    frame while zooming, adjusts near/far to the current radius so metres and nanometres both render;
 *   overlay        : a 2D canvas over the 3D stage for plots (rule 6) and formulas ($…$ via drawRichLabel);
 *   fade groups    : opacity of every material of a group scaled together (cross-fades, no ghosting);
 *   small builders : instanced spheres, line segments, soft flash sprites, Fibonacci sphere points;
 *   sampling       : Poisson / exponential draws for the "new event" controls.
 */
import type * as THREE_NS from 'three';
import type { SceneContext, SceneTheme } from '../shared/types';
import type { OrbitPose, Stage3D, V3 } from '../shared/orbit';
import { drawRichLabel } from '../shared/math-label';
import { dprCap } from '../../lib/device';

type T3 = typeof THREE_NS;

export const sstep = (u: number) => {
  const x = Math.min(1, Math.max(0, u));
  return x * x * (3 - 2 * x);
};
export const win = (t: number, t0: number, t1: number) => sstep((t - t0) / Math.max(1e-6, t1 - t0));

// ------------------------------------------------------------------------------------------------ camera

export interface CamTween {
  /** Travel to `p` over `dur` s (log radius), starting after `delay` s. immediate = jump. */
  to(p: OrbitPose, o?: { dur?: number; delay?: number; immediate?: boolean }): void;
  /** Call from the stage tick: keeps near/far matched to the radius; true while travelling. */
  tick(dt: number): boolean;
  readonly busy: boolean;
  /** Pause / resume with the scene (call from SceneInstance.setActive). */
  setActive(a: boolean): void;
  dispose(): void;
}

/**
 * The tween runs on its own rAF loop and drives the orbit with goTo(pose, true) each frame. It must not run inside the stage's
 * tick: goTo() wakes the stage loop, and waking it from inside its own step schedules a second frame callback every frame.
 */
export function createCamTween(st: Stage3D, reduced: boolean): CamTween {
  let from: OrbitPose | null = null;
  let goal: OrbitPose | null = null;
  let t = 0;
  let dur = 1.2;
  let delay = 0;
  let lastR = -1;
  let raf = 0;
  let last = 0;
  let active = false;
  const clip = () => {
    const r = st.orbit.pose.radius;
    if (Math.abs(r - lastR) / Math.max(1e-9, lastR) < 0.04) return;
    lastR = r;
    st.camera.near = Math.max(1e-4, r * 0.004);
    st.camera.far = r * 60 + 50;
    st.camera.updateProjectionMatrix();
  };
  const copy = (p: OrbitPose): OrbitPose => ({ az: p.az, polar: p.polar, radius: p.radius, target: [...p.target] as V3 });
  const step = (dt: number) => {
    if (!from || !goal) return false;
    t += dt;
    if (t < delay) return true;
    const u = sstep((t - delay) / dur);
    const r0 = from.radius;
    const r1 = goal.radius;
    const r = Math.exp(Math.log(r0) + (Math.log(r1) - Math.log(r0)) * u);
    // target offset shrinks with the radius, so the destination stays in view during a deep zoom
    const k = Math.abs(r0 - r1) > 1e-6 ? (r - r1) / (r0 - r1) : 1 - u;
    const tg: V3 = [0, 1, 2].map((i) => goal!.target[i] + (from!.target[i] - goal!.target[i]) * k) as V3;
    st.orbit.goTo({ az: from.az + (goal.az - from.az) * u, polar: from.polar + (goal.polar - from.polar) * u, radius: r, target: tg }, true);
    clip();
    if (u >= 1) {
      from = goal = null;
      return false;
    }
    return true;
  };
  const frame = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (step(dt) && active) raf = requestAnimationFrame(frame);
  };
  const kick = () => {
    if (raf || !active || !goal) return;
    last = 0;
    raf = requestAnimationFrame(frame);
  };
  return {
    to(p, o = {}) {
      if (o.immediate || reduced) {
        from = goal = null;
        st.orbit.goTo(p, true);
        clip();
        return;
      }
      from = copy(st.orbit.pose);
      goal = copy(p);
      // unwrap the azimuth so the camera never spins the long way round
      while (goal.az - from.az > Math.PI) goal.az -= 2 * Math.PI;
      while (goal.az - from.az < -Math.PI) goal.az += 2 * Math.PI;
      t = 0;
      dur = o.dur ?? 1.2;
      delay = o.delay ?? 0;
      kick();
    },
    tick() {
      clip();
      return !!goal;
    },
    get busy() {
      return !!goal;
    },
    setActive(a) {
      active = a;
      if (a) kick();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    dispose() {
      active = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}

// ------------------------------------------------------------------------------------------------ overlay (2D plots)

export interface Overlay {
  g: CanvasRenderingContext2D;
  /** Clear and size for the panel; returns the 2D context in CSS px. */
  begin(w: number, h: number): CanvasRenderingContext2D;
  dispose(): void;
}

export function createOverlay(ctx: SceneContext): Overlay {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
  ctx.container.appendChild(cv);
  const g = cv.getContext('2d')!;
  return {
    g,
    begin(w, h) {
      const dpr = dprCap();
      const W = Math.max(1, Math.round(w * dpr));
      const H = Math.max(1, Math.round(h * dpr));
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      return g;
    },
    dispose() {
      cv.remove();
    },
  };
}

const MONO = "'JetBrains Mono Variable', ui-monospace, monospace";

/** Text (with optional $…$) on the overlay. */
export function otext(g: CanvasRenderingContext2D, s: string, x: number, y: number, o: { color: string; align?: 'left' | 'center' | 'right'; alpha?: number; mono?: boolean; size?: number; baseline?: 'middle' | 'top' | 'bottom' | 'alphabetic' }) {
  g.save();
  g.globalAlpha *= o.alpha ?? 0.9;
  g.fillStyle = o.color;
  drawRichLabel(g, s, x, y, { size: o.size ?? (o.mono ? 11 : 12), family: o.mono ? MONO : undefined, align: o.align ?? 'left', baseline: o.baseline ?? 'middle', color: o.color });
  g.restore();
}

/** Plain background under an inset plot (no border, no radius: a figure within the figure). */
export function panel(g: CanvasRenderingContext2D, th: SceneTheme, x: number, y: number, w: number, h: number, a = 0.88) {
  g.save();
  g.globalAlpha *= a;
  g.fillStyle = th.bg;
  g.fillRect(x, y, w, h);
  g.restore();
}

export function oline(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, width = 1, alpha = 1, dash: number[] = []) {
  g.save();
  g.globalAlpha *= alpha;
  g.strokeStyle = color;
  g.lineWidth = width;
  g.setLineDash(dash);
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
  g.restore();
}

// ------------------------------------------------------------------------------------------------ fading groups

export interface Fader {
  /** Register every material below `root` (call after building). */
  add(root: THREE_NS.Object3D): void;
  /** 0..1; hides the group at 0. */
  set(a: number): void;
  /** Change one registered material's own opacity (the group alpha is applied on top). */
  base(m: THREE_NS.Material, v: number): void;
  readonly alpha: number;
}

export function createFader(group: THREE_NS.Object3D): Fader {
  const mats: { m: THREE_NS.Material & { opacity: number }; base: number }[] = [];
  let alpha = 1;
  return {
    add(root) {
      root.traverse((o) => {
        const mm = (o as THREE_NS.Mesh).material as (THREE_NS.Material & { opacity: number }) | (THREE_NS.Material & { opacity: number })[] | undefined;
        if (!mm) return;
        for (const m of Array.isArray(mm) ? mm : [mm]) {
          if (mats.some((x) => x.m === m)) continue;
          m.transparent = true;
          mats.push({ m, base: m.opacity });
        }
      });
    },
    set(a) {
      alpha = a;
      group.visible = a > 0.01;
      for (const x of mats) x.m.opacity = x.base * a;
    },
    base(m, v) {
      const x = mats.find((q) => q.m === m);
      if (x) {
        x.base = v;
        x.m.opacity = v * alpha;
      }
    },
    get alpha() {
      return alpha;
    },
  };
}

// ------------------------------------------------------------------------------------------------ builders

export function segs(T: T3, pts: number[], color: THREE_NS.Color, opacity = 1): THREE_NS.LineSegments {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const l = new T.LineSegments(g, new T.LineBasicMaterial({ color, transparent: true, opacity }));
  l.frustumCulled = false;
  return l;
}

/** Polyline as line segments. */
export function polyPts(p: V3[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < p.length; i++) out.push(...p[i - 1], ...p[i]);
  return out;
}

/** Circle of radius r in the plane spanned by unit vectors u, v around c. */
export function circlePts(c: V3, u: V3, v: V3, r: number, n = 48): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    for (const a of [a0, a1]) out.push(c[0] + r * (u[0] * Math.cos(a) + v[0] * Math.sin(a)), c[1] + r * (u[1] * Math.cos(a) + v[1] * Math.sin(a)), c[2] + r * (u[2] * Math.cos(a) + v[2] * Math.sin(a)));
  }
  return out;
}

/** The 12 edges of an axis-aligned box. */
export function boxEdges(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): number[] {
  const P = (x: number, y: number, z: number) => [x, y, z];
  const c = [P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)];
  const e = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
  return e.flatMap((i) => c[i]);
}

export function instSpheres(T: T3, n: number, r: number, color: THREE_NS.Color, opacity = 1, seg = 10): THREE_NS.InstancedMesh {
  const m = new T.InstancedMesh(new T.SphereGeometry(r, seg, Math.max(4, Math.round(seg * 0.6))), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity }), Math.max(1, n));
  m.frustumCulled = false;
  const col = color.clone();
  for (let i = 0; i < m.count; i++) m.setColorAt(i, col);
  return m;
}

const _m4 = { m: null as THREE_NS.Matrix4 | null };
export function setInst(T: T3, m: THREE_NS.InstancedMesh, i: number, p: V3, s = 1) {
  const mm = _m4.m ?? (_m4.m = new T.Matrix4());
  mm.makeScale(s, s, s);
  mm.setPosition(p[0], p[1], p[2]);
  m.setMatrixAt(i, mm);
}

/** Soft round sprite texture (white; tint with the material colour). Caller disposes. */
export function softTexture(T: T3, soft = 0.35): THREE_NS.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(soft, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new T.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

/** A light flash (scintillation, avalanche): additive on dark ground, normal blending on light (O12). */
export function flashSprite(T: T3, tex: THREE_NS.Texture, color: THREE_NS.Color, dark: boolean, size: number): THREE_NS.Sprite {
  const s = new T.Sprite(new T.SpriteMaterial({ map: tex, color, transparent: true, opacity: 0, depthWrite: false, blending: dark ? T.AdditiveBlending : T.NormalBlending }));
  s.scale.set(size, size, size);
  return s;
}

/** n points spread evenly over a sphere (Fibonacci lattice). */
export function fibSphere(n: number, r: number): V3[] {
  const out: V3[] = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const rr = Math.sqrt(1 - y * y);
    const a = i * ga;
    out.push([r * rr * Math.cos(a), r * y, r * rr * Math.sin(a)]);
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ sampling

export function poisson(rnd: () => number, mean: number): number {
  if (mean > 40) return Math.max(0, Math.round(mean + Math.sqrt(mean) * gauss(rnd)));
  const L = Math.exp(-mean);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rnd();
  } while (p > L);
  return k - 1;
}
export const expo = (rnd: () => number, mean: number) => -mean * Math.log(1 - rnd() * 0.999999);
export function gauss(rnd: () => number) {
  const u = Math.max(1e-9, rnd());
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
}

export const v3 = {
  add: (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k],
  len: (a: V3) => Math.hypot(a[0], a[1], a[2]),
  norm: (a: V3): V3 => {
    const n = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / n, a[1] / n, a[2] / n];
  },
  lerp: (a: V3, b: V3, u: number): V3 => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u],
  dot: (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
};

/** Random unit vector. */
export function randDir(rnd: () => number): V3 {
  const z = 2 * rnd() - 1;
  const a = rnd() * Math.PI * 2;
  const r = Math.sqrt(1 - z * z);
  return [r * Math.cos(a), z, r * Math.sin(a)];
}

/** Point along a polyline at arc length s (clamped). */
export function alongPath(p: V3[], s: number): V3 {
  let rem = Math.max(0, s);
  for (let i = 1; i < p.length; i++) {
    const d = v3.len(v3.sub(p[i], p[i - 1]));
    if (rem <= d) return v3.lerp(p[i - 1], p[i], d > 0 ? rem / d : 1);
    rem -= d;
  }
  return p[p.length - 1];
}
export const pathLen = (p: V3[]) => p.slice(1).reduce((s, q, i) => s + v3.len(v3.sub(q, p[i])), 0);
