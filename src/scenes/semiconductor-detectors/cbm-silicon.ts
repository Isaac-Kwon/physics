/**
 * sc.cbm-silicon — CBM at FAIR: MVD (4 MAPS stations, in vacuum) and STS (8 double-sided strip stations in a dipole) as a
 * rotatable 3D figure. z along the beam, x = bending plane, y = field direction (B along -y, so positive charges bend to +x).
 * 1 scene unit = 10 cm. Geometry: _sc7c-util.ts (stations sized to the 2.5 deg - 25 deg acceptance, ladders of 1.4 cm (MVD) or
 * 6.2 cm (STS) wide sensors drawn as instanced rectangles; dipole yoke and coils schematic).
 *  Tracks in the field: x(z) = slope (z - z0) + q * 0.3 B dz^2 / (2 p) * 100 (z in cm, dz in m, p in GeV/c, B in T), kicked
 *  straight after z = 105 cm: the formula of the 2D figure (B = 1 T over z = 25 ... 105 cm).
 *  mvd  one collision: primaries, then a Lambda -> p pi- decay displaced from the target (2 cm; the real c tau = 7.9 cm, so the
 *       decay is drawn closer than typical) and the hits of both daughters on the four MAPS stations.
 *  sts  five consecutive collisions at the chosen rate (1 or 10 MHz, exponential gaps) through the same detector: first all
 *       hits grey (what you would see without time information), then hits coloured by their time stamp (event time + flight
 *       time + 5 ns Gaussian jitter, as in the 2D figure), then a clock sweeps through the window and lights hits in time order;
 *       finally the collision with the Lambda stays bright.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { gaussian, mulberry32 } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { dprCap } from '../../lib/device';
import { interpolateViridis } from '../neutrinos/_n2-common';
import { CBM_HALF_APERTURE, CBM_MVD_Z, CBM_STS_Z, CBM_TAN_MAX, CBM_TAN_MIN, seg01 } from './_sc7c-util';

const STATES = ['mvd', 'sts'] as const;
type St = (typeof STATES)[number];
const B_FIELD = 1; // T
const Z_B = 25; // cm
const Z_B_END = 105;
const Z_DV = 2; // cm
const Z_END = 125;
const SIGMA_T = 5; // ns
const N_EV = 5;
const HI = 2;
const KC = 0.1; // cm -> scene units
const MVD_COL = 1.4; // cm, sensor column width (schematic)
const STS_COL = 6.2;

const POSES: Record<St, OrbitPose> = {
  mvd: { az: -1.4, polar: 0.7, radius: 5.4, target: [0, 0, 1.1] },
  sts: { az: -1.4, polar: 0.62, radius: 21, target: [0, 0, 5.8] },
};

interface Trk {
  sx: number;
  sy: number;
  p: number;
  q: number;
  z0: number;
  x0: number;
  y0: number;
  kind: 'prim' | 'proton' | 'pion';
}
interface Hit {
  x: number;
  y: number;
  z: number;
  t: number;
  trk: number;
  ev: number;
}
interface Ev {
  t0: number;
  trks: Trk[];
  pts: V3[][]; // sampled polylines (scene units)
  hits: Hit[];
  lam: boolean;
}

const stationHalf = (z: number, mvd: boolean) => (mvd ? Math.max(2.5, z * CBM_TAN_MAX) : z * CBM_TAN_MAX);
const stationHole = (z: number, mvd: boolean) => (mvd ? 0.55 + (0.05 * z) / 5 : Math.max(1.2, z * CBM_TAN_MIN));

/** Lateral deflection (cm) in the dipole for a track born at z0 (the 2D figure's formula, without the straight part). */
const deflect = (t: Trk, z: number) => {
  if (z <= Z_B) return 0;
  const dz = (Math.min(z, Z_B_END) - Math.max(Z_B, t.z0)) / 100;
  if (dz <= 0) return 0;
  let d = t.q * (((0.3 * B_FIELD) * dz * dz) / (2 * t.p)) * 100;
  if (z > Z_B_END) d += t.q * ((0.3 * B_FIELD) / t.p) * dz * (z - Z_B_END);
  return d;
};
const xAt = (t: Trk, z: number) => t.x0 + t.sx * (z - t.z0) + deflect(t, z);
const yAt = (t: Trk, z: number) => t.y0 + t.sy * (z - t.z0);

const mod: SceneModule = {
  lightReady: true,
  states: STATES,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });

    let state: St = 'mvd';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let seed = 525;
    let rateMHz = 10;
    let narrow = false;
    let rf = 1;
    let busy = true;

    // ---------------- events
    let evs: Ev[] = [];
    let tSpan = 500;
    let gapsUnit: number[] = [];
    const build = () => {
      const rnd = mulberry32(seed);
      gapsUnit = Array.from({ length: N_EV }, () => 0.15 - 0.85 * Math.log(1 - rnd() * 0.999)); // mean 1, never below 0.15 (a pile-up this close would not be separable at 5 ns)
      evs = [];
      for (let e = 0; e < N_EV; e++) {
        const lam = e === HI;
        const trks: Trk[] = [];
        const nPrim = 8 + Math.floor(rnd() * 5);
        for (let i = 0; i < nPrim; i++) {
          const tan = Math.exp(Math.log(0.06) + rnd() * (Math.log(0.44) - Math.log(0.06)));
          const phi = rnd() * Math.PI * 2;
          trks.push({ sx: tan * Math.cos(phi), sy: tan * Math.sin(phi), p: 0.5 - Math.log(1 - rnd() * 0.95) * 1.4, q: rnd() < 0.5 ? 1 : -1, z0: 0, x0: 0, y0: 0, kind: 'prim' });
        }
        if (lam) {
          const sp = 0.075 + 0.01 * gaussian(rnd);
          const spy = 0.03 + 0.01 * gaussian(rnd);
          const sn = -0.045 + 0.01 * gaussian(rnd);
          const sny = -0.02 + 0.01 * gaussian(rnd);
          const pp = 2.2;
          const pn = 1.5;
          const xv = ((pp * sp + pn * sn) / (pp + pn)) * Z_DV;
          const yv = ((pp * spy + pn * sny) / (pp + pn)) * Z_DV;
          trks.push({ sx: sp, sy: spy, p: pp, q: 1, z0: Z_DV, x0: xv, y0: yv, kind: 'proton' });
          trks.push({ sx: sn, sy: sny, p: pn, q: -1, z0: Z_DV, x0: xv, y0: yv, kind: 'pion' });
        }
        evs.push({ t0: 0, trks, pts: [], hits: [], lam });
      }
      retime();
    };
    /** Event times from the unit gaps and the current rate; rebuild sampled tracks and hits. */
    const retime = () => {
      const spacing = 1000 / rateMHz; // ns
      let t = 0.1 * spacing + 20;
      const rnd = mulberry32(seed * 7 + 1);
      evs.forEach((ev, e) => {
        t += gapsUnit[e] * spacing * (e ? 1 : 0.3);
        ev.t0 = t;
        ev.pts = ev.trks.map((tr) => {
          const out: V3[] = [];
          const zs: number[] = [];
          for (let z = tr.z0; z < Z_END; z += 2.5) zs.push(z);
          zs.push(Z_END);
          for (const z of zs) out.push([xAt(tr, z) * KC, yAt(tr, z) * KC, z * KC]);
          return out;
        });
        ev.hits = [];
        ev.trks.forEach((tr, ti) => {
          for (const mvd of [true, false]) {
            for (const z of mvd ? CBM_MVD_Z : CBM_STS_Z) {
              if (z <= tr.z0) continue;
              const x = xAt(tr, z);
              const y = yAt(tr, z);
              const h = stationHalf(z, mvd);
              const r = stationHole(z, mvd);
              if (Math.abs(x) > h || Math.abs(y) > h) continue;
              if (Math.abs(x) < r && Math.abs(y) < r) continue;
              ev.hits.push({ x, y, z, t: ev.t0 + z / 30 + SIGMA_T * gaussian(rnd), trk: ti, ev: e });
            }
          }
        });
      });
      tSpan = Math.ceil((evs[N_EV - 1].t0 + 60) / 50) * 50;
    };
    build();

    // ---------------- stage
    const st = await createStage3D(ctx, THREE, {
      pose: POSES.mvd,
      autoRotate: 0.03,
      tick(dt) {
        ts += dt;
        update();
        return ts < 8 || busy;
      },
    });
    const { scene, c } = st;
    const hud = st.hud;
    const bgC = c.bg;
    const mute = c.mix(0.14);
    const neutral = c.mix(dark ? 0.62 : 0.55);
    const lut = Array.from({ length: 64 }, (_, i) => new THREE.Color(interpolateViridis(dark ? 0.12 + 0.88 * (i / 63) : 0.9 * (i / 63))));
    const tcol = (t: number) => lut[Math.round(Math.min(1, Math.max(0, t / tSpan)) * 63)];

    // ---- static geometry
    const lineMat = (col: THREE.Color, o: number) => new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: o });
    // vacuum chamber (MVD)
    const chamber = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(14 * KC, 14 * KC, 23.7 * KC)), lineMat(c.mix(0.5), 0.55));
    chamber.position.set(0, 0, ((22.5 - 1.2) / 2) * KC);
    scene.add(chamber);
    // beam axis
    const axisG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, -3 * KC), new THREE.Vector3(0, 0, 130 * KC)]);
    const axis = new THREE.Line(axisG, new THREE.LineDashedMaterial({ color: c.mix(0.4), dashSize: 0.15, gapSize: 0.2, transparent: true, opacity: 0.6 }));
    axis.computeLineDistances();
    scene.add(axis);
    // target
    const target = new THREE.Mesh(new THREE.CylinderGeometry(0.7 * KC, 0.7 * KC, 0.2 * KC, 24), new THREE.MeshBasicMaterial({ color: c.accent2 }));
    target.rotation.x = Math.PI / 2;
    scene.add(target);
    // stations: ladders (columns of sensors) as instanced rectangles + outlines
    const rects: { x: number; y: number; z: number; w: number; h: number; mvd: boolean }[] = [];
    const outline: number[] = [];
    const addStation = (z: number, mvd: boolean) => {
      const h = stationHalf(z, mvd);
      const r = stationHole(z, mvd);
      const wc = mvd ? MVD_COL : STS_COL;
      const n = Math.max(1, Math.ceil((2 * h) / wc));
      const w = (2 * h) / n;
      for (let i = 0; i < n; i++) {
        const x0 = -h + i * w;
        const x1 = x0 + w;
        const gx = w * 0.04;
        const overl = x1 > -r && x0 < r;
        const cut = (ya: number, yb: number) => rects.push({ x: (x0 + x1) / 2, y: (ya + yb) / 2, z, w: w - gx, h: yb - ya - gx, mvd });
        if (overl) {
          cut(r, h);
          cut(-h, -r);
        } else cut(-h, h);
      }
      const sq = (hh: number) => [-hh, -hh, hh, -hh, hh, -hh, hh, hh, hh, hh, -hh, hh, -hh, hh, -hh, -hh];
      for (const [hh] of [[h], [r]] as number[][]) {
        const s = sq(hh);
        for (let i = 0; i < s.length; i += 4) outline.push(s[i] * KC, s[i + 1] * KC, z * KC, s[i + 2] * KC, s[i + 3] * KC, z * KC);
      }
    };
    CBM_MVD_Z.forEach((z) => addStation(z, true));
    CBM_STS_Z.forEach((z) => addStation(z, false));
    const planeGeo = new THREE.PlaneGeometry(1, 1);
    const ladderMat = new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: dark ? 0.16 : 0.12, side: THREE.DoubleSide, depthWrite: false });
    const ladders = new THREE.InstancedMesh(planeGeo, ladderMat, rects.length);
    ladders.frustumCulled = false;
    const m4 = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const one = new THREE.Vector3();
    const pos = new THREE.Vector3();
    rects.forEach((r, i) => {
      pos.set(r.x * KC, r.y * KC, r.z * KC);
      one.set(r.w * KC, r.h * KC, 1);
      m4.compose(pos, q4.identity(), one);
      ladders.setMatrixAt(i, m4);
    });
    scene.add(ladders);
    const og = new THREE.BufferGeometry();
    og.setAttribute('position', new THREE.Float32BufferAttribute(outline, 3));
    scene.add(new THREE.LineSegments(og, lineMat(c.accent, 0.9)));

    // dipole: yoke (schematic box), two coils, field arrows
    const yokeLen = (Z_B_END - Z_B + 6) * KC;
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(260 * KC, 210 * KC, yokeLen), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: dark ? 0.04 : 0.035, depthWrite: false, side: THREE.DoubleSide }));
    yoke.position.set(0, 0, ((Z_B + Z_B_END) / 2) * KC);
    const yokeE = new THREE.LineSegments(new THREE.EdgesGeometry(yoke.geometry), lineMat(c.mix(0.45), 0.35));
    yokeE.position.copy(yoke.position);
    scene.add(yokeE);
    const coilPts: number[] = [];
    for (const sy of [1, -1])
      for (const inset of [0, 6]) {
        const xa = 95 - inset;
        const za0 = Z_B + 2 + inset;
        const za1 = Z_B_END - 2 - inset;
        const y = sy * (CBM_HALF_APERTURE + 4 + inset * 0.6);
        const corners = [[-xa, za0], [xa, za0], [xa, za1], [-xa, za1]];
        for (let i = 0; i < 4; i++) {
          const a = corners[i];
          const b = corners[(i + 1) % 4];
          coilPts.push(a[0] * KC, y * KC, a[1] * KC, b[0] * KC, y * KC, b[1] * KC);
        }
      }
    const coils = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(coilPts, 3)), lineMat(c.accent2, 0.4));
    scene.add(coils);
    const arrows: number[] = [];
    const coneGeo = new THREE.ConeGeometry(0.6 * KC, 2.4 * KC, 8);
    const cones = new THREE.InstancedMesh(coneGeo, new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.75 }), 12);
    let ci = 0;
    for (const ax of [-60, -20, 20, 60])
      for (const az of [42, 65, 88]) {
        arrows.push(ax * KC, 8 * KC, az * KC, ax * KC, -6 * KC, az * KC);
        pos.set(ax * KC, -7 * KC, az * KC);
        q4.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI); // cone tip +y -> -y
        m4.compose(pos, q4, one.set(1, 1, 1));
        cones.setMatrixAt(ci++, m4);
      }
    scene.add(cones);
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(arrows, 3)), lineMat(c.accent2, 0.7)));
    const magnet = new THREE.Group();
    void magnet;

    // ---- tracks (per-frame buffers) and hits
    const NMAX_TRK = evs.reduce((s, e) => s + e.trks.length, 0) + 40;
    const SEG_PER = Math.ceil((Z_END - 0) / 2.5) + 2;
    const trkPos = new Float32Array(NMAX_TRK * SEG_PER * 6);
    const trkCol = new Float32Array(NMAX_TRK * SEG_PER * 6);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(trkPos, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(trkCol, 3));
    const trkLines = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ vertexColors: true }));
    trkLines.frustumCulled = false;
    scene.add(trkLines);
    const MAX_HITS = 1600;
    const hitMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_HITS);
    hitMesh.frustumCulled = false;
    hitMesh.setColorAt(0, bgC);
    scene.add(hitMesh);
    // Lambda: neutral dashed flight line
    const dashGeo = new THREE.BufferGeometry();
    dashGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 6), 3));
    const dashes = new THREE.LineSegments(dashGeo, lineMat(c.fg, 0.9));
    dashes.frustumCulled = false;
    scene.add(dashes);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.35 * KC * 4, 0.35 * KC * 5.2, 24), new THREE.MeshBasicMaterial({ color: c.fg, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }));
    scene.add(ring);

    // ---------------- timeline inset (2D)
    const inset = document.createElement('canvas');
    inset.style.cssText = 'position:absolute;right:14px;bottom:14px;pointer-events:none;z-index:1;display:none';
    ctx.container.appendChild(inset);
    const drawInset = (clock: number, mixT: number, others: number) => {
      const w = narrow ? Math.min(300, ctx.container.clientWidth - 28) : 330;
      const h = narrow ? 74 : 86;
      const dpr = dprCap();
      if (inset.width !== Math.round(w * dpr) || inset.height !== Math.round(h * dpr)) {
        inset.width = Math.round(w * dpr);
        inset.height = Math.round(h * dpr);
        inset.style.width = `${w}px`;
        inset.style.height = `${h}px`;
      }
      const g = inset.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.fillStyle = th.bg;
      g.globalAlpha = 0.75;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
      const x0 = 10;
      const x1 = w - 12;
      const T = (t: number) => x0 + (t / tSpan) * (x1 - x0);
      const yAxis = h - 26;
      g.font = '11px ui-monospace, monospace';
      g.textAlign = 'left';
      g.fillStyle = th.fg;
      g.globalAlpha = 0.85;
      g.fillText(L('stream'), x0, 12);
      g.globalAlpha = 0.5;
      g.strokeStyle = th.fg;
      g.beginPath();
      g.moveTo(x0, yAxis);
      g.lineTo(x1, yAxis);
      g.stroke();
      const step = tSpan > 1500 ? 1000 : tSpan > 600 ? 200 : 100;
      g.textAlign = 'center';
      for (let t = 0; t <= tSpan; t += step) {
        g.beginPath();
        g.moveTo(T(t), yAxis);
        g.lineTo(T(t), yAxis + 4);
        g.stroke();
        g.fillText(f0(t), T(t), yAxis + 15);
      }
      g.textAlign = 'right';
      g.fillText('ns', x1, h - 2);
      // hit time stamps
      evs.forEach((ev, e) => {
        for (const ht of ev.hits) {
          const lit = ht.t <= clock;
          const col = tcol(ht.t);
          const base = mixT > 0.5 ? `#${col.getHexString()}` : th.fg;
          g.globalAlpha = (lit ? 0.9 : 0.12) * (e === HI ? 1 : 1 - 0.6 * others);
          g.strokeStyle = base;
          g.beginPath();
          const y = 18 + ((ht.z - 5) / 95) * (yAxis - 26);
          g.moveTo(T(ht.t), y - 2);
          g.lineTo(T(ht.t), y + 2);
          g.stroke();
        }
      });
      if (clock < tSpan) {
        g.globalAlpha = 0.9;
        g.strokeStyle = th.accent;
        g.beginPath();
        g.moveTo(T(clock), 16);
        g.lineTo(T(clock), yAxis);
        g.stroke();
      }
    };

    // ---------------- labels
    const aTarget = hud.anchor(L('target'), [0, 0, 0], { color: th.accent2, align: 'right', dx: -14, dy: 0 });
    const aVac = hud.anchor(L('vacuum'), [7 * KC, 7 * KC, 22 * KC], { align: 'right', dy: -8 });
    const aMvd = hud.anchor(L('stations'), [0, 9.3 * KC, 20 * KC], { color: th.accent, align: 'center', dy: -14 });
    const aDecay = hud.anchor(L('decay'), [0.2 * KC, 0.6 * KC, Z_DV * KC], { dx: 4, dy: 40 });
    const aP = hud.anchor('p', [0, 0, 0], { color: th.accent, mono: true, dx: 8, dy: -6 });
    const aPi = hud.anchor('π⁻', [0, 0, 0], { color: th.accent2, mono: true, dx: 8, dy: 8 });
    const aSts = hud.anchor(`STS: ${CBM_STS_Z.length} ${L('stsStations')}`, [0, 46.6 * KC, 100 * KC], { color: th.accent, align: 'center', dy: -14 });
    const aMvdS = hud.anchor('MVD', [0, 2.5 * KC, 12.5 * KC], { color: th.accent, align: 'center', dy: -12 });
    const aDip = hud.anchor(L('dipole'), [95 * KC, 74 * KC, 30 * KC], { color: th.accent2, dy: -12 });
    const hNote = hud.fixed('left:14px;top:10px;line-height:1.6;max-width:calc(100% - 28px);white-space:normal');
    const hClock = hud.fixed('right:14px;top:10px;text-align:right', true);

    // ---------------- controls
    const ui = createFigureControls(ctx, {
      onChange: () => {
        busy = true;
        update();
        st.render();
        st.wake();
      },
    });
    const ctlNew = ui.button(L('ctl.newEvent'), () => {
      seed += 1;
      build();
      replay();
    });
    const ctlRate = ui.choice(
      L('ctl.rate'),
      [
        { value: '1', label: '1 MHz' },
        { value: '10', label: '10 MHz' },
      ],
      '10',
      (v) => {
        rateMHz = Number(v);
        retime();
        replay();
      },
    );
    const replay = () => {
      ts = ctx.reducedMotion ? 1e3 : 0;
    };

    // ---------------- per-frame
    const tmpC = new THREE.Color();
    const dec = (n: number) => ctx.formatNumber(n, { maximumFractionDigits: 0 });
    let noteKey = '';
    function update() {
      const sts = state === 'sts';
      const T_GROW = 2.0;
      const mixT = sts ? seg01(ts, 2.0, 3.0) : 0;
      const dimAll = sts ? seg01(ts, 3.0, 3.4) : 0;
      const sweep = sts ? seg01(ts, 3.4, 6.4) : 1;
      const clock = sts ? (ts < 3.4 ? Infinity : sweep * (tSpan + 40) - 20) : Infinity;
      const others = sts ? seg01(ts, 6.5, 7.3) : 0;
      // fronts
      const frontOf = (tr: Trk) => {
        if (sts) return Math.min(Z_END, (ts / T_GROW) * Z_END);
        if (tr.kind === 'prim') return Math.min(Z_END, ts * 18);
        return Math.min(Z_END, tr.z0 + Math.max(0, ts - 2.6) * 18);
      };
      // tracks
      let n = 0;
      const visibleEv = (e: number) => sts || e === HI;
      evs.forEach((ev, e) => {
        if (!visibleEv(e)) return;
        const mu = e === HI ? 0 : others * 0.6;
        const tc = tcol(ev.t0);
        ev.trks.forEach((tr, ti) => {
          const pts = ev.pts[ti];
          const front = frontOf(tr) * KC;
          const base = tr.kind === 'prim' ? tmpC.copy(neutral).lerp(tc, mixT * 0.8) : tmpC.set(tr.kind === 'proton' ? th.accent : th.accent2);
          const col = new THREE.Color().copy(base).lerp(mute, mu + (tr.kind === 'prim' ? 0.35 : 0));
          if (tr.kind !== 'prim' && !sts && ts < 2.6) col.copy(bgC);
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i];
            let b = pts[i + 1];
            const o = n * 6;
            if (a[2] >= front) {
              trkPos.fill(0, o, o + 6);
            } else {
              if (b[2] > front) {
                const k = (front - a[2]) / (b[2] - a[2]);
                b = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, front];
              }
              trkPos[o] = a[0];
              trkPos[o + 1] = a[1];
              trkPos[o + 2] = a[2];
              trkPos[o + 3] = b[0];
              trkPos[o + 4] = b[1];
              trkPos[o + 5] = b[2];
            }
            trkCol[o] = trkCol[o + 3] = col.r;
            trkCol[o + 1] = trkCol[o + 4] = col.g;
            trkCol[o + 2] = trkCol[o + 5] = col.b;
            n++;
          }
        });
      });
      trkPos.fill(0, n * 6);
      tg.getAttribute('position').needsUpdate = true;
      tg.getAttribute('color').needsUpdate = true;
      tg.setDrawRange(0, n * 2);
      // hits
      const hr = state === 'mvd' ? 0.014 : 0.06;
      let k = 0;
      const lamT = evs[HI].trks;
      const pT = lamT.find((t) => t.kind === 'proton')!;
      const piT = lamT.find((t) => t.kind === 'pion')!;
      const pLoc: V3 = [xAt(pT, 21) * KC, yAt(pT, 21) * KC, 21 * KC];
      const piLoc: V3 = [xAt(piT, 14) * KC, yAt(piT, 14) * KC, 14 * KC];
      evs.forEach((ev, e) => {
        if (!visibleEv(e)) return;
        const mu = e === HI ? 0 : others * 0.6;
        for (const h of ev.hits) {
          const tr = ev.trks[h.trk];
          const shown = h.z <= frontOf(tr) && (state === 'sts' || h.z < 40 || e === HI);
          if (!shown || k >= MAX_HITS) continue;
          pos.set(h.x * KC, h.y * KC, h.z * KC);
          m4.compose(pos, q4.identity(), one.set(hr, hr, hr));
          hitMesh.setMatrixAt(k, m4);
          let col: THREE.Color;
          if (tr.kind === 'proton') col = tmpC.set(th.accent);
          else if (tr.kind === 'pion') col = tmpC.set(th.accent2);
          else col = tmpC.copy(neutral).lerp(tcol(h.t), mixT);
          const lit = clock === Infinity || h.t <= clock ? 1 : 1 - dimAll * 0.92;
          const cc = new THREE.Color().copy(col).lerp(mute, mu);
          hitMesh.setColorAt(k, cc.lerp(mute, 1 - lit));
          k++;
        }
      });
      hitMesh.count = k;
      hitMesh.instanceMatrix.needsUpdate = true;
      if (hitMesh.instanceColor) hitMesh.instanceColor.needsUpdate = true;
      // Lambda flight line and vertex ring
      const lam = evs[HI].trks.find((t) => t.kind === 'proton')!;
      const fl = sts ? 1 : seg01(ts, 0.6, 2.4);
      const da = dashGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < 10; i++) {
        const a = (i + 0.1) / 10;
        const b = (i + 0.7) / 10;
        da.setXYZ(2 * i, lam.x0 * a * KC, lam.y0 * a * KC, Z_DV * a * KC);
        da.setXYZ(2 * i + 1, lam.x0 * b * KC, lam.y0 * b * KC, Z_DV * b * KC);
      }
      da.needsUpdate = true;
      dashes.geometry.setDrawRange(0, Math.floor(fl * 10) * 2);
      (dashes.material as THREE.LineBasicMaterial).opacity = 0.9;
      ring.position.set(lam.x0 * KC, lam.y0 * KC, Z_DV * KC);
      ring.visible = sts ? ts > 1 : ts > 2.6;
      ring.scale.setScalar(sts ? 0.5 : 0.22);
      ring.lookAt(st.camera.position);
      // HUD
      const sm = state;
      aTarget.alpha = sm === 'mvd' ? 1 : 0;
      aVac.alpha = sm === 'mvd' && !narrow ? 1 : 0;
      aMvd.alpha = sm === 'mvd' ? 1 : 0;
      aDecay.alpha = sm === 'mvd' && ts > 3.2 ? 1 : 0;
      aP.alpha = sm === 'mvd' && ts > 3.6 ? 1 : 0;
      aPi.alpha = sm === 'mvd' && ts > 3.6 ? 1 : 0;
      aP.pos = pLoc;
      aPi.pos = piLoc;
      aSts.alpha = sm === 'sts' ? 1 : 0;
      aMvdS.alpha = sm === 'sts' && !narrow ? 1 : 0;
      aDip.alpha = sm === 'sts' ? 1 : 0;
      inset.style.display = sm === 'sts' ? 'block' : 'none';
      if (sm === 'sts') drawInset(clock === Infinity ? tSpan + 100 : clock, mixT, others);
      const gaps = evs.slice(1).map((e, i) => e.t0 - evs[i].t0);
      const key = `${sm}|${rateMHz}|${seed}`;
      if (key !== noteKey) {
        noteKey = key;
        aSts.el.textContent = narrow ? 'STS' : `STS: ${CBM_STS_Z.length} ${L('stsStations')}`;
        hNote.textContent =
          sm === 'mvd'
            ? narrow ? '' : L('noteMvd')
            : L('noteSts').replace('{n}', String(N_EV)).replace('{t}', dec(tSpan)).replace('{r}', String(rateMHz)).replace('{g}', dec(Math.min(...gaps))).replace('{j}', String(SIGMA_T));
      }
      hClock.textContent = sm === 'sts' && ts >= 3.4 ? `${narrow ? `${rateMHz} MHz · ` : ''}t = ${dec(Math.max(0, Math.min(clock, tSpan)))} ns` : sm === 'sts' ? (mixT > 0.5 ? L('byTime') : L('noTime')) : '';
      busy = ts < 8;
    }

    const poseFor = (s: St): OrbitPose => ({ ...POSES[s], radius: POSES[s].radius * rf, target: [...POSES[s].target] as V3 });
    const apply = (s: St, immediate: boolean) => {
      state = s;
      replay();
      ui.only(s === 'sts' ? [ctlNew, ctlRate] : [ctlNew]);
      st.orbit.goTo(poseFor(s), immediate);
      update();
      st.render();
      st.wake();
    };
    apply('mvd', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) {
          apply(s as St, opts.immediate);
        }
      },
      resize(w, h) {
        narrow = w < 520;
        noteKey = '';
        rf = Math.max(1, Math.min(1.8, 2.1 / (w / Math.max(1, h)) - 0.2));
        st.resize(w, h);
        ui.resize(w, h);
        hNote.style.top = narrow ? '' : '10px';
        hNote.style.display = narrow ? 'none' : '';
        hNote.style.maxWidth = narrow ? 'calc(100% - 28px)' : 'calc(100% - 200px)';
        hClock.style.top = narrow ? '34px' : '10px';
        hClock.style.right = narrow ? '150px' : '14px';
        inset.style.bottom = narrow ? '10px' : '14px';
        st.orbit.goTo(poseFor(state), false);
        update();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        inset.remove();
        st.dispose();
      },
    };
  },
};
export default mod;
