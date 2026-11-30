/**
 * hi.phase-diagram-density — Canvas2D. The QCD phase diagram, T (MeV) against net baryon density n_B/n_0 (wave 11).
 * Same states and story as hi.phase-diagram (the μ_B version, kept and still in the scene gallery); the model is carried
 * over from ./_hi8-phase.ts through ./_hi11-density.ts (ideal hadron resonance gas). The x axis is linear, 0–4 n_0;
 * AXIS_POW = 0.5 in _hi11-density.ts switches to the first version's square-root scale (0–6 n_0). Label positions that
 * depend on the scale are in LAY below, one set per scale.
 * States are cumulative: each state adds a feature and keeps the earlier ones (except `horn`, a temporary inset).
 *   axes · early-universe · crossover · nuclear-matter · liquid-gas · neutron-star · unknown-region · first-order · horn ·
 *   critical-point · energy-scan (scrub: √s_NN 5020 → 3 GeV) · freezeout-curve (scrub) · experiments
 * Differences from the μ_B map that the drawing shows on purpose:
 *   - nuclear matter is the point (n_0, 0); the liquid–gas transition is a coexistence dome from vacuum to n_0, not a line;
 *   - a first-order transition opens into a mixed-phase region below the critical point (schematic);
 *   - the freeze-out curve turns back: densest freeze-out ≈ 0.69 n_0 near √s_NN ≈ 8 GeV, lower at both ends;
 *   - energy-scan arrows start at a schematic compressed stage (a few n_0) and run left as the fireball expands.
 * `axes` outside section#phase-diagram (the "why" layer) additionally shows a very faint sketch of the regions.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { color as d3color } from 'd3';
import { approach, clamp, createCanvas2D, smooth } from '../shared/canvas2d';
import { fillTextMath } from '../shared/math-label';
import { FONT_MONO, FONT_SANS, plot, plotRect } from '../shared/plot';
import { HI } from '../../data/heavy-ion';
import { arrowHead } from './_s1-common';
import { CP, MU_LATTICE, muOfS, tOfS } from './_hi8-phase';
import { AXIS_TICKS, AXIS_TICKS_NARROW, CP_N, LG_NC, LG_TC, LINEAR, axU, cpRegion, crossoverLine, lgBranches, mixedEdges, nB, nLattice, nOfS, nPeak, sOfMaxN } from './_hi11-density';

/** Half-width of the lattice crossover band, MeV (T_c ≈ 158 ± 9). */
const BAND_HALF = 9;

/** Label layout as [axis fraction u, T (MeV)] (desktop; `n` = phones where it differs), one set per axis scale. */
type P = readonly [number, number];
interface Lay {
  plasma: P;
  plasmaN: P;
  hadronGas: P;
  crossover: P;
  crossoverAlign: CanvasTextAlign;
  tcRange: P;
  liquidGas: P;
  liquidGasAlign: CanvasTextAlign;
  freezeout: P;
  freezeoutN: P;
  criticalPoint: P;
  firstOrder: P;
  firstOrderN: P;
  unexplored: P;
  unexploredN: P;
  q: P;
}
const LAY: Lay = LINEAR
  ? {
      plasma: [0.6, 182],
      plasmaN: [0.74, 192],
      hadronGas: [0.1, 47],
      crossover: [0.19, 165],
      crossoverAlign: 'left',
      tcRange: [0.19, 153],
      liquidGas: [0.015, 34],
      liquidGasAlign: 'left',
      freezeout: [0.25, 139],
      freezeoutN: [0.25, 139],
      criticalPoint: [0.2, 124],
      firstOrder: [0.45, 96],
      firstOrderN: [0.45, 96],
      unexplored: [0.64, 162],
      unexploredN: [0.6, 156],
      q: [0.86, 128],
    }
  : {
      plasma: [0.42, 182],
      plasmaN: [0.74, 192],
      hadronGas: [0.1, 100],
      crossover: [0.19, 137],
      crossoverAlign: 'center',
      tcRange: [0.012, 121],
      liquidGas: [0.235, 36],
      liquidGasAlign: 'right',
      freezeout: [0.36, 152],
      freezeoutN: [0.03, 104],
      criticalPoint: [0.53, 124],
      firstOrder: [0.53, 96],
      firstOrderN: [0.5, 96],
      unexplored: [0.64, 162],
      unexploredN: [0.6, 156],
      q: [0.86, 128],
    };
/** Merger remnants: a few n_0, tens of MeV (schematic patch). */
const MERGER_N: P = [2, 4];

const STATES = ['axes', 'early-universe', 'crossover', 'nuclear-matter', 'liquid-gas', 'neutron-star', 'unknown-region', 'first-order', 'horn', 'critical-point', 'energy-scan', 'freezeout-curve', 'experiments'] as const;
const IX = Object.fromEntries(STATES.map((s, i) => [s, i])) as Record<(typeof STATES)[number], number>;

const T_MAX = 200;
const HORN_S = HI.NA49_HORN_SQRTS_GEV.value as number; // 7.6 GeV (30A GeV Pb beam)
/** Schematic K⁺/π⁺ shapes against √s_NN (GeV): central A+A with a sharp maximum at 7.6 GeV, p+p rising smoothly. Shape only. */
const hornAA = (s: number) => {
  const u = Math.log(s);
  const u0 = Math.log(HORN_S);
  if (s <= HORN_S) return 0.02 + 0.2 * Math.pow(clamp((u - Math.log(2.2)) / (u0 - Math.log(2.2))), 0.9);
  return 0.16 + 0.06 * Math.exp(-(((u - u0) / 0.6) ** 2));
};
const hornPP = (s: number) => 0.02 + 0.1 * (1 - Math.exp(-Math.max(0, Math.log(s) - Math.log(2.2)) / 2));
const S_LIST = [5020, 200, 62.4, 19.6, 7.7, 3];
const S_HI = 5020;
const S_LO = 3;
const fracOf = (s: number) => Math.log(S_HI / s) / Math.log(S_HI / S_LO);
const sOf = (f: number) => S_HI * Math.pow(S_LO / S_HI, f);
const foPoint = (f: number) => {
  const s = sOf(f);
  return { n: nOfS(s), T: tOfS(s), mu: muOfS(s), s };
};

interface Exp {
  key: string;
  lo: number; // √s range, GeV
  hi: number;
  collider: boolean;
  planned?: boolean;
}
const EXPS: Exp[] = [
  { key: 'expAlice', lo: 2760, hi: 5360, collider: true },
  { key: 'expStar', lo: 3, hi: 200, collider: true },
  { key: 'expSps', lo: 6.3, hi: 17.3, collider: false },
  { key: 'expNica', lo: 4, hi: 11, collider: true },
  { key: 'expCbm', lo: 2.7, hi: 4.9, collider: false },
  { key: 'expHades', lo: 2.42, hi: 2.55, collider: false },
  { key: 'expJparc', lo: 2, hi: 6.2, collider: false, planned: true },
];
/** Freeze-out points of an experiment's √s range (log-spaced), and the densest and least dense of them. */
function expSpan(e: Exp) {
  const pts: { n: number; T: number }[] = [];
  for (let i = 0; i <= 40; i++) {
    const s = e.lo * Math.pow(e.hi / e.lo, i / 40);
    pts.push({ n: nOfS(s), T: tOfS(s) });
  }
  let lo = pts[0];
  let hi = pts[0];
  for (const p of pts) {
    if (p.n < lo.n) lo = p;
    if (p.n > hi.n) hi = p;
  }
  return { pts, lo, hi };
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    let idx = 0;
    let prog = 0;
    const a = new Array(STATES.length).fill(0) as number[]; // reveal alpha per state index
    let progD = 0;
    let sketch = 0;
    let sketchOn: boolean | null = null;
    const L = (k: string) => ctx.label(k);
    const fmt = (v: number, d = 0) => ctx.formatNumber(v, { maximumFractionDigits: d });
    // model tables (computed once per mount)
    const cross = crossoverLine();
    const nLat = nLattice();
    const nCP = CP_N();
    const cpPoly = cpRegion();
    const sMax = sOfMaxN();
    const nMaxFO = nOfS(sMax);
    const spans = EXPS.map(expSpan);
    const band = cross.filter((q) => q.mu <= MU_LATTICE).map((q) => ({ T: q.T, nUp: nB(q.T + BAND_HALF, q.mu), nLo: nB(q.T - BAND_HALF, q.mu) }));
    const mixed: { T: number; hadron: number; quark: number }[] = [];
    for (let i = 0; i <= 48; i++) {
      const T = CP.T * (1 - i / 48);
      mixed.push({ T, ...mixedEdges(T) });
    }

    const c = createCanvas2D(ctx, (g, s) => {
      let moving = false;
      for (let i = 0; i < a.length; i++) {
        let tgt = idx >= i ? 1 : 0;
        if (i === IX.horn) tgt = idx === i ? 1 : 0; // the horn inset is shown only in its own step
        a[i] = approach(a[i], tgt, s.dt, 0.3);
        if (Math.abs(a[i] - tgt) > 0.003) moving = true;
        else a[i] = tgt;
      }
      progD = approach(progD, prog, s.dt, 0.08);
      if (Math.abs(progD - prog) > 0.002) moving = true;
      else progD = prog;
      if (sketchOn === null) sketchOn = !ctx.container.closest('#phase-diagram');
      sketch = approach(sketch, idx === 0 && sketchOn ? 1 : 0, s.dt, 0.3);
      if (Math.abs(sketch - (idx === 0 && sketchOn ? 1 : 0)) > 0.003) moving = true;
      c.animate = moving;
      draw(g, s.w, s.h);
    });

    function draw(g: CanvasRenderingContext2D, W: number, H: number) {
      const narrow = W < 520;
      const r = plotRect(W, H, { l: narrow ? 46 : 62, r: narrow ? 26 : 28, t: 34, b: 52 });
      const ticks = (narrow ? AXIS_TICKS_NARROW : AXIS_TICKS).map((n) => ({ v: axU(n), label: fmt(n, 2) }));
      const p = plot(g, ctx, r, { min: 0, max: 1, label: L('xaxis'), ticks }, { min: 0, max: T_MAX, label: L('yaxis'), ticks: [0, 50, 100, 150, 200].map((v) => ({ v, label: fmt(v) })) });
      p.axes();
      const Y = p.Y;
      /** x pixel of a density (units of n_0) */
      const XN = (n: number) => p.X(axU(n));
      /** x pixel of an axis fraction (0…1), for label layout */
      const XU = (u: number) => p.X(u);
      const fg = ctx.theme.fg;
      const acc = ctx.theme.accent;
      const txtAt = (str: string, x: number, T: number, o: { a?: number; align?: CanvasTextAlign; mono?: boolean; color?: string; italic?: boolean; size?: number } = {}) => {
        g.save();
        g.font = o.mono ? FONT_MONO : o.size ? FONT_SANS.replace('12px', `${o.size}px`) : FONT_SANS;
        if (o.italic) g.font = 'italic ' + g.font;
        g.fillStyle = o.color ?? fg;
        g.globalAlpha = o.a ?? 0.85;
        g.textAlign = o.align ?? 'left';
        g.textBaseline = 'middle';
        fillTextMath(g, str, x, Y(T));
        g.restore();
      };
      /** label at axis fraction u (layout) */
      const txt = (str: string, u: number, T: number, o: Parameters<typeof txtAt>[3] = {}) => txtAt(str, XU(u), T, o);
      const polyline = (pts: { n: number; T: number }[]) => {
        pts.forEach((q, i) => (i ? g.lineTo(XN(q.n), Y(q.T)) : g.moveTo(XN(q.n), Y(q.T))));
      };
      // faint sketch of regions (why layer only)
      if (sketch > 0.01) {
        g.save();
        g.globalAlpha = 0.34 * sketch;
        g.strokeStyle = fg;
        g.lineWidth = 1;
        g.setLineDash([2, 5]);
        g.beginPath();
        polyline(cross.filter((q) => q.mu <= 520));
        g.stroke();
        g.beginPath();
        for (let i = 0; i <= 24; i++) {
          const T = (i / 24) * LG_TC;
          const b = lgBranches(T);
          i ? g.lineTo(XN(b.gas), Y(T)) : g.moveTo(XN(b.gas), Y(T));
        }
        for (let i = 24; i >= 0; i--) {
          const T = (i / 24) * LG_TC;
          g.lineTo(XN(lgBranches(T).liquid), Y(T));
        }
        g.stroke();
        g.restore();
      }
      const aCross = a[IX.crossover];
      const aFO = a[IX['first-order']];
      // ---- plasma tint: above the crossover, right of the (hypothetical) mixed phase; fades at high density until the
      // first-order region is drawn
      if (aCross > 0.01) {
        g.save();
        g.beginPath();
        g.rect(r.x, r.y, r.w, r.h);
        g.clip();
        const grad = g.createLinearGradient(XU(0), 0, XU(1), 0);
        const uFade0 = axU(nLat + 0.08);
        const uFade1 = axU(1.6);
        for (let k = 0; k <= 12; k++) {
          const u = k / 12;
          const al = 0.1 * aCross * (1 - smooth(uFade0, uFade1, u) * (1 - aFO));
          const col = d3color(acc);
          if (col) {
            col.opacity = Math.max(0, al);
            grad.addColorStop(u, col.formatRgb());
          }
        }
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(XN(0), r.y);
        for (const q of cross) g.lineTo(XN(q.n), Y(q.T));
        for (const q of mixed) g.lineTo(XN(q.quark), Y(q.T));
        g.lineTo(XU(1.05), Y(0));
        g.lineTo(XU(1.05), r.y);
        g.closePath();
        g.fill();
        g.restore();
      }
      // ---- hatched unexplored region
      const aUnk = a[IX['unknown-region']];
      if (aUnk > 0.01) {
        const x0 = XN(0.75);
        const x1 = XU(1);
        const yTop = Y(188);
        const yBot = Y(40);
        g.save();
        g.beginPath();
        g.rect(x0, yTop, x1 - x0, yBot - yTop);
        g.clip();
        g.fillStyle = fg;
        g.globalAlpha = 0.035 * aUnk;
        g.fillRect(r.x, r.y, r.w, r.h);
        g.strokeStyle = fg;
        g.globalAlpha = 0.16 * aUnk;
        g.lineWidth = 1;
        g.beginPath();
        for (let x = r.x - r.h; x < r.x + r.w + r.h; x += 9) {
          g.moveTo(x, r.y + r.h);
          g.lineTo(x + r.h, r.y);
        }
        g.stroke();
        g.restore();
        g.save();
        g.setLineDash([2, 4]);
        g.strokeStyle = fg;
        g.globalAlpha = 0.3 * aUnk;
        g.strokeRect(x0, yTop, x1 - x0, yBot - yTop);
        g.restore();
        txt('?', LAY.q[0], LAY.q[1], { a: 0.55 * aUnk, align: 'center', size: narrow ? 32 : 44 });
        const pu = narrow ? LAY.unexploredN : LAY.unexplored;
        txt(L('unexplored'), pu[0], pu[1], { a: 0.8 * aUnk, align: 'center', italic: true });
      }
      // ---- dense regions (deep red family)
      const aNS = a[IX['neutron-star']];
      const aNM = a[IX['nuclear-matter']];
      if (aNS > 0.01) {
        g.save();
        g.fillStyle = '#b3402f';
        g.globalAlpha = 0.45 * aNS;
        // cold: from about 1.6 n_0 to beyond the axis end (cores reach several n_0); clipped at the plot edge
        g.save();
        g.beginPath();
        g.rect(r.x, r.y, r.w, r.h);
        g.clip();
        g.beginPath();
        g.ellipse(XU(1.15), Y(0), XU(1.15) - XN(1.6), Y(0) - Y(12), 0, Math.PI, 0);
        g.fill();
        g.restore();
        // hot patch: merger remnants (dense and hot; simulations give a few n_0 and tens of MeV)
        g.fillStyle = '#d96a3a';
        g.globalAlpha = 0.17 * aNS;
        g.beginPath();
        const xm0 = XN(MERGER_N[0]);
        const xm1 = XN(MERGER_N[1]);
        g.ellipse((xm0 + xm1) / 2, Y(55), (xm1 - xm0) / 2, Y(30) - Y(55), 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
        txt(L('neutronStars'), narrow ? 0.84 : 0.8, 22, { align: 'center', a: 0.9 * aNS });
        txtAt(L('mergers'), (xm0 + xm1) / 2, 86, { align: 'center', a: 0.8 * aNS });
      }
      // ---- crossover band (hadron side, mapped from T_c(μ_B))
      if (aCross > 0.01) {
        // band only where lattice QCD applies (μ_B ≤ 300 MeV); one polygon whose edges are the T_c ± 9 MeV lines, each
        // mapped to density at its own temperature
        g.save();
        g.fillStyle = acc;
        g.globalAlpha = 0.32 * aCross;
        g.beginPath();
        band.forEach((q, i) => (i ? g.lineTo(XN(q.nUp), Y(q.T + BAND_HALF)) : g.moveTo(XN(q.nUp), Y(q.T + BAND_HALF))));
        for (let i = band.length - 1; i >= 0; i--) g.lineTo(XN(band[i].nLo), Y(band[i].T - BAND_HALF));
        g.closePath();
        g.fill();
        // centreline beyond the lattice-reliable range is only an extrapolation: dotted
        g.setLineDash([1.5, 4]);
        g.strokeStyle = acc;
        g.globalAlpha = 0.55 * aCross;
        g.lineWidth = 1.2;
        g.beginPath();
        polyline(cross.filter((q) => q.mu >= MU_LATTICE));
        g.stroke();
        g.restore();
        const hi = idx === IX.crossover ? 0.95 : 0.8;
        const pp = narrow ? LAY.plasmaN : LAY.plasma;
        txt(L('plasma'), pp[0], pp[1], { align: 'center', a: hi * aCross });
        txt(L('hadronGas'), LAY.hadronGas[0], LAY.hadronGas[1], { align: 'center', a: hi * aCross });
        if (!(narrow && idx >= IX['energy-scan'])) txt(L('crossover'), LAY.crossover[0], LAY.crossover[1], { align: LAY.crossoverAlign, a: hi * aCross });
        txt(L('tcRange'), LAY.tcRange[0], LAY.tcRange[1], { mono: true, a: 0.85 * aCross });
      }
      // ---- early universe / LHC marker (n_B ≈ 0)
      const aEU = a[IX['early-universe']];
      if (aEU > 0.01) {
        const xe = XU(0.0117);
        g.save();
        g.globalAlpha = 0.9 * aEU;
        g.strokeStyle = acc;
        g.fillStyle = acc;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(xe, Y(196));
        g.lineTo(xe, Y(170) - 6);
        g.stroke();
        arrowHead(g, xe, Y(170), Math.PI / 2, 7);
        g.restore();
        txt(L('earlyUniverse'), 0.03, 188, { a: 0.95 * aEU });
        txt(L('cooling'), 0.03, 174, { a: 0.6 * aEU, italic: true });
      }
      // ---- liquid–gas coexistence dome (vacuum ↔ n_0 at T = 0, critical point at 17.9 MeV, 0.375 n_0)
      const aLG = a[IX['liquid-gas']];
      if (aLG > 0.01) {
        g.save();
        g.beginPath();
        for (let i = 0; i <= 40; i++) {
          const T = (i / 40) * LG_TC;
          const b = lgBranches(T);
          i ? g.lineTo(XN(b.gas), Y(T)) : g.moveTo(XN(b.gas), Y(T));
        }
        for (let i = 40; i >= 0; i--) {
          const T = (i / 40) * LG_TC;
          g.lineTo(XN(lgBranches(T).liquid), Y(T));
        }
        g.closePath();
        g.fillStyle = '#e4684f';
        g.globalAlpha = 0.14 * aLG;
        g.fill();
        g.globalAlpha = aLG;
        g.strokeStyle = '#e4684f';
        g.lineWidth = 1.5;
        g.stroke();
        g.fillStyle = '#e4684f';
        g.beginPath();
        g.arc(XN(LG_NC), Y(LG_TC), 3.2, 0, Math.PI * 2);
        g.fill();
        g.restore();
        txt(L('liquidGas'), LAY.liquidGas[0], LAY.liquidGas[1], { align: LAY.liquidGasAlign, a: 0.9 * aLG });
        txt(L('liquidGasT'), LAY.liquidGas[0], LAY.liquidGas[1] - 10, { align: LAY.liquidGasAlign, mono: true, a: 0.8 * aLG });
      }
      // ---- nuclear matter: (n_0, 0)
      if (aNM > 0.01) {
        g.save();
        g.globalAlpha = aNM;
        g.fillStyle = '#e4684f';
        g.beginPath();
        g.arc(XN(1), Y(0), 4.5, 0, Math.PI * 2);
        g.fill();
        g.restore();
        txt(L('nuclei'), axU(1) + 0.012, 33, { a: 0.92 * aNM });
        txt(L('n0'), axU(1) + 0.012, 22, { mono: true, a: 0.8 * aNM });
      }
      // ---- hypothetical: first-order mixed phase, critical point
      if (aFO > 0.01) {
        g.save();
        g.beginPath();
        for (const q of mixed) g.lineTo(XN(q.hadron), Y(q.T));
        for (let i = mixed.length - 1; i >= 0; i--) g.lineTo(XN(mixed[i].quark), Y(mixed[i].T));
        g.closePath();
        g.fillStyle = fg;
        g.globalAlpha = 0.06 * aFO;
        g.fill();
        g.globalAlpha = aFO;
        g.strokeStyle = fg;
        g.lineWidth = 1.5;
        g.setLineDash([7, 5]);
        g.stroke();
        g.restore();
        const pf = narrow ? LAY.firstOrderN : LAY.firstOrder;
        txt(L('firstOrder'), pf[0], pf[1], { a: 0.9 * aFO });
        if (!narrow) txt(L('hypothesis'), pf[0], pf[1] - 12, { a: 0.7 * aFO, italic: true });
      }
      const aC = a[IX['critical-point']];
      if (aC > 0.01) {
        g.save();
        g.globalAlpha = aC;
        g.strokeStyle = fg;
        g.lineWidth = 1;
        g.setLineDash([3, 3]);
        g.beginPath();
        // range of model estimates (the μ_B–T region mapped point by point; not an error ellipse)
        polyline(cpPoly);
        g.closePath();
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = ctx.theme.bg;
        g.beginPath();
        g.arc(XN(nCP), Y(CP.T), 5, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = fg;
        g.lineWidth = 1.8;
        g.stroke();
        g.restore();
        txt(L('criticalPoint'), LAY.criticalPoint[0], LAY.criticalPoint[1], { a: 0.95 * aC });
        if (!narrow) txt(L('somewhere'), LAY.criticalPoint[0], LAY.criticalPoint[1] - 12, { a: 0.7 * aC, italic: true });
      }
      // ---- horn (B8): NA49's K⁺/π⁺ maximum, as an inset over the hadron-gas corner, linked to its freeze-out point
      const aH = a[IX.horn];
      if (aH > 0.01) drawHorn(g, r, XN, Y, aH, narrow);
      // ---- freeze-out curve, beam-energy scan
      const iScan = IX['energy-scan'];
      const iCurve = IX['freezeout-curve'];
      const aScan = a[iScan];
      const aCurve = a[iCurve];
      const aExp = a[IX.experiments];
      if (aScan > 0.01) {
        const fNow = idx === iScan ? progD : 1;
        const arrowsA = (idx === iScan ? 1 : idx === iCurve ? 0.28 : 0) * aScan;
        // arrows: from a schematic compressed stage (high density) to the freeze-out point, for six √s
        if (arrowsA > 0.01) {
          const f01 = (sq: number) => Math.log(sq / S_LO) / Math.log(S_HI / S_LO);
          const arrow = (sq: number, emphasis: number) => {
            const fp = foPoint(fracOf(sq));
            const Ti = 120 + (420 - 120) * f01(sq);
            let x0 = XN(nPeak(sq));
            let y0 = Y(Ti);
            const x1 = XN(fp.n);
            const y1 = Y(fp.T);
            // clip the start at the plot top (in pixels)
            if (y0 < r.y) {
              const t = (r.y - y0) / (y1 - y0);
              x0 = x0 + (x1 - x0) * t;
              y0 = r.y;
            }
            g.save();
            g.strokeStyle = acc;
            g.fillStyle = acc;
            g.globalAlpha = arrowsA * (0.25 + 0.75 * emphasis);
            g.lineWidth = 1 + 1.4 * emphasis;
            g.beginPath();
            g.moveTo(x0, y0);
            g.lineTo(x1, y1);
            g.stroke();
            arrowHead(g, x1, y1, Math.atan2(y1 - y0, x1 - x0), 6 + 3 * emphasis);
            g.restore();
          };
          for (const sq of S_LIST) arrow(sq, 0);
          if (idx === iScan) arrow(sOf(fNow), 1);
        }
        // trail along freeze-out points
        const trailN = 160;
        const upto = idx >= iCurve ? 1 : fNow;
        const lineA = idx >= IX.experiments ? 0.4 : 0.9;
        g.save();
        g.strokeStyle = acc;
        g.globalAlpha = (idx === iScan ? 0.55 : lineA) * aScan;
        g.lineWidth = 1.5;
        g.beginPath();
        for (let i = 0; i <= trailN; i++) {
          const q = foPoint((i / trailN) * upto);
          i ? g.lineTo(XN(q.n), Y(q.T)) : g.moveTo(XN(q.n), Y(q.T));
        }
        g.stroke();
        g.restore();
        // marker and readout (bottom left, on a plate: the liquid–gas dome sits there)
        if (idx === iScan || idx === iCurve) {
          const fm = idx === iScan ? fNow : progD;
          const q = foPoint(fm);
          g.save();
          g.fillStyle = acc;
          g.strokeStyle = ctx.theme.bg;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(XN(q.n), Y(q.T), 5, 0, Math.PI * 2);
          g.stroke();
          g.fill();
          g.restore();
          const label = q.s >= 1000 ? `$\\sqrt{s_{NN}} = ${fmt(q.s / 1000, 2)}\\,\\mathrm{TeV}$` : `$\\sqrt{s_{NN}} = ${fmt(q.s, q.s < 10 ? 1 : 0)}\\,\\mathrm{GeV}$`;
          const readout = `$n_B = ${fmt(q.n, 2)}\\,n_0$  ·  $T = ${fmt(q.T)}\\,\\mathrm{MeV}$`;
          g.save();
          g.font = FONT_MONO;
          g.fillStyle = ctx.theme.bg;
          g.globalAlpha = 0.88;
          g.fillRect(r.x + 6, r.y + r.h - 50, 196, 40);
          g.fillStyle = fg;
          g.globalAlpha = 0.9;
          g.textAlign = 'left';
          g.textBaseline = 'alphabetic';
          fillTextMath(g, label, r.x + 14, r.y + r.h - 34);
          fillTextMath(g, readout, r.x + 14, r.y + r.h - 16);
          g.restore();
        }
      }
      if (aCurve > 0.01) {
        const pts = S_LIST.map((sq) => ({ f: fracOf(sq), ...foPoint(fracOf(sq)) }));
        for (const q of pts) {
          const vis = idx === iCurve ? smooth(q.f - 0.02, q.f + 0.01, progD) : 1;
          if (vis < 0.02) continue;
          g.save();
          g.globalAlpha = vis * aCurve * (idx >= IX.experiments ? 0.5 : 1);
          g.fillStyle = ctx.theme.bg;
          g.strokeStyle = acc;
          g.lineWidth = 1.5;
          g.beginPath();
          g.arc(XN(q.n), Y(q.T), 3.6, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.restore();
          if (idx <= iCurve && q.s < 1000 && Math.abs(q.s - 62.4) > 0.5) {
            const lab = `${fmt(q.s, 1)} GeV`;
            // 200 GeV sits next to the y axis and under the 'early universe' note: label it below, to the right
            const lowRight = Math.abs(q.s - 200) < 1;
            // at the turning point, and (linear axis) next to the y axis: label to the right of the point
            const right = Math.abs(q.s - 7.7) < 0.1 || (LINEAR && q.s < 5);
            txtAt(lab, XN(q.n) + (lowRight || right ? 9 : 0), q.T + (lowRight ? -10 : right ? 0 : 13), { mono: true, a: 0.75 * vis * aCurve, align: lowRight || right ? 'left' : 'center' });
          }
        }
        const pz = narrow ? LAY.freezeoutN : LAY.freezeout;
        txt(L('freezeout'), pz[0], pz[1], { a: 0.9 * aCurve * (idx >= IX.experiments ? 0.5 : 1), align: 'left' });
        // the turning point: the densest freeze-out
        if (idx === iCurve) {
          const kMax = smooth(fracOf(sMax) - 0.02, fracOf(sMax) + 0.02, progD) * aCurve;
          if (kMax > 0.01) {
            const xm = XN(nMaxFO);
            const ym = Y(tOfS(sMax));
            g.save();
            g.strokeStyle = fg;
            g.globalAlpha = 0.5 * kMax;
            g.setLineDash([2, 3]);
            g.beginPath();
            g.moveTo(xm, ym + 6);
            g.lineTo(xm, Y(0));
            g.stroke();
            g.restore();
            txtAt(L('foMax'), xm + 6, narrow ? 60 : 66, { a: 0.85 * kMax });
            txtAt(`$\\approx ${fmt(nMaxFO, 2)}\\,n_0$, $\\sqrt{s_{NN}} \\approx ${fmt(sMax, 0)}$ GeV`, xm + 6, narrow ? 50 : 55, { mono: true, a: 0.75 * kMax });
          }
        }
      }
      // ---- experiments: lanes below the freeze-out curve
      if (aExp > 0.01) {
        g.save();
        g.fillStyle = ctx.theme.bg;
        g.globalAlpha = 0.93 * aExp;
        g.fillRect(r.x + 1, r.y - 20, r.w, r.h + 19);
        g.restore();
        // One lane per experiment (staircase, highest energy on top), each with its own bar spanning that experiment's
        // freeze-out density range (the curve turns back, so the range runs from its least to its most dense point).
        // A thick segment on the freeze-out curve and a dotted connector show where the range sits in the diagram.
        // Encoding without a legend: collider = solid bar in the accent, fixed target = hollow outlined bar in the second
        // colour, planned = hollow dashed bar. Every lane is labelled at its bar with name, kind and √s range.
        const pitch = Math.max(13, Math.min(18, (r.h - 24) / EXPS.length));
        const laneY = (k: number) => r.y + r.h - 8 - (EXPS.length - 1 - k) * pitch;
        const fmtS = (v: number) => (v >= 1000 ? fmt(v / 1000, 2) : fmt(v, 1));
        EXPS.forEach((e, k) => {
          const sp = spans[k];
          const col = e.collider ? acc : ctx.theme.accent2;
          const yL = laneY(k);
          const x0 = XN(sp.lo.n);
          const x1 = Math.max(XN(sp.hi.n), x0 + 6);
          g.save();
          g.globalAlpha = 0.9 * aExp;
          g.strokeStyle = col;
          g.fillStyle = col;
          // thick segment on the freeze-out curve + dotted connector down to the lane bar
          g.lineWidth = 3.5;
          g.beginPath();
          polyline(sp.pts);
          g.stroke();
          g.lineWidth = 1;
          g.globalAlpha = 0.35 * aExp;
          g.setLineDash([2, 3]);
          g.beginPath();
          g.moveTo(XN(sp.hi.n), Y(sp.hi.T) + 2);
          g.lineTo(XN(sp.hi.n), yL - 4);
          g.stroke();
          g.setLineDash([]);
          // lane bar
          g.globalAlpha = 0.95 * aExp;
          if (e.collider) g.fillRect(x0, yL - 4, x1 - x0, 8);
          else {
            g.globalAlpha = 0.18 * aExp;
            g.fillRect(x0, yL - 4, x1 - x0, 8);
            g.globalAlpha = 0.95 * aExp;
            g.lineWidth = 1.5;
            if (e.planned) g.setLineDash([4, 3]);
            g.strokeRect(x0 + 0.75, yL - 3.25, x1 - x0 - 1.5, 6.5);
            g.setLineDash([]);
          }
          g.restore();
          // direct label at the bar: name, then kind and range (as much as fits)
          const name = L(e.key);
          const kind = L(e.planned ? 'tagPlanned' : e.collider ? 'tagCollider' : 'tagFixed');
          const range = e.hi >= 1000 ? fmtS(e.lo) + '–' + fmtS(e.hi) + ' TeV' : fmtS(e.lo) + '–' + fmtS(e.hi) + ' GeV';
          g.save();
          g.textBaseline = 'middle';
          g.font = FONT_SANS;
          const wName = g.measureText(name).width;
          g.font = FONT_MONO.replace(/d+px/, '10.5px');
          const room = W - 6 - (x1 + 8);
          const wFull = g.measureText('  ' + kind + ' · ' + range).width;
          const wKind = g.measureText('  ' + kind).width;
          const tail = wName + wFull <= room ? '  ' + kind + ' · ' + range : wName + wKind <= room ? '  ' + kind : '';
          const total = wName + (tail ? g.measureText(tail).width : 0);
          const onLeft = x1 + 8 + total > W - 6 && x0 - 8 - total > r.x;
          const lx = onLeft ? x0 - 8 - total : x1 + 8;
          g.globalAlpha = 0.85 * aExp;
          g.fillStyle = ctx.theme.bg;
          g.fillRect(lx - 3, yL - 8, total + 6, 16);
          g.globalAlpha = 0.92 * aExp;
          g.fillStyle = fg;
          g.textAlign = 'left';
          g.font = FONT_SANS;
          g.fillText(name, lx, yL);
          if (tail) {
            g.font = FONT_MONO.replace(/d+px/, '10.5px');
            g.globalAlpha = 0.6 * aExp;
            g.fillText(tail, lx + wName, yL);
          }
          g.restore();
        });
      }
    }

    function drawHorn(g: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, XN: (n: number) => number, Y: (v: number) => number, k: number, narrow: boolean) {
      const fg = ctx.theme.fg;
      const acc = ctx.theme.accent;
      // where 30A GeV lands on the map: its chemical freeze-out point (next to the densest freeze-out)
      const nH = nOfS(HORN_S);
      const TH = tOfS(HORN_S);
      // inset box: lower-left (hadron gas) on desktop; on phones it takes the lower two thirds of the plot
      const bx = r.x + (narrow ? 4 : r.w * 0.035);
      const bw = narrow ? r.w - 8 : r.w * 0.3;
      const by = narrow ? r.y + r.h * 0.34 : Y(122);
      const bh = r.y + r.h - by - (narrow ? 4 : 10);
      g.save();
      g.globalAlpha = 0.95 * k;
      g.fillStyle = ctx.theme.bg;
      g.fillRect(bx, by, bw, bh);
      g.globalAlpha = 0.35 * k;
      g.strokeStyle = fg;
      g.lineWidth = 1;
      g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
      g.restore();
      const ir = { x: bx + 44, y: by + 40, w: bw - 44 - 16, h: bh - 40 - 40 };
      const sLo = 2;
      const sHi = 6000;
      const xi = (sv: number) => ir.x + ((Math.log(sv) - Math.log(sLo)) / (Math.log(sHi) - Math.log(sLo))) * ir.w;
      const yi = (v: number) => ir.y + ir.h - (v / 0.25) * ir.h;
      g.save();
      g.globalAlpha = 0.9 * k;
      g.fillStyle = acc;
      g.strokeStyle = ctx.theme.bg;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(XN(nH), Y(TH), 5, 0, Math.PI * 2);
      g.stroke();
      g.fill();
      g.strokeStyle = acc;
      g.lineWidth = 1;
      g.setLineDash([2, 3]);
      g.globalAlpha = 0.7 * k;
      g.beginPath();
      g.moveTo(XN(nH) - 4, Y(TH) + 4);
      g.lineTo(xi(HORN_S) + 4, yi(hornAA(HORN_S)) - 8);
      g.stroke();
      g.restore();
      // title and axes of the sketch
      g.save();
      g.font = FONT_SANS;
      g.fillStyle = fg;
      g.textAlign = 'left';
      g.textBaseline = 'alphabetic';
      g.globalAlpha = 0.95 * k;
      fillTextMath(g, L('hornTitle'), bx + 10, by + 20);
      g.strokeStyle = fg;
      g.lineWidth = 1;
      g.globalAlpha = 0.45 * k;
      g.beginPath();
      g.moveTo(ir.x, ir.y);
      g.lineTo(ir.x, ir.y + ir.h);
      g.lineTo(ir.x + ir.w, ir.y + ir.h);
      g.stroke();
      g.font = FONT_MONO;
      g.fillStyle = fg;
      g.globalAlpha = 0.6 * k;
      g.textAlign = 'center';
      g.textBaseline = 'top';
      for (const t of [3, 10, 100, 1000]) {
        g.beginPath();
        g.moveTo(xi(t), ir.y + ir.h);
        g.lineTo(xi(t), ir.y + ir.h + 4);
        g.stroke();
        g.fillText(String(t), xi(t), ir.y + ir.h + 6);
      }
      g.textAlign = 'right';
      g.font = FONT_SANS;
      g.globalAlpha = 0.85 * k;
      fillTextMath(g, L('hornX'), ir.x + ir.w, ir.y + ir.h + 20);
      g.textAlign = 'left';
      g.textBaseline = 'bottom';
      fillTextMath(g, L('hornY'), ir.x - 36, ir.y - 4);
      g.restore();
      // curves: A+A with the maximum, p+p smooth (dashed)
      const curve = (f: (sv: number) => number, col: string, width: number, dash: number[], al: number) => {
        g.save();
        g.strokeStyle = col;
        g.lineWidth = width;
        g.setLineDash(dash);
        g.globalAlpha = al * k;
        g.beginPath();
        for (let i = 0; i <= 160; i++) {
          const sv = sLo * Math.pow(sHi / sLo, i / 160);
          i ? g.lineTo(xi(sv), yi(f(sv))) : g.moveTo(xi(sv), yi(f(sv)));
        }
        g.stroke();
        g.restore();
      };
      curve(hornPP, fg, 1.25, [4, 4], 0.6);
      curve(hornAA, acc, 1.9, [], 1);
      const lab = (str: string, x: number, y: number, o: { align?: CanvasTextAlign; color?: string; al?: number; mono?: boolean } = {}) => {
        g.save();
        g.font = o.mono ? FONT_MONO : FONT_SANS;
        g.fillStyle = o.color ?? fg;
        g.globalAlpha = (o.al ?? 0.9) * k;
        g.textAlign = o.align ?? 'left';
        g.textBaseline = 'middle';
        fillTextMath(g, str, x, y);
        g.restore();
      };
      lab(L('hornAA'), xi(400), yi(hornAA(400)) - 12, { align: 'center', color: acc, al: 1 });
      lab(L('hornPP'), xi(400), yi(hornPP(400)) + 14, { align: 'center', al: 0.75 });
      lab(L('hornPeak'), xi(HORN_S) + 8, yi(hornAA(HORN_S)) - 20, { al: 0.95 });
      lab(L('hornS'), xi(HORN_S) + 8, yi(hornAA(HORN_S)) - 6, { mono: true, al: 0.75 });
    }

    const apply = (i: number, p: number, imm: boolean) => {
      idx = i;
      prog = clamp(p);
      if (imm || ctx.reducedMotion) {
        for (let k = 0; k < a.length; k++) a[k] = k === IX.horn ? (idx === k ? 1 : 0) : idx >= k ? 1 : 0;
        progD = prog;
        if (sketchOn === null) sketchOn = !ctx.container.closest('#phase-diagram');
        sketch = idx === 0 && sketchOn ? 1 : 0;
      }
      c.animate = true;
      c.invalidate();
    };
    return {
      setState(state: string, opts: SetStateOptions) {
        const i = Math.max(0, STATES.indexOf(state as (typeof STATES)[number]));
        apply(i, opts.immediate || ctx.reducedMotion ? 1 : opts.direction > 0 ? 0 : 1, opts.immediate);
      },
      setProgress(p) {
        prog = clamp(p);
        c.animate = true;
        c.invalidate();
      },
      resize: c.resize,
      setActive: c.setActive,
      dispose: c.dispose,
    };
  },
};
export default mod;
