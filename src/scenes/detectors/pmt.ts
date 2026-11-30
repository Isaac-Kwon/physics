/**
 * det.pmt — inside a photomultiplier tube, as a rotatable 3D figure: one photon frees one photoelectron, the focusing
 * electrode brings it to the first dynode, and the electron bunch hops from dynode to dynode in a zigzag, multiplying at
 * every stage, until about 10^6 electrons reach the anode. The textbook draws this in 2D; here the reader can turn the tube
 * and see that the dynodes are curved sheets with a width, and that the bunch spreads across that width.
 *
 * Tube (constants and sources in _pmt-model.ts: Hamamatsu "Photomultiplier Tubes — Basics and Applications", 4th ed.;
 *   PDG review "Particle detectors at accelerators", photon detectors; Knoll ch. 9): a 2-inch head-on tube, envelope Ø 51 mm,
 *   glass 110 mm long plus 10 mm of pins, drawn to scale. Flat entrance window (2 mm), bialkali photocathode on its inner
 *   face (Ø 46 mm effective). A funnel-shaped focusing electrode ends in an aperture plate in front of D1. Ten dynodes of the
 *   linear-focused type: cylindrical-section sheets (radius 5 mm, D1 6.5 mm; 16 mm wide, D1 20 mm) in two staggered rows
 *   facing each other, pitch 5.6 mm along the axis; the anode is a plate where an 11th dynode would sit. Two insulating
 *   support plates hold the chain; 14 pins in the glass stem, one lead per electrode.
 * Physics: QE 25 % (400 nm), collection efficiency 90 % at D1, delta = 4 (V_stage / 91 V)^0.75 with the HV divided equally
 *   over 11 gaps, G = delta^10 (= 4^10 ≈ 1.0 × 10^6 at 1000 V, DET.PMT_GAIN), so G ∝ V^7.5 and +10 % HV ≈ ×2 gain. "New photon"
 *   samples the cathode (QE), the collection (CE) or the chain: each stage Poisson(delta × electrons in), seeded (mulberry32),
 *   so single-photoelectron pulses differ from photon to photon by ≈ sqrt(1/(delta − 1)) ≈ 58 % (rms).
 * Exaggerated / thinned (also in the HUD notes):
 *   - electron paths are drawn as smooth curves (cubic from the cathode, quadratic between dynodes), not computed in the field;
 *   - electrons drawn per bunch: one per electron up to 16, then growing with log(count) to 120 at 4^10 (48 on low-quality devices); the labels give the real numbers;
 *   - time is slowed about 3 × 10^8 times (the real transit, cathode to anode, takes ≈ 25 ns, with ≈ 2 ns spread);
 *   - electrode shapes are schematic (after the linear-focused drawings in the Hamamatsu handbook), sized for the envelope;
 *     the lead wires are straight lines.
 * States: cathode, first, cascade, gain (fixed by the MDX).
 * Controls: New photon in every state; gain: high-voltage slider (700–1400 V). Leaving a state restores its canonical event.
 * Reduced motion: no animation; every hop is drawn as a path with its bunch half-way.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot, type Rect } from '../shared/plot';
import { dprCap } from '../../lib/device';
import { PMT, cascade, delta, gain, speSpread, vStage } from './_pmt-model';

const STATES = ['cathode', 'first', 'cascade', 'gain'] as const;
type St = (typeof STATES)[number];
const N = PMT.N_DYN;
const X_CATH = PMT.WIN_T; // photocathode on the inner face of the window
const R_IN = PMT.R_ENV - PMT.WALL;
const X_STEM = PMT.L_GLASS;
const X_AP = 32; // aperture plate of the focusing electrode
const R_AP = 3.8; // aperture hole radius
const R_AP_OUT = 9.5;
const DYN_X0 = 40; // D1
const DYN_DX = 5.6; // pitch along the axis
const ROW_Y = 4.2; // the two rows sit at y = ± ROW_Y (odd dynodes below, even above)
const BOW = 2.4; // how far a hop bulges towards the other row (drawing only)
// timeline (s)
const T_PH = 0.9; // photon travels in
const T_PE = 1.3; // photoelectron, cathode to D1
const T_HOP = 0.45; // one stage
const T_FLY = 0.4; // flight of one bunch
const T_JIT = 0.07; // spread of departure times within a bunch
const T_REST = 0.3; // a landed bunch stays this long
const tHop = (j: number) => T_PH + T_PE + (j - 1) * T_HOP; // departure of the bunch leaving D_j
const T_END = tHop(N) + T_FLY + T_JIT + 0.2;
const T_START: Record<St, number> = { cathode: 0, first: 0, cascade: T_PH + 0.5, gain: 0 };
const T_STOP: Record<St, number> = { cathode: T_PH + T_PE + 0.1, first: T_PH + T_PE + 0.1, cascade: T_END, gain: T_END };
const J_LAST: Record<St, number> = { cathode: 0, first: 0, cascade: N, gain: N };

const poseFrom = (dir: V3, radius: number, target: V3): OrbitPose => {
  const n = Math.hypot(...dir);
  return { az: Math.atan2(dir[0] / n, dir[2] / n), polar: Math.acos(clamp(dir[1] / n, -1, 1)), radius, target };
};
const POSES: Record<St, OrbitPose> = {
  cathode: poseFrom([-0.42, 0.28, 0.86], 215, [58, -2, 0]),
  first: poseFrom([-0.3, 0.22, 0.93], 100, [26, 0, 0]),
  cascade: poseFrom([0.04, 0.1, 1], 95, [68, 0, 0]),
  gain: poseFrom([0.62, 0.5, 0.6], 108, [70, 0, 0]),
};
// cathode points of the focusing fan (first): radius (mm), azimuth (deg); the last one is lost on the aperture plate
const FAN: [number, number][] = [[0, 0], [8, 90], [8, 250], [15, 30], [15, 160], [15, 290], [21, 75], [21, 200], [21, 330], [22.5, 120]];

interface Ev {
  y0: number;
  z0: number;
  emitted: boolean;
  collected: boolean;
  n: number[];
  sampled: boolean;
  show: boolean;
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const fInt = (v: number) => ctx.formatNumber(Math.round(v), { maximumFractionDigits: 0 });
    const fDec = (v: number, d: number) => ctx.formatNumber(v, { minimumFractionDigits: d, maximumFractionDigits: d });
    const sup = (e: number) => String(e).replace(/[-0-9]/g, (ch) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(ch)]);
    const sci = (v: number, compact = false) => {
      if (v < 1) return '0';
      let e = Math.floor(Math.log10(v));
      let m = Math.round((v / 10 ** e) * 10) / 10;
      if (m >= 10) {
        m /= 10;
        e++;
      }
      return compact ? `${fDec(m, 1)}×10${sup(e)}` : `${fDec(m, 1)} × 10${sup(e)}`;
    };
    const cnt = (v: number) => (v < 1e4 ? fInt(v) : sci(v, true));
    // electrons drawn per bunch: one per electron up to 16, then growing with log(count) up to CAP at 4^10,
    // so the drawn bunch keeps growing at every stage (the HUD labels give the real counts)
    const CAP = Math.max(48, Math.round(120 * ctx.quality));
    const nDraw = (n: number) => (n <= 16 ? Math.max(0, Math.round(n)) : Math.min(CAP, Math.round(16 + ((CAP - 16) * Math.log(n / 16)) / Math.log(4 ** 10 / 16))));

    // ---------------- state ----------------
    let state: St = 'cathode';
    let tr = 0; // time since the current event started
    let hv: number = PMT.HV_REF;
    let seedN = 0;
    const tally = { ph: 0, pe: 0, tried: 0, hit: 0 };
    const off = { x: 0, y: 0 };

    const st = await createStage3D(ctx, THREE, {
      pose: POSES.cathode,
      autoRotate: 0,
      tick(dt) {
        tr += dt;
        return frame(dt);
      },
    });
    const { scene, c, camera } = st;
    camera.near = 0.5;
    camera.far = 1500;
    camera.updateProjectionMatrix();
    scene.add(new THREE.AmbientLight(0xffffff, dark ? 0.7 : 0.8));
    const sun = new THREE.DirectionalLight(0xffffff, dark ? 0.75 : 0.6);
    sun.position.set(-40, 80, 60);
    scene.add(sun);
    const cAcc = c.accent.clone();
    const metal = c.mix(dark ? 0.45 : 0.52);
    const mkGeo = (a: number[]) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
      return g;
    };
    const ring = (x: number, r: number, seg = 64) => {
      const out: number[] = [];
      for (let q = 0; q < seg; q++) {
        const a0 = (q / seg) * Math.PI * 2;
        const a1 = ((q + 1) / seg) * Math.PI * 2;
        out.push(x, r * Math.cos(a0), r * Math.sin(a0), x, r * Math.cos(a1), r * Math.sin(a1));
      }
      return out;
    };
    const alongX = <G extends THREE.BufferGeometry>(g: G) => g.rotateZ(-Math.PI / 2) as G; // cylinder / lathe axis y -> x

    // ---------------- envelope, window, photocathode, stem, pins ----------------
    const glassCol = c.mix(dark ? 0.55 : 0.5);
    const glassMat = new THREE.MeshLambertMaterial({ color: glassCol, transparent: true, opacity: dark ? 0.07 : 0.09, side: THREE.DoubleSide, depthWrite: false });
    const env = new THREE.Mesh(alongX(new THREE.CylinderGeometry(PMT.R_ENV, PMT.R_ENV, X_STEM, 64, 1, true)), glassMat);
    env.position.x = X_STEM / 2;
    const winMat = new THREE.MeshLambertMaterial({ color: glassCol, transparent: true, opacity: dark ? 0.12 : 0.14, depthWrite: false });
    const win = new THREE.Mesh(alongX(new THREE.CylinderGeometry(PMT.R_ENV, PMT.R_ENV, PMT.WIN_T, 64)), winMat);
    win.position.x = PMT.WIN_T / 2;
    const cathCol = c.mix(dark ? 0.38 : 0.48).lerp(cAcc, 0.22);
    const cathMat = new THREE.MeshLambertMaterial({ color: cathCol, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const cath = new THREE.Mesh(new THREE.CircleGeometry(PMT.R_CATH, 64).rotateY(Math.PI / 2), cathMat);
    cath.position.x = X_CATH + 0.03;
    const stemMat = new THREE.MeshLambertMaterial({ color: glassCol, transparent: true, opacity: dark ? 0.16 : 0.2, depthWrite: false });
    const stem = new THREE.Mesh(alongX(new THREE.CylinderGeometry(PMT.R_ENV, PMT.R_ENV, 3, 64)), stemMat);
    stem.position.x = X_STEM - 1.5;
    const edgeMat = new THREE.LineBasicMaterial({ color: c.mix(dark ? 0.55 : 0.6), transparent: true, opacity: 0.7 });
    const edges = new THREE.LineSegments(mkGeo([...ring(0, PMT.R_ENV), ...ring(PMT.WIN_T, PMT.R_ENV), ...ring(X_STEM, PMT.R_ENV), ...ring(X_CATH + 0.05, PMT.R_CATH)]), edgeMat);
    scene.add(env, win, cath, stem, edges);
    // pins on a circle in the stem
    const R_PIN = 19;
    const pinPos: [number, number][] = Array.from({ length: PMT.N_PINS }, (_, i) => {
      const a = (i / PMT.N_PINS) * Math.PI * 2 + Math.PI / PMT.N_PINS;
      return [R_PIN * Math.sin(a), R_PIN * Math.cos(a)];
    });
    const pinMat = new THREE.MeshLambertMaterial({ color: metal });
    const pins = new THREE.InstancedMesh(alongX(new THREE.CylinderGeometry(0.5, 0.5, PMT.L_PINS + 3, 8)), pinMat, PMT.N_PINS);
    const m4 = new THREE.Matrix4();
    pinPos.forEach(([y, z], i) => pins.setMatrixAt(i, m4.makeTranslation(X_STEM + (PMT.L_PINS + 3) / 2 - 3, y, z)));
    scene.add(pins);

    // ---------------- focusing electrode (funnel + aperture plate) ----------------
    const focusMat = new THREE.MeshLambertMaterial({ color: metal, transparent: true, opacity: dark ? 0.22 : 0.26, side: THREE.DoubleSide, depthWrite: false });
    const coneR = (x: number) => 23.5 + ((R_AP_OUT - 23.5) * (x - 6)) / (X_AP - 6);
    const cone = new THREE.Mesh(alongX(new THREE.LatheGeometry([new THREE.Vector2(23.5, 6), new THREE.Vector2(R_AP_OUT, X_AP)], 64)), focusMat);
    // LatheGeometry revolves (r, y) about y; after rotateZ(-90°) y becomes +x and the old x becomes -y: same surface
    const apMat = new THREE.MeshLambertMaterial({ color: metal, transparent: true, opacity: dark ? 0.5 : 0.55, side: THREE.DoubleSide, depthWrite: false });
    const ap = new THREE.Mesh(new THREE.RingGeometry(R_AP, R_AP_OUT + 1.5, 48).rotateY(Math.PI / 2), apMat);
    ap.position.x = X_AP;
    const focusEdges = new THREE.LineSegments(mkGeo([...ring(6, 23.5), ...ring(X_AP, R_AP), ...ring(X_AP, R_AP_OUT + 1.5)]), edgeMat);
    scene.add(cone, ap, focusEdges);

    // ---------------- dynodes (cylindrical-section sheets), anode, supports ----------------
    const V2 = THREE.Vector2;
    const P = (k: number) => (k === 0 ? new V2(X_AP, 0) : new V2(DYN_X0 + (k - 1) * DYN_DX, k % 2 ? -ROW_Y : ROW_Y)); // k = N + 1: anode
    interface Dyn {
      c: THREE.Vector2;
      n: THREE.Vector2;
      R: number;
      a: number;
      phi0: number;
      W: number;
      mat: THREE.MeshLambertMaterial;
    }
    const dyn: Dyn[] = [];
    const dynG = new THREE.Group();
    scene.add(dynG);
    for (let k = 1; k <= N; k++) {
      const m = P(k);
      const n = P(k - 1).add(P(k + 1)).multiplyScalar(0.5).sub(m).normalize();
      const R = k === 1 ? 6.5 : 5;
      const a = (52 * Math.PI) / 180;
      const W = k === 1 ? 20 : 16;
      const cc = m.clone().addScaledVector(n, R);
      const phi0 = Math.atan2(-n.y, -n.x);
      const shp = new THREE.Shape();
      const seg = 20;
      for (let i = 0; i <= seg; i++) {
        const f = phi0 - a + (2 * a * i) / seg;
        if (i) shp.lineTo(cc.x + R * Math.cos(f), cc.y + R * Math.sin(f));
        else shp.moveTo(cc.x + R * Math.cos(f), cc.y + R * Math.sin(f));
      }
      for (let i = seg; i >= 0; i--) {
        const f = phi0 - a + (2 * a * i) / seg;
        shp.lineTo(cc.x + (R + 0.35) * Math.cos(f), cc.y + (R + 0.35) * Math.sin(f));
      }
      const mat = new THREE.MeshLambertMaterial({ color: metal.clone(), side: THREE.DoubleSide });
      dynG.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shp, { depth: W, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -W / 2), mat));
      dyn.push({ c: cc, n, R, a, phi0, W, mat });
    }
    const pA = P(N + 1);
    const anMat = new THREE.MeshLambertMaterial({ color: metal.clone() });
    const anode = new THREE.Mesh(new THREE.BoxGeometry(6, 0.4, 16), anMat);
    anode.position.set(pA.x, pA.y - 0.2, 0);
    dynG.add(anode);
    const ZS = 12; // support plates at z = ± ZS
    const supMat = new THREE.MeshLambertMaterial({ color: c.mix(dark ? 0.5 : 0.55), transparent: true, opacity: dark ? 0.1 : 0.12, side: THREE.DoubleSide, depthWrite: false });
    const supEdge: number[] = [];
    for (const z of [-ZS, ZS]) {
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(66, 22), supMat);
      sp.position.set(68, 0, z);
      dynG.add(sp);
      supEdge.push(35, -11, z, 101, -11, z, 101, -11, z, 101, 11, z, 101, 11, z, 35, 11, z, 35, 11, z, 35, -11, z);
    }
    const supLines = new THREE.LineSegments(mkGeo(supEdge), new THREE.LineBasicMaterial({ color: c.mix(0.5), transparent: true, opacity: 0.35 }));
    dynG.add(supLines);
    /** A point on the active (concave) face: k = 1..N dynode, N + 1 anode; s in [-1, 1] across the arc, z along the width. */
    const surf = (k: number, s: number, z: number, out = new THREE.Vector3()) => {
      if (k > N) return out.set(pA.x + s * 2.4, pA.y, z);
      const d = dyn[k - 1];
      const f = d.phi0 + s * d.a * 0.6;
      return out.set(d.c.x + d.R * Math.cos(f), d.c.y + d.R * Math.sin(f), z);
    };
    const halfW = (k: number) => (k > N ? 8 : dyn[k - 1].W / 2);
    // lead wires: each electrode to the nearest free pin
    const leadEnds: [number, number, number][] = [[X_CATH + 0.5, R_IN - 0.3, 0], [X_AP - 2, R_AP_OUT + 1.2, 0]];
    for (let k = 1; k <= N + 1; k++) {
      const p = surf(k, 0, 0);
      leadEnds.push([p.x, p.y + (k % 2 ? -1.5 : 1.5), k % 2 ? -halfW(k) : halfW(k)]);
    }
    const free = pinPos.map((_, i) => i);
    const leadPos: number[] = [];
    for (const [x, y, z] of leadEnds) {
      let best = 0;
      let bd = 1e9;
      free.forEach((pi, i) => {
        const d = Math.hypot(pinPos[pi][0] - y, pinPos[pi][1] - z);
        if (d < bd) {
          bd = d;
          best = i;
        }
      });
      const [py, pz] = pinPos[free.splice(best, 1)[0]];
      if (x < 10) leadPos.push(x, y, z, X_STEM - 14, y, z, X_STEM - 14, y, z, X_STEM - 3, py, pz); // cathode: along the wall
      else leadPos.push(x, y, z, X_STEM - 3, py, pz);
    }
    const leadMat = new THREE.LineBasicMaterial({ color: c.mix(0.5), transparent: true, opacity: 0.28 });
    scene.add(new THREE.LineSegments(mkGeo(leadPos), leadMat));

    // ---------------- dimension lines and scale bar ----------------
    const dimMat = new THREE.LineBasicMaterial({ color: th.fg, transparent: true, opacity: 0.55 });
    const XD = -6;
    const YL = -PMT.R_ENV - 6;
    const XE = X_STEM + PMT.L_PINS;
    const dims = new THREE.LineSegments(
      mkGeo([XD, -PMT.R_ENV, 0, XD, PMT.R_ENV, 0, XD - 1.5, -PMT.R_ENV, 0, XD + 1.5, -PMT.R_ENV, 0, XD - 1.5, PMT.R_ENV, 0, XD + 1.5, PMT.R_ENV, 0, 0, YL, 0, XE, YL, 0, 0, YL - 1.5, 0, 0, YL + 1.5, 0, XE, YL - 1.5, 0, XE, YL + 1.5, 0]),
      dimMat,
    );
    const YB = -14;
    const bar = new THREE.LineSegments(mkGeo([DYN_X0, YB, 0, DYN_X0 + 10, YB, 0, DYN_X0, YB - 0.8, 0, DYN_X0, YB + 0.8, 0, DYN_X0 + 10, YB - 0.8, 0, DYN_X0 + 10, YB + 0.8, 0]), dimMat);
    scene.add(dims, bar);

    // ---------------- photon, electrons, paths ----------------
    const wave: number[] = [];
    for (let i = 0; i <= 60; i++) wave.push(-16 + (16 * i) / 60, 0.9 * Math.sin((2 * Math.PI * (-16 + (16 * i) / 60)) / 2.6), 0);
    const photonMat = new THREE.LineBasicMaterial({ color: c.mix(dark ? 0.9 : 0.85), transparent: true });
    const photon = new THREE.Line(mkGeo(wave), photonMat);
    scene.add(photon);
    const dotTex = (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 32;
      const g = cv.getContext('2d')!;
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(16, 16, 13, 0, Math.PI * 2);
      g.fill();
      return new THREE.CanvasTexture(cv);
    })();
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
    const MAXP = 1 + N * CAP + FAN.length;
    const ePos = new Float32Array(MAXP * 3);
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
    const eMat = new THREE.PointsMaterial({ color: cAcc, size: 6, sizeAttenuation: false, map: dotTex, transparent: true, alphaTest: 0.3, depthWrite: false });
    const elec = new THREE.Points(eGeo, eMat);
    elec.frustumCulled = false;
    elec.renderOrder = 2;
    const missMat = new THREE.PointsMaterial({ color: th.fg, size: 10, sizeAttenuation: false, map: ringTex, transparent: true, alphaTest: 0.2, depthWrite: false });
    const miss = new THREE.Points(mkGeo([0, 0, 0]), missMat);
    miss.frustumCulled = false;
    scene.add(elec, miss);

    const trailMat = new THREE.LineBasicMaterial({ color: cAcc, transparent: true, opacity: dark ? 0.4 : 0.45 });
    const NS = 40; // points per drawn path
    const lineOf = (pts: THREE.Vector3[], mat: THREE.Material) => {
      const l = new THREE.Line(mkGeo(pts.flatMap((p) => [p.x, p.y, p.z])), mat);
      l.frustumCulled = false;
      scene.add(l);
      return l;
    };
    const setLine = (l: THREE.Line, pts: THREE.Vector3[]) => {
      const a = l.geometry.getAttribute('position') as THREE.BufferAttribute;
      pts.forEach((p, i) => a.setXYZ(i, p.x, p.y, p.z));
      a.needsUpdate = true;
      if (l.material instanceof THREE.LineDashedMaterial) l.computeLineDistances();
    };
    const progress = (l: THREE.Line, u: number) => l.geometry.setDrawRange(0, u <= 0 ? 0 : Math.max(2, Math.round((NS + 1) * clamp(u))));
    // photoelectron path from a cathode point: to D1 (collected) or onto the aperture plate (lost)
    const peCurve = (y0: number, z0: number, collected: boolean, s: number) => {
      const p0 = new THREE.Vector3(X_CATH + 0.1, y0, z0);
      const p1 = new THREE.Vector3(14, 0.72 * y0, 0.72 * z0);
      if (!collected) {
        const r = Math.hypot(y0, z0) || 1;
        const rr = (R_AP + R_AP_OUT) / 2 + 0.6;
        return new THREE.CubicBezierCurve3(p0, p1, new THREE.Vector3(24, 0.45 * y0, 0.45 * z0), new THREE.Vector3(X_AP - 0.15, (rr * y0) / r, (rr * z0) / r));
      }
      return new THREE.CubicBezierCurve3(p0, p1, new THREE.Vector3(X_AP - 2, 0.1 * y0 + 0.6, 0.1 * z0), surf(1, s, z0 * 0.25));
    };
    let peC = peCurve(9, 4, true, 0);
    const peTrail = lineOf(peC.getPoints(NS), trailMat);
    // central path of each hop (D_j -> D_j+1, D10 -> anode)
    const hopCtl = (j: number, p0: THREE.Vector3, p2: THREE.Vector3, out = new THREE.Vector3()) => {
      const n = dyn[j - 1].n;
      return out.copy(p0).add(p2).multiplyScalar(0.5).add(new THREE.Vector3(n.x * BOW, n.y * BOW, 0));
    };
    const hopTrails = Array.from({ length: N }, (_, i) => {
      const j = i + 1;
      const p0 = surf(j, 0, 0);
      const p2 = surf(j + 1, 0, 0);
      return lineOf(new THREE.QuadraticBezierCurve3(p0, hopCtl(j, p0, p2), p2).getPoints(NS), trailMat);
    });
    // focusing fan (first)
    const fanMat = new THREE.LineBasicMaterial({ color: c.mix(dark ? 0.6 : 0.5), transparent: true, opacity: 0.75 });
    const fanMissMat = new THREE.LineDashedMaterial({ color: c.mix(dark ? 0.6 : 0.5), dashSize: 1.4, gapSize: 1.1, transparent: true, opacity: 0.75 });
    const fan = FAN.map(([r, deg], i) => {
      const a = (deg * Math.PI) / 180;
      const lost = i === FAN.length - 1;
      const cv = peCurve(r * Math.cos(a), r * Math.sin(a), !lost, clamp((r * Math.cos(a)) / 23) * 0.9);
      const l = lineOf(cv.getPoints(NS), lost ? fanMissMat : fanMat);
      if (lost) l.computeLineDistances();
      return { cv, l, lost };
    });

    // ---------------- events ----------------
    // per drawn electron of bunch j: start (3), control (3), end (3), departure jitter (1)
    const spr = new Float32Array(N * CAP * 10);
    const drawn = new Array<number>(N + 1).fill(0);
    let ev: Ev;
    const tmpA = new THREE.Vector3();
    const tmpB = new THREE.Vector3();
    const tmpC = new THREE.Vector3();
    const setEvent = (e: Ev, seed: number) => {
      ev = e;
      const rnd = mulberry32(seed * 7 + 3);
      const sPe = clamp(e.y0 / 23) * 0.6;
      peC = peCurve(e.y0, e.z0, e.collected, sPe);
      setLine(peTrail, peC.getPoints(NS));
      // landing spots of the previous bunch (s, z), starting with the photoelectron on D1
      let prev: [number, number][] = [[sPe, e.z0 * 0.25]];
      for (let j = 1; j <= N; j++) {
        const dn = nDraw(e.n[j]);
        drawn[j] = dn;
        const spread = halfW(j + 1) * (0.25 + (0.6 * (j + 1)) / (N + 1));
        const land: [number, number][] = [];
        for (let i = 0; i < dn; i++) {
          const [ps, pz] = prev[i % prev.length];
          const s0 = clamp(ps + (rnd() - 0.5) * 0.3, -1, 1);
          const z0 = clamp(pz + (rnd() - 0.5) * 1.2, -halfW(j) * 0.9, halfW(j) * 0.9);
          const s1 = (rnd() * 2 - 1) * 0.9;
          const z1 = (rnd() * 2 - 1) * spread;
          surf(j, s0, z0, tmpA);
          surf(j + 1, s1, z1, tmpB);
          hopCtl(j, tmpA, tmpB, tmpC);
          spr.set([tmpA.x, tmpA.y, tmpA.z, tmpC.x, tmpC.y, tmpC.z, tmpB.x, tmpB.y, tmpB.z, rnd() * T_JIT], ((j - 1) * CAP + i) * 10);
          land.push([s1, z1]);
        }
        if (land.length) prev = land;
      }
      lastKey = '';
    };
    const canonical = (s: St): Ev => ({
      y0: 9,
      z0: 4,
      emitted: true,
      collected: true,
      n: cascade(delta(hv)),
      sampled: false,
      show: s !== 'first',
    });
    const newPhoton = () => {
      const seed = 101 + 7919 * ++seedN;
      const rnd = mulberry32(seed);
      const r = PMT.R_CATH * Math.sqrt(rnd());
      const a = rnd() * Math.PI * 2;
      const y0 = r * Math.cos(a);
      const z0 = r * Math.sin(a);
      const d = delta(hv);
      if (state === 'cathode') {
        const emitted = rnd() < PMT.QE;
        tally.ph++;
        if (emitted) tally.pe++;
        setEvent({ y0, z0, emitted, collected: true, n: cascade(d), sampled: true, show: true }, seed);
      } else if (state === 'first') {
        const collected = rnd() < PMT.CE;
        tally.tried++;
        if (collected) tally.hit++;
        setEvent({ y0, z0, emitted: true, collected, n: cascade(d), sampled: true, show: true }, seed);
      } else {
        setEvent({ y0, z0, emitted: true, collected: true, n: cascade(d, rnd), sampled: true, show: true }, seed);
      }
      tr = ctx.reducedMotion ? 1e3 : T_START[state];
    };

    // ---------------- HUD ----------------
    const hud = st.hud;
    const hTop = hud.fixed('left:14px;top:12px;line-height:1.55;white-space:normal;max-width:min(52%,360px)');
    const hNote = hud.fixed('left:14px;bottom:14px;line-height:1.4;white-space:normal;opacity:.8;font-size:11.5px');
    const an = (k: string, pos: V3, o: Parameters<typeof hud.anchor>[2] = {}) => hud.anchor(L(k), pos, o);
    const A_ = {
      window: an('window', [0, PMT.R_ENV, 0], { dx: -8, dy: -10, align: 'right' }),
      cathode: an('cathode', [X_CATH, -PMT.R_CATH * 0.55, 0], { dx: -10, align: 'right' }),
      envelope: an('envelope', [62, PMT.R_ENV, 0], { dy: -12, align: 'center' }),
      focus: an('focus', [16, coneR(16), 0], { dy: -12, align: 'center' }),
      dynodes: an('dynodes', [67, ROW_Y + 7, 0], { dy: -8, align: 'center' }),
      anode: an('anode', [pA.x, pA.y - 4, 0], { dy: 10, align: 'center' }),
      pins: an('pins', [XE, -R_PIN, 0], { dx: 8 }),
      d1: an('d1', [DYN_X0, -ROW_Y - 5, 0], { dy: 10, align: 'center' }),
      dia: hud.anchor(`Ø ${fInt(2 * PMT.R_ENV)} mm`, [XD, 0, 0], { dx: -8, align: 'right', mono: true }),
      len: hud.anchor(`${fInt(XE)} mm`, [XE / 2, YL, 0], { dy: 12, align: 'center', mono: true }),
      bar: hud.anchor(`${fInt(10)} mm`, [DYN_X0 + 5, YB, 0], { dy: 11, align: 'center', mono: true }),
    };
    type AK = keyof typeof A_;
    // electrons striking each dynode (1, delta, delta^2 …) and arriving at the anode (delta^10)
    const cntA = Array.from({ length: N + 1 }, (_, i) => {
      const k = i + 1;
      const up = k % 2 === 0;
      return hud.anchor('', [P(k).x, P(k).y + (up ? 3.2 : -3.2), 0], { dy: up ? -8 : 8, align: 'center', mono: true });
    });

    // ---------------- inset: G(HV) ----------------
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1';
    ctx.container.appendChild(cv);
    const g2 = cv.getContext('2d')!;
    const narrow = () => st.size.w < 600;
    const insetRect = (): Rect | null => {
      if (state !== 'gain') return null;
      const W = st.size.w;
      const H = st.size.h;
      if (narrow()) return { x: 8, y: H - 150, w: W - 16, h: 142 };
      const w = clamp(W * 0.3, 240, 300);
      return { x: W - w - 14, y: H - 196, w, h: 182 };
    };
    const drawInset = () => {
      const W = st.size.w;
      const H = st.size.h;
      const dpr = dprCap();
      const pw = Math.max(1, Math.round(W * dpr));
      const ph = Math.max(1, Math.round(H * dpr));
      if (cv.width !== pw || cv.height !== ph) {
        cv.width = pw;
        cv.height = ph;
      }
      g2.setTransform(1, 0, 0, 1, 0, 0);
      g2.clearRect(0, 0, pw, ph);
      const r = insetRect();
      if (!r) return;
      g2.setTransform(dpr, 0, 0, dpr, 0, 0);
      g2.save();
      g2.globalAlpha = 0.9;
      g2.fillStyle = th.bg;
      g2.fillRect(r.x, r.y, r.w, r.h);
      g2.globalAlpha = 0.22;
      g2.strokeStyle = th.fg;
      g2.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      g2.restore();
      const pr = { x: r.x + 46, y: r.y + 26, w: r.w - 62, h: r.h - 62 };
      const p = plot(
        g2,
        ctx,
        pr,
        { min: PMT.HV_MIN, max: PMT.HV_MAX, label: L('insetX'), ticks: [800, 1000, 1200, 1400].map((v) => ({ v, label: fInt(v) })) },
        { min: 1e4, max: 1e8, log: true, label: L('insetY') },
      );
      p.axes();
      p.hline(1e6, { dash: [3, 3], alpha: 0.35 });
      p.curve(gain, { color: th.accent, width: 2 });
      p.text(PMT.HV_MIN + 40, 3e7, '$G \\propto V^{7.5}$', { alpha: 0.85 });
      p.dot(hv, gain(hv), 4, th.accent);
    };

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const newCtl = ui.button(L('ctl.newPhoton'), newPhoton);
    const hvCtl = ui.slider(L('ctl.hv'), { min: PMT.HV_MIN, max: PMT.HV_MAX, step: 10, value: PMT.HV_REF, format: (v) => `${fInt(v)} V` }, (v) => {
      hv = v;
      setEvent(canonical(state), 1);
    });

    // ---------------- text ----------------
    let lastKey = '';
    const line = (h: string, css = '') => `<div${css ? ` style="${css}"` : ''}>${h}</div>`;
    const mono = (h: string) => `<span style="font:11.5px var(--font-mono,ui-monospace,monospace)">${h}</span>`;
    const setText = (done: boolean) => {
      const s = state;
      const d = delta(hv);
      const nA = ev.n[N];
      const mean = gain(hv);
      let top = '';
      let note = '';
      if (s === 'cathode') {
        top = line(`<b>${L('cathodeTitle')}</b>`) + line(`${L('qe')} ${mono(`≈ ${fInt(PMT.QE * 100)} %`)} · ${L('qeWhere')}`);
        if (tally.ph) {
          top += line(`${L('photons')} ${mono(fInt(tally.ph))} · ${L('photoelectrons')} ${mono(fInt(tally.pe))}`);
          if (done && ev.sampled) top += line(ev.emitted ? L('lastYes') : L('lastNo'), 'opacity:.8');
        }
        note = L('noteCathode');
      } else if (s === 'first') {
        top = line(`<b>${L('firstTitle')}</b>`) + line(`${L('ce')} ${mono(`≈ ${fInt(PMT.CE * 100)} %`)}`);
        if (tally.tried) {
          top += line(`${L('collected')} ${mono(`${fInt(tally.hit)} / ${fInt(tally.tried)}`)}`);
          if (done && ev.sampled) top += line(ev.collected ? L('lastHit') : L('lastMiss'), 'opacity:.8');
        }
        note = L('noteFirst');
      } else if (s === 'cascade') {
        top = line(`<b>${L('cascadeTitle')}</b> ${mono(`δ ≈ ${fDec(d, 1)}`)}`) + line(L('countsNote'), 'opacity:.8');
        top += line(`${L('atAnode')} ${mono(`${fInt(mean)} ≈ ${sci(mean)}`)} (${L('average')})`);
        if (ev.sampled && done) top += line(`${L('thisPe')} ${mono(`${fInt(nA)} = ${fDec(nA / mean, 2)} ×`)} ${L('average')}`);
        top += line(`${L('spread')} ${mono(`≈ ${fInt(speSpread(d) * 100)} %`)}`, 'opacity:.8');
        if (done) top += line(`${L('transit')} ${mono(`≈ ${fInt(PMT.TT_NS)} ns`)} · ${L('tts')} ${mono(`≈ ${fInt(PMT.TTS_NS)} ns`)}`, 'opacity:.8');
        note = L('noteCascade');
      } else {
        top =
          line(`HV ${mono(`${fInt(hv)} V`)} → ${mono(`${fInt(vStage(hv))} V`)} ${L('perStage')}`) +
          line(`δ ${mono(`= ${fDec(d, 2)}`)} ${L('perDynode')}`) +
          line(`G = δ¹⁰ ${mono(`= ${sci(mean)}`)}`) +
          line(`${L('hvUp')} ${mono(`× ${fDec(1.1 ** (PMT.K * N), 1)}`)}`, 'opacity:.8');
        if (ev.sampled) top += line(`${L('thisPe')} ${mono(fInt(nA))}`);
        note = L('noteGain');
      }
      hTop.innerHTML = top;
      hNote.textContent = note;
    };
    const layout = () => {
      const r = insetRect();
      const barEl = newCtl.el.parentElement as HTMLElement | null;
      const barH = barEl && barEl.style.display !== 'none' ? barEl.offsetHeight : 0;
      const nw = narrow();
      hTop.style.top = nw && barH ? `${34 + barH + 6}px` : '12px';
      const ctlBottom = !nw && barH ? 14 + barH + 8 : 14;
      hNote.style.bottom = r && nw ? `${r.h + 16}px` : `${ctlBottom}px`;
      hNote.style.maxWidth = r && !nw ? `${Math.max(160, st.size.w - r.w - 50)}px` : 'calc(100% - 28px)';
      hNote.style.display = nw && r ? 'none' : '';
    };
    const anchorsFor = (s: St): AK[] => {
      const nw = narrow();
      if (s === 'cathode') return nw ? ['cathode', 'dynodes', 'dia'] : ['window', 'cathode', 'envelope', 'focus', 'dynodes', 'anode', 'pins', 'dia', 'len'];
      if (s === 'first') return nw ? ['cathode', 'd1'] : ['cathode', 'focus', 'd1', 'bar'];
      if (s === 'cascade') return nw ? [] : ['bar'];
      return nw ? [] : ['pins'];
    };

    // ---------------- per frame ----------------
    const ease = (v: number, t: number, dt: number, tau = 0.4) => (dt <= 0 ? t : v + (t - v) * (1 - Math.exp(-dt / tau)));
    const pt = new THREE.Vector3();
    const frame = (dt: number): boolean => {
      const s = state;
      const rm = ctx.reducedMotion;
      const frozen = rm || s === 'gain';
      const t = frozen ? T_STOP[s] : Math.min(tr, T_STOP[s]);
      const jLast = J_LAST[s];
      const chain = jLast > 0 && ev.emitted && ev.collected;
      const done = frozen || tr >= T_STOP[s] - 0.05;
      // static parts per state
      dims.visible = s === 'cathode';
      bar.visible = s !== 'cathode';
      fan.forEach((f) => (f.l.visible = s === 'first'));
      // photon (cathode, first)
      const showPh = ev.show && (s === 'cathode' || s === 'first') && !frozen && t < T_PH;
      photon.visible = showPh;
      if (showPh) photon.position.set(-45 + (X_CATH + 45) * clamp(t / T_PH), ev.y0, ev.z0);
      // no photoelectron: a ring where the photon was lost
      miss.visible = ev.show && ((!ev.emitted && t >= T_PH) || (!ev.collected && t >= T_PH + T_PE));
      if (miss.visible) {
        const a = miss.geometry.getAttribute('position') as THREE.BufferAttribute;
        if (!ev.emitted) a.setXYZ(0, X_CATH, ev.y0, ev.z0);
        else {
          peC.getPoint(1, pt);
          a.setXYZ(0, pt.x, pt.y, pt.z);
        }
        a.needsUpdate = true;
      }
      // electrons
      let np = 0;
      const put = (v: THREE.Vector3) => {
        ePos[np * 3] = v.x;
        ePos[np * 3 + 1] = v.y;
        ePos[np * 3 + 2] = v.z;
        np++;
      };
      const showPe = ev.show && ev.emitted;
      const uPe = frozen ? (jLast === 0 ? 1 : 0.6) : clamp((t - T_PH) / T_PE);
      peTrail.visible = showPe;
      progress(peTrail, frozen ? 1 : uPe);
      if (showPe && (frozen || t >= T_PH) && (jLast === 0 || frozen || t < T_PH + T_PE + T_REST)) put(peC.getPoint(uPe, pt));
      for (let j = 1; j <= N; j++) {
        hopTrails[j - 1].visible = chain;
        if (!chain) continue;
        progress(hopTrails[j - 1], frozen ? 1 : (t - tHop(j)) / T_FLY);
        for (let i = 0; i < drawn[j]; i++) {
          const b = ((j - 1) * CAP + i) * 10;
          const jt = spr[b + 9];
          let u = frozen ? 0.42 + 2.6 * jt : (t - tHop(j) - jt) / T_FLY; // frozen: each bunch half-way along its hop
          if (u < 0) continue;
          if (u > 1) {
            if (j < N && t - tHop(j) - jt - T_FLY > T_REST) continue;
            u = 1;
          }
          const w0 = (1 - u) * (1 - u);
          const w1 = 2 * (1 - u) * u;
          const w2 = u * u;
          pt.set(w0 * spr[b] + w1 * spr[b + 3] + w2 * spr[b + 6], w0 * spr[b + 1] + w1 * spr[b + 4] + w2 * spr[b + 7], w0 * spr[b + 2] + w1 * spr[b + 5] + w2 * spr[b + 8]);
          put(pt);
        }
      }
      if (s === 'first') {
        const u = frozen ? 1 : clamp((t - 0.3) / T_PE);
        fan.forEach((f) => {
          progress(f.l, u);
          if (u > 0) put(f.cv.getPoint(u, pt));
        });
      }
      eGeo.setDrawRange(0, np);
      (eGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      // dynodes light up briefly when a bunch lands
      for (let k = 1; k <= N + 1; k++) {
        const mat = k > N ? anMat : dyn[k - 1].mat;
        const land = k === 1 ? T_PH + T_PE : tHop(k - 1) + T_FLY + T_JIT / 2;
        const ok = ev.show && ev.emitted && (k === 1 ? ev.collected || s === 'cathode' : chain);
        const f = !frozen && ok && k <= jLast + 1 && t >= land ? Math.exp(-(t - land) / 0.35) : 0;
        mat.color.copy(metal).lerp(cAcc, 0.65 * f);
      }
      // anchors
      const show = new Set(anchorsFor(s));
      (Object.keys(A_) as AK[]).forEach((k) => (A_[k].alpha = show.has(k) ? 0.95 : 0));
      const nw = narrow();
      cntA.forEach((a, i) => {
        const k = i + 1;
        const vis = chain && (frozen || t >= (k === 1 ? T_PH + T_PE : tHop(k - 1) + T_FLY)); // when the bunch strikes it
        const thin = nw && k % 2 === 0;
        a.alpha = vis && !thin ? 0.95 : 0;
        const txt = k > N ? `${L('anode')} ${cnt(ev.n[N])}` : `D${k} ${cnt(ev.n[k - 1])}`; // electrons striking D_k (anode: delta^10)
        if (a.el.textContent !== txt) a.el.textContent = txt;
      });
      // camera: room for the inset
      const r = insetRect();
      const W = st.size.w;
      const H = st.size.h;
      const ox = r && !nw ? (r.w / W) * 0.4 : 0;
      const oy = r && nw ? (r.h / H) * 0.42 : 0;
      off.x = rm ? ox : ease(off.x, ox, dt);
      off.y = rm ? oy : ease(off.y, oy, dt);
      const moving = Math.abs(off.x - ox) + Math.abs(off.y - oy) > 1e-3;
      if (off.x > 1e-4 || off.y > 1e-4) camera.setViewOffset(W, H, off.x * W, off.y * H, W, H);
      else camera.clearViewOffset();
      camera.updateProjectionMatrix();
      // text, inset
      const key = `${s}|${hv}|${seedN}|${done}|${W}|${tally.ph}|${tally.tried}|${ev.sampled}`;
      if (key !== lastKey) {
        lastKey = key;
        setText(done);
      }
      layout();
      drawInset();
      return moving || (!frozen && tr < T_STOP[s] + 0.1);
    };

    // ---------------- states ----------------
    const apply = (s: St, immediate: boolean) => {
      state = s;
      hv = PMT.HV_REF;
      hvCtl.set(hv);
      tally.ph = tally.pe = tally.tried = tally.hit = 0;
      setEvent(canonical(s), 1);
      tr = immediate || ctx.reducedMotion ? 1e3 : T_START[s];
      ui.only(s === 'gain' ? [hvCtl, newCtl] : [newCtl]);
      lastKey = '';
      st.orbit.goTo(POSES[s], immediate);
      frame(0);
      st.render();
      st.wake();
    };
    setEvent(canonical('cathode'), 1);
    apply('cathode', true);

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
        cv.remove();
        dotTex.dispose();
        ringTex.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
