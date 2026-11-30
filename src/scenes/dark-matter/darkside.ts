/**
 * dm.darkside — DarkSide-20k (under construction at LNGS) and its predecessor DarkSide-50 as a rotatable 3D figure
 * (drag, or arrow keys when focused). Units: metres, y up. Geometry and its simplifications: see _dm11-model.ts; numbers
 * with sources in src/data/dark-matter.ts (DS20K_*, DS50_*, AR39_*, LAR_*).
 * States:
 *   goal              membrane cryostat (atmospheric argon) -> steel vessel (inner veto) -> octagonal TPC, a camera move.
 *   why-argon         39Ar decays in the 49.7 t TPC during one maximum drift window (3.48 m / 0.93 mm/us = 3.7 ms), shown
 *                     slowed to 4 s. Expected count = activity x mass x window (atmospheric 1 Bq/kg: ~190).
 *   underground-argon same with underground argon (0.73 mBq/kg, 1400x less: ~0.14 per window); rate and supply-chain insets.
 *   readout           one event: S1 (photons to the SiPM planes), drift (v = 0.93 mm/us), S2 in the 7 mm gas pocket under the
 *                     top plane; pulse strip and top-plane map insets. S1 = 60-400 detected photons (log-uniform);
 *                     S2/S1 ~ 30 (ER) or ~ 8 (NR), and S2 photons per electron = 23 (DS-50 value; DS-20k's not published):
 *                     illustrative. Rays: up to 64 detected photons drawn. Electron cloud spread drawn ~5x.
 *   psd               the same event's S1 photon arrival times: singlet fraction 0.70 (NR) or 0.245 (ER), tau 7 ns / 1.6 us,
 *                     +2 ns offset and ~1.5 ns jitter, so f90 ~ 0.7 / ~ 0.3; f90 vs S1 bands (mean +- 3 binomial sigma, sketch).
 *   vetoes            neutron: enters, scatters once in the TPC, slows down in the Gd-acrylic wall (random walk drawn), is
 *                     captured, ~8 MeV of gamma rays light the inner veto (UAr) seen by the 120 veto PDUs.
 *                     muon: crosses the cryostat, the atmospheric argon (outer veto) lights, seen by the 32 outer PDUs.
 *                     Timing compressed; veto PDU brightness ~ 1/d^2 from the light, illustrative.
 *   ds50              DarkSide-50 beside DarkSide-20k at the same scale, then a zoom into its 36 cm TPC; S2-only inset.
 *   status            the DS-20k cryostat, timeline inset (start window as the sources give it, 2026-2028; ARGO planned).
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp, smooth, approach } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls, type Ctl } from '../shared/figure-controls';
import type { Rect } from '../shared/plot';
import { DM } from '../../data/dark-matter';
import { createOverlay, discTexture, heat, segs, arc } from './_dm7-common';
import {
  AZ0, APO, LD, YG, YC, YS, YA, YGAS, YT, YB, WALL, VES_R, VES_H, SHIELD, CRYO_IN, CRYO_OUT, PDU, N_PDU, DS50_X, DS50_H, DS50_LSV_R, DS50_WCV_D, DS50_WCV_H,
  pduSites, innerVetoSites, outerVetoSites, octRing, octPrism, boxEdges, buildDs50, toLocal, toWorld, octNorm, type VPdu,
} from './_dm11-model';
import { drawStrip, drawTopMap, drawTimes, drawF90, drawRate, drawChain, drawTimeline, drawS2only, erMean, nrMean, f90Sigma, type F90Pt, type TlItem } from './_dm11-insets';

const STATES = ['goal', 'why-argon', 'underground-argon', 'readout', 'psd', 'vetoes', 'ds50', 'status'] as const;
type St = (typeof STATES)[number];
type Kind = 'nr' | 'er';
type Argon = 'aar' | 'uar';
type VKind = 'neutron' | 'muon';

const num = (k: keyof typeof DM) => DM[k].value as number;
const two = (k: keyof typeof DM) => DM[k].value as readonly [number, number];
const V_D = num('LAR_DRIFT_V_MM_US'); // mm/us = m/ms
const DT_MAX = LD / V_D;
const TAU_S = two('LAR_TAU_SINGLET_NS')[1];
const TAU_T = two('LAR_TAU_TRIPLET_NS')[1];
const G2 = num('DS50_G2_PE_PER_E');
const M_ACT_KG = num('DS20K_UAR_ACTIVE_T') * 1000;
const BQ_AAR = num('AR39_AAR_BQ_KG');
const BQ_UAR = num('AR39_UAR_MBQ_KG') / 1000;
const perWin = (bq: number) => bq * M_ACT_KG * (DT_MAX / 1000);
const WIN_S = 4; // figure seconds for one drift window
const MAXR = 64;
const MAXE = 120;
const MAXD = 320;
const CUT0 = AZ0 + Math.PI / 4;
const CUTL = 1.5 * Math.PI;

interface Ray {
  to: number;
  t: number;
}
interface Ev {
  kind: Kind;
  p: V3;
  depth: number;
  dt: number;
  s1: number;
  f90: number;
  times: Float32Array;
  s1pe: Float32Array;
  s1rays: Ray[];
  nTop1: number;
  s2: number;
  ne: number;
  s2pe: Float32Array;
  s2rays: Ray[];
  rec: [number, number];
  cloud: [number, number, number][];
}
interface VetoEv {
  kind: VKind;
  path: V3[]; // neutron: entry, scatter, wall entry, zigzag..., capture; muon: top, bottom
  gam: [V3, V3][];
  light: Float32Array; // inner (120) or outer (32) veto PDUs
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    // ---------------- sensors ----------------
    const sites = pduSites();
    const NP = 2 * N_PDU; // 0..N-1 top, N..2N-1 bottom
    const pY = (i: number) => (i < N_PDU ? YT : YB);
    const pXZ = (i: number) => sites[i % N_PDU];
    const ivs = innerVetoSites();
    const ovs = outerVetoSites();

    // ---------------- event model ----------------
    const pick = (w: Float32Array | number[], u: number) => {
      let tot = 0;
      for (let i = 0; i < w.length; i++) tot += w[i];
      let s = 0;
      for (let i = 0; i < w.length; i++) {
        s += w[i] / tot;
        if (u <= s) return i;
      }
      return w.length - 1;
    };
    const solid = (h: number, x: number, z: number, top: boolean) => {
      const w = new Float32Array(NP);
      for (let i = 0; i < NP; i++) {
        if (i < N_PDU !== top) continue;
        const [sx, sz] = pXZ(i);
        w[i] = h / ((sx - x) ** 2 + (sz - z) ** 2 + h * h) ** 1.5;
      }
      return w;
    };
    const makeEvent = (seed: number, kind: Kind): Ev => {
      const r = mulberry32(seed * 7919 + 29);
      const rr = 0.1 + 1.25 * Math.sqrt(r());
      const ph = AZ0 + (r() - 0.5) * 1.6;
      const x = rr * Math.sin(ph);
      const z = rr * Math.cos(ph);
      const depth = 0.3 + 2.9 * r();
      const y = YG - depth;
      const s1 = 60 * (400 / 60) ** r();
      const n1 = Math.round(s1);
      const ps = kind === 'nr' ? 0.7 + 0.02 * gaussian(r) : 0.245 + 0.01 * gaussian(r);
      const times = new Float32Array(n1);
      let nP = 0;
      for (let k = 0; k < n1; k++) {
        const tau = r() < ps ? TAU_S : TAU_T;
        const t = 2 - tau * Math.log(1 - r() * 0.9999) + 1.5 * Math.abs(gaussian(r));
        times[k] = t;
        if (t < 90) nP++;
      }
      const fTop = 0.25 + 0.15 * (1 - depth / LD);
      const wT = solid(YT - y, x, z, true);
      const wB = solid(y - YB, x, z, false);
      const s1pe = new Float32Array(NP);
      const s1rays: Ray[] = [];
      let nTop1 = 0;
      for (let k = 0; k < n1; k++) {
        const top = r() < fTop;
        const i = pick(top ? wT : wB, r());
        if (top) nTop1++;
        s1pe[i]++;
        if (s1rays.length < MAXR) {
          const [sx, sz] = pXZ(i);
          const d = Math.hypot(sx - x, pY(i) - y, sz - z);
          s1rays.push({ to: i, t: 0.25 + 0.5 * (d / 3.5) + 0.25 * r() });
        }
      }
      const s2 = s1 * (kind === 'er' ? 30 : 8) * Math.exp(0.15 * gaussian(r));
      const ne = Math.round(s2 / G2);
      const w2t = solid(YT - YGAS, x, z, true);
      const w2b = solid(YGAS - YB, x, z, false);
      let st = 0;
      let sb = 0;
      for (let i = 0; i < NP; i++) {
        st += w2t[i];
        sb += w2b[i];
      }
      const s2pe = new Float32Array(NP);
      for (let i = 0; i < NP; i++) s2pe[i] = i < N_PDU ? (0.6 * s2 * w2t[i]) / st : (0.4 * s2 * w2b[i]) / sb;
      const s2rays: Ray[] = [];
      for (let k = 0; k < 40; k++) {
        const top = k < 28;
        s2rays.push({ to: pick(top ? w2t : w2b, r()), t: (top ? 0.9 : 1.1) + 0.5 * r() });
      }
      const cloud = Array.from({ length: Math.min(MAXE, ne) }, () => [gaussian(r), gaussian(r), gaussian(r)] as [number, number, number]);
      return { kind, p: [x, y, z], depth, dt: depth / V_D, s1, f90: nP / n1, times, s1pe, s1rays, nTop1, s2, ne, s2pe, s2rays, rec: [x + 0.01 * gaussian(r), z + 0.01 * gaussian(r)], cloud };
    };

    // 39Ar decays in one drift window
    const makeDecays = (seed: number, ar: Argon) => {
      const r = mulberry32(seed * 104729 + (ar === 'aar' ? 7 : 11));
      const lam = perWin(ar === 'aar' ? BQ_AAR : BQ_UAR);
      let n: number;
      if (lam > 30) n = Math.max(0, Math.round(lam + Math.sqrt(lam) * gaussian(r)));
      else {
        n = 0;
        let p = Math.exp(-lam);
        let s = p;
        const u = r();
        while (u > s && n < 50) {
          n++;
          p *= lam / n;
          s += p;
        }
      }
      const out: { p: V3; t: number }[] = [];
      while (out.length < Math.min(n, MAXD)) {
        const u = (r() * 2 - 1) * APO;
        const v = (r() * 2 - 1) * APO;
        if (octNorm(u, v) > APO) continue;
        const [x, z] = toWorld(u, v);
        out.push({ p: [x, YC + r() * LD, z], t: r() * WIN_S });
      }
      out.sort((a, b) => a.t - b.t);
      return { n, list: out };
    };

    const makeVeto = (seed: number, kind: VKind): VetoEv => {
      const r = mulberry32(seed * 6151 + (kind === 'neutron' ? 3 : 5));
      if (kind === 'muon') {
        const a = AZ0 + Math.PI + (r() - 0.5) * 2;
        const top: V3 = [2.9 * Math.sin(a) + (r() - 0.5), CRYO_IN / 2, 2.9 * Math.cos(a) + (r() - 0.5)];
        const bot: V3 = [top[0] + (r() - 0.5) * 2, -CRYO_IN / 2, top[2] + (r() - 0.5) * 2];
        const light = new Float32Array(ovs.length);
        ovs.forEach((s, i) => {
          // closest point of the track to this PDU, only light from the side it faces
          let best = 1e9;
          for (let k = 0; k <= 40; k++) {
            const f = k / 40;
            const q: V3 = [top[0] + (bot[0] - top[0]) * f, top[1] + (bot[1] - top[1]) * f, top[2] + (bot[2] - top[2]) * f];
            const d: V3 = [q[0] - s.p[0], q[1] - s.p[1], q[2] - s.p[2]];
            if (d[0] * s.n[0] + d[2] * s.n[2] <= 0) continue;
            best = Math.min(best, Math.hypot(...d));
          }
          light[i] = best < 1e8 ? 1 / (0.3 + best * best) : 0;
        });
        return { kind, path: [top, bot], gam: [], light };
      }
      const aIn = AZ0 + Math.PI / 2 + 0.3 + r() * 0.6;
      const yIn = -1 + 2 * r();
      const p0: V3 = [(VES_R - 0.02) * Math.sin(aIn), yIn, (VES_R - 0.02) * Math.cos(aIn)];
      const rr = 0.4 + 0.8 * r();
      const ph = AZ0 + (r() - 0.5) * 1.2;
      const p1: V3 = [rr * Math.sin(ph), -1.2 + 2.4 * r(), rr * Math.cos(ph)];
      const aOut = AZ0 + Math.PI + (r() - 0.5) * 1.5;
      const d: V3 = [Math.sin(aOut), (r() - 0.5) * 0.5, Math.cos(aOut)];
      const p2: V3 = [...p1];
      for (let k = 0; k < 600; k++) {
        const [u, v] = toLocal(p2[0], p2[2]);
        if (octNorm(u, v) >= APO + 0.04) break;
        p2[0] += d[0] * 0.01;
        p2[1] += d[1] * 0.01;
        p2[2] += d[2] * 0.01;
      }
      const path: V3[] = [p0, p1, [...p2]];
      const q: V3 = [...p2];
      for (let k = 0; k < 5; k++) {
        for (let tries = 0; tries < 12; tries++) {
          const s: V3 = [gaussian(r), gaussian(r), gaussian(r)];
          const m = Math.hypot(...s) || 1;
          const c: V3 = [q[0] + (0.04 * s[0]) / m, q[1] + (0.04 * s[1]) / m, q[2] + (0.04 * s[2]) / m];
          const [u, v] = toLocal(c[0], c[2]);
          const nn = octNorm(u, v);
          if (nn > APO + 0.01 && nn < APO + WALL - 0.01) {
            q[0] = c[0];
            q[1] = c[1];
            q[2] = c[2];
            break;
          }
        }
        path.push([...q]);
      }
      const gam: [V3, V3][] = [];
      const rad: V3 = [q[0], 0, q[2]];
      const rm = Math.hypot(rad[0], rad[2]);
      while (gam.length < 4) {
        const s: V3 = [gaussian(r), gaussian(r), gaussian(r)];
        const m = Math.hypot(...s) || 1;
        const dd: V3 = [s[0] / m, s[1] / m, s[2] / m];
        if ((dd[0] * rad[0] + dd[2] * rad[2]) / rm < 0.25) continue;
        const len = 0.25 + 0.35 * r();
        const e: V3 = [q[0] + dd[0] * len, clamp(q[1] + dd[1] * len, -VES_H / 2 + 0.1, VES_H / 2 - 0.1), q[2] + dd[2] * len];
        gam.push([[...q], e]);
      }
      const light = new Float32Array(ivs.length);
      ivs.forEach((s, i) => {
        let v = 0;
        for (const [, e] of gam) {
          const dv: V3 = [e[0] - s.p[0], e[1] - s.p[1], e[2] - s.p[2]];
          if (dv[0] * s.n[0] + dv[2] * s.n[2] <= -0.05) continue;
          v += 1 / (0.05 + dv[0] ** 2 + dv[1] ** 2 + dv[2] ** 2);
        }
        light[i] = v;
      });
      return { kind, path, gam, light };
    };

    // populations for the f90 plot (shape only, seeded)
    const rp = mulberry32(53);
    const pop: F90Pt[] = [];
    for (let i = 0; i < 160; i++) {
      const s1 = 30 + 470 * rp();
      pop.push({ s1, f: clamp(erMean + f90Sigma(erMean, s1) * gaussian(rp), 0.02, 0.98), kind: 'er' });
    }
    for (let i = 0; i < 26; i++) {
      const s1 = 40 + 360 * rp();
      pop.push({ s1, f: clamp(nrMean + f90Sigma(nrMean, s1) * gaussian(rp), 0.02, 0.98), kind: 'nr' });
    }

    let seed = 1;
    let kind: Kind = 'nr';
    let ev = makeEvent(seed, kind);
    const hist: F90Pt[] = [];
    const remember = () => {
      hist.push({ s1: ev.s1, f: ev.f90, kind: ev.kind });
      if (hist.length > 30) hist.shift();
    };
    let argon: Argon = 'aar';
    let dSeed = 1;
    let dec = makeDecays(dSeed, argon);
    let vKind: VKind = 'neutron';
    let vSeed = 1;
    let vev = makeVeto(vSeed, vKind);

    // ---------------- stage ----------------
    let state: St = 'goal';
    let ts = 1e3;
    const lv = { cryo: 1, vessel: 1, ds50: 0 };
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: { az: AZ0 - 0.3, polar: 1.25, radius: 11, target: [0, 0, 0] }, autoRotate: 0.03, tick: (dt) => tickFn(dt) });
    const { scene, c } = st;
    const narrow = () => st.size.w < 600;
    const disc = discTexture(THREE);
    const mats = {
      line: (col: THREE.Color, op: number) => new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false }),
      fill: (col: THREE.Color, op: number, side: THREE.Side = THREE.DoubleSide) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side }),
    };
    const lightBlend = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    const steel = c.mix(dark ? 0.5 : 0.55);
    const m4 = new THREE.Matrix4();
    const q4 = new THREE.Quaternion();
    const zAxis = new THREE.Vector3(0, 0, 1);
    const one = new THREE.Vector3(1, 1, 1);

    // --- cryostat (atmospheric argon) ---
    const cryoG = new THREE.Group();
    scene.add(cryoG);
    const cryoLine = mats.line(steel, 0.6);
    const cryoLine2 = mats.line(steel, 0.3);
    const aarFill = mats.fill(c.accent2.clone(), dark ? 0.06 : 0.045, THREE.BackSide);
    {
      const a: number[] = [];
      boxEdges(a, CRYO_IN);
      cryoG.add(segs(THREE, a, cryoLine));
      const b: number[] = [];
      boxEdges(b, CRYO_OUT);
      cryoG.add(segs(THREE, b, cryoLine2));
      cryoG.add(new THREE.Mesh(new THREE.BoxGeometry(CRYO_IN, CRYO_IN, CRYO_IN), aarFill));
    }

    // --- steel vessel, inner veto argon, plastic shield, veto PDUs ---
    const vesG = new THREE.Group();
    scene.add(vesG);
    const vesFill = mats.fill(steel, dark ? 0.07 : 0.06);
    const vesUar = mats.fill(c.accent2.clone(), dark ? 0.07 : 0.05);
    const vesLine = mats.line(steel, 0.65);
    const shieldLine = mats.line(c.mix(0.45), 0.35);
    vesG.add(new THREE.Mesh(new THREE.CylinderGeometry(VES_R, VES_R, VES_H, 48, 1, true, CUT0, CUTL), vesFill));
    vesG.add(new THREE.Mesh(new THREE.CylinderGeometry(VES_R - 0.02, VES_R - 0.02, VES_H, 48, 1, true, CUT0, CUTL), vesUar));
    {
      const p: number[] = [];
      for (const y of [VES_H / 2, -VES_H / 2]) arc(p, VES_R, y, CUT0, CUT0 + CUTL, 48);
      for (const a of [CUT0, CUT0 + CUTL]) p.push(VES_R * Math.sin(a), VES_H / 2, VES_R * Math.cos(a), VES_R * Math.sin(a), -VES_H / 2, VES_R * Math.cos(a));
      vesG.add(segs(THREE, p, vesLine));
      const s: number[] = [];
      for (const y of [VES_H / 2 + SHIELD, -VES_H / 2 - SHIELD, 0]) arc(s, VES_R + SHIELD, y, CUT0, CUT0 + CUTL, 48);
      vesG.add(segs(THREE, s, shieldLine));
    }
    const vetoOff = c.mix(dark ? 0.32 : 0.3);
    const mkVpdu = (list: VPdu[]) => {
      const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, transparent: true }), list.length);
      list.forEach((s, i) => {
        q4.setFromUnitVectors(zAxis, new THREE.Vector3(...s.n));
        m4.compose(new THREE.Vector3(...s.p), q4, one);
        m.setMatrixAt(i, m4);
        m.setColorAt(i, vetoOff);
      });
      m.frustumCulled = false;
      return m;
    };
    const ivMesh = mkVpdu(ivs);
    const ovMesh = mkVpdu(ovs);
    vesG.add(ivMesh, ovMesh);

    // --- TPC: Gd-acrylic walls, argon, electrodes, optical planes ---
    const tpcG = new THREE.Group();
    scene.add(tpcG);
    const gdFill = mats.fill(c.mix(dark ? 0.6 : 0.35), dark ? 0.1 : 0.12);
    const gdLine = mats.line(c.mix(0.5), 0.45);
    tpcG.add(octPrism(THREE, APO + WALL, YB - 0.06, YT + 0.06, gdFill));
    tpcG.add(octPrism(THREE, APO, YB - 0.06, YT + 0.06, gdFill));
    {
      const p: number[] = [];
      for (const y of [YT + 0.06, YB - 0.06]) {
        octRing(p, APO, y, true);
        octRing(p, APO + WALL, y, true);
      }
      const rc = (a: number) => a / Math.cos(Math.PI / 8);
      for (let k = 1; k <= 7; k++) {
        const t = AZ0 + (k * Math.PI) / 4;
        for (const a of [APO, APO + WALL]) p.push(rc(a) * Math.sin(t), YT + 0.06, rc(a) * Math.cos(t), rc(a) * Math.sin(t), YB - 0.06, rc(a) * Math.cos(t));
      }
      tpcG.add(segs(THREE, p, gdLine));
    }
    const larFill = mats.fill(c.accent2.clone(), dark ? 0.14 : 0.08);
    tpcG.add(octPrism(THREE, APO - 0.005, YB, YS, larFill));
    const surfLine = mats.line(c.accent2.clone(), 0.8);
    {
      const p: number[] = [];
      octRing(p, APO - 0.005, YS, false);
      tpcG.add(segs(THREE, p, surfLine));
    }
    const elMat = mats.line(c.fg.clone(), dark ? 0.28 : 0.3);
    for (const y of [YG, YA, YC]) {
      const p: number[] = [];
      octRing(p, APO, y, false);
      for (let x = -APO + 0.2; x < APO; x += 0.2) {
        // wires along world z, clipped to the octagon (sampled)
        let z0 = 0;
        while (z0 < 2 * APO) {
          const [u, v] = toLocal(x, z0 + 0.01);
          if (octNorm(u, v) > APO) break;
          z0 += 0.01;
        }
        let z1 = 0;
        while (z1 < 2 * APO) {
          const [u, v] = toLocal(x, -z1 - 0.01);
          if (octNorm(u, v) > APO) break;
          z1 += 0.01;
        }
        p.push(x, y, -z1, x, y, z0);
      }
      tpcG.add(segs(THREE, p, elMat));
    }
    const pduOff = c.mix(dark ? 0.3 : 0.22);
    const pduMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(PDU * 0.92, PDU * 0.92), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), NP);
    {
      const qx = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      const qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), AZ0 - Math.PI / 8);
      const qq = qy.multiply(qx);
      for (let i = 0; i < NP; i++) {
        const [x, z] = pXZ(i);
        m4.compose(new THREE.Vector3(x, pY(i), z), qq, one);
        pduMesh.setMatrixAt(i, m4);
        pduMesh.setColorAt(i, pduOff);
      }
    }
    pduMesh.frustumCulled = false;
    tpcG.add(pduMesh);

    // --- DarkSide-50 ---
    const d50 = buildDs50(THREE, mats, c, dark);
    scene.add(d50.g);
    const d50Op = [...d50.lines, ...d50.fills].map((m) => [m, m.opacity] as const);

    // --- event objects ---
    const evG = new THREE.Group();
    scene.add(evG);
    const mkLine2 = (dashed: boolean, col: THREE.Color, n = 2) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * n), 3));
      const mat = dashed ? new THREE.LineDashedMaterial({ color: col, dashSize: 0.06, gapSize: 0.045, transparent: true }) : new THREE.LineBasicMaterial({ color: col, transparent: true });
      const l = new THREE.Line(g, mat);
      l.frustumCulled = false;
      evG.add(l);
      return {
        l,
        set(pts: V3[]) {
          const pa = g.getAttribute('position') as THREE.BufferAttribute;
          pts.slice(0, n).forEach((p, i) => pa.setXYZ(i, ...p));
          pa.needsUpdate = true;
          g.setDrawRange(0, Math.min(n, pts.length));
          if (dashed) l.computeLineDistances();
        },
      };
    };
    const inWimp = mkLine2(true, c.fg.clone());
    const outWimp = mkLine2(true, c.fg.clone());
    const beta = mkLine2(false, c.accent.clone());
    const nPath = mkLine2(true, c.fg.clone(), 12);
    const muLine = mkLine2(false, c.fg.clone());
    const recLine = mkLine2(true, c.accent.clone());
    const gamG = new THREE.BufferGeometry();
    gamG.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(8 * 3), 3));
    const gamL = new THREE.LineSegments(gamG, new THREE.LineBasicMaterial({ color: c.accent, transparent: true }));
    gamL.frustumCulled = false;
    evG.add(gamL);
    const mkFlash = (size: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
      const mat = new THREE.PointsMaterial({ color: c.accent, size, sizeAttenuation: false, map: disc, transparent: true, depthWrite: false, blending: lightBlend });
      const p = new THREE.Points(g, mat);
      p.frustumCulled = false;
      evG.add(p);
      return { p, mat };
    };
    const flash = mkFlash(46);
    const flash2 = mkFlash(34);
    const evMark = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true }));
    evG.add(evMark);
    const mkRays = () => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MAXR * 6), 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: c.accent, transparent: true, opacity: dark ? 0.5 : 0.55, blending: lightBlend, depthWrite: false }));
      l.frustumCulled = false;
      evG.add(l);
      return l;
    };
    const rays1 = mkRays();
    const rays2 = mkRays();
    const mkPts = (n: number, col: THREE.Color, size: number, blend = false) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3));
      const mat = new THREE.PointsMaterial({ color: col, size, sizeAttenuation: false, map: disc, transparent: true, depthWrite: false, alphaTest: blend ? 0 : 0.05, blending: blend ? lightBlend : THREE.NormalBlending });
      const p = new THREE.Points(g, mat);
      p.frustumCulled = false;
      evG.add(p);
      return { p, g, mat };
    };
    const ePts = mkPts(MAXE, c.fg.clone(), 4);
    const decNew = mkPts(MAXD, c.accent.clone(), 13, true);
    const decOld = mkPts(MAXD, c.fg.clone(), 4);

    // ---------------- HUD ----------------
    const hud = st.hud;
    const side = (sgn: number, y: number, r: number): V3 => {
      const a = AZ0 - 0.3 + sgn * (Math.PI / 2 - 0.12);
      return [r * Math.sin(a), y, r * Math.cos(a)];
    };
    const aCryo = hud.anchor(L('cryo'), [CRYO_IN / 2, CRYO_IN / 2 - 0.6, CRYO_IN / 2], { dx: 8 });
    const aVes = hud.anchor(L('vessel'), side(1, VES_H / 2 - 0.3, VES_R), { dx: 8 });
    const aOv = hud.anchor(L('outerVeto'), side(-1, -1.2, VES_R + SHIELD), { dx: -8, align: 'right' });
    const aIv = hud.anchor(L('innerVeto'), side(-1, 0.9, APO + WALL + 0.2), { dx: -8, align: 'right' });
    const aGd = hud.anchor(L('gdWall'), side(1, -0.6, APO + WALL), { dx: 8 });
    const aTop = hud.anchor(L('topPlane'), side(-1, YT + 0.12, APO), { dx: -8, align: 'right' });
    const aBot = hud.anchor(L('botPlane'), side(-1, YB - 0.12, APO), { dx: -8, align: 'right' });
    const aTpc = hud.anchor(L('tpcArgon'), side(1, 0.6, APO), { dx: 8 });
    const aGas = hud.anchor(L('gasPocket'), [0, 0, 0], { dx: 10, dy: -6 });
    const aPart = hud.anchor('', [0, 0, 0], { dx: 8, dy: -8 });
    const aRec = hud.anchor('', [0, 0, 0], { dx: 12, color: th.accent });
    const aCloud = hud.anchor('', [0, 0, 0], { dx: 14, dy: -12, mono: true });
    const aCap = hud.anchor('', [0, 0, 0], { dx: 10, dy: 10, color: th.accent });
    const aD50 = hud.anchor(L('ds50Tpc'), [DS50_X, 0, 0], { dx: 10, color: th.accent });
    const aD50s = hud.anchor(L('ds50Lsv'), [DS50_X + DS50_LSV_R * 0.7, DS50_LSV_R * 0.7, 0], { dx: 8 });
    const aD50w = hud.anchor(L('ds50Wcv'), [DS50_X + DS50_WCV_D / 2, DS50_WCV_H / 2 - 0.5, 0], { dx: 8 });
    const aD20 = hud.anchor(L('ds20kTpc'), side(1, YT, APO), { dx: 8, color: th.accent });
    const aD50pm = hud.anchor(L('ds50Pmts'), [DS50_X, DS50_H / 2 + 0.1, 0], { dx: 10 });
    const allA = [aCryo, aVes, aOv, aIv, aGd, aTop, aBot, aTpc, aGas, aPart, aRec, aCloud, aCap, aD50, aD50s, aD50w, aD20, aD50pm];
    const hInfo = hud.fixed('left:14px;top:12px;line-height:1.5;white-space:normal;max-width:min(320px, 44%)');
    const hNote = hud.fixed('left:14px;bottom:12px;line-height:1.4;white-space:normal;opacity:.8;max-width:calc(100% - 28px)');

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const replay = () => apply(state, false, true);
    const bNew = ui.button(L('ctlNew'), () => {
      if (state === 'vetoes') {
        vSeed++;
        vev = makeVeto(vSeed, vKind);
      } else {
        seed++;
        ev = makeEvent(seed, kind);
        remember();
      }
      replay();
    });
    const cKind = ui.choice<Kind>(
      L('ctlKind'),
      [
        { value: 'nr', label: L('ctlNR') },
        { value: 'er', label: L('ctlER') },
      ],
      'nr',
      (v) => {
        kind = v;
        seed++;
        ev = makeEvent(seed, kind);
        remember();
        replay();
      },
    );
    const cArgon = ui.choice<Argon>(
      L('ctlArgon'),
      [
        { value: 'aar', label: L('ctlAar') },
        { value: 'uar', label: L('ctlUar') },
      ],
      'aar',
      (v) => {
        argon = v;
        dec = makeDecays(dSeed, argon);
        replay();
      },
    );
    const bWin = ui.button(L('ctlWindow'), () => {
      dSeed++;
      dec = makeDecays(dSeed, argon);
      replay();
    });
    const cVeto = ui.choice<VKind>(
      L('ctlParticle'),
      [
        { value: 'neutron', label: L('ctlNeutron') },
        { value: 'muon', label: L('ctlMuon') },
      ],
      'neutron',
      (v) => {
        vKind = v;
        vSeed++;
        vev = makeVeto(vSeed, vKind);
        replay();
      },
    );
    const ctlFor: Record<St, Ctl[]> = {
      goal: [],
      'why-argon': [cArgon, bWin],
      'underground-argon': [cArgon, bWin],
      readout: [bNew, cKind],
      psd: [bNew, cKind],
      vetoes: [bNew, cVeto],
      ds50: [],
      status: [],
    };

    // ---------------- timing ----------------
    const T_S1 = 1.0;
    const T_DR = 2.4;
    const driftDur = () => Math.max(1.2, (4.4 * ev.dt) / DT_MAX);
    const tS2 = () => T_DR + driftDur() + 0.2;
    const endT = (s: St) =>
      ({ goal: 3.4, 'why-argon': WIN_S + 0.8, 'underground-argon': WIN_S + 0.8, readout: tS2() + 2.2, psd: 2.8, vetoes: 4.8, ds50: 4.2, status: 3.2 })[s];

    // ---------------- overlay (insets) ----------------
    const ov = createOverlay(ctx.container);
    const g = ov.g;
    const col = (w: number, h: number, hh: number, y = 64): Rect => {
      const ww = Math.min(340, w * 0.4);
      return { x: w - ww - 14, y, w: ww, h: Math.min(hh, h - y - 14) };
    };
    const band = (): number => {
      if (!narrow()) return 0;
      switch (state) {
        case 'why-argon':
        case 'underground-argon':
        case 'readout':
          return 122;
        case 'ds50':
          return ts > 2.2 ? 122 : 0;
        case 'status':
          return 178;
        default:
          return 0;
      }
    };
    const TL: TlItem[] = [
      { y0: 2013.8, y1: 2019, label: L('tl50'), row: 0 },
      { y0: 2015.3, label: L('tlUar'), row: 1 },
      { y0: 2018.2, label: L('tlResults'), row: 2 },
      { y0: 2023.4, y1: 2025.2, label: L('tlCryo'), row: 3 },
      { y0: 2025, y1: 2026.5, label: L('tlPdu'), row: 4 },
      { y0: 2026.8, y1: 2028.3, label: L('tlFill'), row: 5 },
      { y0: 2028.3, y1: 2038, label: L('tlRun'), planned: true, row: 6 },
      { y0: 2034, label: L('tlArgo'), planned: true, row: 7 },
    ];
    const drawInsets = () => {
      ov.begin(st.size.w, st.size.h);
      const w = st.size.w;
      const h = st.size.h;
      const n = narrow();
      if (state === 'why-argon' || state === 'underground-argon') {
        const a = smooth(0, 0.4, ts);
        const R1 = n ? { x: 8, y: h - 120, w: state === 'underground-argon' ? w * 0.42 - 10 : w - 16, h: 112 } : col(w, h, 170);
        drawRate(g, ctx, R1, a, { aar: perWin(BQ_AAR), uar: perWin(BQ_UAR), which: argon, L, narrow: n });
        if (state === 'underground-argon') {
          const R2 = n ? { x: w * 0.42, y: h - 120, w: w * 0.58 - 8, h: 112 } : { ...col(w, h, 150, R1.y + R1.h + 10) };
          drawChain(g, ctx, R2, smooth(0.5, 1.2, ts), [
            [L('chain1'), L('chain1b')],
            [L('chain2'), L('chain2b')],
            [L('chain3'), L('chain3b')],
          ]);
        }
      } else if (state === 'readout') {
        const s2on = ts >= tS2();
        const R1 = n ? { x: 8, y: h - 112, w: s2on ? w * 0.56 - 12 : w - 16, h: 104 } : col(w, h, 128);
        const cur = ts >= T_DR && ts < tS2() ? ev.dt * clamp((ts - T_DR) / driftDur()) : -1;
        drawStrip(g, ctx, R1, smooth(0.6, 1.0, ts), {
          s1: ev.s1,
          s2: ev.s2,
          dt: ev.dt,
          tMax: 4,
          s1A: smooth(T_S1 + 0.2, T_S1 + 0.8, ts),
          s2A: smooth(tS2() + 0.3, tS2() + 1.0, ts),
          cur,
          dtMark: ts > tS2() + 1.2,
          head: n ? stripHead : L('pduSum'),
          axis: n ? L('timeAxisS') : L('timeAxis'),
        });
        if (s2on) {
          const R2 = n ? { x: w * 0.56, y: h - 112, w: w * 0.44 - 8, h: 104 } : col(w, h, Math.min(220, h * 0.34), R1.y + R1.h + 10);
          const top = ev.s2pe.subarray(0, N_PDU);
          drawTopMap(g, ctx, R2, smooth(tS2() + 0.3, tS2() + 0.7, ts), {
            sites,
            pe: top,
            size: PDU,
            extent: APO + 0.12,
            az: st.orbit.pose.az,
            lit: smooth(tS2() + 0.6, tS2() + 1.2, ts),
            rec: ts > tS2() + 1.4 ? ev.rec : null,
            title: n ? L('mapTitleS') : L('mapTitle'),
          });
        }
      } else if (state === 'psd') {
        const R1: Rect = n ? { x: 8, y: h * 0.4, w: w - 16, h: h * 0.22 } : { x: w * 0.46, y: 56, w: w * 0.54 - 14, h: Math.min(200, h * 0.34) };
        const R2: Rect = n ? { x: 8, y: h * 0.63, w: w - 16, h: h * 0.37 - 8 } : { x: R1.x, y: R1.y + R1.h + 10, w: R1.w, h: Math.min(h - R1.y - R1.h - 24, 330) };
        drawTimes(g, ctx, R1, smooth(0, 0.4, ts), { times: ev.times, prog: smooth(0.2, 1.6, ts), f90: ev.f90, kind: ev.kind, title: n ? L('timesTitleS') : L('timesTitle'), axis: L('timesAxis'), first: L('first90'), narrow: n });
        drawF90(g, ctx, R2, smooth(0.2, 0.6, ts), { pop, hist: hist.slice(0, -1), ev: { s1: ev.s1, f: ev.f90, kind: ev.kind }, ts, L, narrow: n });
      } else if (state === 'ds50' && ts > 2.2) {
        const R = n ? { x: 8, y: h - 120, w: w - 16, h: 112 } : col(w, h, 150);
        drawS2only(g, ctx, R, smooth(2.4, 2.9, ts), { ts: ts - 2.4, L, narrow: n });
      } else if (state === 'status') {
        const R: Rect = n ? { x: 8, y: h - 178, w: w - 16, h: 170 } : { x: 14, y: h - 196, w: Math.min(w - 28, 760), h: 182 };
        drawTimeline(g, ctx, R, smooth(0, 0.4, ts), { items: TL, prog: smooth(0.2, 2.4, ts), title: L('tlTitle'), foot: L('tlFoot') });
      }
    };

    // ---------------- per-frame ----------------
    const tmpC = new THREE.Color();
    const hotC = new THREE.Color();
    const paintPlanes = (pe: Float32Array | null, rays: Ray[] | null, clock: number) => {
      let mx = 0;
      if (pe) for (let i = 0; i < NP; i++) mx = Math.max(mx, pe[i]);
      const arrive = new Float32Array(NP).fill(1e9);
      if (rays) for (const r of rays) arrive[r.to] = Math.min(arrive[r.to], r.t);
      const front = rays && rays.length ? Math.max(...rays.slice(0, 3).map((r) => r.t)) : 0;
      for (let i = 0; i < NP; i++) {
        if (!pe || pe[i] <= 0 || mx <= 0) {
          pduMesh.setColorAt(i, pduOff);
          continue;
        }
        const u = pe[i] / mx;
        const tA = arrive[i] < 1e8 ? arrive[i] : front;
        const k = smooth(tA, tA + 0.15, clock);
        hotC.set(heat(th, Math.sqrt(u)));
        tmpC.copy(pduOff).lerp(hotC, k * Math.min(1, u * 10));
        pduMesh.setColorAt(i, tmpC);
      }
      if (pduMesh.instanceColor) pduMesh.instanceColor.needsUpdate = true;
    };
    const paintVeto = (mesh: THREE.InstancedMesh, w: Float32Array | null, k: number) => {
      let mx = 0;
      if (w) for (let i = 0; i < w.length; i++) mx = Math.max(mx, w[i]);
      for (let i = 0; i < mesh.count; i++) {
        if (!w || mx <= 0 || k <= 0) {
          mesh.setColorAt(i, vetoOff);
          continue;
        }
        const u = w[i] / mx;
        hotC.set(heat(th, Math.sqrt(u)));
        tmpC.copy(vetoOff).lerp(hotC, k * Math.min(1, u * 6));
        mesh.setColorAt(i, tmpC);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    const setRays = (l: THREE.LineSegments, rays: Ray[], from: V3, clock: number, travel: number) => {
      const pa = l.geometry.getAttribute('position') as THREE.BufferAttribute;
      let n = 0;
      for (const r of rays.slice(0, MAXR)) {
        const [x, z] = pXZ(r.to);
        const to: V3 = [x, pY(r.to), z];
        const f = clamp((clock - (r.t - travel)) / travel);
        if (f <= 0) continue;
        pa.setXYZ(2 * n, ...from);
        pa.setXYZ(2 * n + 1, from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f, from[2] + (to[2] - from[2]) * f);
        n++;
      }
      pa.needsUpdate = true;
      l.geometry.setDrawRange(0, 2 * n);
    };
    const lerp3 = (a: V3, b: V3, f: number): V3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    const hideAll = () => {
      for (const o of [inWimp.l, outWimp.l, beta.l, nPath.l, muLine.l, recLine.l, gamL, flash.p, flash2.p, evMark, rays1, rays2, ePts.p, decNew.p, decOld.p]) o.visible = false;
    };
    let lastInfo = '';
    let stripHead = '';
    const info = (html: string, note: string) => {
      const key = html + '|' + note;
      if (key === lastInfo) return;
      lastInfo = key;
      hInfo.innerHTML = html;
      hNote.textContent = note;
    };
    const layoutHud = () => {
      const n = narrow();
      const b = band();
      hInfo.style.top = n ? '' : '12px';
      hInfo.style.bottom = n ? `${b > 0 ? b + 8 : 34}px` : '';
      hInfo.style.maxWidth = n ? 'calc(100% - 28px)' : state === 'psd' ? 'min(300px, 40%)' : 'min(320px, 44%)';
      hInfo.style.display = n && state === 'psd' ? 'none' : '';
      hNote.style.display = n && (b > 0 || state === 'psd') ? 'none' : '';
      const ctl = ctlFor[state].length > 0;
      hNote.style.bottom = n ? '12px' : state === 'status' ? '206px' : ctl ? '52px' : '12px';
      hNote.style.maxWidth = n ? 'calc(100% - 28px)' : state === 'psd' ? '42%' : 'calc(100% - 28px)';
      aTop.el.textContent = n ? L('topPlaneS') : L('topPlane');
      aBot.el.textContent = n ? L('botPlaneS') : L('botPlane');
    };

    const update = () => {
      const [ex, ey, ez] = ev.p;
      hideAll();
      cryoG.visible = lv.cryo > 0.01;
      cryoLine.opacity = 0.6 * lv.cryo;
      cryoLine2.opacity = 0.3 * lv.cryo;
      aarFill.opacity = (dark ? 0.06 : 0.045) * lv.cryo;
      vesG.visible = lv.vessel > 0.01;
      vesFill.opacity = (dark ? 0.07 : 0.06) * lv.vessel;
      vesUar.opacity = (dark ? 0.07 : 0.05) * lv.vessel;
      vesLine.opacity = 0.65 * lv.vessel;
      shieldLine.opacity = 0.35 * lv.vessel;
      (ivMesh.material as THREE.MeshBasicMaterial).opacity = lv.vessel;
      (ovMesh.material as THREE.MeshBasicMaterial).opacity = lv.vessel;
      d50.g.visible = lv.ds50 > 0.01;
      for (const [m, o] of d50Op) m.opacity = o * lv.ds50;
      for (const a of allA) a.alpha = 0;
      const n = narrow();
      let pe: Float32Array | null = null;
      let rays: Ray[] | null = null;
      let clock = ts;
      let ivLight: Float32Array | null = null;
      let ovLight: Float32Array | null = null;
      let vk = 0;
      hInfo.style.opacity = '1';

      if (state === 'goal') {
        const zoomed = ts > 1.6;
        if (!zoomed) {
          aCryo.alpha = 1;
          aVes.alpha = n ? 0 : 1;
        } else {
          const k = smooth(2.2, 2.8, ts);
          for (const a of [aTop, aBot, aTpc, aVes]) a.alpha = k;
          aGd.alpha = n ? 0 : k;
          aIv.alpha = n ? 0 : k;
        }
        info(L('infoGoal').replace(/\n/g, '<br>'), L('noteGoal'));
      } else if (state === 'why-argon' || state === 'underground-argon') {
        const now = ts;
        const pn = decNew.g.getAttribute('position') as THREE.BufferAttribute;
        const po = decOld.g.getAttribute('position') as THREE.BufferAttribute;
        let a = 0;
        let b = 0;
        let seen = 0;
        for (const d of dec.list) {
          if (d.t > now) break;
          seen++;
          if (now - d.t < 0.45) pn.setXYZ(a++, ...d.p);
          else po.setXYZ(b++, ...d.p);
        }
        pn.needsUpdate = po.needsUpdate = true;
        decNew.g.setDrawRange(0, a);
        decOld.g.setDrawRange(0, b);
        decNew.p.visible = a > 0;
        decOld.p.visible = b > 0;
        decOld.mat.opacity = 0.75;
        const tw = DT_MAX * clamp(ts / WIN_S);
        const scaled = dec.list.length < dec.n ? Math.round((seen * dec.n) / dec.list.length) : seen;
        aTpc.alpha = n ? 0 : 1;
        aTpc.el.textContent = L('tpcArgon');
        const rate = (argon === 'aar' ? BQ_AAR : BQ_UAR) * M_ACT_KG;
        stripHead = '';
        info(
          `<b>${argon === 'aar' ? L('aar') : L('uar')}</b><br>${f0(rate)} ${L('decaysPerS')}<br>t = ${f2(tw)} / ${f2(DT_MAX)} ms: ${f0(scaled)} ${L('decays')}`,
          argon === 'aar' ? L('noteAar') : L('noteUar'),
        );
      } else if (state === 'readout') {
        const nr = ev.kind === 'nr';
        // particle in
        if (nr) {
          const dirIn: V3 = [-0.55, -0.25, 0.8];
          const start: V3 = [ex - dirIn[0] * 6, ey - dirIn[1] * 6, ez - dirIn[2] * 6];
          inWimp.set([start, lerp3(start, ev.p, clamp(ts / 0.9))]);
          inWimp.l.visible = ts < T_DR + 0.5;
          if (ts > 0.9 && ts < T_DR + 0.5) {
            const dOut: V3 = [-0.45, -0.45, 0.77];
            outWimp.set([ev.p, [ex + dOut[0] * 5 * clamp((ts - 0.9) / 1.2), ey + dOut[1] * 5 * clamp((ts - 0.9) / 1.2), ez + dOut[2] * 5 * clamp((ts - 0.9) / 1.2)]]);
            outWimp.l.visible = true;
          }
          aPart.el.textContent = n ? L('wimpS') : L('wimp');
          aPart.pos = lerp3(start, ev.p, 0.55);
          aPart.alpha = ts < T_S1 ? 1 : 0;
        } else {
          beta.set([ev.p, [ex + 0.08 * smooth(0.3, 0.9, ts), ey + 0.05 * smooth(0.3, 0.9, ts), ez - 0.03]]);
          beta.l.visible = ts > 0.3 && ts < T_DR + 0.5;
          aPart.el.textContent = n ? L('ar39S') : L('ar39');
          aPart.pos = [ex, ey, ez];
          aPart.alpha = ts < T_S1 + 0.6 ? smooth(0.2, 0.5, ts) : 0;
        }
        evMark.visible = true;
        evMark.position.set(ex, ey, ez);
        // S1
        if (ts >= T_S1) {
          const c1 = ts - T_S1;
          flash.p.visible = c1 < 1.2;
          flash.p.position.set(ex, ey, ez);
          flash.mat.opacity = (1 - smooth(0.15, 1.0, c1)) * smooth(0, 0.1, c1);
          rays1.visible = ts < T_DR + 0.3;
          setRays(rays1, ev.s1rays, ev.p, c1, 0.45);
          pe = ev.s1pe;
          rays = ev.s1rays;
          clock = c1;
        }
        // drift
        if (ts >= T_DR && ts < tS2() + 0.9) {
          const u = clamp((ts - T_DR) / driftDur());
          const pa = ePts.g.getAttribute('position') as THREE.BufferAttribute;
          const sig = 0.008 + 0.05 * Math.sqrt((u * ev.dt) / DT_MAX);
          const y0 = ts < tS2() ? ey + (YG - ey) * u : YG + (YA - YG) * clamp((ts - tS2()) / 0.6);
          ev.cloud.forEach(([gx, gy, gz], i) => pa.setXYZ(i, ex + gx * sig, ts < tS2() ? Math.min(YG - 0.002, y0 + gy * sig * 0.6) : y0, ez + gz * sig));
          pa.needsUpdate = true;
          ePts.g.setDrawRange(0, ev.cloud.length);
          ePts.p.visible = true;
          ePts.mat.opacity = 1 - smooth(tS2() + 0.5, tS2() + 0.9, ts);
          recLine.set([ev.p, [ex, YG, ez]]);
          recLine.l.visible = ts < tS2();
          aCloud.el.textContent = `${f0(ev.ne)} e⁻`;
          aCloud.pos = [ex, y0, ez];
          aCloud.alpha = ts < tS2() ? 1 : 0;
        }
        // S2
        if (ts >= tS2()) {
          const c2 = ts - tS2();
          flash2.p.visible = true;
          flash2.p.position.set(ex, YGAS, ez);
          flash2.mat.size = 80;
          flash2.mat.opacity = smooth(0.4, 0.7, c2) * (1 - 0.6 * smooth(1.6, 2.4, c2));
          rays2.visible = true;
          setRays(rays2, ev.s2rays, [ex, YGAS, ez], c2, 0.35);
          pe = ev.s2pe;
          rays = ev.s2rays;
          clock = c2;
          aGas.pos = [ex, YA, ez];
          aGas.alpha = n ? 0 : smooth(0.6, 1.0, c2);
        }
        const phase = ts < T_S1 ? 0 : ts < T_DR ? 1 : ts < tS2() ? 2 : 3;
        stripHead =
          phase <= 1
            ? `S1: ${f0(ev.s1)} (${L('top')} ${f0(ev.nTop1)} · ${L('bottom')} ${f0(Math.round(ev.s1) - ev.nTop1)})`
            : phase === 2
              ? `${f2(ev.depth)} m ÷ ${f2(V_D)} mm/µs = ${f2(ev.dt)} ms`
              : `S2: ${f0(ev.s2)} = ${f0(ev.ne)} e⁻ × ${f0(G2)}`;
        const lines = [
          nr ? L('infoNR') : L('infoER'),
          phase >= 1 ? `S1: ${f0(ev.s1)} ${L('photons')} (${L('top')} ${f0(ev.nTop1)} · ${L('bottom')} ${f0(Math.round(ev.s1) - ev.nTop1)})` : '',
          phase >= 2 ? `${L('driftV')} → Δt = ${f2(ev.dt)} ms` : '',
          phase >= 3 ? `S2: ${f0(ev.s2)} ${L('photons')} = ${f0(ev.ne)} e⁻ × ${f0(G2)}` : '',
        ].filter(Boolean);
        info(lines.join('<br>'), phase < 2 ? L('noteS1') : phase === 2 ? L('noteDrift') : L('noteS2'));
        aTop.alpha = n ? 0 : phase === 1 || phase === 3 ? 0.8 : 0;
      } else if (state === 'psd') {
        evMark.visible = true;
        evMark.position.set(ex, ey, ez);
        rays1.visible = true;
        setRays(rays1, ev.s1rays, ev.p, 9, 0.45);
        pe = ev.s1pe;
        rays = ev.s1rays;
        clock = 9;
        const isNr = ev.f90 > 0.5;
        info(`f₉₀ = ${f2(ev.f90)}: ${isNr ? L('inNR') : L('inER')}`, L('notePsd'));
      } else if (state === 'vetoes') {
        if (vev.kind === 'neutron') {
          const P = vev.path;
          // segment timing: 0-1.2 to the scatter, 1.2-2.0 to the wall, 2.0-3.0 random walk, capture at 3.0
          const tt = [0, 1.2, 2.0, ...P.slice(3).map((_, i) => 2.0 + ((i + 1) * 1.0) / (P.length - 3))];
          const pts: V3[] = [P[0]];
          for (let i = 1; i < P.length; i++) {
            if (ts <= tt[i - 1]) break;
            const f = clamp((ts - tt[i - 1]) / (tt[i] - tt[i - 1]));
            pts.push(lerp3(P[i - 1], P[i], f));
            if (f < 1) break;
          }
          nPath.set(pts);
          nPath.l.visible = true;
          const cap = P[P.length - 1];
          // scatter flash (a nuclear recoil in the TPC: looks like a WIMP)
          if (ts > 1.2) {
            flash.p.visible = true;
            flash.p.position.set(...P[1]);
            flash.mat.opacity = Math.min(1, 0.75 * (1 - smooth(1.5, 2.6, ts)) + 0.25);
            aRec.el.textContent = n ? L('nScatterS') : L('nScatter');
            aRec.pos = P[1];
            aRec.alpha = smooth(1.2, 1.5, ts);
          }
          if (ts > 3.0) {
            flash2.p.visible = true;
            flash2.p.position.set(...cap);
            flash2.mat.size = 40;
            flash2.mat.opacity = 1 - 0.7 * smooth(3.4, 4.2, ts);
            const f = smooth(3.0, 3.8, ts);
            const pa = gamG.getAttribute('position') as THREE.BufferAttribute;
            vev.gam.forEach(([a, b], i) => {
              pa.setXYZ(2 * i, ...a);
              pa.setXYZ(2 * i + 1, ...lerp3(a, b, f));
            });
            pa.needsUpdate = true;
            gamG.setDrawRange(0, 2 * vev.gam.length);
            gamL.visible = true;
            aCap.el.textContent = n ? L('nCaptureS') : L('nCapture');
            aCap.pos = cap;
            aCap.alpha = smooth(3.1, 3.4, ts);
          }
          ivLight = vev.light;
          vk = smooth(3.6, 4.2, ts);
          aPart.el.textContent = L('neutron');
          aPart.pos = lerp3(P[0], P[1], 0.3);
          aPart.alpha = ts < 1.6 ? 1 : 0;
          aIv.alpha = n ? 0 : 1;
          aGd.alpha = n ? 0 : 1;
          const tag = ts > 4.2;
          info(`${L('infoNeutron')}${tag ? '<br>' + L('vetoed') : ''}`, L('noteNeutron'));
        } else {
          const [a, b] = vev.path;
          muLine.set([a, lerp3(a, b, clamp(ts / 1.4))]);
          muLine.l.visible = true;
          ovLight = vev.light;
          vk = smooth(1.2, 1.9, ts);
          aPart.el.textContent = L('muon');
          aPart.pos = lerp3(a, b, 0.2);
          aPart.alpha = 1;
          aOv.alpha = 1;
          aCryo.alpha = n ? 0 : 1;
          info(`${L('infoMuon')}${ts > 2 ? '<br>' + L('vetoed') : ''}`, L('noteMuon'));
        }
      } else if (state === 'ds50') {
        const z = ts > 2.2;
        if (!z) {
          aD50.alpha = aD20.alpha = 1;
          aD50s.alpha = n ? 0 : 1;
          aD50w.alpha = n ? 0 : 1;
          aCryo.alpha = n ? 0 : 1;
          aD50.el.textContent = L('ds50Tpc');
        } else {
          const k = smooth(2.8, 3.3, ts);
          aD50.alpha = k;
          aD50.el.textContent = n ? L('ds50MassS') : L('ds50Mass');
          aD50pm.alpha = n ? 0 : k;
        }
        info(L('infoDs50').replace(/\n/g, '<br>'), L('noteDs50'));
      } else if (state === 'status') {
        aCryo.alpha = n ? 0 : 1;
        info(L('infoStatus').replace(/\n/g, '<br>'), L('noteStatus'));
      }
      paintPlanes(pe, rays, clock);
      paintVeto(ivMesh, ivLight, vk);
      paintVeto(ovMesh, ovLight, vk);
      drawInsets();
    };

    let zoomDone = true;
    tickFn = (dt) => {
      if (dt > 0) ts += dt;
      const tg = {
        cryo: state === 'goal' ? (ts < 1.6 ? 1 : 0.35) : state === 'status' || state === 'ds50' ? 1 : state === 'vetoes' ? (vKind === 'muon' ? 0.8 : 0.3) : 0.15,
        vessel: state === 'goal' || state === 'vetoes' || state === 'status' || state === 'ds50' ? 1 : 0.35,
        ds50: state === 'ds50' ? 1 : 0,
      };
      let moving = false;
      for (const k of Object.keys(tg) as (keyof typeof tg)[]) {
        lv[k] = dt > 0 ? approach(lv[k], tg[k], dt, 0.3) : tg[k];
        if (Math.abs(lv[k] - tg[k]) > 1e-3) moving = true;
        else lv[k] = tg[k];
      }
      if (!zoomDone && ((state === 'goal' && ts > 1.6) || (state === 'ds50' && ts > 2.2))) {
        zoomDone = true;
        st.orbit.goTo(pose(state), false);
        layoutHud();
      }
      update();
      return moving || ts < endT(state);
    };

    const pose = (s: St): OrbitPose => {
      const n = narrow();
      const az = AZ0 - 0.3;
      const aside = (p: OrbitPose): OrbitPose => (n ? p : { ...p, target: [p.target[0] + 0.13 * p.radius * Math.cos(az), p.target[1], p.target[2] - 0.13 * p.radius * Math.sin(az)] });
      switch (s) {
        case 'goal':
          return ts > 1.6 || ctx.reducedMotion ? { az, polar: 1.26, radius: n ? 14 : 11.5, target: [0, n ? -1.0 : 0, 0] } : { az, polar: 1.18, radius: 30, target: [0, 0, 0] };
        case 'why-argon':
        case 'underground-argon':
        case 'readout':
          return aside({ az, polar: 1.3, radius: n ? 12 : 9.5, target: [0, n ? -1.6 : 0, 0] });
        case 'psd': {
          const rx = Math.cos(az);
          const rz = -Math.sin(az);
          return n ? { az, polar: 1.3, radius: 13, target: [0, -2.9, 0] } : { az, polar: 1.3, radius: 12.5, target: [2.6 * rx, 0, 2.6 * rz] };
        }
        case 'vetoes':
          return { az, polar: 1.22, radius: n ? 15 : 12.5, target: [0, n ? -1.2 : 0, 0] };
        case 'ds50':
          return ts > 2.2 || ctx.reducedMotion
            ? aside({ az: az + 0.1, polar: 1.28, radius: n ? 2.4 : 1.9, target: [DS50_X, n ? -0.25 : 0, 0] })
            : { az, polar: 1.25, radius: n ? 52 : 38, target: [DS50_X / 2, n ? -3 : 0, 0] };
        case 'status':
          return { az, polar: 1.2, radius: n ? 34 : 28, target: [0, n ? -4.5 : -2.6, 0] };
      }
    };

    const apply = (s: St, immediate: boolean, replayIt = false) => {
      const prev = state;
      state = s;
      if (!replayIt) {
        if (s === 'why-argon' && argon !== 'aar') {
          argon = 'aar';
          dec = makeDecays(dSeed, argon);
        }
        if (s === 'underground-argon' && argon !== 'uar') {
          argon = 'uar';
          dec = makeDecays(dSeed, argon);
        }
      }
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      zoomDone = true;
      if ((s === 'goal' || s === 'ds50') && !immediate && !ctx.reducedMotion && (prev !== s || !replayIt)) {
        // whole site first, then in: a camera move, not a cut
        st.orbit.goTo(pose(s), false);
        zoomDone = false;
      } else if (!replayIt) st.orbit.goTo(pose(s), immediate);
      if (immediate || ctx.reducedMotion) {
        lv.cryo = s === 'goal' ? 0.35 : s === 'status' || s === 'ds50' ? 1 : s === 'vetoes' ? 0.3 : 0.15;
        lv.vessel = s === 'goal' || s === 'vetoes' || s === 'status' || s === 'ds50' ? 1 : 0.35;
        lv.ds50 = s === 'ds50' ? 1 : 0;
      }
      ui.only(ctlFor[s]);
      cKind.set(kind);
      cArgon.set(argon);
      cVeto.set(vKind);
      layoutHud();
      lastInfo = '';
      update();
      st.render();
      st.wake();
    };
    remember();
    apply('goal', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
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
