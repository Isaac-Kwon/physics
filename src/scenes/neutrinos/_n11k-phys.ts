/**
 * Beam physics for nu.kno (track W11-kno). Private module (leading underscore: not registered as a scene).
 *
 * Oscillation: the exact three-flavour, constant-density code of nu.long-baseline (_n9l-osc.ts, NuFIT 6.0), reused read-only.
 * Densities: 2.6 g/cm³ for 295 km (as T2K), 3.0 g/cm³ for ~1,100 km (as the T2HKK study, KNO_RHO_G_CM3).
 * Off-axis flux SHAPE (schematic, arbitrary units, not the J-PARC flux): pions with momentum p (density ∝ p·e^{−p/1.4 GeV})
 * leave the horns with a residual angular spread of 10 mrad; a pion of energy E_π decaying at angle θ to the line of sight
 * gives E_ν = 0.427 E_π / (1 + γ²θ²) and a forward boost (2γ / (1 + γ²θ²))². This reproduces the narrow peak near 0.6 GeV at
 * 2.5° and the broader, more energetic spectrum at 1.3° (Mt. Bisul) described in arXiv:1611.06118 §2.4.1.
 */
import { makeOsc, probs, dm31, type Ordering } from './_n9l-osc';
import { NU } from '../../data/neutrinos';

export type { Ordering };
export const RHO_KR = NU.KNO_RHO_G_CM3.value;
export const RHO_JP = (NU.LBL_RHO_G_CM3.value as readonly number[])[0];

/** P(ν_μ → ν_e) (or ν̄) at distance L, energy E. */
export const pApp = (L: number, E: number, o: { anti: boolean; ord: Ordering; dcp: number; rho: number }) => probs(makeOsc({ E, anti: o.anti, ord: o.ord, dcp: o.dcp, rho: o.rho }), L)[0];
/** Flavour probabilities [e, μ, τ] along a path, n + 1 samples from 0 to L. */
export function table(L: number, E: number, o: { anti: boolean; ord: Ordering; dcp: number; rho: number }, n: number): Float32Array {
  const os = makeOsc({ E, anti: o.anti, ord: o.ord, dcp: o.dcp, rho: o.rho });
  const t = new Float32Array(3 * (n + 1));
  for (let k = 0; k <= n; k++) t.set(probs(os, (k / n) * L), 3 * k);
  return t;
}
/** Energy (GeV) of the k-th oscillation maximum (vacuum, Δm²31) at distance L. */
export const maxE = (L: number, k: number, ord: Ordering = 'no') => (2 * 1.26693 * Math.abs(dm31(ord)) * L) / ((2 * k - 1) * Math.PI);

const MPI = 0.1396;
/** Schematic unoscillated flux shape at off-axis angle `deg` on a grid of energies (normalised to peak 1). */
export function fluxShape(deg: number, E: number[]): number[] {
  const th = (deg * Math.PI) / 180;
  const dE = 0.025;
  const nb = Math.ceil(4 / dE);
  const bins = new Float64Array(nb);
  const SIG = 0.01;
  for (let p = 0.4; p < 12; p += 0.03) {
    const w = p * Math.exp(-p / 1.4);
    const Ep = Math.hypot(p, MPI);
    const g = Ep / MPI;
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 5; j++) {
        const r = SIG * Math.sqrt(-2 * Math.log((j + 0.5) / 5));
        const ph = (i / 16) * Math.PI * 2;
        const t = Math.hypot(th + r * Math.cos(ph), r * Math.sin(ph));
        const a = 1 + g * g * t * t;
        const b = Math.floor((0.427 * Ep) / a / dE);
        if (b < nb) bins[b] += w * (2 * g / a) ** 2;
      }
  }
  // light smoothing
  const sm = Array.from(bins, (_, i) => (bins[Math.max(0, i - 1)] + 2 * bins[i] + bins[Math.min(nb - 1, i + 1)]) / 4);
  const at = (e: number) => {
    const x = e / dE - 0.5;
    const i = Math.max(0, Math.min(nb - 2, Math.floor(x)));
    const u = Math.max(0, Math.min(1, x - i));
    return sm[i] * (1 - u) + sm[i + 1] * u;
  };
  const v = E.map(at);
  const m = Math.max(...v, 1e-12);
  return v.map((q) => q / m);
}
