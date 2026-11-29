/**
 * Private helpers for the wave-7 detector walkthroughs (det.walkthrough-calorimeter, det.walkthrough-rich). Not a scene.
 *  - createInset: a 2D canvas over the 3D stage for small plots (pointer-events: none, so dragging still rotates the view);
 *  - lut: a viridis colour table for either ground (pale end avoided on light, dark end on dark);
 *  - poseFrom: an OrbitPose that looks at `target` from the direction `dir` (unit vector from target to camera).
 */
import type * as THREE_NS from 'three';
import { interpolateViridis } from 'd3-scale-chromatic';
import type { SceneContext } from '../shared/types';
import type { OrbitPose, V3 } from '../shared/orbit';
import { drawRichLabel } from '../shared/math-label';
import { dprCap } from '../../lib/device';
import { clamp } from '../shared/canvas2d';

export const vir = (dark: boolean, t: number) => interpolateViridis(dark ? 0.12 + 0.88 * clamp(t) : 0.04 + 0.72 * clamp(t));

export function lut(T: typeof THREE_NS, dark: boolean, n = 64) {
  return Array.from({ length: n }, (_, i) => new T.Color(vir(dark, i / (n - 1))));
}

export function poseFrom(dir: V3, radius: number, target: V3): OrbitPose {
  const n = Math.hypot(...dir);
  const v = [dir[0] / n, dir[1] / n, dir[2] / n];
  return { az: Math.atan2(v[0], v[2]), polar: Math.acos(clamp(v[1], -1, 1)), radius, target };
}

export interface Inset {
  g: CanvasRenderingContext2D;
  /** Clear and size the canvas for a w x h stage; returns the context with CSS-pixel units. */
  begin(w: number, h: number): CanvasRenderingContext2D;
  /** Soft panel behind a plot so it reads over the 3D view. */
  panel(x: number, y: number, w: number, h: number, alpha?: number): void;
  text(s: string, x: number, y: number, o?: { align?: 'left' | 'center' | 'right'; color?: string; alpha?: number; size?: number }): void;
  dispose(): void;
}

export function createInset(ctx: SceneContext): Inset {
  const th = ctx.theme;
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
  ctx.container.appendChild(cv);
  const g = cv.getContext('2d')!;
  return {
    g,
    begin(w, h) {
      const dpr = dprCap();
      const pw = Math.max(1, Math.round(w * dpr));
      const ph = Math.max(1, Math.round(h * dpr));
      if (cv.width !== pw || cv.height !== ph) {
        cv.width = pw;
        cv.height = ph;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, pw, ph);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      return g;
    },
    panel(x, y, w, h, alpha = 0.86) {
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = th.bg;
      g.fillRect(x, y, w, h);
      g.globalAlpha = 0.22 * alpha;
      g.strokeStyle = th.fg;
      g.lineWidth = 1;
      g.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
      g.restore();
    },
    text(s, x, y, o = {}) {
      g.save();
      g.globalAlpha = o.alpha ?? 0.9;
      drawRichLabel(g, s, x, y, { size: o.size ?? 12, align: o.align ?? 'left', baseline: 'middle', color: o.color ?? th.fg });
      g.restore();
    },
    dispose() {
      cv.remove();
    },
  };
}

/** Exponential approach used for fades (dt = 0 snaps). */
export const ease = (v: number, t: number, dt: number, tau = 0.35) => (dt <= 0 ? t : v + (t - v) * (1 - Math.exp(-dt / tau)));
