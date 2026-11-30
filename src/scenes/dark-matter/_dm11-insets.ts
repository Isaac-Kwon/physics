/**
 * Private helper of dm.darkside (wave 11): the 2D insets drawn over the 3D stage. Not registered.
 * All curves are shapes from the numbers in src/data/dark-matter.ts or from this figure's own seeded events; nothing is data.
 *  - pulse strip   : summed light vs time since S1 (ms), S1 enlarged by the factor written next to it, widths exaggerated.
 *  - top map       : the top optical plane seen from above, S2 light per PDU (viridis), cross = reconstructed (x, y).
 *  - photon times  : arrival times of this event's S1 photons on a log axis, first 90 ns shaded -> f90.
 *  - f90 plot      : f90 vs S1 with the electron-recoil and nuclear-recoil bands (mean +- 3 binomial sigma, sketch).
 *  - argon rate    : 39Ar decays per maximum drift window in the 49.7 t TPC, air argon vs underground argon (log bars).
 *  - chain         : Urania (Colorado) -> Aria (Sardinia) -> LNGS.
 *  - timeline      : DarkSide-50, DarkSide-20k construction, start window (sources differ), ARGO.
 *  - S2 only       : a DarkSide-50 low-mass event: no visible S1, a few-electron S2.
 */
import type { SceneContext, SceneTheme } from '../shared/types';
import { plot, type Rect } from '../shared/plot';
import { smooth, clamp } from '../shared/canvas2d';
import { inset, say, heat } from './_dm7-common';

type G = CanvasRenderingContext2D;
type L = (k: string) => string;

export const erMean = 0.3;
export const nrMean = 0.7;
export const f90Sigma = (f: number, s1: number) => Math.sqrt((f * (1 - f)) / Math.max(10, s1)) + 0.012;

function frame(g: G, th: SceneTheme, R: Rect, a: number, title: string) {
  inset(g, th, R, a);
  say(g, title, R.x + 10, R.y + 11, { color: th.fg, alpha: 0.85 * a });
}

export function drawStrip(
  g: G,
  ctx: SceneContext,
  R: Rect,
  a: number,
  o: { s1: number; s2: number; dt: number; tMax: number; s1A: number; s2A: number; cur: number; dtMark: boolean; head: string; axis: string },
) {
  const th = ctx.theme;
  frame(g, th, R, a, o.head);
  g.save();
  g.globalAlpha = a;
  const pr: Rect = { x: R.x + 12, y: R.y + 26, w: R.w - 24, h: R.h - 62 };
  const ticks = [0, 1, 2, 3, 4].filter((v) => v <= o.tMax).map((v) => ({ v, label: ctx.formatNumber(v) }));
  const p = plot(g, ctx, pr, { min: -0.1, max: o.tMax, ticks }, { min: 0, max: 1.15, ticks: [] });
  p.axes();
  const k1 = Math.max(1, Math.round((0.3 * o.s2) / o.s1 / 5) * 5);
  const h1 = Math.min(1, (o.s1 * k1) / o.s2);
  const pts: [number, number][] = [];
  const wS2 = 0.012 * o.tMax;
  for (let i = 0; i <= 400; i++) {
    const t = -0.1 + ((o.tMax + 0.1) * i) / 400;
    let v = o.s1A * h1 * Math.exp(-0.5 * (t / (0.004 * o.tMax)) ** 2);
    v += o.s2A * Math.exp(-0.5 * ((t - o.dt) / wS2) ** 2);
    pts.push([t, v]);
  }
  p.path(pts, { color: th.accent, width: 1.5 });
  if (o.cur >= 0) {
    p.vline(o.cur, { color: th.fg, alpha: 0.55, dash: [2, 3] });
    say(g, `t = ${ctx.formatNumber(o.cur, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ms`, Math.min(p.X(o.cur) + 5, pr.x + pr.w - 70), pr.y + 8, { mono: true, color: th.fg, alpha: 0.85 });
  }
  say(g, `S1 ×${ctx.formatNumber(k1)}`, p.X(0) + 6, p.Y(h1 * o.s1A) - 2, { color: th.fg, alpha: 0.85 * o.s1A, size: 11 });
  if (o.s2A > 0.01) say(g, 'S2', Math.min(p.X(o.dt) + 8, pr.x + pr.w - 16), p.Y(0.85), { color: th.fg, alpha: 0.9 * o.s2A });
  if (o.dtMark) {
    const y = p.Y(0.45);
    g.strokeStyle = th.accent;
    g.beginPath();
    g.moveTo(p.X(0), y);
    g.lineTo(p.X(o.dt), y);
    g.stroke();
    say(g, `Δt = ${ctx.formatNumber(o.dt, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ms`, (p.X(0) + p.X(o.dt)) / 2, y - 9, { align: 'center', mono: true, color: th.accent });
  }
  g.restore();
  say(g, o.axis, R.x + R.w - 12, R.y + R.h - 9, { align: 'right', color: th.fg, alpha: 0.7 * a });
}

export function drawTopMap(
  g: G,
  ctx: SceneContext,
  R: Rect,
  a: number,
  o: { sites: [number, number][]; pe: Float32Array; size: number; extent: number; az: number; lit: number; rec: [number, number] | null; title: string },
) {
  const th = ctx.theme;
  frame(g, th, R, a, o.title);
  g.save();
  const rad = Math.min(R.w * 0.5 - 10, (R.h - 30) / 2);
  const cx = R.x + R.w / 2;
  const cy = R.y + 20 + rad + 2;
  const s = rad / o.extent;
  const P = (x: number, z: number): [number, number] => [cx + s * (x * Math.cos(o.az) - z * Math.sin(o.az)), cy + s * (x * Math.sin(o.az) + z * Math.cos(o.az))];
  let mx = 0;
  for (let i = 0; i < o.sites.length; i++) mx = Math.max(mx, o.pe[i]);
  const hs = (o.size * s) / 2 - 0.4;
  o.sites.forEach(([x, z], i) => {
    const [px, py] = P(x, z);
    const u = mx > 0 ? o.pe[i] / mx : 0;
    const on = u > 0.01;
    g.globalAlpha = a * (on ? 0.25 + 0.75 * o.lit : 0.14);
    g.fillStyle = on ? heat(th, Math.sqrt(u)) : th.fg;
    g.fillRect(px - hs, py - hs, 2 * hs, 2 * hs);
  });
  if (o.rec) {
    const [x, y] = P(o.rec[0], o.rec[1]);
    g.globalAlpha = a;
    g.strokeStyle = th.fg;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x - 7, y);
    g.lineTo(x + 7, y);
    g.moveTo(x, y - 7);
    g.lineTo(x, y + 7);
    g.stroke();
  }
  g.restore();
}

/** Arrival-time histogram of this event's S1 photons (log time). Returns nothing; `prog` reveals photons in time order. */
export function drawTimes(g: G, ctx: SceneContext, R: Rect, a: number, o: { times: Float32Array; prog: number; f90: number; kind: 'er' | 'nr'; title: string; axis: string; first: string; narrow: boolean }) {
  const th = ctx.theme;
  frame(g, th, R, a, o.title);
  g.save();
  g.globalAlpha = a;
  const pr: Rect = { x: R.x + 14, y: R.y + 30, w: R.w - 28, h: R.h - 66 };
  const tLo = 1;
  const tHi = 10000;
  const p = plot(g, ctx, pr, { min: tLo, max: tHi, log: true, ticks: [1, 10, 100, 1000, 10000].map((v) => ({ v, label: v >= 1000 ? `${v / 1000} µs` : `${v} ns` })) }, { min: 0, max: 1, ticks: [] });
  // first 90 ns shaded
  g.save();
  g.globalAlpha = 0.1 * a;
  g.fillStyle = th.accent;
  g.fillRect(pr.x, pr.y, p.X(90) - pr.x, pr.h);
  g.restore();
  p.vline(90, { color: th.accent, alpha: 0.7, dash: [3, 3] });
  p.axes();
  const NB = 32;
  const bins = new Array(NB).fill(0);
  const tNow = tLo * (tHi / tLo) ** o.prog;
  let n = 0;
  let nP = 0;
  for (const t of o.times) {
    if (t > tNow) continue;
    const b = Math.floor((Math.log10(clamp(t, tLo, tHi * 0.999)) / 4) * NB);
    bins[clamp(b, 0, NB - 1)]++;
    n++;
    if (t < 90) nP++;
  }
  const mx = Math.max(4, ...bins);
  const bw = pr.w / NB;
  for (let i = 0; i < NB; i++) {
    if (!bins[i]) continue;
    const tc = 10 ** (((i + 0.5) / NB) * 4);
    g.fillStyle = tc < 90 ? th.accent : th.fg;
    g.globalAlpha = a * (tc < 90 ? 0.85 : 0.55);
    const h = (bins[i] / mx) * pr.h * 0.92;
    g.fillRect(pr.x + i * bw + 1, pr.y + pr.h - h, bw - 2, h);
  }
  g.restore();
  const f = n ? nP / n : 0;
  say(g, o.first, p.X(90) - 4, pr.y + 8, { align: 'right', color: th.accent, alpha: 0.9 * a, size: 11 });
  if (n) say(g, `f₉₀ = ${ctx.formatNumber(nP)} / ${ctx.formatNumber(n)} = ${ctx.formatNumber(f, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, pr.x + pr.w, R.y + 11, { align: 'right', mono: true, color: o.kind === 'nr' ? th.accent : th.fg, alpha: a });
  say(g, o.axis, R.x + R.w - 12, R.y + R.h - 9, { align: 'right', color: th.fg, alpha: 0.7 * a });
}

export interface F90Pt {
  s1: number;
  f: number;
  kind: 'er' | 'nr';
}
export function drawF90(g: G, ctx: SceneContext, R: Rect, a: number, o: { pop: F90Pt[]; hist: F90Pt[]; ev: F90Pt; ts: number; L: L; narrow: boolean }) {
  const th = ctx.theme;
  const { L } = o;
  frame(g, th, R, a, o.narrow ? L('f90TitleS') : L('f90Title'));
  g.save();
  g.globalAlpha = a;
  const pr: Rect = { x: R.x + 40, y: R.y + 30, w: R.w - 56, h: R.h - 72 };
  const p = plot(g, ctx, pr, { min: 0, max: 500, label: L('xS1'), ticks: [0, 100, 200, 300, 400, 500].map((v) => ({ v, label: ctx.formatNumber(v) })) }, { min: 0, max: 1, label: '$f_{90}$', ticks: [0, 0.5, 1].map((v) => ({ v, label: ctx.formatNumber(v) })) });
  p.axes();
  const b = smooth(0, 0.8, o.ts);
  const band = (m: number, col: string, al: number) => {
    g.save();
    g.globalAlpha = al * a * b;
    g.fillStyle = col;
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const s = 20 + (480 * i) / 60;
      const y = p.Y(Math.min(1, m + 3 * f90Sigma(m, s)));
      i ? g.lineTo(p.X(s), y) : g.moveTo(p.X(s), y);
    }
    for (let i = 60; i >= 0; i--) {
      const s = 20 + (480 * i) / 60;
      g.lineTo(p.X(s), p.Y(Math.max(0, m - 3 * f90Sigma(m, s))));
    }
    g.closePath();
    g.fill();
    g.restore();
  };
  band(erMean, th.fg, 0.12);
  band(nrMean, th.accent, 0.18);
  const np = smooth(0.3, 1.5, o.ts);
  const dot = (x: number, y: number, r: number, col: string, al: number, ring = false) => {
    if (al <= 0.01) return;
    g.save();
    g.globalAlpha = al * a;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    if (ring) {
      g.strokeStyle = col;
      g.lineWidth = 1.4;
      g.stroke();
    } else {
      g.fillStyle = col;
      g.fill();
    }
    g.restore();
  };
  o.pop.slice(0, Math.round(o.pop.length * np)).forEach((q) => dot(p.X(q.s1), p.Y(q.f), q.kind === 'nr' ? 1.9 : 1.6, q.kind === 'nr' ? th.accent : th.fg, q.kind === 'nr' ? 0.9 : 0.45));
  o.hist.forEach((q) => dot(p.X(q.s1), p.Y(q.f), 4, q.kind === 'nr' ? th.accent : th.fg, 0.8, true));
  const drop = smooth(1.6, 2.4, o.ts);
  const yEv = 1 + (o.ev.f - 1) * drop;
  const ec = o.ev.kind === 'nr' ? th.accent : th.fg;
  dot(p.X(o.ev.s1), p.Y(yEv), 6, ec, smooth(1.5, 1.7, o.ts), true);
  dot(p.X(o.ev.s1), p.Y(yEv), 2.2, ec, smooth(1.5, 1.7, o.ts));
  g.restore();
  const n = o.narrow;
  say(g, n ? L('nrBandS') : L('nrBand'), p.X(495), p.Y(nrMean + 0.13), { align: 'right', color: th.accent, alpha: a * b });
  say(g, n ? L('erBandS') : L('erBand'), p.X(495), p.Y(erMean - 0.13), { align: 'right', color: th.fg, alpha: 0.9 * a * b });
  if (!n) {
    say(g, L('nrWhy'), p.X(495), p.Y(nrMean + 0.13) - 15, { align: 'right', color: th.accent, alpha: 0.75 * a * b });
    say(g, L('erWhy'), p.X(495), p.Y(erMean - 0.13) + 15, { align: 'right', color: th.fg, alpha: 0.6 * a * b });
  }
  const ka = smooth(2.2, 2.6, o.ts) * a;
  const right = p.X(o.ev.s1) > pr.x + pr.w * 0.55;
  say(g, `${n ? L('thisEventS') : L('thisEvent')}: f₉₀ = ${ctx.formatNumber(o.ev.f, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, p.X(o.ev.s1) + (right ? -10 : 10), p.Y(o.ev.f) + (o.ev.kind === 'er' ? 18 : -16), { align: right ? 'right' : 'left', color: ec, alpha: ka });
  say(g, L('sketch'), R.x + R.w - 10, R.y + R.h - 10, { align: 'right', color: th.fg, alpha: 0.65 * a });
}

export function drawRate(g: G, ctx: SceneContext, R: Rect, a: number, o: { aar: number; uar: number; which: 'aar' | 'uar'; L: L; narrow: boolean }) {
  const th = ctx.theme;
  const { L } = o;
  frame(g, th, R, a, o.narrow ? L('rateTitleS') : L('rateTitle'));
  g.save();
  g.globalAlpha = a;
  const pr: Rect = { x: R.x + 46, y: R.y + 28, w: R.w - 60, h: R.h - 58 };
  const p = plot(g, ctx, pr, { min: 0, max: 2, ticks: [] }, { min: 0.01, max: 1000, log: true, ticks: [0.01, 1, 100].map((v) => ({ v, label: ctx.formatNumber(v) })) });
  p.axes();
  const bar = (i: number, v: number, on: boolean) => {
    const x0 = p.X(i + 0.25);
    const x1 = p.X(i + 0.75);
    g.fillStyle = on ? th.accent : th.fg;
    g.globalAlpha = a * (on ? 0.85 : 0.3);
    g.fillRect(x0, p.Y(v), x1 - x0, pr.y + pr.h - p.Y(v));
    g.globalAlpha = a;
    say(g, ctx.formatNumber(v, { maximumSignificantDigits: 2 }), (x0 + x1) / 2, p.Y(v) - 9, { align: 'center', mono: true, color: on ? th.accent : th.fg, alpha: 0.95 });
  };
  bar(0, o.aar, o.which === 'aar');
  bar(1, o.uar, o.which === 'uar');
  g.restore();
  say(g, L('aarS'), p.X(0.5), pr.y + pr.h + 12, { align: 'center', color: th.fg, alpha: 0.85 * a });
  say(g, L('uarS'), p.X(1.5), pr.y + pr.h + 12, { align: 'center', color: th.fg, alpha: 0.85 * a });
  say(g, '÷ 1400', p.X(1), p.Y(10), { align: 'center', mono: true, color: th.fg, alpha: 0.7 * a });
}

export function drawChain(g: G, ctx: SceneContext, R: Rect, a: number, rows: [string, string][]) {
  const th = ctx.theme;
  inset(g, th, R, a);
  const step = (R.h - 16) / rows.length;
  rows.forEach(([head, sub], i) => {
    const y = R.y + 14 + i * step;
    g.save();
    g.globalAlpha = a;
    g.fillStyle = i === rows.length - 1 ? th.accent : th.fg;
    g.beginPath();
    g.arc(R.x + 16, y + 4, 3.5, 0, Math.PI * 2);
    g.fill();
    if (i < rows.length - 1) {
      g.strokeStyle = th.fg;
      g.globalAlpha = 0.4 * a;
      g.beginPath();
      g.moveTo(R.x + 16, y + 10);
      g.lineTo(R.x + 16, y + step - 2);
      g.stroke();
    }
    g.restore();
    say(g, head, R.x + 28, y + 4, { color: th.fg, alpha: 0.95 * a });
    say(g, sub, R.x + 28, y + 19, { color: th.fg, alpha: 0.65 * a, size: 11 });
  });
}

export interface TlItem {
  y0: number;
  y1?: number;
  label: string;
  planned?: boolean;
  row: number;
}
export function drawTimeline(g: G, ctx: SceneContext, R: Rect, a: number, o: { items: TlItem[]; prog: number; title: string; foot: string }) {
  const th = ctx.theme;
  frame(g, th, R, a, o.title);
  g.save();
  g.globalAlpha = a;
  const pr: Rect = { x: R.x + 14, y: R.y + 26, w: R.w - 28, h: R.h - 56 };
  const Y0 = 2012;
  const Y1 = 2040;
  const p = plot(g, ctx, pr, { min: Y0, max: Y1, ticks: [2015, 2020, 2025, 2030, 2035, 2040].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 1, ticks: [] });
  p.axes();
  const now = 2026 + 11 / 12;
  p.vline(now, { color: th.fg, alpha: 0.35, dash: [2, 3] });
  const rows = Math.max(...o.items.map((i) => i.row)) + 1;
  o.items.forEach((it, k) => {
    const al = smooth(k / o.items.length, k / o.items.length + 0.15, o.prog);
    if (al <= 0.01) return;
    const y = pr.y + 10 + ((pr.h - 18) * it.row) / Math.max(1, rows - 1);
    const x0 = p.X(it.y0);
    g.save();
    g.globalAlpha = a * al;
    g.strokeStyle = it.planned ? th.fg : th.accent;
    g.fillStyle = it.planned ? th.fg : th.accent;
    g.lineWidth = 3;
    if (it.planned) g.setLineDash([4, 3]);
    if (it.y1 != null) {
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(p.X(it.y1), y);
      g.stroke();
    } else {
      g.beginPath();
      g.arc(x0, y, 3.5, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    const xr = it.y1 != null ? p.X(it.y1) : x0;
    const leftSide = xr > pr.x + pr.w * 0.7;
    say(g, it.label, leftSide ? x0 - 6 : xr + 7, y, { align: leftSide ? 'right' : 'left', color: th.fg, alpha: 0.9 * a * al, size: 11 });
  });
  g.restore();
  say(g, o.foot, R.x + R.w - 10, R.y + R.h - 9, { align: 'right', color: th.fg, alpha: 0.65 * a, size: 11 });
}

export function drawS2only(g: G, ctx: SceneContext, R: Rect, a: number, o: { ts: number; L: L; narrow: boolean }) {
  const th = ctx.theme;
  const { L } = o;
  frame(g, th, R, a, o.narrow ? L('s2onlyTitleS') : L('s2onlyTitle'));
  g.save();
  g.globalAlpha = a;
  const pr: Rect = { x: R.x + 12, y: R.y + 26, w: R.w - 24, h: R.h - 60 };
  const p = plot(g, ctx, pr, { min: -40, max: 400, ticks: [0, 100, 200, 300, 400].map((v) => ({ v, label: ctx.formatNumber(v) })) }, { min: 0, max: 1.15, ticks: [] });
  p.axes();
  const k = smooth(0.4, 1.4, o.ts);
  const tS2 = 210;
  const pts: [number, number][] = [];
  for (let i = 0; i <= 300; i++) {
    const t = -40 + (440 * i) / 300;
    const v = k * (t > tS2 ? 0.8 * (1 - Math.exp(-(t - tS2) / 1.2)) * Math.exp(-(t - tS2) / 6) * 1.3 : 0);
    pts.push([t, v]);
  }
  p.path(pts, { color: th.accent, width: 1.5 });
  g.restore();
  say(g, L('noS1'), pr.x + 4, pr.y + 10, { color: th.fg, alpha: 0.8 * a, size: 11 });
  say(g, L('s2few'), Math.min(p.X(tS2) + 14, pr.x + pr.w - 4), p.Y(0.75), { align: p.X(tS2) + 14 > pr.x + pr.w * 0.6 ? 'right' : 'left', color: th.accent, alpha: a * k, size: 11 });
  say(g, L('s2onlyAxis'), R.x + R.w - 12, R.y + R.h - 9, { align: 'right', color: th.fg, alpha: 0.7 * a });
}
