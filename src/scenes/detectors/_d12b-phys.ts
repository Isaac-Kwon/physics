/**
 * Event generator and detector response for det.belle2 (private helper, not a scene). Units: metres, GeV, GeV/c, ps (B
 * decay times), ns (TOP photon times). Frame as in _d12b-geo.ts: +z forward (electron beam, boost), y up, origin at the IP.
 *
 * Physics (simplified, stated):
 *  - e+e- -> Y(4S) -> B Bbar at rest... in the CM frame each B has p* = 0.33 GeV/c (from the masses), angular distribution
 *    sin^2(theta*) (P wave). The CM moves along +z with beta-gamma = (E- - E+) / (2 sqrt(E- E+)) (head-on; the 83 mrad
 *    crossing angle, which tilts the boost by about 41 mrad, and the beam spot are ignored: both B are made at the origin).
 *  - Decay times: two independent exponentials (their difference has the right exp(-|dt|/tau) shape). For B0 -> J/psi K_S the
 *    tag flavour q is drawn from P(q | dt) = (1 + q S sin(dm dt)) / 2 with S = sin 2phi1 (time-dependent CP violation,
 *    C = 0). Other channels: q at random.
 *  - Decays are chains of isotropic two-body decays in the parent's rest frame (no spin correlations, no widths).
 *    tau -> mu nu nubar as a two-body decay into mu + an invisible pair of random mass. Tag side: B -> D rho, D -> K pi (pi),
 *    or D -> K_L pi (pi) in 30 % of events (the real fraction is a few %: chosen so the K_L / muon detector has something to
 *    show). Flight of K_S, D, tau included; pi and K decays in flight ignored.
 *  - Charged tracks: helix in a uniform 1.5 T field inside the solenoid, straight outside; no energy loss or multiple
 *    scattering in the tracker. Muons cross the calorimeter and range out in the KLM after about (p - 0.6 GeV/c) / 0.06
 *    layers (4.7 cm iron per layer).
 *  - Calorimeter: e and gamma deposit their energy in a small cluster; muons about 0.17 GeV (a MIP through 30 cm of CsI);
 *    pions and kaons either a MIP or part of their energy in a hadronic cluster; K_L half of the time a cluster, then hits
 *    in the KLM.
 *  - TOP: Cherenkov cone in quartz (n = 1.47, group index 1.50: shape), photons kept if totally reflected, folded across the
 *    bar width, mirror at the forward end, read out at the backward end; about 20 detected photons for a fast track (shape).
 *  - ARICH: two 2 cm aerogel layers n = 1.045 / 1.055, straight photons to the detector plane (refraction at the aerogel
 *    surface ignored), about 12 detected photons (shape).
 *  - Resolutions for the readout (shape only): momentum 0.4 %, photon energy 2 %, vertex 26 um (signal) and 53 um (tag) along z
 *    (Physics Book, arXiv:1808.10567, §6.2.3).
 * Constants: masses, lifetimes, dm_d from the PDG Review of Particle Physics (2024); sin 2phi1 = 0.70 (HFLAV world average).
 * Shape only: none of these numbers is printed in the text.
 */
import { mulberry32, gaussian } from '../shared/canvas2d';
import type { V3 } from '../shared/orbit';
import { GEO } from './_d12b-geo';

export type Sp = 'pi' | 'K' | 'mu' | 'e' | 'gamma' | 'KL' | 'nu';
export type Channel = 'jpsiks' | 'kstgamma' | 'taunu';
export type Beams = 'sym' | 'kekb' | 'skekb';

export const M = { Y4S: 10.5794, B0: 5.27966, Bp: 5.27934, JPSI: 3.0969, K0: 0.497611, K: 0.493677, PI: 0.13957, PI0: 0.134977, MU: 0.105658, E: 0.000511, KST: 0.89555, D: 1.86966, D0: 1.86484, RHO: 0.77526, TAU: 1.77686 };
const MASS: Record<Sp, number> = { pi: M.PI, K: M.K, mu: M.MU, e: M.E, gamma: 0, KL: M.K0, nu: 0 };
export const TAU_B0_PS = 1.517;
const TAU_BP_PS = 1.638;
const DM_PS = 0.5069;
const S_CP = 0.7;
const C_M_PS = 2.99792458e-4; // c in m/ps
const CT = { KS: 0.026844, D: 311.8e-6, D0: 122.9e-6, TAU: 87.03e-6 };
const BFIELD = 1.5;
const KB = 0.299792458 * BFIELD; // GeV/c per metre of radius

export const BEAM_E: Record<Beams, [number, number]> = { sym: [M.Y4S / 2, M.Y4S / 2], kekb: [8, 3.5], skekb: [7, 4] };
export const boostOf = (b: Beams) => {
  const [e1, e2] = BEAM_E[b];
  return (e1 - e2) / (2 * Math.sqrt(e1 * e2));
};
export const massOf = (s: Sp) => MASS[s];

// ---------------- small vector helpers ----------------
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const nrm = (a: V3): V3 => scale(a, 1 / (len(a) || 1));
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export { add, sub, dot, len, scale, nrm, cross };

interface P4 {
  p: V3;
  E: number;
}
/** Boost a 4-vector by velocity b (|b| < 1). */
function boost(v: P4, b: V3): P4 {
  const b2 = dot(b, b);
  if (b2 < 1e-14) return { p: [...v.p] as V3, E: v.E };
  const g = 1 / Math.sqrt(1 - b2);
  const bp = dot(b, v.p);
  const k = ((g - 1) * bp) / b2 + g * v.E;
  return { p: add(v.p, b, k), E: g * (v.E + bp) };
}
const isoDir = (r: () => number): V3 => {
  const c = 2 * r() - 1;
  const s = Math.sqrt(1 - c * c);
  const f = 2 * Math.PI * r();
  return [s * Math.cos(f), s * Math.sin(f), c];
};
/** Two-body decay of a parent (mass m, lab 4-vector) into masses m1, m2, isotropic in the rest frame. */
function decay2(par: P4, m: number, m1: number, m2: number, r: () => number): [P4, P4] {
  const q = Math.sqrt(Math.max(0, (m * m - (m1 + m2) ** 2) * (m * m - (m1 - m2) ** 2))) / (2 * m);
  const d = isoDir(r);
  const b = scale(par.p, 1 / par.E);
  return [boost({ p: scale(d, q), E: Math.hypot(q, m1) }, b), boost({ p: scale(d, -q), E: Math.hypot(q, m2) }, b)];
}

// ---------------- event record ----------------
export interface Hit {
  p: V3;
  /** Path length along the particle's own trajectory (m), to time its appearance. */
  s: number;
}
export interface Particle {
  sp: Sp;
  q: number;
  /** Lab momentum at production (GeV/c) and energy. */
  p: V3;
  E: number;
  x0: V3;
  /** 0 = signal side, 1 = tag side. */
  side: 0 | 1;
  /** Path length of the parent chain before this particle starts (m, for animation; the B flight itself is not counted). */
  s0: number;
  label: string;
  pts: V3[];
  cum: number[];
  end: 'ecl' | 'klm' | 'curl' | 'out';
  vxd: (Hit & { l: number })[];
  cdc: (Hit & { l: number; cell: number; d: number })[];
  top: (Hit & { k: number; dir: V3 }) | null;
  arich: (Hit & { dir: V3 }) | null;
  ecl: (Hit & { cell: number }) | null;
  klm: Hit[];
}
export interface Flight {
  /** B, K_S, D, tau: a straight line from a to b. */
  a: V3;
  b: V3;
  label: string;
  side: 0 | 1;
  kind: 'B' | 'other';
}
export interface BelleEvent {
  channel: Channel;
  beams: Beams;
  bg: number;
  vSig: V3;
  vTag: V3;
  /** True decay-time difference t_sig - t_tag (ps) and z distance (m). */
  dt: number;
  dz: number;
  /** Tag flavour: +1 = tag B is a B0 (or B+), -1 = anti-B. */
  q: number;
  parts: Particle[];
  flights: Flight[];
  /** ECL energy per crystal. */
  ecl: Map<number, number>;
  /** Reconstruction (smeared). */
  reco: { mbc: number; dE: number; dtMeas: number | null; eMiss: number; nTracks: number; nPhotons: number; which: 'sig' | 'tag' };
}

const LBL: Record<string, string> = { pi1: 'π⁺', 'pi-1': 'π⁻', K1: 'K⁺', 'K-1': 'K⁻', mu1: 'μ⁺', 'mu-1': 'μ⁻', gamma0: 'γ', KL0: 'K⁰L', nu0: 'ν' };

export function generate(channel: Channel, beams: Beams, seed: number): BelleEvent {
  const r = mulberry32(9001 + seed * 7919 + (channel === 'jpsiks' ? 0 : channel === 'kstgamma' ? 1 : 2) * 131);
  const bg = boostOf(beams);
  const bz: V3 = [0, 0, bg / Math.sqrt(1 + bg * bg)];
  const charged = channel === 'taunu';
  const mB = charged ? M.Bp : M.B0;
  const tauB = charged ? TAU_BP_PS : TAU_B0_PS;
  // B pair in the CM frame, sin^2 theta*
  let c = 0;
  do c = 2 * r() - 1;
  while (r() > 1 - c * c);
  const s = Math.sqrt(1 - c * c);
  const f = 2 * Math.PI * r();
  const pst = Math.sqrt((M.Y4S / 2) ** 2 - mB * mB);
  const n: V3 = [s * Math.cos(f), s * Math.sin(f), c];
  const Bs = boost({ p: scale(n, pst), E: M.Y4S / 2 }, bz);
  const Bt = boost({ p: scale(n, -pst), E: M.Y4S / 2 }, bz);
  // decay times (in units of tau) and flavour tag
  const u1 = -Math.log(1 - r());
  const u2 = -Math.log(1 - r());
  const dt = (u1 - u2) * tauB;
  let q = r() < 0.5 ? 1 : -1;
  if (channel === 'jpsiks') q = r() < (1 + S_CP * Math.sin(DM_PS * dt)) / 2 ? 1 : -1;
  const ctB = tauB * C_M_PS;
  const vSig = scale(Bs.p, (ctB * u1) / mB);
  const vTag = scale(Bt.p, (ctB * u2) / mB);

  const parts: Particle[] = [];
  const flights: Flight[] = [
    { a: [0, 0, 0], b: vSig, label: 'sigB', side: 0, kind: 'B' },
    { a: [0, 0, 0], b: vTag, label: 'tagB', side: 1, kind: 'B' },
  ];
  const fs = (sp: Sp, qq: number, v: P4, x0: V3, side: 0 | 1, s0 = 0) => {
    parts.push({ sp, q: qq, p: v.p, E: v.E, x0, side, s0, label: LBL[sp + qq] ?? sp, pts: [], cum: [], end: 'out', vxd: [], cdc: [], top: null, arich: null, ecl: null, klm: [] });
  };
  const fly = (v: P4, m: number, ct: number, x0: V3, label: string, side: 0 | 1): V3 => {
    const x = add(x0, scale(v.p, (ct * -Math.log(1 - r())) / m));
    flights.push({ a: x0, b: x, label, side, kind: 'other' });
    return x;
  };
  const pi0 = (v: P4, x0: V3, side: 0 | 1) => {
    const [g1, g2] = decay2(v, M.PI0, 0, 0, r);
    fs('gamma', 0, g1, x0, side);
    fs('gamma', 0, g2, x0, side);
  };

  // signal side
  const sq = charged ? (r() < 0.5 ? 1 : -1) : 0; // charge of the signal B (taunu)
  if (channel === 'jpsiks') {
    const [jp, ks] = decay2(Bs, M.B0, M.JPSI, M.K0, r);
    const [m1, m2] = decay2(jp, M.JPSI, M.MU, M.MU, r);
    fs('mu', 1, m1, vSig, 0);
    fs('mu', -1, m2, vSig, 0);
    const xk = fly(ks, M.K0, CT.KS, vSig, 'KS', 0);
    const [p1, p2] = decay2(ks, M.K0, M.PI, M.PI, r);
    const sk = len(sub(xk, vSig));
    fs('pi', 1, p1, xk, 0, sk);
    fs('pi', -1, p2, xk, 0, sk);
  } else if (channel === 'kstgamma') {
    const [kst, g] = decay2(Bs, M.B0, M.KST, 0, r);
    fs('gamma', 0, g, vSig, 0);
    const [k, p] = decay2(kst, M.KST, M.K, M.PI, r);
    // B0 -> K*0 (K+ pi-) gamma or Bbar0 -> K*0bar (K- pi+) gamma; flavour opposite to the tag
    fs('K', -q, k, vSig, 0);
    fs('pi', q, p, vSig, 0);
  } else {
    const [tau, nu] = decay2(Bs, M.Bp, M.TAU, 0, r);
    fs('nu', 0, nu, vSig, 0);
    const xt = fly(tau, M.TAU, CT.TAU, vSig, 'tau', 0);
    const mx = r() * (M.TAU - M.MU) * 0.95;
    const [mu, nn] = decay2(tau, M.TAU, M.MU, mx, r);
    fs('mu', sq, mu, xt, 0, len(sub(xt, vSig)));
    fs('nu', 0, nn, xt, 0, len(sub(xt, vSig)));
  }

  // tag side: B -> D rho, rho -> pi pi0, D -> K pi (pi) or K_L pi (pi)
  const tq = charged ? -sq : q; // tag B charge-flavour
  const mD = charged ? M.D0 : M.D;
  const [D, rho] = decay2(Bt, mB, mD, M.RHO, r);
  // B0 (q = +1) -> D- rho+ ; B+ -> Dbar0 rho+
  const [pr, p0] = decay2(rho, M.RHO, M.PI, M.PI0, r);
  fs('pi', tq, pr, vTag, 1);
  pi0(p0, vTag, 1);
  const xd = fly(D, mD, charged ? CT.D0 : CT.D, vTag, 'D', 1);
  const sd = len(sub(xd, vTag));
  const kl = r() < 0.3;
  if (!charged) {
    // D- (tag B0) -> K+ pi- pi- (via K*0) or K_L pi-
    const dq = -tq;
    if (kl) {
      const [k, p] = decay2(D, M.D, M.K0, M.PI, r);
      fs('KL', 0, k, xd, 1, sd);
      fs('pi', dq, p, xd, 1, sd);
    } else {
      const [kst, p] = decay2(D, M.D, M.KST, M.PI, r);
      fs('pi', dq, p, xd, 1, sd);
      const [k, p2] = decay2(kst, M.KST, M.K, M.PI, r);
      fs('K', -dq, k, xd, 1, sd);
      fs('pi', dq, p2, xd, 1, sd);
    }
  } else {
    // Dbar0 (tag B+) -> K+ pi- or K_L pi+ pi- (as K_L + rho0)
    if (kl) {
      const [k, rr] = decay2(D, M.D0, M.K0, M.RHO, r);
      fs('KL', 0, k, xd, 1, sd);
      const [a, b] = decay2(rr, M.RHO, M.PI, M.PI, r);
      fs('pi', 1, a, xd, 1, sd);
      fs('pi', -1, b, xd, 1, sd);
    } else {
      const [k, p] = decay2(D, M.D0, M.K, M.PI, r);
      fs('K', tq, k, xd, 1, sd);
      fs('pi', -tq, p, xd, 1, sd);
    }
  }

  const ecl = new Map<number, number>();
  for (const pp of parts) propagate(pp, ecl, r);

  // ---------------- reconstruction (smeared) ----------------
  const bInv: V3 = [0, 0, -bz[2]];
  const eb = M.Y4S / 2;
  const sm = (pp: Particle): P4 => {
    if (pp.sp === 'gamma') {
      const k = 1 + 0.02 * gaussian(r);
      return { p: scale(pp.p, k), E: pp.E * k };
    }
    const k = 1 + 0.004 * gaussian(r);
    const p = scale(pp.p, k);
    return { p, E: Math.hypot(len(p), MASS[pp.sp]) };
  };
  const vis = (side: 0 | 1) => parts.filter((pp) => pp.side === side && pp.sp !== 'nu' && pp.sp !== 'KL');
  const sum = (ps: Particle[]) => ps.map(sm).reduce((a, v) => ({ p: add(a.p, v.p), E: a.E + v.E }), { p: [0, 0, 0] as V3, E: 0 });
  const which = channel === 'taunu' ? 'tag' : 'sig';
  const bcm = boost(sum(vis(which === 'sig' ? 0 : 1)), bInv);
  const mbc = Math.sqrt(Math.max(0, eb * eb - dot(bcm.p, bcm.p)));
  const dE = bcm.E - eb;
  const allVis = boost(sum(parts.filter((pp) => pp.sp !== 'nu' && pp.sp !== 'KL')), bInv);
  const eMiss = M.Y4S - allVis.E;
  const dzTrue = vSig[2] - vTag[2];
  const dzMeas = dzTrue + Math.hypot(26e-6, 53e-6) * gaussian(r);
  const dtMeas = bg > 0.01 ? dzMeas / (bg * C_M_PS) : null;
  return {
    channel,
    beams,
    bg,
    vSig,
    vTag,
    dt,
    dz: dzTrue,
    q,
    parts,
    flights,
    ecl,
    reco: { mbc, dE, dtMeas, eMiss, nTracks: parts.filter((pp) => pp.q !== 0).length, nPhotons: parts.filter((pp) => pp.sp === 'gamma').length, which },
  };
}

// ---------------- propagation through the detector ----------------
const oct = (x: number, y: number) => {
  let m = 0;
  for (let k = 0; k < 8; k++) m = Math.max(m, x * Math.cos((k * Math.PI) / 4) + y * Math.sin((k * Math.PI) / 4));
  return m;
};
const TAU2 = Math.PI * 2;
const nphi = (p: number) => ((p % TAU2) + TAU2) % TAU2;

function depositCluster(ecl: Map<number, number>, cell: number, e: number, nb: number, r: () => number, nbr: (i: number) => number[]) {
  const core = nb > 0 ? 0.72 : 1;
  ecl.set(cell, (ecl.get(cell) ?? 0) + e * core);
  if (nb <= 0) return;
  const ns = nbr(cell);
  const w = ns.map(() => 0.2 + r());
  const tot = w.reduce((a, b) => a + b, 0);
  ns.slice(0, nb).forEach((c, i) => ecl.set(c, (ecl.get(c) ?? 0) + (e * (1 - core) * w[i]) / tot));
}

/** Filled in by the scene with the geometry's lookups (eclCell / eclNeighbours), so this file needs no three.js. */
export const LOOKUP: { eclCell: (th: number, ph: number) => number; eclNeighbours: (i: number) => number[] } = {
  eclCell: () => -1,
  eclNeighbours: () => [],
};

function propagate(pp: Particle, ecl: Map<number, number>, r: () => number) {
  const G = GEO;
  const pT = Math.hypot(pp.p[0], pp.p[1]);
  const pm = len(pp.p);
  const R = pp.q !== 0 && pT > 1e-6 ? pT / KB : Infinity; // m
  const h = -Math.sign(pp.q); // + charge turns clockwise seen from +z
  const tz = pp.p[2] / Math.max(1e-9, pT); // dz per unit transverse path
  let phi = Math.atan2(pp.p[1], pp.p[0]);
  let x = pp.x0[0];
  let y = pp.x0[1];
  let z = pp.x0[2];
  const pts: V3[] = [[x, y, z]];
  const cum = [0];
  let sTot = 0;
  let sT = 0; // transverse path
  let rho = Math.hypot(x, y);
  const vxdR = [...G.pxd.map((L) => L.r), ...G.svd.map((L) => L.r)];
  const vxdZ = [...G.pxd, ...G.svd];
  const cdcR = G.cdc.layers.map((L) => L.r);
  let inField = true;
  let eclDone = false;
  let klmLayers = 0;
  let klmMax = pp.sp === 'mu' ? Math.max(0, Math.min(15, Math.floor((pm - 0.6) / 0.06))) : 0;
  if (pp.sp === 'KL') klmMax = 0;
  const zB0 = G.ecl.barrel.rIn / Math.tan(G.ecl.barrel.th1);
  const zB1 = G.ecl.barrel.rIn / Math.tan(G.ecl.barrel.th0);
  const ds0 = 0.004;
  const straight = pp.q === 0;
  const dirT: () => V3 = () => {
    const k = 1 / Math.hypot(1, tz);
    return [Math.cos(phi) * k, Math.sin(phi) * k, tz * k];
  };
  const pathPerT = Math.hypot(1, tz); // 3D path per unit transverse path
  let klmO = oct(x, y);
  const kz = (z0: number) => z0;
  for (let it = 0; it < 6000; it++) {
    const ds = sTot < 0.012 ? 0.002 : ds0;
    const dT = ds / pathPerT;
    const x1 = x;
    const y1 = y;
    const z1 = z;
    const rho1 = rho;
    if (!straight && inField && Number.isFinite(R)) {
      const phi2 = phi + (h * dT) / R;
      x += h * R * (Math.sin(phi2) - Math.sin(phi));
      y -= h * R * (Math.cos(phi2) - Math.cos(phi));
      phi = phi2;
    } else {
      x += Math.cos(phi) * dT;
      y += Math.sin(phi) * dT;
    }
    z += tz * dT;
    sT += dT;
    sTot += ds;
    rho = Math.hypot(x, y);
    const P: V3 = [x, y, z];
    // crossings: interpolate between (x1, y1, z1) and P
    const cross = (r0: number) => (rho1 - r0) * (rho - r0) <= 0 && rho1 !== rho;
    const at = (r0: number): V3 => {
      const f = (r0 - rho1) / (rho - rho1);
      return [x1 + (x - x1) * f, y1 + (y - y1) * f, z1 + (z - z1) * f];
    };
    const sAt = (q: V3) => sTot - len(sub(P, q));
    if (pp.q !== 0 && !eclDone) {
      vxdR.forEach((r0, l) => {
        if (rho > rho1 && cross(r0) && !pp.vxd.some((v) => v.l === l)) {
          const q = at(r0);
          if (q[2] >= vxdZ[l].z0 && q[2] <= vxdZ[l].z1) pp.vxd.push({ p: q, s: sAt(q), l });
        }
      });
      if (Math.max(rho, rho1) > G.cdc.rIn && Math.min(rho, rho1) < G.cdc.rOut)
        cdcR.forEach((r0, l) => {
          if (!cross(r0)) return;
          const q = at(r0);
          if (q[2] < G.cdc.z0 || q[2] > G.cdc.z1) return;
          const L = G.cdc.layers[l];
          const dphi = TAU2 / L.n;
          const ph = Math.atan2(q[1], q[0]);
          const cell = Math.round(nphi(ph - L.phi0) / dphi) % L.n;
          const pw = L.phi0 + cell * dphi;
          let dd = nphi(ph - pw);
          if (dd > Math.PI) dd -= TAU2;
          pp.cdc.push({ p: q, s: sAt(q), l, cell, d: Math.abs(dd) * r0 });
        });
      if (!pp.top && rho > rho1 && cross(G.top.r)) {
        const q = at(G.top.r);
        if (q[2] > G.top.z0 && q[2] < G.top.z1) {
          const k = Math.round(nphi(Math.atan2(q[1], q[0])) / (TAU2 / G.top.n)) % G.top.n;
          const a = (k / G.top.n) * TAU2;
          const uu = -q[0] * Math.sin(a) + q[1] * Math.cos(a);
          if (Math.abs(uu) < G.top.w / 2) pp.top = { p: q, s: sAt(q), k, dir: dirT() };
        }
      }
      if (!pp.arich && (z1 - G.arich.zAero) * (z - G.arich.zAero) <= 0 && z > z1) {
        const f = (G.arich.zAero - z1) / (z - z1);
        const q: V3 = [x1 + (x - x1) * f, y1 + (y - y1) * f, G.arich.zAero];
        const rq = Math.hypot(q[0], q[1]);
        if (rq > G.arich.rIn && rq < G.arich.rOut) pp.arich = { p: q, s: sAt(q), dir: dirT() };
      }
    }
    // calorimeter entry
    if (!eclDone && pp.sp !== 'nu') {
      let hit: V3 | null = null;
      if (cross(G.ecl.barrel.rIn) && rho > rho1) {
        const q = at(G.ecl.barrel.rIn);
        if (q[2] > zB0 && q[2] < zB1) hit = q;
      }
      if (!hit && (z1 - G.ecl.fwd.z) * (z - G.ecl.fwd.z) <= 0 && z > z1) hit = P;
      if (!hit && (z1 - G.ecl.bwd.z) * (z - G.ecl.bwd.z) <= 0 && z < z1) hit = P;
      if (hit) {
        const th = Math.atan2(Math.hypot(hit[0], hit[1]), hit[2]);
        const cell = LOOKUP.eclCell(th, Math.atan2(hit[1], hit[0]));
        eclDone = true;
        if (cell >= 0) {
          pp.ecl = { p: hit, s: sAt(hit), cell };
          const nb = LOOKUP.eclNeighbours;
          if (pp.sp === 'gamma' || pp.sp === 'e') depositCluster(ecl, cell, pp.E, 5 + Math.floor(r() * 3), r, nb);
          else if (pp.sp === 'mu') depositCluster(ecl, cell, 0.17, 0, r, nb);
          else if (pp.sp === 'KL') {
            if (r() < 0.5) depositCluster(ecl, cell, pp.E * (0.2 + 0.3 * r()), 3 + Math.floor(r() * 3), r, nb);
          } else if (r() < 0.5) depositCluster(ecl, cell, 0.17, 0, r, nb);
          else depositCluster(ecl, cell, (pp.E - massOf(pp.sp)) * (0.3 + 0.4 * r()), 2 + Math.floor(r() * 3), r, nb);
        }
        if (pp.sp !== 'mu' && pp.sp !== 'KL') {
          pp.end = 'ecl';
          pts.push(P);
          cum.push(sTot);
          break;
        }
        if (pp.sp === 'KL') {
          // a hadronic shower in the iron: a few KLM hits around the line, starting in one of the first layers
          const d = nrm(pp.p);
          const l0 = Math.floor(r() * 3);
          const nl = 3 + Math.floor(r() * 5);
          const K = G.klm;
          const tB = (ap: number) => ap / Math.max(1e-6, oct(d[0], d[1]));
          for (let l = l0; l < l0 + nl; l++) {
            let t = tB(K.barrel.layers[Math.min(l, K.barrel.layers.length - 1)]);
            let zz = d[2] * t;
            if (zz > K.barrel.z1) t = K.fwd.layers[Math.min(l, K.fwd.layers.length - 1)] / d[2];
            else if (zz < K.barrel.z0) t = K.bwd.layers[Math.min(l, K.bwd.layers.length - 1)] / d[2];
            zz = d[2] * t;
            const sp = 0.06 + 0.04 * (l - l0);
            for (let j = 0; j < 2; j++) pp.klm.push({ p: [d[0] * t + sp * gaussian(r), d[1] * t + sp * gaussian(r), zz + sp * gaussian(r)], s: t });
          }
          pp.end = 'klm';
          pts.push(P);
          cum.push(sTot);
          break;
        }
      }
    }
    // muons in the KLM
    if (eclDone && pp.sp === 'mu') {
      if (rho > G.solenoid.r) inField = false;
      const o2 = oct(x, y);
      const K = G.klm;
      if (z > K.barrel.z0 && z < K.barrel.z1) {
        for (const ap of K.barrel.layers) if ((klmO - ap) * (o2 - ap) <= 0 && o2 > klmO && klmLayers < klmMax) (pp.klm.push({ p: P, s: sTot }), klmLayers++);
      } else {
        for (const zl of z > 0 ? K.fwd.layers : K.bwd.layers) {
          if ((kz(z1) - zl) * (z - zl) <= 0 && klmLayers < klmMax && rho > (z > 0 ? K.fwd.rIn : K.bwd.rIn)) (pp.klm.push({ p: P, s: sTot }), klmLayers++);
        }
      }
      klmO = o2;
      if (klmLayers >= klmMax && (o2 > K.barrel.layers[0] || z > K.fwd.layers[0] || z < K.bwd.layers[0])) {
        pp.end = 'klm';
        pts.push(P);
        cum.push(sTot);
        break;
      }
      if (o2 > K.barrel.layers[K.barrel.layers.length - 1] + 0.3 || Math.abs(z) > 5) {
        pp.end = 'out';
        pts.push(P);
        cum.push(sTot);
        break;
      }
    }
    // leaving through the beam holes, or neutrinos leaving
    const far = pp.sp === 'nu' ? 5 : 4.5;
    if (Math.abs(z) > far || rho > far) {
      pp.end = 'out';
      pts.push(P);
      cum.push(sTot);
      break;
    }
    // curlers: stop after about 1.3 turns
    if (Number.isFinite(R) && sT > 1.3 * TAU2 * R && !eclDone) {
      pp.end = 'curl';
      pts.push(P);
      cum.push(sTot);
      break;
    }
    if (sTot < 0.012 || it % 3 === 0 || Math.abs(rho - rho1) > 0.02) {
      pts.push(P);
      cum.push(sTot);
    }
  }
  pp.pts = pts;
  pp.cum = cum;
}

/** Point at path length s along a particle's polyline (clamped). */
export function pointAt(pp: Particle, s: number): V3 {
  const c = pp.cum;
  if (s <= 0) return pp.pts[0];
  if (s >= c[c.length - 1]) return pp.pts[pp.pts.length - 1];
  let lo = 0;
  let hi = c.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (c[m] <= s) lo = m;
    else hi = m;
  }
  const f = (s - c[lo]) / (c[hi] - c[lo] || 1);
  const a = pp.pts[lo];
  const b = pp.pts[hi];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

// ---------------- TOP: Cherenkov photons in one quartz bar ----------------
export const N_QUARTZ = 1.47;
const NG_QUARTZ = 1.5;
const C_M_NS = 0.299792458;
export interface TopPhoton {
  /** Emission point in bar coordinates (u across, v radial, w along z relative to the bar centre). */
  e: V3;
  d: V3;
  /** Path length to the read-out end (m), arrival time (ns) and channel coordinate across the bar (m, -w/2..w/2). */
  L: number;
  t: number;
  x: number;
  det: boolean;
}
export interface BarFrame {
  c: V3;
  u: V3;
  v: V3;
  w: V3;
}
const fold = (x: number, half: number) => {
  const p = 4 * half;
  let m = (((x + half) % p) + p) % p;
  if (m > 2 * half) m = p - m;
  return m - half;
};
/**
 * Photons of a track (mass m, momentum p, unit direction dir, entry point P, time of flight t0 ns) crossing TOP bar f.
 * nGen photons are generated on the cone; those totally reflected are kept; `det` marks about nDet of them as detected.
 */
export function topPhotons(f: BarFrame, P: V3, dir: V3, p: number, m: number, t0: number, nGen: number, nDet: number, r: () => number): TopPhoton[] {
  const T = GEO.top;
  const beta = p / Math.hypot(p, m);
  const cth = 1 / (N_QUARTZ * beta);
  if (cth >= 1) return [];
  const th = Math.acos(cth);
  // track direction and entry in bar coordinates
  const D: V3 = [dot(dir, f.u), dot(dir, f.v), dot(dir, f.w)];
  const rel = sub(P, f.c);
  const E0: V3 = [dot(rel, f.u), -T.t / 2, dot(rel, f.w)];
  const tc = Math.sqrt(1 - 1 / (N_QUARTZ * N_QUARTZ)); // |cos| limit for total internal reflection
  const a = Math.abs(D[0]) < 0.9 ? nrm(cross(D, [1, 0, 0])) : nrm(cross(D, [0, 1, 0]));
  const b = cross(D, a);
  const wEnd = T.z0 - (T.z0 + T.z1) / 2; // read-out end (backward), bar coordinates
  const wMir = T.z1 - (T.z0 + T.z1) / 2;
  const out: TopPhoton[] = [];
  for (let i = 0; i < nGen; i++) {
    const ph = r() * TAU2;
    const d = nrm(add(add(scale(D, Math.cos(th)), a, Math.sin(th) * Math.cos(ph)), b, Math.sin(th) * Math.sin(ph)));
    if (Math.abs(d[0]) > tc || Math.abs(d[1]) > tc || Math.abs(d[2]) < 0.25) continue; // very steep photons: outside the read-out time window
    const sIn = (r() * T.t) / Math.max(0.2, Math.abs(D[1])); // emission depth along the track
    const e: V3 = add(E0, D, Math.min(sIn, T.t / Math.max(0.2, Math.abs(D[1]))));
    e[1] = Math.max(-T.t / 2, Math.min(T.t / 2, e[1]));
    const L = d[2] < 0 ? (e[2] - wEnd) / -d[2] : (wMir - e[2] + (wMir - wEnd)) / d[2];
    const x = fold(e[0] + d[0] * L, T.w / 2);
    out.push({ e, d, L, t: t0 + (L * NG_QUARTZ) / C_M_NS, x, det: false });
  }
  const pDet = Math.min(1, nDet / Math.max(1, out.length));
  out.forEach((o) => (o.det = r() < pDet));
  return out;
}
/** Bar coordinates of a TOP photon after path length s (folded at the faces, reflected at the mirror). */
export function topPhotonAt(o: TopPhoton, s: number): V3 {
  const T = GEO.top;
  const wMir = T.z1 - (T.z0 + T.z1) / 2;
  let w = o.e[2] + o.d[2] * s;
  if (w > wMir) w = 2 * wMir - w;
  return [fold(o.e[0] + o.d[0] * s, T.w / 2), fold(o.e[1] + o.d[1] * s, T.t / 2), w];
}
export const toLab = (f: BarFrame, q: V3): V3 => add(add(add(f.c, f.u, q[0]), f.v, q[1]), f.w, q[2]);

// ---------------- ARICH: two aerogel layers, rings on the photon-detector plane ----------------
export const ARICH_N: [number, number] = [1.045, 1.055];
export interface ArichPhoton {
  a: V3;
  b: V3;
  layer: 0 | 1;
}
/** nDet detected photons for a track (entry P at the first aerogel surface, unit direction dir). */
export function arichPhotons(P: V3, dir: V3, p: number, m: number, nDet: number, r: () => number): ArichPhoton[] {
  const A = GEO.arich;
  const beta = p / Math.hypot(p, m);
  const out: ArichPhoton[] = [];
  const a = nrm(cross(dir, Math.abs(dir[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const b = cross(dir, a);
  for (let i = 0; i < nDet * 4 && out.length < nDet; i++) {
    const layer = (r() < 0.5 ? 0 : 1) as 0 | 1;
    const n = ARICH_N[layer];
    const c = 1 / (n * beta);
    if (c >= 1) continue;
    const th = Math.acos(c) + 0.012 * gaussian(r);
    const z = A.zAero + A.tAero * (layer + r());
    const e = add(P, dir, (z - P[2]) / dir[2]);
    const ph = r() * TAU2;
    const d = nrm(add(add(scale(dir, Math.cos(th)), a, Math.sin(th) * Math.cos(ph)), b, Math.sin(th) * Math.sin(ph)));
    if (d[2] <= 0.05) continue;
    out.push({ a: e, b: add(e, d, (A.zDet - e[2]) / d[2]), layer });
  }
  return out;
}
/** Expected ring on the detector plane for mass m (emitted from the middle of the aerogel). */
export function arichRing(P: V3, dir: V3, p: number, m: number, nPts = 72): V3[] {
  const A = GEO.arich;
  const beta = p / Math.hypot(p, m);
  const nm = (ARICH_N[0] + ARICH_N[1]) / 2;
  const c = 1 / (nm * beta);
  if (c >= 1) return [];
  const th = Math.acos(c);
  const a = nrm(cross(dir, Math.abs(dir[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
  const b = cross(dir, a);
  const e = add(P, dir, (A.zAero + A.tAero - P[2]) / dir[2]);
  const out: V3[] = [];
  for (let k = 0; k < nPts; k++) {
    const ph = (k / nPts) * TAU2;
    const d = nrm(add(add(scale(dir, Math.cos(th)), a, Math.sin(th) * Math.cos(ph)), b, Math.sin(th) * Math.sin(ph)));
    out.push(add(e, d, (A.zDet - e[2]) / d[2]));
  }
  return out;
}

/** Probability density of dt for tag flavour q (J/psi K_S): exp(-|dt|/tau) (1 + q S sin(dm dt)) / (4 tau). */
export const dtPdf = (dt: number, q: number) => (Math.exp(-Math.abs(dt) / TAU_B0_PS) * (1 + q * S_CP * Math.sin(DM_PS * dt))) / (4 * TAU_B0_PS);
export const C_LIGHT_M_PS = C_M_PS;
