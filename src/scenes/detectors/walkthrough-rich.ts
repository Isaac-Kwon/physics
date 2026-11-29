/**
 * det.walkthrough-rich — P9 walkthrough of LHCb's RICH1 as a rotatable 3D figure (wave 7). Units: metres, LHCb axes (z along
 * the beam, y up, x horizontal). Modelled: RICH1 as built for Runs 1 and 2 (2010-2018), upstream of the dipole magnet, with
 * two radiators: 5 cm of silica aerogel (n = 1.03) at the entrance and about 85 cm of C4F10 gas (n = 1.0014); tilted spherical
 * mirrors (radius of curvature 2.71 m, focal length 1.355 m) and flat mirrors fold the image out of the acceptance onto two
 * planes of hybrid photon detectors (HPDs) above and below the beam, 98 per plane (14 x 7, hexagonal packing, 83 mm outer,
 * 75 mm active diameter, 32 x 32 pixels of 2.5 mm at the photocathode). Sources: src/data/detectors.ts (RICH1_*). For Run 3
 * the aerogel was removed and the HPDs replaced by multi-anode PMTs. Mirror and plane POSITIONS are schematic (chosen so the
 * optics close: spherical mirror tilted by 15 degrees, flat mirror half way to the focus); radii, indices and counts are real.
 * Physics: cos(theta_c) = 1/(n beta), beta = p / sqrt(p^2 + m^2), m = 139.6 / 493.7 / 938.3 MeV (pi / K / p). Photons are
 * generated on the cone around the track (gas: from z = 1.04 m to the mirror; aerogel: inside the slab), smeared per photon by
 * 1.6 mrad (gas) and 5.6 mrad (aerogel, measured single-photon resolutions), and ray-traced exactly in 3D: sphere, plane,
 * plane. The drawn rays are a sample (about 230 x sin^2(theta)/sin^2(theta_max) for the gas, 120 x ... for the aerogel);
 * each ray that lands on the active area of an HPD is detected with a fixed probability chosen so that a saturated track gives
 * about 20 (gas) and 5 (aerogel) photoelectrons, as measured in Run 1. Hits light the pixel they fall in.
 * The ring radius is measured from the hits (mean distance from the image of the track direction); theta_c = r / k with k from
 * the same ray trace (about f). Expected rings for pi, K, p are traced the same way.
 * Light travel in the replay is slowed so it can be followed (ratio about 10^9).
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp } from '../shared/canvas2d';
import { createStage3D, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { DET } from '../../data/detectors';
import { createInset, lut, poseFrom, ease } from './_d7a-common';

const STATES = ['goal', 'cone', 'ring', 'radius', 'focus'] as const;
type St = (typeof STATES)[number];
type Sp = 'pi' | 'K' | 'p';

const N_GAS = DET.RICH1_N_GAS.value as number;
const N_AERO = DET.RICH1_N_AEROGEL.value as number;
const RS = DET.RICH1_MIRROR_R_M.value as number;
const MASS: Record<Sp, number> = { pi: 0.13957, K: 0.49368, p: 0.93827 };
const SIG_GAS = 0.0016;
const SIG_AERO = 0.0056;
const PE_GAS = DET.RICH1_PE_GAS.value as number;
const PE_AERO = 5;
const theta = (p: number, m: number, n: number) => {
  const b = p / Math.hypot(p, m);
  const c = 1 / (n * b);
  return c < 1 ? Math.acos(c) : 0;
};
const thr = (m: number, n: number) => m / Math.sqrt(n * n - 1);
const TH_MAX_G = Math.acos(1 / N_GAS);
const TH_MAX_A = Math.acos(1 / N_AERO);

// ---------------- optics (top half; the bottom half is its mirror image in y) ----------------
const Z_AERO: [number, number] = [0.99, 1.04];
const Z_VESSEL: [number, number] = [0.99, 2.17];
const TILT = (15 * Math.PI) / 180;
const PM: V3 = [0, 0.25, 1.9]; // reference point on the top spherical mirror
const CS: V3 = [0, PM[1] + RS * Math.sin(TILT), PM[2] - RS * Math.cos(TILT)]; // its centre of curvature
const MIR = { x: 0.65, y0: 0.0, y1: 0.58 };
const NF: V3 = (() => {
  const v: V3 = [0, 0.35, 0.937];
  const n = Math.hypot(...v);
  return [0, v[1] / n, v[2] / n];
})();
const QF: V3 = [0, 0.635, 1.207]; // a point on the top flat mirror
const TF: V3 = [0, NF[2], -NF[1]]; // in-plane direction of the flat mirror (y-z)
const FLAT = { x: 0.72, u: 0.24 };
// detector plane: through the folded focus of rays parallel to z, facing the flat mirror
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nrm = (a: V3): V3 => {
  const n = Math.hypot(...a);
  return [a[0] / n, a[1] / n, a[2] / n];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const reflectP = (p: V3, q: V3, n: V3): V3 => add(p, n, -2 * dot(sub(p, q), n));
const F_Z: V3 = add(CS, [0, 0, 1], RS / 2);
const PD: V3 = reflectP(F_Z, QF, NF);
const ND: V3 = nrm(sub(QF, PD)); // plane normal, pointing back to the flat mirror
const UX: V3 = [1, 0, 0];
const UU: V3 = nrm(cross(ND, UX)); // second in-plane axis
const HPD_P = 0.089;
const HPD_R = 0.0415;
const HPD_A = 0.0375;
const PIX = 0.0025;
const flipY = (v: V3): V3 => [v[0], -v[1], v[2]];

/** HPD centres in plane coordinates (x, u): 14 columns x 7, odd columns shifted by half a pitch. */
const HPDS: [number, number][] = [];
for (let c = 0; c < 14; c++) for (let r = 0; r < 7; r++) HPDS.push([(c - 6.5) * HPD_P, (r - 3 + (c % 2 ? 0.5 : 0) - 0.25) * HPD_P]);

interface Ray {
  pts: V3[]; // emission, spherical mirror, flat mirror, detector plane
  cum: number[]; // cumulative length at each point
  te: number; // emission time (s, replay clock)
  w: number; // 0..1 emission position along the radiator
  aero: boolean;
  hit: { x: number; u: number; top: boolean; det: boolean } | null;
}

/** Trace one photon. Returns null if it misses a mirror. */
function trace(e: V3, v: V3) {
  let top = true;
  let c = CS;
  const sph = (cc: V3) => {
    const o = sub(e, cc);
    const b = dot(o, v);
    const q = dot(o, o) - RS * RS;
    const disc = b * b - q;
    if (disc < 0) return null;
    return add(e, v, -b + Math.sqrt(disc));
  };
  let q = sph(c);
  if (!q) return null;
  if (q[1] < 0) {
    top = false;
    c = flipY(CS);
    q = sph(c);
    if (!q) return null;
  }
  if (Math.abs(q[0]) > MIR.x || Math.abs(q[1]) > MIR.y1) return null;
  const n = nrm(sub(c, q));
  const r1 = add(v, n, -2 * dot(v, n));
  const nf = top ? NF : flipY(NF);
  const qf = top ? QF : flipY(QF);
  const t1 = dot(sub(qf, q), nf) / dot(r1, nf);
  if (!(t1 > 0)) return null;
  const h1 = add(q, r1, t1);
  const tf = top ? TF : flipY(TF);
  if (Math.abs(h1[0]) > FLAT.x || Math.abs(dot(sub(h1, qf), tf)) > FLAT.u) return null;
  const r2 = add(r1, nf, -2 * dot(r1, nf));
  const pd = top ? PD : flipY(PD);
  const nd = top ? ND : flipY(ND);
  const t2 = dot(sub(pd, h1), nd) / dot(r2, nd);
  if (!(t2 > 0)) return null;
  const h2 = add(h1, r2, t2);
  const uu = top ? UU : flipY(UU);
  return { q, h1, h2, top, x: dot(sub(h2, pd), UX), u: dot(sub(h2, pd), uu) };
}
const onHpd = (x: number, u: number) => {
  let best = 1e9;
  let id = -1;
  HPDS.forEach(([hx, hu], i) => {
    const d = Math.hypot(x - hx, u - hu);
    if (d < best) {
      best = d;
      id = i;
    }
  });
  return best < HPD_A ? id : -1;
};
/** Photon direction on the cone of half-angle th around d, azimuth ph. */
const coneDir = (d: V3, th: number, ph: number): V3 => {
  const a = Math.abs(d[0]) < 0.9 ? cross(d, [1, 0, 0]) : cross(d, [0, 1, 0]);
  const u = nrm(a);
  const w = cross(d, u);
  return nrm(add(add([d[0] * Math.cos(th), d[1] * Math.cos(th), d[2] * Math.cos(th)], u, Math.sin(th) * Math.cos(ph)), w, Math.sin(th) * Math.sin(ph)));
};

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const fP = (v: number) => ctx.formatNumber(v, { maximumSignificantDigits: 2 });
    const SPN: Record<Sp, string> = { pi: 'π', K: 'K', p: 'p' };

    // ---------------- event state ----------------
    let sp: Sp = 'K';
    let pMom = 20;
    let seed = 0;
    let dir: V3 = nrm([0.06, 0.12, 1]);
    const T_ORIG: V3 = [0, 0, 0];
    const ptAtZ = (z: number): V3 => add(T_ORIG, dir, z / dir[2]);

    // detection probabilities from a reference saturated track (ray trace with many photons)
    const calib = (aero: boolean) => {
      const r = mulberry32(7);
      const thc = aero ? TH_MAX_A : TH_MAX_G;
      let on = 0;
      const n = 3000;
      for (let i = 0; i < n; i++) {
        const z = aero ? Z_AERO[0] + r() * (Z_AERO[1] - Z_AERO[0]) : Z_AERO[1] + r() * 0.8;
        const t = trace(ptAtZ(z), coneDir(dir, thc, r() * 2 * Math.PI));
        if (t && onHpd(t.x, t.u) >= 0) on++;
      }
      return on / n;
    };
    const N_DRAW_G = 230;
    const N_DRAW_A = 120;
    const EFF_G = PE_GAS / (N_DRAW_G * Math.max(0.05, calib(false)));
    const EFF_A = PE_AERO / (N_DRAW_A * Math.max(0.05, calib(true)));

    let rays: Ray[] = [];
    const meas = { r: 0, th: 0, n: 0, nA: 0, k: 1, centre: [0, 0] as [number, number], id: '' as Sp | '', thG: 0, thA: 0 };
    const expRings: Record<Sp, [number, number][]> = { pi: [], K: [], p: [] };
    let zMirror = 1.9;
    const regen = () => {
      const r = mulberry32(300 + 31 * seed);
      if (seed > 0) dir = nrm([0.03 + 0.06 * r(), 0.08 + 0.08 * r(), 1]);
      else dir = nrm([0.06, 0.12, 1]);
      const m = MASS[sp];
      meas.thG = theta(pMom, m, N_GAS);
      meas.thA = theta(pMom, m, N_AERO);
      // where the track meets the mirror
      const tm = trace(ptAtZ(1.5), dir);
      zMirror = tm ? tm.q[2] : 1.9;
      rays = [];
      const mk = (aero: boolean, thc: number, nDraw: number, sig: number, eff: number) => {
        const z0 = aero ? Z_AERO[0] : Z_AERO[1];
        const z1 = aero ? Z_AERO[1] : zMirror - 0.01;
        for (let i = 0; i < nDraw; i++) {
          const w = r();
          const z = z0 + w * (z1 - z0);
          const e = ptAtZ(z);
          const v = coneDir(dir, Math.max(0, thc + sig * gaussian(r)), r() * 2 * Math.PI);
          const t = trace(e, v);
          const det = r() < eff;
          if (!t) continue;
          const pts: V3[] = [e, t.q, t.h1, t.h2];
          const cum = [0];
          for (let k = 1; k < 4; k++) cum.push(cum[k - 1] + Math.hypot(...sub(pts[k], pts[k - 1])));
          const hid = onHpd(t.x, t.u);
          rays.push({ pts, cum, te: (z - Z_AERO[0]) / dir[2], w, aero, hit: { x: t.x, u: t.u, top: t.top, det: det && hid >= 0 } });
        }
      };
      const s2 = (a: number, b: number) => (Math.sin(a) / Math.sin(b)) ** 2;
      if (meas.thG > 0) mk(false, meas.thG, Math.round(N_DRAW_G * s2(meas.thG, TH_MAX_G)), SIG_GAS, EFF_G);
      if (meas.thA > 0) mk(true, meas.thA, Math.round(N_DRAW_A * s2(meas.thA, TH_MAX_A)), SIG_AERO, EFF_A);
      // ring centre = image of the track direction; radius -> angle calibration from a traced reference ring
      const cen: [number, number][] = [];
      for (const z of [1.1, 1.4, 1.7]) {
        const t = trace(ptAtZ(z), dir);
        if (t) cen.push([t.x, t.u]);
      }
      meas.centre = [cen.reduce((a, q) => a + q[0], 0) / cen.length, cen.reduce((a, q) => a + q[1], 0) / cen.length];
      const ringOf = (thc: number): [number, number][] => {
        const out: [number, number][] = [];
        for (let k = 0; k < 72; k++) {
          const t = trace(ptAtZ(1.45), coneDir(dir, thc, (k / 72) * 2 * Math.PI));
          if (t && t.top) out.push([t.x, t.u]);
        }
        return out;
      };
      const ref = ringOf(0.04);
      const rad = (pts: [number, number][]) => pts.reduce((a, q) => a + Math.hypot(q[0] - meas.centre[0], q[1] - meas.centre[1]), 0) / Math.max(1, pts.length);
      meas.k = rad(ref) / 0.04;
      (['pi', 'K', 'p'] as Sp[]).forEach((s) => {
        const t = theta(pMom, MASS[s], N_GAS);
        expRings[s] = t > 0 ? ringOf(t) : [];
      });
      const gHits = rays.filter((q) => !q.aero && q.hit?.det && q.hit.top);
      meas.n = gHits.length;
      meas.nA = rays.filter((q) => q.aero && q.hit?.det).length;
      meas.r = gHits.length ? gHits.reduce((a, q) => a + Math.hypot(q.hit!.x - meas.centre[0], q.hit!.u - meas.centre[1]), 0) / gHits.length : 0;
      meas.th = meas.r / meas.k;
      // identification: the hypothesis with the nearest expected angle (no ring: below all thresholds above the lightest)
      let best: Sp | '' = '';
      let bd = 1e9;
      if (meas.n >= 3)
        (['pi', 'K', 'p'] as Sp[]).forEach((s) => {
          const t = theta(pMom, MASS[s], N_GAS);
          const d = Math.abs(t - meas.th);
          if (t > 0 && d < bd) {
            bd = d;
            best = s;
          }
        });
      meas.id = best;
      buildEvent();
    };

    // ---------------- stage ----------------
    const POSES: Record<St, ReturnType<typeof poseFrom>> = {
      goal: poseFrom([-0.95, 0.42, -0.55], 6.2, [0, 0.05, 1.7]),
      cone: poseFrom([-1, 0.3, -0.12], 0.62, [0.08, 0.16, 1.4]),
      ring: poseFrom([-1, 0.18, 0.06], 3.3, [0, 0.62, 1.5]),
      radius: poseFrom([0, 1, 0], 0.5, [0, 1.25, 1.43]),
      focus: poseFrom([-1, 0.55, -0.35], 2.5, [0, 0.75, 1.5]),
    };
    let state: St = 'goal';
    let ts = 0;
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: POSES.goal, autoRotate: 0.04, tick: (dt) => tickFn(dt) });
    st.camera.near = 0.01;
    st.camera.far = 60;
    st.camera.updateProjectionMatrix();
    const { scene, c } = st;
    const LUT = lut(THREE, dark);
    const lutAt = (t: number) => LUT[Math.round(clamp(t) * (LUT.length - 1))];
    const narrow = () => st.size.w < 600;
    const mat = (color: THREE.Color, op: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
    const lmat = (color: THREE.Color, op: number) => new THREE.LineBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false });
    const lines = (pts: number[], m: THREE.Material) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      const l = new THREE.LineSegments(g, m);
      l.frustumCulled = false;
      return l;
    };
    const boxEdges = (out: number[], x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
      const P = [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y1, z0],
        [x0, y1, z0],
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ];
      const E = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
      for (const i of E) out.push(...P[i]);
    };

    // context: beam pipe, VELO tank, trigger tracker, magnet (outlines)
    const ctxPts: number[] = [];
    boxEdges(ctxPts, -0.35, 0.35, -0.35, 0.35, -0.2, 0.8);
    boxEdges(ctxPts, -0.75, 0.75, -0.65, 0.65, 2.3, 2.7);
    const ctxG = new THREE.Group();
    scene.add(ctxG);
    const ctxMat = lmat(c.mix(0.5), 0.4);
    ctxG.add(lines(ctxPts, ctxMat));
    // magnet as a simple outlined box (aperture x +-2.3 m, y +-1.75 m to +-2.5 m, z 3.0 to 7.6 m)
    const magPts: number[] = [];
    boxEdges(magPts, -2.3, 2.3, -1.75, 1.75, 3.0, 7.6);
    boxEdges(magPts, -2.3, 2.3, -2.5, 2.5, 3.0, 7.6);
    ctxG.add(lines(magPts, ctxMat));
    const beam = lines([0, 0, -0.5, 0, 0, 8], lmat(c.mix(0.6), 0.5));
    scene.add(beam);

    // RICH1: vessel, aerogel, mirrors, HPD planes
    const richG = new THREE.Group();
    scene.add(richG);
    const vesPts: number[] = [];
    boxEdges(vesPts, -0.75, 0.75, -1.55, 1.55, Z_VESSEL[0], Z_VESSEL[1]);
    const vesMat = lmat(c.mix(0.55), 0.45);
    richG.add(lines(vesPts, vesMat));
    const gasMat = mat(c.accent, dark ? 0.035 : 0.04);
    const gasBox = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, zMirror - Z_AERO[1]), gasMat);
    gasBox.position.set(0, 0, (Z_AERO[1] + 1.88) / 2);
    richG.add(gasBox);
    const aeroMat = mat(c.accent2, dark ? 0.25 : 0.22);
    for (const sy of [1, -1]) {
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.26, Z_AERO[1] - Z_AERO[0]), aeroMat);
      a.position.set(0, sy * 0.17, (Z_AERO[0] + Z_AERO[1]) / 2);
      richG.add(a);
    }
    // spherical mirrors: a grid patch on the sphere (top and bottom)
    const mirMat = mat(c.mix(0.6), dark ? 0.16 : 0.18);
    const mirLineMat = lmat(c.fg, 0.55);
    const sphZ = (x: number, y: number, cc: V3) => cc[2] + Math.sqrt(RS * RS - x * x - (y - cc[1]) ** 2);
    for (const sy of [1, -1]) {
      const cc = sy > 0 ? CS : flipY(CS);
      const nx = 16;
      const ny = 8;
      const pos: number[] = [];
      const idx: number[] = [];
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
          const x = -MIR.x + (2 * MIR.x * i) / nx;
          const y = sy * (MIR.y0 + ((MIR.y1 - MIR.y0) * j) / ny);
          pos.push(x, y, sphZ(x, y, cc));
        }
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const a = j * (nx + 1) + i;
          idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setIndex(idx);
      richG.add(new THREE.Mesh(g, mirMat));
      const ol: number[] = [];
      const edge = (x0: number, y0: number, x1: number, y1: number) => {
        for (let k = 0; k < 12; k++) {
          const xa = x0 + ((x1 - x0) * k) / 12;
          const ya = y0 + ((y1 - y0) * k) / 12;
          const xb = x0 + ((x1 - x0) * (k + 1)) / 12;
          const yb = y0 + ((y1 - y0) * (k + 1)) / 12;
          ol.push(xa, ya, sphZ(xa, ya, cc), xb, yb, sphZ(xb, yb, cc));
        }
      };
      const ya = sy * MIR.y0;
      const yb = sy * MIR.y1;
      edge(-MIR.x, ya, MIR.x, ya);
      edge(-MIR.x, yb, MIR.x, yb);
      edge(-MIR.x, ya, -MIR.x, yb);
      edge(MIR.x, ya, MIR.x, yb);
      edge(0, ya, 0, yb);
      richG.add(lines(ol, mirLineMat));
      // flat mirror
      const qf = sy > 0 ? QF : flipY(QF);
      const tf = sy > 0 ? TF : flipY(TF);
      const corners = [
        add(add(qf, [1, 0, 0], -FLAT.x), tf, -FLAT.u),
        add(add(qf, [1, 0, 0], FLAT.x), tf, -FLAT.u),
        add(add(qf, [1, 0, 0], FLAT.x), tf, FLAT.u),
        add(add(qf, [1, 0, 0], -FLAT.x), tf, FLAT.u),
      ];
      const fg = new THREE.BufferGeometry();
      fg.setAttribute('position', new THREE.Float32BufferAttribute(corners.flat(), 3));
      fg.setIndex([0, 1, 2, 0, 2, 3]);
      richG.add(new THREE.Mesh(fg, mirMat));
      const fl: number[] = [];
      for (let k = 0; k < 4; k++) fl.push(...corners[k], ...corners[(k + 1) % 4]);
      richG.add(lines(fl, mirLineMat));
    }
    // HPDs: 2 x 98 discs (InstancedMesh)
    const hpdGeo = new THREE.RingGeometry(HPD_A, HPD_R, 24);
    const hpdMat = mat(c.mix(0.55), dark ? 0.5 : 0.55);
    const hpdMesh = new THREE.InstancedMesh(hpdGeo, hpdMat, HPDS.length * 2);
    hpdMesh.frustumCulled = false;
    const winGeo = new THREE.CircleGeometry(HPD_A, 24);
    const winMat = mat(c.mix(0.3), dark ? 0.18 : 0.12);
    const winMesh = new THREE.InstancedMesh(winGeo, winMat, HPDS.length * 2);
    winMesh.frustumCulled = false;
    const m4 = new THREE.Matrix4();
    const planeBasis = (top: boolean) => {
      const nd = top ? ND : flipY(ND);
      const uu = top ? UU : flipY(UU);
      return { nd, uu, pd: top ? PD : flipY(PD) };
    };
    const onPlane = (top: boolean, x: number, u: number, lift = 0): V3 => {
      const b = planeBasis(top);
      return add(add(add(b.pd, UX, x), b.uu, u), b.nd, lift);
    };
    const setPlaneM = (top: boolean, x: number, u: number, s: number, lift = 0) => {
      const b = planeBasis(top);
      m4.makeBasis(new THREE.Vector3(...UX).multiplyScalar(s), new THREE.Vector3(...b.uu).multiplyScalar(s), new THREE.Vector3(...b.nd).multiplyScalar(s));
      m4.setPosition(...onPlane(top, x, u, lift));
      return m4;
    };
    let kk = 0;
    for (const top of [true, false])
      for (const [x, u] of HPDS) {
        hpdMesh.setMatrixAt(kk, setPlaneM(top, x, u, 1));
        winMesh.setMatrixAt(kk++, setPlaneM(top, x, u, 1, -0.0005));
      }
    richG.add(hpdMesh, winMesh);
    const platePts: number[] = [];
    for (const top of [true, false]) {
      const cs = [onPlane(top, -0.66, -0.36), onPlane(top, 0.66, -0.36), onPlane(top, 0.66, 0.36), onPlane(top, -0.66, 0.36)];
      for (let k = 0; k < 4; k++) platePts.push(...cs[k], ...cs[(k + 1) % 4]);
    }
    richG.add(lines(platePts, lmat(c.accent, 0.7)));

    // ---------------- event objects ----------------
    const trkMat = lmat(c.accent, 1);
    const trk = lines([0, 0, 0, 0, 0, 1], trkMat);
    scene.add(trk);
    const trk2Mat = lmat(c.fg, 0.9);
    const trk2 = lines([0, 0, 0, 0, 0, 1], trk2Mat);
    scene.add(trk2);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.006, 12, 8), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true }));
    scene.add(head);
    const rayMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending });
    let rayGeo = new THREE.BufferGeometry();
    const rayLines = new THREE.LineSegments(rayGeo, rayMat);
    rayLines.frustumCulled = false;
    rayLines.renderOrder = 2;
    scene.add(rayLines);
    const pixGeo = new THREE.PlaneGeometry(PIX * 0.92, PIX * 0.92);
    const pixMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const MAXPIX = 160;
    const pixMesh = new THREE.InstancedMesh(pixGeo, pixMat, MAXPIX);
    pixMesh.frustumCulled = false;
    pixMesh.renderOrder = 4;
    scene.add(pixMesh);
    const ringMats: Record<Sp, THREE.LineDashedMaterial> = {
      pi: new THREE.LineDashedMaterial({ color: c.accent, dashSize: 0.003, gapSize: 0.003, transparent: true }),
      K: new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.003, gapSize: 0.003, transparent: true }),
      p: new THREE.LineDashedMaterial({ color: c.mix(0.5), dashSize: 0.003, gapSize: 0.003, transparent: true }),
    };
    const ringLines: Record<Sp, THREE.LineLoop> = {
      pi: new THREE.LineLoop(new THREE.BufferGeometry(), ringMats.pi),
      K: new THREE.LineLoop(new THREE.BufferGeometry(), ringMats.K),
      p: new THREE.LineLoop(new THREE.BufferGeometry(), ringMats.p),
    };
    (Object.keys(ringLines) as Sp[]).forEach((s) => {
      ringLines[s].frustumCulled = false;
      ringLines[s].renderOrder = 3;
      scene.add(ringLines[s]);
    });
    const centreMat = lmat(c.fg, 0.8);
    const centreL = lines(new Array(12).fill(0), centreMat);
    scene.add(centreL);

    let rayPos = new Float32Array(0);
    const pixM: THREE.Matrix4[] = [];
    const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
    let pixRays: Ray[] = [];
    const buildEvent = () => {
      // tracks: the chosen particle, plus a second one at the same momentum in the goal state
      const tp = trk.geometry.getAttribute('position') as THREE.BufferAttribute;
      tp.setXYZ(0, 0, 0, 0);
      tp.setXYZ(1, ...ptAtZ(2.9));
      tp.needsUpdate = true;
      const d2 = nrm([dir[0] + 0.03, dir[1] - 0.035, dir[2]]);
      const tp2 = trk2.geometry.getAttribute('position') as THREE.BufferAttribute;
      tp2.setXYZ(0, 0, 0, 0);
      tp2.setXYZ(1, ...add(T_ORIG, d2, 2.9 / d2[2]));
      tp2.needsUpdate = true;
      // rays: three segments each
      rayGeo.dispose();
      rayGeo = new THREE.BufferGeometry();
      rayPos = new Float32Array(rays.length * 18);
      const col = new Float32Array(rays.length * 18);
      const cA = c.accent2;
      rays.forEach((r, i) => {
        const cc = r.aero ? cA : lutAt(0.1 + 0.85 * r.w);
        for (let k = 0; k < 6; k++) col.set([cc.r, cc.g, cc.b], i * 18 + k * 3);
      });
      rayGeo.setAttribute('position', new THREE.BufferAttribute(rayPos, 3));
      rayGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      rayLines.geometry = rayGeo;
      // pixels
      pixRays = rays.filter((r) => r.hit && r.hit.det).slice(0, MAXPIX);
      pixRays.forEach((r, i) => {
        const h = r.hit!;
        const hid = onHpd(h.x, h.u);
        const [hx, hu] = HPDS[hid];
        const px = hx + (Math.floor((h.x - hx) / PIX) + 0.5) * PIX;
        const pu = hu + (Math.floor((h.u - hu) / PIX) + 0.5) * PIX;
        pixM[i] = setPlaneM(h.top, px, pu, 1, 0.002).clone();
        pixMesh.setMatrixAt(i, pixM[i]);
        pixMesh.setColorAt(i, r.aero ? c.accent2 : lutAt(0.1 + 0.85 * r.w));
      });
      pixMesh.count = pixRays.length;
      pixMesh.instanceMatrix.needsUpdate = true;
      if (pixMesh.instanceColor) pixMesh.instanceColor.needsUpdate = true;
      // expected rings
      (Object.keys(ringLines) as Sp[]).forEach((s) => {
        const pts = expRings[s].map(([x, u]) => new THREE.Vector3(...onPlane(true, x, u, 0.0025)));
        ringLines[s].geometry.dispose();
        ringLines[s].geometry = new THREE.BufferGeometry().setFromPoints(pts.length ? pts : [new THREE.Vector3()]);
        ringLines[s].computeLineDistances();
      });
      const cp = centreL.geometry.getAttribute('position') as THREE.BufferAttribute;
      const s = 0.006;
      const [cx, cu] = meas.centre;
      [onPlane(true, cx - s, cu, 0.003), onPlane(true, cx + s, cu, 0.003), onPlane(true, cx, cu - s, 0.003), onPlane(true, cx, cu + s, 0.003)].forEach((p, i) => cp.setXYZ(i, ...p));
      cp.needsUpdate = true;
      POSES.radius = poseFrom(sub([0, 0, 0], ND), 0.36, onPlane(true, cx, cu));
      hudDirty = true;
    };

    // ---------------- HUD ----------------
    const hud = st.hud;
    const aVelo = hud.anchor(L('velo'), [0, 0.35, 0.3], { align: 'center', dy: -10 });
    const aMag = hud.anchor(L('magnet'), [0, 2.5, 5.3], { align: 'center', dy: -10 });
    const aRich = hud.anchor('RICH1', [0, 1.55, 1.58], { color: th.accent, align: 'center', dy: -10 });
    const aAero = hud.anchor(L('aerogel7'), [0, -0.3, 1.0], { color: th.fg, align: 'right', dx: -8, dy: 10 });
    const aGas = hud.anchor(L('gas7'), [0, -0.5, 1.45], { align: 'center', dy: 4 });
    const aMir = hud.anchor(L('mirror'), [0, 0.6, sphZ(0, 0.58, CS)], { align: 'left', dx: 10 });
    const aFlat = hud.anchor(L('flat'), add(QF, TF, FLAT.u), { align: 'right', dx: -10 });
    const aHpd = hud.anchor(L('hpds'), onPlane(true, 0, 0.36), { color: th.accent, align: 'center', dy: -12 });
    const aT1 = hud.anchor('', ptAtZ(2.6), { color: th.accent, dx: 8, dy: -8 });
    const aT2 = hud.anchor('', [0, 0, 2.6], { dx: 8, dy: 10 });
    const aTh = hud.anchor('', ptAtZ(1.3), { mono: true, dx: 10, dy: -16 });
    const aRings = [hud.anchor('', [0, 0, 0], { color: th.accent, dx: 8, dy: -6 }), hud.anchor('', [0, 0, 0], { dx: 8 }), hud.anchor('', [0, 0, 0], { dx: 8, dy: 6 })];
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55;white-space:normal');
    const hNote = hud.fixed('left:14px;opacity:.75;white-space:normal');
    let hudDirty = true;

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const replay = () => {
      ts = ctx.reducedMotion ? 1e3 : 0;
      st.wake();
    };
    const P_OF = (i: number) => Math.pow(10, i / 20);
    const ctlSp = ui.choice(
      L('ctl.particle'),
      [
        { value: 'pi', label: 'π' },
        { value: 'K', label: 'K' },
        { value: 'p', label: 'p' },
      ],
      sp,
      (v) => {
        sp = v as Sp;
        regen();
        if (state === 'radius') st.orbit.goTo(POSES.radius, false);
        replay();
      },
    );
    const ctlP = ui.slider(L('ctl.momentum'), { min: 0, max: 40, step: 1, value: Math.round(20 * Math.log10(pMom)), format: (i) => `${fP(P_OF(i))} GeV/c` }, (i) => {
      pMom = P_OF(i);
      regen();
      replay();
    });
    const ctlNew = ui.button(L('ctl.newTrack'), () => {
      seed++;
      regen();
      if (state === 'radius') st.orbit.goTo(POSES.radius, false);
      replay();
    });

    // ---------------- inset ----------------
    const inset = createInset(ctx);
    const insetRect = () => {
      const w = st.size.w;
      const h = st.size.h;
      if (narrow()) {
        const ih = Math.min(124, h * 0.27);
        return { x: 8, y: h - ih - 8, w: w - 16, h: ih };
      }
      const iw = Math.min(330, w * 0.44);
      const ih = Math.min(190, h * 0.3);
      return { x: w - iw - 12, y: h - ih - 12, w: iw, h: ih };
    };
    const hasInset = (s: St) => s === 'radius' || s === 'focus';
    const drawInset = () => {
      const g = inset.begin(st.size.w, st.size.h);
      if (!hasInset(state)) return;
      const R = insetRect();
      const a = clamp((ts - 0.3) / 0.5);
      if (a <= 0) return;
      g.save();
      g.globalAlpha = a;
      inset.panel(R.x, R.y, R.w, R.h);
      const P = { x: R.x + 42, y: R.y + 26, w: R.w - 58, h: R.h - 58 };
      const foc = state === 'focus';
      const ymax = foc ? 260 : 60;
      const pl = plot(
        g,
        ctx,
        P,
        { min: foc ? 0.5 : 1, max: 100, log: true, label: L('pAxis'), ticks: (foc ? [1, 10, 100] : [1, 10, 100]).map((v) => ({ v, label: String(v) })) },
        { min: 0, max: ymax, label: L('thAxis'), ticks: (foc ? [0, 100, 200] : [0, 20, 40, 60]).map((v) => ({ v, label: String(v) })) },
      );
      pl.axes();
      const fam: [number, boolean][] = foc ? [[N_AERO, false], [N_GAS, true]] : [[N_GAS, false]];
      fam.forEach(([n, dash]) => {
        (['pi', 'K', 'p'] as Sp[]).forEach((s) => {
          const col = s === sp ? th.accent : th.fg;
          const t0 = thr(MASS[s], n);
          pl.curve((p) => (p > t0 ? theta(p, MASS[s], n) * 1000 : NaN), { color: col, width: s === sp ? 1.8 : 1.1, alpha: s === sp ? 1 : 0.5, dash: dash ? [4, 3] : [] }, 240);
        });
      });
      if (!foc) {
        (['pi', 'K', 'p'] as Sp[]).forEach((s) => {
          let pp = thr(MASS[s], N_GAS) * 1.02;
          while (pp < 100 && theta(pp, MASS[s], N_GAS) * 1000 < 28) pp *= 1.03;
          if (pp < 90) pl.text(pp * 1.08, 24, SPN[s], { color: s === sp ? th.accent : th.fg, align: 'left' });
        });
      } else {
        pl.text(95, theta(100, MASS.pi, N_AERO) * 1000 - 22, L('aerogelShort'), { align: 'right', alpha: 0.8 });
        pl.text(95, theta(100, MASS.pi, N_GAS) * 1000 + 22, L('gasShort'), { align: 'right', alpha: 0.8 });
      }
      pl.vline(pMom, { dash: [3, 3], alpha: 0.45 });
      if (meas.thG > 0) pl.dot(pMom, meas.thG * 1000, 3.2, th.accent);
      if (foc && meas.thA > 0) pl.dot(pMom, meas.thA * 1000, 3.2, th.accent);
      if (!foc && meas.n >= 3) {
        // measured angle with its statistical error (single-photon resolution / sqrt(N))
        const e = (SIG_GAS / Math.sqrt(meas.n)) * 1000;
        const y = meas.th * 1000;
        g.save();
        g.strokeStyle = th.fg;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(pl.X(pMom) + 7, pl.Y(y - e));
        g.lineTo(pl.X(pMom) + 7, pl.Y(y + e));
        g.moveTo(pl.X(pMom) + 4, pl.Y(y));
        g.lineTo(pl.X(pMom) + 10, pl.Y(y));
        g.stroke();
        g.restore();
      }
      g.restore();
    };

    // ---------------- text ----------------
    const sx = (s: string) => `<span style="font:11px var(--font-mono,monospace)">${s}</span>`;
    const writeHud = () => {
      const nar = narrow();
      let top = '';
      let note = '';
      const thrG = thr(MASS[sp], N_GAS);
      if (state === 'goal') {
        top = `<b>LHCb RICH1</b> (2010–2018)<br>${L('goalLine')}<br>${sx(`p = ${fP(pMom)} GeV/c`)}: ${L('same')}`;
        note = nar ? '' : L('goalNote');
      } else if (state === 'cone') {
        top =
          meas.thG > 0
            ? `${SPN[sp]}, ${sx(`p = ${fP(pMom)} GeV/c`)} ${L('inGas')}<br>${sx(`cos θ<sub>c</sub> = 1/(nβ), n = ${ctx.formatNumber(N_GAS, { minimumFractionDigits: 4 })}`)}<br>${sx(`θ<sub>c</sub> = ${f1(meas.thG * 1000)} mrad`)}`
            : `${SPN[sp]}, ${sx(`p = ${fP(pMom)} GeV/c`)}: ${L('below')} ${sx(`(p<sub>thr</sub> = ${fP(thrG)} GeV/c)`)}`;
        note = nar ? '' : L('coneNote');
      } else if (state === 'ring') {
        top = `${L('ringLine')}<br>${f0(meas.n)} ${L('photoelectrons')} (${L('colourDepth')})`;
        note = nar ? '' : L('ringNote');
      } else if (state === 'radius') {
        top =
          meas.n >= 3
            ? `${sx(`r = ${f1(meas.r * 1000)} mm`)} → ${sx(`θ<sub>c</sub> = ${f1(meas.th * 1000)} ± ${f1((SIG_GAS / Math.sqrt(meas.n)) * 1000)} mrad`)} (${f0(meas.n)} ${L('hits')})<br>${sx(`p = ${fP(pMom)} GeV/c`)} → ${L('bestMatch')}: <b>${meas.id ? SPN[meas.id] : '–'}</b>`
            : `${SPN[sp]}, ${sx(`p = ${fP(pMom)} GeV/c`)}: ${L('below')} ${sx(`(p<sub>thr</sub> = ${fP(thrG)} GeV/c)`)}`;
        note = nar ? '' : L('radiusNote');
      } else if (state === 'focus') {
        top = `${L('aerogel7')}: ${meas.thA > 0 ? sx(`θ<sub>c</sub> = ${f0(meas.thA * 1000)} mrad`) : L('noLight')} · ${L('gas7')}: ${meas.thG > 0 ? sx(`θ<sub>c</sub> = ${f1(meas.thG * 1000)} mrad`) : L('noLight')}<br>${L('thresholds')} ${SPN[sp]}: ${sx(`${fP(thr(MASS[sp], N_AERO))} / ${fP(thrG)} GeV/c`)}`;
        note = nar ? '' : L('focusNote');
      }
      hTop.innerHTML = top;
      hNote.textContent = note;
      hudDirty = false;
    };
    const layout = () => {
      const nar = narrow();
      const R = insetRect();
      const insetOn = hasInset(state);
      if (nar) {
        hTop.style.top = '';
        hTop.style.bottom = `${insetOn ? st.size.h - R.y + 6 : 12}px`;
        hTop.style.maxWidth = 'calc(100% - 28px)';
        hNote.style.display = 'none';
      } else {
        hTop.style.top = '10px';
        hTop.style.bottom = '';
        hTop.style.maxWidth = 'calc(100% - 200px)';
        hNote.style.display = '';
        hNote.style.bottom = `${state === 'goal' || state === 'cone' ? 18 : 58}px`;
        hNote.style.maxWidth = insetOn ? `${Math.max(160, R.x - 30)}px` : 'calc(100% - 40px)';
      }
      ui.resize(st.size.w, st.size.h);
    };

    // ---------------- per frame ----------------
    const lv = { ctx: 1, rich: 1, rays: 0, hits: 0, rings: 0 };
    type Lv = typeof lv;
    const TG: Record<St, Lv> = {
      goal: { ctx: 1, rich: 1, rays: 0, hits: 0, rings: 0 },
      cone: { ctx: 0, rich: 0.5, rays: 1, hits: 0, rings: 0 },
      ring: { ctx: 0, rich: 1, rays: 1, hits: 1, rings: 0 },
      radius: { ctx: 0, rich: 1, rays: 0.12, hits: 1, rings: 1 },
      focus: { ctx: 0, rich: 1, rays: 1, hits: 1, rings: 0 },
    };
    const V_VIS = 0.75; // m per second of replay
    const T_END: Record<St, number> = { goal: 1.5, cone: 2.6, ring: 5.2, radius: 1.6, focus: 5.2 };
    const update = (dt: number) => {
      const tg = TG[state];
      let moving = false;
      for (const key of Object.keys(tg) as (keyof Lv)[]) {
        const nv = ease(lv[key], tg[key], dt, 0.4);
        if (Math.abs(nv - tg[key]) > 1e-3) moving = true;
        lv[key] = Math.abs(nv - tg[key]) > 1e-3 ? nv : tg[key];
      }
      ctxG.visible = beam.visible = lv.ctx > 0.01;
      ctxMat.opacity = 0.4 * lv.ctx;
      (beam.material as THREE.LineBasicMaterial).opacity = 0.5 * Math.max(lv.ctx, 0.4);
      beam.visible = true;
      vesMat.opacity = 0.45 * lv.rich;
      gasMat.opacity = (dark ? 0.035 : 0.04) * lv.rich;
      mirMat.opacity = (dark ? 0.16 : 0.18) * lv.rich;
      mirLineMat.opacity = 0.55 * lv.rich;
      // replay clock: the particle crosses the radiators, then the light flies
      const play = state === 'cone' || state === 'ring' || state === 'focus';
      const clock = play ? (ts - 0.6) * V_VIS : 1e3;
      const showAero = state === 'focus';
      const legs = state === 'cone' ? 1 : 3;
      let n = 0;
      rays.forEach((r) => {
        const vis = !r.aero || showAero;
        const len = vis ? Math.max(0, clock - r.te) : 0;
        const tot = r.cum[legs];
        const l = Math.min(len, tot);
        for (let k = 0; k < 3; k++) {
          const a = r.pts[k];
          const b = r.pts[k + 1];
          const s0 = r.cum[k];
          const s1 = r.cum[k + 1];
          const f = clamp((l - s0) / (s1 - s0));
          const on = k < legs && l > s0;
          const e = on ? add(a, sub(b, a), f) : a;
          rayPos.set(on ? a : [0, 0, 0], n * 18 + k * 6);
          rayPos.set(on ? e : [0, 0, 0], n * 18 + k * 6 + 3);
        }
        n++;
      });
      if (rayLines.geometry.getAttribute('position')) (rayLines.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
      rayLines.visible = lv.rays > 0.01;
      rayMat.opacity = (state === 'cone' ? 0.55 : 0.45) * lv.rays;
      // particle head
      head.visible = play && clock > 0 && clock < (zMirror + 0.25 - Z_AERO[0]) / dir[2];
      head.position.set(...ptAtZ(Z_AERO[0] + Math.max(0, clock) * dir[2]));
      // hits: appear when their ray arrives (immediately in the radius state)
      let cnt = 0;
      pixRays.forEach((r, i) => {
        const vis = (!r.aero || showAero) && (state === 'radius' || clock - r.te >= r.cum[3]);
        if (vis) cnt++;
        pixMesh.setMatrixAt(i, vis ? pixM[i] : ZERO);
        tmpCol.copy(r.aero ? c.accent2 : state === 'radius' ? c.accent : lutAt(0.1 + 0.85 * r.w));
        pixMesh.setColorAt(i, tmpCol);
      });
      if (pixMesh.instanceColor) pixMesh.instanceColor.needsUpdate = true;
      pixMesh.instanceMatrix.needsUpdate = true;
      pixMesh.visible = lv.hits > 0.01 && cnt > 0;
      pixMat.opacity = lv.hits;
      (Object.keys(ringLines) as Sp[]).forEach((s) => {
        ringLines[s].visible = lv.rings > 0.01 && expRings[s].length > 2;
        ringMats[s].opacity = (s === meas.id ? 1 : 0.55) * lv.rings;
      });
      centreL.visible = lv.rings > 0.01;
      centreMat.opacity = 0.8 * lv.rings;
      // tracks
      trkMat.opacity = 1;
      trk2.visible = state === 'goal';
      // anchors
      const nar = narrow();
      const goal = state === 'goal';
      aVelo.alpha = goal && !nar ? 0.85 : 0;
      aMag.alpha = goal ? 0.85 : 0;
      aRich.alpha = goal ? 1 : 0;
      aAero.alpha = state === 'focus' || (goal && !nar) ? 0.9 : 0;
      aGas.alpha = state === 'cone' || state === 'ring' || state === 'focus' ? 0.9 : 0;
      aGas.pos = state === 'cone' ? add(ptAtZ(1.4), [0, -1, 0], 0.07) : [0, -0.5, 1.45];
      aMir.alpha = state === 'ring' || (state === 'focus' && !nar) ? 0.9 : 0;
      aFlat.alpha = state === 'ring' && !nar ? 0.9 : 0;
      aHpd.alpha = state === 'ring' || goal || state === 'focus' ? 0.9 : 0;
      aT1.el.textContent = SPN[sp];
      aT2.el.textContent = sp === 'pi' ? 'K' : 'π';
      aT1.alpha = goal ? 1 : 0;
      aT2.pos = add(T_ORIG, nrm([dir[0] + 0.03, dir[1] - 0.035, dir[2]]), 2.6 / dir[2]);
      aT2.alpha = goal ? 1 : 0;
      aTh.el.textContent = meas.thG > 0 ? `θc = ${f1(meas.thG * 1000)} mrad` : '';
      aTh.pos = add(ptAtZ(1.45), [0, 1, 0], 0.03);
      aTh.alpha = state === 'cone' && clock > 0.5 ? 1 : 0;
      // expected-ring labels at different angles around the centre so they never stack
      (['pi', 'K', 'p'] as Sp[]).forEach((s, i) => {
        const a = aRings[i];
        const pts = expRings[s];
        a.el.textContent = SPN[s];
        a.el.style.fontWeight = s === meas.id ? '700' : '400';
        if (pts.length > 2) {
          const want = [0.8, 0, -0.8][i];
          let best = pts[0];
          let bd = 1e9;
          for (const q of pts) {
            const ang = Math.atan2(q[1] - meas.centre[1], q[0] - meas.centre[0]);
            const d = Math.abs(ang - want);
            if (d < bd) {
              bd = d;
              best = q;
            }
          }
          a.pos = onPlane(true, best[0], best[1], 0.003);
        }
        a.alpha = state === 'radius' && pts.length > 2 ? clamp((ts - 0.6) / 0.4) * (s === meas.id ? 1 : 0.7) : 0;
      });
      if (hudDirty) {
        writeHud();
        layout();
      }
      drawInset();
      return moving || ts < T_END[state];
    };
    const tmpCol = new THREE.Color();
    tickFn = (dt) => {
      ts = ctx.reducedMotion ? 1e3 : ts + dt;
      return update(dt);
    };
    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      if (immediate || ctx.reducedMotion) Object.assign(lv, TG[s]);
      st.orbit.goTo(POSES[s], immediate);
      ui.only(s === 'cone' ? [ctlSp, ctlP] : s === 'ring' || s === 'radius' || s === 'focus' ? [ctlSp, ctlP, ctlNew] : []);
      hudDirty = true;
      update(0);
      st.render();
      st.wake();
    };
    regen();
    apply('goal', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        hudDirty = true;
        update(0);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        inset.dispose();
        st.dispose();
        rayGeo.dispose();
      },
    };
  },
};
export default mod;
