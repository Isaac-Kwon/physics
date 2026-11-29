/**
 * Toy events for det.walkthrough-bic (ePIC barrel imaging calorimeter). Private helper, not registered.
 *
 * Frame: one sector, lab coordinates in metres with the vertex at the origin, x along the beam, y radial (the sector's
 * inner face at y = R0), z across the sector. Material depth d = y - R0 (Pb/ScFi treated as one continuous medium;
 * the silicon slots add no material). Numbers: src/data/detectors-calo.ts (CALO.BIC_*).
 *
 *  electron : the toy EM cascade of _d2-shower.ts (written for PbWO4, X0 = 0.89 cm, Moliere radius 2 cm), lengths scaled by
 *             S = 1.45 / 0.89 (BIC X0); the derived BIC Moliere radius 3.3 cm is 1.65 x 2 cm, so one factor fits both.
 *  photon   : converts after an exponential path of mean 9/7 X0, then two electron cascades (energy split uniform 0.1..0.9).
 *  pi0      : decays at the vertex, isotropic in its rest frame; photon energies E/2 (1 + beta cos theta*), opening angle from
 *             cos theta12 = 1 - m^2 / (2 E1 E2) (minimum about 2 m / E).
 *  pi+-     : a straight minimum-ionising track (0.6 GeV/m in Pb/ScFi on the EM scale, derived from PDG dE/dx), interaction point
 *             exponential with lambda_I = 34 cm (derived). At the interaction: 15 % of the energy lost (binding, neutrons),
 *             a few secondaries with p_T ~ 0.35 GeV; each is a pi0 (1 in 3, two photon showers) or a charged hadron (straight
 *             track that may interact again, at most two generations; below 0.3 GeV it stops and deposits locally); nuclear
 *             fragments deposit 10 % locally at half weight. All of this is a TOY, tuned only to look and behave plausibly.
 *  readout  : visible energy = calibrated contained deposit x (1 + 5 %/sqrt(E) (+) 1 % Gaussian); cell = (layer, 1 of 5 across);
 *             AstroPix hits = charged segments crossing the four instrumented planes (pixel 0.5 mm), ToT ~ charge (schematic).
 */
import { simulate, X0 as X0_PBWO4, type Shower } from './_d2-shower';
import { CALO } from '../../data/detectors-calo';
import { gaussian } from '../shared/canvas2d';

export type V3 = [number, number, number];
export type Kind = 'e' | 'pi' | 'pi0';

export const R0 = (CALO.BIC_INNER_RADIUS_CM.value as number) / 100;
export const X0 = (CALO.BIC_X0_EFF_CM.value as number) / 100;
export const TPB = (CALO.BIC_LAYER_X0.value as number) * X0; // one Pb/ScFi layer, ~2.1 cm
export const NL = CALO.BIC_PBSCIFI_LAYERS.value as number;
export const NCELL = CALO.BIC_READOUT_CELLS.value as number;
export const LEN = (CALO.BIC_LENGTH_CM.value as number) / 100;
export const NSEC = CALO.BIC_SECTORS.value as number;
export const PIX = (CALO.ASTROPIX_PIXEL_UM.value as number) * 1e-6;
export const LAMBDA_I = (CALO.BIC_LAMBDA_I_CM.value as number) / 100;
export const DEPTH = NL * TPB;
/** Silicon slot thickness drawn (schematic: trays are thin, the value is not from a drawing). */
export const GAP = 0.006;
/** Slots 0..5 at material depth j * TPB; 1..4 instrumented (baseline), 0 and 5 optional (positions schematic). */
export const PLANES = [1, 2, 3, 4];
export const OPT_PLANES = [0, 5];
const S = X0 / (X0_PBWO4 / 100); // PbWO4 toy (cm) -> BIC (m) per cm of toy
const M_PI0 = 0.135;
const MIP = 0.6; // GeV per metre of Pb/ScFi, EM scale (PDG dE/dx of Pb, polystyrene, epoxy by volume)
const K_CAL = 1.01; // calibration of contained deposits to the electron scale (toy)

/** Drawn radial coordinate (silicon slots inserted) for material depth d. */
export function drawY(d: number): number {
  if (d < 0) return R0 + d;
  return R0 + d + GAP * Math.min(Math.floor(d / TPB) + 1, 6);
}
/** Drawn radial position of the middle of silicon slot j. */
export const slotY = (j: number) => R0 + j * TPB + GAP * j + GAP / 2;
/** Half width of the sector at drawn radius r. */
export const halfW = (r: number) => r * Math.tan(Math.PI / NSEC);

export interface Seg {
  a: V3;
  b: V3;
  gamma: boolean;
}
export interface Hit {
  plane: number; // 0..3 (instrumented planes 1..4)
  x: number; // pixel centre (m)
  z: number;
  n: number; // crossings in this pixel
  tot: number; // time over threshold, arbitrary units ~ charge
}
export interface BicEvent {
  kind: Kind;
  p: number;
  dir: V3; // incoming direction (pi0: of the pi0)
  entry: V3; // where the particle (pi0: its direction) meets the inner face
  segs: Seg[]; // inside the calorimeter, sorted by depth
  cells: Float32Array; // NL x NCELL visible energy (GeV)
  layerE: Float32Array; // per layer, whole cluster (all sectors)
  E: number; // reconstructed energy (GeV)
  hits: Hit[];
  nCore: number; // hits within 1 cm of the incoming track in the four planes
  xc: number; // energy-weighted position along the beam (m)
  interacted: number; // pi+-: material depth of the first interaction (Infinity if none)
  photons: { E: number; entry: V3 }[]; // pi0
}

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const norm = (v: V3): V3 => {
  const n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function basis(d: V3): [V3, V3] {
  const u = norm(cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], d));
  return [u, cross(d, u)];
}
/** Direction at polar angle th from d, azimuth ph around it. */
function turn(d: V3, th: number, ph: number): V3 {
  const [u, w] = basis(d);
  const c = Math.cos(th);
  const s = Math.sin(th);
  return norm([0, 1, 2].map((k) => d[k] * c + s * (u[k] * Math.cos(ph) + w[k] * Math.sin(ph))) as V3);
}
/** Path from p along d to the inner face y = R0. */
const toFace = (p: V3, d: V3) => (R0 - p[1]) / d[1];

interface Acc {
  segs: Seg[];
  deps: { p: V3; e: number }[];
  rnd?: () => number;
}

function placeShower(sh: Shower, o: V3, d: V3, acc: Acc) {
  const [u, w] = basis(d);
  const P = (q: [number, number, number]): V3 => {
    const s = (q[0] * S) / 100;
    const a = (q[1] * S) / 100;
    const b = (q[2] * S) / 100;
    return [o[0] + d[0] * s + u[0] * a + w[0] * b, o[1] + d[1] * s + u[1] * a + w[1] * b, o[2] + d[2] * s + u[2] * a + w[2] * b];
  };
  for (const g of sh.segs) acc.segs.push({ a: P(g.a), b: P(g.b), gamma: g.gamma });
  for (const q of sh.deps) {
    const p = P([q.z, q.x, q.y]);
    acc.deps.push({ p, e: q.e });
    // the toy stops following electrons below 30 MeV; such a soft electron still runs about e / (dE/dx) / 2 (scattering)
    if (q.e > 0.003 && acc.rnd) {
      const r = acc.rnd;
      const sd = turn(d, Math.min(2.5, Math.abs(gaussian(r)) * 0.9), 2 * Math.PI * r());
      acc.segs.push({ a: p, b: add(p, sd, (q.e / MIP) * 0.5), gamma: false });
    }
  }
}
function electron(E: number, o: V3, d: V3, rnd: () => number, acc: Acc) {
  placeShower(simulate(E, rnd), o, d, acc);
}
function photon(E: number, o: V3, d: V3, rnd: () => number, acc: Acc) {
  // a photon starts in the calorimeter material only: free flight to the face, then conversion
  const f0 = Math.max(0, toFace(o, d));
  const start = add(o, d, f0);
  const sc = -(9 / 7) * X0 * Math.log(1 - rnd());
  const conv = add(start, d, sc);
  acc.segs.push({ a: start, b: conv, gamma: true });
  const f = 0.1 + 0.8 * rnd();
  electron(E * f, conv, d, rnd, acc);
  electron(E * (1 - f), conv, d, rnd, acc);
}
/** A straight charged track from o along d, through the stack (stops at the back or after `maxLen`). */
function mip(o: V3, d: V3, maxLen: number, acc: Acc) {
  const exit = d[1] > 0.02 ? (R0 + DEPTH + 0.02 - o[1]) / d[1] : d[1] < -0.02 ? (o[1] - R0 + 0.02) / -d[1] : 0.3;
  const L = Math.max(0, Math.min(maxLen, exit));
  const n = Math.max(1, Math.ceil(L / 0.01));
  for (let i = 0; i < n; i++) {
    const a = add(o, d, (L * i) / n);
    const b = add(o, d, (L * (i + 1)) / n);
    acc.segs.push({ a, b, gamma: false });
    acc.deps.push({ p: add(a, d, L / n / 2), e: (MIP * L) / n });
  }
  return L;
}
function pi0Decay(E: number, d: V3, rnd: () => number): { E: number; d: V3 }[] {
  const g = E / M_PI0;
  const beta = Math.sqrt(Math.max(0, 1 - 1 / (g * g)));
  const cs = 2 * rnd() - 1;
  const E1 = (E / 2) * (1 + beta * cs);
  const E2 = E - E1;
  const c12 = Math.max(-1, 1 - (M_PI0 * M_PI0) / (2 * E1 * E2));
  const t12 = Math.acos(c12);
  const t1 = Math.atan2(E2 * Math.sin(t12), E1 + E2 * Math.cos(t12));
  const ph = 2 * Math.PI * rnd();
  return [
    { E: E1, d: turn(d, t1, ph) },
    { E: E2, d: turn(d, t12 - t1, ph + Math.PI) },
  ];
}
function hadron(E: number, o: V3, d: V3, rnd: () => number, acc: Acc, gen: number): number {
  if (E < 0.3) {
    acc.deps.push({ p: o, e: E * 0.6 });
    return Infinity;
  }
  const sInt = -LAMBDA_I * Math.log(1 - rnd());
  const L = mip(o, d, sInt, acc);
  if (L < sInt || gen > 2) return Infinity; // left the stack first
  const q = add(o, d, sInt);
  const avail = E * 0.85;
  acc.deps.push({ p: q, e: E * 0.1 * 0.5 });
  const n = Math.max(2, Math.round(1.5 + 1.3 * Math.log(1 + E) + rnd() * 1.5));
  const wts = Array.from({ length: n }, (_, i) => -Math.log(1 - rnd()) * (i === 0 ? 2.2 : 1));
  const sw = wts.reduce((a, b) => a + b, 0);
  for (let i = 0; i < n; i++) {
    const Ei = (avail * 0.9 * wts[i]) / sw;
    const pt = 0.35 * Math.sqrt(-2 * Math.log(1 - rnd()) / 2);
    const di = turn(d, Math.min(1.1, Math.atan2(pt, Ei)), 2 * Math.PI * rnd());
    if (rnd() < 1 / 3) for (const ph of pi0Decay(Math.max(Ei, M_PI0 * 1.01), di, rnd)) photon(ph.E, q, ph.d, rnd, acc);
    else hadron(Ei, q, di, rnd, acc, gen + 1);
  }
  return q[1] - R0;
}

/** One event. `xEntry`, `zEntry`: where the incoming direction meets the inner face (m). */
export function makeEvent(kind: Kind, p: number, xEntry: number, zEntry: number, rnd: () => number, keepSegs = true): BicEvent {
  const entry: V3 = [xEntry, R0, zEntry];
  const dir = norm(entry);
  const acc: Acc = { segs: [], deps: [], rnd };
  let interacted = Infinity;
  const photons: { E: number; entry: V3 }[] = [];
  if (kind === 'e') electron(p, entry, dir, rnd, acc);
  else if (kind === 'pi') interacted = hadron(Math.sqrt(p * p + 0.0195), entry, dir, rnd, acc, 1);
  else
    for (const ph of pi0Decay(Math.sqrt(p * p + M_PI0 * M_PI0), dir, rnd)) {
      photons.push({ E: ph.E, entry: add([0, 0, 0], ph.d, toFace([0, 0, 0], ph.d)) });
      photon(ph.E, [0, 0, 0], ph.d, rnd, acc);
    }
  // fibre cells
  const cells = new Float32Array(NL * NCELL);
  const layerE = new Float32Array(NL);
  let Ec = 0;
  let sx = 0;
  for (const q of acc.deps) {
    const dd = q.p[1] - R0;
    if (dd < 0 || dd >= DEPTH) continue;
    const k = Math.floor(dd / TPB);
    Ec += q.e;
    sx += q.e * q.p[0];
    layerE[k] += q.e * K_CAL;
    const hw = halfW(drawY((k + 0.5) * TPB));
    const c = Math.floor(((q.p[2] + hw) / (2 * hw)) * NCELL);
    if (c >= 0 && c < NCELL) cells[k * NCELL + c] += q.e * K_CAL;
  }
  const sig = Math.hypot(0.05 / Math.sqrt(Math.max(0.05, Ec)), 0.01);
  const E = Math.max(0, Ec * K_CAL * (1 + sig * gaussian(rnd)));
  // silicon hits
  const map = new Map<string, Hit>();
  for (const s of acc.segs) {
    if (s.gamma) continue;
    for (let j = 0; j < PLANES.length; j++) {
      const D = R0 + PLANES[j] * TPB;
      const ya = s.a[1] - D;
      const yb = s.b[1] - D;
      if (ya * yb > 0 || ya === yb) continue;
      const t = ya / (ya - yb);
      const x = s.a[0] + (s.b[0] - s.a[0]) * t;
      const z = s.a[2] + (s.b[2] - s.a[2]) * t;
      const ix = Math.floor(x / PIX);
      const iz = Math.floor(z / PIX);
      const key = `${j},${ix},${iz}`;
      const h = map.get(key);
      const ch = 1 + 0.35 * Math.abs(gaussian(rnd)) + (rnd() < 0.08 ? 2 * rnd() : 0);
      if (h) {
        h.n++;
        h.tot += ch;
      } else map.set(key, { plane: j, x: (ix + 0.5) * PIX, z: (iz + 0.5) * PIX, n: 1, tot: ch });
    }
  }
  const hits = [...map.values()];
  let nCore = 0;
  for (const h of hits) {
    const D = R0 + PLANES[h.plane] * TPB;
    const tx = (dir[0] / dir[1]) * D;
    const tz = (dir[2] / dir[1]) * D;
    if (Math.hypot(h.x - tx, h.z - tz) < 0.01) nCore++;
  }
  const segs = keepSegs ? acc.segs.filter((s) => Math.max(s.a[1], s.b[1]) >= R0 - 0.02).sort((u, v) => Math.min(u.a[1], u.b[1]) - Math.min(v.a[1], v.b[1])) : [];
  return { kind, p, dir, entry, segs, cells, layerE, E, hits, nCore, xc: Ec > 0 ? sx / Ec : xEntry, interacted, photons };
}
