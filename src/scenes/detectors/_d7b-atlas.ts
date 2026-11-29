/**
 * Private helpers of det.walkthrough-muon (W7-det-b): the ATLAS barrel muon system as static three.js geometry, and the
 * muon-track physics shared by the scene. Beam axis = three.js x, up = three.js y; the muon travels in the x-y plane (azimuth 0).
 *
 * Dimensions (DET.ATLAS_*; JINST 3 S08003 and the Magnet System TDR):
 *   barrel toroid: 8 air-core racetrack coils, 25.3 m long, 9.4 m inner and 20.1 m outer diameter (r 4.7 to 10.05 m);
 *   MDT stations at r = 5, 7.5, 10 m (rounded), drawn as 5 chambers along z in each of the 8 octants (schematic tiling,
 *   chamber sizes simplified; the real barrel has small and large sectors);
 *   inner detector r < 1.1 m, EM calorimeter r 1.5-2.0 m, hadron calorimeter r 2.3-4.3 m (faint shells; lengths rounded:
 *   inner detector +-3.1 m, EM +-3.2 m, hadron barrel + extended barrel +-6.1 m).
 * Not drawn: end-cap toroids, end-cap chambers, forward calorimeters, cryostats.
 */
import type * as THREE from 'three';
import type { Stage3D } from '../shared/orbit';
import { DET } from '../../data/detectors';

type T3 = typeof THREE;

export const STATIONS = [5, 7.5, 10]; // m
export const R0 = 4.5; // m, where the field region (and the parabola) starts
export const B_T = 0.5; // T, average over the path
export const TOR_L = DET.ATLAS_TOROID_LENGTH_M.value as number;
const [TOR_D_IN, TOR_D_OUT] = DET.ATLAS_TOROID_DIAMETER_M.value as readonly [number, number];
export const TOR_RIN = TOR_D_IN / 2;
export const TOR_ROUT = TOR_D_OUT / 2;
const [ECAL_R0, ECAL_R1] = DET.ATLAS_ECAL_RADIUS_M.value as readonly [number, number];
const [HCAL_R0, HCAL_R1] = DET.ATLAS_HCAL_RADIUS_M.value as readonly [number, number];
export const ECAL_STOP = (ECAL_R0 + ECAL_R1) / 2;
export const HCAL_STOP = 3.4;

/** Curvature kappa = 0.3 B / (2 p) in 1/m (p in GeV/c, B in T). */
export const kappaOf = (p: number) => (0.3 * B_T) / (2 * p);
/** Track z(r) (m along the beam) for dip slope dz/dr, charge sign q = +-1, bend magnified by ex (1 = true). */
export const trackZ = (r: number, dip: number, kap: number, q: number, ex = 1) => dip * r - (r > R0 ? q * ex * kap * (r - R0) * (r - R0) : 0);

export interface Atlas {
  g: THREE.Group;
  /** chambers (boxes + edges) and coils, hidden in the sagitta view */
  clutter: THREE.Object3D[];
}

export function buildAtlas(T: T3, c: Stage3D['c'], dark: boolean): Atlas {
  const g = new T.Group();
  const line = new T.LineBasicMaterial({ color: c.mix(0.42) });
  const faint = new T.LineBasicMaterial({ color: c.mix(0.22) });

  // --- calorimeter / tracker shells (open cylinders about the x axis)
  const shell = (r: number, half: number, fill: number) => {
    const geo = new T.CylinderGeometry(r, r, 2 * half, 56, 1, true);
    geo.rotateZ(Math.PI / 2);
    g.add(new T.Mesh(geo, new T.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: fill, side: T.DoubleSide, depthWrite: false })));
    for (const sx of [-half, half]) {
      const pts: number[] = [];
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        pts.push(sx, r * Math.cos(a), r * Math.sin(a));
      }
      const lg = new T.BufferGeometry();
      lg.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
      g.add(new T.LineLoop(lg, faint));
    }
  };
  const fill = dark ? 0.05 : 0.045;
  shell(1.1, 3.1, fill);
  shell(ECAL_R1, 3.2, fill);
  shell(ECAL_R0, 3.2, fill * 0.6);
  shell(HCAL_R1, 6.1, fill);
  shell(HCAL_R0, 6.1, fill * 0.6);

  // --- the 8 toroid coils: rounded racetracks in planes through the beam axis, azimuth (k + 1/2) * 45 degrees
  const rc = 1.6;
  const path: [number, number][] = []; // (z, r)
  const leg = (z0: number, r0: number, z1: number, r1: number) => {
    const n = Math.max(2, Math.ceil(Math.hypot(z1 - z0, r1 - r0) / 0.5));
    for (let i = 0; i < n; i++) path.push([z0 + ((z1 - z0) * i) / n, r0 + ((r1 - r0) * i) / n]);
  };
  const arc = (cz: number, cr: number, a0: number, a1: number) => {
    for (let i = 0; i < 8; i++) {
      const a = a0 + ((a1 - a0) * i) / 8;
      path.push([cz + rc * Math.cos(a), cr + rc * Math.sin(a)]);
    }
  };
  const hl = TOR_L / 2;
  leg(-hl + rc, TOR_RIN, hl - rc, TOR_RIN);
  arc(hl - rc, TOR_RIN + rc, -Math.PI / 2, 0);
  leg(hl, TOR_RIN + rc, hl, TOR_ROUT - rc);
  arc(hl - rc, TOR_ROUT - rc, 0, Math.PI / 2);
  leg(hl - rc, TOR_ROUT, -hl + rc, TOR_ROUT);
  arc(-hl + rc, TOR_ROUT - rc, Math.PI / 2, Math.PI);
  leg(-hl, TOR_ROUT - rc, -hl, TOR_RIN + rc);
  arc(-hl + rc, TOR_RIN + rc, Math.PI, 1.5 * Math.PI);
  const clutter: THREE.Object3D[] = [];
  const coilMat = new T.MeshBasicMaterial({ color: c.mix(dark ? 0.55 : 0.5) });
  for (let k = 0; k < 8; k++) {
    const a = ((k + 0.5) / 8) * Math.PI * 2;
    const pts = path.map(([z, r]) => new T.Vector3(z, r * Math.cos(a), r * Math.sin(a)));
    const curve = new T.CatmullRomCurve3(pts, true, 'centripetal');
    const cm = new T.Mesh(new T.TubeGeometry(curve, pts.length * 2, 0.13, 6, true), coilMat);
    clutter.push(cm);
    g.add(cm);
  }

  // --- MDT stations: 5 chambers along z in each octant at each of the 3 radii (instanced boxes + merged edges)
  const NZ = 5;
  const CH_L = 4.6;
  const N = 8 * 3 * NZ;
  const boxes = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.09 : 0.11, depthWrite: false }), N);
  const m4 = new T.Matrix4();
  const q = new T.Quaternion();
  const ex = new T.Vector3(1, 0, 0);
  const corner = [-0.5, 0.5];
  const edgePairs: [number, number, number, number, number, number][] = [];
  for (const a of corner) for (const b of corner) {
    edgePairs.push([-0.5, a, b, 0.5, a, b]);
    edgePairs.push([a, -0.5, b, a, 0.5, b]);
    edgePairs.push([a, b, -0.5, a, b, 0.5]);
  }
  const edges: number[] = [];
  const v = new T.Vector3();
  let n = 0;
  for (let k = 0; k < 8; k++) {
    const az = (k / 8) * Math.PI * 2;
    q.setFromAxisAngle(ex, az);
    for (const rs of STATIONS) {
      const width = 0.55 * rs;
      for (let j = 0; j < NZ; j++) {
        const z = (j - (NZ - 1) / 2) * (CH_L + 0.4);
        const pos = new T.Vector3(z, rs * Math.cos(az), rs * Math.sin(az));
        m4.compose(pos, q, new T.Vector3(CH_L, 0.35, width));
        boxes.setMatrixAt(n++, m4);
        for (const e of edgePairs) {
          v.set(e[0], e[1], e[2]).applyMatrix4(m4);
          edges.push(v.x, v.y, v.z);
          v.set(e[3], e[4], e[5]).applyMatrix4(m4);
          edges.push(v.x, v.y, v.z);
        }
      }
    }
  }
  boxes.frustumCulled = false;
  g.add(boxes);
  clutter.push(boxes);
  const eg = new T.BufferGeometry();
  eg.setAttribute('position', new T.Float32BufferAttribute(edges, 3));
  const edgeLines = new T.LineSegments(eg, new T.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.4 }));
  g.add(edgeLines);
  clutter.push(edgeLines);

  // --- beam axis
  const ax = new T.BufferGeometry().setFromPoints([new T.Vector3(-15, 0, 0), new T.Vector3(15, 0, 0)]);
  const al = new T.Line(ax, new T.LineDashedMaterial({ color: c.mix(0.4), dashSize: 0.5, gapSize: 0.4 }));
  al.computeLineDistances();
  g.add(al);
  void line;
  return { g, clutter };
}
