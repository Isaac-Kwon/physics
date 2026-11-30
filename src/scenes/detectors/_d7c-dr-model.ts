/**
 * Event model for det.walkthrough-dual-readout (private helper, not a scene). No three.js, no DOM.
 *
 * Numbers (CALO.* in src/data/detectors-calo.ts, rounded design values):
 *   h/e_S = 0.77, h/e_C = 0.21 (DREAM, copper) -> chi = (1 - h/e_S) / (1 - h/e_C) = 0.29;
 *   33 Cherenkov photoelectrons per GeV (RD52 clear fibres); <f_em> = 1 - (E/E0)^(k-1), E0 = 0.7 GeV, k = 0.82 (copper);
 *   DREAM: X0 = 20.1 mm, lambda_int = 200 mm, rods 2 m long, towers 80 mm apex to apex, 19 towers.
 *
 * Per event (sampleEvent):
 *   f_em : pions: mean from the formula above, spread sigma_f = 0.15 (E/10 GeV)^-0.1 (0.15 at 10 GeV, 0.11 at 200 GeV) with a
 *          small skew towards high f_em (g + 0.2 (g^2 - 1)), clipped to [0.03, 0.98]; electrons: f_em = 1.
 *   S    = E [f + 0.77 (1 - f)] x containment x (1 + 0.06/sqrt(E) g)   (scintillation sampling: assumed 6 %/sqrt(E))
 *   C    = Poisson(33 x E [f + 0.21 (1 - f)] x containment) / 33        (photostatistics)
 *   containment = (1 - l) / (1 - 0.01): lateral leakage l = 3 % +- 1.2 % for pions, 1 % +- 0.3 % for electrons, calibrated with
 *          electrons, so the corrected pion peak sits about 2 % below the beam energy (the energy that leaks out of the sides).
 *   E    = (S - chi C) / (1 - chi).
 *
 * The 3D shower (buildShower) is a toy cascade drawn for the same event: hadron interactions every lambda_int (exponential),
 * 2-5 secondaries each, a share of them neutral pions (pi0 -> two photons -> compact EM sub-showers with a Gamma longitudinal
 * profile in X0 and an exponential lateral spread of ~R_M), charged hadrons that interact again or stop, and at every vertex a
 * broken-up nucleus: 1-3 neutrons (long, no signal here) and 1-3 short proton stubs. 24 candidate cascades are drawn and the one
 * whose own EM fraction is closest to the event's f_em is kept; its pi0 energies are then rescaled to exactly f_em E, so a
 * high-f_em event shows more EM volume. Deposits are binned into drawn fibre cells and normalised so that the summed fibre light
 * equals the event's S and C: EM deposits count fully in both, charged-hadron deposits in S and weakly in C, protons in S only.
 * Coordinates: cm, x = depth from the front face (0..200), y up, z across.
 */
import { CALO } from '../../data/detectors-calo';
import { gaussian, clamp, mulberry32 } from '../shared/canvas2d';

export const HS = CALO.H_OVER_E_S.value as number;
export const HC = CALO.H_OVER_E_C.value as number;
export const CHI = (1 - HS) / (1 - HC);
export const CPE = CALO.RD52_CPE_PER_GEV.value as number;
const E0F = CALO.FEM_E0_GEV.value as number;
const KF = CALO.FEM_K.value as number;
export const LAM = (CALO.DREAM_LAMBDA_MM.value as number) / 10; // cm
export const X0 = (CALO.DREAM_X0_MM.value as number) / 10; // cm
export const LEN = (CALO.DREAM_LENGTH_M.value as number) * 100; // cm
/** Circumradius of one hexagonal tower (cm). */
export const RHEX = (CALO.DREAM_TOWER_APEX_MM.value as number) / 20;
const EC = 0.02; // GeV, critical energy of copper (rounded)
const LEAK_E = 0.01;

export type Kind = 'pi' | 'e';
export type P3 = [number, number, number];

export const fEmMean = (E: number) => 1 - Math.pow(E / E0F, KF - 1);
export const fEmSigma = (E: number) => 0.15 * Math.pow(E / 10, -0.1);

export interface Ev {
  kind: Kind;
  E: number;
  f: number;
  S: number;
  C: number;
  Erec: number;
}

function poisson(mu: number, rnd: () => number) {
  if (mu > 40) return Math.max(0, Math.round(mu + Math.sqrt(mu) * gaussian(rnd)));
  const L = Math.exp(-mu);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rnd();
  } while (p > L);
  return k - 1;
}

export function sampleEvent(kind: Kind, E: number, rnd: () => number): Ev {
  let f = 1;
  let leak: number;
  if (kind === 'pi') {
    const g = gaussian(rnd);
    f = clamp(fEmMean(E) + fEmSigma(E) * (g + 0.2 * (g * g - 1)), 0.03, 0.98);
    leak = clamp(0.03 + 0.012 * gaussian(rnd), 0, 0.12);
  } else leak = clamp(LEAK_E + 0.003 * gaussian(rnd), 0, 0.05);
  const cont = (1 - leak) / (1 - LEAK_E);
  const S = E * (f + HS * (1 - f)) * cont * (1 + (0.06 / Math.sqrt(E)) * gaussian(rnd));
  const C = poisson(CPE * E * (f + HC * (1 - f)) * cont, rnd) / CPE;
  return { kind, E, f, S, C, Erec: (S - CHI * C) / (1 - CHI) };
}

/** Index of the hexagonal tower (0..18) containing transverse point (y, z), or -1 (pointy-top hexes in the z-y plane). */
export const HEX_CENTRES: [number, number][] = (() => {
  const out: [number, number][] = [];
  for (let q = -2; q <= 2; q++)
    for (let r = -2; r <= 2; r++) if (Math.abs(q + r) <= 2) out.push([RHEX * 1.5 * r, RHEX * Math.sqrt(3) * (q + r / 2)]); // [y, z]
  return out;
})();
export function towerOf(y: number, z: number) {
  let best = -1;
  let bd = 1e9;
  HEX_CENTRES.forEach(([cy, cz], i) => {
    const d = (y - cy) ** 2 + (z - cz) ** 2;
    if (d < bd) {
      bd = d;
      best = i;
    }
  });
  return bd <= RHEX * RHEX ? best : -1;
}

// ---------------------------------------------------------------------------------------------------------------

/** Line pieces of one kind, sorted by start time t (cm of path from the entry point): 6 floats per piece. */
export interface Pieces {
  pos: Float32Array;
  t: Float32Array;
}
export interface Bin {
  x: number;
  y: number;
  z: number;
  v: number;
  t: number;
}
export interface Shower {
  em: Pieces;
  had: Pieces;
  frag: Pieces;
  neut: Pieces;
  /** Nuclear break-up vertices (x, y, z) and their times. */
  nuc: Pieces;
  /** Fibre cells with light: scintillating and clear families, sorted by t. Values in GeV-equivalent. */
  binS: Bin[];
  binC: Bin[];
  towerS: number[];
  towerC: number[];
  tMax: number;
  marks: { vtx: P3; em: P3 | null; nuc: P3 | null; neut: P3 | null };
}

/** Drawn fibre lattice: one line per A cm across; scintillating rows at even y index, clear rows at odd (the alternating S / C rows of the capillary design, one fibre per hole). Bins DX cm deep. */
export const A = 1.0;
export const DX = 2.5;
export const RMOD = RHEX * Math.sqrt(3) * 2 + RHEX * 0.9;

type Dep = { p: P3; s: number; c: number; t: number; em: boolean };
type Seg = { a: P3; b: P3; t: number };

const add = (p: P3, d: P3, s: number): P3 => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
function perp(d: P3): [P3, P3] {
  const a: P3 = Math.abs(d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
  let u: P3 = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]];
  const n = Math.hypot(...u);
  u = [u[0] / n, u[1] / n, u[2] / n];
  const v: P3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
  return [u, v];
}
function turn(d: P3, th: number, rnd: () => number): P3 {
  const [u, v] = perp(d);
  const ph = 2 * Math.PI * rnd();
  const c = Math.cos(th);
  const s = Math.sin(th);
  return [0, 1, 2].map((k) => d[k] * c + s * (u[k] * Math.cos(ph) + v[k] * Math.sin(ph))) as P3;
}
const iso = (rnd: () => number): P3 => {
  const cz = 2 * rnd() - 1;
  const ph = 2 * Math.PI * rnd();
  const s = Math.sqrt(1 - cz * cz);
  return [cz, s * Math.cos(ph), s * Math.sin(ph)];
};
function gammaS(a: number, rnd: () => number) {
  const d = a - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (let i = 0; i < 50; i++) {
    let x: number;
    let v: number;
    do {
      x = gaussian(rnd);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rnd();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
  return a;
}
const inside = (p: P3) => p[0] >= 0 && p[0] <= LEN && Math.hypot(p[1], p[2]) <= RMOD;
/** Distance along d from p to the module boundary (cylinder approximation of the hex cluster, or the back face). */
function toWall(p: P3, d: P3) {
  let t = 1e9;
  if (d[0] > 1e-6) t = (LEN - p[0]) / d[0];
  if (d[0] < -1e-6) t = Math.min(t, -p[0] / d[0]);
  const a = d[1] * d[1] + d[2] * d[2];
  if (a > 1e-9) {
    const b = 2 * (p[1] * d[1] + p[2] * d[2]);
    const c = p[1] * p[1] + p[2] * p[2] - RMOD * RMOD;
    t = Math.min(t, (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a));
  }
  return Math.max(0, t);
}

interface Tree {
  pi0: { p: P3; d: P3; E: number; t: number }[];
  had: { a: P3; b: P3; t: number; rel: boolean; stop: boolean }[];
  nucV: { p: P3; t: number }[];
  neut: Seg[];
  frag: Seg[];
  vtx: P3;
  emE: number;
}

function cascade(E: number, pPi0: number, rnd: () => number, entry: P3): Tree {
  const tr: Tree = { pi0: [], had: [], nucV: [], neut: [], frag: [], vtx: entry, emE: 0 };
  const s0 = Math.min(LEN * 0.6, -LAM * Math.log(1 - rnd()));
  const v0 = add(entry, [1, 0, 0], s0);
  tr.vtx = v0;
  tr.had.push({ a: entry, b: v0, t: 0, rel: true, stop: false });
  const stack: { E: number; p: P3; d: P3; t: number }[] = [{ E, p: v0, d: [1, 0, 0], t: s0 }];
  let nV = 0;
  while (stack.length && nV < 46) {
    const q = stack.pop()!;
    nV++;
    tr.nucV.push({ p: q.p, t: q.t });
    // nuclear break-up: neutrons and short proton stubs (their energy is the non-EM share, fixed later)
    const nn = 1 + Math.floor(rnd() * 3);
    for (let i = 0; i < nn; i++) {
      const d = iso(rnd);
      const L = Math.min(4 + 16 * -Math.log(1 - rnd()), toWall(q.p, d));
      tr.neut.push({ a: q.p, b: add(q.p, d, L), t: q.t });
    }
    const np = 1 + Math.floor(rnd() * 2.6);
    for (let i = 0; i < np; i++) {
      const d = iso(rnd);
      tr.frag.push({ a: q.p, b: add(q.p, d, 0.4 + 2.2 * rnd()), t: q.t });
    }
    const rest = q.E * (0.62 + 0.2 * rnd());
    const n = Math.min(5, 2 + Math.floor(0.9 * Math.log(1 + q.E)) + Math.floor(rnd() * 2));
    const w = Array.from({ length: n }, (_, i) => Math.pow(rnd(), 1.4) * (i === 0 ? 2.2 : 1) + 0.02);
    const sw = w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < n; i++) {
      const Ei = (rest * w[i]) / sw;
      const th = clamp((0.32 / Math.sqrt(Ei + 0.2)) * Math.abs(gaussian(rnd)), 0, 1.3);
      const d = turn(q.d, th, rnd);
      if (rnd() < pPi0) {
        tr.pi0.push({ p: q.p, d, E: Ei, t: q.t });
        tr.emE += Ei;
      } else if (Ei > 1.0) {
        const s = Math.max(1.5, -LAM * Math.log(1 - rnd()));
        const wall = toWall(q.p, d);
        const b = add(q.p, d, Math.min(s, wall));
        tr.had.push({ a: q.p, b, t: q.t, rel: true, stop: false });
        if (s < wall) stack.push({ E: Ei, p: b, d, t: q.t + s });
      } else {
        const L = Math.min(clamp(28 * Ei, 0.6, 22), toWall(q.p, d));
        tr.had.push({ a: q.p, b: add(q.p, d, L), t: q.t, rel: Ei > 0.4, stop: true });
      }
    }
  }
  return tr;
}

/** EM shower of one photon (or the primary electron) as short charged-track ticks; returns deposits too. */
function emShower(E: number, p: P3, d: P3, t: number, photon: boolean, n: number, rnd: () => number, segs: Seg[], deps: Dep[]) {
  const conv = photon ? -(9 / 7) * X0 * Math.log(1 - rnd()) : 0;
  const o = add(p, d, conv);
  const tmax = Math.max(0.2, Math.log(E / EC) + (photon ? 0.5 : -0.5));
  const a = 0.5 * tmax + 1;
  const [u, v] = perp(d);
  const e = E / n;
  for (let i = 0; i < n; i++) {
    const depth = 2 * gammaS(a, rnd) * X0;
    const r = (rnd() < 0.85 ? 0.45 : 1.5) * -Math.log(1 - rnd());
    const ph = 2 * Math.PI * rnd();
    const q = add(add(add(o, d, depth), u, r * Math.cos(ph)), v, r * Math.sin(ph));
    if (!inside(q)) continue;
    const dd = turn(d, 0.25 + 0.9 * rnd(), rnd);
    const b = add(q, dd, 0.35 + 0.8 * rnd());
    const tt = t + conv + depth;
    segs.push({ a: q, b, t: tt });
    deps.push({ p: q, s: e, c: e, t: tt, em: true });
  }
}

function pack(list: Seg[]): Pieces {
  list.sort((x, y) => x.t - y.t);
  const pos = new Float32Array(list.length * 6);
  const t = new Float32Array(list.length);
  list.forEach((s, i) => {
    pos.set([...s.a, ...s.b], i * 6);
    t[i] = s.t;
  });
  return { pos, t };
}

/** Split a straight track into ~2 cm pieces (for growth) and leave mip-like deposits along it. */
function track(a: P3, b: P3, t: number, wS: number, wC: number, out: Seg[], deps: Dep[]) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const n = Math.max(1, Math.ceil(L / 2));
  for (let i = 0; i < n; i++) {
    const p: P3 = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * i) / n) as P3;
    const q: P3 = [0, 1, 2].map((k) => a[k] + ((b[k] - a[k]) * (i + 1)) / n) as P3;
    out.push({ a: p, b: q, t: t + (L * i) / n });
    const m: P3 = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
    if (inside(m)) deps.push({ p: m, s: (wS * L) / n, c: (wC * L) / n, t: t + (L * (i + 0.5)) / n, em: false });
  }
}

export function buildShower(ev: Ev, rnd: () => number, budget: number): Shower {
  const E = ev.E;
  const entry: P3 = [0, 0.6 * (rnd() - 0.5), 0.6 * (rnd() - 0.5)];
  const em: Seg[] = [];
  const had: Seg[] = [];
  const frag: Seg[] = [];
  const deps: Dep[] = [];
  let tree: Tree | null = null;
  let marks: Shower['marks'] = { vtx: entry, em: null, nuc: null, neut: null };
  if (ev.kind === 'e') {
    emShower(E, entry, [1, 0, 0], 0, false, Math.round(Math.min(budget, 26 * E)), rnd, em, deps);
  } else {
    // pick the cascade whose own EM fraction is closest to this event's f_em
    let best = Infinity;
    for (let c = 0; c < 24; c++) {
      const sub = mulberry32(Math.floor(rnd() * 4294967296));
      const tr = cascade(E, 0.12 + 0.5 * (c / 23), sub, entry);
      const d = Math.abs(tr.emE / E - ev.f);
      if (d < best && tr.pi0.length) {
        best = d;
        tree = tr;
      }
    }
    const tr = tree!;
    const scale = (ev.f * E) / Math.max(1e-6, tr.emE);
    const emTot = ev.f * E;
    const ppg = Math.min(26, budget / Math.max(1, emTot));
    let big = 0;
    for (const z of tr.pi0) {
      const Epi = z.E * scale;
      const zz = 0.1 + 0.8 * rnd();
      for (const Eg of [Epi * zz, Epi * (1 - zz)]) {
        const dg = turn(z.d, 0.02 + 0.04 * rnd(), rnd);
        emShower(Eg, z.p, dg, z.t, true, Math.max(2, Math.round(ppg * Eg)), rnd, em, deps);
      }
      if (Epi > big) {
        big = Epi;
        marks.em = add(z.p, z.d, 3 * X0);
      }
    }
    for (const h of tr.had) track(h.a, h.b, h.t, h.stop ? 0.03 : 0.01, h.rel ? 0.004 : 0, had, deps);
    for (const f of tr.frag) {
      frag.push(f);
      if (inside(f.a)) deps.push({ p: f.a, s: 0.04 * Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1], f.b[2] - f.a[2]), c: 0, t: f.t, em: false });
    }
    marks = { vtx: tr.vtx, em: marks.em, nuc: tr.nucV[Math.min(2, tr.nucV.length - 1)]?.p ?? null, neut: null };
    // the longest neutron that leaves near the start: a label anchor
    let ln = 0;
    for (const n of tr.neut) {
      const L = Math.hypot(n.b[0] - n.a[0], n.b[1] - n.a[1], n.b[2] - n.a[2]);
      if (L > ln && n.b[0] < 120) {
        ln = L;
        marks.neut = n.b;
      }
    }
  }
  // normalise the deposits to the event's S and C (EM share f E in both; non-EM 0.77 and 0.21 of (1 - f) E)
  const sums = { sE: 0, sN: 0, cE: 0, cN: 0 };
  for (const d of deps) {
    if (d.em) {
      sums.sE += d.s;
      sums.cE += d.c;
    } else {
      sums.sN += d.s;
      sums.cN += d.c;
    }
  }
  const f = ev.f;
  const Strue = E * (f + HS * (1 - f));
  const Ctrue = E * (f + HC * (1 - f));
  const kS = ev.S / Strue;
  const kC = ev.C / Ctrue;
  const aSE = sums.sE > 0 ? (kS * f * E) / sums.sE : 0;
  const aSN = sums.sN > 0 ? (kS * HS * (1 - f) * E) / sums.sN : 0;
  const aCE = sums.cE > 0 ? (kC * f * E) / sums.cE : 0;
  const aCN = sums.cN > 0 ? (kC * HC * (1 - f) * E) / sums.cN : 0;
  const mS = new Map<number, Bin>();
  const mC = new Map<number, Bin>();
  const towerS = new Array<number>(19).fill(0);
  const towerC = new Array<number>(19).fill(0);
  const put = (m: Map<number, Bin>, x: number, y: number, z: number, v: number, t: number) => {
    const ix = Math.floor(x / DX);
    const iy = Math.round(y / A);
    const iz = Math.round(z / A);
    const key = (ix * 128 + iy + 64) * 128 + iz + 64;
    const b = m.get(key);
    if (b) {
      b.v += v;
      b.t = Math.min(b.t, t);
    } else m.set(key, { x: (ix + 0.5) * DX, y: iy * A, z: iz * A, v, t });
  };
  for (const d of deps) {
    const s = d.s * (d.em ? aSE : aSN);
    const c = d.c * (d.em ? aCE : aCN);
    const [x, y, z] = d.p;
    const tw = towerOf(y, z);
    if (tw >= 0) {
      towerS[tw] += s;
      towerC[tw] += c;
    }
    // nearest scintillating row (even) and clear row (odd)
    const yS = 2 * A * Math.round(y / (2 * A));
    const yC = 2 * A * Math.round((y - A) / (2 * A)) + A;
    if (s > 0) put(mS, x, yS, z, s, d.t);
    if (c > 0) put(mC, x, yC, z, c, d.t);
  }
  const sortB = (m: Map<number, Bin>) => [...m.values()].sort((a, b) => a.t - b.t);
  const all = [...em, ...had];
  const tMax = all.reduce((a, s) => Math.max(a, s.t), 1);
  return {
    em: pack(em),
    had: pack(had),
    frag: pack(frag),
    neut: pack(tree?.neut ?? []),
    nuc: pack((tree?.nucV ?? []).map((v) => ({ a: v.p, b: v.p, t: v.t }))),
    binS: sortB(mS),
    binC: sortB(mC),
    towerS,
    towerC,
    tMax,
    marks,
  };
}
