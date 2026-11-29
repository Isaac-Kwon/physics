/**
 * nu.neutrino-telescope — P9 walkthrough of IceCube, now a rotatable 3D figure (drag, or arrow keys when focused).
 * Geometry (km, y up, y = 0 at the middle of the instrumented volume): 86 strings on a 125 m triangular grid (a hexagon of
 * radius 5 steps with five corner strings trimmed, schematic), 60 optical modules per string 17 m apart between 1.45 and
 * 2.45 km depth (NU.ICECUBE_DEPTH_KM, NU.ICECUBE_STRINGS). An up-going muon at 55 degrees above the horizontal crosses the
 * detector at speed c (beta = 1). Cherenkov angle in ice: n = 1.32 -> 40.9 degrees (cos theta = 1/n).
 * Arrival time of the direct light at a module at longitudinal position z and perpendicular distance rho from the track:
 *   t = (z + rho tan(theta)) / c          (emission point z - rho / tan(theta), photon speed c/n)
 * i.e. the light front is a cone of half-angle 90 - theta behind the muon (drawn). Light seen A ~ exp(-rho / 80 m) / (20 m + rho)
 * (geometric spreading + absorption, relative units); a module "fires" if A > 3. Colour = arrival time (viridis), size = A.
 * Direction: a grid fit (azimuth, elevation, 2D offset) to the arrival times with 15 ns jitter added, minimising squared residuals.
 * Simplifications: no scattering of light in ice, no PMT noise, one muon, the corner strings of the real layout are idealised.
 * The last state is a not-to-scale sketch of the Earth as a filter.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp } from '../shared/canvas2d';
import { NU } from '../../data/neutrinos';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { interpolateViridis } from './_n2-common';

const STATES = ['lattice', 'muon', 'timing', 'direction', 'earth-shield'] as const;
type St = (typeof STATES)[number];
const C = 0.2998; // km/us
const N_ICE = 1.32;
const THETA = Math.acos(1 / N_ICE);
const TANT = Math.tan(THETA);
const NSEN = 60;
const DX = 0.125;
const D0 = NU.ICECUBE_DEPTH_KM.value as readonly [number, number];
const DMID = (D0[0] + D0[1]) / 2;
const SURF = DMID; // y of the ice surface (depth 0)
const ELEV = (55 * Math.PI) / 180;
const AZ = (28 * Math.PI) / 180;
const DIR: V3 = [Math.cos(ELEV) * Math.cos(AZ), Math.sin(ELEV), Math.cos(ELEV) * Math.sin(AZ)];
const Q: V3 = [-0.08, -0.04, 0.12];
const S_A = -1.15;
const S_B = 1.05;
const DUR = 7; // seconds of event replay
const A_ON = 3;

const POSES: Record<St, OrbitPose> = {
  lattice: { az: 0.75, polar: 1.32, radius: 5.4, target: [0, 0.55, 0] },
  muon: { az: 1.15, polar: 1.42, radius: 3.5, target: [0, 0, 0] },
  timing: { az: 2.35, polar: 1.32, radius: 3.5, target: [0, 0, 0] },
  direction: { az: -0.7, polar: 1.28, radius: 3.5, target: [0, 0, 0] },
  'earth-shield': { az: 0.5, polar: 1.4, radius: 27, target: [0, -4.5, 0] },
};

const dot3 = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const dirOf = (az: number, el: number): V3 => [Math.cos(el) * Math.cos(az), Math.sin(el), Math.cos(el) * Math.sin(az)];

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const narrow = () => st.size.w < 520;
    const rnd = mulberry32(86);

    // ---------- geometry ----------
    const strings: [number, number][] = [];
    for (let q = -5; q <= 5; q++)
      for (let r = -5; r <= 5; r++) {
        if (Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) > 5) continue;
        const corner = Math.abs(q) + Math.abs(r) + Math.abs(q + r) === 10;
        if (corner && !(q === 5 && r === -5)) continue; // 91 - 5 = 86
        strings.push([DX * (q + r / 2), DX * r * (Math.sqrt(3) / 2)]);
      }
    const NSTR = strings.length;
    const NDOM = NSTR * NSEN;
    const dom: { p: V3; t: number; A: number; on: boolean }[] = [];
    strings.forEach(([x, z]) => {
      for (let j = 0; j < NSEN; j++) {
        const d = D0[0] + (j * (D0[1] - D0[0])) / (NSEN - 1);
        const p: V3 = [x, DMID - d, z];
        const r: V3 = [p[0] - Q[0], p[1] - Q[1], p[2] - Q[2]];
        const zl = dot3(r, DIR);
        const rho = Math.hypot(r[0] - zl * DIR[0], r[1] - zl * DIR[1], r[2] - zl * DIR[2]);
        const A = Math.exp(-rho / 0.08) / (0.02 + rho);
        dom.push({ p, t: (zl + rho * TANT) / C, A, on: A > A_ON });
      }
    });
    const litIdx = dom.map((d, i) => (d.on ? i : -1)).filter((i) => i >= 0);
    const tMin = Math.min(...litIdx.map((i) => dom[i].t));
    const tMax = Math.max(...litIdx.map((i) => dom[i].t));
    const aMax = Math.max(...litIdx.map((i) => dom[i].A));
    const spanT = tMax - tMin;
    const tcA = S_A / C;
    const tcB = Math.max(tMax, S_B / C) + 0.3;
    const first = dom[litIdx.reduce((m, i) => (dom[i].t < dom[m].t ? i : m), litIdx[0])];
    const last = dom[litIdx.reduce((m, i) => (dom[i].t > dom[m].t ? i : m), litIdx[0])];

    // direction fit (lazy): grid over azimuth/elevation and a 2D offset, jittered times
    let fit: { az: number; el: number; p0: V3 } | null = null;
    const doFit = () => {
      const noisy = litIdx.map((i) => dom[i].t + gaussian(rnd) * 0.015);
      let best = { chi: 1e18, az: 0, el: 0, p0: Q };
      for (let az = 0; az < 360; az += 3)
        for (let el = 25; el <= 85; el += 2.5) {
          const a = (az * Math.PI) / 180;
          const e = (el * Math.PI) / 180;
          const d = dirOf(a, e);
          // two unit vectors perpendicular to d
          const u: V3 = (() => {
            const n = Math.hypot(d[2], d[0]) || 1;
            return [-d[2] / n, 0, d[0] / n];
          })();
          const v: V3 = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
          for (let ou = -0.15; ou <= 0.151; ou += 0.05)
            for (let ov = -0.15; ov <= 0.151; ov += 0.05) {
              const p0: V3 = [Q[0] + u[0] * ou + v[0] * ov, Q[1] + u[1] * ou + v[1] * ov, Q[2] + u[2] * ou + v[2] * ov];
              let mean = 0;
              const res: number[] = [];
              for (let k = 0; k < litIdx.length; k++) {
                const P = dom[litIdx[k]].p;
                const r: V3 = [P[0] - p0[0], P[1] - p0[1], P[2] - p0[2]];
                const zl = dot3(r, d);
                const rho = Math.hypot(r[0] - zl * d[0], r[1] - zl * d[1], r[2] - zl * d[2]);
                const x = noisy[k] - (zl + rho * TANT) / C;
                res.push(x);
                mean += x;
              }
              mean /= res.length;
              let chi = 0;
              for (const x of res) chi += (x - mean) ** 2;
              if (chi < best.chi) best = { chi, az: a, el: e, p0 };
            }
        }
      fit = { az: best.az, el: best.el, p0: best.p0 };
    };

    // ---------- three.js ----------
    let state: St = 'lattice';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    const st = await createStage3D(ctx, THREE, {
      pose: POSES.lattice,
      autoRotate: 0.07,
      tick(dt) {
        ts += dt;
        const run = state === 'muon' || state === 'timing';
        updateEvent();
        return run ? ts < DUR + 1 : state === 'direction' ? ts < 2.5 : false;
      },
    });
    const { scene, c } = st;
    const lut = Array.from({ length: 64 }, (_, i) => {
      const u = i / 63;
      return new THREE.Color(interpolateViridis(dark ? 0.12 + 0.88 * u : 0.9 * u));
    });
    const tcol = (t: number) => lut[Math.round(clamp((t - tMin) / spanT) * 63)];

    const root = new THREE.Group();
    scene.add(root);
    // strings: lines from the cable top to the bottom module; faint cable from the top module up to the surface
    const sp: number[] = [];
    const cp: number[] = [];
    strings.forEach(([x, z]) => {
      sp.push(x, DMID - D0[0], z, x, DMID - D0[1], z);
      cp.push(x, DMID - D0[0], z, x, SURF, z);
    });
    const lineMat = (k: number, op = 1) => new THREE.LineBasicMaterial({ color: c.mix(k), transparent: op < 1, opacity: op });
    const mkLines = (arr: number[], mat: THREE.Material) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
      return new THREE.LineSegments(g, mat);
    };
    const stringLines = mkLines(sp, lineMat(0.3));
    const cableLines = mkLines(cp, lineMat(0.2, 0.7));
    root.add(stringLines, cableLines);
    // ice surface outline
    const surf = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(0.82 * Math.cos((i / 64) * Math.PI * 2), SURF, 0.82 * Math.sin((i / 64) * Math.PI * 2)))),
      lineMat(0.45),
    );
    root.add(surf);
    // modules
    const geo = new THREE.SphereGeometry(1, 8, 6);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const mesh = new THREE.InstancedMesh(geo, mat, NDOM);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    root.add(mesh);
    const m4 = new THREE.Matrix4();
    const R_OFF = 0.0042;
    const setDom = (i: number, s: number, col: THREE.Color) => {
      m4.makeScale(s, s, s);
      m4.setPosition(dom[i].p[0], dom[i].p[1], dom[i].p[2]);
      mesh.setMatrixAt(i, m4);
      mesh.setColorAt(i, col);
    };
    const offCol = c.mix(0.42);
    for (let i = 0; i < NDOM; i++) setDom(i, R_OFF, offCol);

    // muon track, head, Cherenkov cone
    const trkGeo = new THREE.BufferGeometry();
    trkGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
    const trk = new THREE.Line(trkGeo, new THREE.LineBasicMaterial({ color: c.accent, transparent: true }));
    trk.frustumCulled = false;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8), new THREE.MeshBasicMaterial({ color: c.accent }));
    const CL = 0.42;
    const coneGeo = new THREE.ConeGeometry(CL / TANT, CL, 40, 1, true);
    coneGeo.translate(0, -CL / 2, 0);
    const cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.12 : 0.16, side: THREE.DoubleSide, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending }));
    const coneW = new THREE.LineSegments(new THREE.WireframeGeometry(coneGeo), new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.3 : 0.4 }));
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...DIR));
    cone.quaternion.copy(q);
    coneW.quaternion.copy(q);
    root.add(trk, head, cone, coneW);

    // fit arrow
    const arrowG = new THREE.Group();
    const arrowLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 1.3, 0)]), new THREE.LineBasicMaterial({ color: c.accent }));
    const arrowHead = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 16), new THREE.MeshBasicMaterial({ color: c.accent }));
    arrowHead.position.y = 1.3;
    arrowG.add(arrowLine, arrowHead);
    arrowG.visible = false;
    root.add(arrowG);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.004, 6, 28), new THREE.MeshBasicMaterial({ color: c.fg }));
    const ring2 = ring1.clone();
    root.add(ring1, ring2);
    ring1.visible = ring2.visible = false;

    // ---------- Earth-as-a-filter sketch (not to scale) ----------
    const earth = new THREE.Group();
    const RE = 6;
    const ECY = -0.5 - RE; // surface at y = -0.5
    earth.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(RE, 28, 18)), new THREE.LineBasicMaterial({ color: c.mix(0.4), transparent: true, opacity: 0.35 })).translateY(ECY));
    const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(0.9, 0.9, 0.9)), new THREE.LineBasicMaterial({ color: c.accent }));
    box.position.set(0, -1.2, 0);
    earth.add(box);
    const mk = (a: V3, b: V3, color: THREE.Color, dashed = false, head = true) => {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...b)]);
      const l = new THREE.Line(g, dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.3, gapSize: 0.22 }) : new THREE.LineBasicMaterial({ color }));
      if (dashed) l.computeLineDistances();
      earth.add(l);
      if (head) {
        const h = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.32, 12), new THREE.MeshBasicMaterial({ color }));
        const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
        h.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
        h.position.set(b[0], b[1], b[2]).addScaledVector(d, -0.16);
        earth.add(h);
      }
    };
    const grey = c.mix(0.6);
    [[-2.6, 0.3], [-1.2, -0.9], [1.4, 0.8], [3, -0.4]].forEach(([x, z]) => mk([x * 1.8, 5.5, z * 1.8], [x * 0.12, -0.75, z * 0.12], grey));
    const vtx: V3 = [0.25, -2.6, 0.2];
    mk([4.6, -10.8, 1.2], vtx, grey, true, false);
    mk(vtx, [0.1, -1.6, 0.1], c.accent, false, true);
    // a muon from the far side that stops in the Earth
    mk([-4.2, -11.5, -1], [-2.4, -7.6, -0.6], grey, false, false);
    const xs: V3 = [-2.4, -7.6, -0.6];
    mk([xs[0] - 0.22, xs[1] - 0.22, xs[2]], [xs[0] + 0.22, xs[1] + 0.22, xs[2]], c.fg, false, false);
    mk([xs[0] - 0.22, xs[1] + 0.22, xs[2]], [xs[0] + 0.22, xs[1] - 0.22, xs[2]], c.fg, false, false);
    earth.visible = false;
    scene.add(earth);

    // ---------- labels ----------
    const hud = st.hud;
    const aTop = hud.anchor(`${f2(D0[0])} km`, [DX * 5.2, DMID - D0[0], 0], { mono: true, dx: 6 });
    const aBot = hud.anchor(`${f2(D0[1])} km`, [DX * 5.2, DMID - D0[1], 0], { mono: true, dx: 6 });
    const aSurf = hud.anchor(L('surface'), [0.82, SURF, 0], { dx: 6 });
    const aMuon = hud.anchor(L('muon'), [Q[0] + DIR[0] * -0.9, Q[1] + DIR[1] * -0.9, Q[2] + DIR[2] * -0.9], { color: th.accent, dx: 10, dy: -6 });
    const aFirst = hud.anchor(L('first'), first.p, { dx: 10, dy: 12 });
    const aLast = hud.anchor(L('last'), last.p, { dx: 10, dy: -12 });
    const aE1 = hud.anchor(L('fromAbove'), [-3, 5, 0], { align: 'center' });
    const aE2 = hud.anchor(L('upMuon'), [vtx[0] + 0.4, vtx[1] + 0.5, vtx[2]], { color: th.accent, dx: 8 });
    const aE3 = hud.anchor(L('nuThrough'), [2.4, -6.8, 0.7], { dx: 8 });
    const aE4 = hud.anchor(L('stopped'), [xs[0] - 0.3, xs[1] - 0.4, xs[2]], { align: 'right' });
    const aE5 = hud.anchor(L('detector'), [0.6, -1.1, 0.5], { color: th.accent, dx: 8 });
    const aE6 = hud.anchor(L('earth'), [4.7, -5.5, 3.6], { dx: 6 });
    const hTitle = hud.fixed('left:14px;top:10px');
    const hClock = hud.fixed('right:14px;top:10px;text-align:right', true);
    const hNote = hud.fixed('left:14px;bottom:36px;opacity:.75;max-width:calc(100% - 170px);white-space:normal');
    const hBar = hud.fixed('right:14px;bottom:30px;width:128px;display:none');
    const grad = Array.from({ length: 10 }, (_, i) => `#${lut[Math.round((i / 9) * 63)].getHexString()}`).join(',');
    hBar.innerHTML = `<div style="font-size:12px;margin-bottom:3px;text-align:right">${L('arrival')}</div><div style="height:8px;background:linear-gradient(90deg,${grad})"></div><div style="display:flex;justify-content:space-between;font:11px var(--font-mono,monospace);margin-top:2px"><span>0</span><span>${f1(spanT)} µs</span></div>`;

    // ---------- per-frame update ----------
    const evClock = () => {
      if (state !== 'muon' && state !== 'timing') return state === 'direction' ? tcB : tcA - 1;
      const u = clamp(ts / DUR);
      return tcA + (tcB - tcA) * u;
    };
    let lastLabelState = '';
    function updateEvent() {
      const tc = evClock();
      const ev = state === 'muon' || state === 'timing';
      const sNow = clamp(C * tc, S_A, S_B);
      // modules: reset the lit ones to base, then paint
      for (const i of litIdx) {
        const d = dom[i];
        const age = tc - d.t;
        if (state === 'lattice' || state === 'earth-shield' || age < 0) {
          setDom(i, R_OFF, offCol);
          continue;
        }
        const big = state === 'muon' ? 0.009 : 0.006 + 0.014 * Math.sqrt(d.A / aMax);
        const fl = 1 + 1.4 * Math.exp(-age / 0.28);
        setDom(i, big * fl, state === 'muon' ? c.accent2 : tcol(d.t));
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      // muon
      const showTrk = ev;
      trk.visible = head.visible = showTrk;
      (trk.material as THREE.LineBasicMaterial).opacity = state === 'muon' ? 1 : 0.35;
      cone.visible = coneW.visible = state === 'muon';
      if (showTrk) {
        const pa = trkGeo.getAttribute('position') as THREE.BufferAttribute;
        pa.setXYZ(0, Q[0] + DIR[0] * S_A, Q[1] + DIR[1] * S_A, Q[2] + DIR[2] * S_A);
        pa.setXYZ(1, Q[0] + DIR[0] * sNow, Q[1] + DIR[1] * sNow, Q[2] + DIR[2] * sNow);
        pa.needsUpdate = true;
        head.position.set(Q[0] + DIR[0] * sNow, Q[1] + DIR[1] * sNow, Q[2] + DIR[2] * sNow);
        cone.position.copy(head.position);
        coneW.position.copy(head.position);
      }
      // fit
      const showFit = state === 'direction';
      arrowG.visible = ring1.visible = ring2.visible = showFit;
      if (showFit) {
        if (!fit) doFit();
        const f = fit!;
        const d = dirOf(f.az, f.el);
        arrowG.position.set(f.p0[0] - d[0] * 0.7, f.p0[1] - d[1] * 0.7, f.p0[2] - d[2] * 0.7);
        arrowG.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...d));
        ring1.position.set(...first.p);
        ring2.position.set(...last.p);
        ring1.lookAt(st.camera.position);
        ring2.lookAt(st.camera.position);
      }
      earth.visible = state === 'earth-shield';
      root.visible = state !== 'earth-shield';
      // HUD
      const nrw = narrow();
      aTop.alpha = aBot.alpha = aSurf.alpha = state === 'lattice' ? 1 : 0;
      aMuon.alpha = state === 'muon' ? 1 : 0;
      aFirst.alpha = aLast.alpha = showFit ? 1 : 0;
      [aE1, aE2, aE3, aE4, aE5, aE6].forEach((a, i) => (a.alpha = state === 'earth-shield' && (!nrw || i === 0 || i === 2) ? 1 : 0));
      if (lastLabelState !== state) {
        lastLabelState = state;
        hTitle.textContent = state === 'lattice' ? L('strings') : state === 'direction' ? '' : '';
        hNote.textContent = state === 'lattice' ? L('wholeNote') : state === 'direction' ? L('sizeNote') : state === 'earth-shield' ? L('sketchNote') : state === 'timing' ? L('colourNote') : L('muonNote');
        hBar.style.display = state === 'timing' || state === 'direction' ? 'block' : 'none';
      }
      if (showFit && fit) hTitle.textContent = `${L('fitDir')}: ${f1((fit.el * 180) / Math.PI)}° ${L('aboveH')}`;
      hClock.textContent = ev ? `t = ${f1(Math.max(0, tc - tMin))} µs` : '';
      void f0;
    }

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      st.orbit.goTo(POSES[s], immediate);
      updateEvent();
      st.render();
      st.wake();
    };
    apply('lattice', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        updateEvent();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose: () => st.dispose(),
    };
  },
};
export default mod;
