/**
 * nu.kno — KNO, the Korea Neutrino Observatory: a PROPOSAL (not built, not under construction, as of 2025/2026), as one
 * rotatable 3D figure (wave 11, track W11-kno).
 *
 * States: proposal (map: J-PARC, Kamioka, the candidate mountains in Korea, the beam's off-axis angle on the ground) → beam (the
 * straight paths through the Earth to scale: 295 km to Kamioka, about 1,100 km to Korea, the beam axis leaving the ground in
 * the sea) → maxima (P(ν_μ→ν_e) against energy at both distances: first maximum at Kamioka, second near 0.7 GeV in Korea;
 * δ_CP, ν / ν̄ and the site change what each detector would see) → ordering (ν vs ν̄ ellipses: overlapping at Kamioka,
 * separated in Korea near its first maximum, ~2 GeV, where the matter effect is large) → detector (the mountain, 1,000 m of rock,
 * access tunnel, a Hyper-K-sized tank, Super-K beside it for scale) → event (a beam neutrino makes a ring of lit PMTs;
 * μ / e, new event) → beyond (cosmic muons through the tank at the real rates for 650 m and 1,000 m of rock, with the
 * study's numbers for solar and relic supernova neutrinos).
 *
 * Geometry and sources: _n11k-geo.ts (world in km, site in metres) and src/data/neutrinos.ts (KNO_*, JPARC_*, HYPERK_*).
 * Physics: _n11k-phys.ts (exact three-flavour oscillation of nu.long-baseline, schematic off-axis flux shape).
 * Drawn schematically / approximately (also said in the HUD notes): coastlines; the mountain's shape (height real); the beam
 * axis direction (fitted); the tank size (a copy of Hyper-K, as in the 2016–18 study — not a final design); one PMT disc
 * for about four PMTs, discs drawn larger than the PMTs; the event (no scattering, no photon statistics); neutrino dots fly out uniformly over a 3° cone around the axis (the real flux falls off with angle),
 * coloured by flavour probability at one energy.
 */
import * as THREE from 'three';
import { interpolateViridis } from 'd3-scale-chromatic';
import type { SceneModule } from '../shared/types';
import { clamp, mulberry32 } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { mathFontsReady, measureRich, splitWords } from '../shared/math-label';
import { NU } from '../../data/neutrinos';
import { createCamTween, createOverlay, createFader, otext, panel, segs, circlePts, instSpheres, setInst, sstep, v3, poisson } from './_n7a-common';
import { W, J, CEN, AXIS, ISLANDS, AXIS_OUT, LL, R, enu, sagOf, oaaContours, coastSegs, graticuleSegs, buildSite, pmtWall, SITE, tankY, HK_D, HK_H, SK_D, ID_R, ID_H2 } from './_n11k-geo';
import { pApp, table, maxE, fluxShape, RHO_JP, RHO_KR, type Ordering } from './_n11k-phys';

const STATES = ['proposal', 'beam', 'maxima', 'ordering', 'detector', 'event', 'beyond'] as const;
type St = (typeof STATES)[number];
type Site = 'bisul' | 'bohyun';

const D2R = Math.PI / 180;
const L_JP = NU.T2K_L_KM.value;
const SITE_L: Record<Site, number> = { bisul: (NU.KNO_BISUL.value as readonly number[])[0], bohyun: (NU.KNO_BOHYUN.value as readonly number[])[0] };
const SITE_OAA: Record<Site, number> = { bisul: (NU.KNO_BISUL.value as readonly number[])[1], bohyun: (NU.KNO_BOHYUN.value as readonly number[])[1] };
const SITE_LL: Record<Site, readonly [number, number]> = { bisul: LL.bisul, bohyun: LL.bohyun };
const [MU_KR, MU_JP] = NU.KNO_MUON_FLUX.value as readonly number[];
const [SP_KR, SP_JP] = NU.KNO_SPALL.value as readonly number[];
const [SRN_KR, SRN_JP] = NU.KNO_SRN_SIGMA.value as readonly number[];
const TOP_CM2 = Math.PI * (HK_D / 2) ** 2 * 1e4;
const FLAV = [interpolateViridis(0.4), interpolateViridis(0.65), interpolateViridis(0.9)]; // e, μ, τ (as in nu.oscillation)
const N_W = NU.WATER_INDEX.value as number;
const THC = Math.acos(1 / N_W);
const FOV = 30;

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
    const budget = Math.max(0.5, Math.min(1, ctx.quality));

    let state: St = 'proposal';
    let ts = 1e3; // time in the state (1e3 = final frame)
    let tw = 0; // camera travel before the state's animation starts
    let site: Site = 'bisul';
    let anti = false;
    let ord: Ordering = 'no';
    let dcp = -Math.PI / 2;
    let flav: 'mu' | 'e' = 'e';
    let deep = true; // beyond: Korean site (1,000 m) vs Hyper-K site (650 m)
    let view: 'mountain' | 'tank' = 'tank';
    let zoomAt = -1;
    let seed = 11;
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: { az: 0, polar: 0.4, radius: 4000, target: W(35.9, 134.2) }, fov: FOV, autoRotate: 0, tick: (dt) => tickFn(dt) });
    const { scene, c, hud } = st;
    const cam = createCamTween(st, reduced);
    const ov = createOverlay(ctx);
    const narrow = () => st.size.w < 560;
    const flavC = FLAV.map((s) => new THREE.Color(s));
    const S = () => W(SITE_LL[site][0], SITE_LL[site][1]);
    const HKp = W(LL.hk[0], LL.hk[1]);

    // =========================================================== map (km): graticule, coasts, off-axis contours, places
    const gMap = new THREE.Group();
    scene.add(gMap);
    gMap.add(segs(THREE, graticuleSegs(2), c.fg, dark ? 0.13 : 0.11));
    gMap.add(segs(THREE, coastSegs(), c.fg, 0.75));
    const LEVELS = [1, 1.5, 2, 2.5, 3];
    const cont = oaaContours(LEVELS);
    const contLines = cont.map((p, i) => {
      const l = segs(THREE, p, LEVELS[i] === 2.5 ? c.accent : c.accent2, LEVELS[i] % 1 ? 0.35 : 0.55);
      gMap.add(l);
      return l;
    });
    const mark = (p: V3, r: number, col: THREE.Color) => {
      const f = v3.norm(v3.sub(p, CEN));
      const a = v3.norm(v3.cross(f, [0, 0, 1]));
      const b = v3.cross(f, a);
      const out = [...circlePts(p, a, b, r, 32), ...circlePts(p, a, b, r * 0.45, 24)];
      const l = segs(THREE, out, col, 0.95);
      gMap.add(l);
      return l;
    };
    mark(J, 9, c.fg);
    mark(W(LL.sk[0], LL.sk[1]), 9, c.accent);
    const mBisul = mark(W(LL.bisul[0], LL.bisul[1]), 9, c.accent2);
    const mBohyun = mark(W(LL.bohyun[0], LL.bohyun[1]), 9, c.accent2);
    // Dokdo: too small to outline at this scale, so a marked point (Ulleungdo is in the coastline)
    mark(W(ISLANDS.dokdo[0], ISLANDS.dokdo[1]), 3.5, c.fg);
    // straight lines on the map from J-PARC to the far sites (ground projections), and the axis' ground track
    const groundLine = (a: V3, b: V3, col: THREE.Color, op: number, dash = false) => {
      const p: number[] = [];
      const n = 60;
      for (let i = 0; i < n; i++) {
        if (dash && i % 2) continue;
        const q0 = v3.add(CEN, v3.mul(v3.norm(v3.sub(v3.lerp(a, b, i / n), CEN)), R));
        const q1 = v3.add(CEN, v3.mul(v3.norm(v3.sub(v3.lerp(a, b, (i + 1) / n), CEN)), R));
        p.push(...q0, ...q1);
      }
      const l = segs(THREE, p, col, op);
      gMap.add(l);
      return l;
    };
    groundLine(J, HKp, c.accent, 0.7);
    const gLineKr = { bisul: groundLine(J, W(LL.bisul[0], LL.bisul[1]), c.accent2, 0.7), bohyun: groundLine(J, W(LL.bohyun[0], LL.bohyun[1]), c.accent2, 0.7) };
    const axisTrack = groundLine(J, AXIS_OUT, c.fg, 0.55, true);
    const fMap = createFader(gMap);
    fMap.add(gMap);

    // =========================================================== the cut through the Earth along the path to the Korean site (km)
    const gCut = new THREE.Group();
    scene.add(gCut);
    const fCut = createFader(gCut);
    const buildCut = () => {
      gCut.children.slice().forEach((o) => {
        gCut.remove(o);
        (o as THREE.Mesh).geometry.dispose();
        ((o as THREE.Mesh).material as THREE.Material).dispose();
      });
      const s = S();
      const u = v3.norm(v3.sub(J, CEN));
      const w = v3.norm(v3.sub(s, CEN));
      const ang = Math.acos(v3.dot(u, w));
      const n = 90;
      const pt = (k: number, d: number): V3 => {
        const t = -0.03 + (1.06 * k) / n;
        const q = v3.norm(v3.add(v3.mul(u, Math.sin((1 - t) * ang)), v3.mul(w, Math.sin(t * ang))));
        return v3.add(CEN, v3.mul(q, R - d));
      };
      const pos: number[] = [];
      const e: number[] = [];
      for (let k = 0; k < n; k++) {
        pos.push(...pt(k, 0), ...pt(k, 60), ...pt(k + 1, 0), ...pt(k + 1, 0), ...pt(k, 60), ...pt(k + 1, 60));
        e.push(...pt(k, 0), ...pt(k + 1, 0), ...pt(k, 60), ...pt(k + 1, 60));
      }
      e.push(...pt(0, 0), ...pt(0, 60), ...pt(n, 0), ...pt(n, 60));
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      gCut.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: dark ? 0.07 : 0.05, depthWrite: false, side: THREE.DoubleSide })));
      gCut.add(segs(THREE, e, c.fg, 0.4));
      gCut.add(segs(THREE, [...J, ...s], c.accent2, 0.95));
      gCut.add(segs(THREE, [...J, ...HKp], c.accent, 0.95));
      const ax: number[] = [];
      for (let k = 0; k < 40; k += 2) ax.push(...v3.lerp(J, AXIS_OUT, k / 40), ...v3.lerp(J, AXIS_OUT, (k + 1) / 40));
      gCut.add(segs(THREE, ax, c.fg, 0.7));
      // the beam is a wide cone around the ONE axis set for Kamioka (nobody aims it at Korea): 3° half-angle, 1,300 km long
      const CL = 1300;
      const cone = new THREE.ConeGeometry(CL * Math.tan((3 * Math.PI) / 180), CL, 48, 1, true).rotateX(Math.PI).translate(0, CL / 2, 0);
      const cm = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: dark ? 0.07 : 0.06, depthWrite: false, side: THREE.DoubleSide }));
      cm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...AXIS));
      cm.position.set(...J);
      gCut.add(cm);
      // depth ruler at the middle of the Korean path
      const mid = v3.lerp(J, s, 0.5);
      const top = v3.add(CEN, v3.mul(v3.norm(v3.sub(mid, CEN)), R));
      gCut.add(segs(THREE, [...top, ...mid], c.fg, 0.75));
      fCut.add(gCut);
      fCut.set(fCut.alpha);
    };
    buildCut();

    // =========================================================== neutrinos along the two paths
    const ND = Math.round(240 * budget);
    const dots = instSpheres(THREE, ND, 1, c.accent, 1, 8);
    scene.add(dots);
    const fDots = createFader(dots);
    fDots.add(dots);
    const rndD = mulberry32(5);
    // each neutrino flies straight out of J-PARC in its own direction inside the 3° cone around the one beam axis (set for
    // Kamioka): uniform over the cone's solid angle, so the dots fan out, pass Kamioka and spread over Korea
    const CONE_DEG = 3;
    const axA = v3.norm(Math.abs(AXIS[1]) < 0.9 ? v3.cross(AXIS, [0, 1, 0]) : v3.cross(AXIS, [1, 0, 0]));
    const axB = v3.cross(AXIS, axA);
    const dot = Array.from({ length: ND }, () => {
      const th = ((CONE_DEG * Math.PI) / 180) * Math.sqrt(rndD());
      const ph = 2 * Math.PI * rndD();
      const dir = v3.norm(v3.add(v3.mul(AXIS, Math.cos(th)), v3.add(v3.mul(axA, Math.sin(th) * Math.cos(ph)), v3.mul(axB, Math.sin(th) * Math.sin(ph)))));
      return { dir, ph: rndD(), u: rndD() };
    });
    const DMAX = 1250; // km flown before a dot starts again
    const NT = 200;
    let tblJ: Float32Array = new Float32Array(0);
    let tblK: Float32Array = new Float32Array(0);
    const dotE = () => (state === 'ordering' ? maxE(SITE_L[site], 1) : 0.7);

    // =========================================================== site (metres): mountain, tunnel, tank, PMTs
    const sp = buildSite(THREE, c, dark);
    const gSite = sp.group;
    scene.add(gSite);
    gSite.scale.setScalar(0.001);
    const NP = Math.round(5000 * budget);
    const wall = pmtWall(NP);
    const PER_DISC = Math.round(20000 / wall.length);
    const discs = new THREE.InstancedMesh(new THREE.CircleGeometry(0.62, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.FrontSide }), wall.length);
    discs.frustumCulled = false;
    {
      const m = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      const z = new THREE.Vector3(0, 0, 1);
      wall.forEach((w, i) => {
        q.setFromUnitVectors(z, new THREE.Vector3(...w.nrm));
        m.compose(new THREE.Vector3(...w.p), q, new THREE.Vector3(1, 1, 1));
        discs.setMatrixAt(i, m);
        discs.setColorAt(i, c.mix(0.3));
      });
    }
    sp.tank.add(discs);
    // event: track + cone rays (tank-local metres)
    const evGeo = new THREE.BufferGeometry();
    const EVMAX = 400;
    evGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(EVMAX * 3), 3));
    evGeo.setDrawRange(0, 0);
    const evRays = new THREE.LineSegments(evGeo, new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.35 }));
    evRays.frustumCulled = false;
    sp.tank.add(evRays);
    const trk = segs(THREE, [0, 0, 0, 0, 0, 0], c.fg, 1);
    sp.tank.add(trk);
    const nuIn = segs(THREE, [0, 0, 0, 0, 0, 0], c.fg, 0.6);
    sp.tank.add(nuIn);
    // cosmic muons (site metres)
    const MUMAX = 60;
    const muGeo = new THREE.BufferGeometry();
    muGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MUMAX * 6), 3));
    muGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(MUMAX * 6), 3));
    muGeo.setDrawRange(0, 0);
    const muLines = new THREE.LineSegments(muGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 1 }));
    muLines.frustumCulled = false;
    gSite.add(muLines);
    const fSite = createFader(gSite);
    fSite.add(gSite);
    const fTankEv = createFader(evRays);
    fTankEv.add(evRays);
    fTankEv.add(trk);
    fTankEv.add(nuIn);
    const placeSite = () => {
      const [la, lo] = SITE_LL[site];
      const f = enu(la, lo);
      const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...f.e), new THREE.Vector3(...f.u), new THREE.Vector3(...f.s));
      gSite.quaternion.setFromRotationMatrix(m);
      gSite.position.set(...W(la, lo));
      gSite.updateMatrixWorld(true); // toWorld() / poseFor() read it before the next render
      sp.setSite(SITE[site]);
      fSite.add(gSite);
      fSite.set(fSite.alpha);
    };
    placeSite();
    /** Site-local metres -> world km. */
    const toWorld = (p: V3): V3 => {
      const v = new THREE.Vector3(...p).applyMatrix4(gSite.matrixWorld);
      return [v.x, v.y, v.z];
    };
    const tankC = (): V3 => [0, tankY(SITE[site]), 0];
    /** Beam direction in site-local coordinates (from J-PARC). */
    const beamLocal = (): V3 => {
      const d = v3.norm(v3.sub(S(), J));
      const f = enu(SITE_LL[site][0], SITE_LL[site][1]);
      return [v3.dot(d, f.e), v3.dot(d, f.u), v3.dot(d, f.s)];
    };

    // ----------------------------------------------------------- the event
    interface Ev {
      vtx: V3;
      dir: V3;
      len: number;
      t: Float32Array; // arrival time per disc (ns), Infinity = dark
      q: Float32Array; // light per disc
      rays: number[];
      t0: number;
      t1: number;
    }
    /** First hit of a ray (inside the inner detector) on its wall. */
    const hitWall = (o: V3, d: V3): V3 => {
      let tBest = 1e9;
      const a = d[0] * d[0] + d[2] * d[2];
      if (a > 1e-9) {
        const b = 2 * (o[0] * d[0] + o[2] * d[2]);
        const cc = o[0] * o[0] + o[2] * o[2] - ID_R * ID_R;
        const t = (-b + Math.sqrt(Math.max(0, b * b - 4 * a * cc))) / (2 * a);
        if (t > 0) tBest = t;
      }
      if (Math.abs(d[1]) > 1e-9) for (const y of [-ID_H2, ID_H2]) {
        const t = (y - o[1]) / d[1];
        if (t > 0 && t < tBest) tBest = t;
      }
      return v3.add(o, v3.mul(d, tBest));
    };
    const rotAbout = (d: V3, ang: number, phi: number): V3 => {
      const a = v3.norm(Math.abs(d[1]) < 0.9 ? v3.cross(d, [0, 1, 0]) : v3.cross(d, [1, 0, 0]));
      const b = v3.cross(d, a);
      return v3.norm(v3.add(v3.mul(d, Math.cos(ang)), v3.add(v3.mul(a, Math.sin(ang) * Math.cos(phi)), v3.mul(b, Math.sin(ang) * Math.sin(phi)))));
    };
    let ev: Ev | null = null;
    const makeEvent = () => {
      const rnd = mulberry32(seed);
      const nu = beamLocal();
      // vertex on the upstream half of the tank, so the ring lands on the far wall
      const h: V3 = v3.norm([nu[0], 0, nu[2]]);
      const back = 8 + rnd() * 10;
      const side = (rnd() - 0.5) * 16;
      const vtx: V3 = [-h[0] * back - h[2] * side, (rnd() - 0.5) * 24, -h[2] * back + h[0] * side];
      const dir = rotAbout(nu, (12 + rnd() * 20) * D2R, rnd() * Math.PI * 2);
      const subs: { o: V3; d: V3; len: number; w: number }[] = [];
      if (flav === 'mu') subs.push({ o: vtx, d: dir, len: 3, w: 1 });
      else for (let k = 0; k < 7; k++) subs.push({ o: vtx, d: k === 0 ? dir : rotAbout(dir, (6 + rnd() * 14) * D2R, rnd() * Math.PI * 2), len: 0.8 + rnd() * 0.8, w: k === 0 ? 1 : 0.6 });
      const t = new Float32Array(wall.length).fill(Infinity);
      const q = new Float32Array(wall.length);
      const tol = flav === 'mu' ? 1.6 * D2R : 3 * D2R;
      for (const sgm of subs)
        for (let k = 0; k <= 5; k++) {
          const s = (k / 5) * sgm.len;
          const o = v3.add(sgm.o, v3.mul(sgm.d, s));
          for (let i = 0; i < wall.length; i++) {
            const r = v3.sub(wall[i].p, o);
            const dist = v3.len(r);
            const ca = v3.dot(r, sgm.d) / dist;
            if (Math.abs(Math.acos(Math.max(-1, Math.min(1, ca))) - THC) > tol) continue;
            const ta = (s + N_W * dist) / 0.2998;
            if (ta < t[i]) t[i] = ta;
            q[i] += sgm.w;
          }
        }
      const rays: number[] = [];
      const mid = v3.add(vtx, v3.mul(dir, 1.5));
      for (let k = 0; k < 24; k++) {
        const d = rotAbout(dir, THC, (k / 24) * Math.PI * 2);
        rays.push(...mid, ...hitWall(mid, d));
      }
      let t0 = Infinity;
      let t1 = 0;
      for (let i = 0; i < wall.length; i++) if (t[i] < Infinity) {
        t0 = Math.min(t0, t[i]);
        t1 = Math.max(t1, t[i]);
      }
      ev = { vtx, dir, len: flav === 'mu' ? 3 : 1.5, t, q, rays, t0, t1: Math.max(t1, t0 + 1) };
    };
    const tmpC = new THREE.Color();
    const drawEvent = (u: number) => {
      // u: 0..1 progress of the light front; -1: no event (all dark)
      const base = c.mix(0.3);
      for (let i = 0; i < wall.length; i++) {
        if (u < 0 || !ev || ev.t[i] === Infinity || ev.t[i] > ev.t0 + (ev.t1 - ev.t0) * u + 1e-6) {
          discs.setColorAt(i, base);
          continue;
        }
        const k = (ev.t[i] - ev.t0) / (ev.t1 - ev.t0);
        tmpC.set(interpolateViridis(0.15 + 0.8 * k));
        const a = Math.min(1, 0.45 + 0.25 * ev.q[i]);
        discs.setColorAt(i, base.clone().lerp(tmpC, a));
      }
      if (discs.instanceColor) discs.instanceColor.needsUpdate = true;
      const pa = evGeo.getAttribute('position') as THREE.BufferAttribute;
      if (ev && u >= 0) {
        (pa.array as Float32Array).set(ev.rays.slice(0, EVMAX * 3));
        evGeo.setDrawRange(0, Math.min(EVMAX, ev.rays.length / 3));
        pa.needsUpdate = true;
        const tp = trk.geometry.getAttribute('position') as THREE.BufferAttribute;
        const e = v3.add(ev.vtx, v3.mul(ev.dir, ev.len * Math.min(1, u * 3 + 0.2)));
        (tp.array as Float32Array).set([...ev.vtx, ...e]);
        tp.needsUpdate = true;
        const np = nuIn.geometry.getAttribute('position') as THREE.BufferAttribute;
        const nu = beamLocal();
        (np.array as Float32Array).set([...v3.sub(ev.vtx, v3.mul(nu, 60)), ...ev.vtx]);
        np.needsUpdate = true;
      } else evGeo.setDrawRange(0, 0);
    };

    // ----------------------------------------------------------- cosmic muons
    interface Mu {
      a: V3;
      b: V3;
      born: number;
    }
    let mus: Mu[] = [];
    let muClock = 0;
    const rndM = mulberry32(77);
    const muRate = () => ((deep ? MU_KR : MU_JP) * TOP_CM2); // per second through the top face
    const spawnMu = (born: number): Mu => {
      const ty = tankY(SITE[site]);
      const a0 = rndM() * Math.PI * 2;
      const r0 = Math.sqrt(rndM()) * (HK_D / 2);
      const top: V3 = [r0 * Math.cos(a0), ty + HK_H / 2, r0 * Math.sin(a0)];
      const zen = Math.acos(Math.pow(1 - rndM() * 0.8, 1 / 3)); // ~cos² zenith
      const az = rndM() * Math.PI * 2;
      const d: V3 = [Math.sin(zen) * Math.cos(az), -Math.cos(zen), Math.sin(zen) * Math.sin(az)];
      return { a: v3.sub(top, v3.mul(d, 160)), b: v3.add(top, v3.mul(d, HK_H + 30)), born };
    };
    const MU_LIFE = 0.45;
    const drawMuons = () => {
      const pa = muGeo.getAttribute('position') as THREE.BufferAttribute;
      const ca = muGeo.getAttribute('color') as THREE.BufferAttribute;
      const pv = pa.array as Float32Array;
      const cv = ca.array as Float32Array;
      let n = 0;
      for (const m of mus) {
        if (n >= MUMAX * 2) break;
        const age = reduced ? 0.2 : muClock - m.born;
        const k = clamp(1 - age / MU_LIFE);
        const col = c.bg.clone().lerp(c.accent2, k);
        pv.set([...m.a, ...m.b], n * 3);
        cv.set([col.r, col.g, col.b, col.r, col.g, col.b], n * 3);
        n += 2;
      }
      pa.needsUpdate = true;
      ca.needsUpdate = true;
      muGeo.setDrawRange(0, n);
    };
    const resetMuons = () => {
      mus = [];
      muClock = 0;
      if (reduced) for (let i = 0; i < Math.round(muRate() * MU_LIFE * 2); i++) mus.push(spawnMu(0));
    };

    // =========================================================== HUD anchors (words only)
    const A = (k: string, pos: V3, o: Parameters<typeof hud.anchor>[2] = {}) => hud.anchor(k, pos, o);
    const aJ = A(L('jparc'), J, { dx: 8, dy: 14, align: 'left' });
    const aKam = A(L('kamioka'), W(LL.sk[0], LL.sk[1]), { dx: 0, dy: -16, align: 'center', color: th.accent });
    const aBisul = A(L('bisul'), W(LL.bisul[0], LL.bisul[1]), { dx: -10, dy: 14, align: 'right', color: th.accent2 });
    const aBohyun = A(L('bohyun'), W(LL.bohyun[0], LL.bohyun[1]), { dx: 8, dy: -14, align: 'left', color: th.accent2 });
    const aKorea = A(L('korea'), W(37.0, 127.6), { align: 'center' });
    const aJapan = A(L('japan'), W(35.1, 133.6), { align: 'center' });
    const aUlleung = A(L('ulleungdo'), W(ISLANDS.ulleung[0], ISLANDS.ulleung[1]), { dx: -9, dy: -6, align: 'right' });
    const aDokdo = A(L('dokdo'), W(ISLANDS.dokdo[0], ISLANDS.dokdo[1]), { dx: 8, dy: 4, align: 'left' });
    const aL295 = A(`${f0(L_JP)} km`, v3.lerp(J, HKp, 0.5), { dy: 14, align: 'center', mono: true, color: th.accent });
    const aLkr = A('', W(35.6, 133.0), { dy: 16, align: 'center', mono: true, color: th.accent2 });
    const contLab = LEVELS.map((lv, i) => {
      // label where the contour's southern branch crosses 127° E (or its western end, if it closes before that)
      const p = cont[i];
      const xr = W(35.5, 127)[0];
      let best: V3 = [0, 0, 0];
      let bs = 1e9;
      for (let k = 0; k < p.length; k += 3) {
        const s = Math.abs(p[k] - xr) - 0.5 * p[k + 2];
        if (s < bs) {
          bs = s;
          best = [p[k], p[k + 1], p[k + 2]];
        }
      }
      return A(lv % 1 ? '' : `${f0(lv)}°`, best, { dx: -4, align: 'right', mono: true, color: lv === 2.5 ? th.accent : th.accent2 });
    });
    const aOaa = A(L('oaaLines'), W(34.6, 126.0), { dy: 14, align: 'center', color: th.accent2 });
    const aAxis = A(L('axis'), v3.lerp(J, AXIS_OUT, 0.55), { dy: 16, align: 'center' });
    const aOut = A(L('axisOut'), AXIS_OUT, { dy: -14, align: 'center' });
    const aDeep = A('', [0, 0, 0], { dx: 6, mono: true, align: 'left' });
    const aDeepJ = A(`${f1(sagOf(L_JP))} km ${L('deepShort')}`, v3.lerp(J, HKp, 0.5), { dy: 16, align: 'center', mono: true, color: th.accent });
    const aKmK = A('', [0, 0, 0], { dy: -14, align: 'center', mono: true, color: th.accent2 });
    const aPeak = A('', [0, 0, 0], { dy: -12, align: 'center' });
    const aRock = A(L('rock'), [0, 0, 0], { dx: 8, align: 'left' });
    const aTunnel = A('', [0, 0, 0], { dy: 14, align: 'center', color: th.accent2 });
    const aTank = A(L('tank'), [0, 0, 0], { dx: 10, align: 'left', color: th.accent });
    const aSK = A(L('skScale'), [0, 0, 0], { dy: -12, align: 'center' });
    const aNu = A(L('nuIn'), [0, 0, 0], { dy: -12, align: 'center' });
    const aMu = A(L('muons'), [0, 0, 0], { dx: 8, align: 'left', color: th.accent2 });

    // =========================================================== controls
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const cSite = ui.choice(L('ctl.site'), [{ value: 'bisul', label: L('ctl.bisul') }, { value: 'bohyun', label: L('ctl.bohyun') }], 'bisul', (v) => {
      site = v;
      placeSite();
      buildCut();
      recompute();
      // jump the view to the new site (any state): a 100 km slide at metre zoom lost the site from view, and maxima kept the old framing
      cam.to(poseFor(state), { immediate: true });
      if (state === 'beam') restart();
      refreshText();
      redraw();
    });
    const sD = ui.slider(L('ctl.dcp'), { min: -180, max: 180, step: 15, value: -90, format: (v) => `${f0(v)}°` }, (v) => {
      dcp = v * D2R;
      recompute();
      refreshText();
      redraw();
    });
    const cMode = ui.choice(L('ctl.mode'), [{ value: 'nu', label: L('ctl.nu') }, { value: 'nubar', label: L('ctl.nubar') }], 'nu', (v) => {
      anti = v === 'nubar';
      recompute();
      refreshText();
      redraw();
    });
    const cOrd = ui.choice(L('ctl.ordering'), [{ value: 'no', label: L('ctl.no') }, { value: 'io', label: L('ctl.io') }], 'no', (v) => {
      ord = v;
      recompute();
      refreshText();
      redraw();
    });
    const cView = ui.choice(L('ctl.view'), [{ value: 'mountain', label: L('ctl.mountain') }, { value: 'tank', label: L('ctl.tank') }], 'tank', (v) => {
      view = v;
      zoomAt = -1;
      cam.to(poseFor('detector'), { dur: 2 });
      refreshText();
      redraw();
    });
    const cFlav = ui.choice(L('ctl.flavour'), [{ value: 'e', label: L('ctl.e') }, { value: 'mu', label: L('ctl.mu') }], 'e', (v) => {
      flav = v;
      makeEvent();
      restart();
    });
    const bNew = ui.button(L('ctl.newEvent'), () => {
      seed = (seed * 48271 + 11) % 2147483647;
      makeEvent();
      restart();
    });
    const cDepth = ui.choice(L('ctl.rock'), [{ value: 'kr', label: L('ctl.kr') }, { value: 'jp', label: L('ctl.jp') }], 'kr', (v) => {
      deep = v === 'kr';
      resetMuons();
      refreshText();
      redraw();
    });
    const restart = () => {
      ts = reduced ? 1e3 : 0;
      tw = 0;
      st.wake();
    };

    // =========================================================== probabilities
    const recompute = () => {
      const o = { anti, ord, dcp, rho: RHO_JP };
      const E = dotE();
      tblJ = table(L_JP, E, o, NT);
      tblK = table(SITE_L[site], E, { ...o, rho: RHO_KR }, NT);
    };
    // P(E) curves and δ bands for the maxima inset (cached by site / ν mode / ordering)
    const EG = Array.from({ length: 141 }, (_, i) => 0.2 + (i / 140) * 2.8);
    let bandKey = '';
    let bandJ: { lo: number[]; hi: number[] } = { lo: [], hi: [] };
    let bandK: { lo: number[]; hi: number[] } = { lo: [], hi: [] };
    let fluxJ: number[] = [];
    let fluxK: number[] = [];
    const bands = () => {
      const key = `${site}|${anti}|${ord}`;
      if (key === bandKey) return;
      bandKey = key;
      const mk = (Lk: number, rho: number) => {
        const lo = EG.map(() => 1);
        const hi = EG.map(() => 0);
        for (let d = -180; d < 180; d += 15)
          EG.forEach((E, i) => {
            const p = pApp(Lk, E, { anti, ord, dcp: d * D2R, rho });
            lo[i] = Math.min(lo[i], p);
            hi[i] = Math.max(hi[i], p);
          });
        return { lo, hi };
      };
      bandJ = mk(L_JP, RHO_JP);
      bandK = mk(SITE_L[site], RHO_KR);
      fluxJ = fluxShape(2.5, EG);
      fluxK = fluxShape(SITE_OAA[site], EG);
    };
    // ellipses for the ordering inset
    const ellipse = (Lk: number, E: number, rho: number, o: Ordering): [number, number][] => {
      const out: [number, number][] = [];
      for (let i = 0; i <= 48; i++) {
        const d = (i / 48) * 2 * Math.PI;
        out.push([pApp(Lk, E, { anti: false, ord: o, dcp: d, rho }), pApp(Lk, E, { anti: true, ord: o, dcp: d, rho })]);
      }
      return out;
    };
    let ellKey = '';
    let ells: { jn: [number, number][]; ji: [number, number][]; kn: [number, number][]; ki: [number, number][] } = { jn: [], ji: [], kn: [], ki: [] };
    const EJ = 0.6;
    const ensureEll = () => {
      if (ellKey === site) return;
      ellKey = site;
      const EK = maxE(SITE_L[site], 1);
      ells = { jn: ellipse(L_JP, EJ, RHO_JP, 'no'), ji: ellipse(L_JP, EJ, RHO_JP, 'io'), kn: ellipse(SITE_L[site], EK, RHO_KR, 'no'), ki: ellipse(SITE_L[site], EK, RHO_KR, 'io') };
    };

    // =========================================================== layout + camera poses
    const ctlRoot = () => ctx.container.querySelector<HTMLElement>('[class^="figctl-"]');
    const wrap = (g: CanvasRenderingContext2D, s: string, maxW: number): string[] => {
      g.font = '12px sans-serif';
      const lines: string[] = [];
      let cur = '';
      for (const wd of splitWords(s)) {
        const t = cur ? `${cur} ${wd}` : wd;
        if (cur && measureRich(g, t) > maxW) {
          lines.push(cur);
          cur = wd;
        } else cur = t;
      }
      if (cur) lines.push(cur);
      return lines;
    };
    const hasInset = (s: St) => s === 'maxima' || s === 'ordering' || s === 'beyond';
    let topLines: string[] = [];
    let note = '';
    const lay = () => {
      const w = st.size.w;
      const h = st.size.h;
      const nrw = narrow();
      const ins = hasInset(state);
      const below = nrw || w / h < 1.25;
      const rb = ctlRoot();
      const ctlH = rb && rb.style.display !== 'none' ? rb.offsetHeight : 0;
      const pw = below ? Math.min(w - 28, 560) : Math.min(370, w * 0.4);
      const ph = below ? Math.min(nrw ? 160 : 230, h * (nrw ? 0.36 : 0.32)) : Math.min(270, h * 0.52);
      const px = below ? (w - pw) / 2 : w - pw - 14;
      const py = below ? h - ph - 14 - (nrw ? 0 : ctlH + 10) : 58;
      const topY = nrw ? 34 + ctlH + 16 : 16;
      const nTop = nrw && ins ? 2 : topLines.length;
      const showNote = !!note && !(nrw && ins);
      const noteW = nrw ? w - 28 : Math.min(360, w * 0.44);
      const bandTop = topY + nTop * 18 + 6;
      const bandBot = ins && below ? py - 8 : nrw ? h * 0.62 : h - ctlH - 30;
      const bandR = ins && !below ? px - 10 : w;
      return { w, h, nrw, ins, below, pw, ph, px, py, topY, nTop, showNote, noteW, bandTop, bandBot, bandR };
    };
    /** Pose that shows a box of half-size (hw, hh) around `target` inside the free band of the panel. */
    const fitBand = (az: number, polar: number, target: V3, hw: number, hh: number): OrbitPose => {
      const b = lay();
      const t = Math.tan(((st.camera.fov / 2) * Math.PI) / 180);
      const asp = b.w / Math.max(1, b.h);
      const bw = Math.max(80, b.bandR);
      const bh = Math.max(60, b.bandBot - b.bandTop);
      const radius = Math.max((hw / (t * asp)) * (b.w / bw), (hh / t) * (b.h / bh));
      const half = radius * t;
      const sx = (b.w / 2 - bw / 2) / (b.w / 2);
      const sy = ((b.bandTop + b.bandBot) / 2 - b.h / 2) / (b.h / 2);
      return { az, polar, radius, target: [target[0] + Math.cos(az) * sx * half * asp, target[1] + sy * half, target[2] - Math.sin(az) * sx * half * asp] };
    };
    const sideAz = () => {
      const d = v3.sub(S(), J);
      return Math.atan2(d[2], -d[0]);
    };
    const poseFor = (s: St): OrbitPose => {
      const sc = toWorld(tankC());
      switch (s) {
        case 'proposal':
          return fitBand(0, 0.38, W(38.4, 134.8), 960, 810); // whole Korean peninsula and Japan from Kyushu to Hokkaido
        case 'beam':
        case 'maxima':
        case 'ordering': {
          const mid = v3.lerp(J, S(), 0.5);
          return fitBand(sideAz(), 1.42, [mid[0], mid[1] - 8, mid[2]], 600, 45);
        }
        case 'detector':
          if (view === 'mountain') return fitBand(-0.6, 1.36, toWorld([0, 450, 0]), 4.6, 0.75);
          // the tank and the Super-K outline beside it (at local x ≈ +66 m)
          return fitBand(-0.6, 1.3, toWorld([26, tankY(SITE[site]) + 4, 0]), 0.068, 0.05);
        case 'event': {
          // from upstream, a little to the side: the ring lands on the far (downstream) wall, whose PMTs face the camera
          const d = v3.norm(v3.sub(S(), J));
          return fitBand(Math.atan2(-d[0], -d[2]) + 0.45, 1.25, sc, 0.048, 0.042);
        }
        default:
          return fitBand(-0.5, 1.3, [sc[0], sc[1] + 0.05, sc[2]], 0.12, 0.11);
      }
    };

    // =========================================================== per frame
    const DUR: Record<St, number> = { proposal: 3, beam: 8, maxima: 8, ordering: 8, detector: 4, event: 3.2, beyond: 1e9 };
    const tt = () => (ts >= 1e3 ? 1e3 : Math.max(0, ts - tw));
    let frozen = 0;
    const drawDots = () => {
      const t = reduced ? 0.6 : ts >= 1e3 ? frozen : tt();
      const s = st.orbit.pose.radius * 0.0028;
      const flavOn = state !== 'beam';
      for (let i = 0; i < ND; i++) {
        const q = dot[i];
        // all at (nearly) the speed of light: one speed for every dot, distance from J-PARC d
        const d = ((q.ph + t * 0.1) % 1) * DMAX;
        const p = v3.add(J, v3.mul(q.dir, d));
        setInst(THREE, dots, i, p, s);
        const far = d > L_JP;
        let col = far ? c.accent2 : c.accent;
        if (flavOn) {
          const tb = far ? tblK : tblJ;
          const k = Math.min(NT, Math.round((d / (far ? SITE_L[site] : L_JP)) * NT));
          const pe = tb[3 * k];
          const pm = tb[3 * k + 1];
          col = q.u < pe ? flavC[0] : q.u < pe + pm ? flavC[1] : flavC[2];
        }
        dots.setColorAt(i, col);
      }
      dots.instanceMatrix.needsUpdate = true;
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
    };

    const update = () => {
      st.scene.updateMatrixWorld();
      const r = st.orbit.pose.radius;
      const nrw = narrow();
      const mapSt = state === 'proposal';
      const pathSt = state === 'beam' || state === 'maxima' || state === 'ordering';
      const siteSt = state === 'detector' || state === 'event' || state === 'beyond';
      const tIn = tt();
      const fin = ts >= 1e3;
      // groups
      const siteA = siteSt ? 1 - sstep((r - 8) / 30) : 0;
      fSite.set(siteA);
      fMap.set(siteSt ? sstep((r - 30) / 60) * 0.8 : 1);
      fCut.set(pathSt ? 1 : 0);
      fDots.set(pathSt ? 1 : 0);
      const showSites = mapSt ? (fin ? 1 : win01(tIn, 0.6, 1.6)) : 1;
      contLines.forEach((l, i) => fMap.base(l.material as THREE.Material, (mapSt || state === 'beam' ? (fin ? 1 : win01(tIn, 1.2, 2.4)) : 0.25) * (LEVELS[i] % 1 ? 0.35 : 0.6)));
      fMap.base(axisTrack.material as THREE.Material, mapSt ? 0.15 : 0.5);
      fMap.base(gLineKr.bisul.material as THREE.Material, site === 'bisul' ? 0.7 : 0.15);
      fMap.base(gLineKr.bohyun.material as THREE.Material, site === 'bohyun' ? 0.7 : 0.15);
      fMap.base(mBisul.material as THREE.Material, site === 'bisul' || mapSt ? 0.95 * showSites : 0.35);
      fMap.base(mBohyun.material as THREE.Material, site === 'bohyun' || mapSt ? 0.95 * showSites : 0.35);
      if (pathSt) drawDots();
      // event
      const evSt = state === 'event';
      const u = evSt ? (fin ? 1 : clamp((tIn - 0.4) / 2.2)) : -1;
      drawEvent(u);
      fTankEv.set(evSt ? siteA : 0);
      discs.visible = siteSt && siteA > 0.01 && (state !== 'detector' || view === 'tank');
      sp.sk.visible = state === 'detector';
      muLines.visible = state === 'beyond';
      if (state === 'beyond') drawMuons();
      // labels
      const mapA = mapSt ? 1 : 0;
      aJ.alpha = mapSt || pathSt ? 1 : 0;
      aJ.dy = pathSt ? -14 : 14;
      aKam.alpha = mapA || (pathSt ? 1 : 0);
      aKam.el.textContent = nrw || pathSt ? L('kamiokaShort') : L('kamioka');
      aBisul.alpha = mapA * showSites + (pathSt && site === 'bisul' ? 1 : 0);
      aBohyun.alpha = mapA * showSites + (pathSt && site === 'bohyun' ? 1 : 0);
      aKorea.alpha = mapA * (nrw ? 0 : 0.8);
      aJapan.alpha = mapA * (nrw ? 0 : 0.8);
      aUlleung.alpha = mapA * 0.9; // shown on phones too
      aDokdo.alpha = mapA * 0.9;
      aLkr.alpha = mapA * showSites;
      aLkr.el.textContent = `${L('toKorea')} ${f0(NU.KNO_SITE_RANGE.value[0])}–${f0(NU.KNO_SITE_RANGE.value[1])} km`;
      const contA = mapSt ? (fin ? 1 : win01(tIn, 1.2, 2.4)) : 0;
      contLab.forEach((a) => (a.alpha = contA * (nrw ? 0 : 1)));
      aOaa.alpha = contA * (nrw ? 0 : 1);
      aAxis.alpha = state === 'beam' ? 1 : 0;
      aOut.alpha = state === 'beam' && !nrw ? 1 : 0;
      const Sk = S();
      const mid = v3.lerp(J, Sk, 0.5);
      aDeep.pos = mid;
      aDeep.el.textContent = `${f0(sagOf(SITE_L[site]))} km ${L('deepShort')}`;
      aDeep.alpha = state === 'beam' ? 1 : 0;
      aDeepJ.alpha = state === 'beam' && !nrw ? 1 : 0;
      aKmK.pos = v3.lerp(J, Sk, 0.72);
      aKmK.el.textContent = `${f0(SITE_L[site])} km · ${f1(SITE_OAA[site])}° ${L('offAxis')}`;
      aKmK.alpha = pathSt ? 1 : 0;
      aL295.alpha = mapA + (pathSt && !nrw ? 1 : 0);
      aL295.dy = pathSt ? -14 : 14;
      const det = state === 'detector';
      const mnt = det && view === 'mountain';
      const spec = SITE[site];
      aPeak.pos = toWorld([0, spec.peak, 0]);
      aPeak.el.textContent = `${site === 'bisul' ? L('ctl.bisul') : L('ctl.bohyun')}, ${f0(spec.peak)} m`;
      aPeak.alpha = mnt ? siteA : 0;
      aRock.pos = toWorld([0, (spec.peak + tankY(spec) + HK_H / 2) / 2, 0]);
      aRock.alpha = mnt ? siteA : 0;
      aTunnel.pos = toWorld([0, tankY(spec) + 80, spec.tunnel * 0.6]);
      aTunnel.el.textContent = `${L('tunnel')} ${f1(spec.tunnel / 1000)} km`;
      aTunnel.alpha = mnt && !nrw ? siteA : 0;
      aTank.pos = toWorld([HK_D / 2 * -0.7, tankY(spec) + HK_H / 2, -HK_D / 2 * 0.7]);
      aTank.alpha = det ? siteA * (mnt ? 0.9 : 1) : 0;
      aTank.dx = mnt ? 10 : -10;
      aSK.pos = toWorld([HK_D / 2 + 12 + SK_D / 2, tankY(spec) - HK_H / 2 + (NU.SUPERK_TANK_M.value as readonly number[])[1], 0]);
      aSK.alpha = det && !mnt ? siteA : 0;
      if (ev) {
        aNu.pos = toWorld(v3.add(v3.add(ev.vtx, tankC()), v3.mul(beamLocal(), -40)));
        aNu.el.textContent = `${L('nuIn')} ${f0(SITE_L[site])} km`;
      }
      aNu.alpha = evSt && ev && !nrw ? siteA : 0;
      aMu.pos = toWorld([HK_D / 2, tankY(spec) + HK_H / 2 + 110, 0]);
      aMu.alpha = state === 'beyond' ? siteA : 0;
    };
    const win01 = (t: number, a: number, b: number) => sstep((t - a) / Math.max(1e-6, b - a));

    // =========================================================== overlay
    const halo = (g: CanvasRenderingContext2D) => {
      g.shadowColor = th.bg;
      g.shadowBlur = 5;
    };
    const drawOverlay = () => {
      const b = lay();
      const { w, h, nrw, pw, ph, px, py } = b;
      const g = ov.begin(w, h);
      g.save();
      halo(g);
      topLines.slice(0, b.nTop).forEach((s, i) => otext(g, s, 14, b.topY + i * 18, { color: i === 0 ? th.accent2 : th.fg, alpha: i === 1 ? 0.95 : 0.85 }));
      if (b.showNote) {
        const lines = wrap(g, note, b.noteW);
        const ny = h - 14 - (lines.length - 1) * 16;
        const bottomFree = !(b.ins && b.below) && !nrw;
        if (bottomFree) lines.forEach((s, i) => otext(g, s, w - 14, ny + i * 16, { color: th.fg, align: 'right', alpha: 0.8 }));
        else if (!nrw) lines.forEach((s, i) => otext(g, s, w - 14, 16 + i * 16, { color: th.fg, align: 'right', alpha: 0.8 }));
        else lines.forEach((s, i) => otext(g, s, 14, ny + i * 16, { color: th.fg, align: 'left', alpha: 0.8 }));
      }
      g.restore();
      if (!b.ins) return;
      panel(g, th, px, py, pw, ph);
      const Rr = { x: px + 50, y: py + 30, w: pw - 66, h: ph - 72 };
      if (state === 'maxima') {
        bands();
        const ymax = Math.max(0.06, Math.ceil(Math.max(...bandJ.hi, ...bandK.hi) * 1.08 * 50) / 50);
        const p = plot(g, ctx, Rr, { min: 0.2, max: 3, label: L('plotE'), ticks: [0.5, 1, 1.5, 2, 2.5, 3].map((v) => ({ v, label: f1(v) })) }, { min: 0, max: ymax, label: anti ? L('pmebAxis') : L('pmeAxis'), ticks: [0, ymax / 2, ymax].map((v) => ({ v, label: f2(v) })) });
        p.axes();
        const pts = (a: number[]) => EG.map((E, i) => [E, a[i]] as [number, number]);
        p.path(pts(fluxJ.map((v) => v * ymax * 0.92)), { color: th.accent, width: 1, dash: [2, 3], alpha: 0.7 });
        p.path(pts(fluxK.map((v) => v * ymax * 0.92)), { color: th.accent2, width: 1, dash: [2, 3], alpha: 0.7 });
        const fillBand = (bd: { lo: number[]; hi: number[] }, col: string) => {
          g.save();
          g.globalAlpha = dark ? 0.22 : 0.16;
          g.fillStyle = col;
          g.beginPath();
          EG.forEach((E, i) => (i ? g.lineTo(p.X(E), p.Y(bd.hi[i])) : g.moveTo(p.X(E), p.Y(bd.hi[i]))));
          for (let i = EG.length - 1; i >= 0; i--) g.lineTo(p.X(EG[i]), p.Y(bd.lo[i]));
          g.closePath();
          g.fill();
          g.restore();
        };
        fillBand(bandJ, th.accent);
        fillBand(bandK, th.accent2);
        const o = { anti, ord, dcp };
        p.path(EG.map((E) => [E, pApp(L_JP, E, { ...o, rho: RHO_JP })] as [number, number]), { color: th.accent, width: 1.8 });
        p.path(EG.map((E) => [E, pApp(SITE_L[site], E, { ...o, rho: RHO_KR })] as [number, number]), { color: th.accent2, width: 1.8 });
        const m1 = maxE(SITE_L[site], 1);
        const m2 = maxE(SITE_L[site], 2);
        for (const [E, k] of [[m2, 'max2'], [m1, 'max1']] as const) {
          p.vline(E, { color: th.accent2, dash: [3, 3], alpha: 0.45 });
          otext(g, L(k), p.X(E) + 3, Rr.y + 6, { color: th.accent2, size: 11 });
        }
        otext(g, `${L('kamiokaShort')} ${f0(L_JP)} km`, px + 10, py + 14, { color: th.accent });
        otext(g, `${L('koreaShort')} ${f0(SITE_L[site])} km`, px + pw - 10, py + 14, { color: th.accent2, align: 'right' });
      } else if (state === 'ordering') {
        ensureEll();
        const M = 0.1;
        const tk = [0, 0.05, 0.1].map((v) => ({ v, label: f2(v) }));
        const sq = Math.min(Rr.w, Rr.h);
        const R2 = { x: Rr.x, y: Rr.y, w: sq, h: sq };
        const p = plot(g, ctx, R2, { min: 0, max: M, label: L('pmeAxis'), ticks: tk }, { min: 0, max: M, label: L('pmebAxis'), ticks: tk });
        p.axes();
        const EK = maxE(SITE_L[site], 1);
        const sets: [[number, number][], string, boolean][] = [[ells.jn, th.accent, true], [ells.ji, th.accent, false], [ells.kn, th.accent2, true], [ells.ki, th.accent2, false]];
        for (const [e, col, no] of sets) p.path(e, { color: col, width: (no ? 'no' : 'io') === ord ? 1.9 : 1.1, dash: no ? [] : [4, 3], alpha: (no ? 'no' : 'io') === ord ? 1 : 0.7 });
        const dj: [number, number] = [pApp(L_JP, EJ, { anti: false, ord, dcp, rho: RHO_JP }), pApp(L_JP, EJ, { anti: true, ord, dcp, rho: RHO_JP })];
        const dk: [number, number] = [pApp(SITE_L[site], EK, { anti: false, ord, dcp, rho: RHO_KR }), pApp(SITE_L[site], EK, { anti: true, ord, dcp, rho: RHO_KR })];
        p.dot(dj[0], dj[1], 4, th.accent);
        p.dot(dk[0], dk[1], 4, th.accent2);
        const side = pw - sq - 76;
        const leg = [
          [`${L('kamiokaShort')}, ${f1(EJ)} GeV`, th.accent],
          [`${L('koreaShort')}, ${f1(EK)} GeV`, th.accent2],
          [L('legNo'), th.fg],
          [L('legIo'), th.fg],
        ] as const;
        if (side > 90) leg.forEach(([s, col], i) => otext(g, s, R2.x + sq + 16, R2.y + 8 + i * 16, { color: col, alpha: i > 1 ? 0.75 : 1 }));
        otext(g, `$\\delta_{CP}$ = ${f0(Math.round(dcp / D2R))}° · ${ord === 'no' ? L('ordNo') : L('ordIo')}`, px + 10, py + 14, { color: th.fg, alpha: 0.85 });
      } else if (state === 'beyond') {
        const rows: [string, number, number, (v: number) => string][] = [
          [L('barMu'), MU_JP * TOP_CM2, MU_KR * TOP_CM2, (v) => `${f0(v)}/s`],
          [L('barSpall'), SP_JP, SP_KR, (v) => `${f1(v * 100)}%`],
          [L('barSrn'), SRN_JP, SRN_KR, (v) => `${f1(v)}σ`],
        ];
        const x0 = px + 12;
        const lw = Math.min(150, pw * 0.42);
        const bx = x0 + lw;
        const bw = pw - lw - 70;
        const rowH = (ph - 44) / rows.length;
        otext(g, L('barJp'), px + 12, py + 14, { color: th.accent });
        otext(g, L('barKr'), px + pw - 12, py + 14, { color: th.accent2, align: 'right' });
        rows.forEach(([lab, vj, vk, fmt], i) => {
          const y = py + 34 + i * rowH;
          const lines = wrap(g, lab, lw - 8);
          lines.slice(0, 2).forEach((s, k) => otext(g, s, x0, y + 6 + k * 14, { color: th.fg, alpha: 0.85, size: 11 }));
          const mx = Math.max(vj, vk);
          for (const [v, col, k] of [[vj, th.accent, 0], [vk, th.accent2, 1]] as const) {
            g.save();
            g.globalAlpha = 0.85;
            g.fillStyle = col;
            g.fillRect(bx, y + k * 13, Math.max(2, (bw * v) / mx), 10);
            g.restore();
            otext(g, fmt(v), bx + Math.max(2, (bw * v) / mx) + 5, y + 5 + k * 13, { color: col, mono: true, size: 10 });
          }
        });
      }
    };

    // =========================================================== text per state
    const refreshText = () => {
      const badge = L('badge');
      const sname = site === 'bisul' ? L('ctl.bisul') : L('ctl.bohyun');
      switch (state) {
        case 'proposal':
          topLines = [badge, L('topProposal'), L('topProposal2')];
          note = L('noteProposal');
          break;
        case 'beam':
          topLines = [badge, `${L('topBeam')} ${sname}: ${f0(SITE_L[site])} km, ${f1(SITE_OAA[site])}° ${L('offAxis')}`, L('topBeam2')];
          note = L('noteBeam');
          break;
        case 'maxima': {
          const o = { anti, ord, dcp };
          const pj = pApp(L_JP, 0.6, { ...o, rho: RHO_JP });
          const pk = pApp(SITE_L[site], maxE(SITE_L[site], 2), { ...o, rho: RHO_KR });
          topLines = [badge, L('topMaxima'), `${L('kamiokaShort')} ${f1(pj * 100)}% · ${L('koreaShort')} ${f1(pk * 100)}% (${anti ? L('ctl.nubar') : L('ctl.nu')})`];
          note = L('noteMaxima');
          break;
        }
        case 'ordering':
          topLines = [badge, L('topOrdering'), L('topOrdering2')];
          note = L('noteOrdering');
          break;
        case 'detector':
          topLines = [badge, L('topDetector'), view === 'mountain' ? `${sname}: ${L('topDetMountain')}` : L('topDetTank')];
          note = L('noteDetector');
          break;
        case 'event':
          topLines = [badge, flav === 'e' ? L('topEventE') : L('topEventMu'), L('topEvent2')];
          note = `${L('noteEvent')} ${L('noteEventDisc').replace('{n}', f0(PER_DISC))}`;
          break;
        case 'beyond':
          topLines = [badge, `${L('topBeyond')} ${f0(muRate())} ${L('perSecond')} (${deep ? L('ctl.kr') : L('ctl.jp')})`, L('topBeyond2')];
          note = L('noteBeyond');
          break;
      }
    };

    let dirty = true;
    const redraw = () => {
      dirty = true;
      st.wake();
    };
    let lastPose = '';
    tickFn = (dt) => {
      ts = ts >= 1e3 ? ts : ts + dt;
      if (zoomAt >= 0 && ts >= zoomAt && state === 'detector') {
        zoomAt = -1;
        view = 'tank';
        cView.set('tank');
        cam.to(poseFor('detector'), { dur: 2.6 });
        refreshText();
        dirty = true;
      }
      let muActive = false;
      if (state === 'beyond' && !reduced && st.orbit.pose.radius < 2) {
        muClock += dt;
        const n = poisson(rndM, muRate() * dt);
        for (let i = 0; i < n && mus.length < MUMAX; i++) mus.push(spawnMu(muClock));
        mus = mus.filter((m) => muClock - m.born < MU_LIFE);
        muActive = true;
      }
      const moving = cam.tick(dt);
      const pp = st.orbit.pose;
      const key = `${pp.radius.toPrecision(5)},${pp.az.toFixed(4)},${pp.polar.toFixed(4)},${pp.target.map((v) => v.toPrecision(6)).join()}`;
      const camMoved = key !== lastPose;
      lastPose = key;
      const animating = ts < 1e3 && ts < tw + DUR[state];
      if (animating || camMoved || dirty || muActive) {
        update();
        if (animating || camMoved || dirty) drawOverlay();
        dirty = false;
      }
      if (ts < 1e3 && ts >= tw + DUR[state]) {
        frozen = tt();
        ts = 1e3;
      }
      return moving || zoomAt >= 0 || animating || camMoved || muActive;
    };

    const apply = (s: St, immediate: boolean) => {
      const prev = state;
      state = s;
      const imm = immediate || reduced;
      zoomAt = -1;
      ui.only(s === 'beam' ? [cSite] : s === 'maxima' ? [sD, cMode, cSite] : s === 'ordering' ? [cOrd, sD] : s === 'detector' ? [cView, cSite] : s === 'event' ? [cFlav, bNew] : s === 'beyond' ? [cDepth] : []);
      if (s !== 'maxima' && anti) {
        anti = false;
        cMode.set('nu');
      }
      if (s === 'event') makeEvent();
      if (s === 'beyond') resetMuons();
      if (s === 'detector') {
        view = imm || prev === 'event' || prev === 'beyond' ? 'tank' : 'mountain';
        cView.set(view);
      }
      recompute();
      refreshText();
      const pose = poseFor(s);
      const r0 = st.orbit.pose.radius;
      tw = imm ? 0 : clamp(0.6 + 0.3 * Math.abs(Math.log(pose.radius / r0)), 0.7, 3.2);
      ts = imm ? 1e3 : 0;
      frozen = 0;
      cam.to(pose, { immediate: imm, dur: tw });
      if (s === 'detector' && view === 'mountain' && !imm) {
        zoomAt = tw + 2.4;
        tw = zoomAt + 2.6;
      }
      dirty = true;
      update();
      drawOverlay();
      st.render();
      st.wake();
    };
    recompute();
    apply('proposal', true);

    return {
      setState(s, o) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, o.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        if (!cam.busy && zoomAt < 0) cam.to(poseFor(state), { immediate: true });
        dirty = true;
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
        discs.geometry.dispose();
        (discs.material as THREE.Material).dispose();
        evGeo.dispose();
        muGeo.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
