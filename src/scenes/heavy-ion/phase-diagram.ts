/**
 * hi.phase-diagram — Canvas2D. The QCD phase diagram, T (MeV) against μ_B (MeV).
 * States are cumulative: each state adds a feature and keeps the earlier ones (except `horn`, a temporary inset).
 *   axes · early-universe · crossover · nuclear-matter · liquid-gas · neutron-star · unknown-region · first-order · horn ·
 *   critical-point · energy-scan (scrub: √s_NN 5020 → 3 GeV) · freezeout-curve (scrub) · experiments
 * Ingredients (model and sources in ./_hi8-phase.ts and src/data/heavy-ion.ts; checked in wave 8, B6):
 *   crossover  lattice T_c(μ_B) = T_0[1 − κ2 (μ_B/T_0)² − κ4 (μ_B/T_0)⁴], T_0 = 158 MeV, κ2 = 0.0153: a ±9 MeV band, solid where
 *              lattice QCD applies (μ_B ≲ 300 MeV), fading and dotted beyond (extrapolation)
 *   freeze-out Andronic et al. (2018) parametrisation of statistical-hadronization fits (T → 158.4 MeV, μ_B = 1307.5/(1+0.288√s))
 *   nuclear matter (923, 0); nuclear liquid–gas critical point T = 17.9 MeV (Elliott et al. 2013)
 *   critical point: hypothetical; dashed region = range of model estimates, lattice disfavours μ_B < 450 MeV
 *   first-order line, unexplored region: hypothetical, dashed and marked "?"
 *   horn (B8): inset sketch of NA49's K⁺/π⁺ maximum at √s_NN ≈ 7.6 GeV (shape only), linked to its freeze-out point.
 * `axes` in the "why" layer (not inside section#phase-diagram) additionally shows a very faint sketch of the regions.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { color as d3color } from 'd3';
import { approach, clamp, createCanvas2D, smooth } from '../shared/canvas2d';
import { fillTextMath } from '../shared/math-label';
import { FONT_MONO, FONT_SANS, plot, plotRect } from '../shared/plot';
import { HI } from '../../data/heavy-ion';
import { arrowHead } from './_s1-common';
import { CP, CP_REGION, LG_CP, MU_LATTICE, MU_NUC, firstOrderT, muOfS, tChem, tOfS, tcOf } from './_hi8-phase';

const STATES = ['axes', 'early-universe', 'crossover', 'nuclear-matter', 'liquid-gas', 'neutron-star', 'unknown-region', 'first-order', 'horn', 'critical-point', 'energy-scan', 'freezeout-curve', 'experiments'] as const;
const IX = Object.fromEntries(STATES.map((s, i) => [s, i])) as Record<(typeof STATES)[number], number>;

const MU_MAX = 1200;
const T_MAX = 200;
const foLine = firstOrderT;
const muOf = muOfS;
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
  const mu = muOf(sOf(f));
  return { mu, T: tOfS(sOf(f)), s: sOf(f) };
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
      const p = plot(g, ctx, r, { min: 0, max: MU_MAX, label: L('xaxis'), ticks: [0, 300, 600, 900, 1200].map((v) => ({ v, label: fmt(v) })) }, { min: 0, max: T_MAX, label: L('yaxis'), ticks: [0, 50, 100, 150, 200].map((v) => ({ v, label: fmt(v) })) });
      p.axes();
      const X = p.X;
      const Y = p.Y;
      const fg = ctx.theme.fg;
      const acc = ctx.theme.accent;
      const txt = (str: string, mu: number, T: number, o: { a?: number; align?: CanvasTextAlign; mono?: boolean; color?: string; italic?: boolean; size?: number } = {}) => {
        g.save();
        g.font = o.mono ? FONT_MONO : o.size ? FONT_SANS.replace('12px', `${o.size}px`) : FONT_SANS;
        if (o.italic) g.font = 'italic ' + g.font;
        g.fillStyle = o.color ?? fg;
        g.globalAlpha = o.a ?? 0.85;
        g.textAlign = o.align ?? 'left';
        g.textBaseline = 'middle';
        fillTextMath(g, str, X(mu), Y(T));
        g.restore();
      };
      // faint sketch of regions (why layer only)
      if (sketch > 0.01) {
        g.save();
        g.globalAlpha = 0.34 * sketch;
        g.strokeStyle = fg;
        g.lineWidth = 1;
        g.setLineDash([2, 5]);
        g.beginPath();
        for (let mu = 0; mu <= 520; mu += 20) {
          mu ? g.lineTo(X(mu), Y(tcOf(mu))) : g.moveTo(X(mu), Y(tcOf(mu)));
        }
        g.stroke();
        g.beginPath();
        g.ellipse(X(930), Y(8), 60, Y(0) - Y(26), 0, Math.PI, 0);
        g.stroke();
        g.restore();
      }
      // ---- region tints (cumulative)
      const aCross = a[IX.crossover];
      if (aCross > 0.01) {
        // plasma: above the boundary, amber; fades beyond the lattice-reliable range until the first-order line is drawn
        const aFO = a[IX['first-order']];
        // one path under the boundary curve with a horizontal alpha gradient (per-column rectangles left visible seams)
        g.save();
        g.beginPath();
        g.rect(r.x, r.y, r.w, r.h);
        g.clip();
        const muEnd = foLine(MU_MAX) > 0.5 ? MU_MAX : 1070;
        const grad = g.createLinearGradient(X(0), 0, X(muEnd), 0);
        for (let k = 0; k <= 12; k++) {
          const m = (k / 12) * muEnd;
          const al = 0.1 * aCross * (1 - smooth(MU_LATTICE + 80, 600, m) * (1 - aFO));
          const col = d3color(acc);
          if (col) {
            col.opacity = Math.max(0, al);
            grad.addColorStop(k / 12, col.formatRgb());
          }
        }
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(X(0), r.y);
        for (let m = 0; m <= muEnd; m += 10) g.lineTo(X(m), Y(Math.max(0, foLine(m))));
        g.lineTo(X(muEnd), Y(0));
        g.lineTo(X(muEnd), r.y);
        g.closePath();
        g.fill();
        g.restore();
      }
      // hatched unexplored region
      const aUnk = a[IX['unknown-region']];
      if (aUnk > 0.01) {
        g.save();
        g.beginPath();
        g.moveTo(X(400), Y(22));
        g.lineTo(X(980), Y(22));
        g.lineTo(X(980), Y(188));
        g.lineTo(X(400), Y(188));
        g.closePath();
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
        g.strokeRect(X(400), Y(188), X(980) - X(400), Y(22) - Y(188));
        g.restore();
        txt('?', narrow ? 760 : 770, narrow ? 125 : 140, { a: 0.55 * aUnk, align: 'center', size: narrow ? 32 : 44 });
        txt(L('unexplored'), narrow ? 590 : 690, narrow ? 62 : 78, { a: 0.8 * aUnk, align: 'center', italic: true });
      }
      // ---- dense regions (deep red family)
      const aNS = a[IX['neutron-star']];
      const aNM = a[IX['nuclear-matter']];
      if (aNS > 0.01) {
        g.save();
        g.fillStyle = '#b3402f';
        g.globalAlpha = 0.45 * aNS;
        // cold: from just above nuclear matter to beyond the axis end (cores reach well above 1 GeV); clipped at the plot edge
        g.save();
        g.beginPath();
        g.rect(r.x, r.y, r.w, r.h);
        g.clip();
        g.beginPath();
        g.ellipse(X(1230), Y(0), X(1230) - X(975), Y(0) - Y(12), 0, Math.PI, 0);
        g.fill();
        g.restore();
        // hot patch: merger remnants (dense and hot)
        g.fillStyle = '#d96a3a';
        g.globalAlpha = 0.17 * aNS;
        g.beginPath();
        g.ellipse(X(1070), Y(62), X(1060) - X(980), Y(55) - Y(80), 0, 0, Math.PI * 2);
        g.fill();
        g.restore();
        txt(L('neutronStars'), narrow ? 1120 : 1110, 22, { align: 'center', a: 0.9 * aNS });
        txt(L('mergers'), 1070, 90, { align: 'center', a: 0.8 * aNS });
        // little arrow from stars up to the hot patch is deliberately omitted: mergers are a separate (transient) population
      }
      // ---- crossover band
      if (aCross > 0.01) {
        const half = 9;
        g.save();
        const n = 80;
        for (let i = 0; i < n; i++) {
          const m0 = (i / n) * 620;
          const m1 = ((i + 1) / n) * 620;
          const al = (0.32 - 0.22 * smooth(MU_LATTICE, 620, m0)) * aCross;
          g.fillStyle = acc;
          g.globalAlpha = al;
          g.beginPath();
          g.moveTo(X(m0), Y(tcOf(m0) + half));
          g.lineTo(X(m1), Y(tcOf(m1) + half));
          g.lineTo(X(m1), Y(tcOf(m1) - half));
          g.lineTo(X(m0), Y(tcOf(m0) - half));
          g.closePath();
          g.fill();
        }
        // centreline beyond reliable range is only an extrapolation: dotted
        g.setLineDash([1.5, 4]);
        g.strokeStyle = acc;
        g.globalAlpha = 0.55 * aCross;
        g.lineWidth = 1.2;
        g.beginPath();
        for (let mu = MU_LATTICE; mu <= CP.mu; mu += 10) {
          mu === MU_LATTICE ? g.moveTo(X(mu), Y(tcOf(mu))) : g.lineTo(X(mu), Y(tcOf(mu)));
        }
        g.stroke();
        g.restore();
        const hi = idx === IX.crossover ? 0.95 : 0.8;
        // phones: the plasma label moves right, clear of the early-universe caption; the crossover label clears the T_c readout
        txt(L('plasma'), narrow ? 880 : 330, narrow ? 192 : 182, { align: 'center', a: hi * aCross });
        txt(L('hadronGas'), 200, 70, { align: 'center', a: hi * aCross });
        // phones: once the freeze-out curve / scan arrow are drawn, this label sits under them, so it is dropped
        if (!(narrow && idx >= IX['energy-scan'])) txt(L('crossover'), narrow ? 330 : 235, tcOf(narrow ? 330 : 235) - 22, { align: 'center', a: hi * aCross });
        txt(L('tcRange'), 14, tcOf(14) - 24, { mono: true, a: 0.85 * aCross });
      }
      // ---- early universe / LHC marker
      const aEU = a[IX['early-universe']];
      if (aEU > 0.01) {
        g.save();
        g.globalAlpha = 0.9 * aEU;
        g.strokeStyle = acc;
        g.fillStyle = acc;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(X(14), Y(196));
        g.lineTo(X(14), Y(170) - 6);
        g.stroke();
        arrowHead(g, X(14), Y(170), Math.PI / 2, 7);
        g.restore();
        txt(L('earlyUniverse'), 36, 188, { a: 0.95 * aEU });
        txt(L('cooling'), 36, 174, { a: 0.6 * aEU, italic: true });
      }
      // ---- liquid–gas
      const aLG = a[IX['liquid-gas']];
      if (aLG > 0.01) {
        g.save();
        g.globalAlpha = aLG;
        g.strokeStyle = '#e4684f';
        g.lineWidth = 1.5;
        g.beginPath();
        for (let i = 0; i <= 20; i++) {
          const T = (i / 20) * LG_CP.T;
          const mu = MU_NUC - (MU_NUC - LG_CP.mu) * (T / LG_CP.T) ** 1.6;
          i ? g.lineTo(X(mu), Y(T)) : g.moveTo(X(mu), Y(T));
        }
        g.stroke();
        g.fillStyle = '#e4684f';
        g.beginPath();
        g.arc(X(LG_CP.mu), Y(LG_CP.T), 3.2, 0, Math.PI * 2);
        g.fill();
        g.restore();
        txt(L('liquidGas'), 893, 46, { align: 'right', a: 0.9 * aLG });
        txt(L('liquidGasT'), 893, 34, { align: 'right', mono: true, a: 0.8 * aLG });
      }
      // ---- nuclear matter
      if (aNM > 0.01) {
        g.save();
        g.globalAlpha = aNM;
        g.fillStyle = '#e4684f';
        g.beginPath();
        g.arc(X(MU_NUC), Y(0), 4.5, 0, Math.PI * 2);
        g.fill();
        g.restore();
        txt(L('nuclei'), 896, 21, { align: 'right', a: 0.92 * aNM });
        txt(L('n0'), 896, 9, { align: 'right', mono: true, a: 0.8 * aNM });
      }
      // ---- hypothetical: first-order line, critical point
      const aF = a[IX['first-order']];
      if (aF > 0.01) {
        g.save();
        g.globalAlpha = aF;
        g.strokeStyle = fg;
        g.lineWidth = 1.5;
        g.setLineDash([7, 5]);
        g.beginPath();
        for (let mu = CP.mu; mu <= 1060; mu += 8) {
          const T = foLine(mu);
          mu === CP.mu ? g.moveTo(X(mu), Y(T)) : g.lineTo(X(mu), Y(Math.max(0, T)));
        }
        g.stroke();
        g.restore();
        txt(L('firstOrder'), 800, 98, { a: 0.9 * aF });
        if (!narrow) txt(L('hypothesis'), 800, 86, { a: 0.7 * aF, italic: true }); // phones: the '?' in the label already says it
      }
      const aC = a[IX['critical-point']];
      if (aC > 0.01) {
        g.save();
        g.globalAlpha = aC;
        g.strokeStyle = fg;
        g.lineWidth = 1;
        g.setLineDash([3, 3]);
        g.beginPath();
        // range of model estimates (not an error ellipse); lattice QCD disfavours the part left of 450 MeV
        g.ellipse(X(CP_REGION.mu), Y(CP_REGION.T), X(CP_REGION.mu + CP_REGION.rMu) - X(CP_REGION.mu), Y(CP_REGION.T - CP_REGION.rT) - Y(CP_REGION.T), 0, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
        g.fillStyle = ctx.theme.bg;
        g.beginPath();
        g.arc(X(CP.mu), Y(CP.T), 5, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = fg;
        g.lineWidth = 1.8;
        g.stroke();
        g.restore();
        // phones: the label goes below the region, clear of the crossover band and its label; the model note is dropped
        txt(L('criticalPoint'), CP.mu, narrow ? CP_REGION.T - CP_REGION.rT - 9 : CP.T + 34, { align: 'center', a: 0.95 * aC });
        if (!narrow) txt(L('somewhere'), CP.mu, CP_REGION.T - CP_REGION.rT - 10, { align: 'center', a: 0.7 * aC, italic: true });
      }
      // ---- horn (B8): NA49's K⁺/π⁺ maximum, as an inset over the hadron-gas corner, linked to its freeze-out point
      const aH = a[IX.horn];
      if (aH > 0.01) drawHorn(g, r, X, Y, aH, narrow);
      // ---- freeze-out curve, beam-energy scan
      const iScan = IX['energy-scan'];
      const iCurve = IX['freezeout-curve'];
      const aScan = a[iScan];
      const aCurve = a[iCurve];
      const aExp = a[IX.experiments];
      if (aScan > 0.01) {
        const fNow = idx === iScan ? progD : 1;
        const arrowsA = (idx === iScan ? 1 : idx === iCurve ? 0.28 : 0) * aScan;
        // arrows: fireball cooling paths for six √s
        if (arrowsA > 0.01) {
          const arrow = (sq: number, emphasis: number) => {
            const f = fracOf(sq);
            const fp = foPoint(f);
            const Ti = 120 + (420 - 120) * f01(sq);
            const mui = 0.45 * fp.mu;
            // clip start at plot top
            let x0 = mui;
            let y0 = Ti;
            if (y0 > T_MAX) {
              const t = (y0 - T_MAX) / (y0 - fp.T);
              x0 = mui + (fp.mu - mui) * t;
              y0 = T_MAX;
            }
            g.save();
            g.strokeStyle = acc;
            g.fillStyle = acc;
            g.globalAlpha = arrowsA * (0.25 + 0.75 * emphasis);
            g.lineWidth = 1 + 1.4 * emphasis;
            g.beginPath();
            g.moveTo(X(x0), Y(y0));
            g.lineTo(X(fp.mu), Y(fp.T));
            g.stroke();
            const ang = Math.atan2(Y(fp.T) - Y(y0), X(fp.mu) - X(x0));
            arrowHead(g, X(fp.mu), Y(fp.T), ang, 6 + 3 * emphasis);
            g.restore();
          };
          function f01(sq: number) {
            return Math.log(sq / S_LO) / Math.log(S_HI / S_LO);
          }
          for (const sq of S_LIST) arrow(sq, 0);
          if (idx === iScan) arrow(sOf(fNow), 1);
        }
        // trail along freeze-out points
        const trailN = 120;
        const upto = idx >= iCurve ? 1 : fNow;
        const lineA = idx >= IX.experiments ? 0.4 : 0.9;
        g.save();
        g.strokeStyle = acc;
        g.globalAlpha = (idx === iScan ? 0.55 : lineA) * aScan;
        g.lineWidth = 1.5;
        g.beginPath();
        for (let i = 0; i <= trailN; i++) {
          const f = (i / trailN) * upto;
          const q = foPoint(f);
          i ? g.lineTo(X(q.mu), Y(q.T)) : g.moveTo(X(q.mu), Y(q.T));
        }
        g.stroke();
        g.restore();
        // marker
        if (idx === iScan || idx === iCurve) {
          const fm = idx === iScan ? fNow : progD;
          const q = foPoint(fm);
          g.save();
          g.fillStyle = acc;
          g.strokeStyle = ctx.theme.bg;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(X(q.mu), Y(q.T), 5, 0, Math.PI * 2);
          g.stroke();
          g.fill();
          g.restore();
          const label = q.s >= 1000 ? `$\\sqrt{s_{NN}} = ${fmt(q.s / 1000, 2)}\\,\\mathrm{TeV}$` : `$\\sqrt{s_{NN}} = ${fmt(q.s, q.s < 10 ? 1 : 0)}\\,\\mathrm{GeV}$`;
          const readout = `$\\mu_B = ${fmt(q.mu)}\\,\\mathrm{MeV}$  ·  $T = ${fmt(q.T)}\\,\\mathrm{MeV}$`;
          g.save();
          g.font = FONT_MONO;
          if (narrow) {
            // phones: a plate behind the readout keeps the background labels from running through it
            g.fillStyle = ctx.theme.bg;
            g.globalAlpha = 0.88;
            g.fillRect(r.x + 6, r.y + r.h - 50, 196, 40);
          }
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
          g.arc(X(q.mu), Y(q.T), 3.6, 0, Math.PI * 2);
          g.fill();
          g.stroke();
          g.restore();
          if (idx <= iCurve && q.s < 1000 && Math.abs(q.s - 62.4) > 0.5) {
            // phones: the 200 GeV label goes below the curve (above it the 'early universe' note sits)
            const lab = `${fmt(q.s, 1)} GeV`;
            const lowLeft = narrow && Math.abs(q.s - 200) < 1; // keep clear of the y-axis tick labels
            txt(lab, lowLeft ? q.mu + 12 : q.mu, q.T + (lowLeft ? -13 : 13), { mono: true, a: 0.75 * vis * aCurve, align: lowLeft ? 'left' : 'center' });
          }
        }
        txt(L('freezeout'), narrow ? 14 : 250, tChem(narrow ? 14 : 250) - (narrow ? 48 : 36), { a: 0.9 * aCurve * (idx >= IX.experiments ? 0.5 : 1), align: narrow ? 'left' : 'center' });
      }
      // ---- experiments: lanes below the freeze-out curve
      if (aExp > 0.01) {
        g.save();
        g.fillStyle = ctx.theme.bg;
        g.globalAlpha = 0.93 * aExp;
        g.fillRect(r.x + 1, r.y - 20, r.w, r.h + 19);
        g.restore();
        // One lane per experiment (staircase, highest energy on top), each with its own bar spanning that experiment's μ_B range.
        // A thick segment on the freeze-out curve and a dotted connector show where the range sits in the diagram.
        // Encoding without a legend: collider = solid bar in the accent, fixed target = hollow outlined bar in the second colour,
        // planned = hollow dashed bar. Every lane is labelled at its bar with name, kind and √s range.
        const pitch = Math.max(13, Math.min(18, (r.h - 24) / EXPS.length));
        const laneY = (k: number) => r.y + r.h - 8 - (EXPS.length - 1 - k) * pitch;
        const narrowLbl = W < 520;
        const fmtS = (v: number) => (v >= 1000 ? fmt(v / 1000, 2) : fmt(v, 1));
        EXPS.forEach((e, k) => {
          const mLo = muOf(e.hi);
          const mHi = muOf(e.lo);
          const col = e.collider ? acc : ctx.theme.accent2;
          const yL = laneY(k);
          const x0 = X(mLo);
          const x1 = Math.max(X(mHi), x0 + 6);
          g.save();
          g.globalAlpha = 0.9 * aExp;
          g.strokeStyle = col;
          g.fillStyle = col;
          // thick segment on the freeze-out curve + dotted connector down to the lane bar
          g.lineWidth = 3.5;
          g.beginPath();
          const n = 30;
          for (let i = 0; i <= n; i++) {
            const mu = mLo + (((x1 - x0) / (X(1) - X(0))) * i) / n;
            i ? g.lineTo(X(mu), Y(tChem(mu))) : g.moveTo(X(mu), Y(tChem(mu)));
          }
          g.stroke();
          g.lineWidth = 1;
          g.globalAlpha = 0.35 * aExp;
          g.setLineDash([2, 3]);
          g.beginPath();
          g.moveTo(x1, Y(tChem(mHi)) + 2);
          g.lineTo(x1, yL - 4);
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
          // plate in the stage colour: the lane labels cross the thick curve segments and the faded diagram below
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

    function drawHorn(g: CanvasRenderingContext2D, r: { x: number; y: number; w: number; h: number }, X: (v: number) => number, Y: (v: number) => number, k: number, narrow: boolean) {
      const fg = ctx.theme.fg;
      const acc = ctx.theme.accent;
      // where 30A GeV lands on the map: its chemical freeze-out point
      const muH = muOf(HORN_S);
      const TH = tOfS(HORN_S);
      // inset box: lower-left (hadron gas) on desktop; on phones it takes the lower two thirds of the plot
      const bx = r.x + (narrow ? 4 : r.w * 0.035);
      const bw = narrow ? r.w - 8 : r.w * 0.36;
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
      // leader from the freeze-out point to the inset's peak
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
      g.arc(X(muH), Y(TH), 5, 0, Math.PI * 2);
      g.stroke();
      g.fill();
      g.strokeStyle = acc;
      g.lineWidth = 1;
      g.setLineDash([2, 3]);
      g.globalAlpha = 0.7 * k;
      g.beginPath();
      g.moveTo(X(muH) - 4, Y(TH) + 4);
      g.lineTo(xi(HORN_S) + 4, yi(hornAA(HORN_S)) - 8);
      g.stroke();
      g.restore();
      // title and axes of the sketch
      g.save();
      g.globalAlpha = k;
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
        g.fillText(t >= 1000 ? '1000' : String(t), xi(t), ir.y + ir.h + 6);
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
      // both labels above the curve, right of the peak (the curve falls slowly there and would run through them)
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
