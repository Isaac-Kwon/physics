/**
 * hi.walkthrough-collider — P9 walkthrough of the ALICE central barrel as a rotatable 3D figure (wave 7).
 * Geometry to scale (src/data/heavy-ion.ts, ALICE_*): beam pipe r = 19 mm; ITS2 = 7 layers of staves at r = 22.4 … 391.8 mm
 * (12 … 48 staves, inner/middle/outer stave lengths 0.27 / 0.84 / 1.48 m); TPC r = 0.85–2.5 m, 5 m long, central electrode at
 * z = 0, 18 readout sectors per end plate (inner/outer chambers split at 1.33 m), 159 pad rows; TRD r = 2.9–3.68 m (18 supermodules);
 * TOF r = 3.7–3.99 m (18 supermodules, 7.4 m long); L3 solenoid: octagon, inner radius 5.75 m, 12.1 m long, B = 0.5 T along z
 * (three faces left out as a cutaway).
 * Event: a seeded central Pb–Pb collision. ALICE measures dNch/deta ≈ 1943 (0–5 %, 5.02 TeV), i.e. ≈ 3500 charged tracks in
 * |eta| < 0.9; 520 × ctx.quality of them are drawn (stated in the HUD). Species pi : K : p = 80 : 13 : 7, p_T ~ Gamma(2) with
 * the measured mean p_T per species (0.52 / 0.87 / 1.33 GeV/c), eta uniform in |eta| < 0.9, random charge.
 * Every track is an exact helix: transverse circle R = p_T / (0.3 B) [m, GeV/c, T], z = s sinh(eta), flight time = path / (beta c).
 * The highlighted tracks are the 2D figure's circles: A (p_T 0.6, phi 38°, +, proton by default; cot(theta) = 0.55),
 * STIFF (1.5, −28°, +), SOFT (0.3, 168°, −). Secondary vertex: a K0S -> pi+ pi- decaying 10 mm from the collision (inside the
 * beam pipe); impact parameters computed from the daughter helices.
 * Hits are true intersections with the layer radii (ITS within each layer's length, TOF at r = 3.7 m within |z| < 3.7 m).
 * TPC: track A ionises at each of the 159 pad-row radii; each cluster drifts along z to the nearer end plate at v_d = 2.7 cm/µs
 * (t = (2.5 m − |z|) / v_d, up to ≈ 92 µs; shown slowed down, the clock gives physical time). Cluster size ~ sqrt(charge),
 * charge = Landau-like tail × dE/dx of the species (simplified Bethe–Bloch from widgets/_physics).
 * Identity insets: dE/dx (smeared 6.5 %) and beta (TOF, sigma_t = 80 ps) vs p for every drawn track that reaches the detector.
 * Exaggerated: hit dots, TOF pads (×2) and drift clusters are drawn larger than real; drift is slowed ~10^7 times.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp, approach } from '../shared/canvas2d';
import { createStage3D, type OrbitPose } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot, type Rect } from '../shared/plot';
import { drawRichLabel } from '../shared/math-label';
import { HI } from '../../data/heavy-ion';
import { dEdx, betaOf } from '../../components/widgets/_physics';
import { dprCap } from '../../lib/device';
import { trackLines, fatTrack, overlay, pxPerMetre, scaleBar, fmtLen, viridisFor, gamma2, segLines, pointAt, type TrackPath, type P3 } from './_hi7-common';

const STATES = ['birth', 'pixels', 'curvature', 'tpc-drift', 'tof', 'identity', 'pid-trick'] as const;
type St = (typeof STATES)[number];

const B = HI.B_FIELD_BARREL_T.value as number; // 0.5 T
const C = 0.2998; // m/ns
const R_PIPE = 0.019;
const ITS_R = [0.0224, 0.0301, 0.0378, 0.1944, 0.2439, 0.3423, 0.3918];
const ITS_N = [12, 16, 20, 24, 30, 42, 48];
const ITS_HL = [0.1355, 0.1355, 0.1355, 0.4215, 0.4215, 0.7375, 0.7375]; // half lengths
const ITS_W = [0.015, 0.015, 0.015, 0.03, 0.03, 0.03, 0.03];
const TPC_R0 = 0.85;
const TPC_R1 = 2.5;
const TPC_HL = 2.5;
const TPC_SPLIT = 1.33;
const V_D = (HI.ALICE_TPC_VDRIFT_CM_US.value as number) / 100; // m/µs
const TD_MAX = TPC_HL / V_D; // µs
const TRD_R0 = 2.9;
const TRD_R1 = 3.68;
const TRD_HL = 3.5;
const TOF_R = 3.7;
const TOF_R1 = 3.99;
const TOF_HL = 3.7;
const L3_R = 5.75;
const L3_HL = 6.05;
const DNDETA = HI.ALICE_DNCH_DETA_CENTRAL.value as number;
const N_ETA = 0.9;
const N_TRUE = Math.round(DNDETA * 2 * N_ETA);
const DEDX_RES = HI.ALICE_DEDX_RES.value as number;
const SIG_T = 0.08; // ns
const M = { pi: 0.13957, K: 0.49368, p: 0.93827 };
type Sp = 'pi' | 'K' | 'p';
const MEAN_PT: Record<Sp, number> = { pi: 0.52, K: 0.87, p: 1.33 };
const deg = Math.PI / 180;

// pad-row radii (inner chamber 63 rows, outer 64 + 32 rows)
const PADROWS: number[] = [];
for (let i = 0; i < 63; i++) PADROWS.push(0.852 + 0.0075 * i);
for (let i = 0; i < 64; i++) PADROWS.push(1.351 + 0.01 * i);
for (let i = 0; i < 32; i++) PADROWS.push(1.999 + 0.015 * i);

/** Camera zoom per state: the pixel view is seen from 0.9 m with a 6× zoom (less perspective than from 15 cm). */
const ZOOM: Record<St, number> = { birth: 1, pixels: 6, curvature: 1, 'tpc-drift': 1, tof: 1, identity: 1, 'pid-trick': 1 };
const POSES: Record<St, OrbitPose> = {
  birth: { az: 0.8, polar: 1.12, radius: 21, target: [0, 0, 0] },
  pixels: { az: 0.2, polar: 1.4, radius: 0.9, target: [0, 0, 0] },
  curvature: { az: 0.22, polar: 1.38, radius: 19, target: [0, 0, 0] },
  'tpc-drift': { az: 1.15, polar: 1.22, radius: 9.5, target: [0.3, 0.9, 1.0] },
  tof: { az: 0.6, polar: 1.2, radius: 17, target: [0.6, 0.6, 0.4] },
  identity: { az: 0.7, polar: 1.15, radius: 19, target: [0, 0, 0] },
  'pid-trick': { az: 0.45, polar: 1.25, radius: 15, target: [0.8, 0.8, 0.6] },
};

interface Trk {
  pT: number;
  phi: number;
  eta: number;
  q: 1 | -1;
  sp: Sp;
  o: P3; // origin
}
interface Built {
  path: TrackPath;
  its: { p: P3; t: number; layer: number }[];
  tof: { p: P3; t: number; L: number } | null;
  p: number;
}

const Rof = (t: Trk) => t.pT / (0.3 * B);
/** Transverse position at arc length s (positive charge turns clockwise seen from +z: F = q v x B). */
function xyAt(t: Trk, s: number): [number, number] {
  const R = Rof(t);
  const cx = t.o[0] + Math.sin(t.phi) * t.q * R;
  const cy = t.o[1] - Math.cos(t.phi) * t.q * R;
  const a = Math.atan2(t.o[1] - cy, t.o[0] - cx) - (t.q * s) / R;
  return [cx + R * Math.cos(a), cy + R * Math.sin(a)];
}
const mass = (t: Trk) => M[t.sp];
const pOf = (t: Trk) => t.pT * Math.cosh(t.eta);
const betaT = (t: Trk) => betaOf(pOf(t), mass(t));

function build(t: Trk, col: THREE.Color, maxR = 3.85): Built {
  const R = Rof(t);
  const sh = Math.sinh(t.eta);
  const ch = Math.cosh(t.eta);
  const v = betaT(t) * C;
  const pts: P3[] = [];
  const ts: number[] = [];
  const its: Built['its'] = [];
  let tof: Built['tof'] = null;
  let s = 0;
  let prevR = Math.hypot(t.o[0], t.o[1]);
  let prev: P3 = [...t.o];
  const push = (p: P3, sv: number) => {
    pts.push(p);
    ts.push((sv * ch) / v);
  };
  push(prev, 0);
  const sMax = Math.min(2 * Math.PI * R * 0.92, 14);
  while (s < sMax) {
    const ds = s < 0.06 ? 0.004 : s < 0.6 ? 0.025 : 0.07;
    const s1 = Math.min(sMax, s + ds);
    const [x, y] = xyAt(t, s1);
    const z = t.o[2] + s1 * sh;
    const r = Math.hypot(x, y);
    // layer crossings (outgoing only)
    const cross = (rho: number) => r >= rho && prevR < rho;
    const interp = (rho: number): [P3, number] => {
      const f = (rho - prevR) / Math.max(1e-9, r - prevR);
      const sv = s + (s1 - s) * f;
      const [xx, yy] = xyAt(t, sv);
      return [[xx, yy, t.o[2] + sv * sh], (sv * ch) / v];
    };
    ITS_R.forEach((rho, k) => {
      if (cross(rho)) {
        const [p, tt] = interp(rho);
        if (Math.abs(p[2]) < ITS_HL[k]) its.push({ p, t: tt, layer: k });
      }
    });
    if (!tof && cross(TOF_R)) {
      const [p, tt] = interp(TOF_R);
      if (Math.abs(p[2]) < TOF_HL) tof = { p, t: tt, L: tt * v };
    }
    s = s1;
    prevR = r;
    prev = [x, y, z];
    push(prev, s);
    if (r > maxR || Math.abs(z) > 3.9) break;
  }
  return { path: { pts, ts, col, cut: t.pT }, its, tof, p: pOf(t) };
}

const A0: Trk = { pT: 0.6, phi: 38 * deg, eta: Math.asinh(0.55), q: 1, sp: 'p', o: [0, 0, 0] };
const STIFF: Trk = { pT: 1.5, phi: -28 * deg, eta: -0.3, q: 1, sp: 'pi', o: [0, 0, 0] };
const SOFT: Trk = { pT: 0.3, phi: 168 * deg, eta: 0.2, q: -1, sp: 'pi', o: [0, 0, 0] };
const SV: P3 = [-0.0042, 0.0094, 0.005];
const PHI_K = Math.atan2(SV[1], SV[0]);
const D1: Trk = { pT: 0.42, phi: PHI_K + 0.34, eta: 0.32, q: 1, sp: 'pi', o: SV };
const D2: Trk = { pT: 0.51, phi: PHI_K - 0.27, eta: 0.12, q: -1, sp: 'pi', o: SV };

/** Closest transverse approach to the beam line when the helix is extended backwards: [point, distance]. */
function dca(t: Trk): [P3, number] {
  let best: P3 = t.o;
  let bd = 1e9;
  for (let s = -0.06; s <= 0; s += 0.00005) {
    const [x, y] = xyAt(t, s);
    const d = Math.hypot(x, y);
    if (d < bd) {
      bd = d;
      best = [x, y, t.o[2] + s * Math.sinh(t.eta)];
    }
  }
  return [best, bd];
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number, d = 1) => ctx.formatNumber(v, { minimumFractionDigits: d, maximumFractionDigits: d });
    const vir = viridisFor(dark);
    const narrow = () => st.size.w < 600;

    let state: St = 'birth';
    let ts = 1e3;
    let seed = 1;
    let ptCut = 0;
    let shift = 0; // 0..1: 3D docked aside for the insets
    let shiftT = 0;
    let zoom = 1;

    const st = await createStage3D(ctx, THREE, {
      pose: POSES.birth,
      autoRotate: 0.03,
      tick(dt) {
        ts = ctx.reducedMotion ? 1e3 : ts + dt;
        if (dt > 0) shift = approach(shift, shiftT, dt, 0.35);
        if (Math.abs(shift - shiftT) < 1e-3) shift = shiftT;
        if (dt > 0) zoom = Math.exp(approach(Math.log(zoom), Math.log(ZOOM[state]), dt, 0.45));
        if (Math.abs(zoom - ZOOM[state]) < 1e-3 * ZOOM[state]) zoom = ZOOM[state];
        update();
        return ts < DUR[state] + 0.3 || shift !== shiftT || zoom !== ZOOM[state] || dt <= 0;
      },
    });
    const { scene, c } = st;
    const DUR: Record<St, number> = { birth: 3, pixels: 3.4, curvature: 3.6, 'tpc-drift': 5.6, tof: 3.6, identity: 2.4, 'pid-trick': 3.6 };

    const colBg = c.mix(dark ? 0.55 : 0.5);
    const colStruct = c.mix(dark ? 0.45 : 0.55);
    const mat = (k: number, op: number) => new THREE.MeshBasicMaterial({ color: c.mix(k), transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false });

    // ---------------- detector ----------------
    const det = new THREE.Group();
    scene.add(det);
    const circle = (r: number, z: number, n = 96): number[] => {
      const out: number[] = [];
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * Math.PI * 2;
        const a1 = ((i + 1) / n) * Math.PI * 2;
        out.push(r * Math.cos(a0), r * Math.sin(a0), z, r * Math.cos(a1), r * Math.sin(a1), z);
      }
      return out;
    };
    const poly = (r: number, z: number, n: number, rot: number): number[] => {
      const out: number[] = [];
      const rc = r / Math.cos(Math.PI / n);
      for (let i = 0; i < n; i++) {
        const a0 = rot + ((i - 0.5) / n) * Math.PI * 2;
        const a1 = rot + ((i + 0.5) / n) * Math.PI * 2;
        out.push(rc * Math.cos(a0), rc * Math.sin(a0), z, rc * Math.cos(a1), rc * Math.sin(a1), z);
      }
      return out;
    };
    // beam pipe
    const pipe = segLines(THREE, [...circle(R_PIPE, -3, 32), ...circle(R_PIPE, 3, 32), R_PIPE, 0, -3, R_PIPE, 0, 3, -R_PIPE, 0, -3, -R_PIPE, 0, 3, 0, R_PIPE, -3, 0, R_PIPE, 3, 0, -R_PIPE, -3, 0, -R_PIPE, 3], colStruct, 0.5);
    det.add(pipe);
    // ITS2 staves: inner barrel (3 layers) and outer barrel (4 layers) as two instanced meshes
    const staveMat = new THREE.MeshBasicMaterial({ color: c.mix(dark ? 0.5 : 0.45), transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
    const obMat = staveMat.clone();
    const staveGeo = new THREE.BoxGeometry(1, 1, 1);
    const mkStaves = (layers: number[], m: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(staveGeo, m, layers.reduce((a, l) => a + ITS_N[l], 0));
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      let k = 0;
      for (const l of layers) {
        const r = ITS_R[l];
        for (let i = 0; i < ITS_N[l]; i++) {
          const a = ((i + 0.5) / ITS_N[l]) * Math.PI * 2 + l * 0.1;
          q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a + 0.09); // slight turbine tilt, as in ITS2
          m4.compose(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), 0), q, new THREE.Vector3(l < 3 ? 0.0003 : 0.002, ITS_W[l] * 0.97, 2 * ITS_HL[l]));
          mesh.setMatrixAt(k++, m4);
        }
      }
      mesh.frustumCulled = false;
      det.add(mesh);
      return mesh;
    };
    mkStaves([0, 1, 2], staveMat);
    const obStaves = mkStaves([3, 4, 5, 6], obMat);
    const itsOutline = segLines(THREE, ITS_R.flatMap((r, l) => [...circle(r, ITS_HL[l], 64), ...circle(r, -ITS_HL[l], 64)]), colStruct, 0.35);
    det.add(itsOutline);
    // TPC
    const tpcG = new THREE.Group();
    det.add(tpcG);
    const tpcSkinMat = mat(dark ? 0.5 : 0.45, 0.05);
    tpcG.add(new THREE.Mesh(new THREE.CylinderGeometry(TPC_R1, TPC_R1, 2 * TPC_HL, 72, 1, true).rotateX(Math.PI / 2), tpcSkinMat));
    tpcG.add(new THREE.Mesh(new THREE.CylinderGeometry(TPC_R0, TPC_R0, 2 * TPC_HL, 48, 1, true).rotateX(Math.PI / 2), tpcSkinMat));
    const cathode = new THREE.Mesh(new THREE.RingGeometry(TPC_R0, TPC_R1, 72, 1), mat(dark ? 0.5 : 0.45, 0.07));
    tpcG.add(cathode);
    const tpcEdgePts: number[] = [];
    for (const z of [-TPC_HL, TPC_HL]) {
      tpcEdgePts.push(...circle(TPC_R0, z), ...circle(TPC_R1, z), ...circle(TPC_SPLIT, z, 72));
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        tpcEdgePts.push(TPC_R0 * Math.cos(a), TPC_R0 * Math.sin(a), z, TPC_R1 * Math.cos(a), TPC_R1 * Math.sin(a), z);
      }
    }
    tpcEdgePts.push(...circle(TPC_R1, 0), ...circle(TPC_R0, 0));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      tpcEdgePts.push(TPC_R1 * Math.cos(a), TPC_R1 * Math.sin(a), -TPC_HL, TPC_R1 * Math.cos(a), TPC_R1 * Math.sin(a), TPC_HL);
    }
    const tpcEdges = segLines(THREE, tpcEdgePts, colStruct, 0.5);
    tpcG.add(tpcEdges);
    // the readout sector track A drifts into (+z end plate), outlined when its charge arrives
    const sectorOutline = (z: number, i: number) => {
      const a0 = (i / 18) * Math.PI * 2;
      const a1 = ((i + 1) / 18) * Math.PI * 2;
      const pts: number[] = [];
      const n = 10;
      for (let k = 0; k < n; k++) {
        const u0 = a0 + ((a1 - a0) * k) / n;
        const u1 = a0 + ((a1 - a0) * (k + 1)) / n;
        for (const r of [TPC_R0, TPC_R1]) pts.push(r * Math.cos(u0), r * Math.sin(u0), z, r * Math.cos(u1), r * Math.sin(u1), z);
      }
      pts.push(TPC_R0 * Math.cos(a0), TPC_R0 * Math.sin(a0), z, TPC_R1 * Math.cos(a0), TPC_R1 * Math.sin(a0), z);
      pts.push(TPC_R0 * Math.cos(a1), TPC_R0 * Math.sin(a1), z, TPC_R1 * Math.cos(a1), TPC_R1 * Math.sin(a1), z);
      return pts;
    };
    // TRD (18-sided)
    const trdPts = [...poly(TRD_R0, -TRD_HL, 18, 0), ...poly(TRD_R0, TRD_HL, 18, 0), ...poly(TRD_R1, -TRD_HL, 18, 0), ...poly(TRD_R1, TRD_HL, 18, 0)];
    const trd = segLines(THREE, trdPts, colStruct, 0.3);
    det.add(trd);
    // TOF: 18 panels
    const tofW = 2 * TOF_R * Math.tan(Math.PI / 18);
    const tofMat = mat(dark ? 0.5 : 0.45, 0.06);
    const tofPanels = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), tofMat, 18);
    {
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        q.setFromEuler(new THREE.Euler(0, Math.PI / 2, a, 'ZYX'));
        m4.compose(new THREE.Vector3(TOF_R * Math.cos(a), TOF_R * Math.sin(a), 0), q, new THREE.Vector3(2 * TOF_HL, tofW, 1));
        tofPanels.setMatrixAt(i, m4);
      }
    }
    tofPanels.frustumCulled = false;
    det.add(tofPanels);
    const tofPts = [...poly(TOF_R, -TOF_HL, 18, 0), ...poly(TOF_R, TOF_HL, 18, 0), ...poly(TOF_R1, -TOF_HL, 18, 0), ...poly(TOF_R1, TOF_HL, 18, 0)];
    for (let i = 0; i < 18; i++) {
      const a = ((i - 0.5) / 18) * Math.PI * 2;
      const rc = TOF_R / Math.cos(Math.PI / 18);
      tofPts.push(rc * Math.cos(a), rc * Math.sin(a), -TOF_HL, rc * Math.cos(a), rc * Math.sin(a), TOF_HL);
    }
    const tofEdges = segLines(THREE, tofPts, colStruct, 0.4);
    det.add(tofEdges);
    // L3 octagon (cutaway: the three faces facing the default camera are left out)
    const l3 = new THREE.Group();
    det.add(l3);
    const l3W = 2 * L3_R * Math.tan(Math.PI / 8);
    const l3Mat = mat(dark ? 0.5 : 0.45, 0.05);
    const l3Pts: number[] = [];
    const CUT = [1, 2, 3]; // face indices (angle i*45°) left out
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rc = L3_R / Math.cos(Math.PI / 8);
      const a0 = a - Math.PI / 8;
      const a1 = a + Math.PI / 8;
      if (!CUT.includes(i)) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(2 * L3_HL, l3W), l3Mat);
        f.position.set(L3_R * Math.cos(a), L3_R * Math.sin(a), 0);
        f.rotation.set(0, Math.PI / 2, a, 'ZYX');
        l3.add(f);
        for (const z of [-L3_HL, L3_HL]) l3Pts.push(rc * Math.cos(a0), rc * Math.sin(a0), z, rc * Math.cos(a1), rc * Math.sin(a1), z);
      } else for (const z of [-L3_HL, L3_HL]) l3Pts.push(rc * Math.cos(a0), rc * Math.sin(a0), z, rc * Math.cos(a1), rc * Math.sin(a1), z);
      l3Pts.push(rc * Math.cos(a0), rc * Math.sin(a0), -L3_HL, rc * Math.cos(a0), rc * Math.sin(a0), L3_HL);
    }
    const l3Edges = segLines(THREE, l3Pts, colStruct, 0.45);
    l3.add(l3Edges);
    // field arrows along +z (curvature state)
    const fieldG = new THREE.Group();
    {
      const fm = new THREE.MeshBasicMaterial({ color: c.mix(0.7), transparent: true, opacity: 0.8 });
      const lm = new THREE.LineBasicMaterial({ color: c.mix(0.7), transparent: true, opacity: 0.8 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.3;
        const x = 4.7 * Math.cos(a);
        const y = 4.7 * Math.sin(a);
        fieldG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(x, y, -2.2), new THREE.Vector3(x, y, 2)]), lm));
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 12), fm);
        cone.rotation.x = Math.PI / 2;
        cone.position.set(x, y, 2.2);
        fieldG.add(cone);
      }
    }
    scene.add(fieldG);

    // ---------------- event ----------------
    const evG = new THREE.Group();
    scene.add(evG);
    const sphere = new THREE.SphereGeometry(1, 10, 8);
    const square = new THREE.PlaneGeometry(1, 1);
    let bgLines: ReturnType<typeof trackLines> | null = null;
    let bg: { trk: Trk; b: Built; dedx: number; beta: number | null }[] = [];
    let itsMesh: THREE.InstancedMesh | null = null;
    let itsSorted: { t: number; layer: number }[] = [];
    let tofMesh: THREE.InstancedMesh | null = null;
    let tofSorted: { t: number }[] = [];
    const rndFor = (s: number) => mulberry32(1000 + s * 7919);

    // highlighted tracks
    const A: Trk = { ...A0 };
    let bA = build(A, c.accent);
    const bS = build(STIFF, c.fg);
    const bSo = build(SOFT, c.accent2);
    const bD1 = build(D1, c.accent2, 0.5);
    const bD2 = build(D2, c.accent2, 0.5);
    const fA = fatTrack(THREE, bA.path, c.accent, 2.2);
    const fS = fatTrack(THREE, bS.path, c.fg, 1.8);
    const fSo = fatTrack(THREE, bSo.path, c.accent2, 1.8);
    const fD1 = fatTrack(THREE, bD1.path, c.accent2, 1.8);
    const fD2 = fatTrack(THREE, bD2.path, c.accent2, 1.8);
    const fats = [fA, fS, fSo, fD1, fD2];
    fats.forEach((f) => scene.add(f.obj));
    const retimeA = () => {
      const nb = build(A, c.accent);
      bA.path.ts.splice(0, bA.path.ts.length, ...nb.path.ts);
      bA = { ...nb, path: bA.path };
    };

    // pixels: vertices, back-extrapolations, K0S flight
    const vtxMat = new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: 1 });
    const pv = new THREE.Mesh(sphere, vtxMat);
    pv.scale.setScalar(0.0007);
    scene.add(pv);
    const svM = new THREE.Mesh(new THREE.TorusGeometry(0.0011, 0.00012, 6, 24), new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true }));
    svM.position.set(...SV);
    scene.add(svM);
    const [ca1, d1] = dca(D1);
    const [ca2, d2] = dca(D2);
    const dash = (a: P3, b: P3, col: THREE.Color, dsz: number) => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), new THREE.LineDashedMaterial({ color: col, dashSize: dsz, gapSize: dsz * 0.8, transparent: true }));
      l.computeLineDistances();
      return l;
    };
    const pixG = new THREE.Group();
    scene.add(pixG);
    const itsA0 = bA.its[0]?.p ?? [0.02, 0.015, 0.01];
    pixG.add(dash(itsA0, [0, 0, 0], c.accent, 0.0012));
    pixG.add(dash(SV, ca1, c.accent2, 0.0008));
    pixG.add(dash(SV, ca2, c.accent2, 0.0008));
    pixG.add(dash([0, 0, 0], SV, c.fg, 0.0005));
    pixG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, ca1[2]), new THREE.Vector3(...ca1)]), new THREE.LineBasicMaterial({ color: c.fg, transparent: true })));

    // curvature: fitted circle of A (transverse projection at z = 0)
    const curvG = new THREE.Group();
    scene.add(curvG);
    {
      const R = Rof(A0);
      const cx = Math.sin(A0.phi) * R;
      const cy = -Math.cos(A0.phi) * R;
      const pts: number[] = [];
      for (let i = 0; i < 120; i++) {
        const a0 = (i / 120) * Math.PI * 2;
        const a1 = ((i + 1) / 120) * Math.PI * 2;
        if (i % 2) continue;
        pts.push(cx + R * Math.cos(a0), cy + R * Math.sin(a0), 0, cx + R * Math.cos(a1), cy + R * Math.sin(a1), 0);
      }
      const pm = bA.path.pts[Math.floor(bA.path.pts.length * 0.55)];
      pts.push(cx, cy, 0, pm[0], pm[1], 0);
      curvG.add(segLines(THREE, pts, c.accent, 0.5));
    }

    // TPC clusters of track A and their drift
    interface Cl {
      p: P3;
      q: number;
      td: number; // drift time to the end plate, µs
      t0: number; // ns (when made)
    }
    let clusters: Cl[] = [];
    const clMesh = new THREE.InstancedMesh(sphere, new THREE.MeshBasicMaterial({ color: 0xffffff }), PADROWS.length);
    clMesh.frustumCulled = false;
    scene.add(clMesh);
    const padMesh = new THREE.InstancedMesh(square, new THREE.MeshBasicMaterial({ color: c.accent2, side: THREE.DoubleSide, transparent: true }), PADROWS.length);
    padMesh.frustumCulled = false;
    scene.add(padMesh);
    let sectorA: THREE.LineSegments | null = null;
    const rndCl = mulberry32(31);
    const clQ = PADROWS.map(() => 0.6 + 0.4 * -Math.log(1 - rndCl() * 0.95));
    const makeClusters = () => {
      const tA = A;
      const sh = Math.sinh(tA.eta);
      const out: Cl[] = [];
      const R = Rof(tA);
      const de = dEdx(pOf(tA), mass(tA));
      PADROWS.forEach((rho, i) => {
        // arc length where the helix reaches rho (from the origin): chord = 2R sin(s/2R) = rho
        if (rho > 2 * R) return;
        const s = 2 * R * Math.asin(rho / (2 * R));
        const [x, y] = xyAt(tA, s);
        const z = s * sh;
        if (Math.abs(z) > TPC_HL) return;
        out.push({ p: [x, y, z], q: clQ[i] * de, td: (TPC_HL - Math.abs(z)) / V_D, t0: (s * Math.cosh(tA.eta)) / (betaT(tA) * C) });
      });
      clusters = out;
      // sector of the end plate where A's charge lands
      if (sectorA) {
        scene.remove(sectorA);
        sectorA.geometry.dispose();
        (sectorA.material as THREE.Material).dispose();
      }
      const mid = out[Math.floor(out.length / 2)];
      const phi = (Math.atan2(mid.p[1], mid.p[0]) + Math.PI * 2) % (Math.PI * 2);
      sectorA = segLines(THREE, sectorOutline(TPC_HL * Math.sign(mid.p[2] || 1), Math.floor(phi / ((Math.PI * 2) / 18))), c.accent2, 1);
      scene.add(sectorA);
    };
    makeClusters();

    // flying marker for A (tof / pid-trick)
    const marker = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: c.accent, transparent: true }));
    marker.scale.setScalar(0.05);
    scene.add(marker);
    const tofHitA = new THREE.Mesh(square, new THREE.MeshBasicMaterial({ color: c.accent, side: THREE.DoubleSide, transparent: true }));
    tofHitA.scale.setScalar(0.16);
    scene.add(tofHitA);

    const genEvent = () => {
      const rnd = rndFor(seed);
      const n = Math.round(520 * ctx.quality);
      bg = [];
      const paths: TrackPath[] = [];
      for (let i = 0; i < n; i++) {
        const u = rnd();
        const sp: Sp = u < 0.8 ? 'pi' : u < 0.93 ? 'K' : 'p';
        const t: Trk = { pT: Math.max(0.06, gamma2(rnd, MEAN_PT[sp])), phi: rnd() * Math.PI * 2, eta: (rnd() * 2 - 1) * N_ETA, q: rnd() < 0.5 ? 1 : -1, sp, o: [0, 0, 0] };
        const b = build(t, colBg);
        const de = dEdx(b.p, M[sp]) * (1 + DEDX_RES * gaussian(rnd));
        const beta = b.tof ? b.tof.L / ((b.tof.t + SIG_T * gaussian(rnd)) * C) : null;
        bg.push({ trk: t, b, dedx: de, beta });
        paths.push(b.path);
      }
      if (bgLines) {
        evG.remove(bgLines.obj);
        bgLines.obj.geometry.dispose();
        (bgLines.obj.material as THREE.Material).dispose();
      }
      bgLines = trackLines(THREE, paths, dark ? 0.5 : 0.55);
      evG.add(bgLines.obj);
      rebuildHits();
    };
    const rebuildHits = () => {
      for (const m of [itsMesh, tofMesh]) if (m) {
        evG.remove(m);
        m.dispose();
        (m.material as THREE.Material).dispose();
      }
      // ITS hits of all shown tracks + the highlighted ones, sorted by time so that mesh.count reveals them in order
      const its: { p: P3; t: number; layer: number; col: THREE.Color }[] = [];
      const hl = new THREE.Color().copy(c.fg).lerp(c.bg, 0.25);
      for (const e of bg) if (e.trk.pT >= ptCut) for (const h of e.b.its) its.push({ ...h, col: hl });
      for (const h of bA.its) its.push({ ...h, col: c.accent });
      for (const b of [bD1, bD2]) for (const h of b.its) its.push({ ...h, col: c.accent2 });
      for (const b of [bS, bSo]) for (const h of b.its) its.push({ ...h, col: hl });
      its.sort((a, b) => a.layer - b.layer || a.t - b.t);
      itsSorted = its;
      itsMesh = new THREE.InstancedMesh(sphere, new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, its.length));
      const m4 = new THREE.Matrix4();
      its.forEach((h, i) => {
        const s = h.layer < 3 ? 0.00032 : 0.0025;
        m4.makeScale(s, s, s).setPosition(...h.p);
        itsMesh!.setMatrixAt(i, m4);
        itsMesh!.setColorAt(i, h.col);
      });
      itsMesh.frustumCulled = false;
      evG.add(itsMesh);
      // TOF hits coloured by flight time
      const tof: { p: P3; t: number }[] = [];
      for (const e of bg) if (e.trk.pT >= ptCut && e.b.tof) tof.push(e.b.tof);
      tof.sort((a, b) => a.t - b.t);
      tofSorted = tof;
      tofMesh = new THREE.InstancedMesh(square, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), Math.max(1, tof.length));
      const q = new THREE.Quaternion();
      tof.forEach((h, i) => {
        const a = Math.atan2(h.p[1], h.p[0]);
        q.setFromEuler(new THREE.Euler(0, Math.PI / 2, a, 'ZYX'));
        m4.compose(new THREE.Vector3(h.p[0] * 1.001, h.p[1] * 1.001, h.p[2]), q, new THREE.Vector3(0.07, 0.07, 1));
        tofMesh!.setMatrixAt(i, m4);
        tofMesh!.setColorAt(i, new THREE.Color(vir(clamp((h.t - 12) / 18))));
      });
      tofMesh.frustumCulled = false;
      evG.add(tofMesh);
    };
    genEvent();

    // ---------------- HUD ----------------
    const hud = st.hud;
    const an = (k: string, p: P3, o: Parameters<typeof hud.anchor>[2] = {}) => hud.anchor(k, p, o);
    const aIts = an(L('itsLab'), [0, -0.4, 0.74], { dx: -10, dy: 16, align: 'right' });
    const aTpc = an(L('tpc'), [0, TPC_R1, -TPC_HL], { dx: 8, dy: -8 });
    const aTrd = an(L('trd'), [0, -TRD_R1, TRD_HL], { dx: 8, dy: 8 });
    const aTof = an(L('tof'), [TOF_R1 * Math.cos(-0.5), TOF_R1 * Math.sin(-0.5), -TOF_HL], { dx: 8, dy: 0 });
    const aL3 = an(L('l3'), [-L3_R, L3_R * Math.tan(Math.PI / 8), 0], { dx: -8, dy: -6, align: 'right' });
    const aThis = an(L('thisParticle'), bA.path.pts[bA.path.pts.length - 1], { color: th.accent, dx: 10, dy: -6 });
    const aPV = an(L('primary'), [0, 0, 0], { dx: 10, dy: 16 });
    const aSV = an(`${L('secondary')}: K⁰S → π⁺π⁻`, SV, { color: th.accent2, dx: -10, dy: -14, align: 'right' });
    const aD = an(`d = ${f1(d1 * 1000, 1)} mm`, [ca1[0] / 2, ca1[1] / 2, ca1[2]], { mono: true, dx: -10, dy: -2, align: 'right' });
    const aLay = an(L('innerLayers'), [ITS_R[2] * Math.cos(-0.6), ITS_R[2] * Math.sin(-0.6), 0.02], { dx: 10, dy: 10 });
    const tagAt = (b: Built) => b.path.pts[b.path.pts.length - 1];
    const aTagA = an(`+${f1(A0.pT)} GeV/c`, tagAt(bA), { mono: true, color: th.accent, dx: 8, dy: 10 });
    const aTagS = an(`+${f1(STIFF.pT)} GeV/c`, tagAt(bS), { mono: true, dx: 8, dy: 10 });
    const aTagSo = an(`−${f1(SOFT.pT)} GeV/c`, tagAt(bSo), { mono: true, color: th.accent2, dx: -8, dy: -10, align: 'right' });
    const aB = an(`B = ${f1(B)} T`, [4.7 * Math.cos(0.3), 4.7 * Math.sin(0.3), 2.4], { mono: true, dx: 8, dy: -8 });
    const aR = an('R', (() => {
      const pm = bA.path.pts[Math.floor(bA.path.pts.length * 0.55)];
      const R = Rof(A0);
      const cx = Math.sin(A0.phi) * R;
      const cy = -Math.cos(A0.phi) * R;
      return [(cx + pm[0]) / 2, (cy + pm[1]) / 2, 0] as P3;
    })(), { mono: true, color: th.accent, dx: 6, dy: -6 });
    const aEnd = an(L('endplate'), [TPC_R1 * Math.cos(0.9), TPC_R1 * Math.sin(0.9), TPC_HL], { color: th.accent2, dx: 10, dy: -10 });
    const aMem = an(L('membrane'), [TPC_R1 * Math.cos(2.2), TPC_R1 * Math.sin(2.2), 0], { dx: -8, dy: -10, align: 'right' });
    const aTofA = an('', [0, 0, 0], { mono: true, color: th.accent, dx: 12, dy: -10 });
    const allAnch = [aIts, aTpc, aTrd, aTof, aL3, aThis, aPV, aSV, aD, aLay, aTagA, aTagS, aTagSo, aB, aR, aEnd, aMem, aTofA];

    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55;white-space:normal');
    const hClock = hud.fixed('right:14px;top:10px;text-align:right', true);
    const hNote = hud.fixed('left:14px;bottom:52px;opacity:.85;white-space:normal');
    const hSb = hud.fixed('right:14px;bottom:30px;text-align:center;font-size:11px');
    const setSb = scaleBar(hSb, th.fg);

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const bNew = ui.button(L('ctl.newEvent'), () => {
      seed++;
      genEvent();
      ts = ctx.reducedMotion ? 1e3 : 0;
      textFor(state);
    });
    const sCut = ui.slider(L('ctl.ptCut'), { min: 0, max: 1.5, step: 0.05, value: 0, format: (v) => `${f1(v, 2)} GeV/c` }, (v) => {
      ptCut = v;
      rebuildHits();
      textFor(state);
    });
    const spLab: Record<Sp, string> = { pi: 'π', K: 'K', p: 'p' };
    const cSp = ui.choice<Sp>(L('ctl.particle'), (['pi', 'K', 'p'] as Sp[]).map((v) => ({ value: v, label: spLab[v] })), 'p', (v) => {
      A.sp = v;
      retimeA();
      makeClusters();
      ts = ctx.reducedMotion ? 1e3 : 0;
      textFor(state);
    });
    const ctlRoot = () => ctx.container.querySelector(':scope > [class^="figctl-"]') as HTMLElement | null;

    // ---------------- overlay insets ----------------
    const ov = overlay(ctx);
    const SPS: Sp[] = ['pi', 'K', 'p'];
    const insetRects = (): { a: Rect; b: Rect; bg: Rect } => {
      const w = st.size.w;
      const h = st.size.h;
      if (!narrow()) {
        const x = w * 0.54;
        const pw = w - x - 22;
        const ph = (h - 130) / 2;
        return { a: { x: x + 30, y: 40, w: pw - 30, h: ph - 20 }, b: { x: x + 30, y: 40 + ph + 34, w: pw - 30, h: ph - 20 }, bg: { x: x - 14, y: 0, w: w - x + 14, h } };
      }
      const top = h * 0.44;
      const pw = (w - 60) / 2;
      const ph = Math.min(150, h - top - 120);
      return { a: { x: 38, y: top + 26, w: pw - 14, h: ph }, b: { x: 38 + pw + 22, y: top + 26, w: pw - 14, h: ph }, bg: { x: 0, y: top, w, h: h - top } };
    };
    const drawInsets = () => {
      const g = ov.begin(st.size.w, st.size.h);
      if (state !== 'identity' && state !== 'pid-trick') return;
      const a = clamp(shift * 1.4 - 0.2);
      if (a <= 0.01) return;
      const R = insetRects();
      g.save();
      g.globalAlpha = 0.88 * a;
      g.fillStyle = th.bg;
      g.fillRect(R.bg.x, R.bg.y, R.bg.w, R.bg.h);
      g.restore();
      g.save();
      g.globalAlpha = a;
      const xa = { min: 0.2, max: 3, label: L('pax'), log: true, ticks: [0.2, 0.5, 1, 2].map((v) => ({ v, label: f1(v, v < 1 ? 1 : 0) })) };
      const yE = { min: 0.6, max: 12, log: true, label: L('dedx'), ticks: [1, 2, 5, 10].map((v) => ({ v, label: String(v) })) };
      const pA = bA.p;
      const reveal = ctx.reducedMotion ? 1 : clamp(ts / 1.6);
      const nar = narrow();
      const dotsOf = (pl: ReturnType<typeof plot>, yv: (e: (typeof bg)[number]) => number | null, ymin: number, ymax: number) => {
        g.save();
        g.fillStyle = th.fg;
        g.globalAlpha = 0.32 * a;
        const nShow = Math.floor(bg.length * reveal);
        for (let i = 0; i < nShow; i++) {
          const e = bg[i];
          if (e.trk.pT < ptCut) continue;
          const y = yv(e);
          if (y === null || e.b.p < 0.2 || e.b.p > 3 || y < ymin || y > ymax) continue;
          g.fillRect(pl.X(e.b.p) - 0.9, pl.Y(y) - 0.9, 1.8, 1.8);
        }
        g.restore();
      };
      const species = (pl: ReturnType<typeof plot>, f: (p: number, m: number) => number, hl: Sp | null, isDedx: boolean) => {
        const labs: { s: Sp; x: number; y: number; on: boolean }[] = [];
        SPS.forEach((s) => {
          const on = hl === s;
          pl.curve((p) => f(p, M[s]), { color: on ? th.accent : th.fg, alpha: on ? 0.95 : 0.55, width: on ? 1.6 : 1.1 });
          // label where the curve is inside the frame: dE/dx = 7 (or the left edge), beta at the left edge
          let lx = 0.21;
          if (isDedx) while (lx < 2.9 && f(lx, M[s]) > 7) lx *= 1.03;
          const y = f(lx, M[s]);
          labs.push({ s, x: pl.X(lx * 1.04), y: pl.Y(isDedx ? y * 1.12 : y + 0.045), on });
        });
        // labels that start at the same place (e and π at the left edge) are pushed apart to at least 12 px (small phone insets)
        labs.sort((u, v) => u.y - v.y);
        for (let i = 1; i < labs.length; i++) {
          const prev = labs[i - 1];
          if (Math.abs(labs[i].x - prev.x) < 24 && labs[i].y - prev.y < 12) labs[i].y = prev.y + 12;
        }
        for (const l of labs) drawRichLabel(g, spLab[l.s], l.x, l.y, { size: 12, color: l.on ? th.accent : th.fg, baseline: 'middle' });
      };
      if (state === 'identity') {
        // dE/dx vs p
        const p1 = plot(g, ctx, R.a, xa, yE);
        p1.axes();
        dotsOf(p1, (e) => e.dedx, 0.6, 12);
        species(p1, dEdx, A.sp, true);
        // beta vs p
        const yB = { min: 0.2, max: 1.03, label: L('beta'), ticks: [0.2, 0.4, 0.6, 0.8, 1].map((v) => ({ v, label: f1(v) })) };
        const p2 = plot(g, ctx, R.b, xa, yB);
        p2.axes();
        dotsOf(p2, (e) => e.beta, 0.2, 1.03);
        species(p2, betaOf, A.sp, false);
        if (reveal >= 1) {
          const bA2 = bA.tof ? bA.tof.L / (bA.tof.t * C) : betaOf(pA, mass(A));
          p1.dot(pA, dEdx(pA, mass(A)), 4.5, th.accent);
          p2.dot(pA, bA2, 4.5, th.accent);
          p2.vline(pA, { color: th.accent, dash: [3, 3], alpha: 0.6 });
          if (!nar) p2.text(pA * 1.1, bA2 - 0.07, L('thisTrackIs').replace('{sp}', L(`sp.${A.sp}`)), { color: th.accent });
        }
        if (!nar) {
          drawRichLabel(g, L('identity'), R.a.x - 30, 14, { size: 12, color: th.accent, baseline: 'middle' });
        }
      } else {
        // pid-trick: the three candidates at the same p; the chosen one is the track's real signal
        const p1 = plot(g, ctx, R.a, xa, yE);
        p1.axes();
        species(p1, dEdx, A.sp, true);
        p1.vline(pA, { color: th.fg, dash: [3, 3], alpha: 0.6 });
        SPS.forEach((s) => {
          const on = s === A.sp;
          p1.dot(pA, dEdx(pA, M[s]), on ? 5 : 3, on ? th.accent : th.fg);
        });
        if (!nar) p1.text(pA * 1.1, 0.75, `$p = ${f1(pA, 2)}\\,\\mathrm{GeV}/c$`, { mono: true });
        // TOF time strip
        const tOf = (s: Sp) => (bA.tof ? bA.tof.L : 4.4) / (betaOf(pA, M[s]) * C);
        const tmin = 10;
        const tmax = 35;
        const r = R.b;
        const y0 = r.y + r.h * 0.55;
        const X = (t: number) => r.x + ((t - tmin) / (tmax - tmin)) * r.w;
        g.save();
        g.strokeStyle = th.fg;
        g.fillStyle = th.fg;
        g.globalAlpha = 0.5 * a;
        g.beginPath();
        g.moveTo(r.x, y0);
        g.lineTo(r.x + r.w, y0);
        g.stroke();
        g.font = "11px 'JetBrains Mono Variable', ui-monospace, monospace";
        g.textAlign = 'center';
        g.textBaseline = 'top';
        for (let t = 10; t <= tmax; t += 5) {
          g.beginPath();
          g.moveTo(X(t), y0);
          g.lineTo(X(t), y0 + 4);
          g.stroke();
          g.fillText(String(t), X(t), y0 + 6);
        }
        g.textAlign = 'right';
        g.fillText('ns', r.x + r.w, y0 + 22);
        g.restore();
        drawRichLabel(g, L('tofTime'), r.x, r.y + 2, { size: 12, color: th.fg, baseline: 'middle' });
        const clock = ctx.reducedMotion ? 1e9 : ts * 8;
        // arrival marks that fall close together (e and π at high momentum) get their labels stacked, not overprinted
        const lift = new Map<Sp, number>();
        [...SPS].sort((u, v) => tOf(u) - tOf(v)).forEach((s, i, arr) => {
          const prev = i ? arr[i - 1] : null;
          lift.set(s, prev && Math.abs(X(tOf(s)) - X(tOf(prev))) < 14 ? (lift.get(prev) ?? 0) + 13 : 0);
        });
        SPS.forEach((s) => {
          const on = s === A.sp;
          const t = tOf(s);
          const x = X(t);
          const up = lift.get(s) ?? 0;
          g.save();
          g.globalAlpha = (on ? 1 : 0.55) * a;
          g.strokeStyle = on ? th.accent : th.fg;
          g.lineWidth = on ? 2 : 1;
          g.beginPath();
          g.moveTo(x, y0 - (on ? 16 : 10));
          g.lineTo(x, y0);
          g.stroke();
          g.restore();
          drawRichLabel(g, spLab[s], x, y0 - (on ? 26 : 18) - up, { size: 12, align: 'center', color: on ? th.accent : th.fg, baseline: 'middle' });
          if (on && clock >= t) drawRichLabel(g, `$\\Delta t = ${f1(t, 1)}\\,\\mathrm{ns}$`, x, y0 - 44 - up, { size: 12, align: 'center', color: th.accent, baseline: 'middle' });
        });
        if (!nar) drawRichLabel(g, L('trick'), R.a.x - 30, 14, { size: 12, color: th.accent, baseline: 'middle' });
      }
      g.restore();
    };

    // ---------------- per-state text ----------------
    const nShown = () => bg.filter((e) => e.trk.pT >= ptCut).length;
    const textFor = (s: St) => {
      const nar = narrow();
      let top = '';
      let note = '';
      if (s === 'birth') {
        top = `${L('event')}<br><span style="font:11px var(--font-mono,monospace)">dN/dη ≈ ${f0(DNDETA)} → ≈ ${f0(N_TRUE)} ${L('tracksIn')}</span>`;
        note = L('drawnNote').replace('{n}', f0(nShown())).replace('{N}', f0(N_TRUE));
      }
      if (s === 'pixels') {
        top = `${L('itsLayers')}<br><span style="font:11px var(--font-mono,monospace)">r = 22 · 30 · 38 mm (+ 194 · 244 · 342 · 392 mm)</span>`;
        note = L('pixNote').replace('{d}', f1(d1 * 1000, 1)).replace('{d2}', f1(d2 * 1000, 1));
      }
      if (s === 'curvature') {
        top = `<span style="font:11px var(--font-mono,monospace)">R = p<sub>T</sub> / (0.3 B),  B = ${f1(B)} T<br>p<sub>T</sub> = ${f1(A0.pT)} GeV/c → R = ${f1(Rof(A0), 1)} m</span>`;
        note = L('curvNote');
      }
      if (s === 'tpc-drift') {
        top = `<span style="font:11px var(--font-mono,monospace)">v<sub>d</sub> = ${f1(V_D * 100)} cm/µs,  2.5 m → ${f0(TD_MAX)} µs<br>z = 2.5 m − v<sub>d</sub> t</span>`;
        note = L('driftNote');
      }
      if (s === 'tof') {
        const t = bA.tof!;
        top = `<span style="font:11px var(--font-mono,monospace)">L = ${f1(t.L, 2)} m,  Δt = ${f1(t.t, 1)} ns<br>β = L / (c Δt) = ${f1(t.L / (C * t.t), 2)}</span>`;
        note = L('tofNote');
      }
      if (s === 'identity') note = nar ? '' : L('idNote');
      if (s === 'pid-trick') {
        const t = bA.tof!;
        top = `<span style="font:11px var(--font-mono,monospace)">p = ${f1(bA.p, 2)} GeV/c,  m = ${f0(mass(A) * 1000)} MeV/c²<br>β = ${f1(t.L / (C * t.t), 2)},  Δt = ${f1(t.t, 1)} ns,  dE/dx = ${f1(dEdx(bA.p, mass(A)), 1)}</span>`;
      }
      hTop.innerHTML = top;
      hNote.textContent = note;
      if (bA.tof) aTofA.el.textContent = `Δt = ${f1(bA.tof.t, 1)} ns`;
      layoutHud();
    };
    const layoutHud = () => {
      const nar = narrow();
      const cr = ctlRoot();
      const ch = cr && cr.style.display !== 'none' ? cr.offsetHeight : 0;
      if (nar) {
        hTop.style.top = `${34 + (ch ? ch + 8 : 0)}px`;
        hTop.style.maxWidth = 'calc(100% - 28px)';
        hNote.style.top = `${34 + (ch ? ch + 8 : 0) + (hTop.textContent ? hTop.offsetHeight + 6 : 0)}px`;
        hNote.style.bottom = '';
        hNote.style.maxWidth = 'calc(100% - 28px)';
      } else {
        hTop.style.top = '10px';
        hTop.style.maxWidth = '46%';
        hNote.style.top = '';
        hNote.style.bottom = `${ch ? ch + 22 : 14}px`;
        hNote.style.maxWidth = state === 'identity' || state === 'pid-trick' ? '48%' : 'calc(100% - 200px)';
      }
    };

    // ---------------- per frame ----------------
    const m4 = new THREE.Matrix4();
    const shown = (s: St[]) => s.includes(state);
    function update() {
      const s = state;
      const w = st.size.w;
      const h = st.size.h;
      const dpr = dprCap();
      // dock the 3D aside while the insets are up
      const nar = narrow();
      if (w > 1 && h > 1) {
        const offX = nar ? 0 : Math.round(w * 0.25 * shift);
        const offY = nar ? Math.round(h * 0.26 * shift) : 0;
        st.camera.zoom = zoom;
        st.camera.setViewOffset(w, h, offX, offY, w, h);
      }
      // detector emphasis
      const em = (on: boolean) => (on ? 1 : 0.45);
      (tpcEdges.material as THREE.LineBasicMaterial).color.copy(s === 'tpc-drift' ? c.accent2 : colStruct);
      (tpcEdges.material as THREE.LineBasicMaterial).opacity = s === 'tpc-drift' ? 0.55 : 0.4 * em(s === 'birth');
      tpcSkinMat.opacity = s === 'tpc-drift' ? 0.07 : 0.04;
      (tofEdges.material as THREE.LineBasicMaterial).color.copy(s === 'tof' ? c.accent2 : colStruct);
      (tofEdges.material as THREE.LineBasicMaterial).opacity = s === 'tof' ? 0.7 : 0.35;
      tofMat.opacity = s === 'tof' ? 0.1 : 0.05;
      staveMat.color.copy(s === 'pixels' ? c.accent2 : c.mix(dark ? 0.5 : 0.45));
      staveMat.opacity = s === 'pixels' ? (dark ? 0.05 : 0.035) : 0.3;
      obStaves.visible = s !== 'pixels';
      pipe.visible = true;
      (itsOutline.material as THREE.LineBasicMaterial).opacity = s === 'pixels' ? 0.6 : 0.35;
      (itsOutline.material as THREE.LineBasicMaterial).color.copy(s === 'pixels' ? c.accent2 : colStruct);
      l3.visible = s !== 'pixels';
      tpcG.visible = s !== 'pixels';
      tofPanels.visible = s !== 'pixels';
      tofEdges.visible = s !== 'pixels';
      (l3Edges.material as THREE.LineBasicMaterial).opacity = s === 'curvature' ? 0.6 : 0.4;
      trd.visible = s !== 'pixels';
      fieldG.visible = s === 'curvature';

      // clocks
      const fly = s === 'birth' || s === 'tof' ? (ctx.reducedMotion ? 1e9 : ts * (s === 'tof' ? 9 : 11)) : 1e9;
      const bgOp = s === 'birth' ? (dark ? 0.5 : 0.55) : s === 'pixels' ? 0.3 : s === 'tof' ? 0.4 : s === 'identity' || s === 'pid-trick' ? 0.16 : 0.22;
      bgLines?.set(fly, ptCut, bgOp);
      const hlClock = s === 'curvature' ? (ctx.reducedMotion ? 1e9 : ts * 10) : s === 'pid-trick' ? (ctx.reducedMotion ? 1e9 : ts * 8) : fly;
      fA.set(s === 'pixels' ? 1e9 : hlClock, 1, w, h, dpr);
      const sideOp = s === 'curvature' ? 1 : s === 'birth' ? 0.0 : 0;
      fS.set(hlClock, sideOp, w, h, dpr);
      fSo.set(hlClock, sideOp, w, h, dpr);
      fD1.set(1e9, s === 'pixels' ? 1 : 0, w, h, dpr);
      fD2.set(1e9, s === 'pixels' ? 1 : 0, w, h, dpr);

      // ITS hits: layer by layer in the pixel zoom
      if (itsMesh) {
        itsMesh.visible = shown(['pixels', 'birth', 'tof']);
        let n = itsSorted.length;
        if (s === 'pixels' && !ctx.reducedMotion) {
          const lay = Math.floor((ts - 0.7) / 0.4);
          n = 0;
          while (n < itsSorted.length && itsSorted[n].layer <= lay) n++;
        } else if (s !== 'pixels' && fly < 1.5) n = 0;
        itsMesh.count = n;
      }
      const tPix = ctx.reducedMotion ? 1e3 : ts;
      pixG.visible = s === 'pixels';
      pixG.children.forEach((o, i) => {
        const m = (o as THREE.Line).material as THREE.Material;
        m.opacity = clamp((tPix - (i === 0 ? 2.0 : 2.4)) / 0.4);
      });
      pv.visible = s === 'pixels';
      svM.visible = s === 'pixels';
      (svM.material as THREE.Material).opacity = clamp((tPix - 2.4) / 0.4);

      // curvature fit
      curvG.visible = s === 'curvature';
      ((curvG.children[0] as THREE.LineSegments).material as THREE.LineBasicMaterial).opacity = 0.55 * clamp(((ctx.reducedMotion ? 1e3 : ts) - 2.6) / 0.5);

      // TOF hits
      if (tofMesh) {
        tofMesh.visible = s === 'tof';
        let n = 0;
        while (n < tofSorted.length && tofSorted[n].t <= fly) n++;
        tofMesh.count = n;
      }
      // TPC clusters and drift
      const tpcOn = s === 'tpc-drift' || s === 'pid-trick';
      clMesh.visible = tpcOn;
      padMesh.visible = s === 'tpc-drift';
      if (sectorA) sectorA.visible = false;
      if (tpcOn) {
        const tIon = ctx.reducedMotion ? 1e3 : ts;
        const tDr = s === 'tpc-drift' ? (ctx.reducedMotion ? TD_MAX : clamp((tIon - 1.2) / 4) * TD_MAX) : 0;
        const nIon = s === 'tpc-drift' ? Math.floor(clamp(tIon / 1.0) * clusters.length) : clusters.length;
        let arrived = 0;
        let firstArr = 1e9;
        clusters.forEach((k, i) => {
          const sg = Math.sign(k.p[2] || 1);
          const done = tDr >= k.td;
          const z = done ? sg * TPC_HL : k.p[2] + sg * V_D * tDr;
          const sc = (i < nIon ? 1 : 0) * (0.011 + 0.011 * Math.sqrt(k.q)) * (s === 'pid-trick' ? 1.3 : 1);
          m4.makeScale(sc, sc, sc).setPosition(k.p[0], k.p[1], z);
          clMesh.setMatrixAt(i, m4);
          clMesh.setColorAt(i, done ? c.accent2 : tDr > 0 ? c.fg : c.accent);
          if (done) {
            arrived++;
            firstArr = Math.min(firstArr, k.td);
          }
          const ps = done ? 0.045 : 0;
          m4.makeScale(ps, ps, ps).setPosition(k.p[0], k.p[1], sg * (TPC_HL + 0.004));
          padMesh.setMatrixAt(i, m4);
        });
        clMesh.count = clusters.length;
        padMesh.count = clusters.length;
        clMesh.instanceMatrix.needsUpdate = true;
        if (clMesh.instanceColor) clMesh.instanceColor.needsUpdate = true;
        padMesh.instanceMatrix.needsUpdate = true;
        if (sectorA) sectorA.visible = s === 'tpc-drift' && arrived > 0;
        if (s === 'tpc-drift') hClock.textContent = `t = ${f0(tDr)} µs`;
        void firstArr;
      }

      // flying marker + TOF hit of A
      const mClock = s === 'tof' ? fly : s === 'pid-trick' ? hlClock : -1;
      marker.visible = mClock >= 0 && !!bA.tof && mClock < bA.tof.t;
      if (marker.visible) marker.position.set(...pointAt(bA.path, mClock));
      tofHitA.visible = (s === 'tof' || s === 'pid-trick') && !!bA.tof && mClock >= bA.tof.t;
      if (bA.tof) {
        const p = bA.tof.p;
        tofHitA.position.set(p[0] * 1.002, p[1] * 1.002, p[2]);
        tofHitA.rotation.set(0, Math.PI / 2, Math.atan2(p[1], p[0]), 'ZYX');
        aTofA.pos = p;
      }
      if (s === 'tof' || s === 'pid-trick' || s === 'birth') hClock.textContent = `t = ${f1(Math.min(s === 'pid-trick' ? hlClock : fly, 40), 1)} ns`;
      if (s === 'pixels' || s === 'curvature' || s === 'identity') hClock.textContent = '';

      // labels
      const show = (a: (typeof allAnch)[number], on: boolean) => (a.alpha = on ? 0.95 : 0);
      const tl = ctx.reducedMotion ? 1e3 : ts;
      show(aIts, s === 'birth' && !nar);
      show(aTpc, s === 'birth');
      show(aTrd, s === 'birth' && !nar);
      show(aTof, s === 'birth');
      show(aL3, s === 'birth');
      show(aThis, s === 'birth' && tl > 2.2);
      show(aPV, s === 'pixels' && tl > 2.0);
      show(aSV, s === 'pixels' && tl > 2.6);
      show(aD, s === 'pixels' && tl > 2.8 && !nar);
      show(aLay, s === 'pixels' && tl > 0.6 && tl < 2.0);
      show(aTagA, s === 'curvature' && tl > 2.6);
      show(aTagS, s === 'curvature' && tl > 2.6);
      show(aTagSo, s === 'curvature' && tl > 2.6);
      show(aB, s === 'curvature');
      show(aR, s === 'curvature' && tl > 2.9);
      show(aEnd, s === 'tpc-drift');
      show(aMem, s === 'tpc-drift' && !nar);
      show(aTofA, s === 'tof' && tofHitA.visible);
      // scale bar in the zoomed states
      const pxm = pxPerMetre(st.camera.fov, st.orbit.pose.radius, h) * zoom;
      setSb(pxm, fmtLen, s === 'pixels' || s === 'tpc-drift');
      drawInsets();
    }

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      shiftT = s === 'identity' || s === 'pid-trick' ? 1 : 0;
      if (immediate || ctx.reducedMotion) {
        shift = shiftT;
        zoom = ZOOM[s];
      }
      if (s === 'pid-trick') cSp.set(A.sp);
      ui.only(s === 'pid-trick' ? [cSp] : s === 'birth' || s === 'curvature' ? [bNew, sCut] : [bNew]);
      st.orbit.goTo(POSES[s], immediate);
      textFor(s);
      update();
      st.render();
      st.wake();
    };
    apply('birth', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        textFor(state);
        update();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ov.dispose();
        fats.forEach((f) => f.dispose());
        sphere.dispose();
        square.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
