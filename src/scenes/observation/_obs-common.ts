/**
 * Private helpers for the observation scenes (obs.*). Not a scene (leading underscore).
 * Every colour is taken from ctx.theme and works on both the light and the dark figure ground (BUILD.md Wave 3, O12):
 * additive light only when theme.mode === 'dark'; perceptual maps clipped away from the end that vanishes into the ground.
 * No window/document access at module top level.
 */
import { interpolateViridis, rgb as d3rgb } from 'd3';
import type { SceneContext, SceneInstance, SetStateOptions } from '../shared/types';
import { approach, clamp, createCanvas2D, type Canvas2D, type FrameState } from '../shared/canvas2d';
import { FONT_MONO, FONT_SANS } from '../shared/plot';
import { dprCap } from '../../lib/device';
import { drawMath, drawRichLabel, hasMath, measureMath, measureRich } from '../shared/math-label';
export { mathFontsReady } from '../shared/math-label';

export type G = CanvasRenderingContext2D;
export { clamp };

/** CSS colour (hex or rgb()) with an alpha. */
export const rgba = (c: string, a: number) => {
  const o = d3rgb(c);
  return `rgba(${Math.round(o.r)},${Math.round(o.g)},${Math.round(o.b)},${a})`;
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const hash01 = (n: number) => {
  let t = (Math.imul(n | 0, 0x9e3779b1) + 0x6d2b79f5) | 0;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export interface Kit {
  dark: boolean;
  fg: string;
  bg: string;
  grid: string;
  accent: string;
  accent2: string;
  /** Alpha multiplier: marks need a bit more alpha on the light ground to read the same. */
  k: number;
  /** Perceptual colour for a continuous quantity t ∈ [0,1] (viridis, clipped per ground). */
  seq(t: number): string;
  txt(g: G, s: string, x: number, y: number, o?: TxtOpts): number;
  /** TeX math label via shared/math-label (KaTeX fonts): "p_T", "m_{\mu\mu}", "\Delta p". */
  math(g: G, s: string, x: number, y: number, o?: TxtOpts): number;
  para(g: G, s: string, x: number, y: number, maxW: number, o?: { lh?: number; alpha?: number; color?: string; align?: CanvasTextAlign }): number;
  line(g: G, x0: number, y0: number, x1: number, y1: number, color: string, alpha?: number, width?: number, dash?: number[]): void;
  dot(g: G, x: number, y: number, r: number, color: string, alpha?: number): void;
  ring(g: G, x: number, y: number, r: number, color: string, alpha?: number, width?: number): void;
  arrow(g: G, x0: number, y0: number, x1: number, y1: number, o: { color: string; width?: number; alpha?: number; head?: number; dash?: number[] }): void;
  wavy(g: G, x0: number, y0: number, x1: number, y1: number, o: { color: string; wl?: number; amp?: number; alpha?: number; width?: number; frac?: number }): void;
  poly(g: G, pts: [number, number][], color: string, alpha?: number, width?: number, dash?: number[]): void;
  /** Light emission (a lamp, a flash). Additive on dark; a plain soft disc on light. */
  glow(g: G, x: number, y: number, r: number, color: string, alpha: number): void;
}

export interface TxtOpts {
  mono?: boolean;
  align?: CanvasTextAlign;
  base?: CanvasTextBaseline;
  alpha?: number;
  color?: string;
  bold?: boolean;
  size?: number;
}

const SANS = (px: number) => `${px}px 'Pretendard Variable', 'Inter Variable', system-ui, sans-serif`;

export function kit(ctx: SceneContext): Kit {
  const th = ctx.theme;
  const dark = th.mode !== 'light';
  const fg = th.fg;
  const clampX = (g: G, x: number, tw: number, al: CanvasTextAlign) => {
    const cw = g.canvas.width / dprCap();
    const left = al === 'left' || al === 'start' ? x : al === 'center' ? x - tw / 2 : x - tw;
    if (left + tw > cw - 6) x -= left + tw - (cw - 6);
    if (left < 6 && x - left + 6 + tw < cw) x += 6 - left;
    return x;
  };
  const K: Kit = {
    dark,
    fg,
    bg: th.bg,
    grid: th.grid,
    accent: th.accent,
    accent2: th.accent2,
    k: dark ? 1 : 1.15,
    seq: (t) => (dark ? interpolateViridis(0.15 + 0.85 * clamp(t)) : interpolateViridis(0.05 + 0.75 * clamp(t))),
    txt(g, s, x, y, o = {}) {
      g.save();
      g.font = o.size ? (o.bold ? '600 ' : '') + (o.mono ? `${o.size}px 'JetBrains Mono Variable', ui-monospace, monospace` : SANS(o.size)) : (o.bold ? '600 ' : '') + (o.mono ? FONT_MONO : FONT_SANS);
      const al = o.align ?? 'left';
      g.textAlign = al;
      g.textBaseline = o.base ?? 'middle';
      g.globalAlpha = Math.min(1, (o.alpha ?? 0.85) * (dark ? 1 : 1.1));
      g.fillStyle = o.color ?? fg;
      if (hasMath(s)) {
        const tw = measureRich(g, s);
        const left = clampX(g, al === 'center' ? x - tw / 2 : al === 'right' || al === 'end' ? x - tw : x, tw, 'left');
        drawRichLabel(g, s, left, y, { align: 'left', baseline: o.base === 'top' ? 'top' : o.base === 'bottom' ? 'bottom' : 'middle', weight: o.bold ? 600 : undefined });
        g.restore();
        return tw;
      }
      const tw = g.measureText(s).width;
      g.fillText(s, clampX(g, x, tw, al), y);
      g.restore();
      return tw;
    },
    math(g, s, x, y, o = {}) {
      g.save();
      g.globalAlpha = Math.min(1, (o.alpha ?? 0.9) * (dark ? 1 : 1.1));
      g.fillStyle = o.color ?? fg;
      const size = o.size ?? 13;
      const w = measureMath(g, s, { size }).width;
      const al = o.align ?? 'left';
      const left = clampX(g, al === 'center' ? x - w / 2 : al === 'right' || al === 'end' ? x - w : x, w, 'left');
      drawMath(g, s, left, y, { size, align: 'left', baseline: o.base === 'top' ? 'top' : o.base === 'bottom' ? 'bottom' : 'middle' });
      g.restore();
      return w;
    },
    para(g, s, x, y, maxW, o = {}) {
      g.save();
      g.font = FONT_SANS;
      const words = s.split(' ');
      let ln = '';
      const lines: string[] = [];
      for (const w of words) {
        const t = ln ? ln + ' ' + w : w;
        if (g.measureText(t).width > maxW && ln) {
          lines.push(ln);
          ln = w;
        } else ln = t;
      }
      lines.push(ln);
      g.textAlign = o.align ?? 'left';
      g.textBaseline = 'middle';
      g.fillStyle = o.color ?? fg;
      g.globalAlpha = Math.min(1, (o.alpha ?? 0.85) * (dark ? 1 : 1.1));
      let yy = y;
      const lh = o.lh ?? 16;
      for (const l of lines) {
        g.fillText(l, x, yy);
        yy += lh;
      }
      g.restore();
      return yy;
    },
    line(g, x0, y0, x1, y1, color, alpha = 1, width = 1, dash = []) {
      g.save();
      g.globalAlpha = Math.min(1, alpha * K.k);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.setLineDash(dash);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1, y1);
      g.stroke();
      g.restore();
    },
    dot(g, x, y, r, color, alpha = 1) {
      g.save();
      g.globalAlpha = Math.min(1, alpha * K.k);
      g.fillStyle = color;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    },
    ring(g, x, y, r, color, alpha = 1, width = 1) {
      g.save();
      g.globalAlpha = Math.min(1, alpha * K.k);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.beginPath();
      g.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2);
      g.stroke();
      g.restore();
    },
    arrow(g, x0, y0, x1, y1, o) {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      if (len < 1) return;
      const ux = dx / len;
      const uy = dy / len;
      const hd = Math.min(o.head ?? 7, len * 0.6);
      g.save();
      g.globalAlpha = Math.min(1, (o.alpha ?? 1) * K.k);
      g.strokeStyle = o.color;
      g.fillStyle = o.color;
      g.lineWidth = o.width ?? 1.25;
      g.setLineDash(o.dash ?? []);
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1 - ux * hd * 0.7, y1 - uy * hd * 0.7);
      g.stroke();
      g.setLineDash([]);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x1 - ux * hd - uy * hd * 0.4, y1 - uy * hd + ux * hd * 0.4);
      g.lineTo(x1 - ux * hd + uy * hd * 0.4, y1 - uy * hd - ux * hd * 0.4);
      g.closePath();
      g.fill();
      g.restore();
    },
    wavy(g, x0, y0, x1, y1, o) {
      const len = Math.hypot(x1 - x0, y1 - y0);
      const f = o.frac ?? 1;
      if (len < 1 || f <= 0) return;
      const ux = (x1 - x0) / len;
      const uy = (y1 - y0) / len;
      const wl = o.wl ?? 10;
      const amp = o.amp ?? 3;
      g.save();
      g.strokeStyle = o.color;
      g.globalAlpha = Math.min(1, (o.alpha ?? 1) * K.k);
      g.lineWidth = o.width ?? 1.25;
      g.beginPath();
      const n = Math.max(2, Math.ceil((len * f) / 1.5));
      for (let i = 0; i <= n; i++) {
        const s = (i / n) * len * f;
        const off = amp * Math.sin((2 * Math.PI * s) / wl);
        const px = x0 + ux * s - uy * off;
        const py = y0 + uy * s + ux * off;
        if (i) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.stroke();
      g.restore();
    },
    poly(g, pts, color, alpha = 1, width = 1.25, dash = []) {
      if (pts.length < 2) return;
      g.save();
      g.globalAlpha = Math.min(1, alpha * K.k);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.setLineDash(dash);
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
      g.restore();
    },
    glow(g, x, y, r, color, alpha) {
      g.save();
      g.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      const a = dark ? alpha : Math.min(1, alpha * 0.55);
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, rgba(color, a));
      gr.addColorStop(1, rgba(color, 0));
      g.fillStyle = gr;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    },
  };
  return K;
}

export interface Env {
  state: string;
  /** Seconds since the current state was entered (1e3 when the final frame is wanted). */
  ts: number;
  /** Scene clock in seconds (frozen under reduced motion). */
  t: number;
  reduced: boolean;
  /** +1 forward, -1 scrolling back. */
  dir: 1 | -1;
}

export interface StageConfig<P extends Record<string, number>> {
  states: readonly string[];
  targets: Record<string, P>;
  tau?: number;
  /** States that animate continuously (physical motion). */
  loop?: readonly string[];
  /** Seconds of timed animation after entering a state. */
  anim?: Record<string, number>;
  draw(g: G, s: FrameState, P: P, env: Env): void;
}

/** Canvas2D scene driven by named states with eased numeric parameters (cross-fades) and a per-state clock. */
export function createStage<P extends Record<string, number>>(ctx: SceneContext, cfg: StageConfig<P>): SceneInstance & { c: Canvas2D } {
  const first = cfg.states[0];
  const cur: P = { ...cfg.targets[first] };
  let tgt: P = cfg.targets[first];
  let state = first;
  let dir: 1 | -1 = 1;
  let ts = ctx.reducedMotion ? 1e3 : 0;
  let fresh = false;
  const c: Canvas2D = createCanvas2D(ctx, (g, s) => {
    const dt = s.dt > 0 ? s.dt : fresh ? 1 / 60 : 0;
    fresh = false;
    let settled = true;
    for (const k of Object.keys(tgt) as (keyof P)[]) {
      cur[k] = approach(cur[k], tgt[k], dt, cfg.tau ?? 0.45) as P[keyof P];
      if (Math.abs(cur[k] - tgt[k]) > 1e-3) settled = false;
      else cur[k] = tgt[k];
    }
    ts = dt === 0 ? 1e3 : ts + dt;
    cfg.draw(g, s, cur, { state, ts, t: s.t, reduced: ctx.reducedMotion, dir });
    c.animate = !settled || !!cfg.loop?.includes(state) || ts < (cfg.anim?.[state] ?? 0);
  });
  return {
    c,
    setState(st: string, opts: SetStateOptions) {
      if (!cfg.targets[st]) return;
      state = st;
      dir = opts.direction;
      tgt = cfg.targets[st];
      if (opts.immediate || ctx.reducedMotion) {
        Object.assign(cur, tgt);
        ts = 1e3;
        c.animate = false;
      } else {
        ts = 0;
        fresh = true;
        c.animate = true;
      }
      c.invalidate();
    },
    resize: c.resize,
    setActive: c.setActive,
    dispose: c.dispose,
  };
}

/** Ease-out progress of a timed build: 0 → 1 over `dur` seconds after entering the state. */
/** Sequential cross-fade: an outgoing layer is gone before the incoming one appears (no ghosting, feedback O18). */
export const xfade = (a: number) => {
  const x = clamp((a - 0.5) / 0.5);
  return x * x * (3 - 2 * x);
};

export const build = (ts: number, dur: number, delay = 0) => {
  const x = clamp((ts - delay) / dur);
  return 1 - (1 - x) * (1 - x);
};
