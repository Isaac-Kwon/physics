/**
 * bld.stave — one ALICE ITS2 inner-barrel stave as a rotatable 3D exploded view, peeled layer by layer, with a trade-off
 * control (power density × cooling material → chip temperature, material, impact-parameter resolution).
 *
 * Geometry (1 unit = 10 mm; stave along x). Sources in src/data/building.ts:
 *   stave 271 × 15 mm, 9 ALPIDE chips 30 × 15 mm with 150 µm gaps (LS2 paper, Table 4 and §3.2.1); periphery strip 1.2 mm
 *   along one long edge; flexible printed circuit (polyimide, aluminium conductors 25 µm) on top of the chips, as wide as
 *   the chips, extended past one end to its connector; carbon-fibre cold plate with two polyimide water pipes; carbon-fibre
 *   space frame (truss) under it. Stave structure 1.4 g (Gómez Marzoa / Gargiulo 2014, quoting the TDR).
 * Wire bonds (ALPIDE manual v0.3, Table 2.7 / Fig. 2.4, via ALPIDE_PAD_ROWS): each chip has 74 type-B pads (300 µm), one row
 *   along the periphery and five rows over the matrix, at their true positions; 67 of them are bonded (the 7 the manual
 *   marks "can be left unconnected" are drawn but not bonded). Over every bonded pad the flex has a hole, and 3 wires per
 *   pad go from the flex top down through the hole onto the pad (3 per pad: information from the author). The hole size
 *   (0.6 mm) and the side the wires land on are schematic. In the exploded states the wires stretch between flex and chips.
 * Drawn, not to scale: all thicknesses ×8 (chip 50 µm, flex ~100 µm); pipe bore ~1 mm; the truss height (~7 mm) and its
 *   filament pattern are schematic; the flex conductors are a few schematic lines.
 * States: assembled · flex · chips · cold-plate · frame (exploded, the named layer highlighted, camera moves to it) ·
 *   tradeoff (reassembled; sliders: power density 20–300 mW/cm², cooling material ×0.25–2).
 * Trade-off model (TOY in building.ts, an estimate made for this page): chip temperature = inlet water + rise of the water
 *   along the stave (1.4 K at 0.15 W/cm², ∝ power) + q · R / m, R = 16 K cm²/W (2.4 K at 0.15 W/cm², measured on a
 *   prototype); layer material = 0.36 % X0 − 0.08 % + m · 0.08 %; σ(d0) at 0.5 GeV/c from d0ResolutionUm (straight-line fit
 *   through three layers + Highland scattering in beam pipe and first layer). Pipes and plate are redrawn ∝ m.
 * Water in the pipes moves at about 1 m/s (3 L/h through a 1 mm bore); shown 10× slower.
 */
import * as THREE from 'three';
import { interpolateInferno } from 'd3-scale-chromatic';
import type { SceneModule } from '../shared/types';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { fillTextMath } from '../shared/math-label';
import { dprCap } from '../../lib/device';
import { BLD, TOY, ALPIDE_PAD_ROWS, d0ResolutionUm } from '../../data/building';
import { clamp, smooth } from '../shared/canvas2d';

const STATES = ['assembled', 'flex', 'chips', 'cold-plate', 'frame', 'tradeoff'] as const;
type St = (typeof STATES)[number];

const U = 10; // mm per unit
const [STAVE_L_MM, STAVE_W_MM] = BLD.IB_STAVE_MM.value as readonly number[];
const HALF = STAVE_L_MM / U / 2;
const W = STAVE_W_MM / U;
const NCH = 9;
const CH_L = 30 / U;
const GAP = 0.15 / U;
const EX = 8; // thickness exaggeration
const T_CHIP = ((BLD.THICK_IB_UM.value as number) / 1000 / U) * EX;
const T_FPC = (0.1 / U) * EX;
const T_PLATE = (0.15 / U) * EX;
const PIPE_R = 0.55 / U;
const PIPE_Z = 0.36;
const FRAME_H = 0.7;
const PERI = 1.2 / U;
const FPC_EXT = 2.2; // flex continues past the stave end to its connector
const PAD = ((BLD.PAD_B_UM.value as number) / 1000) / U; // pad side (300 µm)
const HOLE_R = 0.3 / U; // bonding hole in the flex, radius 0.3 mm (schematic)
const WIRES = BLD.WIRES_PER_PAD.value as number;
const WIRE_DX = 0.09 / U; // spacing of the wires on one pad (90 µm)
const LAND = HOLE_R + 0.2 / U; // where a wire lands on the flex, from the hole centre
const LOOP = 0.04; // loop height above the flex (drawn, thickness scale)
/** Chip-local pad centre (µm, manual frame) → stave x, z for chip i. Periphery edge (y = 0) at z = +W/2. */
const padXZ = (i: number, xu: number, yu: number): [number, number] => [
  -HALF + i * (CH_L + GAP) + GAP / 2 + (xu / 30000) * (CH_L - GAP),
  W / 2 - (yu / 15000) * W,
];

// layer stack (y of the bottom face, assembled): frame below the plate, then plate, chips, flex
const Y_PLATE = -T_PLATE;
const Y_CHIP = 0;
const Y_FPC = T_CHIP;
// explode offsets per layer (multiplied by the explode level)
const OFF = { fpc: 2.1, chips: 1.25, plate: 0.45, frame: 0 };

const P_REF = TOY.P_REF_W_CM2 * 1000; // mW/cm²
const xLayer = (m: number) => TOY.X_LAYER_PCT - TOY.X_COOL_PCT + m * TOY.X_COOL_PCT;
const chipT = (i: number, q: number, m: number) => TOY.T_WATER_C + TOY.DT_WATER_K * (q / P_REF) * ((i + 0.5) / NCH) + (q / 1000) * (TOY.R_TH_K_CM2_PER_W / m);
const T_LIMIT = BLD.T_PIXEL_MAX_C.value as number;

/** Flat shading baked into vertex colours (no lights: same look on light and dark panels). */
function shade(geo: THREE.BufferGeometry, lo = 0.62): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const Ld = new THREE.Vector3(-0.3, 0.85, 0.45).normalize();
  const col = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) {
    const d = n.getX(i) * Ld.x + n.getY(i) * Ld.y + n.getZ(i) * Ld.z;
    const f = Math.min(1, lo + (1 - lo) * Math.max(0, d) + 0.1 * Math.max(0, -d));
    col[3 * i] = col[3 * i + 1] = col[3 * i + 2] = f;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (g !== geo) geo.dispose();
  return g;
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const F0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const F1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const F2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const reduced = ctx.reducedMotion;

    let state: St = 'assembled';
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: { az: -0.55, polar: 1.0, radius: 40, target: [0, 0, 0] }, autoRotate: 0, tick: (dt) => tickFn(dt) });
    const { scene, c } = st;
    const narrow = () => st.size.w < 560;

    // ---------------- materials (each with its own opacity, eased per state) ----------------
    const mats: { m: THREE.Material & { opacity: number; color?: THREE.Color }; layer: keyof typeof OFF | 'all'; base: number }[] = [];
    const reg = <M extends THREE.Material & { opacity: number }>(m: M, layer: keyof typeof OFF | 'all', base = 1, depthWrite = true): M => {
      m.transparent = true;
      m.depthWrite = depthWrite;
      mats.push({ m, layer, base });
      return m;
    };
    const colPlate = c.mix(dark ? 0.32 : 0.38);
    const colFrame = c.mix(dark ? 0.55 : 0.6);
    const colChip = c.mix(dark ? 0.42 : 0.3).lerp(c.accent, 0.35);
    const colPeri = c.mix(dark ? 0.6 : 0.55);
    const colFpc = c.accent.clone().lerp(c.bg, dark ? 0.55 : 0.6);

    const groups = { fpc: new THREE.Group(), chips: new THREE.Group(), plate: new THREE.Group(), frame: new THREE.Group() };
    for (const gr of Object.values(groups)) scene.add(gr);

    // ---------------- flex (FPC) ----------------
    // pads of every chip at their manual positions; the bonded ones get a hole in the flex and three wires
    const allPads: [number, number][] = [];
    const bonded: { x: number; z: number; edge: boolean }[] = [];
    for (let i = 0; i < NCH; i++)
      for (const r of ALPIDE_PAD_ROWS)
        r.x.forEach((xu, k) => {
          const [x, z] = padXZ(i, xu, r.y);
          allPads.push([x, z]);
          if (!r.loose?.includes(k)) bonded.push({ x, z, edge: r.row === 'B' });
        });
    // the "wire bonds" label sits at a periphery-row pad of the first chip (B08), halfway between flex and chip
    const [bondLabelX, bondLabelZ] = padXZ(0, ALPIDE_PAD_ROWS[0].x[8], ALPIDE_PAD_ROWS[0].y);
    const fpcMat = reg(new THREE.MeshBasicMaterial({ color: colFpc, vertexColors: true }), 'fpc', 0.92);
    // one flex segment per chip (shape in the (x, −z) plane with the holes, extruded upwards)
    for (let i = 0; i < NCH; i++) {
      const xa = -HALF + i * (CH_L + GAP);
      const xb = i === NCH - 1 ? HALF : xa + CH_L + GAP;
      const sh = new THREE.Shape();
      sh.moveTo(xa, -W / 2);
      sh.lineTo(xb, -W / 2);
      sh.lineTo(xb, W / 2);
      sh.lineTo(xa, W / 2);
      sh.closePath();
      for (const p of bonded) {
        if (p.x < xa || p.x >= xb) continue;
        const h = new THREE.Path();
        h.absarc(p.x, -p.z, HOLE_R, 0, Math.PI * 2, true);
        sh.holes.push(h);
      }
      const geo = new THREE.ExtrudeGeometry(sh, { depth: T_FPC, bevelEnabled: false, curveSegments: 6 });
      geo.rotateX(-Math.PI / 2); // extrusion → +y, shape y → −z
      geo.translate(0, Y_FPC, 0);
      groups.fpc.add(new THREE.Mesh(shade(geo), fpcMat));
    }
    const fpcExt = new THREE.Mesh(shade(new THREE.BoxGeometry(FPC_EXT, T_FPC, W)), fpcMat);
    fpcExt.position.set(-HALF - FPC_EXT / 2, Y_FPC + T_FPC / 2, 0);
    groups.fpc.add(fpcExt);
    // conductors (aluminium) as lines on top of the flex, in the band free of holes (over the lower half of the matrix)
    const traceMat = reg(new THREE.LineBasicMaterial({ color: c.accent }), 'fpc', 0.85);
    const tr: THREE.Vector3[] = [];
    for (let k = 0; k < 7; k++) {
      const z = W * (0.04 + k * 0.06);
      tr.push(new THREE.Vector3(-HALF - FPC_EXT, Y_FPC + T_FPC + 0.002, z), new THREE.Vector3(HALF - 0.1, Y_FPC + T_FPC + 0.002, z));
    }
    groups.fpc.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(tr), traceMat));
    // wire bonds: from each bonded pad up through its hole, a short loop over the flex, landing beside the hole;
    // every vertex carries t (0 = moves with the flex, 1 = with the chips) so the wires stretch when exploded
    const bondMat = reg(new THREE.LineBasicMaterial({ color: c.fg }), 'fpc', 0.8);
    const yTopF = Y_FPC + T_FPC;
    const yPad = Y_CHIP + T_CHIP;
    const bonds: number[] = [];
    const bondTs: number[] = [];
    const putB = (x: number, y: number, z: number) => {
      bonds.push(x, y, z);
      bondTs.push(y >= yTopF ? 0 : clamp((yTopF - y) / (yTopF - yPad)));
    };
    const NARC = 5;
    for (const p of bonded) {
      const dir = p.edge ? -1 : 1; // periphery row lands towards the chip middle, the matrix rows towards the periphery side
      for (let w = 0; w < WIRES; w++) {
        const x = p.x + (w - (WIRES - 1) / 2) * WIRE_DX;
        putB(x, yPad, p.z);
        putB(x, yTopF + LOOP, p.z);
        for (let s = 0; s < NARC; s++) {
          const u0 = s / NARC;
          const u1 = (s + 1) / NARC;
          putB(x, yTopF + LOOP * (1 - u0 * u0), p.z + dir * LAND * u0);
          putB(x, yTopF + LOOP * (1 - u1 * u1), p.z + dir * LAND * u1);
        }
      }
    }
    const bondGeo = new THREE.BufferGeometry();
    bondGeo.setAttribute('position', new THREE.Float32BufferAttribute(bonds, 3));
    const bondLines = new THREE.LineSegments(bondGeo, bondMat);
    bondLines.frustumCulled = false; // vertices move with the explode
    scene.add(bondLines); // positioned between flex and chips each frame
    const bondBase = Float32Array.from(bonds);
    const bondT = Float32Array.from(bondTs);
    let bondEx = NaN;

    // ---------------- chips ----------------
    const chipMats: THREE.MeshBasicMaterial[] = [];
    const chipMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < NCH; i++) {
      const m = reg(new THREE.MeshBasicMaterial({ color: colChip.clone(), vertexColors: true }), 'chips', 1);
      chipMats.push(m);
      const mesh = new THREE.Mesh(shade(new THREE.BoxGeometry(CH_L - GAP, T_CHIP, W - PERI)), m);
      mesh.position.set(-HALF + i * (CH_L + GAP) + CH_L / 2, Y_CHIP + T_CHIP / 2, -PERI / 2);
      groups.chips.add(mesh);
      chipMeshes.push(mesh);
      const p = new THREE.Mesh(shade(new THREE.BoxGeometry(CH_L - GAP, T_CHIP * 1.02, PERI)), reg(new THREE.MeshBasicMaterial({ color: colPeri, vertexColors: true }), 'chips', 1));
      p.position.set(mesh.position.x, mesh.position.y, W / 2 - PERI / 2);
      groups.chips.add(p);
    }
    // matrix region lines on each chip (32 regions)
    const regPts: THREE.Vector3[] = [];
    for (let i = 0; i < NCH; i++) {
      const x0 = -HALF + i * (CH_L + GAP) + GAP / 2;
      for (let k = 1; k < 32; k++) {
        const x = x0 + (k * (CH_L - GAP)) / 32;
        regPts.push(new THREE.Vector3(x, Y_CHIP + T_CHIP + 0.002, -W / 2), new THREE.Vector3(x, Y_CHIP + T_CHIP + 0.002, W / 2 - PERI));
      }
    }
    groups.chips.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(regPts), reg(new THREE.LineBasicMaterial({ color: c.fg }), 'chips', 0.14)));
    // bonding pads (type B, 300 µm), all 74 per chip, as small squares on the chip top
    const padTri: number[] = [];
    const yPd = Y_CHIP + T_CHIP + 0.003;
    const ph = PAD / 2;
    for (const [x, z] of allPads) padTri.push(x - ph, yPd, z - ph, x - ph, yPd, z + ph, x + ph, yPd, z + ph, x - ph, yPd, z - ph, x + ph, yPd, z + ph, x + ph, yPd, z - ph);
    const padGeo = new THREE.BufferGeometry();
    padGeo.setAttribute('position', new THREE.Float32BufferAttribute(padTri, 3));
    groups.chips.add(new THREE.Mesh(padGeo, reg(new THREE.MeshBasicMaterial({ color: c.fg, side: THREE.DoubleSide }), 'chips', 0.6)));

    // ---------------- cold plate + pipes + water ----------------
    const plateMat = reg(new THREE.MeshBasicMaterial({ color: colPlate, vertexColors: true }), 'plate', 0.9);
    const plate = new THREE.Mesh(shade(new THREE.BoxGeometry(2 * HALF, T_PLATE, W)), plateMat);
    plate.position.set(0, Y_PLATE + T_PLATE / 2, 0);
    groups.plate.add(plate);
    const pipeMat = reg(new THREE.MeshBasicMaterial({ color: c.accent2.clone().lerp(c.bg, dark ? 0.35 : 0.25), vertexColors: true }), 'plate', 0.55, false);
    const pipes: THREE.Mesh[] = [];
    for (const z of [-PIPE_Z, PIPE_Z]) {
      const pm = new THREE.Mesh(shade(new THREE.CylinderGeometry(PIPE_R, PIPE_R, 2 * HALF + 0.6, 16, 1, true), 0.7), pipeMat);
      pm.rotation.z = Math.PI / 2;
      pm.position.set(0.3, Y_PLATE + T_PLATE / 2, z);
      groups.plate.add(pm);
      pipes.push(pm);
    }
    // U-turn at the far end (x = +HALF): a short torus half joining the two pipes
    const uturn = new THREE.Mesh(shade(new THREE.TorusGeometry(PIPE_Z, PIPE_R, 10, 20, Math.PI), 0.7), pipeMat);
    uturn.rotation.x = Math.PI / 2;
    uturn.rotation.z = -Math.PI / 2;
    uturn.position.set(HALF + 0.6, Y_PLATE + T_PLATE / 2, 0);
    groups.plate.add(uturn);
    // water: dots in the pipes (in along z = −PIPE_Z towards +x, back along +PIPE_Z)
    const NW = 80;
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NW * 3), 3));
    const wMat = reg(new THREE.PointsMaterial({ color: c.accent2, size: 3.2, sizeAttenuation: false }), 'plate', 0.95, false);
    const water = new THREE.Points(wGeo, wMat);
    water.frustumCulled = false;
    groups.plate.add(water);
    let wPhase = 0;
    const placeWater = () => {
      const pa = wGeo.getAttribute('position') as THREE.BufferAttribute;
      const Lp = 2 * HALF + 0.6;
      const loop = 2 * Lp;
      for (let i = 0; i < NW; i++) {
        let s = ((i / NW) * loop + wPhase) % loop;
        const yy = Y_PLATE + T_PLATE / 2;
        if (s < Lp) pa.setXYZ(i, -HALF + s, yy, -PIPE_Z);
        else pa.setXYZ(i, HALF + 0.6 - (s - Lp), yy, PIPE_Z);
        void s;
      }
      pa.needsUpdate = true;
    };
    placeWater();

    // ---------------- space frame (truss) ----------------
    const frameMat = reg(new THREE.LineBasicMaterial({ color: colFrame }), 'frame', 0.9);
    const chordMat = reg(new THREE.MeshBasicMaterial({ color: colFrame, vertexColors: true }), 'frame', 0.95);
    const yTop = Y_PLATE - 0.01;
    const yBot = Y_PLATE - FRAME_H;
    const chords: [number, number][] = [
      [yTop, -W * 0.46],
      [yTop, W * 0.46],
      [yBot, 0],
    ];
    for (const [y, z] of chords) {
      const ch = new THREE.Mesh(shade(new THREE.CylinderGeometry(0.03, 0.03, 2 * HALF, 6, 1)), chordMat);
      ch.rotation.z = Math.PI / 2;
      ch.position.set(0, y, z);
      groups.frame.add(ch);
    }
    const fil: THREE.Vector3[] = [];
    const NB = 26;
    for (let k = 0; k < NB; k++) {
      const xa = -HALF + (k * 2 * HALF) / NB;
      const xb = -HALF + ((k + 1) * 2 * HALF) / NB;
      // diagonals on both inclined faces, zig-zag
      for (const zs of [-1, 1]) {
        const top = new THREE.Vector3(k % 2 ? xb : xa, yTop, zs * W * 0.46);
        const bot = new THREE.Vector3(k % 2 ? xa : xb, yBot, 0);
        fil.push(top, bot);
      }
      // cross members on the top face every other bay
      if (k % 2 === 0) fil.push(new THREE.Vector3(xa, yTop, -W * 0.46), new THREE.Vector3(xa, yTop, W * 0.46));
    }
    groups.frame.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(fil), frameMat));
    // end supports
    for (const x of [-HALF, HALF]) {
      const e = new THREE.Mesh(shade(new THREE.BoxGeometry(0.12, FRAME_H + 0.2, W * 1.15)), reg(new THREE.MeshBasicMaterial({ color: c.mix(0.45), vertexColors: true }), 'frame', 0.6));
      e.position.set(x + Math.sign(x) * 0.08, Y_PLATE - FRAME_H / 2 + 0.05, 0);
      groups.frame.add(e);
    }

    // length dimension line (all layers)
    const dimMat = reg(new THREE.LineBasicMaterial({ color: c.fg }), 'all', 0.5);
    const zDim = W / 2 + 0.6;
    const dimPts = [
      [-HALF, zDim],
      [HALF, zDim],
      [-HALF, zDim - 0.15],
      [-HALF, zDim + 0.15],
      [HALF, zDim - 0.15],
      [HALF, zDim + 0.15],
    ].map(([x, z]) => new THREE.Vector3(x, yBot, z));
    const dim = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(dimPts), dimMat);
    scene.add(dim);

    // ---------------- HUD ----------------
    const hTop = st.hud.fixed('left:14px;top:10px;max-width:calc(100% - 150px);white-space:normal;line-height:1.45');
    const hNote = st.hud.fixed('left:14px;bottom:12px;max-width:calc(100% - 28px);white-space:normal;opacity:.75');
    const aFpc = st.hud.anchor(L('flex'), [0, 0, 0], { dx: -8, align: 'right' });
    const aChips = st.hud.anchor(L('chips'), [0, 0, 0], { dx: 10 });
    const aPlate = st.hud.anchor(L('plate'), [0, 0, 0], { dx: 10 });
    const aWater = st.hud.anchor(L('water'), [0, 0, 0], { dx: 8, dy: 12, color: th.accent2 });
    const aFrame = st.hud.anchor(L('frame'), [0, 0, 0], { dx: 10 });
    const aLen = st.hud.anchor(`${F0(STAVE_L_MM)} mm`, [0, yBot, zDim], { dy: 12, mono: true, align: 'center' });
    const aPower = st.hud.anchor(L('powerIn'), [0, 0, 0], { dx: 6, dy: -14, color: th.accent });
    const aBond = st.hud.anchor(L('bonds'), [0, 0, 0], { dx: 8 });
    const aGap = st.hud.anchor(L('gap'), [0, 0, 0], { dx: 8, mono: false });
    const anchors = [aFpc, aChips, aPlate, aWater, aFrame, aLen, aPower, aBond, aGap];

    // ---------------- inset (2D plots for the trade-off) ----------------
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
    ctx.container.appendChild(cv);
    const g2 = cv.getContext('2d')!;

    // ---------------- controls ----------------
    let q = BLD.PD_IB.value as number; // mW/cm²
    let m = 1;
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const sPow = ui.slider(L('ctl.power'), { min: 20, max: 300, step: 1, value: q, format: (v) => `${F0(v)} mW/cm²` }, (v) => {
      q = v;
      lastHud = '';
      refreshTemps();
    });
    const sCool = ui.slider(L('ctl.cooling'), { min: 0.25, max: 2, step: 0.05, value: m, format: (v) => `×${F2(v)}` }, (v) => {
      m = v;
      lastHud = '';
      setCooling();
      refreshTemps();
    });
    const btnReset = ui.button(L('ctl.reset'), () => {
      q = BLD.PD_IB.value as number;
      m = 1;
      sPow.set(q);
      sCool.set(m);
      lastHud = '';
      setCooling();
      refreshTemps();
    });

    const setCooling = () => {
      const s = Math.sqrt(m);
      for (const p of pipes) p.scale.set(s, 1, s);
      uturn.scale.set(1, 1, s);
      plate.scale.set(1, m, 1);
    };
    const tColor = (T: number) => {
      const u = clamp((T - TOY.T_WATER_C) / (T_LIMIT + 6 - TOY.T_WATER_C));
      return new THREE.Color(interpolateInferno(dark ? 0.25 + 0.7 * u : 0.12 + 0.68 * u));
    };
    let tempMix = 0; // 0 = normal chip colour, 1 = temperature colours
    const refreshTemps = () => {
      for (let i = 0; i < NCH; i++) {
        const target = tColor(chipT(i, q, m));
        chipMats[i].color.copy(colChip).lerp(target, tempMix);
      }
    };

    // ---------------- per-state targets ----------------
    const focus: Record<St, keyof typeof OFF | 'all'> = { assembled: 'all', flex: 'fpc', chips: 'chips', 'cold-plate': 'plate', frame: 'frame', tradeoff: 'all' };
    const explodeOf: Record<St, number> = { assembled: 0, flex: 1, chips: 1, 'cold-plate': 1, frame: 1, tradeoff: 0.12 };
    const poseFor = (s: St): OrbitPose => {
      const asp = st.size.w / st.size.h;
      const whole = Math.max(36, 30 / Math.max(0.55, asp));
      switch (s) {
        case 'flex':
          // close on the first chip: holes, pads and wires readable; the start of the connector tail still in view
          return { az: -0.75, polar: 0.95, radius: Math.max(4.6, 3.6 / Math.max(0.55, asp)), target: [-HALF + 1.2, 1.65, 0.1] };
        case 'chips':
          return { az: -0.5, polar: 0.82, radius: Math.max(13, 11 / Math.max(0.55, asp)), target: [-HALF + 3, 0.9, 0] };
        case 'cold-plate':
          return { az: 0.95, polar: 1.12, radius: Math.max(9, 7.5 / Math.max(0.55, asp)), target: [HALF - 1, 0.2, 0] };
        case 'frame':
          return { az: -0.4, polar: 1.32, radius: whole * 0.95, target: [0, 0.3, 0] };
        case 'tradeoff':
          return { az: -0.55, polar: 0.9, radius: whole * (narrow() ? 1.05 : 0.95), target: [0, -0.2, 0] };
        default:
          return { az: -0.55, polar: 1.0, radius: whole, target: [0, -0.2, 0] };
      }
    };

    const lv = { ex: 0, temp: 0, focus: 0 };
    const tg = { ex: 0, temp: 0 };
    const layerA: Record<string, number> = { fpc: 1, chips: 1, plate: 1, frame: 1, all: 1 };
    const layerT: Record<string, number> = { ...layerA };
    let ts = 0;
    let lastHud = '';

    const setTargets = () => {
      tg.ex = explodeOf[state];
      tg.temp = state === 'tradeoff' ? 1 : 0;
      const f = focus[state];
      for (const k of ['fpc', 'chips', 'plate', 'frame']) layerT[k] = f === 'all' || f === k ? 1 : 0.22;
      layerT.all = state === 'assembled' || state === 'frame' || state === 'tradeoff' ? 1 : 0;
    };

    const approachV = (a: number, b: number, dt: number, tau = 0.5) => (reduced ? b : dt <= 0 ? a : b + (a - b) * Math.exp(-dt / tau));

    let forceJump = false;
    const update = (dt: number) => {
      const jump = reduced || forceJump;
      let moving = false;
      const step = (a: number, b: number, tau?: number) => {
        const v = jump ? b : approachV(a, b, dt, tau);
        if (Math.abs(v - b) > 1e-3) moving = true;
        return Math.abs(v - b) < 1e-4 ? b : v;
      };
      // the explode waits until the camera has started to move (state builds: ≥ 1 s per phase)
      lv.ex = step(lv.ex, tg.ex, 0.55);
      const newTemp = step(lv.temp, tg.temp, 0.5);
      if (newTemp !== tempMix) {
        tempMix = newTemp;
        refreshTemps();
      }
      lv.temp = newTemp;
      for (const k of Object.keys(layerT)) layerA[k] = step(layerA[k], layerT[k], 0.4);
      for (const r of mats) r.m.opacity = r.base * layerA[r.layer];
      // positions
      groups.fpc.position.y = OFF.fpc * lv.ex;
      groups.chips.position.y = OFF.chips * lv.ex;
      groups.plate.position.y = OFF.plate * lv.ex;
      // wire bonds stretch from the flex, through its holes, down to the pads
      if (lv.ex !== bondEx) {
        bondEx = lv.ex;
        const pa = bondGeo.getAttribute('position') as THREE.BufferAttribute;
        const arr = pa.array as Float32Array;
        const dyF = OFF.fpc * lv.ex;
        const dyC = OFF.chips * lv.ex;
        for (let i = 0; i < pa.count; i++) arr[3 * i + 1] = bondBase[3 * i + 1] + dyF * (1 - bondT[i]) + dyC * bondT[i];
        pa.needsUpdate = true;
      }
      // water flow (slowed 10×: 1 m/s → 1 unit per 0.1 s real → 1 unit per s shown)
      const flowing = !reduced && (state === 'cold-plate' || state === 'tradeoff' || state === 'assembled');
      if (flowing) {
        wPhase += dt * 1.0 * (state === 'tradeoff' ? Math.min(2, 0.6 + q / 150) : 1);
        placeWater();
      }
      return moving || flowing;
    };

    const drawInset = () => {
      const w = st.size.w;
      const h = st.size.h;
      const dpr = dprCap();
      const Wc = Math.round(w * dpr);
      const Hc = Math.round(h * dpr);
      if (cv.width !== Wc || cv.height !== Hc) {
        cv.width = Wc;
        cv.height = Hc;
      }
      g2.setTransform(1, 0, 0, 1, 0, 0);
      g2.clearRect(0, 0, Wc, Hc);
      const a = lv.temp;
      if (a < 0.02) return;
      g2.setTransform(dpr, 0, 0, dpr, 0, 0);
      g2.globalAlpha = a;
      const nar = narrow();
      // two small plots vs cooling material m: max chip temperature, and σ(d0) at 0.5 GeV/c
      const pw = nar ? Math.floor((w - 28 - 12) / 2) : 200;
      const ph = nar ? 96 : 118;
      const x0 = nar ? 14 : w - pw - 16;
      const y0 = nar ? h - ph - 22 : 44;
      const boxes = nar
        ? [
            { x: x0, y: y0 },
            { x: x0 + pw + 12, y: y0 },
          ]
        : [
            { x: x0, y: y0 },
            { x: x0, y: y0 + ph + 26 },
          ];
      const panel = (x: number, y: number) => {
        g2.save();
        g2.globalAlpha = 0.88 * a;
        g2.fillStyle = th.bg;
        g2.fillRect(x - 6, y - 22, pw + 12, ph + 28);
        g2.restore();
      };
      const pad = { l: 34, r: 8, t: 4, b: 18 };
      const ms: number[] = [];
      for (let k = 0; k <= 40; k++) ms.push(0.25 + (k / 40) * 1.75);
      const Tmax = (mm: number) => chipT(NCH - 1, q, mm);
      // temperature plot
      {
        const { x, y } = boxes[0];
        panel(x, y);
        g2.save();
        g2.font = "12px 'Pretendard Variable','Inter Variable',system-ui,sans-serif";
        g2.fillStyle = th.fg;
        g2.textBaseline = 'middle';
        fillTextMath(g2, L('plotT'), x, y - 11);
        g2.restore();
        const r = { x: x + pad.l, y: y + pad.t, w: pw - pad.l - pad.r, h: ph - pad.t - pad.b };
        const p = plot(g2, ctx, r, { min: 0.25, max: 2, ticks: [{ v: 0.5, label: '0.5' }, { v: 1, label: '1' }, { v: 2, label: '2' }] }, { min: 15, max: 45, ticks: [{ v: 20 }, { v: 30 }, { v: 40 }] });
        p.axes();
        // limit line
        g2.save();
        g2.strokeStyle = th.fg;
        g2.globalAlpha = 0.6 * a;
        g2.setLineDash([3, 3]);
        g2.beginPath();
        g2.moveTo(r.x, p.Y(T_LIMIT));
        g2.lineTo(r.x + r.w, p.Y(T_LIMIT));
        g2.stroke();
        g2.restore();
        p.path(ms.map((mm) => [mm, Math.min(45, Tmax(mm))]), { color: th.accent, width: 1.5 });
        const Tm = Tmax(m);
        const ok = Tm <= T_LIMIT;
        g2.save();
        g2.fillStyle = ok ? th.accent : th.fg;
        g2.globalAlpha = a;
        g2.beginPath();
        g2.arc(p.X(m), p.Y(Math.min(45, Tm)), 3.5, 0, Math.PI * 2);
        g2.fill();
        g2.font = "11px 'JetBrains Mono Variable',ui-monospace,monospace";
        g2.textBaseline = 'middle';
        g2.fillStyle = th.fg;
        g2.textAlign = 'right';
        g2.fillText(`${L('limit')} ${F0(T_LIMIT)} °C`, r.x + r.w, p.Y(T_LIMIT) - 8);
        g2.restore();
      }
      // resolution plot
      {
        const { x, y } = boxes[1];
        panel(x, y);
        g2.save();
        g2.font = "12px 'Pretendard Variable','Inter Variable',system-ui,sans-serif";
        g2.fillStyle = th.fg;
        g2.textBaseline = 'middle';
        fillTextMath(g2, L('plotD0'), x, y - 11);
        g2.restore();
        const r = { x: x + pad.l, y: y + pad.t, w: pw - pad.l - pad.r, h: ph - pad.t - pad.b };
        const p = plot(g2, ctx, r, { min: 0.25, max: 2, ticks: [{ v: 0.5, label: '0.5' }, { v: 1, label: '1' }, { v: 2, label: '2' }] }, { min: 35, max: 50, ticks: [{ v: 40 }, { v: 45 }, { v: 50 }] });
        p.axes();
        p.path(ms.map((mm) => [mm, d0ResolutionUm(xLayer(mm), 0.5)]), { color: th.accent2, width: 1.5 });
        g2.save();
        g2.fillStyle = th.accent2;
        g2.beginPath();
        g2.arc(p.X(m), p.Y(d0ResolutionUm(xLayer(m), 0.5)), 3.5, 0, Math.PI * 2);
        g2.fill();
        g2.restore();
      }
      // x-axis meaning, once
      g2.save();
      g2.font = "12px 'Pretendard Variable','Inter Variable',system-ui,sans-serif";
      g2.fillStyle = th.fg;
      g2.globalAlpha = 0.7 * a;
      g2.textBaseline = 'middle';
      const lastBox = boxes[1];
      fillTextMath(g2, L('plotX'), nar ? x0 : lastBox.x, lastBox.y + ph + 10);
      g2.restore();
    };

    const fullUpdate = (dt: number) => {
      const moving = update(dt);
      const s = state;
      const nar = narrow();
      const ex = lv.ex;
      // anchors
      const xr = s === 'frame' ? HALF * 0.55 : HALF + 0.25;
      const yF = Y_FPC + T_FPC + OFF.fpc * ex;
      const yC = Y_CHIP + T_CHIP + OFF.chips * ex;
      const yP = Y_PLATE + T_PLATE / 2 + OFF.plate * ex;
      const zoomed = s === 'flex' || s === 'chips' || s === 'cold-plate';
      // whole-stave states: labels at the right end; zoomed states: next to the part in view
      aFpc.pos = zoomed ? [-HALF + 2.4, yF, -W * 0.5] :s === 'frame' ? [xr - 0.3, yF, 0] : [-HALF - FPC_EXT - 0.1, yF, 0];
      aChips.pos = zoomed ? [-HALF + 4.6, yC, W / 2] : [xr, yC, 0];
      aPlate.pos = zoomed ? [HALF - 2.6, yP, -W / 2] : [xr + 0.6, Y_PLATE + OFF.plate * ex, 0];
      aWater.pos = [HALF - 3.4, yP, PIPE_Z];
      aFrame.pos = nar ? [HALF * 0.2, Y_PLATE - FRAME_H, W / 2] : [xr, Y_PLATE - FRAME_H / 2, 0];
      aPower.pos = [-HALF - 0.8, yF, W * 0.25];
      aBond.pos = [bondLabelX, Y_FPC + (OFF.chips + 0.5 * (OFF.fpc - OFF.chips)) * ex, bondLabelZ];
      aGap.pos = [-HALF + CH_L + GAP / 2, Y_CHIP + T_CHIP + OFF.chips * ex, -W / 2];
      const show = new Set<(typeof anchors)[number]>();
      const exploded = ex > 0.5;
      if (s === 'assembled') show.add(aLen);
      if (exploded) {
        if ((!nar && !zoomed) || s === 'flex') show.add(aFpc);
        if ((!nar && !zoomed) || s === 'chips') show.add(aChips);
        if ((!nar && !zoomed) || s === 'cold-plate') show.add(aPlate);
        if ((!nar && !zoomed) || s === 'frame') show.add(aFrame);
      }
      if (s === 'flex' && exploded) {
        show.add(aPower);
        if (!nar) show.add(aBond);
      }
      if (s === 'chips' && exploded) show.add(aGap);
      if (s === 'cold-plate' && exploded) show.add(aWater);
      if (s === 'frame') show.add(aLen);
      for (const an of anchors) an.alpha = show.has(an) ? 1 : 0;
      // emphasise the focused layer label
      const lab: [typeof aFpc, string][] = [
        [aFpc, 'fpc'],
        [aChips, 'chips'],
        [aPlate, 'plate'],
        [aFrame, 'frame'],
      ];
      for (const [an, k] of lab) if (show.has(an)) an.alpha = focus[s] === 'all' || focus[s] === k ? 1 : 0.5;
      dim.visible = s === 'assembled' || s === 'frame';
      // HUD text
      const Tm = chipT(NCH - 1, q, m);
      const x = xLayer(m);
      const key = `${s}|${nar}|${F1(Tm)}|${F2(x)}|${Math.round(q)}`;
      if (key !== lastHud) {
        lastHud = key;
        let top = '';
        let note = '';
        if (s === 'assembled') {
          top = `${L('title')}<br><span style="opacity:.75">${L('assembledLine').replace('{g}', F1(BLD.IB_STAVE_G.value as number))}</span>`;
          note = L('exaggerated');
        } else if (s === 'flex') {
          top = `${L('flexTitle')}<br><span style="opacity:.75">${L('flexLine')}</span>`;
          note = L('bondsNote');
        } else if (s === 'chips') {
          top = `${L('chipsTitle')}<br><span style="opacity:.75">${L('chipsLine')}</span>`;
          note = L('exaggerated');
        } else if (s === 'cold-plate') {
          top = `${L('plateTitle')}<br><span style="opacity:.75">${L('plateLine')}</span>`;
          note = L('waterNote');
        } else if (s === 'frame') {
          top = `${L('frameTitle')}<br><span style="opacity:.75">${L('frameLine')}</span>`;
          note = L('frameNote');
        } else {
          const ok = Tm <= T_LIMIT;
          const d0 = d0ResolutionUm(x, 0.5);
          top =
            `${L('tradeTitle')}<br>` +
            `<span style="font:11px var(--font-mono,monospace)">${L('tMax')} ${F1(Tm)} °C${ok ? '' : ` · ${L('tooHot')}`}<br>` +
            `${L('material')} ${F2(x)} % X<sub>0</sub> · σ(d<sub>0</sub>) ${F0(d0)} µm</span>`;
          note = L('toyNote');
        }
        hTop.innerHTML = top;
        hNote.textContent = note;
      }
      // phone: the control bar sits top-left; push the HUD text below it in the trade-off state
      const bar = sPow.el.parentElement;
      const ctlOn = s === 'tradeoff';
      hTop.style.top = nar && ctlOn ? `${Math.max(70, bar && bar.offsetHeight ? bar.offsetTop + bar.offsetHeight + 6 : 70)}px` : '10px';
      hTop.style.display = nar && ctlOn ? 'none' : '';
      hNote.style.display = nar && (ctlOn || s === 'flex') ? 'none' : '';
      hNote.style.bottom = !nar && ctlOn ? '52px' : '12px';
      hNote.style.maxWidth = !nar && ctlOn ? 'calc(100% - 260px)' : 'calc(100% - 28px)';
      drawInset();
      const timed = ts < 1.6;
      return moving || timed;
    };
    tickFn = (dt) => {
      ts += dt;
      return fullUpdate(dt) || dt <= 0;
    };

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || reduced ? 1e3 : 0;
      setTargets();
      ui.only(s === 'tradeoff' ? [sPow, sCool, btnReset] : []);
      st.orbit.goTo(poseFor(s), immediate);
      lastHud = '';
      if (immediate || reduced) {
        forceJump = true;
        fullUpdate(0);
        forceJump = false;
      }
      st.render();
      st.wake();
    };
    apply('assembled', true);

    return {
      setState(s, o) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, o.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        st.orbit.goTo(poseFor(state), true);
        lastHud = '';
        fullUpdate(0);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        cv.remove();
        st.dispose();
      },
    };
  },
};
export default mod;
void smooth;
void ([] as V3[]);
