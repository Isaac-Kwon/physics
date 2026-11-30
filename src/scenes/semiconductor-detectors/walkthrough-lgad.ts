/**
 * sc.walkthrough-lgad — the ATLAS High-Granularity Timing Detector (HGTD) as a rotatable 3D figure: the two end-cap discs in the
 * ATLAS forward region (to scale) → one module (2 LGAD sensors of 15 × 15 pads) → a cut-open LGAD pad (50 µm: n⁺⁺ electrode,
 * p⁺ gain layer, p bulk) where a particle makes pairs, they drift, the gain layer multiplies the electrons, the holes of the
 * avalanche make a fast pulse, a threshold stamps the time. Plots (z–t of two vertices, field profile, pulse, gain bars) are 2D insets.
 *
 * Geometry (detector units: 1 = 1 cm, the beam is the world x axis, IP at the origin) — numbers in SC.HGTD_* (src/data/semiconductor.ts):
 *   discs  |z| ≈ 3.5 m (drawn at 345 and 352 cm), active r = 120–640 mm, 2.4 < |η| < 4.0 (r = z / sinh η: 128 / 635 mm at 3.5 m);
 *   modules 2 × 4 cm² (2 LGAD sensors of 15 × 15 pads of 1.3 × 1.3 mm², 2 ALTIROC chips); 8,032 modules / 3.6 M channels in the
 *   real detector (4 sensor layers per side). Drawn: 2 layers per side, modules on 13 rings of 4 cm pitch (~1,480 per layer),
 *   so the count is approximate. Sensor thickness in the module view is exaggerated ×3 (150 µm drawn for 50 µm).
 *   cell   LGAD 50 µm (SC.LGAD_THICKNESS_UM): n⁺⁺ 0–1 µm, p⁺ gain layer 1–3 µm (E ≈ 3×10⁵ V/cm), bulk ≈ 3×10⁴ V/cm; only a 44 × 16 µm
 *          column of the 1300 µm wide pad is drawn. Scale is true in the µm view.
 * Physics (toy model in _sc8l-sim.ts): 80 pairs/µm (MPV), clustered deposit → 64 dots, v_e = 100 µm/ns, v_h = 80 µm/ns, gain M (slider,
 *   default 20, SC.LGAD_GAIN 10–30), pulse = Σ q v / d with the gain holes dominating, amplifier τ = 0.2 ns, noise σₙ = 0.6 µA (schematic),
 *   threshold 5 σₙ, time stamp in 20 ps TDC bins (ALTIROC). Event times are slowed for the eye (0.75 ns in ≈ 3 s; the gain-layer
 *   crossing of 0.02 ns is shown ≈ 5× slower than the rest, HUD note).
 * z–t inset: two vertices Δz ≈ 1 mm apart and Δt = 100–200 ps (schematic, new event reseeds), per-track time 40 ps (inside 30–50 ps),
 *   z₀ resolution 0.9 mm (toy value); pile-up density 1.6 vertices/mm at ⟨μ⟩ = 200 (FAST 2025 talk).
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { clamp } from '../shared/canvas2d';
import { createStage3D, type OrbitPose } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { SC } from '../../data/semiconductor';
import { Layer, shadedBox, basic, dotTexture, points, overlay, smoothstep, scaleBar, edges, type V3 } from './_sc7a-common';
import { fitClip } from './_sc7b-3d';
import {
  Z0, Z1, R_IN, R_OUT, RING_PITCH, RING_R0, FOCUS_RING, PAD_MM, NPAD, SENSOR_MM, T_UM, Y_E, Y_B, Y_NPP, Y_GAIN, V_E, V_H, GAIN0, THR, GRID_DT, N_DOT, T_END,
  eField, simulate, pulse, tArrive, type Ev, type Pulse,
} from './_sc8l-sim';

const STATES = ['goal', 'drift', 'gain-layer', 'fast-edge', 'timestamp', 'trick'] as const;
type St = (typeof STATES)[number];

const S_CELL = 1000; // world units per cm in the µm view (1 µm = 0.1 world unit)
const D_AV = 0.1; // ns shown for the avalanche crossing (true 0.02 ns)
const MV = 5; // drawn avalanche children per macro electron
const CELL: Record<string, { end: number; play: number }> = {
  drift: { end: 0.3, play: 2.2 },
  'gain-layer': { end: 0.55, play: 3.4 },
  'fast-edge': { end: 2.0, play: 4.2 },
  timestamp: { end: 2.0, play: 4.2 },
  trick: { end: 2.0, play: 0 },
};

class PtBuf {
  obj: THREE.Points;
  private a: THREE.BufferAttribute;
  constructor(public n: number, color: THREE.Color, size: number, tex: THREE.Texture) {
    this.obj = points(n, color, size, tex);
    this.a = this.obj.geometry.getAttribute('position') as THREE.BufferAttribute;
  }
  set(i: number, x: number, y: number, z: number) {
    this.a.setXYZ(i, x, y, z);
  }
  hide(i: number) {
    this.a.setXYZ(i, -1e5, -1e5, -1e5);
  }
  commit() {
    this.a.needsUpdate = true;
  }
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const F0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const F1 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 1 });

    let seed = 1;
    let M = GAIN0;
    let ev: Ev = simulate(seed);
    let pl: Pulse = pulse(ev, M);
    let pl1: Pulse = pulse(ev, 1);
    const ti = new Float32Array(N_DOT);

    let state: St = 'goal';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let tickFn: (dt: number) => boolean = () => false;
    const POSE_GOAL: OrbitPose = { az: 0.38, polar: 1.22, radius: 790, target: [10, 0, 0] };
    const st = await createStage3D(ctx, THREE, { pose: POSE_GOAL, autoRotate: 0, tick: (dt) => tickFn(dt) });
    const { scene, c } = st;
    const narrow = () => st.size.w < 560;
    const tex = dotTexture();
    const hud = st.hud;

    // ---------- groups ----------
    const g0 = new THREE.Group();
    const g1 = new THREE.Group();
    const g2 = new THREE.Group();
    const qRot = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -Math.PI / 2)); // local y → world x, local x → world −y
    g1.quaternion.copy(qRot);
    g2.quaternion.copy(qRot);
    const mod1 = new THREE.Group(); // module, shifted so that the hit pad sits at the origin
    scene.add(g0, g1, g2);
    const L0 = new Layer();
    const L1 = new Layer();
    const L2 = new Layer();
    g0.add(L0.group);
    g1.add(L1.group);
    g2.add(L2.group);
    L1.group.add(mod1);
    const lineMat = (L_: Layer, col: THREE.Color, a: number) => L_.m(new THREE.LineBasicMaterial({ color: col, transparent: true }), a, false);

    // ---------- G0: the forward region ----------
    const focusPos = new THREE.Vector3();
    let F = new THREE.Vector3(Z0, 0, RING_R0 + FOCUS_RING * RING_PITCH);
    const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-385, 0, 0), new THREE.Vector3(385, 0, 0)]), lineMat(L0, c.mix(0.7), 0.6));
    L0.group.add(beam);
    // eta acceptance cones
    {
      const pos: number[] = [];
      for (const sg of [-1, 1]) {
        for (const eta of [2.4, 4.0]) {
          const r = Z0 / Math.sinh(eta);
          for (let k = 0; k < 16; k++) {
            const ph = (k / 16) * 2 * Math.PI;
            pos.push(0, 0, 0, sg * Z0, r * Math.cos(ph), r * Math.sin(ph));
          }
        }
      }
      const gg = new THREE.BufferGeometry();
      gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      L0.group.add(new THREE.LineSegments(gg, lineMat(L0, c.mix(0.5), 0.14)));
    }
    // discs: faint annulus + two rim circles + modules
    const ringGeo = new THREE.RingGeometry(R_IN, R_OUT, 64);
    ringGeo.rotateY(Math.PI / 2);
    const rimPts = (r: number) => Array.from({ length: 65 }, (_, i) => new THREE.Vector3(0, r * Math.cos((i / 64) * 2 * Math.PI), r * Math.sin((i / 64) * 2 * Math.PI)));
    const rimGeo = [R_IN, R_OUT].map((r) => new THREE.BufferGeometry().setFromPoints(rimPts(r)));
    const discX: number[] = [];
    for (const sg of [-1, 1]) for (const zz of [Z0, Z1]) discX.push(sg * zz);
    const ringMat = L0.m(new THREE.MeshBasicMaterial({ color: c.mix(0.5), side: THREE.DoubleSide }), 0.1, false);
    const rimMat = lineMat(L0, c.mix(0.8), 0.7);
    for (const x of discX) {
      const m = new THREE.Mesh(ringGeo, ringMat);
      m.position.x = x;
      L0.group.add(m);
      for (const rg of rimGeo) {
        const l = new THREE.LineLoop(rg, rimMat);
        l.position.x = x;
        L0.group.add(l);
      }
    }
    // modules (instanced): 2 × 4 cm² boxes, radial along z before rotation
    const modGeo = shadedBox(0.4, 2.0, 4.0, 0.62);
    const rings = Array.from({ length: 13 }, (_, k) => ({ r: RING_R0 + k * RING_PITCH, n: Math.round((2 * Math.PI * (RING_R0 + k * RING_PITCH)) / 2.1) }));
    const perLayer = rings.reduce((a, r) => a + r.n, 0);
    const modMat = L0.m(basic(new THREE.Color(0xffffff)), 1);
    const modMesh = new THREE.InstancedMesh(modGeo, modMat, perLayer * discX.length);
    modMesh.frustumCulled = false;
    const dummy = new THREE.Object3D();
    let focusIdx = -1;
    {
      let idx = 0;
      discX.forEach((x, li) => {
        const col = c.mix(li % 2 ? 0.5 : 0.7);
        rings.forEach((rg, k) => {
          for (let j = 0; j < rg.n; j++) {
            const ph = Math.PI / 2 + (2 * Math.PI * j) / rg.n + (k % 2 ? Math.PI / rg.n : 0);
            dummy.position.set(x, rg.r * Math.cos(ph), rg.r * Math.sin(ph));
            dummy.rotation.set(ph - Math.PI / 2, 0, 0);
            dummy.updateMatrix();
            modMesh.setMatrixAt(idx, dummy.matrix);
            modMesh.setColorAt(idx, col);
            if (x === Z0 && k === FOCUS_RING && j === 0) focusIdx = idx;
            idx++;
          }
        });
      });
    }
    L0.group.add(modMesh);
    const focusMat = new THREE.Matrix4();
    modMesh.getMatrixAt(focusIdx, focusMat);
    const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);
    let focusHidden = false;
    const hideFocus = (h: boolean) => {
      if (h === focusHidden) return;
      focusHidden = h;
      modMesh.setMatrixAt(focusIdx, h ? zeroMat : focusMat);
      modMesh.instanceMatrix.needsUpdate = true;
    };
    focusPos.set(Z0, 0, RING_R0 + FOCUS_RING * RING_PITCH);

    // vertices + tracks of the bunch crossing
    const NT = 16;
    const vtxPts = [new PtBuf(1, c.accent, 11, tex), new PtBuf(1, c.accent2, 11, tex)];
    const trkMat = [lineMat(L0, c.accent, 0.8), lineMat(L0, c.accent2, 0.8)];
    const trkGeo = [0, 1].map(() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NT * 6), 3));
      return g;
    });
    const trkLines = trkGeo.map((g, i) => new THREE.LineSegments(g, trkMat[i]));
    const hitPts = [new PtBuf(NT * 2, c.accent, 5, tex), new PtBuf(NT * 2, c.accent2, 5, tex)];
    for (const o of [...vtxPts, ...hitPts]) {
      L0.m(o.obj.material as THREE.PointsMaterial, 1, false);
      L0.group.add(o.obj);
    }
    for (const t of trkLines) {
      t.frustumCulled = false;
      L0.group.add(t);
    }
    const buildTracks = () => {
      for (let v = 0; v < 2; v++) {
        const a = trkGeo[v].getAttribute('position') as THREE.BufferAttribute;
        a.array.fill(0);
        a.needsUpdate = true;
      }
    };
    let lastG = [-1, -1];
    const setTracks = (g: [number, number]) => {
      for (let v = 0; v < 2; v++) {
        if (g[v] === lastG[v]) continue;
        lastG[v] = g[v];
        const a = trkGeo[v].getAttribute('position') as THREE.BufferAttribute;
        let n = 0;
        let nh = 0;
        const vx = ev.vz[v] / 10;
        hitPts[v].obj.visible = true;
        for (let i = 0; i < NT * 2; i++) hitPts[v].hide(i);
        for (const t of ev.trk) {
          if (t.v !== v) continue;
          const sc = Z1 / Z0;
          const ex = Z1;
          const ey = t.hy * sc;
          const ez = t.hz * sc;
          a.setXYZ(2 * n, vx, 0, 0);
          a.setXYZ(2 * n + 1, vx + (ex - vx) * g[v], ey * g[v], ez * g[v]);
          n++;
          if (g[v] >= 1) {
            hitPts[v].set(nh++, Z0, t.hy, t.hz);
            hitPts[v].set(nh++, Z1, ey, ez);
          }
        }
        for (let i = n; i < NT; i++) {
          a.setXYZ(2 * i, 0, 0, 0);
          a.setXYZ(2 * i + 1, 0, 0, 0);
        }
        a.needsUpdate = true;
        hitPts[v].commit();
        vtxPts[v].set(0, vx, 0, 0);
        vtxPts[v].commit();
        vtxPts[v].obj.visible = g[v] > 0;
      }
    };
    void buildTracks;

    // ---------- G1: module (units: mm) ----------
    const padGeo = new THREE.PlaneGeometry(PAD_MM * 0.88, PAD_MM * 0.88);
    padGeo.rotateX(Math.PI / 2);
    const padMat = L1.m(new THREE.MeshBasicMaterial({ color: c.mix(0.75), side: THREE.DoubleSide }), 0.9);
    const padMesh = new THREE.InstancedMesh(padGeo, padMat, 2 * NPAD * NPAD);
    {
      const d = new THREE.Object3D();
      let i = 0;
      for (const sn of [0, 1]) {
        for (let r = 0; r < NPAD; r++) {
          for (let cc = 0; cc < NPAD; cc++) {
            d.position.set((cc - 7) * PAD_MM, -0.1, (sn ? 1 : -1) * (SENSOR_MM / 2 + 0.25) + (r - 7) * PAD_MM);
            d.updateMatrix();
            padMesh.setMatrixAt(i++, d.matrix);
          }
        }
      }
    }
    mod1.add(padMesh);
    const hitPadMat = L1.m(new THREE.MeshBasicMaterial({ color: c.accent2, side: THREE.DoubleSide }), 1);
    const hitPad = new THREE.Mesh(padGeo, hitPadMat);
    hitPad.scale.setScalar(1.12);
    mod1.add(hitPad);
    const unit = shadedBox(1, 1, 1, 0.6);
    const box1 = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(unit, mat);
      m.scale.set(w, h, d);
      m.position.set(x, y, z);
      return m;
    };
    const sensMat = L1.m(basic(c.accent), 0.5, false);
    const asicMat = L1.m(basic(c.mix(0.55)), 0.85);
    const flexMat = L1.m(basic(c.mix(0.3)), 0.7);
    for (const sg of [-1, 1]) {
      const zc = sg * (SENSOR_MM / 2 + 0.25);
      mod1.add(box1(SENSOR_MM, 0.15, SENSOR_MM, 0, 0, zc, sensMat));
      mod1.add(box1(SENSOR_MM, 0.3, SENSOR_MM, 0, 0.3, zc, asicMat));
    }
    mod1.add(box1(20.4, 0.12, 40.6, 0, 0.55, 0, flexMat));
    const modLines = lineMat(L1, c.fg, 0.5);
    mod1.add(edges(new THREE.BoxGeometry(SENSOR_MM, 0.15, SENSOR_MM), modLines).translateZ(-(SENSOR_MM / 2 + 0.25)));
    mod1.add(edges(new THREE.BoxGeometry(SENSOR_MM, 0.15, SENSOR_MM), modLines).translateZ(SENSOR_MM / 2 + 0.25));

    // ---------- G2: the cut-open pad (units: µm) ----------
    const SWX = 44; // µm drawn across the pad (x)
    const SWZ = 16; // µm drawn in depth (z)
    const eMat = L2.m(basic(c.mix(0.78)), 0.95);
    const gMat = L2.m(basic(c.accent2), 0.6, false);
    const bMat = L2.m(basic(c.mix(0.4)), 0.1, false);
    const layerBox = (y0: number, y1: number, mat: THREE.Material) => {
      const m = new THREE.Mesh(unit, mat);
      m.position.set(0, (y0 + y1) / 2, 0);
      m.scale.set(SWX, y1 - y0, SWZ);
      return m;
    };
    L2.group.add(layerBox(Y_E, Y_NPP, eMat), layerBox(Y_NPP, Y_GAIN, gMat), layerBox(Y_GAIN, Y_B, bMat));
    const eMatLine = lineMat(L2, c.fg, 0.6);
    const slabEdges = edges(new THREE.BoxGeometry(SWX, T_UM, SWZ), eMatLine);
    L2.group.add(slabEdges);
    const gainEdges = edges(new THREE.BoxGeometry(SWX, Y_GAIN - Y_NPP, SWZ), lineMat(L2, c.accent2, 0.95));
    gainEdges.position.y = (Y_NPP + Y_GAIN) / 2;
    L2.group.add(gainEdges);
    // electrode plate (glows with the pulse) and back contact
    const plateMat = L2.m(new THREE.MeshBasicMaterial({ color: c.accent2 }), 0.35, false);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(SWX, 1, SWZ), plateMat);
    plate.position.set(0, Y_E - 0.6, 0);
    L2.group.add(plate);
    // track
    const trackGeo = new THREE.BufferGeometry();
    trackGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
    const trackLine = new THREE.Line(trackGeo, lineMat(L2, c.fg, 0.8));
    trackLine.frustumCulled = false;
    L2.group.add(trackLine);
    const head = new PtBuf(1, c.fg, 9, tex);
    const eP = new PtBuf(N_DOT, c.accent, 6.5, tex);
    const hP = new PtBuf(N_DOT, c.mix(0.6), 5.5, tex);
    const aE = new PtBuf(N_DOT * MV, c.accent, 4.5, tex);
    const aH = new PtBuf(N_DOT * MV, c.accent2, 4.5, tex);
    const stampDot = new PtBuf(1, c.accent2, 13, tex);
    for (const o of [head, eP, hP, aE, aH, stampDot]) {
      L2.m(o.obj.material as THREE.PointsMaterial, 1, false);
      L2.group.add(o.obj);
    }
    // jitter of the avalanche children (fixed)
    const jit = new Float32Array(N_DOT * MV * 3);
    for (let i = 0; i < jit.length; i++) jit[i] = Math.sin(i * 12.9898 + 4.1) * 43758.5453 % 1;
    // highlighted avalanche tree
    const treeGeo = new THREE.BufferGeometry();
    treeGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 2 * 80), 3));
    const treeLines = new THREE.LineSegments(treeGeo, lineMat(L2, c.accent2, 1));
    treeLines.frustumCulled = false;
    L2.group.add(treeLines);
    const treeNodes = new PtBuf(80, c.accent2, 5.5, tex);
    L2.m(treeNodes.obj.material as THREE.PointsMaterial, 1, false);
    L2.group.add(treeNodes.obj);
    type Node = { g: number; i: number; par: number; x: number; y: number; z: number };
    let tree: Node[] = [];
    let treeGens = 1;
    let hiIdx = 32;
    const buildTree = () => {
      const gens = [1];
      while (gens[gens.length - 1] * 2 < M) gens.push(gens[gens.length - 1] * 2);
      if (M > 1) gens.push(Math.round(M));
      treeGens = gens.length;
      tree = [];
      gens.forEach((n, g) => {
        for (let i = 0; i < n; i++) {
          const w = 7 * (0.25 + 0.75 * (g / Math.max(1, gens.length - 1)));
          const par = g ? Math.floor((i * gens[g - 1]) / n) : -1;
          tree.push({
            g,
            i,
            par,
            x: gens[g] > 1 ? ((i + 0.5) / n - 0.5) * w : 0,
            y: Y_GAIN - (g / Math.max(1, gens.length - 1)) * (Y_GAIN - Y_NPP),
            z: Math.sin((g * 31 + i * 17) * 1.7) * w * 0.35,
          });
        }
      });
    };
    const treeStart = new Map<number, number>();

    const rebuildEvent = () => {
      ev = simulate(seed);
      pl = pulse(ev, M);
      pl1 = pulse(ev, 1);
      ev.dots.forEach((d, i) => (ti[i] = tArrive(d)));
      hiIdx = Math.floor(N_DOT / 2);
      // focus pad → F and module offset
      const R = new THREE.Vector3(-ev.padX * 0.1, 0, ev.padZ * 0.1);
      F = focusPos.clone().add(R);
      mod1.position.set(-ev.padX, 0, -ev.padZ);
      hitPad.position.set(ev.padX, -0.11, ev.padZ);
      buildTree();
      treeStart.clear();
      lastG = [-1, -1];
    };
    rebuildEvent();

    // ---------- rig: zoom about F ----------
    let s = 1;
    let sK = 1;
    const applyRig = () => {
      g0.scale.setScalar(s);
      g0.position.copy(F).multiplyScalar(1 - s);
      g1.position.copy(F);
      g1.scale.setScalar(s / 10);
      g2.position.copy(F);
      g2.scale.setScalar(s / 1e4);
    };
    const stepRig = (dt: number, reduced: boolean) => {
      if (reduced || dt <= 0) {
        if (reduced && s !== sK) s = sK;
        return false;
      }
      const a = Math.log(s);
      const b = Math.log(sK);
      if (Math.abs(a - b) < 1e-3) {
        s = sK;
        return false;
      }
      s = Math.exp(a + (b - a) * (1 - Math.exp(-dt / 0.55)));
      return true;
    };
    const wDet = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]).sub(F).multiplyScalar(s).add(F);
    const w1 = (p: V3) => new THREE.Vector3(p[0] - ev.padX, p[1], p[2] - ev.padZ).multiplyScalar(s / 10).applyQuaternion(qRot).add(F);
    const w2 = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]).multiplyScalar(s / 1e4).applyQuaternion(qRot).add(F);
    const arr = (v: THREE.Vector3): V3 => [v.x, v.y, v.z];

    // ---------- camera poses ----------
    const nar = () => st.size.w < 560;
    const poseGoal = (): OrbitPose => ({ ...POSE_GOAL, radius: POSE_GOAL.radius * clamp(1.5 / (st.size.w / st.size.h), 1, 2.4) });
    const poseModule = (): OrbitPose => ({ az: -1.3, polar: 1.25, radius: 14, target: arr(F) });
    const poseCell = (s_: St): OrbitPose => {
      const k = (nar() ? (s_ === 'gain-layer' ? 2 : 1.35) : 1) * 2.7;
      const sh = nar() ? 0 : 1;
      const tgt = (y: number) => arr(new THREE.Vector3(F.x + (y * S_CELL) / 1e4, F.y, F.z));
      switch (s_) {
        case 'drift':
          return { az: 0.02, polar: 1.56, radius: 12 * k, target: tgt(8 * sh) };
        case 'gain-layer':
          return { az: 0.02, polar: 1.56, radius: 6 * k, target: tgt(-18 + 7 * sh) };
        default:
          return { az: 0.02, polar: 1.56, radius: 12 * k, target: tgt(10 * sh) };
      }
    };

    // ---------- HUD ----------
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55');
    const hNote = hud.fixed('left:14px;bottom:12px;opacity:.8;white-space:normal;line-height:1.35');
    const sb = scaleBar(st, F1);
    const A = (key: string, o: { color?: string; align?: 'left' | 'right' | 'center'; dx?: number; dy?: number; mono?: boolean } = {}) => hud.anchor(L(key), [0, 0, 0], o);
    const aIP = A('ip', { dx: 8, dy: 14 });
    const aBeam = A('beam', { dx: -4, dy: -10, align: 'right' });
    const aDisc = A('discs', { color: th.accent, dx: 0, dy: 14, align: 'center' });
    const aEta = A('etaRange', { dx: 0, dy: -10, align: 'center' });
    const aMod = A('module', { color: th.accent, dx: 10, dy: -6 });
    const aSens = A('sensor', { dx: 10, dy: 6 });
    const aAsic = A('asic', { dx: 10, dy: 6 });
    const aPad = A('padSize', { dx: 10, dy: 8 });
    const aHit = A('hitPad', { color: th.accent2, dx: 12, dy: -8 });
    const aNpp = A('nppLabel', { align: 'center', dy: 16 });
    const aGain = A('gainLabel', { color: th.accent2, align: 'center', dy: -34 });
    const aBulk = A('bulkLabel', { align: 'center', dy: -16 });
    const aTrk = A('particle', { align: 'center', dy: -14 });
    const aEl = A('eLabel', { color: th.accent, align: 'center', dy: -16 });
    const aHo = A('hLabel', { align: 'center', dy: 16 });
    const aAv = A('avLabel', { color: th.accent2, align: 'center', dy: -26 });
    const aStamp = A('stampLabel', { color: th.accent2, mono: true, align: 'center', dy: 28 });
    const aWidth = A('widthNote', { align: 'center', dy: 36 });
    const allA = [aIP, aBeam, aDisc, aEta, aMod, aSens, aAsic, aPad, aHit, aNpp, aGain, aBulk, aTrk, aEl, aHo, aAv, aStamp, aWidth];
    for (const a of allA) a.alpha = 0;

    // ---------- controls ----------
    const ui = createFigureControls(ctx, { onChange: () => st.wake(), narrow: 560 });
    let tCell = -1;
    let evT: number | null = null; // ts at which the particle arrives in the cell
    let busyUntil = 4;
    const replay = () => {
      ts = ctx.reducedMotion ? 1e3 : 0;
      if (state === 'goal') busyUntil = 4.5;
      else {
        evT = ctx.reducedMotion ? null : 0.4;
        busyUntil = 0.4 + 0.9 + (CELL[state]?.play ?? 0) + 0.8;
        st.orbit.goTo(poseCell(state), ctx.reducedMotion);
      }
      st.wake();
    };
    const newEvent = () => {
      seed++;
      hideFocus(false);
      rebuildEvent();
      applyRig();
      replay();
    };
    const btnNew = ui.button(L('ctlNew'), newEvent);
    const sGain = ui.slider(L('ctlGain'), { min: 1, max: 30, step: 1, value: M, format: (v) => `×${F0(v)}` }, (v) => {
      M = v;
      pl = pulse(ev, M);
      buildTree();
      treeStart.clear();
      replay();
    });

    // ---------- overlay (2D insets) ----------
    const ov = overlay(ctx);
    const insetRect = () => {
      const w = st.size.w;
      const h = st.size.h;
      if (nar()) return { x: 8, y: h - Math.min(190, h * 0.46) - 6, w: w - 16, h: Math.min(190, h * 0.46) };
      const iw = Math.min(400, w * 0.44);
      return { x: w - iw - 14, y: 40, w: iw, h: Math.min(300, h * 0.58) };
    };
    const txtOv = (g: CanvasRenderingContext2D, t: string, x: number, y: number, o: { color?: string; align?: CanvasTextAlign; mono?: boolean; alpha?: number } = {}) => {
      g.save();
      g.font = o.mono ? "11px 'JetBrains Mono Variable', ui-monospace, monospace" : "12px 'Pretendard Variable', 'Inter Variable', system-ui, sans-serif";
      g.fillStyle = o.color ?? th.fg;
      g.globalAlpha = o.alpha ?? 0.9;
      g.textAlign = o.align ?? 'left';
      g.textBaseline = 'middle';
      g.fillText(t, x, y);
      g.restore();
    };
    const drawZT = (prog: number) => {
      const r = insetRect();
      const g = ov.g;
      ov.panel(r.x, r.y, r.w, r.h, th.bg, th.fg);
      const nr = nar();
      const pr = { x: r.x + 50, y: r.y + 48, w: r.w - 50 - (nr ? 30 : 46), h: r.h - 48 - 54 };
      const p = plot(g, ctx, pr, { min: -4, max: 4, label: L('axZ'), ticks: [-2, 0, 2].map((v) => ({ v, label: F0(v) })) }, { min: -150, max: 350, label: L('axT'), ticks: [0, 100, 200, 300].map((v) => ({ v, label: F0(v) })) });
      p.axes();
      const cols = [th.accent, th.accent2];
      let k = 0;
      for (const t of ev.trk) {
        const a = clamp(prog * (ev.trk.length + 3) - k++, 0, 1);
        if (a <= 0) continue;
        g.save();
        g.globalAlpha = 0.9 * a;
        g.fillStyle = cols[t.v];
        g.beginPath();
        g.arc(p.X(t.zMeas), p.Y(t.tMeas), 3, 0, 2 * Math.PI);
        g.fill();
        g.fillRect(p.X(t.zMeas) - 1, pr.y + pr.h - 7, 2, 6);
        g.fillRect(pr.x + pr.w + 2, p.Y(t.tMeas) - 1, 6, 2);
        g.restore();
      }
      if (prog > 0.5) {
        for (const v of [0, 1]) {
          g.save();
          g.strokeStyle = cols[v];
          g.lineWidth = 1.6;
          g.beginPath();
          g.moveTo(p.X(ev.vz[v]) - 7, p.Y(ev.vt[v]));
          g.lineTo(p.X(ev.vz[v]) + 7, p.Y(ev.vt[v]));
          g.moveTo(p.X(ev.vz[v]), p.Y(ev.vt[v]) - 7);
          g.lineTo(p.X(ev.vz[v]), p.Y(ev.vt[v]) + 7);
          g.stroke();
          g.restore();
        }
        p.text(ev.vz[0] - 0.3, ev.vt[0] - 40, L('vertexA'), { color: cols[0], align: 'right' });
        p.text(ev.vz[1] + 0.3, ev.vt[1] + 42, L('vertexB'), { color: cols[1] });
      }
      txtOv(g, L('ztTitle'), r.x + 10, r.y + 12, { alpha: 0.95 });
      if (prog > 0.8) {
        txtOv(g, `Δz ≈ ${F1(Math.abs(ev.vz[1] - ev.vz[0]))} mm · Δt ≈ ${F0(ev.vt[1] - ev.vt[0])} ps`, r.x + r.w - 8, r.y + 12, { align: 'right', mono: true, color: th.accent2 });
        txtOv(g, L('overlapT'), r.x + 10, r.y + r.h - 10, { alpha: 0.8 });
      }
    };
    const drawField = () => {
      const r = insetRect();
      const g = ov.g;
      const nr = nar();
      const hh = nr ? r.h : Math.min(r.h, 220);
      ov.panel(r.x, r.y, r.w, hh, th.bg, th.fg);
      const pr = { x: r.x + 50, y: r.y + 48, w: r.w - 66, h: hh - 48 - 44 };
      const p = plot(g, ctx, pr, { min: 0, max: T_UM, label: L('axDepth'), ticks: [0, 10, 20, 30, 40, 50].map((v) => ({ v, label: F0(v) })) }, { min: 0, max: 35, label: L('axField'), ticks: [0, 10, 20, 30].map((v) => ({ v, label: F0(v) })) });
      p.axes();
      p.curve((x) => eField(Y_E + x), { color: th.accent, width: 2 }, 250);
      p.text(4.5, 31.5, `3×10⁵ V/cm`, { mono: true, color: th.accent });
      p.text(T_UM - 1, 8.5, `≈ 3×10⁴ V/cm`, { mono: true, align: 'right' });
      p.text(4.5, 24, L('gainLayerShort'), { color: th.accent2 });
      txtOv(g, L('fieldTitle'), r.x + 10, r.y + 12, { alpha: 0.95 });
    };
    const drawPulse = (prog: number, tns: number) => {
      const r = insetRect();
      const g = ov.g;
      const nr = nar();
      ov.panel(r.x, r.y, r.w, r.h, th.bg, th.fg);
      const pr = { x: r.x + 52, y: r.y + 50, w: r.w - 52 - 14, h: r.h - 50 - (nr ? 38 : 84) };
      const ymax = Math.max(10, Math.ceil((pl.peak * 1.1) / 5) * 5);
      const p = plot(g, ctx, pr, { min: 0, max: 2, label: L('axTime'), ticks: [0, 0.5, 1, 1.5, 2].map((v) => ({ v, label: ctx.formatNumber(v) })) }, { min: 0, max: ymax, label: L('axSignal'), ticks: [0, THR, ymax / 2, ymax].map((v) => ({ v, label: v === THR ? '' : F0(v) })) });
      p.axes();
      p.hline(THR, { color: th.accent2, dash: [4, 3], alpha: 0.9 });
      p.text(1.98, THR + ymax * 0.04, L('threshold'), { color: th.accent2, align: 'right', alpha: 1 });
      const idx = (x: number) => Math.min(pl.i.length - 1, Math.round(x / GRID_DT));
      p.curve((x) => pl1.i[idx(x)] + ev.noise[idx(x)] * 0.9, { color: th.fg, width: 1.2, alpha: 0.7, progress: prog }, 200);
      p.curve((x) => pl.i[idx(x)] + ev.noise[idx(x)] * 0.5, { color: th.accent, width: 1.8, progress: prog }, 200);
      p.text(1.98, THR + ymax * 0.15, pl1.tc < 0 ? L('noGainShort') : L('noGain'), { color: th.fg, align: 'right', alpha: 0.85 });
      p.text(0.62, ymax * 0.9, `${L('withGainL')} ×${F0(M)}`, { color: th.accent, alpha: 1 });
      txtOv(g, L('pulseTitle'), r.x + 10, r.y + 12, { alpha: 0.95 });
      if (pl.tc >= 0 && tns >= pl.tc && state !== 'trick') {
        const x = p.X(pl.tc);
        const xs = (ps: number) => p.X(pl.tc + ps / 1000);
        g.save();
        g.fillStyle = th.accent;
        g.globalAlpha = 0.9;
        g.fillRect(xs(-pl.sigT), p.Y(THR) - 4, Math.max(2, xs(pl.sigT) - xs(-pl.sigT)), 8);
        g.restore();
        if (state === 'timestamp') {
          p.vline(pl.tc, { color: th.accent2, dash: [3, 3], alpha: 0.9 });
          g.save();
          g.fillStyle = th.accent2;
          g.beginPath();
          g.arc(x, p.Y(THR), 4, 0, 2 * Math.PI);
          g.fill();
          g.restore();
        }
      }
      if (!nr && pl.tc >= 0 && prog > 0.4) {
        txtOv(g, `${L('jitter')} ≈ ${F0(Math.round(pl.sigT))} ps`, r.x + 10, r.y + r.h - 40, { mono: true, color: th.accent });
        txtOv(g, `${L('charge')} ≈ ${F0(Math.round(pl.charge))} fC`, r.x + r.w - 10, r.y + r.h - 40, { mono: true, align: 'right' });
        txtOv(g, L('jitterNote2'), r.x + 10, r.y + r.h - 16, { alpha: 0.6 });
      }
    };
    const drawBars = () => {
      const r = insetRect();
      const g = ov.g;
      const nr = nar();
      ov.panel(r.x, r.y, r.w, nr ? r.h : Math.min(r.h, 270), th.bg, th.fg);
      const x0 = r.x + 14;
      const bw = r.w - 28;
      const X = (v: number) => x0 + (Math.log10(v) / 6.3) * bw;
      const rows = [
        { v: 1, name: L('pin'), col: th.fg, y: r.y + 52, note: '1' },
        { v: M, name: L('lgad'), col: th.accent, y: r.y + 52 + (nr ? 40 : 54), note: `≈ ${F0(M)}` },
        { v: 1e6, name: L('sipm'), col: th.accent2, y: r.y + 52 + (nr ? 80 : 108), note: '≈ 10⁶' },
      ];
      txtOv(g, L('barsTitle'), r.x + 10, r.y + 12, { alpha: 0.95 });
      for (const rw of rows) {
        txtOv(g, rw.name, x0, rw.y - 11, { alpha: 0.9 });
        g.save();
        g.fillStyle = rw.col;
        g.globalAlpha = 0.55;
        g.fillRect(x0, rw.y, Math.max(2, X(rw.v) - x0), 14);
        g.restore();
        const right = X(rw.v) + 70 > r.x + r.w;
        txtOv(g, rw.note, right ? X(rw.v) - 6 : X(rw.v) + 6, rw.y + 7, { mono: true, align: right ? 'right' : 'left', color: right ? th.bg : th.fg });
      }
      const ay = r.y + 52 + (nr ? 80 : 108) + 46;
      g.save();
      g.strokeStyle = th.fg;
      g.globalAlpha = 0.45;
      g.beginPath();
      g.moveTo(x0, ay);
      g.lineTo(x0 + bw, ay);
      for (let e = 0; e <= 6; e++) {
        g.moveTo(X(10 ** e), ay);
        g.lineTo(X(10 ** e), ay + 4);
      }
      g.stroke();
      g.restore();
      for (let e = 0; e <= 6; e += 2) txtOv(g, e === 0 ? '1' : `10${'⁰¹²³⁴⁵⁶'[e]}`, X(10 ** e), ay + 14, { mono: true, align: 'center', alpha: 0.6 });
      if (!nr) {
        txtOv(g, L('propo'), x0, r.y + 52 + 54 + 26, { alpha: 0.8, color: th.accent });
        txtOv(g, L('onOff2'), x0, r.y + 52 + 108 + 24, { alpha: 0.8, color: th.accent2 });
      }
    };

    // ---------- update ----------
    let lastHud = '';
    const update = (dt: number) => {
      const s_ = state;
      const reduced = ctx.reducedMotion;
      if (tCell >= 0 && ts >= tCell) {
        tCell = -1;
        sK = S_CELL;
        st.orbit.goTo(poseCell(s_), reduced);
      }
      const moving = stepRig(dt, reduced);
      const zk = Math.log(s) / Math.log(S_CELL);
      const rad = st.orbit.pose.radius;
      const l1 = (1 - smoothstep(40, 150, rad)) * (1 - smoothstep(0.45, 0.65, zk));
      L0.set(1 - smoothstep(0.1, 0.3, zk));
      L1.set(l1);
      L2.set(smoothstep(0.55, 0.8, zk));
      hideFocus(l1 > 0.02);
      applyRig();
      fitClip(st);
      {
        // the µm view is drawn with a narrow field of view (almost orthographic) so the 16 µm depth of the column does not distort
        const base = 35 * Math.max(1, Math.min(1.7, 1.25 / (st.size.w / st.size.h)));
        const f = base * (1 - 0.65 * smoothstep(0.4, 0.8, zk));
        if (Math.abs(st.camera.fov - f) > 0.02) {
          st.camera.fov = f;
          st.camera.updateProjectionMatrix();
        }
      }

      // --- goal-level event
      const gA = s_ === 'goal' ? clamp((ts - 0.3) / 0.9) : 1;
      const gB = s_ === 'goal' ? clamp((ts - 1.6) / 0.9) : 1;
      setTracks([gA, gB]);
      const ztProg = s_ === 'goal' ? clamp((ts - 2.7) / 1.5) : 0;

      // --- cell-level event
      const cfg = CELL[s_];
      let tns = 0;
      let head_ = 1;
      if (cfg) {
        if (evT === null) tns = cfg.end;
        else {
          const u = ts - evT;
          head_ = clamp(u / 0.5);
          tns = cfg.play > 0 ? clamp((u - 0.9) / cfg.play) * cfg.end : cfg.end;
        }
      }
      const cellOn = L2.level > 0.01;
      const aval = !!cfg && s_ !== 'drift' && M > 1;
      if (cellOn) {
        const yHead = Y_E - 12 + head_ * (T_UM + 24);
        const ta = trackGeo.getAttribute('position') as THREE.BufferAttribute;
        ta.setXYZ(0, 0, Y_E - 12, 0);
        ta.setXYZ(1, 0, yHead, 0);
        ta.needsUpdate = true;
        if (head_ < 1) head.set(0, 0, yHead, 0);
        else head.hide(0);
        head.commit();
        const stay = (i: number) => 0.25 + 0.5 * (((i * 7) % 5) / 5);
        for (let i = 0; i < N_DOT; i++) {
          const d = ev.dots[i];
          const born = d.y <= yHead;
          if (!born) {
            eP.hide(i);
            hP.hide(i);
          } else {
            // electron
            const y = d.y - V_E * tns;
            if (aval && d.y > Y_GAIN && y <= Y_GAIN) eP.hide(i);
            else eP.set(i, d.x, Math.max(Y_E + stay(i), y), d.z);
            hP.set(i, d.x * 0.6, Math.min(Y_B - stay(i), d.y + V_H * tns), d.z * 0.6);
          }
          for (let k = 0; k < MV; k++) {
            const j = i * MV + k;
            const tt = tns - ti[i];
            if (!aval || !born || tt <= 0 || d.y <= Y_GAIN) {
              aE.hide(j);
              aH.hide(j);
              continue;
            }
            const u = clamp(tt / D_AV);
            const jx = (jit[3 * j] || 0) * 6;
            const jz = (jit[3 * j + 1] || 0) * 6;
            aE.set(j, jx * (0.3 + u), Y_GAIN - u * (Y_GAIN - Y_E - 0.5 - stay(j) * 0.4) - (u >= 1 ? 0 : 0), jz * (0.3 + u));
            const th_ = tt - 0.4 * D_AV;
            if (th_ <= 0) aH.hide(j);
            else aH.set(j, jx * 0.9, Math.min(Y_B - stay(j), Y_GAIN + V_H * th_), jz * 0.9);
          }
        }
        eP.commit();
        hP.commit();
        aE.commit();
        aH.commit();
        aE.obj.visible = aH.obj.visible = aval;
        // highlighted tree
        const showTree = s_ === 'gain-layer' && M > 1 && evT !== null ? true : s_ === 'gain-layer' && M > 1;
        const tpos = treeGeo.getAttribute('position') as THREE.BufferAttribute;
        let nl = 0;
        let nn = 0;
        if (showTree) {
          const rev = clamp((tns - ti[hiIdx]) / (D_AV * 1.2)) * treeGens;
          tree.forEach((n, idx) => {
            if (n.g > rev) return;
            treeNodes.set(nn++, n.x, n.y, n.z);
            if (n.par >= 0) {
              const pIdx = tree.findIndex((t) => t.g === n.g - 1 && t.i === n.par);
              const pn = tree[pIdx];
              tpos.setXYZ(2 * nl, pn.x, pn.y, pn.z);
              tpos.setXYZ(2 * nl + 1, n.x, n.y, n.z);
              nl++;
            }
            void idx;
          });
        }
        for (let i = nn; i < 80; i++) treeNodes.hide(i);
        for (let i = nl; i < 80; i++) {
          tpos.setXYZ(2 * i, 0, 0, 0);
          tpos.setXYZ(2 * i + 1, 0, 0, 0);
        }
        tpos.needsUpdate = true;
        treeNodes.commit();
        // electrode glow
        const cur = s_ === 'fast-edge' || s_ === 'timestamp' || s_ === 'trick' ? pl.i[Math.min(pl.i.length - 1, Math.round(tns / GRID_DT))] / Math.max(1e-6, pl.peak) : 0;
        plateMat.opacity = L2.level * (0.3 + 0.7 * cur);
        const crossed = s_ === 'timestamp' && pl.tc >= 0 && tns >= pl.tc;
        if (crossed) stampDot.set(0, 0, Y_E - 3, 0);
        else stampDot.hide(0);
        stampDot.commit();
      }

      // --- HUD text
      const clk = !cfg ? '' : `t = ${ctx.formatNumber(tns, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ns`;
      const key = `${s_}|${seed}|${M}|${clk}|${gA > 0}|${gB > 0}|${l1 > 0.02}`;
      if (key !== lastHud) {
        lastHud = key;
        if (s_ === 'goal') {
          hTop.textContent = '';
          const rows: string[] = [];
          if (gA > 0) rows.push(`<span style="color:${th.accent}">${L('vertexA')}</span>  t = 0 ps`);
          if (gB > 0) rows.push(`<span style="color:${th.accent2}">${L('vertexB')}</span>  t = +${F0(ev.vt[1])} ps`);
          hTop.innerHTML = rows.join('<br>');
          hNote.textContent = L('noteGoal');
        } else if (l1 > 0.02 && L2.level < 0.01) {
          hTop.textContent = '';
          hNote.textContent = L('noteModule');
        } else {
          hTop.textContent = clk;
          hTop.style.font = '11px var(--font-mono,ui-monospace,monospace)';
          hNote.textContent = L(`note_${s_.replace('-', '_')}`);
        }
      }
      const ctlOn = true;
      const insetOn = (s_ === 'goal' && ztProg > 0) || (cellOn && (s_ === 'gain-layer' || s_ === 'fast-edge' || s_ === 'timestamp' || s_ === 'trick'));
      hTop.style.top = nar() && ctlOn ? '74px' : '10px';
      hNote.style.display = nar() && insetOn ? 'none' : '';
      hNote.style.maxWidth = nar() ? 'calc(100% - 110px)' : 'calc(100% - 190px)';
      hNote.style.bottom = !nar() ? '52px' : '12px';
      sb.update(100 * s, !(nar() && insetOn));

      // --- anchors
      const far = rad > 150;
      const det = (a: (typeof allA)[number], p: V3, on: boolean, al = 1) => {
        a.pos = arr(wDet(p));
        a.alpha = on ? al * L0.level : 0;
      };
      det(aIP, [0, 0, 0], s_ === 'goal' && far);
      det(aBeam, [-200, 0, 0], s_ === 'goal' && far, 0.8);
      det(aDisc, [Z0, -R_OUT - 4, 0], s_ === 'goal' && far);
      det(aEta, [Z0 * 0.55, (Z0 * 0.55) / Math.sinh(2.4) + 3, 0], s_ === 'goal' && far, 0.8);
      const modOn = !far && L2.level < 0.01 && l1 > 0.02;
      const p1 = (x: number, y: number, z: number, a: (typeof allA)[number], on: boolean) => {
        a.pos = arr(w1([x, y, z]));
        a.alpha = on ? l1 : 0;
      };
      p1(20, 0, 22, aMod, modOn);
      p1(10, 0, -20, aSens, modOn);
      p1(-10, 0.5, -SENSOR_MM / 2 - 1, aAsic, modOn);
      p1(ev.padX + 4, -0.1, ev.padZ + 4, aPad, modOn);
      p1(ev.padX, -0.11, ev.padZ, aHit, modOn);
      const c2 = L2.level > 0.4;
      const pos2 = (a: (typeof allA)[number], x: number, y: number, z: number, on: boolean, al = 1) => {
        a.pos = arr(w2([x, y, z]));
        a.alpha = on ? al * L2.level : 0;
      };
      const cellState = !!cfg;
      pos2(aNpp, SWX / 2, (Y_E + Y_NPP) / 2, 0, c2 && cellState && s_ !== 'gain-layer' ? true : c2 && cellState);
      pos2(aGain, -SWX / 2, (Y_NPP + Y_GAIN) / 2, 0, c2 && cellState && s_ !== 'drift' && !nar());
      pos2(aBulk, -SWX / 2, 6, 0, c2 && !nar() && (s_ === 'drift' || s_ === 'fast-edge' || s_ === 'timestamp' || s_ === 'trick'));
      pos2(aTrk, 0, Y_E - 8, 0, c2 && !nar() && s_ === 'drift', 0.9);
      pos2(aEl, -SWX / 2, -14, 0, c2 && !nar() && s_ === 'drift', 0.9);
      pos2(aHo, SWX / 2, 16, 0, c2 && s_ === 'drift', 0.9);
      pos2(aAv, SWX / 2, Y_GAIN - 1, 0, c2 && !nar() && s_ === 'gain-layer' && M > 1 && tns > ti[hiIdx], 0.95);
      pos2(aWidth, SWX / 2, 0, 0, c2 && !nar() && cellState && s_ !== 'gain-layer', 0.7);
      pos2(aStamp, 0, Y_E - 3, 0, c2 && s_ === 'timestamp' && pl.tc >= 0 && tns >= pl.tc);
      aStamp.el.textContent = `${L('stampLabel')} ${F0(Math.floor((pl.tc * 1000) / 20) * 20)} ps`;
      aAv.el.textContent = `${L('avLabel')} ×${F0(M)}`;
      for (const a of [aIP, aBeam, aDisc, aEta]) void a;

      // --- insets
      ov.begin(st.size.w, st.size.h);
      if (s_ === 'goal' && ztProg > 0) drawZT(ztProg);
      else if (cellOn && s_ === 'gain-layer') drawField();
      else if (cellOn && (s_ === 'fast-edge' || s_ === 'timestamp')) drawPulse(clamp(tns / cfg.end), tns);
      else if (cellOn && s_ === 'trick') drawBars();

      const timed = ts < busyUntil || tCell >= 0;
      return moving || timed;
    };
    tickFn = (dt) => {
      ts = ctx.reducedMotion ? 1e3 : ts + dt;
      return update(dt) || dt <= 0;
    };

    const apply = (s_: St, immediate: boolean) => {
      state = s_;
      const jump = immediate || ctx.reducedMotion;
      ts = jump ? 1e3 : 0;
      tCell = -1;
      evT = null;
      busyUntil = 4.5;
      const inCell = sK === S_CELL && s > S_CELL * 0.3;
      if (s_ === 'goal') {
        sK = 1;
        if (jump) s = 1;
        st.orbit.goTo(poseGoal(), immediate);
      } else if (!inCell && !jump) {
        sK = 1;
        st.orbit.goTo(poseModule(), false);
        tCell = 2.1;
        evT = 2.1 + 1.4;
        busyUntil = evT + 0.9 + (CELL[s_]?.play ?? 0) + 0.8;
      } else {
        sK = S_CELL;
        if (jump) s = S_CELL;
        st.orbit.goTo(poseCell(s_), immediate);
        if (!jump && s_ !== 'trick') {
          evT = 0.4;
          busyUntil = 0.4 + 0.9 + (CELL[s_]?.play ?? 0) + 0.8;
        }
        if (!jump && s_ === 'trick') busyUntil = 2;
      }
      if (s_ === 'goal' || s_ === 'drift') ui.only([btnNew]);
      else if (s_ === 'gain-layer' || s_ === 'fast-edge' || s_ === 'timestamp' || s_ === 'trick') ui.only([btnNew, sGain]);
      lastHud = '';
      lastG = [-1, -1];
      update(0);
      st.render();
      st.wake();
    };
    applyRig();
    apply('goal', true);

    return {
      setState(s_, opts) {
        if ((STATES as readonly string[]).includes(s_)) apply(s_ as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        if (state === 'goal') st.orbit.goTo(poseGoal(), true);
        else if (sK === S_CELL) st.orbit.goTo(poseCell(state), true);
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
void T_END;
void SC;
