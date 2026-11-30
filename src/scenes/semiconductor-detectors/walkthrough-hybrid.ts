/**
 * sc.walkthrough-hybrid — the ATLAS pixel detector as a rotatable 3D figure: the whole detector → one IBL module → one cell of
 * 9 × 3 pixels, where a particle crosses, pairs drift, the charge passes the bump bonds and the front-end records the hit.
 *
 * Geometry (detector units: 1 = 1 cm; the beam is the world x axis):
 *   IBL      14 staves, mean r = 33.25 mm, tilt 14°, 32 FE-I4 chips per stave (20.0 × 16.8 mm active each), |z| < 332 mm.
 *   B-layer  22 staves, r = 50.5 mm; Layer 1: 38 staves, r = 88.5 mm; Layer 2: 52 staves, r = 122.5 mm; all tilted 20°,
 *            13 modules per stave (60.8 × 16.4 mm active), |z| < 400.5 mm.
 *   Discs    3 per side at |z| = 495, 580, 650 mm, 48 modules each, r = 88.8–149.6 mm.
 *   Beam pipe beryllium, r = 23.5 mm. Totals: 2,024 modules / IBL chips drawn as 1,456 + 288 modules + 448 IBL chips,
 *   ≈ 92 million pixels (80.4 M + 12 M).
 *   Sources: ATLAS Pixel Collaboration, JINST 3 (2008) P07007; ATLAS IBL Collaboration, JINST 13 (2018) T05008;
 *   ATLAS IBL TDR CERN-LHCC-2010-013. A wedge of every layer facing the starting camera is left out to show the inner layers.
 * Cell (micro units: 1 = 10 µm): IBL planar sensor, n⁺-in-n, 200 µm thick, pixels 50 µm (rφ) × 250 µm (z); FE-I4B chip thinned
 *   to 150 µm (130 nm CMOS); bumps Ø 20 µm (SnAg, typical). One cell of 9 × 3 pixels is drawn (≈ 0.45 × 0.75 mm).
 * Physics (toy model, numbers from the current 2D scene and SC data):
 *   charge   80 pairs/µm (SC.PAIRS_PER_UM_MPV) × path → 16,000 e at normal incidence; event-to-event Gumbel (Landau-like) spread.
 *   drift    uniform field at 80 V over 200 µm (4 kV/cm): v = µE / (1 + µE / v_sat) → electrons 36 µm/ns, holes 15 µm/ns
 *            (µ_e 1400, µ_h 450 cm²/Vs, v_sat 10⁷ cm/s); diffusion σ = √(2Dt), D_e = 36, D_h = 12 cm²/s. No Lorentz angle,
 *            no trapping, no δ-rays. Drawn carriers: 1 dot ≈ 1/160 of the pairs.
 *   front end threshold 2,500 e; ToT tuned to 10 × 25 ns at 16,000 e (IBL tuning); preamp with constant-current feedback:
 *            V(t) = Q (1 − e^(−t/8 ns)) − 54 e/ns · t, so the time over threshold grows with the charge.
 *   cluster  fired pixels (Q > threshold), ToT → charge, charge-weighted centre = reconstructed position.
 * Event times are slowed for the eye: 14 ns of drift play in 3 s (HUD clock in ns).
 */
import * as THREE from 'three';
import { interpolateViridis } from 'd3-scale-chromatic';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp } from '../shared/canvas2d';
import { createStage3D, type OrbitPose } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { SC } from '../../data/semiconductor';
import { Layer, ZoomRig, shadedBox, shade, basic, dotTexture, points, overlay, scaleBar, polyline, normal, gumbel, smoothstep, type V3 } from './_sc7a-common';

const STATES = ['goal', 'drift', 'bump', 'amplify', 'readout', 'trick'] as const;
type St = (typeof STATES)[number];

// ---------- detector (cm) ----------
const R_PIPE = 2.35;
const IBL = { n: 14, r: 3.325, tilt: (14 * Math.PI) / 180, half: 33.2, nMod: 32, w: 1.68, len: 2.0 };
const BAR = [
  { n: 22, r: 5.05, name: 'bLayer' },
  { n: 38, r: 8.85, name: 'layer1' },
  { n: 52, r: 12.25, name: 'layer2' },
];
const BAR_TILT = (20 * Math.PI) / 180;
const BAR_HALF = 40.05;
const MOD = { w: 1.64, len: 6.08, nMod: 13 };
const DISC_X = [49.5, 58.0, 65.0];
const DISC_R = [8.88, 14.96];
const T_MOD = 0.04; // drawn module thickness (sensor + chip + flex ≈ 0.4 mm)
const WEDGE = 0.95; // half-width (rad) of the cut-away, centred on the starting camera
const PHI_CUT = 0.5;

// ---------- cell (10 µm) ----------
const PX = 5; // 50 µm
const PZ = 25; // 250 µm
const NC = 9;
const NR = 3;
const TS = 20; // sensor 200 µm
const BUMP_R = 1; // Ø 20 µm
const Y_CHIP = -2; // chip top
const TC = 15; // chip 150 µm
const BUMP_Z = -9; // bump, amplifier, discriminator, memory: positions along the 250 µm pixel (micro units)
const AMP_Z = -3.5;
const DISC_Z = 3;
const MEM_Z = 8.5;
const XL = (-NC * PX) / 2;
const ZL = (-NR * PZ) / 2;
const MPV = SC.PAIRS_PER_UM_MPV.value as number; // 80 /µm
const Q0 = MPV * TS * 10; // 16,000 e
const THR = 2500;
const TOT_REF = 10;
const V_E = 3.6; // units/ns (36 µm/ns)
const V_H = 1.5;
const D_E = 0.036; // units²/ns (36 cm²/s)
const D_H = 0.012;
const T_DRIFT = 14; // ns shown
const PLAY = 3; // s for T_DRIFT
const TAU_R = 8; // ns
const DISCH = 54; // e/ns
const MU = 0.04; // world units per micro unit at full zoom
const M0 = 0.001; // micro unit (10 µm) in cm
const K_CELL = MU / M0;

const vPulse = (Q: number, t: number) => Math.max(0, t <= 0 ? 0 : Q * (1 - Math.exp(-t / TAU_R)) - DISCH * t);
const totOf = (Q: number) => (Q < THR ? 0 : clamp(Math.round((TOT_REF * (Q - THR)) / (Q0 - THR)), 1, 13));

interface Carrier {
  y0: number;
  x0: number;
  z0: number;
  a: number;
  b: number;
  c: number;
  d: number;
}
interface Ev {
  xm: number;
  zm: number;
  tanA: number;
  tanB: number;
  Q: number;
  pix: number[];
  tot: number[];
  fired: number[];
  seed: number;
  cx: number;
  cz: number;
  car: Carrier[];
  arr: [number, number][]; // (arrival time ns, pixel) of every macro electron, sorted
  qm: number;
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const F0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const F1 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 1 });
    const Fs = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 3 });
    const q = clamp(ctx.quality, 0.3, 1);

    // ---------- the focus: one IBL chip at the bottom of the barrel ----------
    const phiS = (s: number, n: number, off = 0) => -Math.PI / 2 + ((s + off) * 2 * Math.PI) / n;
    const basisAt = (phi: number, tilt: number) => {
      const t = new THREE.Vector3(0, Math.cos(phi), -Math.sin(phi));
      const n = new THREE.Vector3(0, Math.sin(phi), Math.cos(phi));
      const ax = new THREE.Vector3(1, 0, 0);
      t.applyAxisAngle(ax, tilt);
      n.applyAxisAngle(ax, tilt);
      return { t, n };
    };
    const FX = 1.3;
    const Fp: V3 = [FX, IBL.r * Math.sin(-Math.PI / 2), IBL.r * Math.cos(-Math.PI / 2)];
    const fb = basisAt(-Math.PI / 2, IBL.tilt);
    const qMicro = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(fb.t.clone(), fb.n.clone().negate(), new THREE.Vector3(-1, 0, 0)));
    // the real track direction (from the vertex to the focus), in the cell's frame
    const dLoc = new THREE.Vector3(...Fp).normalize().applyQuaternion(qMicro.clone().invert());
    const TAN_B = Math.abs(dLoc.z / dLoc.y); // along the 250 µm direction (fixed by the geometry, ≈ 21°)
    const ALPHA0 = Math.round((Math.atan(Math.abs(dLoc.x / dLoc.y)) * 180) / Math.PI); // = the stave tilt, 14°

    // ---------- the event in the cell ----------
    const simulate = (seed: number, alphaDeg: number): Ev => {
      const rnd = mulberry32(seed);
      const tanA = Math.tan((alphaDeg * Math.PI) / 180);
      const xm = (rnd() - 0.5) * PX * 0.9;
      const zm = (rnd() - 0.5) * PZ * 0.6;
      const cosT = 1 / Math.sqrt(1 + tanA * tanA + TAN_B * TAN_B);
      const Q = (Q0 * clamp(1 + 0.12 * gumbel(rnd), 0.75, 2.2)) / cosT;
      const M = 900;
      const pix = new Array(NC * NR).fill(0);
      const arr: [number, number][] = [];
      const car: Carrier[] = [];
      const every = Math.round(M / (150 * q));
      for (let i = 0; i < M; i++) {
        const y0 = ((i + rnd()) / M) * TS;
        const x0 = xm + (TS / 2 - y0) * tanA;
        const z0 = zm + (TS / 2 - y0) * TAN_B;
        const n1 = normal(rnd);
        const n2 = normal(rnd);
        const sg = Math.sqrt(2 * D_E * (y0 / V_E));
        const xf = x0 + sg * n1;
        const zf = z0 + sg * n2;
        const ci = Math.floor((xf - XL) / PX);
        const ri = Math.floor((zf - ZL) / PZ);
        if (ci >= 0 && ci < NC && ri >= 0 && ri < NR) {
          pix[ri * NC + ci] += Q / M;
          arr.push([y0 / V_E, ri * NC + ci]);
        }
        if (i % every === 0) car.push({ y0, x0, z0, a: n1, b: n2, c: normal(rnd), d: normal(rnd) });
      }
      const tot = pix.map(totOf);
      const fired = tot.map((t, i) => (t > 0 ? i : -1)).filter((i) => i >= 0);
      let sw = 0;
      let sx = 0;
      let sz = 0;
      for (const i of fired) {
        const qr = THR + (tot[i] * (Q0 - THR)) / TOT_REF;
        sw += qr;
        sx += qr * (XL + ((i % NC) + 0.5) * PX);
        sz += qr * (ZL + (Math.floor(i / NC) + 0.5) * PZ);
      }
      arr.sort((a, b) => a[0] - b[0]);
      return { xm, zm, tanA, tanB: TAN_B, Q, pix, tot, fired, seed, cx: sw ? sx / sw : xm, cz: sw ? sz / sw : zm, car, arr, qm: Q / M };
    };
    let seed = 7;
    const pathF = Math.sqrt(1 + Math.tan((ALPHA0 * Math.PI) / 180) ** 2 + TAN_B ** 2);
    const typical = (e: Ev) => Math.abs(e.Q / (Q0 * pathF) - 1.04) < 0.06 && e.fired.length === 2;
    while (seed < 80 && !typical(simulate(seed, ALPHA0))) seed++; // start with a typical event: most probable charge, 2-pixel cluster
    let alpha = ALPHA0;
    let ev = simulate(seed, alpha);
    const seedPix = () => ev.pix.reduce((m, v, i, a) => (v > a[m] ? i : m), 0);

    // ---------- stage ----------
    let state: St = 'goal';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let tickFn: (dt: number) => boolean = () => false;
    const POSE_GOAL: OrbitPose = { az: -0.38, polar: 1.18, radius: 142, target: [0, 0, 0] };
    const st = await createStage3D(ctx, THREE, { pose: POSE_GOAL, autoRotate: 0, tick: (dt) => tickFn(dt) });
    const { scene, c } = st;
    const narrow = () => st.size.w < 560;
    const tex = dotTexture();

    // ---------- detector group ----------
    const det = new THREE.Group();
    scene.add(det);
    const Ldet = new Layer();
    const Lfocus = new Layer();
    det.add(Ldet.group, Lfocus.group);
    const unitBox = shadedBox(1, 1, 1, 0.55);
    interface Inst {
      m: THREE.Matrix4;
      col: THREE.Color;
    }
    const inst: Inst[] = [];
    const colIbl = c.mix(dark ? 0.42 : 0.3).lerp(c.accent, 0.45);
    const colMod = c.mix(dark ? 0.36 : 0.2);
    const colDisc = c.mix(dark ? 0.3 : 0.17);
    const alt = (col: THREE.Color, odd: boolean) => (odd ? col.clone().lerp(c.fg, 0.07) : col);
    const camPhi = Math.atan2(Math.cos(POSE_GOAL.polar), Math.sin(POSE_GOAL.polar) * Math.cos(POSE_GOAL.az)); // φ of the camera in the (z, y) plane
    const inWedge = (phi: number) => {
      const d = Math.atan2(Math.sin(phi - camPhi), Math.cos(phi - camPhi));
      return Math.abs(d) < WEDGE;
    };
    const place = (p: THREE.Vector3, t: THREE.Vector3, n: THREE.Vector3, w: number, th0: number, len: number, col: THREE.Color) => {
      const m = new THREE.Matrix4().makeBasis(t.clone().multiplyScalar(w), n.clone().multiplyScalar(th0), new THREE.Vector3(len, 0, 0));
      m.setPosition(p);
      inst.push({ m, col });
    };
    // IBL chips
    for (let s = 0; s < IBL.n; s++) {
      const phi = phiS(s, IBL.n);
      if (s !== 0 && inWedge(phi)) continue;
      const { t, n } = basisAt(phi, IBL.tilt);
      for (let j = 0; j < IBL.nMod; j++) {
        const x = -IBL.half + (j + 0.5) * ((2 * IBL.half) / IBL.nMod);
        if (s === 0 && j === 16) continue; // the focus chip is drawn on its own
        const p = new THREE.Vector3(x, IBL.r * Math.sin(phi), IBL.r * Math.cos(phi));
        place(p, t, n, IBL.w, T_MOD, IBL.len * 0.985, alt(colIbl, (s + j) % 2 === 1));
      }
    }
    for (const b of BAR)
      for (let s = 0; s < b.n; s++) {
        const phi = phiS(s, b.n, 0.5);
        if (inWedge(phi)) continue;
        const { t, n } = basisAt(phi, BAR_TILT);
        for (let j = 0; j < MOD.nMod; j++) {
          const x = -BAR_HALF + (j + 0.5) * ((2 * BAR_HALF) / MOD.nMod);
          place(new THREE.Vector3(x, b.r * Math.sin(phi), b.r * Math.cos(phi)), t, n, MOD.w, T_MOD, MOD.len * 0.985, alt(colMod, (s + j) % 2 === 1));
        }
      }
    for (const sx of [-1, 1])
      for (const dx of DISC_X)
        for (let s = 0; s < 48; s++) {
          const phi = (s / 48) * 2 * Math.PI;
          if (inWedge(phi)) continue;
          const rc = (DISC_R[0] + DISC_R[1]) / 2;
          const p = new THREE.Vector3(sx * dx + (s % 2 ? 0.35 : -0.35), rc * Math.sin(phi), rc * Math.cos(phi));
          // module: long side radial, short side tangential, thin along the beam
          const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, Math.cos(phi), -Math.sin(phi)).multiplyScalar(MOD.w), new THREE.Vector3(0, Math.sin(phi), Math.cos(phi)).multiplyScalar(MOD.len), new THREE.Vector3(T_MOD, 0, 0));
          m.setPosition(p);
          inst.push({ m, col: alt(colDisc, s % 2 === 1) });
        }
    const nMods = inst.length;
    const modMat = Ldet.m(basic(new THREE.Color(1, 1, 1)), 1);
    const modMesh = new THREE.InstancedMesh(unitBox, modMat, nMods);
    inst.forEach((it, i) => {
      modMesh.setMatrixAt(i, it.m);
      modMesh.setColorAt(i, it.col);
    });
    modMesh.frustumCulled = false;
    Ldet.group.add(modMesh);
    // beam pipe
    const pipeMat = Ldet.m(new THREE.MeshBasicMaterial({ color: c.mix(0.5), side: THREE.DoubleSide }), dark ? 0.1 : 0.12, false);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(R_PIPE, R_PIPE, 150, 48, 1, true), pipeMat);
    pipe.rotation.z = Math.PI / 2;
    Ldet.group.add(pipe);
    const pipeEdgeMat = Ldet.m(new THREE.LineBasicMaterial({ color: c.mix(0.55) }), 0.5);
    Ldet.group.add(polyline([[-75, R_PIPE, 0], [75, R_PIPE, 0]], pipeEdgeMat), polyline([[-75, -R_PIPE, 0], [75, -R_PIPE, 0]], pipeEdgeMat));
    // the focus chip (highlighted)
    const focusMat = Lfocus.m(basic(c.accent.clone().lerp(c.mix(0.5), 0.35)), 1);
    const focus = new THREE.Mesh(unitBox, focusMat);
    {
      const m = new THREE.Matrix4().makeBasis(fb.t.clone().multiplyScalar(IBL.w), fb.n.clone().multiplyScalar(T_MOD), new THREE.Vector3(IBL.len * 0.985, 0, 0));
      m.setPosition(new THREE.Vector3(-IBL.half + 16.5 * ((2 * IBL.half) / IBL.nMod), Fp[1], Fp[2]));
      focus.applyMatrix4(m);
    }
    Lfocus.group.add(focus);

    // tracks of one bunch crossing (thinned) + the highlighted track through the focus
    const rT = mulberry32(11);
    const NTR = Math.round(160 * q);
    const trackPts: V3[][] = [];
    const hits: V3[] = [];
    const layerR = [IBL.r, ...BAR.map((b) => b.r)];
    for (let i = 0; i < NTR; i++) {
      const x0 = normal(rT) * 3.5;
      const eta = (rT() * 2 - 1) * 2.5;
      let phi = rT() * 2 * Math.PI;
      const pt = 0.5 - Math.log(1 - rT() * 0.98) * 0.8; // GeV
      const Rc = pt * 166.7; // cm, B = 2 T
      const qq = rT() < 0.5 ? -1 : 1;
      const sh = Math.sinh(eta);
      const pts: V3[] = [[x0, 0, 0]];
      let y = 0;
      let z = 0;
      let x = x0;
      let li = 0;
      for (let k = 0; k < 120; k++) {
        const ds = 0.25;
        phi += (qq * ds) / Rc;
        y += ds * Math.sin(phi);
        z += ds * Math.cos(phi);
        x += ds * sh;
        const r = Math.hypot(y, z);
        if (li < layerR.length && r >= layerR[li]) {
          if (Math.abs(x) < (li === 0 ? IBL.half : BAR_HALF)) hits.push([x, y, z]);
          li++;
        }
        for (const dx of DISC_X) if (Math.abs(x) >= dx && Math.abs(x - ds * sh) < dx && r > DISC_R[0] && r < DISC_R[1]) hits.push([x, y, z]);
        if (k % 2 === 1) pts.push([x, y, z]);
        if (r > 14 || Math.abs(x) > 68) break;
      }
      trackPts.push(pts);
    }
    const segCount = trackPts.reduce((a, p) => a + p.length - 1, 0);
    const trGeo = new THREE.BufferGeometry();
    trGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(segCount * 6), 3));
    const trMat = Ldet.m(new THREE.LineBasicMaterial({ color: c.mix(0.6) }), dark ? 0.45 : 0.5);
    const trLines = new THREE.LineSegments(trGeo, trMat);
    trLines.frustumCulled = false;
    Ldet.group.add(trLines);
    const hitPts = points(hits.length, c.fg, 3, tex);
    Ldet.m(hitPts.material as THREE.Material, 0.8, false);
    Ldet.group.add(hitPts);
    // highlighted straight track (high p_T) through the focus, out to r = 14 cm
    const dHi = new THREE.Vector3(...Fp).normalize();
    const hiEnd = dHi.clone().multiplyScalar(14 / Math.hypot(dHi.y, dHi.z));
    const hiMat = Lfocus.m(new THREE.MeshBasicMaterial({ color: c.accent }), 1);
    const hiRod = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1, 8, 1), hiMat);
    hiRod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dHi);
    Lfocus.group.add(hiRod);
    const hiHits: V3[] = layerR.map((r) => {
      const s = r / Math.hypot(dHi.y, dHi.z);
      return [dHi.x * s, dHi.y * s, dHi.z * s];
    });
    const hiPts = points(hiHits.length, c.accent, 6, tex);
    Lfocus.m(hiPts.material as THREE.Material, 1, false);
    {
      const pa = hiPts.geometry.getAttribute('position') as THREE.BufferAttribute;
      hiHits.forEach((p, i) => pa.setXYZ(i, ...p));
    }
    Lfocus.group.add(hiPts);
    const setTracks = (f: number) => {
      const pa = trGeo.getAttribute('position') as THREE.BufferAttribute;
      let s = 0;
      for (const pts of trackPts) {
        const n = pts.length - 1;
        const upto = f * n;
        for (let k = 0; k < n; k++) {
          const a = pts[k];
          const b = k + 1 <= upto ? pts[k + 1] : k < upto ? [a[0] + (pts[k + 1][0] - a[0]) * (upto - k), a[1] + (pts[k + 1][1] - a[1]) * (upto - k), a[2] + (pts[k + 1][2] - a[2]) * (upto - k)] : a;
          pa.setXYZ(2 * s, ...a);
          pa.setXYZ(2 * s + 1, b[0], b[1], b[2]);
          s++;
        }
      }
      pa.needsUpdate = true;
      const hp = hitPts.geometry.getAttribute('position') as THREE.BufferAttribute;
      hits.forEach((p, i) => (Math.hypot(p[1], p[2]) / 14 < f || f >= 1 ? hp.setXYZ(i, ...p) : hp.setXYZ(i, 0, -1e4, 0)));
      hp.needsUpdate = true;
      const len = hiEnd.length() * Math.max(0.002, f);
      hiRod.scale.set(1, len, 1);
      hiRod.position.copy(dHi).multiplyScalar(len / 2);
      const hh = hiPts.geometry.getAttribute('position') as THREE.BufferAttribute;
      hiHits.forEach((p, i) => (Math.hypot(p[1], p[2]) / 14 < f ? hh.setXYZ(i, ...p) : hh.setXYZ(i, 0, -1e4, 0)));
      hh.needsUpdate = true;
    };

    // ---------- micro group (the cell) ----------
    const micro = new THREE.Group();
    scene.add(micro);
    const Lcell = new Layer();
    micro.add(Lcell.group);
    const Lsens = new Layer();
    const Lchip = new Layer();
    const sensorG = Lsens.group;
    const chipG = Lchip.group;
    Lcell.group.add(sensorG, chipG);
    const W = NC * PX;
    const D = NR * PZ;
    const bulkMat = Lsens.m(basic(c.accent.clone().lerp(c.bg, dark ? 0.55 : 0.5)), dark ? 0.13 : 0.16, false);
    const bulk = new THREE.Mesh(shadedBox(W, TS, D, 0.7), bulkMat);
    bulk.position.set(0, TS / 2, 0);
    sensorG.add(bulk);
    const edgeMat = Lcell.m(new THREE.LineBasicMaterial({ color: c.mix(0.6) }), 0.7);
    const bulkEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, TS, D)), edgeMat);
    bulkEdges.position.copy(bulk.position);
    sensorG.add(bulkEdges);
    const backMat = Lsens.m(basic(c.accent2.clone()), dark ? 0.16 : 0.14, false);
    const back = new THREE.Mesh(shadedBox(W, 0.15, D), backMat);
    back.position.set(0, TS + 0.08, 0);
    sensorG.add(back);
    // pixel boundaries on the implant side (grid lines)
    const gridPts: V3[] = [];
    for (let i = 0; i <= NC; i++) gridPts.push([XL + i * PX, 0.02, ZL], [XL + i * PX, 0.02, -ZL]);
    for (let j = 0; j <= NR; j++) gridPts.push([XL, 0.02, ZL + j * PZ], [-XL, 0.02, ZL + j * PZ]);
    const gridGeo = new THREE.BufferGeometry().setFromPoints(gridPts.map((p) => new THREE.Vector3(...p)));
    const gridMat = Lsens.m(new THREE.LineBasicMaterial({ color: c.mix(0.55) }), 0.6);
    sensorG.add(new THREE.LineSegments(gridGeo, gridMat));
    // implants (n⁺), bumps, chip, front-end blocks — instanced per pixel
    const NP = NC * NR;
    const pxc = (i: number): [number, number] => [XL + ((i % NC) + 0.5) * PX, ZL + (Math.floor(i / NC) + 0.5) * PZ];
    const implMat = Lsens.m(basic(new THREE.Color(1, 1, 1)), 1);
    const impl = new THREE.InstancedMesh(shadedBox(PX * 0.8, 0.2, PZ * 0.92), implMat, NP);
    const implOff = c.mix(dark ? 0.4 : 0.3).lerp(c.accent, 0.25);
    const bumpMat = Lchip.m(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), 1);
    const bumpGeo = shade(new THREE.SphereGeometry(BUMP_R, 14, 10), 0.5);
    const bumps = new THREE.InstancedMesh(bumpGeo, bumpMat, NP);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < NP; i++) {
      const [x, z] = pxc(i);
      m4.makeTranslation(x, 0.1, z);
      impl.setMatrixAt(i, m4);
      impl.setColorAt(i, implOff);
      m4.makeTranslation(x, Y_CHIP / 2, z + BUMP_Z);
      bumps.setMatrixAt(i, m4);
      bumps.setColorAt(i, c.accent2);
    }
    sensorG.add(impl);
    chipG.add(bumps);
    const chipMat = Lchip.m(basic(c.mix(dark ? 0.26 : 0.22)), 1);
    const chip = new THREE.Mesh(shadedBox(W, TC, D, 0.6), chipMat);
    chip.position.set(0, Y_CHIP - TC / 2, 0);
    chipG.add(chip);
    const chipEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, TC, D)), edgeMat);
    chipEdges.position.copy(chip.position);
    chipG.add(chipEdges);
    // front end per pixel: amplifier (wedge), discriminator, ToT counter + memory — on the chip surface
    const feMat = Lchip.m(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), 1);
    // amplifier: a flat triangular prism pointing along +z (the signal direction), base on the chip surface
    const triShape = new THREE.Shape([new THREE.Vector2(-1.8, -3), new THREE.Vector2(1.8, -3), new THREE.Vector2(0, 3)]);
    const ampGeo = shade(new THREE.ExtrudeGeometry(triShape, { depth: 0.9, bevelEnabled: false }).rotateX(Math.PI / 2), 0.55);
    const blkGeo = shadedBox(3.6, 0.9, 4.4, 0.55);
    const amp = new THREE.InstancedMesh(ampGeo, feMat, NP);
    const disc = new THREE.InstancedMesh(blkGeo, feMat, NP);
    const mem = new THREE.InstancedMesh(blkGeo, feMat, NP);
    const feCol = c.mix(dark ? 0.5 : 0.48);
    for (let i = 0; i < NP; i++) {
      const [x, z] = pxc(i);
      m4.makeTranslation(x, Y_CHIP + 0.9, z + AMP_Z);
      amp.setMatrixAt(i, m4);
      m4.makeTranslation(x, Y_CHIP + 0.45, z + DISC_Z);
      disc.setMatrixAt(i, m4);
      m4.makeTranslation(x, Y_CHIP + 0.45, z + MEM_Z);
      mem.setMatrixAt(i, m4);
      for (const mm of [amp, disc, mem]) mm.setColorAt(i, feCol);
    }
    chipG.add(amp, disc, mem);
    // hit map tiles (readout) above the sensor
    const tileMat = Lcell.m(basic(new THREE.Color(1, 1, 1), false), 0.95);
    const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(PX * 0.96, 0.12, PZ * 0.98), tileMat, NP);
    tiles.frustumCulled = false;
    sensorG.add(tiles);
    // track through the cell (rod) and carriers
    const trackMat = Lcell.m(new THREE.MeshBasicMaterial({ color: c.fg }), 0.75);
    let trackRod: THREE.Mesh | null = null;
    const eDots = points(200, c.accent, 4, tex);
    const hDots = points(200, dark ? c.mix(0.75) : c.mix(0.6), 4, tex);
    Lcell.m(eDots.material as THREE.Material, 1, false);
    Lcell.m(hDots.material as THREE.Material, 0.9, false);
    sensorG.add(eDots, hDots);
    // signal marker (bump state)
    const sigMat = Lcell.m(new THREE.MeshBasicMaterial({ color: c.accent }), 1);
    const sig = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), sigMat);
    chipG.add(sig);
    // centroid cross + true crossing ring (readout)
    const crossMat = Lcell.m(new THREE.LineBasicMaterial({ color: c.fg }), 1);
    const cross = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-1.4, 0, -1.4), new THREE.Vector3(1.4, 0, 1.4), new THREE.Vector3(-1.4, 0, 1.4), new THREE.Vector3(1.4, 0, -1.4)]), crossMat);
    sensorG.add(cross);
    const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 24 }, (_, i) => new THREE.Vector3(1.1 * Math.cos((i / 24) * 2 * Math.PI), 0, 1.1 * Math.sin((i / 24) * 2 * Math.PI)))), Lcell.m(new THREE.LineBasicMaterial({ color: c.accent }), 1));
    sensorG.add(ring);

    const rig = new ZoomRig(det, micro, Fp, qMicro, M0);

    // ---------- colours for ToT ----------
    const totCol = (t: number) => new THREE.Color(interpolateViridis(dark ? 0.25 + 0.7 * (t / 13) : 0.1 + 0.72 * (t / 13)));

    const rebuildEvent = () => {
      if (trackRod) {
        sensorG.remove(trackRod);
        trackRod.geometry.dispose();
      }
      const top: V3 = [ev.xm - (TS / 2 + 6) * ev.tanA, TS + 6, ev.zm - (TS / 2 + 6) * ev.tanB];
      const bot: V3 = [ev.xm + (TS / 2 + 19) * ev.tanA, -19, ev.zm + (TS / 2 + 19) * ev.tanB];
      const g = new THREE.CylinderGeometry(0.18, 0.18, 1, 6, 1);
      trackRod = new THREE.Mesh(g, trackMat);
      const A = new THREE.Vector3(...top);
      const B = new THREE.Vector3(...bot);
      trackRod.userData = { A, B };
      sensorG.add(trackRod);
      // tiles + chip highlights
      for (let i = 0; i < NP; i++) {
        const [x, z] = pxc(i);
        m4.makeTranslation(x, TS + 0.4, z);
        if (ev.tot[i] > 0) {
          tiles.setMatrixAt(i, m4);
          tiles.setColorAt(i, totCol(ev.tot[i]));
        } else {
          m4.makeScale(0, 0, 0);
          tiles.setMatrixAt(i, m4);
          tiles.setColorAt(i, c.bg);
        }
      }
      tiles.instanceMatrix.needsUpdate = true;
      if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
      cross.position.set(ev.cx, TS + 0.6, ev.cz);
      ring.position.set(ev.xm, TS + 0.6, ev.zm);
    };
    rebuildEvent();
    const setTrack = (f: number) => {
      if (!trackRod) return;
      const { A, B } = trackRod.userData as { A: THREE.Vector3; B: THREE.Vector3 };
      const E = A.clone().lerp(B, Math.max(0.001, f));
      trackRod.position.copy(A).add(E).multiplyScalar(0.5);
      trackRod.scale.set(1, A.distanceTo(E), 1);
      trackRod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
      trackRod.visible = f > 0.001;
    };
    // fired-pixel highlight in the chip: amplifier/discriminator/memory light up with time
    const setFE = (amp01: number, disc01: number, mem01: number, onlyBonded = true) => {
      for (let i = 0; i < NP; i++) {
        const on = ev.tot[i] > 0 && onlyBonded;
        const strong = ev.pix[i] > 300 && onlyBonded;
        amp.setColorAt(i, strong ? feCol.clone().lerp(c.accent, amp01) : feCol);
        disc.setColorAt(i, on ? feCol.clone().lerp(c.accent, disc01) : feCol);
        mem.setColorAt(i, on ? feCol.clone().lerp(c.accent2, mem01) : feCol);
      }
      for (const mm of [amp, disc, mem]) if (mm.instanceColor) mm.instanceColor.needsUpdate = true;
    };
    const carriersAt = (tns: number, show: boolean) => {
      const pe = eDots.geometry.getAttribute('position') as THREE.BufferAttribute;
      const ph = hDots.geometry.getAttribute('position') as THREE.BufferAttribute;
      ev.car.forEach((k, i) => {
        if (!show || tns < 0) {
          pe.setXYZ(i, 0, -1e4, 0);
          ph.setXYZ(i, 0, -1e4, 0);
          return;
        }
        const te = Math.min(tns, k.y0 / V_E);
        const se = Math.sqrt(2 * D_E * te);
        if (tns >= k.y0 / V_E) pe.setXYZ(i, 0, -1e4, 0);
        else pe.setXYZ(i, k.x0 + se * k.a, Math.max(0.35, k.y0 - V_E * te), k.z0 + se * k.b);
        const thh = Math.min(tns, (TS - k.y0) / V_H);
        const sh2 = Math.sqrt(2 * D_H * thh);
        const yh = k.y0 + V_H * thh;
        if (yh >= TS - 0.01) ph.setXYZ(i, 0, -1e4, 0);
        else ph.setXYZ(i, k.x0 + sh2 * k.c, yh, k.z0 + sh2 * k.d);
      });
      for (let i = ev.car.length; i < 200; i++) {
        pe.setXYZ(i, 0, -1e4, 0);
        ph.setXYZ(i, 0, -1e4, 0);
      }
      pe.needsUpdate = true;
      ph.needsUpdate = true;
    };

    // implants light up with the charge they have collected by time tns
    const qNow = new Array(NP).fill(0);
    let lastImpl = -2;
    const setImplants = (tns: number) => {
      const key = tns < 0 ? -1 : Math.min(tns, 7);
      if (Math.abs(key - lastImpl) < 0.02) return;
      lastImpl = key;
      qNow.fill(0);
      if (tns >= 0) for (const [t, i] of ev.arr) {
        if (t > tns) break;
        qNow[i] += ev.qm;
      }
      for (let i = 0; i < NP; i++) impl.setColorAt(i, implOff.clone().lerp(c.accent, clamp(qNow[i] / 6000)));
      if (impl.instanceColor) impl.instanceColor.needsUpdate = true;
    };

    // ---------- poses ----------
    const cellPose = (p: V3, az: number, polar: number, radius: number): OrbitPose => ({ az, polar, radius, target: rig.toWorld(p, K_CELL) });
    const POSE_MODULE: OrbitPose = { az: -0.5, polar: 0.72, radius: 5.2, target: Fp };
    const poseFor = (s: St): OrbitPose => {
      const sp = seedPix();
      const [sx, sz] = pxc(sp);
      switch (s) {
        case 'goal':
          return POSE_GOAL;
        case 'drift':
          return cellPose([0, 7, 0], -0.45, 1.3, 5.4);
        case 'bump':
          return cellPose([sx, -1, sz + BUMP_Z], -0.22, 1.5, 2.4);
        case 'amplify':
          return cellPose([sx, Y_CHIP, sz], -0.5, 0.95, 2.7);
        case 'readout':
          return cellPose([ev.xm, TS, ev.zm], -0.2, 0.36, 4.2);
        case 'trick':
          return cellPose([0, 2, 0], -0.6, 1.25, 7);
      }
    };

    // ---------- HUD ----------
    const hud = st.hud;
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55');
    const hNote = hud.fixed('left:14px;bottom:12px;opacity:.8;white-space:normal;line-height:1.35');
    const sb = scaleBar(st, F1);
    const A = (key: string, o: { color?: string; align?: 'left' | 'right' | 'center'; dx?: number; dy?: number; mono?: boolean } = {}) => hud.anchor(L(key), [0, 0, 0], o);
    // detector labels
    const aPipe = A('beamPipe', { dx: 8, dy: -10 });
    const aIbl = A('ibl', { color: th.accent, dx: 8, dy: 8 });
    const aLay = BAR.map((b) => A(b.name, { dx: 8, dy: 8 }));
    const aDiscs = A('discs', { dx: 0, dy: -14, align: 'center' });
    const aMod = A('module', { color: th.accent, dx: 12, dy: -4 });
    // cell labels
    const aSensor = A('sensor', { color: th.accent, dx: 10 });
    const aBack = A('backPlane2', { dx: 10, dy: -2 });
    const aImpl = A('implant', { color: th.accent, dx: 10 });
    const aEl = A('eDrift', { color: th.accent, dx: 10 });
    const aHo = A('hDrift', { dx: 10 });
    const aBump = A('bumpBond', { color: th.accent2, dx: 12 });
    const aChip = A('chip', { dx: 10 });
    const aAmp = A('amplifier', { dx: -10, dy: -10, align: 'right' });
    const aDisc = A('discriminator', { dx: 10, dy: -12 });
    const aMem = A('memory', { dx: 10, dy: 10 });
    const aSensorOpt = A('sensorOpt2', { color: th.accent, dx: 12 });
    const aChipOpt = A('chipOpt2', { dx: 12 });
    const aBumpsJoin = A('bumpsJoin', { color: th.accent2, dx: 12 });
    const aCen = A('centroid', { dx: 12, dy: -10 });
    const aTrue = A('trueHit', { color: th.accent, dx: -12, dy: 10, align: 'right' });
    const totAnch = Array.from({ length: NP }, () => hud.anchor('', [0, 0, 0], { mono: true, align: 'center' }));
    const allA = [aPipe, aIbl, ...aLay, aDiscs, aMod, aSensor, aBack, aImpl, aEl, aHo, aBump, aChip, aAmp, aDisc, aMem, aSensorOpt, aChipOpt, aBumpsJoin, aCen, aTrue, ...totAnch];

    // ---------- controls ----------
    const ui = createFigureControls(ctx, { onChange: () => st.wake(), narrow: 560 });
    let bonded = false;
    const btnNew = ui.button(L('ctlNew'), () => {
      seed++;
      ev = simulate(seed, alpha);
      rebuildEvent();
      replay();
    });
    const sAngle = ui.slider(L('ctlAngle'), { min: 0, max: 60, step: 1, value: alpha, format: (v) => `${F0(v)}°` }, (v) => {
      alpha = v;
      ev = simulate(seed, alpha);
      rebuildEvent();
      replay();
    });
    const cBond = ui.choice(L('ctlBond'), [{ value: 'apart', label: L('apart') }, { value: 'bonded', label: L('bonded') }], 'apart', (v) => {
      bonded = v === 'bonded';
      replay();
    });

    // ---------- overlay (pulse inset) ----------
    const ov = overlay(ctx);
    const insetRect = () => {
      const w = st.size.w;
      const h = st.size.h;
      if (narrow()) return { x: 10, y: h - Math.min(170, h * 0.44) - 8, w: w - 20, h: Math.min(170, h * 0.44) };
      const iw = Math.min(380, w * 0.4);
      return { x: w - iw - 14, y: 62, w: iw, h: Math.min(250, h * 0.5) };
    };
    const drawPulse = (prog: number) => {
      const r = insetRect();
      ov.panel(r.x, r.y, r.w, r.h, th.bg, th.fg);
      const sp = seedPix();
      const Qs = ev.pix[sp];
      const pr = { x: r.x + 50, y: r.y + 26, w: r.w - 64, h: r.h - 26 - 84 };
      const ymax = 24000;
      const p = plot(ov.g, ctx, pr, { min: 0, max: 400, label: L('timeNs'), ticks: [0, 100, 200, 300, 400].map((v) => ({ v, label: F0(v) })) }, { min: 0, max: ymax, label: L('preampE'), ticks: [0, THR, 10000, 20000].map((v) => ({ v, label: v === THR ? '' : F0(v) })) });
      p.axes();
      p.hline(THR, { color: th.accent2, dash: [4, 3], alpha: 0.9 });
      p.text(398, THR + (ymax * 11) / pr.h, `${L('threshold')} ${F0(THR)} e`, { align: 'right', color: th.accent2, alpha: 1 }); // 11 px above the line
      const tEnd = 400 * prog;
      p.curve((t) => (t > tEnd ? NaN : vPulse(Qs, t)), { color: th.accent, width: 1.8 }, 300);
      // discriminator output + 25 ns clock
      const g = ov.g;
      const yD = pr.y + pr.h + 66;
      let tOn = -1;
      let tOff = -1;
      for (let t = 0; t <= 400; t += 0.5) {
        const v = vPulse(Qs, t);
        if (v >= THR && tOn < 0) tOn = t;
        if (tOn >= 0 && v < THR && tOff < 0 && t > tOn) tOff = t;
      }
      g.save();
      g.strokeStyle = th.accent;
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(p.X(0), yD);
      const xs = (t: number) => p.X(Math.min(t, tEnd));
      if (tOn >= 0 && tEnd > tOn) {
        g.lineTo(xs(tOn), yD);
        g.lineTo(xs(tOn), yD - 12);
        g.lineTo(xs(tOff < 0 ? tEnd : tOff), yD - 12);
        if (tOff >= 0 && tEnd > tOff) {
          g.lineTo(xs(tOff), yD);
          g.lineTo(xs(tEnd), yD);
        }
      } else g.lineTo(xs(tEnd), yD);
      g.stroke();
      // clock ticks every 25 ns, counted while the discriminator is high
      g.strokeStyle = th.fg;
      g.globalAlpha = 0.45;
      g.lineWidth = 1;
      let count = 0;
      for (let t = 25; t <= tEnd; t += 25) {
        g.beginPath();
        g.moveTo(p.X(t), yD + 4);
        g.lineTo(p.X(t), yD + 8);
        g.stroke();
        if (tOn >= 0 && t > tOn && (tOff < 0 || t <= tOff)) count++;
      }
      g.restore();
      g.save();
      g.font = "12px 'Pretendard Variable', 'Inter Variable', system-ui, sans-serif";
      g.fillStyle = th.fg;
      g.globalAlpha = 0.85;
      g.textBaseline = 'middle';
      g.fillText(L('discOut'), pr.x, yD - 22);
      g.textAlign = 'right';
      g.font = "11px 'JetBrains Mono Variable', ui-monospace, monospace";
      g.fillStyle = th.accent;
      g.globalAlpha = 1;
      g.fillText(`ToT = ${F0(count)} × 25 ns`, pr.x + pr.w, yD - 22);
      g.restore();
    };

    // ---------- state machine ----------
    // Each state has a timeline in seconds since it was entered (ts): optional module zoom, cell zoom, then the event.
    // The event clock: 0.5 s particle (track grows), 0.8 s pairs at rest, then T_DRIFT ns of drift in PLAY s.
    let tCell = -1; // ts at which the cell zoom starts (-1: none pending)
    let evStart: number | null = null; // ts at which the particle arrives (null: show the final, collected frame)
    let busyUntil = 0;
    const lv = { det: 1, expl: 0, sens: 1 };
    const evPhase = () => {
      if (evStart === null) return { trk: 1, tns: 1e3 };
      const u = ts - evStart;
      if (u < 0) return { trk: 0, tns: -1 };
      if (u < 0.5) return { trk: u / 0.5, tns: -1 };
      if (u < 1.3) return { trk: 1, tns: 0 };
      return { trk: 1, tns: ((u - 1.3) / PLAY) * T_DRIFT };
    };
    function replay() {
      lastImpl = -2;
      evStart = ts;
      busyUntil = ts + 1.3 + PLAY + 0.5;
      st.wake();
    }
    let lastHud = '';
    let lastTr = -1;
    let lastClock = '';

    const update = (dt: number) => {
      const s = state;
      const reduced = ctx.reducedMotion;
      if (tCell >= 0 && ts >= tCell) {
        tCell = -1;
        rig.K = K_CELL;
        st.orbit.goTo(poseFor(s), reduced);
      }
      const moving = rig.step(dt, reduced);
      const k = rig.k;
      const zk = Math.log(k) / Math.log(K_CELL); // 0 = detector … 1 = cell
      const a = reduced ? 1 : dt <= 0 ? 0 : 1 - Math.exp(-dt / 0.35);
      const tgDet = s === 'goal' ? 1 : 0.12;
      const tgEx = s === 'trick' && !bonded ? 1 : 0;
      lv.det += (tgDet - lv.det) * a;
      lv.expl += (tgEx - lv.expl) * a;
      if (Math.abs(lv.det - tgDet) < 1e-3) lv.det = tgDet;
      if (Math.abs(lv.expl - tgEx) < 1e-3) lv.expl = tgEx;
      const tgSe = s === 'amplify' ? 0.22 : 1;
      lv.sens += (tgSe - lv.sens) * a;
      if (Math.abs(lv.sens - tgSe) < 1e-3) lv.sens = tgSe;
      const fading = lv.det !== tgDet || lv.expl !== tgEx || lv.sens !== tgSe;
      Ldet.set(lv.det * (1 - smoothstep(0.03, 0.25, zk)));
      Lfocus.set(1 - smoothstep(0.25, 0.5, zk));
      const cl = smoothstep(0.2, 0.45, zk);
      Lcell.set(cl);
      Lsens.set(cl * lv.sens);
      Lchip.set(cl);
      sensorG.position.y = 14 * lv.expl;
      chipG.position.y = -6 * lv.expl;
      // tracks of the bunch crossing
      const fTr = s === 'goal' ? (reduced ? 1 : clamp((ts - 0.3) / 1.6)) : 1;
      if (fTr !== lastTr) {
        lastTr = fTr;
        setTracks(fTr);
      }
      // the event in the cell
      const ph = evPhase();
      setTrack(s === 'goal' ? 0 : ph.trk);
      carriersAt(ph.tns, s !== 'goal' && ph.tns >= 0);
      setImplants(s === 'goal' ? -1 : ph.tns);
      const collected = ph.tns > T_DRIFT * 0.45;
      const showMap = s === 'readout' && collected;
      tiles.visible = showMap;
      cross.visible = showMap;
      ring.visible = showMap;
      const sp = seedPix();
      const [sx, sz] = pxc(sp);
      // bump: the signal leaves the implant through the bump into the amplifier input
      if (s === 'bump') {
        const u = reduced ? 1 : (ts - 1.2) / 1.8;
        const pth: V3[] = [[sx, 0.1, sz], [sx, 0.1, sz + BUMP_Z], [sx, Y_CHIP, sz + BUMP_Z], [sx, Y_CHIP + 0.4, sz + AMP_Z - 3]];
        const uu = clamp(u) * 3;
        const seg = Math.min(2, Math.floor(uu));
        const f = uu - seg;
        sig.position.set(...(pth[seg].map((v, i) => v + (pth[seg + 1][i] - v) * f) as V3));
        sig.visible = u > 0;
      } else sig.visible = false;
      // front end lighting
      const linked = s !== 'trick' || bonded;
      if (s === 'amplify') {
        const prog = reduced ? 1 : clamp((ts - 0.6) / 3);
        setFE(clamp(prog * 6), clamp((prog - 0.15) * 5), clamp((prog - 0.6) * 3));
      } else if (s === 'bump') {
        const on = reduced || ts > 3 ? 1 : 0;
        setFE(on, 0, 0);
      } else if (s === 'readout' || s === 'trick') {
        const on = collected ? 1 : 0;
        setFE(on, on, on, linked);
      } else setFE(0, 0, 0);
      // labels
      const show = new Set<unknown>();
      const nar = narrow();
      const inCell = zk > 0.95;
      if (s === 'goal' && fTr > 0.3) {
        show.add(aPipe);
        show.add(aIbl);
        if (!nar) {
          aLay.forEach((x) => show.add(x));
          show.add(aDiscs);
        }
      }
      if (s === 'drift') {
        if (zk < 0.2 && tCell >= 0 && ts > 0.8) show.add(aMod);
        if (inCell) {
          show.add(aBack);
          show.add(aImpl);
          if (ph.tns > 0.5) {
            show.add(aEl);
            show.add(aHo);
          }
          if (!nar) show.add(aSensor);
        }
      }
      if (s === 'bump' && inCell) {
        show.add(aBump);
        show.add(aChip);
        if (!nar) show.add(aImpl);
      }
      if (s === 'amplify' && inCell) {
        show.add(aAmp);
        show.add(aDisc);
        if (!nar) show.add(aMem);
      }
      if (showMap) {
        show.add(aCen);
        show.add(aTrue);
      }
      if (s === 'trick' && inCell && lv.expl > 0.5) {
        show.add(aSensorOpt);
        show.add(aChipOpt);
        show.add(aBumpsJoin);
      }
      const set = (an: (typeof allA)[number], p: V3, local = true) => {
        an.pos = local ? rig.toWorld(p, k) : rig.detWorld(p, k);
      };
      set(aPipe, [-44, R_PIPE, 0], false);
      const phE = camPhi - WEDGE - 0.1;
      const onEdge = (x: number, r: number): V3 => [x, r * Math.sin(phE), r * Math.cos(phE)];
      set(aIbl, onEdge(10, IBL.r), false);
      BAR.forEach((b, i) => set(aLay[i], onEdge(-6 - 12 * i, b.r), false));
      set(aDiscs, [DISC_X[1], DISC_R[1] + 1, 0], false);
      set(aMod, [Fp[0] + 1.2, Fp[1], Fp[2]], false);
      const ex = sensorG.position.y;
      const ey = chipG.position.y;
      set(aSensor, [-XL, TS * 0.55 + ex, ZL]);
      set(aBack, [-XL, TS + ex, ZL]);
      set(aImpl, [sx + PX * 0.4, 0.2, sz + PZ * 0.3]);
      set(aEl, [ev.xm + PX * 0.6, TS * 0.3, ev.zm]);
      set(aHo, [ev.xm + PX * 0.6, TS * 0.8, ev.zm]);
      set(aBump, [sx + BUMP_R, Y_CHIP / 2 + ey, sz + BUMP_Z]);
      set(aChip, [sx + PX * 0.5, Y_CHIP - 5 + ey, sz + BUMP_Z]);
      set(aAmp, [sx - 1.8, Y_CHIP + 0.9, sz + AMP_Z]);
      set(aDisc, [sx + 1.8, Y_CHIP + 0.9, sz + DISC_Z]);
      aDisc.dy = nar ? 16 : -12; // phone: below-right, away from the track that leaves the pixel upwards
      set(aMem, [sx + 1.8, Y_CHIP + 0.9, sz + MEM_Z]);
      set(aSensorOpt, [-XL, TS * 0.5 + ex, ZL]);
      set(aChipOpt, [-XL, Y_CHIP - TC * 0.5 + ey, ZL]);
      set(aBumpsJoin, [-XL, Y_CHIP / 2 + ey, ZL]);
      set(aCen, [ev.cx + 1, TS + 0.6, ev.cz]);
      set(aTrue, [ev.xm - 1, TS + 0.6, ev.zm]);
      for (let i = 0; i < NP; i++) {
        const an = totAnch[i];
        if (showMap && ev.tot[i] > 0) {
          const [x, z] = pxc(i);
          set(an, [x, TS + 0.6, z + PZ * 0.32]);
          an.el.textContent = String(ev.tot[i]);
          show.add(an);
        }
      }
      for (const an of allA) an.alpha = show.has(an) ? 1 : 0;
      // fixed HUD text
      const key = `${s}|${ev.seed}|${alpha}|${bonded}|${nar}|${showMap}|${inCell}|${zk > 0.5}`;
      if (key !== lastHud) {
        lastHud = key;
        let top = '';
        let note = '';
        if (s === 'goal') {
          top = `${L('detName')}<br>${L('layersLine')}<br>${L('modules2024')} · ${L('pixels92')}`;
          note = L('goalNote').replace('{n}', F0(NTR));
        } else if (s === 'drift') {
          top = zk > 0.5 ? `${L('cellLine')}<br>${L('chargeLine').replace('{q}', F0(Math.round(ev.Q / 100) * 100))}` : L('moduleLine');
          note = zk > 0.5 ? L('driftNote').replace('{n}', F0(Math.round(ev.Q / ev.car.length / 10) * 10)) : '';
        } else if (s === 'bump') {
          top = L('bumpLine');
          note = L('bumpNote');
        } else if (s === 'amplify') {
          top = L('ampLine').replace('{q}', F0(Math.round(ev.pix[sp] / 100) * 100));
        } else if (s === 'readout') {
          top = showMap ? `${L(ev.fired.length === 1 ? 'clusterLine1' : 'clusterLine').replace('{n}', F0(ev.fired.length))}<br>${L('centreLine').replace('{d}', F1(Math.abs(ev.cx - ev.xm) * 10))}` : '';
          note = L('readoutNote');
        } else if (s === 'trick') {
          top = bonded ? L('bondedLine') : L('apartLine');
        }
        hTop.innerHTML = top + '<div class="clk"></div>';
        hNote.textContent = note;
        lastClock = '';
      }
      const clk = s === 'drift' && inCell && ph.tns >= 0 ? `t = ${F1(Math.min(T_DRIFT, ph.tns))} ns` : '';
      if (clk !== lastClock) {
        lastClock = clk;
        const el = hTop.querySelector('.clk') as HTMLElement | null;
        if (el) {
          el.textContent = clk;
          el.style.font = '11px var(--font-mono,ui-monospace,monospace)';
        }
      }
      // layout: on narrow panels the controls sit top-left (34 px), so the info block moves below them
      const ctlOn = s === 'readout' || s === 'trick';
      const insetOn = s === 'amplify' && inCell;
      hTop.style.top = nar && ctlOn ? '74px' : '10px';
      hNote.style.display = nar && insetOn ? 'none' : '';
      hNote.style.maxWidth = nar ? 'calc(100% - 110px)' : 'calc(100% - 190px)';
      hNote.style.bottom = !nar && ctlOn ? '52px' : '12px';
      sb.update(100 * k, !(nar && insetOn));
      ov.begin(st.size.w, st.size.h);
      if (insetOn) drawPulse(reduced ? 1 : clamp((ts - 0.6) / 3));
      const timed = s === 'goal' ? ts < 2.2 : ts < busyUntil || tCell >= 0;
      return moving || fading || timed;
    };
    tickFn = (dt) => {
      ts = ctx.reducedMotion ? 1e3 : ts + dt;
      return update(dt) || dt <= 0;
    };

    const apply = (s: St, immediate: boolean) => {
      state = s;
      const jump = immediate || ctx.reducedMotion;
      ts = jump ? 1e3 : 0;
      tCell = -1;
      evStart = null;
      busyUntil = 4;
      const inCell = rig.K === K_CELL && rig.k > K_CELL * 0.3;
      if (s === 'goal') {
        rig.K = 1;
        if (jump) rig.apply(1);
        st.orbit.goTo(POSE_GOAL, immediate);
      } else if (!inCell && !jump) {
        // from the whole detector: first the module, then the cell
        rig.K = 1;
        st.orbit.goTo(POSE_MODULE, false);
        tCell = 1.9;
        if (s === 'drift') evStart = 3.6;
        busyUntil = 3.6 + 1.3 + PLAY + 0.5;
      } else {
        rig.K = K_CELL;
        if (jump) rig.apply(K_CELL);
        st.orbit.goTo(poseFor(s), immediate);
        if (s === 'drift' && !jump) evStart = 0.5;
        busyUntil = s === 'drift' ? 0.5 + 1.3 + PLAY + 0.5 : 4;
      }
      if (s === 'readout') ui.only([btnNew, sAngle]);
      else if (s === 'trick') {
        cBond.set(bonded ? 'bonded' : 'apart');
        ui.only([cBond, btnNew]);
      } else ui.only([]);
      lastHud = '';
      update(0);
      st.render();
      st.wake();
    };
    apply('goal', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        lastHud = '';
        update(0);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ov.dispose();
        tex.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
