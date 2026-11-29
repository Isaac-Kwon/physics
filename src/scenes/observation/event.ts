/**
 * obs.event — a rotatable 3D event display of CMS (wave 7). Beam along z, x right, y up, metres, true scale.
 * Geometry and sources: _obs7-cms.ts (tracker r < 1.1 m, ECAL 1.29-1.52 m, HCAL 1.81-2.95 m, coil 3 m / 3.8 T, iron yoke + 4 muon
 * stations out to 7.4 m, 21.6 m long). One quarter (x > 0, y > 0) of every shell is cut away so the event inside is visible.
 * Events: _obs7-physics.ts (helices R = pT/(0.3 B) with pitch from eta, B reverses in the yoke; towers in (eta, phi) with length
 * 0.2 m * ln(1 + E); chambers lit where a muon crosses a station; missing pT = minus the visible sum, all computed).
 * States:
 *   event: Z -> mumu built from the vertex outwards, parts named. vertex: camera into the pixel region, the K0S flight (dotted) joins
 *   the two vertices. pair: the two muons (accent) out to the muon stations, the rest dimmed, m_mumu from the four-vectors.
 *   missing: W -> e nu seen along the beam, the dashed arrow = missing pT. displaced: decay at r ~ 0.55 m, tracks point back to
 *   nothing. invisible: one jet, nothing opposite.
 * Controls: New event (reseed soft tracks, pile-up and the hard kinematics, replay), Show layers (all / to calorimeters / tracker).
 * Simplifications: the displayed tracker hits are the layer crossings only; towers use the 0.087 x 0.087 (eta, phi) grid for
 * ECAL and HCAL alike; no shower shapes, no noise, muon bending in the yoke from a constant -1.8 T.
 */
import * as THREE from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import type { SceneModule } from '../shared/types';
import { createStage3D, type OrbitPose, type V3 as PV3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { clamp } from '../shared/canvas2d';
import { dprCap } from '../../lib/device';
import { buildDetector, DET, DET_DIAMETER, DET_LENGTH, type LayerMode } from './_obs7-cms';
import { genEvent, simulate, towerBase, type Cls, type Ev, type EvKind, type Sim, type V3 } from './_obs7-physics';

const STATES = ['event', 'vertex', 'pair', 'missing', 'displaced', 'invisible'] as const;
type St = (typeof STATES)[number];
const KIND_OF: Record<St, EvKind> = { event: 'Z', vertex: 'Z', pair: 'Z', missing: 'W', displaced: 'LL', invisible: 'MJ' };
const TOWER_K = 0.2; // m per unit of ln(1 + E/GeV)
const BASE_POSE: Record<St, OrbitPose> = {
  event: { az: 0.75, polar: 1.12, radius: 26, target: [0, 0, 0] },
  vertex: { az: 0.45, polar: 1.25, radius: 0.8, target: [0, 0, 0] },
  pair: { az: 1.25, polar: 1.4, radius: 28, target: [0, 0, 0] },
  missing: { az: 0.14, polar: 1.46, radius: 36, target: [0, 0, 0] },
  displaced: { az: 0.5, polar: 1.25, radius: 1.8, target: [0, 0, 0] },
  invisible: { az: 0.14, polar: 1.46, radius: 36, target: [0, 0, 0] },
};
const MODE_OF: Record<St, LayerMode> = { event: 'all', vertex: 'all', pair: 'all', missing: 'calo', displaced: 'all', invisible: 'calo' };
const OVERVIEW: St[] = ['event', 'pair', 'missing', 'invisible'];
const LAYER_ZOOM: Record<LayerMode, number> = { all: 1, calo: 0.42, tracker: 0.2 };
const VIR = ['#440154', '#3b528b', '#21918c', '#5ec962', '#fde725'].map((h) => new THREE.Color(h));

interface View {
  kind: EvKind;
  seed: number;
  ev: Ev;
  sim: Sim;
  g: THREE.Group;
  t: number;
  vis: number;
  target: number;
  tDone: number;
  sv?: V3;
  lab: { mu1?: V3; mu2?: V3; el?: V3; jet?: V3; met?: V3; back?: V3; mid?: V3; missCm?: number };
  update(dt: number, d: Dims): void;
  dispose(): void;
}
interface Dims {
  other: number; // 1 = normal, 0 = dimmed (pair state): K0 tracks, towers
  prim: number; // same for the primary (soft / jet) tracks; also dimmed in the displaced state
  ex: number; // vertex markers
  zoom: number; // 1 = zoomed into the pixel region
  layers: LayerMode;
  markerScale: number;
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const Q = ctx.quality;
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const dpr = dprCap();

    let state: St = 'event';
    let mode: LayerMode = 'all';
    let sizeW = 800;
    const seeds: Record<EvKind, number> = { Z: 0, W: 0, LL: 0, MJ: 0 };
    const views: View[] = [];
    const dims: Dims = { other: 1, prim: 1, ex: 0, zoom: 0, layers: 'all', markerScale: 0.01 };
    let dimTarget = 1;
    let primTarget = 1;
    let exTarget = 0;
    let zoomTarget = 0;

    const st = await createStage3D(ctx, THREE, {
      pose: BASE_POSE.event,
      autoRotate: 0,
      tick(dt) {
        return step(dt);
      },
    });
    const { scene, c } = st;
    const lineMats = new Set<LineMaterial>();
    const setRes = () => lineMats.forEach((m) => m.resolution.set(Math.round(st.size.w * dpr), Math.round(st.size.h * dpr)));

    // lights (towers and markers only; everything else is unlit)
    scene.add(new THREE.AmbientLight(0xffffff, 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, 2.4);
    sun.position.set(3, 6, 8);
    scene.add(sun);

    // detector
    const det = buildDetector(c, dark, Q);
    scene.add(det.root);

    const dot = (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 32;
      const g = cv.getContext('2d')!;
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(16, 16, 14, 0, Math.PI * 2);
      g.fill();
      return new THREE.CanvasTexture(cv);
    })();
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const towerGeo = new THREE.BoxGeometry(1, 1, 1);
    towerGeo.translate(0, 0, 0.5);
    const sphGeo = new THREE.SphereGeometry(1, 14, 10);
    const coneGeo = new THREE.ConeGeometry(1, 3, 14);
    const colOf = (cls: Cls) => (cls === 'lead' ? c.accent : cls === 'sec' ? c.accent2 : c.fg);
    const lineStyle: Record<Cls, { w: number; a: number }> = { soft: { w: 1.3, a: dark ? 0.6 : 0.55 }, hard: { w: 1.9, a: 0.9 }, lead: { w: 2.8, a: 1 }, sec: { w: 2.3, a: 1 } };
    const vir = (E: number) => {
      const u = clamp(Math.log10(1 + E) / 2.2);
      const s = dark ? 0.12 + 0.88 * u : 0.9 * u;
      const k = s * (VIR.length - 1);
      const i = Math.min(VIR.length - 2, Math.floor(k));
      return new THREE.Color().lerpColors(VIR[i], VIR[i + 1], k - i);
    };

    const makeView = (kind: EvKind, seed: number, immediate: boolean): View => {
      const ev = genEvent(kind, seed, Q);
      const sim = simulate(ev);
      const g = new THREE.Group();
      scene.add(g);
      const fade: { m: THREE.Material; base: number; role: 'lead' | 'other' | 'sec' | 'tower' | 'extra' }[] = [];
      const reg = (m: THREE.Material, base: number, role: 'lead' | 'other' | 'sec' | 'tower' | 'extra') => {
        m.transparent = true;
        fade.push({ m, base, role });
      };

      // track lines, one merged object per class, segments sorted by time so the draw count grows with the clock
      const lines: { obj: LineSegments2; tv: number[]; n: number }[] = [];
      for (const cls of ['soft', 'hard', 'lead', 'sec'] as Cls[]) {
        const segs: { t: number; a: number[] }[] = [];
        for (const pt of sim.tracks)
          if (pt.cls === cls)
            for (let i = 0; i < pt.tv.length - 1; i++) segs.push({ t: pt.tv[i + 1], a: [pt.pts[3 * i], pt.pts[3 * i + 1], pt.pts[3 * i + 2], pt.pts[3 * i + 3], pt.pts[3 * i + 4], pt.pts[3 * i + 5]] });
        if (!segs.length) continue;
        segs.sort((a, b) => a.t - b.t);
        const geo = new LineSegmentsGeometry();
        geo.setPositions(segs.flatMap((s) => s.a));
        const mat = new LineMaterial({ color: colOf(cls).getHex(), linewidth: lineStyle[cls].w * dpr, transparent: true, depthWrite: false });
        mat.resolution.set(Math.round(st.size.w * dpr), Math.round(st.size.h * dpr));
        lineMats.add(mat);
        const obj = new LineSegments2(geo, mat);
        obj.frustumCulled = false;
        obj.renderOrder = 4;
        g.add(obj);
        reg(mat, lineStyle[cls].a, cls === 'lead' ? 'lead' : cls === 'sec' ? 'sec' : 'other');
        lines.push({ obj, tv: segs.map((s) => s.t), n: 0 });
      }

      // tracker hits (constant pixel size)
      const hitSets: { pts: THREE.Points; tv: number[] }[] = [];
      for (const hc of ['soft', 'sec', 'lead'] as const) {
        const isLead = hc === 'lead';
        const hs = sim.hits.filter((h) => (hc === 'soft' ? h.cls === 'soft' || h.cls === 'hard' : h.cls === hc));
        if (!hs.length) continue;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(hs.flatMap((h) => h.p), 3));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(hs.flatMap((h) => { const k = colOf(h.cls); return [k.r, k.g, k.b]; }), 3));
        geo.setDrawRange(0, 0);
        const mat = new THREE.PointsMaterial({ size: (isLead ? 5.5 : 4) * dpr, sizeAttenuation: false, vertexColors: true, map: dot, alphaTest: 0.35, transparent: true, depthWrite: false });
        const pts = new THREE.Points(geo, mat);
        pts.frustumCulled = false;
        pts.renderOrder = 5;
        g.add(pts);
        reg(mat, 1, isLead ? 'lead' : hc === 'sec' ? 'sec' : 'other');
        hitSets.push({ pts, tv: hs.map((h) => h.t) });
      }

      // calorimeter towers
      const nT = sim.towers.length;
      const towers = new THREE.InstancedMesh(towerGeo, new THREE.MeshLambertMaterial({ color: 0xffffff }), Math.max(1, nT));
      towers.frustumCulled = false;
      const tb = sim.towers.map((t) => towerBase(t));
      const qa = new THREE.Quaternion();
      const zAxis = new THREE.Vector3(0, 0, 1);
      sim.towers.forEach((t, i) => {
        towers.setColorAt(i, vir(t.E));
      });
      const quats = tb.map((b) => new THREE.Quaternion().setFromUnitVectors(zAxis, new THREE.Vector3(...b.dir)));
      g.add(towers);
      reg(towers.material as THREE.Material, 1, 'tower');
      let towersFinal = false;
      const m4 = new THREE.Matrix4();
      const sc = new THREE.Vector3();
      const pos = new THREE.Vector3();
      const placeTowers = (t: number) => {
        towers.count = nT;
        sim.towers.forEach((tw, i) => {
          const gr = clamp((t - tw.t0) / 0.5);
          const e = gr * gr * (3 - 2 * gr);
          pos.set(...tb[i].base);
          sc.set(tb[i].width, tb[i].width, Math.max(1e-4, TOWER_K * Math.log(1 + tw.E) * e));
          m4.compose(pos, quats[i], sc);
          towers.setMatrixAt(i, m4);
        });
        towers.instanceMatrix.needsUpdate = true;
        if (towers.instanceColor) towers.instanceColor.needsUpdate = true;
      };

      // muon chambers
      const nC = sim.chambers.length;
      const ch = new THREE.InstancedMesh(boxGeo, new THREE.MeshBasicMaterial({ color: c.accent, depthWrite: false }), Math.max(1, nC));
      ch.frustumCulled = false;
      const bas = new THREE.Matrix4();
      sim.chambers.forEach((k, i) => {
        const P = new THREE.Vector3(...k.p);
        let sx: number;
        let sy: number;
        let sz: number;
        if (k.n[2] === 0) {
          // barrel DT chamber: 12 sectors x 5 wheels (2.5 m); ~2.5 m in z, as wide as the sector allows, 0.35 m thick
          const rr = Math.hypot(k.p[0], k.p[1]);
          const sec = Math.round(Math.atan2(k.p[1], k.p[0]) / (Math.PI / 6)) * (Math.PI / 6);
          const wheel = Math.round(k.p[2] / DET.WHEEL) * DET.WHEEL;
          const n = new THREE.Vector3(Math.cos(sec), Math.sin(sec), 0);
          P.set(rr * n.x, rr * n.y, wheel);
          bas.makeBasis(new THREE.Vector3(-n.y, n.x, 0), new THREE.Vector3(0, 0, 1), n);
          sx = Math.min(2.5, ((2 * Math.PI * rr) / 12) * 0.95);
          sy = 2.5;
          sz = 0.35;
        } else {
          // end-cap CSC (drawn as a flat box): 20 degree sector, ~1.6 m long in r, 0.2 m thick
          const sec = Math.round(Math.atan2(k.p[1], k.p[0]) / (Math.PI / 9)) * (Math.PI / 9);
          const rr = Math.hypot(k.p[0], k.p[1]);
          const rc = Math.min(6.2, Math.max(1.7, Math.round((rr - 0.8) / 1.6) * 1.6 + 1.6));
          const u = new THREE.Vector3(Math.cos(sec), Math.sin(sec), 0);
          P.set(rc * u.x, rc * u.y, k.p[2]);
          bas.makeBasis(new THREE.Vector3(-u.y, u.x, 0), u, new THREE.Vector3(0, 0, 1));
          sx = rc * 0.33;
          sy = 1.6;
          sz = 0.2;
        }
        m4.copy(bas).scale(sc.set(sx, sy, sz));
        m4.setPosition(P);
        ch.setMatrixAt(i, m4);
      });
      ch.count = 0;
      g.add(ch);
      reg(ch.material as THREE.Material, 0.2, 'lead');
      // outlines of the lit chambers
      const edgeGeo = new THREE.EdgesGeometry(boxGeo);
      const chEdges: THREE.LineSegments[] = [];
      const eMat = new THREE.LineBasicMaterial({ color: c.accent, depthWrite: false });
      reg(eMat, 0.9, 'lead');
      sim.chambers.forEach((_k, i) => {
        const l = new THREE.LineSegments(edgeGeo, eMat);
        ch.getMatrixAt(i, m4);
        l.matrixAutoUpdate = false;
        l.matrix.copy(m4);
        l.visible = false;
        l.renderOrder = 5;
        g.add(l);
        chEdges.push(l);
      });

      // extras: vertex markers + K0 / decay path, back-extrapolations (vertex, displaced); missing-pT arrow (W, MJ)
      const extra = new THREE.Group();
      g.add(extra);
      const markers: { m: THREE.Mesh; k: number }[] = [];
      const marker = (p: V3, col: THREE.Color, k: number) => {
        const m = new THREE.Mesh(sphGeo, new THREE.MeshBasicMaterial({ color: col, depthTest: false }));
        m.position.set(...p);
        m.renderOrder = 8;
        extra.add(m);
        reg(m.material as THREE.Material, 0.9, 'extra');
        markers.push({ m, k });
      };
      const dashed = (a: V3, b: V3, col: THREE.Color, w: number, dash: number, gap: number, role: 'extra' | 'lead', baseA = 1) => {
        const geo = new LineSegmentsGeometry();
        geo.setPositions([...a, ...b]);
        const mat = new LineMaterial({ color: col.getHex(), linewidth: w * dpr, dashed: true, dashSize: dash, gapSize: gap, transparent: true, depthWrite: false });
        mat.resolution.set(Math.round(st.size.w * dpr), Math.round(st.size.h * dpr));
        lineMats.add(mat);
        const o = new LineSegments2(geo, mat);
        o.computeLineDistances();
        o.frustumCulled = false;
        o.renderOrder = 6;
        reg(mat, baseA, role);
        return o;
      };
      const lab: View['lab'] = {};
      if (ev.sv && kind === 'Z') {
        marker([0, 0, 0], c.accent, 1);
        marker(ev.sv, c.accent2, 1);
        extra.add(dashed([0, 0, 0], ev.sv, c.accent2, 2, 0.006, 0.006, 'extra', 0.95));
        lab.mid = [ev.sv[0] / 2, ev.sv[1] / 2, ev.sv[2] / 2];
      }
      if (ev.sv && kind === 'LL') {
        marker([0, 0, 0], c.accent, 1);
        marker(ev.sv, c.accent2, 1);
        extra.add(dashed([0, 0, 0], ev.sv, c.accent2, 1.6, 0.03, 0.03, 'extra', 0.8));
        let bx = 0;
        let by = 0;
        let bz = 0;
        let miss = 0;
        for (const t of ev.leads) {
          const d: V3 = [Math.cos(t.phi) / Math.cosh(t.eta), Math.sin(t.phi) / Math.cosh(t.eta), Math.tanh(t.eta)];
          // straight back-extrapolation to the closest approach to the beam line (transverse miss distance)
          const dxy2 = d[0] * d[0] + d[1] * d[1];
          const tStar = Math.max(0.15, (ev.sv[0] * d[0] + ev.sv[1] * d[1]) / dxy2);
          const P0: V3 = [ev.sv[0] - d[0] * tStar, ev.sv[1] - d[1] * tStar, ev.sv[2] - d[2] * tStar];
          miss += Math.hypot(P0[0], P0[1]);
          extra.add(dashed(P0, ev.sv, c.accent2, 1.5, 0.025, 0.02, 'extra', 0.85));
          bx += P0[0];
          by += P0[1];
          bz += P0[2];
        }
        lab.missCm = (miss / ev.leads.length) * 100;
        lab.back = [bx / ev.leads.length, by / ev.leads.length, bz / ev.leads.length];
      }
      const endOf = (t: (typeof sim.tracks)[number]) => t.end;
      if (kind === 'Z') {
        const m1 = sim.chambers.filter((k) => k.trk === ev.leads[0]).pop();
        const m2 = sim.chambers.filter((k) => k.trk === ev.leads[1]).pop();
        lab.mu1 = m1?.p ?? endOf(sim.tracks[0]);
        lab.mu2 = m2?.p ?? endOf(sim.tracks[1]);
      }
      if (kind === 'W') {
        const e = sim.tracks.find((t) => t.trk === ev.leads[0])!;
        lab.el = e.end;
      }
      if (kind === 'MJ') {
        const j = ev.leads[0];
        const d: V3 = [Math.cos(j.phi) / Math.cosh(j.eta), Math.sin(j.phi) / Math.cosh(j.eta), Math.tanh(j.eta)];
        lab.jet = d.map((v) => v * 2.6) as V3;
      }
      let arrow: THREE.Group | null = null;
      let tArrow = 0;
      if (ev.miss) {
        const ms = Math.hypot(ev.miss.px, ev.miss.py);
        const ph = Math.atan2(ev.miss.py, ev.miss.px);
        const len = Math.min(4.3, 3.6 * Math.pow(ms / 40, 0.3));
        const dir: V3 = [Math.cos(ph), Math.sin(ph), 0];
        arrow = new THREE.Group();
        arrow.add(dashed([0, 0, 0], [dir[0] * len, dir[1] * len, 0], c.accent2, 2.6, 0.22, 0.14, 'lead', 1));
        const cone = new THREE.Mesh(coneGeo, new THREE.MeshBasicMaterial({ color: c.accent2 }));
        cone.scale.setScalar(0.12);
        cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir));
        cone.position.set(dir[0] * (len - 0.01), dir[1] * (len - 0.01), 0);
        cone.renderOrder = 7;
        arrow.add(cone);
        reg(cone.material as THREE.Material, 1, 'lead');
        g.add(arrow);
        tArrow = Math.max(1.8, sim.tMax + 0.2);
        lab.met = [dir[0] * (len + 0.3), dir[1] * (len + 0.3), 0];
      }
      const tDone = Math.max(sim.tMax + 0.8, arrow ? tArrow + 1.3 : 0, 2);

      const v: View = {
        kind,
        seed,
        ev,
        sim,
        g,
        t: immediate ? 1e3 : 0,
        vis: immediate ? 1 : 0,
        target: 1,
        tDone,
        sv: ev.sv,
        lab,
        update(dt, d) {
          if (dt > 0) v.t += dt;
          const t = v.t;
          for (const l of lines) {
            while (l.n < l.tv.length && l.tv[l.n] <= t) l.n++;
            (l.obj.geometry as LineSegmentsGeometry & { instanceCount: number }).instanceCount = l.n;
            l.obj.visible = l.n > 0;
          }
          for (const h of hitSets) {
            let n = 0;
            while (n < h.tv.length && h.tv[n] <= t) n++;
            h.pts.geometry.setDrawRange(0, n);
          }
          if (!towersFinal) {
            placeTowers(t);
            if (t > tDone + 1) towersFinal = true;
          }
          let nc = 0;
          while (nc < nC && sim.chambers[nc].t <= t) nc++;
          ch.count = nc;
          chEdges.forEach((l, i) => (l.visible = i < nc && d.layers === 'all' && d.zoom < 0.99));
          towers.visible = d.layers !== 'tracker' && d.zoom < 0.99;
          ch.visible = d.layers === 'all' && d.zoom < 0.99;
          if (arrow) {
            const gr = clamp((t - tArrow) / 1.0);
            const e = gr * gr * (3 - 2 * gr);
            arrow.visible = e > 0.001;
            arrow.scale.setScalar(Math.max(1e-3, e));
          }
          for (const mk of markers) mk.m.scale.setScalar(d.markerScale * mk.k);
          extra.visible = d.ex > 0.01;
          for (const f of fade) {
            const mm = f.m as THREE.Material & { opacity: number };
            const dim = f.role === 'other' ? 0.06 + 0.94 * d.prim : f.role === 'sec' ? 0.12 + 0.88 * d.other : f.role === 'tower' ? (0.3 + 0.7 * d.other) * (1 - d.zoom) : f.role === 'extra' ? d.ex : 1;
            mm.opacity = f.base * v.vis * dim;
          }
        },
        dispose() {
          scene.remove(g);
          g.traverse((o) => {
            const m = o as THREE.Mesh;
            if (m.geometry && m.geometry !== boxGeo && m.geometry !== towerGeo && m.geometry !== sphGeo && m.geometry !== coneGeo) m.geometry.dispose();
            const mt = m.material as THREE.Material | undefined;
            if (mt) {
              mt.dispose();
              lineMats.delete(mt as LineMaterial);
            }
            if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
          });
        },
      };
      views.push(v);
      return v;
    };

    // ---------- HUD ----------
    const hud = st.hud;
    const partPts: { key: string; p: PV3; col?: string }[] = [
      { key: 'tracker', p: [0, 0.6, -1.2] },
      { key: 'ecal', p: [0, 1.4, -2.6] },
      { key: 'hcal', p: [0, 2.35, -4.0] },
      { key: 'solenoid', p: [0, 3.2, -5.4] },
      { key: 'muon', p: [0, 5.6, -6.8] },
    ];
    const aParts = partPts.map((q) => hud.anchor(q.key === 'solenoid' ? `${L('solenoid')} ${f1(DET.B)} T` : L(q.key), q.p, { align: 'right', dx: -6 }));
    const aPv = hud.anchor(L('pv'), [0, 0, 0], { dx: -10, dy: -10, align: 'right', color: th.accent });
    const aSv = hud.anchor(L('sv'), [0, 0, 0], { dx: 12, dy: 6, color: th.accent2 });
    const aUnseen = hud.anchor(L('unseen'), [0, 0, 0], { dx: -12, dy: 4, align: 'right' });
    const aMu1 = hud.anchor('μ⁺', [0, 0, 0], { color: th.accent, dx: 10, dy: -8 });
    const aMu2 = hud.anchor('μ⁻', [0, 0, 0], { color: th.accent, dx: 10, dy: -8 });
    const aEl = hud.anchor(L('electron'), [0, 0, 0], { color: th.accent, dx: 10, dy: -8 });
    const aMet = hud.anchor(L('neutrino'), [0, 0, 0], { color: th.accent2, dx: 8, dy: -6 });
    const aInv = hud.anchor(L('invisibleTag'), [0, 0, 0], { color: th.accent2, dx: 8, dy: -6 });
    const aJet = hud.anchor(L('jet'), [0, 0, 0], { color: th.accent, dx: 10, dy: -8 });
    const aDv = hud.anchor(L('dv'), [0, 0, 0], { color: th.accent2, dx: 12, dy: 8 });
    const aNone = hud.anchor(L('pointsNowhere'), [0, 0, 0], { dx: -8, dy: 14, align: 'right' });
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.55;max-width:calc(100% - 28px)');
    const hNote = hud.fixed('right:14px;bottom:10px;text-align:right;max-width:46%;white-space:normal;opacity:.75;line-height:1.4');

    // ---------- controls ----------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const bNew = ui.button(L('newEvent'), () => {
      const k = KIND_OF[state];
      seeds[k]++;
      const old = views.filter((v) => v.kind === k && v.target === 1);
      old.forEach((v) => (v.target = 0));
      const nv = makeView(k, seeds[k], ctx.reducedMotion);
      if (ctx.reducedMotion) old.forEach((v) => (v.vis = 0));
      refresh(nv);
    });
    const cLayers = ui.choice<LayerMode>(
      L('layers'),
      [
        { value: 'all', label: L('layerAll') },
        { value: 'calo', label: L('layerCalo') },
        { value: 'tracker', label: L('layerTracker') },
      ],
      'all',
      (v) => {
        mode = v;
        dims.layers = v;
        det.setMode(v);
        st.orbit.goTo(poseFor(state), false);
      },
    );
    ui.only([cLayers, bNew]);

    const mainView = () => views.find((v) => v.kind === KIND_OF[state] && v.target === 1);
    function poseFor(s: St): OrbitPose {
      const b = BASE_POSE[s];
      const v = mainView();
      let target: PV3 = [...b.target];
      let radius = b.radius;
      if (s === 'vertex' && v?.sv) target = [v.sv[0] / 2, v.sv[1] / 2, v.sv[2] / 2];
      if (s === 'displaced' && v?.sv) {
        target = [v.sv[0] / 2, v.sv[1] / 2, v.sv[2] / 2];
        radius = Math.max(2.2, Math.hypot(...v.sv) * 4.6);
      }
      if (OVERVIEW.includes(s)) radius *= LAYER_ZOOM[mode];
      return { ...b, target, radius };
    }

    function texts(v: View | undefined) {
      if (!v) return;
      const narrow = sizeW < 560;
      const ev = v.ev;
      const sub = (b: string, s: string) => `${b}<sub>${s}</sub>`;
      let top = '';
      let note = '';
      if (state === 'event') {
        top = `<b>${L('title')}</b>` + (narrow ? '' : `<br>${f1(DET_LENGTH)} m × ${f1(DET_DIAMETER)} m · ${f1(DET.B)} T`);
        note = L('scaleNote');
      } else if (state === 'vertex') {
        const sv = ev.sv ?? [0, 0, 0];
        top = `${L('pixels')} ${f0(DET.PIX_R[DET.PIX_R.length - 1] * 100)} cm`;
        aUnseen.el.textContent = `${L('unseen')} · ${f0(Math.hypot(...sv) * 100)} cm`;
      } else if (state === 'pair') {
        const [a, b] = ev.leads;
        top = `<span style="color:${th.accent}">${sub('m', 'μμ')} = <b>${f0(ev.mll ?? 0)} GeV</b></span> · ${L('zboson')}` + (narrow ? '' : `<br>${sub('p', 'T')}(μ⁺) = ${f0(a.pT)} GeV, ${sub('p', 'T')}(μ⁻) = ${f0(b.pT)} GeV`);
      } else if (state === 'missing' || state === 'invisible') {
        const ms = Math.hypot(ev.miss!.px, ev.miss!.py);
        top = `<span style="color:${th.accent2}">${sub('p', 'T')}<sup>miss</sup> = <b>${f0(ms)} GeV</b></span>`;
        note = L('metNote');
      } else if (state === 'displaced') {
        const r = Math.hypot(ev.sv![0], ev.sv![1]);
        top = `${L('dvR')} ${f0(r * 100)} cm` + (narrow ? '' : `<br>${L('noInner')}`);
      }
      hTop.innerHTML = top;
      hNote.textContent = narrow ? '' : note;
      // anchors
      aPv.pos = [0, 0, 0];
      if (v.sv) {
        aSv.pos = v.sv;
        aDv.pos = v.sv;
      }
      if (v.lab.mid) aUnseen.pos = v.lab.mid;
      if (v.lab.mu1) aMu1.pos = v.lab.mu1;
      if (v.lab.mu2) aMu2.pos = v.lab.mu2;
      if (v.lab.el) aEl.pos = v.lab.el;
      if (v.lab.met) {
        aMet.pos = v.lab.met;
        aInv.pos = v.lab.met;
      }
      if (v.lab.jet) aJet.pos = v.lab.jet;
      if (v.lab.back) {
        aNone.pos = v.lab.back;
        aNone.el.textContent = `${L('pointsNowhere')} · ${f0(v.lab.missCm ?? 0)} cm`;
      }
    }

    function refresh(v?: View) {
      const m = v ?? mainView();
      texts(m);
      ui.only(state === 'vertex' ? [bNew] : [cLayers, bNew]);
      st.wake();
    }

    const ramp = (t: number, t0: number) => clamp((t - t0) / 0.6);
    function labels(v: View | undefined) {
      const t = v?.t ?? 0;
      const narrow = sizeW < 560;
      const s = state;
      aParts.forEach((a, i) => (a.alpha = narrow ? 0 : s === 'event' && mode !== 'tracker' ? ramp(t, 0.3) : s === 'event' && i === 0 ? ramp(t, 0.3) : 0));
      aParts[1].alpha = aParts[1].alpha * (mode === 'tracker' ? 0 : 1);
      if (mode === 'calo' && s === 'event') [3, 4].forEach((i) => (aParts[i].alpha = 0));
      aPv.alpha = (s === 'vertex' || s === 'displaced') && v ? ramp(t, 0.8) : 0;
      aSv.alpha = s === 'vertex' ? ramp(t, 1.4) : 0;
      aUnseen.alpha = s === 'vertex' ? ramp(t, 1.4) : 0;
      aMu1.alpha = s === 'pair' && mode === 'all' ? ramp(t, 3.0) : 0;
      aMu2.alpha = s === 'pair' && mode === 'all' ? ramp(t, 3.0) : 0;
      aEl.alpha = s === 'missing' ? ramp(t, 1.4) : 0;
      aMet.alpha = s === 'missing' && v ? ramp(t, v.tDone - 0.8) : 0;
      aInv.alpha = s === 'invisible' && v ? ramp(t, v.tDone - 0.8) : 0;
      aJet.alpha = s === 'invisible' ? ramp(t, 1.4) : 0;
      aDv.alpha = s === 'displaced' ? ramp(t, 0.9) : 0;
      aNone.alpha = s === 'displaced' && !narrow ? ramp(t, 1.6) : 0;
    }

    function step(dt: number) {
      let busy = false;
      const k = 1 - Math.exp(-dt / 0.3);
      if (Math.abs(dims.other - dimTarget) > 1e-3) {
        dims.other += (dimTarget - dims.other) * k;
        busy = true;
      } else dims.other = dimTarget;
      if (Math.abs(dims.prim - primTarget) > 1e-3) {
        dims.prim += (primTarget - dims.prim) * k;
        busy = true;
      } else dims.prim = primTarget;
      if (Math.abs(dims.ex - exTarget) > 1e-3) {
        dims.ex += (exTarget - dims.ex) * k;
        busy = true;
      } else dims.ex = exTarget;
      if (Math.abs(dims.zoom - zoomTarget) > 1e-3) {
        dims.zoom += (zoomTarget - dims.zoom) * k;
        busy = true;
      } else dims.zoom = zoomTarget;
      det.setZoom(dims.zoom);
      det.setFocus(0.3 + 0.7 * Math.min(dims.other, dims.prim));
      dims.markerScale = st.orbit.pose.radius * 0.0065;
      for (let i = views.length - 1; i >= 0; i--) {
        const v = views[i];
        const kv = 1 - Math.exp(-dt / 0.25);
        if (Math.abs(v.vis - v.target) > 1e-3) {
          v.vis += (v.target - v.vis) * kv;
          busy = true;
        } else v.vis = v.target;
        if (v.target === 0 && v.vis < 0.01) {
          v.dispose();
          views.splice(i, 1);
          continue;
        }
        v.update(dt, dims);
        if (v.target === 1 && v.t < v.tDone) busy = true;
        if (v.t < v.tDone && v.target === 1) busy = true;
      }
      labels(mainView());
      return busy;
    }

    const apply = (s: St, immediate: boolean) => {
      const fast = immediate || ctx.reducedMotion;
      state = s;
      const k = KIND_OF[s];
      let v = mainView();
      views.forEach((o) => {
        if (o.kind !== k) {
          o.target = 0;
          if (fast) o.vis = 0;
        }
      });
      if (!v) v = makeView(k, seeds[k], fast);
      dimTarget = s === 'pair' ? 0 : 1;
      primTarget = s === 'pair' ? 0 : s === 'displaced' ? 0.1 : 1;
      exTarget = s === 'vertex' || s === 'displaced' ? 1 : 0;
      zoomTarget = exTarget;
      mode = MODE_OF[s];
      dims.layers = mode;
      det.setMode(mode);
      cLayers.set(mode);
      if (fast) {
        dims.other = dimTarget;
        dims.prim = primTarget;
        dims.ex = exTarget;
        dims.zoom = zoomTarget;
        det.setZoom(zoomTarget);
      }
      refresh(v);
      st.orbit.goTo(poseFor(s), fast);
      for (let i = views.length - 1; i >= 0; i--) if (views[i].target === 0 && views[i].vis < 0.01) {
        views[i].dispose();
        views.splice(i, 1);
      }
      dims.markerScale = st.orbit.pose.radius * 0.0065;
      views.forEach((o) => o.update(0, dims));
      labels(v);
      st.render();
      st.wake();
    };
    apply('event', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        sizeW = w;
        const nr = w < 560;
        for (const a of [aInv, aMet]) {
          a.dx = nr ? -8 : 8;
          a.el.style.transform = nr ? 'translate(-100%,-50%)' : 'translate(0,-50%)';
        }
        st.resize(w, h);
        ui.resize(w, h);
        setRes();
        texts(mainView());
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        views.forEach((v) => v.dispose());
        ui.dispose();
        dot.dispose();
        boxGeo.dispose();
        towerGeo.dispose();
        sphGeo.dispose();
        coneGeo.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
