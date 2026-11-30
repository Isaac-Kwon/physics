/**
 * Physics for nu.katrin (private helper, track W9-katrin). Numbers: NU.KATRIN_* in src/data/neutrinos.ts, sources there.
 *
 *  - tritium beta spectrum: dN/dE ∝ F(Z=2, E) p W (E0 - E) sqrt((E0 - E)^2 - m^2), Fermi function in the usual
 *    non-relativistic form; a sterile admixture adds |U|^2 of the same shape with mass m4 and takes |U|^2 from the light one.
 *    Simplified: bare nucleus (no molecular final states of T2, no energy loss in the gas, no Doppler broadening).
 *  - MAC-E transmission T(s) for an isotropic source with surplus energy s = E - qU (adiabatic, pitch angles up to
 *    asin sqrt(B_S/B_max)); full transmission above dE = E0 B_A / B_max.
 *  - integral rate R(qU) = A ∫ T(E - qU) dN/dE dE + background; A is set so that R(E0 - 40 eV) ≈ 10 per second without
 *    mass (order of the 2019–2021 KATRIN runs, approximate), background 0.14 per second (KNM5).
 *  - the eV-sterile exclusion outline is an approximate curve drawn through the numbers quoted in the 2025 KATRIN paper
 *    (see STERILE_OUTLINE), not the published contour.
 */
import { NU } from '../../data/neutrinos';

const num = (k: keyof typeof NU, i = 0) => {
  const v = NU[k].value;
  return typeof v === 'number' ? v : v[i];
};

export const E0 = num('KATRIN_E0_EV'); // 18574 eV
export const ME = 510998.95; // eV
export const B_S = num('KATRIN_B_T', 0); // source field (as operated)
export const B_MAX = num('KATRIN_B_T', 1); // pinch magnet
export const B_A = num('KATRIN_B_A_T'); // analysing plane
export const DE = (E0 * B_A) / B_MAX; // filter width, eV (≈ 2.8)
export const THETA_MAX = Math.asin(Math.sqrt(B_S / B_MAX)); // ≈ 51°
export const BKG = num('KATRIN_BKG_CPS'); // 0.14 per second
export const RATE40 = 10; // per second at E0 - 40 eV (approximate, see header)

/** Fermi function (non-relativistic), Z = 2 daughter (3He). */
function fermi(E: number) {
  const W = E + ME;
  const p = Math.sqrt(W * W - ME * ME);
  const eta = (2 / 137.036) * (W / p);
  return (2 * Math.PI * eta) / (1 - Math.exp(-2 * Math.PI * eta));
}

/** Differential beta spectrum (arbitrary units) at kinetic energy E for neutrino mass m (eV). */
export function dNdE(E: number, m: number) {
  const eps = E0 - E;
  if (E <= 0 || eps <= m) return 0;
  const W = E + ME;
  const p = Math.sqrt(W * W - ME * ME);
  return fermi(E) * p * W * eps * Math.sqrt(eps * eps - m * m);
}

/** With a sterile admixture: (1 - U2) light(m) + U2 heavy(m4). */
export function dNdEmix(E: number, m: number, m4: number, U2: number) {
  return (1 - U2) * dNdE(E, m) + (U2 > 0 ? U2 * dNdE(E, m4) : 0);
}

/** MAC-E transmission for surplus energy s (eV). */
export function transmission(s: number) {
  if (s <= 0) return 0;
  if (s >= DE) return 1;
  const den = 1 - Math.sqrt(1 - B_S / B_MAX);
  return (1 - Math.sqrt(Math.max(0, 1 - (s * B_S) / (E0 * B_A)))) / den;
}

/**
 * Near-endpoint shape (phase-space factor constant over the last ~100 eV): ε·sqrt(ε² - m²), ε = E0 - E.
 * Integral over ε from m to δ of ε sqrt(ε²-m²) = (δ² - m²)^{3/2} / 3.
 */
const nearInt = (d: number, m: number) => (d > m ? (d * d - m * m) ** 1.5 / 3 : 0);

/** Signal part of the integral rate (per second) at retarding energy qU = E0 - d, with transmission smearing. */
export function signalRate(d: number, m: number, m4 = 0, U2 = 0) {
  // R = A ∫_0^∞ T(s) f(d - s) ds  where f(x) = d/dx nearInt(x) is the differential shape at ε = x
  const A = RATE40 / nearInt(40, 0);
  const n = 24;
  let sum = 0;
  // split: s in [0, DE] (transmission rising), then the tail with T = 1 gives nearInt(d - DE)
  for (let i = 0; i < n; i++) {
    const s = ((i + 0.5) / n) * DE;
    const x = d - s;
    if (x <= 0) continue;
    const t = transmission(s);
    const f = (mm: number) => (x > mm ? x * Math.sqrt(x * x - mm * mm) : 0);
    sum += t * ((1 - U2) * f(m) + U2 * f(m4)) * (DE / n);
  }
  const tail = (1 - U2) * nearInt(d - DE, m) + U2 * nearInt(d - DE, m4);
  return A * (sum + tail);
}

export const totalRate = (d: number, m: number, m4 = 0, U2 = 0) => signalRate(d, m, m4, U2) + BKG;

/** Fraction of all decays within `d` eV of the endpoint (bare spectrum, m = 0): ≈ 2.9e-13 d^3. */
export const fracLast = (d: number) => 2.9e-13 * d ** 3;

/** Electron kinetic energy (eV) drawn from the near-endpoint shape within the last `win` eV, mass m. */
export function sampleNear(rnd: () => number, win: number, m: number) {
  // rejection on ε sqrt(ε²-m²) ≤ ε²
  for (let k = 0; k < 40; k++) {
    const eps = win * Math.cbrt(rnd());
    if (eps <= m) continue;
    if (rnd() <= Math.sqrt(1 - (m * m) / (eps * eps))) return E0 - eps;
  }
  return E0 - win * 0.5;
}

/** Electron energy from the whole spectrum (for the keV view). */
export function sampleFull(rnd: () => number, m4: number, U2: number) {
  const peak = dNdEmix(6000, 0, 0, 0) * 1.3;
  for (let k = 0; k < 200; k++) {
    const E = rnd() * E0;
    if (rnd() * peak <= dNdEmix(E, 0, m4, U2)) return E;
  }
  return 6000;
}

/** sin²2θ ↔ |U|² (one sterile state mixing with the electron flavour). */
export const s22FromU2 = (u: number) => 4 * u * (1 - u);
export const u2FromS22 = (s: number) => (1 - Math.sqrt(Math.max(0, 1 - Math.min(1, s)))) / 2;

/**
 * Approximate outline of the KATRIN 2025 exclusion (95 % CL) in (Δm²41 [eV²], sin²2θ): drawn through
 *   - the gallium best fit (1.25 eV², 0.34), excluded at 96.6 % CL, so the line passes just below it;
 *   - "sensitivities of KATRIN and reactor experiments coincide at about 3 eV², sin²2θ ≈ 0.1";
 *   - "mixing angles above a few percent" excluded at large Δm²; reach up to m4 ≈ 33 eV (≈ 1,100 eV²) in the last 40 eV.
 * Not the published contour: a guide for the eye. log-log interpolation.
 */
export const STERILE_OUTLINE: [number, number][] = [
  [0.9, 1.0],
  [1.25, 0.31],
  [2, 0.16],
  [3, 0.1],
  [10, 0.05],
  [30, 0.035],
  [100, 0.03],
  [400, 0.03],
  [900, 0.045],
  [1300, 0.12],
  [1600, 0.5],
];
/** sin²2θ above which a given Δm² is excluded by the outline (Infinity outside its range). */
export function outlineS22(dm2: number) {
  const P = STERILE_OUTLINE;
  if (dm2 < P[0][0] || dm2 > P[P.length - 1][0]) return Infinity;
  for (let i = 1; i < P.length; i++) {
    if (dm2 <= P[i][0]) {
      const u = (Math.log(dm2) - Math.log(P[i - 1][0])) / (Math.log(P[i][0]) - Math.log(P[i - 1][0]));
      return Math.exp(Math.log(P[i - 1][1]) + u * (Math.log(P[i][1]) - Math.log(P[i - 1][1])));
    }
  }
  return Infinity;
}
export const excluded = (m4: number, U2: number) => s22FromU2(U2) > outlineS22(m4 * m4);

/** Electron speed (c = 1) for kinetic energy E (eV). */
export const beta = (E: number) => {
  const g = 1 + E / ME;
  return Math.sqrt(1 - 1 / (g * g));
};
