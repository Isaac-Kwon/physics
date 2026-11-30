/**
 * nu.setups — P2: eight neutrino experiments on one common schematic, then a summary map of L against E.
 *
 * Common strip (all states but `l-over-e`): source glyph (left) -> dashed neutrino path -> detector glyph (right); a LOG distance axis
 * 1 m ... 1e26 m under it with the experiment's baseline as an accent marker that slides between states (approach, ~0.8 s); a
 * vertical LOG target-mass axis 1 kg ... 1 Gt at the right with the detector's mass as a bar. Under the strip, a small plot of
 * what the setup measures. Everything drawn in a state is a quantity or a label; the one neutrino dash that runs source -> detector
 * on entering a state is the direction of travel.
 *
 * Physics in the insets (all schematic, round parameters from NU / PDG):
 *  reactor   : 3-flavour vacuum survival probability, Delta_ij = 1.267 dm2_ij L / E, L = 52.5 km, E = 1.8-8 MeV
 *              P = 1 - cos^4(th13) sin^2(2 th12) sin^2(D21) - sin^2(2 th13) (cos^2(th12) sin^2(D31) + sin^2(th12) sin^2(D32)).
 *              Normal ordering: |dm2_31| = 2.5e-3, |dm2_32| = 2.5e-3 - 7.5e-5. Inverted: |dm2_32| = 2.5e-3, |dm2_31| = 2.5e-3 - 7.5e-5.
 *              Faint fill: reactor flux (falling exponential of a quadratic) x IBD cross-section (E - 1.293) sqrt((E - 1.293)^2 - 0.511^2).
 *  beam      : nu_mu -> nu_e at L = 1300 km, first order in alpha = dm2_21 / dm2_31 and sin(th13) with constant-density matter effect
 *              (Cervera et al. 2000, Freund 2001; rho = 2.8 g/cm3, A = 7.6e-5 eV2 rho E / dm2_31, Ye = 1/2). Antineutrinos: delta -> -delta, A -> -A.
 *              Curves for delta_CP = -90 deg (accent: nu, accent2: nubar) and for delta_CP = 0 (thin).
 *  atmospheric: mu-like events vs cos(zenith): path L = -R cos(z) + sqrt(R^2 cos^2(z) + 2 R h + h^2) (h = 15 km, R = 6371 km), probability
 *              1 - sin^2(2 th23) sin^2(1.267 dm2_31 L / E) averaged over E = 1-10 GeV with weight dE E^-1.7; "no oscillation" = flat with a
 *              horizon bump (schematic).
 *  l-over-e  : first maximum of the oscillation: L/E = pi / (2 * 1.267 * dm2) in km/GeV.
 *  telescope : sky circle of 20 deg diameter with a 1 deg radius error circle; log energy axis with the 290 TeV event.
 *  cevns     : arrival-time density at SNS: prompt nu_mu (pulse ~0.7 us FWHM) and delayed nu_e + anti-nu_mu from mu decay, tau = 2.2 us
 *              (the pulse convolved with exp(-t/tau)); beam-off window = background only.
 *  tritium   : last 10 eV of the beta spectrum, rate ~ D sqrt(D^2 - m^2), D = E0 - E; m = 1 eV exaggerated; qU threshold.
 *  double-beta: Q-values on an energy axis with the 2615 keV Tl-208 line.
 * Simplifications: mass bar uses round numbers (JUNO 20 kt, Super-K 50 kt with 22.5 kt fiducial, DUNE 70 kt, IceCube ~1 Gt, COHERENT 14.6 kg, CUPID ~450 kg).
 */
import type { SceneModule, SceneContext } from '../shared/types';
import { createCanvas2D, approach, clamp, smooth, lerp } from '../shared/canvas2d';
import { plot, FONT_MONO, FONT_SANS, type Rect } from '../shared/plot';
import { arrow, dot, line, ring, rect, txt } from '../common/_draw';
import { drawRichLabel } from '../shared/math-label';
import { dprCap } from '../../lib/device';

const STATES = ['reactor', 'beam', 'atmospheric', 'l-over-e', 'telescope', 'cevns', 'tritium', 'double-beta'] as const;
type St = (typeof STATES)[number];
type G = CanvasRenderingContext2D;

const KM_PER_GEV_PER_EV2 = Math.PI / (2 * 1.267); // L/E of the first maximum = this / dm2 (km/GeV, eV^2)
const LOG_MAX = 26; // distance axis: 1 m .. 1e26 m
const KG_MAX = 12; // mass axis: 1 kg .. 1e12 kg

// ---------- physics ----------
const S2_2T12 = 0.85;
const S2_2T13 = 0.085;
const C2T12 = (1 + Math.sqrt(1 - S2_2T12)) / 2;
const S2T12 = 1 - C2T12;
const C4T13 = ((1 + Math.sqrt(1 - S2_2T13)) / 2) ** 2;
const DM21 = 7.5e-5;
const DM31 = 2.5e-3;
const sq = (x: number) => x * x;
const survival = (E_MeV: number, normal: boolean) => {
  const L = 52.5;
  const E = E_MeV / 1000;
  const d31 = normal ? DM31 : DM31 - DM21;
  const d32 = normal ? DM31 - DM21 : DM31;
  const D = (dm2: number) => 1.267 * dm2 * (L / E);
  return 1 - C4T13 * S2_2T12 * sq(Math.sin(D(DM21))) - S2_2T13 * (C2T12 * sq(Math.sin(D(d31))) + S2T12 * sq(Math.sin(D(d32))));
};
const reactorShape = (E: number) => {
  if (E <= 1.806) return 0;
  const flux = Math.exp(0.87 - 0.16 * E - 0.091 * E * E);
  const ee = E - 1.293;
  return flux * ee * Math.sqrt(Math.max(0, ee * ee - 0.511 * 0.511));
};
const SHAPE_MAX = Math.max(...Array.from({ length: 200 }, (_, i) => reactorShape(1.8 + (6.2 * i) / 199)));

const S22T13 = S2_2T13;
const S2T23 = 0.5;
const C2T23 = 0.5;
const ALPHA = DM21 / DM31;
const XI = Math.sqrt(1 - (1 - Math.sqrt(1 - S2_2T13)) / 2) * Math.sqrt(S2_2T12) * 1; // cos(th13) sin(2 th12) sin(2 th23)
const appear = (E: number, antinu: boolean, deltaDeg: number) => {
  const L = 1300;
  const Dl = 1.267 * DM31 * (L / E); // = dm2 L / 4E
  const s = antinu ? -1 : 1;
  const A = s * 7.6e-5 * 2.8 * E / DM31;
  const d = (deltaDeg * Math.PI) / 180 * s;
  const f = Math.sin((1 - A) * Dl) / (1 - A);
  const g = Math.sin(A * Dl) / A;
  const p =
    S2T23 * S22T13 * f * f +
    ALPHA * Math.sqrt(S22T13) * XI * (-Math.sin(d) * Math.sin(Dl) * g * f + Math.cos(d) * Math.cos(Dl) * g * f) +
    ALPHA * ALPHA * S2_2T12 * C2T23 * g * g;
  return Math.max(0, p);
};
const R_EARTH = 6371;
const pathKm = (c: number) => -R_EARTH * c + Math.sqrt(R_EARTH * R_EARTH * c * c + 2 * R_EARTH * 15 + 15 * 15);
const muLike = (c: number, osc: boolean) => {
  const flat = 1 + 0.3 * Math.exp(-sq(c / 0.28));
  if (!osc) return flat;
  const L = pathKm(c);
  let sw = 0;
  let sp = 0;
  const N = 60;
  for (let i = 0; i < N; i++) {
    const E = 10 ** (i / (N - 1));
    const w = Math.pow(E, -0.7);
    sw += w;
    sp += w * (1 - sq(Math.sin(1.267 * DM31 * (L / E))));
  }
  return flat * (sp / sw);
};

// cevns timing (us)
const T_PULSE_MU = 0.5;
const T_PULSE_SIG = 0.28;
const TAU_MU = 2.2;
const timing = (() => {
  const N = 240;
  const tmax = 12;
  const pulse = (t: number) => Math.exp(-0.5 * sq((t - T_PULSE_MU) / T_PULSE_SIG)) / (T_PULSE_SIG * Math.sqrt(2 * Math.PI));
  const delayed = Array.from({ length: N + 1 }, (_, i) => {
    const t = (i / N) * tmax;
    let s = 0;
    for (let j = 0; j <= i; j++) {
      const tp = (j / N) * tmax;
      s += pulse(tp) * (1 / TAU_MU) * Math.exp(-(t - tp) / TAU_MU);
    }
    return (2 * s * tmax) / N; // nu_e and anti-nu_mu: one each per muon decay
  });
  return { prompt: pulse, delayed: (t: number) => delayed[Math.min(N, Math.max(0, Math.round((t / tmax) * N)))] };
})();

// ---------- layout ----------
interface Lay {
  w: number;
  h: number;
  narrow: boolean;
  m: number;
  x0: number; // distance axis
  x1: number;
  axY: number;
  stripH: number;
  sx: number; // source / detector glyph centres
  dx: number;
  gy: number;
  gh: number;
  mx: number; // mass axis x
  mTop: number;
  ins: { top: number; bottom: number };
}
const layout = (w: number, h: number): Lay => {
  const narrow = w < 520;
  const m = narrow ? 12 : 16;
  const stripH = Math.round(h * (narrow ? 0.5 : 0.48));
  const axY = stripH - (narrow ? 34 : 36);
  const mx = w - m - (narrow ? 30 : 34);
  const x0 = m + 20;
  const x1 = mx - 26;
  const gw = narrow ? 30 : 40;
  return { w, h, narrow, m, x0, x1, axY, stripH, sx: x0 + gw / 2 + 2, dx: x1 - gw / 2 - 4, gy: h < 400 ? Math.round(axY * 0.4) + 8 : Math.round(axY * 0.5) + 12, gh: h < 400 ? 34 : Math.min(axY * 0.46, 56), mx, mTop: 26, ins: { top: stripH + 4, bottom: h - 6 } };
};
const xOfLog = (S: Lay, lg: number) => S.x0 + (lg / LOG_MAX) * (S.x1 - S.x0);
const yOfMass = (S: Lay, lkg: number) => S.axY - (lkg / KG_MAX) * (S.axY - S.mTop);

interface Setup {
  /** log10 of the baseline in metres, or null = zero (inside the detector). */
  base: number | null;
  /** log10 of the target mass in kg, or null = no neutrino target. */
  mass: number | null;
  inner?: number;
}
const SETUPS: Record<Exclude<St, 'l-over-e'>, Setup> = {
  reactor: { base: Math.log10(52.5e3), mass: Math.log10(2e7) },
  beam: { base: Math.log10(1300e3), mass: Math.log10(7e7) },
  atmospheric: { base: Math.log10(15e3), mass: Math.log10(5e7), inner: Math.log10(2.25e7) },
  telescope: { base: Math.log10(3.8e25), mass: 12 },
  cevns: { base: Math.log10(19.3), mass: Math.log10(14.6) },
  tritium: { base: Math.log10(70), mass: null },
  'double-beta': { base: null, mass: Math.log10(450) },
};

// experiments of the L-E map: [name, Elo GeV, Ehi GeV, L km, group, label placement]
type Place = 't' | 'b' | 'l' | 'r';
const EXPS: { name: string; nameS?: string; lo: number; hi: number; L: number; grp: 0 | 1 | 2 | 3; place: Place; dx?: number; dy?: number }[] = [
  { name: 'Daya Bay, RENO', nameS: 'Daya Bay', lo: 2e-3, hi: 8e-3, L: 1.5, grp: 0, place: 't' },
  { name: 'T2K', lo: 0.3, hi: 1.2, L: 295, grp: 0, place: 'l' },
  { name: 'NOvA', lo: 1, hi: 3, L: 810, grp: 0, place: 'r', dy: 3 },
  { name: 'DUNE', lo: 0.5, hi: 5, L: 1300, grp: 0, place: 't' },
  { name: 'atmospheric', lo: 0.1, hi: 100, L: 0, grp: 0, place: 'b' },
  { name: 'DeepCore', lo: 10, hi: 100, L: 12700, grp: 0, place: 't' },
  { name: 'JUNO', lo: 2e-3, hi: 8e-3, L: 52.5, grp: 1, place: 't' },
  { name: 'LSND', lo: 0.02, hi: 0.053, L: 0.03, grp: 2, place: 't' },
  { name: 'MiniBooNE', lo: 0.2, hi: 1.2, L: 0.54, grp: 2, place: 'r' },
  { name: 'COHERENT', lo: 0.01, hi: 0.05, L: 0.02, grp: 3, place: 'b' },
];

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx: SceneContext) {
    const th = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const nf = (v: number, o: Intl.NumberFormatOptions = {}) => ctx.formatNumber(v, { maximumFractionDigits: o.minimumFractionDigits ?? 1, ...o });

    let state: St = 'reactor';
    let prev: St | null = null;
    let fx = 1; // cross-fade of the content layer
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let fresh = false;
    let mk = 0; // log10 distance of the marker (animated)
    let mkInit = false;
    let ms = 0; // log10 mass of the bar (animated)
    let msA = 1; // bar level
    let strip = 1; // strip level (0 in l-over-e)
    let settled = false;
    const off: (HTMLCanvasElement | null)[] = [null, null];

    // ------------------------------------------------------------------ helpers (closed over the theme)
    const fgA = (a: number) => a;
    const T = (g: G, s: string, x: number, y: number, o: { a?: number; c?: string; al?: CanvasTextAlign; mono?: boolean; base?: CanvasTextBaseline } = {}) =>
      txt(g, s, x, y, { color: o.c ?? th.fg, align: o.al ?? 'left', mono: o.mono, base: o.base, alpha: fgA(o.a ?? 0.85) });
    const Tm = (g: G, s: string, x: number, y: number, o: { a?: number; c?: string; al?: CanvasTextAlign; size?: number } = {}) => {
      g.save();
      g.globalAlpha = o.a ?? 0.85;
      g.fillStyle = o.c ?? th.fg;
      drawRichLabel(g, s, x, y, { size: o.size ?? 12, align: o.al === 'center' ? 'center' : o.al === 'right' ? 'right' : 'left', baseline: 'middle' });
      g.restore();
    };
    const dashed = (g: G, x0: number, y0: number, x1: number, y1: number, c: string, a: number, w = 1.2) => line(g, x0, y0, x1, y1, c, w, a, [5, 4]);
    const fillRect = (g: G, x: number, y: number, w: number, h: number, c: string, a: number) => {
      g.save();
      g.globalAlpha = a;
      g.fillStyle = c;
      g.fillRect(x, y, w, h);
      g.restore();
    };
    const fillCircle = (g: G, x: number, y: number, r: number, c: string, a: number) => {
      g.save();
      g.globalAlpha = a;
      g.fillStyle = c;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };
    const poly = (g: G, pts: [number, number][], c: string, w: number, a: number, fill = 0, close = true) => {
      g.save();
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (close) g.closePath();
      if (fill > 0) {
        g.globalAlpha = fill;
        g.fillStyle = c;
        g.fill();
      }
      g.globalAlpha = a;
      g.strokeStyle = c;
      g.lineWidth = w;
      g.stroke();
      g.restore();
    };
    /** One neutrino dash running source -> detector once (0.9 s) after the state has faded in. */
    const run = (g: G, S: Lay, o: { ts: number }, x0: number, x1: number, y: number) => {
      const t = (o.ts - 0.35) / 0.9;
      if (t <= 0 || t >= 1) return;
      const xh = lerp(x0, x1, t);
      const xt = Math.max(x0, xh - 34);
      arrow(g, xt, y, xh, y, th.accent, 2, 0.95, 7);
    };
    const pathLine = (g: G, S: Lay, o: { ts: number }, x0: number, x1: number, a = 0.5) => {
      dashed(g, x0, S.gy, x1, S.gy, th.fg, a);
      run(g, S, o, x0, x1, S.gy);
    };
    const build = (o: { ts: number }, a = 0.3, b = 1.7) => smooth(a, b, o.ts);

    // ------------------------------------------------------------------ glyphs
    const reactorGlyph = (g: G, x: number, y: number, s: number, a: number) => {
      const dome = (cx: number, k: number) => {
        const r = 15 * s * k;
        g.save();
        g.beginPath();
        g.arc(cx, y + 10 * s, r, Math.PI, 0);
        g.lineTo(cx + r, y + 18 * s);
        g.lineTo(cx - r, y + 18 * s);
        g.closePath();
        g.globalAlpha = 0.1 * a;
        g.fillStyle = th.fg;
        g.fill();
        g.globalAlpha = 0.9 * a;
        g.strokeStyle = th.fg;
        g.lineWidth = 1.2;
        g.stroke();
        g.restore();
      };
      dome(x - 10 * s, 0.9);
      dome(x + 12 * s, 1);
    };
    const sphereDetector = (g: G, x: number, y: number, r: number, a: number) => {
      fillCircle(g, x, y, r, th.accent, 0.12 * a);
      ring(g, x, y, r, th.accent, 1.4, a);
      for (let i = 0; i < 26; i++) {
        const t = (i / 26) * Math.PI * 2;
        dot(g, x + Math.cos(t) * (r + 3), y + Math.sin(t) * (r + 3), 1.4, th.fg, 0.75 * a);
      }
    };
    const box = (g: G, x: number, y: number, w: number, h: number, c: string, a: number, fill = 0.12) => {
      fillRect(g, x - w / 2, y - h / 2, w, h, c, fill * a);
      rect(g, x - w / 2, y - h / 2, w, h, c, 1.2, a);
    };
    const cylinder = (g: G, x: number, y: number, w: number, h: number, c: string, a: number) => {
      const ry = Math.max(3, w * 0.18);
      g.save();
      g.beginPath();
      g.ellipse(x, y - h / 2 + ry, w / 2, ry, 0, 0, Math.PI * 2);
      g.moveTo(x - w / 2, y - h / 2 + ry);
      g.lineTo(x - w / 2, y + h / 2 - ry);
      g.ellipse(x, y + h / 2 - ry, w / 2, ry, 0, Math.PI, 0, true);
      g.lineTo(x + w / 2, y - h / 2 + ry);
      g.globalAlpha = 0.12 * a;
      g.fillStyle = c;
      g.fill();
      g.globalAlpha = a;
      g.strokeStyle = c;
      g.lineWidth = 1.3;
      g.stroke();
      g.restore();
    };

    // ------------------------------------------------------------------ strip labels
    const tagLine = (g: G, S: Lay, s: string) => Tm(g, s, S.m, 12, { a: 0.95, size: 12 });
    const srcLabel = (g: G, S: Lay, s: string, dy = 0) => Tm(g, s, Math.max(S.m, S.sx - 22), S.gy + S.gh / 2 + 14 + dy, { al: 'left', a: 0.8 });
    const detLabel = (g: G, S: Lay, s: string, dy = 0) => Tm(g, s, S.x1 + 8, S.gy + S.gh / 2 + 14 + dy, { al: 'right', a: 0.8 });

    // ------------------------------------------------------------------ insets
    const insetRect = (S: Lay, left = 46, bot = 40): Rect => ({ x: left, y: S.ins.top + 26, w: S.w - left - S.m - 4, h: Math.max(60, S.ins.bottom - bot - (S.ins.top + 26)) });
    const xticks = (vals: number[], f?: (v: number) => string) => vals.map((v) => ({ v, label: f ? f(v) : nf(v) }));

    const drawReactorInset = (g: G, S: Lay, o: { ts: number }) => {
      const R = insetRect(S);
      const p = plot(g, ctx, R, { min: 1.8, max: 8, label: L('reactorX'), ticks: xticks([2, 3, 4, 5, 6, 7, 8]) }, { min: 0, max: 1.05, label: L('reactorY'), ticks: xticks([0, 0.5, 1]) });
      p.axes();
      const u = build(o);
      g.save();
      g.beginPath();
      g.rect(R.x, R.y, R.w * u + 1, R.h + 4);
      g.clip();
      // faint expected-spectrum fill
      g.globalAlpha = 0.1;
      g.fillStyle = th.fg;
      g.beginPath();
      g.moveTo(p.X(1.8), p.Y(0));
      for (let i = 0; i <= 120; i++) {
        const E = 1.8 + (6.2 * i) / 120;
        g.lineTo(p.X(E), p.Y(0.5 * (reactorShape(E) / SHAPE_MAX)));
      }
      g.lineTo(p.X(8), p.Y(0));
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
      const N = Math.round(R.w * 2.5);
      const curve = (normal: boolean, c: string, dash: number[]) => {
        const pts: [number, number][] = [];
        for (let i = 0; i <= N; i++) {
          const E = 1.8 + (6.2 * i) / N;
          pts.push([E, survival(E, normal)]);
        }
        p.path(pts, { color: c, width: 1.4, dash });
      };
      curve(false, th.accent2, [5, 3]);
      curve(true, th.accent, []);
      g.restore();
      const a2 = smooth(1.4, 2.2, o.ts);
      g.save();
      g.globalAlpha = a2;
      p.text(5.4, 0.14, L('slowDip'), { align: 'left' });
      p.text(8, 1.0, L('ripples'), { align: 'right' });
      p.text(2.7, S.narrow ? 0.84 : 0.9, L('normal'), { color: th.accent, align: 'left' });
      p.text(2.7, S.narrow ? 0.68 : 0.78, L('inverted'), { color: th.accent2, align: 'left' });
      if (!S.narrow) p.text(1.95, 0.09, L('fluxShape'), { align: 'left', alpha: 0.6 });
      g.restore();
    };

    const drawBeamInset = (g: G, S: Lay, o: { ts: number }) => {
      const R = insetRect(S);
      const YM = 0.12;
      const p = plot(g, ctx, R, { min: 0.6, max: 5, label: L('beamX'), ticks: xticks([1, 2, 3, 4, 5]) }, { min: 0, max: YM, label: L('beamY'), ticks: [{ v: 0, label: '0' }, { v: 0.05, label: nf(0.05, { minimumFractionDigits: 2 }) }, { v: 0.1, label: nf(0.1, { minimumFractionDigits: 1 }) }] });
      p.axes();
      const u = build(o);
      const N = Math.round(R.w * 1.5);
      const mk = (anti: boolean, d: number): [number, number][] => Array.from({ length: N + 1 }, (_, i) => {
        const E = 0.6 + (4.4 * i) / N;
        return [E, Math.min(YM, appear(E, anti, d))] as [number, number];
      });
      g.save();
      g.beginPath();
      g.rect(R.x, R.y - 4, R.w * u + 1, R.h + 8);
      g.clip();
      p.path(mk(false, 0), { color: th.fg, width: 1, alpha: 0.4 });
      p.path(mk(true, 0), { color: th.fg, width: 1, alpha: 0.4, dash: [4, 3] });
      p.path(mk(false, -90), { color: th.accent, width: 1.7 });
      p.path(mk(true, -90), { color: th.accent2, width: 1.7, dash: [5, 3] });
      g.restore();
      g.save();
      g.globalAlpha = smooth(1.4, 2.2, o.ts);
      p.text(4.95, 0.073, L('nuCurve'), { color: th.accent, align: 'right' });
      p.text(4.95, 0.024, L('nubarCurve'), { color: th.accent2, align: 'right' });
      if (!S.narrow) p.text(4.95, 0.045, L('noCp'), { align: 'right', alpha: 0.6 });
      p.text(4.95, 0.108, L('beamGap'), { align: 'right' });
      g.restore();
    };

    const drawAtmInset = (g: G, S: Lay, o: { ts: number }) => {
      const R = insetRect(S);
      const p = plot(g, ctx, R, { min: -1, max: 1, label: L('atmX'), ticks: xticks([-1, -0.5, 0, 0.5, 1]) }, { min: 0, max: 1.6, label: L('atmY'), ticks: [] });
      p.axes();
      const u = build(o);
      const N = Math.round(R.w);
      const pts = (osc: boolean): [number, number][] => Array.from({ length: N + 1 }, (_, i) => {
        const c = -1 + (2 * i) / N;
        return [c, muLike(c, osc)] as [number, number];
      });
      g.save();
      g.beginPath();
      g.rect(R.x, R.y - 4, R.w * u + 1, R.h + 8);
      g.clip();
      p.path(pts(false), { color: th.fg, width: 1.2, dash: [5, 4], alpha: 0.6 });
      p.path(pts(true), { color: th.accent, width: 1.8 });
      g.restore();
      g.save();
      g.globalAlpha = smooth(1.4, 2.2, o.ts);
      p.text(-0.96, 1.5, L('upGoing'), { align: 'left', alpha: 0.7 });
      p.text(0.96, 1.5, L('downGoing'), { align: 'right', alpha: 0.7 });
      p.text(0.97, 1.28, L('noOsc'), { align: 'right', alpha: 0.7 });
      p.text(0.97, 0.74, L('withOsc'), { align: 'right', color: th.accent });
      p.text(-0.96, 0.2, L('atmNote'), { align: 'left', alpha: 0.75 });
      g.restore();
    };

    const drawCevnsInset = (g: G, S: Lay, o: { ts: number }) => {
      const full = S.w - 46 - S.m - 4;
      const w1 = Math.round(full * (S.narrow ? 0.62 : 0.68));
      const R: Rect = { ...insetRect(S), w: w1 };
      const Rb: Rect = { ...R, x: R.x + w1 + (S.narrow ? 16 : 26), w: full - w1 - (S.narrow ? 16 : 26) };
      const ya = { min: 0, max: 1.6, label: L('cevnsY'), ticks: [] as { v: number; label?: string }[] };
      const p = plot(g, ctx, R, { min: 0, max: 12, label: L('cevnsX'), ticks: xticks([0, 4, 8, 12]) }, ya);
      p.axes();
      const pb = plot(g, ctx, Rb, { min: 0, max: 12, label: L('cevnsXb'), ticks: xticks([0, 6, 12]) }, { min: 0, max: 1.6, ticks: [] });
      pb.axes();
      const u = build(o);
      const N = 240;
      const prompt = (t: number) => Math.min(1.58, timing.prompt(t));
      const delayed = (t: number) => timing.delayed(t);
      g.save();
      g.beginPath();
      g.rect(R.x, R.y - 4, R.w * u + 1, R.h + 8);
      g.clip();
      const fill = (f: (t: number) => number, c: string, a: number) => {
        g.save();
        g.globalAlpha = a;
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(p.X(0), p.Y(0));
        for (let i = 0; i <= N; i++) {
          const t = (12 * i) / N;
          g.lineTo(p.X(t), p.Y(f(t)));
        }
        g.lineTo(p.X(12), p.Y(0));
        g.closePath();
        g.fill();
        g.restore();
      };
      fill(delayed, th.accent2, 0.22);
      fill(prompt, th.accent, 0.3);
      p.curve(delayed, { color: th.accent2, width: 1.6 }, N);
      p.curve(prompt, { color: th.accent, width: 1.6 }, N);
      g.restore();
      // beam-off window: background only
      g.save();
      g.globalAlpha = smooth(0.8, 1.6, o.ts);
      fillRect(g, Rb.x, Rb.y, Rb.w, Rb.h, th.fg, 0.06);
      pb.path([[0, 0.05], [12, 0.05]], { color: th.fg, width: 1.2, alpha: 0.5 });
      Tm(g, L('beamOff'), Rb.x + Rb.w / 2, Rb.y + 14, { al: 'center', a: 0.8 });
      Tm(g, L('beamOff2'), Rb.x + Rb.w / 2, Rb.y + 28, { al: 'center', a: 0.8 });
      g.restore();
      g.save();
      g.globalAlpha = smooth(1.4, 2.2, o.ts);
      p.text(1.1, 1.36, L('prompt'), { color: th.accent, align: 'left' });
      p.text(S.narrow ? 4.2 : 3.4, 0.6, L('delayed'), { color: th.accent2, align: 'left' });
      g.restore();
    };

    const drawTritiumInset = (g: G, S: Lay, o: { ts: number }) => {
      const R = insetRect(S);
      const p = plot(g, ctx, R, { min: -4, max: 0.5, label: L('tritX'), ticks: xticks([-4, -3, -2, -1, 0], (v) => (v === 0 ? '0' : '−' + nf(-v, { maximumFractionDigits: 0 }))) }, { min: 0, max: 1.08, label: L('tritY'), ticks: [] });
      p.axes();
      const u = build(o);
      const rate = (x: number, m: number) => {
        const D = -x;
        if (D <= m || D <= 0) return 0;
        return (D * Math.sqrt(D * D - m * m)) / 16;
      };
      const qU = -2;
      // counted region above qU
      g.save();
      g.globalAlpha = smooth(0.2, 1, o.ts);
      fillRect(g, p.X(qU), R.y, p.X(0) - p.X(qU), R.h, th.accent, 0.1);
      g.restore();
      g.save();
      g.beginPath();
      g.rect(R.x, R.y - 4, R.w * u + 1, R.h + 8);
      g.clip();
      const N = Math.round(R.w * 1.5);
      const pts = (m: number): [number, number][] => Array.from({ length: N + 1 }, (_, i) => {
        const x = -4 + (4 * i) / N;
        return [x, rate(x, m)] as [number, number];
      });
      p.path(pts(0), { color: th.fg, width: 1.3, dash: [5, 4], alpha: 0.7 });
      p.path(pts(1), { color: th.accent, width: 1.8 });
      g.restore();
      p.vline(qU, { color: th.accent, dash: [3, 3], alpha: 0.8 });
      p.vline(0, { color: th.fg, alpha: 0.4, dash: [2, 3] });
      g.save();
      g.globalAlpha = smooth(1.2, 2, o.ts);
      p.text(qU + 0.15, 1.0, L('counted'), { color: th.accent, align: 'left' });
      p.text(qU - 0.15, 1.0, '$qU$', { align: 'right' });
      p.text(-0.05, 0.15, '$E_0 = 18.6$ keV', { align: 'right', alpha: 0.8 });
      p.text(-3.9, S.narrow ? 0.98 : 0.82, L('massZero'), { align: 'left', alpha: 0.75 });
      p.text(S.narrow ? -3.2 : -3.9, S.narrow ? 0.8 : 0.7, L('massOne'), { align: 'left', color: th.accent });
      g.restore();
    };

    const drawDbInset = (g: G, S: Lay, o: { ts: number }) => {
      const R = insetRect(S, 22, 34);
      const emin = 1500;
      const emax = 3700;
      const X = (e: number) => R.x + ((e - emin) / (emax - emin)) * R.w;
      const yAx = R.y + R.h;
      const u = build(o, 0.2, 1.2);
      g.save();
      g.strokeStyle = th.fg;
      g.globalAlpha = 0.5;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(R.x, yAx);
      g.lineTo(R.x + R.w, yAx);
      g.stroke();
      g.restore();
      for (const e of [2000, 2500, 3000, 3500]) {
        line(g, X(e), yAx, X(e), yAx + 4, th.fg, 1, 0.5);
        T(g, nf(e, { maximumFractionDigits: 0, useGrouping: false }), X(e), yAx + 14, { al: 'center', mono: true, a: 0.6 });
      }
      Tm(g, L('dbX'), R.x + R.w, yAx + 30, { al: 'right', a: 0.8 });
      // Q ticks: [Q keV, label, row, side]
      const items: { q: number; iso: string; ex: string; row: number; left: boolean; c: string; grey?: boolean }[] = [
        { q: 2039, iso: '${}^{76}$Ge', ex: 'LEGEND', row: 0, left: true, c: th.fg },
        { q: 2458, iso: '${}^{136}$Xe', ex: 'KamLAND-Zen', row: 1, left: true, c: th.fg },
        { q: 2527, iso: '${}^{130}$Te', ex: 'CUORE', row: 2, left: true, c: th.fg },
        { q: 2615, iso: '${}^{208}$Tl γ', ex: L('tlLine'), row: 3, left: true, c: th.fg, grey: true },
        { q: 3034, iso: '${}^{100}$Mo', ex: 'CUPID, AMoRE', row: 0, left: false, c: th.accent },
      ];
      const rowH = S.narrow ? 24 : 34;
      items.forEach((it, i) => {
        const a = smooth(0.2 + i * 0.35, 0.8 + i * 0.35, o.ts) * (u > 0 ? 1 : 0);
        if (a <= 0.01) return;
        const x = X(it.q);
        const yTop = yAx - (it.row + 1) * rowH + 6;
        line(g, x, yAx, x, yTop, it.grey ? th.fg : it.c, it.grey ? 1.2 : 1.6, (it.grey ? 0.45 : 0.95) * a, it.grey ? [3, 3] : []);
        const al = it.left ? 'right' : 'left';
        const tx = x + (it.left ? -5 : 5);
        Tm(g, it.iso + ` ${nf(it.q, { useGrouping: false })} keV`, tx, yTop - 2 - 12, { al, a: 0.95 * a, c: it.c === th.accent ? th.accent : th.fg });
        Tm(g, it.ex, tx, yTop - 2, { al, a: 0.7 * a, c: it.grey ? th.fg : it.c === th.accent ? th.accent : th.fg });
      });
    };

    const drawTelescopeInset = (g: G, S: Lay, o: { ts: number }) => {
      const area = { x: S.m, y: S.ins.top + 8, w: S.w - 2 * S.m, h: S.ins.bottom - S.ins.top - 12 };
      const u = build(o, 0.2, 1.4);
      const r = Math.min(area.h / 2 - 14, S.narrow ? 54 : 70);
      const cx = area.x + r + 14;
      const cy = area.y + area.h / 2 - 2;
      ring(g, cx, cy, r, th.fg, 1.2, 0.55);
      line(g, cx - r, cy, cx + r, cy, th.fg, 1, 0.12);
      line(g, cx, cy - r, cx, cy + r, th.fg, 1, 0.12);
      T(g, L('sky'), cx, cy + r + 13, { al: 'center', a: 0.75 });
      const rs = r / 10; // 1 degree (circle = 20 degrees across)
      const px = cx + 0.25 * rs;
      const py = cy - 0.15 * rs;
      ring(g, px, py, rs * u, th.accent, 1.6, 0.95);
      dot(g, px + 0.2 * rs, py + 0.1 * rs, 2.4 * u, th.fg, 0.9);
      if (S.narrow) {
        // phones: the labels sit above the circle (the text beside it ran across the circle's edge and the energy arrow)
        line(g, px, py - rs, px + 4, cy - r + 1, th.accent, 1, 0.7 * u);
        T(g, L('errCircleS'), cx - r, cy - r - 22, { c: th.accent, a: 0.95 * u });
        T(g, L('srcDot'), cx - r, cy - r - 8, { a: 0.8 * u });
      } else {
        line(g, px + rs, py, px + rs + 28, py - 18, th.accent, 1, 0.7 * u);
        T(g, L('errCircle'), px + rs + 32, py - 24, { c: th.accent, a: 0.95 * u });
        T(g, L('srcDot'), px + rs + 32, py - 8, { a: 0.8 * u });
      }
      // energy axis
      const ex0 = cx + r + (S.narrow ? 24 : 48);
      const ex1 = S.w - S.m - 10;
      const ey = cy + 6;
      line(g, ex0, ey, ex1, ey, th.fg, 1, 0.5);
      const X = (e: number) => ex0 + ((Math.log10(e) - 12) / 4) * (ex1 - ex0); // eV: 1 TeV = 1e12 .. 10 PeV = 1e16
      [[1e12, '1 TeV'], [1e13, '10 TeV'], [1e14, '100 TeV'], [1e15, '1 PeV'], [1e16, '10 PeV']].forEach(([e, s], i) => {
        line(g, X(e as number), ey, X(e as number), ey + 4, th.fg, 1, 0.5);
        if (!S.narrow || i % 2 === 0) T(g, s as string, X(e as number), ey + 14, { al: 'center', mono: true, a: 0.6 });
      });
      const xe = X(2.9e14);
      arrow(g, xe, ey - 40 * u, xe, ey - 2, th.accent, 1.8, u, 7);
      T(g, '290 TeV', xe, ey - 52, { al: 'center', mono: true, c: th.accent, a: u });
      T(g, L('eventName'), ex1, ey - 70, { al: 'right', a: 0.75 * u });
      T(g, L('energyLbl'), ex0, ey - 70, { al: 'left', a: 0.75 });
      T(g, L('measured'), area.x + area.w, area.y + area.h - 2, { al: 'right', a: 0.9, c: th.fg });
    };

    // ------------------------------------------------------------------ per-state content
    const content = (g: G, S: Lay, st: St, o: { ts: number; mkx: number }) => {
      const { ts } = o;
      const fadeIn = 1;
      void fadeIn;
      if (st === 'reactor') {
        tagLine(g, S, L('reactorTag'));
        reactorGlyph(g, S.sx, S.gy - 8, S.narrow ? 0.9 : 1.1, 1);
        const rd = S.narrow ? 19 : 24;
        sphereDetector(g, S.dx, S.gy, rd, 1);
        pathLine(g, S, o, S.sx + 24, S.dx - rd - 6);
        srcLabel(g, S, L('reactorSrc'));
        detLabel(g, S, L('reactorDet'));
        Tm(g, nf(52.5) + ' km', o.mkx, S.axY - 10, { al: 'center', a: 0.95, c: th.accent });
        drawReactorInset(g, S, o);
      } else if (st === 'beam') {
        tagLine(g, S, L('beamTag'));
        const bw = S.narrow ? 11 : 14;
        const bx = S.sx - 4;
        ring(g, bx - 2, S.gy, 9, th.fg, 1.3, 0.9);
        box(g, bx + 22, S.gy, bw, bw, th.fg, 0.9);
        box(g, bx + 22 + bw / 2 + 28, S.gy, 42, 7, th.fg, 0.9);
        arrow(g, bx + 8, S.gy, bx + 14, S.gy, th.fg, 1, 0.7, 4);
        const fx0 = S.dx;
        box(g, fx0, S.gy, S.narrow ? 30 : 38, 28, th.accent, 1);
        for (let k = -1; k <= 1; k++) line(g, fx0 + k * 9, S.gy - 12, fx0 + k * 9, S.gy + 12, th.accent, 1, 0.5);
        const nx = xOfLog(S, Math.log10(300));
        box(g, S.sx + (S.dx - S.sx) * 0.34, S.gy, 12, 12, th.fg, 0.9);
        const nearX = S.sx + (S.dx - S.sx) * 0.34;
        pathLine(g, S, o, bx + 70, fx0 - 22);
        Tm(g, L('beamSrc'), Math.max(S.m, S.sx - 22), S.narrow ? S.gy - 26 : S.gy + S.gh / 2 + 14, { al: 'left', a: 0.8 });
        if (!S.narrow) Tm(g, L('beamNear'), nearX, S.gy - 18, { al: 'center', a: 0.8 });
        detLabel(g, S, L('beamFar'));
        // extra distance ticks: near detector, T2K, NOvA
        dot(g, nx, S.axY, 3, th.fg, 0.9 * 1);
        const tick = (km: number, name: string, row: number) => {
          const x = xOfLog(S, Math.log10(km * 1e3));
          dot(g, x, S.axY, 3, th.fg, 0.9);
          const y = S.axY - 16 - row * 14;
          line(g, x, S.axY - 3, x, y + 5, th.fg, 1, 0.4);
          T(g, name, x + 3, y, { a: 0.85 });
        };
        tick(295, S.narrow ? 'T2K' : 'T2K  295 km', 2);
        tick(810, S.narrow ? 'NOvA' : 'NOvA  810 km', 1);
        Tm(g, 'DUNE  ' + nf(1300, { useGrouping: true }) + ' km', o.mkx + 3, S.axY - 16, { al: 'left', a: 0.95, c: th.accent });
        if (!S.narrow) T(g, L('nearTick'), nx + 3, S.axY - 16, { a: 0.7 });
        drawBeamInset(g, S, o);
      } else if (st === 'atmospheric') {
        tagLine(g, S, L('atmTag'));
        // Earth with atmosphere shell and cosmic rays from above and from the far side
        const er = S.narrow ? 17 : 21;
        const ex = S.sx + 4;
        ring(g, ex, S.gy, er, th.fg, 1.3, 0.9);
        fillCircle(g, ex, S.gy, er, th.fg, 0.07);
        ring(g, ex, S.gy, er + 4, th.accent2, 1, 0.6, [2, 2]);
        for (const [ang, d] of [[-Math.PI / 2, 1], [-Math.PI / 2 - 0.5, 1], [Math.PI / 2, 1], [Math.PI / 2 + 0.5, 1]] as [number, number][]) {
          const x1 = ex + Math.cos(ang) * (er + 7);
          const y1 = S.gy + Math.sin(ang) * (er + 7);
          arrow(g, ex + Math.cos(ang) * (er + 19), S.gy + Math.sin(ang) * (er + 19), x1, y1, th.fg, 1.1, 0.75 * d, 5);
        }
        const cw = S.narrow ? 28 : 34;
        cylinder(g, S.dx, S.gy, cw, S.narrow ? 38 : 46, th.accent, 1);
        pathLine(g, S, o, ex + er + 8, S.dx - cw / 2 - 4);
        if (!S.narrow) srcLabel(g, S, L('atmSrc')); // the tag line already says it; on phones it collided with the baseline bracket
        detLabel(g, S, L('atmDet'));
        // the two baselines
        const xa = xOfLog(S, Math.log10(15e3));
        const xb = xOfLog(S, Math.log10(12.7e6));
        dot(g, xb, S.axY, 3.5, th.accent, 0.95);
        line(g, xa, S.axY - 24, xb, S.axY - 24, th.accent, 1, 0.8);
        line(g, xa, S.axY - 28, xa, S.axY - 20, th.accent, 1, 0.8);
        line(g, xb, S.axY - 28, xb, S.axY - 20, th.accent, 1, 0.8);
        // phones: beside the arrows' circle (to its right), not under it, where it ran into the arrows
        if (S.narrow) Tm(g, L('everyDistance'), ex + er + 22, S.axY - 46, { al: 'left', a: 0.95, c: th.accent });
        else Tm(g, L('everyDistance'), (xa + xb) / 2, S.axY - 36, { al: 'center', a: 0.95, c: th.accent });
        Tm(g, '12 700 km', xb + 5, S.axY - 12, { al: 'left', a: 0.95, c: th.accent });
        Tm(g, '15 km', xa - 5, S.axY - 12, { al: 'right', a: 0.95, c: th.accent });
        drawAtmInset(g, S, o);
      } else if (st === 'telescope') {
        tagLine(g, S, L('telTag'));
        // galaxy with a jet
        const gx = S.sx + 2;
        g.save();
        g.translate(gx, S.gy);
        g.rotate(-0.5);
        g.beginPath();
        g.ellipse(0, 0, 15, 6, 0, 0, Math.PI * 2);
        g.globalAlpha = 0.14;
        g.fillStyle = th.fg;
        g.fill();
        g.globalAlpha = 0.85;
        g.strokeStyle = th.fg;
        g.lineWidth = 1.2;
        g.stroke();
        g.restore();
        dot(g, gx, S.gy, 2.2, th.fg, 0.95);
        const ja = -0.5 - Math.PI / 2;
        arrow(g, gx, S.gy, gx + Math.cos(ja) * 24, S.gy + Math.sin(ja) * 24, th.accent, 1.4, 0.9, 5);
        // IceCube lattice cube
        const cs = S.narrow ? 14 : 18;
        const cx = S.dx;
        const cyy = S.gy;
        const top = [[cx, cyy - cs], [cx + cs, cyy - cs / 2], [cx, cyy], [cx - cs, cyy - cs / 2]] as [number, number][];
        const left = [[cx - cs, cyy - cs / 2], [cx, cyy], [cx, cyy + cs], [cx - cs, cyy + cs / 2]] as [number, number][];
        const right = [[cx + cs, cyy - cs / 2], [cx, cyy], [cx, cyy + cs], [cx + cs, cyy + cs / 2]] as [number, number][];
        poly(g, top, th.accent, 1.3, 1, 0.14);
        poly(g, left, th.accent, 1.3, 1, 0.08);
        poly(g, right, th.accent, 1.3, 1, 0.2);
        for (let k = 1; k < 4; k++) {
          const f = k / 4;
          line(g, lerp(cx - cs, cx, f), lerp(cyy + cs / 2, cyy + cs, f), lerp(cx - cs, cx, f), lerp(cyy - cs / 2, cyy, f), th.accent, 1, 0.45);
          line(g, lerp(cx + cs, cx, f), lerp(cyy + cs / 2, cyy + cs, f), lerp(cx + cs, cx, f), lerp(cyy - cs / 2, cyy, f), th.accent, 1, 0.45);
        }
        pathLine(g, S, o, gx + 22, S.dx - cs - 8);
        {
          const ts0 = L('telSrc');
          const ci = ts0.indexOf(', ');
          if (S.narrow && ci > 0) {
            srcLabel(g, S, ts0.slice(0, ci));
            srcLabel(g, S, ts0.slice(ci + 2), 14);
          } else srcLabel(g, S, ts0);
        }
        detLabel(g, S, L('telDet'));
        Tm(g, '4 × 10²⁵ m', o.mkx + 6, S.axY - 22, { al: 'right', a: 0.95, c: th.accent });
        drawTelescopeInset(g, S, o);
      } else if (st === 'cevns') {
        tagLine(g, S, L('cevnsTag'));
        // linac + mercury target
        box(g, S.sx - 2, S.gy, S.narrow ? 28 : 34, 12, th.fg, 0.9);
        const tx0 = S.sx + (S.narrow ? 24 : 28);
        ring(g, tx0, S.gy, 7, th.fg, 1.3, 0.9);
        fillCircle(g, tx0, S.gy, 7, th.fg, 0.2);
        arrow(g, S.sx + 13, S.gy, tx0 - 8, S.gy, th.fg, 1, 0.7, 4);
        // shielded crystal
        const dw = S.narrow ? 14 : 18;
        rect(g, S.dx - dw - 3, S.gy - dw - 3, 2 * dw + 6, 2 * dw + 6, th.fg, 1.2, 0.8, 0.07);
        box(g, S.dx, S.gy, dw, dw, th.accent, 1, 0.25);
        pathLine(g, S, o, tx0 + 10, S.dx - dw - 8);
        srcLabel(g, S, L('cevnsSrc'));
        detLabel(g, S, L('cevnsDet'));
        Tm(g, nf(19.3) + ' m', o.mkx, S.axY - 10, { al: 'center', a: 0.95, c: th.accent });
        drawCevnsInset(g, S, o);
      } else if (st === 'tritium') {
        tagLine(g, S, L('tritTag'));
        // tritium source tube, one decay: electron along the beamline, neutrino sideways
        const tl = S.narrow ? 38 : 50;
        const tx = S.sx - 6;
        fillRect(g, tx - 4, S.gy - 6, tl, 12, th.fg, 0.12);
        rect(g, tx - 4, S.gy - 6, tl, 12, th.fg, 1.2, 0.85);
        dot(g, tx + tl * 0.45, S.gy, 2.6, th.accent, 1);
        // spectrometer: 10 m wide x 23 m long, proportions kept
        const sl = S.narrow ? 80 : 118;
        const sh = sl * (10 / 23);
        const scx = S.dx - (S.narrow ? 22 : 28) - sl / 2 + 6;
        g.save();
        g.beginPath();
        g.ellipse(scx, S.gy, sl / 2, sh / 2, 0, 0, Math.PI * 2);
        g.globalAlpha = 0.1;
        g.fillStyle = th.accent;
        g.fill();
        g.globalAlpha = 1;
        g.strokeStyle = th.accent;
        g.lineWidth = 1.4;
        g.stroke();
        g.restore();
        box(g, S.dx + 4, S.gy, 10, 14, th.accent, 1, 0.3);
        // electron path and neutrino leaving off the strip
        const exE = tx + tl * 0.45 + 2;
        line(g, exE, S.gy, scx - sl / 2, S.gy, th.accent, 1.5, 0.9);
        line(g, scx + sl / 2, S.gy, S.dx - 2, S.gy, th.accent, 1.5, 0.9);
        dashed(g, tx + tl * 0.45, S.gy - 3, tx + tl * 0.45 + 18, S.gy - 34, th.fg, 0.85);
        T(g, L('notDetected'), tx + tl * 0.45 + 22, Math.max(S.gy - 36, 32), { a: 0.85 });
        // moving electron dash
        const t = (o.ts - 0.35) / 0.9;
        if (t > 0 && t < 1) arrow(g, lerp(exE, S.dx - 6, t) - 24, S.gy, lerp(exE, S.dx - 6, t), S.gy, th.accent, 2, 0.95, 7);
        srcLabel(g, S, L('tritSrc'));
        detLabel(g, S, L('tritDet'));
        Tm(g, nf(70, { maximumFractionDigits: 0 }) + ' m', o.mkx, S.axY - 10, { al: 'center', a: 0.95, c: th.accent });
        Tm(g, L('noNuTarget'), S.mx + 12, S.axY * 0.5, { al: 'center', a: 0.0 });
        drawTritiumInset(g, S, o);
      } else if (st === 'double-beta') {
        tagLine(g, S, L('dbTag'));
        const mg = smooth(0.5, 1.9, ts);
        const cxm = (S.sx + S.dx) / 2;
        const cw = S.narrow ? 36 : 46;
        const sxp = lerp(S.sx, cxm - 6, mg);
        const dxp = lerp(S.dx, cxm + 6, mg);
        const gw = lerp(S.narrow ? 14 : 18, cw / 2, mg);
        pathLine(g, S, { ts: 0 }, S.sx + 12, S.dx - 14, 0.5 * (1 - mg));
        box(g, sxp, S.gy, gw, gw * (1 + 0.4 * mg), th.fg, 1, 0.12);
        box(g, dxp, S.gy, gw, gw * (1 + 0.4 * mg), th.accent, 1, 0.2);
        const lastA = smooth(1.9, 2.6, ts);
        if (lastA > 0.01) {
          const cy = S.gy;
          arrow(g, cxm, cy, cxm + 14, cy - 11, th.accent, 1.3, lastA, 4);
          arrow(g, cxm, cy, cxm - 14, cy + 11, th.accent, 1.3, lastA, 4);
          dot(g, cxm, cy, 2.2, th.fg, lastA);
        }
        Tm(g, L('dbLabel'), cxm, S.gy + S.gh / 2 + 14, { al: 'center', a: 0.85 });
        if (!S.narrow) Tm(g, L('dbMass'), cxm, S.gy + S.gh / 2 + 28, { al: 'center', a: 0.75 });
        T(g, L('dbZero'), S.m + 14, S.axY - 14, { a: 0.95, c: th.accent });
        drawDbInset(g, S, o);
      }
    };

    // ------------------------------------------------------------------ l-over-e full-panel map
    const drawMap = (g: G, S: Lay, o: { ts: number }) => {
      const R: Rect = { x: S.narrow ? 52 : 56, y: 34, w: S.w - (S.narrow ? 52 : 56) - S.m - 4, h: S.h - 34 - 50 };
      const E = (v: number, s: string) => ({ v, label: s });
      const eTicks = S.narrow ? [E(1e-3, '1 MeV'), E(1, '1 GeV'), E(1e3, '1 TeV')] : [E(1e-3, '1 MeV'), E(1e-2, '10 MeV'), E(1e-1, '100 MeV'), E(1, '1 GeV'), E(10, '10 GeV'), E(100, '100 GeV'), E(1e3, '1 TeV')];
      const lTicks = [E(1e-2, '10 m'), E(1e-1, '100 m'), E(1, '1 km'), E(10, '10 km'), E(100, '100 km'), E(1e3, '1000 km'), E(1e4, '10⁴ km')];
      const p = plot(g, ctx, R, { min: 1e-3, max: 1e3, log: true, label: L('mapX'), ticks: eTicks }, { min: 1e-2, max: 2e4, log: true, label: L('mapY'), ticks: S.narrow ? lTicks.filter((_, i) => i % 2 === 0) : lTicks });
      p.axes();
      const bands: { k: number; c: string; name: string; dotted?: boolean; at: number }[] = [
        { k: KM_PER_GEV_PER_EV2 / 2.5e-3, c: th.accent, name: L('bandLarge'), at: 0.045 },
        { k: KM_PER_GEV_PER_EV2 / 7.5e-5, c: th.accent2, name: L('bandSmall'), at: 0.3 },
        { k: KM_PER_GEV_PER_EV2 / 1.0, c: th.fg, name: L('bandSterile'), dotted: true, at: S.narrow ? 6 : 12 },
      ];
      g.save();
      g.beginPath();
      g.rect(R.x, R.y, R.w, R.h);
      g.clip();
      bands.forEach((b, i) => {
        const a = smooth(0.2 + 0.7 * i, 0.9 + 0.7 * i, o.ts);
        if (a <= 0) return;
        const e0 = 1e-3;
        const e1 = 1e3;
        poly(g, [[p.X(e0), p.Y(0.5 * b.k * e0)], [p.X(e1), p.Y(0.5 * b.k * e1)], [p.X(e1), p.Y(1.5 * b.k * e1)], [p.X(e0), p.Y(1.5 * b.k * e0)]], b.c, 0.5, 0, 0.0, true);
        g.save();
        g.globalAlpha = (b.dotted ? 0.07 : 0.14) * a;
        g.fillStyle = b.c;
        g.beginPath();
        g.moveTo(p.X(e0), p.Y(0.5 * b.k * e0));
        g.lineTo(p.X(e1), p.Y(0.5 * b.k * e1));
        g.lineTo(p.X(e1), p.Y(1.5 * b.k * e1));
        g.lineTo(p.X(e0), p.Y(1.5 * b.k * e0));
        g.closePath();
        g.fill();
        g.restore();
        line(g, p.X(e0), p.Y(b.k * e0), p.X(e1), p.Y(b.k * e1), b.c, b.dotted ? 1.3 : 1.6, (b.dotted ? 0.8 : 0.95) * a, b.dotted ? [2, 4] : []);
      });
      g.restore();
      // band labels, rotated along the line
      bands.forEach((b, i) => {
        const a = smooth(0.4 + 0.7 * i, 1.1 + 0.7 * i, o.ts);
        if (a <= 0.01) return;
        const e = b.at;
        const x0 = p.X(e / 1.3);
        const x1 = p.X(e * 1.3);
        const y0 = p.Y(b.k * (e / 1.3));
        const y1 = p.Y(b.k * e * 1.3);
        const ang = Math.atan2(y1 - y0, x1 - x0);
        g.save();
        g.translate(p.X(e), p.Y(b.k * e));
        g.rotate(ang);
        g.globalAlpha = a;
        g.fillStyle = b.c;
        drawRichLabel(g, b.name, 0, -9, { size: 12, align: 'center', baseline: 'middle', color: b.c });
        g.restore();
      });
      // experiments
      const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
      order.forEach((idx, j) => {
        const e = EXPS[idx];
        const bright = lerp(0.3, 1, smooth(0.5 + 0.3 * j, 0.95 + 0.3 * j, o.ts));
        const col = e.grp === 0 ? th.accent : e.grp === 1 ? th.accent2 : th.fg;
        const isAtm = e.name === 'atmospheric';
        const yLo = isAtm ? 15 : e.L / 1.25;
        const yHi = isAtm ? 12700 : e.L * 1.25;
        const xa = p.X(e.lo);
        const xb = p.X(e.hi);
        const ya = p.Y(yHi);
        const yb = p.Y(yLo);
        const bh = Math.max(5, yb - ya);
        const yc = (ya + yb) / 2;
        fillRect(g, xa, yc - bh / 2, xb - xa, bh, col, (isAtm ? 0.05 : 0.22) * bright);
        rect(g, xa, yc - bh / 2, xb - xa, bh, col, isAtm ? 1 : 1.3, (isAtm ? 0.55 : 0.95) * bright);
        const nm = S.narrow && e.nameS ? e.nameS : e.name;
        let tx = (xa + xb) / 2;
        let ty = yc;
        let al: CanvasTextAlign = 'center';
        if (isAtm) {
          tx = xa + 6;
          ty = yc + bh / 2 - 9;
          al = 'left';
          nm; // label kept inside the lower left corner
        } else if (e.place === 't') ty = yc - bh / 2 - 8;
        else if (e.place === 'b') ty = yc + bh / 2 + 8;
        else if (e.place === 'l') {
          tx = xa - 5;
          al = 'right';
        } else {
          tx = xb + 5;
          al = 'left';
        }
        ty += e.dy ?? 0;
        tx += e.dx ?? 0;
        T(g, isAtm ? L('atmosphericBox') : nm, tx, ty, { al, a: (0.45 + 0.5 * bright) * 1, c: col === th.fg ? th.fg : col });
      });
      Tm(g, L('mapNote'), S.m, S.h - 8, { al: 'left', a: 0.7 });
    };

    // ------------------------------------------------------------------ common strip chrome (axes, marker, mass bar)
    const chrome = (g: G, S: Lay, k: number) => {
      if (k <= 0.01) return;
      // distance axis
      line(g, S.x0, S.axY, S.x1, S.axY, th.fg, 1, 0.5 * k);
      const ticks: [number, string, number][] = [
        [0, L('t1m'), 0],
        [3, L('t1km'), 1],
        [6, L('t1000km'), 0],
        [Math.log10(1.27e7), L('tEarth'), 1],
        [Math.log10(1.5e11), L('tSun'), 0],
        [Math.log10(9.5e15), L('tLy'), 1],
        [Math.log10(9.5e24), L('tGly'), 0],
      ];
      ticks.forEach(([lg, s, row]) => {
        const x = xOfLog(S, lg);
        line(g, x, S.axY - 3, x, S.axY + 4, th.fg, 1, 0.55 * k);
        T(g, s, x, S.axY + 14 + row * 12, { al: lg === 0 ? 'left' : 'center', a: 0.65 * k, mono: false });
      });
      if (!S.narrow) T(g, L('distAxis'), S.x1, S.stripH - 2, { al: 'right', a: 0.55 * k });
      // marker
      const mx = xOfLog(S, mk);
      g.save();
      g.globalAlpha = k;
      g.fillStyle = th.accent;
      g.beginPath();
      g.moveTo(mx, S.axY);
      g.lineTo(mx - 5, S.axY - 9);
      g.lineTo(mx + 5, S.axY - 9);
      g.closePath();
      g.fill();
      g.restore();
      // mass axis
      line(g, S.mx, S.mTop, S.mx, S.axY, th.fg, 1, 0.5 * k);
      const mt: [number, string][] = [[0, '1 kg'], [3, '1 t'], [6, '1 kt'], [9, '1 Mt'], [12, '1 Gt']];
      mt.forEach(([lg, s]) => {
        const y = yOfMass(S, lg);
        line(g, S.mx, y, S.mx + 4, y, th.fg, 1, 0.55 * k);
        T(g, s, S.mx + 7, y, { a: 0.65 * k, mono: true });
      });
      if (!S.narrow) T(g, L('massAxis'), S.mx + 4, S.mTop - 12, { al: 'center', a: 0.55 * k });
      const ka = k * msA;
      if (ka > 0.01) {
        const y = yOfMass(S, ms);
        fillRect(g, S.mx - 9, y, 7, S.axY - y, th.accent, 0.85 * ka);
        const inner = SETUPS[state === 'l-over-e' ? 'reactor' : state].inner;
        if (inner !== undefined && state === 'atmospheric') {
          const yi = yOfMass(S, inner);
          line(g, S.mx - 12, yi, S.mx - 1, yi, th.fg, 1.5, 0.95 * ka);
          if (!S.narrow) T(g, L('fiducial'), S.mx - 14, yi + 1, { al: 'right', a: 0.8 * ka });
        }
      } else if (state === 'tritium') {
        T(g, L('noNuTarget'), S.mx - 4, S.axY * 0.55, { al: 'right', a: 0.0 });
      }
    };

    // ------------------------------------------------------------------ frame
    const layer = (i: number, g: G, S: Lay, draw: (gg: G) => void) => {
      let cv = off[i];
      const dpr = g.canvas.width / S.w;
      if (!cv) off[i] = cv = document.createElement('canvas');
      if (cv.width !== g.canvas.width || cv.height !== g.canvas.height) {
        cv.width = g.canvas.width;
        cv.height = g.canvas.height;
      }
      const c = cv.getContext('2d')!;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, cv.width, cv.height);
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(c);
      return cv;
    };
    const drawState = (g: G, S: Lay, st: St, tsv: number, mkx: number) => {
      if (st === 'l-over-e') drawMap(g, S, { ts: tsv });
      else content(g, S, st, { ts: tsv, mkx });
    };

    const c2 = createCanvas2D(ctx, (g, s) => {
      const S = layout(s.w, s.h);
      const dt = s.dt > 0 ? s.dt : fresh ? 1 / 60 : 0;
      fresh = false;
      if (ctx.reducedMotion) {
        fx = 1;
        ts = 1e3;
      } else {
        ts += dt;
        fx = Math.min(1, fx + dt / 0.55);
      }
      const sp = state === 'l-over-e' ? null : SETUPS[state];
      const tgtMk = sp ? (sp.base === null ? -(18 / (S.x1 - S.x0)) * LOG_MAX : sp.base) : mk;
      if (!mkInit) {
        mk = tgtMk;
        mkInit = true;
      }
      mk = approach(mk, tgtMk, dt, 0.27);
      if (sp) {
        if (sp.mass !== null) {
          if (msA < 0.02) ms = sp.mass;
          ms = approach(ms, sp.mass, dt, 0.27);
        }
        msA = approach(msA, sp.mass === null ? 0 : 1, dt, 0.2);
      }
      const tStrip = state === 'l-over-e' ? 0 : 1;
      strip = approach(strip, tStrip, dt, 0.18);
      const mkx = xOfLog(S, mk);
      // common elements
      chrome(g, S, strip);
      // content layer(s)
      const done = fx >= 1;
      if (done) drawState(g, S, state, ts, mkx);
      else {
        if (prev) {
          const a = layer(0, g, S, (c) => drawState(c, S, prev!, 1e3, mkx));
          g.save();
          g.globalAlpha = 1 - fx;
          g.drawImage(a, 0, 0, S.w, S.h);
          g.restore();
        }
        const b = layer(1, g, S, (c) => drawState(c, S, state, ts, mkx));
        g.save();
        g.globalAlpha = fx;
        g.drawImage(b, 0, 0, S.w, S.h);
        g.restore();
      }
      const END = state === 'l-over-e' ? 5.2 : state === 'double-beta' ? 4.5 : 2.6;
      const massOk = !sp ? true : sp.mass === null ? msA < 0.02 : Math.abs(ms - sp.mass) < 0.01 && msA > 0.98;
      settled = Math.abs(mk - tgtMk) < 0.01 && Math.abs(strip - tStrip) < 0.01 && massOk;
      if (settled) {
        mk = tgtMk;
        strip = tStrip;
        if (sp && sp.mass !== null) ms = sp.mass;
      }
      c2.animate = !settled || fx < 1 || ts < END;
      void dprCap;
    });
    c2.animate = false;

    const enter = (s: St, immediate: boolean) => {
      if (s === state && !immediate && ts > 0) return;
      prev = state === s ? null : state;
      state = s;
      if (immediate || ctx.reducedMotion) {
        fx = 1;
        ts = 1e3;
        prev = null;
        mkInit = false;
        msA = SETUPS[(s === 'l-over-e' ? 'reactor' : s) as Exclude<St, 'l-over-e'>].mass === null ? 0 : 1;
        const sp = s === 'l-over-e' ? null : SETUPS[s];
        if (sp && sp.mass !== null) ms = sp.mass;
        strip = s === 'l-over-e' ? 0 : 1;
      } else {
        fx = 0;
        ts = 0;
        fresh = true;
        if (s !== 'l-over-e') {
          const sp = SETUPS[s];
          if (sp.mass !== null && msA < 0.02) ms = sp.mass;
        }
      }
      c2.animate = true;
      c2.invalidate();
    };
    // initial: first state, final frame
    enter('reactor', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) enter(s as St, opts.immediate);
      },
      resize: c2.resize,
      setActive: c2.setActive,
      dispose: c2.dispose,
    };
  },
};
export default mod;
void KG_MAX;
void FONT_MONO;
void FONT_SANS;
void clamp;
