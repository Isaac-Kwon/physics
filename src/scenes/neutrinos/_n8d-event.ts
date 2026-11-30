/**
 * Event generator for nu.lartpc (DUNE far-detector walkthrough, track W8-dune). Private module (leading underscore).
 * Pure numbers, no three.js. Units: metres, MeV, ms. Frame of one horizontal-drift module: x across the drift (anode plane of
 * the central APA wall at x = 0, cathode at x = -3.5), y up (TPC mid-height at 0), z along the beam.
 *
 * Simplified, textbook physics (not a detector simulation):
 *   dE/dx      : minimum ionizing 2.1 MeV/cm; stopping particles follow the Bragg shape dE/dx = A R^-0.42 (R = residual range in cm,
 *                A = 17 for protons, 8 for muons and pions, floor at 2.1);
 *   muon       : 3-5.5 m (a 1-2 GeV muon in argon goes 4-8 m; long ones are cut at 5.5 m to stay in this drift volume);
 *   showers    : electrons radiate photons every radiation length (X0 = 14 cm), photons convert after an exponential gap with
 *                mean 9/7 X0 = 18 cm; below the critical energy (about 30 MeV) a particle stops in E / 2.1 MeV/cm.
 *                An electron shower starts with one minimum-ionizing track (1 MIP); a photon shower starts after a gap with
 *                an e+e- pair (2 MIP). That difference is how a LArTPC tells nu_e CC from a pi0 (Bragg/dE/dx at the start).
 *   charge     : one point every 2.5 cm of charged track, q = dE/dx (MeV/cm).
 *   wires      : wire coordinate p = z cos(a) - y sin(a) for a wire at angle a from the vertical (U +35.7 deg, V -35.7 deg, X 0).
 *   cosmic     : a cosmic muon crossing from near the cathode at the top to near the anode at the bottom (how the electron
 *                lifetime is measured: charge per cm vs drift time along a crosser).
 */
export type V3 = [number, number, number];
export type Kind = 'numu' | 'nue' | 'nc';

export const X0 = 0.14; // m, radiation length of LAr
export const MIP = 2.1; // MeV/cm
const STEP = 0.025; // m between charge points
export const CATHODE_X = -3.5;
export const Y_TOP = 6;

export interface Trk {
  /** Display name (μ, p, π⁺, e⁻, γ …); '' for unlabelled shower pieces. */
  name: string;
  pts: V3[];
  /** Photons: drawn dashed in the truth view, no charge. */
  neutral: boolean;
  /** Mean dE/dx along the track (MeV/cm), for the label. */
  dedx: number;
  len: number;
  /** Part of a shower (label goes on the shower, not each piece). */
  shower: number;
}
export interface Q {
  p: V3;
  /** dE/dx at this point, MeV/cm. */
  q: number;
  trk: number;
}
export interface Ev {
  kind: Kind;
  vtx: V3;
  trks: Trk[];
  charge: Q[];
  /** Label positions for the main particles. */
  labels: { text: string; at: V3; dedx: number; len: number }[];
  /** Largest drift distance (m). */
  dMax: number;
}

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
const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const norm = (a: V3): V3 => {
  const n = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / n, a[1] / n, a[2] / n];
};
const inside = (p: V3, m = 0.05) => p[0] < -m && p[0] > CATHODE_X + m && Math.abs(p[1]) < Y_TOP - m;

/** Turn `d` by a small random angle (rad, rms per axis). */
function kick(r: () => number, d: V3, th: number): V3 {
  return norm([d[0] + th * gauss(r), d[1] + th * gauss(r), d[2] + th * gauss(r)]);
}
/** Forward-going direction around +z with polar spread `spread` (rad), x component squeezed by `sx`. */
function fwd(r: () => number, spread: number, sx = 1): V3 {
  const th = Math.abs(spread * gauss(r));
  const ph = r() * Math.PI * 2;
  return norm([Math.sin(th) * Math.cos(ph) * sx, Math.sin(th) * Math.sin(ph), Math.cos(th)]);
}

const bragg = (A: number, Rm: number) => Math.max(MIP, A * Math.pow(Math.max(0.3, Rm * 100), -0.42));

/** A straight (slightly scattering) stopping track; returns its points. */
function stopping(r: () => number, start: V3, dir: V3, len: number, scat: number): V3[] {
  const pts: V3[] = [start];
  let p = start;
  let d = dir;
  const n = Math.max(2, Math.ceil(len / 0.1));
  for (let i = 0; i < n; i++) {
    d = kick(r, d, scat * (0.4 + (1.6 * i) / n));
    p = add(p, mul(d, len / n));
    pts.push(p);
  }
  return pts;
}

export function makeEvent(kind: Kind, seed: number, budget = 1): Ev {
  for (let tries = 0; tries < 40; tries++) {
    const ev = tryEvent(kind, seed + tries * 7919, budget);
    if (ev) return ev;
  }
  return tryEvent(kind, seed, budget, true)!;
}

function tryEvent(kind: Kind, seed: number, budget: number, force = false): Ev | null {
  const r = mulberry(seed);
  const vtx: V3 = [-1.75 - 0.25 * r(), -0.6 + 1.2 * (r() - 0.5), -1.6 + 0.6 * (r() - 0.5)];
  const trks: Trk[] = [];
  const labels: Ev['labels'] = [];
  const pushStop = (name: string, dir: V3, len: number, A: number, scat: number, lab = true) => {
    const pts = stopping(r, vtx, dir, len, scat);
    trks.push({ name, pts, neutral: false, dedx: 0, len, shower: -1 });
    if (lab) labels.push({ text: name, at: pts[pts.length - 1], dedx: 0, len });
    return trks.length - 1;
  };
  const brA: Record<number, number> = {};
  let showerId = 0;
  const showerLab: { id: number; name: string; dedxStart: number }[] = [];

  // ---- electromagnetic shower (very simplified) --------------------------------------------------------------------
  const MAXP = Math.round(90 * budget);
  const emit = (start: V3, dir: V3, E: number, charged: boolean, sid: number, first: boolean, depth: number) => {
    if (trks.length > MAXP) return;
    if (!charged) {
      const gap = -0.18 * Math.log(1 - r() * 0.999);
      const conv = add(start, mul(dir, gap));
      trks.push({ name: first ? 'γ' : '', pts: [start, conv], neutral: true, dedx: 0, len: gap, shower: sid });
      if (E < 8) return;
      const f = 0.25 + 0.5 * r();
      const op = 0.02 + 6 / E;
      emit(conv, kick(r, dir, op), E * f, true, sid, false, depth + 1);
      emit(conv, kick(r, dir, op), E * (1 - f), true, sid, false, depth + 1);
      return;
    }
    // charged: walk in X0 steps, radiate, stop below the critical energy
    const pts: V3[] = [start];
    let p = start;
    let d = dir;
    let e = E;
    const ti = trks.length;
    trks.push({ name: first ? 'e⁻' : '', pts, neutral: false, dedx: MIP, len: 0, shower: sid });
    while (e > 30 && trks.length <= MAXP) {
      const seg = X0 * (0.6 + 0.8 * r());
      d = kick(r, d, 0.6 / Math.sqrt(e));
      p = add(p, mul(d, seg));
      pts.push(p);
      const f = 0.2 + 0.4 * r();
      emit(p, kick(r, d, 1.2 / e + 0.01), e * f, false, sid, false, depth + 1);
      e *= 1 - f;
    }
    const rest = Math.min(0.2, e / (MIP * 100));
    const n = Math.max(1, Math.ceil(rest / 0.03));
    for (let i = 0; i < n; i++) {
      d = kick(r, d, 0.25);
      p = add(p, mul(d, rest / n));
      pts.push(p);
    }
    trks[ti].len = pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1], q[2] - pts[i][2]), 0);
  };

  if (kind === 'numu') {
    const muLen = 3 + 2.5 * r();
    let ok = false;
    for (let k = 0; k < 30 && !ok; k++) {
      const d = fwd(r, 0.45, 0.35);
      const end = add(vtx, mul(d, muLen));
      if (inside(end, 0.3)) {
        brA[pushStop('μ⁻', d, muLen, 8, 0.012)] = 8;
        ok = true;
      }
    }
    if (!ok && !force) return null;
    if (!ok) brA[pushStop('μ⁻', [0, 0.15, 0.99], muLen, 8, 0.012)] = 8;
    brA[pushStop('p', fwd(r, 1.0), 0.22 + 0.4 * r(), 17, 0.02)] = 17;
    if (r() < 0.7) brA[pushStop('π⁺', fwd(r, 1.1), 0.5 + 0.8 * r(), 8, 0.05)] = 8;
  } else if (kind === 'nue') {
    const d = fwd(r, 0.35, 0.5);
    const sid = showerId;
    emit(vtx, d, 900 + 900 * r(), true, sid, true, 0);
    showerLab.push({ id: sid, name: 'e⁻', dedxStart: MIP });
    brA[pushStop('p', fwd(r, 1.0), 0.22 + 0.4 * r(), 17, 0.02)] = 17;
    if (r() < 0.5) brA[pushStop('π⁺', fwd(r, 1.1), 0.4 + 0.6 * r(), 8, 0.05)] = 8;
  } else {
    // neutral current with a pi0: the neutrino leaves (unseen); proton + two photon showers from the vertex
    brA[pushStop('p', fwd(r, 0.9), 0.15 + 0.35 * r(), 17, 0.02)] = 17;
    const d1 = fwd(r, 0.8, 0.6);
    const d2 = norm(add(kick(r, d1, 0.7), mul(d1, -0.2)));
    const Eg = 350 + 300 * r();
    const f = 0.35 + 0.3 * r();
    for (const [dd, E] of [
      [d1, Eg * f],
      [d2, Eg * (1 - f)],
    ] as [V3, number][]) {
      const sid = showerId++;
      emit(vtx, dd, E, false, sid, true, 0);
      showerLab.push({ id: sid, name: 'γ', dedxStart: 2 * MIP });
    }
  }

  // ---- charge points ------------------------------------------------------------------------------------------------
  const charge: Q[] = [];
  let outside = 0;
  trks.forEach((t, ti) => {
    if (t.neutral) return;
    const A = brA[ti] ?? 0;
    const total = t.pts.slice(1).reduce((s, q, i) => s + Math.hypot(q[0] - t.pts[i][0], q[1] - t.pts[i][1], q[2] - t.pts[i][2]), 0);
    t.len = total;
    let s = 0;
    let sum = 0;
    let n = 0;
    for (let i = 1; i < t.pts.length; i++) {
      const a = t.pts[i - 1];
      const b = t.pts[i];
      const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      for (let u = (STEP - (s % STEP)) % STEP; u < L; u += STEP) {
        const p: V3 = [a[0] + ((b[0] - a[0]) * u) / L, a[1] + ((b[1] - a[1]) * u) / L, a[2] + ((b[2] - a[2]) * u) / L];
        if (!inside(p, 0.01)) {
          outside++;
          continue;
        }
        // a pair from a photon conversion overlaps for the first few cm: count both (2 MIP); the generator draws them separately
        const q = A ? bragg(A, total - (s + u)) : MIP;
        const ql = q * (1 + 0.12 * gauss(r));
        charge.push({ p, q: Math.max(1.2, ql), trk: ti });
        sum += q;
        n++;
      }
      s += L;
    }
    t.dedx = n ? sum / n : MIP;
  });
  labels.forEach((l) => {
    const t = trks.find((x) => x.name === l.text && x.pts[x.pts.length - 1] === l.at);
    if (t) {
      l.dedx = t.dedx;
      l.len = t.len;
    }
  });
  // shower labels: at the shower's start (the first few cm decide e vs gamma)
  showerLab.forEach((s) => {
    const pieces = trks.filter((t) => t.shower === s.id && !t.neutral);
    if (!pieces.length) return;
    const first = pieces[0].pts;
    const at = first[Math.min(first.length - 1, 2)];
    const tot = pieces.reduce((a, t) => a + t.len, 0);
    labels.push({ text: s.name, at, dedx: s.dedxStart, len: tot });
  });
  const dMax = charge.reduce((m, c) => Math.max(m, -c.p[0]), 0);
  if (!charge.length || (!force && outside > 0.04 * charge.length)) return null;
  return { kind, vtx, trks, charge, labels, dMax };
}

/** A cosmic muon crossing the whole drift (cathode side at the top, anode side at the bottom). */
export function makeCrosser(seed: number): { pts: V3[]; charge: Q[] } {
  const r = mulberry(seed);
  const a: V3 = [CATHODE_X + 0.08 + 0.15 * r(), 5.4, -1.5 + 3 * (r() - 0.5)];
  const b: V3 = [-0.08 - 0.15 * r(), -5.4, a[2] + 3 * (r() - 0.5)];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const n = Math.round(L / 0.05);
  const charge: Q[] = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const p: V3 = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
    // Landau-like spread of the charge per cm (a long upper tail)
    const land = Math.max(0.75, 1 + 0.1 * gauss(r) + (r() < 0.12 ? 0.6 * r() : 0));
    charge.push({ p, q: MIP * land, trk: 0 });
  }
  return { pts: [a, b], charge };
}

/** Wire coordinate (m) of a point for a wire plane at angle `a` (rad) from the vertical. */
export const wireCoord = (y: number, z: number, a: number) => z * Math.cos(a) - y * Math.sin(a);

/**
 * Segment of the wire {z cos a - y sin a = p} inside the rectangle z0..z1, y0..y1 (in the plane x = const).
 * Returns [y0, z0, y1, z1] or null.
 */
export function clipWire(p: number, a: number, z0: number, z1: number, y0: number, y1: number): [number, number, number, number] | null {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const pts: [number, number][] = [];
  const eps = 1e-9;
  // edges z = z0, z1: y = (z c - p) / s
  if (Math.abs(s) > eps) {
    for (const z of [z0, z1]) {
      const y = (z * c - p) / s;
      if (y >= y0 - eps && y <= y1 + eps) pts.push([y, z]);
    }
  }
  // edges y = y0, y1: z = (p + y s) / c
  if (Math.abs(c) > eps) {
    for (const y of [y0, y1]) {
      const z = (p + y * s) / c;
      if (z >= z0 - eps && z <= z1 + eps) pts.push([y, z]);
    }
  }
  if (pts.length < 2) return null;
  // farthest pair
  let best: [number, number, number, number] | null = null;
  let bd = -1;
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      if (d > bd) {
        bd = d;
        best = [pts[i][0], pts[i][1], pts[j][0], pts[j][1]];
      }
    }
  return bd > 1e-6 ? best : null;
}
