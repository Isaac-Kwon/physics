/**
 * det.belle2 — Belle II at SuperKEKB (KEK, Tsukuba) as a rotatable 3D figure (wave 12, index-only explainer `belle2`).
 * Units: metres; z = solenoid axis, +z forward (7 GeV electrons, boost), y up; origin at the interaction point.
 * Detector geometry: _d12b-geo.ts (contract docs/research/w12-belle2-geo-contract.md); event generator and detector
 * response: _d12b-phys.ts (simplifications listed there). Printed numbers: src/data/detectors.ts (BELLE2_*).
 * Drawn to scale, with a cutaway wedge. Shown as a replay: particles are slowed by about 10^9 (scale changes per state),
 * Cherenkov photons in TOP likewise; B flights in the IP view are slowed by about 10^12.
 * States: collide (whole detector, beams, one event) → boost (IP view, µm scale, symmetric / KEKB / SuperKEKB beams, Δt inset)
 * → vertex (PXD + SVD hits, then zoom to the two decay vertices) → tracking (CDC hits, drift circles, curvature → p_T)
 * → pid (one TOP bar: photon zigzag + x–t pattern inset; ARICH ring) → calo (ECL crystals, KLM hits of muons and K_L)
 * → event (everything, channel choice, M_bc–ΔE inset).
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp } from '../shared/canvas2d';
import { createStage3D, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { DET } from '../../data/detectors';
import { createInset, lut, poseFrom, ease } from './_d7a-common';
import { buildBelle2Geo, GEO, PARTS, type PartId } from './_d12b-geo';
import {
  generate,
  LOOKUP,
  pointAt,
  topPhotons,
  topPhotonAt,
  toLab,
  arichPhotons,
  arichRing,
  dtPdf,
  massOf,
  BEAM_E,
  C_LIGHT_M_PS,
  N_QUARTZ,
  add,
  sub,
  len,
  scale,
  type BelleEvent,
  type Particle,
  type Channel,
  type Beams,
  type TopPhoton,
  type ArichPhoton,
} from './_d12b-phys';

const STATES = ['collide', 'boost', 'vertex', 'tracking', 'pid', 'calo', 'event'] as const;
type St = (typeof STATES)[number];
const HALF_X = (DET.BELLE2_CROSSING_MRAD.value as number) / 2000; // half crossing angle, rad
const BF = DET.BELLE2_B_FIELD_T.value as number;
const [PXD1, PXD2] = DET.BELLE2_PXD_R_MM.value as readonly [number, number];
const [SVD1, SVD4] = DET.BELLE2_SVD_R_MM.value as readonly [number, number];
const DZ_MEAN = DET.BELLE2_MEAN_DZ_UM.value as number;

/** A set of primitives revealed in order of a key (path length): sorted once, shown with setDrawRange. */
interface Timed {
  obj: THREE.LineSegments | THREE.Points;
  keys: Float32Array;
  per: number;
  set(items: { k: number; v: number[]; c?: number[] }[]): void;
  reveal(k: number): void;
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const fN = (v: number, d = 0) => ctx.formatNumber(v, { minimumFractionDigits: d, maximumFractionDigits: d });
    const sx = (s: string) => `<span style="font:11px var(--font-mono,monospace)">${s}</span>`;

    // ---------------- stage + geometry ----------------
    const POSES: Record<St, ReturnType<typeof poseFrom>> = {
      collide: poseFrom([0.75, 0.42, -0.52], 15.5, [0, 0, 0.3]),
      boost: poseFrom([0.5, 0.42, 0.02], 0.0015, [0, 0, 0]),
      vertex: poseFrom([0.72, 0.5, -0.4], 0.62, [0, 0, 0.06]),
      tracking: poseFrom([0.22, 0.28, -1], 4.6, [0, 0, 0.35]),
      pid: poseFrom([0.85, 0.45, -0.2], 5.6, [0, 0, 0.6]),
      calo: poseFrom([0.75, 0.5, -0.45], 13.5, [0, 0, 0.3]),
      event: poseFrom([0.7, 0.55, -0.5], 15, [0, 0, 0.3]),
    };
    let state: St = 'collide';
    let ts = 0;
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: POSES.collide, autoRotate: 0.03, tick: (dt) => tickFn(dt) });
    const { scene, c, camera } = st;
    const geo = buildBelle2Geo(THREE, { c, dark, quality: ctx.quality });
    scene.add(geo.root);
    LOOKUP.eclCell = geo.eclCell;
    LOOKUP.eclNeighbours = geo.eclNeighbours;
    const LUT = lut(THREE, dark);
    const narrow = () => st.size.w < 600;
    const cSig = c.accent;
    const cTag = c.accent2;
    const cNeu = c.mix(0.6);
    const blend = dark ? THREE.AdditiveBlending : THREE.NormalBlending;
    const lmat = (o: number, vc = false, col?: THREE.Color) =>
      new THREE.LineBasicMaterial({ color: col ?? 0xffffff, vertexColors: vc, transparent: true, opacity: o, depthWrite: false });
    const pmat = (size: number, vc = true, col?: THREE.Color) =>
      new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: vc, color: col ?? 0xffffff, transparent: true, depthWrite: false });

    const timed = (kind: 'lines' | 'points', mat: THREE.Material, per: number): Timed => {
      const g = new THREE.BufferGeometry();
      const obj = kind === 'lines' ? new THREE.LineSegments(g, mat) : new THREE.Points(g, mat);
      obj.frustumCulled = false;
      obj.renderOrder = 3;
      scene.add(obj);
      const t: Timed = {
        obj,
        keys: new Float32Array(0),
        per,
        set(items) {
          items.sort((a, b) => a.k - b.k);
          const pos = new Float32Array(items.length * per * 3);
          const col = new Float32Array(items.length * per * 3);
          items.forEach((it, i) => {
            pos.set(it.v, i * per * 3);
            if (it.c) col.set(it.c, i * per * 3);
            else col.fill(1, i * per * 3, (i + 1) * per * 3);
          });
          obj.geometry.dispose();
          const ng = new THREE.BufferGeometry();
          ng.setAttribute('position', new THREE.BufferAttribute(pos, 3));
          ng.setAttribute('color', new THREE.BufferAttribute(col, 3));
          obj.geometry = ng;
          t.keys = Float32Array.from(items.map((i) => i.k));
          t.reveal(0);
        },
        reveal(k) {
          let lo = 0;
          let hi = t.keys.length;
          while (lo < hi) {
            const m = (lo + hi) >> 1;
            if (t.keys[m] <= k) lo = m + 1;
            else hi = m;
          }
          obj.geometry.setDrawRange(0, lo * per);
        },
      };
      return t;
    };
    const rgb = (col: THREE.Color, n: number) => {
      const out: number[] = [];
      for (let i = 0; i < n; i++) out.push(col.r, col.g, col.b);
      return out;
    };

    // ---------------- static helpers drawn by the scene: beams, bunches, vertex markers ----------------
    const beamMat = lmat(0.55, false, c.mix(0.55));
    const beamDir = (e: boolean): V3 => (e ? [Math.sin(HALF_X), 0, Math.cos(HALF_X)] : [-Math.sin(HALF_X), 0, -Math.cos(HALF_X)]);
    const beamG = new THREE.BufferGeometry();
    {
      const de = beamDir(true);
      const dp = beamDir(false);
      beamG.setAttribute('position', new THREE.Float32BufferAttribute([...scale(de, -6), ...scale(de, 6), ...scale(dp, -6), ...scale(dp, 6)], 3));
    }
    const beams = new THREE.LineSegments(beamG, beamMat);
    beams.frustumCulled = false;
    scene.add(beams);
    const bunchMat = new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, depthWrite: false });
    const bunchE = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), bunchMat);
    const bunchP = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), bunchMat);
    scene.add(bunchE, bunchP);
    const vMarkMat = [new THREE.MeshBasicMaterial({ color: cSig, transparent: true, depthWrite: false }), new THREE.MeshBasicMaterial({ color: cTag, transparent: true, depthWrite: false })];
    const vMark = vMarkMat.map((m) => new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), m));
    scene.add(...vMark);
    const ipMark = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, depthWrite: false }));
    scene.add(ipMark);

    // ---------------- event layers ----------------
    const trkMat = lmat(1, true);
    const trk = timed('lines', trkMat, 2);
    const neuMat = lmat(0.5, true);
    const neu = timed('lines', neuMat, 2);
    const nuMat = lmat(0.35, false, c.mix(0.5));
    const nuL = timed('lines', nuMat, 2);
    const fltMat = lmat(1, true);
    const flt = timed('lines', fltMat, 2);
    const vxdMat = pmat(5);
    const vxd = timed('points', vxdMat, 1);
    const cdcMat = pmat(3);
    const cdcP = timed('points', cdcMat, 1);
    const NC = 14;
    const circMat = lmat(0.7, true);
    const circ = timed('lines', circMat, NC * 2);
    const klmMat = pmat(6);
    const klm = timed('points', klmMat, 1);
    // ECL lit crystals
    const MAXLIT = 400;
    const litMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
    const lit = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), litMat, MAXLIT);
    lit.frustumCulled = false;
    lit.renderOrder = 2;
    scene.add(lit);
    // highlighted track (tracking): fitted circle
    const fitMat = new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.05, gapSize: 0.04, transparent: true, depthWrite: false });
    const fit = new THREE.LineLoop(new THREE.BufferGeometry(), fitMat);
    fit.frustumCulled = false;
    scene.add(fit);
    // PID: TOP photons and hits, probe bar outline; ARICH photons, hits, expected rings
    const phMat = new THREE.LineBasicMaterial({ color: dark ? c.accent : c.accent, transparent: true, opacity: 0.55, depthWrite: false, blending: blend });
    const ph = timed('lines', phMat, 2);
    const phHitMat = pmat(5, false, c.accent);
    const phHit = timed('points', phHitMat, 1);
    const barMat = lmat(0.9, false, c.accent);
    const bar = new THREE.LineSegments(new THREE.BufferGeometry(), barMat);
    bar.frustumCulled = false;
    scene.add(bar);
    const arMat = new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.6, depthWrite: false, blending: blend });
    const ar = timed('lines', arMat, 2);
    const arHitMat = pmat(5, false, c.accent2);
    const arHit = timed('points', arHitMat, 1);
    const ringMats = [c.fg, c.accent2].map((col) => new THREE.LineDashedMaterial({ color: col, dashSize: 0.012, gapSize: 0.01, transparent: true, depthWrite: false }));
    const rings = ringMats.map((m) => {
      const l = new THREE.LineLoop(new THREE.BufferGeometry(), m);
      l.frustumCulled = false;
      scene.add(l);
      return l;
    });

    // ---------------- event state ----------------
    let channel: Channel = 'jpsiks';
    let beamsSel: Beams = 'skekb';
    let seed = 0;
    let probeSp: 'pi' | 'K' = 'K';
    let ev: BelleEvent = generate('jpsiks', beamsSel, 0);
    let probeTop: Particle | null = null;
    let probeAr: Particle | null = null;
    let probeTrk: Particle | null = null;
    let topPh: TopPhoton[] = [];
    let topExp: { pi: TopPhoton[]; K: TopPhoton[] } = { pi: [], K: [] };
    let arPh: ArichPhoton[] = [];
    const effChannel = () => (state === 'event' ? channel : 'jpsiks');
    const good = (e: BelleEvent) => {
      if (e.channel !== 'jpsiks') return true;
      const hasKL = e.parts.some((p) => p.sp === 'KL' && p.klm.length > 0);
      const hasTop = e.parts.some((p) => (p.sp === 'K' || p.sp === 'pi') && p.top && len(p.p) > 0.6);
      const hasAr = e.parts.some((p) => p.q !== 0 && p.arich && len(p.p) > 0.6);
      return hasKL && hasTop && hasAr;
    };
    const regen = (searchFrom?: number) => {
      const ch = effChannel();
      if (searchFrom !== undefined) {
        seed = searchFrom;
        for (let i = 0; i < 120; i++) {
          const e = generate(ch, beamsSel, seed);
          if (good(e)) break;
          seed++;
        }
      }
      ev = generate(ch, beamsSel, seed);
      buildEvent();
    };

    // reveal key per particle: path of the parents before it (K_S, D, tau flights) + own path
    const colOf = (p: Particle) => (p.sp === 'gamma' || p.sp === 'KL' ? cNeu : p.side === 0 ? cSig : cTag);
    const buildEvent = () => {
      const T: { k: number; v: number[]; c?: number[] }[] = [];
      const N: typeof T = [];
      const NU: typeof T = [];
      const V: typeof T = [];
      const C: typeof T = [];
      const CI: typeof T = [];
      const K: typeof T = [];
      for (const p of ev.parts) {
        const col = colOf(p);
        const cc = rgb(col, 2);
        const target = p.sp === 'nu' ? NU : p.q === 0 ? N : T;
        for (let i = 0; i + 1 < p.pts.length; i++) target.push({ k: p.s0 + p.cum[i], v: [...p.pts[i], ...p.pts[i + 1]], c: cc });
        for (const h of p.vxd) V.push({ k: p.s0 + h.s, v: [...h.p], c: rgb(col, 1) });
        for (const h of p.cdc) {
          const Lr = GEO.cdc.layers[h.l];
          const a = Lr.phi0 + (h.cell * Math.PI * 2) / Lr.n;
          const wx = Lr.r * Math.cos(a);
          const wy = Lr.r * Math.sin(a);
          C.push({ k: p.s0 + h.s, v: [wx, wy, h.p[2]], c: rgb(col, 1) });
          const v: number[] = [];
          const rr = Math.max(0.0015, h.d);
          for (let j = 0; j < NC; j++) {
            const a0 = (j / NC) * Math.PI * 2;
            const a1 = ((j + 1) / NC) * Math.PI * 2;
            v.push(wx + rr * Math.cos(a0), wy + rr * Math.sin(a0), h.p[2], wx + rr * Math.cos(a1), wy + rr * Math.sin(a1), h.p[2]);
          }
          CI.push({ k: p.s0 + h.s, v, c: rgb(col, NC * 2) });
        }
        for (const h of p.klm) K.push({ k: p.s0 + h.s, v: [...h.p], c: rgb(p.sp === 'KL' ? cNeu : col, 1) });
      }
      trk.set(T);
      neu.set(N);
      nuL.set(NU);
      vxd.set(V);
      cdcP.set(C);
      circ.set(CI);
      klm.set(K);
      // flights (IP view): key = 0 at the start, revealed by the B clock
      const F: typeof T = [];
      for (const f of ev.flights) {
        const col = f.side === 0 ? cSig : cTag;
        const n = 24;
        for (let i = 0; i < n; i++) {
          const a = add(f.a, sub(f.b, f.a), i / n);
          const b = add(f.a, sub(f.b, f.a), (i + 1) / n);
          F.push({ k: f.kind === 'B' ? (i + 1) / n : 1 + (i + 1) / n, v: [...a, ...b], c: rgb(col, 2) });
        }
      }
      flt.set(F);
      // ECL lit crystals, coloured by energy (log scale 20 MeV .. 5 GeV)
      const m4 = new THREE.Matrix4();
      let n = 0;
      const tmp = new THREE.Color();
      [...ev.ecl.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, MAXLIT)
        .forEach(([cell, e]) => {
          if (e < 0.005) return;
          geo.eclMatrix(cell, m4);
          lit.setMatrixAt(n, m4);
          const t = clamp(Math.log(e / 0.02) / Math.log(5 / 0.02));
          tmp.copy(LUT[Math.round(t * (LUT.length - 1))]);
          lit.setColorAt(n++, tmp);
        });
      lit.count = n;
      lit.instanceMatrix.needsUpdate = true;
      if (lit.instanceColor) lit.instanceColor.needsUpdate = true;
      // probes
      const cand = ev.parts.filter((p) => (p.sp === 'K' || p.sp === 'pi') && p.top).sort((a, b) => (b.sp === 'K' ? 1 : 0) - (a.sp === 'K' ? 1 : 0) || len(b.p) - len(a.p));
      probeTop = cand[0] ?? null;
      const candA = ev.parts.filter((p) => p.q !== 0 && p.arich && p.sp !== 'mu').sort((a, b) => len(b.p) - len(a.p));
      probeAr = candA[0] ?? ev.parts.find((p) => p.q !== 0 && p.arich) ?? null;
      probeTrk = [...ev.parts].filter((p) => p.q !== 0).sort((a, b) => b.cdc.length - a.cdc.length)[0] ?? null;
      buildFit();
      buildPid();
      POSES.boost = microPose();
      hudDirty = true;
    };
    const microPose = () => {
      const span = Math.max(len(ev.vSig), len(ev.vTag), Math.abs(ev.dz));
      const mid = scale(add(ev.vSig, ev.vTag), 0.5);
      return poseFrom([0.5, 0.42, 0.02], Math.max(0.0011, 3.6 * span), [mid[0] * 0.5, mid[1] * 0.5, mid[2]]);
    };
    const vertexIn = () => {
      const mid = scale(add(ev.vSig, ev.vTag), 0.5);
      return poseFrom([0.62, 0.45, -0.2], Math.max(0.0025, 5 * Math.abs(ev.dz)), mid);
    };
    const pT = (p: Particle) => Math.hypot(p.p[0], p.p[1]);
    const buildFit = () => {
      const p = probeTrk;
      if (!p) return;
      const R = pT(p) / (0.299792458 * BF);
      const h = -Math.sign(p.q);
      const phi0 = Math.atan2(p.p[1], p.p[0]);
      const xc = p.x0[0] - h * R * Math.sin(phi0);
      const yc = p.x0[1] + h * R * Math.cos(phi0);
      const mid = p.cdc.length ? p.cdc[Math.floor(p.cdc.length / 2)].p[2] : 0.3;
      const pts: THREE.Vector3[] = [];
      for (let k = 0; k < 160; k++) {
        const a = (k / 160) * Math.PI * 2;
        pts.push(new THREE.Vector3(xc + R * Math.cos(a), yc + R * Math.sin(a), mid));
      }
      fit.geometry.dispose();
      fit.geometry = new THREE.BufferGeometry().setFromPoints(pts);
      fit.computeLineDistances();
      fitMat.dashSize = fitMat.gapSize = Math.max(0.02, R * 0.03);
    };
    const buildPid = () => {
      const r = mulberry32(77 + seed);
      topPh = [];
      topExp = { pi: [], K: [] };
      arPh = [];
      const P: { k: number; v: number[] }[] = [];
      const H: { k: number; v: number[] }[] = [];
      const bp: number[] = [];
      if (probeTop?.top) {
        const t = probeTop.top;
        const f = geo.topFrame(t.k);
        const pm = len(probeTop.p);
        const m = massOf(probeSp);
        const beta = pm / Math.hypot(pm, m);
        const tof = (probeTop.s0 + t.s) / (beta * 0.299792458);
        const thMax = Math.acos(1 / N_QUARTZ);
        const thc = Math.acos(Math.min(1, 1 / (N_QUARTZ * beta)));
        const nDet = Math.round(22 * (Math.sin(thc) / Math.sin(thMax)) ** 2);
        topPh = topPhotons(f, t.p, t.dir, pm, m, tof, 700, nDet, r);
        topExp = { pi: topPhotons(f, t.p, t.dir, pm, massOf('pi'), (probeTop.s0 + t.s) / ((pm / Math.hypot(pm, massOf('pi'))) * 0.299792458), 900, 0, r), K: topPhotons(f, t.p, t.dir, pm, massOf('K'), (probeTop.s0 + t.s) / ((pm / Math.hypot(pm, massOf('K'))) * 0.299792458), 900, 0, r) };
        // 3D: all detected photons + some undetected ones, sampled along their folded path
        const draw = [...topPh.filter((o) => o.det), ...topPh.filter((o) => !o.det).slice(0, Math.round(26 * ctx.quality))];
        for (const o of draw) {
          const n = Math.max(20, Math.round(o.L / 0.06));
          let a = toLab(f, topPhotonAt(o, 0));
          for (let i = 1; i <= n; i++) {
            const s = (o.L * i) / n;
            const b = toLab(f, topPhotonAt(o, s));
            P.push({ k: s, v: [...a, ...b] });
            a = b;
          }
          if (o.det) H.push({ k: o.L, v: [...a] });
        }
        // the bar outline
        const T = GEO.top;
        const zc = (T.z0 + T.z1) / 2;
        const cor = (su: number, sv: number, w: number) => toLab(f, [(su * T.w) / 2, (sv * T.t) / 2, w - zc]);
        for (const [su, sv] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ])
          bp.push(...cor(su, sv, T.zPrism), ...cor(su, sv, T.z1));
        for (const w of [T.zPrism, T.z0, T.z1]) {
          const q = [cor(-1, -1, w), cor(1, -1, w), cor(1, 1, w), cor(-1, 1, w)];
          for (let i = 0; i < 4; i++) bp.push(...q[i], ...q[(i + 1) % 4]);
        }
        POSES.pid = poseFrom([Math.cos((t.k / T.n) * Math.PI * 2) * 0.85, Math.sin((t.k / T.n) * Math.PI * 2) * 0.85 + 0.35, -0.3], 5.4, [f.c[0] * 0.45, f.c[1] * 0.45, 0.65]);
      }
      ph.set(P);
      phHit.set(H);
      bar.geometry.dispose();
      bar.geometry = new THREE.BufferGeometry();
      bar.geometry.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
      const A: { k: number; v: number[] }[] = [];
      const AH: { k: number; v: number[] }[] = [];
      if (probeAr?.arich) {
        const a = probeAr.arich;
        const pm = len(probeAr.p);
        const nDet = 12;
        arPh = arichPhotons(a.p, a.dir, pm, massOf(probeSp), nDet, r);
        for (const o of arPh) {
          const d = len(sub(o.b, o.a));
          A.push({ k: d, v: [...o.a, ...o.b] });
          AH.push({ k: d, v: [...o.b] });
        }
        (['pi', 'K'] as const).forEach((s, i) => {
          const pts = arichRing(a.p, a.dir, pm, massOf(s)).map((q) => new THREE.Vector3(...q));
          rings[i].geometry.dispose();
          rings[i].geometry = new THREE.BufferGeometry().setFromPoints(pts.length ? pts : [new THREE.Vector3()]);
          rings[i].computeLineDistances();
        });
      }
      ar.set(A);
      hudDirty = true;
      arHit.set(AH);
    };

    // ---------------- HUD ----------------
    const hud = st.hud;
    const PART_LBL: Partial<Record<PartId, string>> = { pxd: 'pxd', svd: 'svd', cdc: 'cdc', top: 'top', arich: 'arich', ecl: 'ecl', solenoid: 'solenoid', klm: 'klm' };
    const aPart = Object.fromEntries((Object.keys(PART_LBL) as PartId[]).map((p) => [p, hud.anchor(L(`part.${p}`), geo.labelPos[p], { align: 'left', dx: 6 })])) as Record<PartId, ReturnType<typeof hud.anchor>>;
    const aBeamE = hud.anchor('', [0, 0, -3], { dx: 8, dy: -10 });
    const aBeamP = hud.anchor('', [0, 0, 3], { dx: 8, dy: -10 });
    const aSig = hud.anchor('', [0, 0, 0], { color: th.accent, dx: 10, dy: -12 });
    const aTag = hud.anchor('', [0, 0, 0], { color: th.accent2, dx: 10, dy: 12 });
    const aIP = hud.anchor(L('ip'), [0, 0, 0], { align: 'right', dx: -10, dy: 12 });
    const aDz = hud.anchor('', [0, 0, 0], { mono: true, align: 'center', dy: 26 });
    const aProbe = hud.anchor('', [0, 0, 0], { color: th.accent, dx: 10, dy: -10 });
    const aProbe2 = hud.anchor('', [0, 0, 0], { color: th.accent2, dx: 10, dy: -10 });
    const aRead = hud.anchor(L('mcp'), [0, 0, 0], { align: 'right', dx: -10 });
    const aTrk: ReturnType<typeof hud.anchor>[] = Array.from({ length: 6 }, () => hud.anchor('', [0, 0, 0], { dx: 6, dy: -6 }));
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55;white-space:normal');
    const hNote = hud.fixed('left:14px;opacity:.75;white-space:normal');
    const hScale = hud.fixed('right:14px;top:62px;text-align:center', true);
    let hudDirty = true;

    // ---------------- controls ----------------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const replay = () => {
      ts = ctx.reducedMotion ? 1e3 : 0;
      st.wake();
    };
    const ctlNew = ui.button(L('ctl.newEvent'), () => {
      regen(seed + 1);
      if (state === 'boost' || state === 'pid') st.orbit.goTo(POSES[state], false);
      replay();
    });
    const eTxt = (b: Beams) => {
      const [e1, e2] = BEAM_E[b];
      return b === 'sym' ? L('ctl.sym') : `${b === 'kekb' ? 'KEKB' : 'SuperKEKB'} ${fN(e1, e1 % 1 ? 1 : 0)} + ${fN(e2, e2 % 1 ? 1 : 0)}`;
    };
    const ctlBeams = ui.choice(
      L('ctl.beams'),
      (['sym', 'kekb', 'skekb'] as Beams[]).map((b) => ({ value: b, label: eTxt(b) })),
      beamsSel,
      (v) => {
        beamsSel = v;
        regen();
        st.orbit.goTo(POSES.boost, false);
        replay();
      },
    );
    const ctlSp = ui.choice(
      L('ctl.particle'),
      [
        { value: 'pi', label: 'π' },
        { value: 'K', label: 'K' },
      ],
      probeSp,
      (v) => {
        probeSp = v;
        buildPid();
        replay();
      },
    );
    const ctlCh = ui.choice(
      L('ctl.channel'),
      [
        { value: 'jpsiks', label: 'J/ψ K⁰S' },
        { value: 'kstgamma', label: 'K*⁰γ' },
        { value: 'taunu', label: 'τν' },
      ],
      channel,
      (v) => {
        channel = v as Channel;
        regen();
        replay();
      },
    );

    // ---------------- insets ----------------
    const inset = createInset(ctx);
    const insetRect = () => {
      const w = st.size.w;
      const h = st.size.h;
      if (narrow()) {
        const ih = Math.min(150, h * 0.3);
        return { x: 8, y: h - ih - 8, w: w - 16, h: ih };
      }
      const iw = Math.min(340, w * 0.42);
      const ih = Math.min(210, h * 0.36);
      return { x: w - iw - 12, y: h - ih - 12, w: iw, h: ih };
    };
    const hasInset = (s: St) => s === 'boost' || s === 'pid' || s === 'event';
    const drawInset = () => {
      const g = inset.begin(st.size.w, st.size.h);
      if (!hasInset(state)) return;
      const a = clamp((ts - 0.4) / 0.6);
      if (a <= 0) return;
      const R = insetRect();
      g.save();
      g.globalAlpha = a;
      inset.panel(R.x, R.y, R.w, R.h);
      const P = { x: R.x + 46, y: R.y + 26, w: R.w - 62, h: R.h - 62 };
      if (state === 'boost') {
        const pl = plot(g, ctx, P, { min: -7, max: 7, label: L('dtAxis'), ticks: [-6, -3, 0, 3, 6].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 0.3, label: L('rateAxis'), ticks: [] });
        pl.axes();
        const sym = ev.bg < 0.01;
        const al = sym ? 0.3 : 1;
        pl.curve((x) => dtPdf(x, 1), { color: th.accent, width: 1.8, alpha: al });
        pl.curve((x) => dtPdf(x, -1), { color: th.accent2, width: 1.8, alpha: al, dash: [5, 3] });
        pl.text(2.6, dtPdf(1.8, 1) + 0.03, L('tagB0'), { color: th.accent, align: 'left', alpha: al });
        pl.text(-2.6, dtPdf(-1.8, 1) + 0.035, L('tagB0bar'), { color: th.accent2, align: 'right', alpha: al });
        const dtZ = ev.dz / (Math.max(1e-6, ev.bg) * C_LIGHT_M_PS);
        if (!sym && Math.abs(dtZ) < 7) {
          pl.vline(dtZ, { dash: [3, 3], alpha: 0.7 });
          pl.dot(dtZ, dtPdf(dtZ, ev.q), 3.4, ev.q > 0 ? th.accent : th.accent2);
        }
        inset.text(sym ? L('insetSym') : L('insetDt'), R.x + 10, R.y + 13, { size: 11, alpha: 0.85 });
      } else if (state === 'pid') {
        const all = [...topExp.pi, ...topExp.K];
        const tMax = all.length ? Math.min(80, Math.ceil(all.map((o) => o.t).sort((x, y) => x - y)[Math.floor(all.length * 0.9)] / 5) * 5 + 5) : 50;
        const tMin = all.length ? Math.max(0, Math.floor(Math.min(...all.map((o) => o.t)) - 1)) : 0;
        const W = GEO.top.w * 100;
        const pl = plot(g, ctx, P, { min: tMin, max: tMax, label: L('tAxis') }, { min: 0, max: W, label: L('xAxis'), ticks: [0, 45].map((v) => ({ v, label: String(v) })) });
        pl.axes();
        g.save();
        g.beginPath();
        g.rect(P.x, P.y, P.w, P.h);
        g.clip();
        const exp = (arr: TopPhoton[], col: string) => {
          g.fillStyle = col;
          g.globalAlpha = a * 0.35;
          for (const o of arr) g.fillRect(pl.X(o.t) - 0.8, pl.Y((o.x + GEO.top.w / 2) * 100) - 0.8, 1.6, 1.6);
        };
        exp(topExp.pi, th.fg);
        exp(topExp.K, th.accent2);
        g.globalAlpha = a;
        const sNow = (ts - 0.8) * 3.2 - 0; // photon path revealed (m)
        for (const o of topPh) if (o.det && o.L <= sNow) pl.dot(o.t, (o.x + GEO.top.w / 2) * 100, 3, th.accent);
        g.restore();
        inset.text(L('insetTop'), R.x + 10, R.y + 13, { size: 11, alpha: 0.85 });
        inset.text(`π ${L('expected')}`, R.x + R.w - 10, R.y + 13, { size: 11, align: 'right', color: th.fg, alpha: 0.7 });
        inset.text(`K ${L('expected')}`, R.x + R.w - 10, R.y + 28, { size: 11, align: 'right', color: th.accent2, alpha: 0.9 });
      } else if (state === 'event') {
        const pl = plot(g, ctx, P, { min: 5.2, max: 5.3, label: L('mbcAxis'), ticks: [5.2, 5.25, 5.3].map((v) => ({ v, label: fN(v, 2) })) }, { min: -0.3, max: 0.3, label: L('dEAxis'), ticks: [-0.2, 0, 0.2].map((v) => ({ v, label: fN(v, 1) })) });
        pl.axes();
        g.save();
        g.strokeStyle = th.fg;
        g.globalAlpha = a * 0.5;
        g.setLineDash([4, 3]);
        g.strokeRect(pl.X(5.27), pl.Y(0.05), pl.X(5.29) - pl.X(5.27), pl.Y(-0.05) - pl.Y(0.05));
        g.restore();
        pl.text(5.205, 0.24, L('sigBox'), { align: 'left', alpha: 0.7 });
        if (ts > 2.6) pl.dot(clamp(ev.reco.mbc, 5.2, 5.3), clamp(ev.reco.dE, -0.3, 0.3), 3.6, ev.reco.which === 'sig' ? th.accent : th.accent2);
        inset.text(ev.reco.which === 'sig' ? L('insetSig') : L('insetTagB'), R.x + 10, R.y + 13, { size: 11, alpha: 0.85 });
      }
      g.restore();
    };

    // ---------------- text ----------------
    const chName = (ch: Channel, q: number) =>
      ch === 'jpsiks' ? `${q > 0 ? 'B̄⁰' : 'B⁰'} → J/ψ K⁰S` : ch === 'kstgamma' ? `${q > 0 ? 'B̄⁰ → K̄*⁰' : 'B⁰ → K*⁰'}γ` : `B${ev.parts.find((p) => p.sp === 'mu' && p.side === 0)?.q === 1 ? '⁺' : '⁻'} → τν`;
    const tagName = () => (ev.channel === 'taunu' ? (ev.parts.find((p) => p.sp === 'mu' && p.side === 0)?.q === 1 ? 'B⁻' : 'B⁺') : ev.q > 0 ? 'B⁰' : 'B̄⁰');
    const um = (m: number) => `${fN(m * 1e6)} µm`;
    const writeHud = () => {
      const nar = narrow();
      let top = '';
      let note = '';
      const [e1, e2] = BEAM_E[beamsSel];
      const eStr = `${fN(e1, e1 % 1 ? 1 : 0)} GeV e⁻ × ${fN(e2, e2 % 1 ? 1 : 0)} GeV e⁺`;
      if (state === 'collide') {
        top = `<b>Belle II</b> · SuperKEKB, KEK<br>${L('topCollide')} ${sx(eStr)}<br>${L('topCollide2')}`;
        note = L('noteCollide');
      } else if (state === 'boost') {
        const bg = ev.bg;
        top = `${sx(eStr)} → ${sx(`βγ = ${fN(bg, 2)}`)}<br>${sx(`Δz = ${um(ev.dz)}`)} → ${sx(`Δt = Δz/(βγc)`)} ${bg > 0.01 ? sx(`= ${fN(ev.dz / (bg * C_LIGHT_M_PS), 2)} ps`) : `(${L('noDt')})`}`;
        note = bg > 0.01 ? `${L('noteBoost')} ${sx(`1 ps ↔ ${fN(bg * C_LIGHT_M_PS * 1e6)} µm`)}. ${L('noteBoost2')} ${sx(`${DZ_MEAN} µm`)}.` : L('noteSym');
      } else if (state === 'vertex') {
        top = `${L('topVertex')}<br>${L('pxd')} ${sx(`r = ${PXD1}, ${PXD2} mm`)} · ${L('svd')} ${sx(`r = ${SVD1}–${SVD4} mm`)}`;
        note = L('noteVertex');
      } else if (state === 'tracking') {
        const p = probeTrk;
        if (p) {
          const R = pT(p) / (0.299792458 * BF);
          top = `${L('topTracking')} ${sx(`${fN(BF, 1)} T`)}<br>${sx(`R = ${fN(R, 2)} m`)} → ${sx(`p<sub>T</sub> = 0.3 · B · R = ${fN(pT(p), 2)} GeV/c`)} (${p.label}, ${p.cdc.length} ${L('hits')})`;
        }
        note = L('noteTracking');
      } else if (state === 'pid') {
        const p = probeTop;
        top = p ? `${L('topPid')} ${sx(`p = ${fN(len(p.p), 2)} GeV/c`)}, ${L('trueIs')} <b>${probeSp === 'K' ? 'K' : 'π'}</b><br>${L('topPid2')}` : L('noProbe');
        if (!probeAr) top += `<br>${L('noArich')}`;
        note = L('notePid');
      } else if (state === 'calo') {
        const eTot = [...ev.ecl.values()].reduce((a2, b2) => a2 + b2, 0);
        top = `${L('topCalo')} ${sx(`${fN(eTot, 1)} GeV`)} ${L('inCrystals')} ${sx(String(ev.ecl.size))}<br>${L('topCalo2')}`;
        note = L('noteCalo');
      } else if (state === 'event') {
        const r = ev.reco;
        const sig = `${chName(ev.channel, ev.q)}`;
        top = `<b>${sig}</b> + ${L('tag')} ${tagName()}<br>${L('trigger')} ${sx(`${r.nTracks}`)} ${L('tracks')}, ${sx(`${r.nPhotons}`)} ${L('photons')}`;
        if (ts > 2.6) {
          top += `<br>${r.which === 'sig' ? L('sigRebuilt') : L('tagRebuilt')}: ${sx(`M<sub>bc</sub> = ${fN(r.mbc, 3)} GeV/c²`)}, ${sx(`ΔE = ${fN(r.dE * 1000)} MeV`)}`;
          if (ev.channel === 'taunu') top += `<br>${L('missing')} ${sx(`${fN(r.eMiss, 1)} GeV`)}`;
          else if (r.dtMeas !== null) top += `<br>${sx(`Δt = ${fN(r.dtMeas, 2)} ps`)}`;
        }
        note = L('noteEvent');
      }
      hTop.innerHTML = top;
      hNote.textContent = nar ? '' : note;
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
        hTop.style.maxWidth = 'calc(100% - 210px)';
        hNote.style.display = '';
        hNote.style.bottom = state === 'collide' ? '18px' : '58px';
        hNote.style.maxWidth = insetOn ? `${Math.max(160, R.x - 30)}px` : 'min(560px, calc(100% - 40px))';
      }
      ui.resize(st.size.w, st.size.h);
    };
    /** Scale bar: a round length that is 50-120 px at the camera target. */
    let lastScale = '';
    const writeScale = () => {
      const r = st.orbit.pose.radius;
      const pxPerM = st.size.h / (2 * r * Math.tan((camera.fov * Math.PI) / 360));
      const want = 90 / pxPerM;
      const e = Math.floor(Math.log10(want));
      const b = [1, 2, 5, 10].map((k) => k * 10 ** e).reduce((best, v) => (Math.abs(Math.log(v / want)) < Math.abs(Math.log(best / want)) ? v : best));
      const px = Math.round(b * pxPerM);
      const lbl = b >= 1 ? `${fN(b)} m` : b >= 0.01 ? `${fN(b * 100)} cm` : b >= 0.001 ? `${fN(b * 1000)} mm` : `${fN(b * 1e6)} µm`;
      const key = `${px}|${lbl}`;
      if (key === lastScale) return;
      lastScale = key;
      hScale.innerHTML = `<div style="width:${px}px;height:5px;border:1px solid currentColor;border-top:0;margin:0 auto 2px"></div>${lbl}`;
    };

    // ---------------- per frame ----------------
    const lv = { geo: 1, beams: 1, trk: 1, neu: 1, nu: 0, flt: 0, vxd: 0, cdc: 0, circ: 0, ecl: 0, klm: 0, fit: 0, pid: 0, verts: 0 };
    type Lv = typeof lv;
    const TG: Record<St, Lv> = {
      collide: { geo: 1, beams: 1, trk: 1, neu: 1, nu: 0, flt: 0, vxd: 0, cdc: 0, circ: 0, ecl: 1, klm: 1, fit: 0, pid: 0, verts: 0 },
      boost: { geo: 0, beams: 1, trk: 1, neu: 0.6, nu: 0, flt: 1, vxd: 0, cdc: 0, circ: 0, ecl: 0, klm: 0, fit: 0, pid: 0, verts: 1 },
      vertex: { geo: 1, beams: 0.5, trk: 1, neu: 0, nu: 0, flt: 1, vxd: 1, cdc: 0, circ: 0, ecl: 0, klm: 0, fit: 0, pid: 0, verts: 1 },
      tracking: { geo: 1, beams: 0.3, trk: 1, neu: 0, nu: 0, flt: 0, vxd: 0.5, cdc: 1, circ: 1, ecl: 0, klm: 0, fit: 1, pid: 0, verts: 0 },
      pid: { geo: 1, beams: 0.3, trk: 0.35, neu: 0, nu: 0, flt: 0, vxd: 0, cdc: 0, circ: 0, ecl: 0, klm: 0, fit: 0, pid: 1, verts: 0 },
      calo: { geo: 1, beams: 0.3, trk: 0.8, neu: 1, nu: 0, flt: 0, vxd: 0, cdc: 0, circ: 0, ecl: 1, klm: 1, fit: 0, pid: 0, verts: 0 },
      event: { geo: 1, beams: 0.5, trk: 1, neu: 1, nu: 1, flt: 0, vxd: 1, cdc: 0.6, circ: 0, ecl: 1, klm: 1, fit: 0, pid: 0, verts: 0 },
    };
    const GEO_ALPHA: Record<St, Partial<Record<PartId, number>>> = {
      collide: {},
      boost: { beampipe: 0, pxd: 0, svd: 0, cdc: 0, top: 0, arich: 0, ecl: 0, solenoid: 0, klm: 0 },
      vertex: { cdc: 0.25, top: 0, arich: 0, ecl: 0, solenoid: 0, klm: 0 },
      tracking: { pxd: 0.5, svd: 0.5, top: 0.3, arich: 0.2, ecl: 0, solenoid: 0, klm: 0 },
      pid: { pxd: 0, svd: 0, cdc: 0.3, ecl: 0.25, solenoid: 0, klm: 0 },
      calo: { pxd: 0, svd: 0, cdc: 0.3, top: 0.3, arich: 0.3, solenoid: 0.6 },
      event: { beampipe: 0.6, pxd: 0.6, svd: 0.6, cdc: 0.6, top: 0.6, arich: 0.6, ecl: 0.6, solenoid: 0.6, klm: 0.6 },
    };
    const ACC: Record<St, PartId[]> = { collide: [], boost: [], vertex: ['pxd', 'svd'], tracking: ['cdc'], pid: ['top', 'arich'], calo: ['ecl', 'klm'], event: [] };
    const gAlpha = Object.fromEntries(PARTS.map((p) => [p, 1])) as Record<PartId, number>;
    const gAcc = Object.fromEntries(PARTS.map((p) => [p, 0])) as Record<PartId, number>;
    const T_END: Record<St, number> = { collide: 5.5, boost: 5, vertex: 5.5, tracking: 4.5, pid: 6.5, calo: 4.5, event: 5 };
    let zoomed = false;
    let lastNear = 0;

    const update = (dt: number) => {
      const tg = TG[state];
      let moving = false;
      for (const key of Object.keys(tg) as (keyof Lv)[]) {
        const nv = ease(lv[key], tg[key], dt, 0.4);
        if (Math.abs(nv - tg[key]) > 1e-3) moving = true;
        lv[key] = Math.abs(nv - tg[key]) > 1e-3 ? nv : tg[key];
      }
      for (const p of PARTS) {
        const ta = GEO_ALPHA[state][p] ?? 1;
        const tc = ACC[state].includes(p) ? 1 : 0;
        const na = ease(gAlpha[p], ta, dt, 0.4);
        const nc = ease(gAcc[p], tc, dt, 0.4);
        if (Math.abs(na - ta) > 1e-3 || Math.abs(nc - tc) > 1e-3) moving = true;
        if (na !== gAlpha[p]) geo.setAlpha(p, (gAlpha[p] = Math.abs(na - ta) > 1e-3 ? na : ta));
        if (nc !== gAcc[p]) geo.setAccent(p, (gAcc[p] = Math.abs(nc - tc) > 1e-3 ? nc : tc));
      }
      // camera clipping planes follow the zoom (µm to metres in one scene)
      const rad = st.orbit.pose.radius;
      const near = Math.min(0.05, Math.max(2e-7, rad * 0.01));
      if (Math.abs(near - lastNear) / near > 0.05) {
        lastNear = near;
        camera.near = near;
        camera.far = Math.max(60, rad * 40);
        camera.updateProjectionMatrix();
      }
      const micro = rad < 0.02;
      // replay clocks: path length revealed (m)
      const V = state === 'boost' ? rad * 0.5 : state === 'vertex' && zoomed ? rad * 0.5 : state === 'vertex' ? 0.1 : state === 'tracking' ? 1.1 : 2.3;
      const tStart = state === 'collide' || state === 'event' ? 1.3 : state === 'boost' ? 2.4 : state === 'vertex' && zoomed ? 0.2 : 0.3;
      const sNow = ctx.reducedMotion ? 1e3 : Math.max(0, (ts - tStart) * V);
      trk.reveal(sNow);
      neu.reveal(sNow);
      nuL.reveal(sNow);
      vxd.reveal(sNow);
      cdcP.reveal(sNow);
      circ.reveal(sNow);
      klm.reveal(sNow);
      const bClock = ctx.reducedMotion ? 2 : state === 'boost' ? clamp((ts - 0.7) / 1.6) + (ts > 2.4 ? 1 : 0) : 2;
      flt.reveal(bClock);
      trkMat.opacity = lv.trk;
      neuMat.opacity = 0.5 * lv.neu;
      nuMat.opacity = 0.35 * lv.nu;
      fltMat.opacity = lv.flt;
      vxdMat.opacity = lv.vxd;
      cdcMat.opacity = 0.9 * lv.cdc;
      circMat.opacity = 0.6 * lv.circ;
      klmMat.opacity = lv.klm;
      trk.obj.visible = lv.trk > 0.01;
      neu.obj.visible = lv.neu > 0.01;
      nuL.obj.visible = lv.nu > 0.01;
      flt.obj.visible = lv.flt > 0.01;
      vxd.obj.visible = lv.vxd > 0.01;
      cdcP.obj.visible = lv.cdc > 0.01;
      circ.obj.visible = lv.circ > 0.01;
      klm.obj.visible = lv.klm > 0.01;
      const eclOn = clamp((sNow - 1.2) / 0.6);
      litMat.opacity = 0.85 * lv.ecl * (state === 'collide' || state === 'event' || state === 'calo' ? eclOn : 1);
      lit.visible = litMat.opacity > 0.01;
      fitMat.opacity = 0.8 * lv.fit * clamp((ts - 2.2) / 0.6);
      fit.visible = fitMat.opacity > 0.01 && !!probeTrk;
      beamMat.opacity = 0.55 * lv.beams;
      // point sizes in the IP view
      vxdMat.size = micro ? 7 : 5;
      // bunches: approach and meet at the IP (collide / event / boost)
      const showB = state === 'collide' || state === 'event' || state === 'boost';
      const tb = state === 'boost' ? clamp(ts / 0.7) : clamp(ts / 1.3);
      const bd = (1 - tb) * (micro ? rad * 0.8 : 4);
      bunchE.position.set(...scale(beamDir(true), -bd));
      bunchP.position.set(...scale(beamDir(false), -bd));
      const bs = rad * 0.008;
      bunchE.scale.setScalar(bs);
      bunchP.scale.setScalar(bs);
      bunchE.visible = bunchP.visible = showB && tb < 1 && !ctx.reducedMotion;
      // vertex markers
      const vs = rad * 0.006;
      vMark[0].position.set(...ev.vSig);
      vMark[1].position.set(...ev.vTag);
      vMark.forEach((m) => m.scale.setScalar(vs));
      vMarkMat.forEach((m) => (m.opacity = lv.verts * (state === 'boost' ? clamp((ts - 1.6) / 0.5) : 1)));
      vMark.forEach((m) => (m.visible = lv.verts > 0.01 && micro));
      ipMark.scale.setScalar(vs * 0.7);
      ipMark.visible = micro && lv.verts > 0.01;
      // PID layer
      const pidOn = lv.pid;
      const phS = ctx.reducedMotion ? 1e3 : Math.max(0, (ts - 0.8) * 3.2);
      ph.reveal(phS);
      phHit.reveal(phS);
      ar.reveal(ctx.reducedMotion ? 1e3 : Math.max(0, (ts - 0.8) * 0.25));
      arHit.reveal(ctx.reducedMotion ? 1e3 : Math.max(0, (ts - 0.8) * 0.25));
      phMat.opacity = 0.45 * pidOn;
      phHitMat.opacity = pidOn;
      arMat.opacity = 0.55 * pidOn;
      arHitMat.opacity = pidOn;
      barMat.opacity = 0.9 * pidOn;
      const ringA = pidOn * clamp((ts - 2.2) / 0.6);
      ringMats[0].opacity = ringA * (probeSp === 'pi' ? 1 : 0.6);
      ringMats[1].opacity = ringA * (probeSp === 'K' ? 1 : 0.6);
      for (const o of [ph.obj, phHit.obj, ar.obj, arHit.obj, bar, ...rings]) o.visible = pidOn > 0.01;
      // ---------------- anchors ----------------
      const nar = narrow();
      const showParts = state === 'collide' ? 0.9 : 0;
      for (const p of Object.keys(aPart) as PartId[]) {
        const want = state === 'collide' ? showParts * (nar && (p === 'pxd' || p === 'svd' || p === 'solenoid') ? 0 : 1) : state === 'vertex' && (p === 'pxd' || p === 'svd') && !zoomed ? 0.9 : state === 'tracking' && p === 'cdc' ? 0.9 : state === 'pid' && (p === 'arich' || (p === 'top' && !nar)) ? 0.9 : state === 'calo' && (p === 'ecl' || p === 'klm') ? 0.9 : 0;
        aPart[p].alpha = want;
      }
      const bl = micro ? rad * 0.7 : 2.6;
      aBeamE.pos = scale(beamDir(true), -bl);
      aBeamP.pos = scale(beamDir(false), -bl);
      aBeamE.el.textContent = `e⁻ ${fN(BEAM_E[beamsSel][0], BEAM_E[beamsSel][0] % 1 ? 1 : 0)} GeV`;
      aBeamP.el.textContent = `e⁺ ${fN(BEAM_E[beamsSel][1], BEAM_E[beamsSel][1] % 1 ? 1 : 0)} GeV`;
      aBeamE.alpha = aBeamP.alpha = (state === 'collide' || state === 'boost') && !(nar && state === 'collide') ? 0.9 : 0;
      aSig.pos = ev.vSig;
      aTag.pos = ev.vTag;
      aSig.el.textContent = chName(ev.channel, ev.q).split(' →')[0] + ` (${L('signal')})`;
      aTag.el.textContent = `${tagName()} (${L('tag')})`;
      const vOn = !micro ? 0 : state === 'boost' ? clamp((ts - 1.8) / 0.5) : state === 'vertex' ? 1 : 0;
      aSig.alpha = aTag.alpha = vOn;
      aIP.alpha = micro && state !== 'tracking' ? 0.8 : 0;
      aDz.pos = [(ev.vSig[0] + ev.vTag[0]) / 2, Math.min(ev.vSig[1], ev.vTag[1]), (ev.vSig[2] + ev.vTag[2]) / 2];
      aDz.el.textContent = `Δz = ${um(ev.dz)}`;
      aDz.alpha = state === 'boost' && micro ? clamp((ts - 2.2) / 0.5) : 0;
      // probes / track labels
      aProbe.alpha = state === 'pid' && probeTop?.top ? 1 : state === 'tracking' && probeTrk ? 1 : 0;
      if (state === 'pid' && probeTop?.top) {
        aProbe.pos = probeTop.top.p;
        aProbe.el.textContent = `${probeSp === 'K' ? 'K' : 'π'}, TOP`;
      } else if (state === 'tracking' && probeTrk) {
        aProbe.pos = probeTrk.cdc.length ? probeTrk.cdc[probeTrk.cdc.length - 1].p : probeTrk.pts[probeTrk.pts.length - 1];
        aProbe.el.textContent = probeTrk.label;
      }
      aProbe2.alpha = state === 'pid' && probeAr?.arich && !nar ? 1 : 0;
      if (probeAr?.arich) {
        aProbe2.pos = probeAr.arich.p;
        aProbe2.el.textContent = `${probeSp === 'K' ? 'K' : 'π'}, ARICH`;
      }
      aRead.alpha = state === 'pid' && probeTop?.top && !nar ? 0.85 : 0;
      if (probeTop?.top) {
        const f = geo.topFrame(probeTop.top.k);
        aRead.pos = add([f.c[0], f.c[1], GEO.top.zPrism], f.v, 0.05);
      }
      // signal-side particle labels in the big views
      const lab = ev.parts.filter((p) => p.side === 0 && p.sp !== 'nu').slice(0, aTrk.length);
      aTrk.forEach((a, i) => {
        const p = lab[i];
        const on = p && (state === 'collide' || state === 'event' || state === 'calo') && !nar;
        a.alpha = on ? clamp((sNow - 2.2) / 0.5) * 0.95 : 0;
        if (p) {
          a.el.textContent = p.label;
          a.el.style.color = p.q === 0 ? th.fg : th.accent;
          a.pos = pointAt(p, Math.min(p.cum[p.cum.length - 1], 2.2));
        }
      });
      if (hudDirty) {
        writeHud();
        layout();
      }
      writeScale();
      drawInset();
      return moving || ts < T_END[state] || (state === 'event' && ts < 3);
    };
    tickFn = (dt) => {
      const before = ts;
      ts = ctx.reducedMotion ? 1e3 : ts + dt;
      // vertex: after the hits light up, zoom into the IP
      if (state === 'vertex' && !zoomed && ts > 3 && !ctx.reducedMotion) {
        zoomed = true;
        ts = 0;
        st.orbit.goTo(vertexIn(), false);
        hudDirty = true;
      }
      if (state === 'event' && before < 2.6 && ts >= 2.6) hudDirty = true;
      return update(dt);
    };
    const apply = (s: St, immediate: boolean) => {
      const prev = effChannel();
      state = s;
      zoomed = s === 'vertex' && (immediate || ctx.reducedMotion);
      if (effChannel() !== prev) regen();
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      if (immediate || ctx.reducedMotion) {
        Object.assign(lv, TG[s]);
        for (const p of PARTS) {
          geo.setAlpha(p, (gAlpha[p] = GEO_ALPHA[s][p] ?? 1));
          geo.setAccent(p, (gAcc[p] = ACC[s].includes(p) ? 1 : 0));
        }
      }
      st.orbit.goTo(s === 'vertex' && zoomed ? vertexIn() : POSES[s], immediate);
      ui.only(s === 'boost' ? [ctlBeams, ctlNew] : s === 'pid' ? [ctlSp, ctlNew] : s === 'event' ? [ctlCh, ctlNew] : s === 'collide' ? [] : [ctlNew]);
      hudDirty = true;
      update(0);
      st.render();
      st.wake();
    };
    regen(0);
    apply('collide', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        hudDirty = true;
        lastScale = '';
        update(0);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        inset.dispose();
        geo.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
