/**
 * One model of the QCD phase diagram, shared by hi.phase-diagram, hi.frontier and the EnergyScan widget (wave 8, B6).
 * Units: MeV. Values and sources are in src/data/heavy-ion.ts (HI.T_C_MEV, HI.TC_CURVATURE, HI.CP_MODEL_REGION,
 * HI.FREEZEOUT_PARAM, HI.MU_B_NUCLEAR_MEV, HI.T_LIQUID_GAS_CRIT_MEV). Pure functions: no window/document.
 *
 * Crossover (lattice QCD, Borsányi et al. PRL 125 (2020) 052001):
 *   T_c(μ_B) = T_0 [1 − κ2 (μ_B/T_0)² − κ4 (μ_B/T_0)⁴],  T_0 = 158 MeV, κ2 = 0.0153.
 *   κ4 = 0.0006 lies inside the lattice result 0.00032 ± 0.00067; it bends the extrapolated line (lattice is reliable only up to
 *   μ_B ≈ 300 MeV) so that it passes through the region where model calculations put a critical point.
 * Critical point: drawn at μ_B = 560 MeV on that line (T ≈ 112 MeV), inside the band of model estimates (μ_B ≈ 450–670 MeV,
 *   T ≈ 100–125 MeV); lattice QCD disfavours μ_B < 450 MeV at 2σ (Borsányi et al., PRD 112 (2025) L111505). Hypothetical.
 * Chemical freeze-out (statistical hadronization fits, Andronic, Braun-Munzinger, Redlich, Stachel, Nature 561 (2018) 321):
 *   T_ch(√s) = 158.4 MeV / (1 + exp(2.60 − ln(√s_NN/GeV)/0.45)),  μ_B(√s) = 1307.5 MeV / (1 + 0.288 √s_NN/GeV).
 */
export const T0 = 158;
export const K2 = 0.0153;
export const K4 = 0.0006;
export const tcOf = (mu: number) => {
  const x = mu / T0;
  return T0 * (1 - K2 * x * x - K4 * x ** 4);
};
/** Lattice QCD is used directly up to here; beyond it the line is an extrapolation (drawn fading / dotted). */
export const MU_LATTICE = 300;
export const CP = { mu: 560, T: tcOf(560) };
/** Model-estimate region for the critical point (ellipse half-axes in MeV). */
export const CP_REGION = { mu: 560, T: 112, rMu: 110, rT: 13 };

export const MU_NUC = 923; // nucleon mass minus binding energy per nucleon
export const LG_CP = { mu: 910, T: 17.9 }; // nuclear liquid–gas critical point (μ_B approximate)

/** Hypothetical first-order line from the critical point down to T = 0 at μ_B ≈ 1070 MeV (above nuclear matter). Schematic. */
export const MU_FO_END = 1070;
export const firstOrderT = (mu: number) => (mu <= CP.mu ? tcOf(mu) : CP.T * (1 - Math.min(1, ((mu - CP.mu) / (MU_FO_END - CP.mu)) ** 1.3)));

export const FO_TLIM = 158.4;
export const FO_A = 1307.5;
export const muOfS = (sqrtS: number) => FO_A / (1 + 0.288 * sqrtS);
export const tOfS = (sqrtS: number) => FO_TLIM / (1 + Math.exp(2.6 - Math.log(sqrtS) / 0.45));
/** √s_NN (GeV) whose freeze-out point has this μ_B. */
export const sOfMu = (mu: number) => (FO_A / Math.max(mu, 1e-3) - 1) / 0.288;
/** Freeze-out temperature as a function of μ_B (via √s). */
export const tChem = (mu: number) => tOfS(Math.max(1.9, sOfMu(mu)));
