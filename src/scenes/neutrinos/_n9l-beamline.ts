/**
 * LBNF beamline (Fermilab) and the DUNE far site as line drawings, plus the particle paths of one beam pulse, for nu.long-baseline.
 * Private module (leading underscore: not registered as a scene). Units: METRES, local frame: x horizontal toward the far detector,
 * y up, origin at the target (the scene places the group on the Earth model with scale 0.001).
 *
 * Numbers (NU in src/data/neutrinos.ts): beam pitched 5.8° down (LBNF_PITCH_DEG; the primary beam climbs a 15 % incline into the
 * 18.3 m embankment, apex about 9 m above grade, and descends at 10 % to the target near grade); target chase 27 m, decay pipe
 * 194 m long and 4 m wide (LBNF_DECAY_PIPE_M), absorber at its end; near-detector hall at 574 m (LBNF_ND_M), which the 5.8° axis
 * reaches about 58 m below the target. Far site: the 4,850 ft level, 1,478 m down (DUNE_LEVEL_M), two detector caverns about
 * 152 × 20 × 27 m (DUNE_CAVERN_M).
 * Schematic: horn shapes and positions (only the lengths of horns A and B are from the design), the 1.5 m target drawn 10 cm thick,
 * the absorber block and the near-detector hall outline, the embankment outline.
 * Pulse: pions from the target with p 2–10 GeV and p_T about 0.35 GeV/c; horns make the right-sign pions parallel and throw out the
 * others; decay length γcτ = 7.8 m × p/m_π; muons lose about 1.5 m per GeV in the absorber and rock; neutrino angle ~ 1/γ.
 */
import type * as THREE_NS from 'three';
import type { V3 } from '../shared/orbit';
import { NU } from '../../data/neutrinos';
import { mulberry32 } from '../shared/canvas2d';
import { segs, circlePts, boxEdges, expo, gauss } from './_n7a-common';

type T3 = typeof THREE_NS;

export const PITCH = (NU.LBNF_PITCH_DEG.value * Math.PI) / 180;
export const [PIPE_L, PIPE_D] = NU.LBNF_DECAY_PIPE_M.value;
export const CHASE = 27;
export const PIPE_END = CHASE + PIPE_L; // 221 m
export const ND_S = NU.LBNF_ND_M.value;
export const HILL = NU.LBNF_HILL_M.value;
const [HORN_A, HORN_B] = NU.LBNF_HORNS_M.value;
export const HORNS = [
  { s0: 0, s1: HORN_A, r: 0.35 },
  { s0: 3.0, s1: 3.0 + HORN_B, r: 0.6 },
  { s0: 17.5, s1: 20.0, r: 0.75 },
];
const CA = Math.cos(PITCH);
const SA = Math.sin(PITCH);
/** Beam frame (s along the axis, a up-ish, b across) -> local metres. */
export const B = (s: number, a = 0, b = 0): V3 => [s * CA + a * SA, -s * SA + a * CA, b];
export const ABS_S = [PIPE_END, PIPE_END + 11] as const;
const ND_C = B(ND_S);
export const ND_POS: V3 = ND_C;
export const ND_HALL = { x0: ND_C[0] - 32, x1: ND_C[0] + 44, y0: ND_C[1] - 8, y1: ND_C[1] + 14, z0: -11, z1: 11 };
export const APEX: V3 = [-91, 9.1, 0];

const polyline = (p: V3[]) => {
  const out: number[] = [];
  for (let i = 1; i < p.length; i++) out.push(...p[i - 1], ...p[i]);
  return out;
};
/** Hollow cylinder along the beam axis: rings + four lines. */
function tube(s0: number, s1: number, r: number, rings: number): number[] {
  const out: number[] = [];
  const u: V3 = [SA, CA, 0];
  const w: V3 = [0, 0, 1];
  for (let i = 0; i <= rings; i++) out.push(...circlePts(B(s0 + ((s1 - s0) * i) / rings), u, w, r, 28));
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    out.push(...B(s0, r * Math.cos(a), r * Math.sin(a)), ...B(s1, r * Math.cos(a), r * Math.sin(a)));
  }
  return out;
}
/** Box aligned with the beam axis: s0..s1, half sizes ha (up), hb (across). */
function beamBox(s0: number, s1: number, ha: number, hb: number): number[] {
  const c = [B(s0, -ha, -hb), B(s1, -ha, -hb), B(s1, ha, -hb), B(s0, ha, -hb), B(s0, -ha, hb), B(s1, -ha, hb), B(s1, ha, hb), B(s0, ha, hb)];
  const e = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
  return e.flatMap((i) => c[i]);
}

export interface BeamlineParts {
  group: THREE_NS.Group;
  /** Materials whose opacity the scene may change separately. */
  pipeFill: THREE_NS.Mesh;
}

export function buildBeamline(T: T3, c: { fg: THREE_NS.Color; accent: THREE_NS.Color; accent2: THREE_NS.Color; mix(k: number): THREE_NS.Color }, dark: boolean): BeamlineParts {
  const g = new T.Group();
  // ground: a grid at grade
  const gp: number[] = [];
  for (let x = -300; x <= 650; x += 50) gp.push(x, 0, -100, x, 0, 100);
  for (let z = -100; z <= 100; z += 50) gp.push(-300, 0, z, 650, 0, z);
  g.add(segs(T, gp, c.fg, dark ? 0.12 : 0.1));
  // embankment outline (schematic trapezoid, 18.3 m high)
  const hill: V3[] = [[-300, 0, 0], [-205, HILL, 0], [5, HILL, 0], [60, 0, 0]];
  const hp: number[] = [];
  for (const z of [-40, 40]) hp.push(...polyline(hill.map((p) => [p[0], p[1], z] as V3)));
  for (const p of hill) hp.push(p[0], p[1], -40, p[0], p[1], 40);
  g.add(segs(T, hp, c.fg, 0.28));
  // primary proton beam: up a 15 % incline to the apex, down 10 % to the target
  g.add(segs(T, polyline([[-218, -10, 0], APEX, [0, 0, 0]]), c.fg, 0.55));
  // target chase walls, target, horns
  g.add(segs(T, beamBox(-1.5, CHASE, 1.6, 1.4), c.fg, 0.3));
  g.add(segs(T, tube(-0.5, 1.0, 0.05, 2), c.accent2, 0.95));
  for (const h of HORNS) g.add(segs(T, tube(h.s0, h.s1, h.r, 4), c.accent, 0.8));
  // decay pipe
  g.add(segs(T, tube(CHASE, PIPE_END, PIPE_D / 2, 10), c.fg, 0.4));
  const pipeFill = new T.Mesh(
    new T.CylinderGeometry(PIPE_D / 2, PIPE_D / 2, PIPE_L, 24, 1, true),
    new T.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: dark ? 0.06 : 0.05, depthWrite: false, side: T.DoubleSide }),
  );
  const mid = B(CHASE + PIPE_L / 2);
  pipeFill.position.set(mid[0], mid[1], mid[2]);
  pipeFill.rotation.z = Math.PI / 2 - PITCH; // cylinder axis (y) -> beam axis
  g.add(pipeFill);
  // absorber
  g.add(segs(T, beamBox(ABS_S[0], ABS_S[1], 3, 3), c.fg, 0.6));
  // near-detector hall (level), shaft, and the detectors: ND-LAr (7 m across, 3 m high, 5 m along), muon spectrometer, SAND
  const H = ND_HALL;
  g.add(segs(T, boxEdges(H.x0, H.x1, H.y0, H.y1, H.z0, H.z1), c.fg, 0.4));
  g.add(segs(T, boxEdges(H.x0 + 4, H.x0 + 14, H.y1, 0, -5, 5), c.fg, 0.22));
  const [nx, ny] = ND_C;
  g.add(segs(T, boxEdges(nx - 2.5, nx + 2.5, ny - 1.5, ny + 1.5, -3.5, 3.5), c.accent, 0.9));
  g.add(segs(T, boxEdges(nx + 4, nx + 11, ny - 2.5, ny + 2.5, -3.8, 3.8), c.fg, 0.6));
  const sc = nx + 24;
  g.add(segs(T, [...circlePts([sc, ny, -2.2], [1, 0, 0], [0, 1, 0], 2, 24), ...circlePts([sc, ny, 2.2], [1, 0, 0], [0, 1, 0], 2, 24)], c.fg, 0.6));
  // the beam axis beyond the target, dashed by short pieces
  const ax: number[] = [];
  for (let s = PIPE_END + 11; s < 700; s += 12) ax.push(...B(s), ...B(Math.min(700, s + 6)));
  g.add(segs(T, ax, c.fg, 0.25));
  return { group: g, pipeFill };
}

/** The far site: surface, rock column with a depth ruler, the two detector caverns and the utility cavern. */
export function buildFarSite(T: T3, c: { fg: THREE_NS.Color; accent: THREE_NS.Color; accent2: THREE_NS.Color }, dark: boolean): THREE_NS.Group {
  const g = new T.Group();
  const D = NU.DUNE_LEVEL_M.value;
  const [CL, CW] = NU.DUNE_CAVERN_M.value;
  g.add(segs(T, boxEdges(-700, 700, 0, 0, -450, 450), c.fg, 0.3));
  g.add(segs(T, boxEdges(-300, 300, -D - 120, 0, -200, 200), c.fg, 0.3));
  const r: number[] = [];
  for (let d = 0; d <= D; d += 100) r.push(300, -d, 200, 300 + (d % 500 === 0 ? 40 : 18), -d, 200);
  g.add(segs(T, r, c.fg, 0.55));
  const y0 = -D - 13.5;
  for (const z of [-42, 42]) g.add(segs(T, boxEdges(-CL / 2, CL / 2, y0, y0 + 27, z - CW / 2, z + CW / 2), c.accent, 0.95));
  g.add(segs(T, boxEdges(-95, 95, y0, y0 + 11, -10, 10), c.fg, 0.4));
  // shafts to the surface
  g.add(segs(T, [-110, 0, 0, -110, y0 + 27, 0, -150, 0, 0, -150, y0 + 27, 0], c.fg, dark ? 0.25 : 0.2));
  return g;
}

// ------------------------------------------------------------------------------------------------ one pulse

export type TrackKind = 'p' | 'piR' | 'piW' | 'mu' | 'nu';
export interface Track {
  kind: TrackKind;
  pts: V3[];
  cum: number[];
  /** Path length (m, "light metres") at which the track starts: the clock of the pulse. */
  t0: number;
}

const mk = (kind: TrackKind, pts: V3[], t0: number): Track => {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  return { kind, pts, cum, t0 };
};

/** Pions of one pulse (right sign = focused), their muons and neutrinos. `nPi` pions. */
export function makePulse(seed: number, nPi: number): Track[] {
  const rnd = mulberry32(seed);
  const out: Track[] = [];
  const pp: V3[] = [[-218, -10, 0], APEX, [0, 0, 0]];
  const pTr = mk('p', pp, 0);
  pTr.t0 = -pTr.cum[pTr.cum.length - 1];
  out.push(pTr);
  const MPI = 0.1396;
  for (let i = 0; i < nPi; i++) {
    const right = rnd() < 0.55;
    const p = 2 * Math.pow(5, rnd()); // 2–10 GeV/c
    const pt = Math.min(0.9, 0.35 * Math.sqrt(-Math.log(1 - rnd() * 0.98)));
    const th0 = pt / p;
    const ph = rnd() * Math.PI * 2;
    const cp = Math.cos(ph);
    const sp = Math.sin(ph);
    const s0 = -0.5 + rnd() * 1.5;
    const sf = 2.2 + rnd() * 3.8; // where the horns turn it
    const rf = th0 * (sf - s0);
    const P = (s: number, r: number) => B(s, r * cp, r * sp);
    if (!right) {
      // thrown outward until it hits the chase wall (r about 1.5 m) or, if it gets that far, the pipe wall
      const th1 = th0 * 2.4 + 0.04;
      const rw = 1.5;
      const sw = sf + (rw - rf) / th1;
      out.push(mk('piW', [P(s0, 0), P(sf, rf), P(sw, rw)], 0));
      continue;
    }
    const th1 = th0 * (0.04 + 0.1 * rnd()) * (rnd() < 0.5 ? -1 : 1);
    const lam = (7.8 * p) / MPI;
    const sd = sf + expo(rnd, lam);
    const rAt = (s: number) => rf + th1 * (s - sf);
    if (sd >= PIPE_END) {
      out.push(mk('piR', [P(s0, 0), P(sf, rf), P(PIPE_END + 1.5, rAt(PIPE_END + 1.5))], 0));
      continue;
    }
    const pi = mk('piR', [P(s0, 0), P(sf, rf), P(sd, rAt(sd))], 0);
    out.push(pi);
    const tD = pi.cum[pi.cum.length - 1];
    const vtx = P(sd, rAt(sd));
    // muon: carries 57–100 % of the pion energy, nearly forward; stops in the absorber and the rock behind it
    const emu = p * (0.57 + 0.43 * rnd());
    const gam = p / MPI;
    const thm = th1 + (gauss(rnd) * 0.3) / gam;
    const sEnd = Math.max(sd + 2, PIPE_END) + emu * 1.5;
    out.push(mk('mu', [vtx, P(sEnd, rAt(sd) + thm * (sEnd - sd))], tD));
    // neutrino: angle about 1/γ, straight on through the rock and the near detector
    const thn = (Math.sqrt(-Math.log(1 - rnd() * 0.95)) * 0.9) / gam;
    const pn = rnd() * Math.PI * 2;
    const end = 700;
    const r1 = rAt(sd);
    const ex = (end - sd) * thn;
    out.push(mk('nu', [vtx, B(end, r1 * cp + ex * Math.cos(pn), r1 * sp + ex * Math.sin(pn))], tD));
  }
  return out;
}

/** Point along a track at path length l (clamped to its ends). */
export function trackAt(t: Track, l: number): V3 {
  const c = t.cum;
  const L = c[c.length - 1];
  const x = Math.max(0, Math.min(L, l));
  let i = 1;
  while (i < c.length - 1 && c[i] < x) i++;
  const a = t.pts[i - 1];
  const b = t.pts[i];
  const u = c[i] > c[i - 1] ? (x - c[i - 1]) / (c[i] - c[i - 1]) : 1;
  return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
}
