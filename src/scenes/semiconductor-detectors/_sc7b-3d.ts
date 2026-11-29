/**
 * Private helpers of track W7-sc-b (sc.walkthrough-its3-heavyflavour, sc.testbeam): small vector maths, camera clipping
 * planes that follow the orbit radius (so a figure can zoom from 0.5 m down to 100 µm), a view-aligned scale bar and
 * helpers for thin tubes that keep a constant on-screen thickness. Not a scene (leading underscore); no window access at top level.
 */
import type * as THREE from 'three';
import type { Anchor, Stage3D, V3 } from '../shared/orbit';

export type V = V3;
export const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
export const nrm = (a: V): V => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp3 = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Two unit vectors perpendicular to d (and to each other). */
export function perp(d: V): [V, V] {
  const ref: V = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = nrm(cross(d, ref));
  return [u, cross(d, u)];
}
/** Camera angles (orbit convention: x = sinθ·sinφ, y = cosθ, z = sinθ·cosφ) for a view direction (target → camera). */
export function viewAngles(v: V): { az: number; polar: number } {
  const n = nrm(v);
  return { az: Math.atan2(n[0], n[2]), polar: Math.acos(Math.max(-1, Math.min(1, n[1]))) };
}
export const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export const seg01 = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));

/** Near/far planes proportional to the orbit radius (call before every render). */
export function fitClip(st: Stage3D) {
  const r = st.orbit.pose.radius;
  const near = r * 0.02;
  const far = r * 90;
  const c = st.camera;
  if (Math.abs(c.near - near) > near * 0.01 || Math.abs(c.far - far) > far * 0.01) {
    c.near = near;
    c.far = far;
    c.updateProjectionMatrix();
  }
}

/** Unit vectors of the camera frame (right, up) for the current orbit pose. */
export function camFrame(st: Stage3D): { right: V; up: V; pos: V; vh: number; vw: number } {
  const p = st.orbit.pose;
  const sp = Math.sin(p.polar);
  const dir: V = [sp * Math.sin(p.az), Math.cos(p.polar), sp * Math.cos(p.az)];
  const f = mul(dir, -1);
  const right = nrm(cross(f, [0, 1, 0]));
  const up = cross(right, f);
  const vh = 2 * p.radius * Math.tan((st.camera.fov * Math.PI) / 360);
  return { right, up, pos: add(p.target, mul(dir, p.radius)), vh, vw: vh * (st.size.w / st.size.h) };
}

const NICE = [1, 2, 5];
/** Largest 1-2-5 length (mm) not above `max`. */
export function niceLen(max: number): number {
  const e = Math.floor(Math.log10(max));
  let best = 10 ** e;
  for (const m of NICE) if (m * 10 ** e <= max) best = m * 10 ** e;
  return best;
}
export const fmtLen = (f: (v: number, o?: Intl.NumberFormatOptions) => string, mm: number) =>
  mm < 1 ? `${f(mm * 1000, { maximumFractionDigits: 0 })} µm` : `${f(mm, { maximumFractionDigits: 0 })} mm`;

export interface ScaleBar {
  update(): void;
  setVisible(on: boolean): void;
  setCorner(c: 'bl' | 'br'): void;
  readonly anchor: Anchor;
  /** Current length in mm. */
  readonly mm: number;
  dispose(): void;
}
/** A view-aligned scale bar (2 ticks + line) in a corner of the view, recomputed from the orbit radius every frame. */
export function createScaleBar(
  st: Stage3D,
  T: typeof THREE,
  color: THREE.Color,
  fmt: (v: number, o?: Intl.NumberFormatOptions) => string,
  corner: 'bl' | 'br' = 'br',
): ScaleBar {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(18), 3));
  const lines = new T.LineSegments(g, new T.LineBasicMaterial({ color }));
  lines.frustumCulled = false;
  st.scene.add(lines);
  const anchor = st.hud.anchor('', [0, 0, 0], { align: 'center', mono: true, dy: -11 });
  let on = true;
  let mm = 1;
  return {
    get anchor() {
      return anchor;
    },
    get mm() {
      return mm;
    },
    setCorner(c) {
      corner = c;
    },
    setVisible(v) {
      on = v;
      lines.visible = v;
      if (!v) anchor.alpha = 0;
    },
    update() {
      if (!on) return;
      const cf = camFrame(st);
      mm = niceLen(cf.vw * 0.2);
      const tgt = st.orbit.pose.target;
      const sx = corner === 'br' ? 1 : -1;
      const mx = cf.vw * 0.5 * 0.9;
      const my = cf.vh * 0.5 * 0.84;
      const end = add(add(tgt, mul(cf.right, sx * mx)), mul(cf.up, -my));
      const a = sx > 0 ? sub(end, mul(cf.right, mm)) : end;
      const b = sx > 0 ? end : add(end, mul(cf.right, mm));
      const t = mul(cf.up, cf.vh * 0.012);
      const pa = g.getAttribute('position') as THREE.BufferAttribute;
      const pts = [a, b, sub(a, t), add(a, t), sub(b, t), add(b, t)];
      pts.forEach((p, i) => pa.setXYZ(i, p[0], p[1], p[2]));
      pa.needsUpdate = true;
      anchor.pos = lerp3(a, b, 0.5);
      anchor.el.textContent = fmtLen(fmt, mm);
      anchor.alpha = 0.85;
    },
    dispose() {
      st.scene.remove(lines);
      g.dispose();
      (lines.material as THREE.Material).dispose();
    },
  };
}

/** Round (or ring) sprite texture for constant-size screen-space points (hits, vertices). */
export function dotTexture(T: typeof THREE, ring = false): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.strokeStyle = '#fff';
  g.beginPath();
  if (ring) {
    g.lineWidth = 8;
    g.arc(32, 32, 26, 0, Math.PI * 2);
    g.stroke();
  } else {
    g.arc(32, 32, 30, 0, Math.PI * 2);
    g.fill();
  }
  return new T.CanvasTexture(c);
}
