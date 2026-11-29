/**
 * 2D inset for det.walkthrough-dual-readout (private helper, not a scene): a canvas over the 3D stage (pointer-events none, so
 * dragging still rotates the view) with the four small plots of the walkthrough. All numbers come from the scene's events.
 *   split   : energy of one pion shower vs its scintillation signal (EM part, rest, lost)
 *   bars    : S and C of the current event, in GeV-equivalent, with the beam energy
 *   scatter : C/E against S/E, with the line from the electron point (1, 1) to the purely nuclear point (h/e_S, h/e_C)
 *   hist    : S alone and the corrected energy E = (S - chi C)/(1 - chi), for many events at one beam energy
 */
import type { SceneContext } from '../shared/types';
import { drawRichLabel } from '../shared/math-label';
import { plot, type Rect } from '../shared/plot';
import { dprCap } from '../../lib/device';
import { CHI, HC, HS } from './_d7c-dr-model';

export interface Inset {
  begin(w: number, h: number): CanvasRenderingContext2D;
  panel(r: Rect, alpha?: number): void;
  text(s: string, x: number, y: number, o?: { align?: 'left' | 'center' | 'right'; color?: string; alpha?: number; size?: number }): void;
  dispose(): void;
}

export function createInset(ctx: SceneContext): Inset & { g: CanvasRenderingContext2D } {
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
    panel(r, alpha = 0.9) {
      g.save();
      g.globalAlpha = alpha;
      g.fillStyle = th.bg;
      g.fillRect(r.x, r.y, r.w, r.h);
      g.globalAlpha = 0.22 * alpha;
      g.strokeStyle = th.fg;
      g.lineWidth = 1;
      g.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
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

type L = (k: string) => string;
const pct = (ctx: SceneContext, v: number) => `${ctx.formatNumber(v * 100, { maximumFractionDigits: 0 })} %`;

/** Two stacked bars: the shower's energy (EM | rest) and its scintillation signal (EM | 0.77 rest | lost). */
export function drawSplit(g: CanvasRenderingContext2D, ins: Inset, ctx: SceneContext, r: Rect, f: number, grow: number, L: L) {
  const th = ctx.theme;
  ins.panel(r);
  const lw = Math.min(118, r.w * 0.34);
  const x0 = r.x + lw;
  const bw = r.w - lw - 14;
  const rows = [
    { y: r.y + 24, lab: L('rowEnergy'), parts: [f, 1 - f, 0] },
    { y: r.y + 52, lab: L('rowSignal'), parts: [f, HS * (1 - f), (1 - HS) * (1 - f)] },
  ];
  const cols = [th.accent, th.fg, th.fg];
  for (const row of rows) {
    ins.text(row.lab, r.x + 10, row.y, { alpha: 0.85 });
    let x = x0;
    row.parts.forEach((p, i) => {
      const w = bw * p * grow;
      if (w <= 0.5) return;
      g.save();
      if (i < 2) {
        g.globalAlpha = i === 0 ? 0.85 : 0.35;
        g.fillStyle = cols[i];
        g.fillRect(x, row.y - 8, w, 16);
      } else {
        g.globalAlpha = 0.6;
        g.strokeStyle = th.fg;
        g.setLineDash([3, 3]);
        g.strokeRect(x + 0.5, row.y - 7.5, w - 1, 15);
      }
      g.restore();
      x += w;
    });
  }
  // labels: EM share under the bars (left), 'rest' inside the grey energy segment, 'no signal' under the dashed part (right)
  const yl = r.y + 76;
  ins.text(`${L('partEm')} ${pct(ctx, f)}`, x0, yl, { color: th.accent, alpha: 1, size: 11 });
  if (bw * (1 - f) > 40) ins.text(L('partRest'), x0 + bw * (f + (1 - f) / 2), rows[0].y, { align: 'center', size: 11, alpha: 0.9 });
  ins.text(L('partLost'), x0 + bw, yl, { align: 'right', size: 11, alpha: 0.75 });
}

/** S and C of one event as two bars in GeV, beam energy dashed. */
export function drawBars(g: CanvasRenderingContext2D, ins: Inset, ctx: SceneContext, r: Rect, ev: { kind: string; E: number; S: number; C: number }, grow: number, L: L) {
  const th = ctx.theme;
  ins.panel(r);
  const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
  const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const f2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  ins.text(`${ev.kind === 'e' ? L('electronAt') : L('pionAt')} ${f0(ev.E)} GeV`, r.x + 10, r.y + 14, { alpha: 0.95 });
  const top = r.y + 34;
  const bot = r.y + r.h - 26;
  const H = bot - top;
  const vmax = ev.E * 1.12;
  const Y = (v: number) => bot - (H * v) / vmax;
  const bw = Math.min(46, r.w * 0.16);
  const xs = [r.x + r.w * 0.3, r.x + r.w * 0.62];
  [ev.S, ev.C].forEach((v, i) => {
    const col = i === 0 ? th.accent2 : th.accent;
    const vv = v * grow;
    g.save();
    g.globalAlpha = 0.85;
    g.fillStyle = col;
    g.fillRect(xs[i] - bw / 2, Y(vv), bw, bot - Y(vv));
    g.restore();
    ins.text(i === 0 ? '$S$' : '$C$', xs[i], bot + 13, { align: 'center', color: col, alpha: 1 });
    if (grow > 0.98) ins.text(`${f1(v)}`, xs[i] + bw / 2 + 5, Y(v) + 1, { size: 11, alpha: 0.9 });
  });
  // beam energy
  g.save();
  g.strokeStyle = th.fg;
  g.globalAlpha = 0.6;
  g.setLineDash([4, 3]);
  g.beginPath();
  g.moveTo(r.x + 14, Y(ev.E));
  g.lineTo(r.x + r.w - 12, Y(ev.E));
  g.stroke();
  g.restore();
  ins.text(L('beamE'), r.x + 14, Y(ev.E) - 9, { size: 11, alpha: 0.75 });
  ins.text('GeV', r.x + 14, bot - 6, { size: 11, alpha: 0.6 });
  if (grow > 0.98) ins.text(`$C/S$ = ${f2(ev.C / ev.S)}`, r.x + r.w - 10, r.y + 14, { align: 'right', alpha: 0.9 });
}

export interface Pt {
  x: number;
  y: number;
  e: boolean;
  born: number;
}

/** C/E against S/E: pions on the line from (h/e_S, h/e_C) to (1, 1); electrons at (1, 1). */
export function drawScatter(g: CanvasRenderingContext2D, ins: Inset, ctx: SceneContext, R: Rect, pts: Pt[], now: number, newest: Pt | null, L: L) {
  const th = ctx.theme;
  ins.panel(R);
  const r: Rect = { x: R.x + 40, y: R.y + 26, w: R.w - 54, h: R.h - 62 };
  const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const tk = (vs: number[]) => vs.map((v) => ({ v, label: f1(v) }));
  const p = plot(g, ctx, r, { min: 0.6, max: 1.1, label: '$S/E$', ticks: tk([0.6, 0.8, 1.0]) }, { min: 0, max: 1.1, label: '$C/E$', ticks: tk([0, 0.5, 1.0]) });
  p.axes();
  // the line from the purely nuclear point to the electron point, extended a little
  p.path([[HS, HC], [1.03, 1 + 0.03 * ((1 - HC) / (1 - HS))]], { color: th.fg, width: 1, dash: [4, 3], alpha: 0.55 });
  let nPi = 0;
  let nE = 0;
  g.save();
  for (const q of pts) {
    if (q.born > now) continue;
    if (q.e) nE++;
    else nPi++;
    g.globalAlpha = q.e ? 0.8 : 0.55;
    g.fillStyle = q.e ? th.accent : th.fg;
    g.beginPath();
    g.arc(p.X(q.x), p.Y(q.y), 1.8, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  if (newest && newest.born <= now) {
    g.save();
    g.strokeStyle = th.accent2;
    g.lineWidth = 1.5;
    g.beginPath();
    g.arc(p.X(newest.x), p.Y(newest.y), 5, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  }
  // the two end points
  g.save();
  g.strokeStyle = th.fg;
  g.lineWidth = 1.2;
  g.beginPath();
  g.arc(p.X(HS), p.Y(HC), 4, 0, Math.PI * 2);
  g.stroke();
  g.restore();
  const narrow = R.w < 300;
  ins.text(L('nuclearPt'), p.X(HS) + 8, p.Y(HC) + 1, { size: 11, alpha: 0.8 });
  ins.text(L('electronPt'), p.X(0.97) - 10, p.Y(1.0), { size: 11, alpha: 0.85, align: 'right', color: th.accent });
  if (!narrow) ins.text(L('pionLine'), p.X(0.81), p.Y(0.62), { size: 11, alpha: 0.75, align: 'right' });
  ins.text(`${L('nPions')} ${ctx.formatNumber(nPi)} · ${L('nElectrons')} ${ctx.formatNumber(nE)}`, R.x + R.w - 10, R.y + 13, { size: 11, alpha: 0.75, align: 'right' });
}

export interface HEv {
  s: number;
  e: number;
  born: number;
}

/** Histograms of S alone and of the corrected energy, in GeV, for events at beam energy E. */
export function drawHist(g: CanvasRenderingContext2D, ins: Inset, ctx: SceneContext, R: Rect, E: number, evs: HEv[], now: number, L: L) {
  const th = ctx.theme;
  ins.panel(R);
  const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
  const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const lo = 0.66 * E;
  const hi = 1.14 * E;
  const NB = 40;
  const hs = new Array<number>(NB).fill(0);
  const he = new Array<number>(NB).fill(0);
  const vis = evs.filter((q) => q.born <= now);
  for (const q of vis) {
    const bs = Math.floor(((q.s - lo) / (hi - lo)) * NB);
    const be = Math.floor(((q.e - lo) / (hi - lo)) * NB);
    if (bs >= 0 && bs < NB) hs[bs]++;
    if (be >= 0 && be < NB) he[be]++;
  }
  const ymax = Math.max(8, ...hs, ...he) * 1.1;
  const r: Rect = { x: R.x + 16, y: R.y + 58, w: R.w - 30, h: R.h - 96 };
  const ticks = [0.7, 0.8, 0.9, 1.0, 1.1].map((k) => ({ v: k * E, label: f0(k * E) }));
  const p = plot(g, ctx, r, { min: lo, max: hi, label: L('histX'), ticks: R.w < 300 ? ticks.filter((_, i) => i % 2 === 0) : ticks }, { min: 0, max: ymax, ticks: [] });
  p.axes();
  const bw = (hi - lo) / NB;
  const step = (h: number[], col: string, fill: boolean) => {
    g.save();
    g.beginPath();
    g.moveTo(p.X(lo), p.Y(0));
    h.forEach((n, i) => {
      g.lineTo(p.X(lo + i * bw), p.Y(n));
      g.lineTo(p.X(lo + (i + 1) * bw), p.Y(n));
    });
    g.lineTo(p.X(hi), p.Y(0));
    if (fill) {
      g.globalAlpha = 0.22;
      g.fillStyle = col;
      g.fill();
    }
    g.globalAlpha = 0.95;
    g.strokeStyle = col;
    g.lineWidth = 1.5;
    g.stroke();
    g.restore();
  };
  step(he, th.accent, true);
  step(hs, th.accent2, false);
  p.vline(E, { dash: [4, 3], alpha: 0.6 });
  const stat = (k: 's' | 'e') => {
    if (vis.length < 5) return 0;
    const m = vis.reduce((a, q) => a + q[k], 0) / vis.length;
    const s = Math.sqrt(vis.reduce((a, q) => a + (q[k] - m) ** 2, 0) / vis.length);
    return s / m;
  };
  // formula and legend
  ins.text('$E = (S-\\chi C)/(1-\\chi)$', R.x + 10, R.y + 15, { alpha: 0.95 });
  ins.text(`$\\chi$ = ${ctx.formatNumber(CHI, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, R.x + R.w - 10, R.y + 15, { align: 'right', alpha: 0.85 });
  const sS = stat('s');
  const sE = stat('e');
  const y2 = R.y + 37;
  const sig = (v: number) => (v ? `: $\\sigma/E$ =${f1(v * 100)} %` : '');
  ins.text(`${L('sAlone')}${sig(sS)}`, R.x + 10, y2, { color: th.accent2, alpha: 1, size: 11 });
  ins.text(`${L('corrected')}${sig(sE)}`, R.x + R.w - 10, y2, { color: th.accent, alpha: 1, size: 11, align: 'right' });
  ins.text(`${ctx.formatNumber(vis.length)} ${L('pionsAt')} ${f0(E)} GeV`, r.x + 6, r.y + 6, { size: 11, alpha: 0.7 });
}
