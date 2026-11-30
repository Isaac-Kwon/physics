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
 * Controls (wave 7, ring-sharpness and reconstruct): choice mu / e (reconstruct: which event the tank shows; ring-sharpness: which of
 *   the two tanks is highlighted and replayed) and "New event" (a new random vertex and direction, same physics, ring kept on the far
 *   wall; the whole light and the lit PMTs are recomputed). Leaving the state restores the canonical event of the step text.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp } from '../shared/canvas2d';
import { NU } from '../../data/neutrinos';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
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
    // ---------- physics data (recomputable: "New event" changes vertex and direction) ----------
    const basis = (d: V): [V, V] => {
      const a0: V = Math.abs(d[2]) > 0.99 ? [1, 0, 0] : [0, 0, 1];
      const u = norm(cross(a0, d));
      return [u, cross(d, u)];
    };
    let vtx: V = [VX, 0, 0];
    let dMu: V = [1, 0, 0];
    let evU: V = [0, 1, 0];
    let evV: V = [0, 0, 1];
    let isDefault = true;
    let mu: Seg[] = [];
    let el: Seg[] = [];
    const pmts: Pmt[] = [];
    const add = (p: V, n: V) => pmts.push({ p, n, Im: 0, Ie: 0, tm: 1e9, te: 1e9 });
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
    let litM: number[] = [];
    let litE: number[] = [];
    let nLit = 0;
    let nLitE = 0;
    let tEnd = 1;
    let tEndE = 1;
    let tMinM = 0;
    let tMinE = 0;
    let sigMu = 0;
    let sigEl = 0;
    const sigma = (key: 'Im' | 'Ie', thr: number) => {
      let n = 0;
      let s = 0;
      for (const q of pmts) {
        if (q.n[2] !== 0 || q[key] < thr) continue;
        const r: V = [q.p[0] - vtx[0], q.p[1] - vtx[1], q.p[2] - vtx[2]];
        const ang = (Math.acos(clamp(dotp(r, dMu) / Math.hypot(...r), -1, 1)) * 180) / Math.PI;
        s += (ang - THD) ** 2;
        n++;
      }
      return Math.sqrt(s / Math.max(1, n));
    };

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
    let raysMu: Ray[] = [];
    let raysEl: Ray[] = [];
    /** Vertex, direction and shower seed -> sub-tracks, light at every PMT, lit sets, rays, ring widths. */
    const compute = (v0: V, d0: V, seed: number) => {
      const rnd = mulberry32(seed);
      vtx = v0;
      dMu = d0;
      [evU, evV] = basis(d0);
      mu = [{ o: v0, d: d0, len: LTRK, w: 1 }];
      el = Array.from({ length: 6 }, () => {
        const a = gaussian(rnd) * 0.35; // ~20 degrees
        const b = gaussian(rnd) * 0.35;
        const dd = norm([0, 1, 2].map((k) => Math.cos(a) * Math.cos(b) * d0[k] + Math.sin(b) * evU[k] + Math.sin(a) * evV[k]) as V);
        return { o: v0, d: dd, len: 0.3 + rnd() * 0.9, w: 0.3 + rnd() * 0.5 };
      });
      for (const q of pmts) {
        const m = light(q.p, mu);
        const e = light(q.p, el);
        q.Im = m.I;
        q.Ie = e.I;
        q.tm = m.t;
        q.te = e.t;
      }
      litM = pmts.map((q, i) => (q.Im > 0.5 ? i : -1)).filter((i) => i >= 0);
      litE = pmts.map((q, i) => (q.Ie > 0.12 ? i : -1)).filter((i) => i >= 0);
      nLit = litM.length;
      nLitE = litE.length;
      tEnd = (litM.length ? Math.max(...litM.map((i) => pmts[i].tm)) : 50) + 4;
      tEndE = (litE.length ? Math.max(...litE.map((i) => pmts[i].te)) : 50) + 4;
      tMinM = litM.length ? Math.min(...litM.map((i) => pmts[i].tm)) : 0;
      tMinE = litE.length ? Math.min(...litE.map((i) => pmts[i].te)) : 0;
      sigMu = sigma('Im', 0.5);
      sigEl = sigma('Ie', 0.12);
      raysMu = makeRays(mu, 6, 36, 1);
      raysEl = makeRays(el, 2, 12, 1);
    };
    compute([VX, 0, 0], [1, 0, 0], 42);


    // ---------- three.js ----------
    let state: St = 'tank';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let sep = 0;
    let sepTarget = 0;
    let kind: 'mu' | 'e' = 'mu';
    let focus: 'mu' | 'e' | null = null; // ring-sharpness: the tank the reader picked (the other one is dimmed)
    let replay = false;
    const st = await createStage3D(ctx, THREE, {
      pose: POSES.tank,
      autoRotate: 0.05,
      tick(dt) {
        ts += dt;
        if (Math.abs(sep - sepTarget) > 1e-3) sep += (sepTarget - sep) * (1 - Math.exp(-dt / 0.5));
        else sep = sepTarget;
        update();
        return state === 'cone' || state === 'ring-sharpness' || replay ? ts < DUR + 0.5 : Math.abs(sep - sepTarget) > 1e-3;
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
      geos: THREE.BufferGeometry[];
      electron: boolean;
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
      // tracks (rebuilt by placeEvent)
      const tracks = new THREE.Group();
      g.add(tracks);
      return { g, mesh, rayLines, rays, tracks, geos: [], electron };
    };
    const tmat = new THREE.MeshBasicMaterial({ color: c.accent });
    const vtxMat = new THREE.MeshBasicMaterial({ color: c.fg });
    const vtxGeo = new THREE.SphereGeometry(0.35, 12, 8);
    const rebuildTracks = (t: Tank) => {
      t.tracks.clear();
      t.geos.splice(0).forEach((x) => x.dispose());
      const seg = (s: Seg, r: number) => {
        const geo = new THREE.CylinderGeometry(r, r, s.len, 8);
        t.geos.push(geo);
        const m = new THREE.Mesh(geo, tmat);
        const d = new THREE.Vector3(...P3(s.d));
        m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        m.position.copy(new THREE.Vector3(...P3(s.o)).addScaledVector(d, s.len / 2));
        t.tracks.add(m);
      };
      if (t.electron) el.forEach((s) => seg(s, 0.07));
      else seg(mu[0], 0.14);
      const v = new THREE.Mesh(vtxGeo, vtxMat);
      v.position.set(...P3(vtx));
      t.tracks.add(v);
    };
    const A = buildTank(raysMu, false);
    const B = buildTank(raysEl, true);
    B.g.visible = false;

    // neutrino line (dashed), reconstructed-direction arrow, ring centre cross: one group that follows tank A
    const evG = new THREE.Group();
    scene.add(evG);
    const vec = (p: V) => new THREE.Vector3(...P3(p));
    const setLine = (l: THREE.Line, a: V, b: V) => {
      l.geometry.dispose();
      l.geometry = new THREE.BufferGeometry().setFromPoints([vec(a), vec(b)]);
    };
    const nuLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: c.fg, dashSize: 1.2, gapSize: 0.9 }));
    evG.add(nuLine);
    const arrowG = new THREE.Group();
    arrowG.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 12, 0)]), new THREE.LineBasicMaterial({ color: c.accent })));
    const ah = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.6, 14), new THREE.MeshBasicMaterial({ color: c.accent }));
    ah.position.y = 12;
    arrowG.add(ah);
    evG.add(arrowG);
    // the ring centre: where the axis from the vertex meets the wall
    const cen = new THREE.Group();
    const cenMat = new THREE.LineBasicMaterial({ color: c.accent });
    const cenL = [new THREE.Line(new THREE.BufferGeometry(), cenMat), new THREE.Line(new THREE.BufferGeometry(), cenMat)];
    cen.add(...cenL);
    evG.add(cen);

    // ---------- labels ----------
    const hud = st.hud;
    const aNu = hud.anchor(L('nuLabel'), [0, 0, 0], { dx: 10, dy: -4 });
    const aMu = hud.anchor(L('muon'), [0, 0, 0], { color: th.accent, dx: 6, dy: -8 });
    const aVtx = hud.anchor(L('vertex'), [0, 0, 0], { dx: -8, dy: 14, align: 'right' });
    const aCen = hud.anchor(L('centre'), [0, 0, 0], { color: th.accent, dx: 8, dy: -6 });
    const aDir = hud.anchor(L('direction'), [0, 0, 0], { color: th.accent, dx: 8, dy: -8 });
    const aTh = hud.anchor(`θ = ${f0(THD)}°`, [0, 0, 0], { mono: true, dx: 6 });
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
    const setBar = (ns: number) => {
      hBar.innerHTML = `<div style="font-size:12px;margin-bottom:3px;text-align:right">${L('arrival')}</div><div style="height:8px;background:linear-gradient(90deg,${grad})"></div><div style="display:flex;justify-content:space-between;font:11px var(--font-mono,monospace);margin-top:2px"><span>0</span><span>${f0(ns)} ns</span></div>`;
    };
    setBar(tEnd - 4 - tMinM);

    // ---------- a new event: vertex, direction, light, tracks, labels ----------
    const AX3 = new THREE.Vector3(0, 1, 0);
    const a12 = (12 * Math.PI) / 180;
    const along = (o: V, d: V, t: number, d2?: V, t2 = 0): V => [0, 1, 2].map((k) => o[k] + d[k] * t + (d2 ? d2[k] * t2 : 0)) as V;
    const placeEvent = () => {
      const nuD = norm([0, 1, 2].map((k) => dMu[k] * Math.cos(a12) + evU[k] * Math.sin(a12)) as V);
      const nuStart = along(vtx, nuD, -(VX + R + 14) / Math.cos(a12));
      setLine(nuLine, nuStart, vtx);
      nuLine.computeLineDistances();
      arrowG.position.copy(vec(vtx));
      arrowG.quaternion.setFromUnitVectors(AX3, vec(dMu));
      const pc = along(vtx, dMu, wallHit(vtx, dMu) + 0.05);
      setLine(cenL[0], along(pc, evU, -1.4), along(pc, evU, 1.4));
      setLine(cenL[1], along(pc, evV, -1.4), along(pc, evV, 1.4));
      aNu.pos = P3(nuStart);
      aMu.pos = P3(along(vtx, dMu, LTRK + 0.6, evV, 1.2));
      aVtx.pos = P3(along(vtx, dMu, -1, evV, -1));
      aCen.pos = P3(along(pc, evV, 1.6));
      aDir.pos = P3(along(vtx, dMu, 12.5));
      aTh.pos = P3(along(vtx, dMu, 4.4, evV, 2.4));
      aSigM.el.textContent = `${L('sharpRing')}  σ = ${f1(sigMu)}°`;
      aSigE.el.textContent = `${L('fuzzyRing')}  σ = ${f1(sigEl)}°`;
      A.rays = raysMu;
      B.rays = raysEl;
      rebuildTracks(A);
      rebuildTracks(B);
      lastKey = '';
    };
    // seeded stream of events: ring axis kept on the side away from the camera, so the ring is on the far wall
    const evRnd = mulberry32(2711);
    const camAz = (POSES.reconstruct.az + POSES['ring-sharpness'].az) / 2;
    const camDir: V = [Math.sin(camAz), Math.cos(camAz), 0];
    const randomEvent = () => {
      let d: V = [1, 0, 0];
      for (let k = 0; k < 300; k++) {
        const cz = 2 * evRnd() - 1;
        const ph = 2 * Math.PI * evRnd();
        const sz = Math.sqrt(1 - cz * cz);
        d = [sz * Math.cos(ph), sz * Math.sin(ph), cz];
        if (Math.abs(cz) <= 0.5 && dotp(d, camDir) <= -0.5) break;
      }
      const rr = 9 * Math.sqrt(evRnd());
      const pp = 2 * Math.PI * evRnd();
      compute([rr * Math.cos(pp), rr * Math.sin(pp), (2 * evRnd() - 1) * 11], d, Math.floor(evRnd() * 1e9));
      isDefault = false;
      placeEvent();
    };
    const defaultEvent = () => {
      compute([VX, 0, 0], [1, 0, 0], 42);
      isDefault = true;
      placeEvent();
    };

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
    const tmpC = new THREE.Color();
    const paint = (t: Tank, idx: number[], clock: number, byTime: boolean, fade: number) => {
      const base = new THREE.Color();
      const electron = t.electron;
      const t0 = electron ? tMinE : tMinM;
      const t1 = (electron ? tEndE : tEnd) - 4;
      for (const i of idx) {
        const q = pmts[i];
        const tt = electron ? q.te : q.tm;
        if (tt > clock) {
          t.mesh.setColorAt(i, offCol);
          continue;
        }
        const lit = byTime ? litTime(tt, t0, t1) : base.copy(c.accent2);
        if (electron) tmpC.copy(offCol).lerp(lit, clamp(0.25 + 0.75 * q.Ie));
        else tmpC.copy(lit);
        if (fade > 0) tmpC.lerp(offCol, fade);
        t.mesh.setColorAt(i, tmpC);
      }
      if (t.mesh.instanceColor) t.mesh.instanceColor.needsUpdate = true;
    };
    let lastKey = '';
    function update() {
      const cmp = state === 'ring-sharpness';
      const recon = state === 'reconstruct';
      const eOnly = recon && kind === 'e'; // the tank shows the electron event instead of the muon one
      const play = state === 'cone' || cmp || replay;
      const frac = play ? clamp(ts / DUR) : 1;
      const early = state === 'tank' || state === 'interaction';
      const clockM = early ? -1 : frac * tEnd;
      const clockE = early ? -1 : frac * tEndE;
      A.g.position.set(0, 0, -SEP * sep);
      B.g.position.set(0, 0, SEP * sep);
      evG.position.copy(A.g.position);
      A.g.visible = !eOnly;
      B.g.visible = sep > 0.02 || cmp || eOnly;
      const rayOn = state === 'cone' || state === 'ring' || recon || cmp;
      setRays(A, clockM, rayOn && !eOnly, tEnd);
      setRays(B, clockE, cmp || eOnly, tEndE);
      if (A.g.visible) paint(A, litM, clockM, !cmp, cmp && focus === 'e' ? 0.6 : 0);
      if (B.g.visible) paint(B, litE, clockE, eOnly, cmp && focus === 'mu' ? 0.6 : 0);
      A.mesh.instanceColor!.needsUpdate = true;
      const showMu = state !== 'tank';
      A.tracks.visible = showMu;
      nuLine.visible = state === 'interaction' || state === 'cone' || state === 'ring' || recon;
      arrowG.visible = recon;
      cen.visible = recon;
      (A.rayLines.material as THREE.LineBasicMaterial).opacity = (dark ? 0.28 : 0.4) * (state === 'cone' || cmp ? 1 : 0.4);
      (B.rayLines.material as THREE.LineBasicMaterial).opacity = eOnly ? (dark ? 0.28 : 0.4) * 0.4 : (dark ? 0.28 : 0.4);
      // labels
      const sm = state;
      aNu.alpha = sm === 'interaction' ? 1 : 0;
      aMu.alpha = sm === 'interaction' ? 1 : 0;
      aVtx.alpha = sm === 'interaction' ? 1 : 0;
      aTh.alpha = sm === 'cone' && st.size.w >= 560 ? 1 : 0; // phones: the top text already says θ, the label sat on the ray fan
      aCen.alpha = recon ? 1 : 0;
      aDir.alpha = recon ? 1 : 0;
      aMuS.alpha = aSigM.alpha = cmp ? (focus === 'e' ? 0.45 : 1) : 0;
      aElS.alpha = aSigE.alpha = cmp ? (focus === 'mu' ? 0.45 : 1) : 0;
      const key = `${sm}|${kind}`;
      if (lastKey !== key) {
        lastKey = key;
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
        if (recon) hRows.innerHTML = `${L('dirRow')}: <b>${L('dirVal')}</b><br>${L('energyRow')}: <b>${f0(eOnly ? nLitE : nLit)} PMT</b><br>${L('idRow')}: <b>${eOnly ? `${L('fuzzy')} (σ = ${f1(sigEl)}°)` : `${L('sharp')} (σ = ${f1(sigMu)}°)`}</b>`;
        if (sm === 'ring-sharpness') hNote.textContent = L('sharpNote');
        (hBar as HTMLElement).style.display = sm === 'cone' || sm === 'ring' || recon ? 'block' : 'none';
        setBar(eOnly ? tEndE - 4 - tMinE : tEnd - 4 - tMinM);
      }
      // the control bar sits bottom-left on wide panels: lift the captions above it
      const lift = (cmp || recon) && st.size.w >= 600 ? '54px' : '36px';
      hRows.style.bottom = lift;
      hNote.style.bottom = lift;
      const cl = eOnly ? clockE : clockM;
      hClock.textContent = sm === 'cone' || sm === 'ring' || recon || cmp ? `t = ${f0(Math.max(0, Math.min(cl, eOnly ? tEndE : tEnd)))} ns` : '';
    }

    // ---------- in-figure controls (ring-sharpness, reconstruct) ----------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const restart = () => {
      replay = true;
      ts = ctx.reducedMotion ? 1e3 : 0;
      update();
      st.render();
    };
    const kindCtl = ui.choice(L('ctl.particle'), [{ value: 'mu' as const, label: 'μ' }, { value: 'e' as const, label: 'e' }], 'mu', (v) => {
      kind = v;
      if (state === 'ring-sharpness') focus = v;
      restart();
    });
    const againCtl = ui.button(L('ctl.newEvent'), () => {
      randomEvent();
      restart();
    });

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      sepTarget = s === 'ring-sharpness' ? 1 : 0;
      if (immediate || ctx.reducedMotion) sep = sepTarget;
      // every step shows the canonical event of its text; controls start from it
      if (!isDefault) defaultEvent();
      kind = 'mu';
      focus = null;
      replay = false;
      kindCtl.set('mu');
      ui.only(s === 'ring-sharpness' || s === 'reconstruct' ? [kindCtl, againCtl] : []);
      lastKey = '';
      st.orbit.goTo(POSES[s], immediate);
      update();
      st.render();
      st.wake();
    };
    placeEvent();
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
        ui.resize(w, h);
        update();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        discGeo.dispose();
        vtxGeo.dispose();
        [A, B].forEach((t) => t.geos.forEach((x) => x.dispose()));
        st.dispose();
      },
    };
  },
};
export default mod;
