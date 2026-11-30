/**
 * Private helpers for the building-a-detector scenes (not a scene: leading underscore).
 * All colours derive from ctx.theme, so every scene works on the light and the dark panel (BUILD.md Wave 3, O12).
 * No window/document access at module top level.
 */
import { color } from 'd3';
import { clamp, smooth, approach } from '../shared/canvas2d';
import { FONT_MONO, FONT_SANS } from '../shared/plot';
import { fillTextMath, measureRich } from '../shared/math-label';
import type { SceneContext, SceneTheme } from '../shared/types';

export { arrow, dot, line, rect, ring, txt } from '../common/_draw';
export { clamp, smooth, approach };

/** Colour with alpha, from any CSS colour string. */
export function rgba(c: string, a: number): string {
  const k = color(c);
  if (!k) return c;
  k.opacity = clamp(a);
  return k.formatRgb();
}

/** Mix two CSS colours (t = 0 → a, 1 → b). */
export function mix(a: string, b: string, t: number): string {
  const A = color(a)?.rgb();
  const B = color(b)?.rgb();
  if (!A || !B) return a;
  const f = (x: number, y: number) => Math.round(x + (y - x) * clamp(t));
  return `rgb(${f(A.r, B.r)}, ${f(A.g, B.g)}, ${f(A.b, B.b)})`;
}

/** Composite op for emitted light: additive only on the dark ground. */
export const lightOp = (theme: SceneTheme): GlobalCompositeOperation => (theme.mode === 'dark' ? 'lighter' : 'source-over');

/**
 * Per-state clock for timed builds. Under reduced motion (or after finish()) every phase reports "finished".
 * dt is clamped so a long pause (tab hidden) does not jump through the build.
 */
export function makeClock(ctx: SceneContext) {
  let t = 0;
  let done = false;
  return {
    reset() {
      t = 0;
      done = false;
    },
    finish() {
      done = true;
    },
    tick(dt: number) {
      t += Math.min(Math.max(dt, 0), 0.1);
    },
    get t() {
      return ctx.reducedMotion || done ? 1e3 : t;
    },
    /** 0 → 1 over [t0, t0 + dur] seconds after the state started. */
    p(t0: number, dur: number) {
      return ctx.reducedMotion || done ? 1 : smooth(0, 1, (t - t0) / dur);
    },
    /** true while a build that ends at `end` seconds is still running. */
    busy(end: number) {
      return !(ctx.reducedMotion || done) && t < end;
    },
  };
}

export function isState<T extends string>(states: readonly T[], s: string, fallback: T): T {
  return (states as readonly string[]).includes(s) ? (s as T) : fallback;
}

/** Locale number with a fixed number of fraction digits. */
export const nf = (ctx: SceneContext, v: number, d = 0) => ctx.formatNumber(v, { minimumFractionDigits: d, maximumFractionDigits: d });

interface WrapOpts {
  color: string;
  alpha?: number;
  mono?: boolean;
  bold?: boolean;
  align?: CanvasTextAlign;
  lineH?: number;
}
/** Text wrapped to maxW by words ($…$ math allowed inside words). Returns the y after the last line. */
export function wrapTxt(g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, o: WrapOpts): number {
  g.save();
  g.font = o.mono ? FONT_MONO : o.bold ? `600 ${FONT_SANS}` : FONT_SANS;
  g.fillStyle = o.color;
  g.globalAlpha = o.alpha ?? 0.9;
  g.textAlign = o.align ?? 'left';
  g.textBaseline = 'middle';
  const lh = o.lineH ?? 16;
  const words = s.split(/\s+/).filter(Boolean);
  let cur = '';
  let yy = y;
  for (const wd of words) {
    const t = cur ? `${cur} ${wd}` : wd;
    if (measureRich(g, t) > maxW && cur) {
      fillTextMath(g, cur, x, yy);
      yy += lh;
      cur = wd;
    } else cur = t;
  }
  if (cur) fillTextMath(g, cur, x, yy);
  g.restore();
  return yy + lh;
}

/** Width of a label in the scene font. */
export function textW(g: CanvasRenderingContext2D, s: string, mono = false, bold = false) {
  g.save();
  g.font = mono ? FONT_MONO : bold ? `600 ${FONT_SANS}` : FONT_SANS;
  const w = measureRich(g, s);
  g.restore();
  return w;
}

/** Bold sans label (headings inside figures). */
export function bold(g: CanvasRenderingContext2D, s: string, x: number, y: number, o: { color: string; alpha?: number; align?: CanvasTextAlign }) {
  g.save();
  g.font = `600 ${FONT_SANS}`;
  g.fillStyle = o.color;
  g.globalAlpha = o.alpha ?? 0.95;
  g.textAlign = o.align ?? 'left';
  g.textBaseline = 'middle';
  fillTextMath(g, s, x, y);
  g.restore();
}

/** Filled rectangle (no stroke) with alpha. */
export function fillRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string, a = 1) {
  if (a <= 0.004 || w <= 0 || h <= 0) return;
  g.save();
  g.globalAlpha = clamp(a);
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
  g.restore();
}

/** Narrow panel (phone portrait): the figure stacks vertically and uses short labels. */
export const isNarrow = (w: number) => w < 560;

/** Ease all keys of `lv` toward `tgt` (approach, time constant tau). Returns true while anything still moves. */
export function easeAll<T extends Record<string, number>>(lv: T, tgt: T, dt: number, tau = 0.45): boolean {
  let moving = false;
  for (const k of Object.keys(tgt) as (keyof T)[]) {
    const v = approach(lv[k], tgt[k], dt, tau);
    if (Math.abs(v - tgt[k]) > 1e-3) moving = true;
    (lv as Record<keyof T, number>)[k] = Math.abs(v - tgt[k]) < 1e-4 ? tgt[k] : v;
  }
  return moving;
}
