/**
 * Physics helpers for nu.ibd (JUNO, wave 8). Private module, no DOM access. Metres, MeV, microseconds, nanoseconds.
 *
 *   spectrum : reactor flux x IBD cross-section (same fits as the 2D version) with full three-flavour survival probability at
 *              L = 52.5 km (JUNO_REACTOR_KM), sin^2(theta13) = SIN2_2THETA_13 -> cos^4 theta13, solar and atmospheric terms; smeared with
 *              sigma_E / E = 3 % / sqrt(E) (JUNO_PE_PER_MEV: about 3 % at 1 MeV).
 *   event    : positron direction, neutron walk (45 elastic steps on hydrogen, 7 cm shrinking to ~1 cm, then 24 thermal steps of
 *              6 mm; the clock is time-compressed in the figure), capture time exponential with mean JUNO_CAPTURE_US.
 *   hits     : photoelectrons shared over the 20-inch PMTs by solid angle and incidence (cos / d^2), Poisson per tube,
 *              first-photon time = distance x n_LS / c (+ a few ns of emission time).
 * Schematic: no light attenuation or scattering, no PMT time spread.
 */
import type { V3 } from '../shared/orbit';
import { mulberry32 } from '../shared/canvas2d';
import { NU } from '../../data/neutrinos';
import { poisson, expo, randDir, v3, gauss } from './_n7a-common';

export const E_OFF = 0.782; // E_vis = E_nu - 0.782 MeV (positron kinetic energy + 2 x 0.511, minus the 1.806 MeV threshold)
export const E_GAMMA = NU.N_CAPTURE_GAMMA_MEV.value as number;
export const R_SPH = NU.JUNO_SPHERE_R_M.value as number;
export const R_PMT = NU.JUNO_PMT_R_M.value as number;
export const N_PMT = NU.JUNO_PMT20.value as number;
export const PE_MEV = NU.JUNO_PE_PER_MEV.value as number;
export const L_KM = NU.JUNO_REACTOR_KM.value as number;
export const T_CAP_US = NU.JUNO_CAPTURE_US.value as number;
export const N_LS = NU.JUNO_NLS.value as number;
export const C_M_NS = 0.299792458;

const flux = (E: number) => Math.exp(0.87 - 0.16 * E - 0.091 * E * E);
const sig = (E: number) => {
  const e = E - 1.293;
  return e > 0.511 ? e * Math.sqrt(e * e - 0.511 * 0.511) : 0;
};
/** Unoscillated spectrum in prompt (visible) energy, arbitrary units. */
export const specNoOsc = (Ep: number) => {
  const E = Ep + E_OFF;
  return flux(E) * sig(E);
};
const DM21 = NU.DM2_SOL_EV2.value as number;
const DM31 = NU.DM2_ATM_EV2.value as number;
const S2_12 = NU.SIN2_2THETA_SOL.value as number;
const S2_13 = NU.SIN2_2THETA_13.value as number;
const C2_12 = (1 + Math.sqrt(1 - S2_12)) / 2;
const SS_12 = 1 - C2_12;
const C4_13 = (1 - (1 - Math.sqrt(1 - S2_13)) / 2) ** 2;
/** Electron-antineutrino survival probability at JUNO for visible energy Ep (MeV). */
export const pSurv = (Ep: number) => {
  const Eg = (Ep + E_OFF) / 1000;
  const k = (1.27 * L_KM) / Eg;
  const s = (d: number) => Math.sin(k * d) ** 2;
  return 1 - S2_13 * (C2_12 * s(DM31) + SS_12 * s(DM31 - DM21)) - C4_13 * S2_12 * s(DM21);
};
export const specOsc = (Ep: number) => specNoOsc(Ep) * pSurv(Ep);

// ---- binned, smeared spectra (0.1 MeV bins from 1 to 8 MeV)
export const BIN0 = 1;
export const BIN1 = 8;
export const BIN_W = 0.1;
export const NB = Math.round((BIN1 - BIN0) / BIN_W);
export const binCentre = (i: number) => BIN0 + (i + 0.5) * BIN_W;
const sigE = (E: number) => 0.03 * Math.sqrt(E);
/** Smeared spectrum per bin, unnormalised (same units for osc = false / true, so the ratio is the survival probability). */
export function smearedBins(osc: boolean): Float64Array {
  const out = new Float64Array(NB);
  const f = osc ? specOsc : specNoOsc;
  for (let i = 0; i < NB; i++) {
    const e = binCentre(i);
    const s = sigE(e);
    let acc = 0;
    for (let x = e - 4 * s; x <= e + 4 * s; x += s / 4) {
      if (x < 0.9) continue;
      acc += f(x) * Math.exp(-0.5 * ((x - e) / s) ** 2);
    }
    out[i] = (acc * (s / 4)) / (s * Math.sqrt(2 * Math.PI)) / BIN_W;
  }
  return out;
}
/** Draw one measured prompt energy from the oscillated spectrum (cumulative table `cum`). */
export function cumulative(bins: Float64Array): Float64Array {
  const c = new Float64Array(bins.length);
  let a = 0;
  for (let i = 0; i < bins.length; i++) c[i] = a += bins[i];
  return c;
}
export function drawBin(cum: Float64Array, u: number): number {
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (cum[m] < u * cum[cum.length - 1]) lo = m + 1;
    else hi = m;
  }
  return lo;
}

// ---- one IBD event
export interface IbdEvent {
  nuDir: V3; // direction of the antineutrino (unit)
  ePos: V3; // positron direction (unit)
  gam: V3; // annihilation gamma axis (unit)
  capDir: V3; // capture gamma direction (unit)
  walk: V3[]; // neutron positions relative to the vertex
  dCap: number; // distance vertex -> capture (m)
  tCap: number; // capture time (us)
}
export function makeEvent(seed: number, nuDir: V3): IbdEvent {
  const r = mulberry32(seed);
  const rd = () => randDir(r);
  const first = v3.norm(v3.add(nuDir, v3.mul(rd(), 0.5)));
  const walk: V3[] = [[0, 0, 0]];
  for (let i = 0; i < 45 + 24; i++) {
    const l = i < 45 ? 0.07 * Math.exp(-i / 12) + 0.012 : 0.006;
    const d = i === 0 ? first : rd();
    walk.push(v3.add(walk[walk.length - 1], v3.mul(d, l)));
  }
  const end = walk[walk.length - 1];
  const ePos = rd();
  const gam = rd();
  return { nuDir, ePos, gam, capDir: rd(), walk, dCap: v3.len(end), tCap: Math.min(900, Math.max(30, expo(r, T_CAP_US))) };
}

/** Distribution of the vertex-to-capture distance (400 seeded walks): used for the distance-cut efficiency. */
let dSamples: number[] | null = null;
export function effDistance(cut: number): number {
  if (!dSamples) {
    dSamples = [];
    for (let i = 0; i < 400; i++) dSamples.push(makeEvent(1000 + i, [1, 0, 0]).dCap);
    dSamples.sort((a, b) => a - b);
  }
  let n = 0;
  while (n < dSamples.length && dSamples[n] < cut) n++;
  return n / dSamples.length;
}
export const effTime = (winUs: number) => 1 - Math.exp(-winUs / T_CAP_US);

/** Positron range in the scintillator (m): about 0.55 cm per MeV of kinetic energy (CSDA, density 0.86). */
export const posRange = (Enu: number) => Math.max(0.002, 0.0055 * Math.max(0, Enu - 1.806));

// ---- light pattern
export interface Hits {
  n: Uint8Array;
  t: Float32Array; // first-photon time (ns) of tubes with n > 0
  total: number;
  nHit: number;
  tMin: number;
  tMax: number;
}
export function hitPattern(pos: Float32Array, N: number, vtx: V3, npe: number, seed: number): Hits {
  const r = mulberry32(seed);
  const w = new Float32Array(N);
  let sw = 0;
  for (let i = 0; i < N; i++) {
    const x = pos[3 * i];
    const y = pos[3 * i + 1];
    const z = pos[3 * i + 2];
    const dx = vtx[0] - x;
    const dy = vtx[1] - y;
    const dz = vtx[2] - z;
    const d2 = dx * dx + dy * dy + dz * dz;
    const d = Math.sqrt(d2);
    // PMT normal points to the centre: cos(incidence) = n . (vertex - pmt) / d
    const cosInc = (-(x * dx + y * dy + z * dz)) / (R_PMT * d);
    w[i] = Math.max(0.05, cosInc) / d2;
    sw += w[i];
  }
  const out: Hits = { n: new Uint8Array(N), t: new Float32Array(N), total: 0, nHit: 0, tMin: 1e9, tMax: 0 };
  for (let i = 0; i < N; i++) {
    const k = poisson(r, (npe * w[i]) / sw);
    if (!k) continue;
    const dx = vtx[0] - pos[3 * i];
    const dy = vtx[1] - pos[3 * i + 1];
    const dz = vtx[2] - pos[3 * i + 2];
    const t = (Math.hypot(dx, dy, dz) * N_LS) / C_M_NS + Math.abs(gauss(r)) * 2;
    out.n[i] = Math.min(255, k);
    out.t[i] = t;
    out.total += k;
    out.nHit++;
    if (t < out.tMin) out.tMin = t;
    if (t > out.tMax) out.tMax = t;
  }
  if (out.nHit === 0) out.tMin = out.tMax = 0;
  return out;
}
