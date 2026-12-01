/**
 * hi.kobra — KoBRA (Korea Broad acceptance Recoil spectrometer and Apparatus) at RAON, IRIS / IBS, Daejeon, as one
 * rotatable 3D figure (wave 12, track W12-kobra; index-only explainer `kobra`). Low-energy nuclear physics (rare isotopes),
 * not the quark–gluon plasma of the rest of the heavy-ion topic.
 *
 * States: rare (the whole beam line + a chart of the light nuclei: stable ones and the many unstable ones) → production
 * (40Ar beam tilted by the swinger onto the graphite target at F0, products fly forward, the beam ends in the dump; the
 * products land on the nuclide chart) → rigidity (the reader sets Bρ: products with p/Q inside ±4 % pass the F1 slit, the rest
 * stop on the slit or a bore; inset: products against Bρ with the window) → identify (focal plane F3: Bρ from the F1
 * position, β from the time of flight F2 → F3, Z from the silicon ΔE; inset Z vs A/Q fills as nuclei arrive) → isol (the 2024
 * ISOL 25Na beam with argon and nitrogen ions of the same A/Q; a degrader at F1 + the F2 slit removes them; inset Z vs A/Q)
 * → recoil (DESIGN: the Wien filter passes only one velocity, so capture recoils with the beam's momentum but lower speed
 * can be separated; its installation is not confirmed) → status (built stage 1, planned extension dashed; timeline inset).
 *
 * Real numbers: src/data/heavy-ion.ts, KOBRA_* (sourced). Geometry: _hi12k-geo.ts (contract docs/research/w12-kobra-geo-contract.md).
 * Physics: _hi12k-phys.ts. Schematic, and said in the HUD notes: the product mix, the first-order optics, flight shown
 * slowed down (relative speeds real), beams thinned, the ISOL beam's composition, the Wien-filter example (a beam of mass
 * 20 at 1 MeV/nucleon and its capture product), the Wien-filter deflection drawn from first-order kinematics.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp, approach } from '../shared/canvas2d';
import { createStage3D, type OrbitPose } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { drawRichLabel } from '../shared/math-label';
import { KOBRA } from '../../data/heavy-ion';
import { trackLines, overlay, viridisFor, pointAt, type TrackPath, type P3 } from './_hi7-common';
import { buildKobra, frameAt, toWorld, S, type PartName } from './_hi12k-geo';
import { makeProducts, trace, measure, kin, brhoOf, bgOfBeta, nuclide, BRHO_K, type Product, type Pid } from './_hi12k-phys';

const STATES = ['rare', 'production', 'rigidity', 'identify', 'isol', 'recoil', 'status'] as const;
type St = (typeof STATES)[number];

const E_AR = KOBRA.KOBRA_FIRST_BEAM.value as number; // 16.5 MeV/u
const E_NA = KOBRA.KOBRA_ISOL_NA25.value as number; // 16.4 MeV/u
const [BRHO_MIN, BRHO_MAX] = KOBRA.KOBRA_BRHO_TM.value as readonly number[];
const DP = (KOBRA.KOBRA_DP_ACCEPT_PCT.value as number) / 100;
const [PPAC_MM, TOF_NS] = KOBRA.KOBRA_PID_RES.value as readonly number[];
const SI_PCT = 1.6;
const MONO = "'JetBrains Mono Variable', ui-monospace, monospace";
const [WF_L] = KOBRA.KOBRA_WIEN.value as readonly number[];
const RES = { ppacFwhmMm: PPAC_MM, tofFwhmNs: TOF_NS, deFwhmPct: SI_PCT };
const AR = kin(E_AR);
const TILT = 0.06; // swinger tilt on target, rad, toward the outside of the bends (figure only: just outside the ±40 mrad acceptance)
const SLIT_F1 = 0.164; // ±4 % × 4.1 m
const FLIGHT = 2.6; // figure seconds for a beam-velocity ion F0 → F3
const EMIT = 1.8; // spread of emission times, figure seconds

/** Stable nuclides up to argon (Z, A) — textbook data, drawn as filled squares on the chart. */
const STABLE: [number, number][] = [
  [1, 1], [1, 2], [2, 3], [2, 4], [3, 6], [3, 7], [4, 9], [5, 10], [5, 11], [6, 12], [6, 13], [7, 14], [7, 15], [8, 16], [8, 17], [8, 18], [9, 19],
  [10, 20], [10, 21], [10, 22], [11, 23], [12, 24], [12, 25], [12, 26], [13, 27], [14, 28], [14, 29], [14, 30], [15, 31], [16, 32], [16, 33], [16, 34], [16, 36],
  [17, 35], [17, 37], [18, 36], [18, 38], [18, 40],
];
const isStable = (z: number, a: number) => STABLE.some(([zz, aa]) => zz === z && aa === a);
const boundN = (z: number, n: number) => n >= Math.max(0, z - 3) && n <= Math.round(1.55 * z + 3);

interface Ev {
  p: Product;
  path: TrackPath;
  end: 'F3' | 'slitF1' | 'slitF2' | 'wall';
  tEnd: number;
  kind: 'prod' | 'beam' | 'recoil' | 'isol';
  pid?: Pid;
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
    const vir = viridisFor(dark);
    const zCol = (z: number) => vir(clamp((z - 3) / 15));
    const narrow = () => st.size.w < 600;

    let state: St = 'rare';
    let ts = 1e3;
    let seed = 1;
    let brhoSet = 1.18;
    let degrader = true;
    let wien = true;
    let shift = 0;
    let shiftT = 0;
    const DUR: Record<St, number> = { rare: 5.2, production: 5.0, rigidity: 5.2, identify: 5.4, isol: 5.2, recoil: 5.2, status: 1.5 };

    // ---------------- geometry ----------------
    const F = (s: number) => frameAt(s).p;
    const mid = (a: P3, b: P3): [number, number, number] => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const dist = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const pF0 = F(S.F0);
    const pF2 = F(S.F2);
    const pF3 = F(S.F3);
    const pD2 = F(S.D2[1]);
    const pEnd2 = F(S.END2);
    const lineMid = mid(mid(pF0, pF3), pD2);
    const ext = Math.max(dist(pF0, pF3), dist(pF0, pD2)) + 4;
    const wfMid = F((S.WF[0] + S.WF[1]) / 2);
    const POSES: Record<St, OrbitPose> = {
      rare: { az: -2.35, polar: 0.82, radius: ext * 1.45, target: lineMid },
      production: { az: -2.0, polar: 1.05, radius: 4.6, target: [0, 0, 0.6] },
      rigidity: { az: -2.4, polar: 0.35, radius: dist(pF0, pD2) * 1.55 + 4, target: mid(pF0, pD2) },
      identify: { az: -2.6, polar: 1.0, radius: 2.4, target: pF3 },
      isol: { az: -2.15, polar: 0.7, radius: ext * 1.4, target: lineMid },
      recoil: { az: -2.75, polar: 0.62, radius: dist(pF2, pF3) * 1.05 + 3, target: mid(pF2, pF3) },
      status: { az: -2.35, polar: 0.78, radius: (dist(pF0, pEnd2) + 4) * 1.3, target: mid(mid(pF0, pEnd2), pD2) },
    };

    const st = await createStage3D(ctx, THREE, {
      pose: POSES.rare,
      autoRotate: 0.02,
      tick(dt) {
        ts = ctx.reducedMotion ? 1e3 : ts + dt;
        if (dt > 0) shift = approach(shift, shiftT, dt, 0.35);
        if (Math.abs(shift - shiftT) < 1e-3) shift = shiftT;
        update();
        return ts < DUR[state] + 0.3 || shift !== shiftT || dt <= 0;
      },
    });
    const { scene, c } = st;
    const geo = buildKobra(THREE, c, { dark, quality: ctx.quality });
    scene.add(geo.group);
    geo.setSlitF1(SLIT_F1);
    const dumpBox = new THREE.Box3().setFromObject(geo.parts.dump);
    const dumpC = dumpBox.isEmpty() ? new THREE.Vector3(...toWorld(S.D1[1] + 0.4, -0.45, 0)) : dumpBox.getCenter(new THREE.Vector3());

    // primary beam (continuous): upstream → swinger → tilted onto F0 → onward on the outside of the bend (it is stiffer
    // than the setting and outside the angular acceptance) into the dump drawn by the geometry
    const sD1 = S.D1[0];
    const beamPts: P3[] = [[0, 0, -4.5], toWorld(S.SW1, 0, 0), toWorld(S.SW2, TILT * S.SW2, 0), [0, 0, 0], toWorld(sD1 * 0.5, TILT * sD1 * 0.5, 0), toWorld(sD1, TILT * sD1 * 0.9, 0), [dumpC.x, dumpC.y, dumpC.z]];
    const mkLine = (pts: P3[], col: THREE.Color, op: number) => {
      const g = new THREE.BufferGeometry().setFromPoints(pts.map((p) => new THREE.Vector3(...p)));
      const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }));
      scene.add(l);
      return l;
    };
    const beamLine = mkLine(beamPts, c.accent, 0.9);
    const isolIn = mkLine([[0, 0, -4.5], [0, 0, 0]], c.accent, 0.9);

    // ---------------- events ----------------
    const evG = new THREE.Group();
    scene.add(evG);
    let evs: Ev[] = [];
    let linesPass: ReturnType<typeof trackLines> | null = null;
    let linesStop: ReturnType<typeof trackLines> | null = null;
    const headGeo = new THREE.BufferGeometry();
    const headMat = new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false });
    const heads = new THREE.Points(headGeo, headMat);
    heads.frustumCulled = false;
    scene.add(heads);
    const stopGeo = new THREE.BufferGeometry();
    const stopMat = new THREE.PointsMaterial({ size: 5, sizeAttenuation: false, color: c.fg, transparent: true, opacity: 0.8, depthWrite: false });
    const stops = new THREE.Points(stopGeo, stopMat);
    stops.frustumCulled = false;
    scene.add(stops);
    let pidAll: { pid: Pid; t: number; col: string }[] = [];
    let produced: Product[] = [];

    const toPath = (tr: ReturnType<typeof trace>, p: Product, col: THREE.Color): TrackPath => {
      const v = (AR.beta / p.beta) * (FLIGHT / (S.F3 - S.F0)); // figure seconds per metre
      const pts: P3[] = [];
      const tt: number[] = [];
      for (let i = 0; i < tr.s.length; i++) {
        pts.push(toWorld(tr.s[i], tr.x[i], tr.y[i]));
        tt.push(p.t0 + tr.s[i] * v);
      }
      return { pts, ts: tt, col, cut: 99 };
    };

    const buildLines = () => {
      for (const l of [linesPass, linesStop]) if (l) {
        evG.remove(l.obj);
        l.obj.geometry.dispose();
        (l.obj.material as THREE.Material).dispose();
      }
      linesPass = trackLines(THREE, evs.filter((e) => e.end === 'F3').map((e) => e.path), 0.85);
      linesStop = trackLines(THREE, evs.filter((e) => e.end !== 'F3').map((e) => e.path), dark ? 0.32 : 0.4);
      evG.add(linesPass.obj, linesStop.obj);
      headGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(evs.length * 3), 3));
      const cols = new Float32Array(evs.length * 3);
      evs.forEach((e, i) => cols.set([e.path.col.r, e.path.col.g, e.path.col.b], i * 3));
      headGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
      const sp = new Float32Array(evs.length * 3);
      evs.forEach((e, i) => sp.set(e.path.pts[e.path.pts.length - 1], i * 3));
      stopGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    };

    /** Products of 40Ar + C traced at the current Bρ. */
    const genProducts = (n: number, keepPid: boolean) => {
      const rnd = mulberry32(700 + seed * 131);
      produced = makeProducts(rnd, n, { zp: 18, ap: 40, eMevU: E_AR, tilt: TILT, emit: EMIT });
      const out: Ev[] = [];
      for (const p of produced) {
        const tr = trace(p.thx, p.thy, p.brho / brhoSet - 1, { slitF1: SLIT_F1 });
        const col = new THREE.Color(zCol(p.z));
        const path = toPath(tr, p, col);
        const ev: Ev = { p, path, end: tr.end, tEnd: path.ts[path.ts.length - 1], kind: 'prod' };
        if (tr.end === 'F3') ev.pid = measure(p, brhoSet, rnd, RES);
        out.push(ev);
      }
      if (!keepPid) pidAll = [];
      else pidAll.forEach((q) => (q.t = -1)); // earlier events: already there
      out.forEach((e) => e.pid && pidAll.push({ pid: e.pid, t: e.tEnd, col: zCol(e.p.z) }));
      if (pidAll.length > 4000) pidAll = pidAll.slice(-4000);
      return out;
    };

    /** The 2024 ISOL beam: 25Na5+ with 40Ar8+ and 15N3+ (same A/Q = 5, same speed). Composition schematic. */
    const genIsol = () => {
      const rnd = mulberry32(900 + seed * 17);
      const k = kin(E_NA);
      const brhoNa = brhoOf(25, 5, k.bg);
      const species: [number, number, number, number][] = [
        [11, 25, 5, 0.45],
        [18, 40, 8, 0.33],
        [7, 15, 3, 0.22],
      ];
      // degrader: relative momentum loss ∝ Z²/(A β²), scaled so 25Na loses 1.5 %; D2 is retuned for 25Na
      const loss = (z: number, a: number) => 0.015 * ((z * z) / a) / (121 / 25);
      const n = Math.round(150 * ctx.quality) + 40;
      const out: Ev[] = [];
      pidAll = [];
      for (let i = 0; i < n; i++) {
        const u = rnd();
        const sp = u < species[0][3] ? species[0] : u < species[0][3] + species[1][3] ? species[1] : species[2];
        const [z, a, q] = sp;
        const beta = k.beta * (1 + 0.001 * gaussian(rnd));
        const bg = bgOfBeta(beta);
        const p: Product = { z, a, q, beta, bg, thx: 0.006 * gaussian(rnd), thy: 0.006 * gaussian(rnd), brho: brhoOf(a, q, bg), t0: rnd() * EMIT };
        const post = degrader ? -(loss(z, a) - loss(11, 25)) : 0;
        const tr = trace(p.thx, p.thy, p.brho / brhoNa - 1, { slitF1: SLIT_F1, slitF2: degrader ? 0.02 : undefined, post });
        const path = toPath(tr, p, new THREE.Color(zCol(z)));
        // upstream part: the beam arrives from SCL3 along the beam line
        path.pts.unshift([0, 0, -4.5]);
        path.ts.unshift(p.t0 - 4.5 * (FLIGHT / (S.F3 - S.F0)));
        const ev: Ev = { p, path, end: tr.end, tEnd: path.ts[path.ts.length - 1], kind: 'isol' };
        if (tr.end === 'F3') {
          ev.pid = measure(p, brhoNa, rnd, RES);
          pidAll.push({ pid: ev.pid, t: ev.tEnd, col: zCol(z) });
        }
        out.push(ev);
      }
      return out;
    };

    /** Wien-filter design case: beam of mass 20, 1 MeV/u, charge 6 on a hydrogen target; capture recoils (mass 21) at 20/21 of its speed. */
    const genRecoil = () => {
      const rnd = mulberry32(300 + seed * 53);
      const kb = kin(1.0);
      const brho = brhoOf(20, 6, kb.bg);
      const out: Ev[] = [];
      const nb = Math.round(120 * ctx.quality) + 30;
      const nr = 7;
      // deflection of the faster beam in the filter set for the recoils: Δθ ≈ (B L / Bρ)·(Δv/v), with E = 2 kV/mm
      const vR = kb.beta * (20 / 21) * 0.299792458e9;
      const Bw = 2e6 / vR;
      const dth = ((Bw * WF_L) / brho) * (1 / 21);
      const kick = (s: number) => {
        if (!wien || s <= S.WF[0]) return 0;
        if (s <= S.WF[1]) return (0.5 * dth * (s - S.WF[0]) ** 2) / WF_L;
        return dth * (WF_L / 2 + (s - S.WF[1]));
      };
      for (let i = 0; i < nb + nr; i++) {
        const rec = i >= nb;
        const beta = kb.beta * (rec ? 20 / 21 : 1);
        const bg = bgOfBeta(beta);
        const a = rec ? 21 : 20;
        const p: Product = { z: rec ? 11 : 10, a, q: 6, beta, bg, thx: (rec ? 0.006 : 0.002) * gaussian(rnd), thy: (rec ? 0.006 : 0.002) * gaussian(rnd), brho, t0: rnd() * EMIT };
        const tr = trace(p.thx, p.thy, 0.001 * gaussian(rnd), { slitF1: SLIT_F1, kick: rec ? undefined : kick, slitF2: undefined });
        // F3 slit: the deflected beam is stopped there
        let end = tr.end;
        if (end === 'F3' && Math.abs(tr.x[tr.x.length - 1]) > 0.03) end = 'wall';
        const col = rec ? c.accent : c.mix(dark ? 0.55 : 0.5);
        const path = toPath(tr, p, col);
        out.push({ p, path, end, tEnd: path.ts[path.ts.length - 1], kind: rec ? 'recoil' : 'beam' });
      }
      return out;
    };

    const gen = () => {
      if (state === 'isol') evs = genIsol();
      else if (state === 'recoil') evs = genRecoil();
      else evs = genProducts(Math.round((state === 'identify' ? 900 : 420) * ctx.quality) + 80, state === 'identify');
      buildLines();
      textFor(state);
    };

    // ---------------- HUD ----------------
    const hud = st.hud;
    const lab = (part: PartName, key: string, o: Parameters<typeof hud.anchor>[2] = {}) => ({ part, a: hud.anchor(L(key), geo.anchors[part], { align: 'center', dy: -8, ...o }) });
    const A = {
      target: lab('target', 'target', { dy: 16 }),
      swinger: lab('swinger', 'swinger'),
      dump: lab('dump', 'dump'),
      D1: lab('D1', 'd1'),
      D2: lab('D2', 'd2'),
      F1: lab('chamberF1', 'f1'),
      F2: lab('chamberF2', 'f2'),
      F3: lab('chamberF3', 'f3'),
      wien: lab('wien', 'wien'),
      slitF1: lab('slitF1', 'slitF1', { align: 'left', dx: 8 }),
      ppac: lab('ppacF3', 'ppac', { align: 'right', dx: -10 }),
      plastic: lab('plasticF3', 'plastic', { align: 'left', dx: 10, dy: 10 }),
      si: lab('siF3', 'si', { align: 'left', dx: 10, dy: -10 }),
      stage2: lab('stage2', 'stage2'),
      secTarget: lab('secondaryTarget', 'secTarget', { align: 'left', dx: 10 }),
      beamIn: lab('beamIn', 'beamIn', { align: 'left', dx: 8 }),
      quads: lab('quads', 'quads'),
    };
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55;white-space:normal');
    const hNote = hud.fixed('left:14px;bottom:52px;opacity:.85;white-space:normal');

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const replay = () => {
      gen();
      ts = ctx.reducedMotion ? 1e3 : 0;
    };
    const bNew = ui.button(L('ctl.newEvent'), () => {
      seed++;
      replay();
    });
    const sB = ui.slider(L('ctl.brho'), { min: 0.96, max: 1.56, step: 0.02, value: brhoSet, format: (v) => `${f2(v)} T m` }, (v) => {
      brhoSet = v;
      replay();
    });
    const cDeg = ui.choice(L('ctl.degrader'), [{ value: 'off', label: L('ctl.off') }, { value: 'on', label: L('ctl.on') }], 'on', (v) => {
      degrader = v === 'on';
      replay();
    });
    const cWien = ui.choice(L('ctl.wien'), [{ value: 'off', label: L('ctl.off') }, { value: 'on', label: L('ctl.on') }], 'on', (v) => {
      wien = v === 'on';
      geo.setWien(state === 'recoil' && wien);
      replay();
    });
    const ctlRoot = () => ctx.container.querySelector(':scope > [class^="figctl-"]') as HTMLElement | null;

    // ---------------- overlay insets (2D) ----------------
    const ov = overlay(ctx);
    const insetRect = () => {
      const w = st.size.w;
      const h = st.size.h;
      if (narrow()) {
        const ih = Math.min(170, h * 0.36);
        return { x: 46, y: h - ih - 40, w: w - 64, h: ih, box: { x: 0, y: h - ih - 66, w, h: ih + 66 } };
      }
      const iw = Math.min(300, w * 0.36);
      const ih = Math.min(190, h * 0.4);
      return { x: w - iw - 22, y: h - ih - 44, w: iw, h: ih, box: { x: w - iw - 70, y: h - ih - 74, w: iw + 70, h: ih + 74 } };
    };
    const plate = (g: CanvasRenderingContext2D, b: { x: number; y: number; w: number; h: number }, a: number) => {
      g.save();
      g.globalAlpha = (dark ? 0.82 : 0.88) * a;
      g.fillStyle = th.bg;
      g.fillRect(b.x, b.y, b.w, b.h);
      g.restore();
    };
    const title = (g: CanvasRenderingContext2D, r: { x: number; y: number }, s: string) => drawRichLabel(g, s, r.x - 34, r.y - 16, { size: 12, color: th.fg, baseline: 'middle' });

    /** Chart of nuclides (N across, Z up) for Z ≤ 18: bound region faint, stable filled, this event's products coloured. */
    const drawChart = (g: CanvasRenderingContext2D, a: number, withProducts: boolean, clock: number) => {
      const r = insetRect();
      plate(g, r.box, a);
      g.save();
      g.globalAlpha = a;
      const pl = plot(g, ctx, r, { min: -0.5, max: 26.5, label: L('axN'), ticks: [0, 10, 20].map((v) => ({ v })) }, { min: 0.5, max: 18.5, label: L('axZ'), ticks: [2, 8, 18].map((v) => ({ v })) });
      pl.axes();
      const cw = Math.max(2, pl.X(1) - pl.X(0) - 0.6);
      const ch = Math.max(2, pl.Y(0) - pl.Y(1) - 0.6);
      const hits = new Map<string, number>();
      if (withProducts) for (const e of evs) if (e.p.t0 <= clock) hits.set(`${e.p.z},${e.p.a}`, (hits.get(`${e.p.z},${e.p.a}`) ?? 0) + 1);
      for (let z = 1; z <= 18; z++)
        for (let n = 0; n <= 26; n++) {
          if (!boundN(z, n) && !isStable(z, z + n)) continue;
          const x = pl.X(n) - cw / 2;
          const y = pl.Y(z) - ch / 2;
          const stable = isStable(z, z + n);
          const k = hits.get(`${z},${z + n}`) ?? 0;
          if (k > 0) {
            g.fillStyle = zCol(z);
            g.globalAlpha = a * Math.min(1, 0.45 + 0.12 * k);
            g.fillRect(x, y, cw, ch);
            g.globalAlpha = a;
          }
          if (stable) {
            g.fillStyle = th.fg;
            g.globalAlpha = a * (k > 0 ? 0.55 : 0.85);
            g.fillRect(x + cw * 0.2, y + ch * 0.2, cw * 0.6, ch * 0.6);
            g.globalAlpha = a;
          } else {
            g.strokeStyle = th.fg;
            g.globalAlpha = a * 0.25;
            g.lineWidth = 0.7;
            g.strokeRect(x + 0.35, y + 0.35, cw - 0.7, ch - 0.7);
            g.globalAlpha = a;
          }
        }
      // projectile
      g.strokeStyle = th.accent;
      g.lineWidth = 1.5;
      g.strokeRect(pl.X(22) - cw / 2 - 1, pl.Y(18) - ch / 2 - 1, cw + 2, ch + 2);
      title(g, r, withProducts ? L('chartProducts') : L('chartTitle'));
      drawRichLabel(g, L('chartStable'), pl.X(26.5), pl.Y(3), { size: 11, color: th.fg, align: 'right', baseline: 'middle' });
      g.restore();
    };

    /** Products against Bρ (histogram), the accepted window shaded. */
    const drawBrho = (g: CanvasRenderingContext2D, a: number) => {
      const r = insetRect();
      plate(g, r.box, a);
      g.save();
      g.globalAlpha = a;
      const lo = 0.9;
      const hi = 1.6;
      const nb = 42;
      const all = new Array(nb).fill(0);
      const pass = new Array(nb).fill(0);
      for (const e of evs) {
        const b = Math.floor(((e.p.brho - lo) / (hi - lo)) * nb);
        if (b < 0 || b >= nb) continue;
        all[b]++;
        if (e.end === 'F3') pass[b]++;
      }
      const ymax = Math.max(4, ...all) * 1.1;
      const pl = plot(g, ctx, r, { min: lo, max: hi, label: L('axBrho'), ticks: [1.0, 1.2, 1.4, 1.6].map((v) => ({ v, label: f1(v) })) }, { min: 0, max: ymax, label: L('axCount'), ticks: [] });
      g.fillStyle = th.accent;
      g.globalAlpha = a * 0.16;
      g.fillRect(pl.X(brhoSet * (1 - DP)), r.y, pl.X(brhoSet * (1 + DP)) - pl.X(brhoSet * (1 - DP)), r.h);
      g.globalAlpha = a;
      const bw = (pl.X(hi) - pl.X(lo)) / nb;
      for (let i = 0; i < nb; i++) {
        const x = pl.X(lo + ((hi - lo) * i) / nb);
        g.fillStyle = th.fg;
        g.globalAlpha = a * 0.35;
        g.fillRect(x + 0.5, pl.Y(all[i]), bw - 1, pl.Y(0) - pl.Y(all[i]));
        g.fillStyle = th.accent;
        g.globalAlpha = a * 0.9;
        g.fillRect(x + 0.5, pl.Y(pass[i]), bw - 1, pl.Y(0) - pl.Y(pass[i]));
      }
      g.globalAlpha = a;
      pl.axes();
      pl.vline(AR.bg * BRHO_K * (40 / 18), { color: th.fg, dash: [3, 3], alpha: 0.6 });
      drawRichLabel(g, L('beamMark'), pl.X(AR.bg * BRHO_K * (40 / 18)) + 4, r.y + 8, { size: 11, color: th.fg, baseline: 'middle' });
      title(g, r, L('brhoTitle'));
      g.restore();
    };

    /** Z against A/Q as nuclei arrive at F3. */
    const drawPid = (g: CanvasRenderingContext2D, a: number, clock: number, isol: boolean) => {
      const r = insetRect();
      plate(g, r.box, a);
      g.save();
      g.globalAlpha = a;
      const xa = isol ? { min: 4.7, max: 5.3, label: L('axAQ'), ticks: [4.8, 5.0, 5.2].map((v) => ({ v, label: f1(v) })) } : { min: 1.6, max: 3.0, label: L('axAQ'), ticks: [1.8, 2.0, 2.2, 2.4, 2.6, 2.8].map((v) => ({ v, label: f1(v) })) };
      const pl = plot(g, ctx, r, xa, { min: 2, max: 19, label: L('axZ'), ticks: [4, 8, 12, 16].map((v) => ({ v })) });
      pl.axes();
      const groups = new Map<string, { n: number; x: number; y: number; z: number; a: number }>();
      let shown = 0;
      for (const q of pidAll) {
        if (q.t > clock) continue;
        if (q.pid.aqm < xa.min || q.pid.aqm > xa.max) continue;
        shown++;
        g.fillStyle = q.col;
        g.globalAlpha = a * 0.85;
        g.fillRect(pl.X(q.pid.aqm) - 1.2, pl.Y(q.pid.zm) - 1.2, 2.4, 2.4);
        const key = `${q.pid.z},${Math.round(q.pid.aq * 100)}`;
        const gr = groups.get(key) ?? { n: 0, x: 0, y: 0, z: q.pid.z, a: 0 };
        gr.n++;
        gr.x += q.pid.aqm;
        gr.y += q.pid.zm;
        groups.set(key, gr);
      }
      g.globalAlpha = a;
      // label the bigger groups with their nuclide (A from A/Q × Q, Q = Z here except the ISOL charge states)
      const evA = new Map<string, number>();
      for (const e of evs) if (e.pid) evA.set(`${e.p.z},${Math.round((e.p.a / e.p.q) * 100)}`, e.p.a);
      const lst = [...groups.entries()].filter(([, gr]) => gr.n >= 3).sort((p, q) => q[1].n - p[1].n).slice(0, narrow() ? 5 : 9);
      for (const [k, gr] of lst) {
        const am = evA.get(k);
        if (!am) continue;
        drawRichLabel(g, nuclide(gr.z, am), pl.X(gr.x / gr.n) + 5, pl.Y(gr.y / gr.n) - 6, { size: 11, color: th.fg, baseline: 'middle' });
      }
      title(g, r, `${L('pidTitle')} (${f0(shown)})`);
      g.restore();
    };

    /** Status timeline (built / planned). */
    const drawTimeline = (g: CanvasRenderingContext2D, a: number) => {
      const r = insetRect();
      plate(g, r.box, a);
      g.save();
      g.globalAlpha = a;
      const x0 = r.x - 30;
      const x1 = r.x + r.w;
      const yr = (y: number) => x0 + ((y - 2021) / (2028.6 - 2021)) * (x1 - x0);
      const y = r.y + 14;
      g.strokeStyle = th.fg;
      g.globalAlpha = a * 0.6;
      g.beginPath();
      g.moveTo(yr(2021), y);
      g.lineTo(yr(2026.95), y);
      g.stroke();
      g.setLineDash([3, 3]);
      g.beginPath();
      g.moveTo(yr(2026.95), y);
      g.lineTo(yr(2028.6), y);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = a;
      for (const yy of [2021, 2023, 2025, 2027])
        drawRichLabel(g, String(yy), yr(yy), y - 10, { size: 11, color: th.fg, align: 'center', baseline: 'middle', family: MONO });
      const items: [number, string, boolean][] = [
        [2021.5, L('tl2021'), false],
        [2023.45, L('tl2023'), false],
        [2024.6, L('tl2024'), false],
        [2025.4, L('tl2025'), false],
        [2026.5, L('tl2026'), true],
        [2028.5, L('tl2028'), true],
      ];
      const lh = Math.min(22, (r.h - 22) / items.length);
      items.forEach(([t, s, plan], i) => {
        const yy = y + 16 + i * lh;
        g.fillStyle = plan ? th.fg : th.accent;
        g.globalAlpha = a * (plan ? 0.6 : 1);
        g.beginPath();
        g.arc(yr(t), y, 3, 0, Math.PI * 2);
        if (plan) {
          g.strokeStyle = th.fg;
          g.stroke();
        } else g.fill();
        g.globalAlpha = a * 0.35;
        g.strokeStyle = th.fg;
        g.beginPath();
        g.moveTo(yr(t), y + 3);
        g.lineTo(yr(t), yy - 5);
        g.stroke();
        g.globalAlpha = a;
        const right = yr(t) > (x0 + x1) / 2;
        g.globalAlpha = a * (plan ? 0.75 : 1);
        drawRichLabel(g, s, yr(t) + (right ? -4 : 4), yy, { size: 11, color: th.fg, align: right ? 'right' : 'left', baseline: 'middle' });
        g.globalAlpha = a;
      });
      g.restore();
    };

    // ---------------- text ----------------
    const textFor = (s: St) => {
      const mono = (t: string) => `<span style="font:11px var(--font-mono,monospace)">${t}</span>`;
      let top = '';
      let note = '';
      if (s === 'rare') {
        top = `${L('topRare')}<br>${L('badge')}`;
        note = L('noteRare');
      } else if (s === 'production') {
        top = `${L('topProd')}<br>${mono(`⁴⁰Ar, ${f1(E_AR)} MeV/u, β ≈ ${f2(AR.beta)}`)}`;
        note = L('noteProd');
      } else if (s === 'rigidity') {
        const passN = evs.filter((e) => e.end === 'F3').length;
        const aq = brhoSet / (BRHO_K * AR.bg);
        top = `${mono(`Bρ = ${f2(brhoSet)} T m,  Δp/p ±${f0(DP * 100)} %`)}<br>${L('topRig').replace('{aq}', f2(aq))}<br>${L('topRigPass').replace('{n}', f0(passN)).replace('{m}', f0(evs.length))}`;
        note = L('noteRig');
      } else if (s === 'identify') {
        top = `${L('topId')}<br>${L('topId2')}`;
        note = L('noteId');
      } else if (s === 'isol') {
        top = `${L('topIsol')}<br>${degrader ? L('topIsolDeg') : L('topIsolNoDeg')}`;
        note = L('noteIsol');
      } else if (s === 'recoil') {
        const nr = evs.filter((e) => e.kind === 'recoil' && e.end === 'F3').length;
        const nb = evs.filter((e) => e.kind === 'beam' && e.end === 'F3').length;
        top = `${L('badgeWien')}<br>${L('topRec')}<br>${L('topRecCount').replace('{r}', f0(nr)).replace('{b}', f0(nb))}`;
        note = L('noteRec');
      } else if (s === 'status') {
        top = `${L('topStatus')}<br>${L('badge')}`;
        note = L('noteStatus');
      }
      hTop.innerHTML = top;
      hNote.textContent = note;
      layoutHud();
    };
    const layoutHud = () => {
      const nar = narrow();
      const cr = ctlRoot();
      const ch = cr && cr.style.display !== 'none' ? cr.offsetHeight : 0;
      if (nar) {
        hTop.style.top = `${34 + (ch ? ch + 8 : 0)}px`;
        hTop.style.maxWidth = 'calc(100% - 28px)';
        hNote.style.display = 'none';
      } else {
        hTop.style.top = '10px';
        hTop.style.maxWidth = '58%';
        hNote.style.display = '';
        hNote.style.top = '';
        hNote.style.bottom = `${ch ? ch + 22 : 14}px`;
        hNote.style.maxWidth = hasInset(state) ? `calc(100% - ${Math.min(300, st.size.w * 0.36) + 110}px)` : 'calc(100% - 40px)';
      }
    };
    const hasInset = (s: St) => s !== 'recoil';

    // ---------------- per frame ----------------
    const LEVELS: Record<St, Partial<Record<PartName, number>>> = {
      rare: { wien: 0.35 },
      production: { target: 2, swinger: 2, beamIn: 2, dump: 2, targetChamber: 1, quads: 0.6, D1: 0.6 },
      rigidity: { D1: 2, slitF1: 2, chamberF1: 1, dump: 1, D2: 1, quads: 1, hexapoles: 1, target: 1 },
      identify: { ppacF2: 2, ppacF3: 2, plasticF2: 2, plasticF3: 2, siF3: 2, chamberF2: 1, chamberF3: 1, slitF3: 1, slitF2: 1, quads: 0.5 },
      isol: { beamIn: 2, slitF1: 1.2, slitF2: 2, wien: 0.35 },
      recoil: { wien: 2, slitF3: 1.5, chamberF3: 1, chamberF2: 1, quads: 0.6 },
      status: { stage2: 1.2, secondaryTarget: 2, wien: 0.35 },
    };
    const ALL: PartName[] = Object.keys(geo.parts) as PartName[];
    const applyLevels = (s: St) => {
      const def = s === 'rare' || s === 'isol' || s === 'status' ? 1 : 0.3;
      for (const p of ALL) {
        let lv = LEVELS[s][p] ?? def;
        // the planned extension only where its "a plan" label is shown
        if (p === 'stage2' && s !== 'status') lv = 0;
        if (p === 'secondaryTarget' && s !== 'status') lv = 0;
        geo.setLevel(p, lv);
      }
      geo.setWien(s === 'recoil' && wien);
    };

    function update() {
      const s = state;
      const w = st.size.w;
      const h = st.size.h;
      const nar = narrow();
      const tl = ctx.reducedMotion ? 1e3 : ts;
      if (w > 1 && h > 1) st.camera.setViewOffset(w, h, 0, Math.round(h * 0.2 * shift), w, h);
      const showEv = s !== 'status';
      const clock = s === 'rare' ? tl - 0.6 : tl;
      evG.visible = showEv;
      heads.visible = showEv && !ctx.reducedMotion;
      stops.visible = showEv;
      linesPass?.set(clock, -1, s === 'rare' ? 0.5 : 0.85);
      linesStop?.set(clock, -1, s === 'identify' ? 0.12 : s === 'rare' ? 0.2 : dark ? 0.32 : 0.42);
      // heads
      const hp = headGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (hp) {
        for (let i = 0; i < evs.length; i++) {
          const e = evs[i];
          const on = clock >= e.path.ts[0] && clock <= e.tEnd;
          const q = on ? pointAt(e.path, clock) : ([0, -999, 0] as P3);
          hp.setXYZ(i, q[0], q[1], q[2]);
        }
        hp.needsUpdate = true;
      }
      // stop marks: only the stopped ones, after they stopped
      const sp = stopGeo.getAttribute('position') as THREE.BufferAttribute | undefined;
      if (sp) {
        for (let i = 0; i < evs.length; i++) {
          const e = evs[i];
          const q = e.end !== 'F3' && clock >= e.tEnd && s !== 'identify' ? e.path.pts[e.path.pts.length - 1] : ([0, -999, 0] as P3);
          sp.setXYZ(i, q[0], q[1], q[2]);
        }
        sp.needsUpdate = true;
      }
      beamLine.visible = s === 'rare' || s === 'production' || s === 'rigidity';
      isolIn.visible = s === 'isol';
      // labels
      const show = (k: keyof typeof A, on: boolean) => {
        A[k].a.alpha = on ? 0.95 : 0;
        A[k].a.el.style.background = nar ? `color-mix(in srgb, ${th.bg} 85%, transparent)` : '';
        A[k].a.el.style.padding = nar ? '0 3px' : '';
      };
      const whole = s === 'rare' || s === 'status' || s === 'isol';
      show('target', s === 'production' || (whole && !nar));
      show('swinger', s === 'production');
      show('dump', s === 'production' || (s === 'rigidity' && !nar));
      show('D1', whole || s === 'rigidity');
      show('D2', (whole && !nar) || s === 'rigidity');
      show('F1', whole || s === 'rigidity');
      show('F2', whole || s === 'recoil');
      show('F3', whole || s === 'recoil');
      show('wien', s === 'rare' || s === 'recoil' || (s === 'status' && !nar));
      show('slitF1', s === 'rigidity' && !nar);
      show('ppac', s === 'identify');
      show('plastic', s === 'identify');
      show('si', s === 'identify');
      show('stage2', s === 'status');
      show('secTarget', s === 'status' && !nar);
      show('beamIn', s === 'production' || s === 'isol');
      show('quads', s === 'production' && !nar);
      // insets
      const g = ov.begin(w, h);
      const a = clamp(tl * 2);
      if (s === 'rare') drawChart(g, a, false, 0);
      else if (s === 'production') drawChart(g, a, true, clock);
      else if (s === 'rigidity') drawBrho(g, a);
      else if (s === 'identify' || s === 'isol') drawPid(g, a, clock, s === 'isol');
      else if (s === 'status') drawTimeline(g, a);
      if (s === 'rigidity' || s === 'recoil') {
        // keep the pass counts current while the event plays
        if (Math.floor(tl * 4) !== lastQ) {
          lastQ = Math.floor(tl * 4);
          textFor(s);
        }
      }
    }
    let lastQ = -1;

    const apply = (s: St, immediate: boolean) => {
      const prev = state;
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      shiftT = narrow() && hasInset(s) ? 1 : 0;
      if (immediate || ctx.reducedMotion) shift = shiftT;
      const kind = (x: St) => (x === 'isol' ? 'i' : x === 'recoil' ? 'r' : 'p');
      if (kind(prev) !== kind(s) || (s === 'identify') !== (prev === 'identify') || evs.length === 0) gen();
      ui.only(s === 'production' ? [bNew] : s === 'rigidity' || s === 'identify' ? [sB, bNew] : s === 'isol' ? [cDeg, bNew] : s === 'recoil' ? [cWien, bNew] : []);
      sB.set(brhoSet);
      cDeg.set(degrader ? 'on' : 'off');
      cWien.set(wien ? 'on' : 'off');
      applyLevels(s);
      st.orbit.goTo(POSES[s], immediate);
      textFor(s);
      update();
      st.render();
      st.wake();
    };
    state = 'rare';
    gen();
    apply('rare', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        shiftT = narrow() && hasInset(state) ? 1 : 0;
        shift = shiftT;
        textFor(state);
        update();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ov.dispose();
        geo.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
