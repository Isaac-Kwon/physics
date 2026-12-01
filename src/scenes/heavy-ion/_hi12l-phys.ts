/**
 * Event generation and small physics models for hi.lamps (W12-lamps). No three.js at run time (G is plain numbers).
 *
 * SCHEMATIC, NOT A TRANSPORT CALCULATION (said in the HUD notes):
 *  - Emission: particles leave a source at rest in the nucleon–nucleon centre of mass, isotropically, with kinetic energies
 *    drawn from a thermal-like spectrum (Γ(3/2, T), T ≈ 35 MeV for light particles, exponential ≈ 45 MeV for pions), then
 *    boosted to the lab. Multiplicities are of the right order for a central Sn + Sn collision, thinned by ctx.quality.
 *  - Tracks: helices in a uniform solenoid field B_z (R = p_T / (0.3 Z B)), no energy loss, no multiple scattering.
 *  - Ionisation: points every 1 cm inside the TPC active volume; electrons drift along −z to the pad plane at G.tpc.z0
 *    (readout only at the upstream end) at G.tpc.vDrift; a pad's colour = arrival time → the third coordinate.
 *  - dE/dx: a Bethe–Bloch-shaped curve z²/β² (ln(k β²γ²) − β²), normalised to 1 at minimum ionisation, smeared by 6 %.
 *    Units are arbitrary (not printed).
 *  - Neutrons: same emission as protons; each 10 cm bar layer stops (interacts with) a neutron with probability 0.12;
 *    the time of flight is smeared by the prototype's time resolution.
 *  - Ratios ("soft" / "stiff"): an ILLUSTRATIVE model, not data and not a transport code. n/p of the emitted nucleons grows
 *    with the system's N/Z and is a little larger for a stiff symmetry energy (stronger push on neutrons out of the dense
 *    zone, Li, Ko & Ren, PRL 78 (1997) 1644). π⁻/π⁺ follows the Δ-isobar estimate (5N² + NZ)/(5Z² + NZ) (Stock, Phys. Rep.
 *    135 (1986) 259) with the dense zone's effective N/Z a little lower for a stiff symmetry energy (Li, PRL 88 (2002)
 *    192701: softer → larger π⁻/π⁺). Effect sizes are exaggerated so they can be seen.
 */
import { G, type V3 } from './_hi12l-geo';

export const C_M_NS = 0.299792458; // m per ns
const MN = 938.92; // average nucleon mass, MeV
const AMU = 931.494;

export type Sp = 'p' | 'd' | 't' | 'he3' | 'a' | 'pip' | 'pim';
export const SPECIES: Record<Sp, { m: number; z: number }> = {
  p: { m: 938.272, z: 1 },
  d: { m: 1875.61, z: 1 },
  t: { m: 2808.92, z: 1 },
  he3: { m: 2808.39, z: 2 },
  a: { m: 3727.38, z: 2 },
  pip: { m: 139.57, z: 1 },
  pim: { m: 139.57, z: -1 },
};
export const SP_LIST: Sp[] = ['pim', 'pip', 'p', 'd', 't', 'he3', 'a'];

export type Model = 'soft' | 'stiff';

/** Illustrative ratios for a system of given N/Z. s = +1 stiff, −1 soft. */
export function ratios(nz: number, model: Model): { np: number; pi: number } {
  const s = model === 'stiff' ? 1 : -1;
  const np = Math.pow(nz, 1.6) * (1 + 0.1 * s);
  const x = nz * (1 - 0.06 * s);
  const pi = (5 * x * x + x) / (5 + x);
  return { np, pi };
}

/** Schematic symmetry energy vs density u = ρ/ρ0 (arbitrary units, 1 at u = 1). */
export const esym = (u: number, model: Model) => Math.pow(Math.max(0, u), model === 'stiff' ? 1.4 : 0.45);

/** Bethe–Bloch shape (1 at minimum ionisation, ~βγ 3.5). */
export function dedx(betaGamma: number, z: number): number {
  const bg2 = betaGamma * betaGamma;
  const f = (q: number) => (Math.log(1e4 * q) - q / (1 + q)) / (q / (1 + q));
  return (z * z * f(bg2)) / f(3.5 * 3.5);
}

// ------------------------------------------------------------------------------------------------ random helpers
export function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-9, r()))) * Math.cos(2 * Math.PI * r());
const gamma15 = (r: () => number, T: number) => {
  // Γ(3/2, T): sum of an exponential and half a squared normal
  const e = -Math.log(1 - r() * 0.999999);
  const n = gauss(r);
  return T * (e + 0.5 * n * n);
};
const poissonN = (r: () => number, mean: number) => Math.max(0, Math.round(mean + Math.sqrt(mean) * gauss(r)));

export interface Track {
  sp: Sp;
  /** Lab momentum, MeV/c. */
  p: number;
  pt: number;
  beta: number;
  /** Trajectory points (m) and flight times (ns). */
  pts: V3[];
  ts: number[];
  /** Ionisation points inside the TPC active volume. */
  ion: V3[];
  /** Measured dE/dx (arb. units) and rigidity p/|Z| (MeV/c). */
  dedx: number;
  rig: number;
  /** ToF bar hit (-1 none) and its time (ns). */
  tof: number;
  tofT: number;
  /** Leaves the magnet downstream through the bore (then flies straight on). */
  out: boolean;
}

export interface NeutronHit {
  bar: number;
  t: number;
  pos: V3;
}
export interface Neutron {
  dir: V3;
  beta: number;
  ke: number;
  /** Bars that fired (first interaction, perhaps a second). */
  hits: NeutronHit[];
  /** End of the drawn path (m): the first hit or the far side of the array region. */
  end: V3;
}

export interface Hit {
  veto: number;
  nda: number;
  t: number;
  pos: V3;
}

export interface LampsEvent {
  tracks: Track[];
  neutrons: Neutron[];
  /** Charged particles that reach the array: veto bar + the bar behind it. */
  charged: Hit[];
  nz: number;
  model: Model;
}

export interface Indexers {
  tof(p: V3): number;
  nda(p: V3): number;
  veto(p: V3): number;
}

/** Lab-frame kinematics: beam kinetic energy per nucleon → NN centre-of-mass velocity. */
export function cmBeta(ebeam: number): number {
  const gb = 1 + ebeam / MN;
  const gcm = Math.sqrt((gb + 1) / 2);
  return Math.sqrt(1 - 1 / (gcm * gcm));
}
export const betaOfBeam = (ebeam: number) => Math.sqrt(1 - 1 / (1 + ebeam / AMU) ** 2);

function emit(r: () => number, m: number, ke: number, bcm: number): { p: V3; beta: number } {
  const E = m + ke;
  const pp = Math.sqrt(E * E - m * m);
  const cz = 2 * r() - 1;
  const ph = 2 * Math.PI * r();
  const sz = Math.sqrt(1 - cz * cz);
  const gcm = 1 / Math.sqrt(1 - bcm * bcm);
  const px = pp * sz * Math.cos(ph);
  const py = pp * sz * Math.sin(ph);
  const pz = gcm * (pp * cz + bcm * E);
  const El = gcm * (E + bcm * pp * cz);
  const p: V3 = [px, py, pz];
  return { p, beta: Math.hypot(px, py, pz) / El };
}

/** Helix through the solenoid (field only inside the magnet's length). */
function helix(p0: V3, z: number, beta: number, B: number, idx: Indexers): Pick<Track, 'pts' | 'ts' | 'ion' | 'tof' | 'tofT' | 'out'> {
  const T = G.tpc;
  const M = G.magnet;
  const zEnd = M.zc + M.len / 2;
  const pts: V3[] = [[0, 0, 0]];
  const ts: number[] = [0];
  const ion: V3[] = [];
  const pt = Math.hypot(p0[0], p0[1]);
  const pmag = Math.hypot(pt, p0[2]);
  const R = pt / 1000 / (0.29979 * Math.abs(z) * B); // m
  const sgn = z > 0 ? -1 : 1; // positive charge turns clockwise seen from +z (B along +z)
  let phi = Math.atan2(p0[1], p0[0]);
  const tanL = p0[2] / Math.max(1e-6, pt);
  const ds = 0.01; // path step (m)
  const dxy = ds * (pt / pmag);
  const dz = ds * (p0[2] / pmag);
  let x = 0;
  let y = 0;
  let zz = 0;
  let s = 0;
  let tof = -1;
  let tofT = 0;
  let turned = 0;
  let out = false;
  void tanL;
  for (let k = 0; k < 900; k++) {
    x += dxy * Math.cos(phi);
    y += dxy * Math.sin(phi);
    zz += dz;
    s += ds;
    const dphi = (sgn * dxy) / R;
    phi += dphi;
    turned += Math.abs(dphi);
    const r = Math.hypot(x, y);
    const q: V3 = [x, y, zz];
    if (r >= T.rIn && r <= T.rOut && zz >= T.z0 && zz <= T.z1) ion.push(q);
    if (k % 3 === 0) {
      pts.push(q);
      ts.push(s / (beta * C_M_NS));
    }
    if (tof < 0) {
      const b = idx.tof(q);
      if (b >= 0) {
        tof = b;
        tofT = s / (beta * C_M_NS);
        break;
      }
    }
    if (zz > zEnd) {
      out = r < M.boreR;
      break;
    }
    if (r > G.tof.r + 0.05 || zz < M.zc - M.len / 2 || turned > Math.PI * 3) break;
  }
  pts.push([x, y, zz]);
  ts.push(s / (beta * C_M_NS));
  return { pts, ts, ion, tof, tofT, out };
}

/** Walk a straight ray from `o` in direction `d` and return the first element hit by `fn` (step 1 cm). */
function march(o: V3, d: V3, s0: number, s1: number, fn: (p: V3) => number): { i: number; s: number; p: V3 } | null {
  for (let s = s0; s < s1; s += 0.01) {
    const p: V3 = [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s];
    const i = fn(p);
    if (i >= 0) return { i, s, p };
  }
  return null;
}

/** Emit n neutrons; trace those heading for the array through its layers. */
function genNeutrons(r: () => number, n: number, bcm: number, tRes: number, idx: Indexers): Neutron[] {
  const N = G.nda;
  const u: V3 = [Math.sin(N.angle), 0, Math.cos(N.angle)];
  const half = Math.hypot(N.w, N.h) / 2;
  const cosMin = Math.cos(Math.atan(half / N.dist) * 1.15);
  const out: Neutron[] = [];
  for (let i = 0; i < n; i++) {
    const ke = gamma15(r, 35);
    const { p, beta } = emit(r, 939.565, ke, bcm);
    const d = norm(p);
    const cosA = d[0] * u[0] + d[1] * u[1] + d[2] * u[2];
    const hits: NeutronHit[] = [];
    let end: V3 = [d[0] * 2.2, d[1] * 2.2, d[2] * 2.2];
    if (cosA > cosMin) {
      const s0 = (N.dist - 0.05) / cosA;
      const s1 = (N.dist + N.layers * N.bar + 0.05) / cosA;
      let s = s0;
      let inArray = false;
      while (s < s1 && hits.length < 2) {
        const f = march([0, 0, 0], d, s, s1, idx.nda);
        if (!f) break;
        inArray = true;
        // probability to interact in this 10 cm layer
        if (r() < 0.12) hits.push({ bar: f.i, t: f.s / (beta * C_M_NS) + tRes * gauss(r), pos: f.p });
        s = f.s + N.bar / Math.max(0.3, cosA);
      }
      end = hits.length ? hits[hits.length - 1].pos : inArray ? [d[0] * s1, d[1] * s1, d[2] * s1] : [d[0] * (N.dist + 1), d[1] * (N.dist + 1), d[2] * (N.dist + 1)];
    }
    out.push({ dir: d, beta, ke, hits, end });
  }
  return out;
}

/** Speeds (v/c from flight path and time) of the first hits of n emitted neutrons, for the inset histogram. */
export function neutronSpeeds(seed: number, n: number, ebeam: number, tRes: number, idx: Indexers): number[] {
  const r = mulberry(seed);
  const out: number[] = [];
  for (const nn of genNeutrons(r, n, cmBeta(ebeam), tRes, idx)) if (nn.hits.length) out.push(Math.hypot(...nn.hits[0].pos) / (C_M_NS * nn.hits[0].t));
  return out;
}

export interface EventOpts {
  nz: number;
  model: Model;
  ebeam: number;
  B: number;
  quality: number;
  /** NDA time resolution, ns (sigma). */
  tRes: number;
}

export function makeEvent(seed: number, o: EventOpts, idx: Indexers): LampsEvent {
  const r = mulberry(seed);
  const bcm = cmBeta(o.ebeam);
  const q = Math.max(0.4, Math.min(1, o.quality));
  const rat = ratios(o.nz, o.model);
  const nP = poissonN(r, 26 * q);
  const mult: Record<Sp, number> = {
    p: nP,
    d: poissonN(r, 9 * q),
    t: poissonN(r, 5 * q),
    he3: poissonN(r, 3 * q),
    a: poissonN(r, 4 * q),
    pim: 0,
    pip: 0,
  };
  // pions: a few per event, split by the model's π⁻/π⁺
  const nPi = Math.max(1, poissonN(r, 3 * q)); // pions are rare at these energies (below the free NN threshold)
  mult.pim = Math.round((nPi * rat.pi) / (1 + rat.pi));
  mult.pip = Math.max(0, nPi - mult.pim);
  const tracks: Track[] = [];
  const N = G.nda;
  const u: V3 = [Math.sin(N.angle), 0, Math.cos(N.angle)];
  const cosMin = Math.cos(Math.atan(Math.hypot(N.w, N.h) / 2 / N.dist) * 1.3);
  const charged: Hit[] = [];
  for (const sp of SP_LIST) {
    const { m, z } = SPECIES[sp];
    for (let i = 0; i < mult[sp]; i++) {
      const pion = sp === 'pim' || sp === 'pip';
      const A = Math.max(1, Math.round(m / AMU));
      const ke = pion ? -45 * Math.log(1 - r() * 0.999) : gamma15(r, 35) * Math.sqrt(A);
      const { p, beta } = emit(r, m, ke, bcm);
      const pm = Math.hypot(...p);
      const h = helix(p, z, beta, o.B, idx);
      const bg = pm / m;
      const tr: Track = { sp, p: pm, pt: Math.hypot(p[0], p[1]), beta, ...h, dedx: dedx(bg, z) * (1 + 0.06 * gauss(r)), rig: pm / Math.abs(z) };
      tracks.push(tr);
      if (h.out) {
        // straight on from the exit point toward the array
        const e = h.pts[h.pts.length - 1];
        const a = h.pts[h.pts.length - 2];
        const d = norm([e[0] - a[0], e[1] - a[1], e[2] - a[2]]);
        const vh = d[0] * u[0] + d[1] * u[1] + d[2] * u[2] > cosMin ? march(e, d, N.dist - N.vetoGap - 0.3 - e[2], N.dist + 0.2, idx.veto) : null;
        if (vh) {
          const nh = march(e, d, vh.s, vh.s + N.vetoGap + 0.4, idx.nda);
          const t = h.ts[h.ts.length - 1] + vh.s / (beta * C_M_NS);
          charged.push({ veto: vh.i, nda: nh ? nh.i : -1, t, pos: vh.p });
          tr.pts.push(vh.p);
          tr.ts.push(t);
        }
      }
    }
  }
  // neutrons: the array covers a small solid angle (2 m × 2 m at 15 m), so most events put no neutron into it. The event
  // shown is the first neutron sample (same charged event) in which at least one neutron fires a bar.
  const nN = Math.round(nP * rat.np);
  let neutrons: Neutron[] = [];
  for (let tries = 0; tries < 800; tries++) {
    neutrons = genNeutrons(r, nN, bcm, o.tRes, idx);
    if (neutrons.some((n) => n.hits.length)) break;
  }
  return { tracks, neutrons, charged, nz: o.nz, model: o.model };
}

/** A cosmic muon (no field): straight from above through the TPC. */
export function cosmic(seed: number, idx: Indexers): { a: V3; b: V3; ion: V3[]; tof: number[] } {
  const r = mulberry(seed);
  const T = G.tpc;
  const zc = (T.z0 + T.z1) / 2;
  const c: V3 = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.2, zc + (r() - 0.5) * (T.z1 - T.z0) * 0.7];
  const zen = (r() - 0.5) * 0.8;
  const az = r() * Math.PI * 2;
  const d: V3 = norm([Math.sin(zen) * Math.cos(az), -Math.cos(zen), Math.sin(zen) * Math.sin(az) * 0.6]);
  const L = 1.4;
  const a: V3 = [c[0] - d[0] * L, c[1] - d[1] * L, c[2] - d[2] * L];
  const b: V3 = [c[0] + d[0] * L, c[1] + d[1] * L, c[2] + d[2] * L];
  const ion: V3[] = [];
  const tof: number[] = [];
  for (let s = 0; s <= 2 * L; s += 0.01) {
    const q: V3 = [a[0] + d[0] * s, a[1] + d[1] * s, a[2] + d[2] * s];
    const rr = Math.hypot(q[0], q[1]);
    if (rr >= T.rIn && rr <= T.rOut && q[2] >= T.z0 && q[2] <= T.z1) ion.push(q);
    const t = idx.tof(q);
    if (t >= 0 && !tof.includes(t)) tof.push(t);
  }
  return { a, b, ion, tof };
}

export function norm(a: V3): V3 {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
}
