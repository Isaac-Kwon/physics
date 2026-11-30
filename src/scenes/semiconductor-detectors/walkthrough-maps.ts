/**
 * sc.walkthrough-maps — ALICE ITS2 as a rotatable 3D figure: the seven layers around the beam pipe → one ALPIDE chip → a cell of
 * 5 × 5 pixels, where a particle makes pairs in the epitaxial layer, the electrons diffuse to the collection diodes, the in-pixel
 * circuits fire and only the addresses of the fired pixels leave the chip.
 *
 * Geometry (detector units: 1 = 2 cm; beam = world x). Sources: ALICE ITS2 TDR, J. Phys. G 41 (2014) 087002 (CERN-LHCC-2013-024);
 *   ALICE ITS project, "ALICE upgrades for Run 3 and 4", JINST 19 (2024) P05062; G. Aglieri Rinella, NIM A 845 (2017) 583 (ALPIDE).
 *   Inner barrel  r = 22.4, 30.1, 37.8 mm; 12, 16, 20 staves; 9 chips per stave in a row (271 mm); stave tilt ≈ 12° (drawn).
 *   Outer barrel  r = 194.4, 243.9, 342.3, 391.8 mm; 24, 30, 42, 48 staves; length 843 mm (middle) and 1475 mm (outer layers);
 *                 a stave = two half-staves side by side, each 2 rows of chips → 112 / 196 chips per stave.
 *   Totals 24,120 ALPIDE chips (all drawn, instanced), 12.5 × 10⁹ pixels, ≈ 10 m². Beam pipe: beryllium, r = 18.2 mm.
 *   A wedge of the outer barrel and of inner layers 1–2 facing the starting camera is left out to show the inside.
 * ALPIDE (micro units: 1 µm): 15 × 30 mm, 512 × 1024 pixels of 26.88 × 29.24 µm; 180 nm CMOS imaging process; epitaxial layer
 *   25 µm (high resistivity) on a p⁺⁺ substrate, inner-barrel chips thinned to 50 µm; small n-well collection diode (≈ 2 µm) in
 *   each pixel; the pixel's CMOS circuits sit in a deep p-well; threshold ≈ 100 e; < 40 mW/cm²; priority-encoder readout sends
 *   only the addresses of hit pixels. Drawn metal stack (8 µm) and circuit blocks are schematic.
 * Physics (toy model): 80 pairs/µm (SC.PAIRS_PER_UM_MPV) in the 25 µm epitaxial layer ≈ 2,000 e, Gumbel (Landau-like) spread.
 *   Electrons do a 3D random walk with D = 35 cm²/s (dt = 0.25 ns); they are reflected at the substrate (p/p⁺⁺) and at the deep
 *   p-wells, and collected when they enter a depleted zone of radius 3.5 µm around any diode. Pairs in the substrate recombine
 *   (not followed). Holes are not drawn. 60 ns of diffusion play in 4 s. Front end: V(t) = Q (t/τ) e^(1 − t/τ), τ = 2 µs.
 */
import * as THREE from 'three';
import { interpolateViridis } from 'd3-scale-chromatic';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp } from '../shared/canvas2d';
import { createStage3D, type OrbitPose } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { drawRichLabel } from '../shared/math-label';
import { SC } from '../../data/semiconductor';
import { Layer, ZoomRig, shadedBox, shade, basic, dotTexture, points, overlay, scaleBar, polyline, normal, gumbel, smoothstep, type V3 } from './_sc7a-common';

const STATES = ['goal', 'epi-layer', 'collect', 'in-pixel', 'readout', 'trick'] as const;
type St = (typeof STATES)[number];

// ---------- detector (units of 2 cm) ----------
const DU = 2; // cm per unit
const R_PIPE = 1.82 / DU;
const IB = { r: [2.24, 3.01, 3.78].map((r) => r / DU), n: [12, 16, 20], half: 13.55 / DU, nChip: 9 };
const OB = { r: [19.44, 24.39, 34.23, 39.18].map((r) => r / DU), n: [24, 30, 42, 48], nChip: [28, 28, 49, 49] };
const CW = 1.5 / DU; // chip 15 mm across
const CL = 3.0 / DU; // chip 30 mm along the beam
const IB_TILT = (12 * Math.PI) / 180;
const T_CH = 0.06 / DU; // drawn chip + stave thickness (schematic)
const WEDGE = 0.95;

// ---------- cell (µm) ----------
const PXX = 29.24; // along the beam (columns)
const PZZ = 26.88; // across (rows)
const N = 5;
const EPI = 25;
const T_CHIP = 50;
const T_THICK = 300;
const METAL = 8;
const PW_HOLE = 3; // half-size of the opening in the deep p-well around the diode
const PW_D = 3; // deep p-well depth
const R_DEP = 3.5;
const D_E = 3.5; // µm²/ns
const DT = 0.25;
const T_COLL = 60; // ns shown
const PLAY = 4;
const THR = 100;
const MPV = SC.PAIRS_PER_UM_MPV.value as number;
const M0 = 1e-4 / DU; // 1 µm in detector units
const MU = 0.022;
const K_CELL = MU / M0;
const TAU_FE = 2; // µs

interface Path {
  pts: Float32Array; // x,y,z every 1 ns
  n: number;
  tEnd: number; // collection time (ns) or 1e9
}
interface MEv {
  seed: number;
  u: number;
  xm: number;
  zm: number;
  tx: number;
  tz: number;
  Q: number;
  pix: number[];
  coll: number;
  arr: [number, number][];
  paths: Path[];
  sub: V3[];
  fired: number[];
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
    const F2 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 2 });
    const q = clamp(ctx.quality, 0.3, 1);

    // ---------- focus: the middle chip of the top inner-layer stave ----------
    const basisAt = (phi: number, tilt: number) => {
      const t = new THREE.Vector3(0, Math.cos(phi), -Math.sin(phi));
      const n = new THREE.Vector3(0, Math.sin(phi), Math.cos(phi));
      const ax = new THREE.Vector3(1, 0, 0);
      t.applyAxisAngle(ax, tilt);
      n.applyAxisAngle(ax, tilt);
      return { t, n };
    };
    const fb = basisAt(Math.PI / 2, IB_TILT);
    const chipC = new THREE.Vector3(0, IB.r[0], 0);
    const Fv = chipC.clone().add(new THREE.Vector3(0.2, 0, 0)).add(fb.t.clone().multiplyScalar(0.08));
    const Fp: V3 = [Fv.x, Fv.y, Fv.z];
    const xh = new THREE.Vector3(1, 0, 0);
    const qMicro = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(xh, fb.n.clone(), xh.clone().cross(fb.n)));
    const dLoc = Fv.clone().normalize().applyQuaternion(qMicro.clone().invert());
    const TX = dLoc.x / dLoc.y;
    const TZ = dLoc.z / dLoc.y;
    const pathF = Math.sqrt(1 + TX * TX + TZ * TZ);

    // ---------- the event in the cell: random walk of the electrons ----------
    const simulate = (seed: number, u: number): MEv => {
      const rnd = mulberry32(seed * 7919 + Math.round(u * 1000));
      const xm = (u * PXX) / 2;
      const zm = (u * PZZ) / 2;
      const Q = MPV * EPI * pathF * clamp(1 + 0.12 * gumbel(rnd), 0.75, 2.4);
      const M = 400;
      const qm = Q / M;
      const pix = new Array(N * N).fill(0);
      const arr: [number, number][] = [];
      const paths: Path[] = [];
      const every = Math.max(1, Math.round(M / (60 * q)));
      const sg = Math.sqrt(2 * D_E * DT);
      let coll = 0;
      for (let i = 0; i < M; i++) {
        let y = -EPI + ((i + rnd()) / M) * EPI;
        let x = xm + (y + EPI / 2) * TX;
        let z = zm + (y + EPI / 2) * TZ;
        const rec = i % every === 0;
        const pts: number[] = rec ? [x, y, z] : [];
        let tEnd = 1e9;
        let hit = -1;
        for (let s = 1; s <= 1200; s++) {
          x += sg * normal(rnd);
          y += sg * normal(rnd);
          z += sg * normal(rnd);
          if (y < -EPI) y = -2 * EPI - y;
          const ix = Math.round(x / PXX);
          const iz = Math.round(z / PZZ);
          const dx = x - ix * PXX;
          const dz = z - iz * PZZ;
          if (y > -PW_D && (Math.abs(dx) > PW_HOLE || Math.abs(dz) > PW_HOLE)) y = -2 * PW_D - y;
          if (y > -0.4) y = -0.8 - y;
          if (dx * dx + dz * dz + (y + 0.8) ** 2 < R_DEP * R_DEP) {
            tEnd = s * DT;
            if (Math.abs(ix) <= 2 && Math.abs(iz) <= 2) hit = (iz + 2) * N + (ix + 2);
            if (rec) pts.push(ix * PXX, -0.8, iz * PZZ);
            break;
          }
          if (rec && s % 4 === 0) pts.push(x, y, z);
        }
        if (hit >= 0) {
          pix[hit] += qm;
          arr.push([tEnd, hit]);
          coll += qm;
        }
        if (rec) paths.push({ pts: new Float32Array(pts), n: pts.length / 3, tEnd });
      }
      arr.sort((a, b) => a[0] - b[0]);
      const sub: V3[] = Array.from({ length: Math.round(24 * q) }, (_, i) => {
        const y = -EPI - ((i + rnd()) / Math.round(24 * q)) * (T_CHIP - EPI);
        return [xm + (y + EPI / 2) * TX, y, zm + (y + EPI / 2) * TZ];
      });
      const fired = pix.map((v, i) => (v > THR ? i : -1)).filter((i) => i >= 0);
      return { seed, u, xm, zm, tx: TX, tz: TZ, Q, pix, coll, arr, paths, sub, fired, qm };
    };
    let seed = 3;
    let uPos = 0.35;
    while (seed < 40 && Math.abs(simulate(seed, uPos).Q / (MPV * EPI * pathF) - 1.04) > 0.06) seed++;
    let ev = simulate(seed, uPos);
    const seedPix = () => ev.pix.reduce((m, v, i, a) => (v > a[m] ? i : m), 0);
    const pc = (i: number): [number, number] => [((i % N) - 2) * PXX, (Math.floor(i / N) - 2) * PZZ];

    // ---------- stage ----------
    let state: St = 'goal';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let tickFn: (dt: number) => boolean = () => false;
    const POSE_GOAL: OrbitPose = { az: -0.4, polar: 1.16, radius: 98, target: [0, 0, 0] };
    const st = await createStage3D(ctx, THREE, { pose: POSE_GOAL, autoRotate: 0, tick: (dt) => tickFn(dt) });
    const { scene, c } = st;
    const narrow = () => st.size.w < 560;
    const tex = dotTexture();

    // ---------- detector ----------
    const det = new THREE.Group();
    scene.add(det);
    const Ldet = new Layer();
    const Lfocus = new Layer();
    det.add(Ldet.group, Lfocus.group);
    const unitBox = shadedBox(1, 1, 1, 0.55);
    const camPhi = Math.atan2(Math.cos(POSE_GOAL.polar), Math.sin(POSE_GOAL.polar) * Math.cos(POSE_GOAL.az));
    const inWedge = (phi: number) => Math.abs(Math.atan2(Math.sin(phi - camPhi), Math.cos(phi - camPhi))) < WEDGE;
    const mats: THREE.Matrix4[] = [];
    const cols: THREE.Color[] = [];
    const colIB = c.mix(dark ? 0.42 : 0.3).lerp(c.accent, 0.45);
    const colOB = c.mix(dark ? 0.34 : 0.2);
    const alt = (col: THREE.Color, odd: boolean) => (odd ? col.clone().lerp(c.fg, 0.07) : col);
    const put = (p: THREE.Vector3, t: THREE.Vector3, n: THREE.Vector3, w: number, len: number, col: THREE.Color) => {
      const m = new THREE.Matrix4().makeBasis(t.clone().multiplyScalar(w), n.clone().multiplyScalar(T_CH), new THREE.Vector3(len, 0, 0));
      m.setPosition(p);
      mats.push(m);
      cols.push(col);
    };
    IB.r.forEach((r, li) => {
      for (let s = 0; s < IB.n[li]; s++) {
        const phi = Math.PI / 2 + (s * 2 * Math.PI) / IB.n[li];
        if (li > 0 && inWedge(phi)) continue;
        const { t, n } = basisAt(phi, IB_TILT);
        for (let j = 0; j < IB.nChip; j++) {
          if (li === 0 && s === 0 && j === 4) continue;
          const x = -IB.half + (j + 0.5) * ((2 * IB.half) / IB.nChip);
          put(new THREE.Vector3(x, r * Math.sin(phi), r * Math.cos(phi)), t, n, CW * 0.99, CL * 0.985, alt(colIB, (s + j) % 2 === 1));
        }
      }
    });
    OB.r.forEach((r, li) => {
      const nC = OB.nChip[li];
      const half = (nC * CL) / 2;
      for (let s = 0; s < OB.n[li]; s++) {
        const phi = (s * 2 * Math.PI) / OB.n[li];
        if (inWedge(phi)) continue;
        const { t, n } = basisAt(phi, 0);
        const rr = r + (s % 2 ? 0.12 : 0);
        for (const hs of [-1, 1])
          for (const row of [-0.5, 0.5]) {
            const off = hs * CW + row * CW;
            const p0 = new THREE.Vector3(0, rr * Math.sin(phi), rr * Math.cos(phi)).add(t.clone().multiplyScalar(off)).add(n.clone().multiplyScalar(hs * 0.05));
            for (let j = 0; j < nC; j++) {
              const x = -half + (j + 0.5) * CL;
              put(p0.clone().setX(x), t, n, CW * 0.99, CL * 0.985, alt(colOB, (s + j + (row > 0 ? 1 : 0)) % 2 === 1));
            }
          }
      }
    });
    const chipMesh = new THREE.InstancedMesh(unitBox, Ldet.m(basic(new THREE.Color(1, 1, 1)), 1), mats.length);
    mats.forEach((m, i) => {
      chipMesh.setMatrixAt(i, m);
      chipMesh.setColorAt(i, cols[i]);
    });
    chipMesh.frustumCulled = false;
    Ldet.group.add(chipMesh);
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(R_PIPE, R_PIPE, 90, 40, 1, true), Ldet.m(new THREE.MeshBasicMaterial({ color: c.mix(0.5), side: THREE.DoubleSide }), 0.1, false));
    pipe.rotation.z = Math.PI / 2;
    Ldet.group.add(pipe);
    const pipeEdge = Ldet.m(new THREE.LineBasicMaterial({ color: c.mix(0.55) }), 0.5);
    Ldet.group.add(polyline([[-45, R_PIPE, 0], [45, R_PIPE, 0]], pipeEdge), polyline([[-45, -R_PIPE, 0], [45, -R_PIPE, 0]], pipeEdge));
    // the focus chip with its matrix (32 regions), the periphery band and the hits of the readout state
    const focusMat = Lfocus.m(basic(c.accent.clone().lerp(c.mix(0.5), 0.3)), 1);
    const fchip = new THREE.Group();
    {
      const m = new THREE.Matrix4().makeBasis(fb.t.clone(), fb.n.clone(), xh.clone());
      fchip.quaternion.setFromRotationMatrix(m);
      fchip.position.copy(chipC);
    }
    // local chip frame: x' = across (t), y' = normal, z' = along the beam. Periphery band 1.2 mm on one long edge.
    const PERI = 0.12 / DU;
    const body = new THREE.Mesh(shadedBox(CW, T_CH, CL, 0.6), focusMat);
    fchip.add(body);
    const periMat = Lfocus.m(basic(c.mix(dark ? 0.55 : 0.5)), 1);
    const peri = new THREE.Mesh(shadedBox(PERI, T_CH * 1.05, CL), periMat);
    peri.position.set(-CW / 2 + PERI / 2, 0, 0);
    fchip.add(peri);
    const regPts: THREE.Vector3[] = [];
    for (let k = 1; k < 32; k++) {
      const z = -CL / 2 + (k * CL) / 32;
      regPts.push(new THREE.Vector3(-CW / 2 + PERI, T_CH * 0.55, z), new THREE.Vector3(CW / 2, T_CH * 0.55, z));
    }
    const regLines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(regPts), Lfocus.m(new THREE.LineBasicMaterial({ color: c.fg }), 0.18));
    fchip.add(regLines);
    Lfocus.group.add(fchip);
    const NH = 7;
    const hitPts = points(NH, c.accent2, 7, tex);
    Lfocus.m(hitPts.material as THREE.Material, 1, false);
    fchip.add(hitPts);
    const busGeo = new THREE.BufferGeometry();
    busGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NH * 6), 3));
    const bus = new THREE.LineSegments(busGeo, Lfocus.m(new THREE.LineBasicMaterial({ color: c.accent2 }), 0.9));
    bus.frustumCulled = false;
    fchip.add(bus);

    // tracks of a central Pb–Pb collision (thinned), B = 0.5 T
    const rT = mulberry32(5);
    const NTR = Math.round(130 * q);
    const layR = [...IB.r, ...OB.r];
    const layHalf = [IB.half, IB.half, IB.half, (28 * CL) / 2, (28 * CL) / 2, (49 * CL) / 2, (49 * CL) / 2];
    const trk: V3[][] = [];
    const hits: V3[] = [];
    for (let i = 0; i < NTR; i++) {
      const eta = (rT() * 2 - 1) * 1.3;
      let phi = rT() * 2 * Math.PI;
      const pt = 0.15 - Math.log(1 - rT() * 0.97) * 0.45;
      const Rc = (pt / 0.15) * 100 / DU; // units
      const qq = rT() < 0.5 ? -1 : 1;
      const sh = Math.sinh(eta);
      let y = 0;
      let z = 0;
      let x = normal(rT) * 0.25;
      const pts: V3[] = [[x, 0, 0]];
      let li = 0;
      for (let k = 0; k < 220; k++) {
        const ds = 0.12;
        phi += (qq * ds) / Rc;
        y += ds * Math.sin(phi);
        z += ds * Math.cos(phi);
        x += ds * sh;
        const r = Math.hypot(y, z);
        while (li < layR.length && r >= layR[li]) {
          if (Math.abs(x) < layHalf[li]) hits.push([x, y, z]);
          li++;
        }
        if (k % 3 === 2) pts.push([x, y, z]);
        if (r > 20.2 || Math.abs(x) > 38) break;
      }
      trk.push(pts);
    }
    const nSeg = trk.reduce((a, p) => a + p.length - 1, 0);
    const trGeo = new THREE.BufferGeometry();
    trGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(nSeg * 6), 3));
    const trLines = new THREE.LineSegments(trGeo, Ldet.m(new THREE.LineBasicMaterial({ color: c.mix(0.6) }), dark ? 0.45 : 0.5));
    trLines.frustumCulled = false;
    Ldet.group.add(trLines);
    const hitDots = points(hits.length, c.fg, 3, tex);
    Ldet.m(hitDots.material as THREE.Material, 0.75, false);
    Ldet.group.add(hitDots);
    const dHi = Fv.clone().normalize();
    const hiEnd = dHi.clone().multiplyScalar(20 / Math.hypot(dHi.y, dHi.z));
    const hiRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 8, 1), Lfocus.m(new THREE.MeshBasicMaterial({ color: c.accent }), 1));
    hiRod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dHi);
    Lfocus.group.add(hiRod);
    let lastTr = -1;
    const setTracks = (f: number) => {
      if (f === lastTr) return;
      lastTr = f;
      const pa = trGeo.getAttribute('position') as THREE.BufferAttribute;
      let s = 0;
      for (const pts of trk) {
        const n = pts.length - 1;
        const upto = f * n;
        for (let k = 0; k < n; k++) {
          const a = pts[k];
          const w = clamp(upto - k);
          const b = pts[k + 1];
          pa.setXYZ(2 * s, ...a);
          pa.setXYZ(2 * s + 1, a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w);
          s++;
        }
      }
      pa.needsUpdate = true;
      const hp = hitDots.geometry.getAttribute('position') as THREE.BufferAttribute;
      hits.forEach((p, i) => (Math.hypot(p[1], p[2]) / 20 < f ? hp.setXYZ(i, ...p) : hp.setXYZ(i, 0, -1e4, 0)));
      hp.needsUpdate = true;
      const len = hiEnd.length() * Math.max(0.002, f);
      hiRod.scale.set(1, len, 1);
      hiRod.position.copy(dHi).multiplyScalar(len / 2);
    };

    // ---------- the cell (µm) ----------
    const micro = new THREE.Group();
    scene.add(micro);
    const Lcell = new Layer();
    micro.add(Lcell.group);
    const W = N * PXX;
    const D = N * PZZ;
    const subG = new THREE.Group(); // substrate, scaled in the trick state
    Lcell.group.add(subG);
    const epiMat = Lcell.m(basic(c.accent.clone().lerp(c.bg, dark ? 0.5 : 0.45)), dark ? 0.14 : 0.17, false);
    const epi = new THREE.Mesh(shadedBox(W, EPI, D, 0.7), epiMat);
    epi.position.y = -EPI / 2;
    Lcell.group.add(epi);
    const subMat = Lcell.m(basic(c.mix(dark ? 0.4 : 0.35)), dark ? 0.18 : 0.2, false);
    const sub = new THREE.Mesh(shadedBox(W, 1, D, 0.7), subMat);
    subG.add(sub);
    const edgeMat = Lcell.m(new THREE.LineBasicMaterial({ color: c.mix(0.6) }), 0.75);
    const subEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, 1, D)), edgeMat);
    subG.add(subEdges);
    const epiEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, EPI, D)), edgeMat);
    epiEdges.position.y = -EPI / 2;
    Lcell.group.add(epiEdges);
    const setThick = (tot: number) => {
      const h = tot - EPI;
      subG.scale.set(1, h, 1);
      subG.position.y = -EPI - h / 2;
    };
    setThick(T_CHIP);
    const metalMat = Lcell.m(basic(c.accent2.clone().lerp(c.bg, 0.5)), dark ? 0.08 : 0.1, false);
    const metal = new THREE.Mesh(shadedBox(W, METAL, D, 0.8), metalMat);
    metal.position.y = METAL / 2;
    Lcell.group.add(metal);
    const metalEdges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, METAL, D)), Lcell.m(new THREE.LineBasicMaterial({ color: c.accent2 }), 0.35));
    metalEdges.position.y = METAL / 2;
    Lcell.group.add(metalEdges);
    // per pixel: diode, deep p-well (4 slabs around the opening), depleted zone, three circuit blocks
    const NP = N * N;
    const m4 = new THREE.Matrix4();
    const diodeMat = Lcell.m(basic(new THREE.Color(1, 1, 1)), 1);
    const diodes = new THREE.InstancedMesh(shadedBox(2.4, 1.6, 2.4), diodeMat, NP);
    const diodeOff = c.mix(dark ? 0.45 : 0.35).lerp(c.accent, 0.4);
    const pwMat = Lcell.m(basic(c.mix(dark ? 0.32 : 0.42)), 0.9);
    const pw = new THREE.InstancedMesh(unitBox, pwMat, NP * 4);
    const depMat = Lcell.m(new THREE.MeshBasicMaterial({ color: c.accent, side: THREE.DoubleSide }), dark ? 0.22 : 0.26, false);
    const dep = new THREE.InstancedMesh(new THREE.SphereGeometry(R_DEP, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), depMat, NP);
    const blkMat = Lcell.m(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), 1);
    const ampB = new THREE.InstancedMesh(shadedBox(8, 1.4, 6), blkMat, NP);
    const discB = new THREE.InstancedMesh(shadedBox(8, 1.4, 6), blkMat, NP);
    const memB = new THREE.InstancedMesh(shadedBox(16, 1.4, 5), blkMat, NP);
    const blkCol = c.mix(dark ? 0.5 : 0.48);
    const slab = (cx: number, cz: number, x0: number, x1: number, z0: number, z1: number, i: number) => {
      m4.makeScale(x1 - x0, PW_D, z1 - z0);
      m4.setPosition(cx + (x0 + x1) / 2, -PW_D / 2, cz + (z0 + z1) / 2);
      pw.setMatrixAt(i, m4);
    };
    const hx = PXX / 2 - 0.4;
    const hz = PZZ / 2 - 0.4;
    for (let i = 0; i < NP; i++) {
      const [x, z] = pc(i);
      m4.makeTranslation(x, -0.8, z);
      diodes.setMatrixAt(i, m4);
      diodes.setColorAt(i, diodeOff);
      m4.makeTranslation(x, -0.1, z);
      dep.setMatrixAt(i, m4);
      slab(x, z, -hx, -PW_HOLE, -hz, hz, 4 * i);
      slab(x, z, PW_HOLE, hx, -hz, hz, 4 * i + 1);
      slab(x, z, -PW_HOLE, PW_HOLE, -hz, -PW_HOLE, 4 * i + 2);
      slab(x, z, -PW_HOLE, PW_HOLE, PW_HOLE, hz, 4 * i + 3);
      m4.makeTranslation(x - 8.5, 0.7, z - 7.5);
      ampB.setMatrixAt(i, m4);
      m4.makeTranslation(x + 8.5, 0.7, z - 7.5);
      discB.setMatrixAt(i, m4);
      m4.makeTranslation(x, 0.7, z + 8);
      memB.setMatrixAt(i, m4);
      for (const b of [ampB, discB, memB]) b.setColorAt(i, blkCol);
    }
    Lcell.group.add(diodes, pw, dep, ampB, discB, memB);
    const pwG = [pw, ampB, discB, memB];
    // track, electrons, substrate pairs
    const trackMat = Lcell.m(new THREE.MeshBasicMaterial({ color: c.fg }), 0.75);
    const trackRod = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1, 6, 1), trackMat);
    Lcell.group.add(trackRod);
    const eDots = points(80, c.accent, 4, tex);
    Lcell.m(eDots.material as THREE.Material, 1, false);
    const sDots = points(30, c.mix(0.55), 4, tex);
    const sMat = Lcell.m(sDots.material as THREE.Material, 0.9, false);
    Lcell.group.add(eDots, sDots);
    // trick: outline of a hybrid stack (ATLAS IBL: 200 µm sensor + bumps + 150 µm chip) beside the MAPS cell
    const HYB = 370;
    const ghostMat = Lcell.m(new THREE.LineDashedMaterial({ color: c.fg, dashSize: 6, gapSize: 4 }), 0.55);
    const ghost = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W * 0.6, HYB, D * 0.6)), ghostMat);
    ghost.computeLineDistances();
    ghost.position.set(W * 0.95, METAL - HYB / 2, 0);
    Lcell.group.add(ghost);

    const rig = new ZoomRig(det, micro, Fp, qMicro, M0);

    // ---------- per-event visuals ----------
    const trackEnds = (): [THREE.Vector3, THREE.Vector3] => {
      const ya = METAL + 30;
      const yb = -T_THICK - 10;
      const at = (y: number) => new THREE.Vector3(ev.xm + (y + EPI / 2) * TX, y, ev.zm + (y + EPI / 2) * TZ);
      return [at(yb), at(ya)];
    };
    const setTrack = (f: number) => {
      const [A, B] = trackEnds();
      const E = A.clone().lerp(B, Math.max(0.001, f));
      trackRod.position.copy(A).add(E).multiplyScalar(0.5);
      trackRod.scale.set(1, A.distanceTo(E), 1);
      trackRod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
      trackRod.visible = f > 0.001;
    };
    const qNow = new Array(NP).fill(0);
    let lastQ = -2;
    const chargeAt = (tns: number) => {
      const key = tns < 0 ? -1 : Math.min(tns, T_COLL + 1);
      if (Math.abs(key - lastQ) < 0.05) return;
      lastQ = key;
      qNow.fill(0);
      if (tns >= 0)
        for (const [t, i] of ev.arr) {
          if (t > tns) break;
          qNow[i] += ev.qm;
        }
      for (let i = 0; i < NP; i++) diodes.setColorAt(i, diodeOff.clone().lerp(c.accent, clamp(qNow[i] / 600)));
      if (diodes.instanceColor) diodes.instanceColor.needsUpdate = true;
    };
    const electronsAt = (tns: number, show: boolean) => {
      const pe = eDots.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < 80; i++) {
        const p = ev.paths[i];
        if (!p || !show || tns < 0 || tns >= p.tEnd) {
          pe.setXYZ(i, 0, -1e5, 0);
          continue;
        }
        const k = Math.min(p.n - 1, Math.floor(tns));
        pe.setXYZ(i, p.pts[3 * k], p.pts[3 * k + 1], p.pts[3 * k + 2]);
      }
      pe.needsUpdate = true;
    };
    const subAt = (show: boolean, fade: number) => {
      const ps = sDots.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < 30; i++) {
        const p = ev.sub[i];
        if (p && show) ps.setXYZ(i, ...p);
        else ps.setXYZ(i, 0, -1e5, 0);
      }
      ps.needsUpdate = true;
      sMat.opacity = 0.9 * fade * Lcell.level;
    };
    const setBlocks = (on01: number, mem01: number) => {
      for (let i = 0; i < NP; i++) {
        const f = ev.pix[i] > THR;
        ampB.setColorAt(i, ev.pix[i] > 5 ? blkCol.clone().lerp(c.accent, on01) : blkCol);
        discB.setColorAt(i, f ? blkCol.clone().lerp(c.accent, on01) : blkCol);
        memB.setColorAt(i, f ? blkCol.clone().lerp(c.accent2, mem01) : blkCol);
      }
      for (const b of [ampB, discB, memB]) if (b.instanceColor) b.instanceColor.needsUpdate = true;
    };
    // other hits on the chip (readout): positions in chip coordinates (x' across, z' along)
    let others: [number, number][] = [];
    const chipAddr = (xp: number, zp: number) => {
      const across = (xp + CW / 2 - PERI) * DU * 1e4; // µm from the periphery edge
      const along = (zp + CL / 2) * DU * 1e4;
      return [clamp(Math.floor(across / PZZ), 0, 511), clamp(Math.floor(along / PXX), 0, 1023)];
    };
    const fLocal = fchip.worldToLocal(Fv.clone());
    const makeOthers = (sd: number) => {
      const r = mulberry32(sd * 31 + 7);
      others = Array.from({ length: NH - 1 }, () => [-CW / 2 + PERI + 0.02 + r() * (CW - PERI - 0.04), -CL / 2 + 0.02 + r() * (CL - 0.04)]);
      const all: [number, number][] = [[fLocal.x, fLocal.z], ...others];
      const hp = hitPts.geometry.getAttribute('position') as THREE.BufferAttribute;
      const bp = busGeo.getAttribute('position') as THREE.BufferAttribute;
      all.forEach(([x, z], i) => {
        hp.setXYZ(i, x, T_CH * 0.6, z);
        bp.setXYZ(2 * i, x, T_CH * 0.6, z);
        bp.setXYZ(2 * i + 1, -CW / 2 + PERI, T_CH * 0.6, z);
      });
      hp.needsUpdate = true;
      bp.needsUpdate = true;
      return all.map(([x, z]) => chipAddr(x, z));
    };
    let addrs = makeOthers(seed);

    // ---------- poses ----------
    const cellPose = (p: V3, az: number, polar: number, radius: number): OrbitPose => ({ az, polar, radius, target: rig.toWorld(p, K_CELL) });
    const POSE_CHIP: OrbitPose = { az: -0.45, polar: 0.62, radius: 2.4, target: [chipC.x, chipC.y, chipC.z] };
    const poseFor = (s: St): OrbitPose => {
      const [sx, sz] = pc(seedPix());
      switch (s) {
        case 'goal':
          return POSE_GOAL;
        case 'epi-layer':
          return cellPose([0, -18, 0], -0.5, 1.4, 5.6);
        case 'collect':
          return cellPose([0, -12, 0], -0.4, 1.05, 4.9);
        case 'in-pixel':
          return cellPose([sx, -2, sz], -0.55, 0.92, 2.2);
        case 'readout':
          return POSE_CHIP;
        case 'trick':
          return cellPose([W * 0.4, -110, 0], -0.5, 1.45, 15);
      }
    };

    // ---------- HUD ----------
    const hud = st.hud;
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55');
    const hNote = hud.fixed('left:14px;bottom:12px;opacity:.8;white-space:normal;line-height:1.35');
    const sb = scaleBar(st, F1);
    const A = (key: string, o: { color?: string; align?: 'left' | 'right' | 'center'; dx?: number; dy?: number } = {}) => hud.anchor(L(key), [0, 0, 0], o);
    const aPipe = A('beamPipe', { dx: 8, dy: -10 });
    const aIB = A('innerBarrel', { color: th.accent, dx: 8, dy: 10 });
    const aOB = A('outerBarrel', { dx: 8, dy: 8 });
    const aChipL = A('chipLabel', { color: th.accent, dx: 14, dy: -6 });
    const aEpi = A('epi', { color: th.accent, dx: 10 });
    const aSub = A('substrate', { dx: 10 });
    const aMetal = A('circuitsTop', { color: th.accent2, dx: 10 });
    const aPairs = A('pairsHere', { color: th.accent, dx: 12 });
    const aRecomb = A('recombine', { dx: 12 });
    const aDiode = A('diode', { color: th.accent, dx: 12, dy: -10 });
    const aDep = A('depletedPatch', { dx: 12, dy: 10 });
    const aPw = A('deepPwell', { dx: 10, dy: 12 });
    const aAmp = A('amplifier', { dx: -10, dy: -12, align: 'right' });
    const aDisc = A('discriminator', { dx: 10, dy: -12 });
    const aMem = A('memory', { dx: 10, dy: 12 });
    const aPeri = A('periphery', { dx: 12 });
    const aOne = A('onePiece', { color: th.accent, dx: 12 });
    const aHyb = A('hybridGhost', { dx: 10 });
    const allA = [aPipe, aIB, aOB, aChipL, aEpi, aSub, aMetal, aPairs, aRecomb, aDiode, aDep, aPw, aAmp, aDisc, aMem, aPeri, aOne, aHyb];

    // ---------- controls ----------
    const ui = createFigureControls(ctx, { onChange: () => st.wake(), narrow: 560 });
    let thick = T_CHIP;
    const btnNew = ui.button(L('ctlNew'), () => {
      seed++;
      ev = simulate(seed, uPos);
      addrs = makeOthers(seed);
      replay();
    });
    const sPos = ui.slider(L('ctlPos'), { min: 0, max: 100, step: 5, value: Math.round(uPos * 100), format: (v) => (v === 0 ? L('posDiode') : v === 100 ? L('posCorner') : `${F0(v)} %`) }, (v) => {
      uPos = v / 100;
      ev = simulate(seed, uPos);
      replay();
    });
    const sThick = ui.slider(L('ctlThick'), { min: 50, max: 300, step: 10, value: T_CHIP, format: (v) => `${F0(v)} µm` }, (v) => {
      thick = v;
      thinFrom = -1;
      lastHud = '';
    });

    // ---------- overlay ----------
    const ov = overlay(ctx);
    const insetRect = (hFrac = 0.5, wMax = 340) => {
      const w = st.size.w;
      const h = st.size.h;
      if (narrow()) {
        const ih = Math.min(180, h * 0.42);
        return { x: 10, y: h - ih - 10, w: w - 20, h: ih };
      }
      const iw = Math.min(wMax, w * 0.36);
      return { x: w - iw - 14, y: 62, w: iw, h: Math.min(260, h * hFrac) };
    };
    const txt = (s: string, x: number, y: number, o: { al?: 'left' | 'right' | 'center'; c?: string; a?: number; mono?: boolean } = {}) => {
      const g = ov.g;
      g.save();
      g.globalAlpha = o.a ?? 0.9;
      drawRichLabel(g, s, x, y, { size: o.mono ? 11 : 12, align: o.al ?? 'left', baseline: 'middle', color: o.c ?? th.fg, family: o.mono ? "'JetBrains Mono Variable', ui-monospace, monospace" : undefined });
      g.restore();
    };
    const viridis = (u: number) => interpolateViridis(dark ? 0.25 + 0.7 * u : 0.08 + 0.74 * u);
    const drawBars = () => {
      const r = insetRect(0.42, 360);
      ov.panel(r.x, r.y, r.w, r.h, th.bg, th.fg);
      const g = ov.g;
      const x0 = r.x + 12;
      const bw = r.w - 24 - 60;
      const k = bw / 370;
      txt(L('thicknessNote'), x0, r.y + 16, { a: 0.85 });
      const rows: [string, [number, string, number][], number][] = [
        [L('hybridName'), [[200, th.accent, 0.35], [20, th.accent2, 0.9], [150, th.fg, 0.25]], 370],
        [L('mapsName'), [[25, th.accent, 0.35], [25, th.fg, 0.25]], 50],
      ];
      rows.forEach(([name, segs, tot], i) => {
        const y = r.y + 44 + i * 52;
        txt(name, x0, y, { a: 0.85 });
        let xx = x0;
        for (const [len, col, a] of segs) {
          g.save();
          g.globalAlpha = a;
          g.fillStyle = col;
          g.fillRect(xx, y + 10, len * k, 16);
          g.restore();
          xx += len * k;
        }
        txt(`≈ ${F0(tot)} µm`, xx + 6, y + 18, { mono: true, a: 0.95 });
      });
      txt(`${L('its2Layer')} ${F2(SC.ITS2_X0_INNER_PCT.value as number)} % $X_0$`, x0, r.y + r.h - 16, { c: th.accent, a: 1 });
    };
    const drawMap = (title: string) => {
      const r = insetRect(0.5, 300);
      ov.panel(r.x, r.y, r.w, r.h, th.bg, th.fg);
      const g = ov.g;
      const cs = Math.min((r.w - 24) / N, (r.h - 58) / N);
      const gx = r.x + (r.w - cs * N) / 2;
      const gy = r.y + 30;
      txt(title, r.x + 10, r.y + 15, { a: 0.85 });
      for (let i = 0; i < NP; i++) {
        // inset grid: column = along the beam (x), row = across (z); same layout as the cell seen from above
        const cx = gx + (i % N) * cs;
        const cy = gy + Math.floor(i / N) * cs;
        const v = qNow[i];
        g.save();
        if (v > 1) {
          g.globalAlpha = 0.9;
          g.fillStyle = viridis(clamp(v / 900));
          g.fillRect(cx + 1, cy + 1, cs - 2, cs - 2);
        }
        g.globalAlpha = 0.3;
        g.strokeStyle = th.fg;
        g.strokeRect(cx + 0.5, cy + 0.5, cs - 1, cs - 1);
        if (v > THR) {
          g.globalAlpha = 1;
          g.lineWidth = 2;
          g.strokeStyle = th.accent2;
          g.strokeRect(cx + 1.5, cy + 1.5, cs - 3, cs - 3);
        }
        g.restore();
        if (v >= 10 && cs > 26) txt(F0(v), cx + cs / 2, cy + cs / 2, { al: 'center', mono: true, a: 1, c: v > 450 ? (dark ? '#111' : '#fff') : th.fg });
      }
      const n = qNow.filter((v) => v > THR).length;
      txt(L('mapFoot').replace('{n}', F0(n)).replace('{thr}', F0(THR)), r.x + 10, r.y + r.h - 14, { a: 0.8 });
    };
    const drawFE = (prog: number) => {
      const r = insetRect(0.5, 340);
      ov.panel(r.x, r.y, r.w, r.h, th.bg, th.fg);
      const sp = seedPix();
      const order = ev.pix.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
      const nb = order.find(([v]) => v < THR && v > 10) ?? order[order.length - 1];
      const pr = { x: r.x + 44, y: r.y + 30, w: r.w - 58, h: r.h - 30 - 56 };
      const ymax = Math.max(400, ev.pix[sp] * 1.15);
      const p = plot(ov.g, ctx, pr, { min: 0, max: 10, label: L('timeUs'), ticks: [0, 2, 4, 6, 8, 10].map((v) => ({ v, label: F0(v) })) }, { min: 0, max: ymax, label: L('frontEnd'), ticks: [0, THR].map((v) => ({ v, label: F0(v) })) });
      p.axes();
      // strobe window (the hit is latched into the memory while it is open)
      const g = ov.g;
      g.save();
      g.globalAlpha = 0.1;
      g.fillStyle = th.accent2;
      g.fillRect(p.X(1), pr.y, p.X(6) - p.X(1), pr.h);
      g.restore();
      txt(L('strobe'), p.X(3.5), pr.y + 10, { al: 'center', c: th.accent2, a: 0.9 });
      p.hline(THR, { color: th.accent2, dash: [4, 3], alpha: 0.9 });
      const tEnd = 10 * prog;
      const fe = (Q: number) => (t: number) => (t > tEnd || t <= 0 ? (t > tEnd ? NaN : 0) : Q * (t / TAU_FE) * Math.exp(1 - t / TAU_FE));
      p.curve(fe(ev.pix[sp]), { color: th.accent, width: 1.8 }, 240);
      p.curve(fe(nb[0]), { color: th.fg, width: 1.2, alpha: 0.6 }, 240);
      txt(L('seedPixel').replace('{q}', F0(ev.pix[sp])), pr.x + pr.w, pr.y + 26, { al: 'right', c: th.accent, a: 1 });
      txt(L('neighbour').replace('{q}', F0(nb[0])), pr.x + pr.w, pr.y + 44, { al: 'right', a: 0.75 });
      txt(L('feFoot'), r.x + 10, r.y + r.h - 12, { a: 0.75 });
    };

    // ---------- state machine ----------
    let tCell = -1;
    let evStart: number | null = null;
    let busyUntil = 0;
    let thinFrom = -1;
    const lv = { det: 1, pw: 1 };
    const evPhase = () => {
      if (evStart === null) return { trk: 1, tns: 1e3, pairs: 1 };
      const u = ts - evStart;
      if (u < 0) return { trk: 0, tns: -1, pairs: 0 };
      if (u < 0.5) return { trk: u / 0.5, tns: -1, pairs: 0 };
      if (u < 1.5) return { trk: 1, tns: state === 'epi-layer' ? -0.5 : 0, pairs: 1 };
      return { trk: 1, tns: state === 'epi-layer' ? -0.5 : ((u - 1.5) / PLAY) * T_COLL, pairs: 1 };
    };
    function replay() {
      evStart = ts;
      lastQ = -2;
      busyUntil = ts + 1.5 + PLAY + 0.5;
      lastHud = '';
      st.wake();
    }
    let lastHud = '';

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
      const zk = Math.log(k) / Math.log(K_CELL);
      const a = reduced ? 1 : dt <= 0 ? 0 : 1 - Math.exp(-dt / 0.35);
      const tgDet = s === 'goal' ? 1 : 0.12;
      lv.det += (tgDet - lv.det) * a;
      if (Math.abs(lv.det - tgDet) < 1e-3) lv.det = tgDet;
      const fading = lv.det !== tgDet;
      Ldet.set(lv.det * (1 - smoothstep(0.03, 0.22, zk)));
      Lfocus.set(1 - smoothstep(0.22, 0.42, zk));
      const cl = smoothstep(0.18, 0.4, zk);
      Lcell.set(cl);
      const fTr = s === 'goal' ? (reduced ? 1 : clamp((ts - 0.3) / 1.6)) : 1;
      setTracks(fTr);
      // readout hits on the chip
      const ro = s === 'readout';
      hitPts.visible = ro;
      bus.visible = ro;
      if (ro) (bus.material as THREE.LineBasicMaterial).opacity = 0.9 * clamp((ts - 1.2) / 1) * Lfocus.level;
      // the event
      const ph = evPhase();
      const inCellState = s !== 'goal' && s !== 'readout';
      setTrack(inCellState ? ph.trk : 0);
      const tns = ph.tns;
      electronsAt(s === 'trick' ? -1 : tns, inCellState && s !== 'in-pixel');
      const subFade = s === 'epi-layer' ? (evStart === null ? 0.35 : clamp(1 - (ts - (evStart ?? 0) - 2.2) / 1.5, 0.35, 1)) : 0;
      subAt(s === 'epi-layer' && ph.pairs > 0, subFade);
      // epi-layer: electrons at rest where they were made
      if (s === 'epi-layer') {
        const pe = eDots.geometry.getAttribute('position') as THREE.BufferAttribute;
        ev.paths.forEach((p, i) => (ph.pairs > 0 ? pe.setXYZ(i, p.pts[0], p.pts[1], p.pts[2]) : pe.setXYZ(i, 0, -1e5, 0)));
        pe.needsUpdate = true;
      }
      chargeAt(s === 'collect' || s === 'in-pixel' || s === 'trick' ? tns : -1);
      dep.visible = s === 'collect' || s === 'in-pixel';
      if (s === 'in-pixel') {
        const prog = reduced ? 1 : clamp((ts - 0.6) / 3);
        setBlocks(clamp(prog * 4), clamp((prog - 0.5) * 3));
      } else setBlocks(0, 0);
      // trick: thinning 300 → 50 µm, then the slider
      ghost.visible = s === 'trick';
      if (s === 'trick') {
        if (thinFrom >= 0) {
          const f = reduced ? 1 : smoothstep(0.8, 3.2, ts - thinFrom);
          thick = T_THICK + (T_CHIP - T_THICK) * f;
          if (f >= 1) {
            thinFrom = -1;
            sThick.set(T_CHIP);
          }
        }
        setThick(thick);
      } else setThick(T_CHIP);
      // labels
      const show = new Set<unknown>();
      const nar = narrow();
      const inCell = zk > 0.95;
      if (s === 'goal' && fTr > 0.3) {
        show.add(aPipe);
        show.add(aIB);
        if (!nar) show.add(aOB);
      }
      if ((s === 'epi-layer' && zk < 0.2 && tCell >= 0 && ts > 0.8) || (ro && zk < 0.1)) show.add(aChipL);
      if (ro && zk < 0.1 && !nar) show.add(aPeri);
      if (s === 'epi-layer' && inCell) {
        show.add(aEpi);
        show.add(aSub);
        show.add(aMetal);
        if (ph.pairs > 0) {
          show.add(aPairs);
          if (!nar) show.add(aRecomb);
        }
      }
      if (s === 'collect' && inCell) {
        show.add(aDiode);
        if (!nar) show.add(aDep);
      }
      if (s === 'in-pixel' && inCell) {
        show.add(aAmp);
        show.add(aDisc);
        show.add(aMem);
        if (!nar) show.add(aPw);
      }
      if (s === 'trick' && inCell) {
        show.add(aOne);
        show.add(aHyb);
      }
      const set = (an: (typeof allA)[number], p: V3, local = true) => (an.pos = local ? rig.toWorld(p, k) : rig.detWorld(p, k));
      set(aPipe, [-26, R_PIPE, 0], false);
      const phE = camPhi - WEDGE - 0.1;
      set(aIB, [5, IB.r[2] * Math.sin(phE), IB.r[2] * Math.cos(phE)], false);
      set(aOB, [-14, OB.r[3] * Math.sin(phE), OB.r[3] * Math.cos(phE)], false);
      set(aChipL, [chipC.x + CL / 2, chipC.y, chipC.z], false);
      const periW = fchip.localToWorld(new THREE.Vector3(-CW / 2, 0, CL / 2));
      set(aPeri, [periW.x, periW.y, periW.z], false);
      const [sx, sz] = pc(seedPix());
      const rx = W / 2;
      const rz = -D / 2;
      set(aEpi, [rx, -EPI / 2, rz]);
      set(aSub, [rx, -EPI - (T_CHIP - EPI) / 2, rz]);
      set(aMetal, [rx, METAL / 2, rz]);
      set(aPairs, [ev.xm + 3, -EPI * 0.4, ev.zm]);
      set(aRecomb, [ev.xm + 3, -EPI - 12, ev.zm]);
      set(aDiode, [sx + 1.5, 0, sz]);
      set(aDep, [sx + R_DEP, -R_DEP, sz]);
      set(aPw, [sx + PXX / 2 - 2, -PW_D, sz + PZZ / 2 - 2]);
      set(aAmp, [sx - 12.5, 1.4, sz - 7.5]);
      set(aDisc, [sx + 12.5, 1.4, sz - 7.5]);
      set(aMem, [sx + 8, 1.4, sz + 8]);
      set(aOne, [rx, -thick / 2, rz]);
      set(aHyb, [W * 0.95 + W * 0.3, -HYB / 2, -D * 0.3]);
      for (const an of allA) an.alpha = show.has(an) ? 1 : 0;
      // HUD text
      const key = `${s}|${ev.seed}|${ev.u}|${nar}|${inCell}|${zk > 0.5}|${Math.round(thick)}|${ro && zk < 0.1}`;
      if (key !== lastHud) {
        lastHud = key;
        let top = '';
        let note = '';
        if (s === 'goal') {
          top = `${L('detName')}<br>${L('layersLine')}<br>${L('chipsLine')}`;
          note = L('goalNote').replace('{n}', F0(NTR));
        } else if (s === 'epi-layer') {
          top = zk > 0.5 ? `${L('cellLine')}<br>${L('chargeLine').replace('{q}', F0(Math.round(ev.Q / 100) * 100))}` : L('chipLine');
          note = zk > 0.5 ? L('epiNote') : '';
        } else if (s === 'collect') {
          top = L('collectLine');
          note = L('collectNote');
        } else if (s === 'in-pixel') {
          top = L('inPixelLine');
        } else if (s === 'readout') {
          const list = addrs.slice(0, nar ? 4 : 7).map(([r0, c0]) => `(${F0(r0)}, ${F0(c0)})`).join(' ');
          top = `${L('addresses')}<br><span style="font:11px var(--font-mono,monospace)">${list}${nar && addrs.length > 4 ? ' …' : ''}</span>`;
          note = L('readoutNote').replace('{n}', F0(addrs.length));
        } else if (s === 'trick') {
          const x0 = (thick * 1e-4) / (SC.X0_SI_CM.value as number);
          const th0 = 13.6 * Math.sqrt(x0) * (1 + 0.038 * Math.log(x0));
          top = `${L('onePiece')} · ${L('noBumps')}<br>${L('thickLine').replace('{t}', F0(thick)).replace('{x}', F2(x0 * 100)).replace('{th}', F2(th0))}`;
          note = L('trickNote');
        }
        hTop.innerHTML = top;
        hNote.textContent = note;
      }
      const ctlOn = s === 'collect' || s === 'readout' || s === 'trick';
      const insetOn = (s === 'goal' && !nar) || ((s === 'collect' || s === 'in-pixel') && inCell);
      // phone: the control bar sits top-left and wraps into one or two rows; put the HUD text just under it
      const bar = btnNew.el.parentElement;
      hTop.style.top = nar && ctlOn ? `${Math.max(74, bar && bar.offsetHeight ? bar.offsetTop + bar.offsetHeight + 8 : 74)}px` : '10px';
      hNote.style.display = nar && insetOn ? 'none' : '';
      hNote.style.maxWidth = nar ? 'calc(100% - 110px)' : 'calc(100% - 190px)';
      hNote.style.bottom = !nar && ctlOn ? '52px' : '12px';
      sb.update(50 * k, !(nar && insetOn));
      ov.begin(st.size.w, st.size.h);
      if (s === 'goal' && !nar) drawBars();
      if (s === 'collect' && inCell) drawMap(L('mapTitle'));
      if (s === 'in-pixel' && inCell) drawFE(reduced ? 1 : clamp((ts - 0.6) / 3));
      const timed = s === 'goal' ? ts < 2.2 : ts < busyUntil || tCell >= 0 || thinFrom >= 0;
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
      lastQ = -2;
      const inCell = rig.K === K_CELL && rig.k > K_CELL * 0.3;
      if (s === 'goal' || s === 'readout') {
        rig.K = 1;
        if (jump) rig.apply(1);
        st.orbit.goTo(poseFor(s), immediate);
      } else if (!inCell && !jump) {
        rig.K = 1;
        st.orbit.goTo(POSE_CHIP, false);
        tCell = 1.9;
        if (s === 'epi-layer' || s === 'collect') evStart = 3.6;
        busyUntil = 3.6 + 1.5 + PLAY + 0.5;
      } else {
        rig.K = K_CELL;
        if (jump) rig.apply(K_CELL);
        st.orbit.goTo(poseFor(s), immediate);
        if ((s === 'epi-layer' || s === 'collect') && !jump) evStart = 0.4;
        busyUntil = 0.4 + 1.5 + PLAY + 0.5;
      }
      if (s === 'trick') {
        thinFrom = jump ? -1 : 0;
        thick = jump ? T_CHIP : T_THICK;
        sThick.set(T_CHIP);
      }
      if (s === 'collect') ui.only([sPos, btnNew]);
      else if (s === 'readout') ui.only([btnNew]);
      else if (s === 'trick') ui.only([sThick]);
      else ui.only([]);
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
void shade;
