/**
 * The QCD phase diagram in net baryon density (wave 11): the μ_B model of ./_hi8-phase.ts carried over to (n_B, T).
 * Used by hi.phase-diagram-density. Units: MeV, densities in units of n_0 = 0.16 fm⁻³ (HI.N0_FM3). Pure functions, no DOM;
 * tables are built lazily on first use (the scene gallery imports scene modules at build time).
 *
 * What is computed and what is drawn by hand:
 *   n_B(T, μ_B)   ideal hadron resonance gas (HRG), Boltzmann statistics, baryons and antibaryons up to ≈ 1.95 GeV
 *                 (PDG masses, degeneracy (2J+1)(2I+1)), strangeness chemical potential μ_S ≈ μ_B/4 (strangeness
 *                 neutrality at freeze-out gives μ_S/μ_B ≈ 0.2–0.3). This is the density the statistical-hadronization
 *                 fits imply (Andronic et al., Nature 561 (2018) 321) and, on the hadron side, close to lattice QCD for
 *                 μ_B ≲ 300 MeV. It is not valid for cold dense matter (no nuclear interactions: nuclear matter itself
 *                 would not bind), so below T ≈ 60 MeV the map is drawn from nuclear physics instead.
 *   freeze-out    (T, μ_B)(√s) from _hi8-phase.ts, mapped through n_B(T, μ_B). Maximum ≈ 0.69 n_0 at √s_NN ≈ 8 GeV
 *                 (cf. Randrup & Cleymans, Phys. Rev. C 74 (2006) 047901: maximum freeze-out baryon density near 8 GeV).
 *   crossover     T_c(μ_B) of _hi8-phase.ts, mapped through the HRG (hadron side of the crossover).
 *   critical pt   CP of _hi8-phase.ts mapped (≈ 0.52 n_0); the model-estimate region is the μ_B ellipse mapped point by point.
 *   liquid–gas    coexistence dome from vacuum (n = 0) to n_0 at T = 0, critical point T = 17.9 MeV, n_c = 0.06 fm⁻³
 *                 (Elliott, Lake, Moretto & Phair, Phys. Rev. C 87 (2013) 054622), Guggenheim form with β = 1/3.
 *   first order   hypothetical coexistence region (mixed phase) under the critical point. Schematic. The hadron edge at
 *                 T = 0 (≈ 2.5 n_0) is where symmetric nuclear matter (incompressibility K ≈ 240 MeV, parabolic E/A) reaches
 *                 μ_B ≈ 1070 MeV, the T = 0 end of the μ_B line in _hi8-phase.ts; the quark edge (5 n_0) is a placeholder.
 *   compression   start of the energy-scan arrows: schematic peak density of the early, compressed stage (a few n_0 at
 *                 √s_NN of a few GeV; HADES reports 2–3 n_0 at 2.4 GeV, Nature Phys. 15 (2019) 1040). Shape only.
 */
import { CP, CP_REGION, MU_FO_END, MU_LATTICE, muOfS, tcOf, tOfS } from './_hi8-phase';

export const N0_FM3 = 0.16;
const HBARC3 = 197.327 ** 3; // MeV³ fm³

/**
 * Axis: n_B / n_0 from 0 to N_MAX, u = (n/N_MAX)^AXIS_POW. AXIS_POW = 1: linear, 0–4 n_0 (current);
 * AXIS_POW = 0.5: square-root scale, 0–6 n_0 (first version; the scene keeps a label layout for each).
 */
export const AXIS_POW: number = 1;
export const LINEAR = AXIS_POW === 1;
export const N_MAX = LINEAR ? 4 : 6;
export const axU = (n: number) => Math.pow(Math.max(0, n) / N_MAX, AXIS_POW);
export const axN = (u: number) => N_MAX * Math.pow(Math.max(0, u), 1 / AXIS_POW);
export const AXIS_TICKS = LINEAR ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4] : [0, 0.25, 0.5, 1, 2, 3, 4, 5, 6];
/** Ticks kept on phones. */
export const AXIS_TICKS_NARROW = LINEAR ? [0, 1, 2, 3, 4] : [0, 0.5, 1, 2, 4, 6];

// [mass (MeV), degeneracy (2J+1)(2I+1), strangeness]
const BARYONS: readonly (readonly [number, number, number])[] = [
  [939, 4, 0], [1232, 16, 0], [1440, 4, 0], [1520, 8, 0], [1535, 4, 0], [1650, 4, 0], [1675, 12, 0], [1680, 12, 0], [1700, 8, 0],
  [1710, 4, 0], [1720, 8, 0], [1600, 16, 0], [1620, 8, 0], [1700, 16, 0], [1905, 24, 0], [1910, 8, 0], [1920, 16, 0], [1930, 24, 0],
  [1950, 32, 0],
  [1116, 2, -1], [1193, 6, -1], [1385, 12, -1], [1405, 2, -1], [1520, 4, -1], [1600, 2, -1], [1670, 2, -1], [1690, 4, -1], [1660, 6, -1],
  [1670, 12, -1], [1750, 6, -1], [1775, 18, -1], [1800, 2, -1], [1810, 2, -1], [1820, 6, -1], [1830, 6, -1], [1915, 18, -1],
  [1318, 4, -2], [1530, 8, -2], [1820, 8, -2],
  [1672, 4, -3],
];
const MU_S_FRAC = 0.25;

/** K₂(z)·e^z, asymptotic series (z = m/T ≳ 4.5 here: error < 1e-4). */
function k2e(z: number) {
  const iz = 1 / (8 * z);
  return Math.sqrt(Math.PI / (2 * z)) * (1 + 15 * iz + (15 * 7 * iz * iz) / 2 - (15 * 7 * 9 * iz ** 3) / 6 + (15 * 7 * 9 * 33 * iz ** 4) / 24);
}

/** Net baryon density of an ideal hadron resonance gas, in units of n_0. */
export function nB(T: number, mu: number) {
  if (T <= 0) return 0;
  let n = 0;
  for (const [m, g, S] of BARYONS) {
    const z = m / T;
    const pre = ((g * m * m * T) / (2 * Math.PI * Math.PI)) * k2e(z);
    const muEff = mu + S * MU_S_FRAC * mu;
    n += pre * (Math.exp((muEff - m) / T) - Math.exp((-muEff - m) / T));
  }
  return n / HBARC3 / N0_FM3;
}

export interface NT {
  n: number;
  T: number;
}
export interface NTMu extends NT {
  mu: number;
}

let crossTab: NTMu[] | null = null;
/** Crossover centreline (hadron side) from μ_B = 0 to the critical point, every 5 MeV in μ_B. */
export function crossoverLine(): NTMu[] {
  if (!crossTab) {
    crossTab = [];
    for (let mu = 0; mu <= CP.mu + 0.1; mu += 5) crossTab.push({ mu, T: tcOf(mu), n: nB(tcOf(mu), mu) });
  }
  return crossTab;
}
/** Density where the lattice-reliable part of the crossover ends. */
export const nLattice = () => nB(tcOf(MU_LATTICE), MU_LATTICE);
export const CP_N = () => nB(CP.T, CP.mu);

let cpTab: NT[] | null = null;
/** The μ_B–T ellipse of model estimates (CP_REGION), mapped point by point: a closed polygon. */
export function cpRegion(): NT[] {
  if (!cpTab) {
    cpTab = [];
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const mu = CP_REGION.mu + CP_REGION.rMu * Math.cos(a);
      const T = CP_REGION.T + CP_REGION.rT * Math.sin(a);
      cpTab.push({ n: nB(T, mu), T });
    }
  }
  return cpTab;
}

// ---- freeze-out, tabulated against √s (log-spaced)
const S_TAB_LO = 2;
const S_TAB_HI = 6000;
const S_TAB_N = 400;
let foTab: Float64Array | null = null;
function foTable() {
  if (!foTab) {
    foTab = new Float64Array(S_TAB_N + 1);
    for (let i = 0; i <= S_TAB_N; i++) {
      const s = S_TAB_LO * Math.pow(S_TAB_HI / S_TAB_LO, i / S_TAB_N);
      foTab[i] = nB(tOfS(s), muOfS(s));
    }
  }
  return foTab;
}
/** Freeze-out net baryon density (units of n_0) at √s_NN (GeV), interpolated. */
export function nOfS(s: number) {
  const tab = foTable();
  const x = (Math.log(Math.min(S_TAB_HI, Math.max(S_TAB_LO, s)) / S_TAB_LO) / Math.log(S_TAB_HI / S_TAB_LO)) * S_TAB_N;
  const i = Math.min(S_TAB_N - 1, Math.floor(x));
  const t = x - i;
  return tab[i] * (1 - t) + tab[i + 1] * t;
}
/** √s_NN of the densest freeze-out (golden-section search, 3–50 GeV). */
export function sOfMaxN() {
  let a = 3;
  let b = 50;
  const gr = (Math.sqrt(5) - 1) / 2;
  for (let k = 0; k < 60; k++) {
    const c = b - gr * (b - a);
    const d = a + gr * (b - a);
    if (nOfS(c) > nOfS(d)) b = d;
    else a = c;
  }
  return (a + b) / 2;
}

// ---- nuclear liquid–gas coexistence (Guggenheim form, fitted to vacuum and n_0 at T = 0)
export const LG_TC = 17.9;
export const LG_NC = 0.06 / N0_FM3; // 0.375 n_0
const LG_BETA = 1 / 3;
const LG_B2 = 1 / (2 * LG_NC);
const LG_B1 = LG_B2 - 1;
/** Gas and liquid branch densities at temperature T < LG_TC. */
export function lgBranches(T: number) {
  const t = Math.max(0, Math.min(1, 1 - T / LG_TC));
  const base = LG_NC * (1 + LG_B1 * t);
  const d = LG_NC * LG_B2 * Math.pow(t, LG_BETA);
  return { gas: Math.max(0, base - d), liquid: base + d };
}

// ---- hypothetical first-order coexistence region below the critical point (schematic)
export const FO_N_HADRON_T0 = 2.5;
export const FO_N_QUARK_T0 = 5;
const FO_BULGE = 0.12;
/** Hadron-side and quark-side edges of the mixed phase at temperature T ≤ CP.T (T follows the μ_B line's profile). */
export function mixedEdges(T: number) {
  const t = Math.max(0, Math.min(1, 1 - T / CP.T));
  const nc = CP_N();
  const bulge = FO_BULGE * Math.pow(t, 1 / 3) * (1 - t);
  return { hadron: nc + (FO_N_HADRON_T0 - nc) * t - bulge, quark: nc + (FO_N_QUARK_T0 - nc) * Math.pow(t, 0.7) + bulge };
}
export { MU_FO_END };

// ---- schematic compressed stage (start of the energy-scan arrows)
/** Peak net baryon density of the early stage, schematic: a few n_0 at a few GeV, falling at high energy (transparency). */
export function nPeak(s: number) {
  const g = 3 * Math.exp(-((Math.log(s / 4)) ** 2) / (2 * 1.1 * 1.1));
  return Math.max(g, 2.5 * nOfS(s));
}
