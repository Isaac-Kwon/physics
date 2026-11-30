/**
 * Private helpers for the science-to-technology scenes (not a scene: leading underscore).
 * All colours derive from ctx.theme, so every scene is right on the light and the dark panel (BUILD.md wave 3, O12).
 */
import { color } from 'd3';
import { clamp, smooth } from '../shared/canvas2d';
import { FONT_MONO, FONT_SANS } from '../shared/plot';
import type { SceneContext, SceneTheme } from '../shared/types';

export { arrow, dot, line, rect, ring, txt } from '../common/_draw';
export { clamp, smooth };

/** Colour with alpha, from any CSS colour string. */
export function rgba(c: string, a: number): string {
  const k = color(c);
  if (!k) return c;
  k.opacity = clamp(a);
  return k.formatRgb();
}

/** Composite op for emitted light: additive only on the dark ground. */
export const lightOp = (theme: SceneTheme): GlobalCompositeOperation => (theme.mode === 'dark' ? 'lighter' : 'source-over');

/** Per-state clock for build animations. Under reduced motion every phase reports "finished". */
export function makeClock(ctx: SceneContext) {
  let t = 0;
  return {
    reset() {
      t = 0;
    },
    finish() {
      t = 1e3;
    },
    tick(dt: number) {
      t += dt;
    },
    get t() {
      return ctx.reducedMotion ? 1e3 : t;
    },
    /** 0 to 1 over [t0, t0 + dur] seconds after the state started. */
    p(t0: number, dur: number) {
      return ctx.reducedMotion ? 1 : smooth(0, 1, (t - t0) / dur);
    },
  };
}

export function isState<T extends string>(states: readonly T[], s: string, fallback: T): T {
  return (states as readonly string[]).includes(s) ? (s as T) : fallback;
}

interface WrapOpts {
  color: string;
  alpha?: number;
  mono?: boolean;
  align?: CanvasTextAlign;
  lineH?: number;
  /** Measure only: do not draw. */
  dry?: boolean;
}
/** Text wrapped to maxW (by words). Returns the y after the last line. */
export function wrapTxt(g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, o: WrapOpts): number {
  g.save();
  g.font = o.mono ? FONT_MONO : FONT_SANS;
  g.fillStyle = o.color;
  g.globalAlpha = clamp(o.alpha ?? 0.9);
  g.textAlign = o.align ?? 'left';
  g.textBaseline = 'middle';
  const lh = o.lineH ?? 16;
  const words = s.split(/\s+/).filter((w) => w.length);
  let cur = '';
  let yy = y;
  for (const wd of words) {
    const t = cur ? `${cur} ${wd}` : wd;
    if (g.measureText(t).width > maxW && cur) {
      if (!o.dry) g.fillText(cur, x, yy);
      yy += lh;
      cur = wd;
    } else cur = t;
  }
  if (cur && !o.dry) g.fillText(cur, x, yy);
  g.restore();
  return yy + lh;
}

/** Width of a string in the sans (or mono) figure font. */
export function textW(g: CanvasRenderingContext2D, s: string, mono = false): number {
  g.save();
  g.font = mono ? FONT_MONO : FONT_SANS;
  const w = g.measureText(s).width;
  g.restore();
  return w;
}

/** Marker for a milestone kind: question = open circle, tool = diamond, outside = filled dot. */
export function marker(g: CanvasRenderingContext2D, kind: 'question' | 'tool' | 'outside', x: number, y: number, r: number, col: string, alpha: number, ground: string) {
  if (alpha <= 0.005) return;
  g.save();
  g.globalAlpha = clamp(alpha);
  g.lineWidth = 1.4;
  g.strokeStyle = col;
  g.fillStyle = col;
  g.beginPath();
  if (kind === 'tool') {
    const d = r * 1.25;
    g.moveTo(x, y - d);
    g.lineTo(x + d, y);
    g.lineTo(x, y + d);
    g.lineTo(x - d, y);
    g.closePath();
    g.fillStyle = ground;
    g.fill();
    g.stroke();
  } else if (kind === 'question') {
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = ground;
    g.fill();
    g.stroke();
  } else {
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
