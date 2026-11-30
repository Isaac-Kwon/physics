/**
 * hi.walkthrough-fixed-target — P9 walkthrough of CBM at FAIR (SIS100) as a rotatable 3D figure (wave 7).
 * Beam along +z, gold target at z = 0, y up. Geometry (src/data/heavy-ion.ts, CBM_*; simplified boxes with real positions):
 *   MVD  4 MAPS stations at z = 5, 10, 15, 20 cm (half size z tan 25° + 5 mm);
 *   STS  8 double-sided strip stations at z = 30 … 100 cm (half width z tan 30°, half height z tan 25°, ladders every 6 cm,
 *        beam hole z tan 2.5°), both inside the superconducting dipole (gap ±1.0 m × ±0.72 m, yoke drawn as edges);
 *   field: B_y = 1 T, uniform over 0 < z < 1 m inside the gap (∫B dl ≈ 1 T m), so tracks bend in the horizontal x–z plane;
 *   RICH vessel z = 1.8–3.6 m (CO2, n − 1 = 4.5e-4: theta_c = 30 mrad, pions radiate only above 4.6 GeV/c), mirror at 3.4 m,
 *        photodetector planes above/below the beam; the ring of an electron is computed (mirror focal length 1.5 m ->
 *        radius ≈ 4.5 cm), photon paths drawn schematically (emission point -> mirror -> ring);
 *   TRD 4 layers at z = 4.1–5.3 m; TOF wall at z = 7 m (11.2 m × 8.8 m ≈ 100 m²); PSD at z = 10 m (1.4 m × 1.2 m, 1.65 m deep).
 * Event model (as in the 2D figure): pi : K : p = 78 : 12 : 10, exponential CM momentum (mean 0.35 GeV/c), isotropic in the CM,
 * boosted with gamma_cm = 2.5 (Au+Au near 10A GeV); only tracks inside 2.5°–25° are drawn (160 × quality for a central
 * collision; ~300–400 charged in reality). An e+e- pair (1.3 and 1.0 GeV/c) is added to the central collision as the "rare probe".
 * Trajectories are stepped through the field (R = p_xz / (0.3 B)); hits are true plane crossings within each station;
 * hit time = collision time + path / (beta c) + resolution (STS/MVD/TRD 5 ns, TOF 0.08 ns).
 * Overlap: other collisions arrive at random (Poisson) times at the chosen interaction rate (0.1 / 1 / 10 MHz) inside a
 * 500 ns window; their multiplicity is 15–100 % of the central one. Hit marks are drawn larger than real.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp, approach } from '../shared/canvas2d';
import { createStage3D, type OrbitPose } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { drawRichLabel } from '../shared/math-label';
import { HI } from '../../data/heavy-ion';
import { dprCap } from '../../lib/device';
import { trackLines, fatTrack, overlay, pxPerMetre, scaleBar, fmtLen, viridisFor, boxEdges, segLines, type TrackPath, type P3 } from './_hi7-common';

const STATES = ['cone', 'silicon-stations', 'bend', 'time-stamp', 'reconstruct', 'free-streaming'] as const;
type St = (typeof STATES)[number];

const B = HI.CBM_DIPOLE_T.value as number;
const C = 0.2998;
const GAMMA_CM = 2.5;
const BETA_CM = Math.sqrt(1 - 1 / GAMMA_CM ** 2);
const TH_MIN = 2.5 * (Math.PI / 180);
const TH_MAX = 25 * (Math.PI / 180);
const MVD_Z = [0.05, 0.1, 0.15, 0.2];
const STS_Z = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
const ST_Z = [...MVD_Z, ...STS_Z];
const N_MVD = MVD_Z.length;
const stHx = (j: number) => (j < N_MVD ? ST_Z[j] * Math.tan(TH_MAX) + 0.005 : ST_Z[j] * Math.tan(30 * (Math.PI / 180)));
const stHy = (j: number) => (j < N_MVD ? ST_Z[j] * Math.tan(TH_MAX) + 0.005 : ST_Z[j] * Math.tan(TH_MAX));
const stHole = (j: number) => Math.max(0.0055, ST_Z[j] * Math.tan(TH_MIN));
const GAP_X = 1.0;
const GAP_Y = 0.72;
const Z_FIELD = 1.0;
const RICH = { z0: 1.8, z1: 3.6, hx: 2.5, hy: 2.0, zm: 3.4 };
const TRD_Z = [4.1, 4.5, 4.9, 5.3];
const TRD_H = { x: 2.7, y: 2.3 };
const TOF = { z: HI.CBM_TOF_Z_M.value as number, hx: 5.6, hy: 4.4 };
const PSD = { z: HI.CBM_PSD_Z_M.value as number, hx: 0.7, hy: 0.6, d: 1.65 };
const MASS = { pi: 0.13957, K: 0.49368, p: 0.93827, e: 0.000511 };
const WIN = 500; // ns window for overlapping collisions
const T_MAIN = 40; // ns, the central collision inside the window
const SIG_SI = 5;
const SIG_TOF = 0.08;
const RATE_HZ = HI.CBM_RATE_HZ.value as number;

const POSES: Record<St, OrbitPose> = {
  cone: { az: -1.05, polar: 1.18, radius: 21, target: [0, 0, 4.6] },
  'silicon-stations': { az: -1.05, polar: 1.12, radius: 3.4, target: [0, 0, 0.55] },
  bend: { az: -Math.PI / 2, polar: 0.55, radius: 4.6, target: [0, 0, 1.1] },
  'time-stamp': { az: -1.15, polar: 1.15, radius: 19, target: [0, 0, 4.2] },
  reconstruct: { az: -1.2, polar: 1.15, radius: 3.3, target: [0, 0, 0.5] },
  'free-streaming': { az: -1.25, polar: 1.2, radius: 14, target: [0, 0, 3.6] },
};

interface Kin {
  m: number;
  q: 1 | -1;
  p: [number, number, number];
  beta: number;
  e?: boolean;
}
type Det = 0 | 1 | 2 | 3; // MVD, STS, TRD, TOF
interface Hit {
  p: P3;
  t: number; // absolute ns, with resolution
  det: Det;
  st: number; // station index (0..11 silicon, 12.. TRD, 16 TOF)
  col: number; // collision index
  trk: number; // global track index
}
interface Trk {
  path: TrackPath;
  hits: Hit[];
  col: number;
  kin: Kin;
  richIn: P3 | null;
  mirror: P3 | null;
  dir: P3; // direction after the magnet
}

function makeKin(rnd: () => number, n: number): Kin[] {
  const out: Kin[] = [];
  let guard = 0;
  while (out.length < n && guard++ < n * 40) {
    const u = rnd();
    const m = u < 0.78 ? MASS.pi : u < 0.9 ? MASS.K : MASS.p;
    const q = (m === MASS.p ? 1 : rnd() < 0.5 ? 1 : -1) as 1 | -1;
    const ps = -0.35 * Math.log(1 - rnd() * 0.999) + 0.05;
    const ct = 2 * rnd() - 1;
    const st = Math.sqrt(1 - ct * ct);
    const ph = rnd() * Math.PI * 2;
    const Es = Math.hypot(ps, m);
    const px = ps * st * Math.cos(ph);
    const py = ps * st * Math.sin(ph);
    const pz = GAMMA_CM * (ps * ct + BETA_CM * Es);
    if (pz <= 0.1) continue;
    const th = Math.atan2(Math.hypot(px, py), pz);
    const p = Math.hypot(px, py, pz);
    if (th < TH_MIN || th > TH_MAX || p < 0.3) continue;
    out.push({ m, q, p: [px, py, pz], beta: p / Math.hypot(p, m) });
  }
  return out;
}

function trajectory(k: Kin, t0: number, col: number, idx: number, rnd: () => number, color: THREE.Color): Trk {
  let [px, py, pz] = k.p;
  const p = Math.hypot(px, py, pz);
  const v = k.beta * C;
  let x = 0;
  let y = 0;
  let z = 0;
  let len = 0;
  const pts: P3[] = [[0, 0, 0]];
  const ts: number[] = [t0];
  const hits: Hit[] = [];
  let richIn: P3 | null = null;
  let mirror: P3 | null = null;
  const planes: { z: number; det: Det; st: number; ok: (x: number, y: number) => boolean }[] = [
    ...ST_Z.map((zz, j) => ({ z: zz, det: (j < N_MVD ? 0 : 1) as Det, st: j, ok: (xx: number, yy: number) => Math.abs(xx) < stHx(j) && Math.abs(yy) < stHy(j) && Math.max(Math.abs(xx), Math.abs(yy)) > stHole(j) })),
    ...TRD_Z.map((zz, j) => ({ z: zz, det: 2 as Det, st: 12 + j, ok: (xx: number, yy: number) => Math.abs(xx) < TRD_H.x && Math.abs(yy) < TRD_H.y })),
    { z: TOF.z, det: 3 as Det, st: 16, ok: (xx: number, yy: number) => Math.abs(xx) < TOF.hx && Math.abs(yy) < TOF.hy },
  ];
  for (let i = 0; i < 900; i++) {
    const inField = z < Z_FIELD && Math.abs(x) < GAP_X && Math.abs(y) < GAP_Y;
    const ds = inField ? 0.02 : 0.12;
    const nx = x + (px / p) * ds;
    const ny = y + (py / p) * ds;
    const nz = z + (pz / p) * ds;
    for (const pl of planes)
      if (z < pl.z && nz >= pl.z) {
        const f = (pl.z - z) / (nz - z);
        const hx = x + (nx - x) * f;
        const hy = y + (ny - y) * f;
        if (pl.ok(hx, hy)) {
          const tt = t0 + (len + ds * f) / v + (pl.det === 3 ? SIG_TOF : SIG_SI) * gaussian(rnd);
          hits.push({ p: [hx, hy, pl.z], t: tt, det: pl.det, st: pl.st, col, trk: idx });
        }
      }
    if (!richIn && z < RICH.z0 && nz >= RICH.z0) richIn = [nx, ny, nz];
    if (!mirror && z < RICH.zm && nz >= RICH.zm) mirror = [nx, ny, nz];
    if (inField) {
      // B along +y: (px, pz) rotate; positive charges bend toward -x
      const R = Math.hypot(px, pz) / (0.3 * B);
      const da = (k.q * ds * (Math.hypot(px, pz) / p)) / R;
      const ca = Math.cos(da);
      const sa = Math.sin(da);
      const npx = px * ca - pz * sa;
      const npz = px * sa + pz * ca;
      px = npx;
      pz = npz;
    }
    x = nx;
    y = ny;
    z = nz;
    len += ds;
    pts.push([x, y, z]);
    ts.push(t0 + len / v);
    if (z >= TOF.z + 0.02 || Math.abs(x) > TOF.hx + 0.5 || Math.abs(y) > TOF.hy + 0.5 || pz <= 0) break;
  }
  return { path: { pts, ts, col: color, cut: -col }, hits, col, kin: k, richIn, mirror, dir: [px / p, py / p, pz / p] };
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number, d = 1) => ctx.formatNumber(v, { minimumFractionDigits: d, maximumFractionDigits: d });
    const vir = viridisFor(dark);
    const narrow = () => st.size.w < 600;

    let state: St = 'cone';
    let ts = 1e3;
    let seed = 1;
    let rate = RATE_HZ; // Hz
    let shift = 0;
    let shiftT = 0;
    const DUR: Record<St, number> = { cone: 3.6, 'silicon-stations': 3.8, bend: 3.4, 'time-stamp': 4.2, reconstruct: 4.6, 'free-streaming': 6.2 };

    const st = await createStage3D(ctx, THREE, {
      pose: POSES.cone,
      autoRotate: 0.03,
      tick(dt) {
        ts = ctx.reducedMotion ? 1e3 : ts + dt;
        if (dt > 0) shift = approach(shift, shiftT, dt, 0.35);
        if (Math.abs(shift - shiftT) < 1e-3) shift = shiftT;
        update();
        return ts < DUR[state] + 0.3 || shift !== shiftT || dt <= 0;
      },
    });
    const { scene, c } = st;
    const colStruct = c.mix(dark ? 0.42 : 0.4);
    const colBg = c.mix(dark ? 0.6 : 0.55);
    const mat = (op: number, col = c.mix(dark ? 0.5 : 0.45)) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false });

    // ---------------- detector ----------------
    const det = new THREE.Group();
    scene.add(det);
    const plate = (hx: number, hy: number, z: number, m: THREE.Material) => {
      const ms = new THREE.Mesh(new THREE.PlaneGeometry(2 * hx, 2 * hy), m);
      ms.position.z = z;
      det.add(ms);
      return ms;
    };
    const rect = (hx: number, hy: number, z: number): number[] => [-hx, -hy, z, hx, -hy, z, hx, -hy, z, hx, hy, z, hx, hy, z, -hx, hy, z, -hx, hy, z, -hx, -hy, z];
    // target
    const target = new THREE.Mesh(new THREE.PlaneGeometry(0.025, 0.025), new THREE.MeshBasicMaterial({ color: c.fg, side: THREE.DoubleSide }));
    scene.add(target);
    // beam line (dashed) to the PSD, and the incoming beam
    const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -1.6), new THREE.Vector3(0, 0, PSD.z)]), new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.12, gapSize: 0.1, transparent: true, opacity: 0.5 }));
    beam.computeLineDistances();
    scene.add(beam);
    // silicon stations
    const siMat = mat(0.1, c.accent2);
    const siPts: number[] = [];
    ST_Z.forEach((z, j) => {
      plate(stHx(j), stHy(j), z, siMat);
      siPts.push(...rect(stHx(j), stHy(j), z), ...rect(stHole(j), stHole(j), z));
      if (j >= N_MVD) for (let x = -stHx(j) + 0.06; x < stHx(j) - 0.01; x += 0.06) siPts.push(x, -stHy(j), z, x, stHy(j), z);
    });
    const siEdges = segLines(THREE, siPts, c.accent2, 0.5);
    det.add(siEdges);
    // dipole: yoke edges, coils
    const yoke = segLines(THREE, [...boxEdges(-2.0, 2.0, -1.8, 1.8, -0.25, 1.25), ...boxEdges(-GAP_X, GAP_X, -GAP_Y, GAP_Y, -0.25, 1.25)], colStruct, 0.45);
    det.add(yoke);
    const coilMat = mat(0.08);
    for (const sy of [1, -1]) {
      const coil = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.22, 1.4), coilMat);
      coil.position.set(0, sy * (GAP_Y + 0.11), 0.5);
      det.add(coil);
    }
    // field arrows (bend)
    const fieldG = new THREE.Group();
    {
      const fm = new THREE.MeshBasicMaterial({ color: c.mix(0.65), transparent: true, opacity: 0.75 });
      const lm = new THREE.LineBasicMaterial({ color: c.mix(0.65), transparent: true, opacity: 0.6 });
      for (const zz of [0.25, 0.55, 0.85])
        for (const xx of [-0.7, 0, 0.7]) {
          fieldG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(xx, -0.5, zz), new THREE.Vector3(xx, 0.45, zz)]), lm));
          const cone = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.12, 10), fm);
          cone.position.set(xx, 0.5, zz);
          fieldG.add(cone);
        }
    }
    scene.add(fieldG);
    // RICH
    const richPts = [...boxEdges(-RICH.hx, RICH.hx, -RICH.hy, RICH.hy, RICH.z0, RICH.z1)];
    const richMat = mat(0.04);
    const rich = segLines(THREE, richPts, colStruct, 0.4);
    det.add(rich);
    const mirrorMat = mat(0.16);
    const richPlanes = new THREE.Group();
    det.add(richPlanes);
    for (const sy of [1, -1]) {
      const mr = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.5), mirrorMat);
      mr.position.set(0, sy * 0.85, RICH.zm);
      mr.rotation.x = sy * 0.18;
      richPlanes.add(mr);
      const pd = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.6), mat(0.2, c.accent2));
      pd.position.set(0, sy * 1.75, 2.0);
      pd.rotation.x = Math.PI / 2 - sy * 0.35;
      richPlanes.add(pd);
    }
    void richMat;
    // TRD, TOF, PSD
    const trdMat = mat(0.05);
    TRD_Z.forEach((z) => plate(TRD_H.x, TRD_H.y, z, trdMat));
    const trdEdges = segLines(THREE, TRD_Z.flatMap((z) => rect(TRD_H.x, TRD_H.y, z)), colStruct, 0.4);
    det.add(trdEdges);
    const tofMat = mat(0.05);
    plate(TOF.hx, TOF.hy, TOF.z, tofMat);
    const tofGrid: number[] = rect(TOF.hx, TOF.hy, TOF.z);
    for (let x = -TOF.hx + 0.8; x < TOF.hx; x += 0.8) tofGrid.push(x, -TOF.hy, TOF.z, x, TOF.hy, TOF.z);
    const tofEdges = segLines(THREE, tofGrid, colStruct, 0.35);
    det.add(tofEdges);
    const psdPts = [...boxEdges(-PSD.hx, PSD.hx, -PSD.hy, PSD.hy, PSD.z, PSD.z + PSD.d)];
    for (let x = -PSD.hx + 0.2; x < PSD.hx; x += 0.2) psdPts.push(x, -PSD.hy, PSD.z, x, PSD.hy, PSD.z);
    for (let y = -PSD.hy + 0.2; y < PSD.hy; y += 0.2) psdPts.push(-PSD.hx, y, PSD.z, PSD.hx, y, PSD.z);
    det.add(segLines(THREE, psdPts, colStruct, 0.45));
    // acceptance cone guides (2.5° and 25°) to z = 1.6 m
    const coneG = new THREE.Group();
    {
      const pts: number[] = [];
      const zc = 1.6;
      for (const t of [TH_MIN, TH_MAX]) {
        const r = zc * Math.tan(t);
        for (let i = 0; i < 64; i++) {
          const a0 = (i / 64) * Math.PI * 2;
          const a1 = ((i + 1) / 64) * Math.PI * 2;
          pts.push(r * Math.cos(a0), r * Math.sin(a0), zc, r * Math.cos(a1), r * Math.sin(a1), zc);
        }
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          pts.push(0, 0, 0, r * Math.cos(a), r * Math.sin(a), zc);
        }
      }
      coneG.add(segLines(THREE, pts, c.fg, 0.45));
    }
    scene.add(coneG);

    // ---------------- events ----------------
    const evG = new THREE.Group();
    scene.add(evG);
    let tracks: Trk[] = [];
    let colTimes: number[] = [];
    let colN: number[] = [];
    let lines: ReturnType<typeof trackLines> | null = null;
    let recoLines: ReturnType<typeof trackLines> | null = null;
    let hits: Hit[] = [];
    const sq = new THREE.PlaneGeometry(1, 1);
    let hitMesh: THREE.InstancedMesh | null = null;
    let pick: { soft: number; stiff: number; neg: number; e1: number; e2: number } = { soft: -1, stiff: -1, neg: -1, e1: -1, e2: -1 };
    const fats: ReturnType<typeof fatTrack>[] = [];
    const richG = new THREE.Group();
    scene.add(richG);
    let richRays: THREE.LineSegments | null = null;
    let ringPts: THREE.Points | null = null;
    const colColor = (k: number) => new THREE.Color(vir(clamp(colTimes[k] / WIN)));

    const gen = () => {
      const rnd = mulberry32(500 + seed * 977 + Math.round(Math.log10(rate)) * 31);
      // collision times in the window: the central one at T_MAIN, others Poisson at the chosen rate
      // a typical window: redraw until the count is within one sigma of the Poisson mean
      const lam = (rate * (WIN - 30)) / 1e9;
      for (let tries = 0; tries < 40; tries++) {
        colTimes = [T_MAIN];
        let t = 0;
        for (;;) {
          t += -Math.log(1 - rnd()) * (1e9 / rate);
          if (t > WIN - 30) break;
          colTimes.push(t);
        }
        if (Math.abs(colTimes.length - 1 - lam) <= Math.sqrt(lam) + 0.5) break;
      }
      const nMain = Math.round(160 * ctx.quality);
      colN = colTimes.map((_, k) => (k === 0 ? nMain : Math.max(8, Math.round(nMain * (0.15 + 0.85 * rnd() ** 2)))));
      tracks = [];
      colTimes.forEach((t0, k) => {
        const kin = makeKin(rnd, colN[k]);
        if (k === 0) {
          // the e+e- pair (rare probe) in the central collision
          const ang = rnd() * Math.PI;
          const mk = (pp: number, th: number, ph: number, q: 1 | -1): Kin => ({ m: MASS.e, q, p: [pp * Math.sin(th) * Math.cos(ph), pp * Math.sin(th) * Math.sin(ph), pp * Math.cos(th)], beta: 1, e: true });
          kin.push(mk(1.3, 0.2, ang, 1), mk(1.0, 0.17, ang + Math.PI * 0.85, -1));
        }
        kin.forEach((kk) => tracks.push(trajectory(kk, t0, k, tracks.length, rnd, colBg)));
      });
      hits = tracks.flatMap((tr) => tr.hits);
      // highlighted tracks of the central collision
      const main = tracks.map((tr, i) => ({ tr, i })).filter((o) => o.tr.col === 0 && !o.tr.kin.e && o.tr.hits.some((h) => h.det === 3));
      const pmag = (o: { tr: Trk }) => Math.hypot(...o.tr.kin.p);
      const pos = main.filter((o) => o.tr.kin.q > 0 && o.tr.kin.p[1] ** 2 < 0.01 * pmag(o) ** 2 + 0.02);
      const soft = pos.filter((o) => pmag(o) > 0.5 && pmag(o) < 1.0).sort((a, b) => pmag(a) - pmag(b))[0];
      const stiff = pos.filter((o) => pmag(o) > 1.8 && pmag(o) < 4.5).sort((a, b) => Math.abs(pmag(a) - 2.6) - Math.abs(pmag(b) - 2.6))[0];
      const neg = main.filter((o) => o.tr.kin.q < 0 && pmag(o) > 0.6 && pmag(o) < 1.4)[0];
      const es = tracks.map((tr, i) => (tr.kin.e ? i : -1)).filter((i) => i >= 0);
      pick = { soft: soft?.i ?? -1, stiff: stiff?.i ?? -1, neg: neg?.i ?? -1, e1: es[0] ?? -1, e2: es[1] ?? -1 };
      // rebuild GPU objects
      if (lines) {
        evG.remove(lines.obj);
        lines.obj.geometry.dispose();
        (lines.obj.material as THREE.Material).dispose();
      }
      lines = trackLines(THREE, tracks.map((tr) => tr.path), 0.5);
      evG.add(lines.obj);
      if (hitMesh) {
        evG.remove(hitMesh);
        hitMesh.dispose();
        (hitMesh.material as THREE.Material).dispose();
      }
      // reconstructed tracks: silicon hits joined, extended straight back to the target plane; revealed per collision
      if (recoLines) {
        evG.remove(recoLines.obj);
        recoLines.obj.geometry.dispose();
        (recoLines.obj.material as THREE.Material).dispose();
      }
      const reco: TrackPath[] = [];
      for (const tr of tracks) {
        const si = tr.hits.filter((h) => h.det <= 1).sort((a, b) => a.p[2] - b.p[2]);
        if (si.length < 3) continue;
        const [a, b] = si;
        const k = (b.p[2] - a.p[2]) || 1;
        const t0: P3 = [a.p[0] - ((b.p[0] - a.p[0]) / k) * a.p[2], a.p[1] - ((b.p[1] - a.p[1]) / k) * a.p[2], 0];
        const pts: P3[] = [t0, ...si.map((h) => h.p)];
        reco.push({ pts, ts: pts.map(() => tr.col), col: colColor(tr.col), cut: 0 });
      }
      recoLines = trackLines(THREE, reco, 0.9);
      evG.add(recoLines.obj);
      hitMesh = new THREE.InstancedMesh(sq, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), Math.max(1, hits.length));
      hitMesh.frustumCulled = false;
      evG.add(hitMesh);
      fats.forEach((f) => {
        scene.remove(f.obj);
        f.dispose();
      });
      fats.length = 0;
      const hl: [number, THREE.Color, number][] = [
        [pick.stiff, c.accent, 2],
        [pick.soft, c.fg, 2],
        [pick.neg, c.fg, 1.6],
        [pick.e1, c.accent2, 2],
        [pick.e2, c.accent2, 2],
      ];
      hl.forEach(([i, col, w]) => {
        if (i < 0) return;
        const f = fatTrack(THREE, tracks[i].path, col, w);
        scene.add(f.obj);
        fats.push(f);
      });
      buildRich();
      textFor(state);
    };

    // Cherenkov photons of the two electrons: emission on the track -> mirror -> ring on the photodetector plane
    const buildRich = () => {
      for (const o of [richRays, ringPts]) if (o) {
        richG.remove(o);
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
      const ray: number[] = [];
      const ring: number[] = [];
      const thc = Math.acos(1 / 1.00045);
      const fR = 1.5;
      for (const i of [pick.e1, pick.e2]) {
        if (i < 0) continue;
        const tr = tracks[i];
        if (!tr.richIn || !tr.mirror) continue;
        const d = new THREE.Vector3(...tr.dir);
        const u = new THREE.Vector3(0, 1, 0).cross(d).normalize();
        const w = d.clone().cross(u).normalize();
        const sy = tr.mirror[1] >= 0 ? 1 : -1;
        const centre = new THREE.Vector3(tr.mirror[0] * 0.55, sy * 1.75, 2.0);
        const n = 28;
        for (let k = 0; k < n; k++) {
          const ph = (k / n) * Math.PI * 2;
          const s = 0.15 + 0.7 * ((k * 7) % n) / n; // emission point along the radiator
          const e = new THREE.Vector3(...tr.richIn).lerp(new THREE.Vector3(...tr.mirror), s);
          const dir = d.clone().multiplyScalar(Math.cos(thc)).add(u.clone().multiplyScalar(Math.sin(thc) * Math.cos(ph))).add(w.clone().multiplyScalar(Math.sin(thc) * Math.sin(ph)));
          const tm = (RICH.zm - e.z) / dir.z;
          const m = e.clone().addScaledVector(dir, tm);
          const r = centre.clone().addScaledVector(u, fR * thc * Math.cos(ph)).add(new THREE.Vector3(0, -Math.sin(0.35) * sy, Math.cos(0.35)).multiplyScalar(fR * thc * Math.sin(ph)));
          ray.push(e.x, e.y, e.z, m.x, m.y, m.z, m.x, m.y, m.z, r.x, r.y, r.z);
          ring.push(r.x, r.y, r.z);
        }
      }
      richRays = segLines(THREE, ray, c.accent2, dark ? 0.35 : 0.45);
      richG.add(richRays);
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3));
      ringPts = new THREE.Points(pg, new THREE.PointsMaterial({ color: c.accent2, size: 3.5, sizeAttenuation: false, transparent: true }));
      richG.add(ringPts);
    };

    // ---------------- HUD ----------------
    const hud = st.hud;
    const an = (k: string, p: P3, o: Parameters<typeof hud.anchor>[2] = {}) => hud.anchor(k, p, o);
    const aTarget = an(L('target'), [0, -0.05, 0], { dx: -8, dy: 12, align: 'right' });
    const aSi = an(L('siInMagnet'), [0, 1.8, 0.5], { dx: 0, dy: -10, align: 'center' });
    const aRich = an(L('rich'), [0, -RICH.hy, (RICH.z0 + RICH.z1) / 2], { dy: 12, align: 'center' });
    const aTrd = an(L('trd'), [0, TRD_H.y, TRD_Z[3]], { dy: -10, align: 'center' });
    const aTof = an(L('tofwall'), [0, TOF.hy, TOF.z], { dy: -10, align: 'center' });
    const aPsd = an(L('psd'), [0, PSD.hy, PSD.z + PSD.d / 2], { dy: -10, align: 'center' });
    const aCone = an(L('cone'), [0, 1.6 * Math.tan(TH_MAX), 1.6], { dx: 6, dy: -10 });
    const aMvd = an(L('mvd'), [-stHx(3), stHy(3), MVD_Z[3]], { dx: -8, dy: -8, align: 'right' });
    const aSts = an(L('sts'), [0, stHy(11), STS_Z[7]], { dy: -10, align: 'center' });
    const aB = an(`B ≈ ${f0(B)} T`, [0.7, 0.55, 0.85], { mono: true, dx: 8 });
    const aP = [0, 1, 2].map(() => an('', [0, 0, 0], { mono: true, dx: 8, dy: 0 }));
    const aRing = an(L('ring'), [0, 1.9, 2.0], { color: th.accent2, dx: -14, dy: -12, align: 'right' });
    const aPair = an(L('pair'), [0, 0, 1], { color: th.accent2, dx: 10, dy: -10 });
    const aVtx = an(L('vertex'), [0, 0, 0], { dx: -10, dy: -14, align: 'right' });
    const allAnch = [aTarget, aSi, aRich, aTrd, aTof, aPsd, aCone, aMvd, aSts, aB, ...aP, aRing, aPair, aVtx];
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55;white-space:normal');
    const hClock = hud.fixed('right:14px;top:10px;text-align:right', true);
    const hNote = hud.fixed('left:14px;bottom:52px;opacity:.85;white-space:normal');
    const hSb = hud.fixed('right:14px;bottom:30px;text-align:center;font-size:11px');
    const setSb = scaleBar(hSb, th.fg);
    const hBar = hud.fixed('right:14px;top:60px;width:132px');

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const bNew = ui.button(L('ctl.newEvent'), () => {
      seed++;
      gen();
      ts = ctx.reducedMotion ? 1e3 : 0;
    });
    const rates: { value: string; label: string }[] = [
      { value: '1e5', label: '0.1 MHz' },
      { value: '1e6', label: '1 MHz' },
      { value: '1e7', label: '10 MHz' },
    ].map((o) => ({ ...o, label: o.label.replace('0.1', f1(0.1)) }));
    const cRate = ui.choice(L('ctl.rate'), rates, '1e7', (v) => {
      rate = Number(v);
      gen();
      ts = ctx.reducedMotion ? 1e3 : 0;
    });
    const ctlRoot = () => ctx.container.querySelector(':scope > [class^="figctl-"]') as HTMLElement | null;

    // ---------------- overlay: the free-streaming time strip ----------------
    const ov = overlay(ctx);
    const ROWS: [Det, string][] = [
      [0, 'MVD'],
      [1, 'STS'],
      [2, 'TRD'],
      [3, 'TOF'],
    ];
    const jit = (h: Hit) => ((Math.sin(h.trk * 12.9898 + h.st * 78.233) * 43758.5453) % 1 + 1) % 1;
    const drawStrip = () => {
      const g = ov.begin(st.size.w, st.size.h);
      if (state !== 'free-streaming') return;
      const a = clamp(shift * 1.4 - 0.2);
      if (a <= 0.01) return;
      const w = st.size.w;
      const h = st.size.h;
      const nar = narrow();
      const top = nar ? h * 0.42 : h * 0.52;
      g.save();
      g.globalAlpha = 0.9 * a;
      g.fillStyle = th.bg;
      g.fillRect(0, top, w, h - top);
      g.restore();
      g.save();
      g.globalAlpha = a;
      const r = { x: nar ? 44 : 64, y: top + 34, w: w - (nar ? 60 : 92), h: Math.min(nar ? 150 : 200, h - top - 92) };
      const pl = plot(g, ctx, r, { min: 0, max: WIN, label: L('timeaxis'), ticks: [0, 100, 200, 300, 400, 500].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 4, ticks: ROWS.map(([d, n]) => ({ v: 3.5 - d, label: n })) });
      pl.axes();
      const cursor = ctx.reducedMotion ? WIN : clamp((ts - 0.6) / 3.6) * WIN;
      const sorted = ctx.reducedMotion || ts > 4.8;
      g.save();
      for (const ht of hits) {
        if (ht.t > cursor || ht.t < 0 || ht.t > WIN) continue;
        g.globalAlpha = (sorted ? 0.85 : 0.5) * a;
        g.fillStyle = sorted ? `#${colColor(ht.col).getHexString()}` : th.fg;
        g.fillRect(pl.X(ht.t) - 1, pl.Y(3.5 - ht.det + (jit(ht) - 0.5) * 0.8) - 1, 2, 2);
      }
      g.restore();
      if (cursor < WIN) {
        g.save();
        g.strokeStyle = th.fg;
        g.globalAlpha = 0.45 * a;
        g.beginPath();
        g.moveTo(pl.X(cursor), r.y);
        g.lineTo(pl.X(cursor), r.y + r.h);
        g.stroke();
        g.restore();
      }
      // collision markers once sorted
      if (sorted)
        colTimes.forEach((t0, k) => {
          const col = `#${colColor(k).getHexString()}`;
          drawRichLabel(g, String(k + 1), pl.X(t0 + 8), r.y - 8, { size: 11, align: 'center', color: col, baseline: 'middle' });
        });
      drawRichLabel(g, L(sorted ? 'sorted' : 'stream'), r.x, top + 12, { size: 12, color: th.fg, baseline: 'middle' });
      g.restore();
    };

    // ---------------- text ----------------
    const rateTxt = () => (rate >= 1e7 ? '10 MHz' : rate >= 1e6 ? '1 MHz' : `${f1(0.1)} MHz`);
    const textFor = (s: St) => {
      let top = '';
      let note = '';
      const mono = (t: string) => `<span style="font:11px var(--font-mono,monospace)">${t}</span>`;
      const nMain = tracks.filter((t) => t.col === 0).length;
      if (s === 'cone') {
        top = `${L('event')}<br>${mono(`θ = 2.5°–25°,  ${f0(nMain)} ${L('tracksDrawn')}`)}`;
        note = L('coneNote');
      }
      if (s === 'silicon-stations') {
        top = `${L('mvdLine')}<br>${L('stsLine')}`;
        note = L('siNote');
      }
      if (s === 'bend') {
        top = mono(`B ≈ ${f0(B)} T (${L('vertical')}),  ∫B dl ≈ 1 T m<br>R = p / (0.3 B)`);
        note = L('bendhint');
      }
      if (s === 'time-stamp') {
        top = L('tsLine');
        note = L('tsNote');
      }
      if (s === 'reconstruct') {
        const lst = colTimes.map((t0, k) => `<span style="color:#${colColor(k).getHexString()}">■</span> ${f0(t0)} ns`).join('&nbsp; ');
        top = `${L('recoLine').replace('{n}', f0(colTimes.length)).replace('{r}', rateTxt())}<br>${mono(lst)}`;
        note = L('reco');
      }
      if (s === 'free-streaming') {
        top = `${L('rate')}: ${mono(rateTxt())},  ${L('spacing')} ${mono(`${f0(1e9 / rate)} ns`)}`;
        note = '';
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
        hNote.style.top = `${34 + (ch ? ch + 8 : 0) + (hTop.textContent ? hTop.offsetHeight + 6 : 0)}px`;
        hNote.style.bottom = '';
        hNote.style.maxWidth = 'calc(100% - 28px)';
      } else {
        hTop.style.top = '10px';
        hTop.style.maxWidth = '60%';
        hNote.style.top = '';
        hNote.style.bottom = `${ch ? ch + 22 : 14}px`;
        hNote.style.maxWidth = 'calc(100% - 200px)';
      }
    };
    const setBar = (show: boolean, t0: number, t1: number, label: string) => {
      hBar.style.display = show ? 'block' : 'none';
      if (!show) return;
      const grad = Array.from({ length: 10 }, (_, i) => vir(i / 9)).join(',');
      hBar.innerHTML = `<div style="font-size:12px;margin-bottom:3px;text-align:right">${label}</div><div style="height:8px;background:linear-gradient(90deg,${grad})"></div><div style="display:flex;justify-content:space-between;font:11px var(--font-mono,monospace);margin-top:2px"><span>${f0(t0)}</span><span>${f0(t1)} ns</span></div>`;

    };

    // ---------------- per frame ----------------
    const m4 = new THREE.Matrix4();
    const qz = new THREE.Quaternion();
    const tmpC = new THREE.Color();
    let lastBar = '';
    function update() {
      const s = state;
      const w = st.size.w;
      const h = st.size.h;
      const dpr = dprCap();
      const nar = narrow();
      const tl = ctx.reducedMotion ? 1e3 : ts;
      if (w > 1 && h > 1) st.camera.setViewOffset(w, h, 0, Math.round(h * (nar ? 0.2 : 0.24) * shift), w, h);
      // structure emphasis
      const siOn = s === 'silicon-stations' || s === 'reconstruct' || s === 'bend';
      (siEdges.material as THREE.LineBasicMaterial).opacity = siOn ? 0.6 : 0.35;
      siMat.opacity = siOn ? 0.1 : 0.05;
      (yoke.material as THREE.LineBasicMaterial).opacity = s === 'cone' || s === 'time-stamp' || s === 'free-streaming' ? 0.45 : 0.18;
      coilMat.opacity = s === 'bend' ? 0.05 : 0.08;
      fieldG.visible = s === 'bend';
      coneG.visible = s === 'cone';
      (tofEdges.material as THREE.LineBasicMaterial).color.copy(s === 'time-stamp' ? c.accent2 : colStruct);
      (rich.material as THREE.LineBasicMaterial).color.copy(s === 'time-stamp' ? c.accent2 : colStruct);

      // which collisions, which clock
      const single = s === 'cone' || s === 'silicon-stations' || s === 'bend' || s === 'time-stamp';
      const clock = s === 'cone' || s === 'time-stamp' ? T_MAIN + tl * (s === 'cone' ? 9 : 8) : s === 'bend' ? T_MAIN + tl * 10 : s === 'free-streaming' ? (ctx.reducedMotion ? 1e9 : clamp((ts - 0.6) / 3.6) * WIN + 30) : 1e9;
      const lineOp = s === 'cone' ? 0.6 : s === 'bend' ? 0.25 : s === 'silicon-stations' ? 0.4 : s === 'time-stamp' ? 0.4 : s === 'reconstruct' ? 0 : 0.15;
      lines?.set(clock, single ? -0.5 : -1e9, lineOp);
      // highlighted tracks
      const hlOp = (i: number) => {
        if (i < 0) return 0;
        if (s === 'bend') return i === pick.e1 || i === pick.e2 ? 0 : 1;
        if (s === 'time-stamp') return i === pick.e1 || i === pick.e2 ? 1 : 0;
        if (s === 'reconstruct') return (i === pick.e1 || i === pick.e2) && tl > 3.2 ? 1 : 0;
        return 0;
      };
      const ids = [pick.stiff, pick.soft, pick.neg, pick.e1, pick.e2].filter((i) => i >= 0);
      fats.forEach((f, k) => f.set(s === 'reconstruct' ? 1e9 : clock, hlOp(ids[k]), w, h, dpr));
      richG.visible = s === 'time-stamp' && clock > T_MAIN + 7;

      // hits
      if (hitMesh) {
        let n = 0;
        const tsMode = s === 'time-stamp';
        for (const ht of hits) {
          if (single && ht.col !== 0) continue;
          let on = false;
          if (s === 'silicon-stations') on = ht.det <= 1 && (ctx.reducedMotion || tl > 0.5 + 0.22 * ht.st);
          else if (s === 'cone') on = false;
          else if (s === 'bend') on = ht.det <= 1 && ht.t <= clock;
          else if (tsMode) on = ht.t <= clock;
          else if (s === 'reconstruct') on = ht.det <= 1;
          else if (s === 'free-streaming') on = ht.t <= clock;
          if (!on) continue;
          const big = ht.det === 3 ? 0.09 : ht.det === 2 ? 0.05 : ht.det === 0 ? 0.004 : 0.011;
          m4.compose(new THREE.Vector3(...ht.p), qz, new THREE.Vector3(big, big, 1));
          hitMesh.setMatrixAt(n, m4);
          let col: THREE.Color;
          if (tsMode) col = tmpC.set(vir(clamp((ht.t - T_MAIN) / 30)));
          else if (s === 'reconstruct') col = tl < 1.2 ? tmpC.copy(c.fg) : tmpC.set(vir(clamp(ht.t / WIN)));
          else if (s === 'free-streaming') col = tmpC.set(vir(clamp(ht.t / WIN)));
          else col = ht.trk === pick.stiff ? c.accent : tmpC.copy(c.fg);
          hitMesh.setColorAt(n, col);
          n++;
        }
        hitMesh.count = n;
        hitMesh.instanceMatrix.needsUpdate = true;
        if (hitMesh.instanceColor) hitMesh.instanceColor.needsUpdate = true;
      }
      // reconstructed tracks coloured by their collision
      recoLines?.set(s === 'reconstruct' ? (ctx.reducedMotion ? 1e9 : (tl - 2.4) / 0.3) : -1, -1e9, 0.9);
      if (recoLines) recoLines.obj.visible = s === 'reconstruct';
      richPlanes.visible = s === 'cone' || s === 'time-stamp' || s === 'free-streaming';

      // HUD clock + colour bars
      hClock.textContent = s === 'cone' || s === 'bend' || s === 'time-stamp' ? `t = ${f1(Math.min(clock - T_MAIN, 40), 1)} ns` : s === 'free-streaming' ? `t = ${f0(Math.min(clock, WIN))} ns` : '';
      const barKey = s === 'time-stamp' ? 'ts' : s === 'reconstruct' || s === 'free-streaming' ? 'reco' : '';
      if (barKey !== lastBar) {
        if (barKey === 'ts') setBar(true, 0, 30, L('flight'));
        else if (barKey === 'reco') setBar(true, 0, WIN, L('stamp'));
        else setBar(false, 0, 0, '');
        lastBar = barKey;
      }
      if (barKey === 'reco' && s === 'free-streaming') hBar.style.display = 'none';
      if (barKey === 'reco' && s === 'reconstruct') hBar.style.display = tl > 1.2 ? 'block' : 'none';

      // labels
      const show = (a: (typeof allAnch)[number], on: boolean) => (a.alpha = on ? 0.95 : 0);
      // phones: the figure is small and track bundles run behind the labels (Cherenkov ring, pixel stations); an opaque
      // plate in the stage colour keeps them readable (desktop keeps the plain halo)
      const plate = nar ? `color-mix(in srgb, ${th.bg} 88%, transparent)` : '';
      for (const a of allAnch) {
        a.el.style.background = plate;
        a.el.style.padding = nar ? '0 3px' : '';
      }
      show(aTarget, s === 'cone' && !nar);
      show(aSi, s === 'cone');
      show(aRich, s === 'cone' || s === 'time-stamp');
      show(aTrd, (s === 'cone' || s === 'time-stamp') && !nar);
      show(aTof, s === 'cone' || s === 'time-stamp');
      show(aPsd, s === 'cone');
      show(aCone, s === 'cone' && tl > 1.5);
      show(aMvd, s === 'silicon-stations' && tl > 0.8);
      show(aSts, s === 'silicon-stations' && tl > 1.6);
      show(aB, s === 'bend');
      const pTag: [number, number][] = [
        [pick.stiff, 0],
        [pick.soft, 1],
        [pick.neg, 2],
      ];
      pTag.forEach(([i, k]) => {
        const a = aP[k];
        if (i < 0) return show(a, false);
        const tr = tracks[i];
        const at = tr.path.pts.findIndex((q) => q[2] > 2.0);
        a.pos = tr.path.pts[at > 0 ? at : tr.path.pts.length - 1];
        a.el.textContent = `${tr.kin.q > 0 ? '+' : '−'}  p = ${f1(Math.hypot(...tr.kin.p), 1)} GeV/c`;
        a.el.style.color = k === 0 ? th.accent : th.fg;
        a.dy = -14;
        a.dx = 12;
        show(a, s === 'bend' && tl > 2.2 && (k < 2 || !nar));
      });
      if (pick.e1 >= 0 && tracks[pick.e1].mirror) {
        const m = tracks[pick.e1].mirror!;
        aRing.pos = [m[0] * 0.55, (m[1] >= 0 ? 1 : -1) * 1.75, 2.0];
      }
      show(aRing, s === 'time-stamp' && richG.visible && !nar);
      if (pick.e1 >= 0) aPair.pos = tracks[pick.e1].path.pts[Math.min(tracks[pick.e1].path.pts.length - 1, 50)];
      show(aPair, s === 'reconstruct' && tl > 3.2);
      show(aVtx, s === 'reconstruct' && tl > 2.4 && !nar);
      setSb(pxPerMetre(st.camera.fov, st.orbit.pose.radius, h), fmtLen, s === 'silicon-stations' || s === 'bend' || s === 'reconstruct');
      drawStrip();
    }

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      shiftT = s === 'free-streaming' ? 1 : 0;
      if (immediate || ctx.reducedMotion) shift = shiftT;
      ui.only(s === 'reconstruct' || s === 'free-streaming' ? [bNew, cRate] : [bNew]);
      cRate.set(String(Math.round(Math.log10(rate))) === '7' ? '1e7' : rate >= 1e6 ? '1e6' : '1e5');
      st.orbit.goTo(POSES[s], immediate);
      textFor(s);
      update();
      st.render();
      st.wake();
    };
    gen();
    apply('cone', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        textFor(state);
        lastBar = '-';
        update();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ov.dispose();
        fats.forEach((f) => f.dispose());
        sq.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
