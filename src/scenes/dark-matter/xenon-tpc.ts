/**
 * dm.xenon-tpc — P9 walkthrough of XENONnT as a rotatable 3D figure (drag, or arrow keys when focused). Units: metres, y up.
 * Geometry (XENON Collaboration, EPJC 84 (2024) 784; numbers in src/data/dark-matter.ts):
 *   TPC 1.327 m inner diameter, 1.486 m drift (gate to cathode), 5.9 t active LXe; 24-sided PTFE wall (48 panels in reality);
 *   64 copper guard rings outside the wall (the 71 inner field wires are not drawn); liquid surface 5.1 mm and anode 8 mm above
 *   the gate; parallel-wire electrodes drawn every 5 cm (real pitch is millimetres); top array 253 and bottom array 241 3-inch
 *   PMTs on a hexagonal lattice (pitch 79.5 mm, the 253 / 241 sites closest to the axis). The top PMT windows sit ~6 cm above the
 *   anode and the bottom ones ~8.5 cm below the cathode (approximate). Double-walled cryostat (inner 1.46 x 2.67 m, outer 1.62 x 3.0 m,
 *   flat ends), inside the neutron veto (120 8-inch PMTs on a ~33 m3 region, drawn as a 3.9 m x 3.2 m cylinder; layout approximate)
 *   and the 9.6 m x 10.2 m water tank (muon veto, 84 8-inch PMTs; ring layout approximate).
 * Event (seeded, "New event" reseeds): a recoil at a random point inside the fiducial cylinder.
 *   S1: N = S1 detected photons (median DM.S1_PHOTONS_DETECTED = 20, log-normal spread); each photon goes to the top array with
 *       probability 0.12-0.34 (shallower = more; the rest is reflected at the liquid surface), then to a PMT with weight
 *       h / d^3 (solid angle). Rays and PMT colours (viridis by count) show exactly those photons.
 *   drift: v_d = 0.675 mm/us at 23 V/cm (SR0) -> dt = depth / v_d, max 2.2 ms. The animation lasts max(1.2 s, 4.4 s x dt / 2.2 ms),
 *       so a deeper event visibly takes longer. Cloud spread drawn ~5x (real: millimetres). One dot per electron up to 120.
 *   S2: log10(S2/S1) on the ER or NR band (the same shapes as before, 2.55 - 0.42 log10(S1/10), NR 0.6 lower), sigma 0.09;
 *       electrons = S2 / g2 with g2 = 16.5 PE per electron. 70 % of the S2 light on the top array with weight h / d^3,
 *       h = 6.4 cm (gas gap to windows): a few PMTs over the event carry most of it -> (x, y). Rays: 40 sampled photons.
 *   reconstruct: (x, y) = true + 8 mm Gaussian (~1 cm resolution), z = v_d dt. Fiducial cylinder r < 0.60 m, 0.10-1.38 m below
 *       the gate (4.1 t: a cylinder stand-in for the SR0 4.18 t volume). Background sample (illustrative): 70 % near the walls
 *       and the ends (exponential, 6-7 cm), 30 % uniform.
 *   s2-s1-ratio: bands sketched from a smooth log-linear shape (not data), seeded populations; every event of the session is added.
 * Pulses in the strip: heights proportional to area with S1 enlarged by the factor written next to it; widths exaggerated.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp, smooth, approach } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot, type Rect } from '../shared/plot';
import { DM } from '../../data/dark-matter';
import { createOverlay, inset, say, discTexture, heat, segs, arc } from './_dm7-common';

const STATES = ['exterior', 'cutaway', 'recoil', 's1', 'drift', 's2', 'reconstruct', 's2-s1-ratio'] as const;
type St = (typeof STATES)[number];
type Kind = 'nr' | 'er';

const num = (k: keyof typeof DM) => DM[k].value as number;
const two = (k: keyof typeof DM) => DM[k].value as readonly [number, number];
const R_TPC = num('XNT_TPC_DIAMETER_M') / 2;
const LD = num('XNT_DRIFT_LENGTH_M');
const YG = LD / 2;
const YC = -LD / 2;
const YS = YG + num('XNT_LIQUID_ABOVE_GATE_MM') / 1000;
const YA = YG + num('XNT_GATE_ANODE_MM') / 1000;
const YT = YA + 0.06;
const YB = YC - 0.085;
const PMT_R = 0.038;
const PMT_L = 0.114;
const PITCH = 0.0795;
const N_TOP = num('XNT_PMT_TOP');
const N_BOT = num('XNT_PMT_BOTTOM');
const V_D = num('XNT_DRIFT_V_MM_US'); // mm/us = m/ms
const DT_MAX = LD / V_D;
const G2 = num('XNT_G2_PE_PER_E');
const S1_REF = num('S1_PHOTONS_DETECTED');
const [CI_D, CI_H] = two('XNT_CRYO_INNER_M');
const [CO_D, CO_H] = two('XNT_CRYO_OUTER_M');
const [WT_D, WT_H] = two('XNT_WATER_TANK_M');
const NV = { r: 1.95, h: 3.2 };
const FV = { r: 0.6, z0: 0.1, z1: 1.38 };
const AZ0 = 0.55; // the cut faces this azimuth
const CUT0 = AZ0 + Math.PI / 4;
const CUTL = 1.5 * Math.PI;
const MAXR = 64;
const MAXE = 120;
const erShape = (s1: number) => 2.55 - 0.42 * Math.log10(s1 / 10);
const nrShape = (s1: number) => erShape(s1) - 0.6;
const YGAS = (YS + YA) / 2;

interface Ray {
  to: number; // PMT index
  t: number; // arrival (s, figure time)
}
interface Ev {
  kind: Kind;
  p: V3;
  depth: number;
  dt: number; // ms
  s1: number;
  s2: number;
  ne: number;
  logR: number;
  s1pe: Float32Array;
  s2pe: Float32Array;
  s1rays: Ray[];
  s2rays: Ray[];
  nTop1: number;
  rec: [number, number];
  cloud: [number, number, number, number][];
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

    // ---------------- PMT positions ----------------
    const hexSites = (n: number): [number, number][] => {
      const out: [number, number][] = [];
      for (let q = -14; q <= 14; q++)
        for (let r = -14; r <= 14; r++) {
          const x = PITCH * (q + r / 2);
          const z = PITCH * ((Math.sqrt(3) / 2) * r);
          out.push([x, z]);
        }
      out.sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || a[0] - b[0] || a[1] - b[1]);
      return out.slice(0, n);
    };
    const pmts: { x: number; z: number; top: boolean }[] = [...hexSites(N_TOP).map(([x, z]) => ({ x, z, top: true })), ...hexSites(N_BOT).map(([x, z]) => ({ x, z, top: false }))];
    const NP = pmts.length;
    const pmtY = (i: number) => (pmts[i].top ? YT : YB);

    // ---------------- event model ----------------
    const pick = (w: number[], u: number) => {
      let s = 0;
      const tot = w.reduce((a, b) => a + b, 0);
      for (let i = 0; i < w.length; i++) {
        s += w[i] / tot;
        if (u <= s) return i;
      }
      return w.length - 1;
    };
    const makeEvent = (seed: number, kind: Kind): Ev => {
      const r = mulberry32(seed * 7919 + 13);
      const rr = 0.05 + 0.5 * Math.sqrt(r());
      const ph = AZ0 + (r() - 0.5) * 1.7;
      const x = rr * Math.sin(ph);
      const z = rr * Math.cos(ph);
      const depth = 0.16 + 1.12 * r();
      const y = YG - depth;
      const s1 = clamp(S1_REF * Math.exp(0.35 * gaussian(r)), 6, 60);
      const logR = (kind === 'er' ? erShape(s1) : nrShape(s1)) + 0.09 * gaussian(r);
      const s2 = s1 * 10 ** logR;
      const ne = Math.round(s2 / G2);
      // S1: individual detected photons
      const wTop = pmts.map((q) => (q.top ? (YT - y) / ((q.x - x) ** 2 + (q.z - z) ** 2 + (YT - y) ** 2) ** 1.5 : 0));
      const wBot = pmts.map((q) => (!q.top ? (y - YB) / ((q.x - x) ** 2 + (q.z - z) ** 2 + (y - YB) ** 2) ** 1.5 : 0));
      const fTop = 0.12 + 0.22 * (1 - depth / LD);
      const s1pe = new Float32Array(NP);
      const s1rays: Ray[] = [];
      const nS1 = Math.round(s1);
      let nTop1 = 0;
      for (let k = 0; k < nS1; k++) {
        const top = r() < fTop;
        const i = pick(top ? wTop : wBot, r());
        if (top) nTop1++;
        s1pe[i]++;
        const d = Math.hypot(pmts[i].x - x, pmtY(i) - y, pmts[i].z - z);
        s1rays.push({ to: i, t: 0.25 + 0.6 * (d / 1.6) + 0.25 * r() });
      }
      // S2: expected light per PMT; 40 sampled photons for the rays
      const hT = YT - YGAS;
      const hB = YGAS - YB;
      const w2t = pmts.map((q) => (q.top ? hT / ((q.x - x) ** 2 + (q.z - z) ** 2 + hT * hT) ** 1.5 : 0));
      const w2b = pmts.map((q) => (!q.top ? hB / ((q.x - x) ** 2 + (q.z - z) ** 2 + hB * hB) ** 1.5 : 0));
      const st = w2t.reduce((a, b) => a + b, 0);
      const sb = w2b.reduce((a, b) => a + b, 0);
      const s2pe = new Float32Array(NP);
      for (let i = 0; i < NP; i++) s2pe[i] = pmts[i].top ? (0.7 * s2 * w2t[i]) / st : (0.3 * s2 * w2b[i]) / sb;
      const s2rays: Ray[] = [];
      for (let k = 0; k < 40; k++) {
        const top = k < 30;
        const i = pick(top ? w2t : w2b, r());
        s2rays.push({ to: i, t: (top ? 1.0 : 1.2) + 0.5 * r() });
      }
      const cloud = Array.from({ length: Math.min(MAXE, ne) }, () => [gaussian(r), gaussian(r), gaussian(r), r()] as [number, number, number, number]);
      return { kind, p: [x, y, z], depth, dt: depth / V_D, s1, s2, ne, logR, s1pe, s2pe, s1rays, s2rays, nTop1, rec: [x + 0.008 * gaussian(r), z + 0.008 * gaussian(r)], cloud };
    };

    // populations for the S2/S1 plot (shape only, seeded)
    const rp = mulberry32(31);
    const erPts = Array.from({ length: 80 }, () => {
      const s1 = 3 * (60 / 3) ** rp();
      return { s1, y: erShape(s1) + 0.1 * gaussian(rp) };
    });
    const nrPts = Array.from({ length: 18 }, () => {
      const s1 = 3 * (40 / 3) ** rp();
      return { s1, y: nrShape(s1) + 0.1 * gaussian(rp) };
    });
    // background sample for the fiducial cut (illustrative)
    const N_BG = Math.round(360 * Math.max(0.5, ctx.quality));
    const bgIn: number[] = [];
    const bgOut: number[] = [];
    for (let i = 0; i < N_BG; i++) {
      const u = rp();
      let rr: number;
      let dd: number;
      const expo = (l: number) => -l * Math.log(1 - rp() * 0.999);
      if (u < 0.4) {
        rr = R_TPC - expo(0.06);
        dd = rp() * LD;
      } else if (u < 0.55) {
        rr = R_TPC * Math.sqrt(rp());
        dd = expo(0.07);
      } else if (u < 0.7) {
        rr = R_TPC * Math.sqrt(rp());
        dd = LD - expo(0.07);
      } else {
        rr = R_TPC * Math.sqrt(rp());
        dd = rp() * LD;
      }
      rr = clamp(rr, 0, R_TPC - 0.005);
      dd = clamp(dd, 0.005, LD - 0.005);
      const ph = rp() * Math.PI * 2;
      const inside = rr < FV.r && dd > FV.z0 && dd < FV.z1;
      (inside ? bgIn : bgOut).push(rr * Math.sin(ph), YG - dd, rr * Math.cos(ph));
    }

    let seed = 1;
    let kind: Kind = 'nr';
    let ev = makeEvent(seed, kind);
    const history: { s1: number; y: number; kind: Kind }[] = [];
    const remember = () => history.push({ s1: ev.s1, y: ev.logR, kind: ev.kind });
    remember();
    let fidOn = true;

    // ---------------- stage ----------------
    let state: St = 'cutaway';
    let ts = 1e3;
    const lv = { tank: 0, cryo: 1, fid: 0, bg: 0, fidCut: 1 };
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: { az: AZ0 - 0.3, polar: 1.32, radius: 3.4, target: [0, 0, 0] }, autoRotate: 0.04, tick: (dt) => tickFn(dt) });
    const { scene, c } = st;
    const narrow = () => st.size.w < 600;
    const disc = discTexture(THREE);

    const mkLine = (col: THREE.Color, op: number) => new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false });
    const mkFill = (col: THREE.Color, op: number) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
    const lightBlend = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    const steel = c.mix(dark ? 0.5 : 0.55);

    // --- water tank and vetoes ---
    const tankG = new THREE.Group();
    scene.add(tankG);
    const tankMat = mkLine(c.mix(0.5), 0.55);
    {
      const pts: number[] = [];
      const R = WT_D / 2;
      for (const y of [WT_H / 2, -WT_H / 2]) arc(pts, R, y, 0, Math.PI * 2, 72);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        pts.push(R * Math.sin(a), WT_H / 2, R * Math.cos(a), R * Math.sin(a), -WT_H / 2, R * Math.cos(a));
      }
      tankG.add(segs(THREE, pts, tankMat));
      const nvp: number[] = [];
      for (const y of [NV.h / 2, -NV.h / 2]) arc(nvp, NV.r, y, 0, Math.PI * 2, 48);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        nvp.push(NV.r * Math.sin(a), NV.h / 2, NV.r * Math.cos(a), NV.r * Math.sin(a), -NV.h / 2, NV.r * Math.cos(a));
      }
      tankG.add(segs(THREE, nvp, tankMat));
    }
    const vetoMat = new THREE.MeshBasicMaterial({ color: c.mix(0.45), transparent: true, opacity: 0.9, side: THREE.DoubleSide });
    const m4 = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 0, 1);
    const placeDisc = (mesh: THREE.InstancedMesh, i: number, p: V3, n: V3) => {
      q4.setFromUnitVectors(up, new THREE.Vector3(...n));
      m4.compose(new THREE.Vector3(...p), q4, new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, m4);
    };
    {
      const mv = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 12), vetoMat, 84);
      let k = 0;
      const R = WT_D / 2 - 0.02;
      for (let ring = 0; ring < 4; ring++)
        for (let j = 0; j < 18; j++) {
          const a = ((j + (ring % 2) * 0.5) / 18) * Math.PI * 2;
          placeDisc(mv, k++, [R * Math.sin(a), -WT_H / 2 + 1.4 + ring * 2.5, R * Math.cos(a)], [-Math.sin(a), 0, -Math.cos(a)]);
        }
      for (let j = 0; j < 12; j++) {
        const a = (j / 12) * Math.PI * 2;
        placeDisc(mv, k++, [3.2 * Math.sin(a), -WT_H / 2 + 0.02, 3.2 * Math.cos(a)], [0, 1, 0]);
      }
      const nv = new THREE.InstancedMesh(new THREE.CircleGeometry(0.1, 12), vetoMat, 120);
      k = 0;
      for (let ring = 0; ring < 6; ring++)
        for (let j = 0; j < 20; j++) {
          const a = ((j + (ring % 2) * 0.5) / 20) * Math.PI * 2;
          placeDisc(nv, k++, [(NV.r - 0.02) * Math.sin(a), -NV.h / 2 + 0.35 + ring * 0.5, (NV.r - 0.02) * Math.cos(a)], [-Math.sin(a), 0, -Math.cos(a)]);
        }
      mv.frustumCulled = false;
      nv.frustumCulled = false;
      tankG.add(mv, nv);
    }

    // --- cryostat ---
    const cryoG = new THREE.Group();
    scene.add(cryoG);
    const cryoFill = mkFill(steel, dark ? 0.07 : 0.06);
    const cryoLine = mkLine(steel, 0.6);
    for (const [d, h] of [
      [CI_D, CI_H],
      [CO_D, CO_H],
    ]) {
      cryoG.add(new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2, h, 48, 1, true, CUT0, CUTL), cryoFill));
      const pts: number[] = [];
      for (const y of [h / 2, -h / 2]) arc(pts, d / 2, y, CUT0, CUT0 + CUTL, 48);
      for (const a of [CUT0, CUT0 + CUTL]) pts.push((d / 2) * Math.sin(a), h / 2, (d / 2) * Math.cos(a), (d / 2) * Math.sin(a), -h / 2, (d / 2) * Math.cos(a));
      cryoG.add(segs(THREE, pts, cryoLine));
    }

    // --- TPC ---
    const tpcG = new THREE.Group();
    scene.add(tpcG);
    const ptfeFill = mkFill(c.mix(dark ? 0.55 : 0.3), dark ? 0.08 : 0.1);
    tpcG.add(new THREE.Mesh(new THREE.CylinderGeometry(R_TPC + 0.004, R_TPC + 0.004, YT - YB, 24, 1, true, CUT0, CUTL), ptfeFill));
    {
      const pts: number[] = [];
      for (let i = 0; i <= 18; i++) {
        const a = CUT0 + (CUTL * i) / 18;
        pts.push(R_TPC * Math.sin(a), YT, R_TPC * Math.cos(a), R_TPC * Math.sin(a), YB, R_TPC * Math.cos(a));
      }
      tpcG.add(segs(THREE, pts, mkLine(c.mix(0.45), 0.25)));
      const rings: number[] = [];
      for (let k = 0; k < num('XNT_GUARD_RINGS'); k++) arc(rings, R_TPC + 0.025, YC + ((k + 0.5) * LD) / 64, CUT0, CUT0 + CUTL, 40);
      tpcG.add(segs(THREE, rings, mkLine(c.mix(0.5), 0.16)));
    }
    // liquid xenon (up to the surface) and the surface itself
    const lxeFill = mkFill(c.accent2.clone(), dark ? 0.16 : 0.08);
    const lxe = new THREE.Mesh(new THREE.CylinderGeometry(R_TPC, R_TPC, YS - YB, 24, 1, true, CUT0, CUTL), lxeFill);
    lxe.position.y = (YS + YB) / 2;
    tpcG.add(lxe);
    const surf = new THREE.Mesh(new THREE.CircleGeometry(R_TPC, 48, CUT0 - Math.PI / 2, CUTL), mkFill(c.accent2.clone(), dark ? 0.22 : 0.14));
    surf.rotation.x = -Math.PI / 2;
    surf.position.y = YS;
    tpcG.add(surf);
    // electrodes: rim + wires every 5 cm
    const elMat = mkLine(c.fg.clone(), dark ? 0.3 : 0.32);
    for (const y of [YG, YA, YC]) {
      const pts: number[] = [];
      arc(pts, R_TPC, y, 0, Math.PI * 2, 72);
      for (let x = -R_TPC + 0.1; x < R_TPC; x += 0.1) {
        const hz = Math.sqrt(R_TPC * R_TPC - x * x);
        pts.push(x, y, -hz, x, y, hz);
      }
      tpcG.add(segs(THREE, pts, elMat));
    }
    // PMTs: windows (coloured per hit) and bodies
    const winMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(PMT_R * 0.9, 14), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), NP);
    const bodyMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(PMT_R, PMT_R, PMT_L, 12), new THREE.MeshBasicMaterial({ color: c.mix(dark ? 0.28 : 0.38), transparent: true, opacity: 0.85 }), NP);
    const offCol = c.mix(dark ? 0.3 : 0.22);
    pmts.forEach((q, i) => {
      const y = pmtY(i);
      placeDisc(winMesh, i, [q.x, y, q.z], q.top ? [0, -1, 0] : [0, 1, 0]);
      m4.makeTranslation(q.x, q.top ? y + PMT_L / 2 + 0.002 : y - PMT_L / 2 - 0.002, q.z);
      bodyMesh.setMatrixAt(i, m4);
      winMesh.setColorAt(i, offCol);
    });
    winMesh.frustumCulled = false;
    bodyMesh.frustumCulled = false;
    tpcG.add(winMesh, bodyMesh);

    // --- fiducial volume and background sample ---
    const fidG = new THREE.Group();
    tpcG.add(fidG);
    const fidLineMat = mkLine(c.accent.clone(), 0.85);
    const fidFill = mkFill(c.accent.clone(), 0.06);
    {
      const h = FV.z1 - FV.z0;
      const m = new THREE.Mesh(new THREE.CylinderGeometry(FV.r, FV.r, h, 40, 1, true, CUT0, CUTL), fidFill);
      m.position.y = YG - (FV.z0 + FV.z1) / 2;
      fidG.add(m);
      const pts: number[] = [];
      for (const d of [FV.z0, FV.z1]) arc(pts, FV.r, YG - d, 0, Math.PI * 2, 60);
      for (const a of [CUT0, CUT0 + CUTL]) pts.push(FV.r * Math.sin(a), YG - FV.z0, FV.r * Math.cos(a), FV.r * Math.sin(a), YG - FV.z1, FV.r * Math.cos(a));
      fidG.add(segs(THREE, pts, fidLineMat));
    }
    const mkPts = (arr: number[], col: THREE.Color, size: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color: col, size, sizeAttenuation: false, map: disc, transparent: true, depthWrite: false, alphaTest: 0.05 }));
      p.frustumCulled = false;
      return p;
    };
    const bgInP = mkPts(bgIn, c.fg.clone(), 4);
    const bgOutP = mkPts(bgOut, c.fg.clone(), 4);
    tpcG.add(bgInP, bgOutP);

    // --- event objects ---
    const evG = new THREE.Group();
    scene.add(evG);
    const mkTrack = (dashed: boolean, col: THREE.Color) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
      const mat = dashed ? new THREE.LineDashedMaterial({ color: col, dashSize: 0.04, gapSize: 0.03, transparent: true }) : new THREE.LineBasicMaterial({ color: col, transparent: true });
      const l = new THREE.Line(g, mat);
      l.frustumCulled = false;
      evG.add(l);
      return {
        l,
        set(a: V3, b: V3) {
          const pa = g.getAttribute('position') as THREE.BufferAttribute;
          pa.setXYZ(0, ...a);
          pa.setXYZ(1, ...b);
          pa.needsUpdate = true;
          if (dashed) l.computeLineDistances();
        },
      };
    };
    const inWimp = mkTrack(true, c.fg.clone());
    const outWimp = mkTrack(true, c.fg.clone());
    const inGam = mkTrack(false, c.accent.clone());
    const outGam = mkTrack(false, c.accent.clone());
    const recoilDot = new THREE.Mesh(new THREE.SphereGeometry(0.011, 14, 10), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true }));
    evG.add(recoilDot);
    const flashMat = new THREE.PointsMaterial({ color: c.accent, size: 46, sizeAttenuation: false, map: disc, transparent: true, depthWrite: false, blending: lightBlend });
    const flashGeo = new THREE.BufferGeometry();
    flashGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
    const flash = new THREE.Points(flashGeo, flashMat);
    flash.frustumCulled = false;
    evG.add(flash);
    const mkRays = () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MAXR * 6), 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: c.accent, transparent: true, opacity: dark ? 0.55 : 0.6, blending: lightBlend, depthWrite: false }));
      l.frustumCulled = false;
      evG.add(l);
      return l;
    };
    const rays1 = mkRays();
    const rays2 = mkRays();
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MAXE * 3), 3));
    const eMat = new THREE.PointsMaterial({ color: c.fg, size: 4, sizeAttenuation: false, map: disc, transparent: true, depthWrite: false, alphaTest: 0.05 });
    const ePts = new THREE.Points(eGeo, eMat);
    ePts.frustumCulled = false;
    evG.add(ePts);
    const pathMat = new THREE.LineDashedMaterial({ color: c.accent, dashSize: 0.025, gapSize: 0.02, transparent: true, opacity: 0.8 });
    const recLineGeo = new THREE.BufferGeometry();
    recLineGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
    const recLine = new THREE.Line(recLineGeo, pathMat);
    recLine.frustumCulled = false;
    evG.add(recLine);
    const recRing = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.0035, 6, 32), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true }));
    recRing.rotation.x = Math.PI / 2;
    evG.add(recRing);
    const evMark = new THREE.Mesh(new THREE.SphereGeometry(0.014, 14, 10), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true }));
    evG.add(evMark);

    // ---------------- HUD ----------------
    const hud = st.hud;
    const right = (y: number, r = R_TPC + 0.03): V3 => [r * Math.sin(AZ0 + Math.PI / 2 - 0.15), y, r * Math.cos(AZ0 + Math.PI / 2 - 0.15)];
    const left = (y: number, r = R_TPC + 0.03): V3 => [r * Math.sin(AZ0 - Math.PI / 2 + 0.15), y, r * Math.cos(AZ0 - Math.PI / 2 + 0.15)];
    const aTank = hud.anchor(L('tank'), [WT_D / 2 * Math.sin(AZ0 + 1.2), WT_H / 2 - 1.2, WT_D / 2 * Math.cos(AZ0 + 1.2)], { dx: 8 });
    const aNv = hud.anchor(L('nveto'), left(NV.h / 2 - 0.3, NV.r), { dx: -8, align: 'right' });
    const aCryo = hud.anchor(L('cryo'), right(CO_H / 2 - 0.1, CO_D / 2), { dx: 8, dy: -6 });
    const aTop = hud.anchor(L('topArr'), left(YT + 0.07), { dx: -8, align: 'right' });
    const aBot = hud.anchor(L('botArr'), left(YB - 0.07), { dx: -8, align: 'right' });
    const aGap = hud.anchor(L('gasGap'), right(YA), { dx: 8, dy: -4 });
    const aCath = hud.anchor(L('cathode'), right(YC), { dx: 8 });
    const aRings = hud.anchor(L('rings'), right(YG - 0.45, R_TPC + 0.03), { dx: 8 });
    const aLxe = hud.anchor(L('lxe'), left(0.1), { dx: -8, align: 'right' });
    const aPart = hud.anchor('', [0, 0, 0], { dx: 8, dy: -8 });
    const aRec = hud.anchor('', [0, 0, 0], { dx: 12, color: th.accent });
    const aCloud = hud.anchor('', [0, 0, 0], { dx: 20, dy: -14, mono: true });
    const aZ = hud.anchor('', [0, 0, 0], { dx: 10, mono: true, color: th.accent });
    const aScale = hud.anchor(L('gapScale'), [0, 0, 0], { dx: 10, dy: 2 });
    const allA = [aTank, aNv, aCryo, aTop, aBot, aGap, aCath, aRings, aLxe, aPart, aRec, aCloud, aZ, aScale];
    const hInfo = hud.fixed('left:14px;top:12px;line-height:1.5;white-space:normal;max-width:min(300px, 46%)');
    const hNote = hud.fixed('left:14px;bottom:12px;line-height:1.4;white-space:normal;opacity:.8;max-width:calc(100% - 28px)');

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const bNew = ui.button(L('ctlNew'), () => {
      seed++;
      ev = makeEvent(seed, kind);
      remember();
      apply(state, false, true);
    });
    const cKind = ui.choice<Kind>(
      L('ctlKind'),
      [
        { value: 'nr', label: L('ctlNR') },
        { value: 'er', label: L('ctlER') },
      ],
      'nr',
      (v) => {
        kind = v;
        seed++;
        ev = makeEvent(seed, kind);
        remember();
        apply(state, false, true);
      },
    );
    const cFid = ui.choice<'on' | 'off'>(
      L('ctlFid'),
      [
        { value: 'on', label: L('ctlOn') },
        { value: 'off', label: L('ctlOff') },
      ],
      'on',
      (v) => {
        fidOn = v === 'on';
        st.wake();
      },
    );
    const showCtl = () => {
      const m: Record<St, typeof bNew[]> = {
        exterior: [],
        cutaway: [],
        recoil: [bNew, cKind],
        s1: [bNew],
        drift: [bNew],
        s2: [bNew],
        reconstruct: [bNew, cFid],
        's2-s1-ratio': [bNew, cKind],
      };
      ui.only(m[state]);
    };

    // ---------------- overlay (insets) ----------------
    const ov = createOverlay(ctx.container);
    const g = ov.g;
    const stripRect = (): Rect => {
      const w = st.size.w;
      const h = st.size.h;
      if (narrow()) return { x: 8, y: h - 112, w: state === 's2' || state === 'reconstruct' ? w * 0.56 - 12 : w - 16, h: 104 };
      const ww = Math.min(330, w * 0.4);
      return { x: w - ww - 14, y: 64, w: ww, h: 128 };
    };
    const mapRect = (): Rect => {
      const w = st.size.w;
      const h = st.size.h;
      if (narrow()) return { x: w * 0.56, y: h - 112, w: w * 0.44 - 8, h: 104 };
      const sr = stripRect();
      return { x: sr.x, y: sr.y + sr.h + 10, w: sr.w, h: Math.min(190, h * 0.3) };
    };
    const drawStrip = (a: number) => {
      const R = stripRect();
      inset(g, th, R, a);
      g.save();
      g.globalAlpha = a;
      const pr: Rect = { x: R.x + 12, y: R.y + 24, w: R.w - 24, h: R.h - 62 };
      const p = plot(g, ctx, pr, { min: -0.1, max: 2.4, ticks: [0, 1, 2].map((v) => ({ v, label: f0(v) })) }, { min: 0, max: 1.15, ticks: [] });
      p.axes();
      const s1A = state === 's1' ? smooth(0.3, 0.9, ts) : 1;
      const s2A = state === 's2' ? smooth(1.0, 1.8, ts) : state === 'reconstruct' ? 1 : 0;
      const k1 = Math.max(1, Math.round((0.25 * ev.s2) / ev.s1 / 5) * 5);
      const h1 = (ev.s1 * k1) / ev.s2;
      const curT = state === 'drift' ? driftClock() : -1;
      const pts: [number, number][] = [];
      for (let i = 0; i <= 300; i++) {
        const t = -0.1 + (2.5 * i) / 300;
        let v = s1A * h1 * Math.exp(-0.5 * (t / 0.008) ** 2);
        v += s2A * Math.exp(-0.5 * ((t - ev.dt) / 0.02) ** 2);
        pts.push([t, v]);
      }
      p.path(pts, { color: th.accent, width: 1.5 });
      if (curT >= 0) {
        p.vline(curT, { color: th.fg, alpha: 0.55, dash: [2, 3] });
        say(g, `t = ${f2(curT)} ms`, p.X(curT) + 5, pr.y + 8, { mono: true, color: th.fg, alpha: 0.85 });
      }
      say(g, `S1 ×${f0(k1)}`, p.X(0) + 6, p.Y(h1 * s1A) - 2, { color: th.fg, alpha: 0.85 * s1A, size: 11 });
      if (s2A > 0.01) say(g, 'S2', p.X(ev.dt) + 8, p.Y(0.85), { color: th.fg, alpha: 0.9 * s2A });
      if (state === 'reconstruct') {
        const y = p.Y(0.5);
        g.save();
        g.strokeStyle = th.accent;
        g.globalAlpha = a;
        g.beginPath();
        g.moveTo(p.X(0), y);
        g.lineTo(p.X(ev.dt), y);
        g.stroke();
        g.restore();
        say(g, `Δt = ${f2(ev.dt)} ms`, (p.X(0) + p.X(ev.dt)) / 2, y - 9, { align: 'center', mono: true, color: th.accent, alpha: a });
      }
      say(g, narrow() ? L('timeAxisS') : L('timeAxis'), R.x + R.w - 12, R.y + R.h - 9, { align: 'right', color: th.fg, alpha: 0.7 });
      say(g, narrow() ? stripHead : L('pmtSum'), R.x + 12, R.y + 11, { color: th.fg, alpha: 0.85 });
      g.restore();
    };
    const drawMap = (a: number) => {
      const R = mapRect();
      inset(g, th, R, a);
      g.save();
      g.globalAlpha = a;
      const rad = Math.min(R.w * 0.5 - 10, (R.h - 30) / 2);
      const cx = R.x + R.w / 2;
      const cy = R.y + 20 + rad + 2;
      const s = rad / (R_TPC + 0.02);
      const az = st.orbit.pose.az;
      const P = (x: number, z: number): [number, number] => [cx + s * (x * Math.cos(az) - z * Math.sin(az)), cy + s * (x * Math.sin(az) + z * Math.cos(az))];
      g.strokeStyle = th.fg;
      g.globalAlpha = 0.35 * a;
      g.beginPath();
      g.arc(cx, cy, s * R_TPC, 0, Math.PI * 2);
      g.stroke();
      const lit = state === 's2' ? smooth(1.2, 2.0, ts) : 1;
      let mx = 0;
      for (let i = 0; i < N_TOP; i++) mx = Math.max(mx, ev.s2pe[i]);
      for (let i = 0; i < N_TOP; i++) {
        const [x, y] = P(pmts[i].x, pmts[i].z);
        const u = ev.s2pe[i] / mx;
        g.globalAlpha = a * (u > 0.004 ? 0.25 + 0.75 * lit : 0.12);
        g.fillStyle = u > 0.004 ? heat(th, Math.sqrt(u)) : th.fg;
        g.beginPath();
        g.arc(x, y, Math.max(1.2, s * PMT_R * 0.92), 0, Math.PI * 2);
        g.fill();
      }
      if (state === 'reconstruct') {
        const k = smooth(0.6, 1.2, ts);
        const [x, y] = P(ev.rec[0], ev.rec[1]);
        g.globalAlpha = k * a;
        g.strokeStyle = th.fg;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(x - 7, y);
        g.lineTo(x + 7, y);
        g.moveTo(x, y - 7);
        g.lineTo(x, y + 7);
        g.stroke();
      }
      g.restore();
      say(g, narrow() ? L('mapTitleS') : L('mapTitle'), R.x + 10, R.y + 11, { color: th.fg, alpha: 0.85 * a });
    };
    const drawRatio = (a: number) => {
      const w = st.size.w;
      const h = st.size.h;
      const R: Rect = narrow() ? { x: 8, y: h * 0.47, w: w - 16, h: h * 0.53 - 8 } : { x: w * 0.44, y: 60, w: w * 0.56 - 14, h: Math.min(h - 120, 460) };
      inset(g, th, R, a);
      g.save();
      g.globalAlpha = a;
      const pr: Rect = { x: R.x + 44, y: R.y + 30, w: R.w - 60, h: R.h - 90 };
      const pl = plot(g, ctx, pr, { min: 2, max: 100, log: true, label: L('xS1'), ticks: [3, 10, 30, 100].map((v) => ({ v, label: String(v) })) }, { min: 0.9, max: 3.4, label: L('yRatio'), ticks: [1, 2, 3].map((v) => ({ v, label: String(v) })) });
      pl.axes();
      const bandC = (fn: (s: number) => number, col: string, al: number) => {
        g.save();
        g.globalAlpha = al * a;
        g.fillStyle = col;
        g.beginPath();
        const m = 60;
        for (let i = 0; i <= m; i++) {
          const sv = 2 * 50 ** (i / m);
          i ? g.lineTo(pl.X(sv), pl.Y(fn(sv) + 0.2)) : g.moveTo(pl.X(sv), pl.Y(fn(sv) + 0.2));
        }
        for (let i = m; i >= 0; i--) {
          const sv = 2 * 50 ** (i / m);
          g.lineTo(pl.X(sv), pl.Y(fn(sv) - 0.2));
        }
        g.closePath();
        g.fill();
        g.restore();
      };
      const b = smooth(0, 0.8, ts);
      bandC(erShape, th.fg, 0.12 * b);
      bandC(nrShape, th.accent, 0.2 * b);
      const np = smooth(0.3, 1.5, ts);
      const dot = (x: number, y: number, r: number, col: string, al: number, ring = false) => {
        g.save();
        g.globalAlpha = al * a;
        g.beginPath();
        g.arc(x, y, r, 0, Math.PI * 2);
        if (ring) {
          g.strokeStyle = col;
          g.lineWidth = 1.4;
          g.stroke();
        } else {
          g.fillStyle = col;
          g.fill();
        }
        g.restore();
      };
      erPts.slice(0, Math.round(erPts.length * np)).forEach((q) => dot(pl.X(q.s1), pl.Y(q.y), 1.7, th.fg, 0.5));
      nrPts.slice(0, Math.round(nrPts.length * np)).forEach((q) => dot(pl.X(q.s1), pl.Y(q.y), 1.9, th.accent, 0.9));
      history.slice(-30, -1).forEach((q) => dot(pl.X(q.s1), pl.Y(q.y), 4, q.kind === 'nr' ? th.accent : th.fg, 0.8, true));
      const drop = smooth(1.6, 2.4, ts);
      const yEv = 3.4 + (ev.logR - 3.4) * drop;
      dot(pl.X(ev.s1), pl.Y(yEv), 6, ev.kind === 'nr' ? th.accent : th.fg, smooth(1.5, 1.7, ts), true);
      dot(pl.X(ev.s1), pl.Y(yEv), 2.2, ev.kind === 'nr' ? th.accent : th.fg, smooth(1.5, 1.7, ts));
      g.restore();
      const n = narrow();
      say(g, n ? L('erBandS') : L('erBand'), pl.X(2.3), pl.Y(erShape(2.3) + 0.4), { color: th.fg, alpha: 0.9 * a * b });
      say(g, n ? L('nrBandS') : L('nrBand'), pl.X(2.3), pl.Y(nrShape(2.3) - 0.42), { color: th.accent, alpha: a * b });
      if (!n) {
        say(g, L('erWhy'), pl.X(2.3), pl.Y(erShape(2.3) + 0.4) + 15, { color: th.fg, alpha: 0.6 * a * b });
        say(g, L('nrWhy'), pl.X(2.3), pl.Y(nrShape(2.3) - 0.42) + 15, { color: th.accent, alpha: 0.75 * a * b });
      }
      const ka = smooth(2.2, 2.6, ts) * a;
      say(g, `${n ? L('thisEventS') : L('thisEvent')}: S1 = ${f0(ev.s1)}, S2 = ${f0(ev.s2)}`, Math.min(pl.X(ev.s1) + 10, pr.x + pr.w - 4), pl.Y(ev.logR) + (ev.kind === 'er' ? -16 : 18), { align: pl.X(ev.s1) + 10 > pr.x + pr.w * 0.55 ? 'right' : 'left', color: ev.kind === 'nr' ? th.accent : th.fg, alpha: ka, mono: false });
      say(g, L('sketch'), R.x + R.w - 10, R.y + R.h - 12, { align: 'right', color: th.fg, alpha: 0.65 * a });
    };

    // ---------------- per-frame ----------------
    const driftDur = () => Math.max(1.2, (4.4 * ev.dt) / DT_MAX);
    const driftClock = () => ev.dt * clamp((ts - 0.3) / driftDur());
    const endT: Record<St, number> = { exterior: 0, cutaway: 3.4, recoil: 3.0, s1: 2.4, drift: 0, s2: 2.6, reconstruct: 2.0, 's2-s1-ratio': 2.8 };
    const col = new THREE.Color();
    const paint = (pe: Float32Array | null, rays: Ray[] | null, clock: number) => {
      let mx = 0;
      if (pe) for (let i = 0; i < NP; i++) mx = Math.max(mx, pe[i]);
      const arrive = new Float32Array(NP).fill(1e9);
      if (rays) for (const r of rays) arrive[r.to] = Math.min(arrive[r.to], r.t);
      for (let i = 0; i < NP; i++) {
        if (!pe || pe[i] <= 0 || mx <= 0) {
          winMesh.setColorAt(i, offCol);
          continue;
        }
        const u = pe[i] / mx;
        // PMTs without a drawn ray light up when the main front arrives
        const tA = arrive[i] < 1e8 ? arrive[i] : rays && rays.length ? Math.max(...rays.slice(0, 3).map((r) => r.t)) : 0;
        const k = smooth(tA, tA + 0.15, clock);
        col.set(heat(th, Math.sqrt(u)));
        winMesh.setColorAt(i, new THREE.Color().copy(offCol).lerp(col, k * Math.min(1, u * 12)));
      }
      if (winMesh.instanceColor) winMesh.instanceColor.needsUpdate = true;
    };
    const setRays = (l: THREE.LineSegments, rays: Ray[], from: V3, clock: number, travel: number) => {
      const pa = l.geometry.getAttribute('position') as THREE.BufferAttribute;
      let n = 0;
      for (const r of rays.slice(0, MAXR)) {
        const q = pmts[r.to];
        const to: V3 = [q.x, pmtY(r.to), q.z];
        const f = clamp((clock - (r.t - travel)) / travel);
        if (f <= 0) continue;
        pa.setXYZ(2 * n, ...from);
        pa.setXYZ(2 * n + 1, from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f, from[2] + (to[2] - from[2]) * f);
        n++;
      }
      pa.needsUpdate = true;
      l.geometry.setDrawRange(0, 2 * n);
    };
    const setLine2 = (geo: THREE.BufferGeometry, a: V3, b: V3) => {
      const pa = geo.getAttribute('position') as THREE.BufferAttribute;
      pa.setXYZ(0, ...a);
      pa.setXYZ(1, ...b);
      pa.needsUpdate = true;
    };
    const hideAll = () => {
      for (const o of [inWimp.l, outWimp.l, inGam.l, outGam.l, recoilDot, flash, rays1, rays2, ePts, recLine, recRing, evMark]) o.visible = false;
    };
    let lastInfo = '';
    let stripHead = '';
    const info = (html: string, note: string) => {
      const key = html + '|' + note;
      if (key === lastInfo) return;
      lastInfo = key;
      hInfo.innerHTML = html;
      hNote.textContent = note;
    };
    const layoutHud = () => {
      const n = narrow();
      // phone: controls take the top-left corner and the insets the bottom band, so the text sits just above the insets
      hInfo.style.top = n ? '' : '12px';
      hInfo.style.bottom = n ? (state === 'cutaway' || state === 'exterior' || state === 'recoil' ? '34px' : '122px') : '';
      hInfo.style.maxWidth = n ? 'calc(100% - 28px)' : 'min(300px, 46%)';
      const wide = state === 'cutaway' || state === 'exterior' || state === 'recoil';
      // phone: in the readout states the numbers go into the inset header instead (no room for a text block)
      hInfo.style.display = n && !wide ? 'none' : '';
      hNote.style.display = n && !wide ? 'none' : '';
      aTop.el.textContent = n ? L('topArrS') : L('topArr');
      aBot.el.textContent = n ? L('botArrS') : L('botArr');
      // desktop: the control bar takes the bottom-left corner, the note sits above it
      hNote.style.bottom = !n && state !== 'cutaway' && state !== 'exterior' ? '52px' : '12px';
      hNote.style.maxWidth = n ? 'calc(100% - 28px)' : state === 's2-s1-ratio' ? '40%' : 'calc(100% - 28px)';
    };

    const update = () => {
      const [ex, ey, ez] = ev.p;
      hideAll();
      tankG.visible = lv.tank > 0.01;
      tankMat.opacity = 0.55 * lv.tank;
      vetoMat.opacity = 0.9 * lv.tank;
      cryoG.visible = lv.cryo > 0.01;
      cryoFill.opacity = (dark ? 0.07 : 0.06) * lv.cryo;
      cryoLine.opacity = 0.6 * lv.cryo;
      fidG.visible = lv.fid > 0.01;
      fidLineMat.opacity = 0.85 * lv.fid * (0.35 + 0.65 * lv.fidCut);
      fidFill.opacity = 0.06 * lv.fid * lv.fidCut;
      bgInP.visible = bgOutP.visible = lv.bg > 0.01;
      (bgInP.material as THREE.PointsMaterial).opacity = lv.bg * 0.85;
      (bgOutP.material as THREE.PointsMaterial).opacity = lv.bg * (0.85 - 0.65 * lv.fidCut);
      (bgInP.material as THREE.PointsMaterial).color.copy(c.fg).lerp(c.accent, lv.fidCut);
      for (const a of allA) a.alpha = 0;
      const n = narrow();
      let pe: Float32Array | null = null;
      let rays: Ray[] | null = null;
      let clock = ts;

      if (state === 'exterior' || state === 'cutaway') {
        const zoomed = state === 'cutaway' && ts > 1.6;
        if (!zoomed) {
          aTank.alpha = 1;
          aNv.alpha = 1;
          aCryo.alpha = n ? 0 : 1;
        } else {
          const k = smooth(2.2, 2.8, ts);
          for (const a of [aTop, aBot, aGap, aCath, aLxe]) a.alpha = k;
          aRings.alpha = n ? 0 : k;
        }
        info(L('infoCut').replace(/\n/g, '<br>'), L('noteCut'));
      } else if (state === 'recoil') {
        const tIn = 1.4;
        const nr = ev.kind === 'nr';
        const dirIn: V3 = nr ? [-0.55, -0.25, 0.8] : [-0.9, 0.05, 0.42];
        const len = nr ? 2.4 : R_TPC * 1.1 + 0.6;
        const start: V3 = [ex - dirIn[0] * len, ey - dirIn[1] * len, ez - dirIn[2] * len];
        const u = clamp(ts / tIn);
        const head: V3 = [start[0] + (ex - start[0]) * u, start[1] + (ey - start[1]) * u, start[2] + (ez - start[2]) * u];
        (nr ? inWimp : inGam).set(start, head);
        (nr ? inWimp : inGam).l.visible = true;
        const v = clamp((ts - tIn) / 1.2);
        if (v > 0) {
          const dOut: V3 = nr ? [-0.45, -0.45, 0.77] : [-0.3, 0.6, 0.74];
          const L2 = nr ? 2.2 * v : 0.12 * v; // the WIMP leaves the detector; the Compton gamma's electron goes ~ mm (drawn 0.1 m)
          (nr ? outWimp : outGam).set([ex, ey, ez], [ex + dOut[0] * L2, ey + dOut[1] * L2, ez + dOut[2] * L2]);
          (nr ? outWimp : outGam).l.visible = true;
          recoilDot.visible = true;
          recoilDot.position.set(ex, ey, ez);
          recoilDot.scale.setScalar(0.4 + 0.6 * smooth(0, 0.3, v));
        }
        aPart.el.textContent = narrow() ? (nr ? L('wimpS') : L('gammaS')) : nr ? L('wimp') : L('gamma');
        aPart.pos = [start[0] + (ex - start[0]) * 0.6, start[1] + (ey - start[1]) * 0.6, start[2] + (ez - start[2]) * 0.6];
        aPart.alpha = 1;
        aRec.el.textContent = nr ? L('nucleus') : L('electronRec');
        aRec.pos = [ex, ey, ez];
        aRec.alpha = smooth(tIn, tIn + 0.4, ts);
        info(nr ? L('infoNR') : L('infoER'), L('noteRecoil'));
      } else if (state === 's1') {
        flash.visible = true;
        flash.position.set(ex, ey, ez);
        flashMat.size = 46;
        flashMat.opacity = (1 - smooth(0.15, 1.0, ts)) * smooth(0, 0.1, ts);
        evMark.visible = true;
        evMark.position.set(ex, ey, ez);
        rays1.visible = true;
        setRays(rays1, ev.s1rays, ev.p, ts, 0.5);
        pe = ev.s1pe;
        rays = ev.s1rays;
        const k = smooth(1.2, 1.8, ts);
        stripHead = `S1: ${f0(ev.s1)} (${L('top')} ${f0(ev.nTop1)} · ${L('bottom')} ${f0(Math.round(ev.s1) - ev.nTop1)})`;
        info(`S1: ${f0(ev.s1)} ${L('photons')}<br>${L('top')} ${f0(ev.nTop1)} · ${L('bottom')} ${f0(Math.round(ev.s1) - ev.nTop1)}`, L('noteS1'));
        hInfo.style.opacity = String(k);
      } else if (state === 'drift') {
        ePts.visible = true;
        evMark.visible = true;
        evMark.position.set(ex, ey, ez);
        const u = clamp((ts - 0.3) / driftDur());
        const pa = eGeo.getAttribute('position') as THREE.BufferAttribute;
        const sig = 0.004 + 0.03 * Math.sqrt((u * ev.dt) / DT_MAX);
        const y0 = ey + (YG - ey) * u;
        ev.cloud.forEach(([gx, gy, gz], i) => pa.setXYZ(i, ex + gx * sig, Math.min(YG - 0.002, y0 + gy * sig * 0.6), ez + gz * sig));
        pa.needsUpdate = true;
        eGeo.setDrawRange(0, ev.cloud.length);
        eMat.opacity = 1;
        recLine.visible = true;
        setLine2(recLineGeo, [ex, ey, ez], [ex, YG, ez]);
        recLine.computeLineDistances();
        aCloud.el.textContent = `${f0(ev.ne)} e⁻`;
        aCloud.pos = [ex, y0, ez];
        aCloud.alpha = 1;
        stripHead = `${f2(ev.depth)} m ÷ ${ctx.formatNumber(V_D, { maximumFractionDigits: 3 })} mm/µs = ${f2(ev.dt)} ms`;
        info(`${L('driftV')}<br>${L('depth')} ${f2(ev.depth)} m → Δt = ${f2(ev.dt)} ms`, ev.cloud.length < ev.ne ? L('noteDriftThin') : L('noteDrift'));
      } else if (state === 's2') {
        const u = clamp(ts / 0.9);
        ePts.visible = u < 1;
        const pa = eGeo.getAttribute('position') as THREE.BufferAttribute;
        const sig = 0.004 + 0.03 * Math.sqrt(ev.dt / DT_MAX);
        const y0 = YG - 0.01 + (YA - YG + 0.01) * u;
        ev.cloud.forEach(([gx, gy, gz], i) => pa.setXYZ(i, ex + gx * sig, y0 + gy * 0.002, ez + gz * sig));
        pa.needsUpdate = true;
        eGeo.setDrawRange(0, ev.cloud.length);
        eMat.opacity = 1 - smooth(0.7, 0.9, ts);
        flash.visible = true;
        flash.position.set(ex, YGAS, ez);
        flashMat.size = 90;
        flashMat.opacity = smooth(0.55, 0.85, ts) * (1 - 0.6 * smooth(1.6, 2.4, ts));
        rays2.visible = true;
        setRays(rays2, ev.s2rays, [ex, YGAS, ez], ts, 0.35);
        pe = ev.s2pe;
        rays = ev.s2rays;
        aScale.pos = [ex + 0.02, YG, ez];
        aScale.alpha = n ? 0 : 1;
        aGap.alpha = 0;
        stripHead = `S2: ${f0(ev.s2)} PE = ${f0(ev.ne)} e⁻`;
        info(`S2: ${f0(ev.s2)} PE = ${f0(ev.ne)} e⁻ × ${f1(G2)} PE`, L('noteS2'));
      } else if (state === 'reconstruct') {
        pe = ev.s2pe;
        clock = 99;
        const [rx, rz] = ev.rec;
        const k = smooth(0.2, 1.4, ts);
        recLine.visible = true;
        setLine2(recLineGeo, [rx, YT, rz], [rx, YT + (ey - YT) * k, rz]);
        recLine.computeLineDistances();
        const m = smooth(1.3, 1.7, ts);
        recRing.visible = evMark.visible = m > 0.01;
        recRing.position.set(rx, ey, rz);
        evMark.position.set(rx, ey, rz);
        (recRing.material as THREE.MeshBasicMaterial).opacity = m;
        aRec.el.textContent = L('recPos');
        aRec.pos = [rx, ey, rz];
        aRec.alpha = m;
        aZ.el.innerHTML = `z = v<sub>d</sub> Δt = ${f2(ev.depth)} m`;
        aZ.pos = [rx, (YG + ey) / 2, rz];
        aZ.alpha = n ? 0 : m;
        stripHead = `x ${f1(rx * 100)}, y ${f1(rz * 100)}, z ${f1(ev.depth * 100)} cm`;
        const inFV = Math.hypot(ev.rec[0], ev.rec[1]) < FV.r && ev.depth > FV.z0 && ev.depth < FV.z1;
        const kept = bgIn.length / 3;
        info(
          `x = ${f1(rx * 100)} cm, y = ${f1(rz * 100)} cm, z = ${f1(ev.depth * 100)} cm${inFV ? ' · ' + L('evIn') : ''}<br>${fidOn ? `${L('fidKept')} ${f0(kept)} / ${f0(kept + bgOut.length / 3)}` : L('fidOff')}`,
          L('noteRec'),
        );
      } else if (state === 's2-s1-ratio') {
        evMark.visible = true;
        evMark.position.set(ex, ey, ez);
        info(`S2 / S1 = ${f0(ev.s2 / ev.s1)}: ${ev.kind === 'nr' ? L('inNR') : L('inER')}`, L('noteRatio'));
      }
      if (state !== 's1') hInfo.style.opacity = '1';
      paint(pe, rays, clock);
      ov.begin(st.size.w, st.size.h);
      const stripOn = state === 's1' || state === 'drift' || state === 's2' || state === 'reconstruct';
      if (stripOn) drawStrip(1);
      if (state === 's2' || state === 'reconstruct') drawMap(state === 's2' ? smooth(1.0, 1.4, ts) : 1);
      if (state === 's2-s1-ratio') drawRatio(smooth(0, 0.4, ts));
    };

    tickFn = (dt) => {
      if (dt > 0) ts += dt;
      const tg = {
        tank: state === 'exterior' || (state === 'cutaway' && ts < 1.6) ? 1 : 0,
        cryo: state === 'exterior' || state === 'cutaway' ? 1 : 0.25,
        fid: state === 'reconstruct' ? 1 : 0,
        bg: state === 'reconstruct' ? 1 : 0,
        fidCut: fidOn ? 1 : 0,
      };
      let moving = false;
      for (const k of Object.keys(tg) as (keyof typeof tg)[]) {
        lv[k] = dt > 0 ? approach(lv[k], tg[k], dt, 0.3) : tg[k];
        if (Math.abs(lv[k] - tg[k]) > 1e-3) moving = true;
        else lv[k] = tg[k];
      }
      if (state === 'cutaway' && ts > 1.6 && !zoomDone) {
        zoomDone = true;
        st.orbit.goTo(pose('cutaway'), false);
      }
      update();
      const end = state === 'drift' ? 0.6 + driftDur() : endT[state];
      return moving || ts < end;
    };

    let zoomDone = true;
    const pose = (s: St): OrbitPose => {
      const [ex, ey, ez] = ev.p;
      const n = narrow();
      const az = AZ0 - 0.3;
      // wide panels: the insets sit top-right, so the detector moves a little to the left
      const aside = (p: OrbitPose): OrbitPose => (n ? p : { ...p, target: [p.target[0] + 0.13 * p.radius * Math.cos(az), p.target[1], p.target[2] - 0.13 * p.radius * Math.sin(az)] });
      switch (s) {
        case 'exterior':
          return { az, polar: 1.22, radius: 22, target: [0, -0.4, 0] };
        case 'cutaway':
          return { az, polar: 1.3, radius: n ? 5.6 : 4.5, target: [0, n ? -0.45 : 0, 0] };
        case 'recoil':
          return { az: az - 0.1, polar: 1.36, radius: n ? 3.2 : 2.8, target: [ex, ey, ez] };
        case 's1':
          return aside({ az, polar: 1.34, radius: n ? 5.4 : 4.3, target: [0, n ? -0.6 : 0, 0] });
        case 'drift':
          return aside({ az, polar: 1.4, radius: n ? 4.4 : 3.0, target: [ex, (ey + YG) / 2 - (n ? 0.5 : 0), ez] });
        case 's2':
          return { az, polar: 1.68, radius: 0.5, target: [ex, YG + 0.02 - (n ? 0.06 : 0), ez] };
        case 'reconstruct':
          return aside({ az, polar: 1.2, radius: n ? 5.4 : 4.5, target: [0, n ? -0.6 : 0, 0] });
        case 's2-s1-ratio': {
          // the TPC moves aside for the plot: left on wide panels, up on phones
          const rx = Math.cos(az);
          const rz = -Math.sin(az);
          return n ? { az, polar: 1.3, radius: 5.6, target: [0, -1.25, 0] } : { az, polar: 1.3, radius: 5.6, target: [1.25 * rx, 0, 1.25 * rz] };
        }
      }
    };

    const apply = (s: St, immediate: boolean, replay = false) => {
      const prev = state;
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      zoomDone = true;
      if (s === 'cutaway' && !immediate && !ctx.reducedMotion && (prev !== 'cutaway' || !replay)) {
        // whole site first (water tank, vetoes, cryostat), then into the TPC: a camera move, not a cut
        st.orbit.goTo(pose('exterior'), prev !== 'exterior');
        zoomDone = false;
      } else if (!replay || s === 'recoil' || s === 'drift' || s === 's2') st.orbit.goTo(pose(s), immediate);
      if (immediate || ctx.reducedMotion) {
        lv.tank = s === 'exterior' ? 1 : 0;
        lv.cryo = s === 'exterior' || s === 'cutaway' ? 1 : 0.25;
        lv.fid = lv.bg = s === 'reconstruct' ? 1 : 0;
      }
      showCtl();
      cKind.set(kind);
      layoutHud();
      lastInfo = '';
      update();
      st.render();
      st.wake();
    };
    apply('cutaway', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        layoutHud();
        if (!st.orbit.dragged) st.orbit.goTo(pose(state), true);
        update();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ov.dispose();
        disc.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
