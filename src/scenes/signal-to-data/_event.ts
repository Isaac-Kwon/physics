/**
 * Toy collider event in the transverse plane (private helper, not a scene).
 * Field B = 3.8 T along the beam; tracker radius 1.1 m. A track of transverse momentum pT [GeV/c] bends on a circle of
 * radius R = pT / (0.3 B) metres through the origin; it crosses a layer of radius r at azimuth φ0 − q·asin(r / 2R)
 * (only if r < 2R: soft tracks curl up inside the tracker). Screen radii are compressed: the drawing is schematic.
 */
import { gaussian, mulberry32 } from '../shared/canvas2d';

export const B_T = 3.8;
/** Tracker layer radii [m]: 4 pixel layers, 6 strip layers. */
export const LAYERS_M = [0.03, 0.07, 0.11, 0.16, 0.25, 0.34, 0.5, 0.65, 0.82, 1.0];
export const N_PIXEL = 4;
export const TRACKER_M = 1.1;

/** Fractions of the drawing radius (schematic, not to scale). */
export const GEO = {
  tracker: 0.56, // tracker outer radius → 0.56 of the drawing
  ecal: [0.6, 0.68] as const,
  hcal: [0.7, 0.86] as const,
  muon: [0.9, 0.98] as const,
};
/** Metres in the tracker → fraction of drawing radius. */
export const rFrac = (rM: number) => (rM / TRACKER_M) * GEO.tracker;

export type Kind = 'hadron' | 'electron' | 'muon' | 'photon' | 'neutral';

export interface Track {
  pt: number;
  phi0: number;
  q: 1 | -1;
  kind: Kind;
  /** collision index: 0 = the hard collision, >0 pile-up */
  vtx: number;
  /** longitudinal: polar angle (cot θ) and vertex z [m] */
  cot: number;
  z0: number;
}

export const radiusM = (pt: number) => pt / (0.3 * B_T);

/** Azimuth where the track crosses radius r [m], or null if it never gets there. */
export function phiAt(t: Track, rM: number): number | null {
  if (t.kind === 'photon' || t.kind === 'neutral') return t.phi0;
  const R = radiusM(t.pt);
  if (rM >= 2 * R) return null;
  return t.phi0 - t.q * Math.asin(rM / (2 * R));
}

/** Point (fraction of drawing radius, unit circle coordinates) along the helix at radius rM. */
export function pointAt(t: Track, rM: number): [number, number] | null {
  const ph = phiAt(t, rM);
  if (ph == null) return null;
  const f = rFrac(rM);
  return [f * Math.cos(ph), f * Math.sin(ph)];
}

/** Direction (azimuth) of the track when it leaves the tracker, for calorimeter deposits. */
export function exitPhi(t: Track): number | null {
  return phiAt(t, TRACKER_M);
}

/** Soft minimum-bias collision: n charged tracks, pT mostly below 1 GeV/c (exponential, mean ~0.6). */
export function softCollision(seed: number, vtx: number, n: number): Track[] {
  const rnd = mulberry32(seed);
  const z0 = 0.045 * gaussian(rnd);
  return Array.from({ length: n }, () => ({
    pt: 0.25 + -0.55 * Math.log(1 - rnd() * 0.98),
    phi0: rnd() * Math.PI * 2,
    q: rnd() < 0.5 ? 1 : -1,
    kind: 'hadron' as Kind,
    vtx,
    cot: 2.2 * (rnd() - 0.5),
    z0,
  }));
}

/** Calorimeter tower energies (72 φ sectors) from a list of tracks, in GeV: simple deposit model. */
export function towers(tracks: Track[], n = 72) {
  const ecal = new Float32Array(n);
  const hcal = new Float32Array(n);
  const put = (arr: Float32Array, phi: number, e: number) => {
    const u = (((phi / (Math.PI * 2)) % 1) + 1) % 1;
    const i = Math.floor(u * n) % n;
    arr[i] += e * 0.7;
    arr[(i + 1) % n] += e * 0.15;
    arr[(i + n - 1) % n] += e * 0.15;
  };
  for (const t of tracks) {
    const ph = exitPhi(t);
    if (ph == null) continue;
    const e = t.pt;
    if (t.kind === 'electron' || t.kind === 'photon') put(ecal, ph, e);
    else if (t.kind === 'muon') {
      put(ecal, ph, 0.3);
      put(hcal, ph, 2);
    } else {
      put(ecal, ph, e * 0.3);
      put(hcal, ph, e * 0.7);
    }
  }
  return { ecal, hcal };
}
