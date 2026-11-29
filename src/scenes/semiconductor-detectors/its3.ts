/**
 * sc.its3 — ALICE ITS2 -> ITS3 as a rotatable 3D figure (drag, or arrow keys when focused). Beam along z, 1 unit = 100 mm.
 *  its2        all seven ITS2 layers as real polygons of flat staves (radii 22.4 ... 391.8 mm, 12/16/20/24/30/42/48 staves,
 *              stave lengths 290 / 900 / 1500 mm). Staves are drawn at most as wide as their pitch (the real ones overlap
 *              slightly) and thicker than real. Control: inner barrel ITS2 / ITS3 (the inner three layers replaced), peel
 *              slider (hides layers from the outside in). The HUD table lists radius, stave count and material per layer.
 *  limits      camera zooms on the inner barrel; HUD bar: 0.35 % X0 of which silicon 0.05 % (50 um / 93.7 mm).
 *  flat-wafer  300 mm wafer, stitched sensor 266 mm x pi R0 (R0 = 19 mm) outlined with its repeating units; thickness
 *              775 um -> 50 um (slab thickness drawn x8).
 *  bending     the same sensor bends about the beam axis: flat -> half-cylinder of R = 19 mm (width pi R fixed). Control: bend.
 *  cylinder    three layers of two half-cylinders at 19 / 25.2 / 31.5 mm around a 16 mm beam pipe (indicative); carbon-foam
 *              spacers, air flow along z. The halves close in.
 *  material    X0 per layer 0.35 % -> 0.07 % (inner three), sigma(d0) inset: ITS2 shape from the simplified model in
 *              _sc3-common, ITS3 drawn as ITS2/2 (ITS3 design studies: "about a factor of two").
 * Dimensions: _sc7c-util.ts (ITS TDR CERN-LHCC-2013-024; ITS3 TDR CERN-LHCC-2024-003, design values as of 2025).
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { dprCap } from '../../lib/device';
import { SC } from '../../data/semiconductor';
import { ITS2 as ITS2G, sigmaD0 } from './_sc3-common';
import { Fader, ITS2_LAYERS, ITS3_LEN, ITS3_R, ITS3_RSU, K, PIPE_R_ITS2, PIPE_R_ITS3, Sheet, seg01 } from './_sc7c-util';

const STATES = ['its2', 'limits', 'flat-wafer', 'bending', 'cylinder', 'material'] as const;
type St = (typeof STATES)[number];
const R0 = SC.ITS3_R_INNER_MM.value as number;
const X0_SI_MM = 93.7;
const T_SI = SC.ITS3_SENSOR_THICKNESS_UM.value as number;
const SI_PCT = ((T_SI * 1e-3) / X0_SI_MM) * 100;
const X0_ITS3 = SC.ITS3_X0_PCT.value as number;
const WAFER_D = 300;
const THICK_EXAG = 8;
const DUR = 3.2;
const FOAM_ANG = [0, Math.PI / 2, Math.PI];

const POSES: Record<St, OrbitPose> = {
  its2: { az: 0.85, polar: 1.28, radius: 27, target: [0, 0, 0] },
  limits: { az: 0.85, polar: 1.2, radius: 4.4, target: [0, 0, 0] },
  'flat-wafer': { az: 0.35, polar: 0.62, radius: 6.6, target: [0, R0 * K, 0] },
  bending: { az: 0.75, polar: 1.12, radius: 4.1, target: [0, 0.12, 0] },
  cylinder: { az: 0.8, polar: 1.18, radius: 3.6, target: [0, 0, 0] },
  material: { az: 0.85, polar: 1.28, radius: 27, target: [0, 0, 0] },
};
const RADIUS_NOTE: Record<St, number> = { its2: 1, limits: 1, 'flat-wafer': 1, bending: 1, cylinder: 1, material: 1 };
void RADIUS_NOTE;

const ease = (x: number) => seg01(x, 0, 1);

const mod: SceneModule = {
  lightReady: true,
  states: STATES,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const f2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    let state: St = 'its2';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let scrubP: number | null = null;
    let variant: 'its2' | 'its3' = 'its2';
    let peel = 0;
    let bendOv: number | null = null;
    let rf = 1; // radius factor for narrow panels
    let narrow = false;
    let fading = false;

    const st = await createStage3D(ctx, THREE, {
      pose: POSES.its2,
      autoRotate: 0.04,
      tick(dt) {
        ts += dt;
        update(dt);
        return fading || ts < DUR + 0.3;
      },
    });
    const { scene, c } = st;
    const hud = st.hud;
    const neutral = c.mix(dark ? 0.62 : 0.6);
    const m4 = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const e4 = new THREE.Euler();
    const sc4 = new THREE.Vector3();
    const p4 = new THREE.Vector3();

    // ---------------- ITS2 staves (InstancedMesh per layer + edge lines)
    const its2F: Fader[] = [];
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    ITS2_LAYERS.forEach((ly, li) => {
      const f = new Fader();
      const pitch = (2 * Math.PI * ly.r) / ly.n;
      const w = Math.min(ly.w, pitch * 1.1);
      const t = ly.w > 20 ? 3 : 2;
      const mat = new THREE.MeshBasicMaterial({ color: li < 3 ? c.accent2 : neutral, transparent: true, opacity: 0, depthWrite: false });
      const mesh = new THREE.InstancedMesh(boxGeo, mat, ly.n);
      mesh.frustumCulled = false;
      const pts: number[] = [];
      const corners: [number, number, number][] = [];
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) corners.push([sx, sy, sz]);
      const edgeIdx: [number, number][] = [];
      for (let a = 0; a < 8; a++) for (const bit of [1, 2, 4]) if (!(a & bit)) edgeIdx.push([a, a | bit]);
      for (let i = 0; i < ly.n; i++) {
        const a = ((i + 0.5) / ly.n) * Math.PI * 2;
        e4.set(0, 0, a);
        q4.setFromEuler(e4);
        p4.set(ly.r * Math.cos(a) * K, ly.r * Math.sin(a) * K, 0);
        sc4.set(t * K, w * K, ly.len * K);
        m4.compose(p4, q4, sc4);
        mesh.setMatrixAt(i, m4);
        const wc = (k: [number, number, number]) => {
          const lx = (k[0] * t) / 2;
          const ly2 = (k[1] * w) / 2;
          return [(ly.r + lx) * Math.cos(a) - ly2 * Math.sin(a), (ly.r + lx) * Math.sin(a) + ly2 * Math.cos(a), (k[2] * ly.len) / 2].map((v, j) => (j < 2 ? v * K : v * K));
        };
        for (const [ea, eb] of edgeIdx) pts.push(...wc(corners[ea]), ...wc(corners[eb]));
      }
      const eg = new THREE.BufferGeometry();
      eg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const lm = new THREE.LineBasicMaterial({ color: li < 3 ? c.accent2 : neutral, transparent: true, opacity: 0 });
      const lines = new THREE.LineSegments(eg, lm);
      lines.frustumCulled = false;
      const g = new THREE.Group();
      g.add(mesh, lines);
      scene.add(g);
      f.add(g, [mat, lm], [li < 3 ? 0.4 : 0.22, li < 3 ? 0.95 : 0.7]);
      f.set(0, true);
      its2F.push(f);
    });

    // ---------------- beam pipes
    const mkPipe = (r: number, len: number) => {
      const pts: number[] = [];
      const nA = 40;
      const rings = 17;
      for (let k = 0; k < rings; k++) {
        const z = ((k / (rings - 1)) - 0.5) * len;
        for (let i = 0; i < nA; i++) {
          const a0 = (i / nA) * Math.PI * 2;
          const a1 = ((i + 1) / nA) * Math.PI * 2;
          pts.push(r * K * Math.cos(a0), r * K * Math.sin(a0), z * K, r * K * Math.cos(a1), r * K * Math.sin(a1), z * K);
        }
      }
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        pts.push(r * K * Math.cos(a), r * K * Math.sin(a), (-len / 2) * K, r * K * Math.cos(a), r * K * Math.sin(a), (len / 2) * K);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const lm = new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: 0 });
      const o = new THREE.LineSegments(g, lm);
      o.frustumCulled = false;
      scene.add(o);
      const f = new Fader();
      f.add(o, [lm], [0.5]);
      f.set(0, true);
      return f;
    };
    const pipe2 = mkPipe(PIPE_R_ITS2, 1600);
    const pipe3 = mkPipe(PIPE_R_ITS3, 1600);

    // ---------------- ITS3: half-cylinders (3 layers x 2 halves), foam, air arrows
    const its3F: Fader[] = [];
    const halves: THREE.Group[][] = [];
    const sheets: Sheet[] = [];
    const foamMat = new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: 0, depthWrite: false });
    const foamLm = new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: 0 });
    const foamF = new Fader();
    foamF.set(0, true);
    const foamGroups: THREE.Group[] = [];
    ITS3_R.forEach((r, li) => {
      const f = new Fader();
      const sh = new Sheet(r, ITS3_LEN);
      sheets.push(sh);
      const fm = new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
      const lm = new THREE.LineBasicMaterial({ color: c.accent, transparent: true, opacity: 0 });
      const pair: THREE.Group[] = [];
      for (const half of [0, 1]) {
        const g = new THREE.Group();
        g.add(new THREE.Mesh(sh.geo, fm), new THREE.LineSegments(sh.edges, lm));
        g.rotation.z = half ? Math.PI : 0;
        scene.add(g);
        pair.push(g);
      }
      halves.push(pair);
      f.add(pair[0], [fm, lm], [0.24, 0.95]);
      f.objs.push(pair[1]);
      f.set(0, true);
      its3F.push(f);
    });
    // foam blocks live in the two half groups of the layer pairs (0-1 and 1-2)
    const foamBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const foamEdgeGeo = new THREE.EdgesGeometry(foamBoxGeo);
    [0, 1].forEach((gi) => {
      for (const half of [0, 1]) {
        const grp = new THREE.Group();
        grp.rotation.z = half ? Math.PI : 0;
        for (const a of FOAM_ANG) {
          const r1 = ITS3_R[gi] + 0.8;
          const r2 = ITS3_R[gi + 1] - 0.8;
          const m = new THREE.Mesh(foamBoxGeo, foamMat);
          const rm = (r1 + r2) / 2;
          m.position.set(rm * Math.cos(a) * K, rm * Math.sin(a) * K, 0);
          m.rotation.z = a;
          m.scale.set((r2 - r1) * K, 3.5 * K, ITS3_LEN * K);
          const e = new THREE.LineSegments(foamEdgeGeo, foamLm);
          e.position.copy(m.position);
          e.rotation.z = a;
          e.scale.copy(m.scale);
          grp.add(m, e);
        }
        scene.add(grp);
        foamGroups.push(grp);
        halves[gi].push(grp); // follows layer gi's half motion
      }
    });
    foamF.add(foamGroups[0], [foamMat, foamLm], [0.5, 0.9]);
    foamGroups.slice(1).forEach((g) => foamF.objs.push(g));
    foamF.set(0, true);
    // the foam groups were pushed into `halves[gi]` after the pair: indices 2,3 of that array
    const airMat = new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: 0 });
    const airF = new Fader();
    const airG = new THREE.Group();
    const coneGeo = new THREE.ConeGeometry(0.012, 0.05, 8);
    for (const zz of [-0.9, -0.3, 0.3, 0.9]) {
      const m = new THREE.Mesh(coneGeo, airMat);
      m.rotation.x = Math.PI / 2; // cone axis +y -> +z
      const rm = (ITS3_R[1] + ITS3_R[2]) / 2;
      m.position.set(0.0, rm * K * Math.sin(Math.PI / 4) * 1.0, zz);
      m.position.x = rm * K * Math.cos(Math.PI / 4);
      airG.add(m);
    }
    scene.add(airG);
    airF.add(airG, [airMat], [0.85]);
    airF.set(0, true);

    // ---------------- flat wafer + morphing sensor
    const sensor = new Sheet(R0, ITS3_LEN);
    const sFill = new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false });
    const sLine = new THREE.LineBasicMaterial({ color: c.accent, transparent: true, opacity: 0 });
    const sensorG = new THREE.Group();
    sensorG.add(new THREE.Mesh(sensor.geo, sFill), new THREE.LineSegments(sensor.edges, sLine));
    scene.add(sensorG);
    const sensorF = new Fader();
    sensorF.add(sensorG, [sFill, sLine], [0.3, 1]);
    sensorF.set(0, true);
    const waferMat = new THREE.MeshBasicMaterial({ color: neutral, transparent: true, opacity: 0, depthWrite: false });
    const waferLine = new THREE.LineBasicMaterial({ color: neutral, transparent: true, opacity: 0 });
    const waferG = new THREE.Group();
    const waferMesh = new THREE.Mesh(new THREE.CylinderGeometry(WAFER_D * K / 2, WAFER_D * K / 2, 1, 72), waferMat);
    waferG.add(waferMesh);
    const ringPts: number[] = [];
    for (let i = 0; i < 72; i++) {
      const a0 = (i / 72) * Math.PI * 2;
      const a1 = ((i + 1) / 72) * Math.PI * 2;
      ringPts.push(Math.cos(a0) * WAFER_D * K / 2, 0, Math.sin(a0) * WAFER_D * K / 2, Math.cos(a1) * WAFER_D * K / 2, 0, Math.sin(a1) * WAFER_D * K / 2);
    }
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(ringPts, 3));
    const waferRing = new THREE.LineSegments(ringGeo, waferLine);
    waferG.add(waferRing);
    scene.add(waferG);
    const waferF = new Fader();
    waferF.add(waferG, [waferMat, waferLine], [0.1, 0.7]);
    waferF.set(0, true);

    // ---------------- labels
    const aWafer = hud.anchor(`${L('wafer')} ${WAFER_D} mm`, [(WAFER_D / 2) * K * 0.72, R0 * K, (WAFER_D / 2) * K * 0.72], { dx: 8, dy: 6 });
    const aSensor = hud.anchor(`${L('stitched')} ≈ ${SC.ITS3_SENSOR_LENGTH_CM.value} cm`, [0, R0 * K, -(ITS3_LEN / 2) * K], { align: 'right', color: th.accent, dx: -22, dy: -4 });
    const aFoam = hud.anchor(L('foam'), [((ITS3_R[0] + ITS3_R[1]) / 2) * K, 0, (ITS3_LEN / 2) * K], { color: th.accent2, dx: 10, dy: 8 });
    const aAir = hud.anchor(L('air'), [((ITS3_R[1] + ITS3_R[2]) / 2) * K * 0.7, ((ITS3_R[1] + ITS3_R[2]) / 2) * K * 0.7, 0.9], { dx: 10, dy: -16 });
    const aPipe = hud.anchor(L('pipeLabel'), [-PIPE_R_ITS3 * K, 0, -(ITS3_LEN / 2) * K], { color: th.accent2, align: 'right', dx: -6, dy: 12 });
    const aStave = hud.anchor(L('stave'), [ITS2_LAYERS[2].r * K * 0.7, ITS2_LAYERS[2].r * K * 0.7, (ITS2_LAYERS[2].len / 2) * K], { dx: 8, dy: -14 });
    const hTab = hud.fixed('left:14px;top:10px;line-height:1.55', true);
    const hNote = hud.fixed('left:14px;bottom:56px;opacity:.8;max-width:calc(100% - 28px);white-space:normal');
    const hNum = hud.fixed('right:14px;top:64px;text-align:right;line-height:1.5', true);
    const hBar = hud.fixed('right:14px;bottom:52px;width:200px;white-space:normal');
    // stacked material bar (limits)
    hBar.innerHTML = `<div style="font-size:12px;margin-bottom:3px;text-align:right">${L('matBar')}</div><div style="display:flex;height:12px;border:1px solid currentColor"><div style="flex:${SI_PCT};background:${th.accent}"></div><div style="flex:${0.35 - SI_PCT};background:${th.accent2};opacity:.55"></div></div><div style="font:11px var(--font-mono,monospace);margin-top:3px;line-height:1.45;text-align:right"><span style="color:${th.accent}">${L('silicon')} ≈ ${f2(SI_PCT)} %</span><br><span style="color:${th.accent2}">${L('everythingElse')} ≈ ${f2(0.35 - SI_PCT)} %</span></div>`;

    // d0 inset (material)
    const inset = document.createElement('canvas');
    inset.style.cssText = 'position:absolute;right:14px;bottom:52px;pointer-events:none;z-index:1;display:none';
    ctx.container.appendChild(inset);
    const drawInset = (p: number) => {
      const w = narrow ? 200 : 250;
      const h = narrow ? 118 : 150;
      const dpr = dprCap();
      if (inset.width !== Math.round(w * dpr)) {
        inset.width = Math.round(w * dpr);
        inset.height = Math.round(h * dpr);
        inset.style.width = `${w}px`;
        inset.style.height = `${h}px`;
      }
      const g = inset.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.fillStyle = th.bg;
      g.globalAlpha = 0.72;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
      const pl = plot(
        g,
        ctx,
        { x: 40, y: 22, w: w - 56, h: h - 22 - 34 },
        { min: 0.2, max: 10, log: true, label: '$p_T$ (GeV/$c$)', ticks: [0.3, 1, 3, 10].map((v) => ({ v, label: String(v) })) },
        { min: 5, max: 150, log: true, label: '', ticks: [10, 30, 100].map((v) => ({ v, label: String(v) })) },
      );
      pl.axes();
      g.save();
      g.fillStyle = th.fg;
      g.globalAlpha = 0.85;
      g.font = '12px system-ui, sans-serif';
      g.fillText(`σ(d₀) (µm)`, 8, 13);
      g.restore();
      const q = seg01(p, 0.1, 1);
      pl.curve((x) => sigmaD0(ITS2G, x), { color: th.accent2, width: 1.75, progress: q }, 120);
      pl.curve((x) => sigmaD0(ITS2G, x) / 2, { color: th.accent, width: 1.75, progress: q }, 120);
      if (q > 0.95) {
        g.save();
        g.font = '11px ui-monospace, monospace';
        g.fillStyle = th.accent2;
        g.fillText('ITS2', pl.X(10) - 30, pl.Y(sigmaD0(ITS2G, 10)) - 6);
        g.fillStyle = th.accent;
        g.fillText('ITS3', pl.X(10) - 30, pl.Y(sigmaD0(ITS2G, 10) / 2) + 14);
        g.restore();
      }
    };

    // ---------------- controls
    const ui = createFigureControls(ctx, {
      onChange: () => {
        layout(false);
        update(0);
        st.render();
        st.wake();
      },
    });
    const ctlVariant = ui.choice(
      L('ctl.inner'),
      [
        { value: 'its2' as const, label: 'ITS2' },
        { value: 'its3' as const, label: 'ITS3' },
      ],
      'its2',
      (v) => (variant = v),
    );
    const ctlPeel = ui.slider(L('ctl.peel'), { min: 0, max: 6, step: 1, value: 0, format: (v) => `${v}` }, (v) => (peel = v));
    const ctlBend = ui.slider(L('ctl.bend'), { min: 0, max: 1, step: 0.01, value: 0, format: (v) => `${f0(v * 100)} %` }, (v) => (bendOv = v));

    // ---------------- table / state logic
    const layerVisible = (i: number) => i < 7 - peel;
    const rows = () => {
      const out: string[] = [];
      for (let i = 0; i < 7; i++) {
        if (!layerVisible(i)) continue;
        const ly = ITS2_LAYERS[i];
        const isIts3 = i < 3 && variant === 'its3';
        if (i < 3 && state === 'material') {
          out.push(narrow ? `L${i} ${f1(ly.r)}→${f1(ITS3_R[i])} mm ${f2(ly.x0)}→${f2(X0_ITS3)} %` : `L${i}  ${f1(ly.r)} → ${f1(ITS3_R[i])} mm  ${f2(ly.x0)} → ${f2(X0_ITS3)} % X₀`);
          continue;
        }
        const r = isIts3 ? ITS3_R[i] : ly.r;
        const x0 = isIts3 ? X0_ITS3 : ly.x0;
        const what = isIts3 ? `2 ${L('halves')}` : `${ly.n} ${L('staves')}`;
        out.push(narrow ? `L${i} ${f1(r)} mm ×${isIts3 ? 2 : ly.n} ${f2(x0)} %` : `L${i}  ${f1(r)} mm  ${what}  ${f2(x0)} % X₀`);
      }
      return out.join('<br>');
    };
    const showsDetector = () => state === 'its2' || state === 'limits' || state === 'cylinder' || state === 'material';
    function layout(immediate: boolean) {
      const det = showsDetector();
      for (let i = 0; i < 7; i++) {
        const on = det && layerVisible(i);
        if (i < 3) {
          its2F[i].set(on && variant === 'its2' ? 1 : 0, immediate);
          its3F[i].set(on && variant === 'its3' ? 1 : 0, immediate);
        } else its2F[i].set(on ? 1 : 0, immediate);
      }
      pipe2.set(det && variant === 'its2' ? 1 : 0, immediate);
      pipe3.set((det && variant === 'its3') || state === 'bending' ? 1 : 0, immediate);
      foamF.set(state === 'cylinder' && variant === 'its3' && layerVisible(2) ? 1 : 0, immediate);
      airF.set(state === 'cylinder' && variant === 'its3' && layerVisible(2) ? 1 : 0, immediate);
      sensorF.set(state === 'flat-wafer' || state === 'bending' ? 1 : 0, immediate);
      waferF.set(state === 'flat-wafer' ? 1 : 0, immediate);
    }

    let lastKey = '';
    function update(dt: number) {
      const timed = ctx.reducedMotion ? 1 : Math.min(1, ts / DUR);
      const p = scrubP ?? timed;
      const pe = ease(p);
      // faders
      fading = false;
      for (const f of [...its2F, ...its3F, pipe2, pipe3, foamF, airF, sensorF, waferF]) if (f.step(dt)) fading = true;
      // morph sensor
      if (state === 'flat-wafer') sensor.bend(0.001);
      else if (state === 'bending') {
        sensor.bend(bendOv ?? Math.max(0.002, pe));
        if (bendOv === null) ctlBend.set(pe);
      }
      // wafer slab thickness
      const tUm = state === 'flat-wafer' ? 775 - (775 - T_SI) * pe : T_SI;
      const slab = Math.max(0.0015, tUm * 1e-3 * K * THICK_EXAG);
      waferMesh.scale.y = slab;
      waferMesh.position.y = R0 * K - slab / 2 - 0.0005;
      waferG.position.y = 0;
      waferRing.position.y = R0 * K - slab - 0.0005;
      // halves of the cylinder close in
      const gap = state === 'cylinder' ? (1 - pe) * 12 * K : 0;
      for (const gi of [0, 1, 2]) {
        halves[gi][0].position.y = gap;
        halves[gi][1].position.y = -gap;
        if (halves[gi][2]) {
          halves[gi][2].position.y = gap;
          halves[gi][3].position.y = -gap;
        }
      }
      // HUD
      const bendC = bendOv ?? Math.max(0.002, pe);
      const key = `${state}|${variant}|${peel}`;
      if (key !== lastKey) {
        lastKey = key;
        hTab.innerHTML = state === 'its2' || state === 'limits' || state === 'cylinder' || state === 'material' ? rows() : '';
        hBar.style.display = state === 'limits' ? 'block' : 'none';
        hNote.textContent = L(`note.${state}`);
      }
      if (state === 'flat-wafer') hNum.innerHTML = `${L('thinning')}<br><b>${f0(tUm)} µm</b>`;
      else if (state === 'bending') hNum.innerHTML = `${L('radius')}<br><b>${bendC < 0.03 ? '∞' : f0(R0 / bendC)} mm</b><br><span style="opacity:.7">${L('width')} πR = ${f0(Math.PI * R0)} mm</span>`;
      else if (state === 'material') hNum.innerHTML = '';
      else hNum.textContent = '';
      aWafer.alpha = state === 'flat-wafer' ? 1 : 0;
      aSensor.alpha = state === 'flat-wafer' ? 1 : 0;
      aFoam.alpha = state === 'cylinder' && variant === 'its3' && !narrow ? 1 : 0;
      aAir.alpha = state === 'cylinder' && variant === 'its3' && !narrow ? 1 : 0;
      aPipe.alpha = (state === 'cylinder' || state === 'bending') && !narrow ? 1 : 0;
      aStave.alpha = state === 'limits' && variant === 'its2' && peel < 5 ? 1 : 0;
      if (state === 'material') {
        inset.style.display = 'block';
        drawInset(p);
      } else inset.style.display = 'none';
    }

    const poseFor = (s: St): OrbitPose => ({ ...POSES[s], radius: POSES[s].radius * rf, target: [...POSES[s].target] as V3 });
    const apply = (s: St, immediate: boolean) => {
      const was = state;
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      scrubP = null;
      bendOv = null;
      ctlBend.set(0);
      const v = s === 'its2' || s === 'limits' ? 'its2' : 'its3';
      if (was !== s || immediate) {
        variant = v;
        ctlVariant.set(v);
        peel = s === 'limits' || s === 'cylinder' ? 4 : 0;
        ctlPeel.set(peel);
      }
      const det = s === 'its2' || s === 'limits' || s === 'cylinder' || s === 'material';
      ui.only(det ? [ctlVariant, ctlPeel] : s === 'bending' ? [ctlBend] : []);
      layout(immediate || ctx.reducedMotion);
      lastKey = '';
      st.orbit.goTo(poseFor(s), immediate);
      update(0);
      st.render();
      st.wake();
    };
    apply('its2', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      setProgress(p) {
        scrubP = Math.min(1, Math.max(0, p));
        update(0);
        st.render();
        st.wake();
      },
      resize(w, h) {
        narrow = w < 520;
        const aspect = w / Math.max(1, h);
        rf = Math.max(1, Math.min(1.5, 1.1 / aspect));
        st.resize(w, h);
        ui.resize(w, h);
        lastKey = '';
        hTab.style.top = narrow ? '' : '10px';
        hTab.style.bottom = narrow ? '46px' : '';
        hTab.style.fontSize = narrow ? '10px' : '';
        hTab.style.lineHeight = narrow ? '1.4' : '';
        hNote.style.fontSize = narrow ? '11px' : '';
        hNote.style.bottom = narrow ? '8px' : '56px';
        hNote.style.maxWidth = narrow ? 'calc(100% - 28px)' : 'calc(100% - 310px)';
        hBar.style.bottom = narrow ? '46px' : '52px';
        hBar.style.width = narrow ? '150px' : '200px';
        inset.style.bottom = narrow ? '46px' : '52px';
        st.orbit.goTo(poseFor(state), false);
        update(0);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        inset.remove();
        sheets.forEach((s) => s.dispose());
        sensor.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
