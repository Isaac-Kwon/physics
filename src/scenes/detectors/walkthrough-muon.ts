/**
 * det.walkthrough-muon — P9 Detection Walkthrough: the ATLAS barrel muon spectrometer as a rotatable, operable 3D figure.
 * (Drag or arrow keys to rotate. Controls: momentum slider, charge, New muon.)
 *
 * Geometry (DET.ATLAS_*, see _d7b-atlas.ts): barrel toroid of 8 coils, 25.3 m long, 9.4-20.1 m diameter; three MDT stations at
 * r = 5, 7.5, 10 m around faint inner detector / EM / hadron calorimeter shells. Beam axis = x, the muon travels up (y).
 * Muon: z(r) = tan(dip) r - q kappa (r - 4.5 m)^2 for r > 4.5 m (exact parabola in the field region), kappa = 0.3 B / (2 p),
 * B = 0.5 T average, p from the slider (default 20 GeV/c); sagitta of the 5 m chord s = kappa (L/2)^2 = 0.3 B L^2 / (8 p) = 23 mm
 * at 20 GeV/c, computed. The bend is DRAWN magnified (x30 overview, x50 sagitta view; the HUD says so): the true bend of a
 * 25 m detector is millimetres. In the chamber close-ups the track is drawn at its true slope.
 * MDT chamber: 4 layers x 6 aluminium tubes, diameter 30 mm (radius 15 mm), staggered pitch 26 mm, wire along the axis (tube
 * axis = azimuthal, parallel to the field; tubes drawn 5 cm long, real ones are 1-6 m). Drift: electrons move radially to the
 * wire at constant v_d = DET.DRIFT_VELOCITY_MDT_CM_US (2 cm/us, real: nonlinear, max ~700 ns); drift time t = r/v_d, circle radius
 * = the true distance of the track to the wire (no smearing drawn). 9 ionization clusters per tube crossing (schematic count;
 * a real tube has about 90 per cm of path... fewer drawn). Wire drawn thicker than 50 um.
 * Simplifications: no delta rays, straight chamber segment, no end-cap toroids, the chamber time is sped up (200 ns per second).
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp, smooth } from '../shared/canvas2d';
import { DET } from '../../data/detectors';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { buildAtlas, STATIONS, R0, B_T, TOR_L, TOR_RIN, TOR_ROUT, ECAL_STOP, HCAL_STOP, kappaOf, trackZ } from './_d7b-atlas';

const STATES = ['goal', 'drift-tube', 'circles', 'fit', 'muon-trick'] as const;
type St = (typeof STATES)[number];

const VD = (DET.DRIFT_VELOCITY_MDT_CM_US.value as number) * 10; // mm/us = um/ns
const VD_M_NS = VD / 1e6; // m per ns
const SIGMA_UM = DET.SPATIAL_RES_DRIFT_TUBE_UM.value as number;
const R_TUBE = 0.015; // m
const PITCH_Y = R_TUBE * Math.sqrt(3); // staggered layers
const NL = 4;
const NT = 6;
const LT = 0.05; // drawn tube length, m
const L_CH = 5; // m, inner to outer station
const EX_OVER = 30;
const EX_SAG = 50;
const NS_PER_S = 200; // sped-up drift clock
const T_DRIFT0 = 0.8; // s before the electrons start to move
const T_FIT2 = 3.2; // s: the sagitta view of the fit step starts
const END: Record<St, number> = { goal: 2.2, 'drift-tube': T_DRIFT0 + 800 / NS_PER_S + 0.4, circles: 1.6, fit: T_FIT2 + 2.4, 'muon-trick': 2.6 };
const V3C = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const NCL = 9;
const NTRK = 90;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

    // ------------------------------------------------------------------ physics of the current muon
    let seed = 7;
    let pGeV = 20;
    let q = 1; // +1: mu+, -1: mu-
    let dip = 0.05;
    let delta = 0.004; // m: lateral offset of the track in the chamber
    let uCl: number[] = [];
    const wires = (() => {
      const w: { x: number; y: number; l: number }[] = [];
      const bx = (NT * 2 * R_TUBE + R_TUBE) / 2;
      const by = ((NL - 1) * PITCH_Y + 2 * R_TUBE) / 2;
      for (let l = 0; l < NL; l++) for (let k = 0; k < NT; k++) w.push({ x: (k + (l % 2 ? 1 : 0.5)) * 2 * R_TUBE - bx, y: l * PITCH_Y + R_TUBE - by, l });
      return w;
    })();
    interface Hit {
      i: number;
      l: number;
      d: number;
      b: number;
      s0: number;
    }
    let hits: Hit[] = [];
    let sel: Hit = { i: 0, l: 0, d: 0.009, b: 0.009, s0: 0 };
    let sinA = 0;
    let cosA = 1;
    const kap = () => kappaOf(pGeV);
    const sagM = () => kap() * (L_CH / 2) * (L_CH / 2); // m
    const trkAt = (r: number, ex: number) => trackZ(r, dip, kap(), q, ex);
    const reseed = () => {
      const rnd = mulberry32(seed * 7919 + 13);
      dip = (rnd() * 2 - 1) * 0.14;
      delta = (rnd() * 2 - 1) * 0.02;
      uCl = Array.from({ length: NCL }, () => rnd());
    };
    const solve = () => {
      const sLoc = dip - 2 * q * kap() * (STATIONS[1] - R0); // dz/dr at the middle station
      const a = Math.atan(sLoc);
      sinA = Math.sin(a);
      cosA = Math.cos(a);
      hits = [];
      wires.forEach((w, i) => {
        const sd = (w.x - delta) * cosA - w.y * sinA;
        const d = Math.abs(sd);
        if (d < R_TUBE - 0.0005) hits.push({ i, l: w.l, d, b: -sd, s0: -((delta - w.x) * sinA - w.y * cosA) });
      });
      sel = hits.reduce((best, h) => (Math.abs(h.d - 0.009) < Math.abs(best.d - 0.009) ? h : best), hits[0] ?? sel);
    };
    reseed();
    solve();
    const tFirst = () => sel.d / VD_M_NS; // ns

    // ------------------------------------------------------------------ stage
    let state: St = 'goal';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let phase2 = ctx.reducedMotion;
    let exCur = EX_OVER;
    let dirty = true;
    let lastKey = '';
    const poseOver = (): OrbitPose => ({ az: 0.5, polar: 1.2, radius: 50, target: [0, 1.5, 0] });
    const poseTrick = (): OrbitPose => ({ az: 0.5, polar: 1.25, radius: 17, target: [0, 4.8, 0] });
    const chamC = (): V3 => [trkAt(STATIONS[1], 1), STATIONS[1], 0];
    const wireWorld = (w: { x: number; y: number }): V3 => {
      const c = chamC();
      return [c[0] + w.x, c[1] + w.y, 0];
    };
    const poseSag = (): OrbitPose => ({ az: 0.3, polar: 1.36, radius: 17, target: [(trkAt(STATIONS[0], EX_SAG) + trkAt(STATIONS[2], EX_SAG)) / 2, STATIONS[1], 0] });
    const poseFor = (s: St): OrbitPose => {
      if (s === 'goal') return poseOver();
      if (s === 'muon-trick') return poseTrick();
      if (s === 'drift-tube') return { az: 0.5, polar: 1.3, radius: 0.11, target: wireWorld(wires[sel.i]) };
      if (s === 'circles') return { az: 0.45, polar: 1.3, radius: 0.4, target: chamC() };
      return phase2 ? poseSag() : poseFor('circles');
    };

    const st = await createStage3D(ctx, THREE, {
      pose: poseOver(),
      autoRotate: 0.04,
      tick(dt) {
        ts += dt;
        if (state === 'fit' && !phase2 && ts > T_FIT2) {
          phase2 = true;
          st.orbit.goTo(poseSag());
          lastKey = '';
        }
        const exT = state === 'fit' && phase2 ? EX_SAG : EX_OVER;
        if (Math.abs(exCur - exT) > 0.05) {
          exCur += (exT - exCur) * (1 - Math.exp(-dt / 0.3));
          dirty = true;
        } else if (exCur !== exT) {
          exCur = exT;
          dirty = true;
        }
        update();
        return ts < END[state] + 0.3 || Math.abs(exCur - exT) > 0.05;
      },
    });
    const { scene, c } = st;
    const mix = (k: number) => c.mix(k);

    // static overview
    const atlas = buildAtlas(THREE, c, dark);
    scene.add(atlas.g);

    // --- muon track tube (plane curve, frame (T, +z))
    const trkGeo = new THREE.BufferGeometry();
    const trkPos = new Float32Array((NTRK + 1) * 6 * 3);
    trkGeo.setAttribute('position', new THREE.BufferAttribute(trkPos, 3));
    {
      const idx: number[] = [];
      for (let j = 0; j < NTRK; j++)
        for (let k = 0; k < 6; k++) {
          const a = j * 6 + k;
          const b = j * 6 + ((k + 1) % 6);
          idx.push(a, b, a + 6, b, b + 6, a + 6);
        }
      trkGeo.setIndex(idx);
    }
    const trk = new THREE.Mesh(trkGeo, new THREE.MeshBasicMaterial({ color: c.accent }));
    trk.frustumCulled = false;
    scene.add(trk);
    const R_END = 10.6;
    const writeTrack = (rEnd: number, rad: number, ex: number) => {
      let o = 0;
      const pt = (r: number): [number, number] => [trkAt(r, ex), r];
      for (let j = 0; j <= NTRK; j++) {
        const r = (rEnd * j) / NTRK;
        const [x, y] = pt(r);
        const [x2, y2] = pt(r + 0.01);
        const [x1, y1] = pt(Math.max(0, r - 0.01));
        const tx = x2 - x1;
        const ty = y2 - y1;
        const tl = Math.hypot(tx, ty) || 1;
        const n2x = ty / tl; // T x z = (ty, -tx)
        const n2y = -tx / tl;
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          trkPos[o++] = x + rad * Math.sin(a) * n2x;
          trkPos[o++] = y + rad * Math.sin(a) * n2y;
          trkPos[o++] = rad * Math.cos(a);
        }
      }
      trkGeo.getAttribute('position').needsUpdate = true;
    };

    // sagitta view: three station slabs at the chord points (the big chamber tiling is hidden there)
    const slabs = STATIONS.map((r) => {
      const w = 0.55 * r;
      const m = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, w), new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.16 : 0.2, depthWrite: false }));
      m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), new THREE.LineBasicMaterial({ color: c.accent2 })));
      scene.add(m);
      return m;
    });
    // station points, local segments, chord, sagitta dimension
    const ptMat = new THREE.MeshBasicMaterial({ color: c.accent });
    const segMat = new THREE.MeshBasicMaterial({ color: c.accent2 });
    const stDots = STATIONS.map(() => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), ptMat);
      scene.add(m);
      return m;
    });
    const stSegs = STATIONS.map(() => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6), segMat);
      scene.add(m);
      return m;
    });
    const chordGeo = new THREE.BufferGeometry().setFromPoints([V3C(0, 0, 0), V3C(0, 1, 0)]);
    const chordLine = new THREE.Line(chordGeo, new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.35, gapSize: 0.3 }));
    scene.add(chordLine);
    const dimGeo = new THREE.BufferGeometry().setFromPoints([V3C(0, 0, 0), V3C(0, 1, 0)]);
    const dimLine = new THREE.Line(dimGeo, new THREE.LineBasicMaterial({ color: c.accent2 }));
    scene.add(dimLine);

    // other particles (trick): lines + shower blobs
    const others: { name: string; dir: V3; stop: number; dash: boolean }[] = [
      { name: 'e', dir: [0.4, 1, 0.55], stop: ECAL_STOP, dash: false },
      { name: 'γ', dir: [-0.4, 1, -0.5], stop: ECAL_STOP, dash: true },
      { name: 'hadron', dir: [0.12, 1, 0.75], stop: HCAL_STOP, dash: false },
    ];
    const othStop: V3[] = others.map((o) => {
      const rho = Math.hypot(o.dir[1], o.dir[2]);
      const k = o.stop / rho;
      return [o.dir[0] * k, o.dir[1] * k, o.dir[2] * k];
    });
    // each other particle: a thick coloured track from the collision point to where it stops (gamma: dashed, no track in the
    // tracker), ending in a shower sphere with a few scattered shower particles
    const othCol = [c.accent2.clone(), c.fg.clone().lerp(c.accent2, 0.25), c.fg.clone().lerp(c.accent2, 0.7).lerp(c.bg, 0.15)];
    const othGroup = new THREE.Group();
    scene.add(othGroup);
    const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 8);
    const othLines = others.map((o, i) => {
      const grp = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({ color: othCol[i] });
      const a = V3C(0, 0, 0);
      const b = V3C(...othStop[i]);
      const dirv = b.clone().sub(a);
      const len = dirv.length();
      const q4 = new THREE.Quaternion().setFromUnitVectors(V3C(0, 1, 0), dirv.clone().normalize());
      const pieces = o.dash ? 9 : 1;
      for (let k = 0; k < pieces; k++) {
        const f0p = o.dash ? (k + 0.1) / pieces : 0;
        const f1p = o.dash ? (k + 0.65) / pieces : 1;
        const m = new THREE.Mesh(unitCyl, mat);
        m.position.copy(a).addScaledVector(dirv, (f0p + f1p) / 2);
        m.quaternion.copy(q4);
        m.scale.set(0.05, len * (f1p - f0p), 0.05);
        grp.add(m);
      }
      const end = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), new THREE.MeshBasicMaterial({ color: othCol[i], transparent: true, opacity: 0.55 }));
      end.position.copy(b);
      end.userData.end = true;
      grp.add(end);
      grp.userData.target = b;
      othGroup.add(grp);
      return grp;
    });
    const NSH = 14;
    const showers = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), others.length * NSH);
    showers.frustumCulled = false;
    {
      const r = mulberry32(99);
      const m = new THREE.Matrix4();
      const sc = new THREE.Matrix4();
      const col = new THREE.Color();
      let n = 0;
      others.forEach((_o, i) => {
        for (let k = 0; k < NSH; k++) {
          const s = 0.03 + 0.04 * r();
          m.makeTranslation(othStop[i][0] + (r() - 0.5) * 0.55, othStop[i][1] + (r() - 0.5) * 0.55, othStop[i][2] + (r() - 0.5) * 0.55);
          sc.makeScale(s, s, s);
          m.multiply(sc);
          showers.setMatrixAt(n, m);
          showers.setColorAt(n, col.copy(othCol[i]));
          n++;
        }
      });
    }
    scene.add(showers);

    // ------------------------------------------------------------------ MDT chamber (local frame: x = z beam, y = r, z = tube axis)
    const cham = new THREE.Group();
    scene.add(cham);
    const tubeGeo = new THREE.CylinderGeometry(R_TUBE, R_TUBE, LT, 36, 1, true);
    tubeGeo.rotateX(Math.PI / 2);
    const tubes = new THREE.InstancedMesh(tubeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: dark ? 0.1 : 0.12, side: THREE.DoubleSide, depthWrite: false }), wires.length);
    const wireGeo = new THREE.CylinderGeometry(0.0003, 0.0003, LT * 1.25, 6);
    wireGeo.rotateX(Math.PI / 2);
    const wireMesh = new THREE.InstancedMesh(wireGeo, new THREE.MeshBasicMaterial({ color: c.fg }), wires.length);
    const mm4 = new THREE.Matrix4();
    wires.forEach((w, i) => {
      mm4.makeTranslation(w.x, w.y, 0);
      tubes.setMatrixAt(i, mm4);
      wireMesh.setMatrixAt(i, mm4);
    });
    tubes.frustumCulled = false;
    wireMesh.frustumCulled = false;
    cham.add(tubes, wireMesh);
    // tube rims (vertex-coloured so hit tubes can be tinted)
    const rimCol = new Float32Array(wires.length * 2 * 32 * 2 * 3);
    let rimGeo!: THREE.BufferGeometry;
    let rimLines!: THREE.LineSegments;
    {
      const pos: number[] = [];
      wires.forEach((w) => {
        for (const zz of [-LT / 2, LT / 2])
          for (let k = 0; k < 32; k++) {
            const a0 = (k / 32) * Math.PI * 2;
            const a1 = ((k + 1) / 32) * Math.PI * 2;
            pos.push(w.x + R_TUBE * Math.cos(a0), w.y + R_TUBE * Math.sin(a0), zz, w.x + R_TUBE * Math.cos(a1), w.y + R_TUBE * Math.sin(a1), zz);
          }
      });
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      rg.setAttribute('color', new THREE.BufferAttribute(rimCol, 3));
      rimLines = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ vertexColors: true }));
      cham.add(rimLines);
      rimGeo = rg;
    }
    const tint = (hit: boolean[]) => {
      const faint = mix(0.3);
      const bright = c.fg.clone().lerp(c.accent2, 0.6);
      let o = 0;
      wires.forEach((_w, i) => {
        const col = hit[i] ? bright : faint;
        for (let k = 0; k < 2 * 32 * 2; k++) {
          rimCol[o++] = col.r;
          rimCol[o++] = col.g;
          rimCol[o++] = col.b;
        }
      });
      rimGeo.getAttribute('color').needsUpdate = true;
      const ic = new THREE.Color();
      wires.forEach((_w, i) => tubes.setColorAt(i, ic.copy(hit[i] ? c.accent2 : c.fg)));
      if (tubes.instanceColor) tubes.instanceColor.needsUpdate = true;
    };
    // the one hit tube of the drift-tube step: own tube, wire and rims (the other 23 are hidden there)
    const selG = new THREE.Group();
    cham.add(selG);
    selG.add(new THREE.Mesh(tubeGeo, new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: dark ? 0.12 : 0.1, side: THREE.DoubleSide, depthWrite: false })));
    {
      const sw = new THREE.CylinderGeometry(0.00014, 0.00014, LT * 1.25, 6);
      sw.rotateX(Math.PI / 2);
      selG.add(new THREE.Mesh(sw, new THREE.MeshBasicMaterial({ color: c.accent2 })));
      const pts: number[] = [];
      for (const zz of [-LT / 2, LT / 2])
        for (let k = 0; k < 48; k++) {
          const a0 = (k / 48) * Math.PI * 2;
          const a1 = ((k + 1) / 48) * Math.PI * 2;
          pts.push(R_TUBE * Math.cos(a0), R_TUBE * Math.sin(a0), zz, R_TUBE * Math.cos(a1), R_TUBE * Math.sin(a1), zz);
        }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      selG.add(new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: c.mix(0.6) })));
    }
    // drift circles (torus ring + translucent cylinder), pooled one per tube
    const ringGeo = new THREE.TorusGeometry(1, 0.045, 6, 56);
    const cylGeo = new THREE.CylinderGeometry(1, 1, LT * 0.95, 48, 1, true);
    cylGeo.rotateX(Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({ color: c.accent });
    const cylMat = new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false });
    const circles = wires.map((w) => {
      const gr = new THREE.Group();
      gr.position.set(w.x, w.y, 0);
      gr.add(new THREE.Mesh(ringGeo, ringMat), new THREE.Mesh(cylGeo, cylMat));
      gr.visible = false;
      cham.add(gr);
      return gr;
    });
    // chord / tangent line inside the chamber, and the radius line in the selected tube
    const lineMesh = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8), new THREE.MeshBasicMaterial({ color: c.accent }));
    cham.add(lineMesh);
    const radGeo = new THREE.BufferGeometry().setFromPoints([V3C(0, 0, 0), V3C(1, 0, 0)]);
    const radLine = new THREE.Line(radGeo, new THREE.LineDashedMaterial({ color: c.accent, dashSize: 0.0012, gapSize: 0.001 }));
    cham.add(radLine);
    // ionization clusters (instanced) and their drift lines
    const clMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), NCL);
    clMesh.frustumCulled = false;
    cham.add(clMesh);
    const driftGeo = new THREE.BufferGeometry();
    driftGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NCL * 6), 3));
    const driftLines = new THREE.LineSegments(driftGeo, new THREE.LineBasicMaterial({ color: c.fg, transparent: true, opacity: 0.22 }));
    cham.add(driftLines);
    const dMark = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: c.accent2 }));
    dMark.visible = false;
    cham.add(dMark);
    const clGeoRef = driftGeo;

    // chamber geometry for the current muon
    const cl = Array.from({ length: NCL }, () => ({ x: 0, y: 0, r: 0 }));
    const half = () => Math.sqrt(Math.max(0, R_TUBE * R_TUBE - sel.d * sel.d));
    const buildChamber = () => {
      const w = wires[sel.i];
      const hitFlags = wires.map((_w, i) => hits.some((h) => h.i === i));
      tint(hitFlags);
      const hf = half();
      for (let i = 0; i < NCL; i++) {
        const sg = i === (NCL - 1) / 2 ? 0 : -hf + ((i + 0.5 + 0.3 * (uCl[i] - 0.5)) * 2 * hf) / NCL;
        const s = sel.s0 + sg;
        const x = delta + sinA * s;
        const y = cosA * s;
        cl[i] = { x, y, r: Math.hypot(x - w.x, y - w.y) };
      }
      const ic = new THREE.Color();
      let o = 0;
      const dp = clGeoRef.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < NCL; i++) {
        clMesh.setColorAt(i, ic.copy(i === (NCL - 1) / 2 ? c.accent : c.mix(dark ? 0.85 : 0.7)));
        dp.setXYZ(o++, cl[i].x, cl[i].y, 0);
        dp.setXYZ(o++, w.x, w.y, 0);
      }
      if (clMesh.instanceColor) clMesh.instanceColor.needsUpdate = true;
      dp.needsUpdate = true;
      circles.forEach((g, i) => {
        const h = hits.find((q2) => q2.i === i);
        g.userData.d = h ? h.d : 0;
      });
      // radius line from the wire to the closest approach
      const cx = delta + sinA * sel.s0;
      const cy = cosA * sel.s0;
      const rp = radGeo.getAttribute('position') as THREE.BufferAttribute;
      rp.setXYZ(0, w.x, w.y, 0);
      rp.setXYZ(1, cx, cy, 0);
      rp.needsUpdate = true;
      radLine.computeLineDistances();
      dMark.position.set(w.x, w.y, 0);
    };
    const setLine = (sa: number, sb: number) => {
      // segment of the true track line from path coordinate sa to sb (m, from the chamber centre line crossing)
      const mx = delta + (sinA * (sa + sb)) / 2;
      const my = (cosA * (sa + sb)) / 2;
      lineMesh.position.set(mx, my, 0);
      lineMesh.quaternion.setFromUnitVectors(V3C(0, 1, 0), V3C(sinA, cosA, 0));
      lineMesh.userData.len = Math.max(1e-6, sb - sa);
    };

    // ------------------------------------------------------------------ labels
    const hud = st.hud;
    const aIp = hud.anchor(L('ip'), [0, 0, 0], { dx: 8, dy: 14 });
    const aEcal = hud.anchor(L('ecalS'), [-3.2, -ECAL_STOP, 0], { dx: -6, dy: 6, align: 'right' });
    const aHcal = hud.anchor(L('hcalS'), [-6.1, -3.4, 0], { dx: -6, dy: 8, align: 'right' });
    const aCoil = hud.anchor(L('coils'), [TOR_L / 2 - 4, -TOR_ROUT, 0], { dx: 0, dy: 12, align: 'center' });
    const aMu = hud.anchor(L('muon'), [trkAt(2.2, 1), 2.2, 0], { color: th.accent, dx: 8, dy: -2 });
    const aSt = STATIONS.map((r, i) => hud.anchor(L('st' + i), [trkAt(r, EX_OVER), r, 0], { color: th.accent2, dx: 62, dy: 0 }));
    const aOth = others.map((o, i) => hud.anchor(o.name === 'hadron' ? L('hadron') : o.name, othStop[i], { color: th.accent2, dx: 8, dy: -6 }));
    const aOnly = hud.anchor(L('only'), [0, STATIONS[2] + 1.4, 0], { color: th.accent, align: 'center' });
    const aWire = hud.anchor(L('wire'), [0, 0, LT / 2], { color: th.accent2, dx: 6, dy: -8 });
    const aGas = hud.anchor(L('gasTube'), [0, 0, 0], { dx: 0, dy: 0, align: 'center' });
    const aClus = hud.anchor(L('clusters'), [0, 0, 0], { dx: 8, dy: -8 });
    const aCirc = hud.anchor(L('driftCircle'), [0, 0, 0], { color: th.accent, dx: 8, dy: 10 });
    const aTan = hud.anchor(L('tangent'), [0, 0, 0], { color: th.accent2, dx: 8, dy: 0 });
    const aSag = hud.anchor('', [0, 0, 0], { mono: true, color: th.accent2, dx: 10, dy: 0 });
    const aChord = hud.anchor(L('chord'), [0, 0, 0], { dx: 8, dy: 8 });
    const hTL = hud.fixed('left:14px;top:10px;line-height:1.55;white-space:normal;max-width:calc(100% - 28px)');
    const hTR = hud.fixed('right:14px;top:10px;text-align:right', true);

    // ------------------------------------------------------------------ controls
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const newMuon = ui.button(L('ctlNew'), () => {
      seed++;
      reseed();
      solve();
      buildChamber();
      dirty = true;
      restartState();
    });
    const pSlider = ui.slider(L('ctlMomentum'), { min: 10, max: 100, step: 5, value: pGeV, format: (v) => f0(v) }, (v) => {
      pGeV = v;
      physicsChanged();
    });
    const chargeCtl = ui.choice(L('ctlCharge'), [{ value: 'p', label: 'μ⁺' }, { value: 'm', label: 'μ⁻' }], 'p', (v) => {
      q = v === 'p' ? 1 : -1;
      physicsChanged();
    });
    const physicsChanged = () => {
      solve();
      buildChamber();
      dirty = true;
      lastKey = '';
      update();
      st.render();
    };
    const restartState = () => {
      ts = ctx.reducedMotion ? 1e3 : 0;
      phase2 = ctx.reducedMotion && state === 'fit';
      lastKey = '';
      st.orbit.goTo(poseFor(state), false);
      update();
      st.render();
      st.wake();
    };

    // ------------------------------------------------------------------ per frame
    const tmpV = new THREE.Vector3();
    const stationPoint = (i: number, ex: number): V3 => [trkAt(STATIONS[i], ex), STATIONS[i], 0];
    const layoutText = () => {
      const w = st.size.w;
      const bar = (pSlider.el.parentElement as HTMLElement | null) ?? null;
      const narrow = w < 600;
      const barH = bar && bar.style.display !== 'none' ? bar.offsetHeight : 0;
      hTL.style.top = narrow ? `${34 + barH + 6}px` : '10px';
      hTL.style.maxWidth = narrow ? 'calc(100% - 28px)' : '62%';
      hTL.style.fontSize = narrow ? '11px' : '12px';
    };
    const hudText = () => {
      const s = state;
      const sag = sagM() * 1000;
      const mono = (t: string) => `<span style="font:11px var(--font-mono,monospace)">${t}</span>`;
      const qs = q > 0 ? 'μ⁺' : 'μ⁻';
      const narrow = st.size.w < 520;
      let html = '';
      let tr: string[] = [];
      const ln = (lines: [string, boolean][]) => lines.filter(([, e]) => e || !narrow).map(([t]) => t).join('<br>');
      if (s === 'goal') {
        html = ln([[`<b>${L('title')}</b>`, false], [`${L('toroid')}: ${f1(TOR_L)} m, Ø ${f1(2 * TOR_RIN)}–${f1(2 * TOR_ROUT)} m`, true], [mono(`${qs}, p = ${f0(pGeV)} GeV/c, B ≈ ${f1(B_T)} T`), false], [`<span style="opacity:.8">${L('bendDrawn')} ×${f0(EX_OVER)} · ${L('trueSag')} ${f0(sag)} mm</span>`, true]]);
      } else if (s === 'drift-tube') {
        html = ln([[L('oneTube'), true], [mono(`v<sub>d</sub> = ${f0(VD)} μm/ns, Ar/CO₂`), true], [`<span style="opacity:.8">${L('tubeNote')}</span>`, false]]);
      } else if (s === 'circles') {
        tr = hits
          .slice()
          .sort((a, b) => a.l - b.l)
          .map((h) => `${L('layer')} ${h.l + 1}: t = ${f0(h.d / VD_M_NS)} ns → r = ${f1(h.d * 1000)} mm`);
        html = ln([[L('tcols'), true], [tr.map(mono).join('<br>'), true], [`<span style="opacity:.8">${L('ambig')}</span>`, false]]);
      } else if (s === 'fit' && !phase2) {
        html = `${L('fitLine')}<br>${mono(`${L('tube')} ≈ ${f0(SIGMA_UM)} μm`)}`;
      } else if (s === 'fit') {
        const pRec = (0.3 * B_T * L_CH * L_CH) / (8 * sagM());
        html = ln([[mono(`s = 0.3 B L²/(8p) = ${f0(sag)} mm`), true], [mono(`B = ${f1(B_T)} T, L = ${f0(L_CH)} m, p = ${f0(pGeV)} GeV/c`), false], [`${L('fromS')}: ${mono(`p = ${f0(pRec)} GeV/c`)}`, true], [mono(`${L('tube')} ≈ ${f0(SIGMA_UM)} μm ≈ ${f1(((SIGMA_UM / 1e6) / sagM()) * 100)} % ${L('ofs')}`), false], [`<span style="opacity:.8">${L('bendDrawn')} ×${f0(EX_SAG)}</span>`, true]]);
      } else {
        html = ln([[L('stopped'), true], [`<span style="opacity:.8">${L('trickNote')}</span>`, false]]);
      }
      hTL.innerHTML = html;
      layoutText();
    };

    function update() {
      const s = state;
      const reduced = ctx.reducedMotion;
      const rad = st.orbit.pose.radius;
      const over = rad > 4;
      const near = rad < 6;
      const ph2 = s === 'fit' && phase2;
      atlas.g.visible = over;
      atlas.clutter.forEach((o, i) => (o.visible = !ph2 && s !== 'muon-trick'));
      slabs.forEach((m, i) => {
        m.visible = over && (ph2 || s === 'muon-trick');
        if (m.visible && !ph2) m.position.set(trkAt(STATIONS[i], 1), STATIONS[i], 0);
        else if (m.visible) m.position.set(trkAt(STATIONS[0], EX_SAG) + ((trkAt(STATIONS[2], EX_SAG) - trkAt(STATIONS[0], EX_SAG)) * (STATIONS[i] - STATIONS[0])) / (STATIONS[2] - STATIONS[0]), STATIONS[i], 0);
      });
      // key for the HUD text
      const key = `${s}|${ph2 ? 2 : 1}|${pGeV}|${q}|${seed}`;
      if (key !== lastKey) {
        lastKey = key;
        hudText();
        ui.only(s === 'drift-tube' || s === 'circles' ? [newMuon] : [pSlider, chargeCtl, newMuon]);
        layoutText();
      }

      // ---- track tube
      const prog = s === 'goal' ? (reduced ? 1 : smooth(0.1, 1.6, ts)) : 1;
      const trkR = Math.max(0.004, rad * 0.0035);
      trk.visible = over;
      if (over) writeTrack(R_END * prog, trkR, exCur);
      dirty = false;
      // station points + local segments (sagitta view and trick)
      const showSt = over && (ph2 || s === 'muon-trick');
      stDots.forEach((m, i) => {
        m.visible = showSt;
        stSegs[i].visible = false;
        if (!showSt) return;
        const p = stationPoint(i, ph2 ? EX_SAG : EX_OVER);
        m.position.set(...p);
        const k = Math.max(0.05, rad * 0.006) * (ph2 ? 1 : 0.9) * (s === 'muon-trick' ? clamp((ts - 1.2) / 0.5) : 1);
        m.scale.setScalar(Math.max(1e-4, k));
        const sg = stSegs[i];
        sg.visible = ph2;
        if (ph2) {
          const exx = EX_SAG;
          const r = STATIONS[i];
          const dz = (trkAt(r + 0.01, exx) - trkAt(r - 0.01, exx)) / 0.02;
          const tl = Math.hypot(dz, 1);
          sg.position.set(...p);
          sg.quaternion.setFromUnitVectors(V3C(0, 1, 0), tmpV.set(dz / tl, 1 / tl, 0));
          sg.scale.set(trkR * 0.9, 1.3, trkR * 0.9);
        }
      });
      // chord and sagitta dimension
      chordLine.visible = over && ph2;
      dimLine.visible = over && ph2;
      if (over && ph2) {
        const a = stationPoint(0, EX_SAG);
        const b = stationPoint(2, EX_SAG);
        const cp = chordGeo.getAttribute('position') as THREE.BufferAttribute;
        cp.setXYZ(0, ...a);
        cp.setXYZ(1, ...b);
        cp.needsUpdate = true;
        chordLine.computeLineDistances();
        const t = (STATIONS[1] - STATIONS[0]) / (STATIONS[2] - STATIONS[0]);
        const mid: V3 = [a[0] + (b[0] - a[0]) * t, STATIONS[1], 0];
        const tp = stationPoint(1, EX_SAG);
        const dp = dimGeo.getAttribute('position') as THREE.BufferAttribute;
        dp.setXYZ(0, ...mid);
        dp.setXYZ(1, ...tp);
        dp.needsUpdate = true;
        aSag.pos = [(mid[0] + tp[0]) / 2, STATIONS[1], 0];
        aSag.el.textContent = `s = ${f0(sagM() * 1000)} mm`;
        aChord.pos = [(a[0] + b[0]) / 2, (STATIONS[0] + STATIONS[2]) / 2 + 1.2, 0];
        aChord.dx = -8;
      }
      // other particles
      const trick = s === 'muon-trick';
      const oq = trick ? (reduced ? 1 : smooth(0.2, 1.2, ts)) : 0;
      othLines.forEach((ln) => {
        ln.visible = over && trick;
        // the track grows out of the collision point
        ln.scale.setScalar(Math.max(1e-3, oq));
      });
      showers.visible = over && trick && oq > 0.98;

      // ---- chamber
      cham.visible = near && (s === 'drift-tube' || s === 'circles' || (s === 'fit' && !ph2));
      const ownC = chamC();
      cham.position.set(...ownC);
      const wsel = wires[sel.i];
      selG.visible = s === 'drift-tube';
      selG.position.set(wsel.x, wsel.y, 0);
      tubes.visible = s !== 'drift-tube';
      wireMesh.visible = s !== 'drift-tube';
      rimLines.visible = s !== 'drift-tube';
      let tNs = 0;
      const tf = tFirst();
      if (s === 'drift-tube') tNs = reduced ? 800 : clamp((ts - T_DRIFT0) * NS_PER_S, 0, 800);
      const cross = s === 'drift-tube' ? (reduced ? 1 : clamp(ts / T_DRIFT0)) : 1;
      // clusters
      clMesh.visible = cham.visible && s === 'drift-tube';
      driftLines.visible = clMesh.visible;
      if (clMesh.visible) {
        const m4 = new THREE.Matrix4();
        for (let i = 0; i < NCL; i++) {
          const arrived = cl[i].r - VD_M_NS * tNs <= 0.0004;
          const f = Math.max(0.0001, cl[i].r - VD_M_NS * tNs) / cl[i].r;
          const x = wsel.x + (cl[i].x - wsel.x) * f;
          const y = wsel.y + (cl[i].y - wsel.y) * f;
          const first = i === (NCL - 1) / 2;
          // clusters appear along the chord as the muon passes
          const appear = reduced ? 1 : clamp((cross - (i + 0.5) / NCL) * NCL * 2);
          const sz = arrived && !first ? 0 : (first ? 0.00062 : 0.00042) * appear;
          m4.makeTranslation(x, y, 0);
          m4.scale(V3C(sz, sz, sz));
          clMesh.setMatrixAt(i, m4);
        }
        clMesh.instanceMatrix.needsUpdate = true;
      }
      // chord / tangent line
      let lineOn = false;
      let la = 0;
      let lb = 0;
      if (s === 'drift-tube') {
        lineOn = true;
        const hf = half() + 0.006;
        la = sel.s0 - hf;
        lb = sel.s0 - hf + 2 * hf * (reduced ? 1 : clamp(ts / T_DRIFT0));
      } else if (s === 'fit' && !ph2) {
        lineOn = true;
        const y0 = -0.07;
        const y1 = 0.07;
        const g = reduced ? 1 : smooth(0.3, 1.5, ts);
        la = y0 / cosA;
        lb = (y0 + (y1 - y0) * g) / cosA;
      }
      lineMesh.visible = cham.visible && lineOn;
      if (lineOn) {
        setLine(la, lb);
        const rr = Math.max(0.00012, rad * 0.004);
        lineMesh.scale.set(rr, lineMesh.userData.len, rr);
      }
      // drift circles
      const tFirstDone = s === 'drift-tube' ? smooth(tf, tf + 70, tNs) : 0;
      const cg = s === 'circles' || s === 'fit' ? (reduced ? 1 : smooth(0.2, 1.3, ts)) : 0;
      circles.forEach((g, i) => {
        const d = g.userData.d as number;
        const isSel = i === sel.i;
        const lvl = s === 'drift-tube' ? (isSel ? tFirstDone : 0) : cg;
        g.visible = cham.visible && d > 0 && lvl > 0.01;
        if (g.visible) {
          const sc = d * lvl;
          g.children[0].scale.set(sc, sc, sc);
          g.children[1].scale.set(sc, sc, 1);
        }
      });
      radLine.visible = cham.visible && s === 'drift-tube' && tNs >= tf;
      dMark.visible = cham.visible && s === 'drift-tube' && tNs >= tf;
      dMark.scale.setScalar(0.0007);

      // ---- anchors
      const nrw = st.size.w < 520;
      const ov = over && (s === 'goal') && !nrw;
      aIp.alpha = ov ? 1 : 0;
      aEcal.alpha = ov ? 1 : 0;
      aHcal.alpha = ov ? 1 : 0;
      aCoil.alpha = ov ? 1 : 0;
      aMu.alpha = over && s === 'goal' && prog > 0.3 ? 1 : 0;
      aMu.pos = [trkAt(2.2, exCur), 2.2, 0];
      aSt.forEach((a, i) => {
        a.alpha = over && (s === 'goal' || ((ph2 || trick) && !nrw)) ? 1 : 0;
        a.pos = [trkAt(STATIONS[i], exCur), STATIONS[i], 0];
        a.dx = ph2 ? 16 : 60;
      });
      aOth.forEach((a) => (a.alpha = over && trick && oq > 0.98 && !nrw ? 1 : 0));
      aOnly.alpha = over && trick ? clamp((ts - 1.4) / 0.5) : 0;
      aOnly.pos = [trkAt(STATIONS[2], exCur), STATIONS[2] + 1.5, 0];
      const wp: V3 = [ownC[0] + wsel.x, ownC[1] + wsel.y, 0];
      aWire.alpha = cham.visible && s === 'drift-tube' ? 1 : 0;
      aWire.pos = [wp[0], wp[1], LT / 2 + 0.002];
      aGas.alpha = cham.visible && s === 'drift-tube' && !nrw ? 0.8 : 0;
      aGas.pos = [wp[0], wp[1] - R_TUBE - 0.002, LT / 2];
      aClus.alpha = cham.visible && s === 'drift-tube' && ts < T_DRIFT0 + 1.5 ? clamp(ts / 0.6) : 0;
      aClus.pos = [ownC[0] + cl[2].x, ownC[1] + cl[2].y, 0];
      aCirc.alpha = cham.visible && ((s === 'drift-tube' && tFirstDone > 0.8) || s === 'circles' || (s === 'fit' && !ph2)) ? 1 : 0;
      {
        const hh = s === 'drift-tube' ? sel : (hits.find((h) => h.l === 0) ?? sel);
        const w2 = wires[hh.i];
        aCirc.pos = [ownC[0] + w2.x, ownC[1] + w2.y - hh.d, 0];
        aCirc.dx = s === 'drift-tube' ? 10 : -8;
      }
      aTan.alpha = cham.visible && s === 'fit' && !ph2 ? clamp((ts - 1.2) / 0.5) : 0;
      aTan.pos = [ownC[0] + delta + sinA * 0.07 / cosA, ownC[1] + 0.07, 0];
      aSag.alpha = ph2 && !nrw ? clamp((ts - T_FIT2 - 1.0) / 0.6) : 0;
      aChord.alpha = ph2 && !nrw ? clamp((ts - T_FIT2 - 0.5) / 0.6) : 0;
      if (s !== 'drift-tube') aGas.alpha = 0;

      // ---- clock
      let clock = '';
      if (s === 'drift-tube') clock = tNs >= tf ? `${L('arrive')}: t = ${f0(tf)} ns` : `t = ${f0(tNs)} ns`;
      if (hTR.textContent !== clock) hTR.textContent = clock;
    }

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      phase2 = s === 'fit' && (immediate || ctx.reducedMotion);
      exCur = s === 'fit' && phase2 ? EX_SAG : EX_OVER;
      dirty = true;
      lastKey = '';
      st.orbit.goTo(poseFor(s), immediate);
      update();
      st.render();
      st.wake();
    };
    buildChamber();
    apply('goal', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        const nrw = w < 520;
        aSt.forEach((a) => (a.dy = nrw ? 0 : 0));
        lastKey = '';
        update();
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
