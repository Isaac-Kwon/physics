/**
 * hi.kobra physics (wave 12, W12-kobra): reaction products, magnetic-rigidity selection, first-order ion optics along the
 * KoBRA reference orbit, and the particle identification at the focal plane.
 *
 * Real (src/data/heavy-ion.ts, KOBRA_*): Bρ range, ±4 % momentum acceptance, F1 dispersion 4.1 m, ±40 / ±100 mrad
 * angular acceptance, 16.5 MeV/nucleon 40Ar commissioning beam, detector resolutions (PPAC 0.8 mm, plastic 0.1 ns,
 * silicon 1.6 % FWHM). Exact relations: Bρ [T m] = 3.1071 · βγ · A/Q; A/Q = Bρ / (3.1071 βγ); Bethe energy loss ∝ Z²/β².
 *
 * SCHEMATIC (shapes the figure only, never printed):
 *  - the product distribution of 40Ar + C at 16.5 MeV/nucleon: Z from 3 to 17, more products near the projectile,
 *    isotopes around N/Z ≈ 1–1.2 within rough drip lines; velocities a few % below the beam with a spread that grows with
 *    the nucleons removed; angles Gaussian around the (tilted) beam direction; fully stripped up to Z = 12, Z or Z−1 above;
 *  - the optics: x(s) = M(s)·θx + D(s)·δ, y(s) = Mv(s)·θy with sine-shaped angle terms between the foci (point-to-point
 *    at F1, F2, F3) whose amplitudes make the drawn bores match ±40 / ±100 mrad, and a dispersion D(s) that is
 *    ρ(1 − cos) inside D1, 4.1 m at F1, and back to 0 after D2 (achromatic at F2 and F3); no higher orders;
 *  - the energy-loss straggling in the silicon (added to the 1.6 % alpha resolution) and the F2 → F3 flight path (taken
 *    from the drawn lattice).
 */
import { S, BEND, D_F1, LATTICE, type Elem } from './_hi12k-geo';
import { gaussian } from '../shared/canvas2d';

export const AMU_MEV = 931.494;
/** Bρ [T m] per (βγ · A/Q): m_u c / e. */
export const BRHO_K = 3.1071;
export const C_M_PER_NS = 0.299792458;

export const kin = (eMevU: number) => {
  const gamma = 1 + eMevU / AMU_MEV;
  const beta = Math.sqrt(1 - 1 / (gamma * gamma));
  return { gamma, beta, bg: beta * gamma };
};
export const bgOfBeta = (b: number) => b / Math.sqrt(1 - b * b);
export const brhoOf = (a: number, q: number, bg: number) => BRHO_K * bg * (a / q);

const SYM = ['n', 'H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne', 'Na', 'Mg', 'Al', 'Si', 'P', 'S', 'Cl', 'Ar'];
export const symbol = (z: number) => SYM[z] ?? `Z${z}`;
/** "²⁰O"-style label with superscript mass number. */
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export const nuclide = (z: number, a: number) => `${String(a).replace(/\d/g, (d) => SUP[+d])}${symbol(z)}`;

export interface Product {
  z: number;
  a: number;
  q: number;
  beta: number;
  bg: number;
  /** Lab angles relative to the optical axis (rad). */
  thx: number;
  thy: number;
  brho: number;
  /** Emission time in the animation (s of figure time). */
  t0: number;
}

/** Rough drip lines (bound isotopes) for light nuclei. */
const bound = (z: number, n: number) => n >= Math.max(1, z - 2) && n <= Math.round(1.55 * z + 3);

/** Products of the projectile (zp, ap) at kinetic energy eMevU per nucleon. tilt = beam angle on target (rad, in x). */
export function makeProducts(rnd: () => number, n: number, o: { zp: number; ap: number; eMevU: number; tilt: number; emit: number }): Product[] {
  const b0 = kin(o.eMevU).beta;
  const out: Product[] = [];
  let guard = 0;
  const n0 = o.ap - o.zp;
  while (out.length < n && guard++ < n * 50) {
    // Z: more near the projectile, exponential tail toward light products
    const z = o.zp - 1 - Math.floor(-Math.log(1 - rnd() * 0.9999) * 5);
    if (z < 3) continue;
    const nN = Math.round(z * (n0 / o.zp) * (0.93 + 0.05 * (z / o.zp)) + 1.1 * gaussian(rnd));
    if (!bound(z, nN)) continue;
    const a = z + nN;
    if (a >= o.ap) continue;
    const removed = (o.ap - a) / o.ap;
    const beta = b0 * (1 - 0.02 - 0.06 * removed + (0.012 + 0.03 * removed) * gaussian(rnd));
    const bg = bgOfBeta(beta);
    const q = z <= 12 ? z : rnd() < 0.6 ? z : z - 1;
    const thx = o.tilt + 0.045 * gaussian(rnd);
    const thy = 0.06 * gaussian(rnd);
    out.push({ z, a, q, beta, bg, thx, thy, brho: brhoOf(a, q, bg), t0: rnd() * o.emit });
  }
  return out;
}

// ------------------------------------------------------------------------------------------------ optics (first order)
const H = (p0: number, m0: number, p1: number, m1: number, u: number, h: number) => {
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * h * m0 + (-2 * u3 + 3 * u2) * p1 + (u3 - u2) * h * m1;
};

/** Horizontal dispersion D(s), m per unit δ. */
export function disp(s: number): number {
  const { rho, angle } = BEND;
  const [a0, a1] = S.D1;
  const [b0, b1] = S.D2;
  const dEx = rho * (1 - Math.cos(angle));
  const sEx = Math.sin(angle);
  if (s <= a0 || s >= b1) return 0;
  if (s <= a1) return rho * (1 - Math.cos((s - a0) / rho));
  if (s >= b0) return rho * (1 - Math.cos((b1 - s) / rho));
  if (s <= S.F1) return H(dEx, sEx, D_F1, 0, (s - a1) / (S.F1 - a1), S.F1 - a1);
  return H(D_F1, 0, dEx, -sEx, (s - S.F1) / (b0 - S.F1), b0 - S.F1);
}

const FOCI = [S.F0, S.F1, S.F2, S.F3];
const AMP_X = [4.6, 3.2, 2.2];
const AMP_Y = [1.15, 1.0, 0.42];
const angTerm = (s: number, amp: number[]) => {
  if (s <= FOCI[0]) return s; // upstream: straight drift
  for (let k = 0; k < 3; k++)
    if (s <= FOCI[k + 1]) {
      const u = (s - FOCI[k]) / (FOCI[k + 1] - FOCI[k]);
      return (k % 2 ? -1 : 1) * amp[k] * Math.sin(Math.PI * u);
    }
  return ((s - FOCI[3]) * Math.PI * amp[2]) / (FOCI[3] - FOCI[2]); // beyond F3: diverging again
};
export const mx = (s: number) => angTerm(s, AMP_X);
export const my = (s: number) => angTerm(s, AMP_Y);

/** Elements checked for apertures, sampled at their ends and middle. */
const CHECK: { s: number; e: Elem }[] = LATTICE.filter((e) => e.kind !== 'swinger' && e.kind !== 'target' && e.kind !== 'focus').flatMap((e) => [e.s0, (e.s0 + e.s1) / 2, e.s1].map((s) => ({ s, e })));

export interface Trace {
  /** Samples (s, x, y) along the orbit until the particle stops or reaches sEnd. */
  s: number[];
  x: number[];
  y: number[];
  /** Where it ended: 'F3' (passed), 'slitF1' / 'slitF2', 'wall' (an element's bore). */
  end: 'F3' | 'slitF1' | 'slitF2' | 'wall';
  endS: number;
  delta: number;
}

/**
 * Dispersion seen by a momentum change made AT F1 (the energy degrader): 0 at F1, growing through D2 to D12 at F2.
 * For a double achromat x_F2 = 0 needs D12 = −(x|x)_12 · D_F1 ≈ 2.65 × 4.1 m with the T23 magnifications (0.98 at F1,
 * −2.60 at F2); figure only.
 */
export const D12 = 2.65 * D_F1;
export function dispPost(s: number): number {
  if (s <= S.F1) return 0;
  if (s >= S.F2) return D12 * (1 - (s - S.F2) / (S.F3 - S.F2)) * (s <= S.F3 ? 1 : 0);
  const u = (s - S.F1) / (S.F2 - S.F1);
  return D12 * u * u * (3 - 2 * u);
}

export interface TraceOpts {
  /** F1 momentum-slit half opening, m. */
  slitF1: number;
  /** F2 slit half opening, m (default: open = the bore). */
  slitF2?: number;
  /** Relative momentum change at F1 (degrader), against the setting after F1. */
  post?: number;
  sEnd?: number;
  /** Extra x (m) as a function of s, e.g. the Wien filter's deflection. */
  kick?: (s: number) => number;
}

/** Trace one particle: δ = Bρ/Bρ_set − 1 (setting of D1). */
export function trace(thx: number, thy: number, delta: number, o: TraceOpts): Trace {
  const sEnd = o.sEnd ?? S.F3;
  const ss: number[] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  const ds = 0.1;
  let end: Trace['end'] = 'F3';
  let endS = sEnd;
  const post = o.post ?? 0;
  const xAt = (s: number) => mx(s) * thx + disp(s) * delta + dispPost(s) * post + (o.kick ? o.kick(s) : 0);
  const yAt = (s: number) => my(s) * thy;
  const limit = (s: number) => {
    let ax = 0.2;
    let ay = 0.2;
    for (const c of CHECK)
      if (s >= c.e.s0 - 1e-6 && s <= c.e.s1 + 1e-6) {
        ax = Math.min(ax, c.e.ax);
        ay = Math.min(ay, c.e.ay);
      }
    return { ax, ay };
  };
  const slits: [number, number, Trace['end']][] = [[S.F1 - 0.12, o.slitF1, 'slitF1']];
  if (o.slitF2 !== undefined) slits.push([S.F2 - 0.12, o.slitF2, 'slitF2']);
  outer: for (let s = 0; s <= sEnd + 1e-6; s += ds) {
    for (const [sl, half, tag] of slits)
      if (s - ds < sl && s >= sl && Math.abs(xAt(sl)) > half) {
        ss.push(sl);
        xs.push(xAt(sl));
        ys.push(yAt(sl));
        end = tag;
        endS = sl;
        break outer;
      }
    const x = xAt(s);
    const y = yAt(s);
    const { ax, ay } = limit(s);
    ss.push(s);
    xs.push(x);
    ys.push(y);
    if (Math.abs(x) > ax || Math.abs(y) > ay) {
      end = 'wall';
      endS = s;
      break;
    }
  }
  return { s: ss, x: xs, y: ys, end, endS, delta };
}

// ------------------------------------------------------------------------------------------------ identification
const ME = 0.511; // MeV
const I_SI = 173e-6; // MeV, mean excitation energy of silicon
/** Energy loss in a thin silicon layer, arbitrary units: Z² / β² · [ln(2 m_e c² β²γ² / I) − β²]. */
export const dEdx = (z: number, beta: number) => {
  const bg = bgOfBeta(beta);
  return ((z * z) / (beta * beta)) * (Math.log((2 * ME * bg * bg) / I_SI) - beta * beta);
};

export interface Pid {
  z: number;
  aq: number;
  /** Measured (smeared) values. */
  zm: number;
  aqm: number;
  tof: number;
  de: number;
}

/** Measure one particle at the focal plane: Bρ from its F1 position, β from ToF F2 → F3, Z from ΔE and β. */
export function measure(p: Product, brhoSet: number, rnd: () => number, o: { ppacFwhmMm: number; tofFwhmNs: number; deFwhmPct: number }): Pid {
  const L = S.F3 - S.F2;
  const delta = p.brho / brhoSet - 1;
  const xF1 = D_F1 * delta + (o.ppacFwhmMm / 2355) * gaussian(rnd);
  const brhoM = brhoSet * (1 + xF1 / D_F1);
  const tof = L / (p.beta * C_M_PER_NS) + (o.tofFwhmNs / 2.355) * Math.SQRT2 * gaussian(rnd);
  const betaM = L / (tof * C_M_PER_NS);
  // silicon: the alpha-source resolution plus straggling (schematic, ×2.5)
  const de = dEdx(p.z, p.beta) * (1 + ((2.5 * o.deFwhmPct) / 235.5) * gaussian(rnd));
  const zm = Math.sqrt(de / dEdx(1, betaM));
  const aqm = brhoM / (BRHO_K * bgOfBeta(betaM));
  return { z: p.z, aq: p.a / p.q, zm, aqm, tof, de };
}
