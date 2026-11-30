/**
 * dm.axion-cavity — an axion haloscope (ADMX) as a rotatable 3D figure (drag, or arrow keys). Units: metres, y up.
 * Geometry (ADMX, Rev. Sci. Instrum. 92 (2021) 124502; numbers in src/data/dark-matter.ts): superconducting solenoid at 7.6 T
 * (bore ~0.6 m: it takes the 0.59 m insert; winding thickness and length 1.12 m approximate), copper-plated cavity 0.4 m x 1 m
 * (136 L) at ~130 mK, two 5 cm copper tuning rods on arms that swing them from the wall (lowest frequency) to near the axis
 * (highest), 580-890 MHz. Above the magnet, in the field-free region: antenna -> JPA (quantum-limited) -> HEMT (4 K) -> receiver at
 * room temperature; these boxes are schematic in size and position.
 * Field: TM010, E along B with E_z ~ J0(2.405 r / R) a(t), drawn as arrows on the slice facing the camera; a(t) slowed ~10^9 for
 * the screen. The rods' distortion of the mode is not drawn.
 * Tuning (control: rod angle 0-180 deg): f = 580 + 310 (1 - cos(angle)) / 2 MHz (monotonic stand-in for the real curve).
 * Spectrum inset: 64 bins around the cavity frequency (+-12 MHz). Real loaded Q ~ 50,000 gives a ~14 kHz wide resonance and the
 * axion line is ~1 kHz; here the resonance is drawn with Q = 200 (~250x wider) and the line 0.3 MHz wide, so the scan can be done
 * with a slider. Noise re-rolls every 0.25 s and averages down as 1/sqrt(1 + t / 0.5 s) while the rod stays put; the hidden line
 * (height 0.6 x the cavity response) appears once it beats the noise. Coverage bar: every frequency window the rod dwelt on for
 * > 0.6 s. "New axion mass" hides a new line in 600-875 MHz. Photon dots in "conversion": mean rate P / (h nu) with P = 1e-23 W.
 *   magnet     : magnet, insert, cavity, amplifier chain; a(t) inset; the cavity interior tinted by a(t).
 *   conversion : rod set to a demonstration axion at 650 MHz; E-field builds up; photons go up the line to the JPA; spectrum.
 *   tuning     : the rods swing (auto-sweep 580 -> 650 MHz, nothing heard), then the reader tunes; coverage and spectrum.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp, smooth, approach } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot, type Rect } from '../shared/plot';
import { DM } from '../../data/dark-matter';
import { createOverlay, inset, say, discTexture, segs, arc } from './_dm7-common';

const STATES = ['magnet', 'conversion', 'tuning'] as const;
type St = (typeof STATES)[number];

const num = (k: keyof typeof DM) => DM[k].value as number;
const two = (k: keyof typeof DM) => DM[k].value as readonly [number, number];
const MHZ_PER_UEV = num('AXION_FREQ_MHZ_PER_UEV');
const P_W = num('AXION_SIGNAL_POWER_W');
const H_PLANCK = 6.626e-34;
const B_T = num('ADMX_B_T');
const [CAV_D, CAV_L] = two('ADMX_CAVITY_M');
const R_CAV = CAV_D / 2;
const R_ROD = num('ADMX_ROD_DIAMETER_M') / 2;
const [F0, F1] = two('ADMX_TUNE_MHZ');
const T_CAV = num('ADMX_CAVITY_T_MK');
const R_BORE = 0.3;
const R_MAG = 0.44;
const L_MAG = 1.12;
const R_INS = num('ADMX_INSERT_DIAMETER_M') / 2;
const Y_INS = [-0.62, 2.38] as const;
const PIVOT = 0.1; // arm pivot distance from the axis
const ARM = 0.075; // rod: from 0.175 m (wall) to 0.025 m (near the axis)
const Q_DRAWN = 200;
const WIN = 12; // MHz half window of the spectrum
const NB = 64;
const F_DEMO = 650;
const SIG_K = 0.85; // line peak 0.6 x 0.85 = 0.51 vs noise 0.35 / sqrt(1 + t / 0.5 s) per bin
const AZ0 = 0.6;
const CUT0 = AZ0 + Math.PI / 4;
const CUTL = 1.5 * Math.PI;
const Y_JPA = 0.95;
const Y_HEMT = 1.55;
const Y_RX = 2.75;

const J0 = (x: number) => {
  const q = x * x;
  return 1 - q / 4 + (q * q) / 64 - (q * q * q) / 2304 + (q * q * q * q) / 147456;
};
const freqOf = (deg: number) => F0 + ((F1 - F0) * (1 - Math.cos((deg * Math.PI) / 180))) / 2;
const degOf = (f: number) => (Math.acos(clamp(1 - (2 * (f - F0)) / (F1 - F0), -1, 1)) * 180) / Math.PI;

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

    // ---------------- scan state ----------------
    let axSeed = 3;
    const newAxion = () => 680 + 195 * mulberry32(axSeed * 977 + 5)();
    let fAx = newAxion();
    let deg = 0; // rod angle
    let dwell = 0; // s at the current rod angle
    let found = false;
    const covered: [number, number][] = [];
    const cover = (a: number, b: number) => {
      covered.push([a, b]);
      covered.sort((x, y) => x[0] - y[0]);
      const out: [number, number][] = [];
      for (const iv of covered) {
        const last = out[out.length - 1];
        if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
        else out.push([...iv] as [number, number]);
      }
      covered.length = 0;
      covered.push(...out);
    };
    const gam = (f: number) => f / Q_DRAWN; // FWHM, MHz
    const lor = (df: number, f: number) => 1 / (1 + ((2 * df) / gam(f)) ** 2);

    // ---------------- stage ----------------
    let state: St = 'magnet';
    let ts = 1e3;
    let clock = 0; // free-running time for a(t)
    const lv = { tint: 1, field: 0, ph: 0 };
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: { az: AZ0 - 0.35, polar: 1.25, radius: 5.4, target: [0, 0.8, 0] }, autoRotate: 0.04, tick: (dt) => tickFn(dt) });
    const { scene, c } = st;
    const narrow = () => st.size.w < 600;
    const disc = discTexture(THREE);
    const mkLine = (col: THREE.Color, op: number) => new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false });
    const mkFill = (col: THREE.Color, op: number) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });

    // magnet: inner and outer walls (cut open), end annuli, winding lines
    const magG = new THREE.Group();
    scene.add(magG);
    const magFill = mkFill(c.mix(0.5), dark ? 0.1 : 0.12);
    for (const r of [R_BORE, R_MAG]) magG.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, L_MAG, 48, 1, true, CUT0, CUTL), magFill));
    for (const s of [1, -1]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(R_BORE, R_MAG, 48, 1, CUT0 - Math.PI / 2, CUTL), magFill);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = (s * L_MAG) / 2;
      magG.add(ring);
    }
    {
      const pts: number[] = [];
      for (let k = 0; k <= 28; k++) arc(pts, R_MAG, -L_MAG / 2 + (L_MAG * k) / 28, CUT0, CUT0 + CUTL, 36);
      for (const r of [R_BORE, R_MAG]) for (const a of [CUT0, CUT0 + CUTL]) pts.push(r * Math.sin(a), L_MAG / 2, r * Math.cos(a), r * Math.sin(a), -L_MAG / 2, r * Math.cos(a));
      for (const a of [CUT0, CUT0 + CUTL]) for (const y of [L_MAG / 2, -L_MAG / 2]) pts.push(R_BORE * Math.sin(a), y, R_BORE * Math.cos(a), R_MAG * Math.sin(a), y, R_MAG * Math.cos(a));
      magG.add(segs(THREE, pts, mkLine(c.mix(0.5), 0.45)));
    }
    // insert (dashed outline)
    {
      const pts: number[] = [];
      for (const y of Y_INS) arc(pts, R_INS, y, 0, Math.PI * 2, 48);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        pts.push(R_INS * Math.sin(a), Y_INS[0], R_INS * Math.cos(a), R_INS * Math.sin(a), Y_INS[1], R_INS * Math.cos(a));
      }
      const l = segs(THREE, pts, new THREE.LineDashedMaterial({ color: c.mix(0.45), dashSize: 0.05, gapSize: 0.04, transparent: true, opacity: 0.6 }));
      l.computeLineDistances();
      scene.add(l);
    }
    // cavity: wall (cut open), end rims, interior tint
    const cavG = new THREE.Group();
    scene.add(cavG);
    const cavFill = mkFill(c.mix(dark ? 0.6 : 0.45), dark ? 0.14 : 0.16);
    cavG.add(new THREE.Mesh(new THREE.CylinderGeometry(R_CAV, R_CAV, CAV_L, 48, 1, true, CUT0, CUTL), cavFill));
    {
      const pts: number[] = [];
      for (const y of [CAV_L / 2, -CAV_L / 2]) arc(pts, R_CAV, y, 0, Math.PI * 2, 64);
      for (const a of [CUT0, CUT0 + CUTL]) pts.push(R_CAV * Math.sin(a), CAV_L / 2, R_CAV * Math.cos(a), R_CAV * Math.sin(a), -CAV_L / 2, R_CAV * Math.cos(a));
      cavG.add(segs(THREE, pts, mkLine(c.fg.clone(), 0.75)));
    }
    const tintMat = mkFill(c.accent.clone(), 0);
    const tint = new THREE.Mesh(new THREE.CylinderGeometry(R_CAV - 0.005, R_CAV - 0.005, CAV_L - 0.01, 40, 1, false), tintMat);
    cavG.add(tint);
    // rods and arms
    const rodMat = new THREE.MeshBasicMaterial({ color: c.accent });
    const rods = [0, 1].map(() => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(R_ROD, R_ROD, CAV_L - 0.04, 20), rodMat);
      cavG.add(m);
      return m;
    });
    const armGeo = new THREE.BufferGeometry();
    armGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3));
    const arms = new THREE.LineSegments(armGeo, mkLine(c.accent.clone(), 0.8));
    arms.frustumCulled = false;
    cavG.add(arms);
    // arms pivot at +-PIVOT along e1 (across the cut); angle 0 = rod at the wall, 180 = rod near the axis
    const e1: [number, number] = [Math.sin(AZ0 - Math.PI / 2), Math.cos(AZ0 - Math.PI / 2)];
    const e2: [number, number] = [Math.sin(AZ0), Math.cos(AZ0)];
    const rodPos = (k: number, d: number): [number, number] => {
      const sx = k === 0 ? 1 : -1;
      const a = (d * Math.PI) / 180;
      return [sx * (PIVOT + ARM * Math.cos(a)) * e1[0] + sx * ARM * Math.sin(a) * e2[0], sx * (PIVOT + ARM * Math.cos(a)) * e1[1] + sx * ARM * Math.sin(a) * e2[1]];
    };
    const placeRods = (d: number) => {
      const pa = armGeo.getAttribute('position') as THREE.BufferAttribute;
      rods.forEach((m, k) => {
        const [x, z] = rodPos(k, d);
        m.position.set(x, 0, z);
        const sx = k === 0 ? 1 : -1;
        const pv: V3 = [sx * PIVOT * e1[0], 0, sx * PIVOT * e1[1]];
        for (const [j, y] of [
          [0, CAV_L / 2 - 0.03],
          [1, -CAV_L / 2 + 0.03],
        ] as const) {
          pa.setXYZ(k * 4 + j * 2, pv[0], y, pv[2]);
          pa.setXYZ(k * 4 + j * 2 + 1, x, y, z);
        }
      });
      pa.needsUpdate = true;
    };

    // E-field arrows on the slice through the axis, facing the camera
    const NCOL = 9;
    const NROW = 3;
    const NA = NCOL * NROW;
    const shaft = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 6), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true }), NA);
    const head = new THREE.InstancedMesh(new THREE.ConeGeometry(0.013, 0.035, 10), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true }), NA);
    shaft.frustumCulled = head.frustumCulled = false;
    cavG.add(shaft, head);
    const right: [number, number] = [Math.cos(AZ0), -Math.sin(AZ0)];
    const m4 = new THREE.Matrix4();
    const qUp = new THREE.Quaternion();
    const qDn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI);
    const setField = (amp: number) => {
      let k = 0;
      for (let i = 0; i < NCOL; i++) {
        const r = -R_CAV * 0.88 + (2 * R_CAV * 0.88 * i) / (NCOL - 1);
        const prof = J0((2.405 * Math.abs(r)) / R_CAV);
        for (let j = 0; j < NROW; j++) {
          const yc = -0.3 + 0.3 * j;
          const len = 0.22 * prof * amp;
          const x = r * right[0];
          const z = r * right[1];
          const tiny = Math.abs(len) < 0.012;
          m4.compose(new THREE.Vector3(x, yc + len / 2, z), qUp, new THREE.Vector3(1, tiny ? 1e-4 : Math.abs(len), 1));
          shaft.setMatrixAt(k, m4);
          m4.compose(new THREE.Vector3(x, yc + len, z), len >= 0 ? qUp : qDn, new THREE.Vector3(1, 1, 1).multiplyScalar(tiny ? 1e-4 : 1));
          head.setMatrixAt(k, m4);
          k++;
        }
      }
      shaft.instanceMatrix.needsUpdate = true;
      head.instanceMatrix.needsUpdate = true;
    };

    // B lines in the bore
    const bG = new THREE.Group();
    scene.add(bG);
    const bMat = new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: 0.55 });
    const bLineMat = mkLine(c.fg.clone(), 0.4);
    {
      const pts: number[] = [];
      for (let i = 0; i < 6; i++) {
        const a = AZ0 + Math.PI / 2 + (i - 2.5) * 0.5;
        const r = 0.255;
        pts.push(r * Math.sin(a), -0.72, r * Math.cos(a), r * Math.sin(a), 0.72, r * Math.cos(a));
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.05, 10), bMat);
        cone.position.set(r * Math.sin(a), 0.74, r * Math.cos(a));
        bG.add(cone);
      }
      bG.add(segs(THREE, pts, bLineMat));
    }

    // amplifier chain (schematic): antenna probe, coax, boxes
    const chainG = new THREE.Group();
    scene.add(chainG);
    const boxFill = mkFill(c.mix(0.5), dark ? 0.18 : 0.12);
    const boxLine = mkLine(c.fg.clone(), 0.7);
    const box = (w: number, h: number, y: number, x = 0) => {
      const geo = new THREE.BoxGeometry(w, h, w);
      const m = new THREE.Mesh(geo, boxFill);
      m.position.set(x, y, 0);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), boxLine);
      e.position.copy(m.position);
      chainG.add(m, e);
    };
    box(0.12, 0.1, Y_JPA);
    box(0.12, 0.1, Y_HEMT);
    box(0.3, 0.18, Y_RX);
    const ANT: V3 = [0.12 * right[0], CAV_L / 2 - 0.12, 0.12 * right[1]];
    const path: V3[] = [ANT, [ANT[0], CAV_L / 2 + 0.08, ANT[2]], [0, CAV_L / 2 + 0.16, 0], [0, Y_JPA - 0.05, 0], [0, Y_JPA + 0.05, 0], [0, Y_HEMT - 0.05, 0], [0, Y_HEMT + 0.05, 0], [0, Y_RX - 0.09, 0]];
    {
      const pts: number[] = [];
      for (let i = 0; i < path.length - 1; i++) if (i !== 3 && i !== 5) pts.push(...path[i], ...path[i + 1]);
      chainG.add(segs(THREE, pts, mkLine(c.fg.clone(), 0.75)));
    }
    // photons travelling up the line
    const NPH = 24;
    const phGeo = new THREE.BufferGeometry();
    phGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NPH * 3), 3));
    const phMat = new THREE.PointsMaterial({ color: c.accent, size: 7, sizeAttenuation: false, map: disc, transparent: true, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending });
    const phPts = new THREE.Points(phGeo, phMat);
    phPts.frustumCulled = false;
    scene.add(phPts);
    const segLen = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1], p[2] - path[i][2]));
    const totLen = segLen.reduce((a, b) => a + b, 0);
    const along = (u: number): V3 => {
      let d = u * totLen;
      for (let i = 0; i < segLen.length; i++) {
        if (d <= segLen[i] || i === segLen.length - 1) {
          const f = clamp(d / segLen[i]);
          const a = path[i];
          const b = path[i + 1];
          return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
        }
        d -= segLen[i];
      }
      return path[path.length - 1];
    };
    const photonsPerS = (f: number) => P_W / (H_PLANCK * f * 1e6);
    const arrivals: number[] = [];
    {
      const r = mulberry32(41);
      let t = 0;
      const rate = photonsPerS(F_DEMO) / 6; // drawn 6x slower than real (still the same Poisson pattern)
      while (t < 60) {
        t += -Math.log(1 - r()) / rate;
        arrivals.push(t);
      }
    }

    // ---------------- HUD ----------------
    const hud = st.hud;
    const side = (r: number, y: number, s = 1): V3 => [r * Math.sin(AZ0 + s * (Math.PI / 2 - 0.1)), y, r * Math.cos(AZ0 + s * (Math.PI / 2 - 0.1))];
    const aMag = hud.anchor(L('magnetLbl'), side(R_MAG, -0.25, 1), { dx: 10 });
    const aCav = hud.anchor(L('cavityLbl'), side(R_CAV, -0.62, 1), { dx: 10, dy: 14 });
    const aRod = hud.anchor(L('rodLbl'), [0, CAV_L / 2, 0], { dx: 10, dy: -10, color: th.accent });
    const aB = hud.anchor(`B = ${f1(B_T)} T`, side(0.255, 0.8, 1), { dx: 8, mono: true });
    const aJpa = hud.anchor(L('jpa'), [0.06, Y_JPA, 0], { dx: 12 });
    const aHemt = hud.anchor(L('hemt'), [0.06, Y_HEMT, 0], { dx: 12 });
    const aRx = hud.anchor(L('rx'), [0.15, Y_RX, 0], { dx: 12 });
    const aIns = hud.anchor(L('insert'), side(R_INS, 2.1, -1), { dx: -10, align: 'right' });
    const aE = hud.anchor(L('eField'), side(R_CAV, 0.1, -1), { dx: -12, color: th.accent, align: 'right' });
    const aAnt = hud.anchor(L('antenna'), ANT, { dx: 10, dy: 8 });
    const allA = [aMag, aCav, aRod, aB, aJpa, aHemt, aRx, aIns, aE, aAnt];
    const hInfo = hud.fixed('left:14px;top:12px;line-height:1.5;white-space:normal;max-width:min(320px, 50%)');
    // phone layout of the HUD text: info line across the panel (one line, the figure controls start at y = 34 px), long labels wrap
    const layoutHud = () => {
      const n = narrow();
      hInfo.style.maxWidth = n ? 'calc(100% - 28px)' : 'min(320px, 50%)';
      // the amplifier label wraps only in "conversion" (in "magnet" it would run into the B label)
      for (const [a, w, on] of [
        [aE, 110, n],
        [aJpa, 120, n && state === 'conversion'],
      ] as const) {
        a.el.style.whiteSpace = on ? 'normal' : 'nowrap';
        a.el.style.width = on ? `${w}px` : '';
      }
      aE.el.style.textAlign = 'right';
      aCav.pos = n ? side(R_CAV, 0.1, 1) : side(R_CAV, -0.62, 1);
      aCav.dy = n ? 0 : 14;
    };
    const hNote = hud.fixed('left:14px;bottom:12px;line-height:1.4;white-space:normal;opacity:.8;max-width:calc(100% - 28px)');

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const sRod = ui.slider(L('ctlRod'), { min: 0, max: 180, step: 0.25, value: 0, format: (v) => `${f1(freqOf(v))} MHz` }, (v) => {
      deg = v;
      dwell = 0;
      autoUntil = -1;
      st.wake();
    });
    const bNew = ui.button(L('ctlNew'), () => {
      axSeed++;
      fAx = newAxion();
      found = false;
      covered.length = 0;
      dwell = 0;
      st.wake();
    });

    // ---------------- overlay ----------------
    const ov = createOverlay(ctx.container);
    const g = ov.g;
    const insetRect = (hh: number): Rect => {
      const w = st.size.w;
      const h = st.size.h;
      if (narrow()) return { x: 8, y: h - hh - 8, w: w - 16, h: hh };
      const ww = Math.min(340, w * 0.42);
      return { x: w - ww - 14, y: 64, w: ww, h: hh };
    };
    const aNow = () => (ctx.reducedMotion ? 1 : Math.cos(2 * Math.PI * 0.5 * clock));
    const drawTrace = (a: number) => {
      const R = insetRect(narrow() ? 118 : 150);
      inset(g, th, R, a);
      g.save();
      g.globalAlpha = a;
      const pr: Rect = { x: R.x + 12, y: R.y + 26, w: R.w - 24, h: R.h - 76 };
      const p = plot(g, ctx, pr, { min: 0, max: 1, ticks: [] }, { min: -1.2, max: 1.2, ticks: [] });
      p.axes();
      const ph = ctx.reducedMotion ? 0 : 0.5 * clock;
      p.curve((x) => Math.cos(2 * Math.PI * (4 * x - ph)), { color: th.accent, width: 1.5 }, 200);
      g.restore();
      say(g, L('aTrace'), R.x + 12, R.y + 13, { color: th.fg, alpha: 0.85 * a });
      say(g, L('time'), pr.x + pr.w, pr.y + pr.h + 10, { align: 'right', color: th.fg, alpha: 0.6 * a });
      say(g, `$\\nu = m_a c^2 / h$:  1 µeV ↔ ${f0(MHZ_PER_UEV)} MHz`, R.x + 12, R.y + R.h - 14, { color: th.fg, alpha: 0.9 * a, mono: false });
    };
    // noise for the spectrum (re-rolled every 0.25 s)
    const noiseRow = (k: number) => {
      const r = mulberry32(k * 7 + 1);
      return Array.from({ length: NB }, () => gaussian(r));
    };
    const drawSpectrum = (a: number, fc: number, fa: number, sig: number, roll: number, showCover: boolean) => {
      const R = insetRect(narrow() ? (showCover ? 150 : 124) : showCover ? 236 : 186);
      inset(g, th, R, a);
      g.save();
      g.globalAlpha = a;
      const pr: Rect = { x: R.x + 14, y: R.y + 28, w: R.w - 28, h: R.h - (showCover ? 104 : 70) };
      const p = plot(g, ctx, pr, { min: -WIN, max: WIN, ticks: [-10, 0, 10].map((v) => ({ v, label: v === 0 ? f1(fc) : (v > 0 ? '+' : '−') + f0(Math.abs(v)) })) }, { min: -0.3, max: 1.5, ticks: [] });
      p.axes();
      // cavity response (where the cavity listens)
      p.curve((x) => 0.4 + 0.8 * lor(x, fc), { color: th.fg, width: 1, alpha: 0.35, dash: [3, 3] }, 160);
      const nz = noiseRow(roll);
      const pts: [number, number][] = [];
      const binW = (2 * WIN) / NB;
      for (let i = 0; i < NB; i++) {
        const x = -WIN + (i + 0.5) * binW;
        const fBin = fc + x;
        const line = 0.6 * lor(fa - fc, fc) * Math.exp(-0.5 * ((fBin - fa) / 0.3) ** 2);
        pts.push([x, 0.4 + sig * nz[i] * 0.35 + line * SIG_K]);
      }
      p.path(pts, { color: th.accent, width: 1.4 });
      g.restore();
      if (!showCover) say(g, L('axLine'), p.X(fa - fc) + 8, p.Y(1.05), { color: th.accent, alpha: a });
      say(g, L('spectrum'), R.x + 14, R.y + 14, { color: th.fg, alpha: 0.85 * a });
      say(g, L('freqOff'), pr.x + pr.w, pr.y + pr.h + 26, { align: 'right', color: th.fg, alpha: 0.65 * a });
      if (showCover) {
        const cy = R.y + R.h - 22;
        const X = (f: number) => pr.x + ((f - F0) / (F1 - F0)) * pr.w;
        g.save();
        g.globalAlpha = 0.25 * a;
        g.fillStyle = th.fg;
        g.fillRect(pr.x, cy - 4, pr.w, 8);
        g.globalAlpha = 0.85 * a;
        g.fillStyle = th.accent;
        for (const [lo, hi] of covered) g.fillRect(X(lo), cy - 4, Math.max(1, X(hi) - X(lo)), 8);
        g.globalAlpha = a;
        g.strokeStyle = th.fg;
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(X(fc), cy - 8);
        g.lineTo(X(fc), cy + 8);
        g.stroke();
        if (found) {
          g.strokeStyle = th.accent;
          g.beginPath();
          g.arc(X(fAx), cy, 6, 0, Math.PI * 2);
          g.stroke();
        }
        g.restore();
        say(g, `${f0(F0)} MHz`, pr.x, cy - 14, { mono: true, color: th.fg, alpha: 0.65 * a });
        say(g, `${f0(F1)} MHz`, pr.x + pr.w, cy - 14, { mono: true, align: 'right', color: th.fg, alpha: 0.65 * a });
        say(g, narrow() ? L('coveredS') : L('covered'), pr.x + pr.w / 2, cy - 14, { align: 'center', color: th.fg, alpha: 0.75 * a });
      }
    };

    // ---------------- per-frame ----------------
    let autoUntil = -1;
    let lastInfo = '';
    const info = (html: string, note: string) => {
      const k = html + '|' + note;
      if (k === lastInfo) return;
      lastInfo = k;
      hInfo.innerHTML = html;
      hNote.textContent = note;
    };
    const fCav = () => (state === 'conversion' ? F_DEMO : state === 'tuning' ? freqOf(deg) : freqOf(degOf(700)));
    const noiseSig = () => (ctx.reducedMotion ? 0.12 : 1 / Math.sqrt(1 + dwell / 0.5));
    const update = () => {
      const fc = fCav();
      if (state === 'tuning') {
        if (ctx.reducedMotion) cover(fc - gam(fc) / 2, fc + gam(fc) / 2);
        // "heard": the line stands 5 sigma above the averaged noise
        if (!found && (ctx.reducedMotion || dwell > 1) && 0.6 * lor(fAx - fc, fc) * SIG_K > 5 * noiseSig() * 0.35) found = true;
      }
      const n = narrow();
      placeRods(state === 'conversion' ? degOf(F_DEMO) : state === 'tuning' ? deg : degOf(700));
      // a(t) tint and field
      const a = aNow();
      tintMat.opacity = (dark ? 0.16 : 0.12) * lv.tint * (0.5 + 0.5 * a);
      const onRes = state === 'tuning' ? lor(fAx - fc, fc) : 1;
      const build = state === 'conversion' ? (ctx.reducedMotion ? 1 : 1 - Math.exp(-ts / 1.2)) : 1;
      shaft.visible = head.visible = lv.field > 0.01;
      (shaft.material as THREE.MeshBasicMaterial).opacity = lv.field;
      (head.material as THREE.MeshBasicMaterial).opacity = lv.field;
      setField(a * build * (state === 'tuning' ? Math.max(0.06, onRes) : 1));
      bG.visible = state === 'magnet';
      // photons
      const pa = phGeo.getAttribute('position') as THREE.BufferAttribute;
      let np = 0;
      if (state === 'conversion' || (state === 'tuning' && onRes > 0.3)) {
        const tt = ctx.reducedMotion ? 6 : (state === 'conversion' ? ts : clock) % 58;
        for (const t0 of arrivals) {
          const u = (tt - t0) / 2.4;
          if (u < 0 || u > 1 || np >= NPH) continue;
          pa.setXYZ(np++, ...along(u));
        }
      }
      for (let i = np; i < NPH; i++) pa.setXYZ(i, 0, -99, 0);
      pa.needsUpdate = true;
      phMat.opacity = state === 'conversion' ? smooth(0.6, 1.2, ts) : clamp(onRes);
      // labels
      for (const x of allA) x.alpha = 0;
      aRod.pos = [rods[0].position.x, CAV_L / 2, rods[0].position.z];
      aMag.el.textContent = n ? L('magnetLblS') : L('magnetLbl');
      aCav.el.textContent = n ? L('cavityLblS') : L('cavityLbl');
      if (state === 'magnet') {
        for (const x of [aMag, aCav, aB, aJpa]) x.alpha = 1;
        aHemt.alpha = aRx.alpha = n ? 0 : 1;
        aIns.alpha = n ? 0 : 1;
        aRod.alpha = n ? 0 : 1;
        info(`ADMX · B = ${f1(B_T)} T · ${L('cavT')} ${f0(T_CAV)} mK`, L('noteMagnet'));
      } else if (state === 'conversion') {
        aE.alpha = smooth(0.8, 1.4, ts);
        aAnt.alpha = n ? 0 : 1;
        aJpa.alpha = 1;
        info(`${L('assume')} ${f0(F_DEMO)} MHz ↔ ${f2(F_DEMO / MHZ_PER_UEV)} µeV<br>P ≈ 10⁻²³ W = ${f0(photonsPerS(F_DEMO))} ${L('photonsPerSec')}`, L('noteConv'));
      } else {
        aRod.alpha = n ? 0 : 1;
        const heard = `<b>${L('heard')} ${f1(fAx)} MHz ↔ ${f2(fAx / MHZ_PER_UEV)} µeV</b>`;
        const tuned = `${L('cavF')} ${f1(fc)} MHz ↔ ${f2(fc / MHZ_PER_UEV)} µeV`;
        // phone: one line only (the rod slider sits right below it), the heard line replaces the tuned one
        info(n ? (found ? heard : tuned) : `${tuned}${found ? `<br>${heard}` : ''}`, L('noteTune'));
      }
      // insets
      ov.begin(st.size.w, st.size.h);
      if (state === 'magnet') drawTrace(1);
      else if (state === 'conversion') drawSpectrum(smooth(0.6, 1.2, ts), F_DEMO, F_DEMO, 0.2, Math.floor(ts * 4), false);
      else {
        drawSpectrum(1, fc, fAx, noiseSig(), Math.floor(clock * 4), true);
      }
    };

    tickFn = (dt) => {
      if (dt > 0) {
        ts += dt;
        clock += dt;
      }
      const tg = { tint: state === 'magnet' ? 1 : 0, field: state === 'magnet' ? 0 : 1, ph: 1 };
      let moving = false;
      for (const k of Object.keys(tg) as (keyof typeof tg)[]) {
        lv[k] = dt > 0 ? approach(lv[k], tg[k], dt, 0.35) : tg[k];
        if (Math.abs(lv[k] - tg[k]) > 1e-3) moving = true;
      }
      if (state === 'tuning') {
        if (autoUntil > 0 && ts < autoUntil) {
          // automatic sweep 580 -> 650 MHz: the start of a real scan, nothing there
          deg = degOf(F0 + (F_DEMO - F0) * clamp(ts / autoUntil));
          sRod.set(deg);
          cover(freqOf(deg) - gam(freqOf(deg)) / 2, freqOf(deg) + gam(freqOf(deg)) / 2);
          dwell = 0;
        } else {
          dwell += dt;
          if (dwell > 0.6) {
            const fc = freqOf(deg);
            cover(fc - gam(fc) / 2, fc + gam(fc) / 2);
          }
        }
      }
      update();
      const live = state === 'magnet' || state === 'conversion' || (state === 'tuning' && (ts < autoUntil + 0.5 || dwell < 8));
      return !ctx.reducedMotion && (moving || live);
    };

    const pose = (s: St): OrbitPose => {
      const n = narrow();
      const shift = (p: OrbitPose): OrbitPose => {
        // insets: top-right on wide panels (move the apparatus left), bottom band on phones (move it up)
        const rx = Math.cos(p.az);
        const rz = -Math.sin(p.az);
        const k = n ? 0 : 0.16 * p.radius;
        return { ...p, target: [p.target[0] + k * rx, p.target[1] - (n ? 0.14 * p.radius : 0), p.target[2] + k * rz] };
      };
      if (s === 'magnet') return shift({ az: AZ0 - 0.35, polar: 1.28, radius: n ? 5.6 : 4.8, target: [0, 0.95, 0] });
      if (s === 'conversion') return shift({ az: AZ0 - 0.3, polar: 1.3, radius: n ? 4.9 : 3.2, target: [0, n ? 0.65 : 0.35, 0] });
      return shift({ az: AZ0 - 0.25, polar: 0.82, radius: n ? 3.4 : 2.3, target: [0, n ? 0.1 : 0.1, 0] });
    };
    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      if (immediate || ctx.reducedMotion) {
        lv.tint = s === 'magnet' ? 1 : 0;
        lv.field = s === 'magnet' ? 0 : 1;
      }
      if (s === 'tuning') {
        if (immediate || ctx.reducedMotion) {
          deg = degOf(F_DEMO);
          cover(F0, F_DEMO + gam(F_DEMO) / 2);
          autoUntil = -1;
        } else {
          covered.length = 0;
          autoUntil = 5;
        }
        sRod.set(deg);
        dwell = 0;
      }
      ui.only(s === 'tuning' ? [sRod, bNew] : []);
      layoutHud();
      hNote.style.bottom = !narrow() && s === 'tuning' ? '52px' : '12px';
      st.orbit.goTo(pose(s), immediate);
      lastInfo = '';
      update();
      st.render();
      st.wake();
    };
    layoutHud();
    apply('magnet', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        hNote.style.bottom = !narrow() && state === 'tuning' ? '52px' : '12px';
        hNote.style.display = narrow() ? 'none' : '';
        layoutHud();
        if (!st.orbit.dragged) st.orbit.goTo(pose(state), true);
        update();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ov.dispose();
        disc.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
