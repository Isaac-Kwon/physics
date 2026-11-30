/**
 * nu.katrin — KATRIN, the tritium beta spectrometer in Karlsruhe, as a rotatable 3D figure (wave 9, standard of wave 7).
 * Units: metres, beam along +x (rear wall x = 0, detector x ≈ 64), y up. Numbers: NU.KATRIN_* in src/data/neutrinos.ts.
 *   beamline      : the whole 70 m line: windowless gaseous tritium source (10 m tube) → transport section (differential and
 *                   cryogenic pumping, chicanes) → pre-spectrometer → main spectrometer (23.3 m × 9.8 m, air coils) → pinch
 *                   and detector magnets → focal-plane detector. Field lines of the 191 T cm² flux tube, r = √(Φ/πB).
 *   source        : zoom into the beam tube; tritium molecules (dots, not to scale) and electrons spiralling along the 2.5 T field.
 *   transport     : chicanes in the horizontal plane; molecules are pumped at the kinks (DPS) or freeze to the cold wall (CPS);
 *                   electrons follow the field round the bends. Inset: tritium flow along the line, 10² · 10⁵ · 10⁷.
 *   mac-e         : the field falls from 4.2 T to 6.3×10⁻⁴ T at the analysing plane: the spiral opens and the circling
 *                   (transverse) energy shrinks ∝ B (magnetic moment conserved), so the electrostatic barrier filters total energy.
 *                   Electrons below the barrier turn back. Inset: B and the transverse-energy share along the beam. Control: barrier.
 *   spectrum      : the barrier steps through the last 40 eV and the counts become the integral spectrum (simulated, Poisson).
 *   endpoint      : integral spectrum and its ratio to m = 0 for m = 0 / 0.45 / 1 eV.
 *   sterile-ev    : a 4th mass state (m4, |U_e4|²) adds a kink at E0 − m4: ratio to the no-sterile spectrum.
 *   sterile-plane : the (|U_e4|², Δm²41) plane: approximate KATRIN 2025 exclusion outline, gallium and Neutrino-4 best fits,
 *                   the 2011 reactor-anomaly band, and the reader's point.
 *   sterile-kev   : TRISTAN (9 SDD modules × 166 pixels, layout approximate) replaces the focal-plane detector; the whole
 *                   differential spectrum with a kink at E0 − m4 (mixing exaggerated to 0.1).
 *   relic         : the relic-neutrino capture line above the endpoint (size approximate, at the KATRIN limit) and a flat
 *                   endpoint over the sidereal day (Lorentz invariance; wobble drawn for illustration only).
 * Drawn, not real: spirals 100× larger and 90× longer in pitch than real (same shape); electron speed compressed (with a
 * floor near the barrier); only electrons from the last 40 eV are drawn (1.9×10⁻⁸ of all decays); positions along the beam
 * approximate; no molecular final states, energy loss or Doppler broadening in the spectrum (see _n9k-physics.ts).
 * Controls: barrier (qU − E0), new scan, neutrino mass, sterile mass and mixing, keV sterile mass.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot, FONT_SANS } from '../shared/plot';
import { mathFontsReady } from '../shared/math-label';
import { viewRegion } from './_n7b-common';
import { createCamTween, createOverlay, otext, panel, oline, segs, instSpheres, setInst, win, poisson } from './_n7a-common';
import { X, MS_C, MS_R, PS_C, WGTS_R, Bx, Ux, fieldPoint, axisZ, buildBeamline, buildFPD, buildTristan, DPS_KINKS } from './_n9k-geom';
import * as P from './_n9k-physics';

const STATES = ['beamline', 'source', 'transport', 'mac-e', 'spectrum', 'endpoint', 'sterile-ev', 'sterile-plane', 'sterile-kev', 'relic'] as const;
type St = (typeof STATES)[number];

const POSE: Record<string, OrbitPose> = {
  overview: { az: 0.42, polar: 1.16, radius: 92, target: [33, 0, 0] },
  sourceWide: { az: 0.55, polar: 1.18, radius: 17, target: [9.5, 0, 0] },
  sourceZoom: { az: 0.95, polar: 1.25, radius: 1.05, target: [X.tube1 - 0.7, 0, 0] },
  transport: { az: 0.2, polar: 0.62, radius: 15, target: [24.5, 0, 0] },
  macE: { az: 0.38, polar: 1.2, radius: 46, target: [50.5, 0, 0] },
  detector: { az: -1.25, polar: 1.2, radius: 0.36, target: [X.fpd, 0, 0] }, // upstream of the detector, looking at its face
};
const G = 100; // spirals drawn G times larger than real
const OMEGA_T = 1.697e11; // e/(γ m) at 18.6 keV: cyclotron angular frequency per tesla
const C = 2.998e8;
const K = 56; // trail samples per electron
const QDEF = -30; // default barrier, qU − E0 (eV)
const TDWELL = 600; // s of counting per simulated scan point
const H_RELIC = 0.005; // per second: capture-line rate near the KATRIN limit (approximate)

interface Cfg {
  xa: number;
  xb: number;
  v0: number;
  wait: number;
  xEnd: number;
  barrier: boolean;
  full: boolean;
}
const OVER: Cfg = { xa: X.tube0, xb: X.tube1, v0: 9, wait: 7, xEnd: 99, barrier: true, full: false };
const SPEC: Cfg = { xa: 33, xb: 36.5, v0: 6, wait: 5, xEnd: 99, barrier: true, full: false };
const CFG: Record<St, Cfg> = {
  beamline: OVER,
  source: { xa: X.tube1 - 2.2, xb: X.tube1 - 0.25, v0: 0.3, wait: 3, xEnd: X.tube1 + 1.2, barrier: true, full: false },
  transport: { xa: X.tube1 - 0.5, xb: X.dps0 + 0.5, v0: 2.2, wait: 4, xEnd: X.cps1 + 1.5, barrier: true, full: false },
  'mac-e': SPEC,
  spectrum: SPEC,
  endpoint: OVER,
  'sterile-ev': OVER,
  'sterile-plane': OVER,
  'sterile-kev': { xa: X.fpd - 1.0, xb: X.fpd - 0.35, v0: 0.35, wait: 2.5, xEnd: 99, barrier: false, full: true },
  relic: OVER,
};
const PLOT: Record<St, boolean> = { beamline: false, source: false, transport: true, 'mac-e': true, spectrum: true, endpoint: true, 'sterile-ev': true, 'sterile-plane': true, 'sterile-kev': true, relic: true };

interface El {
  x: number;
  dir: number;
  E: number;
  s2: number;
  rho: number;
  phi: number;
  psi: number;
  wait: number;
  refl: boolean;
  tr: Float32Array;
  n: number;
  head: number;
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    await mathFontsReady();
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const reduced = ctx.reducedMotion;
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const f2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const fs = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + f1(Math.abs(v));
    const fu = (v: number) => ctx.formatNumber(v, { maximumSignificantDigits: 2 });

    let state: St = 'beamline';
    let ts = 1e3; // time in the current state (1e3 = final frame)
    let qv = QDEF; // barrier, qU − E0 (eV)
    let mnu = 0.45;
    let m4 = 10;
    let U2 = 0.1;
    let m4k = 8;
    let counted = 0;
    let autoAt: { at: number; fn: () => void }[] = [];
    let scanQ: number[] = [];
    let scanNext = 0;
    const pts = new Map<number, number>();
    let rnd = mulberry32(11);
    let tickFn: (dt: number) => boolean = () => false;

    const st = await createStage3D(ctx, THREE, { pose: POSE.overview, autoRotate: 0, tick: (dt) => tickFn(dt) });
    const { scene, c, hud } = st;
    const cam = createCamTween(st, reduced);
    const ov = createOverlay(ctx);
    const narrow = () => st.size.w < 560;

    // ===================================================================== apparatus
    const bl = buildBeamline(THREE, c, dark);
    scene.add(bl.group);
    const pixBase = c.mix(dark ? 0.3 : 0.18);
    const pixEdge = c.mix(dark ? 0.7 : 0.6);
    const fpd = buildFPD(THREE, X.fpd, pixBase, pixEdge);
    const tri = buildTristan(THREE, X.fpd, pixBase, pixEdge);
    scene.add(fpd.group, tri.group);
    const heatF = new Float32Array(fpd.n);
    const heatT = new Float32Array(tri.n);
    const tmpC = new THREE.Color();
    // 10 m scale bar under the source end
    const scaleBar = segs(THREE, [0, -2.6, 0, 10, -2.6, 0, 0, -2.3, 0, 0, -2.9, 0, 10, -2.3, 0, 10, -2.9, 0, 5, -2.45, 0, 5, -2.75, 0], c.fg, 0.7);
    scene.add(scaleBar);

    // ===================================================================== electrons
    const NE = Math.max(10, Math.round(26 * ctx.quality));
    const els: El[] = Array.from({ length: NE }, () => ({ x: 0, dir: 1, E: P.E0 - 20, s2: 0.2, rho: 0.5, phi: 0, psi: 0, wait: 0, refl: false, tr: new Float32Array(K * 3), n: 0, head: 0 }));
    const trPos = new Float32Array(NE * (K - 1) * 6);
    const trCol = new Float32Array(NE * (K - 1) * 6);
    const trGeo = new THREE.BufferGeometry();
    trGeo.setAttribute('position', new THREE.BufferAttribute(trPos, 3));
    trGeo.setAttribute('color', new THREE.BufferAttribute(trCol, 3));
    const trails = new THREE.LineSegments(trGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }));
    trails.frustumCulled = false;
    scene.add(trails);
    const heads = instSpheres(THREE, NE, 1, c.accent, 1, 8);
    scene.add(heads);

    // ===================================================================== tritium molecules (dots, not to scale)
    const NM = Math.max(60, Math.round(220 * ctx.quality));
    const mols = instSpheres(THREE, NM, 1, c.accent2, dark ? 0.85 : 0.9, 6);
    scene.add(mols);
    const mx = new Float32Array(NM);
    const my = new Float32Array(NM);
    const mz = new Float32Array(NM);
    const ms = new Uint8Array(NM); // 0 in the tube, 1 in transport, 2 frozen
    const mk = new Uint8Array(NM); // next DPS kink
    const ml = new Float32Array(NM);
    const XC = (X.tube0 + X.tube1) / 2;
    const molSpawn = (i: number, anywhere: boolean) => {
      mx[i] = anywhere ? X.tube0 + rnd() * (X.tube1 - X.tube0) : XC + (rnd() - 0.5) * 2;
      const r = Math.sqrt(rnd()) * WGTS_R * 0.85;
      const a = rnd() * Math.PI * 2;
      my[i] = r * Math.sin(a);
      mz[i] = r * Math.cos(a);
      ms[i] = 0;
      mk[i] = 0;
      ml[i] = 0;
      mols.setColorAt(i, c.accent2);
    };
    for (let i = 0; i < NM; i++) molSpawn(i, true);
    const frozenCol = c.mix(dark ? 0.75 : 0.55);
    const molStep = (dt: number) => {
      const tr = state === 'transport';
      const vm = tr ? 1.0 : 0.07;
      for (let i = 0; i < NM; i++) {
        if (ms[i] === 0) {
          mx[i] += Math.sign(mx[i] - XC || 1) * vm * dt * (0.4 + rnd()) + (rnd() - 0.5) * vm * dt;
          my[i] += (rnd() - 0.5) * WGTS_R * 0.8 * dt;
          mz[i] += (rnd() - 0.5) * WGTS_R * 0.8 * dt;
          const rr = Math.hypot(my[i], mz[i]);
          if (rr > WGTS_R * 0.9) {
            my[i] *= (WGTS_R * 0.9) / rr;
            mz[i] *= (WGTS_R * 0.9) / rr;
          }
          if (mx[i] > X.tube1) {
            if (tr && rnd() < 0.25) {
              ms[i] = 1; // leaks past the source's own pumps (drawn: 1 in 4; real: 1 in 100)
              mx[i] = X.tube1 + 0.6;
            } else molSpawn(i, false);
          } else if (mx[i] < X.tube0) molSpawn(i, false);
        } else if (ms[i] === 1) {
          mx[i] += vm * 1.3 * dt;
          my[i] = (rnd() - 0.5) * 0.05;
          mz[i] = axisZ(mx[i]) + (rnd() - 0.5) * 0.05;
          if (mk[i] < DPS_KINKS.length && mx[i] > DPS_KINKS[mk[i]]) {
            mk[i]++;
            if (rnd() < 0.55) molSpawn(i, false); // pumped out at this port
          } else if (mx[i] > X.cps0 + 0.2) {
            ms[i] = 2; // frozen onto the argon frost
            const a = rnd() * Math.PI * 2;
            mx[i] += rnd() * 1.6;
            my[i] = 0.05 * Math.sin(a);
            mz[i] = axisZ(mx[i]) + 0.05 * Math.cos(a);
            ml[i] = 14;
            mols.setColorAt(i, frozenCol);
          }
        } else {
          ml[i] -= dt;
          if (ml[i] <= 0) molSpawn(i, false);
        }
      }
    };
    const molDraw = () => {
      const s = state === 'transport' ? 0.035 : 0.0032;
      for (let i = 0; i < NM; i++) setInst(THREE, mols, i, [mx[i], my[i], mz[i]], s);
      mols.instanceMatrix.needsUpdate = true;
      if (mols.instanceColor) mols.instanceColor.needsUpdate = true;
    };

    // ===================================================================== electron motion
    const cmax = Math.cos(P.THETA_MAX);
    const qU = () => (CFG[state].barrier ? P.E0 + qv : 0);
    const rCyc = (e: El, B: number) => (G * P.beta(e.E) * C * Math.sqrt((e.s2 * B) / P.B_S)) / (OMEGA_T * B);
    const posOf = (e: El): V3 => {
      const B = Bx(e.x);
      const r = rCyc(e, B);
      const p = fieldPoint(e.x, e.rho, e.phi);
      return [p[0], p[1] + r * Math.sin(e.psi), p[2] + r * Math.cos(e.psi)];
    };
    const push = (e: El) => {
      const p = posOf(e);
      e.head = (e.head + 1) % K;
      e.tr.set(p, e.head * 3);
      e.n = Math.min(K, e.n + 1);
    };
    const spawn = (e: El, first: boolean) => {
      const cf = CFG[state];
      e.x = cf.xa + rnd() * (cf.xb - cf.xa);
      e.dir = 1;
      e.refl = false;
      e.E = cf.full ? P.sampleFull(rnd, 0, 0) : P.sampleNear(rnd, 40, mnu);
      const ct = cmax + 0.03 + rnd() * (1 - cmax - 0.03);
      e.s2 = 1 - ct * ct;
      e.rho = Math.sqrt(rnd()) * 0.9;
      e.phi = rnd() * Math.PI * 2;
      e.psi = rnd() * Math.PI * 2;
      e.wait = first ? rnd() * cf.wait : rnd() * 0.8;
      e.n = 0;
    };
    const eparAt = (e: El, x: number) => e.E - qU() * Ux(x) - (e.E * e.s2 * Bx(x)) / P.B_S;
    const hit = (e: El) => {
      counted++;
      if (state === 'sterile-kev') {
        const r = (e.rho / 0.9) * tri.halfSize * 0.95;
        heatT[tri.pixelNear(r * Math.sin(e.phi), r * Math.cos(e.phi))] = 1;
      } else heatF[fpd.pixelAt(e.rho / 0.9, e.phi)] = 1;
    };
    const stepEl = (e: El, dt: number) => {
      if (e.wait > 0) {
        e.wait -= dt;
        if (e.wait <= 0) push(e);
        return;
      }
      const cf = CFG[state];
      const ep = eparAt(e, e.x);
      if (ep <= 0 && e.dir > 0) {
        e.dir = -1;
        e.refl = true;
      }
      const sp = cf.v0 * Math.max(0.15, Math.sqrt(Math.max(0, ep) / e.E));
      const dx = e.dir * sp * dt;
      const xn = e.x + dx;
      if (e.dir > 0 && eparAt(e, xn) <= 0) {
        e.dir = -1;
        e.refl = true;
      } else e.x = xn;
      const B = Bx(e.x);
      const vpar = P.beta(e.E) * C * Math.sqrt(Math.max(1, ep) / e.E);
      e.psi += ((OMEGA_T * B) / vpar / G) * Math.abs(dx);
      push(e);
      if (e.x >= X.fpd) {
        hit(e);
        spawn(e, false);
      } else if (e.x > cf.xEnd || (e.dir < 0 && e.x < Math.max(X.ms0 - 1, cf.xa - 0.5)) || e.x < 0.2) spawn(e, false);
    };
    const drawEls = () => {
      const bgC = c.bg;
      const rad = Math.max(0.0012, 0.0034 * st.orbit.pose.radius);
      let o = 0;
      for (let i = 0; i < NE; i++) {
        const e = els[i];
        const col = e.refl ? c.accent2 : c.accent;
        const n = e.wait > 0 ? 0 : e.n;
        for (let j = 0; j < K - 1; j++) {
          const base = o + j * 6;
          if (j < n - 1) {
            const a = (e.head - (n - 1) + j + K * 2) % K;
            const b = (a + 1) % K;
            trPos[base] = e.tr[a * 3];
            trPos[base + 1] = e.tr[a * 3 + 1];
            trPos[base + 2] = e.tr[a * 3 + 2];
            trPos[base + 3] = e.tr[b * 3];
            trPos[base + 4] = e.tr[b * 3 + 1];
            trPos[base + 5] = e.tr[b * 3 + 2];
            const k0 = Math.pow(j / Math.max(1, n - 1), 1.3);
            const k1 = Math.pow((j + 1) / Math.max(1, n - 1), 1.3);
            tmpC.copy(bgC).lerp(col, k0);
            trCol[base] = tmpC.r;
            trCol[base + 1] = tmpC.g;
            trCol[base + 2] = tmpC.b;
            tmpC.copy(bgC).lerp(col, k1);
            trCol[base + 3] = tmpC.r;
            trCol[base + 4] = tmpC.g;
            trCol[base + 5] = tmpC.b;
          } else {
            for (let q = 0; q < 6; q++) {
              trPos[base + q] = 0;
              trCol[base + q] = 0;
            }
          }
        }
        o += (K - 1) * 6;
        if (n > 0) {
          const h = e.head * 3;
          setInst(THREE, heads, i, [e.tr[h], e.tr[h + 1], e.tr[h + 2]], rad);
          heads.setColorAt(i, col);
        } else setInst(THREE, heads, i, [0, -999, 0], 0.0001);
      }
      trGeo.setDrawRange(0, NE * (K - 1) * 2);
      (trGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      (trGeo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
      heads.instanceMatrix.needsUpdate = true;
      if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
    };
    const drawPixels = (dt: number) => {
      const kev = state === 'sterile-kev';
      const heat = kev ? heatT : heatF;
      const det = kev ? tri : fpd;
      let any = false;
      for (let i = 0; i < heat.length; i++) {
        if (heat[i] <= 0) continue;
        heat[i] = Math.max(0, heat[i] - dt / 1.4);
        tmpC.copy(pixBase).lerp(c.accent, heat[i]);
        det.set(i, tmpC);
        any = true;
      }
      if (any) det.commit();
      return any;
    };
    const resetPixels = () => {
      heatF.fill(0);
      heatT.fill(0);
      for (let i = 0; i < fpd.n; i++) fpd.set(i, pixBase);
      for (let i = 0; i < tri.n; i++) tri.set(i, pixBase);
      fpd.commit();
      tri.commit();
    };

    // ===================================================================== HUD
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.5;white-space:normal;max-width:min(46%,360px)');
    const hNote = hud.fixed('left:14px;bottom:12px;opacity:.85;white-space:normal;max-width:calc(100% - 28px)');
    const A = (key: string, pos: V3, o: { dx?: number; dy?: number; color?: string; align?: 'left' | 'center' | 'right' } = {}) => hud.anchor(L(key), pos, o);
    const aSrc = A('labSource', [9.5, 1.0, 0], { align: 'center', dy: -10 });
    const aTr = A('labTransport', [24.5, 0.7, 0], { align: 'center', dy: -26 });
    const aPs = A('labPs', [PS_C, 1.0, 0], { align: 'center', dy: -10 });
    const aMs = A('labMs', [MS_C, MS_R + 1.6, 0], { align: 'center', dy: -12 });
    const aDet = A('labDet', [X.fpd + 0.5, 0.4, 0], { align: 'center', dy: -14 });
    const aScale = A('', [5, -2.6, 0], { align: 'center', dy: 14 });
    aScale.el.textContent = '10 m';
    const aTube = A('labTube', [X.tube1 - 0.75, WGTS_R, 0], { align: 'center', dy: -14 });
    const aGas = A('labGas', [X.tube1 - 1.2, -WGTS_R, 0], { align: 'center', dy: 14, color: th.accent2 });
    const aSpiral = A('labSpiral', [X.tube1 - 0.1, 0.02, 0], { align: 'left', dx: 10, color: th.accent });
    const aDps = A('labDps', [20.75, 0.35, 0.1], { align: 'center', dy: -12 });
    const aCps = A('labCps', [27.5, 0.5, 0.1], { align: 'center', dy: -12 });
    const aPump = A('labPump', [DPS_KINKS[1], -0.75, axisZ(DPS_KINKS[1])], { align: 'center', dy: 14 });
    const aStrong = A('labStrong', [36.3, 0.5, 0], { align: 'right', dx: -6, dy: -16 });
    const aWeak = A('labWeak', [MS_C, -MS_R * 0.75, 0], { align: 'center', dy: 10 });
    const aPlane = A('', [MS_C, MS_R, 0], { align: 'center', dy: -14, color: th.accent });
    const aPinch = A('labPinch', [X.pinch, 0.4, 0], { align: 'left', dx: 6, dy: -14 });
    const aTri = A('labTristan', [X.fpd, tri.halfSize, 0], { align: 'center', dy: -12 });
    const ALL = [aSrc, aTr, aPs, aMs, aDet, aScale, aTube, aGas, aSpiral, aDps, aCps, aPump, aStrong, aWeak, aPlane, aPinch, aTri];

    // ===================================================================== controls
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const addPoint = (v: number) => {
      const d = -v;
      const r = poisson(rnd, P.totalRate(d, 0) * TDWELL) / TDWELL;
      pts.set(Math.round(v * 2) / 2, r);
    };
    const sQ = ui.slider(L('ctlQ'), { min: -40, max: 5, step: 0.5, value: QDEF, format: (v) => `${fs(v)} eV` }, (v) => {
      qv = v;
      scanQ = [];
      if (state === 'spectrum') addPoint(v);
      refreshText();
    });
    const startScan = (imm: boolean) => {
      pts.clear();
      scanQ = [];
      for (let v = -40; v <= 5; v += 2.5) scanQ.push(v);
      if (imm) {
        for (const v of scanQ) addPoint(v);
        scanQ = [];
        qv = QDEF;
        sQ.set(qv);
      } else scanNext = 0.6;
    };
    const bScan = ui.button(L('ctlNewScan'), () => startScan(reduced));
    const cM = ui.choice(L('ctlMass'), [{ value: '0', label: '0' }, { value: '0.45', label: f2(0.45) }, { value: '1', label: '1' }], '0.45', (v) => {
      mnu = Number(v);
      refreshText();
    });
    const sM4 = ui.slider(L('ctlM4'), { min: 1, max: 40, step: 0.5, value: m4, format: (v) => `${f1(v)} eV` }, (v) => {
      m4 = v;
      refreshText();
    });
    const sU = ui.slider(L('ctlU'), { min: -3, max: -0.4, step: 0.05, value: -1, format: (v) => fu(10 ** v) }, (v) => {
      U2 = 10 ** v;
      refreshText();
    });
    const sM4k = ui.slider(L('ctlM4k'), { min: 1, max: 18, step: 0.5, value: m4k, format: (v) => `${f1(v)} keV` }, (v) => {
      m4k = v;
    });

    // ===================================================================== text
    const refreshText = () => {
      const nrw = narrow();
      const top: Record<St, string> = {
        beamline: L('topBeam'),
        source: `${L('topSource')} ${f1(P.B_S)} T`,
        transport: L('topTransport'),
        'mac-e': L('topMacE'),
        spectrum: `${L('topSpectrum')}<br><span style="font:11px var(--font-mono,monospace)">qU − E₀ = ${fs(qv)} eV · ${fu(P.totalRate(-qv, 0))} ${L('perS')}</span>`,
        endpoint: L('topEndpoint'),
        'sterile-ev': L('topSterileEv'),
        'sterile-plane': L('topPlane'),
        'sterile-kev': L('topKev'),
        relic: L('topRelic'),
      };
      hTop.innerHTML = top[state];
      const notes: Record<St, string> = {
        beamline: L('noteBeam'),
        source: L('noteSource'),
        transport: L('noteTransport'),
        'mac-e': L('noteMacE'),
        spectrum: L('noteSpectrum'),
        endpoint: L('noteEndpoint'),
        'sterile-ev': L('noteSterileEv'),
        'sterile-plane': L('notePlane'),
        'sterile-kev': L('noteKev'),
        relic: L('noteRelic'),
      };
      hNote.textContent = nrw && PLOT[state] ? '' : notes[state];
      aPlane.el.textContent = CFG[state].barrier ? `${L('labPlane')}: qU = E₀ ${fs(qv)} eV` : L('labPlane');
      const nCtl = ui ? (state === 'sterile-ev' || state === 'sterile-plane' ? 2 : state === 'spectrum' ? 2 : PLOT[state] && state !== 'transport' ? 1 : 0) : 0;
      hTop.style.top = nrw ? `${[0, 50, 86][nCtl] + 8}px` : '10px';
      hTop.style.maxWidth = nrw ? 'calc(100% - 28px)' : PLOT[state] ? 'min(40%,320px)' : 'min(46%,360px)';
      hNote.style.maxWidth = nrw ? 'calc(100% - 28px)' : PLOT[state] ? 'min(44%,380px)' : 'calc(100% - 28px)';
      hNote.style.bottom = nrw ? '12px' : PLOT[state] && state !== 'transport' ? '58px' : '12px';
    };

    // ===================================================================== overlay plots
    const regionTarget = { cx: 0, cy: 0, k: 1 };
    const region = { cx: 0, cy: 0, k: 1 };
    const setRegion = () => {
      const { w, h } = st.size;
      if (PLOT[state]) {
        if (narrow()) Object.assign(regionTarget, { cx: w / 2, cy: h * 0.27, k: 0.55 });
        else Object.assign(regionTarget, { cx: w * 0.27, cy: h * 0.5, k: 0.82 });
      } else Object.assign(regionTarget, { cx: w / 2, cy: h / 2, k: 1 });
    };
    const box = () => {
      const { w, h } = st.size;
      const nrw = narrow();
      const pw = nrw ? w - 24 : Math.min(w * 0.5, 540);
      const ph = nrw ? Math.max(190, h * 0.46) : Math.min(h - 70, 430);
      return { px: nrw ? 12 : w - pw - 12, py: nrw ? h - ph - 34 : Math.max(36, (h - ph) / 2), pw, ph, nrw };
    };
    const dec = (e: number) => ({ v: 10 ** e, label: e === 0 ? '1' : `10${String(e).replace(/[-0-9]/g, (ch) => '⁻⁰¹²³⁴⁵⁶⁷⁸⁹'['-0123456789'.indexOf(ch)])}` });
    const lin = (vals: number[], f: (v: number) => string = (v) => ctx.formatNumber(v)) => vals.map((v) => ({ v, label: f(v) }));
    /** Plain text wrapped to maxW (sans 12 px), one otext per line. */
    const wrap = (g: CanvasRenderingContext2D, s: string, x: number, y: number, maxW: number) => {
      g.save();
      g.font = FONT_SANS;
      const lines: string[] = [];
      let cur = '';
      for (const w of s.split(' ')) {
        const t = cur ? `${cur} ${w}` : w;
        if (g.measureText(t).width > maxW && cur) {
          lines.push(cur);
          cur = w;
        } else cur = t;
      }
      if (cur) lines.push(cur);
      g.restore();
      lines.forEach((l, i) => otext(g, l, x, y + i * 15, { color: th.fg, alpha: 0.8 }));
    };

    const drawFlow = (g: CanvasRenderingContext2D, R: { x: number; y: number; w: number; h: number }) => {
      const flow = (x: number) => {
        const lg = (x0: number, x1: number, a: number, b: number) => a + (b - a) * clamp((x - x0) / (x1 - x0));
        let e = 0;
        if (x > X.tube1) e = lg(X.tube1, X.dps0, 0, -2);
        if (x > X.dps0) e = lg(X.dps0, X.dps1, -2, -7);
        if (x > X.cps0) e = lg(X.cps0, X.cps1, -7, -14);
        return 10 ** e;
      };
      const p = plot(g, ctx, R, { min: 0, max: 33, label: L('axDist'), ticks: lin([0, 10, 20, 30]) }, { min: 1e-15, max: 10, log: true, label: L('axFlow'), ticks: [0, -4, -8, -12].map(dec) });
      p.axes();
      [X.tube1, X.dps0, X.cps0, X.cps1].forEach((x) => p.vline(x, { color: th.fg, dash: [2, 3], alpha: 0.35 }));
      p.curve(flow, { color: th.accent2, width: 1.8 });
      p.text((X.tube0 + X.tube1) / 2, 3e-2, L('pSource'), { align: 'center' });
      p.text((X.dps0 + X.dps1) / 2, 3e-2, 'DPS', { align: 'center' });
      p.text((X.cps0 + X.cps1) / 2, 3e-2, 'CPS', { align: 'center' });
      p.text(X.tube1 + 0.3, 3e-4, '10⁻²', { mono: true, color: th.accent2 });
      p.text(X.dps1 - 4.6, 1e-6, '× 10⁻⁵', { mono: true, color: th.accent2 });
      p.text(X.cps1 - 4.6, 1e-13, '× 10⁻⁷', { mono: true, color: th.accent2 });
    };
    const drawField = (g: CanvasRenderingContext2D, R: { x: number; y: number; w: number; h: number }) => {
      const p = plot(g, ctx, R, { min: 0, max: 66, label: L('axDist'), ticks: lin([0, 20, 40, 60]) }, { min: 5e-5, max: 10, log: true, label: '', ticks: [-4, -3, -2, -1, 0, 1].map(dec) });
      p.axes();
      p.vline(MS_C, { color: th.accent, dash: [3, 3], alpha: 0.6 });
      p.curve(Bx, { color: th.fg, width: 1.6 }, 400);
      const s2 = Math.sin((50 * Math.PI) / 180) ** 2;
      p.curve((x) => (s2 * Bx(x)) / P.B_S, { color: th.accent2, width: 1.6 }, 400);
      p.text(2, 5, L('pB'), { color: th.fg });
      p.text(2, 0.12, L('pPerp'), { color: th.accent2 });
      p.text(MS_C + 0.8, 2e-4, L('pPlane'), { color: th.accent });
    };
    const drawScan = (g: CanvasRenderingContext2D, R: { x: number; y: number; w: number; h: number }) => {
      const ymax = P.totalRate(40, 0) * 1.12;
      const p = plot(g, ctx, R, { min: -40, max: 5, label: L('axQ'), ticks: lin([-40, -30, -20, -10, 0]) }, { min: 0, max: ymax, label: L('axRate'), ticks: lin([0, 5, 10]) });
      p.axes();
      p.curve((x) => P.totalRate(-x, 0), { color: th.fg, dash: [4, 4], width: 1, alpha: 0.45 });
      p.hline(P.BKG, { color: th.fg, dash: [2, 3], alpha: 0.5 });
      p.text(1.2, P.BKG + ymax * 0.05, L('pBkg'), { align: 'center' });
      p.vline(qv, { color: th.accent2, dash: [3, 3], alpha: 0.9 });
      for (const [v, r] of pts) p.dot(v, r, 3, th.accent);
      p.dot(qv, P.totalRate(-qv, 0), 4.5, th.accent2);
      p.text(-39, ymax * 0.93, L('pPass'), { color: th.fg });
    };
    const drawEndpoint = (g: CanvasRenderingContext2D, R: { x: number; y: number; w: number; h: number }) => {
      const h1 = R.h * 0.44;
      const R1 = { x: R.x, y: R.y, w: R.w, h: h1 };
      const R2 = { x: R.x, y: R.y + h1 + 56, w: R.w, h: R.h - h1 - 56 };
      const ym = P.totalRate(30, 0) * 1.1;
      const p1 = plot(g, ctx, R1, { min: -30, max: 2, label: '', ticks: lin([-30, -20, -10, 0]) }, { min: 0, max: ym, label: L('axRate'), ticks: lin([0, 2, 4]) });
      p1.axes();
      p1.curve((x) => P.totalRate(-x, 0), { color: th.fg, dash: [4, 4], width: 1.2 });
      p1.curve((x) => P.totalRate(-x, mnu), { color: th.accent, width: 1.6 });
      const ratio = (x: number, m: number) => P.totalRate(-x, m) / P.totalRate(-x, 0);
      let lo = 1;
      for (let x = -15; x <= 2; x += 0.25) lo = Math.min(lo, ratio(x, 1));
      const p2 = plot(g, ctx, R2, { min: -15, max: 2, label: L('axQ'), ticks: lin([-15, -10, -5, 0]) }, { min: lo - (1 - lo) * 0.25, max: 1 + (1 - lo) * 0.2, label: L('axRatio'), ticks: lin([1, Math.round((lo + (1 - lo) * 0.3) * 1000) / 1000], (v) => ctx.formatNumber(v, { maximumFractionDigits: 3 })) });
      p2.axes();
      p2.hline(1, { color: th.fg, dash: [4, 4], alpha: 0.6 });
      for (const m of [0.45, 1]) {
        const sel = Math.abs(m - mnu) < 1e-6;
        p2.curve((x) => ratio(x, m), { color: sel ? th.accent : th.fg, width: sel ? 1.8 : 1, alpha: sel ? 1 : 0.4 }, 240);
      }
      let xm = -15;
      let ym2 = 1;
      for (let x = -15; x <= 2; x += 0.25) if (ratio(x, 1) < ym2) {
        ym2 = ratio(x, 1);
        xm = x;
      }
      p2.text(xm - 0.4, ym2, '1 eV', { align: 'right', mono: true, color: mnu === 1 ? th.accent : th.fg });
      p2.text(xm - 0.4, ratio(xm, 0.45), `${f2(0.45)} eV`, { align: 'right', mono: true, color: mnu === 0.45 ? th.accent : th.fg });
      otext(g, `${L('pLast')} ≈ 2 × 10⁻¹³`, R.x, R.y + h1 + 30, { color: th.fg, alpha: 0.9 });
    };
    const drawRatio = (g: CanvasRenderingContext2D, R: { x: number; y: number; w: number; h: number }) => {
      const ratio = (x: number) => (x > -0.3 ? 1 - U2 : P.signalRate(-x, 0, m4, U2) / P.signalRate(-x, 0));
      let lo = 1;
      for (let x = -40; x <= 0; x += 0.5) lo = Math.min(lo, ratio(x));
      const span = Math.max(1e-4, 1 - lo);
      const p = plot(g, ctx, R, { min: -40, max: 0, label: L('axQ'), ticks: lin([-40, -30, -20, -10, 0]) }, { min: 1 - span * 1.25, max: 1 + span * 0.15, label: L('axRatioSt'), ticks: lin([1, 1 - span], (v) => ctx.formatNumber(v, { maximumSignificantDigits: 4 })) });
      p.axes();
      p.hline(1, { color: th.fg, dash: [4, 4], alpha: 0.6 });
      p.curve(ratio, { color: th.accent, width: 1.8 }, 300);
      p.vline(-m4, { color: th.accent2, dash: [3, 3], alpha: 0.9 });
      p.text(-m4 + 0.6, 1 - span * 1.1, '$E_0 - m_4$', { color: th.accent2 });
    };
    const drawPlane = (g: CanvasRenderingContext2D, R: { x: number; y: number; w: number; h: number }) => {
      const p = plot(g, ctx, R, { min: 1e-3, max: 0.5, log: true, label: '$|U_{e4}|^2$', ticks: [-3, -2, -1].map(dec) }, { min: 0.1, max: 2000, log: true, label: '$\\Delta m^2_{41}$ (eV²)', ticks: [-1, 0, 1, 2, 3].map(dec) });
      // reactor anomaly band (2011, approximate)
      const r0 = P.u2FromS22(0.06);
      const r1 = P.u2FromS22(0.22);
      g.save();
      g.globalAlpha = 0.1;
      g.fillStyle = th.fg;
      g.fillRect(p.X(r0), p.Y(2000), p.X(r1) - p.X(r0), p.Y(1.5) - p.Y(2000));
      g.restore();
      // excluded region (approximate outline)
      const out = P.STERILE_OUTLINE.map(([dm, s]) => [P.u2FromS22(Math.min(1, s)), dm] as [number, number]);
      g.save();
      g.beginPath();
      out.forEach(([u, dm], i) => (i ? g.lineTo(p.X(u), p.Y(dm)) : g.moveTo(p.X(u), p.Y(dm))));
      g.lineTo(p.X(0.5), p.Y(out[out.length - 1][1]));
      g.lineTo(p.X(0.5), p.Y(out[0][1]));
      g.closePath();
      g.globalAlpha = 0.16;
      g.fillStyle = th.accent;
      g.fill();
      g.restore();
      p.path(out, { color: th.accent, width: 1.5 });
      p.axes();
      p.text(0.03, 300, L('pExcl'), { color: th.accent, align: 'center' });
      p.text(r0 * 1.05, 2.2, L('pReactor'), { color: th.fg, alpha: 0.75 });
      const ga = P.u2FromS22(0.34);
      const n4 = P.u2FromS22(0.36);
      p.dot(ga, 1.25, 3.5, th.fg);
      p.text(ga * 0.9, 1.25, L('pGallium'), { align: 'right' });
      p.dot(n4, 7.3, 3.5, th.fg);
      p.text(n4 * 0.9, 7.3, 'Neutrino-4', { align: 'right' });
      const ex = P.excluded(m4, U2);
      p.dot(U2, m4 * m4, 5, th.accent2);
      p.text(U2 > 0.04 ? U2 / 1.15 : U2 * 1.15, m4 * m4 * 1.6, ex ? L('pYoursEx') : L('pYoursOk'), { color: th.accent2, align: U2 > 0.04 ? 'right' : 'left' });
    };
    const drawKev = (g: CanvasRenderingContext2D, R: { x: number; y: number; w: number; h: number }) => {
      const mixShow = 0.1;
      let mx0 = 0;
      for (let E = 200; E < P.E0; E += 200) mx0 = Math.max(mx0, P.dNdE(E, 0));
      const p = plot(g, ctx, R, { min: 0, max: 18.6, label: L('axEkev'), ticks: lin([0, 5, 10, 15]) }, { min: 0, max: 1.15, label: L('axDiff'), ticks: [] });
      p.axes();
      p.curve((x) => P.dNdE(x * 1000, 0) / mx0, { color: th.fg, dash: [4, 4], width: 1.2 }, 300);
      p.curve((x) => P.dNdEmix(x * 1000, 0, m4k * 1000, mixShow) / mx0, { color: th.accent, width: 1.7 }, 400);
      p.vline((P.E0 - m4k * 1000) / 1000, { color: th.accent2, dash: [3, 3], alpha: 0.9 });
      p.text((P.E0 - m4k * 1000) / 1000 + 0.2, 1.06, '$E_0 - m_4$', { color: th.accent2 });
      wrap(g, L('pMixShown'), R.x - 30, R.y + R.h + 40, R.w + 30);
    };
    const drawRelic = (g: CanvasRenderingContext2D, R: { x: number; y: number; w: number; h: number }) => {
      const h1 = R.h * 0.56;
      const R1 = { x: R.x, y: R.y, w: R.w, h: h1 };
      const R2 = { x: R.x, y: R.y + h1 + 58, w: R.w, h: R.h - h1 - 58 };
      const base = (x: number) => P.totalRate(-x, mnu);
      const cap = (x: number) => H_RELIC * P.transmission(mnu - x);
      const p1 = plot(g, ctx, R1, { min: -4, max: 3, label: L('axQ'), ticks: lin([-4, -2, 0, 2]) }, { min: 0.135, max: 0.165, label: L('axRate'), ticks: lin([0.14, 0.16], (v) => ctx.formatNumber(v, { maximumFractionDigits: 2 })) });
      p1.axes();
      p1.curve((x) => base(x) + cap(x), { color: th.accent2, dash: [4, 3], width: 1.4 }, 300);
      p1.curve(base, { color: th.accent, width: 1.7 }, 300);
      p1.vline(mnu, { color: th.accent2, dash: [2, 3], alpha: 0.6 });
      p1.text(mnu + 0.15, 0.161, L('pRelic'), { color: th.accent2 });
      const p2 = plot(g, ctx, R2, { min: 0, max: 24, label: L('axSid'), ticks: lin([0, 6, 12, 18, 24]) }, { min: -1.3, max: 1.3, label: L('axShift'), ticks: [] });
      p2.axes();
      p2.curve((t) => Math.sin((t / 24) * 2 * Math.PI + 0.7), { color: th.fg, dash: [4, 4], width: 1, alpha: 0.5 });
      p2.hline(0, { color: th.accent, width: 1.8, alpha: 1 });
      p2.text(0.4, 1.05, L('pWobble'), { color: th.fg, alpha: 0.7 });
      p2.text(0.4, -0.35, L('pFlat'), { color: th.accent });
    };

    const drawOverlay = () => {
      const { w, h } = st.size;
      const g = ov.begin(w, h);
      if (!PLOT[state]) return;
      const { px, py, pw, ph, nrw } = box();
      const a = ts >= 1e3 ? 1 : win(ts, 0.4, 1.2);
      g.save();
      g.globalAlpha = a;
      panel(g, th, px, py, pw, ph, 0.92);
      const R = { x: px + (nrw ? 46 : 54), y: py + 34, w: pw - (nrw ? 60 : 74), h: ph - (state === 'sterile-kev' ? (nrw ? 124 : 110) : 82) };
      const title: Partial<Record<St, string>> = {
        transport: L('ttlFlow'),
        'mac-e': L('ttlField'),
        spectrum: L('ttlScan'),
        endpoint: L('ttlEnd'),
        'sterile-ev': L('ttlRatio'),
        'sterile-plane': L('ttlPlane'),
        'sterile-kev': L('ttlKev'),
        relic: L('ttlRelic'),
      };
      otext(g, title[state] ?? '', px + 12, py + 14, { color: th.fg, alpha: 0.95 });
      if (state === 'transport') drawFlow(g, R);
      else if (state === 'mac-e') drawField(g, R);
      else if (state === 'spectrum') drawScan(g, R);
      else if (state === 'endpoint') drawEndpoint(g, R);
      else if (state === 'sterile-ev') drawRatio(g, R);
      else if (state === 'sterile-plane') drawPlane(g, R);
      else if (state === 'sterile-kev') drawKev(g, R);
      else drawRelic(g, R);
      g.restore();
      void oline;
    };

    // ===================================================================== per-frame update
    const setAnchors = () => {
      ALL.forEach((a) => (a.alpha = 0));
      const nrw = narrow();
      const over = state === 'beamline' || state === 'endpoint' || state === 'sterile-ev' || state === 'sterile-plane' || state === 'relic';
      const zoomed = st.orbit.pose.radius < 4;
      if (over) {
        [aSrc, aMs, aDet].forEach((a) => (a.alpha = 1));
        if (state === 'beamline') {
          aScale.alpha = 1;
          if (!nrw) [aTr, aPs].forEach((a) => (a.alpha = 1));
        }
        if (PLOT[state] && nrw) [aSrc, aMs, aDet].forEach((a) => (a.alpha = 0));
      } else if (state === 'source') {
        if (zoomed) [aTube, aGas, aSpiral].forEach((a) => (a.alpha = 1));
        else aSrc.alpha = 1;
      } else if (state === 'transport') {
        [aDps, aCps].forEach((a) => (a.alpha = 1));
        if (!nrw) aPump.alpha = 1;
      } else if (state === 'mac-e' || state === 'spectrum') {
        aPlane.alpha = 1;
        if (state === 'mac-e' && !nrw) [aStrong, aWeak, aPinch].forEach((a) => (a.alpha = 1));
      } else if (state === 'sterile-kev') aTri.alpha = 1;
    };
    let clock = 0;
    const update = (dt: number) => {
      clock += dt;
      // scene objects per state
      const kev = state === 'sterile-kev';
      fpd.group.visible = !kev;
      tri.group.visible = kev;
      mols.visible = state === 'source' || state === 'transport';
      const k = (qv + 40) / 45;
      (bl.plane.material as THREE.MeshBasicMaterial).opacity = CFG[state].barrier ? 0.05 + 0.2 * k : 0.02;
      (bl.planeRing.material as THREE.LineBasicMaterial).opacity = CFG[state].barrier ? 0.5 + 0.4 * k : 0.15;
      scaleBar.visible = state === 'beamline';
      // simulation
      if (dt > 0) {
        const sub = Math.max(1, Math.ceil(dt / (1 / 60)));
        for (let s = 0; s < sub; s++) for (const e of els) stepEl(e, dt / sub);
        if (mols.visible) molStep(dt);
      }
      if (mols.visible) molDraw();
      drawEls();
      drawPixels(dt);
      // region for the plot
      setRegion();
      const kk = dt > 0 ? 1 - Math.exp(-dt / 0.35) : 1;
      region.cx += (regionTarget.cx - region.cx) * kk;
      region.cy += (regionTarget.cy - region.cy) * kk;
      region.k += (regionTarget.k - region.k) * kk;
      viewRegion(st.camera, st.size.w, st.size.h, region);
      setAnchors();
    };

    tickFn = (dt) => {
      if (ts < 1e3) ts += dt;
      cam.tick(dt);
      while (autoAt.length && ts >= autoAt[0].at) autoAt.shift()!.fn();
      if (state === 'spectrum' && scanQ.length && dt > 0) {
        scanNext -= dt;
        if (scanNext <= 0) {
          const v = scanQ.shift()!;
          qv = v;
          sQ.set(v);
          addPoint(v);
          refreshText();
          scanNext = 0.45;
        }
      }
      update(reduced ? 0 : dt);
      drawOverlay();
      return !reduced;
    };

    // ===================================================================== states
    const warm = (sec: number) => {
      const n = Math.round(sec * 30);
      for (let i = 0; i < n; i++) {
        for (const e of els) stepEl(e, 1 / 30);
        if (state === 'source' || state === 'transport') molStep(1 / 30);
      }
    };
    const apply = (s: St, immediate: boolean) => {
      const prev = state;
      state = s;
      const imm = immediate || reduced;
      autoAt = [];
      ts = imm ? 1e3 : 0;
      rnd = mulberry32(11 + STATES.indexOf(s) * 7);
      if (CFG[s] !== CFG[prev] || imm) for (const e of els) spawn(e, true);
      if (s === 'mac-e' || s === 'spectrum' || prev === 'spectrum') {
        qv = QDEF;
        sQ.set(qv);
      }
      if (s !== 'spectrum') scanQ = [];
      if (s === 'spectrum') startScan(imm);
      if (s === 'transport' && prev !== 'source') for (let i = 0; i < NM; i++) molSpawn(i, true);
      resetPixels();
      counted = 0;
      const r0 = st.orbit.pose.radius;
      const dur = (p: OrbitPose) => clamp(0.9 + 0.35 * Math.abs(Math.log(p.radius / r0)), 1.0, 3.2);
      const go = (p: OrbitPose) => cam.to(p, { immediate: imm, dur: dur(p) });
      if (s === 'source') {
        if (imm) go(POSE.sourceZoom);
        else {
          go(POSE.sourceWide);
          autoAt.push({ at: dur(POSE.sourceWide) + 1.4, fn: () => cam.to(POSE.sourceZoom, { dur: 2.6 }) });
        }
      } else if (s === 'transport') go(POSE.transport);
      else if (s === 'mac-e' || s === 'spectrum') go(POSE.macE);
      else if (s === 'sterile-kev') go(POSE.detector);
      else go(POSE.overview);
      if (s === 'mac-e') ui.only([sQ]);
      else if (s === 'spectrum') ui.only([sQ, bScan]);
      else if (s === 'endpoint' || s === 'relic') ui.only([cM]);
      else if (s === 'sterile-ev' || s === 'sterile-plane') ui.only([sM4, sU]);
      else if (s === 'sterile-kev') ui.only([sM4k]);
      else ui.only([]);
      if (imm) warm(s === 'source' ? 6 : s === 'sterile-kev' ? 5 : 9);
      refreshText();
      setRegion();
      Object.assign(region, regionTarget);
      update(0);
      drawOverlay();
      st.render();
      st.wake();
    };
    apply('beamline', true);

    return {
      setState(s, o) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, o.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        refreshText();
        setRegion();
        Object.assign(region, regionTarget);
        update(0);
        drawOverlay();
        st.render();
      },
      setActive(a) {
        st.setActive(a);
        cam.setActive(a);
      },
      dispose() {
        cam.dispose();
        ui.dispose();
        ov.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
