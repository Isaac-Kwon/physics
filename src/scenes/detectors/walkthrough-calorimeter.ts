/**
 * det.walkthrough-calorimeter — P9 walkthrough of the CMS electromagnetic calorimeter as a rotatable 3D figure (wave 7).
 * Units: metres, CMS axes (x horizontal, y up, z along the beam). Sources in src/data/detectors.ts (CMS ECAL TDR, JINST 3 S08004).
 *   barrel   : 61,200 PbWO4 crystals, 360 (phi) x 170 (eta), |eta| < 1.479, front faces on r = 1.29 m, 36 supermodules of 20 x 85.
 *              Crystal 0.0174 x 0.0174 in eta x phi = 22 x 22 mm at the front, 230 mm long (25.8 X0), tapered (26 mm at the rear).
 *              Crystals point at the vertex here (CMS tilts them by 3 degrees so no crack points at the vertex; omitted).
 *              Only the supermodule that is hit is drawn crystal by crystal (1,700, InstancedMesh, one taper for all: the value at
 *              the hit, off by < 1 mm at the supermodule ends); the other 35 are drawn as outlines.
 *   end caps : 7,324 crystals each, front faces at |z| = 3.154 m, 1.479 < |eta| < 3, 220 mm deep: drawn as outlined rings.
 *   context  : tracker r < 1.1 m, |z| < 2.7 m; HCAL barrel r 1.81 to 2.95 m, |z| < 3.9 m; solenoid r 2.95 to 3.4 m, |z| < 6.25 m
 *              (same numbers as obs.event, _obs7-cms.ts). Outlines only.
 *   event    : an electron (default 20 GeV, slider 1 to 200 GeV) from the vertex, bent in 3.8 T, enters crystal (eta 17, phi 30)
 *              3.5 mm and -2.5 mm off its centre. The shower is the seeded toy Monte Carlo of _d7a-shower.ts (tuned to CMS lateral
 *              containment); every number shown (profile, maximum, energy per crystal, sums, centroid, containment, Moliere
 *              fraction, track count) is computed from its deposits, assigned to crystals by the deposit's (eta, phi) seen from
 *              the vertex and its depth along that crystal's axis.
 *   light    : drawn photons are sampled from the deposits (number per crystal proportional to energy) and fly straight to the
 *              two 5 x 5 mm APDs on the rear face (real light reaches them after reflections). Time compressed by about 10^9.
 *   pulse    : schematic shaped pulse (peak 43 ns after the start), 10 samples at 40 MHz; amplitude = crystal energy.
 * Resolution inset: stochastic term only, sigma/E = a / sqrt(E), a = 2.8 % (CMS test beam).
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp, smooth } from '../shared/canvas2d';
import { createStage3D, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { DET } from '../../data/detectors';
import { simulate, X0, L_CRYSTAL, EC, type Shower } from './_d7a-shower';
import { createInset, lut, poseFrom, ease } from './_d7a-common';

const STATES = ['goal', 'shower', 'light', 'photosensor', 'sum', 'containment'] as const;
type St = (typeof STATES)[number];

const R_IN = DET.CMS_EB_R_IN_M.value as number;
const LEN = (DET.CMS_EB_LENGTH_MM.value as number) / 1000;
const ETA_MAX = DET.CMS_EB_ETA_MAX.value as number;
const DETA = ETA_MAX / 85;
const DPHI = (2 * Math.PI) / 360;
const I0 = 17; // eta index of the hit crystal
const J0 = 30; // phi index of the hit crystal (supermodule 20..39 degrees)
const SMJ = 20;
const ENTRY: [number, number] = [0.35, -0.25]; // cm, entry point relative to the crystal centre (phi, eta directions)
const RM_CM = DET.MOLIERE_RADIUS_PBWO4_CM.value as number;
const A_RES = DET.CMS_ECAL_RES_A.value as number;
const PE_MEV = DET.CMS_ECAL_PE_PER_MEV.value as number;
const E_STEPS = [1, 2, 5, 10, 20, 50, 100, 200];
const BAR = 0.12; // m, bar length of the most energetic crystal
const B_T = 3.8;
const EE_Z = DET.CMS_EE_Z_M.value as number;
const EE_D = 0.22;

const axisOf = (eta: number, phi: number): V3 => [Math.cos(phi) / Math.cosh(eta), Math.sin(phi) / Math.cosh(eta), Math.tanh(eta)];
const ePhi = (phi: number): V3 => [-Math.sin(phi), Math.cos(phi), 0];
const crossV = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dotV = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const etaC = (i: number) => (i + 0.5) * DETA;
const phiC = (j: number) => (j + 0.5) * DPHI;
const frontC = (i: number, j: number): V3 => [R_IN * Math.cos(phiC(j)), R_IN * Math.sin(phiC(j)), R_IN * Math.sinh(etaC(i))];

// local frame of the hit crystal: z = axis, x = phi direction, y = a x ePhi
const A0 = axisOf(etaC(I0), phiC(J0));
const EX = ePhi(phiC(J0));
const EY = crossV(A0, EX);
const F0 = frontC(I0, J0);
const loc = (z: number, x: number, y: number): V3 => add(add(add(F0, A0, z), EX, x), EY, y); // metres
const ENTRY_W = loc(0, ENTRY[0] / 100, ENTRY[1] / 100);
/** Crystal that contains a point: indices, depth along that crystal's axis (m). */
function crystalOf(p: V3) {
  const phi = Math.atan2(p[1], p[0]);
  const eta = Math.asinh(p[2] / Math.hypot(p[0], p[1]));
  const i = Math.floor(eta / DETA);
  const j = Math.floor(phi / DPHI);
  const s = dotV(p, axisOf(etaC(i), phiC(j))) - R_IN * Math.cosh(etaC(i));
  return { i, j, s };
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const f2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fE = (v: number) => (v >= 10 ? f1(v) : f2(v));

    // ---------------- poses ----------------
    const MID: V3 = add(F0, A0, LEN * 0.45);
    const REAR: V3 = add(F0, A0, LEN);
    const POSES: Record<St, ReturnType<typeof poseFrom>> = {
      goal: { az: 1.32, polar: 1.18, radius: 12.5, target: [0.25, 0.15, 0.2] },
      shower: poseFrom(add(add(EX, A0, -0.42), EY, 0.3), 0.5, MID),
      light: poseFrom(add(add(EX, A0, -0.3), EY, 0.42), 0.5, MID),
      photosensor: poseFrom(add(add(A0, EX, 0.55), EY, 0.4), 0.34, add(REAR, A0, -0.02)),
      sum: poseFrom(add(add(EX, A0, 0.45), EY, 0.55), 0.6, add(F0, A0, LEN * 1.05)),
      containment: poseFrom(add(add(EY, EX, 0.3), A0, -0.12), 0.6, add(F0, A0, LEN * 0.6)),
    };

    let state: St = 'goal';
    let ts = 0;
    const lv = { ctx: 1, sm: 0.3, trk: 1, shw: 0, light: 0, apd: 0.3, bars: 0, rm: 0, cen: 0, cont: 0 };
    type Lv = typeof lv;
    const TG: Record<St, Lv> = {
      goal: { ctx: 1, sm: 0.3, trk: 1, shw: 0, light: 0, apd: 0.3, bars: 0, rm: 0, cen: 0, cont: 0 },
      shower: { ctx: 0, sm: 1, trk: 1, shw: 1, light: 0, apd: 0.3, bars: 0, rm: 0, cen: 0, cont: 0 },
      light: { ctx: 0, sm: 1, trk: 0.6, shw: 0.3, light: 1, apd: 0.6, bars: 0, rm: 0, cen: 0, cont: 0 },
      photosensor: { ctx: 0, sm: 1, trk: 0.3, shw: 0.16, light: 0, apd: 1, bars: 0, rm: 1, cen: 0, cont: 0 },
      sum: { ctx: 0, sm: 0.8, trk: 0.3, shw: 0.1, light: 0, apd: 0.5, bars: 1, rm: 0, cen: 1, cont: 0 },
      containment: { ctx: 0, sm: 1, trk: 0.6, shw: 1, light: 0, apd: 0.3, bars: 0, rm: 0, cen: 0, cont: 1 },
    };
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: POSES.goal, autoRotate: 0.04, tick: (dt) => tickFn(dt) });
    st.camera.near = 0.01;
    st.camera.far = 120;
    st.camera.updateProjectionMatrix();
    const { scene, c } = st;
    const LUT = lut(THREE, dark);
    const lutAt = (t: number) => LUT[Math.round(clamp(t) * (LUT.length - 1))];
    const narrow = () => st.size.w < 600;

    const mat = (color: THREE.Color, op: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
    const lmat = (color: THREE.Color, op: number) => new THREE.LineBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false });
    const lines = (pts: number[], m: THREE.Material) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const l = new THREE.LineSegments(g, m);
      l.frustumCulled = false;
      return l;
    };
    const ring = (out: number[], r: number, z: number, n = 96, a0 = 0, a1 = 2 * Math.PI) => {
      for (let k = 0; k < n; k++) {
        const u0 = a0 + ((a1 - a0) * k) / n;
        const u1 = a0 + ((a1 - a0) * (k + 1)) / n;
        out.push(r * Math.cos(u0), r * Math.sin(u0), z, r * Math.cos(u1), r * Math.sin(u1), z);
      }
    };

    // ---------------- CMS context (outlines) ----------------
    const ctxG = new THREE.Group();
    scene.add(ctxG);
    const ctxMat = lmat(c.mix(0.5), 0.35);
    const ctxPts: number[] = [];
    const cylOutline = (r: number, hz: number, nl: number) => {
      ring(ctxPts, r, hz, 72);
      ring(ctxPts, r, -hz, 72);
      for (let k = 0; k < nl; k++) {
        const a = (k / nl) * 2 * Math.PI;
        ctxPts.push(r * Math.cos(a), r * Math.sin(a), -hz, r * Math.cos(a), r * Math.sin(a), hz);
      }
    };
    cylOutline(1.1, 2.7, 8); // tracker
    cylOutline(1.81, 3.9, 12); // HCAL barrel inner
    cylOutline(2.95, 3.9, 12); // HCAL barrel outer
    cylOutline(3.4, 6.25, 16); // solenoid outer
    ctxG.add(lines(ctxPts, ctxMat));
    const beam = lines([0, 0, -7, 0, 0, 7], lmat(c.mix(0.6), 0.5));
    scene.add(beam);
    const ip = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true }));
    scene.add(ip);

    // ECAL barrel: 36 supermodule outlines + translucent inner and outer surfaces
    const ebG = new THREE.Group();
    scene.add(ebG);
    const backOf = (eta: number) => {
      const D = R_IN * Math.cosh(eta) + LEN;
      return { r: D / Math.cosh(eta), z: D * Math.tanh(eta) };
    };
    const zF = R_IN * Math.sinh(ETA_MAX);
    const ebPts: number[] = [];
    for (let k = 0; k < 18; k++) {
      const a = (k * 20 * Math.PI) / 180;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      ebPts.push(R_IN * ca, R_IN * sa, -zF, R_IN * ca, R_IN * sa, zF);
      for (let m = 0; m < 40; m++) {
        const e0 = -ETA_MAX + (2 * ETA_MAX * m) / 40;
        const e1 = -ETA_MAX + (2 * ETA_MAX * (m + 1)) / 40;
        const b0 = backOf(Math.abs(e0));
        const b1 = backOf(Math.abs(e1));
        ebPts.push(b0.r * ca, b0.r * sa, Math.sign(e0) * b0.z, b1.r * ca, b1.r * sa, Math.sign(e1) * b1.z);
      }
      for (const sg of [-1, 0, 1]) {
        const b = backOf(Math.abs(sg) * ETA_MAX);
        ebPts.push(R_IN * ca, R_IN * sa, sg * zF, b.r * ca, b.r * sa, sg * b.z);
      }
    }
    const bE = backOf(ETA_MAX);
    for (const sg of [-1, 1]) {
      ring(ebPts, R_IN, sg * zF);
      ring(ebPts, bE.r, sg * bE.z);
    }
    ring(ebPts, R_IN, 0);
    ring(ebPts, backOf(0).r, 0);
    const ebLineMat = lmat(c.accent, 0.4);
    ebG.add(lines(ebPts, ebLineMat));
    const lathePts: THREE.Vector2[] = [];
    for (let m = 0; m <= 40; m++) {
      const e = -ETA_MAX + (2 * ETA_MAX * m) / 40;
      const b = backOf(Math.abs(e));
      lathePts.push(new THREE.Vector2(b.r, Math.sign(e) * b.z));
    }
    const ebFillMat = mat(c.accent, dark ? 0.05 : 0.06);
    const outerSurf = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 96), ebFillMat);
    outerSurf.rotation.x = Math.PI / 2;
    ebG.add(outerSurf);
    const innerSurf = new THREE.Mesh(new THREE.CylinderGeometry(R_IN, R_IN, 2 * zF, 96, 1, true), ebFillMat);
    innerSurf.rotation.x = Math.PI / 2;
    ebG.add(innerSurf);
    // end caps
    const eeRi = EE_Z / Math.sinh(3);
    const eeRo = EE_Z / Math.sinh(ETA_MAX);
    const eePts: number[] = [];
    for (const sg of [-1, 1])
      for (const z of [EE_Z, EE_Z + EE_D]) {
        ring(eePts, eeRi, sg * z, 48);
        ring(eePts, eeRo, sg * z, 96);
        eePts.push(0, eeRi, sg * z, 0, eeRo, sg * z, 0, -eeRi, sg * z, 0, -eeRo, sg * z);
      }
    ebG.add(lines(eePts, ebLineMat));
    for (const sg of [-1, 1]) {
      const d = new THREE.Mesh(new THREE.RingGeometry(eeRi, eeRo, 96), ebFillMat);
      d.position.z = sg * EE_Z;
      ebG.add(d);
    }

    // ---------------- the hit supermodule, crystal by crystal ----------------
    const D0 = R_IN * Math.cosh(etaC(I0));
    const H0 = (R_IN * DPHI) / 2;
    const H1 = (H0 * (D0 + LEN)) / D0;
    const frustum = (h0: number, h1: number, len: number, gap: number) => {
      const a = h0 * gap;
      const b = h1 * gap;
      const v = [-a, -a, 0, a, -a, 0, a, a, 0, -a, a, 0, -b, -b, len, b, -b, len, b, b, len, -b, b, len];
      const idx = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.setIndex(idx);
      return { g, v };
    };
    const EDGES = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
    const crys = frustum(H0, H1, LEN, 0.985);
    const basis = (i: number, j: number) => {
      const a = axisOf(etaC(i), phiC(j));
      const ex = ePhi(phiC(j));
      const ey = crossV(a, ex);
      return { a, ex, ey, f: frontC(i, j) };
    };
    const m4 = new THREE.Matrix4();
    const vx = new THREE.Vector3();
    const vy = new THREE.Vector3();
    const vz = new THREE.Vector3();
    const setM = (i: number, j: number, scale: V3 = [1, 1, 1], shift = 0) => {
      const b = basis(i, j);
      vx.set(...b.ex).multiplyScalar(scale[0]);
      vy.set(...b.ey).multiplyScalar(scale[1]);
      vz.set(...b.a).multiplyScalar(scale[2]);
      m4.makeBasis(vx, vy, vz);
      const p = add(b.f, b.a, shift);
      m4.setPosition(p[0], p[1], p[2]);
      return m4;
    };
    const inArr = (i: number, j: number) => Math.abs(i - I0) <= 2 && Math.abs(j - J0) <= 2;
    // near neighbours of the array (within 6 crystals) stay in the zoomed views, fading with distance; the rest of the
    // supermodule only in the overview
    const NEAR = 6;
    const isNear = (i: number, j: number) => Math.abs(i - I0) <= NEAR && Math.abs(j - J0) <= NEAR;
    const smFaceMat = mat(c.mix(0.55), dark ? 0.05 : 0.06);
    const nearFaceMat = mat(c.mix(0.55), dark ? 0.012 : 0.015);
    let nNear = 0;
    for (let i = 0; i < 85; i++) for (let j = SMJ; j < SMJ + 20; j++) if (isNear(i, j) && !inArr(i, j)) nNear++;
    const smMesh = new THREE.InstancedMesh(crys.g, smFaceMat, 1700 - 25 - nNear);
    const nearMesh = new THREE.InstancedMesh(crys.g, nearFaceMat, nNear);
    smMesh.frustumCulled = false;
    nearMesh.frustumCulled = false;
    const smEdge: number[] = [];
    const nearEdge: number[] = [];
    const nearCol: number[] = [];
    const arrEdge: number[] = [];
    const tv = new THREE.Vector3();
    const nearBase = c.mix(dark ? 0.55 : 0.5);
    let k = 0;
    let kn = 0;
    for (let i = 0; i < 85; i++)
      for (let j = SMJ; j < SMJ + 20; j++) {
        const M = setM(i, j);
        const near = isNear(i, j) && !inArr(i, j);
        const target = inArr(i, j) ? arrEdge : near ? nearEdge : smEdge;
        const d = Math.max(Math.abs(i - I0), Math.abs(j - J0));
        const fa = 0.75 * (1 - clamp((d - 2.5) / (NEAR - 1)));
        for (let e = 0; e < EDGES.length; e++) {
          const q = EDGES[e] * 3;
          tv.set(crys.v[q], crys.v[q + 1], crys.v[q + 2]).applyMatrix4(M);
          target.push(tv.x, tv.y, tv.z);
          if (near) nearCol.push(nearBase.r, nearBase.g, nearBase.b, fa);
        }
        if (near) nearMesh.setMatrixAt(kn++, M);
        else if (!inArr(i, j)) smMesh.setMatrixAt(k++, M);
      }
    scene.add(smMesh, nearMesh);
    const smEdgeMat = lmat(c.mix(0.6), 0.3);
    const smEdges = lines(smEdge, smEdgeMat);
    scene.add(smEdges);
    const nearEdgeMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, depthWrite: false });
    const nearEdges = lines(nearEdge, nearEdgeMat);
    nearEdges.geometry.setAttribute('color', new THREE.Float32BufferAttribute(nearCol, 4));
    scene.add(nearEdges);
    // the 5 x 5 array
    const arrFaceMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: dark ? 0.06 : 0.07, depthWrite: false, side: THREE.DoubleSide });
    const arrMesh = new THREE.InstancedMesh(crys.g, arrFaceMat, 25);
    arrMesh.frustumCulled = false;
    const arrIdx: [number, number][] = [];
    for (let di = -2; di <= 2; di++)
      for (let dj = -2; dj <= 2; dj++) {
        arrMesh.setMatrixAt(arrIdx.length, setM(I0 + di, J0 + dj));
        arrMesh.setColorAt(arrIdx.length, c.accent);
        arrIdx.push([di, dj]);
      }
    scene.add(arrMesh);
    const arrEdgeMat = lmat(c.accent, 0.75);
    const arrEdges = lines(arrEdge, arrEdgeMat);
    scene.add(arrEdges);

    // APDs: two 5 x 5 mm per crystal on the rear face
    const apdGeo = new THREE.BoxGeometry(0.005, 0.005, 0.002);
    const apdMesh = new THREE.InstancedMesh(apdGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1 }), 50);
    apdMesh.frustumCulled = false;
    const apdPos: V3[] = [];
    arrIdx.forEach(([di, dj], n) => {
      const b = basis(I0 + di, J0 + dj);
      for (const sx of [-1, 1]) {
        const p = add(add(b.f, b.a, LEN + 0.0012), b.ex, sx * 0.0055);
        m4.makeBasis(vx.set(...b.ex), vy.set(...b.ey), vz.set(...b.a));
        m4.setPosition(...p);
        apdMesh.setMatrixAt(2 * n + (sx > 0 ? 1 : 0), m4);
        apdPos.push(p);
      }
    });
    scene.add(apdMesh);

    // energy bars on the rear faces
    const barGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    const barMesh = new THREE.InstancedMesh(barGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6, depthWrite: false }), 25);
    barMesh.frustumCulled = false;
    scene.add(barMesh);

    // Moliere cylinder around the shower axis
    const rmG = new THREE.Group();
    const rmR = RM_CM / 100;
    const rmMat = mat(c.accent2, dark ? 0.1 : 0.12);
    const rmCyl = new THREE.Mesh(new THREE.CylinderGeometry(rmR, rmR, LEN, 48, 1, true), rmMat);
    rmCyl.position.set(0, LEN / 2, 0);
    rmG.add(rmCyl);
    const rmLineMat = lmat(c.accent2, 0.85);
    const rmPts: number[] = [];
    for (const y of [0, LEN])
      for (let q = 0; q < 48; q++) {
        const a0 = (q / 48) * 2 * Math.PI;
        const a1 = ((q + 1) / 48) * 2 * Math.PI;
        rmPts.push(rmR * Math.cos(a0), y, rmR * Math.sin(a0), rmR * Math.cos(a1), y, rmR * Math.sin(a1));
      }
    rmG.add(lines(rmPts, rmLineMat));
    rmG.position.set(...ENTRY_W);
    rmG.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...A0));
    scene.add(rmG);

    // centroid cross and true axis (sum)
    const cenG = new THREE.Group();
    scene.add(cenG);
    const axisMat = new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.006, gapSize: 0.004, transparent: true });
    const axisLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...ENTRY_W), new THREE.Vector3(...add(ENTRY_W, A0, LEN + 0.004))]), axisMat);
    axisLine.computeLineDistances();
    cenG.add(axisLine);
    const trueDot = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 10, 8), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, depthTest: false }));
    trueDot.renderOrder = 6;
    trueDot.position.set(...add(ENTRY_W, A0, LEN + 0.004));
    cenG.add(trueDot);
    const crossMat = new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, depthTest: false });
    const crossL = lines(new Array(12).fill(0), crossMat);
    crossL.renderOrder = 6;
    cenG.add(crossL);

    // ---------------- electron track ----------------
    const trkMat = lmat(c.accent, 1);
    const trkGeo = new THREE.BufferGeometry();
    const NTRK = 64;
    trkGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((NTRK + 1) * 3), 3));
    const trk = new THREE.Line(trkGeo, trkMat);
    trk.frustumCulled = false;
    scene.add(trk);
    const setTrack = (E: number) => {
      const pa = trkGeo.getAttribute('position') as THREE.BufferAttribute;
      const pt = E / Math.cosh(etaC(I0));
      const Rc = pt / (0.3 * B_T);
      const rho = Math.hypot(ENTRY_W[0], ENTRY_W[1]);
      const ux = ENTRY_W[0] / rho;
      const uy = ENTRY_W[1] / rho;
      const s0 = Math.sqrt(Math.max(0, Rc * Rc - (rho / 2) ** 2));
      for (let q = 0; q <= NTRK; q++) {
        const u = q / NTRK;
        const off = Math.sqrt(Math.max(0, Rc * Rc - (rho * (u - 0.5)) ** 2)) - s0; // electron bends clockwise seen from +z
        pa.setXYZ(q, ux * rho * u + uy * off, uy * rho * u - ux * off, ENTRY_W[2] * u);
      }
      pa.needsUpdate = true;
    };

    // ---------------- shower buffers ----------------
    let E = 20;
    let seed = 0;
    let nWin = 5;
    let sh: Shower;
    const showerMatC = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, depthWrite: false });
    const showerMatG = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false });
    let segC: THREE.LineSegments | null = null;
    let segG: THREE.LineSegments | null = null;
    let zC: Float32Array = new Float32Array(0); // start depth (cm) of each sorted segment
    let zG: Float32Array = new Float32Array(0);
    interface SegInfo {
      inside: Uint8Array; // 0 = leaks (outside window or behind), 1..5: smallest window size containing it
      t: Float32Array; // colour parameter
    }
    let infoC: SegInfo;
    let infoG: SegInfo;
    const towers = new Float64Array(25);
    const res = { tot: 0, back: 0, front: 0, inWin: { 1: 0, 3: 0, 5: 0 } as Record<number, number>, prof: new Float64Array(30), tmax: 0, inRM: 0, cx: 0, cy: 0, sum3: 0, sum5: 0, eMax: 0 };
    const winOf = (p: V3) => {
      const q = crystalOf(p);
      if (q.s < 0) return { w: 0, back: false, front: true };
      if (q.s > LEN) return { w: 0, back: true, front: false };
      const d = Math.max(Math.abs(q.i - I0), Math.abs(q.j - J0));
      return { w: d <= 2 ? 2 * d + 1 : 0, back: false, front: false, di: q.i - I0, dj: q.j - J0 };
    };
    const cm = (p: [number, number, number]): V3 => loc(p[0] / 100, p[1] / 100, p[2] / 100);

    // light photons
    const NPH = Math.round(1600 * ctx.quality);
    const phStart = new Float32Array(NPH * 3);
    const phEnd = new Float32Array(NPH * 3);
    const phT = new Float32Array(NPH);
    const phGeo = new THREE.BufferGeometry();
    phGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NPH * 3), 3));
    const phMat = new THREE.PointsMaterial({ color: c.accent, size: 3, sizeAttenuation: false, transparent: true, opacity: 1, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending });
    const phPts = new THREE.Points(phGeo, phMat);
    phPts.frustumCulled = false;
    scene.add(phPts);
    const glowGeo = new THREE.BufferGeometry();
    glowGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NPH * 3), 3));
    const glowMat = new THREE.PointsMaterial({ color: c.accent, size: 2, sizeAttenuation: false, transparent: true, opacity: 0.45, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending });
    const glowPts = new THREE.Points(glowGeo, glowMat);
    glowPts.frustumCulled = false;
    scene.add(glowPts);

    const regen = () => {
      sh = simulate(E, mulberry32(1000 + 97 * seed + E), ENTRY[0], ENTRY[1]);
      // classify deposits
      towers.fill(0);
      res.tot = 0;
      res.back = 0;
      res.front = 0;
      res.inWin = { 1: 0, 3: 0, 5: 0 };
      res.prof.fill(0);
      res.inRM = 0;
      const pool: { p: V3; e: number; z: number; n: number }[] = [];
      for (const d of sh.deps) {
        res.tot += d.e;
        if (d.z >= 0) res.prof[Math.min(29, Math.floor(d.z / X0))] += d.e;
        if (Math.hypot(d.x - ENTRY[0], d.y - ENTRY[1]) < RM_CM) res.inRM += d.e;
        const p = cm([d.z, d.x, d.y]);
        const w = winOf(p);
        if (w.back) res.back += d.e;
        else if (w.front) res.front += d.e;
        else if (w.w) {
          for (const n of [1, 3, 5]) if (w.w <= n) res.inWin[n] += d.e;
          const n = (w.di! + 2) * 5 + (w.dj! + 2);
          towers[n] += d.e;
          pool.push({ p, e: d.e, z: d.z, n });
        }
      }
      let pm = 0;
      res.prof.forEach((v, q) => {
        if (v > res.prof[pm]) pm = q;
      });
      res.tmax = pm + 0.5;
      // sums and centroid (linear weights, crystal centres projected on the local frame, mm)
      res.sum5 = 0;
      res.sum3 = 0;
      res.cx = 0;
      res.cy = 0;
      res.eMax = 0;
      arrIdx.forEach(([di, dj], n) => {
        const e = towers[n];
        res.sum5 += e;
        if (Math.abs(di) <= 1 && Math.abs(dj) <= 1) res.sum3 += e;
        const fc = frontC(I0 + di, J0 + dj);
        const rel: V3 = [fc[0] - F0[0], fc[1] - F0[1], fc[2] - F0[2]];
        res.cx += e * dotV(rel, EX);
        res.cy += e * dotV(rel, EY);
        res.eMax = Math.max(res.eMax, e);
      });
      res.cx = (res.cx / Math.max(1e-9, res.sum5)) * 1000;
      res.cy = (res.cy / Math.max(1e-9, res.sum5)) * 1000;

      // segments, sorted by start depth
      const build = (gamma: boolean) => {
        const segs = sh.segs.filter((s) => s.gamma === gamma).sort((a, b) => a.a[0] - b.a[0]);
        const pos = new Float32Array(segs.length * 6);
        const col = new Float32Array(segs.length * 6);
        const z = new Float32Array(segs.length);
        const info: SegInfo = { inside: new Uint8Array(segs.length), t: new Float32Array(segs.length) };
        const lE = Math.log10(E / 0.03);
        segs.forEach((s, q) => {
          const a = cm(s.a);
          const b = cm(s.b);
          pos.set(a, q * 6);
          pos.set(b, q * 6 + 3);
          z[q] = s.a[0];
          const w = winOf(b);
          info.inside[q] = w.w;
          info.t[q] = clamp(Math.log10(Math.max(0.03, s.E) / 0.03) / Math.max(0.3, lE));
        });
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
        const l = new THREE.LineSegments(g, gamma ? showerMatG : showerMatC);
        l.frustumCulled = false;
        l.renderOrder = 2;
        return { l, z, info };
      };
      if (segC) {
        scene.remove(segC);
        segC.geometry.dispose();
      }
      if (segG) {
        scene.remove(segG);
        segG.geometry.dispose();
      }
      const bc = build(false);
      const bg = build(true);
      segC = bc.l;
      segG = bg.l;
      zC = bc.z;
      zG = bg.z;
      infoC = bc.info;
      infoG = bg.info;
      scene.add(segC, segG);
      recolour();
      // photons sampled from the deposits inside the array, weighted by energy
      const cum: number[] = [];
      let acc = 0;
      for (const q of pool) cum.push((acc += q.e));
      const r = mulberry32(55 + seed);
      for (let n = 0; n < NPH; n++) {
        const u = r() * acc;
        let lo = 0;
        let hi = cum.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (cum[mid] < u) lo = mid + 1;
          else hi = mid;
        }
        const q = pool[lo];
        if (!q) continue;
        phStart.set(q.p, n * 3);
        phEnd.set(apdPos[2 * q.n + (r() < 0.5 ? 0 : 1)], n * 3);
        phT[n] = 0.3 + 1.5 * clamp(q.z / L_CRYSTAL) + 0.35 * r();
      }
      (glowGeo.getAttribute('position') as THREE.BufferAttribute).copyArray(phStart).needsUpdate = true;
      // bars, APD colours, centroid cross
      arrIdx.forEach(([di, dj], n) => {
        const e = towers[n] / Math.max(1e-9, res.eMax);
        const hgt = Math.max(0.0008, BAR * e);
        barMesh.setMatrixAt(n, setM(I0 + di, J0 + dj, [0.017, 0.017, hgt], LEN + 0.004));
        barMesh.setColorAt(n, lutAt(0.15 + 0.85 * e));
      });
      barMesh.instanceMatrix.needsUpdate = true;
      if (barMesh.instanceColor) barMesh.instanceColor.needsUpdate = true;
      const cc = add(add(add(F0, A0, LEN + 0.004), EX, res.cx / 1000), EY, res.cy / 1000);
      const s = 0.006;
      const cp = crossL.geometry.getAttribute('position') as THREE.BufferAttribute;
      const pA = add(cc, EX, -s);
      const pB = add(cc, EX, s);
      const pC = add(cc, EY, -s);
      const pD = add(cc, EY, s);
      [pA, pB, pC, pD].forEach((p, q) => cp.setXYZ(q, ...p));
      cp.needsUpdate = true;
      aCen.pos = add(cc, EY, s);
      setTrack(E);
      hudDirty = true;
    };
    const recolour = () => {
      const paint = (l: THREE.LineSegments | null, info: SegInfo) => {
        if (!l) return;
        const ca = l.geometry.getAttribute('color') as THREE.BufferAttribute;
        const arr = ca.array as Float32Array;
        const leak = c.accent;
        const dim = c.mix(dark ? 0.6 : 0.7);
        for (let q = 0; q < info.t.length; q++) {
          let col = lutAt(info.t[q]);
          if (lv.cont > 0.01) {
            const ins = info.inside[q] > 0 && info.inside[q] <= nWin;
            col = tmpC.copy(col).lerp(ins ? dim : leak, lv.cont);
          }
          arr[q * 6] = arr[q * 6 + 3] = col.r;
          arr[q * 6 + 1] = arr[q * 6 + 4] = col.g;
          arr[q * 6 + 2] = arr[q * 6 + 5] = col.b;
        }
        ca.needsUpdate = true;
      };
      paint(segC, infoC);
      paint(segG, infoG);
      // window highlight on the array
      arrIdx.forEach(([di, dj], n) => {
        const ins = Math.max(Math.abs(di), Math.abs(dj)) * 2 + 1 <= nWin;
        arrMesh.setColorAt(n, lv.cont > 0.5 && !ins ? c.mix(0.5) : c.accent);
      });
      if (arrMesh.instanceColor) arrMesh.instanceColor.needsUpdate = true;
    };
    const tmpC = new THREE.Color();

    // ---------------- HUD ----------------
    const hud = st.hud;
    const aTrk = hud.anchor(L('tracker'), [-0.75, 0.8, -2.7], { align: 'right', dx: -4 });
    const aEB = hud.anchor(L('barrel'), [-1.05, 1.0, 2.0], { color: th.accent, align: 'right', dx: -6 });
    const aEE = hud.anchor(L('endcap'), [0, -eeRo, EE_Z + EE_D], { color: th.accent, dy: 12 });
    const aHC = hud.anchor(L('hcal'), [2.95 * Math.cos(2.3), 2.95 * Math.sin(2.3), -3.9], { align: 'right', dx: -4 });
    const aCoil = hud.anchor(L('solenoid'), [3.4 * Math.cos(2.0), 3.4 * Math.sin(2.0), 6.25], { align: 'right', dx: -4 });
    const aEl = hud.anchor(L('electron'), [ENTRY_W[0] * 0.55, ENTRY_W[1] * 0.55, ENTRY_W[2] * 0.55], { color: th.accent, dx: 8, dy: -10 });
    const topCorner = add(add(F0, EY, 2.5 * 2 * H0), EX, 2.5 * 2 * H0);
    const aLen = hud.anchor('', add(topCorner, A0, LEN * 0.55), { mono: true, align: 'center', dy: -12 });
    const aFace = hud.anchor('', add(add(F0, EX, -5 * H0), EY, 5 * H0), { mono: true, align: 'right', dx: -6, dy: -8 });
    const aApd = hud.anchor(L('apds'), apdPos[2 * 12 + 1], { color: th.accent, dx: 10, dy: -14 });
    const aRM = hud.anchor('', add(ENTRY_W, EY, -rmR), { color: th.accent2, mono: true, dx: 8, dy: 14 });
    const aCen = hud.anchor(L('centroid'), REAR, { color: th.accent2, align: 'right', dx: -12, dy: -12 });
    const aTrue = hud.anchor(L('trueAxis'), add(ENTRY_W, A0, LEN + 0.004), { dx: 10, dy: 14 });
    const aBar = hud.anchor('', REAR, { mono: true, color: th.fg, align: 'center', dy: -12 });
    const aLeak = hud.anchor(L('leakBack'), add(F0, A0, LEN + 0.03), { color: th.accent, dx: 8 });
    const anchors = [aTrk, aEB, aEE, aHC, aCoil, aEl, aLen, aFace, aApd, aRM, aCen, aTrue, aBar, aLeak];
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55;white-space:normal');
    const hNote = hud.fixed('left:14px;opacity:.75;white-space:normal');
    let hudDirty = true;

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const replay = () => {
      ts = ctx.reducedMotion ? 1e3 : 0;
      st.wake();
    };
    const ctlE = ui.slider(L('ctl.energy'), { min: 0, max: E_STEPS.length - 1, step: 1, value: E_STEPS.indexOf(E), format: (v) => `${E_STEPS[v]} GeV` }, (v) => {
      E = E_STEPS[v];
      regen();
      replay();
    });
    const ctlNew = ui.button(L('ctl.newShower'), () => {
      seed++;
      regen();
      replay();
    });
    const ctlWin = ui.choice(
      L('ctl.array'),
      [
        { value: '1', label: '1 × 1' },
        { value: '3', label: '3 × 3' },
        { value: '5', label: '5 × 5' },
      ],
      '5',
      (v) => {
        nWin = Number(v);
        recolour();
        hudDirty = true;
      },
    );

    // ---------------- inset plots ----------------
    const inset = createInset(ctx);
    const insetRect = () => {
      const w = st.size.w;
      const h = st.size.h;
      if (narrow()) {
        const ih = Math.min(118, h * 0.26);
        return { x: 8, y: h - ih - 8, w: w - 16, h: ih };
      }
      const iw = Math.min(340, w * 0.44);
      const ih = Math.min(178, h * 0.27);
      return { x: w - iw - 12, y: h - ih - 12, w: iw, h: ih };
    };
    const hasInset = (s: St) => s === 'shower' || s === 'photosensor' || s === 'containment' || (s === 'sum' && !narrow());
    const drawInset = () => {
      const g = inset.begin(st.size.w, st.size.h);
      if (!hasInset(state)) return;
      const R = insetRect();
      const a = clamp((ts - 0.3) / 0.5);
      if (a <= 0) return;
      g.save();
      g.globalAlpha = a;
      inset.panel(R.x, R.y, R.w, R.h);
      const P = { x: R.x + 40, y: R.y + 24, w: R.w - 56, h: R.h - 54 };
      if (state === 'shower') {
        const ymax = (Math.max(...res.prof) / res.tot) * 1.2;
        const p = plot(g, ctx, P, { min: 0, max: 30, label: `${L('depthAxis')} ($X_0$)`, ticks: [0, 10, 20, 25.8].map((v) => ({ v, label: v === 25.8 ? '' : String(v) })) }, { min: 0, max: ymax, label: L('profileAxis'), ticks: [] });
        p.axes();
        p.vline(LEN / (X0 / 100), { dash: [3, 3], alpha: 0.6 });
        const rev = clamp((ts - 1.5) / 2.4) * 30;
        const pts: [number, number][] = [];
        for (let q = 0; q < 30; q++) if (q + 0.5 <= rev) pts.push([q + 0.5, res.prof[q] / res.tot]);
        if (pts.length > 1) p.path(pts, { color: th.accent, width: 1.8 });
        if (rev > res.tmax) {
          p.dot(res.tmax, res.prof[Math.floor(res.tmax)] / res.tot, 3, th.accent);
          p.text(res.tmax + 1, (res.prof[Math.floor(res.tmax)] / res.tot) * 1.08, `$t_{max}$ = ${f1(res.tmax)}`, { mono: true, alpha: 0.9 });
        }
        p.text(25.6, ymax * 0.92, `${f1(L_CRYSTAL / X0)} $X_0$`, { mono: true, align: 'right', alpha: 0.7 });
      } else if (state === 'photosensor') {
        const nb = arrIdx.map((_, n) => n).filter((n) => n !== 12).sort((x, y) => towers[y] - towers[x])[0];
        const tau = 43;
        const pulse = (t: number) => (t <= 0 ? 0 : Math.pow(t / tau, 1.6) * Math.exp(1.6 * (1 - t / tau)));
        const p = plot(g, ctx, P, { min: 0, max: 250, label: L('timeAxis'), ticks: [0, 100, 200].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 1.15, label: L('pulseAxis'), ticks: [] });
        p.axes();
        const pr = clamp((ts - 0.8) / 1.6);
        const a1 = towers[nb] / Math.max(1e-9, towers[12]);
        p.curve((t) => pulse(t - 25), { color: th.accent, width: 1.8, progress: pr });
        p.curve((t) => a1 * pulse(t - 25), { color: th.fg, width: 1.3, alpha: 0.75, progress: pr });
        for (let q = 0; q < 10; q++) {
          const t = q * 25;
          if (t / 250 > pr) break;
          p.dot(t, pulse(t - 25), 2.6, th.accent);
          p.dot(t, a1 * pulse(t - 25), 2.2, th.fg);
        }
        p.text(250, 1.07, `${L('central')} ${fE(towers[12])} GeV`, { mono: true, align: 'right', color: th.accent });
        p.text(250, 0.9, `${L('neighbour')} ${fE(towers[nb])} GeV`, { mono: true, align: 'right', alpha: 0.85 });
      } else if (state === 'sum') {
        // 5 x 5 grid of crystal energies (wide panels only)
        const cs = Math.min((R.h - 34) / 5, (R.w - 24) / 5);
        const gx = R.x + (R.w - cs * 5) / 2;
        const gy = R.y + 24;
        inset.text(L('gridTitle'), R.x + 10, R.y + 12, { alpha: 0.8 });
        arrIdx.forEach(([di, dj], n) => {
          const e = towers[n];
          const x = gx + (dj + 2) * cs;
          const y = gy + (2 - di) * cs;
          const t = e / Math.max(1e-9, res.eMax);
          g.save();
          g.globalAlpha = a * (0.25 + 0.75 * Math.sqrt(t));
          g.fillStyle = `#${lutAt(0.15 + 0.85 * t).getHexString()}`;
          g.fillRect(x + 1, y + 1, cs - 2, cs - 2);
          g.restore();
          const win3 = Math.abs(di) <= 1 && Math.abs(dj) <= 1;
          inset.text(e >= 10 ? f1(e) : f2(e), x + cs / 2, y + cs / 2, { align: 'center', size: 11, color: t > 0.45 ? (dark ? '#111' : '#fff') : th.fg, alpha: win3 ? 1 : 0.8 });
        });
      } else if (state === 'containment') {
        const p = plot(
          g,
          ctx,
          P,
          { min: 1, max: 200, log: true, label: L('eAxis'), ticks: [1, 10, 100].map((v) => ({ v, label: String(v) })) },
          { min: 0, max: 3.2, label: L('resAxis'), ticks: [0, 1, 2, 3].map((v) => ({ v, label: String(v) })) },
        );
        p.axes();
        p.curve((x) => (100 * A_RES) / Math.sqrt(x), { color: th.accent, width: 1.8, progress: clamp((ts - 0.5) / 1.2) });
        if (ts > 1.2) {
          p.dot(E, (100 * A_RES) / Math.sqrt(E), 3.5, th.fg);
          p.text(E * (E > 40 ? 0.8 : 1.25), (100 * A_RES) / Math.sqrt(E) + 0.55, `${f2((100 * A_RES) / Math.sqrt(E))} %`, { mono: true, align: E > 40 ? 'right' : 'left' });
        }
        p.text(200, 2.9, `$\\sigma/E = ${f1(100 * A_RES)}\\,\\%/\\sqrt{E}$`, { align: 'right', alpha: 0.8 });
      }
      g.restore();
    };

    // ---------------- per-state text ----------------
    const pct = (v: number) => `${f1(100 * v)} %`;
    const writeHud = () => {
      const nar = narrow();
      let top = '';
      let note = '';
      const sx = (s: string) => `<span style="font:11px var(--font-mono,monospace)">${s}</span>`;
      if (state === 'goal') {
        top = `<b>CMS ECAL</b><br>${f0(DET.CMS_EB_CRYSTALS.value as number)} ${L('ebCrystals')}, ${f0(DET.CMS_EB_SUPERMODULES.value as number)} ${L('supermodules')}<br>${f0(DET.CMS_EE_CRYSTALS.value as number)} ${L('eeCrystals')}`;
        note = nar ? '' : L('drawnNote');
      } else if (state === 'shower') {
        top = `${f0(E)} GeV ${L('electron')}<br>${sx(`t<sub>max</sub> ≈ ln(E/E<sub>c</sub>) − 0.5 = ${f1(Math.log(E / EC) - 0.5)} X<sub>0</sub>`)}<br>${L('simulated')}: ${sx(`${f1(res.tmax)} X<sub>0</sub>`)} · ${pct((res.tot - res.back) / res.tot)} ${L('insideCrystals')}`;
        note = nar ? '' : L('showerNote');
      } else if (state === 'light') {
        const pe = (res.sum5 * 1000 * PE_MEV) / 1;
        top = `${L('lightLine')}<br>${sx(`${f1(PE_MEV)} p.e./MeV`)} → ${sx(`≈ ${f0(Math.round(pe / 100) * 100)} p.e.`)} ${L('inArray')}`;
        note = nar ? '' : L('lightNote');
      } else if (state === 'photosensor') {
        top = `${L('apdLine')}<br>${sx(`R<sub>M</sub> = ${f1(RM_CM)} cm`)}: ${pct(res.inRM / res.tot)} ${L('ofShower')}`;
        note = nar ? '' : L('apdNote');
      } else if (state === 'sum') {
        top = `${sx(`Σ<sub>5×5</sub> = ${f1(res.sum5)} GeV`)} · ${sx(`Σ<sub>3×3</sub> = ${f1(res.sum3)} GeV`)} (${L('of')} ${f0(E)})<br>${L('centroid')}: ${sx(`(${f1(res.cx)}, ${f1(res.cy)}) mm`)}<br>${L('trueAxis')}: ${sx(`(${f1(ENTRY[0] * 10)}, ${f1(ENTRY[1] * 10)}) mm`)}`;
        note = nar ? '' : L('sumNote7');
      } else if (state === 'containment') {
        const inW = res.inWin[nWin] / res.tot;
        const side = (res.tot - res.inWin[nWin] - res.back) / res.tot;
        top = `${L('insideWin')} ${nWin} × ${nWin}: <b>${pct(inW)}</b><br>${L('outSides')}: ${pct(side)} · ${L('outBack')}: ${pct(res.back / res.tot)}<br>${f0(sh.nCharged)} ${L('chargedTracks')} (${f0(E)} GeV)`;
        note = nar ? '' : L('contNote');
      }
      hTop.innerHTML = top;
      hNote.textContent = note;
      hudDirty = false;
    };
    const layout = () => {
      const nar = narrow();
      const R = insetRect();
      const insetOn = hasInset(state);
      if (nar) {
        // controls sit top-left on phones: the text goes to the bottom, above the inset
        hTop.style.top = '';
        hTop.style.bottom = `${insetOn ? st.size.h - R.y + 6 : 12}px`;
        hTop.style.maxWidth = 'calc(100% - 28px)';
        hNote.style.display = 'none';
      } else {
        hTop.style.top = '10px';
        hTop.style.bottom = '';
        hTop.style.maxWidth = 'calc(100% - 200px)';
        hNote.style.display = '';
        hNote.style.bottom = `${state === 'goal' ? 18 : 58}px`;
        hNote.style.maxWidth = insetOn ? `${Math.max(160, R.x - 30)}px` : 'calc(100% - 40px)';
      }
      ui.resize(st.size.w, st.size.h);
    };

    // ---------------- per frame ----------------
    const showAt = (q: number, from: number) => clamp((ts - from) / 0.5) * q;
    const update = (dt: number) => {
      const tg = TG[state];
      let moving = false;
      for (const key of Object.keys(tg) as (keyof Lv)[]) {
        const nv = ease(lv[key], tg[key], dt, 0.4);
        if (Math.abs(nv - tg[key]) > 1e-3) moving = true;
        lv[key] = Math.abs(nv - tg[key]) > 1e-3 ? nv : tg[key];
      }
      // context and barrel
      ctxMat.opacity = 0.35 * lv.ctx;
      ctxG.visible = lv.ctx > 0.01;
      ebLineMat.opacity = 0.45 * lv.ctx;
      ebFillMat.opacity = (dark ? 0.05 : 0.06) * lv.ctx;
      ebG.visible = lv.ctx > 0.01;
      (beam.material as THREE.LineBasicMaterial).opacity = 0.5 * lv.ctx;
      (ip.material as THREE.MeshBasicMaterial).opacity = lv.ctx;
      ip.visible = beam.visible = lv.ctx > 0.01;
      smEdgeMat.opacity = (dark ? 0.2 : 0.22) * lv.ctx;
      smFaceMat.opacity = (dark ? 0.04 : 0.05) * lv.ctx;
      smMesh.visible = smEdges.visible = lv.ctx > 0.01;
      nearEdgeMat.opacity = lv.ctx > 0.5 ? 0.6 : lv.sm;
      nearFaceMat.opacity = (dark ? 0.012 : 0.015) * Math.max(lv.ctx, lv.sm);
      arrEdgeMat.opacity = 0.75 * (1 - 0.4 * lv.bars);
      // electron track
      const tr = state === 'goal' ? clamp((ts - 0.3) / 1.4) : 1;
      trkGeo.setDrawRange(0, Math.max(0, Math.round(tr * NTRK) + 1));
      trkMat.opacity = lv.trk;
      // shower reveal by depth
      const revCm = state === 'shower' ? clamp((ts - 1.5) / 2.4) * (L_CRYSTAL + 12) : state === 'goal' ? -1 : 1e3;
      const cnt = (z: Float32Array) => {
        let lo = 0;
        let hi = z.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (z[mid] <= revCm) lo = mid + 1;
          else hi = mid;
        }
        return lo;
      };
      if (segC && segG) {
        segC.geometry.setDrawRange(0, cnt(zC) * 2);
        segG.geometry.setDrawRange(0, cnt(zG) * 2);
        segC.visible = segG.visible = lv.shw > 0.01;
      }
      showerMatC.opacity = (dark ? 0.85 : 0.9) * lv.shw;
      showerMatG.opacity = (dark ? 0.3 : 0.35) * lv.shw;
      // light
      phPts.visible = glowPts.visible = lv.light > 0.01;
      if (phPts.visible) {
        const pa = phGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = pa.array as Float32Array;
        let nGlow = 0;
        const t = state === 'light' ? ts : 1e3;
        for (let n = 0; n < NPH; n++) {
          const u = (t - phT[n]) / 1.0;
          if (u < 0 || u > 1) {
            arr[n * 3] = arr[n * 3 + 1] = arr[n * 3 + 2] = 1e4;
          } else {
            const e = smooth(0, 1, u);
            for (let q = 0; q < 3; q++) arr[n * 3 + q] = phStart[n * 3 + q] + (phEnd[n * 3 + q] - phStart[n * 3 + q]) * e;
          }
          if (u >= 0) nGlow = n + 1;
        }
        pa.needsUpdate = true;
        // glow at emission points: photons sorted by nothing, so show those already emitted
        const ga = glowGeo.getAttribute('position') as THREE.BufferAttribute;
        const garr = ga.array as Float32Array;
        for (let n = 0; n < NPH; n++) {
          const on = t >= phT[n];
          for (let q = 0; q < 3; q++) garr[n * 3 + q] = on ? phStart[n * 3 + q] : 1e4;
        }
        ga.needsUpdate = true;
        void nGlow;
        phMat.opacity = lv.light;
        glowMat.opacity = (dark ? 0.4 : 0.5) * lv.light;
      }
      // APDs: lit by the light that has arrived (light), by crystal energy (photosensor, sum)
      const apdLit = state === 'light' ? clamp((ts - 1.2) / 2.2) : state === 'photosensor' ? clamp((ts - 0.4) / 0.8) : state === 'sum' ? 1 : 0;
      const off = c.mix(0.5);
      arrIdx.forEach((_, n) => {
        const e = towers[n] / Math.max(1e-9, res.eMax);
        const t = clamp(1 + Math.log10(Math.max(1e-4, e)) / 3); // log scale over three decades
        const col = tmpC.copy(off).lerp(lutAt(0.2 + 0.8 * t), apdLit * (e > 1e-4 ? 1 : 0));
        apdMesh.setColorAt(2 * n, col);
        apdMesh.setColorAt(2 * n + 1, col);
      });
      if (apdMesh.instanceColor) apdMesh.instanceColor.needsUpdate = true;
      (apdMesh.material as THREE.MeshBasicMaterial).opacity = clamp(lv.apd * 1.2);
      apdMesh.visible = lv.apd > 0.01;
      // bars
      barMesh.visible = lv.bars > 0.01;
      const grow = state === 'sum' ? smooth(0, 1, (ts - 0.4) / 1.4) : lv.bars;
      barMesh.scale.setScalar(1);
      (barMesh.material as THREE.MeshBasicMaterial).opacity = 0.9 * lv.bars;
      barMesh.visible = barMesh.visible && grow > 0.01;
      if (barMesh.visible) {
        arrIdx.forEach(([di, dj], n) => {
          const e = towers[n] / Math.max(1e-9, res.eMax);
          barMesh.setMatrixAt(n, setM(I0 + di, J0 + dj, [0.017, 0.017, Math.max(0.0008, BAR * e * grow)], LEN + 0.004));
        });
        barMesh.instanceMatrix.needsUpdate = true;
      }
      rmG.visible = lv.rm > 0.01;
      rmMat.opacity = (dark ? 0.1 : 0.12) * lv.rm;
      rmLineMat.opacity = 0.85 * lv.rm;
      cenG.visible = lv.cen > 0.01;
      const cenA = state === 'sum' ? clamp((ts - 1.6) / 0.5) : lv.cen;
      crossMat.opacity = cenA * lv.cen;
      axisMat.opacity = 0.8 * lv.cen;
      (trueDot.material as THREE.MeshBasicMaterial).opacity = lv.cen;
      if (Math.abs(lv.cont - TG[state].cont) > 1e-3 || lv.cont !== lastCont) {
        recolour();
        lastCont = lv.cont;
      }
      // anchors
      const nar = narrow();
      const goal = state === 'goal';
      aTrk.alpha = goal && !nar ? showAt(lv.ctx, 0) : 0;
      aEB.alpha = goal ? showAt(lv.ctx, 0) : 0;
      aEE.alpha = goal ? showAt(lv.ctx, 0) : 0;
      aHC.alpha = goal && !nar ? showAt(lv.ctx, 0) : 0;
      aCoil.alpha = goal && !nar ? showAt(lv.ctx, 0) : 0;
      aEl.alpha = goal ? showAt(1, 1.0) : 0;
      aLen.el.textContent = `${f0(LEN * 1000)} mm = ${f1(L_CRYSTAL / X0)} X₀`;
      aFace.el.textContent = `22 × 22 mm`;
      aLen.alpha = state === 'shower' ? showAt(1, 1.6) : 0;
      aFace.alpha = state === 'shower' && !nar ? showAt(1, 1.6) : 0;
      aApd.alpha = state === 'light' ? showAt(1, 1.5) : state === 'photosensor' ? showAt(1, 0.6) : 0;
      aRM.el.innerHTML = `<i>R</i><sub>M</sub> = ${f1(RM_CM)} cm`;
      aRM.alpha = state === 'photosensor' ? showAt(1, 0.8) : 0;
      aCen.alpha = state === 'sum' ? cenA : 0;
      aTrue.alpha = state === 'sum' && !nar ? cenA : 0;
      aBar.el.textContent = `${fE(towers[12])} GeV`;
      aBar.pos = add(add(F0, A0, LEN + 0.004 + BAR * (towers[12] / Math.max(1e-9, res.eMax))), EY, 0.004);
      aBar.alpha = state === 'sum' ? clamp((ts - 1.4) / 0.4) : 0;
      aLeak.pos = add(ENTRY_W, A0, LEN + 0.035);
      aLeak.alpha = state === 'containment' && res.back / res.tot > 0.002 ? showAt(1, 0.8) : 0;
      if (hudDirty) {
        writeHud();
        layout();
      }
      drawInset();
      const T_END: Record<St, number> = { goal: 2.2, shower: 4.4, light: 4.2, photosensor: 2.8, sum: 2.4, containment: 2.0 };
      return moving || ts < T_END[state];
    };
    let lastCont = 0;
    tickFn = (dt) => {
      ts = ctx.reducedMotion ? 1e3 : ts + dt;
      return update(dt);
    };

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      if (immediate || ctx.reducedMotion) Object.assign(lv, TG[s]);
      st.orbit.goTo(POSES[s], immediate);
      ui.only(s === 'shower' || s === 'light' || s === 'sum' ? [ctlE, ctlNew] : s === 'photosensor' ? [ctlNew] : s === 'containment' ? [ctlWin, ctlE, ctlNew] : []);
      hudDirty = true;
      update(0);
      st.render();
      st.wake();
    };
    regen();
    apply('goal', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        hudDirty = true;
        update(0);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        inset.dispose();
        st.dispose();
        apdGeo.dispose();
        barGeo.dispose();
      },
    };
  },
};
export default mod;
