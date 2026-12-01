/**
 * LAMPS detector geometry for hi.lamps (W12-lamps). Contract: docs/research/w12-lamps-geo-contract.md.
 * Frame: metres, beam along +z, y up, target centre at the origin; solenoid field along +z.
 *
 * SOURCED (the Opus agent's reading of primary sources; cross-checked against docs/research/w12-lamps.md):
 *  - Solenoid 3,000 x 2,200 x 2,250 mm outer, bore 1,610 mm (diameter), 1 T max (B. Hong, HALO-40, Oct 2025).
 *  - TPC: active R 105-503.5 mm, outer barrel octagonal, inner barrel circular, drift 1.2 m, readout (quadruple GEM + pads)
 *    only at the upstream end, 8 sectors, 21,584 pads of ~3 x 10 mm (Y.J. Kim, Feb 2026). Target about 0.3 m inside the
 *    upstream end of the TPC (conceptual sketch; final position unclear) -> pad plane z0 = -0.3 m.
 *  - Barrel ToF bars 150 x 9 x 1 cm (46 per one source, 48 per another: 48 drawn, as in the contract); forward ToF 48 bars of 50 cm.
 *  - NDA: 160 neutron bars (BC408, 10 x 10 x 200 cm, PMT at both ends) = 8 layers x 20, plus 20 veto bars in front
 *    (+60 veto bars added 2022; only 20 drawn).

 * UPDATE (fact sheet docs/research/w12-lamps.md): NDA 15 m from the target, on the beam axis (angle 0), 2 x 2 m face, 80 cm deep (L18/L19 slides);
 * target 300 mm from the upstream and 900 mm from the downstream end of the 1.2 m TPC (K26a; acceptance 24-127 deg checked: 0.9 m x tan24 = 0.40 m);
 * start counter 210 x 210 mm, BDC 170 x 170 mm active (H25); the sheet gives no ToF radii.
 * APPROXIMATE / DRAWN, NOT SOURCED: the NDA veto gap (0.3 m) and veto thickness (5 cm, secondary snippet); the octagon 535 mm is drawn as circumradius
 *  535 mm; ToF barrel radius 0.72 m (the smallest that holds 48 bars 9 cm wide, inside the 0.805 m bore); forward ToF disc
 *  at z = 1.0 m, radii 0.08-0.58 m; magnet z centre (0.3 m, TPC centred in the bore); yoke end-plate thickness, coil
 *  position, feet; start counter and BDC z positions; GEM spacing; pad rows (39 rows of 10 mm, pads per row from the
 *  row circumference, so the total is close to the real 21,584 but not equal); veto bar shape.
 * LOD: quality >= 0.75 -> all pads (1 x 1); below that 2 x 2 merged, below 0.4 4 x 4; pads.index() returns the merged index.
 */
import type * as THREE_NS from 'three';

type T3 = typeof THREE_NS;
export type V3 = [number, number, number];

export const G = {
  magnet: { len: 3.0, w: 2.2, h: 2.25, boreR: 0.805, zc: 0.3 },
  tpc: { rIn: 0.105, rOut: 0.5035, rOct: 0.535, z0: -0.3, z1: 0.9, sectors: 8, padW: 0.003, padL: 0.01, pads: 21584, vDrift: 0.06 },
  tof: { r: 0.72, len: 1.5, zc: 0.3, nBarrel: 48, fz: 1.0, fRIn: 0.08, fROut: 0.58, nFwd: 48 },
  beamline: { zSC: -1.5, zBDC: [-2.2, -1.9] as [number, number], pipeR: 0.05, zStart: -3.5 },
  nda: { dist: 15, angle: 0, w: 2, h: 2, layers: 8, perLayer: 20, bar: 0.1, vetoGap: 0.3, nVeto: 20 },
  floorY: -1.4,
};

export interface IndexedBars {
  mesh: THREE_NS.InstancedMesh;
  count: number;
  index(p: V3): number;
  centre(i: number): V3;
  reset(c: THREE_NS.Color): void;
}

export interface LampsGeo {
  group: THREE_NS.Group;
  parts: {
    magnetFar: THREE_NS.Group;
    magnetNear: THREE_NS.Group;
    tpc: THREE_NS.Group;
    padPlane: THREE_NS.Group;
    tof: THREE_NS.Group;
    beamline: THREE_NS.Group;
    target: THREE_NS.Object3D;
    nda: THREE_NS.Group;
  };
  pads: IndexedBars;
  tofBars: IndexedBars;
  ndaBars: IndexedBars;
  veto: IndexedBars;
  dispose(): void;
}

type Cols = { bg: THREE_NS.Color; fg: THREE_NS.Color; accent: THREE_NS.Color; accent2: THREE_NS.Color; mix(k: number): THREE_NS.Color };

const TAU = Math.PI * 2;

function lines(T: T3, pts: number[], col: THREE_NS.Color, op: number) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
  const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: col, transparent: true, opacity: op }));
  l.frustumCulled = false;
  return l;
}

function inst(T: T3, geo: THREE_NS.BufferGeometry, n: number, rest: THREE_NS.Color, op = 0.95, side: THREE_NS.Side = 0): THREE_NS.InstancedMesh {
  const m = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: op, side }), Math.max(1, n));
  m.frustumCulled = false;
  for (let i = 0; i < m.count; i++) m.setColorAt(i, rest);
  return m;
}

function bars(mesh: THREE_NS.InstancedMesh, centres: V3[], index: (p: V3) => number): IndexedBars {
  return {
    mesh,
    count: centres.length,
    index,
    centre: (i) => centres[i],
    reset(c) {
      for (let i = 0; i < mesh.count; i++) mesh.setColorAt(i, c);
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}

export function buildLamps(T: T3, c: Cols, dark: boolean, quality: number): LampsGeo {
  const group = new T.Group();
  const rest = c.mix(dark ? 0.3 : 0.22);
  const edge = c.fg;
  const shellOp = dark ? 0.07 : 0.06;
  const mk = () => {
    const g = new T.Group();
    group.add(g);
    return g;
  };
  const magnetFar = mk();
  const magnetNear = mk();
  const tpc = mk();
  const padPlane = mk();
  const tof = mk();
  const beamline = mk();
  const nda = mk();
  const m4 = new T.Matrix4();
  const q = new T.Quaternion();
  const one = new T.Vector3(1, 1, 1);

  // ---------------------------------------------------------------- solenoid: two halves (x < 0 far, x > 0 near)
  {
    const M = G.magnet;
    const z0 = M.zc - M.len / 2;
    const z1 = M.zc + M.len / 2;
    for (const [grp, s] of [[magnetFar, -1], [magnetNear, 1]] as const) {
      const x0 = 0;
      const x1 = (s * M.w) / 2;
      const y0 = -M.h / 2;
      const y1 = M.h / 2;
      const P = (x: number, y: number, z: number) => [x, y, z];
      const cs = [P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0), P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)];
      const e = [0, 1, 1, 2, 2, 3, 4, 5, 5, 6, 6, 7, 1, 5, 2, 6];
      grp.add(lines(T, e.flatMap((i) => cs[i]), edge, 0.45));
      const box = new T.Mesh(new T.BoxGeometry(M.w / 2, M.h, M.len), new T.MeshBasicMaterial({ color: c.mix(0.5), transparent: true, opacity: shellOp * 1.4, depthWrite: false }));
      box.position.set(x1 / 2, 0, M.zc);
      grp.add(box);
      // half bore
      const bore = new T.Mesh(new T.CylinderGeometry(M.boreR, M.boreR, M.len, 48, 1, true, s > 0 ? 0 : Math.PI, Math.PI).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: c.mix(0.5), transparent: true, opacity: shellOp * 2, depthWrite: false, side: T.DoubleSide }));
      bore.position.z = M.zc;
      grp.add(bore);
      const arc: number[] = [];
      for (const z of [z0, z1])
        for (let i = 0; i < 24; i++) {
          const a0 = (s > 0 ? -Math.PI / 2 : Math.PI / 2) + (i / 24) * Math.PI;
          const a1 = a0 + Math.PI / 24;
          arc.push(M.boreR * Math.cos(a0), M.boreR * Math.sin(a0), z, M.boreR * Math.cos(a1), M.boreR * Math.sin(a1), z);
        }
      grp.add(lines(T, arc, edge, 0.4));
      // yoke end plates (inner outline, 0.12 m thick), coil rings on the bore (cryostat), and two feet to the floor
      const o: number[] = [];
      const ep = 0.12;
      for (const z of [z0 + ep, z1 - ep]) o.push(x0, y0, z, x1, y0, z, x1, y0, z, x1, y1, z, x1, y1, z, x0, y1, z);
      const nRing = Math.max(4, Math.round(12 * Math.max(0.5, quality)));
      for (let k = 0; k < nRing; k++) {
        const z = z0 + ep + 0.12 + ((M.len - 2 * ep - 0.24) * k) / (nRing - 1);
        for (let i = 0; i < 24; i++) {
          const a0 = (s > 0 ? -Math.PI / 2 : Math.PI / 2) + (i / 24) * Math.PI;
          const a1 = a0 + Math.PI / 24;
          const r = M.boreR + 0.06;
          o.push(r * Math.cos(a0), r * Math.sin(a0), z, r * Math.cos(a1), r * Math.sin(a1), z);
        }
      }
      for (const z of [z0 + 0.15, z1 - 0.15]) o.push(s * 0.15, y0, z, s * 0.15, G.floorY, z, s * (M.w / 2 - 0.15), y0, z, s * (M.w / 2 - 0.15), G.floorY, z);
      grp.add(lines(T, o, edge, 0.22));
    }
  }

  // ---------------------------------------------------------------- TPC field cage
  const P = G.tpc;
  const len = P.z1 - P.z0;
  const zc = (P.z0 + P.z1) / 2;
  {
    const outer = new T.Mesh(new T.CylinderGeometry(P.rOct, P.rOct, len, 8, 1, true, Math.PI / 8).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: c.mix(0.55), transparent: true, opacity: shellOp, depthWrite: false, side: T.DoubleSide }));
    outer.position.z = zc;
    tpc.add(outer);
    const inner = new T.Mesh(new T.CylinderGeometry(P.rIn - 0.005, P.rIn - 0.005, len, 32, 1, true).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: c.mix(0.55), transparent: true, opacity: shellOp, depthWrite: false, side: T.DoubleSide }));
    inner.position.z = zc;
    tpc.add(inner);
    const oct = (r: number, z: number, out: number[]) => {
      for (let i = 0; i < 8; i++) {
        const a0 = Math.PI / 8 + (i / 8) * TAU;
        const a1 = a0 + TAU / 8;
        out.push(r * Math.cos(a0), r * Math.sin(a0), z, r * Math.cos(a1), r * Math.sin(a1), z);
      }
    };
    const strips: number[] = [];
    // field-strip rings (real pitch 2.5 mm; every ~40th drawn): octagon outside, circle inside
    const nStrip = Math.round(30 * Math.max(0.4, quality));
    const rc = P.rIn - 0.005;
    for (let k = 0; k <= nStrip; k++) {
      const z = P.z0 + (len * k) / nStrip;
      oct(P.rOct, z, strips);
      for (let i = 0; i < 32; i++) {
        const a0 = (i / 32) * TAU;
        const a1 = ((i + 1) / 32) * TAU;
        strips.push(rc * Math.cos(a0), rc * Math.sin(a0), z, rc * Math.cos(a1), rc * Math.sin(a1), z);
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.PI / 8 + (i / 8) * TAU;
      strips.push(P.rOct * Math.cos(a), P.rOct * Math.sin(a), P.z0, P.rOct * Math.cos(a), P.rOct * Math.sin(a), P.z1);
    }
    tpc.add(lines(T, strips, edge, 0.3));
    const cath = new T.Mesh(new T.RingGeometry(P.rIn, P.rOct, 8, 1, Math.PI / 8), new T.MeshBasicMaterial({ color: c.mix(0.5), transparent: true, opacity: shellOp * 1.6, depthWrite: false, side: T.DoubleSide }));
    cath.position.z = P.z1;
    tpc.add(cath);
  }

  // ---------------------------------------------------------------- pad plane (instanced pads)
  const merge = quality >= 0.75 ? 1 : quality >= 0.4 ? 2 : 4;
  const pw = P.padW * merge;
  const pl = P.padL * merge;
  const nRow = Math.floor((P.rOut - P.rIn) / pl);
  const dPhi = TAU / P.sectors;
  const perRow: number[] = [];
  const rowStart: number[] = [];
  let nPad = 0;
  for (let r = 0; r < nRow; r++) {
    const rm = P.rIn + (r + 0.5) * pl;
    perRow.push(Math.floor((rm * dPhi * 0.97) / pw));
    rowStart.push(nPad);
    nPad += perRow[r] * P.sectors;
  }
  const padC: V3[] = new Array(nPad);
  const padMesh = inst(T, new T.PlaneGeometry(pw * 0.8, pl * 0.85), nPad, rest, 0.95, T.DoubleSide);
  for (let r = 0; r < nRow; r++) {
    const rm = P.rIn + (r + 0.5) * pl;
    const n = perRow[r];
    const span = (n * pw) / rm;
    for (let s = 0; s < P.sectors; s++)
      for (let k = 0; k < n; k++) {
        const a = s * dPhi + (dPhi - span) / 2 + ((k + 0.5) * pw) / rm;
        const i = rowStart[r] + s * n + k;
        const pc: V3 = [rm * Math.cos(a), rm * Math.sin(a), P.z0];
        padC[i] = pc;
        q.setFromAxisAngle(new T.Vector3(0, 0, 1), a - Math.PI / 2);
        m4.compose(new T.Vector3(...pc), q, one);
        padMesh.setMatrixAt(i, m4);
      }
  }
  padPlane.add(padMesh);
  // GEM stack hint: four thin foils just downstream of the pads (z0 side towards the drift volume), plus the octagonal frame
  for (let k = 0; k < 4; k++) {
    const gem = new T.Mesh(new T.RingGeometry(P.rIn, P.rOut, 64, 1), new T.MeshBasicMaterial({ color: c.mix(0.5), transparent: true, opacity: shellOp * (k === 3 ? 2.2 : 1.6), depthWrite: false, side: T.DoubleSide }));
    gem.position.z = P.z0 + 0.004 * (k + 1);
    padPlane.add(gem);
  }
  {
    const fr: number[] = [];
    for (let i = 0; i < 8; i++) {
      const a0 = Math.PI / 8 + (i / 8) * TAU;
      const a1 = a0 + TAU / 8;
      fr.push(P.rOct * Math.cos(a0), P.rOct * Math.sin(a0), P.z0 - 0.01, P.rOct * Math.cos(a1), P.rOct * Math.sin(a1), P.z0 - 0.01);
    }
    padPlane.add(lines(T, fr, edge, 0.4));
  }
  {
    const o: number[] = [];
    for (let s = 0; s < P.sectors; s++) {
      const a = s * dPhi;
      o.push(P.rIn * Math.cos(a), P.rIn * Math.sin(a), P.z0, P.rOut * Math.cos(a), P.rOut * Math.sin(a), P.z0);
    }
    for (const r of [P.rIn, P.rOut])
      for (let i = 0; i < 64; i++) {
        const a0 = (i / 64) * TAU;
        const a1 = ((i + 1) / 64) * TAU;
        o.push(r * Math.cos(a0), r * Math.sin(a0), P.z0, r * Math.cos(a1), r * Math.sin(a1), P.z0);
      }
    padPlane.add(lines(T, o, edge, 0.4));
  }
  const padIndex = (p: V3) => {
    const r = Math.hypot(p[0], p[1]);
    const row = Math.floor((r - P.rIn) / pl);
    if (row < 0 || row >= nRow) return -1;
    let a = Math.atan2(p[1], p[0]);
    if (a < 0) a += TAU;
    const s = Math.min(P.sectors - 1, Math.floor(a / dPhi));
    const rm = P.rIn + (row + 0.5) * pl;
    const n = perRow[row];
    const span = (n * pw) / rm;
    const k = Math.floor(((a - s * dPhi - (dPhi - span) / 2) * rm) / pw);
    if (k < 0 || k >= n) return -1;
    return rowStart[row] + s * n + k;
  };

  // ---------------------------------------------------------------- ToF barrel + forward disc
  const F = G.tof;
  const tofC: V3[] = [];
  const nTof = F.nBarrel + F.nFwd;
  const tofMesh = inst(T, new T.BoxGeometry(1, 1, 1), nTof, rest, 0.6);
  for (let i = 0; i < F.nBarrel; i++) {
    const a = ((i + 0.5) / F.nBarrel) * TAU;
    const pc: V3 = [F.r * Math.cos(a), F.r * Math.sin(a), F.zc];
    tofC.push(pc);
    q.setFromAxisAngle(new T.Vector3(0, 0, 1), a);
    m4.compose(new T.Vector3(...pc), q, new T.Vector3(0.01, 0.09, F.len)); // 150 x 9 x 1 cm
    tofMesh.setMatrixAt(i, m4);
  }
  for (let i = 0; i < F.nFwd; i++) {
    const a = ((i + 0.5) / F.nFwd) * TAU;
    const rm = (F.fRIn + F.fROut) / 2;
    const pc: V3 = [rm * Math.cos(a), rm * Math.sin(a), F.fz];
    tofC.push(pc);
    q.setFromAxisAngle(new T.Vector3(0, 0, 1), a);
    m4.compose(new T.Vector3(...pc), q, new T.Vector3(F.fROut - F.fRIn, ((TAU * rm) / F.nFwd) * 0.9, 0.005));
    tofMesh.setMatrixAt(F.nBarrel + i, m4);
  }
  tof.add(tofMesh);
  const tofIndex = (p: V3) => {
    let a = Math.atan2(p[1], p[0]);
    if (a < 0) a += TAU;
    const r = Math.hypot(p[0], p[1]);
    if (Math.abs(r - F.r) < 0.03 && Math.abs(p[2] - F.zc) < F.len / 2) return Math.floor((a / TAU) * F.nBarrel) % F.nBarrel;
    if (Math.abs(p[2] - F.fz) < 0.03 && r > F.fRIn && r < F.fROut) return F.nBarrel + (Math.floor((a / TAU) * F.nFwd) % F.nFwd);
    return -1;
  };

  // ---------------------------------------------------------------- beam line + target
  const B = G.beamline;
  {
    const pipeLen = G.magnet.zc + G.magnet.len / 2 + 0.2 - B.zStart; // through the TPC inner barrel and the magnet
    const pipe = new T.Mesh(new T.CylinderGeometry(B.pipeR, B.pipeR, pipeLen, 24, 1, true).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ color: c.mix(0.5), transparent: true, opacity: shellOp * 2, depthWrite: false, side: T.DoubleSide }));
    pipe.position.z = B.zStart + pipeLen / 2;
    beamline.add(pipe);
    const sq = (z: number, hw: number, out: number[]) => out.push(-hw, -hw, z, hw, -hw, z, hw, -hw, z, hw, hw, z, hw, hw, z, -hw, hw, z, -hw, hw, z, -hw, -hw, z);
    const o: number[] = [];
    sq(B.zSC, 0.105, o);
    for (const z of B.zBDC) {
      sq(z - 0.05, 0.085, o);
      sq(z + 0.05, 0.085, o);
    }
    beamline.add(lines(T, o, edge, 0.6));
  }
  const target = new T.Mesh(new T.CircleGeometry(0.02, 24), new T.MeshBasicMaterial({ color: c.mix(0.7), transparent: true, opacity: 0.9, side: T.DoubleSide }));
  beamline.add(target);
  {
    // target holder: a ring around the foil with two arms
    const o: number[] = [];
    const r = 0.035;
    for (let i = 0; i < 24; i++) {
      const a0 = (i / 24) * TAU;
      const a1 = ((i + 1) / 24) * TAU;
      o.push(r * Math.cos(a0), r * Math.sin(a0), 0, r * Math.cos(a1), r * Math.sin(a1), 0);
    }
    o.push(0, r, 0, 0, 0.09, 0, 0, -r, 0, 0, -0.09, 0);
    beamline.add(lines(T, o, edge, 0.5));
  }

  // ---------------------------------------------------------------- neutron detector array + veto wall
  const N = G.nda;
  const u: V3 = [Math.sin(N.angle), 0, Math.cos(N.angle)];
  const e: V3 = [Math.cos(N.angle), 0, -Math.sin(N.angle)];
  const at = (lx: number, ly: number, d: number): V3 => [e[0] * lx + u[0] * (N.dist + d), ly, e[2] * lx + u[2] * (N.dist + d)];
  const rotY = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), N.angle);
  const nN = N.layers * N.perLayer;
  const ndaC: V3[] = [];
  const ndaMesh = inst(T, new T.BoxGeometry(1, 1, 1), nN, rest, 0.75);
  for (let L = 0; L < N.layers; L++)
    for (let k = 0; k < N.perLayer; k++) {
      const pc = at(0, -N.h / 2 + (k + 0.5) * N.bar, (L + 0.5) * N.bar);
      ndaC.push(pc);
      m4.compose(new T.Vector3(...pc), rotY, new T.Vector3(N.w, N.bar * 0.9, N.bar * 0.9));
      ndaMesh.setMatrixAt(L * N.perLayer + k, m4);
    }
  nda.add(ndaMesh);
  // PMT hints at both bar ends (visual only, not indexed)
  const pmtMesh = inst(T, new T.BoxGeometry(1, 1, 1), nN * 2, c.mix(dark ? 0.45 : 0.4), 0.55);
  for (let i = 0; i < nN; i++)
    for (const sgn of [-1, 1]) {
      const b = ndaC[i];
      const pc: V3 = [b[0] + e[0] * sgn * (N.w / 2 + 0.04), b[1], b[2] + e[2] * sgn * (N.w / 2 + 0.04)];
      m4.compose(new T.Vector3(...pc), rotY, new T.Vector3(0.08, N.bar * 0.6, N.bar * 0.6));
      pmtMesh.setMatrixAt(i * 2 + (sgn > 0 ? 1 : 0), m4);
    }
  pmtMesh.instanceMatrix.needsUpdate = true;
  if (pmtMesh.instanceColor) pmtMesh.instanceColor.needsUpdate = true;
  nda.add(pmtMesh);
  const vetoC: V3[] = [];
  const vw = N.w / N.nVeto;
  const vetoMesh = inst(T, new T.BoxGeometry(1, 1, 1), N.nVeto, rest, 0.5);
  for (let k = 0; k < N.nVeto; k++) {
    const pc = at(-N.w / 2 + (k + 0.5) * vw, 0, -N.vetoGap);
    vetoC.push(pc);
    m4.compose(new T.Vector3(...pc), rotY, new T.Vector3(vw * 0.92, N.h, 0.05));
    vetoMesh.setMatrixAt(k, m4);
  }
  nda.add(vetoMesh);
  {
    const o: number[] = [];
    const D = N.layers * N.bar;
    const cs = [at(-N.w / 2, -N.h / 2, 0), at(N.w / 2, -N.h / 2, 0), at(N.w / 2, N.h / 2, 0), at(-N.w / 2, N.h / 2, 0), at(-N.w / 2, -N.h / 2, D), at(N.w / 2, -N.h / 2, D), at(N.w / 2, N.h / 2, D), at(-N.w / 2, N.h / 2, D)];
    [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7].forEach((i) => o.push(...cs[i]));
    nda.add(lines(T, o, edge, 0.4));
  }
  const local = (p: V3) => ({ lx: p[0] * e[0] + p[2] * e[2], d: p[0] * u[0] + p[2] * u[2] - N.dist, ly: p[1] + N.h / 2 });
  const ndaIndex = (p: V3) => {
    const { lx, d, ly } = local(p);
    if (d < 0 || d >= N.layers * N.bar || Math.abs(lx) > N.w / 2 || ly < 0 || ly >= N.h) return -1;
    return Math.floor(d / N.bar) * N.perLayer + Math.floor(ly / N.bar);
  };
  const vetoIndex = (p: V3) => {
    const { lx, d, ly } = local(p);
    if (Math.abs(d + N.vetoGap) > 0.02 || Math.abs(lx) > N.w / 2 || ly < 0 || ly >= N.h) return -1;
    return Math.min(N.nVeto - 1, Math.floor((lx + N.w / 2) / vw));
  };

  for (const m of [padMesh, tofMesh, ndaMesh, vetoMesh]) {
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }

  return {
    group,
    parts: { magnetFar, magnetNear, tpc, padPlane, tof, beamline, target, nda },
    pads: bars(padMesh, padC, padIndex),
    tofBars: bars(tofMesh, tofC, tofIndex),
    ndaBars: bars(ndaMesh, ndaC, ndaIndex),
    veto: bars(vetoMesh, vetoC, vetoIndex),
    dispose() {
      group.traverse((o) => {
        const m = o as THREE_NS.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE_NS.Material | THREE_NS.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
    },
  };
}
