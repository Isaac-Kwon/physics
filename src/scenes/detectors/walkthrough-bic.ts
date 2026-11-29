/**
 * det.walkthrough-bic: the ePIC barrel imaging calorimeter (BIC) at the Electron-Ion Collider as an operable 3D figure.
 * Purpose: find the scattered electron among many more pions and tell one photon from the two of a pi0 decay, in the narrow
 * radial space inside the ePIC solenoid. Design answer: Pb/ScFi layers (GlueX-like) for the energy + AstroPix silicon pixel
 * planes in the first half for a 3D image of the shower start.
 *
 * Numbers (src/data/detectors-calo.ts, CALO.BIC_*): 48 sectors, active length 435 cm, inner radius 81.5 cm (2025 overview;
 * the 2026 beam-test paper says 82.5 cm), 12 Pb/ScFi layers each ~1.43 X0 (17 fibre rows, 5 readout cells across, one SiPM
 * array 1.2 x 1.2 cm² per cell and end, i.e. 60 per sector side), effective X0 1.45 cm, 17.1 X0 at eta = 0, 4 (+2 optional)
 * AstroPix planes with 500 µm pixels and time-over-threshold, ~5 %/sqrt(E) (+) 1 %, light speed in the fibres 15.4 cm/ns
 * (BIC prototype), attenuation length 307 cm (GlueX BCAL value), gamma/pi0 separation required up to 10 GeV.
 * Derived (approximate, labelled so in the data file): Pb/ScFi radial thickness 17.1 x 1.45 cm = 24.8 cm, lambda_I ~ 34 cm,
 * Moliere radius ~ 3.3 cm.
 *
 * Schematic / exaggerated (also in the HUD notes):
 *  - silicon slot thickness (6 mm drawn) and therefore the drawn outer radius (~1.10 m) are schematic;
 *  - instrumented planes drawn in the four gaps between Pb/ScFi layers 1-5, the two optional ones (dashed) in front of
 *    layer 1 and behind layer 5: positions of the optional planes schematic;
 *  - layers flat and sectors as trapezoid prisms; light guides, trays, end-of-sector boxes and frames not drawn;
 *  - fibres drawn on the near end face only, 1 in 6 (every 2nd row, every 3rd column; 1 in 8 on slow devices);
 *  - pixel hits drawn 6x larger in 3D (3 mm squares); the 2D inset shows true 0.5 mm pixels;
 *  - tracks straight (the solenoid field is ignored); the number of pion tracks in the first state is illustrative;
 *  - the light in the fibres is slowed down ~10^9 times; pulse shapes are schematic;
 *  - all showers and hadronic interactions are a toy (see _d7c-bic-event.ts); no rejection factor is printed.
 * States: goal (barrel), layers (one sector, exploded), electron (EM shower, hits, cells), pion (auto sequence: pi+- MIP ->
 * pi+- interacting -> pi0 two cores; controls particle / momentum / new event), readout (light to both ends, two pulses,
 * pixel ToT), image (E/p vs silicon core hits for toy e and pi events, cut box).
 */
import * as THREE from 'three';
import { interpolateViridis } from 'd3';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp, smooth, gaussian, approach } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot, type Rect } from '../shared/plot';
import { drawRichLabel } from '../shared/math-label';
import { dprCap } from '../../lib/device';
import { CALO } from '../../data/detectors-calo';
import { makeEvent, drawY, slotY, halfW, R0, TPB, NL, NCELL, LEN, NSEC, PIX, DEPTH, PLANES, OPT_PLANES, type BicEvent, type Kind } from './_d7c-bic-event';

const STATES = ['goal', 'layers', 'electron', 'pion', 'readout', 'image'] as const;
type St = (typeof STATES)[number];
const ROUT = drawY(DEPTH);
const V_LIGHT = (CALO.BIC_FIBRE_LIGHT_SPEED_CM_NS.value as number) / 100; // m/ns
const ATT = (CALO.BIC_FIBRE_ATTEN_CM.value as number) / 100;
const X_EV = 0.25;
const P0 = 5;
const EXP = 0.012; // exploded view: extra radial gap per element (m)
const HIT = 0.003; // drawn size of a pixel hit in 3D (6 x 0.5 mm)
const T_A: [number, number] = [0.2, 1.1]; // incoming particle
const T_F: [number, number] = [1.1, 3.4]; // shower front through the stack
const SEQ = 5.2; // seconds per event of the pion sequence
const MONO = "'JetBrains Mono Variable', ui-monospace, monospace";

const POSES: Record<St, OrbitPose> = {
  goal: { az: -0.62, polar: 1.12, radius: 10.5, target: [0, 0, 0] },
  layers: { az: -0.95, polar: 1.18, radius: 1.0, target: [-LEN / 2 + 0.12, 1.04, 0] },
  electron: { az: -0.42, polar: 1.28, radius: 0.6, target: [X_EV + 0.03, 0.94, 0] },
  pion: { az: -0.42, polar: 1.28, radius: 0.66, target: [X_EV + 0.03, 0.94, 0] },
  readout: { az: -0.3, polar: 1.32, radius: 6.4, target: [0, 0.95, 0] },
  image: { az: -0.42, polar: 1.28, radius: 0.7, target: [X_EV + 0.03, 0.94, 0] },
};
/** Element order from the beam outwards (6 silicon slots + 12 layers), for the exploded view. */
const layerIdx = (k: number) => (k < 5 ? 2 * k + 1 : k + 6);
const slotIdx = (j: number) => 2 * j;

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
    const q = ctx.quality;

    let state: St = 'goal';
    let ts = 0; // seconds in the state
    let evT = 1e3; // seconds since the current event started
    const st = await createStage3D(ctx, THREE, { pose: POSES.goal, autoRotate: 0.04, tick: (dt) => tick(dt) });
    const { scene, c, camera } = st;
    camera.near = 0.01;
    camera.far = 120;
    const narrow = () => st.size.w < 600;
    /** Phones: step back on the wide views so the end labels stay in the panel. */
    const poseFor = (s: St): OrbitPose => (narrow() && (s === 'layers' || s === 'readout') ? { ...POSES[s], radius: POSES[s].radius * 1.4 } : POSES[s]);
    scene.add(new THREE.AmbientLight(0xffffff, dark ? 0.75 : 0.85));
    const sun = new THREE.DirectionalLight(0xffffff, dark ? 0.7 : 0.55);
    sun.position.set(3, 6, 4);
    scene.add(sun);
    const col = (s: string) => new THREE.Color(s);
    const heatC = (u: number) => col(interpolateViridis(dark ? 0.18 + 0.82 * clamp(u) : 0.05 + 0.75 * clamp(u)));
    const lineMat = (k: number, o = 1) => new THREE.LineBasicMaterial({ color: c.mix(k), transparent: true, opacity: o });

    // ------------------------------------------------------------------ the barrel: 48 trapezoid prisms
    const hA = Math.PI / NSEC;
    const corner = (a: number, x: number, rho: number, tau: number): number[] => [x, rho * Math.cos(a) - tau * Math.sin(a), rho * Math.sin(a) + tau * Math.cos(a)];
    const prism = (out: number[], a: number) => {
      const t = Math.tan(hA) * 0.985;
      const P = [-1, 1].flatMap((sx) => [corner(a, (sx * LEN) / 2, R0, -R0 * t), corner(a, (sx * LEN) / 2, R0, R0 * t), corner(a, (sx * LEN) / 2, ROUT, ROUT * t), corner(a, (sx * LEN) / 2, ROUT, -ROUT * t)]);
      const quad = (i: number, j: number, k: number, l: number) => out.push(...P[i], ...P[j], ...P[k], ...P[i], ...P[k], ...P[l]);
      quad(0, 1, 2, 3); // x- end
      quad(4, 7, 6, 5); // x+ end
      quad(0, 4, 5, 1); // inner
      quad(3, 2, 6, 7); // outer
      quad(0, 3, 7, 4);
      quad(1, 5, 6, 2);
    };
    const mkPrisms = (ks: number[]) => {
      const pos: number[] = [];
      ks.forEach((k) => prism(pos, (k * 2 * Math.PI) / NSEC));
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    };
    const barrelMat = new THREE.MeshLambertMaterial({ color: c.mix(dark ? 0.42 : 0.3), transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
    const barrelEdgeMat = lineMat(dark ? 0.5 : 0.55, 0.55);
    const barrelG = new THREE.Group();
    scene.add(barrelG);
    const othersGeo = mkPrisms(Array.from({ length: NSEC - 1 }, (_, i) => i + 1));
    barrelG.add(new THREE.Mesh(othersGeo, barrelMat));
    barrelG.add(new THREE.LineSegments(new THREE.EdgesGeometry(othersGeo), barrelEdgeMat));
    const sec0Mat = barrelMat.clone();
    const sec0EdgeMat = barrelEdgeMat.clone();
    const sec0Geo = mkPrisms([0]);
    const sec0 = new THREE.Group();
    sec0.add(new THREE.Mesh(sec0Geo, sec0Mat), new THREE.LineSegments(new THREE.EdgesGeometry(sec0Geo), sec0EdgeMat));
    scene.add(sec0);
    // beam line and size guides
    const beamMat = new THREE.LineDashedMaterial({ color: c.mix(0.55), dashSize: 0.12, gapSize: 0.08, transparent: true, opacity: 0.9 });
    const beam = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-3.6, 0, 0), new THREE.Vector3(3.6, 0, 0)]), beamMat);
    beam.computeLineDistances();
    scene.add(beam);
    const guideMat = lineMat(0.75, 0.8);
    const gy = ROUT + 0.25;
    const guidePts = [-LEN / 2, gy, 0, LEN / 2, gy, 0, -LEN / 2, gy - 0.08, 0, -LEN / 2, gy + 0.08, 0, LEN / 2, gy - 0.08, 0, LEN / 2, gy + 0.08, 0];
    const aR = -0.75; // radius guide on the x- end face, between sectors
    guidePts.push(-LEN / 2 - 0.01, 0, 0, -LEN / 2 - 0.01, R0 * Math.cos(aR), R0 * Math.sin(aR));
    const guideGeo = new THREE.BufferGeometry();
    guideGeo.setAttribute('position', new THREE.Float32BufferAttribute(guidePts, 3));
    const guides = new THREE.LineSegments(guideGeo, guideMat);
    scene.add(guides);

    // ------------------------------------------------------------------ the detailed sector (sector 0, pointing up)
    const secG = new THREE.Group();
    scene.add(secG);
    const box = new THREE.BoxGeometry(1, 1, 1);
    const cellMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
    const cellEdgeMat = lineMat(dark ? 0.38 : 0.42, 0.9);
    const sipmMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const fibreMat = new THREE.MeshBasicMaterial({ color: c.mix(dark ? 0.62 : 0.55), side: THREE.DoubleSide });
    const fibreGeo = new THREE.CircleGeometry(0.0005, 6).rotateY(-Math.PI / 2);
    const cellBase = c.mix(dark ? 0.16 : 0.12);
    const sipmBase = c.mix(dark ? 0.45 : 0.6);
    const m4 = new THREE.Matrix4();
    const layers: { g: THREE.Group; cells: THREE.InstancedMesh; sipm: THREE.InstancedMesh; y0: number; y1: number; hw: number }[] = [];
    const fStep = q < 0.6 ? 4 : 3;
    for (let k = 0; k < NL; k++) {
      const g = new THREE.Group();
      const y0 = drawY(k * TPB);
      const y1 = y0 + TPB;
      const ym = (y0 + y1) / 2;
      const hw = halfW(ym);
      const cw = (2 * hw) / NCELL;
      const cells = new THREE.InstancedMesh(box, cellMat, NCELL);
      const sipm = new THREE.InstancedMesh(box, sipmMat, 2 * NCELL);
      const ep: number[] = [];
      for (let i = 0; i < NCELL; i++) {
        const zc = -hw + (i + 0.5) * cw;
        m4.makeScale(LEN, TPB * 0.97, cw - 0.0012).setPosition(0, ym, zc);
        cells.setMatrixAt(i, m4);
        cells.setColorAt(i, cellBase);
        for (const s of [0, 1]) {
          m4.makeScale(0.004, 0.012, 0.012).setPosition((s ? 1 : -1) * (LEN / 2 + 0.003), ym, zc);
          sipm.setMatrixAt(2 * i + s, m4);
          sipm.setColorAt(2 * i + s, sipmBase);
        }
        const z0 = zc - cw / 2 + 0.0006;
        const z1 = zc + cw / 2 - 0.0006;
        const a = y0 + 0.0003;
        const b = y1 - 0.0003;
        for (const x of [-LEN / 2, LEN / 2]) ep.push(x, a, z0, x, a, z1, x, a, z1, x, b, z1, x, b, z1, x, b, z0, x, b, z0, x, a, z0);
        for (const [yy, zz] of [[a, z0], [a, z1], [b, z1], [b, z0]]) ep.push(-LEN / 2, yy, zz, LEN / 2, yy, zz);
      }
      const eg = new THREE.BufferGeometry();
      eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
      g.add(cells, sipm, new THREE.LineSegments(eg, cellEdgeMat));
      // fibre ends on the x- face: 17 rows, every 2nd row and every 3rd column drawn (pitch ~1.35 mm, GlueX-like)
      const fp: number[] = [];
      for (let r = 0; r < 17; r += 2) for (let zz = -hw + 0.0012; zz < hw - 0.0006; zz += 0.00135 * fStep) fp.push(ym - TPB / 2 + ((r + 0.5) * TPB) / 17, zz);
      const fib = new THREE.InstancedMesh(fibreGeo, fibreMat, fp.length / 2);
      for (let i = 0; i < fp.length / 2; i++) fib.setMatrixAt(i, m4.makeTranslation(-LEN / 2 - 0.0007, fp[2 * i], fp[2 * i + 1]));
      g.add(fib);
      secG.add(g);
      layers.push({ g, cells, sipm, y0, y1, hw });
    }
    // silicon slots
    const siMat = new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.32 : 0.26, depthWrite: false });
    const siEdge = new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.85 });
    const optEdge = new THREE.LineDashedMaterial({ color: c.accent2, dashSize: 0.01, gapSize: 0.008, transparent: true, opacity: 0.7 });
    const slots: THREE.Group[] = [];
    for (let j = 0; j <= 5; j++) {
      const g = new THREE.Group();
      const y = slotY(j);
      const hw = halfW(y);
      const opt = OPT_PLANES.includes(j);
      if (!opt) {
        const m = new THREE.Mesh(box, siMat);
        m.scale.set(LEN, 0.0008, 2 * hw);
        m.position.set(0, y, 0);
        g.add(m);
      }
      const pts = [-LEN / 2, -hw, LEN / 2, -hw, LEN / 2, hw, -LEN / 2, hw, -LEN / 2, -hw].map((v, i, arr) => (i % 2 ? null : new THREE.Vector3(v, y, arr[i + 1]))).filter(Boolean) as THREE.Vector3[];
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), opt ? optEdge : siEdge);
      if (opt) ln.computeLineDistances();
      g.add(ln);
      secG.add(g);
      slots.push(g);
    }
    const allMats = { cellMat, cellEdgeMat, siMat, siEdge, optEdge, fibreMat };
    const baseOp = new Map<THREE.Material, number>(Object.values(allMats).map((m) => [m, m.opacity]));
    for (const m of Object.values(allMats)) m.transparent = true;

    // ------------------------------------------------------------------ event graphics
    const evG = new THREE.Group();
    scene.add(evG);
    const showerMat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: dark ? 0.85 : 0.9, depthTest: false });
    let shower: THREE.LineSegments | null = null;
    let pieceD = new Float32Array(0);
    const hitGeo = new THREE.PlaneGeometry(HIT, HIT).rotateX(-Math.PI / 2);
    const HIT_MAX = 1600;
    const hitMat = new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: 0.95, depthTest: false, side: THREE.DoubleSide });
    const hits3 = new THREE.InstancedMesh(hitGeo, hitMat, HIT_MAX);
    hits3.count = 0;
    hits3.renderOrder = 12;
    hits3.frustumCulled = false;
    evG.add(hits3);
    const inGeo = new THREE.BufferGeometry();
    inGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12), 3));
    const inMat = new THREE.LineBasicMaterial({ color: c.accent, transparent: true, depthTest: false });
    const incoming = new THREE.LineSegments(inGeo, inMat);
    incoming.renderOrder = 11;
    incoming.frustumCulled = false;
    evG.add(incoming);
    const lightGeo = new THREE.BufferGeometry();
    lightGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NL * NCELL * 12), 3));
    const lightMat = new THREE.LineBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.95, depthTest: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending });
    const light = new THREE.LineSegments(lightGeo, lightMat);
    light.renderOrder = 13;
    light.frustumCulled = false;
    scene.add(light);
    // the first state: one electron and many pions from the vertex
    const goalRnd = mulberry32(48);
    const goalTr: { e: V3; pion: boolean }[] = [{ e: [X_EV, R0, 0], pion: false }];
    for (let i = 0; i < 11; i++) {
      const a = 2 * Math.PI * goalRnd();
      const x = (goalRnd() - 0.5) * 3;
      goalTr.push({ e: [x, R0 * Math.cos(a), R0 * Math.sin(a)], pion: true });
    }
    const gtGeo = new THREE.BufferGeometry();
    gtGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(goalTr.length * 6), 3));
    const gtCol = new Float32Array(goalTr.length * 6);
    goalTr.forEach((t, i) => {
      const cc = t.pion ? c.accent2 : c.accent;
      for (const s of [0, 1]) cc.toArray(gtCol, i * 6 + s * 3);
    });
    gtGeo.setAttribute('color', new THREE.Float32BufferAttribute(gtCol, 3));
    const goalLines = new THREE.LineSegments(gtGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthTest: false }));
    goalLines.renderOrder = 11;
    goalLines.frustumCulled = false;
    scene.add(goalLines);

    // ------------------------------------------------------------------ events
    let kind: Kind = 'e';
    let pMom = P0;
    let ev: BicEvent;
    let seed = 11;
    let xEnt = X_EV;
    let zEnt = 0.003;
    let maxCell = 1;
    let cellSum = new Float32Array(NCELL);
    let xRec = X_EV;
    const evRnd = mulberry32(2026);
    const chargedC = c.accent.clone();
    const gammaC = c.mix(0.25).lerp(c.accent2, 0.75);
    const setEvent = (e: BicEvent) => {
      ev = e;
      if (shower) {
        evG.remove(shower);
        shower.geometry.dispose();
      }
      const pos: number[] = [];
      const colr: number[] = [];
      const dep: number[] = [];
      const push = (a: V3, b: V3, cc: THREE.Color, d: number) => {
        pos.push(...a, ...b);
        colr.push(cc.r, cc.g, cc.b, cc.r, cc.g, cc.b);
        dep.push(d);
      };
      for (const s of e.segs) {
        const da = s.a[1] - R0;
        const db = s.b[1] - R0;
        const dmin = Math.min(da, db);
        const cc = s.gamma ? gammaC : chargedC;
        // split at the silicon slots so the drawn track stays continuous across the inserted gaps
        const ts: number[] = [];
        for (let j = 0; j <= 5; j++) {
          const D = j * TPB;
          if ((da - D) * (db - D) < 0) ts.push((da - D) / (da - db));
        }
        ts.sort((u, v) => u - v);
        const at = (t: number): V3 => [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t, s.a[2] + (s.b[2] - s.a[2]) * t];
        const ys = (p: V3, dRef: number): V3 => [p[0], drawY(dRef) - (R0 + dRef) + p[1], p[2]];
        let t0 = 0;
        let prev: V3 | null = null;
        for (const t1 of [...ts, 1]) {
          const pa = at(t0);
          const pb = at(t1);
          const dm = (pa[1] + pb[1]) / 2 - R0;
          const A = ys(pa, dm);
          const B = ys(pb, dm);
          if (prev) push(prev, A, cc, dmin);
          push(A, B, cc, dmin);
          prev = B;
          t0 = t1;
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
      shower = new THREE.LineSegments(g, showerMat);
      shower.renderOrder = 10;
      shower.frustumCulled = false;
      evG.add(shower);
      pieceD = Float32Array.from(dep);
      // hits sorted by plane
      e.hits.sort((a, b) => a.plane - b.plane);
      const n = Math.min(HIT_MAX, e.hits.length);
      for (let i = 0; i < n; i++) {
        const h = e.hits[i];
        hits3.setMatrixAt(i, m4.makeTranslation(h.x, slotY(PLANES[h.plane]), h.z));
      }
      hits3.instanceMatrix.needsUpdate = true;
      maxCell = Math.max(1e-6, ...e.cells);
      cellSum = new Float32Array(NCELL);
      for (let k = 0; k < NL; k++) for (let i = 0; i < NCELL; i++) cellSum[i] += e.cells[k * NCELL + i];
      xRec = e.xc + 0.015 * gaussian(mulberry32(seed + 7));
      inMat.color.copy(e.kind === 'pi0' ? gammaC : e.kind === 'pi' ? c.accent2 : c.accent);
      chargedC.copy(c.accent);
      evT = ctx.reducedMotion ? 1e3 : 0;
      hudKey = '';
    };
    const build = (k: Kind, p: number, s: number, x = X_EV, z = 0.003) => makeEvent(k, p, x, z, mulberry32(s));
    const newEvent = () => {
      seed = Math.floor(evRnd() * 1e9);
      xEnt = 0.08 + evRnd() * 0.34;
      zEnt = (evRnd() - 0.5) * 0.04;
      setEvent(build(kind, pMom, seed, xEnt, zEnt));
      const pp = poseFor(state);
      st.orbit.goTo({ ...pp, target: [xEnt + 0.03, pp.target[1], 0] });
    };
    const canonical = (k: Kind, p = P0) => {
      kind = k;
      pMom = p;
      xEnt = X_EV;
      zEnt = 0.003;
      seed = k === 'e' ? 11 : k === 'pi0' ? 5 : 3;
      setEvent(build(k, p, seed));
    };
    /** First seed whose charged pion passes the test (deterministic). */
    const findPi = (test: (e: BicEvent) => boolean, from: number) => {
      for (let s = from; s < from + 400; s++) {
        const e = build('pi', P0, s);
        if (test(e)) return s;
      }
      return from;
    };
    const SEQ_SEEDS = [findPi((e) => !Number.isFinite(e.interacted), 1), findPi((e) => e.interacted > 0.03 && e.interacted < 0.11 && e.E / P0 > 0.35, 1), 5];
    const SEQ_KINDS: Kind[] = ['pi', 'pi', 'pi0'];
    let seqOn = false;
    let seqI = 0;
    const playSeq = (i: number) => {
      seqI = i;
      kind = SEQ_KINDS[i];
      seed = SEQ_SEEDS[i];
      xEnt = X_EV;
      zEnt = 0.003;
      setEvent(build(kind, pMom, seed));
      kindCtl.set(kind);
    };

    // ------------------------------------------------------------------ population for the last state
    interface Pt {
      ep: number;
      n: number;
      j: number;
    }
    const pop = { p: 0, e: [] as Pt[], pi: [] as Pt[], wantE: 0, wantPi: 0, rnd: mulberry32(1) };
    const resetPop = () => {
      pop.p = pMom;
      pop.e = [];
      pop.pi = [];
      pop.wantE = Math.round(90 * Math.max(0.5, q));
      pop.wantPi = Math.round(270 * Math.max(0.5, q));
      pop.rnd = mulberry32(777 + pMom);
    };
    const fillPop = (budgetMs: number) => {
      const t0 = performance.now();
      while (pop.e.length < pop.wantE || pop.pi.length < pop.wantPi) {
        const doE = pop.e.length * 3 < pop.pi.length || pop.pi.length >= pop.wantPi;
        const k: Kind = doE && pop.e.length < pop.wantE ? 'e' : 'pi';
        const r = pop.rnd;
        const e = makeEvent(k, pop.p, 0.08 + r() * 0.34, (r() - 0.5) * 0.04, mulberry32(Math.floor(r() * 1e9)), false);
        (k === 'e' ? pop.e : pop.pi).push({ ep: e.E / pop.p, n: e.nCore, j: (r() - 0.5) * 0.12 });
        if (performance.now() - t0 > budgetMs) break;
      }
      return pop.e.length >= pop.wantE && pop.pi.length >= pop.wantPi;
    };
    const sigE = (p: number) => Math.hypot(0.05 / Math.sqrt(p), 0.01);
    const cutEp = () => 1 - 3 * sigE(pop.p) - 0.05;
    const cutN = () => {
      if (pop.e.length < 8) return Math.max(5, ev.nCore * 0.4);
      const s = pop.e.map((x) => x.n).sort((a, b) => a - b);
      return Math.max(5, s[Math.floor(s.length * 0.1)]);
    };

    // ------------------------------------------------------------------ controls
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const kindCtl = ui.choice(
      L('ctl.particle'),
      [
        { value: 'e' as Kind, label: L('ctl.e') },
        { value: 'pi' as Kind, label: L('ctl.pi') },
        { value: 'pi0' as Kind, label: L('ctl.pi0') },
      ],
      'pi',
      (v) => {
        seqOn = false;
        kind = v;
        setEvent(build(kind, pMom, seed, xEnt, zEnt));
      },
    );
    const kind2Ctl = ui.choice(
      L('ctl.particle'),
      [
        { value: 'e' as Kind, label: L('ctl.e') },
        { value: 'pi' as Kind, label: L('ctl.pi') },
      ],
      'e',
      (v) => {
        kind = v;
        setEvent(build(kind, pMom, seed, xEnt, zEnt));
      },
    );
    const momCtl = ui.slider(L('ctl.momentum'), { min: 1, max: 18, step: 1, value: P0, format: (v) => `${f0(v)} GeV` }, (v) => {
      seqOn = false;
      pMom = v;
      setEvent(build(kind, pMom, seed, xEnt, zEnt));
      if (state === 'image') resetPop();
    });
    const newCtl = ui.button(L('ctl.newEvent'), () => {
      seqOn = false;
      newEvent();
      if (state === 'image' && (kind === 'e' || kind === 'pi')) (kind === 'e' ? pop.e : pop.pi).push({ ep: ev.E / pop.p, n: ev.nCore, j: 0 });
    });
    const moreCtl = ui.button(L('ctl.more'), () => {
      pop.wantE = Math.min(600, pop.wantE + 25);
      pop.wantPi = Math.min(1800, pop.wantPi + 75);
    });

    // ------------------------------------------------------------------ HUD
    const hud = st.hud;
    const aLen = hud.anchor(`${f2(LEN)} m`, [0, gy + 0.02, 0], { mono: true, align: 'center', dy: -10 });
    const aRad = hud.anchor(`r = ${f1((CALO.BIC_INNER_RADIUS_CM.value as number))} cm`, [-LEN / 2, (R0 / 2) * Math.cos(aR), (R0 / 2) * Math.sin(aR)], { mono: true, dx: -8, align: 'right' });
    const aSec = hud.anchor(L('sectors48'), corner(Math.PI / 2 + 0.3, -LEN / 2, ROUT, 0) as V3, { dx: -8, dy: 6, align: 'right' });
    const aBeam = hud.anchor(L('beam'), [3.4, 0, 0], { dy: -10, align: 'center' });
    const aEl = hud.anchor(L('electron'), [X_EV * 0.6, R0 * 0.6, 0], { color: th.accent, dx: 8 });
    const aPis = hud.anchor(L('pions'), [0, 0, 0], { color: th.accent2, dx: 8 });
    const aPb = hud.anchor(L('pbLayers'), [-LEN / 2, 0, 0], { dx: -10, align: 'right' });
    const aSi = hud.anchor(L('siPlanes'), [-LEN / 2, 0, 0], { dx: -10, align: 'right', color: th.accent2 });
    const aOpt = hud.anchor(L('optPlanes'), [-LEN / 2, 0, 0], { dx: -10, align: 'right', color: th.accent2 });
    const aCells = hud.anchor(L('cells5'), [-LEN / 2, 0, 0], { dx: 8, dy: -8 });
    const aSipm = hud.anchor(L('sipms'), [-LEN / 2, 0, 0], { dx: 12, dy: 10 });
    const aFib = hud.anchor(L('fibres'), [-LEN / 2, 0, 0], { dx: 12 });
    const aPart = hud.anchor('', [0, 0, 0], { dx: 8, dy: 4 });
    const aLit = hud.anchor(L('litCells'), [0, 0, 0], { dx: 10, dy: -10 });
    const aSL = hud.anchor(L('sipmLeft'), [-LEN / 2 - 0.05, 1, 0], { align: 'right', dx: -6 });
    const aSR = hud.anchor(L('sipmRight'), [LEN / 2 + 0.05, 1, 0], { dx: 6 });
    const aLight = hud.anchor(L('lightBoth'), [0, ROUT + 0.05, 0], { align: 'center', dy: -12, color: th.accent2 });
    const hTitle = hud.fixed('left:14px;top:10px;line-height:1.55;white-space:normal');
    const hNote = hud.fixed('left:14px;bottom:14px;opacity:.8;white-space:normal;font-size:11.5px');
    const hScale = hud.fixed('right:14px;bottom:14px;text-align:center', true);
    let hudKey = '';

    // ------------------------------------------------------------------ overlay (2D insets)
    const ov = document.createElement('canvas');
    ov.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2';
    ctx.container.appendChild(ov);
    const og = ov.getContext('2d')!;
    const say = (s: string, x: number, y: number, o: { al?: 'left' | 'center' | 'right'; c?: string; a?: number; mono?: boolean; size?: number; base?: 'middle' | 'top' | 'bottom' } = {}) => {
      if (!s || (o.a ?? 1) <= 0.01) return;
      og.save();
      og.globalAlpha = o.a ?? 0.9;
      og.fillStyle = o.c ?? th.fg;
      drawRichLabel(og, s, x, y, { size: o.size ?? (o.mono ? 11 : 12), family: o.mono ? MONO : undefined, align: o.al ?? 'left', baseline: o.base ?? 'middle', color: o.c ?? th.fg });
      og.restore();
    };
    const panel = (r: Rect, a = 1) => {
      og.save();
      og.globalAlpha = 0.92 * a;
      og.fillStyle = th.bg;
      og.beginPath();
      og.roundRect(r.x, r.y, r.w, r.h, 3);
      og.fill();
      og.globalAlpha = 0.2 * a;
      og.strokeStyle = th.fg;
      og.stroke();
      og.restore();
    };
    /** Where the inset goes: right column on wide panels, bottom band on phones. */
    const insetRect = (): Rect | null => {
      const w = st.size.w;
      const h = st.size.h;
      if (state === 'goal' || state === 'layers') return null;
      if (narrow()) {
        const ih = state === 'electron' || state === 'pion' ? Math.min(150, h * 0.4) : state === 'image' ? Math.max(140, Math.min(h - 150, 260)) : Math.min(h * 0.46, 220);
        return { x: 8, y: h - ih - 8, w: w - 16, h: ih };
      }
      if (state === 'electron' || state === 'pion') {
        const s = clamp((w * 0.44 - 40) / 5, 58, 84);
        return { x: w - (5 * s + 40) - 14, y: 64, w: 5 * s + 40, h: s + 76 };
      }
      const iw = clamp(w * 0.4, 300, 440);
      return { x: w - iw - 14, y: 64, w: iw, h: Math.min(h - 120, state === 'readout' ? 400 : 360) };
    };

    const drawPixels = (R: Rect, a: number) => {
      panel(R, a);
      const s = (R.w - 40) / 5;
      say(L('pixTitle'), R.x + 10, R.y + 13, { a: 0.9 * a });
      // window: centred on the incoming direction (pi0: between the two photons), wide enough for both cores
      let sep = 0;
      if (ev.kind === 'pi0' && ev.photons.length === 2) sep = Math.hypot(ev.photons[0].entry[0] - ev.photons[1].entry[0], ev.photons[0].entry[2] - ev.photons[1].entry[2]);
      const W = clamp(sep * 0.62 + 0.012, 0.015, 0.075);
      const front = frontD();
      for (let j = 0; j < 4; j++) {
        const x0 = R.x + 10 + j * (s + 5);
        const y0 = R.y + 26;
        og.save();
        og.globalAlpha = 0.07 * a;
        og.fillStyle = th.fg;
        og.fillRect(x0, y0, s, s);
        og.globalAlpha = 0.25 * a;
        og.strokeStyle = th.fg;
        og.strokeRect(x0 + 0.5, y0 + 0.5, s - 1, s - 1);
        og.restore();
        const D = R0 + PLANES[j] * TPB;
        let cx = (ev.dir[0] / ev.dir[1]) * D;
        let cz = (ev.dir[2] / ev.dir[1]) * D;
        if (ev.kind === 'pi0' && ev.photons.length === 2) {
          cx = ((ev.photons[0].entry[0] + ev.photons[1].entry[0]) / 2) * (D / R0);
          cz = ((ev.photons[0].entry[2] + ev.photons[1].entry[2]) / 2) * (D / R0);
        }
        const k = s / (2 * W);
        const ps = Math.max(1.6, PIX * k);
        const on = front >= PLANES[j] * TPB ? smooth(PLANES[j] * TPB, PLANES[j] * TPB + 0.012, front) : 0;
        if (on > 0) {
          og.save();
          og.globalAlpha = a * on;
          og.fillStyle = th.accent;
          og.beginPath();
          og.rect(x0, y0, s, s);
          og.clip();
          for (const h of ev.hits) {
            if (h.plane !== j) continue;
            const px = x0 + s / 2 + (h.x - cx) * k;
            const py = y0 + s / 2 + (h.z - cz) * k;
            og.fillRect(px - ps / 2, py - ps / 2, ps, ps);
          }
          og.restore();
        }
        say(`${j + 1}`, x0 + 4, y0 + s + 9, { a: 0.8 * a, mono: true });
        say(`${f1(PLANES[j] * 1.43)} X₀`, x0 + s - 2, y0 + s + 9, { a: 0.6 * a, mono: true, al: 'right' });
      }
      // 1 cm scale bar under the first map
      const k0 = s / (2 * W);
      const yb = R.y + 26 + s + 24;
      og.save();
      og.globalAlpha = 0.7 * a;
      og.strokeStyle = th.fg;
      og.beginPath();
      og.moveTo(R.x + 10, yb);
      og.lineTo(R.x + 10 + 0.01 * k0, yb);
      og.stroke();
      og.restore();
      say('1 cm', R.x + 14 + 0.01 * k0, yb, { a: 0.75 * a, mono: true });
      say(L('pixNote'), R.x + 10 + 0.01 * k0 + 44, yb, { a: 0.6 * a, size: 11 });
      // fibre cells across (sum over the 12 layers), revealed with the front
      const x0 = R.x + 10 + 4 * (s + 5) + 4;
      const y0 = R.y + 26;
      const bw = (s - 8) / NCELL;
      const shown = cellsShown();
      let mx = 1e-6;
      for (let i = 0; i < NCELL; i++) mx = Math.max(mx, cellSum[i]);
      og.save();
      og.globalAlpha = 0.25 * a;
      og.strokeStyle = th.fg;
      og.beginPath();
      og.moveTo(x0, y0 + s);
      og.lineTo(x0 + s - 4, y0 + s);
      og.stroke();
      og.restore();
      for (let i = 0; i < NCELL; i++) {
        let e = 0;
        for (let kk = 0; kk < NL; kk++) e += ev.cells[kk * NCELL + i] * shown[kk];
        const hh = (s - 4) * (e / mx);
        og.save();
        og.globalAlpha = a;
        og.fillStyle = heatC(e / mx).getStyle();
        og.fillRect(x0 + i * bw + 1, y0 + s - hh, bw - 2, hh);
        og.restore();
      }
      say(L('cellsAcross'), x0 + (s - 4) / 2, y0 + s + 9, { a: 0.75 * a, al: 'center', size: 11 });
    };

    const drawPulses = (R: Rect, a: number, withPix: boolean) => {
      panel(R, a);
      const n = narrow();
      const ph = withPix ? R.h * 0.56 : R.h;
      const P: Rect = { x: R.x + 34, y: R.y + 30, w: R.w - 50, h: ph - 104 };
      say(L('pulseTitle'), R.x + 10, R.y + 13, { a: 0.9 * a });
      og.save();
      og.globalAlpha = a;
      const pl = plot(og, ctx, P, { min: 0, max: 30, label: L('timeAxis'), ticks: [0, 10, 20, 30].map((v) => ({ v, label: f0(v) })) }, { min: 0, max: 1.15, ticks: [] });
      pl.axes();
      const dL = LEN / 2 + ev.xc;
      const dR = LEN / 2 - ev.xc;
      const tL = dL / V_LIGHT;
      const tR = dR / V_LIGHT;
      const AL = Math.exp(-dL / ATT);
      const AR = Math.exp(-dR / ATT);
      const m = Math.max(AL, AR);
      const tn = lightClock();
      const pulse = (t0: number, A: number) => (t: number) => {
        const u = (t - t0) / 2.2;
        return u <= 0 ? 0 : (A / m) * u * Math.exp(1 - u);
      };
      const pts = (f: (t: number) => number): [number, number][] => {
        const out: [number, number][] = [];
        for (let i = 0; i <= 240; i++) {
          const t = (30 * i) / 240;
          if (t > tn) break;
          out.push([t, f(t)]);
        }
        return out;
      };
      pl.path(pts(pulse(tL, AL)), { color: th.accent, width: 1.6 });
      pl.path(pts(pulse(tR, AR)), { color: th.accent2, width: 1.6 });
      if (tn > tR + 2) pl.text(tR + 2.6, AR / m + 0.08, L('rightEnd'), { color: th.accent2 });
      if (tn > tL + 2) pl.text(tL + 2.6, AL / m - 0.1, L('leftEnd'), { color: th.accent });
      const done = smooth(0, 1, (tn - tL - 3) / 2);
      if (done > 0) {
        for (const [t, cc] of [[tL, th.accent], [tR, th.accent2]] as const) pl.vline(t, { color: cc, dash: [3, 3], alpha: 0.6 * done });
        const xr = xRec * 100;
        const yy = P.y + P.h + 36;
        say(`$\\Delta t = t_L - t_R$ = ${f1(tL - tR)} ns  →  $x = v\\,\\Delta t/2$ = ${f0(((tL - tR) * V_LIGHT * 100) / 2)} cm`, R.x + 10, yy, { a: done * a, size: n ? 11 : 12 });
        say(`${L('ratioRow')} $A_R/A_L = e^{2x/\\lambda}$ = ${f2(AR / AL)} · ${L('measured')} ${f0(xr)} ± ${f1(1.5)} cm`, R.x + 10, yy + 18, { a: 0.85 * done * a, size: 11 });
      }
      og.restore();
      if (!withPix) return;
      // pixel hits of plane 4 with time over threshold
      const pa = smooth(0, 1, (tn - tL - 4) / 2);
      const y0 = R.y + ph + 4;
      const s = Math.min(R.h - ph - 40, R.w * 0.42);
      say(L('totTitle'), R.x + 10, y0 + 6, { a: 0.9 * a * Math.max(0.35, pa) });
      const x0 = R.x + 10;
      const yy0 = y0 + 18;
      og.save();
      og.globalAlpha = 0.07 * a;
      og.fillStyle = th.fg;
      og.fillRect(x0, yy0, s, s);
      og.restore();
      const D = R0 + PLANES[3] * TPB;
      const cx = (ev.dir[0] / ev.dir[1]) * D;
      const cz = (ev.dir[2] / ev.dir[1]) * D;
      const W = 0.012;
      const k = s / (2 * W);
      let mt = 1;
      for (const h of ev.hits) if (h.plane === 3) mt = Math.max(mt, h.tot);
      og.save();
      og.beginPath();
      og.rect(x0, yy0, s, s);
      og.clip();
      og.globalAlpha = a * pa;
      for (const h of ev.hits) {
        if (h.plane !== 3) continue;
        og.fillStyle = heatC(h.tot / mt).getStyle();
        og.fillRect(x0 + s / 2 + (h.x - cx) * k - (PIX * k) / 2, yy0 + s / 2 + (h.z - cz) * k - (PIX * k) / 2, PIX * k, PIX * k);
      }
      og.restore();
      const tx = x0 + s + 12;
      say(L('totLine1'), tx, yy0 + 8, { a: 0.85 * a * pa, size: 11 });
      say(L('totLine2'), tx, yy0 + 26, { a: 0.85 * a * pa, size: 11 });
      say(L('totLine3'), tx, yy0 + 44, { a: 0.85 * a * pa, size: 11 });
      say(`${L('window')} 2.4 cm`, tx, yy0 + s - 6, { a: 0.6 * a * pa, size: 11, mono: false });
    };

    const drawScatter = (R: Rect, a: number) => {
      panel(R, a);
      const n = narrow();
      say(`${L('scatterTitle')} · p = ${f0(pop.p)} GeV`, R.x + 10, R.y + 13, { a: 0.9 * a });
      const nE = pop.e.map((x) => x.n);
      const xMax = Math.max(60, ...nE.slice(0, 50)) * 2.2;
      const P: Rect = { x: R.x + 44, y: R.y + 42, w: R.w - 62, h: R.h - 104 };
      og.save();
      og.globalAlpha = a;
      const ticks = [1, 10, 100, 1000].filter((v) => v <= xMax).map((v) => ({ v, label: f0(v) }));
      const pl = plot(og, ctx, P, { min: 1, max: xMax, log: true, label: n ? L('coreAxisS') : L('coreAxis'), ticks }, { min: 0, max: 1.4, label: L('epAxis'), ticks: [0, 0.5, 1].map((v) => ({ v, label: f1(v) })) });
      pl.axes();
      const f = ctx.reducedMotion ? 1 : smooth(0.1, 2.6, ts);
      const cutA = ctx.reducedMotion ? 1 : smooth(2.6, 3.4, ts);
      const lo = cutEp();
      const nc = cutN();
      const X = (v: number, j: number) => pl.X(clamp(v, 1, xMax) * Math.exp(j));
      // cut region: E/p band, image line, the box where both pass
      if (cutA > 0) {
        og.save();
        og.globalAlpha = 0.08 * cutA;
        og.fillStyle = th.fg;
        og.fillRect(P.x, pl.Y(1.2), P.w, pl.Y(lo) - pl.Y(1.2));
        og.restore();
        pl.vline(nc, { color: th.fg, dash: [4, 3], alpha: 0.55 * cutA });
        og.save();
        og.globalAlpha = 0.9 * cutA;
        og.strokeStyle = th.accent;
        og.lineWidth = 1.4;
        og.strokeRect(pl.X(nc), pl.Y(1.2), P.x + P.w - pl.X(nc), pl.Y(lo) - pl.Y(1.2));
        og.restore();
      }
      const dot = (x: number, y: number, cc: string, al: number) => {
        og.globalAlpha = al;
        og.fillStyle = cc;
        og.fillRect(x - 1.6, y - 1.6, 3.2, 3.2);
      };
      og.save();
      const kPi = Math.floor(pop.pi.length * f);
      for (let i = 0; i < kPi; i++) {
        const p = pop.pi[i];
        dot(X(p.n, p.j), pl.Y(clamp(p.ep, 0, 1.38)), th.accent2, 0.55 * a);
      }
      const kE = Math.floor(pop.e.length * f);
      for (let i = 0; i < kE; i++) {
        const p = pop.e[i];
        dot(X(p.n, p.j), pl.Y(clamp(p.ep, 0, 1.38)), th.accent, 0.75 * a);
      }
      og.restore();
      // the current event
      if (ev.kind !== 'pi0') {
        og.save();
        og.globalAlpha = a;
        og.strokeStyle = th.fg;
        og.lineWidth = 1.5;
        og.beginPath();
        og.arc(X(ev.nCore, 0), pl.Y(clamp(ev.E / ev.p, 0, 1.38)), 6, 0, Math.PI * 2);
        og.stroke();
        og.restore();
        pl.text(clamp(ev.nCore, 1, xMax) * 1.25, clamp(ev.E / ev.p, 0, 1.38) + 0.06, L('thisEvent'), { alpha: 0.85 });
      }
      pl.text(1.15, 0.45, L('pionsLbl'), { color: th.accent2, alpha: 0.9 * f });
      pl.text(1.15, 1.32, L('electronsLbl'), { color: th.accent, alpha: 0.9 * f });
      if (cutA > 0) {
        say(L('cutEp'), P.x + P.w - 4, pl.Y(lo) + 10, { al: 'right', a: 0.8 * cutA, size: 11 });
        say(L('cutImg'), pl.X(nc) - 4, P.y + 6, { al: 'right', a: 0.8 * cutA, size: 11 });
      }
      og.restore();
      say(L('toyNote'), R.x + 10, R.y + R.h - 9, { a: 0.6 * a, size: 11 });
    };

    // ------------------------------------------------------------------ timeline helpers
    const tl = (t: number, a: number, b: number) => (ctx.reducedMotion ? 1 : smooth(a, b, t));
    const frontD = () => (state === 'readout' || state === 'image' ? DEPTH + 1 : (DEPTH + 0.04) * tl(evT, T_F[0], T_F[1]) - 0.01);
    const cellsShown = () => {
      const f = frontD();
      return Array.from({ length: NL }, (_, k) => smooth(k * TPB, (k + 1) * TPB + 0.01, f));
    };
    const lightClock = () => (state !== 'readout' ? 0 : ctx.reducedMotion ? 30 : 30 * clamp((ts - 0.7) / 2.8));

    // ------------------------------------------------------------------ levels (fades between states)
    const lv = { barrel: 1, sec0: 1, detail: 0, explode: 0, goal: 1 };
    const TG: Record<St, typeof lv> = {
      goal: { barrel: 1, sec0: 1, detail: 0, explode: 0, goal: 1 },
      layers: { barrel: 0.08, sec0: 0, detail: 1, explode: 1, goal: 0 },
      electron: { barrel: 0, sec0: 0, detail: 1, explode: 0, goal: 0 },
      pion: { barrel: 0, sec0: 0, detail: 1, explode: 0, goal: 0 },
      readout: { barrel: 0.1, sec0: 0, detail: 1, explode: 0, goal: 0 },
      image: { barrel: 0, sec0: 0, detail: 1, explode: 0, goal: 0 },
    };
    const tmpC = new THREE.Color();

    function update() {
      const s = state;
      const n = narrow();
      // barrel
      barrelMat.opacity = 0.32 * lv.barrel;
      barrelEdgeMat.opacity = 0.55 * Math.min(1, lv.barrel * 1.6);
      barrelG.visible = lv.barrel > 0.01;
      sec0Mat.opacity = 0.32 * lv.sec0;
      sec0EdgeMat.opacity = 0.55 * lv.sec0;
      sec0.visible = lv.sec0 > 0.01;
      beam.visible = guides.visible = lv.goal > 0.01;
      beamMat.opacity = 0.9 * lv.goal;
      guideMat.opacity = 0.8 * lv.goal;
      // detailed sector
      secG.visible = lv.detail > 0.01;
      for (const [m, o] of baseOp) m.opacity = o * lv.detail;
      sipmMat.opacity = lv.detail;
      sipmMat.transparent = lv.detail < 0.99;
      layers.forEach((l, k) => (l.g.position.y = EXP * layerIdx(k) * lv.explode));
      slots.forEach((g, j) => (g.position.y = EXP * slotIdx(j) * lv.explode));
      // goal tracks
      const gp = goalLines.geometry.getAttribute('position') as THREE.BufferAttribute;
      goalTr.forEach((t, i) => {
        const u = t.pion ? tl(ts, 0.3 + i * 0.08, 1.4 + i * 0.08) : tl(ts, 1.2, 2.4);
        gp.setXYZ(2 * i, 0, 0, 0);
        gp.setXYZ(2 * i + 1, t.e[0] * u, t.e[1] * u, t.e[2] * u);
      });
      gp.needsUpdate = true;
      goalLines.visible = lv.goal > 0.01;
      (goalLines.material as THREE.LineBasicMaterial).opacity = lv.goal;
      // event: shown in electron .. image
      const evOn = s === 'electron' || s === 'pion' || s === 'readout' || s === 'image';
      evG.visible = evOn && lv.explode < 0.05;
      const fr = frontD();
      if (shower) {
        let lo = 0;
        let hi = pieceD.length;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (pieceD[mid] <= fr) lo = mid + 1;
          else hi = mid;
        }
        shower.geometry.setDrawRange(0, lo * 2);
      }
      showerMat.opacity = (dark ? 0.85 : 0.9) * (s === 'readout' ? 0.45 : 1);
      let nh = 0;
      const maxH = Math.min(HIT_MAX, ev.hits.length);
      while (nh < maxH && fr >= PLANES[ev.hits[nh].plane] * TPB) nh++;
      hits3.count = nh;
      // incoming particle(s)
      const ua = state === 'readout' || state === 'image' ? 1 : tl(evT, T_A[0], T_A[1]);
      const ip = incoming.geometry.getAttribute('position') as THREE.BufferAttribute;
      const ends = ev.kind === 'pi0' ? ev.photons.map((p) => p.entry) : [ev.entry];
      for (let i = 0; i < 2; i++) {
        const e = ends[Math.min(i, ends.length - 1)];
        const a0 = 0.55; // start the drawn line inside the frame (the vertex is ~0.8 m below)
        ip.setXYZ(2 * i, e[0] * a0, e[1] * a0, e[2] * a0);
        const u = a0 + (1 - a0) * ua;
        ip.setXYZ(2 * i + 1, e[0] * u, drawY(0) * (e[1] / R0) * u, e[2] * u);
      }
      ip.needsUpdate = true;
      // cells by energy
      const shown = cellsShown();
      layers.forEach((l, k) => {
        for (let i = 0; i < NCELL; i++) {
          const e = (ev.cells[k * NCELL + i] / maxCell) * (evOn ? shown[k] : 0);
          if (e > 0.004) tmpC.copy(cellBase).lerp(heatC(Math.sqrt(e)), Math.min(1, 0.3 + e * 1.4));
          else tmpC.copy(cellBase);
          l.cells.setColorAt(i, tmpC);
        }
        l.cells.instanceColor!.needsUpdate = true;
      });
      // readout: light both ways in every cell that saw light, SiPMs flash on arrival
      const tn = lightClock();
      const lp = light.geometry.getAttribute('position') as THREE.BufferAttribute;
      let nl = 0;
      light.visible = s === 'readout';
      layers.forEach((l, k) => {
        for (let i = 0; i < NCELL; i++) {
          const e = ev.cells[k * NCELL + i] / maxCell;
          const zc = -l.hw + ((i + 0.5) * 2 * l.hw) / NCELL;
          const ym = (l.y0 + l.y1) / 2;
          for (const sgn of [-1, 1]) {
            const reach = clamp(V_LIGHT * tn, 0, LEN / 2 - sgn * ev.xc);
            if (s === 'readout' && e > 0.05 && nl < NL * NCELL * 2) {
              lp.setXYZ(2 * nl, ev.xc, ym, zc);
              lp.setXYZ(2 * nl + 1, ev.xc + sgn * reach, ym, zc);
              nl++;
            }
            const arrived = s === 'readout' && e > 0.05 && reach >= LEN / 2 - sgn * ev.xc - 1e-6;
            const A = Math.exp(-(LEN / 2 - sgn * ev.xc) / ATT) * Math.sqrt(e);
            tmpC.copy(sipmBase);
            if (arrived) tmpC.lerp(c.accent2, clamp(0.35 + A * 1.6));
            l.sipm.setColorAt(2 * i + (sgn > 0 ? 1 : 0), tmpC);
          }
        }
        l.sipm.instanceColor!.needsUpdate = true;
      });
      for (let i = nl; i < NL * NCELL * 2; i++) {
        lp.setXYZ(2 * i, 0, 0, 0);
        lp.setXYZ(2 * i + 1, 0, 0, 0);
      }
      lp.needsUpdate = true;
      // ---------------- labels
      const E = lv.explode;
      const yL = (k: number) => (layers[k].y0 + layers[k].y1) / 2 + EXP * layerIdx(k) * E;
      const yS = (j: number) => slotY(j) + EXP * slotIdx(j) * E;
      const xe = -LEN / 2;
      aPb.pos = [xe, yL(8), -layers[8].hw];
      aSi.pos = [xe, yS(2), -halfW(slotY(2))];
      aOpt.pos = [xe, yS(5), -halfW(slotY(5))];
      aCells.pos = [xe, layers[11].y1 + EXP * layerIdx(11) * E, layers[11].hw];
      aSipm.pos = [xe - 0.006, yL(7), layers[7].hw * 0.6];
      aFib.pos = [xe, yL(3), layers[3].hw];
      const A = (t: number) => tl(ts, t, t + 0.6);
      const goal = s === 'goal' ? 1 : 0;
      aLen.alpha = goal * A(1.8);
      aRad.alpha = goal * A(2.0);
      aSec.alpha = goal * A(2.2);
      aBeam.alpha = goal * A(0.4);
      aEl.alpha = goal * A(2.2);
      aPis.alpha = goal * A(1.4);
      aPis.pos = [goalTr[3].e[0] * 0.75, goalTr[3].e[1] * 0.75, goalTr[3].e[2] * 0.75];
      const lay = s === 'layers' ? 1 : 0;
      aPb.alpha = lay * A(0.8) * (n ? 0 : 1);
      aSi.alpha = lay * A(1.5);
      aOpt.alpha = lay * A(2.1) * (n ? 0 : 1);
      aCells.alpha = lay * A(2.7);
      aSipm.alpha = lay * A(3.3);
      aFib.alpha = lay * A(3.0) * (n ? 0 : 1);
      const pe = s === 'electron' || s === 'pion' || s === 'image';
      aPart.el.textContent = ev.kind === 'e' ? L('electron') : ev.kind === 'pi' ? L('pionCh') : L('photons');
      aPart.el.style.color = ev.kind === 'e' ? th.accent : th.accent2;
      const ent = ev.kind === 'pi0' ? ev.photons[0].entry : ev.entry;
      aPart.pos = [ent[0] * 0.8, ent[1] * 0.8, ent[2] * 0.8];
      aPart.alpha = pe ? tl(evT, 0.4, 0.9) : 0;
      const kMax = ev.cells.indexOf(maxCell);
      const lk = Math.max(0, Math.floor(kMax / NCELL));
      aLit.pos = [ev.xc + 0.12, layers[lk].y1, -layers[lk].hw + (((kMax % NCELL) + 0.5) * 2 * layers[lk].hw) / NCELL];
      aLit.alpha = (s === 'electron' ? 1 : 0) * tl(evT, T_F[1] - 0.4, T_F[1] + 0.3) * (n ? 0 : 1);
      const ro = s === 'readout' ? 1 : 0;
      aSL.pos = [-LEN / 2 - 0.05, 1, 0];
      aSR.pos = [LEN / 2 + 0.05, 1, 0];
      aSL.alpha = aSR.alpha = ro * A(1.5);
      aLight.alpha = ro * A(0.9) * (n ? 0 : 1);
      // ---------------- fixed text
      const phase = s === 'electron' || s === 'pion' ? (evT > T_F[1] ? 2 : evT > T_F[0] ? 1 : 0) : 0;
      const key = `${s}|${phase}|${ev.kind}|${seed}|${pMom}|${n}`;
      if (key !== hudKey) {
        hudKey = key;
        hTitle.innerHTML = titleHtml(s, phase);
        hNote.textContent = L(`note.${s}`);
      }
      const ins = insetRect();
      const lift = ui && controlsVisible() && !n ? 50 : 14;
      hNote.style.bottom = `${n && ins ? st.size.h - ins.y + 6 : lift}px`;
      hNote.style.maxWidth = n ? 'calc(100% - 110px)' : ins ? `${Math.max(200, ins.x - 40)}px` : 'calc(100% - 200px)';
      hNote.style.display = n && (s === 'image' || s === 'readout') ? 'none' : '';
      hTitle.style.maxWidth = n ? 'calc(100% - 28px)' : ins ? `${Math.max(220, ins.x - 30)}px` : '60%';
      hTitle.style.top = '10px';
      hTitle.style.display = n && controlsVisible() ? 'none' : '';
      // scale bar
      const dist = st.orbit.pose.radius;
      const pxPerM = st.size.h / (2 * dist * Math.tan((camera.fov * Math.PI) / 360));
      const opts = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2];
      let len = opts[0];
      for (const o of opts) if (o * pxPerM <= 130) len = o;
      const lbl = len < 1 ? `${f0(len * 100)} cm` : `${f0(len)} m`;
      hScale.innerHTML = `<div style="width:${Math.round(len * pxPerM)}px;border-top:1.5px solid ${th.fg};margin:0 auto 3px"></div>${lbl}`;
      hScale.style.bottom = `${n && ins ? st.size.h - ins.y + 6 : 14}px`;
      hScale.style.display = n && s === 'image' ? 'none' : '';
      hScale.style.opacity = s === 'goal' ? '0' : '0.85';
    }
    const controlsVisible = () => state === 'electron' || state === 'pion' || state === 'readout' || state === 'image';

    const titleHtml = (s: St, phase: number) => {
      const m = (t: string) => `<span style="font:11px/1.5 var(--font-mono,monospace)">${t}</span>`;
      if (s === 'goal') return `${L('title')}<br>${m(`r = ${f1(CALO.BIC_INNER_RADIUS_CM.value as number)} cm · ${f2(LEN)} m · ${f0(NSEC)} ${L('sectorsW')}`)}<br>${L('goalLine')}`;
      if (s === 'layers')
        return `${L('layersTitle')}<br>${m(`${f0(NL)} × Pb/ScFi ≈ ${f1(1.43)} X₀ (${f1(TPB * 100)} cm) · ${f1(CALO.BIC_DEPTH_X0.value as number)} X₀`)}<br>${m(`4 (+2) AstroPix · ${f1(0.5)} mm`)}`;
      const pName = ev.kind === 'e' ? L('electron') : ev.kind === 'pi' ? L('pionCh') : L('pionNeu');
      const head = `${pName} · p = ${f0(ev.p)} GeV`;
      const per = [0, 1, 2, 3].map((j) => ev.hits.filter((h) => h.plane === j).length);
      const eLine = m(`E = ${f1(ev.E)} GeV · E/p = ${f2(ev.E / ev.p)}`);
      if (s === 'electron' || s === 'pion') {
        if (phase < 2) return `${head}<br>${L(phase === 0 ? 'arrives' : 'showering')}`;
        let what: string;
        if (ev.kind === 'e') what = L('eDone');
        else if (ev.kind === 'pi') what = Number.isFinite(ev.interacted) ? `${L('piInter')} ${f0(ev.interacted * 100)} cm (${f1(ev.interacted / (CALO.BIC_X0_EFF_CM.value as number / 100))} X₀)` : L('piMip');
        else {
          const sp = ev.photons.length === 2 ? Math.hypot(ev.photons[0].entry[0] - ev.photons[1].entry[0], ev.photons[0].entry[2] - ev.photons[1].entry[2]) : 0;
          what = `${L('pi0Sep')} ${f1(sp * 100)} cm · ${L('cellW')} ${f1(((2 * halfW(R0)) / NCELL) * 100)} cm`;
        }
        return `${head}<br>${what}<br>${m(`${L('hitsRow')} ${per.join(' · ')}`)}<br>${eLine}`;
      }
      if (s === 'readout') return `${L('readoutTitle')}<br>${m(`v = ${f1(V_LIGHT * 100)} cm/ns · λ ≈ ${f1(ATT)} m`)}<br>${eLine}`;
      return `${L('imageTitle')}<br>${head}<br>${eLine} · ${m(`${L('coreRow')} ${f0(ev.nCore)}`)}`;
    };

    function overlay() {
      const w = st.size.w;
      const h = st.size.h;
      const d = dprCap();
      const W = Math.round(w * d);
      const H = Math.round(h * d);
      if (ov.width !== W || ov.height !== H) {
        ov.width = W;
        ov.height = H;
      }
      og.setTransform(1, 0, 0, 1, 0, 0);
      og.clearRect(0, 0, W, H);
      og.setTransform(d, 0, 0, d, 0, 0);
      const R = insetRect();
      if (!R) return;
      const a = tl(ts, 0.15, 0.7);
      if (state === 'electron' || state === 'pion') drawPixels(R, a);
      else if (state === 'readout') drawPulses(R, a, !narrow());
      else drawScatter(R, a);
    }

    /** Shift the projection so the subject sits beside / above the inset. */
    const frame = () => {
      const R = insetRect();
      const w = st.size.w;
      const h = st.size.h;
      if (!R) camera.clearViewOffset();
      else if (narrow()) camera.setViewOffset(w, h, 0, Math.round(R.h * 0.42), w, h);
      else camera.setViewOffset(w, h, Math.round((R.w + 14) * 0.45), 0, w, h);
      camera.updateProjectionMatrix();
    };

    function tick(dt: number) {
      ts += dt;
      evT += dt;
      let moving = false;
      const tg = TG[state];
      for (const k of Object.keys(tg) as (keyof typeof lv)[]) {
        if (dt <= 0 || ctx.reducedMotion) lv[k] = tg[k];
        else lv[k] = approach(lv[k], tg[k], dt, 0.4);
        if (Math.abs(lv[k] - tg[k]) > 1e-3) moving = true;
        else lv[k] = tg[k];
      }
      // the pion step plays three events in turn until the reader takes a control
      if (state === 'pion' && seqOn && !ctx.reducedMotion && evT > SEQ && seqI < 2) playSeq(seqI + 1);
      let filling = false;
      if (state === 'image') filling = !fillPop(9);
      update();
      overlay();
      const timed = state === 'goal' ? ts < 3 : state === 'layers' ? ts < 4.2 : state === 'readout' ? ts < 6.5 : state === 'image' ? ts < 3.6 : evT < T_F[1] + 1 || (state === 'pion' && seqOn && seqI < 2);
      return moving || filling || (!ctx.reducedMotion && timed);
    }

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      if (immediate || ctx.reducedMotion) Object.assign(lv, TG[s]);
      seqOn = false;
      momCtl.set(P0);
      if (s === 'pion') {
        pMom = P0;
        seqOn = !(immediate || ctx.reducedMotion);
        playSeq(seqOn ? 0 : 2);
      } else canonical('e');
      kind2Ctl.set('e');
      if (s === 'image') resetPop();
      if (immediate || ctx.reducedMotion) evT = 1e3;
      ui.only(s === 'electron' || s === 'readout' ? [newCtl] : s === 'pion' ? [kindCtl, momCtl, newCtl] : s === 'image' ? [kind2Ctl, momCtl, newCtl, moreCtl] : []);
      st.orbit.goTo(poseFor(s), immediate);
      hudKey = '';
      frame();
      update();
      overlay();
      st.render();
      st.wake();
    };
    canonical('e');
    apply('goal', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        frame();
        update();
        overlay();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ov.remove();
        box.dispose();
        fibreGeo.dispose();
        hitGeo.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
