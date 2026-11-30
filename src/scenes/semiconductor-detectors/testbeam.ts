/**
 * sc.testbeam — a DESY-style beam telescope with the device under test (DUT) in the middle, as a rotatable 3D figure.
 * Geometry (mm, beam along x, to scale): 6 reference planes at z = ±30, ±60, ±90 mm around the DUT at z = 0, each a MIMOSA/ALPIDE-like
 * sensor with 21.2 × 10.6 mm active area (1152 × 576 pixels of 18.4 µm; plane thickness drawn ×8). Electron beam, p = 5 GeV/c by default.
 * Simulation (seeded; the same numbers as the TestbeamResiduals widget): σ_tel = 3 µm per plane, σ_DUT = 8 µm, 50 µm of silicon per
 * plane (Highland, X0 = 93.7 mm), 99 % DUT efficiency. Track = least-squares straight line through the six hits, prediction = line at
 * the DUT, residual = x_DUT,measured − x_predicted, σ_res² = σ_DUT² + σ_pred² (σ_pred from a separate 6000-event run).
 * The simulation is one-dimensional (x, histogrammed); the second transverse coordinate is a second independent run (seed + 1) so the
 * 3D figure can show a point on a plane, and each event gets a beam-spot offset of ~1.6 mm (display only, not in the residual).
 * Micrometres are not magnified: the residual is seen by zooming the camera onto the DUT pixels (scale bar in the view).
 * The 2D inset histogram fills with the events the reader fires (Fire 1 / Fire 100); the beam momentum slider re-runs the simulation.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { gaussian, mulberry32 } from '../shared/canvas2d';
import { createStage3D, type OrbitPose } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot, type Rect } from '../shared/plot';
import { dprCap } from '../../lib/device';
import { createScaleBar, dotTexture, fitClip, len, lerp3, nrm, sstep, seg01, sub, type V } from './_sc7b-3d';

const STATES = ['telescope', 'track', 'residual'] as const;
type St = (typeof STATES)[number];
const PLANES = [-90, -60, -30, 30, 60, 90];
const SIG_TEL = 3;
const SIG_DUT = 8;
const PITCH = 18.4; // µm
const P0 = 5; // GeV/c
const X0_MM = 93.7;
const th0 = (p: number) => (0.0136 / p) * Math.sqrt(0.05 / X0_MM) * (1 + 0.038 * Math.log(0.05 / X0_MM)); // rad per plane
const NRES = 2000;
const PW = 21.2; // mm along z (three.js z)
const PH = 10.6; // mm along y

interface Ev {
  off: number;
  hits: number[];
  a: number;
  b: number;
  pred: number;
  dut: number;
  hit: boolean;
  res: number;
}
/** Seeded simulation of the telescope + DUT (µm transverse, mm along the beam). */
function simulate(n: number, seed: number, p: number): Ev[] {
  const TH0 = th0(p);
  const rnd = mulberry32(seed);
  const zs = [...PLANES, 0].sort((u, v) => u - v);
  const out: Ev[] = [];
  for (let e = 0; e < n; e++) {
    const off = (rnd() - 0.5) * PITCH;
    let x = off;
    let s = 0;
    let zc = zs[0];
    const at = new Map<number, number>();
    for (const z of zs) {
      x += s * (z - zc);
      zc = z;
      at.set(z, x);
      s += TH0 * 1000 * gaussian(rnd);
    }
    const hits = PLANES.map((z) => at.get(z)! + SIG_TEL * gaussian(rnd));
    const N = PLANES.length;
    const zb = PLANES.reduce((u, v) => u + v, 0) / N;
    const xb = hits.reduce((u, v) => u + v, 0) / N;
    let sxx = 0;
    let sxy = 0;
    PLANES.forEach((z, i) => {
      sxx += (z - zb) ** 2;
      sxy += (z - zb) * (hits[i] - xb);
    });
    const b = sxy / sxx;
    const a = xb - b * zb;
    const dut = at.get(0)! + SIG_DUT * gaussian(rnd);
    out.push({ off, hits, a, b, pred: a, dut, hit: e === 11 || e === 26 ? false : rnd() < 0.99, res: dut - a });
  }
  return out;
}
const std = (v: number[]) => {
  if (v.length < 2) return 0;
  const m = v.reduce((p, q) => p + q, 0) / v.length;
  return Math.sqrt(v.reduce((p, q) => p + (q - m) ** 2, 0) / (v.length - 1));
};
/** Telescope-only pointing error at the DUT (µm). */
function pointing(p: number): number {
  const TH0 = th0(p);
  const r = mulberry32(7);
  const zs = [...PLANES, 0].sort((u, v) => u - v);
  const d: number[] = [];
  for (let e = 0; e < 6000; e++) {
    let x = 0;
    let s = 0;
    let zc = zs[0];
    const at = new Map<number, number>();
    for (const z of zs) {
      x += s * (z - zc);
      zc = z;
      at.set(z, x);
      s += TH0 * 1000 * gaussian(r);
    }
    const hits = PLANES.map((z) => at.get(z)! + SIG_TEL * gaussian(r));
    const zb = PLANES.reduce((u, v) => u + v, 0) / 6;
    const xb = hits.reduce((u, v) => u + v, 0) / 6;
    let sxx = 0;
    let sxy = 0;
    PLANES.forEach((z, i) => {
      sxx += (z - zb) ** 2;
      sxy += (z - zb) * (hits[i] - xb);
    });
    d.push(xb - (sxy / sxx) * zb - at.get(0)!);
  }
  return std(d);
}

const OVER: OrbitPose = { az: 0.8, polar: 1.12, radius: 250, target: [0, 0, 0] };
const TRK: OrbitPose = { az: 0.8, polar: 1.12, radius: 230, target: [0, 0, 0] };
const DUR = 3.4; // s, one event crossing the telescope

const mod: SceneModule = {
  lightReady: true,
  states: STATES,
  async mount(ctx) {
    const L = (k: string) => ctx.label(k);
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const fx = (v: number, o?: Intl.NumberFormatOptions) => ctx.formatNumber(v, o);
    const f1 = (v: number) => fx(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const sgn = (v: number) => (v >= 0 ? '+' : '−') + f1(Math.abs(v));

    let state: St = 'telescope';
    let p = P0;
    let Ex = simulate(NRES, 4433, p);
    let Ey = simulate(NRES, 4434, p);
    let sigPred = pointing(p);
    // beam spot of each event (mm), display only
    const spot = (() => {
      const r = mulberry32(99);
      return Array.from({ length: NRES }, () => [Math.max(-3.8, Math.min(3.8, 1.6 * gaussian(r))), Math.max(-8, Math.min(8, 1.6 * gaussian(r)))] as [number, number]);
    })();
    let Nf = 1; // events fired
    let target = 1;
    let rate = 0;
    let cur = 0; // displayed event
    let curT = 0; // time since the last change of the displayed event
    let te = ctx.reducedMotion ? 1e3 : 0; // event animation clock
    let ts = 0;
    let camKey = '';

    const st = await createStage3D(ctx, THREE, {
      pose: OVER,
      autoRotate: 0.03,
      tick(dt) {
        ts += dt;
        te += dt;
        curT += dt;
        let busy = false;
        if (Nf < target) {
          Nf = Math.min(target, Nf + rate * dt);
          busy = true;
          if (curT > 0.35 || Nf >= target) setCur(Math.floor(Nf) - 1, false);
        }
        frame();
        return busy || te < DUR + 0.4 || ts < 1.2;
      },
    });
    const { scene, c } = st;
    let narrowNow = false;
    const bar = createScaleBar(st, THREE, c.fg.clone(), fx);
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const hud = st.hud;

    // ---------- 2D histogram inset
    const cv = document.createElement('canvas');
    cv.style.cssText = `position:absolute;right:14px;top:62px;z-index:2;pointer-events:none;background:color-mix(in srgb, ${th.bg} 82%, transparent);border-radius:4px;display:none`;
    ctx.container.appendChild(cv);
    let cvW = 270;
    let cvH = 170;
    const sizeCv = (w: number) => {
      const narrow = w < 600;
      cvW = narrow ? 190 : 270;
      cvH = narrow ? 140 : 170;
      const d = dprCap();
      cv.width = Math.round(cvW * d);
      cv.height = Math.round(cvH * d);
      cv.style.width = `${cvW}px`;
      cv.style.height = `${cvH}px`;
      cv.style.right = narrow ? '8px' : '14px';
      cv.style.top = narrow ? '' : '62px';
      cv.style.bottom = narrow ? '8px' : '';
    };
    sizeCv(800);

    // ---------- materials and scene objects
    const dotTex = dotTexture(THREE);
    const ringTex = dotTexture(THREE, true);
    const pm = (col: THREE.Color, size: number, tex: THREE.Texture) => new THREE.PointsMaterial({ color: col, size, sizeAttenuation: false, map: tex, alphaTest: 0.35, transparent: true });
    const mHit = pm(c.accent2, 8, dotTex);
    const mDut = pm(c.accent, 9, dotTex);
    const mPred = pm(c.fg, 17, ringTex);
    const mPart = pm(c.fg, 9, dotTex);
    const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false);
    const mTrack = new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: 0.8, depthWrite: false });
    const mRes = new THREE.MeshBasicMaterial({ color: c.accent, depthWrite: false });
    const planeMats: THREE.Material[] = [];
    const grp = new THREE.Group();
    scene.add(grp);
    const mkPlane = (x: number, dut: boolean) => {
      const col = dut ? c.accent : c.fg;
      const fill = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: dut ? 0.2 : 0.09, depthWrite: false, side: THREE.DoubleSide });
      const box = new THREE.BoxGeometry(0.4, dut ? PH * 1.08 : PH, dut ? PW * 1.08 : PW);
      const me = new THREE.Mesh(box, fill);
      me.position.set(x, 0, 0);
      const ed = new THREE.LineSegments(new THREE.EdgesGeometry(box), new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: dut ? 0.9 : 0.5 }));
      ed.position.copy(me.position);
      planeMats.push(fill, ed.material as THREE.Material);
      grp.add(me, ed);
    };
    PLANES.forEach((z) => mkPlane(z, false));
    mkPlane(0, true);
    // beam axis
    {
      const bg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-120, 0, 0), new THREE.Vector3(120, 0, 0)]);
      const bl = new THREE.Line(bg, new THREE.LineDashedMaterial({ color: c.mix(0.5), dashSize: 3, gapSize: 3 }));
      bl.computeLineDistances();
      planeMats.push(bl.material as THREE.Material);
      grp.add(bl);
    }
    // cloud of earlier tracks
    const CLOUD = 200;
    const cloudG = new THREE.BufferGeometry();
    cloudG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CLOUD * 6), 3));
    const mCloud = new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.2 : 0.28 });
    const cloud = new THREE.LineSegments(cloudG, mCloud);
    cloud.frustumCulled = false;
    grp.add(cloud);
    // current event
    const mkPts = (n: number, m: THREE.PointsMaterial) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
      const o = new THREE.Points(g, m);
      o.frustumCulled = false;
      grp.add(o);
      return o;
    };
    const hitsP = mkPts(6, mHit);
    const dutP = mkPts(1, mDut);
    const predP = mkPts(1, mPred);
    const partP = mkPts(1, mPart);
    const trackM = new THREE.Mesh(unitCyl, mTrack);
    const resM = new THREE.Mesh(unitCyl, mRes);
    trackM.frustumCulled = resM.frustumCulled = false;
    grp.add(trackM, resM);
    // pixel patch on the DUT (5 x 5 pixels around the predicted pixel) and the fired pixel
    const gridG = new THREE.BufferGeometry();
    gridG.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 6), 3));
    const mGrid = new THREE.LineBasicMaterial({ color: c.accent, transparent: true, opacity: 0.7 });
    const grid = new THREE.LineSegments(gridG, mGrid);
    grid.frustumCulled = false;
    grp.add(grid);
    const quadM = new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), quadM);
    quad.rotation.y = Math.PI / 2; // normal along x
    grp.add(quad);

    // ---------- labels
    const A = (key: string, o: Parameters<typeof hud.anchor>[2] = {}) => hud.anchor(key ? L(key) : '', [0, 0, 0], o);
    const aBeam = A('', { dx: 4, dy: -4, mono: true });
    const aRef1 = A('refUp', { align: 'center', dy: -6 });
    const aRef2 = A('refDown', { align: 'center', dy: -6 });
    const aDut = A('dut', { align: 'center', color: th.accent, dy: 8 });
    const aPred = A('predicted', { dx: 10, dy: -20 });
    const aHit = A('', { align: 'center', color: th.accent2, dy: -8 });
    const aFit = A('fitLabel', { align: 'center', dy: 18 });
    const aDutHit = A('', { color: th.accent, dx: 10, dy: 34 });
    const aRes = A('', { mono: true, color: th.accent, dx: 12, dy: 0 });
    const aPitch = A('pitch', { dx: -6, dy: 0, align: 'right' });
    const hInfo = hud.fixed('left:14px;top:10px;line-height:1.55;max-width:calc(100% - 160px);white-space:normal');
    const hNote = hud.fixed('left:14px;bottom:52px;opacity:.85;max-width:calc(100% - 28px);white-space:normal;line-height:1.45');

    // ---------- controls
    const setCur = (i: number, replay: boolean) => {
      cur = Math.max(0, Math.min(NRES - 1, i));
      curT = 0;
      if (replay) te = ctx.reducedMotion ? 1e3 : 0;
      camKey = '';
    };
    const bOne = ui.button(L('fire1'), () => {
      target = Nf = Math.min(NRES, Math.floor(Nf) + 1);
      setCur(Math.floor(Nf) - 1, true);
    });
    const bHun = ui.button(L('fire100'), () => {
      target = Math.min(NRES, Math.floor(Nf) + 100);
      rate = 260;
    });
    const sP = ui.slider(L('ctlMomentum'), { min: 1, max: 6, step: 0.5, value: P0, format: (v) => `${fx(v, { maximumFractionDigits: 1 })} GeV/c` }, (v) => {
      p = v;
      Ex = simulate(NRES, 4433, p);
      Ey = simulate(NRES, 4434, p);
      sigPred = pointing(p);
      frame();
    });

    // ---------- per-frame helpers
    const q4 = new THREE.Quaternion();
    const Yv = new THREE.Vector3(0, 1, 0);
    const tube = (me: THREE.Mesh, a: V, b: V, w: number, vis: boolean) => {
      me.visible = vis;
      if (!vis) return;
      const d = sub(b, a);
      const l = len(d);
      me.position.set(...lerp3(a, b, 0.5));
      me.quaternion.copy(q4.setFromUnitVectors(Yv, new THREE.Vector3(...nrm(d))));
      me.scale.set(w, l, w);
    };
    const setP = (o: THREE.Points, ps: V[], n = ps.length) => {
      const pa = o.geometry.getAttribute('position') as THREE.BufferAttribute;
      ps.forEach((q, i) => pa.setXYZ(i, q[0], q[1], q[2]));
      pa.needsUpdate = true;
      o.geometry.setDrawRange(0, n);
    };
    let drawnN = -1;
    const mu = (v: number) => v / 1000;

    const poseFor = (s: St): OrbitPose => {
      if (s === 'telescope') return narrowNow ? { ...OVER, target: [0, 30, 0] } : OVER;
      if (s === 'track') return narrowNow ? { ...TRK, target: [0, 26, 0] } : TRK;
      const [by, bz] = spot[cur];
      return { az: 1.25, polar: 1.4, radius: 0.19, target: [0, by + mu(Ex[cur].pred), bz + mu(Ey[cur].pred)] };
    };

    const stats = () => {
      const n = Math.floor(Nf);
      const rs: number[] = [];
      let m = 0;
      for (let i = 0; i < n; i++)
        if (Ex[i].hit) {
          m++;
          rs.push(Ex[i].res);
        }
      const sr = std(rs);
      return { n, m, sr, sd: Math.sqrt(Math.max(0, sr * sr - sigPred * sigPred)) };
    };

    function drawHist(sx: ReturnType<typeof stats>) {
      const g = cv.getContext('2d')!;
      const d = dprCap();
      g.setTransform(d, 0, 0, d, 0, 0);
      g.clearRect(0, 0, cvW, cvH);
      const narrow = cvW < 250;
      const R: Rect = { x: narrow ? 34 : 42, y: 22, w: cvW - (narrow ? 34 : 42) - 10, h: cvH - 22 - (narrow ? 40 : 36) }; // the x-axis title sits 22 px below the axis and needs ~14 px
      const lim = 30;
      const nb = 40;
      const bw = (2 * lim) / nb;
      const counts = new Array(nb).fill(0);
      for (let i = 0; i < sx.n; i++) {
        if (!Ex[i].hit) continue;
        const b = Math.floor((Ex[i].res + lim) / bw);
        if (b >= 0 && b < nb) counts[b]++;
      }
      const ymax = Math.max(10, Math.ceil(Math.max(...counts) * 1.25));
      const pl = plot(
        g,
        ctx,
        R,
        { min: -lim, max: lim, label: L('resAxis'), ticks: [-20, 0, 20].map((v) => ({ v, label: String(v) })) },
        { min: 0, max: ymax, label: L('events'), ticks: [{ v: 0, label: '0' }, { v: ymax, label: String(ymax) }] },
      );
      pl.axes();
      g.save();
      g.fillStyle = th.accent;
      g.globalAlpha = 0.5;
      counts.forEach((cn, i) => {
        if (cn <= 0) return;
        const x0 = pl.X(-lim + i * bw);
        const x1 = pl.X(-lim + (i + 1) * bw);
        g.fillRect(x0 + 0.5, pl.Y(cn), x1 - x0 - 1, pl.Y(0) - pl.Y(cn));
      });
      g.restore();
      if (sx.m > 30) {
        const A0 = (sx.m * bw) / (sx.sr * Math.sqrt(2 * Math.PI));
        pl.curve((x) => A0 * Math.exp(-(x * x) / (2 * sx.sr * sx.sr)), { color: th.accent2, width: 1.5, alpha: 0.95 });
      }
    }

    function frame(force = false) {
      fitClip(st);
      const r = st.orbit.pose.radius;
      const S = state;
      const e = Ex[cur];
      const ey = Ey[cur];
      const [by, bz] = spot[cur];
      const Pt = (z: number, x: number, y: number): V => [z, by + mu(x), bz + mu(y)];
      const hitsPos = PLANES.map((z, i) => Pt(z, e.hits[i], ey.hits[i]));
      const predPos = Pt(0, e.pred, ey.pred);
      const dutPos = Pt(0, e.dut, ey.dut);
      // camera
      const key = `${S}|${S === 'residual' ? cur : ''}`;
      if (key !== camKey) {
        camKey = key;
        st.orbit.goTo(poseFor(S), force && ts >= 1e2);
      }
      // detector fades as we zoom into the pixels
      const det = sstep(1.5, 8, r);
      planeMats.forEach((m) => {
        const mm = m as THREE.Material & { opacity: number; userData: { base?: number } };
        if (mm.userData.base === undefined) mm.userData.base = mm.opacity;
        mm.opacity = mm.userData.base * det;
      });
      mCloud.opacity = (dark ? 0.2 : 0.28) * det;
      // event animation: the particle flies through, hits appear as it passes
      const u = te >= 1e2 ? 1 : seg01(te, 0, DUR);
      const zp = -115 + 230 * u;
      const passed = (z: number) => zp >= z;
      const nShown = PLANES.filter((z) => passed(z)).length;
      setP(hitsP, hitsPos, nShown);
      hitsP.visible = true;
      const lineA = Pt(-115, e.a + e.b * -115, ey.a + ey.b * -115);
      const lineB = Pt(115, e.a + e.b * 115, ey.a + ey.b * 115);
      const lz = Math.min(115, zp);
      const lineEnd = lerp3(lineA, lineB, (lz + 115) / 230);
      tube(trackM, lineA, lineEnd, 0.0012 * r, u > 0.001);
      const predOn = passed(-30);
      setP(predP, [predPos], predOn ? 1 : 0);
      const dutOn = passed(0) && e.hit;
      setP(dutP, [dutPos], dutOn ? 1 : 0);
      setP(partP, [lerp3(lineA, lineB, u)], u < 0.999 && te < 1e2 ? 1 : 0);
      predP.visible = predOn;
      dutP.visible = dutOn;
      partP.visible = u < 0.999;
      // earlier tracks
      {
        const pa = cloudG.getAttribute('position') as THREE.BufferAttribute;
        const n = Math.min(CLOUD, Math.floor(Nf) - 1);
        for (let k = 0; k < n; k++) {
          const i = Math.floor(Nf) - 2 - k;
          const [sy, sz] = spot[i];
          const a = Ex[i];
          const b = Ey[i];
          pa.setXYZ(2 * k, -100, sy + mu(a.a - 100 * a.b), sz + mu(b.a - 100 * b.b));
          pa.setXYZ(2 * k + 1, 100, sy + mu(a.a + 100 * a.b), sz + mu(b.a + 100 * b.b));
        }
        pa.needsUpdate = true;
        cloudG.setDrawRange(0, 2 * Math.max(0, n));
        cloud.visible = n > 0 && S !== 'residual';
      }
      // pixel patch on the DUT
      {
        const c0 = Math.round(e.pred / PITCH);
        const c1 = Math.round(ey.pred / PITCH);
        const pa = gridG.getAttribute('position') as THREE.BufferAttribute;
        let k = 0;
        for (let i = -2; i <= 3; i++) {
          const yy = by + mu((c0 + i - 0.5) * PITCH);
          pa.setXYZ(k++, 0, yy, bz + mu((c1 - 2.5) * PITCH));
          pa.setXYZ(k++, 0, yy, bz + mu((c1 + 2.5) * PITCH));
          const zz = bz + mu((c1 + i - 0.5) * PITCH);
          pa.setXYZ(k++, 0, by + mu((c0 - 2.5) * PITCH), zz);
          pa.setXYZ(k++, 0, by + mu((c0 + 2.5) * PITCH), zz);
        }
        pa.needsUpdate = true;
        grid.visible = S === 'residual' && passed(0);
        quad.visible = S === 'residual' && e.hit && passed(0);
        quad.position.set(0, by + mu(Math.round(e.dut / PITCH) * PITCH), bz + mu(Math.round(ey.dut / PITCH) * PITCH));
        quad.scale.set(mu(PITCH), mu(PITCH), 1);
      }
      // residual segment (prediction -> DUT hit) in the DUT plane
      tube(resM, predPos, dutPos, 0.0016 * r, S === 'residual' && e.hit && passed(0) && len(sub(dutPos, predPos)) > 1e-6);

      // labels
      const top = PH / 2 + 0.6;
      const wide = det > 0.05;
      const setA = (a: ReturnType<typeof A>, pos: V, al: number) => {
        a.pos = pos;
        a.alpha = al;
      };
      setA(aBeam, [-112, 1.2, 0], S !== 'residual' && wide ? 1 : 0);
      aBeam.el.textContent = `${L('beam')} e⁻, ${fx(p, { maximumFractionDigits: 1 })} GeV/c`;
      setA(aRef1, [-60, top, 0], S === 'telescope' && wide ? 1 : 0);
      setA(aRef2, [60, top, 0], S === 'telescope' && wide ? 1 : 0);
      setA(aDut, [0, -PH / 2 - 0.8, 0], S !== 'residual' && wide ? 1 : 0);
      setA(aPred, predPos, (S === 'telescope' && predOn && u > 0.4) || (S === 'track') || (S === 'residual' && passed(0)) ? 1 : 0);
      setA(aHit, hitsPos[1], S === 'track' ? 1 : 0);
      setA(aFit, hitsPos[4], S === 'track' ? 1 : 0);
      aFit.dy = 22; aHit.el.textContent = `${L('hitsShort')} (σ ≈ ${SIG_TEL} µm)`;
      setA(aDutHit, dutPos, S === 'track' || S === 'residual' ? (passed(0) ? 1 : 0) : 0);
      // residual view: the measured and predicted points are only µm apart, so their labels go on opposite sides
      const resV = S === 'residual';
      aDutHit.dx = resV ? -12 : 10;
      aDutHit.dy = resV ? 14 : 34;
      aDutHit.el.style.transform = resV ? 'translate(-100%,-50%)' : 'translate(0,-50%)';
      aDutHit.el.textContent = e.hit ? L('dutHit') : L('dutMiss');
      if (!e.hit) aDutHit.pos = predPos;
      setA(aRes, lerp3(predPos, dutPos, 0.5), S === 'residual' && e.hit && passed(0) ? 1 : 0);
      aRes.el.textContent = '';
      setA(aPitch, [0, by + mu((Math.round(e.pred / PITCH) + 2.5) * PITCH), bz + mu((Math.round(ey.pred / PITCH) - 2.5) * PITCH)], S === 'residual' ? 1 : 0);
      aPitch.el.textContent = `${fx(PITCH)} µm ${L('pitch')}`;
      aPitch.dy = 12;

      bar.setCorner(narrowNow && S === 'residual' ? 'bl' : 'br');
      if (narrowNow) hInfo.style.bottom = S === 'residual' ? '52px' : '10px';
      bar.setVisible(true);
      bar.update();

      // text
      const sx = stats();
      const n = sx.n;
      let info = '';
      let note = '';
      if (S === 'telescope') {
        info = `${L('eventsFired')}: ${fx(n)}`;
        note = L('noteTelescope');
      } else if (S === 'track') {
        const eff = sx.m / Math.max(1, n);
        info = `${L('tracks')} ${fx(n)} · ${L('matched')} ${fx(sx.m)}<br><span style="color:${th.accent}">ε = ${fx(sx.m)} / ${fx(n)} = ${fx(eff * 100, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %</span>`;
        note = L('noteTrack');
      } else {
        info = `${L('eventsFired')}: ${fx(n)}${e.hit ? `<br>${L('residual')} (x): <b style="color:${th.accent}">${sgn(e.res)} µm</b>` : `<br>${L('dutMiss')}`}`;
        if (sx.m > 30)
          info += `<br>σ<sub>res</sub> = ${f1(sx.sr)} µm · σ<sub>pred</sub> = ${f1(sigPred)} µm<br><span style="color:${th.accent}">σ<sub>DUT</sub> = √(σ<sub>res</sub>² − σ<sub>pred</sub>²) = ${f1(sx.sd)} µm</span>`;
        note = L('noteResidual');
      }
      if (info !== hInfo.dataset.v || force) {
        hInfo.innerHTML = info;
        hInfo.dataset.v = info;
      }
      if (note !== hNote.textContent) hNote.textContent = note;
      cv.style.display = S === 'residual' ? 'block' : 'none';
      if (S === 'residual' && (n !== drawnN || force)) {
        drawnN = n;
        drawHist(sx);
      }
    }

    const apply = (s: St, immediate: boolean) => {
      state = s;
      const inst = immediate || ctx.reducedMotion;
      ts = inst ? 1e3 : 0;
      drawnN = -1;
      camKey = '';
      if (s === 'telescope') {
        target = Math.max(1, Math.floor(Nf));
        rate = 0;
        if (Nf < 1) Nf = 1;
        setCur(Math.floor(Nf) - 1, true);
        ui.only([bOne, sP]);
      } else if (s === 'track') {
        target = Math.max(Math.floor(Nf), inst ? 100 : 100);
        rate = inst ? 1e4 : 30;
        te = 1e3;
        ui.only([bOne, bHun]);
      } else {
        target = Math.max(Math.floor(Nf), 400);
        rate = inst ? 1e4 : 140;
        te = 1e3;
        ui.only([bOne, bHun, sP]);
      }
      if (inst) {
        Nf = target;
        setCur(Math.floor(Nf) - 1, false);
        te = 1e3;
      }
      frame(inst);
      st.render();
      st.wake();
    };
    apply('telescope', true);

    const layout = (w: number) => {
      const narrow = w < 600;
      narrowNow = narrow;
      camKey = '';
      hInfo.style.top = narrow ? '' : '10px';
      hInfo.style.bottom = narrow ? '10px' : '';
      hInfo.style.maxWidth = narrow ? 'calc(100% - 200px)' : 'calc(100% - 330px)';
      hNote.style.bottom = '52px';
      hNote.style.display = narrow ? 'none' : '';
    };
    layout(800);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        sizeCv(w);
        layout(w);
        drawnN = -1;
        frame(true);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        bar.dispose();
        cv.remove();
        [dotTex, ringTex, unitCyl, mHit, mDut, mPred, mPart, mTrack, mRes, mGrid, quadM, mCloud, ...planeMats].forEach((x) => x.dispose());
        grp.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.geometry && m.geometry !== unitCyl) m.geometry.dispose();
        });
        st.dispose();
      },
    };
  },
};
export default mod;
