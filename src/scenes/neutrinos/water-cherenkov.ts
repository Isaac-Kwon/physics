/**
 * nu.water-cherenkov — P9 walkthrough of Super-Kamiokande as a rotatable 3D figure (drag, or arrow keys when focused).
 * Tank: cylinder R = 16.9 m, half height 18.1 m (inner detector). A muon neutrino makes a muon at V = (4.5, 0, 0) m heading
 * along +x. Cherenkov angle cos(theta) = 1/(n beta), n = 1.33 (NU.WATER_INDEX), beta = 1 -> 41.2 degrees.
 *   rays     : from six emission points along the 3 m track, 36 rays each on the cone of half-angle theta; each ray stops at its
 *              true intersection with the cylinder; arrival time = s/c + n d/c, so the light front visibly sweeps the wall.
 *   PMTs     : every one (pitch 1.56 m, 1 disc ~ 1 PMT, ~2,300 shown) is lit if, seen from SOME point of the track, it sits at
 *              exactly theta from the track direction (angle range over the track +- 2 degrees); coloured by arrival time (viridis).
 *              Discs face the tank axis and are single-sided, so the near wall is see-through and only the far wall is seen.
 *   electron : 6 short sub-tracks fanned by ~20 degrees (shower) -> each makes its own ring, the sum is fuzzy (brightness = sum).
 * Ring width sigma shown is the measured spread of the lit PMTs' angles about theta, from the same data.
 * Simplifications: no scattering/absorption, no photon statistics, PMT acceptance uniform; the neutrino leaves no trace.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp } from '../shared/canvas2d';
import { NU } from '../../data/neutrinos';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { interpolateViridis } from './_n2-common';

const STATES = ['tank', 'interaction', 'cone', 'ring', 'reconstruct', 'ring-sharpness'] as const;
type St = (typeof STATES)[number];
const R = 16.9;
const H = 18.1;
const N_W = NU.WATER_INDEX.value as number;
const THETA = Math.acos(1 / N_W); // beta = 1
const THD = (THETA * 180) / Math.PI;
const C = 0.2998; // m/ns
const VX = 4.5;
const LTRK = 3;
const PITCH = 1.56;
const SEP = 21; // half distance between the two tanks in the comparison
const DUR = 5; // seconds of event replay

const POSES: Record<St, OrbitPose> = {
  tank: { az: -0.55, polar: 1.2, radius: 98, target: [0, 0, 0] },
  interaction: { az: -0.95, polar: 1.28, radius: 78, target: [0, 0, 0] },
  cone: { az: -1.25, polar: 1.3, radius: 84, target: [0, 0, 0] },
  ring: { az: -1.45, polar: 1.36, radius: 84, target: [0, 0, 0] },
  reconstruct: { az: -1.15, polar: 1.22, radius: 84, target: [0, 0, 0] },
  'ring-sharpness': { az: -1.55, polar: 1.36, radius: 118, target: [0, 0, 0] },
};

// physics coordinates (x, y, z with z the tank axis) -> three.js (x, z, y)
const P3 = (p: V3): V3 => [p[0], p[2], p[1]];
type V = V3;
interface Seg {
  o: V;
  d: V;
  len: number;
  w: number;
}
interface Pmt {
  p: V;
  n: V; // outward normal
  Im: number;
  Ie: number;
  tm: number;
  te: number;
}

const norm = (v: V): V => {
  const n = Math.hypot(...v);
  return [v[0] / n, v[1] / n, v[2] / n];
};
const dotp = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Intensity and arrival time at a PMT from a set of straight sub-tracks. */
function light(p: V, segs: Seg[]) {
  let I = 0;
  let tBest = 1e9;
  for (const sg of segs) {
    let lo = 1e9;
    let hi = -1e9;
    let best = 1e9;
    let bestErr = 1e9;
    for (let k = 0; k <= 6; k++) {
      const s = (sg.len * k) / 6;
      const x: V = [sg.o[0] + sg.d[0] * s, sg.o[1] + sg.d[1] * s, sg.o[2] + sg.d[2] * s];
      const r: V = [p[0] - x[0], p[1] - x[1], p[2] - x[2]];
      const dist = Math.hypot(...r);
      const ang = (Math.acos(clamp(dotp(r, sg.d) / dist, -1, 1)) * 180) / Math.PI;
      lo = Math.min(lo, ang);
      hi = Math.max(hi, ang);
      const err = Math.abs(ang - THD);
      if (err < bestErr) {
        bestErr = err;
        best = s / C + (N_W * dist) / C;
      }
    }
    if (THD >= lo - 2 && THD <= hi + 2) {
      I += sg.w;
      tBest = Math.min(tBest, best);
    }
  }
  return { I, t: tBest };
}

/** Distance along a ray from p (direction d, unit) to the cylinder wall (barrel or end caps). */
function wallHit(p: V, d: V) {
  let t = 1e9;
  const a = d[0] * d[0] + d[1] * d[1];
  if (a > 1e-12) {
    const b = 2 * (p[0] * d[0] + p[1] * d[1]);
    const c = p[0] * p[0] + p[1] * p[1] - R * R;
    t = Math.min(t, (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a));
  }
  if (d[2] > 1e-9) t = Math.min(t, (H - p[2]) / d[2]);
  if (d[2] < -1e-9) t = Math.min(t, (-H - p[2]) / d[2]);
  return t;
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
    const rnd = mulberry32(42);

    // ---------- physics data ----------
    const dMu: V = [1, 0, 0];
    const mu: Seg[] = [{ o: [VX, 0, 0], d: dMu, len: LTRK, w: 1 }];
    const el: Seg[] = Array.from({ length: 6 }, () => {
      const a = gaussian(rnd) * 0.35; // ~20 degrees
      const b = gaussian(rnd) * 0.35;
      return { o: [VX, 0, 0] as V, d: norm([Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a)]), len: 0.3 + rnd() * 0.9, w: 0.3 + rnd() * 0.5 };
    });
    const pmts: Pmt[] = [];
    const add = (p: V, n: V) => {
      const m = light(p, mu);
      const e = light(p, el);
      pmts.push({ p, n, Im: m.I, Ie: e.I, tm: m.t, te: e.t });
    };
    const nPhi = Math.round((2 * Math.PI * R) / PITCH);
    const nZ = Math.round((2 * H) / PITCH);
    for (let i = 0; i < nPhi; i++)
      for (let j = 0; j < nZ; j++) {
        const phi = ((i + 0.5) / nPhi) * 2 * Math.PI;
        add([R * Math.cos(phi), R * Math.sin(phi), -H + ((j + 0.5) / nZ) * 2 * H], [Math.cos(phi), Math.sin(phi), 0]);
      }
    for (const sgn of [1, -1])
      for (let x = -R; x <= R; x += PITCH)
        for (let y = -R; y <= R; y += PITCH) if (x * x + y * y < (R - 0.5) ** 2) add([x, y, sgn * H], [0, 0, sgn]);
    const litM = pmts.map((q, i) => (q.Im > 0.5 ? i : -1)).filter((i) => i >= 0);
    const litE = pmts.map((q, i) => (q.Ie > 0.12 ? i : -1)).filter((i) => i >= 0);
    const nLit = litM.length;
    const tEnd = Math.max(...litM.map((i) => pmts[i].tm)) + 4;
    const tEndE = Math.max(...litE.map((i) => pmts[i].te)) + 4;
    const tMinM = Math.min(...litM.map((i) => pmts[i].tm));
    const sigma = (key: 'Im' | 'Ie', thr: number) => {
      let n = 0;
      let s = 0;
      for (const q of pmts) {
        if (q.n[2] !== 0 || q[key] < thr) continue;
        const r: V = [q.p[0] - VX, q.p[1], q.p[2]];
        const ang = (Math.acos(dotp(r, dMu) / Math.hypot(...r)) * 180) / Math.PI;
        s += (ang - THD) ** 2;
        n++;
      }
      return Math.sqrt(s / Math.max(1, n));
    };
    const sigMu = sigma('Im', 0.5);
    const sigEl = sigma('Ie', 0.12);

    // rays: [origin, direction, distance to the wall, arrival time, weight]
    interface Ray {
      o: V;
      d: V;
      dist: number;
      t0: number; // emission time (ns)
      w: number;
    }
    const makeRays = (segs: Seg[], nEm: number, nAz: number, wScale: number) => {
      const out: Ray[] = [];
      for (const sg of segs) {
        const u0: V = Math.abs(sg.d[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        const u = norm(cross(sg.d, u0));
        const v = cross(sg.d, u);
        for (let e = 0; e < nEm; e++) {
          const s0 = nEm === 1 ? 0 : (sg.len * e) / (nEm - 1);
          const o: V = [sg.o[0] + sg.d[0] * s0, sg.o[1] + sg.d[1] * s0, sg.o[2] + sg.d[2] * s0];
          for (let a = 0; a < nAz; a++) {
            const ph = (a / nAz) * 2 * Math.PI;
            const d: V = [0, 1, 2].map((k) => sg.d[k] * Math.cos(THETA) + Math.sin(THETA) * (u[k] * Math.cos(ph) + v[k] * Math.sin(ph))) as V;
            out.push({ o, d, dist: wallHit(o, d), t0: s0 / C, w: sg.w * wScale });
          }
        }
      }
      return out;
    };
    const raysMu = makeRays(mu, 6, 36, 1);
    const raysEl = makeRays(el, 2, 12, 1);

    // ---------- three.js ----------
    let state: St = 'tank';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let sep = 0;
    let sepTarget = 0;
    const st = await createStage3D(ctx, THREE, {
      pose: POSES.tank,
      autoRotate: 0.05,
      tick(dt) {
        ts += dt;
        if (Math.abs(sep - sepTarget) > 1e-3) sep += (sepTarget - sep) * (1 - Math.exp(-dt / 0.5));
        else sep = sepTarget;
        update();
        return state === 'cone' || state === 'ring-sharpness' ? ts < DUR + 0.5 : Math.abs(sep - sepTarget) > 1e-3;
      },
    });
    const { scene, c } = st;
    const lut = Array.from({ length: 64 }, (_, i) => {
      const u = i / 63;
      return new THREE.Color(interpolateViridis(dark ? 0.12 + 0.88 * u : 0.9 * u));
    });
    const offCol = c.mix(dark ? 0.2 : 0.16);
    const litTime = (t: number, t0: number, t1: number) => lut[Math.round(clamp((t - t0) / (t1 - t0)) * 63)];

    interface Tank {
      g: THREE.Group;
      mesh: THREE.InstancedMesh;
      rayLines: THREE.LineSegments;
      rays: Ray[];
      tracks: THREE.Group;
    }
    const q4 = new THREE.Quaternion();
    const m4 = new THREE.Matrix4();
    const discGeo = new THREE.CircleGeometry(0.62, 10);
    const buildTank = (rays: Ray[], electron: boolean): Tank => {
      const g = new THREE.Group();
      scene.add(g);
      // outline: two rims and 16 verticals
      const pts: number[] = [];
      for (let i = 0; i < 64; i++) {
        const a0 = (i / 64) * Math.PI * 2;
        const a1 = ((i + 1) / 64) * Math.PI * 2;
        for (const y of [H, -H]) pts.push(R * Math.cos(a0), y, R * Math.sin(a0), R * Math.cos(a1), y, R * Math.sin(a1));
      }
      for (let i = 0; i < 16; i++) pts.push(R * Math.cos((i / 16) * Math.PI * 2), H, R * Math.sin((i / 16) * Math.PI * 2), R * Math.cos((i / 16) * Math.PI * 2), -H, R * Math.sin((i / 16) * Math.PI * 2));
      const og = new THREE.BufferGeometry();
      og.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.add(new THREE.LineSegments(og, new THREE.LineBasicMaterial({ color: c.mix(0.5) })));
      // PMT discs facing the axis (single-sided: the near wall is invisible from outside)
      const mesh = new THREE.InstancedMesh(discGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.FrontSide }), pmts.length);
      mesh.frustumCulled = false;
      pmts.forEach((q, i) => {
        const p3 = P3(q.p);
        const inward = P3([-q.n[0], -q.n[1], -q.n[2]]);
        q4.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...inward));
        m4.compose(new THREE.Vector3(...p3), q4, new THREE.Vector3(1, 1, 1));
        mesh.setMatrixAt(i, m4);
        mesh.setColorAt(i, offCol);
      });
      g.add(mesh);
      // light rays
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(rays.length * 6), 3));
      const rayLines = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.28 : 0.4 }));
      rayLines.frustumCulled = false;
      g.add(rayLines);
      // tracks
      const tracks = new THREE.Group();
      const tmat = new THREE.MeshBasicMaterial({ color: c.accent });
      const seg = (s: Seg, r: number) => {
        const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, s.len, 8), tmat);
        const d = new THREE.Vector3(...P3(s.d));
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        const o = new THREE.Vector3(...P3(s.o)).addScaledVector(d, s.len / 2);
        m.position.copy(o);
        tracks.add(m);
      };
      if (electron) el.forEach((s) => seg(s, 0.07));
      else seg(mu[0], 0.14);
      const vtx = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: c.fg }));
      vtx.position.set(...P3([VX, 0, 0]));
      tracks.add(vtx);
      g.add(tracks);
      return { g, mesh, rayLines, rays, tracks };
    };
    const A = buildTank(raysMu, false);
    const B = buildTank(raysEl, true);
    B.g.visible = false;

    // neutrino line (dashed), reconstructed-direction arrow, ring centre cross
    const nuStart: V = [-R - 14, -(VX + R + 14) * Math.tan((12 * Math.PI) / 180), 0];
    const nuG = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...P3(nuStart)), new THREE.Vector3(...P3([VX, 0, 0]))]);
    const nuLine = new THREE.Line(nuG, new THREE.LineDashedMaterial({ color: c.fg, dashSize: 1.2, gapSize: 0.9 }));
    nuLine.computeLineDistances();
    A.g.add(nuLine);
    const arrowG = new THREE.Group();
    arrowG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 12, 0)]), new THREE.LineBasicMaterial({ color: c.accent })));
    const ah = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.6, 14), new THREE.MeshBasicMaterial({ color: c.accent }));
    ah.position.y = 12;
    arrowG.add(ah);
    arrowG.position.set(...P3([VX, 0, 0]));
    arrowG.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0));
    A.g.add(arrowG);
    // rays' ring centre on the +x wall
    const cen = new THREE.Group();
    const cl = (a: V, b: V) => cen.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]), new THREE.LineBasicMaterial({ color: c.accent })));
    const wallX = ((): number => {
      // the axis from the vertex along +x meets the wall at x = R (y = z = 0)
      return R;
    })();
    cl([wallX + 0.05, -1.4, 0], [wallX + 0.05, 1.4, 0]);
    cl([wallX + 0.05, 0, -1.4], [wallX + 0.05, 0, 1.4]);
    A.g.add(cen);

    // ---------- labels ----------
    const hud = st.hud;
    const aNu = hud.anchor(L('nuLabel'), P3(nuStart), { dx: 10, dy: -4 });
    const aMu = hud.anchor(L('muon'), P3([VX + LTRK + 0.6, 0, 1.2]), { color: th.accent, dx: 6, dy: -8 });
    const aVtx = hud.anchor(L('vertex'), P3([VX - 1, 0, -1]), { dx: -8, dy: 14, align: 'right' });
    const aCen = hud.anchor(L('centre'), [R + 0.05, 1.6, 0], { color: th.accent, dx: 8, dy: -6 });
    const aDir = hud.anchor(L('direction'), P3([VX + 12.5, 0, 0]), { color: th.accent, dx: 8, dy: -8 });
    const aTh = hud.anchor(`θ = ${f0(THD)}°`, P3([VX + 4.4, 0, 2.4]), { mono: true, dx: 6 });
    const aMuS = hud.anchor(L('muonLike'), [0, H + 3, -SEP], { align: 'center' });
    const aElS = hud.anchor(L('electronLike'), [0, H + 3, SEP], { align: 'center' });
    const aSigM = hud.anchor(`${L('sharpRing')}  σ = ${f1(sigMu)}°`, [0, -H - 3.5, -SEP], { align: 'center', color: th.accent });
    const aSigE = hud.anchor(`${L('fuzzyRing')}  σ = ${f1(sigEl)}°`, [0, -H - 3.5, SEP], { align: 'center', color: th.accent });
    const hLines = hud.fixed('left:14px;top:10px;line-height:1.6');
    const hClock = hud.fixed('right:14px;top:10px;text-align:right', true);
    const hRows = hud.fixed('left:14px;bottom:36px;line-height:1.6');
    const hNote = hud.fixed('left:14px;bottom:36px;opacity:.8;max-width:calc(100% - 170px);white-space:normal');
    const grad = Array.from({ length: 10 }, (_, i) => `#${lut[Math.round((i / 9) * 63)].getHexString()}`).join(',');
    const hBar = hud.fixed('right:14px;bottom:30px;width:128px');
    hBar.innerHTML = `<div style="font-size:12px;margin-bottom:3px;text-align:right">${L('arrival')}</div><div style="height:8px;background:linear-gradient(90deg,${grad})"></div><div style="display:flex;justify-content:space-between;font:11px var(--font-mono,monospace);margin-top:2px"><span>0</span><span>${f0(tEnd - 4 - tMinM)} ns</span></div>`;

    // ---------- per-frame ----------
    const setRays = (t: Tank, clock: number, show: boolean, tEndLocal: number) => {
      t.rayLines.visible = show;
      if (!show) return;
      const pa = t.rayLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      t.rays.forEach((r, i) => {
        const reach = Math.min(r.dist, Math.max(0, (clock - r.t0) * (C / N_W)));
        const o = P3(r.o);
        const e = P3([r.o[0] + r.d[0] * reach, r.o[1] + r.d[1] * reach, r.o[2] + r.d[2] * reach]);
        pa.setXYZ(2 * i, ...o);
        pa.setXYZ(2 * i + 1, ...e);
      });
      pa.needsUpdate = true;
      void tEndLocal;
    };
    const paint = (t: Tank, idx: number[], clock: number, electron: boolean, byTime: boolean) => {
      const base = new THREE.Color();
      for (const i of idx) {
        const q = pmts[i];
        const tt = electron ? q.te : q.tm;
        if (tt > clock) {
          t.mesh.setColorAt(i, offCol);
          continue;
        }
        const lit = byTime ? litTime(tt, tMinM, tEnd - 4) : base.copy(c.accent2);
        if (electron) t.mesh.setColorAt(i, new THREE.Color().copy(offCol).lerp(lit, clamp(0.25 + 0.75 * q.Ie)));
        else t.mesh.setColorAt(i, lit);
      }
      if (t.mesh.instanceColor) t.mesh.instanceColor.needsUpdate = true;
    };
    let lastState = '';
    function update() {
      const cmp = state === 'ring-sharpness';
      const play = state === 'cone' || cmp;
      const frac = play ? clamp(ts / DUR) : 1;
      const clockM = state === 'tank' || state === 'interaction' ? -1 : frac * tEnd;
      const clockE = state === 'tank' || state === 'interaction' ? -1 : frac * tEndE;
      A.g.position.set(0, 0, -SEP * sep);
      B.g.position.set(0, 0, SEP * sep);
      B.g.visible = sep > 0.02 || cmp;
      const rayOn = state === 'cone' || state === 'ring' || state === 'reconstruct' || cmp;
      setRays(A, clockM, rayOn, tEnd);
      setRays(B, clockE, cmp, tEndE);
      paint(A, litM, clockM, false, !cmp);
      if (B.g.visible) paint(B, litE, clockE, true, false);
      A.mesh.instanceColor!.needsUpdate = true;
      const showMu = state !== 'tank';
      A.tracks.visible = showMu;
      nuLine.visible = state === 'interaction' || state === 'cone' || state === 'ring' || state === 'reconstruct';
      arrowG.visible = state === 'reconstruct';
      cen.visible = state === 'reconstruct';
      (A.rayLines.material as THREE.LineBasicMaterial).opacity = (dark ? 0.28 : 0.4) * (state === 'cone' || cmp ? 1 : 0.4);
      // labels
      const sm = state;
      aNu.alpha = sm === 'interaction' ? 1 : 0;
      aMu.alpha = sm === 'interaction' ? 1 : 0;
      aVtx.alpha = sm === 'interaction' ? 1 : 0;
      aTh.alpha = sm === 'cone' ? 1 : 0;
      aCen.alpha = sm === 'reconstruct' ? 1 : 0;
      aDir.alpha = sm === 'reconstruct' ? 1 : 0;
      [aMuS, aElS, aSigM, aSigE].forEach((a) => (a.alpha = cmp ? 1 : 0));
      if (lastState !== sm) {
        lastState = sm;
        hLines.innerHTML = '';
        hRows.innerHTML = '';
        hNote.textContent = '';
        if (sm === 'tank') {
          hLines.innerHTML = `${f0(NU.SUPERK_MASS_KT.value as number)} kt ${L('water')}<br>${f0(NU.SUPERK_PMT_COUNT.value as number)} ${L('pmts')}<br>${f1(NU.SUPERK_DEPTH_KM.value as number)} km ${L('rock')}`;
          hNote.textContent = L('discNote');
        }
        if (sm === 'cone') {
          hLines.innerHTML = `${L('slower')}<br><span style="font:11px var(--font-mono,monospace)">cos θ = 1 / (n β),  n = ${ctx.formatNumber(N_W, { minimumFractionDigits: 2 })},  β → 1<br>θ = ${f1(THD)}°</span>`;
          hNote.textContent = L('frontNote');
        }
        if (sm === 'ring') hNote.textContent = L('ringNote');
        if (sm === 'reconstruct') hRows.innerHTML = `${L('dirRow')}: <b>${L('dirVal')}</b><br>${L('energyRow')}: <b>${f0(nLit)} PMT</b><br>${L('idRow')}: <b>${L('sharp')} (σ = ${f1(sigMu)}°)</b>`;
        if (sm === 'ring-sharpness') hNote.textContent = L('sharpNote');
        (hBar as HTMLElement).style.display = sm === 'cone' || sm === 'ring' || sm === 'reconstruct' ? 'block' : 'none';
      }
      hClock.textContent = sm === 'cone' || sm === 'ring' || sm === 'reconstruct' || cmp ? `t = ${f0(Math.max(0, Math.min(clockM, tEnd)))} ns` : '';
    }

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      sepTarget = s === 'ring-sharpness' ? 1 : 0;
      if (immediate || ctx.reducedMotion) sep = sepTarget;
      st.orbit.goTo(POSES[s], immediate);
      update();
      st.render();
      st.wake();
    };
    apply('tank', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        // phones: lift the two ring-width labels clear of the caption below and stagger them so they do not touch
        const nrw = w < 520;
        aSigM.dy = nrw ? -12 : 0;
        aSigE.dy = nrw ? -34 : 0;
        update();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose: () => st.dispose(),
    };
  },
};
export default mod;
