/**
 * Geometry of the KATRIN beamline for nu.katrin (private helper, track W9-katrin).
 * Units: metres; the beam runs along +x from the rear wall (x = 0) to the focal-plane detector (x ≈ 64); y up.
 * Sizes from NU.KATRIN_* (src/data/neutrinos.ts); positions along the beam are approximate (total about 70 m with the
 * detector platform). The transport section's chicanes (20° and 15° bends) are drawn in the horizontal plane.
 * Not drawn: rear-section internals, cryostats' service towers, the electron gun, the monitor spectrometer, the halls.
 */
import type * as THREE_NS from 'three';
import { NU } from '../../data/neutrinos';
import { segs, circlePts } from './_n7a-common';
import type { V3 } from '../shared/orbit';

type T3 = typeof THREE_NS;
const nv = (k: keyof typeof NU, i = 0) => {
  const v = NU[k].value;
  return typeof v === 'number' ? v : v[i];
};

export const WGTS_L = nv('KATRIN_WGTS_M', 0);
export const WGTS_R = nv('KATRIN_WGTS_M', 1) / 2;
export const MS_L = nv('KATRIN_MS_M', 0);
export const MS_R = nv('KATRIN_MS_M', 1) / 2;
export const PS_L = nv('KATRIN_PS_M', 0);
export const PS_R = nv('KATRIN_PS_M', 1) / 2;
export const FLUX = nv('KATRIN_FLUX_TCM2') * 1e-4; // T m²
export const FPD_R = 0.045; // sensitive radius, m

// positions along the beam (m), approximate
export const X = {
  rear0: 0,
  rear1: 1.5,
  wgts0: 1.5, // cryostat
  tube0: 4.5, // 10 m beam tube
  tube1: 4.5 + WGTS_L,
  wgts1: 17.5,
  dps0: 17.5,
  dps1: 24.0,
  cps0: 24.0,
  cps1: 31.0,
  ps0: 32.0,
  ps1: 32.0 + PS_L,
  ms0: 37.0,
  ms1: 37.0 + MS_L,
  pinch: 61.6,
  detMag: 63.4,
  fpd: 63.9,
  det1: 66.0,
};
export const MS_C = (X.ms0 + X.ms1) / 2;
export const PS_C = (X.ps0 + X.ps1) / 2;
const MS_CONE = (MS_L - 10) / 2;

/** Chicane offset of the beam axis (z) in the transport section. */
const DPS_K = [17.5, 18.8, 20.1, 21.4, 22.7, 24.0]; // kinks between the five DPS magnets
const CPS_K = [24.0, 25.4, 26.8, 28.2, 29.6, 31.0];
const chicane = (x: number, ks: number[], amp: number) => {
  for (let i = 1; i < ks.length; i++) {
    if (x <= ks[i]) {
      const u = (x - ks[i - 1]) / (ks[i] - ks[i - 1]);
      const a = i % 2 ? 0 : amp; // zig-zag
      const b = i % 2 ? amp : 0;
      return a + (b - a) * u;
    }
  }
  return 0;
};
export function axisZ(x: number) {
  if (x > DPS_K[0] && x < DPS_K[DPS_K.length - 1]) return chicane(x, DPS_K, 0.23); // ≈ 20° bends (drawn)
  if (x > CPS_K[0] && x < CPS_K[CPS_K.length - 1]) return chicane(x, CPS_K, 0.18); // ≈ 15° bends
  return 0;
}
export const DPS_KINKS = DPS_K.slice(1, -1);
export const CPS_KINKS = CPS_K.slice(1, -1);

/** Magnetic field on the axis (T): log-interpolated key points (as operated; shape schematic between them). */
const BK: [number, number][] = [
  [0, 1.2],
  [1.5, 2.5],
  [X.tube0, 2.5],
  [X.tube1, 2.5],
  [X.dps0, 2.5],
  [X.cps1, 2.5],
  [X.ps0, 3.1],
  [PS_C, 0.016],
  [X.ps1, 3.1],
  [36.3, 4.2], // magnet between the spectrometers
  [X.ms0 + 1.5, 0.05],
  [X.ms0 + 5, 0.006],
  [MS_C - 3, 0.0009],
  [MS_C, 6.3e-4],
  [MS_C + 3, 0.0009],
  [X.ms1 - 5, 0.006],
  [X.ms1 - 1.0, 0.08],
  [X.pinch, 4.2],
  [X.detMag, 2.5],
  [X.fpd, 2.4],
  [X.det1, 1.0],
];
export function Bx(x: number) {
  if (x <= BK[0][0]) return BK[0][1];
  for (let i = 1; i < BK.length; i++) {
    if (x <= BK[i][0]) {
      const u = (x - BK[i - 1][0]) / (BK[i][0] - BK[i - 1][0]);
      const s = u * u * (3 - 2 * u);
      return Math.exp(Math.log(BK[i - 1][1]) + s * (Math.log(BK[i][1]) - Math.log(BK[i - 1][1])));
    }
  }
  return BK[BK.length - 1][1];
}
/** Retarding potential along the axis as a fraction of the full voltage (main spectrometer only). */
export const Ux = (x: number) => Math.exp(-(((x - MS_C) / 6) ** 4));
/** Radius of the transported flux tube (m). */
export const fluxR = (x: number) => Math.sqrt(FLUX / (Math.PI * Bx(x)));

/** Point on the field line that starts at fraction rho (0..1) of the flux-tube radius, azimuth phi. */
export function fieldPoint(x: number, rho: number, phi: number): V3 {
  const r = fluxR(x) * rho;
  return [x, r * Math.sin(phi), axisZ(x) + r * Math.cos(phi)];
}

// ------------------------------------------------------------------------------------------------ builders

function lathe(T: T3, prof: [number, number][], x0: number, color: THREE_NS.Color, opacity: number, rings: number[], nLong = 16) {
  // wireframe of a body of revolution about the x axis: profile = [dx, r]
  const g = new T.Group();
  const pts: number[] = [];
  for (const dx of rings) {
    let r = 0;
    for (let i = 1; i < prof.length; i++) if (dx <= prof[i][0]) {
      const u = (dx - prof[i - 1][0]) / Math.max(1e-6, prof[i][0] - prof[i - 1][0]);
      r = prof[i - 1][1] + u * (prof[i][1] - prof[i - 1][1]);
      break;
    }
    pts.push(...circlePts([x0 + dx, 0, 0], [0, 1, 0], [0, 0, 1], r, 64));
  }
  for (let k = 0; k < nLong; k++) {
    const a = (k / nLong) * Math.PI * 2;
    for (let i = 1; i < prof.length; i++) {
      const [d0, r0] = prof[i - 1];
      const [d1, r1] = prof[i];
      pts.push(x0 + d0, r0 * Math.sin(a), r0 * Math.cos(a), x0 + d1, r1 * Math.sin(a), r1 * Math.cos(a));
    }
  }
  g.add(segs(T, pts, color, opacity));
  // a faint skin so the body reads as a solid in light mode too
  const lp = prof.map(([d, r]) => new T.Vector2(r, d));
  const skin = new T.Mesh(new T.LatheGeometry(lp, 64), new T.MeshBasicMaterial({ color, transparent: true, opacity: opacity * 0.12, side: T.DoubleSide, depthWrite: false }));
  skin.rotation.z = -Math.PI / 2;
  skin.position.x = x0;
  g.add(skin);
  return g;
}

function solenoid(T: T3, x: number, z: number, len: number, r: number, color: THREE_NS.Color, opacity: number) {
  const m = new T.Mesh(new T.CylinderGeometry(r, r, len, 32, 1, true), new T.MeshBasicMaterial({ color, transparent: true, opacity, side: T.DoubleSide, depthWrite: false }));
  m.rotation.z = Math.PI / 2;
  m.position.set(x, 0, z);
  const e = segs(T, [...circlePts([x - len / 2, 0, z], [0, 1, 0], [0, 0, 1], r, 32), ...circlePts([x + len / 2, 0, z], [0, 1, 0], [0, 0, 1], r, 32)], color, Math.min(1, opacity * 3));
  const g = new T.Group();
  g.add(m, e);
  return g;
}

export interface Beamline {
  group: THREE_NS.Group;
  /** Field lines (fade with state). */
  lines: THREE_NS.LineSegments;
  /** The analysing plane disc (opacity = barrier). */
  plane: THREE_NS.Mesh;
  planeRing: THREE_NS.LineSegments;
  tube: THREE_NS.Mesh;
  /** Pump ports (positions) for the transport view. */
  ports: V3[];
}

export function buildBeamline(T: T3, c: { fg: THREE_NS.Color; accent: THREE_NS.Color; accent2: THREE_NS.Color; mix(k: number): THREE_NS.Color }, dark: boolean): Beamline {
  const group = new T.Group();
  const body = c.mix(dark ? 0.55 : 0.6);
  const mag = c.mix(dark ? 0.45 : 0.5);
  const op = dark ? 0.55 : 0.6;
  // rear section
  group.add(lathe(T, [[0, 0.35], [X.rear1 - X.rear0, 0.35]], X.rear0, body, op * 0.8, [0, X.rear1 - X.rear0], 8));
  // WGTS cryostat (outer, approximate radius 0.75 m) and its 10 m beam tube
  group.add(lathe(T, [[0, 0.5], [0.6, 0.75], [X.wgts1 - X.wgts0 - 0.6, 0.75], [X.wgts1 - X.wgts0, 0.5]], X.wgts0, body, op * 0.55, [0, 0.6, 4, 8, 12, X.wgts1 - X.wgts0 - 0.6, X.wgts1 - X.wgts0], 12));
  const tube = new T.Mesh(new T.CylinderGeometry(WGTS_R, WGTS_R, WGTS_L, 32, 1, true), new T.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.35 : 0.3, side: T.DoubleSide, depthWrite: false }));
  tube.rotation.z = Math.PI / 2;
  tube.position.x = (X.tube0 + X.tube1) / 2;
  group.add(tube);
  group.add(segs(T, [...circlePts([X.tube0, 0, 0], [0, 1, 0], [0, 0, 1], WGTS_R, 24), ...circlePts([X.tube1, 0, 0], [0, 1, 0], [0, 0, 1], WGTS_R, 24)], c.accent2, 0.8));
  // WGTS superconducting magnets (schematic rings along the cryostat)
  for (let i = 0; i < 7; i++) group.add(solenoid(T, X.tube0 + 0.7 + i * 1.43, 0, 1.0, 0.22, mag, 0.12));
  const ports: V3[] = [];
  // pump ports at the tube ends
  for (const x of [X.tube0 - 0.6, X.tube1 + 0.6]) {
    ports.push([x, -0.5, 0]);
    group.add(solenoid(T, x, 0, 0.5, 0.12, body, 0.15));
  }
  // DPS + CPS: magnets at the chicane segments, beam tube along the kinked axis
  const tubePts: number[] = [];
  for (let x = X.dps0; x < X.cps1; x += 0.1) tubePts.push(x, 0, axisZ(x), x + 0.1, 0, axisZ(x + 0.1));
  group.add(segs(T, tubePts, c.fg, 0.55));
  const seg = (ks: number[]) => ks.slice(1).map((k, i) => (ks[i] + k) / 2);
  for (const xm of seg(DPS_K)) group.add(solenoid(T, xm, axisZ(xm), 1.0, 0.22, mag, 0.16));
  for (const xm of seg(CPS_K)) group.add(solenoid(T, xm, axisZ(xm), 1.1, 0.2, mag, 0.16));
  // DPS turbo-pump ports at the kinks (vertical stubs)
  for (const xk of DPS_KINKS) {
    const z = axisZ(xk);
    group.add(segs(T, [xk, 0, z, xk, -0.7, z, ...circlePts([xk, -0.7, z], [1, 0, 0], [0, 0, 1], 0.15, 20)], body, 0.8));
    ports.push([xk, -0.7, z]);
  }
  // CPS cryostat outline
  group.add(lathe(T, [[0, 0.45], [X.cps1 - X.cps0, 0.45]], X.cps0, body, op * 0.45, [0, X.cps1 - X.cps0], 8));
  // pre-spectrometer: cylinder + cones, 3.4 m × 1.7 m
  group.add(lathe(T, [[0, 0.1], [0.6, PS_R], [PS_L - 0.6, PS_R], [PS_L, 0.1]], X.ps0, body, op, [0.6, PS_L / 2, PS_L - 0.6], 16));
  group.add(solenoid(T, X.ps0 - 0.3, 0, 0.5, 0.25, mag, 0.2), solenoid(T, X.ps1 + 0.3, 0, 0.5, 0.25, mag, 0.2));
  group.add(solenoid(T, 36.3, 0, 0.6, 0.3, mag, 0.2)); // between the spectrometers
  // main spectrometer: 10 m cylinder + two cones, 23.3 m long, 9.8 m across
  group.add(lathe(T, [[0, 0.5], [MS_CONE, MS_R], [MS_CONE + 10, MS_R], [MS_L, 0.5]], X.ms0, body, op, [MS_CONE * 0.5, MS_CONE, MS_CONE + 2.5, MS_CONE + 5, MS_CONE + 7.5, MS_CONE + 10, MS_CONE + 10 + MS_CONE * 0.5], 24));
  // air coils (approximate: 14 rings of 12.6 m diameter)
  const coil: number[] = [];
  for (let i = 0; i < 14; i++) coil.push(...circlePts([X.ms0 + 1.4 + (i * (MS_L - 2.8)) / 13, 0, 0], [0, 1, 0], [0, 0, 1], 6.3, 72));
  group.add(segs(T, coil, c.fg, dark ? 0.16 : 0.2));
  // pinch and detector magnets, detector housing
  group.add(solenoid(T, X.pinch, 0, 0.6, 0.3, mag, 0.22), solenoid(T, X.detMag, 0, 0.8, 0.35, mag, 0.2));
  group.add(lathe(T, [[0, 0.25], [X.det1 - X.fpd + 0.5, 0.25]], X.fpd - 0.5, body, op * 0.5, [0, X.det1 - X.fpd + 0.5], 8));

  // analysing plane (barrier) disc
  const plane = new T.Mesh(new T.CircleGeometry(MS_R * 0.98, 64), new T.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.12, side: T.DoubleSide, depthWrite: false }));
  plane.rotation.y = Math.PI / 2;
  plane.position.x = MS_C;
  group.add(plane);
  const planeRing = segs(T, circlePts([MS_C, 0, 0], [0, 1, 0], [0, 0, 1], MS_R * 0.98, 96), c.accent, 0.8);
  group.add(planeRing);

  // field lines of the flux tube
  const lp: number[] = [];
  const NL = 10;
  for (let k = 0; k < NL; k++) {
    const phi = (k / NL) * Math.PI * 2;
    let prev = fieldPoint(0.2, 0.95, phi);
    for (let x = 0.3; x <= X.fpd + 0.001; x += 0.1) {
      const p = fieldPoint(x, 0.95, phi);
      lp.push(...prev, ...p);
      prev = p;
    }
  }
  const lines = segs(T, lp, c.accent, dark ? 0.32 : 0.4);
  group.add(lines);
  return { group, lines, plane, planeRing, tube, ports };
}

// ------------------------------------------------------------------------------------------------ detectors

export interface PixelDisc {
  group: THREE_NS.Group;
  /** Set the colour of one pixel (call commit after). */
  set(i: number, col: THREE_NS.Color): void;
  commit(): void;
  /** Pixel index hit by a point at radius fraction rho (0..1) and azimuth phi. */
  pixelAt(rho: number, phi: number): number;
  /** Centre (y, z offsets in m) of pixel i. */
  centre(i: number): [number, number];
  n: number;
}

/** The KATRIN focal-plane detector: 148 pixels (4 bull's eye + 12 rings × 12), equal area, in the y–z plane at x. */
export function buildFPD(T: T3, x: number, base: THREE_NS.Color, edge: THREE_NS.Color): PixelDisc {
  const N = 148;
  const ringR = (k: number) => FPD_R * Math.sqrt((4 + 12 * k) / N); // outer radius of ring k (k=0: bull's eye)
  const pos: number[] = [];
  const col: number[] = [];
  const ranges: [number, number][] = [];
  const cents: [number, number][] = [];
  const lines: number[] = [];
  const add = (r0: number, r1: number, a0: number, a1: number) => {
    const start = pos.length / 3;
    const n = 6;
    for (let j = 0; j < n; j++) {
      const b0 = a0 + ((a1 - a0) * j) / n;
      const b1 = a0 + ((a1 - a0) * (j + 1)) / n;
      const P = (r: number, a: number) => [x, r * Math.sin(a), r * Math.cos(a)];
      const q = [P(r0, b0), P(r1, b0), P(r1, b1), P(r0, b0), P(r1, b1), P(r0, b1)];
      for (const v of q) {
        pos.push(...v);
        col.push(base.r, base.g, base.b);
      }
    }
    ranges.push([start, pos.length / 3]);
    const am = (a0 + a1) / 2;
    const rm = (r0 + r1) / 2;
    cents.push([rm * Math.sin(am), rm * Math.cos(am)]);
    lines.push(x + 1e-4, r0 * Math.sin(a0), r0 * Math.cos(a0), x + 1e-4, r1 * Math.sin(a0), r1 * Math.cos(a0));
  };
  for (let q = 0; q < 4; q++) add(0, ringR(0), (q * Math.PI) / 2, ((q + 1) * Math.PI) / 2);
  for (let k = 1; k <= 12; k++) for (let s = 0; s < 12; s++) add(ringR(k - 1), ringR(k), (s * Math.PI) / 6, ((s + 1) * Math.PI) / 6);
  for (let k = 0; k <= 12; k++) lines.push(...circlePts([x + 1e-4, 0, 0], [0, 1, 0], [0, 0, 1], ringR(k), 72));
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  const colAttr = new T.Float32BufferAttribute(col, 3);
  geo.setAttribute('color', colAttr);
  const mesh = new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, opacity: 1 }));
  const group = new T.Group();
  group.add(mesh, segs(T, lines, edge, 0.7));
  // wafer outline (125 mm)
  group.add(segs(T, circlePts([x, 0, 0], [0, 1, 0], [0, 0, 1], 0.0625, 72), edge, 0.5));
  return {
    group,
    n: N,
    set(i, c) {
      const [a, b] = ranges[i];
      for (let v = a; v < b; v++) colAttr.setXYZ(v, c.r, c.g, c.b);
    },
    commit() {
      colAttr.needsUpdate = true;
    },
    pixelAt(rho, phi) {
      const a = Math.min(0.9999, rho * rho);
      const p = (((phi % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI));
      if (a < 4 / N) return Math.floor(p / (Math.PI / 2));
      const k = Math.min(11, Math.floor((a * N - 4) / 12));
      return 4 + k * 12 + Math.floor(p / (Math.PI / 6));
    },
    centre(i) {
      return cents[i];
    },
  };
}

/** TRISTAN (approximate layout): 9 silicon-drift-detector modules of 166 hexagonal pixels, 3 × 3, in the y–z plane. */
export function buildTristan(T: T3, x: number, base: THREE_NS.Color, edge: THREE_NS.Color) {
  const pitch = 0.003; // hexagon spacing (approximate)
  const modW = 0.042;
  const centres: [number, number][] = [];
  // 166 hex positions closest to the module centre
  const cand: [number, number][] = [];
  for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) cand.push([pitch * (i + (j % 2 ? 0.5 : 0)), pitch * j * 0.866]);
  cand.sort((a, b) => Math.max(Math.abs(a[0]), Math.abs(a[1])) - Math.max(Math.abs(b[0]), Math.abs(b[1])) || a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));
  const hex = cand.slice(0, 166);
  for (let my = -1; my <= 1; my++) for (let mz = -1; mz <= 1; mz++) for (const [a, b] of hex) centres.push([my * modW + b, mz * modW + a]);
  const n = centres.length;
  const m = new T.InstancedMesh(new T.CircleGeometry(pitch * 0.5, 6), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide, transparent: true, opacity: 1 }), n);
  const mm = new T.Matrix4();
  const rot = new T.Matrix4().makeRotationY(Math.PI / 2);
  for (let i = 0; i < n; i++) {
    mm.copy(rot);
    mm.setPosition(x, centres[i][0], centres[i][1]);
    m.setMatrixAt(i, mm);
    m.setColorAt(i, base);
  }
  m.frustumCulled = false;
  const group = new T.Group();
  const out: number[] = [];
  for (let my = -1; my <= 1; my++) for (let mz = -1; mz <= 1; mz++) {
    const y0 = my * modW - modW * 0.47;
    const y1 = my * modW + modW * 0.47;
    const z0 = mz * modW - modW * 0.47;
    const z1 = mz * modW + modW * 0.47;
    out.push(x, y0, z0, x, y1, z0, x, y1, z0, x, y1, z1, x, y1, z1, x, y0, z1, x, y0, z1, x, y0, z0);
  }
  group.add(m, segs(T, out, edge, 0.6));
  return {
    group,
    n,
    set(i: number, c: THREE_NS.Color) {
      m.setColorAt(i, c);
    },
    commit() {
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    },
    /** nearest pixel to (y, z) */
    pixelNear(y: number, z: number) {
      let best = 0;
      let bd = Infinity;
      for (let i = 0; i < n; i++) {
        const d = (centres[i][0] - y) ** 2 + (centres[i][1] - z) ** 2;
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      return best;
    },
    halfSize: modW * 1.5,
  };
}
