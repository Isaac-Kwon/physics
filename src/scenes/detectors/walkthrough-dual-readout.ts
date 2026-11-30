/**
 * det.walkthrough-dual-readout — a dual-readout fibre calorimeter as a rotatable 3D figure (wave 7): design follows purpose.
 * Purpose: hadron and jet energies nearly as well measured as electron energies. Obstacle: the EM fraction f_em of a hadron
 * shower fluctuates and the non-EM part gives less signal. Answer: one copper absorber, two fibre families read out apart.
 *
 * Geometry: the module is a schematic copper-like envelope of DREAM size (CALO.DREAM_* in src/data/detectors-calo.ts: 2 m = 10
 *   lambda_int, lambda_int = 200 mm, X0 = 20.1 mm; 19 hexagonal towers 80 mm apex to apex, centre + rings of 6 and 12), drawn to scale.
 *   The fibre layout follows the capillary-tube dual-readout modules (RD52 / IDEA / HiDRa, CALO.CAP_*): ONE 1.0 mm fibre in each
 *   1.1 mm hole of a 2.0 mm brass capillary, tubes in staggered rows (hexagonal packing, 2.0 mm pitch), rows alternating
 *   scintillating (S) and clear Cherenkov (C). (DREAM, the first prototype, had several fibres in one hole; not drawn.) Each
 *   tower's S fibres and C fibres go to their own photomultiplier at the back (19 + 19); the routing and the PMT size are schematic.
 * Event model (_d7c-dr-model.ts): f_em drawn around Wigmans' <f_em> = 1 - (E/0.7 GeV)^(0.82-1); S = E[f + 0.77(1-f)],
 *   C = E[f + 0.21(1-f)] with Poisson photostatistics at 33 p.e./GeV (RD52), 6 %/sqrt(E) scintillation sampling noise, 3 %
 *   +- 1.2 % lateral leakage; chi = (1 - 0.77)/(1 - 0.21) = 0.29; E = (S - chi C)/(1 - chi). Seeded (mulberry32), "New event"
 *   reseeds. The toy 3D shower is drawn for the same event (its pi0 energies sum to f_em E).
 * Exaggerated / thinned (also in the HUD notes):
 *   - module view: fibres are not drawn one by one; the light is shown in drawn fibre cells, one line per 1 x 2 cm² (about
 *     12 rods), 2.5 cm deep; S and C cells in alternate rows, like the fibre rows of the capillary design;
 *   - the shower is a toy cascade (a few dozen hadron interactions, EM sub-showers as short ticks, neutrons as dashed lines);
 *   - the close-up shows 9 rows of 9 capillaries cut to 4 cm, the copper behind the first 4 mm drawn see-through (cut-away);
 *   - the micro tracks (two electrons, one proton) are placed by hand to cross S and C rows.
 * States: goal, problem, fibres, signals, readout, correct (fixed by the MDX).
 * Controls: problem: New event; signals: particle (electron / pion), New event; readout: particle, New event, +100 events;
 *   correct: beam energy (10-200 GeV), New event, +100 events. Leaving a state restores its canonical event.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp, smooth } from '../shared/canvas2d';
import { CALO } from '../../data/detectors-calo';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import type { Rect } from '../shared/plot';
import { A, DX, HEX_CENTRES, LEN, RHEX, buildShower, sampleEvent, type Ev, type Kind, type Pieces, type Shower } from './_d7c-dr-model';
import { createInset, drawBars, drawHist, drawScatter, drawSplit, type HEv, type Pt } from './_d7c-dr-plots';

const STATES = ['goal', 'problem', 'fibres', 'signals', 'readout', 'correct'] as const;
type St = (typeof STATES)[number];
const E_BEAM = 50;
const CAPOD = (CALO.CAP_OD_MM.value as number) / 10; // cm: capillary outer diameter
const CAPID = (CALO.CAP_ID_MM.value as number) / 10; // inner diameter (the hole)
const FIB = (CALO.CAP_FIBRE_MM.value as number) / 10; // one fibre per hole
const PITCH = (CALO.CAP_PITCH_MM.value as number) / 10; // tube-to-tube distance within a row
const ROWSP = (PITCH * Math.sqrt(3)) / 2; // rows are staggered by half a pitch: hexagonal packing
const MX = 36; // depth of the close-up patch's front face (cm)
const ML = 4; // length of the rods in the close-up (cm)
const NR = 9; // rows of tubes in the close-up (row k: S if k is even, C if odd)
const NC = 9; // tubes per row
const XP = 240; // depth of the photomultipliers

const poseFrom = (dir: V3, radius: number, target: V3): OrbitPose => {
  const n = Math.hypot(...dir);
  return { az: Math.atan2(dir[0] / n, dir[2] / n), polar: Math.acos(clamp(dir[1] / n, -1, 1)), radius, target };
};
const POSES: Record<St, OrbitPose> = {
  goal: poseFrom([-0.55, 0.42, 0.72], 370, [112, 0, 0]),
  problem: poseFrom([-0.3, 0.36, 0.88], 125, [42, 0, 0]),
  fibres: poseFrom([-0.82, 0.42, 0.4], 5.6, [MX + 1.2, 0, 0]),
  signals: poseFrom([-0.22, 0.3, 0.93], 120, [42, 0, 0]),
  readout: poseFrom([0.62, 0.32, 0.72], 175, [214, 0, 0]),
  correct: poseFrom([-0.45, 0.4, 0.8], 360, [112, 0, 0]),
};
// alpha levels per state: module shell, back-end readout, incoming particle, shower, fibre light, close-up
const LV: Record<St, [number, number, number, number, number, number]> = {
  goal: [1, 0.8, 1, 0, 0, 0],
  problem: [0.7, 0.45, 1, 1, 0, 0],
  fibres: [0, 0, 0, 0, 0, 1],
  signals: [0.55, 0.45, 1, 0.3, 1, 0],
  readout: [0.75, 1, 0.6, 0.25, 0.8, 0],
  correct: [0.7, 0.6, 0.6, 0.4, 0.75, 0],
};
// shower replay: delay and duration (s) after an event starts
const BUILD: Record<St, [number, number]> = { goal: [0, 0.01], problem: [0.5, 3.0], fibres: [0, 0.01], signals: [0.9, 2.6], readout: [0.3, 1.6], correct: [0.2, 1.4] };
const PULSE = 1.1; // light travelling down the bundles (readout)

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const budget = Math.round(1400 * ctx.quality);

    // ---------------- state ----------------
    let state: St = 'goal';
    let ts = 0; // time in the state
    let tr = 0; // time since the current event started
    let tf = 0; // fill clock of the inset samples
    let kind: Kind = 'pi';
    let energy = E_BEAM;
    let ev: Ev;
    let sh: Shower;
    let evCount = 0;
    const lv = [...LV.goal];
    const off = { x: 0, y: 0 };

    const st = await createStage3D(ctx, THREE, {
      pose: POSES.goal,
      autoRotate: 0,
      tick(dt) {
        ts += dt;
        tr += dt;
        tf += dt;
        return frame(dt);
      },
    });
    const { scene, c, camera } = st;
    scene.add(new THREE.AmbientLight(0xffffff, dark ? 0.75 : 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, dark ? 0.7 : 0.55);
    sun.position.set(-30, 50, 40);
    scene.add(sun);
    const cAcc = c.accent.clone();
    const cAcc2 = c.accent2.clone();
    const copper = c.mix(dark ? 0.32 : 0.42).lerp(cAcc2, 0.25);
    const fgSoft = c.mix(dark ? 0.62 : 0.55);

    // ---------------- module: 19 hexagonal towers, 2 m ----------------
    const modG = new THREE.Group();
    scene.add(modG);
    const hexPts = (cy: number, cz: number) => Array.from({ length: 6 }, (_, k) => {
      const a = ((60 * k + 30) * Math.PI) / 180;
      return [cy + RHEX * Math.sin(a), cz + RHEX * Math.cos(a)] as [number, number];
    });
    const edgeCount = new Map<string, { a: [number, number]; b: [number, number]; n: number }>();
    const kq = (p: [number, number]) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`;
    const facePos: number[] = [];
    for (const [cy, cz] of HEX_CENTRES) {
      const v = hexPts(cy, cz);
      for (let k = 0; k < 6; k++) {
        const a = v[k];
        const b = v[(k + 1) % 6];
        const key = [kq(a), kq(b)].sort().join('|');
        const e = edgeCount.get(key);
        if (e) e.n++;
        else edgeCount.set(key, { a, b, n: 1 });
        for (const x of [0, LEN]) facePos.push(x, cy, cz, x, a[0], a[1], x, b[0], b[1]);
      }
    }
    const linePos: number[] = [];
    const wallPos: number[] = [];
    const outline = new Map<string, [number, number]>();
    for (const e of edgeCount.values()) {
      for (const x of [0, LEN]) linePos.push(x, e.a[0], e.a[1], x, e.b[0], e.b[1]);
      if (e.n === 1) {
        wallPos.push(0, e.a[0], e.a[1], LEN, e.a[0], e.a[1], LEN, e.b[0], e.b[1], 0, e.a[0], e.a[1], LEN, e.b[0], e.b[1], 0, e.b[0], e.b[1]);
        outline.set(kq(e.a), e.a);
        outline.set(kq(e.b), e.b);
      }
    }
    // long edges only at the outer corners of the cluster (vertices farther out than their neighbours)
    for (const p of outline.values()) if (Math.hypot(p[0], p[1]) > RHEX * 3.9) linePos.push(0, p[0], p[1], LEN, p[0], p[1]);
    const mkGeo = (a: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
      return g;
    };
    const faceMat = new THREE.MeshBasicMaterial({ color: copper, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    const wallMat = new THREE.MeshBasicMaterial({ color: copper, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false });
    const edgeMat = new THREE.LineBasicMaterial({ color: c.mix(dark ? 0.5 : 0.6), transparent: true, opacity: 0.7 });
    modG.add(new THREE.Mesh(mkGeo(facePos), faceMat), new THREE.Mesh(mkGeo(wallPos), wallMat), new THREE.LineSegments(mkGeo(linePos), edgeMat));
    // dimension lines (to scale): length along the near lower edge, width across the front face
    const zW = Math.max(...[...outline.values()].map((p) => p[1]));
    const yLo = -RHEX * 4.2 - 3;
    const dimPos = [0, yLo, zW, LEN, yLo, zW, 0, yLo - 1.5, zW, 0, yLo + 1.5, zW, LEN, yLo - 1.5, zW, LEN, yLo + 1.5, zW, -2, yLo, -zW, -2, yLo, zW, -2, yLo - 1.5, -zW, -2, yLo + 1.5, -zW];
    const dimMat = new THREE.LineBasicMaterial({ color: th.fg, transparent: true, opacity: 0.6 });
    const dims = new THREE.LineSegments(mkGeo(dimPos), dimMat);
    modG.add(dims);

    // ---------------- back end: per tower an S bundle and a C bundle to their own photomultiplier ----------------
    const backG = new THREE.Group();
    scene.add(backG);
    interface Bundle {
      curve: THREE.CubicBezierCurve3;
      mat: THREE.MeshBasicMaterial;
      s: boolean;
      tower: number;
    }
    const bundles: Bundle[] = [];
    const sOff = 25;
    const pmtGeo = new THREE.CylinderGeometry(1.6, 1.6, 10, 16).rotateZ(Math.PI / 2);
    const pmt = new THREE.InstancedMesh(pmtGeo, new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true }), 38);
    const pulseMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1.1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false }), 38);
    const m4 = new THREE.Matrix4();
    const bS = c.mix(dark ? 0.25 : 0.2).lerp(cAcc2, 0.45);
    const bC = c.mix(dark ? 0.25 : 0.2).lerp(cAcc, 0.45);
    HEX_CENTRES.forEach(([cy, cz], t) => {
      for (const s of [true, false]) {
        const ty = cy * 0.62 + (s ? sOff : -sOff);
        const tz = cz * 0.85;
        const y0 = cy + (s ? 1 : -1);
        const curve = new THREE.CubicBezierCurve3(new THREE.Vector3(LEN, y0, cz), new THREE.Vector3(LEN + 14, y0, cz), new THREE.Vector3(XP - 20, ty, tz), new THREE.Vector3(XP - 5, ty, tz));
        const mat = new THREE.MeshBasicMaterial({ color: s ? bS : bC, transparent: true, opacity: 0.8 });
        backG.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, s ? 1.1 : 1.3, 6), mat));
        bundles.push({ curve, mat, s, tower: t });
        m4.makeTranslation(XP, ty, tz);
        pmt.setMatrixAt(bundles.length - 1, m4);
        pmt.setColorAt(bundles.length - 1, s ? bS : bC);
      }
    });
    pulseMesh.count = 0;
    backG.add(pmt, pulseMesh);

    // ---------------- incoming particle ----------------
    const pionMat = new THREE.LineBasicMaterial({ color: fgSoft, transparent: true });
    const pionLine = new THREE.Line(mkGeo([-80, 0, 0, 0, 0, 0]), pionMat);
    const dotMat = new THREE.MeshBasicMaterial({ color: th.fg, transparent: true });
    const pionDot = new THREE.Mesh(new THREE.SphereGeometry(1.1, 12, 8), dotMat);
    scene.add(pionLine, pionDot);

    // ---------------- shower (rebuilt per event) ----------------
    const shG = new THREE.Group();
    scene.add(shG);
    const emMat = new THREE.LineBasicMaterial({ color: cAcc, transparent: true, opacity: dark ? 0.75 : 0.85 });
    const hadMat = new THREE.LineBasicMaterial({ color: c.mix(dark ? 0.7 : 0.6), transparent: true });
    const fragMat = new THREE.LineBasicMaterial({ color: th.fg, transparent: true });
    const neutMat = new THREE.LineDashedMaterial({ color: c.mix(dark ? 0.55 : 0.5), dashSize: 1.6, gapSize: 1.3, transparent: true });
    const ringTex = (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 32;
      const g = cv.getContext('2d')!;
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(16, 16, 11, 0, Math.PI * 2);
      g.stroke();
      return new THREE.CanvasTexture(cv);
    })();
    const nucMat = new THREE.PointsMaterial({ color: th.fg, size: 9, sizeAttenuation: false, map: ringTex, transparent: true, alphaTest: 0.2, depthWrite: false });
    const emLines = new THREE.LineSegments(new THREE.BufferGeometry(), emMat);
    const hadLines = new THREE.LineSegments(new THREE.BufferGeometry(), hadMat);
    const fragLines = new THREE.LineSegments(new THREE.BufferGeometry(), fragMat);
    const neutLines = new THREE.LineSegments(new THREE.BufferGeometry(), neutMat);
    const nucPts = new THREE.Points(new THREE.BufferGeometry(), nucMat);
    shG.add(emLines, hadLines, fragLines, neutLines, nucPts);
    [emLines, hadLines, fragLines, neutLines, nucPts].forEach((o) => (o.frustumCulled = false));

    // fibre light: one box per lit cell, S and C families
    const CAP = 2400;
    const cellGeo = new THREE.BoxGeometry(DX * 0.92, A * 0.32, A * 0.32);
    const cellMat = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 1, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false });
    const cellS = new THREE.InstancedMesh(cellGeo, cellMat(), CAP);
    const cellC = new THREE.InstancedMesh(cellGeo, cellMat(), CAP);
    [cellS, cellC].forEach((m) => {
      m.frustumCulled = false;
      m.count = 0;
      scene.add(m);
    });

    const setPieces = (obj: THREE.LineSegments | THREE.Points, p: Pieces, points = false) => {
      obj.geometry.dispose();
      const g = new THREE.BufferGeometry();
      if (points) {
        const a = new Float32Array(p.t.length * 3);
        for (let i = 0; i < p.t.length; i++) a.set(p.pos.subarray(i * 6, i * 6 + 3), i * 3);
        g.setAttribute('position', new THREE.BufferAttribute(a, 3));
      } else g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3));
      obj.geometry = g;
      if (obj instanceof THREE.LineSegments && obj.material instanceof THREE.LineDashedMaterial) obj.computeLineDistances();
    };
    const tmpC = new THREE.Color();
    let cellNorm = 1;
    const fillCells = (m: THREE.InstancedMesh, bins: Shower['binS'], base: THREE.Color) => {
      const n = Math.min(CAP, bins.length);
      for (let i = 0; i < n; i++) {
        const b = bins[i];
        m4.makeTranslation(b.x, b.y, b.z);
        m.setMatrixAt(i, m4);
        const I = Math.sqrt(clamp(b.v / cellNorm));
        if (dark) tmpC.copy(base).multiplyScalar(0.12 + 0.88 * I);
        else tmpC.copy(c.bg).lerp(base, 0.18 + 0.82 * I);
        m.setColorAt(i, tmpC);
      }
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      return n;
    };
    let nCellS = 0;
    let nCellC = 0;
    let towerMax = 1;
    let tS: number[] = [];
    let tC: number[] = [];
    const setEvent = (k: Kind, E: number, seed: number) => {
      const rnd = mulberry32(seed);
      ev = sampleEvent(k, E, rnd);
      sh = buildShower(ev, rnd, budget);
      setPieces(emLines, sh.em);
      setPieces(hadLines, sh.had);
      setPieces(fragLines, sh.frag);
      setPieces(neutLines, sh.neut);
      setPieces(nucPts, sh.nuc, true);
      cellNorm = Math.max(1e-6, ...sh.binS.map((b) => b.v), ...sh.binC.map((b) => b.v)) * 0.7;
      nCellS = fillCells(cellS, sh.binS, cAcc2);
      nCellC = fillCells(cellC, sh.binC, cAcc);
      towerMax = Math.max(1e-6, ...sh.towerS);
      tS = sh.binS.map((b) => b.t);
      tC = sh.binC.map((b) => b.t);
      pionMat.color.copy(k === 'e' ? cAcc : fgSoft);
      dotMat.color.copy(k === 'e' ? cAcc : c.fg);
      tr = 0;
      lastKey = '';
    };

    // ---------------- close-up: capillary tubes, one fibre per tube, S and C rows alternating; cut away behind the first 4 mm ----------------
    const micG = new THREE.Group();
    scene.add(micG);
    const hy = ((NR - 1) / 2) * ROWSP + CAPOD / 2; // half height and half width of the patch
    const hz = (NC * PITCH + PITCH / 2) / 2;
    const yc = (k: number) => (k - (NR - 1) / 2) * ROWSP;
    const zc = (i: number, k: number) => (i - (NC - 1) / 2) * PITCH + (k % 2 ? PITCH / 4 : -PITCH / 4);
    const sq = new THREE.Shape();
    sq.absarc(0, 0, CAPOD / 2, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0, 0, CAPID / 2, 0, Math.PI * 2, true);
    sq.holes.push(hole);
    const slab = 0.4;
    const rodGeo = new THREE.ExtrudeGeometry(sq, { depth: slab, bevelEnabled: false, curveSegments: 20 }).rotateY(Math.PI / 2);
    const rodMat = new THREE.MeshLambertMaterial({ color: copper.clone().lerp(cAcc2, 0.15), transparent: true });
    const rods = new THREE.InstancedMesh(rodGeo, rodMat, NR * NC);
    for (let k = 0; k < NR; k++) for (let i = 0; i < NC; i++) rods.setMatrixAt(k * NC + i, m4.makeTranslation(MX, yc(k), zc(i, k)));
    micG.add(rods);
    // outlines: every capillary's outer and inner circle on the front face, and the cut-away volume as a box
    const mic: number[] = [];
    const x0f = MX - 0.003;
    for (let k = 0; k < NR; k++)
      for (let i = 0; i < NC; i++)
        for (const r of [CAPOD / 2, CAPID / 2])
          for (let q = 0; q < 24; q++) {
            const a0 = (q / 24) * Math.PI * 2;
            const a1 = ((q + 1) / 24) * Math.PI * 2;
            mic.push(x0f, yc(k) + r * Math.sin(a0), zc(i, k) + r * Math.cos(a0), x0f, yc(k) + r * Math.sin(a1), zc(i, k) + r * Math.cos(a1));
          }
    const box = (xa: number, xb: number) => {
      const out: number[] = [];
      for (const [y, z] of [[-hy, -hz], [-hy, hz], [hy, hz], [hy, -hz]]) out.push(xa, y, z, xb, y, z);
      for (const [a, b] of [[[-hy, -hz], [-hy, hz]], [[-hy, hz], [hy, hz]], [[hy, hz], [hy, -hz]], [[hy, -hz], [-hy, -hz]]]) out.push(xb, a[0], a[1], xb, b[0], b[1]);
      return out;
    };
    mic.push(...box(MX, MX + ML));
    const micLineMat = new THREE.LineBasicMaterial({ color: c.mix(dark ? 0.55 : 0.65), transparent: true });
    micG.add(new THREE.LineSegments(mkGeo(mic), micLineMat));
    const cutMat = new THREE.MeshBasicMaterial({ color: copper, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide });
    const cut = new THREE.Mesh(new THREE.BoxGeometry(ML - slab, 2 * hy, 2 * hz), cutMat);
    cut.position.set(MX + slab + (ML - slab) / 2, 0, 0);
    micG.add(cut);
    // fibres: ONE per capillary, centred in its hole; rows alternate, even rows scintillating (S), odd rows clear (C)
    interface Fib {
      y: number;
      z: number;
      s: boolean;
      lit: number;
    }
    const fibs: Fib[] = [];
    for (let k = 0; k < NR; k++) for (let i = 0; i < NC; i++) fibs.push({ y: yc(k), z: zc(i, k), s: k % 2 === 0, lit: 0 });
    const fibGeo = new THREE.CylinderGeometry(FIB / 2, FIB / 2, ML, 14).rotateZ(Math.PI / 2);
    const fibMesh = new THREE.InstancedMesh(fibGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }), fibs.length);
    fibs.forEach((f, i) => fibMesh.setMatrixAt(i, m4.makeTranslation(MX + ML / 2 - 0.004, f.y, f.z)));
    micG.add(fibMesh);
    // hand-placed tracks through the patch: two fast electrons crossing S and C rows, one slow proton inside an S row
    const P = (x: number, y: number, z: number) => new THREE.Vector3(MX + x, y, z);
    const trk = [
      { pts: [P(0.9, 0.0, -0.9), P(1.3, 0.08, -0.4), P(1.8, 0.17, 0.1), P(2.2, 0.17, 0.8)], r: 0.012, e: true },
      { pts: [P(2.4, -0.69, 0.8), P(2.7, -0.6, 0.4), P(3.1, -0.45, 0.0), P(3.6, -0.35, -0.6)], r: 0.012, e: true },
      { pts: [P(1.4, 0.346, -0.5), P(1.5, 0.346, -0.2), P(1.6, 0.346, 0.2)], r: 0.032, e: false },
    ].map((t) => {
      const curve = new THREE.CatmullRomCurve3(t.pts);
      const geo = new THREE.TubeGeometry(curve, 40, t.r, 6);
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: t.e ? cAcc : c.fg, transparent: true }));
      micG.add(mesh);
      return { ...t, curve, mesh, n: geo.index!.count };
    });
    // which fibres each track crosses (distance in the y-z plane < fibre radius + 0.1 mm)
    for (const t of trk) {
      const pts = t.curve.getPoints(80);
      for (const f of fibs) {
        let d = 1e9;
        for (const p of pts) d = Math.min(d, Math.hypot(p.y - f.y, p.z - f.z));
        if (d < FIB / 2 + 0.01) f.lit = Math.max(f.lit, f.s ? 1 : t.e ? 1 : 0);
      }
    }
    const sUn = c.bg.clone().lerp(cAcc2, dark ? 0.4 : 0.45);
    const cUn = c.bg.clone().lerp(c.fg, dark ? 0.3 : 0.2);
    const paintFibres = (uS: number, uC: number) => {
      fibs.forEach((f, i) => {
        const u = f.lit ? (f.s ? uS : uC) : 0;
        tmpC.copy(f.s ? sUn : cUn).lerp(f.s ? cAcc2 : cAcc, u);
        fibMesh.setColorAt(i, tmpC);
      });
      if (fibMesh.instanceColor) fibMesh.instanceColor.needsUpdate = true;
    };
    paintFibres(0, 0);
    // scale bar: one tube pitch (2 mm), under the front face
    const barY = -hy - 0.2;
    const barZ0 = -hz;
    const bar = new THREE.LineSegments(mkGeo([MX, barY, barZ0, MX, barY, barZ0 + PITCH, MX, barY - 0.05, barZ0, MX, barY + 0.05, barZ0, MX, barY - 0.05, barZ0 + PITCH, MX, barY + 0.05, barZ0 + PITCH]), dimMat);
    micG.add(bar);

    // ---------------- HUD ----------------
    const hud = st.hud;
    const hTop = hud.fixed('left:14px;top:12px;line-height:1.55;white-space:normal;max-width:min(46%,340px)');
    const hNote = hud.fixed('left:14px;bottom:14px;line-height:1.4;white-space:normal;opacity:.8;font-size:11.5px');
    const an = (k: string, pos: V3, o: Parameters<typeof hud.anchor>[2] = {}) => hud.anchor(L(k), pos, o);
    const A_ = {
      len: an('lenLbl', [LEN / 2, yLo, zW], { dy: 14, align: 'center' }),
      wid: hud.anchor(`${f0(2 * zW)} cm`, [-2, yLo, 0], { dx: -10, dy: 6, align: 'right', mono: true }),
      pion: an('pionLbl', [-60, 0, 0], { dy: -14, align: 'center' }),
      pmtS: an('pmtS', [XP + 6, sOff + 14, 0], { dx: 8, color: th.accent2 }),
      pmtC: an('pmtC', [XP + 6, -sOff - 14, 0], { dx: 8, color: th.accent }),
      back: an('readoutLbl', [XP + 6, sOff + 14, 0], { dx: 8 }),
      pi0: an('pi0Lbl', [0, 0, 0], { dx: 10, dy: -14, color: th.accent }),
      nuc: an('nucLbl', [0, 0, 0], { dx: 10, dy: 12 }),
      neut: an('neutLbl', [0, 0, 0], { dx: 8, dy: -2 }),
      cu: an('copperLbl', [MX, hy, -hz + PITCH * 0.5], { dx: -6, dy: -12, align: 'right' }),
      fS: an('fibS', [MX, yc(6), zc(NC - 1, 6)], { dx: 14, dy: -10, color: th.accent2 }),
      fC: an('fibC', [MX, yc(5), zc(NC - 1, 5)], { dx: 14, dy: 8 }),
      bar: hud.anchor(`${f0(PITCH * 10)} mm`, [MX, barY, barZ0 + PITCH / 2], { dy: 12, align: 'center', mono: true }),
      eTrk: an('eTrk', [MX + 2.2, 0, 1.7], { dx: 10, dy: -4, color: th.accent }),
      pTrk: an('pTrk', [MX + 1.6, 0.81, 0.15], { dx: 10, dy: -10 }),
    };
    type AK = keyof typeof A_;
    const sw = (color: string, dash = false) => `<span style="display:inline-block;width:16px;height:0;border-top:${dash ? '2px dashed' : '3px solid'} ${color};vertical-align:middle;margin-right:7px"></span>`;
    const ring = `<span style="display:inline-block;width:8px;height:8px;border:1.5px solid ${th.fg};border-radius:50%;vertical-align:middle;margin:0 9px 0 3px"></span>`;
    const legendLine = (h: string) => `<div>${h}</div>`;

    // ---------------- inset ----------------
    const ins = createInset(ctx);
    const narrow = () => st.size.w < 600;
    const insetRect = (s: St): Rect | null => {
      const W = st.size.w;
      const H = st.size.h;
      if (s === 'goal' || s === 'fibres') return null;
      if (narrow()) {
        const h = s === 'problem' ? 92 : clamp(H * 0.5, 150, 210);
        return { x: 8, y: H - h - 8, w: W - 16, h };
      }
      if (s === 'problem') {
        const w = clamp(W * 0.38, 300, 380);
        return { x: W - w - 14, y: H - 106, w, h: 92 };
      }
      const w = clamp(W * (s === 'signals' ? 0.26 : 0.36), s === 'signals' ? 210 : 270, s === 'signals' ? 250 : 360);
      const h = clamp(H * (s === 'signals' ? 0.36 : 0.44), 190, s === 'correct' ? 290 : 260);
      return { x: W - w - 14, y: H - h - 14, w, h };
    };
    // inset samples
    let pts: Pt[] = [];
    let newest: Pt | null = null;
    let hist: HEv[] = [];
    const sampleRnd = mulberry32(90001);
    const addPoints = (k: Kind, n: number, t0: number, t1: number, rnd: () => number) => {
      for (let i = 0; i < n; i++) {
        const q = sampleEvent(k, E_BEAM, rnd);
        pts.push({ x: q.S / q.E, y: q.C / q.E, e: k === 'e', born: t0 + ((t1 - t0) * (i + 1)) / n });
      }
    };
    const initPoints = () => {
      pts = [];
      newest = null;
      const r = mulberry32(4242);
      const t0 = ctx.reducedMotion ? -1 : 0.8;
      for (let i = 0; i < 8; i++) {
        addPoints('pi', 20, t0 + i * 0.3, t0 + (i + 1) * 0.3, r);
        addPoints('e', 5, t0 + i * 0.3, t0 + (i + 1) * 0.3, r);
      }
    };
    const addHist = (n: number, t0: number, t1: number, rnd: () => number) => {
      for (let i = 0; i < n; i++) {
        const q = sampleEvent('pi', energy, rnd);
        hist.push({ s: q.S, e: q.Erec, born: t0 + ((t1 - t0) * (i + 1)) / n });
      }
    };
    const initHist = (seed: number, t0: number, t1: number) => {
      hist = [];
      addHist(400, t0, t1, mulberry32(seed));
    };
    const replayEnd = () => BUILD[state][0] + BUILD[state][1] + (state === 'readout' ? PULSE : 0) + 0.2;

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const newSeed = () => 7000 + 7919 * ++evCount;
    const replay = () => {
      setEvent(kind, energy, newSeed());
      if (ctx.reducedMotion) tr = 1e3;
    };
    const pushNewest = () => {
      if (state === 'readout') {
        newest = { x: ev.S / ev.E, y: ev.C / ev.E, e: ev.kind === 'e', born: tf + (ctx.reducedMotion ? 0 : replayEnd()) };
        pts.push(newest);
      }
      if (state === 'correct') hist.push({ s: ev.S, e: ev.Erec, born: tf + (ctx.reducedMotion ? 0 : replayEnd()) });
    };
    const kindCtl = ui.choice(L('ctl.particle'), [{ value: 'pi' as const, label: L('ctl.pion') }, { value: 'e' as const, label: L('ctl.electron') }], 'pi', (v) => {
      kind = v;
      replay();
      pushNewest();
    });
    const newCtl = ui.button(L('ctl.newEvent'), () => {
      replay();
      pushNewest();
    });
    const moreCtl = ui.button(L('ctl.more'), () => {
      const t0 = ctx.reducedMotion ? tf - 1 : tf;
      if (state === 'readout') addPoints(kind, 100, t0, t0 + (ctx.reducedMotion ? 0 : 1.2), sampleRnd);
      if (state === 'correct') addHist(100, t0, t0 + (ctx.reducedMotion ? 0 : 1.2), sampleRnd);
    });
    const eCtl = ui.slider(L('ctl.energy'), { min: 10, max: 200, step: 10, value: E_BEAM, format: (v) => `${f0(v)} GeV` }, (v) => {
      energy = v;
      setEvent('pi', energy, 500 + energy);
      if (ctx.reducedMotion) tr = 1e3;
      initHist(31 + energy, ctx.reducedMotion ? -1 : tf + 0.1, ctx.reducedMotion ? -1 : tf + 1.6);
    });

    // ---------------- per frame ----------------
    const ease = (v: number, t: number, dt: number, tau = 0.35) => (dt <= 0 ? t : v + (t - v) * (1 - Math.exp(-dt / tau)));
    const countBelow = (t: Float32Array | number[], T: number) => {
      let lo = 0;
      let hi = t.length;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (t[m] <= T) lo = m + 1;
        else hi = m;
      }
      return lo;
    };
    let lastKey = '';
    const setText = () => {
      const s = state;
      let top = '';
      let note = '';
      if (s === 'goal') {
        top = `${L('goalTitle')}<br><span style="font:11px var(--font-mono,monospace)">${f0(19)} ${L('towers')}</span>`;
        note = L('goalNote');
      } else if (s === 'problem') {
        top = `<div style="font-size:14px;margin-bottom:4px">f<sub>em</sub> = <b>${f0(ev.f * 100)} %</b></div>${narrow() ? '' : legendLine(sw(th.accent) + L('lgEm')) + legendLine(sw(th.fg) + L('lgHad')) + legendLine(sw(th.fg, true) + L('lgNeut')) + legendLine(ring + L('lgNuc'))}`;
        note = L('problemNote');
      } else if (s === 'fibres') {
        top = L('fibresTitle');
        note = L('fibresNote');
      } else if (s === 'signals') {
        top = `${legendLine(sw(th.accent2) + L('lgS'))}${legendLine(sw(th.accent) + L('lgC'))}`;
        note = L('signalsNote');
      } else if (s === 'readout') {
        top = `${L('readoutTitle')}<br><span style="opacity:.8">${L('readoutSipm')}</span>`;
        note = L('readoutNote');
      } else if (s === 'correct') {
        top = `${legendLine(sw(th.accent2) + L('lgS'))}${legendLine(sw(th.accent) + L('lgC'))}`;
        note = L('correctNote');
      }
      hTop.innerHTML = top;
      hNote.textContent = note;
    };
    const layout = () => {
      const r = insetRect(state);
      const bar = kindCtl.el.parentElement as HTMLElement | null;
      const barH = bar && bar.style.display !== 'none' ? bar.offsetHeight : 0;
      const nw = narrow();
      hTop.style.top = nw && barH ? `${34 + barH + 6}px` : '12px';
      hTop.style.display = nw && (state === 'signals' || state === 'readout' || state === 'correct') ? 'none' : '';
      const ctlBottom = !nw && barH ? 14 + barH + 8 : 14;
      hNote.style.bottom = r && nw ? `${r.h + 16}px` : `${ctlBottom}px`;
      hNote.style.maxWidth = r && !nw ? `${Math.max(160, st.size.w - r.w - 50)}px` : 'calc(100% - 28px)';
      hNote.style.display = nw && (r || state === 'fibres') ? 'none' : '';
    };
    const anchorsFor = (s: St): AK[] => {
      const nw = narrow();
      if (s === 'goal') return nw ? ['len', 'pion'] : ['len', 'wid', 'pion', 'back'];
      if (s === 'problem') return nw ? ['pi0', 'nuc'] : ['pi0', 'nuc', 'neut'];
      if (s === 'fibres') {
        const out: AK[] = [];
        if (ts > 1.3) out.push('cu', 'fS', 'fC', 'bar');
        if (ts > 3.4) out.push('eTrk', 'pTrk');
        return nw ? out.filter((k) => k !== 'cu' && k !== 'eTrk') : out;
      }
      if (s === 'readout') return nw ? [] : ['pmtS', 'pmtC'];
      return [];
    };
    const frame = (dt: number): boolean => {
      const s = state;
      const rm = ctx.reducedMotion;
      // levels
      const tgt = LV[s];
      let fading = false;
      for (let i = 0; i < 6; i++) {
        let t = tgt[i];
        if (s === 'fibres' && i === 5) t = ts > 0.5 || rm ? 1 : 0;
        lv[i] = rm ? t : ease(lv[i], t, dt, i === 5 ? 0.5 : 0.35);
        if (Math.abs(lv[i] - t) > 0.004) fading = true;
        else lv[i] = t;
      }
      const [lMod, lBack, lPi, lSh, lCell, lMic] = lv;
      faceMat.opacity = (dark ? 0.16 : 0.2) * lMod;
      wallMat.opacity = (dark ? 0.09 : 0.12) * lMod;
      edgeMat.opacity = 0.7 * lMod;
      dimMat.opacity = 0.6 * (s === 'goal' ? lMod : s === 'fibres' ? lMic : 0);
      dims.visible = s === 'goal';
      modG.visible = lMod > 0.01;
      backG.visible = lBack > 0.01;
      bundles.forEach((b) => (b.mat.opacity = 0.8 * lBack));
      (pmt.material as THREE.MeshLambertMaterial).opacity = lBack;
      // incoming particle (goal: it travels in)
      const go = s === 'goal' ? (rm ? 1 : smooth(0.3, 1.9, ts)) : 1;
      const xTip = -80 + 80 * go;
      (pionLine.geometry.getAttribute('position') as THREE.BufferAttribute).setXYZ(1, xTip, 0, 0);
      pionLine.geometry.getAttribute('position').needsUpdate = true;
      pionMat.opacity = 0.9 * lPi;
      pionLine.visible = lPi > 0.01;
      pionDot.visible = s === 'goal' && lPi > 0.01;
      pionDot.position.set(xTip, 0, 0);
      A_.pion.pos = [Math.min(-30, xTip - 10), 0, 0];
      // shower growth
      const [bd, bl] = BUILD[s];
      const u = rm ? 1 : clamp((tr - bd) / bl);
      const T = s === 'goal' || s === 'fibres' ? -1 : u >= 1 ? 1e9 : sh.tMax * u;
      shG.visible = lSh > 0.01;
      emMat.opacity = (dark ? 0.75 : 0.85) * lSh;
      hadMat.opacity = 0.85 * lSh;
      fragMat.opacity = 0.9 * lSh;
      neutMat.opacity = 0.6 * lSh;
      nucMat.opacity = 0.85 * lSh;
      emLines.geometry.setDrawRange(0, countBelow(sh.em.t, T) * 2);
      hadLines.geometry.setDrawRange(0, countBelow(sh.had.t, T) * 2);
      fragLines.geometry.setDrawRange(0, countBelow(sh.frag.t, T) * 2);
      neutLines.geometry.setDrawRange(0, countBelow(sh.neut.t, T) * 2);
      nucPts.geometry.setDrawRange(0, countBelow(sh.nuc.t, T));
      // fibre light follows the shower
      const showCells = lCell > 0.01;
      cellS.visible = cellC.visible = showCells;
      (cellS.material as THREE.MeshBasicMaterial).opacity = lCell;
      (cellC.material as THREE.MeshBasicMaterial).opacity = lCell;
      cellS.count = Math.min(nCellS, countBelow(tS, T));
      cellC.count = Math.min(nCellC, countBelow(tC, T));
      // readout: light pulses down the bundles, then the photomultipliers light up
      const tp = rm ? 1 : clamp((tr - bd - bl) / PULSE);
      const lit = s === 'readout' || s === 'correct' ? tp : s === 'signals' ? 0 : 0;
      let np = 0;
      bundles.forEach((b, i) => {
        const v = (b.s ? sh.towerS[b.tower] : sh.towerC[b.tower]) / towerMax;
        const I = Math.sqrt(clamp(v));
        const on = lit >= 1 ? I : 0;
        tmpC.copy(b.s ? bS : bC).lerp(b.s ? cAcc2 : cAcc, on);
        pmt.setColorAt(i, tmpC);
        b.mat.color.copy(b.s ? bS : bC).lerp(b.s ? cAcc2 : cAcc, 0.7 * I * (lit > 0 ? Math.min(1, lit * 3) : 0) * (s === 'readout' ? 1 : 0.6));
        if (s === 'readout' && lit > 0 && lit < 1 && I > 0.06) {
          const p = b.curve.getPoint(lit);
          m4.makeScale(0.5 + I, 0.5 + I, 0.5 + I).setPosition(p);
          pulseMesh.setMatrixAt(np, m4);
          pulseMesh.setColorAt(np, b.s ? cAcc2 : cAcc);
          np++;
        }
      });
      pulseMesh.count = np;
      pulseMesh.instanceMatrix.needsUpdate = true;
      if (pulseMesh.instanceColor) pulseMesh.instanceColor.needsUpdate = true;
      if (pmt.instanceColor) pmt.instanceColor.needsUpdate = true;
      // close-up
      micG.visible = lMic > 0.01;
      rodMat.opacity = lMic;
      micLineMat.opacity = 0.75 * lMic;
      cutMat.opacity = 0.12 * lMic;
      (fibMesh.material as THREE.MeshBasicMaterial).opacity = lMic;
      const gT = rm ? 1 : clamp((ts - 2.2) / 1.2);
      trk.forEach((t) => {
        t.mesh.geometry.setDrawRange(0, Math.floor((t.n * gT) / 6) * 6);
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = lMic;
      });
      if (s === 'fibres') paintFibres(rm ? 1 : smooth(3.6, 4.3, ts), rm ? 1 : smooth(4.6, 5.3, ts));
      // anchors
      if (sh.marks.em) A_.pi0.pos = sh.marks.em;
      if (sh.marks.nuc) A_.nuc.pos = sh.marks.nuc;
      if (sh.marks.neut) A_.neut.pos = sh.marks.neut;
      const show = new Set(anchorsFor(s));
      const late = s === 'problem' ? (rm ? 1 : smooth(bd + bl * 0.6, bd + bl, tr)) : 1;
      (Object.keys(A_) as AK[]).forEach((k) => {
        let a = show.has(k) ? 0.95 : 0;
        if (s === 'problem' && (k === 'pi0' || k === 'nuc' || k === 'neut')) {
          a *= late;
          if ((k === 'pi0' && !sh.marks.em) || (k === 'nuc' && !sh.marks.nuc) || (k === 'neut' && !sh.marks.neut) || ev.kind === 'e') a = 0;
        }
        if (s === 'goal' && k === 'pion') a *= go > 0.05 ? 1 : 0;
        A_[k].alpha = a;
      });
      // camera: view offset leaves room for the inset; near / far follow the zoom
      const r = insetRect(s);
      const W = st.size.w;
      const H = st.size.h;
      const ox = r && !narrow() ? (r.w / W) * 0.42 : 0;
      const oy = r && narrow() ? (r.h / H) * 0.42 : 0;
      off.x = rm ? ox : ease(off.x, ox, dt, 0.4);
      off.y = rm ? oy : ease(off.y, oy, dt, 0.4);
      if (Math.abs(off.x - ox) + Math.abs(off.y - oy) > 1e-3) fading = true;
      const rad = st.orbit.pose.radius;
      camera.near = clamp(rad * 0.01, 0.02, 3);
      camera.far = rad * 4 + 700;
      if (off.x > 1e-4 || off.y > 1e-4) camera.setViewOffset(W, H, off.x * W, off.y * H, W, H);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      // text
      const key = `${s}|${ev.f.toFixed(3)}|${ev.kind}|${W}`;
      if (key !== lastKey) {
        lastKey = key;
        setText();
      }
      layout();
      // inset
      const g = ins.begin(W, H);
      if (r) {
        if (s === 'problem') drawSplit(g, ins, ctx, r, ev.kind === 'e' ? 1 : ev.f, rm ? 1 : smooth(bd + bl * 0.5, bd + bl, tr), L);
        if (s === 'signals') drawBars(g, ins, ctx, r, ev, rm ? 1 : clamp((tr - bd) / bl), L);
        if (s === 'readout') drawScatter(g, ins, ctx, r, pts, rm ? 1e9 : tf, newest, L);
        if (s === 'correct') drawHist(g, ins, ctx, r, energy, hist, rm ? 1e9 : tf, L);
      }
      const pending = (s === 'readout' && pts.some((q) => q.born > tf)) || (s === 'correct' && hist.some((q) => q.born > tf));
      const animating = !rm && (ts < 6.5 || tr < replayEnd() + 0.5);
      return fading || pending || animating;
    };

    // ---------------- states ----------------
    const apply = (s: St, immediate: boolean) => {
      state = s;
      const rm = immediate || ctx.reducedMotion;
      ts = rm ? 1e3 : 0;
      tf = 0;
      kind = 'pi';
      energy = E_BEAM;
      kindCtl.set('pi');
      eCtl.set(E_BEAM);
      setEvent('pi', E_BEAM, s === 'problem' ? 11 : 23);
      tr = rm ? 1e3 : 0;
      if (s === 'readout') {
        initPoints();
        if (rm) tf = 1e3;
      }
      if (s === 'correct') {
        initHist(31 + E_BEAM, rm ? -1 : 0.3, rm ? -1 : 2.8);
        if (rm) tf = 1e3;
      }
      ui.only(s === 'problem' ? [newCtl] : s === 'signals' ? [kindCtl, newCtl] : s === 'readout' ? [kindCtl, newCtl, moreCtl] : s === 'correct' ? [eCtl, newCtl, moreCtl] : []);
      if (immediate) for (let i = 0; i < 6; i++) lv[i] = LV[s][i];
      if (immediate && s === 'fibres') paintFibres(1, 1);
      lastKey = '';
      st.orbit.goTo(POSES[s], immediate);
      frame(0);
      st.render();
      st.wake();
    };
    setEvent('pi', E_BEAM, 23);
    apply('goal', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        lastKey = '';
        frame(0);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ins.dispose();
        ringTex.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
