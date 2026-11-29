/**
 * Shared helpers for the two wave-7 heavy-ion 3D walkthroughs (hi.walkthrough-collider, hi.walkthrough-fixed-target).
 *
 *  - trackLines: many tracks merged into ONE LineSegments geometry with a small shader. Every vertex carries its flight
 *    time (ns), a colour and the track's p_T; uniforms uT (clock), uCut (p_T cut) and uOp (opacity) hide what has not
 *    been reached yet / is below the cut, so a whole Pb–Pb event grows from the vertex in one draw call.
 *  - fatTrack: a 2 px Line2 for the few highlighted tracks; grows with the clock via instanceCount.
 *  - overlay: a 2D canvas over the stage for insets (plots stay 2D: plot.ts / math-label.ts).
 *  - scale bar in the HUD (pixels per metre at the orbit target), viridis LUT that avoids the white/black ends.
 */
import type * as THREE_NS from 'three';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { interpolateViridis } from 'd3';
import type { SceneContext } from '../shared/types';
import { dprCap } from '../../lib/device';

type T3 = typeof THREE_NS;
export type P3 = [number, number, number];

export interface TrackPath {
  pts: P3[];
  /** Flight time at each point, ns. */
  ts: number[];
  col: THREE_NS.Color;
  /** Value compared with the cut uniform (p_T for the collider, unused = 99 for others). */
  cut: number;
}

const VS = `
attribute float aT; attribute float aCut; attribute vec3 aCol;
varying float vT; varying float vCut; varying vec3 vCol;
void main(){ vT=aT; vCut=aCut; vCol=aCol; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;
const FS = `
uniform float uT; uniform float uCut; uniform float uOp;
varying float vT; varying float vCut; varying vec3 vCol;
void main(){ if(vT>uT||vCut<uCut) discard; gl_FragColor=vec4(vCol,uOp);
#include <colorspace_fragment>
}`;

export function trackLines(T: T3, paths: TrackPath[], opacity: number) {
  let n = 0;
  for (const p of paths) n += Math.max(0, p.pts.length - 1);
  const pos = new Float32Array(n * 6);
  const col = new Float32Array(n * 6);
  const tt = new Float32Array(n * 2);
  const cc = new Float32Array(n * 2);
  let k = 0;
  const start: number[] = [];
  for (const p of paths) {
    start.push(k);
    const c = p.col;
    for (let i = 0; i + 1 < p.pts.length; i++) {
      for (let e = 0; e < 2; e++) {
        const q = p.pts[i + e];
        pos.set(q, (2 * k + e) * 3);
        col.set([c.r, c.g, c.b], (2 * k + e) * 3);
        // both ends of a segment get the later time, so a segment appears whole once reached
        tt[2 * k + e] = p.ts[i + 1];
        cc[2 * k + e] = p.cut;
      }
      k++;
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('aCol', new T.BufferAttribute(col, 3));
  g.setAttribute('aT', new T.BufferAttribute(tt, 1));
  g.setAttribute('aCut', new T.BufferAttribute(cc, 1));
  const m = new T.ShaderMaterial({
    vertexShader: VS,
    fragmentShader: FS,
    transparent: true,
    depthWrite: false,
    uniforms: { uT: { value: 1e9 }, uCut: { value: 0 }, uOp: { value: opacity } },
  });
  const ls = new T.LineSegments(g, m);
  ls.frustumCulled = false;
  start.push(k);
  const colAttr = g.getAttribute('aCol') as THREE_NS.BufferAttribute;
  return {
    obj: ls,
    /** Re-colour every track (i = index into `paths`). */
    recolor(f: (i: number) => THREE_NS.Color) {
      for (let i = 0; i + 1 < start.length; i++) {
        const c = f(i);
        for (let v = 2 * start[i]; v < 2 * start[i + 1]; v++) colAttr.setXYZ(v, c.r, c.g, c.b);
      }
      colAttr.needsUpdate = true;
    },
    set(clock: number, cut: number, op: number) {
      m.uniforms.uT.value = clock;
      m.uniforms.uCut.value = cut;
      m.uniforms.uOp.value = op;
    },
  };
}

/** A highlighted track: 2 px wide line that grows with the clock. */
export function fatTrack(T: T3, path: TrackPath, color: THREE_NS.Color, widthPx = 2) {
  const g = new LineGeometry();
  const flat: number[] = [];
  path.pts.forEach((p) => flat.push(p[0], p[1], p[2]));
  g.setPositions(flat);
  const m = new LineMaterial({ color: color.getHex(), linewidth: widthPx, transparent: true, depthWrite: false });
  const line = new Line2(g, m);
  line.frustumCulled = false;
  const nSeg = path.pts.length - 1;
  void T;
  return {
    obj: line,
    path,
    set(clock: number, op: number, resW: number, resH: number, dpr: number) {
      let n = 0;
      while (n < nSeg && path.ts[n + 1] <= clock) n++;
      g.instanceCount = n;
      line.visible = op > 0.01 && n > 0;
      m.opacity = op;
      m.linewidth = widthPx * dpr;
      m.resolution.set(resW * dpr, resH * dpr);
    },
    dispose() {
      g.dispose();
      m.dispose();
    },
  };
}

/** Point on a path at time t (linear in between), or the last point. */
export function pointAt(path: TrackPath, t: number): P3 {
  const { pts, ts } = path;
  if (t <= ts[0]) return pts[0];
  for (let i = 1; i < pts.length; i++)
    if (ts[i] >= t) {
      const f = (t - ts[i - 1]) / Math.max(1e-9, ts[i] - ts[i - 1]);
      const a = pts[i - 1];
      const b = pts[i];
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    }
  return pts[pts.length - 1];
}

/** 2D canvas over the 3D stage (insets). begin() sizes/clears it and returns the context in CSS pixels. */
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
    dispose() {
      cv.remove();
    },
  };
}

/** CSS pixels per metre at distance `dist` from a perspective camera (vertical fov in degrees, panel height h). */
export const pxPerMetre = (fovDeg: number, dist: number, h: number) => h / (2 * dist * Math.tan(((fovDeg * Math.PI) / 180) / 2));

/** A scale bar element in the HUD: picks a round length that is 40–110 px long. */
export function scaleBar(el: HTMLElement, fg: string) {
  el.innerHTML = '<div class="sb-l" style="height:0;border-top:1.5px solid currentColor;border-left:1.5px solid currentColor;border-right:1.5px solid currentColor;height:5px;margin-bottom:2px"></div><div class="sb-t"></div>';
  el.style.color = fg;
  const bar = el.querySelector('.sb-l') as HTMLElement;
  const txt = el.querySelector('.sb-t') as HTMLElement;
  const nice = [1e-3, 2e-3, 5e-3, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
  return (pxm: number, fmt: (m: number) => string, show: boolean) => {
    el.style.display = show ? 'block' : 'none';
    if (!show) return;
    const L = nice.find((v) => v * pxm >= 40) ?? 10;
    bar.style.width = `${Math.round(L * pxm)}px`;
    txt.textContent = fmt(L);
  };
}

export const fmtLen = (m: number) => (m >= 1 ? `${m} m` : m >= 0.01 ? `${Math.round(m * 100)} cm` : `${Math.round(m * 1000)} mm`);

/** Viridis without the near-black / near-white ends for the panel mode. */
export const viridisFor = (dark: boolean) => (u: number) => interpolateViridis(dark ? 0.15 + 0.85 * u : 0.05 + 0.82 * u);

/** Gamma(2) sample with mean `mean` (a reasonable p_T shape). */
export const gamma2 = (rnd: () => number, mean: number) => -(mean / 2) * (Math.log(1 - rnd() * 0.9999) + Math.log(1 - rnd() * 0.9999));

/** Box-edge line segments (12 edges) of an axis-aligned box. */
export function boxEdges(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): number[] {
  const P = (a: number, b: number, c: number) => [a ? x1 : x0, b ? y1 : y0, c ? z1 : z0];
  const out: number[] = [];
  const E = [
    [0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1],
    [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1],
    [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1],
  ];
  for (const e of E) out.push(...P(e[0], e[1], e[2]), ...P(e[3], e[4], e[5]));
  return out;
}

export function segLines(T: T3, pts: number[], color: THREE_NS.Color, opacity: number) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  return new T.LineSegments(g, new T.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
}
