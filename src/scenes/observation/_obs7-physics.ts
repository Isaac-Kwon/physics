/**
 * Toy event physics for obs.event (wave 7), 3D. No three.js here: plain numbers.
 * Tracks are helices: transverse radius R = pT / (0.3 B), z advances by sinh(eta) per metre of transverse path.
 * The field is B = 3.8 T inside the coil and -1.8 T in the iron yoke (the muon bends back there), integrated step by step.
 * Events (deterministic from a seed; seed 0 is the event the step text describes):
 *   Z   : Z -> mu+ mu- (91.19 GeV decayed and boosted, so m_mumu is computed from the four-vectors), ~14 soft tracks,
 *         one K0S -> pi+ pi- decaying 10 cm from the primary vertex.
 *   W   : W -> e nu: electron + soft tracks; the missing pT is minus the visible sum (computed, not set).
 *   LL  : long-lived neutral particle decaying at r ~ 0.55 m into 3 tracks that point back to nothing.
 *   MJ  : one jet + neutral deposits, nothing opposite; missing pT computed.
 */
import { mulberry32 } from '../shared/canvas2d';
import { DET, TRACKER_LAYERS } from './_obs7-cms';

export type V3 = [number, number, number];
export type Kind = 'mu' | 'e' | 'had' | 'jet';
export type EvKind = 'Z' | 'W' | 'LL' | 'MJ';
export interface Trk {
  o: V3; // origin
  phi: number;
  eta: number;
  pT: number;
  q: number;
  kind: Kind;
  tag?: 'k0' | 'llp';
}
export interface Dep {
  phi: number;
  eta: number;
  ET: number;
  ecal: number; // fraction in ECAL
  inMet?: boolean;
}
export interface Ev {
  kind: EvKind;
  trks: Trk[];
  deps: Dep[];
  miss?: { px: number; py: number };
  /** secondary vertex (K0S decay or long-lived decay) */
  sv?: V3;
  mll?: number;
  leads: Trk[];
}

export const ETA_TOWER = 0.087;
export const tSched = (d: number) => (d <= 1.3 ? (d / 1.3) * 1.4 : 1.4 + ((d - 1.3) / 6.0) * 1.8);
const sinh = Math.sinh;
const cosh = Math.cosh;
const TWO_PI = Math.PI * 2;
const dirOf = (phi: number, eta: number): V3 => [Math.cos(phi) / cosh(eta), Math.sin(phi) / cosh(eta), Math.tanh(eta)];

function soft(rnd: () => number, n: number, out: Trk[], deps: Dep[]) {
  for (let i = 0; i < n; i++)
    out.push({ o: [0, 0, 0], phi: rnd() * TWO_PI, eta: (rnd() - 0.5) * 4.4, pT: 0.35 - Math.log(1 - rnd() * 0.99) * 0.9, q: rnd() < 0.5 ? 1 : -1, kind: 'had' });
  for (let i = 0; i < Math.round(n / 3); i++) deps.push({ phi: rnd() * TWO_PI, eta: (rnd() - 0.5) * 2.4, ET: 0.5 + rnd() * 2, ecal: rnd() < 0.6 ? 1 : 0 });
}

export function fourMass(a: Trk, b: Trk): number {
  const E = a.pT * cosh(a.eta) + b.pT * cosh(b.eta);
  const px = a.pT * Math.cos(a.phi) + b.pT * Math.cos(b.phi);
  const py = a.pT * Math.sin(a.phi) + b.pT * Math.sin(b.phi);
  const pz = a.pT * sinh(a.eta) + b.pT * sinh(b.eta);
  return Math.sqrt(Math.max(0, E * E - px * px - py * py - pz * pz));
}

function genZ(seed: number, nSoft: number): Ev {
  const rnd = mulberry32(2718 + seed * 101);
  const ev: Ev = { kind: 'Z', trks: [], deps: [], leads: [] };
  let mu1: Trk;
  let mu2: Trk;
  let kphi: number;
  let keta: number;
  if (seed === 0) {
    mu1 = { o: [0, 0, 0], phi: 0.62, eta: 0.4, pT: 44, q: 1, kind: 'mu' };
    mu2 = { o: [0, 0, 0], phi: 0.62 + 2.95, eta: -0.385, pT: 41, q: -1, kind: 'mu' };
    kphi = -1.05;
    keta = 0.3;
  } else {
    // Z at rest decays isotropically into two massless muons, then boosted by a random pT and rapidity
    const M = 91.19;
    for (let tries = 0; ; tries++) {
      const pTZ = Math.min(30, -Math.log(1 - rnd() * 0.97) * 11);
      const phiZ = rnd() * TWO_PI;
      const yZ = (rnd() - 0.5) * 2.2;
      const mT = Math.sqrt(M * M + pTZ * pTZ);
      const E = mT * cosh(yZ);
      const pv = [pTZ * Math.cos(phiZ), pTZ * Math.sin(phiZ), mT * sinh(yZ)];
      const cth = 2 * rnd() - 1;
      const sth = Math.sqrt(1 - cth * cth);
      const ph = rnd() * TWO_PI;
      const ps = M / 2;
      const pstar = [ps * sth * Math.cos(ph), ps * sth * Math.sin(ph), ps * cth];
      const beta = [pv[0] / E, pv[1] / E, pv[2] / E];
      const b2 = beta[0] ** 2 + beta[1] ** 2 + beta[2] ** 2;
      const gam = 1 / Math.sqrt(1 - b2);
      const out = [1, -1].map((s) => {
        const p = pstar.map((v) => v * s);
        const Es = ps;
        const bp = beta[0] * p[0] + beta[1] * p[1] + beta[2] * p[2];
        const k = ((gam - 1) * bp) / b2 + gam * Es;
        const q = [p[0] + k * beta[0], p[1] + k * beta[1], p[2] + k * beta[2]];
        const pT = Math.hypot(q[0], q[1]);
        return { pT, phi: (Math.atan2(q[1], q[0]) + TWO_PI) % TWO_PI, eta: Math.asinh(q[2] / pT) };
      });
      if (tries > 80 || out.every((m) => m.pT > 18 && Math.abs(m.eta) < 2.1)) {
        mu1 = { o: [0, 0, 0], ...out[0], q: 1, kind: 'mu' };
        mu2 = { o: [0, 0, 0], ...out[1], q: -1, kind: 'mu' };
        break;
      }
    }
    kphi = rnd() * TWO_PI;
    keta = (rnd() - 0.5) * 1.4;
  }
  ev.trks.push(mu1!, mu2!);
  ev.leads = [mu1!, mu2!];
  soft(rnd, nSoft, ev.trks, ev.deps);
  const sv = dirOf(kphi, keta).map((v) => v * 0.1) as V3;
  ev.sv = sv;
  ev.trks.push({ o: sv, phi: kphi + 0.24, eta: keta + 0.05, pT: 0.95, q: 1, kind: 'had', tag: 'k0' }, { o: sv, phi: kphi - 0.27, eta: keta - 0.04, pT: 0.8, q: -1, kind: 'had', tag: 'k0' });
  ev.deps.push({ phi: 2.2, eta: 0.2, ET: 4, ecal: 1 }, { phi: 2.26, eta: 0.15, ET: 2.5, ecal: 1 });
  ev.mll = fourMass(mu1!, mu2!);
  return ev;
}

function genW(seed: number, nSoft: number): Ev {
  const rnd = mulberry32(31415 + seed * 103);
  const ev: Ev = { kind: 'W', trks: [], deps: [], leads: [] };
  const el: Trk = seed === 0 ? { o: [0, 0, 0], phi: 1.72, eta: 0.3, pT: 38, q: -1, kind: 'e' } : { o: [0, 0, 0], phi: rnd() * TWO_PI, eta: (rnd() - 0.5) * 2.2, pT: 28 + rnd() * 16, q: rnd() < 0.5 ? 1 : -1, kind: 'e' };
  ev.trks.push(el);
  ev.leads = [el];
  soft(rnd, nSoft, ev.trks, ev.deps);
  ev.miss = metOf(ev);
  return ev;
}

function genLL(seed: number, nSoft: number): Ev {
  const rnd = mulberry32(777 + seed * 107);
  const ev: Ev = { kind: 'LL', trks: [], deps: [], leads: [] };
  soft(rnd, nSoft, ev.trks, ev.deps);
  const dphi = seed === 0 ? 0.35 : rnd() * TWO_PI;
  const deta = seed === 0 ? 0.25 : (rnd() - 0.5) * 1.6;
  const rdv = seed === 0 ? 0.55 : 0.35 + rnd() * 0.45;
  const dv: V3 = [rdv * Math.cos(dphi), rdv * Math.sin(dphi), rdv * sinh(deta)];
  ev.sv = dv;
  for (const [o, p, q, de] of [
    [0.32, 7, 1, 0.08],
    [-0.2, 5, -1, -0.05],
    [0.06, 3.5, 1, 0.12],
  ] as const) {
    const t: Trk = { o: dv, phi: dphi + o, eta: deta + de, pT: p, q, kind: 'had', tag: 'llp' };
    ev.trks.push(t);
    ev.leads.push(t);
  }
  return ev;
}

function genMJ(seed: number, nSoft: number): Ev {
  const rnd = mulberry32(99 + seed * 109);
  const ev: Ev = { kind: 'MJ', trks: [], deps: [], leads: [] };
  soft(rnd, nSoft, ev.trks, ev.deps);
  const jphi = seed === 0 ? -2.5 : rnd() * TWO_PI;
  const jeta = seed === 0 ? 0.2 : (rnd() - 0.5) * 1.6;
  const sc = seed === 0 ? 1 : 0.8 + rnd() * 0.5;
  [62, 41, 30, 22, 15, 11, 8, 6, 4].forEach((p, i) => {
    const t: Trk = { o: [0, 0, 0], phi: jphi + (rnd() - 0.5) * 0.24, eta: jeta + (rnd() - 0.5) * 0.24, pT: p * sc, q: i % 2 ? 1 : -1, kind: 'jet' };
    ev.trks.push(t);
    ev.leads.push(t);
  });
  ev.deps.push({ phi: jphi + 0.03, eta: jeta + 0.03, ET: 70 * sc, ecal: 0.7, inMet: true }, { phi: jphi - 0.06, eta: jeta - 0.04, ET: 45 * sc, ecal: 0.2, inMet: true });
  ev.miss = metOf(ev);
  return ev;
}

function metOf(ev: Ev) {
  let sx = 0;
  let sy = 0;
  for (const t of ev.trks) {
    sx += t.pT * Math.cos(t.phi);
    sy += t.pT * Math.sin(t.phi);
  }
  for (const d of ev.deps)
    if (d.inMet) {
      sx += d.ET * Math.cos(d.phi);
      sy += d.ET * Math.sin(d.phi);
    }
  return { px: -sx, py: -sy };
}

export function genEvent(kind: EvKind, seed: number, quality: number): Ev {
  const n = (base: number) => Math.max(6, Math.round(base * (0.5 + 0.5 * quality)));
  if (kind === 'Z') return genZ(seed, n(14));
  if (kind === 'W') return genW(seed, n(11));
  if (kind === 'LL') return genLL(seed, n(12));
  return genMJ(seed, n(8));
}

// ------------------------------------------------------------------------------------------------ propagation

export type Cls = 'soft' | 'hard' | 'lead' | 'sec';
export interface PTrack {
  trk: Trk;
  cls: Cls;
  pts: number[];
  tv: number[];
  end: V3;
  tEnd: number;
}
export interface Hit {
  p: V3;
  t: number;
  cls: Cls;
}
export interface Chamber {
  p: V3;
  n: V3;
  t: number;
  trk: Trk;
}
export interface Tower {
  hcal: boolean;
  cap: boolean; // end cap (axis along z) rather than barrel
  ieta: number;
  iphi: number;
  E: number;
  t0: number;
}
export interface Sim {
  tracks: PTrack[];
  hits: Hit[];
  chambers: Chamber[];
  towers: Tower[];
  tMax: number;
  /** smallest radius of a tracker hit on the displaced tracks (m), if any */
  firstHitR?: number;
}

const fieldAt = (x: number, y: number, z: number) => {
  const r = Math.hypot(x, y);
  const az = Math.abs(z);
  if (az > 6.3) return 0;
  if (r < DET.COIL_RO) return DET.B;
  if (r < 7.45) return DET.B_RETURN;
  return 0;
};

function classOf(t: Trk): Cls {
  if (t.tag) return 'sec';
  if (t.kind === 'mu' || t.kind === 'e') return 'lead';
  if (t.kind === 'jet') return 'hard';
  return 'soft';
}

export function simulate(ev: Ev): Sim {
  const tracks: PTrack[] = [];
  const hits: Hit[] = [];
  const chambers: Chamber[] = [];
  const tmap = new Map<string, Tower>();
  let tMax = 0;
  let firstHitR = Infinity;
  const addTower = (hcal: boolean, eta: number, phi: number, E: number, t0: number, cap: boolean) => {
    if (E < 0.3) return;
    const ieta = Math.round(eta / ETA_TOWER);
    const iphi = Math.round((((phi % TWO_PI) + TWO_PI) % TWO_PI) / ETA_TOWER);
    const key = `${hcal ? 'h' : 'e'}${cap ? 'c' : 'b'}${ieta}:${iphi}`;
    const ex = tmap.get(key);
    if (ex) {
      ex.E += E;
      ex.t0 = Math.min(ex.t0, t0);
    } else tmap.set(key, { hcal, cap, ieta, iphi, E, t0 });
  };
  const etaPhi = (x: number, y: number, z: number): [number, number] => [Math.asinh(z / Math.hypot(x, y)), Math.atan2(y, x)];

  for (const trk of ev.trks) {
    const cls = classOf(trk);
    const isMu = trk.kind === 'mu';
    const stopAtEcal = trk.kind === 'e';
    const sh = sinh(trk.eta);
    const R = trk.pT / (0.3 * DET.B);
    const sCap = TWO_PI * R * 1.02;
    let [x, y, z] = trk.o;
    let ang = trk.phi;
    let sT = 0;
    const pts = [x, y, z];
    const tv = [tSched(Math.hypot(x, y, z))];
    let drawing = true;
    let ecalHit: { eta: number; phi: number; t: number; cap: boolean } | null = null;
    let hcalHit: { eta: number; phi: number; t: number; cap: boolean } | null = null;
    const startR = Math.hypot(x, y);
    for (let it = 0; it < 1600; it++) {
      const r0 = Math.hypot(x, y);
      const ds = r0 < 1.4 ? 0.02 : 0.04;
      const k = (trk.q * 0.3 * fieldAt(x, y, z)) / trk.pT;
      const am = ang - (k * ds) / 2;
      const x0 = x;
      const y0 = y;
      const z0 = z;
      x += Math.cos(am) * ds;
      y += Math.sin(am) * ds;
      z += sh * ds;
      ang -= k * ds;
      sT += ds;
      const r1 = Math.hypot(x, y);
      const t = tSched(Math.hypot(x, y, z));
      const lerpP = (f: number): V3 => [x0 + (x - x0) * f, y0 + (y - y0) * f, z0 + (z - z0) * f];
      if (drawing) {
        // tracker hits
        if (r1 < 1.15) {
          for (const L of TRACKER_LAYERS)
            if ((r0 - L.r) * (r1 - L.r) <= 0 && r0 !== r1) {
              const p = lerpP((L.r - r0) / (r1 - r0));
              if (Math.abs(p[2]) < L.hz) {
                hits.push({ p, t: tSched(Math.hypot(...p)), cls });
                if (trk.tag === 'llp') firstHitR = Math.min(firstHitR, L.r);
              }
            }
          for (const zp of DET.PIX_DISC_Z)
            for (const s of [1, -1]) {
              const zz = s * zp;
              if ((z0 - zz) * (z - zz) <= 0 && z0 !== z) {
                const p = lerpP((zz - z0) / (z - z0));
                const rr = Math.hypot(p[0], p[1]);
                if (rr > DET.PIX_DISC_R[0] && rr < DET.PIX_DISC_R[1]) hits.push({ p, t: tSched(Math.hypot(...p)), cls });
              }
            }
        }
        pts.push(x, y, z);
        tv.push(Math.max(tv[tv.length - 1], t));
      }
      // calorimeter entry
      if (!ecalHit) {
        if (r1 >= DET.ECAL_RI && Math.abs(z) <= DET.ECAL_HZ + 0.1) {
          const [e, f] = etaPhi(x, y, z);
          ecalHit = { eta: e, phi: f, t, cap: false };
        } else if (Math.abs(z) >= DET.EE_ZI && r1 >= DET.EE_RI && r1 <= DET.EE_RO) {
          const [e, f] = etaPhi(x, y, z);
          ecalHit = { eta: e, phi: f, t, cap: true };
        }
        if (ecalHit && drawing && !isMu) drawing = false;
        if (ecalHit && stopAtEcal) break;
      } else if (!hcalHit) {
        if (r1 >= DET.HB_RI && Math.abs(z) <= DET.HB_HZ) {
          const [e, f] = etaPhi(x, y, z);
          hcalHit = { eta: e, phi: f, t, cap: false };
        } else if (Math.abs(z) >= DET.HE_ZI && r1 <= DET.HB_RO && r1 >= DET.HE_RI) {
          const [e, f] = etaPhi(x, y, z);
          hcalHit = { eta: e, phi: f, t, cap: true };
        }
        if (hcalHit && !isMu) break;
      }
      if (isMu) {
        // chambers
        for (const rs of DET.MB_R)
          if ((r0 - rs) * (r1 - rs) <= 0 && r0 !== r1) {
            const p = lerpP((rs - r0) / (r1 - r0));
            if (Math.abs(p[2]) < DET.YOKE_HZ) chambers.push({ p, n: [p[0] / rs, p[1] / rs, 0], t: tSched(Math.hypot(...p)), trk });
          }
        for (const zm of DET.ME_Z)
          for (const s of [1, -1]) {
            const zz = s * zm;
            if ((z0 - zz) * (z - zz) <= 0 && z0 !== z) {
              const p = lerpP((zz - z0) / (z - z0));
              const rr = Math.hypot(p[0], p[1]);
              if (rr > DET.ME_RI && rr < DET.ME_RO) chambers.push({ p, n: [0, 0, s], t: tSched(Math.hypot(...p)), trk });
            }
          }
        if (r1 > 7.3 || Math.abs(z) > 10.3) break;
      } else {
        if (Math.abs(z) > DET.HE_ZO + 0.2 || r1 > 3.2 || sT > sCap) break;
        if (!ecalHit && Math.abs(z) >= DET.EE_ZI && r1 > DET.EE_RO) break;
        if (!ecalHit && sT > sCap * 0.98) break;
      }
    }
    void startR;
    const n = pts.length / 3;
    const end: V3 = [pts[3 * n - 3], pts[3 * n - 2], pts[3 * n - 1]];
    tracks.push({ trk, cls, pts, tv, end, tEnd: tv[tv.length - 1] });
    tMax = Math.max(tMax, tv[tv.length - 1]);
    // deposits
    const E = trk.pT * cosh(trk.eta);
    if (isMu) {
      if (ecalHit) addTower(false, ecalHit.eta, ecalHit.phi, 0.35, ecalHit.t, ecalHit.cap);
      if (hcalHit) addTower(true, hcalHit.eta, hcalHit.phi, 2.5, hcalHit.t, hcalHit.cap);
    } else if (ecalHit) {
      if (trk.kind === 'e' || !hcalHit) addTower(false, ecalHit.eta, ecalHit.phi, E, ecalHit.t, ecalHit.cap);
      else {
        addTower(false, ecalHit.eta, ecalHit.phi, 0.35 * E, ecalHit.t, ecalHit.cap);
        addTower(true, hcalHit.eta, hcalHit.phi, 0.65 * E, hcalHit.t, hcalHit.cap);
      }
    }
  }
  // neutral deposits (no track)
  for (const d of ev.deps) {
    const E = d.ET * cosh(d.eta);
    const cap = Math.abs(d.eta) > 1.4;
    const r = cap ? DET.EE_ZI / Math.abs(sinh(d.eta)) : DET.ECAL_RI;
    const tt = tSched(Math.hypot(r, r * sinh(d.eta)));
    addTower(false, d.eta, d.phi, E * d.ecal, tt, cap);
    addTower(true, d.eta, d.phi, E * (1 - d.ecal), tt + 0.15, cap);
  }
  hits.sort((a, b) => a.t - b.t);
  chambers.sort((a, b) => a.t - b.t);
  const towers = [...tmap.values()].sort((a, b) => a.t0 - b.t0);
  return { tracks, hits, chambers, towers, tMax, firstHitR: isFinite(firstHitR) ? firstHitR : undefined };
}

/** Tower base point and unit direction (physics coordinates) for a tower of this (eta, phi). */
export function towerBase(t: Tower): { base: V3; dir: V3; width: number } {
  const eta = t.ieta * ETA_TOWER;
  const phi = t.iphi * ETA_TOWER;
  const dir = dirOf(phi, eta);
  let s: number;
  let rperp: number;
  if (!t.cap) {
    const rf = t.hcal ? DET.HB_RI : DET.ECAL_RI;
    s = rf * cosh(eta);
    rperp = rf;
  } else {
    const zf = t.hcal ? DET.HE_ZI : DET.EE_ZI;
    s = zf / Math.abs(Math.tanh(eta));
    rperp = s * Math.hypot(dir[0], dir[1]);
  }
  return { base: [dir[0] * s, dir[1] * s, dir[2] * s], dir, width: Math.max(0.045, ETA_TOWER * rperp * 0.85) };
}

export const dirFromEtaPhi = dirOf;
