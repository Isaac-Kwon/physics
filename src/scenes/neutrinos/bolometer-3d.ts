/**
 * nu.bolometer-3d — P9 walkthrough of a cryogenic bolometer array (AMoRE / CUPID) as a rotatable 3D figure (drag, or arrow keys).
 * Geometry follows the CUPID baseline (CUORE cryostat reused): 57 towers x 14 floors x 2 crystals = 1596 Li2(100Mo)O4 cubes of 45 mm
 * (about 280 g each: 91 cm3 x 3.07 g/cm3), >95 % enriched in 100Mo -> about 240 kg of 100Mo. Units: 1 unit = 1 dm.
 * Cryostat stages (CUORE): 300 K, 40 K, 4 K, 600 mK, 50 mK, 10 mK as nested thin cylinders; an inner lead shield between the 600 mK and
 * 50 mK stages. Layout of the towers (grid, the 57 closest to the axis) is schematic. One tower is highlighted; its floor 7 is shown in detail:
 * two crystals, a copper frame with PTFE clamps, a 0.3 mm Ge light-detector wafer above each crystal and a 3x3x1 mm sensor chip.
 *
 * Pulses (event state): heat A (exp(-t/td) - exp(-t/tr)), tr = 10 ms, td = 100 ms; light tr = 1 ms, td = 10 ms, peak 0.8 of the heat peak
 * after x1000 scaling (light ~0.8 keV/MeV of the 3.03 MeV). Both normalised to their own maximum. The 3D event is time-compressed
 * (tracks 0.6 s, photons 1.2 s, trace sweep 2.6 s for the 500 ms) and the crystal fill follows the heat pulse.
 * Electron tracks (1.71 + 1.32 MeV = Q = 3.03 MeV) are drawn 3x enlarged (real ranges are ~3 mm).
 * Spectrum (schematic, log y): 2nu continuum of 100Mo (Primakoff-Rosen as nu.dbd-spectrum, T0 = 3034 / 511), a gamma background falling
 * with energy with lines at 1461 (40K) and 2615 keV (208Tl) and nothing above, a flat degraded-alpha continuum, and the 0nu line at 3034 keV
 * (FWHM 5 keV, drawn wider than scale). Light-heat: simulated events; beta/gamma light = 0.8 keV/MeV x E, alpha = 0.2 x that.
 * Controls (wave 7, event and spectrum): "New event". event: the hypothetical 0nubb event happens in a random one of the two crystals
 * of the detailed floor, with a random split of Q between the two electrons and new random tracks (drawn 3x); heat, light and the
 * wafer follow that crystal. spectrum: one more event is drawn from the schematic spectrum (2nu + gamma + alpha, not the 0nu line) at
 * a random tower / floor / crystal and added as a tick on the energy axis. Leaving the state restores the canonical event.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, approach, clamp, smooth } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot, type Rect } from '../shared/plot';
import { drawRichLabel } from '../shared/math-label';
import { dprCap } from '../../lib/device';

const STATES = ['tower', 'crystal', 'event', 'spectrum', 'light-heat'] as const;
type St = (typeof STATES)[number];

// ---------- geometry (dm) ----------
const CS = 0.45; // crystal edge
const FLOOR_P = 0.6; // floor pitch
const NFLOOR = 14;
const NTOWER = 57;
const TW_X = 1.25;
const TW_Z = 0.95;
const H_TOWER = NFLOOR * FLOOR_P;
const Y0 = -H_TOWER / 2;
const STAGES = [
  { name: '300 K', r: 9.5, h: 12.4 },
  { name: '40 K', r: 8.9, h: 11.8 },
  { name: '4 K', r: 8.4, h: 11.2 },
  { name: '600 mK', r: 7.9, h: 10.6 },
  { name: '50 mK', r: 6.4, h: 10.0 },
  { name: '10 mK', r: 6.0, h: 9.6 },
];
const LEAD = { r0: 6.4, r1: 7.6, h: 10.0 };
const K_HI = 7; // highlighted floor
const CRYSTAL_G = 0.28; // kg
const Q_MO = 3034; // keV
const TR_H = 10;
const TD_H = 100;
const TR_L = 1;
const TD_L = 10;
const pulse = (t: number, tr: number, td: number) => (t <= 0 ? 0 : Math.exp(-t / td) - Math.exp(-t / tr));
const pulseMax = (tr: number, td: number) => {
  const tp = (Math.log(td / tr) * td * tr) / (td - tr);
  return pulse(tp, tr, td);
};
const HMAX = pulseMax(TR_H, TD_H);
const LMAX = pulseMax(TR_L, TD_L);
const heatAt = (ms: number) => pulse(ms, TR_H, TD_H) / HMAX;
const lightAt = (ms: number) => (0.8 * pulse(ms, TR_L, TD_L)) / LMAX;

// 2nu continuum (as nu.dbd-spectrum), x = E / Q
const T0 = Q_MO / 511;
const fPR = (x: number) => {
  const T = x * T0;
  if (T <= 0 || T >= T0) return 0;
  return T * Math.pow(T0 - T, 5) * (1 + 2 * T + (4 * T * T) / 3 + (T * T * T) / 3 + Math.pow(T, 4) / 30);
};
const F_MAX = Math.max(...Array.from({ length: 400 }, (_, i) => fPR(i / 400)));
const gaus = (x: number, mu: number, s: number) => Math.exp(-0.5 * ((x - mu) / s) ** 2);
const Y_MIN = 0.4;
const Y_MAX = 3e4;
const two_nu = (E: number) => 3000 * (fPR(E / Q_MO) / F_MAX);
const gammaBg = (E: number) => {
  const cont = 700 * Math.exp(-E / 650) * (E > 2382 ? 0.5 : 1);
  const lines = 260 * gaus(E, 1461, 9) + 180 * gaus(E, 2615, 9);
  const step = 1 / (1 + Math.exp((E - 2640) / 7));
  return (cont + lines) * step + 0.7;
};
const ALPHA_FLAT = 4;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const nf0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const rnd = mulberry32(100);

    // ---------------- tower positions ----------------
    const cand: [number, number][] = [];
    for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) cand.push([i * TW_X, j * TW_Z]);
    cand.sort((a, b) => Math.hypot(a[0] / TW_X, a[1] / TW_Z) - Math.hypot(b[0] / TW_X, b[1] / TW_Z) || a[0] - b[0]);
    const towers = cand.slice(0, NTOWER);
    // the highlighted tower: on the rim, facing the starting camera
    const AZ0 = 0.7;
    const hiIdx = towers.reduce((m, t, i) => (t[0] * Math.sin(AZ0) + t[1] * Math.cos(AZ0) > towers[m][0] * Math.sin(AZ0) + towers[m][1] * Math.cos(AZ0) ? i : m), 0);
    const [HX, HZ] = towers[hiIdx];
    const yFloor = (k: number) => Y0 + (k + 0.5) * FLOOR_P;
    const Y7 = yFloor(K_HI);
    const AX = HX - 0.27;
    const BX = HX + 0.27;
    const outAz = Math.atan2(HX, HZ);

    const POSES: Record<St, OrbitPose> = {
      tower: { az: AZ0, polar: 1.05, radius: 36, target: [0, 0, 0] },
      crystal: { az: outAz + 0.55, polar: 1.28, radius: 3.6, target: [HX, Y7, HZ] },
      event: { az: outAz + 0.35, polar: 1.3, radius: 2.3, target: [AX, Y7 - 0.05, HZ] },
      spectrum: { az: AZ0 + 0.3, polar: 1.08, radius: 40, target: [0, 0, 0] },
      'light-heat': { az: outAz + 0.55, polar: 1.12, radius: 3.4, target: [HX, Y7 + 0.1, HZ] },
    };

    // ---------------- state-dependent levels ----------------
    interface Lv {
      shell: number;
      oth: number;
      hi: number;
      ext: number;
      ev: number;
      dim: number;
      lab: number;
    }
    const TG: Record<St, Lv> = {
      tower: { shell: 1, oth: 1, hi: 1, ext: 0, ev: 0, dim: 0, lab: 1 },
      crystal: { shell: 0, oth: 0.05, hi: 0.22, ext: 1, ev: 0, dim: 0, lab: 1 },
      event: { shell: 0, oth: 0, hi: 0.1, ext: 1, ev: 1, dim: 0, lab: 1 },
      spectrum: { shell: 0.8, oth: 1, hi: 1, ext: 0, ev: 0, dim: 1, lab: 0 },
      'light-heat': { shell: 0, oth: 0.05, hi: 0.22, ext: 1, ev: 0, dim: 1, lab: 0 },
    };
    const lv: Lv = { ...TG.tower };
    let state: St = 'tower';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let ovCanvas: HTMLCanvasElement;
    let drawOverlay: () => void = () => {};
    let tickFn: (dt: number) => boolean = () => false;

    const st = await createStage3D(ctx, THREE, {
      pose: POSES.tower,
      autoRotate: 0.06,
      tick: (dt) => tickFn(dt),
    });
    const { scene, c } = st;
    const narrow = () => st.size.w < 520;

    // ---------------- materials ----------------
    const baseCrystal = new THREE.Color().copy(c.accent);
    const mkMat = (color: THREE.Color, op: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false });
    const mkLine = (color: THREE.Color, op: number) => new THREE.LineBasicMaterial({ color, transparent: true, opacity: op });
    const OP = { othF: 0.1, othE: 0.32, hiF: 0.3, hiE: 0.95, shell: 0.1, ring: 0.4 };

    const root = new THREE.Group();
    scene.add(root);

    // ---------------- cryostat ----------------
    const shellMats: THREE.Material[] = [];
    const shellGroup = new THREE.Group();
    root.add(shellGroup);
    STAGES.forEach((s, i) => {
      const geo = new THREE.CylinderGeometry(s.r, s.r, s.h, 64, 1, true);
      const m = mkMat(c.mix(0.5), OP.shell + (i === 5 ? 0.03 : 0));
      m.side = THREE.FrontSide;
      shellGroup.add(new THREE.Mesh(geo, m));
      shellMats.push(m);
      for (const sgn of [1, -1]) {
        const pts = Array.from({ length: 65 }, (_, k) => new THREE.Vector3(s.r * Math.cos((k / 64) * Math.PI * 2), (sgn * s.h) / 2, s.r * Math.sin((k / 64) * Math.PI * 2)));
        const lm = mkLine(i === 5 ? c.accent : c.mix(0.55), OP.ring);
        shellGroup.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), lm));
        shellMats.push(lm);
      }
    });
    // lead shield (annulus): two side walls and two end rings
    const leadMat = mkMat(c.mix(0.45), 0.2);
    leadMat.side = THREE.DoubleSide;
    shellGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(LEAD.r1, LEAD.r1, LEAD.h, 64, 1, true), leadMat));
    shellGroup.add(new THREE.Mesh(new THREE.CylinderGeometry(LEAD.r0 + 0.02, LEAD.r0 + 0.02, LEAD.h, 64, 1, true), leadMat));
    for (const sgn of [1, -1]) {
      const rg = new THREE.Mesh(new THREE.RingGeometry(LEAD.r0, LEAD.r1, 64), leadMat);
      rg.rotation.x = -Math.PI / 2;
      rg.position.y = (sgn * LEAD.h) / 2;
      shellGroup.add(rg);
    }
    shellMats.push(leadMat);

    // ---------------- crystals ----------------
    const boxGeo = new THREE.BoxGeometry(CS, CS, CS);
    const nOth = NTOWER * NFLOOR * 2 - NFLOOR * 2;
    const nHi = NFLOOR * 2 - 2;
    const matOthF = mkMat(baseCrystal, OP.othF);
    const matHiF = mkMat(baseCrystal, OP.hiF);
    const mOth = new THREE.InstancedMesh(boxGeo, matOthF, nOth);
    const mHi = new THREE.InstancedMesh(boxGeo, matHiF, nHi);
    mOth.frustumCulled = false;
    mHi.frustumCulled = false;
    const m4 = new THREE.Matrix4();
    const edgeOth: number[] = [];
    const edgeHi: number[] = [];
    const h = CS / 2;
    const CORN: V3[] = [];
    for (const a of [-1, 1]) for (const b of [-1, 1]) for (const d of [-1, 1]) CORN.push([a * h, b * h, d * h]);
    const EDG: [number, number][] = [];
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
      const diff = (CORN[i][0] !== CORN[j][0] ? 1 : 0) + (CORN[i][1] !== CORN[j][1] ? 1 : 0) + (CORN[i][2] !== CORN[j][2] ? 1 : 0);
      if (diff === 1) EDG.push([i, j]);
    }
    const pushEdges = (arr: number[], x: number, y: number, z: number) => {
      for (const [i, j] of EDG) arr.push(x + CORN[i][0], y + CORN[i][1], z + CORN[i][2], x + CORN[j][0], y + CORN[j][1], z + CORN[j][2]);
    };
    let io = 0;
    let ih = 0;
    towers.forEach(([tx, tz], ti) => {
      for (let k = 0; k < NFLOOR; k++)
        for (const sx of [-0.27, 0.27]) {
          const x = tx + sx;
          const y = yFloor(k);
          const isDetail = ti === hiIdx && k === K_HI;
          if (isDetail) continue;
          m4.makeTranslation(x, y, tz);
          if (ti === hiIdx) {
            mHi.setMatrixAt(ih++, m4);
            pushEdges(edgeHi, x, y, tz);
          } else {
            mOth.setMatrixAt(io++, m4);
            pushEdges(edgeOth, x, y, tz);
          }
        }
    });
    root.add(mOth, mHi);
    const mkEdges = (arr: number[], mat: THREE.Material) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      const l = new THREE.LineSegments(g, mat);
      l.frustumCulled = false;
      return l;
    };
    const matOthE = mkLine(c.mix(0.5), OP.othE);
    const matHiE = mkLine(c.accent, OP.hiE);
    root.add(mkEdges(edgeOth, matOthE), mkEdges(edgeHi, matHiE));

    // ---------------- detail floor ----------------
    const detail = new THREE.Group();
    root.add(detail);
    const crystalMat = (): THREE.MeshBasicMaterial => mkMat(baseCrystal, OP.hiF);
    const cA = new THREE.Mesh(boxGeo, crystalMat());
    const cB = new THREE.Mesh(boxGeo, crystalMat());
    cA.position.set(AX, Y7, HZ);
    cB.position.set(BX, Y7, HZ);
    const edgesOf = (m: THREE.Mesh, mat: THREE.Material) => {
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), mat);
      e.position.copy(m.position);
      return e;
    };
    const matDetE = mkLine(c.accent, OP.hiE);
    detail.add(cA, cB, edgesOf(cA, matDetE), edgesOf(cB, matDetE));
    // copper frame (neutral grey from the theme) and PTFE clamps
    const extGroup = new THREE.Group();
    detail.add(extGroup);
    const extMats: (THREE.Material & { opacity: number })[] = [];
    const ext = <M extends THREE.Material & { opacity: number }>(m: M, base: number): M => {
      (m as unknown as { _b: number })._b = base;
      m.transparent = true;
      m.opacity = 0;
      extMats.push(m);
      return m;
    };
    const frameMat = ext(new THREE.MeshBasicMaterial({ color: c.mix(0.5) }), 0.95);
    const bar = (w: number, hh: number, d: number, x: number, y: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), frameMat);
      m.position.set(x, y, z);
      extGroup.add(m);
    };
    const fx0 = AX - CS / 2 - 0.07;
    const fx1 = BX + CS / 2 + 0.07;
    const fz = CS / 2 + 0.07;
    bar(fx1 - fx0, 0.02, 0.02, HX, Y7, HZ + fz);
    bar(fx1 - fx0, 0.02, 0.02, HX, Y7, HZ - fz);
    bar(0.02, 0.02, 2 * fz, fx0, Y7, HZ);
    bar(0.02, 0.02, 2 * fz, fx1, Y7, HZ);
    bar(0.02, 0.02, 2 * fz, HX, Y7, HZ);
    const ptfeCol = dark ? c.mix(0.92) : c.mix(0.1);
    const ptfeMat = ext(new THREE.MeshBasicMaterial({ color: ptfeCol }), 1);
    const ptfeEdge = ext(new THREE.LineBasicMaterial({ color: c.mix(0.55) }), 0.9);
    const clamp1 = (x: number, y: number, z: number, sx: number, sz: number) => {
      const g = new THREE.BoxGeometry(sx, 0.07, sz);
      const m = new THREE.Mesh(g, ptfeMat);
      m.position.set(x, y, z);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(g), ptfeEdge);
      e.position.copy(m.position);
      extGroup.add(m, e);
    };
    for (const cx of [AX, BX]) {
      clamp1(cx, Y7, HZ + CS / 2 + 0.035, 0.07, 0.07);
      clamp1(cx, Y7, HZ - CS / 2 - 0.035, 0.07, 0.07);
    }
    clamp1(AX - CS / 2 - 0.035, Y7, HZ, 0.07, 0.07);
    clamp1(BX + CS / 2 + 0.035, Y7, HZ, 0.07, 0.07);
    // Ge light-detector wafers above each crystal (0.3 mm, drawn a little thicker)
    const wafGeo = new THREE.BoxGeometry(CS, 0.014, CS);
    const waferCol = c.mix(0.55);
    const mkWafer = (x: number) => {
      const m = new THREE.MeshBasicMaterial({ color: waferCol, transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.Mesh(wafGeo, m);
      mesh.position.set(x, Y7 + CS / 2 + 0.085, HZ);
      const em = ext(new THREE.LineBasicMaterial({ color: c.mix(0.6) }), 0.9);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(wafGeo), em);
      e.position.copy(mesh.position);
      extGroup.add(mesh, e);
      return m;
    };
    const wafA = mkWafer(AX);
    const wafB = mkWafer(BX);
    // sensor chip 3x3x1 mm on the front face of crystal A, two wire bonds to the frame
    const chipMat = ext(new THREE.MeshBasicMaterial({ color: c.fg }), 1);
    const chip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.012), chipMat);
    const chipPos = new THREE.Vector3(AX + 0.04, Y7 - 0.06, HZ + CS / 2 + 0.006);
    chip.position.copy(chipPos);
    extGroup.add(chip);
    const wireMat = ext(new THREE.LineBasicMaterial({ color: c.mix(0.7) }), 1);
    for (const dx of [-0.008, 0.008]) {
      const pts = [new THREE.Vector3(chipPos.x + dx, chipPos.y + 0.012, chipPos.z + 0.006), new THREE.Vector3(chipPos.x + dx * 3, chipPos.y + 0.09, HZ + fz + 0.02), new THREE.Vector3(chipPos.x + dx * 4, Y7, HZ + fz)];
      extGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    }

    // ---------------- event objects ----------------
    const evGroup = new THREE.Group();
    detail.add(evGroup);
    const P0 = new THREE.Vector3(AX - 0.04, Y7 + 0.02, HZ + 0.02);
    const trackPts = (seed: number, lenMeV: number, o: THREE.Vector3 = P0): THREE.Vector3[] => {
      const r = mulberry32(seed);
      const total = 0.5 * lenMeV * 3 * 0.14; // ~3.5 mm per 1.7 MeV, drawn x3
      let th0 = r() * Math.PI * 2;
      let ph = Math.acos(2 * r() - 1);
      const pts = [o.clone()];
      const n = 9;
      for (let i = 0; i < n; i++) {
        th0 += gaussian(r) * 0.4;
        ph += gaussian(r) * 0.3;
        const p = pts[pts.length - 1];
        pts.push(new THREE.Vector3(p.x + (total / n) * Math.sin(ph) * Math.cos(th0), p.y + (total / n) * Math.cos(ph), p.z + (total / n) * Math.sin(ph) * Math.sin(th0)));
      }
      return pts;
    };
    let tr1 = trackPts(12, 1.71);
    let tr2 = trackPts(31, 1.32);
    const trackMat = new THREE.LineBasicMaterial({ color: c.accent, transparent: true, opacity: 1 });
    const mkTrack = (pts: THREE.Vector3[]) => {
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const l = new THREE.Line(g, trackMat);
      l.frustumCulled = false;
      evGroup.add(l);
      return { g, pts, n: pts.length };
    };
    const t1 = mkTrack(tr1);
    const t2 = mkTrack(tr2);
    const atomGeo = new THREE.BufferGeometry().setFromPoints([P0]);
    const atomMat = new THREE.PointsMaterial({ color: c.fg, size: 6, sizeAttenuation: false, transparent: true, opacity: 1 });
    evGroup.add(new THREE.Points(atomGeo, atomMat));
    const NPH = 30;
    const phDir: THREE.Vector3[] = [];
    const phStart: number[] = [];
    const phTarget: THREE.Vector3[] = [];
    const wafY = Y7 + CS / 2 + 0.085;
    for (let i = 0; i < NPH; i++) {
      phTarget.push(new THREE.Vector3(AX + (rnd() - 0.5) * CS * 0.9, wafY, HZ + (rnd() - 0.5) * CS * 0.9));
      phStart.push(rnd() * 0.45);
      phDir.push(new THREE.Vector3());
    }
    const phGeo = new THREE.BufferGeometry();
    phGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NPH * 3), 3));
    const phMat = new THREE.PointsMaterial({ color: c.accent2, size: 4, sizeAttenuation: false, transparent: true, opacity: dark ? 0.95 : 1, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending, depthWrite: false });
    const phPts = new THREE.Points(phGeo, phMat);
    phPts.frustumCulled = false;
    evGroup.add(phPts);
    // energy anchors
    const aE1 = st.hud.anchor(L('e1'), tr1[tr1.length - 1].toArray() as V3, { dx: 6, dy: -6, mono: true, color: th.accent });
    const aE2 = st.hud.anchor(L('e2'), tr2[tr2.length - 1].toArray() as V3, { dx: -6, dy: 8, mono: true, color: th.accent, align: 'right' });

    // ---------------- the reader's events (controls) ----------------
    const evRnd = mulberry32(555);
    let evSide: 0 | 1 = 0; // which crystal of the detailed floor holds the event
    let custom = false;
    const evX = () => (evSide ? BX : AX);
    const nf2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const placeEvent = (side: 0 | 1, seed1: number, seed2: number, e1: number) => {
      evSide = side;
      P0.set(evX() - 0.04, Y7 + 0.02, HZ + 0.02);
      const e2 = Q_MO / 1000 - e1;
      tr1 = trackPts(seed1, e1);
      tr2 = trackPts(seed2, e2);
      t1.g.setFromPoints(tr1);
      t2.g.setFromPoints(tr2);
      atomGeo.setFromPoints([P0]);
      for (let i = 0; i < NPH; i++) phTarget[i].set(evX() + (rnd() - 0.5) * CS * 0.9, wafY, HZ + (rnd() - 0.5) * CS * 0.9);
      aE1.pos = tr1[tr1.length - 1].toArray() as V3;
      aE2.pos = tr2[tr2.length - 1].toArray() as V3;
      aE1.el.textContent = `e₁ ${nf2(e1)} MeV`;
      aE2.el.textContent = `e₂ ${nf2(e2)} MeV`;
    };
    const canonicalEvent = () => {
      placeEvent(0, 12, 31, 1.71);
      aE1.el.textContent = L('e1');
      aE2.el.textContent = L('e2');
      custom = false;
    };
    // spectrum: events drawn from the schematic model (2nu + gamma + alpha), with a place in the array
    interface Pick {
      e: number;
      tower: number;
      floor: number;
      crystal: number;
    }
    let picks: Pick[] = [];
    const cdf = (() => {
      const n = 400;
      const acc: number[] = [];
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const E = ((i + 0.5) / n) * 4000;
        sum += (E < Q_MO ? two_nu(E) : 0) + gammaBg(E) + ALPHA_FLAT;
        acc.push(sum);
      }
      return acc.map((v) => v / sum);
    })();
    const drawEnergy = () => {
      const u = evRnd();
      let lo = 0;
      let hi = cdf.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (cdf[mid] < u) lo = mid + 1;
        else hi = mid;
      }
      return ((lo + evRnd()) / cdf.length) * 4000;
    };

    // ---------------- HUD ----------------
    const hud = st.hud;
    const hTop = hud.fixed('left:14px;top:12px;line-height:1.5');
    hTop.style.whiteSpace = 'pre';
    const hBot = hud.fixed('left:14px;bottom:10px;max-width:calc(100% - 28px);line-height:1.4');
    hBot.style.whiteSpace = 'normal';
    const hNote = hud.fixed('left:14px;bottom:34px;max-width:calc(100% - 28px);line-height:1.4');
    hNote.style.whiteSpace = 'normal';
    const topText: Record<St, string> = {
      tower: `${nf0(1596)} ${L('crystalsName')}\n${L('mass100')}\n10 mK`,
      crystal: L('crystalNums'),
      event: `${L('eSum')}`,
      spectrum: '',
      'light-heat': '',
    };
    const botText: Record<St, string> = {
      tower: L('geomNote'),
      crystal: L('geomNote'),
      event: L('hypo') + ' · ' + L('enlarged'),
      spectrum: '',
      'light-heat': '',
    };
    // the note sits above the (possibly two-line) caption, whatever the width
    const layoutNote = () => {
      hNote.style.bottom = `${(hBot.offsetHeight || 20) + 16}px`;
    };
    const noteText: Record<St, string> = { tower: '', crystal: L('heatCap'), event: '', spectrum: '', 'light-heat': '' };
    const stageLab = STAGES.map((s, i) => {
      const y = 4.9 - i * 1.55;
      const a = hud.anchor(s.name, [s.r, y, 0], { dx: 8, dy: [0, 0, 0, -6, 4, 9][i] ?? 0, mono: true }); // staggered so the three coldest labels do not overlap
      return a;
    });
    const stageDots = new THREE.Points(new THREE.BufferGeometry().setFromPoints(STAGES.map((s, i) => new THREE.Vector3(s.r, 4.9 - i * 1.55, 0))), new THREE.PointsMaterial({ color: c.fg, size: 5, sizeAttenuation: false, transparent: true, opacity: 0.8 }));
    shellGroup.add(stageDots);
    const aLead = hud.anchor(L('lead'), [LEAD.r1 - 0.6, -LEAD.h / 2 + 0.2, 0], { dx: -6, dy: 2, align: 'right' });
    const aT1x = hud.anchor(L('towerLabel'), [HX + 0.3, yFloor(NFLOOR - 1) + 0.5, HZ], { dx: 10, dy: -6, color: th.accent });
    const aChip = hud.anchor(L('cupidSensor'), [chipPos.x + 0.02, chipPos.y, chipPos.z + 0.01], { dx: 12, dy: 22, color: th.accent });
    const aWafer = hud.anchor(L('geWafer'), [AX - 0.22, Y7 + CS / 2 + 0.085, HZ + 0.22], { dx: -10, dy: -6, align: 'right' });
    const aCrys = hud.anchor(L('crystalLbl'), [BX + 0.2, Y7 - 0.25, HZ + CS / 2], { dx: 12, dy: 6 });
    const anchors = {
      tower: [...stageLab, aLead],
      crystal: [aChip, aWafer, aCrys],
      event: [aE1, aE2],
    };
    const aT1 = aT1x;
    const allAnch = [...stageLab, aLead, aT1, aChip, aWafer, aCrys, aE1, aE2];
    const targetAlpha = (s: St) => {
      const list = s === 'tower' ? (narrow() ? anchors.tower : [...anchors.tower, aT1]) : s === 'crystal' ? (narrow() ? [aChip, aWafer] : anchors.crystal) : s === 'event' ? anchors.event : [];
      return (a: (typeof allAnch)[number]) => (list.includes(a) ? 0.95 : 0);
    };

    // ---------------- overlay canvas (2D plots over the 3D view) ----------------
    ovCanvas = document.createElement('canvas');
    ovCanvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
    ctx.container.appendChild(ovCanvas);
    const og = ovCanvas.getContext('2d')!;

    // light-heat events
    const N_BG = Math.round(1500 * ctx.quality);
    interface Ev {
      e: number;
      l: number;
      alpha: boolean;
      roi?: boolean;
      u: number;
    }
    const evs: Ev[] = [];
    const lightOf = (e: number, alpha: boolean) => {
      const base = 0.0008 * e * (alpha ? 0.2 : 1);
      return Math.max(0.02, base + gaussian(rnd) * (0.05 + 0.06 * base));
    };
    for (let i = 0; i < N_BG; i++) {
      const r = rnd();
      let e = r < 0.62 ? -700 * Math.log(1 - rnd() * 0.97) : r < 0.9 ? 200 + rnd() * 2415 : 2615 + gaussian(rnd) * 6;
      e = clamp(e, 60, 2640);
      evs.push({ e, l: lightOf(e, false), alpha: false, u: rnd() });
    }
    const N_A = Math.round(120 * ctx.quality);
    for (let i = 0; i < N_A; i++) {
      const e = 5304 + gaussian(rnd) * 14;
      evs.push({ e, l: lightOf(e, true), alpha: true, u: rnd() });
    }
    for (let i = 0; i < Math.round(110 * ctx.quality); i++) {
      const e = 3900 + rnd() * 2000;
      evs.push({ e, l: lightOf(e, true), alpha: true, u: rnd() });
    }
    for (let i = 0; i < Math.round(110 * ctx.quality); i++) {
      const e = 600 + rnd() * 4600;
      evs.push({ e, l: lightOf(e, true), alpha: true, u: rnd() });
    }
    for (let i = 0; i < 6; i++) {
      const e = Q_MO + (rnd() - 0.5) * 80;
      evs.push({ e, l: lightOf(e, true), alpha: true, roi: true, u: rnd() });
    }
    evs.sort((a, b) => a.u - b.u);
    const ROI_W = 45;

    const plotArea = (): Rect => {
      const w = st.size.w;
      const hh = st.size.h;
      const left = narrow() ? 40 : 56;
      return { x: left, y: narrow() ? 52 : 58, w: w - left - 18, h: hh - (narrow() ? 52 : 58) - (narrow() ? 74 : 78) };
    };
    const text = (s: string, x: number, y: number, o: { al?: 'left' | 'center' | 'right'; c?: string; a?: number; size?: number } = {}) => {
      og.save();
      og.globalAlpha = o.a ?? 0.85;
      og.fillStyle = o.c ?? th.fg;
      drawRichLabel(og, s, x, y, { size: o.size ?? 12, align: o.al ?? 'left', baseline: 'middle', color: o.c ?? th.fg });
      og.restore();
    };

    const drawEventStrip = (sw: number) => {
      const w = st.size.w;
      const hh = st.size.h;
      const sh = clamp(hh * 0.28, 84, 150);
      const bottom = hh - 44;
      const R: Rect = { x: narrow() ? 38 : 52, y: bottom - sh + 12, w: w - (narrow() ? 38 : 52) - 18, h: sh - 44 };
      og.save();
      og.globalAlpha = 0.86;
      og.fillStyle = th.bg;
      og.fillRect(0, bottom - sh - 4, w, sh + 6);
      og.restore();
      const p = plot(og, ctx, R, { min: 0, max: 500, label: L('timeAxis'), ticks: [0, 100, 200, 300, 400, 500].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 1.05, ticks: [] });
      p.axes();
      const n = Math.round(sw * 160);
      const pts = (f: (t: number) => number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [(500 * i) / 160, f((500 * i) / 160)] as [number, number]);
      p.path(pts(heatAt), { color: th.accent, width: 1.8 });
      p.path(pts(lightAt), { color: th.accent2, width: 1.8 });
      if (sw > 0.02 && sw < 0.999) {
        const x = p.X(500 * sw);
        og.save();
        og.strokeStyle = th.fg;
        og.globalAlpha = 0.3;
        og.setLineDash([2, 3]);
        og.beginPath();
        og.moveTo(x, R.y);
        og.lineTo(x, R.y + R.h);
        og.stroke();
        og.restore();
      }
      p.text(500, 0.95, L('heatTrace'), { color: th.accent, align: 'right' });
      p.text(500, 0.6, L('lightTrace'), { color: th.accent2, align: 'right' });
      void sw;
    };

    const drawSpectrum = (u: number) => {
      const R = plotArea();
      const p = plot(og, ctx, R, { min: 0, max: 4000, label: L('sumAxis'), ticks: [0, 1000, 2000, 3000, 4000].map((v) => ({ v, label: nf0(v) })) }, { min: Y_MIN, max: Y_MAX, log: true, label: L('countsAxis'), ticks: [] });
      p.axes();
      const phase = (a: number, b: number) => smooth(a, b, ts);
      const rev = ctx.reducedMotion ? [1, 1, 1, 1, 1] : [phase(0, 1.1), phase(1, 2.2), phase(2.1, 3.1), phase(3, 4.1), phase(4, 4.8)];
      void u;
      const clipY = (v: number) => Math.max(Y_MIN, v);
      // 2nu continuum
      og.save();
      og.globalAlpha = 0.12 * rev[0];
      og.fillStyle = th.fg;
      og.beginPath();
      og.moveTo(p.X(0), p.Y(Y_MIN));
      for (let i = 0; i <= 200; i++) {
        const E = (i / 200) * Q_MO;
        if (E / Q_MO > rev[0]) break;
        og.lineTo(p.X(E), p.Y(clipY(two_nu(E))));
      }
      og.lineTo(p.X(Math.min(Q_MO, rev[0] * Q_MO)), p.Y(Y_MIN));
      og.fill();
      og.restore();
      p.curve((E) => clipY(E > Q_MO ? 0 : two_nu(E)), { color: th.fg, width: 1.5, progress: rev[0] * (Q_MO / 4000) }, 300);
      // gamma background
      p.curve(gammaBg, { color: th.fg, width: 1.2, alpha: 0.4, progress: rev[1] }, 800);
      // degraded alphas
      p.curve(() => ALPHA_FLAT, { color: th.fg, width: 1.2, alpha: 0.45, dash: [5, 4], progress: rev[2] }, 8);
      // ROI strip and the 0nu line (widths exaggerated)
      if (rev[3] > 0.01) {
        const xq = p.X(Q_MO);
        og.save();
        og.globalAlpha = 0.14 * rev[3];
        og.fillStyle = th.accent;
        og.fillRect(xq - 4, R.y, 8, R.h);
        og.globalAlpha = rev[3];
        og.strokeStyle = th.accent;
        og.lineWidth = 1.8;
        const ytop = p.Y(Y_MIN * Math.pow(Y_MAX / Y_MIN, 0.62 * rev[3]));
        og.beginPath();
        og.moveTo(xq, p.Y(Y_MIN));
        og.lineTo(xq, ytop);
        og.stroke();
        og.restore();
      }
      if (rev[4] > 0.01) {
        og.save();
        og.globalAlpha = rev[4];
        const xt = p.X(2615);
        text('${}^{208}$Tl 2615 keV', xt - 4, narrow() ? p.Y(Y_MIN * Math.pow(Y_MAX / Y_MIN, 0.42)) : p.Y(gammaBg(2615) * 1.7) - 8, { al: 'right', a: 0.85 });
        if (!narrow()) text('${}^{40}$K 1461', p.X(1461) + 5, p.Y(gammaBg(1461) * 1.35) - 6, { al: 'left', a: 0.8 });
        if (!narrow()) text(L('gammaLbl'), p.X(300), p.Y(gammaBg(300)) - 22, { al: 'left', a: 0.75 });
        if (narrow()) text(L('twoNuLbl'), p.X(60), p.Y(Y_MIN * Math.pow(Y_MAX / Y_MIN, 0.92)), { al: 'left', a: 0.85 });
        else text(L('twoNuLbl'), p.X(1300), p.Y(two_nu(1300)) - 14, { al: 'left', a: 0.85 });
        text(L('alphaLbl'), narrow() ? p.X(4000) : p.X(3200), p.Y(ALPHA_FLAT) + 12, { al: narrow() ? 'right' : 'left', a: 0.75 });
        text(L('zeroNuLbl'), p.X(Q_MO) - 8, p.Y(Y_MIN * Math.pow(Y_MAX / Y_MIN, 0.64)) - 14, { al: narrow() ? 'right' : 'center', c: th.accent, a: 1 });
        text('Q = 3034 keV', p.X(Q_MO) - 8, p.Y(Y_MIN * Math.pow(Y_MAX / Y_MIN, 0.64)) + 1, { al: narrow() ? 'right' : 'center', c: th.accent, a: 0.95 });
        if (!narrow()) text(L('roiLbl'), p.X(Q_MO) + 7, p.Y(Y_MIN * Math.pow(Y_MAX / Y_MIN, 0.2)) - 10, { al: 'left', a: 0.75 });
        // Ge Q-value tick
        const xg = p.X(2039);
        og.strokeStyle = th.fg;
        og.globalAlpha = 0.5 * rev[4];
        og.setLineDash([3, 3]);
        og.beginPath();
        og.moveTo(xg, p.Y(Y_MIN));
        og.lineTo(xg, p.Y(gammaBg(2039)));
        og.stroke();
        og.restore();
        text(narrow() ? L('geQS') : L('geQ'), xg + (narrow() ? -4 : 4), p.Y(Y_MIN * Math.pow(Y_MAX / Y_MIN, narrow() ? 0.3 : 0.04)) - (narrow() ? 0 : 24), { al: narrow() ? 'right' : 'left', a: 0.8 });
        text(L('schematic'), R.x + R.w / 2, R.y - 22, { al: 'center', a: 0.7 });
      }
      // the reader's events: one tick each on the energy axis, the last one named
      if (picks.length) {
        og.save();
        og.strokeStyle = th.accent2;
        og.lineWidth = 1.6;
        picks.forEach((pk, i) => {
          og.globalAlpha = i === picks.length - 1 ? 1 : 0.55;
          og.beginPath();
          og.moveTo(p.X(pk.e), R.y + R.h);
          og.lineTo(p.X(pk.e), R.y + R.h - (i === picks.length - 1 ? 22 : 12));
          og.stroke();
        });
        og.restore();
        const lp = picks[picks.length - 1];
        const where = L('evWhere').replace('{t}', String(lp.tower)).replace('{f}', String(lp.floor)).replace('{c}', String(lp.crystal));
        text(`E = ${nf0(lp.e)} keV`, narrow() ? R.x + 8 : R.x + 12, R.y + 12, { al: 'left', c: th.accent2, a: 1 });
        text(where, narrow() ? R.x + 8 : R.x + 12, R.y + 28, { al: 'left', a: 0.85 });
      }
    };

    const drawLightHeat = () => {
      const R = plotArea();
      const p = plot(og, ctx, R, { min: 0, max: 6000, label: L('heatAxis'), ticks: [0, 1000, 2000, 3000, 4000, 5000, 6000].filter((_, i) => !narrow() || i % 2 === 0).map((v) => ({ v, label: nf0(v) })) }, { min: 0, max: 6, label: L('lightAxis'), ticks: [0, 2, 4, 6].map((v) => ({ v, label: String(v) })) });
      p.axes();
      const shown = ctx.reducedMotion ? evs.length : Math.floor(evs.length * smooth(0.1, 2.4, ts));
      const crossA = ctx.reducedMotion ? 1 : smooth(3, 3.8, ts);
      const roiA = ctx.reducedMotion ? 1 : smooth(2.4, 3.2, ts);
      // ROI strip (widened)
      const xa = p.X(Q_MO - ROI_W);
      const xb = p.X(Q_MO + ROI_W);
      og.save();
      og.globalAlpha = 0.1 * roiA;
      og.fillStyle = th.accent;
      og.fillRect(xa, R.y, xb - xa, R.h);
      og.strokeStyle = th.accent;
      og.globalAlpha = 0.7 * roiA;
      og.setLineDash([3, 3]);
      og.strokeRect(xa, R.y, xb - xa, R.h);
      og.restore();
      for (let i = 0; i < shown; i++) {
        const e = evs[i];
        if (e.e > 6000 || e.l > 6) continue;
        const x = p.X(e.e);
        const y = p.Y(e.l);
        og.save();
        if (e.roi && crossA > 0.01) {
          og.globalAlpha = crossA;
          og.strokeStyle = th.fg;
          og.lineWidth = 1.5;
          og.beginPath();
          og.moveTo(x - 4, y - 4);
          og.lineTo(x + 4, y + 4);
          og.moveTo(x - 4, y + 4);
          og.lineTo(x + 4, y - 4);
          og.stroke();
          og.restore();
          continue;
        }
        og.globalAlpha = e.alpha ? 0.7 : 0.5;
        og.fillStyle = e.alpha ? th.fg : th.accent2;
        og.beginPath();
        og.arc(x, y, 1.6, 0, Math.PI * 2);
        og.fill();
        og.restore();
      }
      const lab = smooth(1.6, 2.4, ts);
      og.save();
      og.globalAlpha = lab;
      text(L('bgBand'), p.X(2900), p.Y(0.0008 * 2900) - 22, { al: 'left', c: th.accent2, a: 1 });
      text(L('alphaBand'), p.X(5900), p.Y(0.00016 * 5900) - 22, { al: 'right', a: 0.9 });
      og.restore();
      og.save();
      og.globalAlpha = crossA;
      text(L('rejected'), xb + 6, p.Y(0.9), { al: 'left', a: 0.95 });
      og.restore();
      text(L('simulated'), R.x + R.w / 2, R.y - 22, { al: 'center', a: 0.7 });
      text(L('rejection'), R.x + 6, R.y + R.h + 52, { al: 'left', a: 0.9, size: 12 });
    };

    const drawAmore = (a: number) => {
      if (a <= 0.01) return;
      const w = st.size.w;
      const bw = narrow() ? 54 : 74;
      const gap = narrow() ? 10 : 20;
      const x0 = w - 14 - 3 * bw - 2 * gap;
      const y0 = narrow() ? 96 : 92;
      og.save();
      og.globalAlpha = a;
      og.fillStyle = th.bg;
      og.globalAlpha = 0.8 * a;
      const ttl = L('amoreTitle');
      const ci = ttl.indexOf(': ');
      const two = narrow() && ci > 0;
      og.fillRect(x0 - 8, y0 - (two ? 40 : 26), 3 * bw + 2 * gap + 16, two ? 92 : 78);
      og.globalAlpha = a;
      if (two) {
        text(ttl.slice(0, ci + 1), x0, y0 - 28, { al: 'left', a: 0.95 });
        text(ttl.slice(ci + 2), x0, y0 - 13, { al: 'left', a: 0.95 });
      } else text(ttl, x0, y0 - 14, { al: 'left', a: 0.95 });
      const names = [L('goldFilm'), 'MMC', 'SQUID'];
      names.forEach((n, i) => {
        const x = x0 + i * (bw + gap);
        og.strokeStyle = th.fg;
        og.globalAlpha = 0.8 * a;
        og.lineWidth = 1.2;
        og.strokeRect(x, y0, bw, 26);
        og.fillStyle = th.accent;
        og.globalAlpha = 0.12 * a;
        og.fillRect(x, y0, bw, 26);
        og.globalAlpha = a;
        text(n, x + bw / 2, y0 + 13, { al: 'center', a: 0.9 });
        if (i < 2) {
          og.strokeStyle = th.fg;
          og.globalAlpha = 0.7 * a;
          og.beginPath();
          og.moveTo(x + bw + 2, y0 + 13);
          og.lineTo(x + bw + gap - 2, y0 + 13);
          og.stroke();
        }
      });
      og.restore();
    };

    // ---------------- per-frame ----------------
    const heatNow = () => {
      if (state !== 'event') return 0;
      const sw = ctx.reducedMotion ? 1 : clamp((ts - 0.6) / 2.6);
      return heatAt(500 * sw);
    };
    const lightNow = () => {
      if (state !== 'event') return 0;
      const sw = ctx.reducedMotion ? 1 : clamp((ts - 0.6) / 2.6);
      return lightAt(500 * sw);
    };
    const tmpV = new THREE.Vector3();
    const update = () => {
      // opacities from levels
      matOthF.opacity = OP.othF * lv.oth;
      matOthE.opacity = OP.othE * lv.oth;
      matHiF.opacity = OP.hiF * lv.hi;
      const detFace = state === 'event' ? 0.08 + 0.6 * heatNow() : OP.hiF * Math.max(lv.hi, state === 'light-heat' || state === 'crystal' ? 0.7 : 0);
      const quiet = OP.hiF * Math.max(0.5, lv.hi) * (state === 'event' ? 0.4 : 1);
      (cA.material as THREE.MeshBasicMaterial).opacity = evSide === 0 || state !== 'event' ? detFace : quiet;
      (cB.material as THREE.MeshBasicMaterial).opacity = evSide === 1 && state === 'event' ? detFace : quiet;
      matDetE.opacity = OP.hiE * Math.max(0.25, lv.hi) * (state === 'event' ? 0.8 : 1);
      matHiE.opacity = OP.hiE * lv.hi;
      shellMats.forEach((m, i) => {
        const base = i < shellMats.length - 1 ? ((m as THREE.LineBasicMaterial).type === 'LineBasicMaterial' ? OP.ring : OP.shell) : 0.2;
        m.opacity = Math.min(1, base * lv.shell) * (m === leadMat ? 1 : 1);
      });
      (stageDots.material as THREE.PointsMaterial).opacity = 0.8 * lv.shell;
      shellGroup.visible = lv.shell > 0.01;
      extMats.forEach((m) => {
        m.opacity = ((m as unknown as { _b: number })._b ?? 1) * lv.ext;
      });
      extGroup.visible = lv.ext > 0.01;
      // wafers
      const evTint = state === 'event' ? lightNow() / 0.8 : 0;
      const tintA = state === 'light-heat' ? 0.95 : evSide === 0 ? evTint : 0;
      const tintB = state === 'light-heat' ? 0.15 : evSide === 1 ? evTint : 0;
      const setW = (m: THREE.MeshBasicMaterial, t: number) => {
        m.color.copy(waferCol).lerp(c.accent2, clamp(t));
        m.opacity = lv.ext * (0.32 + 0.6 * clamp(t));
      };
      setW(wafA, tintA);
      setW(wafB, tintB);
      // event objects
      evGroup.visible = lv.ev > 0.01;
      trackMat.opacity = lv.ev;
      atomMat.opacity = lv.ev;
      const gr = ctx.reducedMotion ? 1 : clamp(ts / 0.6);
      t1.g.setDrawRange(0, Math.max(0, Math.round(gr * (t1.n - 1)) + 1));
      t2.g.setDrawRange(0, Math.max(0, Math.round(gr * (t2.n - 1)) + 1));
      const pa = phGeo.getAttribute('position') as THREE.BufferAttribute;
      let vis = 0;
      for (let i = 0; i < NPH; i++) {
        const t = ts - 0.5 - phStart[i];
        const f = clamp(t / 0.75);
        const gone = ctx.reducedMotion || (t > 0.75);
        if (gone || t < 0) tmpV.set(0, -99, 0);
        else {
          tmpV.copy(P0).lerp(phTarget[i], f);
          vis++;
        }
        pa.setXYZ(i, tmpV.x, tmpV.y, tmpV.z);
      }
      pa.needsUpdate = true;
      phMat.opacity = lv.ev * (dark ? 0.95 : 1);
      void vis;
      // HUD
      const al = (v: number, n: number) => v * n;
      void al;
      const ta = targetAlpha(state);
      allAnch.forEach((a) => {
        const k = ta(a) * lv.lab;
        a.alpha = k;
      });
      aE1.alpha = state === 'event' ? clamp((ts - 0.5) / 0.4) * lv.ev : 0;
      aE2.alpha = aE1.alpha;
      hTop.style.opacity = '1';
      hBot.style.opacity = state === 'spectrum' || state === 'light-heat' ? '0' : '1';
      hNote.style.opacity = hNote.textContent ? '1' : '0';
    };

    const overlay = () => {
      const w = st.size.w;
      const hh = st.size.h;
      const dpr = dprCap();
      if (ovCanvas.width !== Math.round(w * dpr) || ovCanvas.height !== Math.round(hh * dpr)) {
        ovCanvas.width = Math.round(w * dpr);
        ovCanvas.height = Math.round(hh * dpr);
      }
      og.setTransform(1, 0, 0, 1, 0, 0);
      og.clearRect(0, 0, ovCanvas.width, ovCanvas.height);
      og.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (lv.dim > 0.01) {
        og.save();
        og.globalAlpha = 0.84 * lv.dim;
        og.fillStyle = th.bg;
        og.fillRect(0, 0, w, hh);
        og.restore();
      }
      og.save();
      if (state === 'spectrum') {
        og.globalAlpha = lv.dim;
        drawSpectrum(1);
      } else if (state === 'light-heat') {
        og.globalAlpha = lv.dim;
        drawLightHeat();
      } else if (state === 'event') {
        const sw = ctx.reducedMotion ? 1 : clamp((ts - 0.6) / 2.6);
        drawEventStrip(sw);
      } else if (state === 'crystal') {
        drawAmore(lv.ext);
      }
      og.restore();
    };
    drawOverlay = overlay;

    tickFn = (dt) => {
      ts = ctx.reducedMotion ? 1e3 : ts + dt;
      let moving = false;
      const tg = TG[state];
      for (const k of Object.keys(tg) as (keyof Lv)[]) {
        if (dt <= 0) continue;
        lv[k] = approach(lv[k], tg[k], dt, 0.35);
        if (Math.abs(lv[k] - tg[k]) > 1e-3) moving = true;
        else lv[k] = tg[k];
      }
      update();
      overlay();
      const timed = state === 'event' ? ts < 3.4 : state === 'spectrum' ? ts < 5.0 : state === 'light-heat' ? ts < 4.0 : false;
      return moving || timed || dt <= 0;
    };

    // ---------------- in-figure control (event, spectrum) ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const againCtl = ui.button(L('ctl.newEvent'), () => {
      if (state === 'event') {
        const side: 0 | 1 = evRnd() < 0.5 ? 0 : 1;
        placeEvent(side, 1 + Math.floor(evRnd() * 1e6), 1 + Math.floor(evRnd() * 1e6), (0.2 + 0.6 * evRnd()) * (Q_MO / 1000));
        custom = true;
        ts = ctx.reducedMotion ? 1e3 : 0; // replay: tracks, photons, heat and light
        st.orbit.goTo({ ...POSES.event, target: [evX(), Y7 - 0.05, HZ] });
      } else if (state === 'spectrum') {
        picks.push({ e: drawEnergy(), tower: 1 + Math.floor(evRnd() * NTOWER), floor: 1 + Math.floor(evRnd() * NFLOOR), crystal: 1 + Math.floor(evRnd() * 2) });
        if (picks.length > 40) picks.shift();
      }
    });

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      if (custom) canonicalEvent();
      picks = [];
      ui.only(s === 'event' || s === 'spectrum' ? [againCtl] : []);
      if (immediate || ctx.reducedMotion) Object.assign(lv, TG[s]);
      st.orbit.goTo(POSES[s], immediate);
      hTop.textContent = topText[s];
      hBot.textContent = botText[s];
      hNote.textContent = noteText[s];
      if (s === 'tower') hNote.textContent = '';
      layoutNote();
      update();
      overlay();
      st.render();
      st.wake();
    };
    apply('tower', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, hh) {
        st.resize(w, hh);
        ui.resize(w, hh);
        layoutNote();
        overlay();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ovCanvas.remove();
        st.dispose();
      },
    };
  },
};
export default mod;
void CRYSTAL_G;
