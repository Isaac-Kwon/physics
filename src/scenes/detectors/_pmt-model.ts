/**
 * Model for det.pmt: a 2-inch head-on photomultiplier with a 10-stage linear-focused dynode chain.
 *
 * Sources
 *  [H]   Hamamatsu Photonics, "Photomultiplier Tubes — Basics and Applications", 4th ed. (2017):
 *        ch. 2 (photocathode, electron multiplier: delta = a E^k with k = 0.7–0.8; G = delta^n = A V^(k n) for an
 *        equally divided n-stage chain; linear-focused dynode type), ch. 4 (bialkali spectral response: QE ~ 25 % near
 *        400 nm; collection efficiency at the first dynode; time response of linear-focused tubes: transit time a few
 *        tens of ns, transit-time spread of order 1–3 ns).
 *  [PDG] Particle Data Group, Review of Particle Physics, "Particle detectors at accelerators", § photon detectors
 *        (PMT gains 10^5–10^7, delta ~ 3–5 per dynode at ~100 V per stage, bialkali QE ~ 25 %).
 *  [K]   G. F. Knoll, "Radiation Detection and Measurement", 4th ed., ch. 9 (statistics of the electron multiplier:
 *        relative variance of the gain = (1/delta)(1 + 1/delta + 1/delta^2 + …) ≈ 1/(delta − 1) for Poisson stages).
 *  src/data/detectors.ts DET.PMT_GAIN = 1e6 (the 2D figure's "4^10 ≈ 10^6"): delta = 4 at the reference HV here.
 *
 * Geometry (mm, tube axis = +x, light enters at x = 0): envelope Ø 51 (a "2-inch" tube), glass to x = 110, pins to x = 120;
 * flat entrance window 2 mm thick with the photocathode on its inner face, effective Ø 46. Electrode shapes and positions
 * inside the tube are schematic (after the linear-focused drawings in [H]), sized to fit a 2-inch envelope; they are not
 * copied from the drawing of a particular tube.
 */

export const PMT = {
  N_DYN: 10,
  R_ENV: 25.5, // envelope outer radius (Ø 51 mm)
  WALL: 1.0,
  L_GLASS: 110, // window face to the stem
  L_PINS: 10,
  WIN_T: 2.0, // window thickness
  R_CATH: 23, // effective photocathode radius (Ø 46 mm)
  N_PINS: 14,
  QE: 0.25, // bialkali, near 400 nm [H, PDG]
  QE_NM: 400,
  CE: 0.9, // first-dynode collection efficiency, typically 0.8–0.95 for a linear-focused tube [H]
  K: 0.75, // delta ∝ V_stage^k, k = 0.7–0.8 [H]
  HV_REF: 1000, // V across the chain at which delta = 4
  DELTA_REF: 4,
  HV_MIN: 700,
  HV_MAX: 1400,
  TT_NS: 25, // electron transit time, cathode to anode (typical, linear-focused 2-inch) [H]
  TTS_NS: 2, // transit-time spread, FWHM (typical) [H]
} as const;

/** Equal division of the high voltage over the n + 1 gaps (cathode–D1, D1–D2, …, D10–anode). */
export const vStage = (hv: number) => hv / (PMT.N_DYN + 1);
/** Secondary-emission ratio per stage, delta = a V_stage^k, calibrated to delta = 4 at HV_REF. */
export const delta = (hv: number) => PMT.DELTA_REF * (hv / PMT.HV_REF) ** PMT.K;
/** Total gain G = delta^n ∝ V^(k n) = V^7.5. */
export const gain = (hv: number) => delta(hv) ** PMT.N_DYN;
/** Relative pulse-to-pulse spread of a single-photoelectron pulse from Poisson multiplication [K]. */
export const speSpread = (d: number) => Math.sqrt(1 / Math.max(1e-6, d - 1));

/** Poisson sample (Knuth below 30, normal approximation above). */
export function poisson(mean: number, rnd: () => number): number {
  if (mean <= 0) return 0;
  if (mean < 30) {
    const L = Math.exp(-mean);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= rnd();
    } while (p > L);
    return k - 1;
  }
  const u = Math.max(1e-12, rnd());
  const g = Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd());
  return Math.max(0, Math.round(mean + Math.sqrt(mean) * g));
}

/**
 * Electron counts along the chain for one photoelectron that reached D1: n[0] = 1 (the photoelectron), n[j] = electrons
 * leaving dynode j (j = 1..10), so n[10] arrives at the anode. With `rnd` each stage is Poisson(delta n[j-1]) (a sum of
 * n[j-1] Poisson(delta) emissions); without it the averages delta^j.
 */
export function cascade(d: number, rnd?: () => number): number[] {
  const n = [1];
  for (let j = 1; j <= PMT.N_DYN; j++) n.push(rnd ? poisson(d * n[j - 1], rnd) : d ** j);
  return n;
}
