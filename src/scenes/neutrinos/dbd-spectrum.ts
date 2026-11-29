/**
 * nu.dbd-spectrum — P9 walkthrough of neutrinoless double-beta decay in germanium-76 (LEGEND-200) as a 3D figure.
 * Geometry (metres): LEGEND-200 reuses the GERDA cryostat at Gran Sasso: 64 m3 of liquid argon (NU.LEGEND_LAR_M3) in a steel cryostat
 * (about 4.2 m x 8.9 m) inside a water tank (about 10 m x 8.3 m); the sizes of these two are approximate and drawn as outlines. In the argon,
 * 200 kg of enriched germanium (NU.LEGEND200_MASS_KG) in about 100 inverted-coaxial detectors of about 2 kg: drawn here as 98 detectors,
 * 14 strings x 7, on a schematic layout (1 + 6 + 7 strings on two rings, 10 cm vertical pitch), each a plain cylinder of 85 mm x 70 mm
 * (5.32 g/cm3 -> 2.1 kg) with its point contact (bore and groove omitted). A cylindrical curtain of wavelength-shifting fibres (radius 0.42 m,
 * drawn as lines) reads the argon scintillation light.
 * Event drawing: the two electrons of a decay stop within ~1.5 mm; the tracks are drawn 10 times enlarged (~1.5 cm). The antineutrinos of a
 * 2 nu decay leave as dashed lines. Charge drift is drawn time-compressed (real: microseconds).
 * Spectrum (as before): summed electron energy in units of Q = 2.039 MeV (NU.DBD_Q_GE76_MEV, T0 = Q / m_e = 3.99):
 *   2 nu beta beta : Primakoff-Rosen  f(T) ~ T (T0 - T)^5 (1 + 2T + 4T^2/3 + T^3/3 + T^4/30)  (T in m_e), normalised to area 1.
 *   0 nu beta beta : a Gaussian line at Q of area 1.2 % of the continuum (illustrative; real rates differ by many orders of magnitude).
 *   measured       : (2nu + 0nu) convolved with a Gaussian of width sigma, plus a flat background (0.06 per unit x).
 * Argon veto (schematic): a background gamma that also deposits energy in the argon makes light seen by the fibres; with the veto on, such
 * events (80 % of them) are rejected, so the flat background drops by a factor 5.
 * Events drawn by the reader (Decay, Background, 50 decays) are sampled from the same model and smeared by the resolution sigma of the
 * moment. Simplifications: the single-electron split for 2nu is uniform, no bremsstrahlung escape, no pulse-shape discrimination.
 * Controls: mode 2nu / 0nu, Decay, 50 decays, Background, resolution slider, argon veto.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp, smooth, lerp, approach } from '../shared/canvas2d';
import { plot, type Rect } from '../shared/plot';
import { NU } from '../../data/neutrinos';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { dot, line, txt } from './_n2-common';
import { createOverlay, viewRegion, type Region } from './_n7b-common';

const STATES = ['decay', 'source-detector', 'sum-energy', 'spectrum', 'resolution'] as const;
type St = (typeof STATES)[number];
const Q = NU.DBD_Q_GE76_MEV.value as number;
const T0 = Q / 0.511;

const fPR = (x: number) => {
  const T = x * T0;
  if (T <= 0 || T >= T0) return 0;
  return T * Math.pow(T0 - T, 5) * (1 + 2 * T + (4 * T * T) / 3 + (T * T * T) / 3 + Math.pow(T, 4) / 30);
};
const NX = 400;
const XMAX = 1.15;
const fRaw = Array.from({ length: NX + 1 }, (_, i) => fPR((i / NX) * XMAX));
const AREA = fRaw.reduce((s, v) => s + v, 0) * (XMAX / NX);
const f2 = (x: number) => fPR(x) / AREA; // density per unit x, area 1
const F2MAX = Math.max(...fRaw) / AREA;
const PEAK_AREA = 0.012;
const BKG = 0.06;
const VETO_F = 5; // the argon veto cuts the flat background by this factor (schematic)
const VETO_EFF = 0.8; // fraction of background gammas that also light the argon

// ---- geometry (m) ----
const D_DIA = 0.085;
const D_H = 0.07;
const PITCH_Y = 0.1;
const NDET_S = 7;
const STR: [number, number][] = (() => {
  const out: [number, number][] = [[0, 0]];
  for (let k = 0; k < 6; k++) out.push([0.15 * Math.cos((k * Math.PI) / 3), 0.15 * Math.sin((k * Math.PI) / 3)]);
  for (let k = 0; k < 7; k++) out.push([0.3 * Math.cos(0.25 + (k * 2 * Math.PI) / 7), 0.3 * Math.sin(0.25 + (k * 2 * Math.PI) / 7)]);
  return out;
})();
const NDET = STR.length * NDET_S; // 98
const detPos = (i: number): V3 => {
  const s = Math.floor(i / NDET_S);
  const j = i % NDET_S;
  return [STR[s][0], (j - 3) * PITCH_Y, STR[s][1]];
};
const DET_A = 3; // string 0, middle detector: (0, 0, 0)
const DET_B = 1 * NDET_S + 3; // string 1, middle: (0.15, 0, 0)
const FIB_R = 0.42;
const FIB_H = 0.9;
const ENL = 10; // track enlargement

type Kind = 'bb2' | 'bb0' | 'gam';
interface DEv {
  kind: Kind;
  det: number;
  t0: number; // ts when it started
  split: number;
  x: number; // true sum / Q
  vtx: V3; // inside the detector (local)
  seed: number;
  lar: boolean; // light in the argon (background gammas)
}
interface Tally {
  xm: number;
  kind: Kind;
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
    const f2d = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const rnd = mulberry32(76);
    const evRnd = mulberry32(2039);
    const sampleSum = (r: () => number) => {
      for (;;) {
        const x = r();
        if (r() * F2MAX < f2(x)) return x;
      }
    };
    const ordSums = Array.from({ length: 4 }, () => sampleSum(rnd));
    const ordSplits = [0.35, 0.6, 0.45, 0.7];
    interface Row {
      sum: number; // MeV
      split: number;
      born: number; // ts when added (negative: from the start)
    }
    let ordRows: Row[] = ordSums.map((x, i) => ({ sum: x * Q, split: ordSplits[i], born: -9 }));
    let nlRows: Row[] = [0.3, 0.55, 0.8].map((sp) => ({ sum: Q, split: sp, born: -9 }));

    // ---------- scene ----------
    let state: St = 'decay';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let mode: '2nu' | '0nu' = '2nu';
    let veto: 'off' | 'on' = 'off';
    let sigAuto = true;
    let sigV = 0.003;
    let stage = 0; // decay: 0 overview, 1 array, 2 detector
    const reg: Region = { cx: 0, cy: 0, k: 1 };
    let regInit = false;
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, {
      pose: { az: 0.6, polar: 1.3, radius: 13, target: [0, 0, 0] },
      autoRotate: 0.04,
      tick: (dt) => tickFn(dt),
    });
    const { scene, c } = st;
    const nrw = () => st.size.w < 520;
    const split = () => st.size.w >= 720;
    const ov = createOverlay(ctx);
    const og = ov.g;
    const mix = (k: number) => c.mix(k);
    const lineMat = (col: THREE.Color, op = 1) => new THREE.LineBasicMaterial({ color: col, transparent: op < 1, opacity: op });
    const fillMat = (col: THREE.Color, op: number) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
    const m4 = new THREE.Matrix4();

    // ===== overview: water tank, cryostat =====
    const over = new THREE.Group();
    scene.add(over);
    const cyl = (r: number, h: number, mat: THREE.LineBasicMaterial, nSeg = 48, nV = 12) => {
      const g = new THREE.Group();
      for (const sy of [-1, 1]) g.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: nSeg }, (_, i) => new THREE.Vector3(Math.cos((i / nSeg) * Math.PI * 2) * r, (sy * h) / 2, Math.sin((i / nSeg) * Math.PI * 2) * r))), mat));
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < nV; i++) {
        const a = (i / nV) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, -h / 2, Math.sin(a) * r), new THREE.Vector3(Math.cos(a) * r, h / 2, Math.sin(a) * r));
      }
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), mat));
      return g;
    };
    const tankMat = lineMat(mix(0.4), 0.7);
    const cryoMat = lineMat(c.accent2, 0.8);
    const tank = cyl(5, 8.3, tankMat);
    const cryo = cyl(2.1, 8.9, cryoMat);
    over.add(tank, cryo);
    const larBody = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 8.9, 40, 1, true), fillMat(c.accent2, dark ? 0.05 : 0.07));
    over.add(larBody);

    // ===== array =====
    const arr = new THREE.Group();
    scene.add(arr);
    const detGeo = new THREE.CylinderGeometry(D_DIA / 2, D_DIA / 2, D_H, 24);
    const detMat = new THREE.MeshBasicMaterial({ color: mix(0.55), transparent: true, opacity: dark ? 0.22 : 0.2, depthWrite: false });
    const detMesh = new THREE.InstancedMesh(detGeo, detMat, NDET);
    detMesh.frustumCulled = false;
    detMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const detCol = new THREE.Color();
    const setDet = (i: number, col: THREE.Color, scale = 1) => {
      const p = detPos(i);
      m4.makeScale(scale, scale, scale);
      m4.setPosition(p[0], p[1], p[2]);
      detMesh.setMatrixAt(i, m4);
      detMesh.setColorAt(i, col);
    };
    for (let i = 0; i < NDET; i++) setDet(i, detCol.copy(mix(0.6)), i === DET_A || i === DET_B ? 0 : 1);
    arr.add(detMesh);
    // edges of all detectors + the string rods
    {
      const pts: number[] = [];
      const NS = 16;
      for (let i = 0; i < NDET; i++) {
        if (i === DET_A || i === DET_B) continue;
        const [px, py, pz] = detPos(i);
        for (const sy of [-1, 1])
          for (let k = 0; k < NS; k++) {
            const a0 = (k / NS) * Math.PI * 2;
            const a1 = ((k + 1) / NS) * Math.PI * 2;
            pts.push(px + Math.cos(a0) * D_DIA / 2, py + (sy * D_H) / 2, pz + Math.sin(a0) * D_DIA / 2, px + Math.cos(a1) * D_DIA / 2, py + (sy * D_H) / 2, pz + Math.sin(a1) * D_DIA / 2);
          }
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2;
          pts.push(px + Math.cos(a) * D_DIA / 2, py - D_H / 2, pz + Math.sin(a) * D_DIA / 2, px + Math.cos(a) * D_DIA / 2, py + D_H / 2, pz + Math.sin(a) * D_DIA / 2);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      arr.add(new THREE.LineSegments(g, lineMat(mix(0.5), 0.55)));
      const rods: number[] = [];
      STR.forEach(([x, z]) => rods.push(x, 3.6 * PITCH_Y + 0.25, z, x, -3.6 * PITCH_Y, z));
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(rods, 3));
      arr.add(new THREE.LineSegments(rg, lineMat(mix(0.45), 0.7)));
    }
    // fibre curtain: vertical fibres on a cylinder, light flashes on them for background events
    const NFIB = 72;
    const fibGeo = new THREE.BufferGeometry();
    {
      const pts: number[] = [];
      for (let i = 0; i < NFIB; i++) {
        const a = (i / NFIB) * Math.PI * 2;
        pts.push(Math.cos(a) * FIB_R, -FIB_H / 2, Math.sin(a) * FIB_R, Math.cos(a) * FIB_R, FIB_H / 2, Math.sin(a) * FIB_R);
      }
      fibGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    }
    const fibMat = new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.22 : 0.3 });
    arr.add(new THREE.LineSegments(fibGeo, fibMat));
    const fibGlow = new THREE.Mesh(new THREE.CylinderGeometry(FIB_R, FIB_R, FIB_H, 48, 1, true), new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending }));
    arr.add(fibGlow);

    // ===== the two detailed detectors (A: the event, B: the neutrinoless partner in the decay state) =====
    const mkDetail = (i: number) => {
      const g = new THREE.Group();
      const p = detPos(i);
      g.position.set(p[0], p[1], p[2]);
      const body = new THREE.Mesh(detGeo, new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.16, depthWrite: false }));
      g.add(body);
      g.add(new THREE.LineSegments(new THREE.EdgesGeometry(detGeo, 20), lineMat(c.accent)));
      const pc = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 10, 8), new THREE.MeshBasicMaterial({ color: c.fg })); // point contact (p+)
      pc.position.set(0, -D_H / 2, 0);
      g.add(pc);
      const groove = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 40 }, (_, k) => new THREE.Vector3(Math.cos((k / 40) * Math.PI * 2) * 0.014, -D_H / 2 - 0.0005, Math.sin((k / 40) * Math.PI * 2) * 0.014))), lineMat(mix(0.7)));
      g.add(groove);
      scene.add(g);
      return { g, body };
    };
    const detA = mkDetail(DET_A);
    const detB = mkDetail(DET_B);

    // ===== event objects (slot A, slot B) =====
    interface Slot {
      g: THREE.Group; // at the detector
      tr: [THREE.Line, THREE.Line];
      nuL: [THREE.Line, THREE.Line];
      vtx: THREE.Mesh;
      flash: THREE.Mesh;
      ev: DEv | null;
    }
    const trkMat = new THREE.LineBasicMaterial({ color: c.accent });
    const nuMat = new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.04, gapSize: 0.03, transparent: true, opacity: 0.8 });
    const flashMat = new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: 0, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending });
    const mkSlot = (): Slot => {
      const g = new THREE.Group();
      const mkL = (m: THREE.Material) => {
        const l = new THREE.Line(new THREE.BufferGeometry(), m);
        l.frustumCulled = false;
        g.add(l);
        return l;
      };
      const tr: [THREE.Line, THREE.Line] = [mkL(trkMat), mkL(trkMat)];
      const nuL: [THREE.Line, THREE.Line] = [mkL(nuMat), mkL(nuMat)];
      const vtx = new THREE.Mesh(new THREE.SphereGeometry(0.0022, 10, 8), new THREE.MeshBasicMaterial({ color: c.fg }));
      const flash = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), flashMat);
      g.add(vtx, flash);
      g.visible = false;
      scene.add(g);
      return { g, tr, nuL, vtx, flash, ev: null };
    };
    const slotA = mkSlot();
    const slotB = mkSlot();
    const slotFlashMat = (s: Slot) => {
      // each slot's flash has its own opacity: clone the shared material per slot
      const m = flashMat.clone();
      s.flash.material = m;
      return m;
    };
    const flashA = slotFlashMat(slotA);
    const flashB = slotFlashMat(slotB);
    // charge carriers in detector A
    const NCAR = 12;
    const carGeo = new THREE.BufferGeometry();
    carGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(2 * NCAR * 3), 3));
    const carH = new THREE.Points(carGeo, new THREE.PointsMaterial({ color: c.accent2, size: 5, sizeAttenuation: false, transparent: true, depthWrite: false }));
    carH.frustumCulled = false;
    detA.g.add(carH);
    // a background gamma: two interaction sites joined by dashed lines
    const gamG = new THREE.Group();
    const gamLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.05, gapSize: 0.035 }));
    gamLine.frustumCulled = false;
    const gamDots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: c.accent2, size: 7, sizeAttenuation: false }));
    gamDots.frustumCulled = false;
    gamG.add(gamLine, gamDots);
    gamG.visible = false;
    scene.add(gamG);

    // ---------- the events ----------
    const track = (seed: number, len: number): THREE.Vector3[] => {
      const r = mulberry32(seed);
      let a = r() * 6.28;
      let b = Math.acos(2 * r() - 1);
      const pts = [new THREE.Vector3()];
      const n = 12;
      for (let i = 0; i < n; i++) {
        a += gaussian(r) * 0.45;
        b += gaussian(r) * 0.35;
        const p = pts[pts.length - 1];
        pts.push(new THREE.Vector3(p.x + (len / n) * Math.sin(b) * Math.cos(a), p.y + (len / n) * Math.cos(b), p.z + (len / n) * Math.sin(b) * Math.sin(a)));
      }
      return pts;
    };
    const sigNow = () => (state === 'resolution' ? sigV : 0.003);
    const mkEvent = (kind: Kind, det: number, t0: number): DEv => {
      const r = evRnd;
      const x = kind === 'bb2' ? sampleSum(r) : kind === 'bb0' ? 1 : 0.15 + r() * 0.95;
      return {
        kind,
        det,
        t0,
        split: 0.15 + 0.7 * r(),
        x,
        vtx: [(r() - 0.5) * 0.05, (r() - 0.5) * 0.04, (r() - 0.5) * 0.05],
        seed: 1 + Math.floor(r() * 1e6),
        lar: kind === 'gam' && r() < VETO_EFF,
      };
    };
    /** Put an event into a slot: tracks, antineutrino lines. */
    const loadSlot = (s: Slot, e: DEv) => {
      s.ev = e;
      const p = detPos(e.det);
      s.g.position.set(p[0], p[1], p[2]);
      const v = new THREE.Vector3(...e.vtx);
      if (e.kind !== 'gam') {
        const l1 = 0.011 + 0.01 * e.split;
        const l2 = 0.011 + 0.01 * (1 - e.split);
        const t1 = track(e.seed, l1 * ENL / 10 * 1.4).map((q) => q.add(v));
        const t2 = track(e.seed + 7, l2 * ENL / 10 * 1.4).map((q) => q.add(v));
        s.tr[0].geometry.dispose();
        s.tr[1].geometry.dispose();
        s.tr[0].geometry = new THREE.BufferGeometry().setFromPoints(t1);
        s.tr[1].geometry = new THREE.BufferGeometry().setFromPoints(t2);
        s.vtx.position.copy(v);
        const rr = mulberry32(e.seed + 3);
        s.nuL.forEach((l) => {
          l.geometry.dispose();
          const d = new THREE.Vector3(rr() - 0.5, rr() - 0.5, rr() - 0.5).normalize();
          l.geometry = new THREE.BufferGeometry().setFromPoints([v.clone(), v.clone().addScaledVector(d, 0.5)]);
          l.computeLineDistances();
        });
      }
      s.g.visible = true;
    };
    const slotVisible = (s: Slot, tEv: number, nuLines: boolean, fl: THREE.MeshBasicMaterial) => {
      const e = s.ev;
      if (!e) {
        s.g.visible = false;
        return;
      }
      s.g.visible = true;
      const bb = e.kind !== 'gam';
      const grow = clamp((tEv - 0.5) / 1.0);
      const nPts = 13;
      s.tr.forEach((l) => {
        l.visible = bb && tEv > 0.5;
        l.geometry.setDrawRange(0, Math.max(0, Math.round(grow * (nPts - 1)) + 1));
      });
      s.vtx.visible = bb;
      const nuOn = bb && e.kind === 'bb2' && nuLines && tEv > 1.2;
      s.nuL.forEach((l) => {
        l.visible = nuOn;
        l.geometry.setDrawRange(0, 2);
      });
      nuMat.opacity = 0.8;
      // a flash at the vertex when the energy is deposited (and, for the array views, as a marker)
      const f = tEv > 0.4 && tEv < 1.9 ? 1 - (tEv - 0.4) / 1.5 : 0;
      s.flash.visible = bb && f > 0.01;
      s.flash.scale.setScalar(0.006 + 0.016 * (1 - f));
      s.flash.position.set(...e.vtx);
      fl.opacity = (dark ? 0.9 : 0.85) * f;
    };

    // ---------- labels ----------
    const hud = st.hud;
    const A = (text: string, pos: V3, o: Parameters<typeof hud.anchor>[2] = {}) => hud.anchor(text, pos, o);
    const aTank = A(L('tank'), [5, 3.6, 0], { dx: 8 });
    const aCryo = A(`${L('cryostat')} ${f0(NU.LEGEND_LAR_M3.value as number)} m³`, [2.1, 2.6, 0], { dx: 8, color: th.accent2 });
    const aArr = A(`${L('arrayLbl')}`, [0.3, 0.55, 0.3], { dx: 10, dy: -8 });
    const aFib = A(L('fibres'), [FIB_R, 0.42, 0], { dx: 8 });
    const aDet = A(L('detLbl'), [0.045, 0.035, 0.04], { dx: 8, dy: -10, color: th.accent });
    const aOrd = A(L('ordinary'), [0, 0.07, 0], { align: 'center', dy: -14 });
    const aNl = A(L('neutrinoless'), [0.15, 0.07, 0], { align: 'center', dy: -14, color: th.accent });
    const aOrdF = A('⁷⁶Ge → ⁷⁶Se + 2e⁻ + 2ν̄', [0, -0.045, 0], { align: 'center', dy: 14, mono: true });
    const aNlF = A('⁷⁶Ge → ⁷⁶Se + 2e⁻', [0.15, -0.045, 0], { align: 'center', dy: 14, mono: true, color: th.accent });
    const aNuEsc = A('ν̄', [0.32, 0.05, 0.05], { mono: true });
    const aMm = A(L('mm'), [0, 0.03, 0], { align: 'center', dy: -12 });
    const aContact = A(L('contact'), [0, -D_H / 2, 0], { align: 'center', dy: 16 });
    const aHoles = A(L('holes'), [0.0, -0.025, 0.0], { dx: 10, color: th.accent2 });
    const aElec = A(L('elec'), [D_DIA / 2, 0.02, 0], { dx: 10 });
    const aCharge = A(L('charge'), [0, D_H / 2, 0], { align: 'center', dy: -14 });
    const aE1 = A('e₁', [0, 0, 0], { mono: true, color: th.accent, dx: 6, dy: -6 });
    const aE2 = A('e₂', [0, 0, 0], { mono: true, color: th.accent, dx: -6, dy: 8, align: 'right' });
    const aVeto = A('', [0, 0, 0], { dx: 12, dy: -8, color: th.accent });
    const hNote = hud.fixed('left:14px;opacity:.8;max-width:calc(100% - 28px);white-space:normal;line-height:1.35');
    hNote.style.bottom = '36px';
    const hClock = hud.fixed('right:14px;top:10px;text-align:right', true);

    // ---------- controls ----------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const tally: Tally[] = [];
    const measure = (e: DEv) => e.x + gaussian(evRnd) * sigNow();
    const addTally = (e: DEv, accepted: boolean) => {
      if (accepted) tally.push({ xm: measure(e), kind: e.kind });
      if (tally.length > 600) tally.shift();
    };
    let vetoMsg = '';
    let evT0 = 0;
    const decayBtn = ui.button(L('ctl.decay'), () => {
      const kind: Kind = mode === '2nu' ? 'bb2' : 'bb0';
      if (state === 'decay') {
        evT0 = ctx.reducedMotion ? -1e3 : ts;
        const a = mkEvent('bb2', DET_A, 0);
        const b = mkEvent('bb0', DET_B, 0);
        loadSlot(slotA, a);
        loadSlot(slotB, b);
        return;
      }
      const near = state === 'source-detector' || state === 'sum-energy';
      const det = near ? DET_A : Math.floor(evRnd() * NDET);
      const e = mkEvent(kind, det === DET_B ? DET_A : det, 0);
      loadSlot(slotA, e);
      evT0 = ctx.reducedMotion ? -1e3 : ts;
      vetoMsg = '';
      if (state === 'sum-energy') {
        const row: Row = { sum: e.x * Q, split: e.split, born: ts };
        if (kind === 'bb2') ordRows = [...ordRows.slice(-3), row];
        else nlRows = [...nlRows.slice(-2), row];
      } else if (state === 'spectrum' || state === 'resolution') addTally(e, true);
    });
    const run50Btn = ui.button(L('ctl.run50'), () => {
      const pBkg = (BKG * XMAX) / (1 + PEAK_AREA + BKG * XMAX);
      for (let i = 0; i < 50; i++) {
        const u = evRnd();
        if (u < pBkg) {
          const e = mkEvent('gam', 0, 0);
          if (veto === 'off' || !e.lar) addTally(e, true);
        } else addTally(mkEvent(u < pBkg + PEAK_AREA / (1 + PEAK_AREA) ? 'bb0' : 'bb2', 0, 0), true);
      }
    });
    const bkgBtn = ui.button(L('ctl.bkg'), () => {
      const e = mkEvent('gam', Math.floor(evRnd() * NDET), 0);
      loadSlot(slotA, e);
      evT0 = ctx.reducedMotion ? -1e3 : ts;
      const accepted = veto === 'off' || !e.lar;
      vetoMsg = e.lar ? (veto === 'on' ? L('vetoed') : L('lightSeen')) : L('noLight');
      if (accepted) addTally(e, true);
    });
    const modeCtl = ui.choice(L('ctl.mode'), [{ value: '2nu' as const, label: '2νββ' }, { value: '0nu' as const, label: '0νββ' }], '2nu', (v) => {
      mode = v;
    });
    const vetoCtl = ui.choice(L('ctl.veto'), [{ value: 'off' as const, label: L('ctl.off') }, { value: 'on' as const, label: L('ctl.on') }], 'off', (v) => {
      veto = v;
    });
    const sigOf = (u: number) => Math.exp(lerp(Math.log(0.002), Math.log(0.1), u / 100));
    const sigCtl = ui.slider(L('ctl.sigma'), { min: 0, max: 100, step: 1, value: 0, format: (v) => `${f1(sigOf(v) * 100)} %` }, (v) => {
      sigAuto = false;
      sigV = sigOf(v);
    });
    const ctlFor = (s: St) => {
      switch (s) {
        case 'decay':
          return [decayBtn];
        case 'source-detector':
          return [modeCtl, decayBtn];
        case 'sum-energy':
          return [modeCtl, decayBtn];
        case 'spectrum':
          return [modeCtl, decayBtn, run50Btn];
        case 'resolution':
          return [sigCtl, vetoCtl, decayBtn, bkgBtn, run50Btn];
      }
    };

    // ---------- layout ----------
    const regionFor = (s: St): Region => {
      const W = st.size.w;
      const H = st.size.h;
      if (s === 'decay' || s === 'source-detector') return { cx: W / 2, cy: H / 2, k: 1 };
      return split() ? { cx: W * 0.2, cy: H / 2, k: 1 } : { cx: W / 2, cy: H * 0.15, k: 1 };
    };
    const POSE_NEAR: OrbitPose = { az: 0.55, polar: 1.3, radius: 0.5, target: [0.075, 0, 0] };
    const poseFor = (s: St): OrbitPose => {
      const n = nrw();
      switch (s) {
        case 'decay':
          return { ...POSE_NEAR, radius: n ? 0.7 : 0.5 };
        case 'source-detector':
          return { az: 0.6, polar: 1.25, radius: n ? 0.3 : 0.22, target: [0, 0, 0] };
        case 'sum-energy':
          return { az: 0.6, polar: 1.25, radius: split() ? 0.34 : n ? 0.42 : 0.4, target: [0, 0, 0] };
        case 'spectrum':
        case 'resolution':
          return { az: 0.5, polar: 1.2, radius: split() ? 2.5 : n ? 3.6 : 3.1, target: [0, 0.02, 0] };
      }
    };
    const sizeKey = () => (nrw() ? 'n' : split() ? 'w' : 'm');
    let lastSizeKey = '';

    // ---------- per-frame ----------
    const detHighlight = new THREE.Color();
    const update3D = () => {
      const s = state;
      const choreo = s === 'decay' && !ctx.reducedMotion && ts < 1e3;
      over.visible = s === 'decay' && stage < 2;
      const arrayView = s === 'spectrum' || s === 'resolution';
      detA.g.visible = !arrayView;
      detB.g.visible = s === 'decay';
      // an array detector lights up where the reader's event is
      detMesh.visible = true;
      const tEv = ts - evT0;
      const e = slotA.ev;
      for (let i = 0; i < NDET; i++) setDet(i, detCol.copy(mix(0.6)), i === DET_A || i === DET_B ? 0 : 1);
      if (arrayView && e) {
        const f = e.kind === 'gam' ? 0.85 : clamp(1 - (tEv - 0.3) / 3, 0.25, 1);
        setDet(e.det, detHighlight.copy(mix(0.6)).lerp(e.kind === 'gam' ? c.fg : c.accent, f), 1);
      }
      detMesh.instanceMatrix.needsUpdate = true;
      if (detMesh.instanceColor) detMesh.instanceColor.needsUpdate = true;
      detA.body.material.opacity = 0.16 + (s === 'source-detector' ? 0.06 : 0);
      // events
      const tA = tEv;
      if (s === 'decay') {
        if (!slotA.ev || slotA.ev.kind !== 'bb2' || slotA.ev.det !== DET_A) {
          loadSlot(slotA, mkEvent('bb2', DET_A, 0));
          loadSlot(slotB, mkEvent('bb0', DET_B, 0));
        }
        const dt = choreo ? ts - 2.6 : ts >= 1e3 ? 1e3 : tEv;
        slotVisible(slotA, dt, true, flashA);
        slotVisible(slotB, dt, false, flashB);
      } else {
        slotB.g.visible = false;
        if (slotA.ev && slotA.ev.kind === 'gam') slotA.g.visible = false;
        else slotVisible(slotA, tA > 1e2 ? 1e3 : tA, !arrayView, flashA);
      }
      // gamma (background): two interaction sites, one in a detector and one in the argon
      const gam = slotA.ev && slotA.ev.kind === 'gam' && arrayView ? slotA.ev : null;
      gamG.visible = !!gam;
      let lightK = 0;
      if (gam) {
        const p = detPos(gam.det);
        const dir = new THREE.Vector3(p[0], 0, p[2]).normalize();
        if (dir.lengthSq() < 0.5) dir.set(1, 0, 0);
        const out = new THREE.Vector3(p[0], p[1], p[2]).addScaledVector(dir, 0.75).add(new THREE.Vector3(0, 0.12, 0));
        const site1 = new THREE.Vector3(p[0], p[1], p[2]);
        const site2 = site1.clone().add(new THREE.Vector3(-dir.z * 0.12 + dir.x * 0.08, 0.1, dir.x * 0.12 + dir.z * 0.08));
        const exit = site2.clone().addScaledVector(dir.clone().multiplyScalar(-1), 0.3);
        const grow = clamp(tEv / 0.8);
        gamLine.geometry.dispose();
        gamLine.geometry = new THREE.BufferGeometry().setFromPoints([out, out.clone().lerp(site1, grow), ...(grow >= 1 ? [site2, site2.clone().lerp(exit, clamp((tEv - 0.8) / 0.6))] : [])]);
        gamLine.computeLineDistances();
        const dts: THREE.Vector3[] = [];
        if (grow > 0.95) dts.push(site1);
        if (tEv > 0.8) dts.push(site2);
        gamDots.geometry.dispose();
        gamDots.geometry = new THREE.BufferGeometry().setFromPoints(dts);
        lightK = gam.lar && tEv > 0.8 ? clamp(1 - (tEv - 0.8) / 2.2) : 0;
        aVeto.pos = [site2.x, site2.y, site2.z];
      }
      (fibGlow.material as THREE.MeshBasicMaterial).opacity = (dark ? 0.55 : 0.4) * lightK;
      fibMat.opacity = (dark ? 0.22 : 0.3) + 0.6 * lightK;
      // charge carriers (source-detector, sum-energy): holes to the point contact, electrons to the outer surface
      const showCar = (s === 'source-detector' || s === 'sum-energy') && !!slotA.ev && slotA.ev.kind !== 'gam' && slotA.ev.det === DET_A;
      carH.visible = showCar;
      if (showCar && slotA.ev) {
        const v = slotA.ev.vtx;
        const f = clamp((tEv - 1.6) / 1.5);
        const pa = carGeo.getAttribute('position') as THREE.BufferAttribute;
        const rr = mulberry32(slotA.ev.seed);
        for (let k = 0; k < NCAR; k++) {
          const jx = (rr() - 0.5) * 0.012;
          const jy = (rr() - 0.5) * 0.012;
          const jz = (rr() - 0.5) * 0.012;
          const g = clamp(f * 1.3 - k * 0.02);
          // holes toward (0, -h/2, 0)
          pa.setXYZ(k, v[0] + jx + (0 - v[0]) * g, v[1] + jy + (-D_H / 2 + 0.002 - v[1]) * g, v[2] + jz + (0 - v[2]) * g);
          // electrons toward the outer surface (radially outward)
          const ang = Math.atan2(v[2], v[0] + 1e-6);
          const tx = Math.cos(ang) * (D_DIA / 2 - 0.001);
          const tz = Math.sin(ang) * (D_DIA / 2 - 0.001);
          pa.setXYZ(NCAR + k, v[0] + jx + (tx - v[0]) * g * 0.9, v[1] + jy + 0.01 * g, v[2] + jz + (tz - v[2]) * g * 0.9);
          if (tEv < 1.6) {
            pa.setXYZ(k, 0, -9, 0);
            pa.setXYZ(NCAR + k, 0, -9, 0);
          }
        }
        pa.needsUpdate = true;
      }
      // labels
      const showE = (s === 'source-detector' || s === 'sum-energy') && slotA.ev && slotA.ev.kind !== 'gam';
      if (showE && slotA.ev) {
        const v = slotA.ev.vtx;
        aE1.pos = [v[0] + 0.01, v[1] + 0.01, v[2]];
        aE2.pos = [v[0] - 0.01, v[1] - 0.01, v[2]];
        const e1 = slotA.ev.x * Q * slotA.ev.split;
        const e2 = slotA.ev.x * Q * (1 - slotA.ev.split);
        aE1.el.textContent = `e₁ ${f2d(e1)} MeV`;
        aE2.el.textContent = `e₂ ${f2d(e2)} MeV`;
      }
      const sd = s === 'source-detector';
      aTank.alpha = s === 'decay' && stage === 0 ? 0.9 : 0;
      aCryo.alpha = s === 'decay' && stage === 0 ? 0.95 : 0;
      aArr.alpha = s === 'decay' && stage === 1 ? 0.95 : 0;
      aFib.alpha = s === 'decay' && stage === 1 ? 0.9 : 0;
      aDet.alpha = s === 'decay' && stage >= 1 && stage < 2 ? 0.95 : 0;
      aOrd.alpha = aNl.alpha = aOrdF.alpha = aNlF.alpha = s === 'decay' && stage === 2 ? 0.95 : 0;
      aNuEsc.alpha = 0;
      aMm.alpha = sd ? 0.95 : 0;
      aContact.alpha = aHoles.alpha = aCharge.alpha = sd ? 0.9 : 0;
      aElec.alpha = sd && !nrw() ? 0.9 : 0;
      aE1.alpha = aE2.alpha = showE && tEv > 1 ? 0.95 : 0;
      aVeto.el.textContent = vetoMsg;
      aVeto.alpha = gam && tEv > 0.8 ? 0.95 : 0;
      hClock.textContent = '';
    };

    // ---------- overlay: insets ----------
    const text = (s: string, x: number, y: number, o: { align?: CanvasTextAlign; color?: string; alpha?: number; mono?: boolean } = {}) => txt(og, s, x, y, { color: o.color ?? th.fg, align: o.align, alpha: o.alpha, mono: o.mono });
    const insetRect = (): Rect => {
      const W = st.size.w;
      const H = st.size.h;
      return split() ? { x: W * 0.4, y: 0, w: W * 0.6, h: H } : { x: 0, y: H * 0.3, w: W, h: H * 0.7 };
    };
    const drawRows = (a: number) => {
      const I = insetRect();
      const nar = nrw();
      const x0 = I.x + (nar ? 14 : 130);
      const x1 = I.x + I.w - 30;
      const X = (e: number) => x0 + ((x1 - x0) * e) / Q;
      const rows: { label: string; r: Row; nl: boolean }[] = [];
      ordRows.forEach((r, i) => rows.push({ label: i === 0 ? L('rowOrd') : '', r, nl: false }));
      nlRows.forEach((r, i) => rows.push({ label: i === 0 ? L('rowNl') : '', r, nl: true }));
      const top = I.y + (nar ? 56 : 52);
      const rh = Math.min(34, (I.y + I.h - top - (nar ? 104 : 90)) / 7);
      const fin = ts >= 1e3;
      rows.forEach((row, i) => {
        const y = top + i * rh + (row.nl ? 18 : 0);
        const k = fin || row.r.born < -1 ? (fin ? 1 : smooth(0, 3, ts)) : smooth(0, 1.2, ts - row.r.born);
        if (row.label) text(row.label, nar ? I.x + 14 : I.x + 16, nar ? y - 14 : y + 4, { color: row.nl ? th.accent : th.fg, alpha: a });
        const e1 = row.r.sum * row.r.split * k;
        const e2 = row.r.sum * (1 - row.r.split) * k;
        og.save();
        og.globalAlpha = 0.9 * a;
        og.fillStyle = th.accent;
        og.fillRect(X(0), y, X(e1) - X(0), 8);
        og.fillStyle = th.accent2;
        og.fillRect(X(e1), y, X(e1 + e2) - X(e1), 8);
        og.restore();
        if (!row.nl) {
          og.save();
          og.globalAlpha = 0.6 * a;
          og.strokeStyle = th.fg;
          og.setLineDash([3, 3]);
          og.strokeRect(X(row.r.sum * k), y, X(Q) - X(row.r.sum * k), 8);
          og.restore();
        }
        line(og, X(row.r.sum), y - 3, X(row.r.sum), y + 11, th.fg, 1, 0.7 * a * k);
      });
      const ya = top + 7 * rh + 40;
      line(og, X(0), ya, X(Q), ya, th.fg, 1, 0.5 * a);
      [0, 0.5, 1, 1.5, 2].forEach((e) => {
        line(og, X(e), ya, X(e), ya + 4, th.fg, 1, 0.5 * a);
        text(ctx.formatNumber(e), X(e), ya + 16, { mono: true, align: 'center', alpha: 0.65 * a });
      });
      line(og, X(Q), top - 14, X(Q), ya, th.accent, 1, 0.7 * a, [3, 3]);
      text(`Q = ${ctx.formatNumber(Q, { minimumFractionDigits: 3 })} MeV`, X(Q), top - 24, { mono: true, color: th.accent, align: 'right', alpha: a });
      text(L('energyAxis'), X(Q), ya + 32, { align: 'right', alpha: 0.85 * a });
      const ly = I.y + I.h - (nar ? 12 : 22);
      og.save();
      og.globalAlpha = a;
      og.fillStyle = th.accent;
      og.fillRect(x0, ly - 4, 10, 8);
      og.fillStyle = th.accent2;
      og.fillRect(x0 + (nar ? 70 : 90), ly - 4, 10, 8);
      og.restore();
      text(L('e1'), x0 + 14, ly, { alpha: 0.9 * a });
      text(L('e2'), x0 + (nar ? 70 : 90) + 14, ly, { alpha: 0.9 * a });
      if (I.w >= 720) text(L('nuShare'), x0 + 190, ly, { alpha: 0.75 * a });
    };
    const specRect = (): Rect => {
      const W = st.size.w;
      const H = st.size.h;
      return split() ? { x: W * 0.4 + 48, y: 44, w: W * 0.6 - 74, h: H - 130 } : { x: 48, y: H * 0.3 + 40, w: W - 72, h: H * 0.7 - 118 };
    };
    const drawSpec = (a: number, sigma: number) => {
      const R = specRect();
      const nar = nrw();
      const vetoOn = state === 'resolution' && veto === 'on';
      const bkg = BKG / (vetoOn ? VETO_F : 1);
      const p = plot(og, ctx, R, { min: 0, max: XMAX, label: L('sumAxis'), ticks: [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: v === 1 ? 'Q' : ctx.formatNumber(v) })) }, { min: 0, max: 2.6, label: L('countsAxis'), ticks: [] });
      og.save();
      og.globalAlpha = a;
      p.axes();
      const gauss = (x: number, mu: number, sg: number) => Math.exp(-0.5 * ((x - mu) / sg) ** 2) / (sg * Math.sqrt(2 * Math.PI));
      const n = 40;
      const ks = Array.from({ length: 2 * n + 1 }, (_, i) => Math.exp(-0.5 * (((i - n) / n) * 3.5) ** 2));
      const ksum = ks.reduce((u, v) => u + v, 0);
      const conv = (x: number) => {
        if (sigma < 0.004) return f2(x);
        let sacc = 0;
        for (let i = -n; i <= n; i++) sacc += (ks[i + n] / ksum) * f2(x - (i / n) * 3.5 * sigma);
        return sacc;
      };
      const peak = (x: number) => PEAK_AREA * gauss(x, 1, Math.max(sigma, 0.0015));
      const pts: [number, number][] = [];
      const tot: [number, number][] = [];
      for (let i = 0; i <= 300; i++) {
        const x = (i / 300) * XMAX;
        const cc = conv(x) + bkg;
        pts.push([x, cc]);
        tot.push([x, cc + peak(x)]);
      }
      const clipY = (v: number) => Math.min(2.55, v);
      og.fillStyle = th.fg;
      og.globalAlpha = 0.12 * a;
      og.beginPath();
      og.moveTo(p.X(0), p.Y(0));
      pts.forEach(([x, y]) => og.lineTo(p.X(x), p.Y(clipY(y))));
      og.lineTo(p.X(XMAX), p.Y(0));
      og.closePath();
      og.fill();
      og.globalAlpha = a;
      p.path(pts.map(([x, y]) => [x, clipY(y)] as [number, number]), { color: th.fg, width: 1.4 });
      og.save();
      og.globalAlpha = 0.45 * a;
      og.fillStyle = th.accent;
      og.beginPath();
      og.moveTo(p.X(0.6), p.Y(0));
      tot.forEach(([x, y]) => {
        if (x >= 0.6) og.lineTo(p.X(x), p.Y(clipY(y)));
      });
      pts
        .slice()
        .reverse()
        .forEach(([x, y]) => {
          if (x >= 0.6) og.lineTo(p.X(x), p.Y(clipY(y)));
        });
      og.closePath();
      og.fill();
      og.restore();
      p.path(tot.filter(([x]) => x >= 0.7).map(([x, y]) => [x, clipY(y)] as [number, number]), { color: th.accent, width: 1.6 });
      p.hline(bkg, { color: th.fg, dash: [2, 3], alpha: 0.5 });
      p.vline(1, { color: th.accent, dash: [3, 4], alpha: 0.5 });
      // the reader's decays: a tally in 0.025 bins just above the axis (own scale), accepted events only
      if (tally.length) {
        const bw = 0.025;
        const bins = new Map<string, number>();
        const cell = nar ? 3.4 : 4.2;
        tally.forEach((t) => {
          if (t.xm < 0 || t.xm > XMAX) return;
          const bi = Math.floor(t.xm / bw);
          const key = `${bi}|${t.kind === 'gam' ? 1 : 0}`;
          const k = bins.get(key) ?? 0;
          bins.set(key, k + 1);
          const col = t.kind === 'gam' ? th.fg : th.accent2;
          const x = p.X((bi + 0.5) * bw);
          const y = R.y + R.h - 3 - k * cell * 1.15;
          if (y > R.y + 4) dot(og, x, y, cell * 0.55, col, t.kind === 'gam' ? 0.55 : 0.9);
        });
      }
      og.restore();
      return p;
    };
    const drawSpecLabels = (a: number, p: ReturnType<typeof plot>, resolution: boolean, sig: number, u: number) => {
      const nar = nrw();
      og.save();
      og.globalAlpha = a;
      if (!resolution) {
        p.text(nar ? 0.92 : 0.58, nar ? 1.3 : 1.95, nar ? L('twoNuS') : L('twoNu'), { align: nar ? 'right' : 'left' });
        p.text(0.98, 2.35, L('zeroNu'), { align: 'right', color: th.accent });
        if (!nar) p.text(0.98, 2.15, L('notScale'), { align: 'right', alpha: 0.7 });
        p.text(0.04, BKG + 0.14, L('bkg'), { align: 'left', alpha: 0.7 });
      } else {
        const vetoOn = veto === 'on';
        p.text(0.04, 2.4, `$\\sigma$ =${f1(sig * 100)} %`, { align: 'left', mono: true });
        p.text(0.04, 2.2, `${L('sigmaNote')} ${f2d(sig * Q)} MeV`, { align: 'left', alpha: 0.8 });
        p.text(nar ? 0.92 : 0.58, nar ? 1.3 : 1.85, nar ? L('twoNuS') : L('twoNu'), { align: nar ? 'right' : 'left' });
        const peakH = (PEAK_AREA / (Math.max(sig, 0.0015) * Math.sqrt(2 * Math.PI))) / 1;
        const lost = peakH < (BKG / (vetoOn ? VETO_F : 1)) * 1.1;
        if (lost) p.text(1.0, 0.5, L('lost'), { align: 'right', color: th.accent, alpha: smooth(0.6, 1, u) });
        else if (sig > 0.02) p.text(1.0, 0.5, L('found'), { align: 'right', color: th.accent, alpha: smooth(0.6, 1, u) });
        p.text(0.04, BKG / (vetoOn ? VETO_F : 1) + 0.14, vetoOn ? L('bkgVeto') : L('bkg'), { align: 'left', alpha: 0.7 });
      }
      og.restore();
      const R = specRect();
      if (tally.length) text(L('yourDecays'), R.x + R.w - 4, R.y + R.h - 14, { align: 'right', alpha: 0.8 * a, color: th.accent2 });
    };
    const resU = () => (ts >= 1e3 || !sigAuto ? 1 : smooth(0, 4.5, ts));
    const overlay = () => {
      ov.begin(st.size.w, st.size.h);
      if (lv.sum > 0.01) drawRows(lv.sum);
      if (lv.spec > 0.01) {
        const p = drawSpec(lv.spec, 0.003);
        drawSpecLabels(lv.spec, p, false, 0.003, 1);
      }
      if (lv.res > 0.01) {
        const p = drawSpec(lv.res, sigV);
        drawSpecLabels(lv.res, p, true, sigV, resU());
      }
    };
    const lv = { sum: 0, spec: 0, res: 0 };
    const TG: Record<St, typeof lv> = {
      decay: { sum: 0, spec: 0, res: 0 },
      'source-detector': { sum: 0, spec: 0, res: 0 },
      'sum-energy': { sum: 1, spec: 0, res: 0 },
      spectrum: { sum: 0, spec: 1, res: 0 },
      resolution: { sum: 0, spec: 0, res: 1 },
    };

    // ---------- loop ----------
    const notes = (s: St): string => {
      switch (s) {
        case 'decay':
          return L('noteDecay');
        case 'source-detector':
          return L('noteSrc');
        case 'sum-energy':
          return L('noteSum');
        case 'spectrum':
          return L('noteSpec');
        case 'resolution':
          return L('noteRes');
      }
    };
    tickFn = (dt) => {
      ts = ctx.reducedMotion ? 1e3 : ts + dt;
      let moving = false;
      const tg = TG[state];
      for (const k of Object.keys(tg) as (keyof typeof lv)[]) {
        lv[k] = approach(lv[k], tg[k], dt, 0.3);
        if (Math.abs(lv[k] - tg[k]) > 1e-3) moving = true;
        else lv[k] = tg[k];
      }
      // decay: the camera goes from the water tank to the array to one detector
      if (state === 'decay' && !ctx.reducedMotion && ts < 1e3) {
        if (stage < 1 && ts > 1.1) {
          stage = 1;
          st.orbit.goTo({ az: 0.55, polar: 1.25, radius: nrw() ? 2.2 : 1.7, target: [0, 0, 0] });
        }
        if (stage < 2 && ts > 2.3) {
          stage = 2;
          st.orbit.goTo(poseFor('decay'));
        }
      }
      // resolution: the resolution worsens by itself until the reader takes the slider
      if (state === 'resolution' && sigAuto) {
        const u = smooth(0, 4.5, ts);
        sigV = Math.exp(lerp(Math.log(0.002), Math.log(0.1), u));
        sigCtl.set(Math.round(u * 100));
      }
      const rt = regionFor(state);
      if (!regInit || dt <= 0) {
        Object.assign(reg, rt);
        regInit = true;
      } else {
        reg.cx = approach(reg.cx, rt.cx, dt, 0.35);
        reg.cy = approach(reg.cy, rt.cy, dt, 0.35);
        if (Math.abs(reg.cx - rt.cx) + Math.abs(reg.cy - rt.cy) > 0.5) moving = true;
        else Object.assign(reg, rt);
      }
      viewRegion(st.camera, st.size.w, st.size.h, reg);
      update3D();
      overlay();
      const insetSt = state === 'sum-energy' || state === 'spectrum' || state === 'resolution';
      hNote.style.maxWidth = insetSt && split() ? '36%' : 'calc(100% - 28px)';
      hNote.style.bottom = insetSt && !split() ? '6px' : ctlFor(state).length && st.size.w >= 600 ? '54px' : '36px';
      hNote.style.display = state === 'sum-energy' && !split() ? 'none' : '';
      const busy = state === 'decay' ? ts < 8 : state === 'resolution' ? ts < 5 || !!slotA.ev : ts < 6 + 1e-9;
      return moving || busy || (!!slotA.ev && ts - evT0 < 6);
    };

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      stage = immediate || ctx.reducedMotion ? 2 : 0;
      mode = '2nu';
      modeCtl.set('2nu');
      veto = 'off';
      vetoCtl.set('off');
      sigAuto = true;
      sigV = 0.003;
      sigCtl.set(0);
      tally.length = 0;
      vetoMsg = '';
      evT0 = ts >= 1e3 ? -1e3 : 0;
      slotA.ev = null;
      slotB.ev = null;
      slotA.g.visible = slotB.g.visible = false;
      if (s !== 'decay') {
        // a first event, so that the figure is never empty
        const e = mkEvent(s === 'resolution' || s === 'spectrum' ? 'bb0' : 'bb2', s === 'spectrum' || s === 'resolution' ? Math.floor(evRnd() * NDET) : DET_A, 0);
        loadSlot(slotA, e.det === DET_B ? { ...e, det: DET_A } : e);
        evT0 = ts >= 1e3 ? -1e3 : 0;
        if (s === 'spectrum' || s === 'resolution') for (let i = 0; i < 40; i++) addTally(mkEvent(evRnd() < 0.05 ? 'gam' : 'bb2', 0, 0), true);
      }
      ui.only(ctlFor(s));
      hNote.textContent = notes(s);
      lastSizeKey = sizeKey();
      st.orbit.goTo(s === 'decay' && !immediate && !ctx.reducedMotion ? { az: 0.6, polar: 1.3, radius: nrw() ? 16 : 13, target: [0, 0, 0] } : poseFor(s), immediate);
      if (immediate) regInit = false;
      tickFn(immediate ? 0 : 1e-4);
      st.render();
      st.wake();
    };
    apply('decay', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        if (lastSizeKey !== sizeKey()) {
          lastSizeKey = sizeKey();
          st.orbit.goTo(poseFor(state), true);
        }
        regInit = false;
        tickFn(0);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ov.dispose();
        detMesh.dispose();
        flashA.dispose();
        flashB.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
