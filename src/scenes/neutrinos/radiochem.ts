/**
 * nu.radiochem — P9 walkthrough of the Homestake chlorine experiment (Davis) as a rotatable 3D figure: nu_e + 37Cl -> 37Ar + e-.
 * Units: metres, y up, origin at the tank centre. Numbers from NU (src/data/neutrinos.ts, Cleveland et al. 1998):
 *   mine     : the 4,850 ft level, 1,478 m below the surface (HOMESTAKE_DEPTH_M); a cutaway rock column 340 m x 140 m with a depth
 *              ruler, the shaft (6 m, schematic position) and the tunnel to the Davis cavern (about 9.1 m x 18.3 m x 9.8 m, approx.).
 *              The tank is drawn to scale in the column, so from the surface it is a speck: that is the point.
 *   tank     : horizontal steel cylinder, 6.1 m diameter x 14.6 m long = 380 m3 of C2Cl4 (615 t), on three saddles; person 1.75 m.
 *   capture  : a separate micro group shown in place of the tank once the camera has zoomed in (rule 4): a 3.9 nm cube of liquid
 *              C2Cl4 at its real density (5.9 molecules / nm3, 7^3 molecules; 6^3 on low-quality devices), C=C 0.134 nm,
 *              C-Cl 0.172 nm; atoms drawn at half their van der Waals size so one can see in. 24 % of the chlorine is 37Cl.
 *              One 37Cl becomes 37Ar; the electron leaves.
 *   extract  : helium purge (simplified: the condenser and drier are left out; pump, sparger line along the bottom, outlet at the
 *              top, charcoal trap at 77 K, positions schematic). Bubbles drawn as 5 cm spheres; argon atoms drawn ~10^9 x enlarged.
 *              Each atom is swept out with p = 0.95 (HOMESTAKE_EXTRACT_EFF). About a day of flushing, time-compressed to seconds.
 *   run      : captures are a Poisson process at 0.5 per day (HOMESTAKE_CAPTURE_PER_DAY) over a 60-day exposure; each captured atom
 *              survives to the extraction if its decay time (t1/2 = 35 d) is later -> N in the tank (mean 17.5). "New run" redraws it.
 *   count    : second micro group in place of the trap: a 0.5 cm3 proportional counter (25 mm x 5 mm inner diameter, central anode
 *              wire; dimensions schematic). Every click is one decay time drawn from the exponential (seeded), counting efficiency
 *              taken as 100 % (real counters saw roughly half of the decays). Inset: atoms left vs days, clicks underneath.
 *              "days counted" slider chooses how long the counter runs.
 *   rate     : inset bars in SNU, measured 2.56 vs solar model 7.6 (HOMESTAKE_SNU, published uncertainties as whiskers).
 *   needle   : the run's argon atoms in the whole tank among 2 x 10^30 chlorine-37 atoms (8.9 x 10^30 chlorine in all).
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { mathFontsReady } from '../shared/math-label';
import { NU } from '../../data/neutrinos';
import { createCamTween, createOverlay, createFader, otext, panel, oline, segs, polyPts, circlePts, boxEdges, instSpheres, setInst, softTexture, flashSprite, expo, win, sstep, v3, alongPath, pathLen } from './_n7a-common';

const STATES = ['tank', 'capture', 'extract', 'count', 'rate', 'needle'] as const;
type St = (typeof STATES)[number];

const DEPTH = NU.HOMESTAKE_DEPTH_M.value as number;
const TR = (NU.HOMESTAKE_TANK_D_M.value as number) / 2;
const TL = NU.HOMESTAKE_TANK_L_M.value as number;
const FLOOR = -(TR + 0.6);
const SURF = FLOOR + DEPTH;
const CAV = { w: 9.1, l: 18.3, h: 9.8 };
const T12 = NU.AR37_HALF_LIFE_D.value as number;
const TAU = T12 / Math.LN2;
const RATE = NU.HOMESTAKE_CAPTURE_PER_DAY.value as number;
const EFF = NU.HOMESTAKE_EXTRACT_EFF.value as number;
const [SNU_M, SNU_P] = NU.HOMESTAKE_SNU.value as readonly [number, number];
const EXPO_D = 60;
const COL = { x: 170, z: 70, y0: FLOOR - 60 };
const SHAFT_X = -120;
const NM = 0.12; // world metres per nanometre in the capture micro view
const MICRO_C: V3 = [-3, 0.5, 0.6];
const KC = 20; // world metres per metre in the counter micro view
const CNT_L = 0.025 * KC;
const CNT_R = 0.0025 * KC;
const TRAP: V3 = [8.3, FLOOR + 0.55, 2.2];
const COUNTER: V3 = [TRAP[0], TRAP[1] + 0.3, TRAP[2]];
const PUMP: V3 = [8.3, FLOOR + 0.3, -1.8];
const OUT_X = 5.5;
const PIPE_Y = TR + 0.9;

const COLUMN: OrbitPose = { az: -0.6, polar: 1.42, radius: 2900, target: [0, (SURF + COL.y0) / 2, 0] };
const CAVERN: OrbitPose = { az: -0.75, polar: 1.2, radius: 40, target: [-1, -0.5, 0] };
const POSES: Record<St, OrbitPose> = {
  tank: CAVERN,
  capture: { az: -0.5, polar: 1.12, radius: 1.05, target: MICRO_C },
  extract: { az: -0.35, polar: 1.1, radius: 38, target: [1.8, -0.4, 0.3] },
  count: { az: -0.42, polar: 1.22, radius: 0.95, target: COUNTER },
  rate: { az: -1.0, polar: 1.42, radius: 2900, target: [0, (SURF + COL.y0) / 2, 0] },
  needle: { az: -0.9, polar: 1.22, radius: 27, target: [0, 0, 0] },
};

interface Atom {
  p0: V3; // in the tank
  path: V3[]; // rise + pipe to the trap
  tRise: number;
  out: boolean; // swept out by the purge
  trap: V3;
  cnt: V3; // position in the counter
  tDecay: number; // days after counting starts
}
interface Run {
  captured: number;
  atoms: Atom[];
  nOut: number;
}

const yTop = (z: number) => Math.sqrt(Math.max(0, TR * TR - z * z)) - 0.12;

function makeRun(seed: number): Run {
  const r = mulberry32(seed);
  let captured = 0;
  const atoms: Atom[] = [];
  let t = expo(r, 1 / RATE);
  while (t < EXPO_D) {
    captured++;
    if (expo(r, TAU) > EXPO_D - t) {
      // uniform in the tank volume
      let y = 0;
      let z = 0;
      do {
        y = (r() * 2 - 1) * (TR - 0.25);
        z = (r() * 2 - 1) * (TR - 0.25);
      } while (y * y + z * z > (TR - 0.25) ** 2);
      const p0: V3 = [(r() - 0.5) * (TL - 1), y, z];
      const p1: V3 = [p0[0], yTop(z), z];
      const a = r() * Math.PI * 2;
      const rr = 0.2 * Math.sqrt(r());
      const trap: V3 = [TRAP[0] + rr * Math.cos(a), TRAP[1] - 0.3 + r() * 0.6, TRAP[2] + rr * Math.sin(a)];
      const path: V3[] = [p1, [OUT_X, TR - 0.1, 0], [OUT_X, PIPE_Y, 0], [TRAP[0], PIPE_Y, 0], [TRAP[0], PIPE_Y, TRAP[2]], [TRAP[0], TRAP[1] + 0.62, TRAP[2]], trap];
      const ca = r() * Math.PI * 2;
      const cr = (CNT_R - 0.008) * Math.sqrt(r());
      atoms.push({ p0, path, tRise: v3.len(v3.sub(p1, p0)), out: r() < EFF, trap, cnt: [(r() - 0.5) * (CNT_L - 0.04), cr * Math.cos(ca), cr * Math.sin(ca)], tDecay: expo(r, TAU) });
    }
    t += expo(r, 1 / RATE);
  }
  return { captured, atoms, nOut: atoms.filter((a) => a.out).length };
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    await mathFontsReady();
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const f2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const reduced = ctx.reducedMotion;

    let state: St = 'tank';
    let ts = 1e3;
    let tw = 0; // camera travel time at the start of the state
    let seed = 7;
    let run = makeRun(seed);
    let days = 140;
    let introAt = -1; // tank: time at which the zoom from the whole mine down to the cavern starts
    const lv = { mic: 0, cnt: 0 };
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: CAVERN, autoRotate: 0.03, tick: (dt) => tickFn(dt) });
    const { scene, c, hud } = st;
    const cam = createCamTween(st, reduced);
    const ov = createOverlay(ctx);
    const tex = softTexture(THREE);
    const narrow = () => st.size.w < 560;

    // =========================================================== the mine (column)
    const gCol = new THREE.Group();
    scene.add(gCol);
    const rockFill = new THREE.Mesh(new THREE.BoxGeometry(2 * COL.x, SURF - COL.y0, 2 * COL.z), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: dark ? 0.05 : 0.04, depthWrite: false, side: THREE.BackSide }));
    rockFill.position.set(0, (SURF + COL.y0) / 2, 0);
    gCol.add(rockFill);
    gCol.add(segs(THREE, boxEdges(-COL.x, COL.x, COL.y0, SURF, -COL.z, COL.z), c.fg, 0.4));
    // surface around the column
    gCol.add(segs(THREE, boxEdges(-COL.x * 1.8, COL.x * 1.8, SURF, SURF, -COL.z * 2.2, COL.z * 2.2), c.fg, 0.35));
    // depth ruler on the front-right edge, a tick every 100 m
    {
      const p: number[] = [];
      for (let d = 0; d <= DEPTH; d += 100) {
        const y = SURF - d;
        const k = d % 500 === 0 ? 22 : 10;
        p.push(COL.x, y, COL.z, COL.x + k, y, COL.z);
      }
      p.push(COL.x, FLOOR, COL.z, COL.x + 34, FLOOR, COL.z);
      gCol.add(segs(THREE, p, c.fg, 0.6));
    }
    // solar neutrinos through the whole column
    const nuDir = v3.norm([0.22, -1, 0.1]);
    {
      const r = mulberry32(3);
      const p: number[] = [];
      for (let i = 0; i < 11; i++) {
        // each line crosses the column at mid-depth
        const mid: V3 = [-150 + i * 30 + (r() - 0.5) * 10, (SURF + COL.y0) / 2, (r() - 0.5) * 100];
        const up = (SURF + 260 - mid[1]) / -nuDir[1];
        const dn = (mid[1] - COL.y0) / -nuDir[1];
        p.push(...v3.add(mid, v3.mul(nuDir, -up)), ...v3.add(mid, v3.mul(nuDir, dn)));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      const l = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color: c.fg, dashSize: 34, gapSize: 26, transparent: true, opacity: 0.5 }));
      l.computeLineDistances();
      gCol.add(l);
    }
    const fCol = createFader(gCol);
    fCol.add(gCol);

    // =========================================================== cavern, tank, purge circuit
    const gMac = new THREE.Group();
    scene.add(gMac);
    // shaft and tunnel
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(6, DEPTH, 6), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: 0.32, depthWrite: false }));
    shaft.position.set(SHAFT_X, FLOOR + DEPTH / 2, 0);
    gMac.add(shaft);
    const tunL = -CAV.l / 2 - SHAFT_X;
    gMac.add(segs(THREE, boxEdges(SHAFT_X, -CAV.l / 2, FLOOR, FLOOR + 3, -1.5, 1.5), c.fg, 0.4));
    // cavern
    gMac.add(segs(THREE, boxEdges(-CAV.l / 2, CAV.l / 2, FLOOR, FLOOR + CAV.h, -CAV.w / 2, CAV.w / 2), c.fg, 0.45));
    const floorM = new THREE.Mesh(new THREE.PlaneGeometry(CAV.l, CAV.w), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }));
    floorM.rotation.x = -Math.PI / 2;
    floorM.position.y = FLOOR;
    gMac.add(floorM);
    // tank: shell, end caps, outline, saddles
    const tankMat = new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.1 : 0.1, depthWrite: false, side: THREE.DoubleSide });
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(TR, TR, TL, 48, 1, true), tankMat);
    shell.rotation.z = Math.PI / 2;
    gMac.add(shell);
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(TR, 48), tankMat);
      cap.rotation.y = Math.PI / 2;
      cap.position.x = (s * TL) / 2;
      gMac.add(cap);
    }
    {
      const p: number[] = [];
      for (const x of [-TL / 2, -TL / 6, TL / 6, TL / 2]) p.push(...circlePts([x, 0, 0], [0, 1, 0], [0, 0, 1], TR, 48));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        p.push(-TL / 2, TR * Math.cos(a), TR * Math.sin(a), TL / 2, TR * Math.cos(a), TR * Math.sin(a));
      }
      gMac.add(segs(THREE, p, c.accent2, 0.85));
      const sd: number[] = [];
      for (const x of [-TL * 0.36, 0, TL * 0.36]) sd.push(...boxEdges(x - 0.3, x + 0.3, FLOOR, -TR + 0.3, -TR * 0.75, TR * 0.75));
      gMac.add(segs(THREE, sd, c.fg, 0.45));
    }
    // dimension lines
    {
      const p: number[] = [];
      const y = TR + 0.7;
      p.push(-TL / 2, y, 0, TL / 2, y, 0, -TL / 2, y - 0.35, 0, -TL / 2, y + 0.35, 0, TL / 2, y - 0.35, 0, TL / 2, y + 0.35, 0);
      const x = -TL / 2 - 0.8;
      p.push(x, -TR, 0, x, TR, 0, x - 0.35, -TR, 0, x + 0.35, -TR, 0, x - 0.35, TR, 0, x + 0.35, TR, 0);
      gMac.add(segs(THREE, p, c.fg, 0.7));
    }
    // person (1.75 m) on the cavern floor
    {
      const px = -TL / 2 - 1.2;
      const pz = TR + 0.6;
      const H = 1.75;
      const p: number[] = [px, FLOOR, pz - 0.14, px, FLOOR + H * 0.5, pz, px, FLOOR, pz + 0.14, px, FLOOR + H * 0.5, pz, px, FLOOR + H * 0.5, pz, px, FLOOR + H * 0.84, pz, px, FLOOR + H * 0.78, pz - 0.28, px, FLOOR + H * 0.6, pz - 0.32, px, FLOOR + H * 0.78, pz + 0.28, px, FLOOR + H * 0.6, pz + 0.32, px, FLOOR + H * 0.8, pz - 0.28, px, FLOOR + H * 0.8, pz + 0.28];
      p.push(...circlePts([px, FLOOR + H * 0.92, pz], [0, 1, 0], [0, 0, 1], 0.12, 12));
      gMac.add(segs(THREE, p, c.fg, 0.95));
    }
    // purge circuit: outlet -> trap, trap -> pump -> sparger along the bottom
    const pipeOut: V3[] = [[OUT_X, TR, 0], [OUT_X, PIPE_Y, 0], [TRAP[0], PIPE_Y, 0], [TRAP[0], PIPE_Y, TRAP[2]], [TRAP[0], TRAP[1] + 0.62, TRAP[2]]];
    const pipeRet: V3[] = [[TRAP[0], TRAP[1] - 0.55, TRAP[2]], [TRAP[0], PUMP[1], TRAP[2]], [PUMP[0], PUMP[1], PUMP[2]], [6.6, PUMP[1], PUMP[2]], [6.6, -TR + 0.3, 0], [-6.6, -TR + 0.3, 0]];
    const pipeMatA = segs(THREE, polyPts(pipeOut), c.fg, 0.75);
    const pipeMatB = segs(THREE, polyPts(pipeRet), c.fg, 0.55);
    gMac.add(pipeMatA, pipeMatB);
    {
      const p: number[] = [];
      p.push(...circlePts([TRAP[0], TRAP[1] + 0.55, TRAP[2]], [1, 0, 0], [0, 0, 1], 0.28, 20), ...circlePts([TRAP[0], TRAP[1] - 0.55, TRAP[2]], [1, 0, 0], [0, 0, 1], 0.28, 20));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        p.push(TRAP[0] + 0.28 * Math.cos(a), TRAP[1] - 0.55, TRAP[2] + 0.28 * Math.sin(a), TRAP[0] + 0.28 * Math.cos(a), TRAP[1] + 0.55, TRAP[2] + 0.28 * Math.sin(a));
      }
      p.push(...boxEdges(PUMP[0] - 0.3, PUMP[0] + 0.3, FLOOR, FLOOR + 0.6, PUMP[2] - 0.3, PUMP[2] + 0.3));
      gMac.add(segs(THREE, p, c.fg, 0.85));
      // sparger holes
      const h: number[] = [];
      for (let x = -6.4; x <= 6.4; x += 0.8) h.push(x, -TR + 0.3, 0, x, -TR + 0.42, 0);
      gMac.add(segs(THREE, h, c.fg, 0.6));
    }
    // neutrinos through the cavern
    {
      const p: number[] = [];
      for (let i = 0; i < 5; i++) {
        const a: V3 = [-6 + i * 3.6, 24, -2 + (i % 3) * 2];
        const len = (a[1] - FLOOR) / -nuDir[1];
        p.push(...a, ...v3.add(a, v3.mul(nuDir, len)));
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      const l = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color: c.fg, dashSize: 1.1, gapSize: 0.8, transparent: true, opacity: 0.4 }));
      l.computeLineDistances();
      l.name = 'nuCav';
      gMac.add(l);
    }
    const nuCav = gMac.getObjectByName('nuCav')!;
    // helium bubbles and argon atoms
    const NB = Math.round(260 * ctx.quality);
    const bub = instSpheres(THREE, NB, 0.05, c.fg, dark ? 0.55 : 0.5, 8);
    const bubSeed = mulberry32(11);
    const bubs = Array.from({ length: NB }, () => ({ x: -6.4 + bubSeed() * 12.8, z: (bubSeed() - 0.5) * 0.7, ph: bubSeed() * 6, v: 1.3 + bubSeed() * 0.6 }));
    gMac.add(bub);
    const MAXA = 60;
    const arTank = instSpheres(THREE, MAXA, 0.13, c.accent, 1, 10);
    gMac.add(arTank);
    const fMac = createFader(gMac);
    fMac.add(gMac);

    // =========================================================== capture micro view: liquid C2Cl4
    const gMic = new THREE.Group();
    gMic.position.set(...MICRO_C);
    scene.add(gMic);
    const NS = ctx.quality < 0.7 ? 4 : 5;
    const A_NM = 0.553;
    const SIDE = NS * A_NM * NM;
    const micR = mulberry32(5);
    const clPos: V3[] = [];
    const clIs37: boolean[] = [];
    const cPos: V3[] = [];
    const bonds: number[] = [];
    for (let i = 0; i < NS; i++)
      for (let j = 0; j < NS; j++)
        for (let k = 0; k < NS; k++) {
          const ctr: V3 = [((i + 0.5) / NS - 0.5) * SIDE + (micR() - 0.5) * 0.15 * NM, ((j + 0.5) / NS - 0.5) * SIDE + (micR() - 0.5) * 0.15 * NM, ((k + 0.5) / NS - 0.5) * SIDE + (micR() - 0.5) * 0.15 * NM];
          // random orientation of the planar molecule
          const u = v3.norm([micR() - 0.5, micR() - 0.5, micR() - 0.5]);
          const v = v3.norm(v3.cross(u, v3.norm([micR() - 0.5, micR() - 0.5, micR() - 0.5])));
          const cc = 0.067 * NM;
          const bl = 0.172 * NM;
          const an = (56 * Math.PI) / 180;
          for (const s of [1, -1]) {
            const cp = v3.add(ctr, v3.mul(u, s * cc));
            cPos.push(cp);
            for (const t of [1, -1]) {
              const q = v3.add(cp, v3.add(v3.mul(u, s * bl * Math.cos(an)), v3.mul(v, t * bl * Math.sin(an))));
              clPos.push(q);
              clIs37.push(micR() < 0.242);
              bonds.push(...cp, ...q);
            }
          }
          bonds.push(...v3.add(ctr, v3.mul(u, cc)), ...v3.add(ctr, v3.mul(u, -cc)));
        }
    // the target: a chlorine-37 near the centre, on the camera side
    let tgt = 0;
    {
      let best = 1e9;
      clPos.forEach((p, i) => {
        if (!clIs37[i]) return;
        const d = v3.len(v3.sub(p, [-0.12 * SIDE, 0.12 * SIDE, 0.32 * SIDE]));
        if (d < best) {
          best = d;
          tgt = i;
        }
      });
    }
    const col35 = c.mix(dark ? 0.42 : 0.34);
    const col37 = c.mix(dark ? 0.78 : 0.72);
    const clMesh = instSpheres(THREE, clPos.length, 0.075 * NM, col35, 1, 12);
    clPos.forEach((p, i) => {
      setInst(THREE, clMesh, i, p);
      clMesh.setColorAt(i, clIs37[i] ? col37 : col35);
    });
    gMic.add(clMesh);
    const cMesh = instSpheres(THREE, cPos.length, 0.05 * NM, c.mix(dark ? 0.3 : 0.25), 1, 8);
    cPos.forEach((p, i) => setInst(THREE, cMesh, i, p));
    gMic.add(cMesh);
    const bondL = segs(THREE, bonds, c.fg, 0.35);
    gMic.add(bondL);
    gMic.add(segs(THREE, boxEdges(-SIDE / 2, SIDE / 2, -SIDE / 2, SIDE / 2, -SIDE / 2, SIDE / 2), c.fg, 0.35));
    const tgtP = clPos[tgt];
    const argonM = new THREE.Mesh(new THREE.SphereGeometry(0.09 * NM, 16, 10), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true }));
    gMic.add(argonM);
    const nuStart = v3.add(tgtP, v3.mul(v3.norm([-0.5, 1, 0.25]), 2.6 * NM));
    const nuMic = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...nuStart), new THREE.Vector3(...tgtP)]), new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.12 * NM, gapSize: 0.08 * NM, transparent: true }));
    nuMic.computeLineDistances();
    gMic.add(nuMic);
    const eDir = v3.norm([1, -0.45, 0.35]);
    const eLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...tgtP), new THREE.Vector3(...v3.add(tgtP, v3.mul(eDir, 2.2 * NM)))]), new THREE.LineBasicMaterial({ color: c.accent, transparent: true }));
    gMic.add(eLine);
    /** Move the two ends of a 2-point line in place (no new GPU buffers per frame). */
    const setSeg = (l: THREE.Line, a: V3, b: V3) => {
      const pa = l.geometry.getAttribute('position') as THREE.BufferAttribute;
      pa.setXYZ(0, ...a);
      pa.setXYZ(1, ...b);
      pa.needsUpdate = true;
      const ld = l.geometry.getAttribute('lineDistance') as THREE.BufferAttribute | undefined;
      if (ld) {
        ld.setX(1, v3.len(v3.sub(b, a)));
        ld.needsUpdate = true;
      }
    };
    const recoil = v3.mul(v3.norm([0.2, 0.6, 0.5]), 0.25 * NM);
    // 1 nm scale bar along the bottom front edge
    const sbA: V3 = [-SIDE / 2, -SIDE / 2 - 0.04 * NM * 6, SIDE / 2];
    gMic.add(segs(THREE, [...sbA, sbA[0] + NM, sbA[1], sbA[2], sbA[0], sbA[1] - 0.02, sbA[2], sbA[0], sbA[1] + 0.02, sbA[2], sbA[0] + NM, sbA[1] - 0.02, sbA[2], sbA[0] + NM, sbA[1] + 0.02, sbA[2]], c.fg, 0.9));
    const fMic = createFader(gMic);
    fMic.add(gMic);

    // =========================================================== count micro view: proportional counter
    const gCnt = new THREE.Group();
    gCnt.position.set(...COUNTER);
    scene.add(gCnt);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(CNT_R, CNT_R, CNT_L, 36, 1, true), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: dark ? 0.1 : 0.08, depthWrite: false, side: THREE.DoubleSide }));
    tube.rotation.z = Math.PI / 2;
    gCnt.add(tube);
    {
      const p: number[] = [];
      for (const x of [-CNT_L / 2, CNT_L / 2]) p.push(...circlePts([x, 0, 0], [0, 1, 0], [0, 0, 1], CNT_R, 36));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        p.push(-CNT_L / 2, CNT_R * Math.cos(a), CNT_R * Math.sin(a), CNT_L / 2, CNT_R * Math.cos(a), CNT_R * Math.sin(a));
      }
      // end insulators
      for (const s of [-1, 1]) p.push(...boxEdges(s * CNT_L * 0.5 - (s > 0 ? 0 : 0.03), s * CNT_L * 0.5 + (s > 0 ? 0.03 : 0), -CNT_R * 0.5, CNT_R * 0.5, -CNT_R * 0.5, CNT_R * 0.5));
      gCnt.add(segs(THREE, p, c.fg, 0.7));
      // 5 mm scale bar
      const y = -CNT_R - 0.035;
      const x0 = -CNT_L / 2;
      gCnt.add(segs(THREE, [x0, y, CNT_R, x0 + 0.005 * KC, y, CNT_R, x0, y - 0.008, CNT_R, x0, y + 0.008, CNT_R, x0 + 0.005 * KC, y - 0.008, CNT_R, x0 + 0.005 * KC, y + 0.008, CNT_R], c.fg, 0.9));
    }
    const wireM = segs(THREE, [-CNT_L / 2 - 0.08, 0, 0, CNT_L / 2 + 0.08, 0, 0], c.accent, 1);
    gCnt.add(wireM);
    const arCnt = instSpheres(THREE, MAXA, 0.0042, c.accent, 1, 8);
    gCnt.add(arCnt);
    const NFL = 6;
    const flashes = Array.from({ length: NFL }, () => {
      const s = flashSprite(THREE, tex, c.accent, dark, 0.06);
      gCnt.add(s);
      return s;
    });
    const eTrk = segs(THREE, new Array(NFL * 6).fill(0), c.accent, 0.9);
    gCnt.add(eTrk);
    const fCnt = createFader(gCnt);
    fCnt.add(gCnt);

    // =========================================================== HUD
    const aSurf = hud.anchor(L('surface3d'), [-COL.x, SURF, COL.z], { dx: 6, dy: -12 });
    const ruler = [500, 1000].map((d) => hud.anchor(`${f0(d)} m`, [COL.x + 22, SURF - d, COL.z], { mono: true, dx: 6 }));
    const aFloor = hud.anchor(`${f0(DEPTH)} m · ${L('level')}`, [COL.x + 34, FLOOR, COL.z], { mono: false, dx: 6, color: th.accent });
    const aSpeck = hud.anchor(L('speck'), [0, 0, 0], { dx: -12, dy: -14, align: 'right', color: th.accent });
    const aShaft = hud.anchor(L('shaft'), [SHAFT_X, FLOOR + DEPTH * 0.55, 0], { dx: -8, align: 'right' });
    const aTank = hud.anchor(L('tankLbl'), [TL / 2, TR * 0.7, 0], { dx: 10, dy: -16 });
    const aLen = hud.anchor(`${f1(TL)} m`, [-2, TR + 0.7, 0], { mono: true, dy: -10, align: 'center' });
    const aDia = hud.anchor(`${f1(2 * TR)} m`, [-TL / 2 - 0.8, 0, 0], { mono: true, dx: -8, align: 'right' });
    const aPerson = hud.anchor(L('person'), [-TL / 2 - 1.2, FLOOR, TR + 0.6], { dy: 12, align: 'center' });
    const aTunnel = hud.anchor(L('tunnel'), [-CAV.l / 2 - 6, FLOOR + 3, 0], { dx: -6, dy: -8, align: 'right' });
    const aSolar = hud.anchor(L('solarNu'), [-6 + 3.6, 18, 0], { dx: 8, dy: -6 });
    const aTrap = hud.anchor(L('trap'), [TRAP[0], TRAP[1] + 0.6, TRAP[2]], { dx: 10, dy: -14 });
    const aN = hud.anchor('', [TRAP[0], TRAP[1] - 0.6, TRAP[2]], { mono: true, dx: 10, dy: 10, color: th.accent });
    const aPump = hud.anchor(L('pump'), [PUMP[0], FLOOR + 0.6, PUMP[2]], { dx: 10, dy: 4 });
    const aBub = hud.anchor(L('bubbles'), [-2, -TR + 0.5, 0], { dx: 0, dy: 30, align: 'center' });
    const aCl37 = hud.anchor('³⁷Cl', v3.add(MICRO_C, tgtP), { mono: true, dx: -12, dy: -12, align: 'right' });
    const aAr = hud.anchor('³⁷Ar', v3.add(MICRO_C, v3.add(tgtP, recoil)), { mono: true, dx: -12, dy: -12, align: 'right', color: th.accent });
    const aE = hud.anchor('e⁻', v3.add(MICRO_C, v3.add(tgtP, v3.mul(eDir, 2.2 * NM))), { mono: true, dx: 8, dy: 4, color: th.accent });
    const aNu = hud.anchor('νₑ', v3.add(MICRO_C, nuStart), { mono: true, dx: 8, dy: -4 });
    const aNm = hud.anchor('1 nm', v3.add(MICRO_C, [sbA[0] + NM / 2, sbA[1], sbA[2]]), { mono: true, dy: 12, align: 'center' });
    const aWire = hud.anchor(L('wire'), v3.add(COUNTER, [CNT_L / 2 + 0.08, 0, 0]), { dx: 8 });
    const aTube = hud.anchor(L('counterLbl'), v3.add(COUNTER, [0, CNT_R, 0]), { dy: -16, align: 'center' });
    const aMm = hud.anchor('5 mm', v3.add(COUNTER, [-CNT_L / 2 + 0.05, -CNT_R - 0.035, CNT_R]), { mono: true, dy: 12, align: 'center' });
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55;white-space:normal;max-width:min(46%,340px)');
    const hNote = hud.fixed('left:14px;bottom:12px;opacity:.85;white-space:normal;max-width:calc(100% - 28px)');

    // =========================================================== controls
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const cView = ui.choice(L('ctl.view'), [{ value: 'mine', label: L('ctl.mine') }, { value: 'cavern', label: L('ctl.cavern') }], 'cavern', (v) => {
      introAt = -1;
      cam.to(v === 'mine' ? COLUMN : CAVERN, { dur: 2.4 });
      st.wake();
    });
    const bRun = ui.button(L('ctl.newRun'), () => {
      seed = (seed * 48271 + 11) % 2147483647;
      run = makeRun(seed);
      ts = reduced ? 1e3 : tw;
      st.wake();
    });
    const sDays = ui.slider(L('ctl.days'), { min: 10, max: 280, step: 5, value: days, format: (v) => `${f0(v)} d` }, (v) => {
      days = v;
      if (state === 'count') ts = 1e3;
      st.wake();
    });

    // =========================================================== per frame
    const DUR: Record<St, number> = { tank: 0, capture: 3.6, extract: 7.5, count: 6.4, rate: 2.4, needle: 1.8 };
    const countClock = () => (ts >= 1e3 ? days : Math.min(days, (Math.max(0, ts - tw - 0.3) / 6) * days));

    const update = () => {
      const r = st.orbit.pose.radius;
      const far = sstep((r - 150) / 450);
      const macA = sstep((r - 2.4) / 2.6);
      fCol.set(far);
      fMac.set(macA);
      fMic.set(lv.mic * (1 - macA));
      fCnt.set(lv.cnt * (1 - macA));
      const tt = ts - tw; // time since the camera arrived
      const fin = ts >= 1e3;
      const nA = run.atoms.length;

      // ---- macro: bubbles, argon in the tank, pipes
      const ext = state === 'extract';
      bub.visible = ext;
      if (ext) {
        const tb = fin ? 7 : Math.min(7, Math.max(0, tt));
        bubs.forEach((b, i) => {
          const top = yTop(b.z);
          const span = top - (-TR + 0.42);
          const y = -TR + 0.42 + ((b.ph + tb * b.v) % span);
          setInst(THREE, bub, i, [b.x + 0.05 * Math.sin(y * 3 + b.ph), y, b.z]);
        });
        bub.instanceMatrix.needsUpdate = true;
      }
      let arrived = 0;
      let nShow = 0;
      if (ext || state === 'needle') {
        run.atoms.forEach((a, i) => {
          let p = a.p0;
          if (ext && a.out) {
            const dep = 0.4 + (i / Math.max(1, nA)) * 3.4;
            const t = fin ? 99 : tt - dep;
            if (t > 0) {
              p = t < a.tRise / 2.4 ? v3.lerp(a.p0, a.path[0], (t * 2.4) / a.tRise) : alongPath(a.path, (t - a.tRise / 2.4) * 5.5);
              if (t > a.tRise / 2.4 + pathLen(a.path) / 5.5) arrived++;
            }
          }
          const show = state === 'needle' ? (fin ? 1 : clamp((tt - (i / Math.max(1, nA)) * 1.2) / 0.3)) : 1;
          setInst(THREE, arTank, nShow, p, Math.max(0.001, show));
          nShow++;
        });
      }
      arTank.count = Math.max(0, nShow);
      arTank.instanceMatrix.needsUpdate = true;
      arTank.visible = nShow > 0;
      (pipeMatA.material as THREE.LineBasicMaterial).color.copy(ext ? c.accent : c.fg);
      nuCav.visible = state === 'tank' || state === 'rate';

      // ---- capture micro
      if (lv.mic > 0.01) {
        const tA = fin ? 99 : tt;
        const hit = tA > 2.0;
        (nuMic.material as THREE.LineDashedMaterial).opacity = clamp(tA / 0.4) * 0.85;
        const uNu = clamp((tA - 0.4) / 1.6);
        setSeg(nuMic, nuStart, v3.lerp(nuStart, tgtP, uNu));
        argonM.visible = hit;
        setInst(THREE, clMesh, tgt, tgtP, hit ? 0.001 : 1);
        clMesh.instanceMatrix.needsUpdate = true;
        const uR = clamp((tA - 2.0) / 0.8);
        argonM.position.set(...v3.add(tgtP, v3.mul(recoil, uR)));
        const uE = clamp((tA - 2.0) / 1.2);
        eLine.visible = hit;
        setSeg(eLine, tgtP, v3.add(tgtP, v3.mul(eDir, 2.2 * NM * Math.max(1e-3, uE))));
      }

      // ---- counter micro
      const clock = countClock();
      if (lv.cnt > 0.01) {
        let n = 0;
        const pe = eTrk.geometry.getAttribute('position') as THREE.BufferAttribute;
        let nf = 0;
        const flashDays = (days / 6) * 0.55;
        run.atoms.forEach((a) => {
          if (!a.out) return;
          if (a.tDecay > clock) {
            setInst(THREE, arCnt, n++, a.cnt);
            return;
          }
          const age = clock - a.tDecay;
          if (!fin && age < flashDays && nf < NFL) {
            const k = 1 - age / flashDays;
            flashes[nf].position.set(a.cnt[0], 0, 0);
            flashes[nf].material.opacity = (dark ? 0.9 : 0.75) * k;
            flashes[nf].scale.setScalar(0.03 + 0.05 * k);
            pe.setXYZ(nf * 2, a.cnt[0], a.cnt[1], a.cnt[2]);
            pe.setXYZ(nf * 2 + 1, a.cnt[0], 0, 0);
            nf++;
          }
        });
        for (let i = nf; i < NFL; i++) {
          flashes[i].material.opacity = 0;
          pe.setXYZ(i * 2, 0, 0, 0);
          pe.setXYZ(i * 2 + 1, 0, 0, 0);
        }
        pe.needsUpdate = true;
        arCnt.count = n;
        arCnt.instanceMatrix.needsUpdate = true;
      }

      // ---- labels
      const near = macA * (1 - far);
      const isT = state === 'tank';
      aSurf.alpha = far;
      ruler.forEach((a) => (a.alpha = far));
      aFloor.alpha = far;
      aSpeck.alpha = far * (narrow() ? 0 : 1);
      aShaft.alpha = far * (state === 'rate' ? 0 : 1) * (narrow() ? 0 : 1);
      const cavLab = near * sstep((90 - r) / 30);
      aTank.alpha = cavLab * (isT ? 1 : 0);
      aLen.alpha = cavLab * (isT ? 1 : 0);
      aDia.alpha = cavLab * (isT ? 1 : 0);
      aPerson.alpha = cavLab * (isT ? 1 : 0);
      aTunnel.alpha = cavLab * (isT && !narrow() ? 1 : 0);
      aSolar.alpha = cavLab * (isT ? 1 : 0);
      aTrap.alpha = cavLab * (ext ? 1 : 0);
      aPump.alpha = cavLab * (ext && !narrow() ? 1 : 0);
      aBub.alpha = cavLab * (ext ? win(tt, 0.5, 1) : 0);
      aN.alpha = cavLab * (ext ? 1 : 0);
      aN.el.textContent = `N = ${arrived} / ${nA}`;
      const micLab = fMic.alpha;
      const tA = fin ? 99 : tt;
      aCl37.alpha = micLab * (tA < 2 ? 1 : 0);
      aAr.alpha = micLab * (tA >= 2 ? 1 : 0);
      aE.alpha = micLab * clamp((tA - 2.8) / 0.4);
      aNu.alpha = micLab * clamp(tA / 0.4);
      aNm.alpha = micLab;
      const cntLab = fCnt.alpha;
      aWire.alpha = cntLab * (narrow() ? 0 : 1);
      aTube.alpha = cntLab;
      aMm.alpha = cntLab;
    };

    // =========================================================== overlay
    const drawOverlay = () => {
      const w = st.size.w;
      const h = st.size.h;
      const g = ov.begin(w, h);
      const fin = ts >= 1e3;
      const tt = ts - tw;
      const a = fin ? 1 : win(tt, 0, 0.6);
      const nrw = narrow();
      if (state === 'capture' && fMic.alpha > 0.05) {
        g.globalAlpha = fMic.alpha;
        otext(g, '$\\nu_e + {}^{37}\\mathrm{Cl} \\to {}^{37}\\mathrm{Ar} + e^-$', w - 14, nrw ? h - 48 : 22, { color: th.fg, align: 'right', size: 14 });
        g.globalAlpha = 1;
      }
      if (state === 'count' && fCnt.alpha > 0.05) {
        const pw = nrw ? w - 28 : Math.min(420, w * 0.42);
        const ph = nrw ? Math.min(170, h * 0.3) : Math.min(210, h * 0.42);
        const px = nrw ? 14 : w - pw - 14;
        const py = nrw ? h - ph - 34 : 58;
        g.globalAlpha = a * fCnt.alpha;
        panel(g, th, px, py, pw, ph);
        const R = { x: px + 40, y: py + 26, w: pw - 54, h: ph - 76 };
        const n0 = run.nOut;
        const p = plot(g, ctx, R, { min: 0, max: 280, label: L('days'), ticks: [0, 70, 140, 210, 280].map((v) => ({ v, label: f0(v) })) }, { min: 0, max: Math.max(4, n0), label: L('left'), ticks: [0, n0].map((v) => ({ v, label: f0(v) })) });
        p.axes();
        p.curve((x) => n0 * Math.pow(2, -x / T12), { color: th.fg, alpha: 0.5, dash: [4, 4], width: 1 });
        p.vline(T12, { color: th.fg, dash: [2, 3], alpha: 0.4 });
        p.text(T12 + 4, n0 * 0.78, `${f0(T12)} d ${L('halfLife')}`, { align: 'left', alpha: 0.8 });
        p.vline(days, { color: th.accent, dash: [3, 3], alpha: 0.7 });
        const clock = countClock();
        const decays = run.atoms.filter((x) => x.out).map((x) => x.tDecay).sort((x, y) => x - y);
        let n = n0;
        const pts: [number, number][] = [[0, n0]];
        let k = 0;
        for (const d of decays) {
          if (d > clock) break;
          pts.push([d, n], [d, n - 1]);
          n--;
          k++;
        }
        pts.push([clock, n]);
        p.path(pts, { color: th.accent, width: 1.5 });
        // clicks
        const sy = R.y + R.h + 34;
        oline(g, p.X(0), sy, p.X(280), sy, th.fg, 1, 0.4);
        decays.forEach((d) => {
          if (d <= clock && d <= 280) oline(g, p.X(d), sy - 7, p.X(d), sy + 7, th.accent, 1.2, 0.95);
        });
        const expK = n0 * (1 - Math.pow(2, -clock / T12));
        otext(g, `${L('clicksN')}: ${f0(k)}   (${L('expected')} ${f1(expK)})`, R.x, sy + 18, { color: th.fg, alpha: 0.9 });
        otext(g, `t = ${f0(clock)} d`, R.x + R.w, py + 12, { color: th.fg, mono: true, align: 'right' });
        g.globalAlpha = 1;
      }
      if (state === 'rate') {
        const pw = nrw ? w - 28 : Math.min(360, w * 0.36);
        const ph = nrw ? Math.min(200, h * 0.34) : Math.min(250, h * 0.5);
        const px = nrw ? 14 : w - pw - 14;
        const py = nrw ? h - ph - 34 : 58;
        g.globalAlpha = a;
        panel(g, th, px, py, pw, ph);
        const R = { x: px + 44, y: py + 28, w: pw - 60, h: ph - 70 };
        const p = plot(g, ctx, R, { min: 0, max: 2, ticks: [] }, { min: 0, max: 10, label: L('snu'), ticks: [0, 2, 4, 6, 8, 10].map((v) => ({ v, label: f0(v) })) });
        p.axes();
        const grow = fin ? 1 : sstep((tt - 0.2) / 1.4);
        const bw = R.w * 0.26;
        const bar = (cx: number, v: number, err: number, col: string, fa: number, lab: string, val: string) => {
          const x0 = p.X(cx) - bw / 2;
          const top = p.Y(v * grow);
          g.save();
          g.globalAlpha *= fa;
          g.fillStyle = col;
          g.fillRect(x0, top, bw, p.Y(0) - top);
          g.restore();
          oline(g, x0, top, x0 + bw, top, col, 1.5);
          if (grow > 0.98) {
            oline(g, p.X(cx), p.Y(v - err), p.X(cx), p.Y(v + err), th.fg, 1, 0.8);
            oline(g, p.X(cx) - 5, p.Y(v - err), p.X(cx) + 5, p.Y(v - err), th.fg, 1, 0.8);
            oline(g, p.X(cx) - 5, p.Y(v + err), p.X(cx) + 5, p.Y(v + err), th.fg, 1, 0.8);
          }
          otext(g, lab, p.X(cx), p.Y(0) + 14, { color: th.fg, align: 'center' });
          otext(g, val, p.X(cx), p.Y(v + err) - 12, { color: th.fg, align: 'center', mono: true, alpha: 0.9 * grow });
        };
        bar(0.55, SNU_P, 1.2, th.accent2, 0.3, L('predicted'), `${f1(SNU_P)} SNU`);
        bar(1.45, SNU_M, 0.23, th.accent, 0.55, L('measured'), `${f2(SNU_M)} SNU`);
        otext(g, `${L('aThird')}: ${f2(SNU_M / SNU_P)}`, px + pw - 10, py + 12, { color: th.accent, align: 'right', alpha: grow });
        g.globalAlpha = 1;
      }
      if (state === 'needle' && macA() > 0.5) {
        g.globalAlpha = a;
        const n = run.atoms.length;
        otext(g, `${f0(n)} ${L('needleA')}`, w / 2, nrw ? h - 70 : h - 56, { color: th.accent, align: 'center', size: nrw ? 15 : 17 });
        otext(g, L('needleB'), w / 2, nrw ? h - 48 : h - 32, { color: th.fg, align: 'center', size: 12, alpha: 0.85 });
        g.globalAlpha = 1;
      }
    };
    const macA = () => sstep((st.orbit.pose.radius - 2.4) / 2.6);

    // =========================================================== HUD text per state
    const topText = (): string => {
      const n = run.atoms.length;
      switch (state) {
        case 'tank':
          return `${f0(615)} t ${L('pce')} · ${f0(380)} m³<br>${f0(DEPTH)} m ${L('underground')}`;
        case 'capture':
          return L('capTop');
        case 'extract':
          return `${L('extTop')}<br>${f0(EXPO_D)} ${L('dExposure')}: ${run.captured} ${L('captured')}, ${n} ${L('inTank')}`;
        case 'count':
          return L('cntTop');
        case 'rate':
          return L('rateTop');
        case 'needle':
          return L('needleTop');
      }
    };
    const noteText: Record<St, string> = {
      tank: '',
      capture: L('capNote'),
      extract: L('extNote'),
      count: L('cntNote'),
      rate: L('rateNote3d'),
      needle: L('needleNote'),
    };
    const layout = () => {
      const nrw = narrow();
      const ctlTop = nrw && (state === 'tank' || state === 'extract' || state === 'count' || state === 'needle');
      hTop.style.top = ctlTop ? (state === 'count' ? '104px' : '72px') : '10px';
      hTop.style.maxWidth = nrw ? 'calc(100% - 28px)' : 'min(46%,340px)';
      const insetLow = nrw && (state === 'count' || state === 'rate');
      hNote.style.display = insetLow || (nrw && state === 'needle') ? 'none' : '';
      hNote.style.bottom = '12px';
    };

    tickFn = (dt) => {
      ts = ts >= 1e3 ? ts : ts + dt;
      lv.mic += ((state === 'capture' ? 1 : 0) - lv.mic) * (dt > 0 ? 1 - Math.exp(-dt / 0.3) : 1);
      lv.cnt += ((state === 'count' ? 1 : 0) - lv.cnt) * (dt > 0 ? 1 - Math.exp(-dt / 0.3) : 1);
      if (introAt >= 0 && ts >= introAt && state === 'tank') {
        introAt = -1;
        cam.to(CAVERN, { dur: 3.0 });
        cView.set('cavern');
      }
      const moving = cam.tick(dt);
      update();
      drawOverlay();
      const fading = Math.abs(lv.mic - (state === 'capture' ? 1 : 0)) > 1e-3 || Math.abs(lv.cnt - (state === 'count' ? 1 : 0)) > 1e-3;
      return moving || fading || introAt >= 0 || (ts < 1e3 && ts < tw + DUR[state] + 0.3);
    };

    const apply = (s: St, immediate: boolean) => {
      const prev = state;
      state = s;
      const imm = immediate || reduced;
      const r0 = st.orbit.pose.radius;
      const pose = POSES[s];
      tw = imm ? 0 : clamp(0.7 + 0.3 * Math.abs(Math.log(pose.radius / r0)), 0.8, 2.8);
      ts = imm ? 1e3 : 0;
      introAt = -1;
      if (s === 'tank' && !reduced && (immediate || prev !== 'tank')) {
        // start from the surface and come down the 1,478 m to the cavern
        cam.to(COLUMN, { immediate: immediate, dur: tw });
        introAt = immediate ? 1.6 : tw + 1.2;
        ts = 0;
        cView.set('mine');
      } else {
        cam.to(pose, { immediate: imm, dur: tw });
        if (s === 'tank') cView.set('cavern');
      }
      if (imm) {
        lv.mic = s === 'capture' ? 1 : 0;
        lv.cnt = s === 'count' ? 1 : 0;
      }
      ui.only(s === 'tank' ? [cView] : s === 'extract' || s === 'needle' ? [bRun] : s === 'count' ? [bRun, sDays] : []);
      hTop.innerHTML = topText();
      hNote.textContent = noteText[s];
      layout();
      update();
      drawOverlay();
      st.render();
      st.wake();
    };
    // the new-run button changes N: refresh the counts in the HUD
    bRun.el.addEventListener('click', () => (hTop.innerHTML = topText()));
    apply('tank', true);

    return {
      setState(s, o) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, o.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        layout();
        update();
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
        tex.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
