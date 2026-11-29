/**
 * Private helpers for the signal-to-data scenes (not a scene).
 * All colours derive from ctx.theme so every scene works on the light and the dark panel (BUILD.md Wave 3, O12).
 */
import { color, interpolateViridis } from 'd3';
import { clamp, smooth } from '../shared/canvas2d';
import type { SceneContext, SceneTheme } from '../shared/types';

export { arrow, dot, line, rect, ring, txt } from '../common/_draw';
export { clamp, smooth };

/**
 * Representative numbers (orders of magnitude, PLAN §4.5). Sources: Kolanoski & Wermes (2020); Spieler (2005);
 * CMS trigger paper JINST 12 P01020; WLCG site. Same numbers as the MDX text.
 */
export const SIG = {
  BX_NS: 25, // LHC bunch spacing
  BX_HZ: 4e7, // clock; mean filled-crossing rate ~3e7
  L1_HZ: 1e5, // level-1 accept rate (ATLAS, CMS Run 2/3)
  HLT_HZ: 1e3, // stored, 1–3 kHz
  EVENT_BYTES: 1e6, // ~1 MB raw event
  STORED_BYTES_S: 2e9, // a few GB/s
  L1_LATENCY_BX: 128, // CMS: 3.2 µs / 25 ns
  SI_ELECTRONS: 22000, // MIP, 300 µm silicon, most probable
  SI_CHARGE_FC: 3.5, // 22 000 × 1.602e-19 C
  ENC_E: 1000, // noise, equivalent electrons (silicon strip, order of magnitude)
  CF_PF: 0.1, // feedback capacitor → 35 mV step
  HLT_CORES: 3e4,
};

/** Colour with alpha, from any CSS colour string. */
export function rgba(c: string, a: number): string {
  const k = color(c);
  if (!k) return c;
  k.opacity = clamp(a);
  return k.formatRgb();
}

/**
 * Viridis restricted to the end that reads on the current ground: on dark avoid the near-black purple end,
 * on light avoid the pale yellow end.
 */
export function cmap(theme: SceneTheme, t: number): string {
  const u = clamp(t);
  return theme.mode === 'dark' ? interpolateViridis(0.22 + 0.78 * u) : interpolateViridis(0.08 * 1 + 0.74 * u);
}

/** Composite op for emitted light: additive only on the dark ground. */
export const lightOp = (theme: SceneTheme): GlobalCompositeOperation => (theme.mode === 'dark' ? 'lighter' : 'source-over');

/** Per-state clock for intro animations. Under reduced motion every phase reports "finished". */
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

/** Locale number with fixed significant digits. */
export function fmt(ctx: SceneContext, v: number, digits = 2) {
  return ctx.formatNumber(v, { maximumSignificantDigits: digits });
}

const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
/** 10ⁿ label with Unicode superscripts (TODO(math-label): switch to drawMath when src/scenes/shared/math-label.ts lands). */
export function pow10(n: number) {
  return `10${String(n)
    .split('')
    .map((c) => (c === '-' ? '⁻' : SUP[Number(c)]))
    .join('')}`;
}

/** Human byte rate on a 1000-base: 4e13 → "40 TB/s". */
export function bytesLabel(ctx: SceneContext, b: number, perSecond = false) {
  const u = ['B', 'kB', 'MB', 'GB', 'TB', 'PB', 'EB'];
  let i = 0;
  let v = b;
  while (v >= 1000 && i < u.length - 1) {
    v /= 1000;
    i++;
  }
  return `${ctx.formatNumber(v, { maximumSignificantDigits: 2 })} ${u[i]}${perSecond ? '/s' : ''}`;
}

export function hzLabel(ctx: SceneContext, hz: number) {
  if (hz >= 1e6) return `${ctx.formatNumber(hz / 1e6, { maximumSignificantDigits: 2 })} MHz`;
  if (hz >= 1e3) return `${ctx.formatNumber(hz / 1e3, { maximumSignificantDigits: 2 })} kHz`;
  return `${ctx.formatNumber(hz, { maximumSignificantDigits: 2 })} Hz`;
}

/** Standard scene instance wiring for a canvas + state machine. */
export function isState<T extends string>(states: readonly T[], s: string, fallback: T): T {
  return (states as readonly string[]).includes(s) ? (s as T) : fallback;
}

import { FONT_MONO, FONT_SANS } from '../shared/plot';
interface WrapOpts {
  color: string;
  alpha?: number;
  mono?: boolean;
  align?: CanvasTextAlign;
  lineH?: number;
}
/** Text wrapped to maxW (words; falls back to characters for long tokens). Returns the y after the last line. */
export function wrapTxt(g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number, o: WrapOpts): number {
  g.save();
  g.font = o.mono ? FONT_MONO : FONT_SANS;
  g.fillStyle = o.color;
  g.globalAlpha = o.alpha ?? 0.9;
  g.textAlign = o.align ?? 'left';
  g.textBaseline = 'middle';
  const lh = o.lineH ?? 16;
  const words = s.split(/(\s+)/).filter((w) => w.length);
  let lineS = '';
  let yy = y;
  for (const wd of words) {
    const t = lineS + wd;
    if (g.measureText(t).width > maxW && lineS.trim()) {
      g.fillText(lineS.trim(), x, yy);
      yy += lh;
      lineS = wd.trim() ? wd : '';
    } else lineS = t;
  }
  if (lineS.trim()) g.fillText(lineS.trim(), x, yy);
  g.restore();
  return yy + lh;
}

/** Single-line text kept inside [x0, x1]: shifts horizontally if it would overflow. */
export function txtIn(g: CanvasRenderingContext2D, s: string, x: number, y: number, x0: number, x1: number, o: { color: string; alpha?: number; mono?: boolean; align?: CanvasTextAlign }) {
  g.save();
  g.font = o.mono ? FONT_MONO : FONT_SANS;
  const tw = g.measureText(s).width;
  const al = o.align ?? 'left';
  let left = al === 'left' ? x : al === 'right' ? x - tw : x - tw / 2;
  left = Math.max(x0, Math.min(x1 - tw, left));
  g.fillStyle = o.color;
  g.globalAlpha = o.alpha ?? 0.9;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText(s, left, y);
  g.restore();
}
