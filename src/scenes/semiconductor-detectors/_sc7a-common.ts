/**
 * Private helpers for track W7-sc-a (sc.walkthrough-hybrid, sc.walkthrough-maps, sc.walkthrough-lgad): the 3D walkthroughs
 * that go from a whole silicon detector down to one pixel / pad. Not a scene (leading underscore); no window/document access
 * at module top level.
 *
 *  - Layer       : a group whose materials fade together (opacity = base × level).
 *  - ZoomRig     : detector group ↔ micro group. The micro group (one pixel cell, in its own unit, e.g. 10 µm) sits at the focus
 *                  point F at its TRUE size relative to the detector. zoom(k) scales the whole world by k about F, so a camera
 *                  at a fixed distance sees the module grow into the cell (a continuous zoom: the camera near/far planes of
 *                  createStage3D stay usable). k is eased in log space with the orbit's own time constant.
 *  - shadedBox / shade : flat-shaded geometry by vertex colours (no lights: same look on light and dark panels).
 *  - dotTexture  : round sprite for THREE.Points (electrons, holes).
 *  - overlay     : one 2D canvas over the stage for insets (plots stay 2D, shared/plot.ts).
 *  - scaleBar    : HUD bar with a real length at the depth of the orbit target ("size label" of plan rule 4).
 */
import * as THREE from 'three';
import type { SceneContext } from '../shared/types';
import type { Stage3D, V3 } from '../shared/orbit';
import { dprCap } from '../../lib/device';

export type { V3 };

export const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
/** Gumbel(0, 1) variate: a cheap Landau-like skewed fluctuation (long tail to high charge). */
export const gumbel = (rnd: () => number) => -Math.log(-Math.log(Math.min(1 - 1e-9, Math.max(1e-9, rnd()))));

/** Fading group: all registered materials scale their opacity with `level`. */
export class Layer {
  group = new THREE.Group();
  level = 1;
  private mats: [THREE.Material, number][] = [];
  m<M extends THREE.Material>(m: M, base = 1, depthWrite = true): M {
    m.transparent = true;
    m.depthWrite = depthWrite;
    m.opacity = base * this.level;
    this.mats.push([m, base]);
    return m;
  }
  set(v: number) {
    this.level = v;
    for (const [m, b] of this.mats) m.opacity = b * v;
    this.group.visible = v > 0.004;
  }
}

/** Flat shading baked into vertex colours from the face normals (light from upper front left). */
export function shade(geo: THREE.BufferGeometry, lo = 0.6): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const L = new THREE.Vector3(-0.35, 0.85, 0.4).normalize();
  const col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const d = n.getX(i) * L.x + n.getY(i) * L.y + n.getZ(i) * L.z;
    const f = lo + (1 - lo) * Math.max(0, d) + 0.08 * Math.max(0, -d);
    col[3 * i] = col[3 * i + 1] = col[3 * i + 2] = Math.min(1, f);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (g !== geo) geo.dispose();
  return g;
}
export const shadedBox = (w: number, h: number, d: number, lo?: number) => shade(new THREE.BoxGeometry(w, h, d), lo);
export const basic = (color: THREE.Color, shaded = true) => new THREE.MeshBasicMaterial({ color, vertexColors: shaded });

/** Box outline (12 edges) as one LineSegments. */
export function edges(geo: THREE.BufferGeometry, mat: THREE.Material) {
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), mat);
  return e;
}

/** Round dot sprite for PointsMaterial.map (alphaTest cuts the corners). */
export function dotTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 32;
  const g = cv.getContext('2d')!;
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(16, 16, 14, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(cv);
  return t;
}
export function points(n: number, color: THREE.Color, size: number, tex: THREE.Texture, ring = false) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(-1e4), 3));
  const mat = new THREE.PointsMaterial({ color, size, sizeAttenuation: false, map: tex, alphaTest: 0.5, transparent: true, depthWrite: false });
  void ring;
  const p = new THREE.Points(geo, mat);
  p.frustumCulled = false;
  return p;
}

/** Detector group + micro group with a continuous zoom about the focus point F. */
export class ZoomRig {
  k = 1;
  K = 1;
  readonly F: THREE.Vector3;
  readonly q: THREE.Quaternion;
  constructor(
    public det: THREE.Object3D,
    public micro: THREE.Object3D,
    F: V3,
    q: THREE.Quaternion,
    /** Size of one micro unit in detector units (true scale). */
    public m0: number,
  ) {
    this.F = new THREE.Vector3(...F);
    this.q = q.clone();
    this.micro.quaternion.copy(this.q);
    this.apply(1);
  }
  apply(k: number) {
    this.k = k;
    this.det.scale.setScalar(k);
    this.det.position.copy(this.F).multiplyScalar(1 - k);
    this.micro.position.copy(this.F);
    this.micro.scale.setScalar(this.m0 * k);
  }
  /** Ease toward K (log space). true while moving. */
  step(dt: number, reduced: boolean) {
    if (reduced || dt <= 0) {
      if (reduced) this.apply(this.K);
      return false;
    }
    const a = Math.log(this.k);
    const b = Math.log(this.K);
    if (Math.abs(a - b) < 1e-4) {
      if (this.k !== this.K) this.apply(this.K);
      return false;
    }
    this.apply(Math.exp(a + (b - a) * (1 - Math.exp(-dt / 0.45))));
    return true;
  }
  /** Micro-local point → world, at zoom k (default: the target zoom K, for camera poses). */
  toWorld(p: V3, k = this.K): V3 {
    const v = new THREE.Vector3(...p).multiplyScalar(this.m0 * k).applyQuaternion(this.q).add(this.F);
    return [v.x, v.y, v.z];
  }
  /** Detector point → world at zoom k. */
  detWorld(p: V3, k = this.K): V3 {
    return [this.F.x + (p[0] - this.F.x) * k, this.F.y + (p[1] - this.F.y) * k, this.F.z + (p[2] - this.F.z) * k];
  }
}

/** 2D overlay canvas for insets. begin() sizes, clears and returns the context in CSS pixels. */
export function overlay(ctx: SceneContext) {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
  ctx.container.appendChild(cv);
  const g = cv.getContext('2d')!;
  return {
    g,
    begin(w: number, h: number) {
      const dpr = dprCap();
      const W = Math.round(w * dpr);
      const H = Math.round(h * dpr);
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      return g;
    },
    /** Panel behind an inset (theme background, slightly see-through, hairline frame). */
    panel(x: number, y: number, w: number, h: number, bg: string, fg: string, a = 1) {
      g.save();
      g.globalAlpha = 0.9 * a;
      g.fillStyle = bg;
      g.fillRect(x, y, w, h);
      g.globalAlpha = 0.25 * a;
      g.strokeStyle = fg;
      g.lineWidth = 1;
      g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      g.restore();
    },
    dispose: () => cv.remove(),
  };
}

/** Real length → "50 µm", "1.3 mm", "20 cm", "1 m". */
export function fmtLen(m: number, F: (v: number) => string) {
  if (m >= 1) return `${F(m)} m`;
  if (m >= 0.01) return `${F(Math.round(m * 1000) / 10)} cm`;
  if (m >= 1e-3) return `${F(Math.round(m * 1e4) / 10)} mm`;
  return `${F(Math.round(m * 1e7) / 10)} µm`;
}

/** HUD scale bar (bottom right). update(st, worldPerMetre) each frame. */
export function scaleBar(st: Stage3D, F: (v: number) => string) {
  const el = st.hud.fixed('right:14px;bottom:12px;text-align:center', true);
  const bar = document.createElement('div');
  const lab = document.createElement('div');
  bar.style.cssText = 'height:5px;border:1px solid currentColor;border-top:none;margin:0 auto 2px;opacity:.75';
  el.append(lab, bar);
  let last = '';
  return {
    el,
    update(worldPerMetre: number, show = true) {
      el.style.display = show ? '' : 'none';
      if (!show) return;
      const d = st.orbit.pose.radius;
      const pxPerWorld = st.size.h / (2 * d * Math.tan(((st.camera.fov * Math.PI) / 180) / 2));
      const pxPerM = pxPerWorld * worldPerMetre;
      const target = 70 / pxPerM; // metres for ~70 px
      const e = Math.floor(Math.log10(target));
      let L = 10 ** e;
      for (const m of [1, 2, 5, 10]) if (m * 10 ** e <= target * 1.45) L = m * 10 ** e;
      const px = Math.round(L * pxPerM);
      const key = `${px}|${L}`;
      if (key === last) return;
      last = key;
      bar.style.width = `${px}px`;
      lab.textContent = fmtLen(L, F);
    },
  };
}

/** Segment from a to b as a thin cylinder (lines are 1 px in WebGL). */
export function rod(a: V3, b: V3, r: number, mat: THREE.Material, seg = 8) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const len = A.distanceTo(B);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg, 1), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}

/** Polyline as LineSegments-free THREE.Line with a draw range for growing tracks. */
export function polyline(pts: V3[], mat: THREE.Material) {
  const g = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
  const l = new THREE.Line(g, mat);
  l.frustumCulled = false;
  return l;
}

/** Uniform random point on a sphere direction etc. Box–Muller normal. */
export const normal = (rnd: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-12, rnd()))) * Math.cos(2 * Math.PI * rnd());

/** CSS colour of a THREE.Color (for HUD text). */
export const css = (c: THREE.Color) => `#${c.getHexString()}`;
