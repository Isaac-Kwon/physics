/**
 * Shared helpers for the wave-7 3D dark-matter figures (dm.xenon-tpc, dm.axion-cavity). Private, not registered.
 *  - createOverlay: a 2D canvas over the 3D stage for insets (pulses, hit maps, spectra), cleared each frame.
 *  - inset(): a calm panel (theme ground at high alpha, hairline) that an inset is drawn on.
 *  - say(): text with optional `$…$` math, sans 12 px or mono 11 px.
 *  - discTexture(): a soft round sprite for THREE.Points (dispose it yourself).
 *  - heat(): a perceptual (viridis) colour that avoids the end that vanishes on the current ground.
 */
import type * as THREE_NS from 'three';
import { interpolateViridis } from 'd3';
import { dprCap } from '../../lib/device';
import { drawRichLabel } from '../shared/math-label';
import type { SceneTheme } from '../shared/types';
import type { Rect } from '../shared/plot';

export const MONO_FAMILY = "'JetBrains Mono Variable', ui-monospace, monospace";

export interface Overlay {
  g: CanvasRenderingContext2D;
  /** Resize to w x h CSS px if needed, clear, and set the DPR transform. */
  begin(w: number, h: number): void;
  dispose(): void;
}

export function createOverlay(container: HTMLElement): Overlay {
  const cv = document.createElement('canvas');
  cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
  container.appendChild(cv);
  const g = cv.getContext('2d')!;
  return {
    g,
    begin(w, h) {
      const d = dprCap();
      const W = Math.max(1, Math.round(w * d));
      const H = Math.max(1, Math.round(h * d));
      if (cv.width !== W || cv.height !== H) {
        cv.width = W;
        cv.height = H;
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      g.setTransform(d, 0, 0, d, 0, 0);
    },
    dispose() {
      cv.remove();
    },
  };
}

/** Inset ground: the panel colour at high alpha and a hairline, no radius beyond 3 px. */
export function inset(g: CanvasRenderingContext2D, th: SceneTheme, r: Rect, alpha = 1) {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha = 0.9 * alpha;
  g.fillStyle = th.bg;
  g.beginPath();
  g.roundRect(r.x, r.y, r.w, r.h, 3);
  g.fill();
  g.globalAlpha = 0.18 * alpha;
  g.strokeStyle = th.fg;
  g.lineWidth = 1;
  g.stroke();
  g.restore();
}

export function say(
  g: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  o: { align?: 'left' | 'center' | 'right'; color?: string; alpha?: number; mono?: boolean; size?: number; baseline?: 'middle' | 'top' | 'bottom' | 'alphabetic' } = {},
) {
  if ((o.alpha ?? 1) <= 0.01 || !s) return;
  g.save();
  g.globalAlpha = o.alpha ?? 0.9;
  g.fillStyle = o.color ?? '#000';
  drawRichLabel(g, s, x, y, { size: o.size ?? (o.mono ? 11 : 12), family: o.mono ? MONO_FAMILY : undefined, align: o.align ?? 'left', baseline: o.baseline ?? 'middle', color: o.color });
  g.restore();
}

/** Soft round sprite for THREE.Points (white; tint with the material colour). */
export function discTexture(T: typeof THREE_NS, soft = 0.55): THREE_NS.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 31);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(soft, 'rgba(255,255,255,0.9)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(32, 32, 31, 0, Math.PI * 2);
  g.fill();
  const t = new T.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

/** Viridis for u in [0, 1], restricted so it stays visible on the current ground. */
export function heat(th: SceneTheme, u: number): string {
  const v = Math.min(1, Math.max(0, u));
  return interpolateViridis(th.mode === 'dark' ? 0.18 + 0.82 * v : 0.05 + 0.78 * v);
}

/** Batch of line segments in one geometry. */
export function segs(T: typeof THREE_NS, pts: number[], mat: THREE_NS.Material): THREE_NS.LineSegments {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const l = new T.LineSegments(g, mat);
  l.frustumCulled = false;
  return l;
}

/** Push an arc (as segments) of radius r at height y, angles in the three.js cylinder convention (x = r sin, z = r cos). */
export function arc(out: number[], r: number, y: number, t0: number, t1: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = t0 + ((t1 - t0) * i) / n;
    const b = t0 + ((t1 - t0) * (i + 1)) / n;
    out.push(r * Math.sin(a), y, r * Math.cos(a), r * Math.sin(b), y, r * Math.cos(b));
  }
}
