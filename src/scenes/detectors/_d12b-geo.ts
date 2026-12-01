/**
 * Belle II detector geometry for det.belle2 (private helper, not a scene). CONTRACT: docs/research/w12-belle2-geo-contract.md.
 * STUB by W12-belle2: every export of the contract exists, the lookups (eclCell, eclNeighbours, eclMatrix, topFrame) work,
 * the visuals are simple outlines. The geometry agent replaces the visuals and the GEO numbers (fact sheet
 * docs/research/w12-belle2.md), keeping signatures and lookup behaviour.
 * Placeholder numbers: Physics Book arXiv:1808.10567 Table 17 and §3; TDR arXiv:1011.0352 ch. 10-11; SVD arXiv:2201.09824.
 * Positions marked "shape" are rough.
 * Aligned to docs/research/w12-belle2.md section 4 (2026-12). Now sourced there: CDC 160/1130 mm cylinders, wire radii 168-1111.4 mm,
 *   56 layers / 9 superlayers (8+6x8), cells 160..384, z -0.83..1.59; SVD radii 39/80/105/135 and ladders 7/10/12/16; PXD L1 90 mm, L2 123 mm
 *   sensitive length; beam pipe 10 mm inner, 12 mm outer; TOP module 2.7 m = 2 x 1250 mm quartz + 100 mm mirror + 100 mm prism, 450 x 20 mm;
 *   ARICH 124 tiles per index = 248 (drawn as two layers of 4 rings 22/28/34/40, ring split is mine), 420 HAPDs in 7 rings (ring split mine),
 *   vessel radii 410/1140 mm; solenoid cryostat 1.70 inner / 2.00 outer; ECL as in the table.
 * KLM layer counts are disputed (TDR sec. 10.1: 15 barrel / 14 end-cap; Book Table 17 and TDR Table 1.3: 14 / 12): kept 15 / 14.
 * Sourced: layer counts and radii of PXD/SVD/CDC (Table 17, SVD paper), 56 CDC layers in 9 superlayers (8 + 8x6, cells 160 | 160..384
 *   step 32 = 14336), 16 TOP bars with prism at the backward end, ARICH aerogel in 4 rings (22+28+34+40 = 124 tiles) and 420 HAPDs in
 *   7 rings (42..78 step 6), ECL 8736 crystals, KLM octagon 15 + 14 + 14 layers, solenoid, 1.5 T.
 * Approximate: layer radii inside each CDC superlayer (even pitch), end plate / cone / flare shapes, SVD forward slant (shape), HAPD and
 *   aerogel ring radii, PMT block sizes, all z extents of VXD, KLM plate sizes, cryostat wall.
 * Thinned out: CDC draws every 2nd layer and every (8/quality)th cell (>= 4th); KLM barrel plates every 2nd layer below quality 0.5;
 *   HAPD / PMT detail only at quality >= 0.5; ECL crystals are all drawn (faint boxes, no edges).
 * Frame: metres, z = solenoid axis, +z forward (electron beam / boost direction), y up, origin at the IP.
 */
import type * as THREE_NS from 'three';
import type { Stage3D, V3 } from '../shared/orbit';

export type PartId = 'beampipe' | 'pxd' | 'svd' | 'cdc' | 'top' | 'arich' | 'ecl' | 'solenoid' | 'klm';
export const PARTS: readonly PartId[] = ['beampipe', 'pxd', 'svd', 'cdc', 'top', 'arich', 'ecl', 'solenoid', 'klm'];

const DEG = Math.PI / 180;
const cdcLayers = (() => {
  // superlayer 0: 8 layers of 160 cells; superlayers 1-8: 6 layers of 160 + 32 k cells (sum 14336). Axial / stereo: A U A V A U A V A.
  const out: { r: number; n: number; stereo: number; phi0: number }[] = [];
  const kinds = [0, 1, 0, -1, 0, 1, 0, -1, 0];
  for (let s = 0; s < 9; s++) {
    const nl = s === 0 ? 8 : 6;
    const n = s === 0 ? 160 : 160 + 32 * (s - 1);
    // superlayer 0: pitch ~10 mm from 168 mm; superlayers 1-8: pitch ~18.6 mm, start 257.4 mm + 108.7 mm per superlayer (approximate)
    for (let j = 0; j < nl; j++) {
      const r = s === 0 ? 0.168 + 0.0102 * j : 0.2574 + (s - 1) * 0.1087 + 0.0186 * j;
      out.push({ r, n, stereo: kinds[s] * 0.06, phi0: (j % 2) * (Math.PI / n) });
    }
  }
  return out;
})();

export const GEO = {
  beampipeR: 0.01,
  pxd: [
    { r: 0.014, n: 8, w: 0.015, z0: -0.04, z1: 0.05 },
    { r: 0.022, n: 12, w: 0.015, z0: -0.055, z1: 0.068 },
  ],
  svd: [
    { r: 0.039, n: 7, w: 0.038, z0: -0.1, z1: 0.16 },
    { r: 0.08, n: 10, w: 0.058, z0: -0.16, z1: 0.27 },
    { r: 0.105, n: 12, w: 0.058, z0: -0.22, z1: 0.36 },
    { r: 0.135, n: 16, w: 0.058, z0: -0.29, z1: 0.46 },
  ],
  cdc: { rIn: 0.16, rOut: 1.13, z0: -0.83, z1: 1.59, layers: cdcLayers },
  top: { n: 16, r: 1.19, w: 0.45, t: 0.02, z0: -0.72, z1: 1.88, zPrism: -0.82 },
  arich: { zAero: 1.67, tAero: 0.02, zDet: 1.9, rIn: 0.41, rOut: 1.14, hapd: 0.073 },
  ecl: {
    depth: 0.3,
    barrel: { rIn: 1.25, th0: 32.2 * DEG, th1: 128.7 * DEG, nTheta: 46, nPhi: 144 },
    fwd: { z: 1.96, th0: 12.4 * DEG, th1: 31.4 * DEG, rings: [48, 48, 64, 64, 64, 96, 96, 96, 96, 96, 96, 144, 144] },
    bwd: { z: -1.02, th0: 130.7 * DEG, th1: 155.1 * DEG, rings: [144, 144, 96, 96, 96, 96, 96, 64, 64, 64] },
  },
  solenoid: { r: 1.7, z0: -1.9, z1: 2.5 },
  klm: {
    barrel: { layers: Array.from({ length: 15 }, (_, i) => 2.02 + 0.091 * i), z0: -1.9, z1: 2.5 },
    fwd: { layers: Array.from({ length: 14 }, (_, i) => 2.75 + 0.091 * i), rIn: 0.35, rOut: 3.3 },
    bwd: { layers: Array.from({ length: 14 }, (_, i) => -2.15 - 0.091 * i), rIn: 0.35, rOut: 3.3 },
  },
  cut: { phi0: -0.15 * Math.PI, phi1: 0.6 * Math.PI },
};

export interface Belle2Geo {
  root: THREE_NS.Group;
  part: Record<PartId, THREE_NS.Group>;
  setAlpha(p: PartId, a: number): void;
  setAccent(p: PartId, k: number): void;
  eclCount: number;
  eclCell(theta: number, phi: number): number;
  eclNeighbours(i: number): number[];
  eclMatrix(i: number, out: THREE_NS.Matrix4): THREE_NS.Matrix4;
  topFrame(k: number): { c: V3; u: V3; v: V3; w: V3 };
  labelPos: Record<PartId, V3>;
  dispose(): void;
}

// ---------------- ECL index space (fwd rings, barrel rings, bwd rings; ring-major) ----------------
interface Ring {
  th0: number;
  th1: number;
  n: number;
  start: number;
  kind: 'fwd' | 'barrel' | 'bwd';
}
const RINGS: Ring[] = (() => {
  const out: Ring[] = [];
  let s = 0;
  const E = GEO.ecl;
  const nf = E.fwd.rings.length;
  E.fwd.rings.forEach((n, j) => {
    out.push({ th0: E.fwd.th0 + ((E.fwd.th1 - E.fwd.th0) * j) / nf, th1: E.fwd.th0 + ((E.fwd.th1 - E.fwd.th0) * (j + 1)) / nf, n, start: s, kind: 'fwd' });
    s += n;
  });
  const b = E.barrel;
  for (let j = 0; j < b.nTheta; j++) {
    out.push({ th0: b.th0 + ((b.th1 - b.th0) * j) / b.nTheta, th1: b.th0 + ((b.th1 - b.th0) * (j + 1)) / b.nTheta, n: b.nPhi, start: s, kind: 'barrel' });
    s += b.nPhi;
  }
  const nb = E.bwd.rings.length;
  E.bwd.rings.forEach((n, j) => {
    out.push({ th0: E.bwd.th0 + ((E.bwd.th1 - E.bwd.th0) * j) / nb, th1: E.bwd.th0 + ((E.bwd.th1 - E.bwd.th0) * (j + 1)) / nb, n, start: s, kind: 'bwd' });
    s += n;
  });
  return out;
})();
const ECL_N = RINGS.reduce((a, r) => a + r.n, 0);
const ringOf = (i: number) => {
  let lo = 0;
  let hi = RINGS.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (RINGS[m].start <= i) lo = m;
    else hi = m - 1;
  }
  return lo;
};
const TAU = Math.PI * 2;
const normPhi = (p: number) => ((p % TAU) + TAU) % TAU;

function eclCell(theta: number, phi: number): number {
  for (const r of RINGS) {
    if (theta >= r.th0 && theta < r.th1) return r.start + Math.min(r.n - 1, Math.floor((normPhi(phi) / TAU) * r.n));
  }
  return -1;
}
function eclNeighbours(i: number): number[] {
  const j = ringOf(i);
  const r = RINGS[j];
  const k = i - r.start;
  const out = [r.start + ((k + 1) % r.n), r.start + ((k - 1 + r.n) % r.n)];
  const phi = ((k + 0.5) / r.n) * TAU;
  for (const jj of [j - 1, j + 1]) {
    const q = RINGS[jj];
    if (!q || q.kind !== r.kind) continue;
    const kk = Math.floor((phi / TAU) * q.n);
    for (const d of [-1, 0, 1]) out.push(q.start + ((kk + d + q.n) % q.n));
  }
  return out;
}
/** Crystal centre, direction and sizes. */
function eclPose(i: number) {
  const j = ringOf(i);
  const r = RINGS[j];
  const k = i - r.start;
  const th = (r.th0 + r.th1) / 2;
  const dth = r.th1 - r.th0;
  const ph = ((k + 0.5) / r.n) * TAU;
  const n: V3 = [Math.sin(th) * Math.cos(ph), Math.sin(th) * Math.sin(ph), Math.cos(th)];
  let front: number; // distance from the IP to the front face along n
  let wTh: number;
  if (r.kind === 'barrel') {
    front = GEO.ecl.barrel.rIn / Math.sin(th);
    wTh = (GEO.ecl.barrel.rIn * dth) / Math.sin(th);
  } else {
    const z = r.kind === 'fwd' ? GEO.ecl.fwd.z : GEO.ecl.bwd.z;
    front = Math.abs(z / Math.cos(th));
    wTh = (Math.abs(z) * dth) / Math.abs(Math.cos(th));
  }
  const d = front + GEO.ecl.depth / 2;
  const wPh = front * Math.sin(th) * (TAU / r.n);
  return { th, ph, n, c: [n[0] * d, n[1] * d, n[2] * d] as V3, wTh, wPh };
}

const inCut = (phi: number) => {
  const p = normPhi(phi - GEO.cut.phi0);
  return p < GEO.cut.phi1 - GEO.cut.phi0;
};

export function buildBelle2Geo(T: typeof THREE_NS, o: { c: Stage3D['c']; dark: boolean; quality: number }): Belle2Geo {
  const { c, dark } = o;
  const root = new T.Group();
  const part = {} as Record<PartId, THREE_NS.Group>;
  const mats: Record<PartId, { m: THREE_NS.Material & { opacity: number; color: THREE_NS.Color }; base: number; col: THREE_NS.Color }[]> = {} as never;
  for (const p of PARTS) {
    part[p] = new T.Group();
    part[p].name = p;
    root.add(part[p]);
    mats[p] = [];
  }
  const lmat = (p: PartId, k: number, op: number) => {
    const col = c.mix(k);
    const m = new T.LineBasicMaterial({ color: col.clone(), transparent: true, opacity: op, depthWrite: false });
    mats[p].push({ m, base: op, col });
    return m;
  };
  const fmat = (p: PartId, k: number, op: number) => {
    const col = c.mix(k);
    const m = new T.MeshBasicMaterial({ color: col.clone(), transparent: true, opacity: op, depthWrite: false, side: T.DoubleSide });
    mats[p].push({ m, base: op, col });
    return m;
  };
  const seg = (pts: number[], m: THREE_NS.Material) => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    const l = new T.LineSegments(g, m);
    l.frustumCulled = false;
    return l;
  };
  /** Circle (polyline as segments) of radius r at z, skipping the cut if asked. */
  const circle = (out: number[], r: number, z: number, cut: boolean, n = 64) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const b = ((i + 1) / n) * TAU;
      if (cut && (inCut(a) || inCut(b))) continue;
      out.push(r * Math.cos(a), r * Math.sin(a), z, r * Math.cos(b), r * Math.sin(b), z);
    }
  };
  const tube = (p: PartId, r: number, z0: number, z1: number, cut: boolean, k: number, op: number, nLong = 8) => {
    const pts: number[] = [];
    circle(pts, r, z0, cut);
    circle(pts, r, z1, cut);
    for (let i = 0; i < nLong; i++) {
      const a = (i / nLong) * TAU;
      if (cut && inCut(a)) continue;
      pts.push(r * Math.cos(a), r * Math.sin(a), z0, r * Math.cos(a), r * Math.sin(a), z1);
    }
    part[p].add(seg(pts, lmat(p, k, op)));
  };

  // beam pipe
  tube('beampipe', GEO.beampipeR, -0.09, 0.1, false, 0.45, 0.6, 8); // central beryllium section
  tube('beampipe', 0.012, -0.09, 0.1, false, 0.45, 0.35, 8); // outer Be wall, 12 mm (TDR Table 3.7)
  for (const [z0, z1, r1] of [[0.1, 0.45, 0.026], [-0.09, -0.4, 0.024]] as const) {
    // flared cones (shape) leaving the vertex region
    const pts: number[] = [];
    const r0 = GEO.beampipeR;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      pts.push(r0 * Math.cos(a), r0 * Math.sin(a), z0, r1 * Math.cos(a), r1 * Math.sin(a), z1);
    }
    circle(pts, r1, z1, false, 24);
    part.beampipe.add(seg(pts, lmat('beampipe', 0.6, 0.4)));
  }

  // PXD / SVD ladders: flat planks, tilted (windmill)
  const ladders = (p: PartId, layers: typeof GEO.pxd) => {
    const fm = fmat(p, 0.6, dark ? 0.18 : 0.14);
    const lm = lmat(p, 0.7, 0.55);
    const pts: number[] = [];
    for (const L of layers) {
      const geo = new T.PlaneGeometry(L.w, L.z1 - L.z0);
      const mesh = new T.InstancedMesh(geo, fm, L.n);
      const m4 = new T.Matrix4();
      for (let i = 0; i < L.n; i++) {
        const a = (i / L.n) * TAU;
        const tilt = 0.25;
        const cx = L.r * Math.cos(a);
        const cy = L.r * Math.sin(a);
        const ux = -Math.sin(a + tilt);
        const uy = Math.cos(a + tilt);
        m4.makeBasis(new T.Vector3(ux, uy, 0), new T.Vector3(0, 0, 1), new T.Vector3(uy, -ux, 0));
        m4.setPosition(cx, cy, (L.z0 + L.z1) / 2);
        mesh.setMatrixAt(i, m4);
        const h = L.w / 2;
        for (const z of [L.z0, L.z1]) pts.push(cx - ux * h, cy - uy * h, z, cx + ux * h, cy + uy * h, z);
        pts.push(cx - ux * h, cy - uy * h, L.z0, cx - ux * h, cy - uy * h, L.z1, cx + ux * h, cy + uy * h, L.z0, cx + ux * h, cy + uy * h, L.z1);
      }
      mesh.frustumCulled = false;
      part[p].add(mesh);
    }
    part[p].add(seg(pts, lm));
  };
  ladders('pxd', GEO.pxd);
  ladders('svd', GEO.svd);
  {
    // forward slanted sensors of SVD layers 4-6 (shape): trapezoids leaning in toward the beam pipe
    const pts: number[] = [];
    GEO.svd.slice(1).forEach((L) => {
      const zs = L.z1 * 0.6;
      for (let i = 0; i < L.n; i++) {
        const a = (i / L.n) * TAU;
        const ux = -Math.sin(a + 0.25);
        const uy = Math.cos(a + 0.25);
        const h = L.w / 2;
        const hs = h * 0.8;
        const cx = L.r * Math.cos(a);
        const cy = L.r * Math.sin(a);
        const sx = L.r * 0.62 * Math.cos(a);
        const sy = L.r * 0.62 * Math.sin(a);
        for (const s of [-1, 1]) pts.push(cx + ux * h * s, cy + uy * h * s, zs, sx + ux * hs * s, sy + uy * hs * s, L.z1);
        pts.push(sx - ux * hs, sy - uy * hs, L.z1, sx + ux * hs, sy + uy * hs, L.z1);
      }
    });
    part.svd.add(seg(pts, lmat('svd', 0.7, 0.45)));
  }

  // CDC: inner and outer walls, end plates, a sample of wires
  {
    const C = GEO.cdc;
    tube('cdc', C.rIn, C.z0, C.z1, false, 0.55, 0.4, 12);
    tube('cdc', C.rOut, C.z0, C.z1, true, 0.55, 0.4, 16);
    // superlayer boundaries on both end plates
    const sb: number[] = [];
    let li0 = 0;
    for (let s = 0; s < 9; s++) {
      const nl = s === 0 ? 8 : 6;
      for (const z of [C.z0, C.z1]) {
        circle(sb, C.layers[li0].r - 0.006, z, false, 48);
        circle(sb, C.layers[li0 + nl - 1].r + 0.006, z, false, 48);
      }
      li0 += nl;
    }
    part.cdc.add(seg(sb, lmat('cdc', 0.55, 0.2)));
    const pts: number[] = [];
    const every = Math.max(4, Math.round(8 / o.quality));
    C.layers.forEach((L, li) => {
      if (li % 2) return;
      for (let i = 0; i < L.n; i += every) {
        const a = L.phi0 + (i / L.n) * TAU;
        const tw = L.stereo * ((C.z1 - C.z0) / 2) / L.r; // azimuthal twist end to end (shape)
        const a0 = a - tw;
        const a1 = a + tw;
        if (inCut(a)) continue;
        pts.push(L.r * Math.cos(a0), L.r * Math.sin(a0), C.z0, L.r * Math.cos(a1), L.r * Math.sin(a1), C.z1);
      }
    });
    part.cdc.add(seg(pts, lmat('cdc', 0.6, dark ? 0.12 : 0.14)));
  }

  // TOP: 16 bars + prisms
  const topFrame = (k: number) => {
    const a = (k / GEO.top.n) * TAU;
    const rc = GEO.top.r + GEO.top.t / 2;
    return {
      c: [rc * Math.cos(a), rc * Math.sin(a), (GEO.top.z0 + GEO.top.z1) / 2] as V3,
      u: [-Math.sin(a), Math.cos(a), 0] as V3,
      v: [Math.cos(a), Math.sin(a), 0] as V3,
      w: [0, 0, 1] as V3,
    };
  };
  {
    const t = GEO.top;
    const fm = fmat('top', 0.55, dark ? 0.12 : 0.1);
    const lm = lmat('top', 0.7, 0.5);
    const box = new T.BoxGeometry(t.w, t.t, t.z1 - t.z0);
    const prism = new T.BoxGeometry(t.w, t.t * 3, t.z0 - t.zPrism);
    const keep = Array.from({ length: t.n }, (_, k) => k).filter((k) => !inCut((k / t.n) * TAU));
    const bars = new T.InstancedMesh(box, fm, keep.length);
    const prs = new T.InstancedMesh(prism, fm, keep.length);
    const m4 = new T.Matrix4();
    const pts: number[] = [];
    keep.forEach((k, i) => {
      const f = topFrame(k);
      m4.makeBasis(new T.Vector3(...f.u), new T.Vector3(...f.v), new T.Vector3(...f.w));
      m4.setPosition(...f.c);
      bars.setMatrixAt(i, m4);
      m4.setPosition(f.c[0] + f.v[0] * t.t, f.c[1] + f.v[1] * t.t, (t.z0 + t.zPrism) / 2);
      prs.setMatrixAt(i, m4);
      for (const s of [-1, 1]) {
        const x = f.c[0] + (f.u[0] * s * t.w) / 2;
        const y = f.c[1] + (f.u[1] * s * t.w) / 2;
        pts.push(x, y, t.zPrism, x, y, t.z1);
      }
    });
    bars.frustumCulled = prs.frustumCulled = false;
    part.top.add(bars, prs);
    // bar end rectangles (quartz ends and prism end)
    for (const k of keep) {
      const f = topFrame(k);
      for (const z of [t.z0, t.z1, t.zPrism]) {
        const q = (su: number, sv: number) => [f.c[0] + (f.u[0] * su * t.w) / 2 + (f.v[0] * sv * t.t) / 2, f.c[1] + (f.u[1] * su * t.w) / 2 + (f.v[1] * sv * t.t) / 2, z];
        const a = q(-1, -1);
        const b = q(1, -1);
        const e = q(1, 1);
        const d = q(-1, 1);
        pts.push(...a, ...b, ...b, ...e, ...e, ...d, ...d, ...a);
      }
    }
    for (const k of keep) {
      // mirror boundary: quartz 2.5 m ends 0.1 m before z1
      const f = topFrame(k);
      for (const s of [-1, 1]) pts.push(f.c[0] + (f.u[0] * s * t.w) / 2, f.c[1] + (f.u[1] * s * t.w) / 2, t.z1 - 0.1, f.c[0] + (f.u[0] * s * t.w) / 2, f.c[1] + (f.u[1] * s * t.w) / 2, t.z1 - 0.1);
    }
    part.top.add(seg(pts, lm));
    if (o.quality >= 0.5) {
      // readout: two MCP-PMT blocks behind the prism per bar (shape)
      const pm = new T.InstancedMesh(new T.BoxGeometry(t.w * 0.46, t.t * 3, 0.05), fmat('top', 0.7, dark ? 0.2 : 0.16), keep.length * 2);
      keep.forEach((k, i) => {
        const f = topFrame(k);
        for (const s of [-1, 1]) {
          m4.makeBasis(new T.Vector3(...f.u), new T.Vector3(...f.v), new T.Vector3(...f.w));
          m4.setPosition(f.c[0] + f.v[0] * t.t + f.u[0] * s * t.w * 0.24, f.c[1] + f.v[1] * t.t + f.u[1] * s * t.w * 0.24, t.zPrism - 0.03);
          pm.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), m4);
        }
      });
      pm.frustumCulled = false;
      part.top.add(pm);
    }
  }

  // ARICH: aerogel disc and photon-detector plane
  {
    const A = GEO.arich;
    const pts: number[] = [];
    for (const z of [A.zAero, A.zAero + 2 * A.tAero, A.zDet]) {
      circle(pts, A.rIn, z, true, 48);
      circle(pts, A.rOut, z, true, 64);
    }
    part.arich.add(seg(pts, lmat('arich', 0.7, 0.5)));
    const ring = new T.RingGeometry(A.rIn, A.rOut, 64, 1, GEO.cut.phi1, TAU - (GEO.cut.phi1 - GEO.cut.phi0));
    const aero = new T.Mesh(ring, fmat('arich', 0.6, dark ? 0.12 : 0.1));
    aero.position.z = A.zAero + A.tAero;
    const det = new T.Mesh(ring, fmat('arich', 0.6, dark ? 0.08 : 0.07));
    det.position.z = A.zDet;
    part.arich.add(aero, det);
    // aerogel tiles: 2 layers x 4 rings of 22, 28, 34, 40 = 248 tiles (radial ticks); HAPDs: 7 rings of 42..78
    const tp: number[] = [];
    const dR = (A.rOut - A.rIn) / 4;
    [0, 1].forEach((layer) => {
      const tz = A.zAero + A.tAero * (layer + 0.5);
      [22, 28, 34, 40].forEach((n, j) => {
        const ra = A.rIn + dR * j;
        if (!layer) circle(tp, ra, tz, true, 64);
        for (let i = 0; i < n; i++) {
          const a = ((i + 0.5 * layer) / n) * TAU; // second layer shifted by half a tile
          if (inCut(a)) continue;
          tp.push(ra * Math.cos(a), ra * Math.sin(a), tz, (ra + dR) * Math.cos(a), (ra + dR) * Math.sin(a), tz);
        }
      });
    });
    part.arich.add(seg(tp, lmat('arich', 0.65, 0.3)));
    if (o.quality >= 0.5) {
      const list: number[] = [];
      [42, 48, 54, 60, 66, 72, 78].forEach((n, j) => {
        const r = A.rIn + 0.02 + ((A.rOut - A.rIn - 0.04) * (j + 0.5)) / 7;
        for (let i = 0; i < n; i++) {
          const a = ((i + 0.5) / n) * TAU;
          if (!inCut(a)) list.push(r, a);
        }
      });
      const hp = new T.InstancedMesh(new T.BoxGeometry(A.hapd, A.hapd, 0.02), fmat('arich', 0.7, dark ? 0.2 : 0.16), list.length / 2);
      const hm = new T.Matrix4();
      for (let i = 0; i < list.length; i += 2) {
        hm.makeRotationZ(list[i + 1] + Math.PI / 2);
        hm.setPosition(list[i] * Math.cos(list[i + 1]), list[i] * Math.sin(list[i + 1]), A.zDet + 0.01);
        hp.setMatrixAt(i / 2, hm);
      }
      hp.frustumCulled = false;
      part.arich.add(hp);
    }
  }

  // ECL: all crystals as one InstancedMesh (outside the cut)
  {
    const keep: number[] = [];
    for (let i = 0; i < ECL_N; i++) if (!inCut(eclPose(i).ph)) keep.push(i);
    const mesh = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), fmat('ecl', 0.6, dark ? 0.05 : 0.045), keep.length);
    const m4 = new T.Matrix4();
    keep.forEach((i, k) => mesh.setMatrixAt(k, eclMatrix(i, m4)));
    mesh.frustumCulled = false;
    part.ecl.add(mesh);
    const pts: number[] = [];
    const B = GEO.ecl.barrel;
    const zb0 = B.rIn / Math.tan(B.th1);
    const zb1 = B.rIn / Math.tan(B.th0);
    circle(pts, B.rIn, zb0, true);
    circle(pts, B.rIn, zb1, true);
    circle(pts, B.rIn + GEO.ecl.depth, zb0, true);
    circle(pts, B.rIn + GEO.ecl.depth, zb1, true);
    part.ecl.add(seg(pts, lmat('ecl', 0.6, 0.4)));
  }

  // solenoid
  tube('solenoid', GEO.solenoid.r, GEO.solenoid.z0, GEO.solenoid.z1, true, 0.5, 0.35, 12);
  tube('solenoid', GEO.solenoid.r + 0.3, GEO.solenoid.z0, GEO.solenoid.z1, true, 0.5, 0.25, 0); // cryostat outer wall 2.00 m (TDR 11.2)

  // KLM: octagonal barrel layers + end-cap layers (outlines)
  {
    const K = GEO.klm;
    const pts: number[] = [];
    const oct = (ap: number, z: number) => {
      const R = ap / Math.cos(Math.PI / 8);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + Math.PI / 8;
        const b = ((i + 1) / 8) * TAU + Math.PI / 8;
        const mid = (a + b) / 2;
        if (inCut(mid)) continue;
        pts.push(R * Math.cos(a), R * Math.sin(a), z, R * Math.cos(b), R * Math.sin(b), z);
      }
    };
    const step = o.quality < 0.5 ? 2 : 1;
    K.barrel.layers.forEach((ap, i) => {
      if (i % step) return;
      oct(ap, K.barrel.z0);
      oct(ap, K.barrel.z1);
    });
    const ap1 = K.barrel.layers[K.barrel.layers.length - 1];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + Math.PI / 8;
      if (inCut(a)) continue;
      for (const ap of [K.barrel.layers[0], ap1]) {
        const R = ap / Math.cos(Math.PI / 8);
        pts.push(R * Math.cos(a), R * Math.sin(a), K.barrel.z0, R * Math.cos(a), R * Math.sin(a), K.barrel.z1);
      }
    }
    for (const E of [K.fwd, K.bwd])
      E.layers.forEach((z, i) => {
        if (i % (2 * step)) return;
        oct(E.rOut * Math.cos(Math.PI / 8), z);
        circle(pts, E.rIn, z, true, 24);
      });
    part.klm.add(seg(pts, lmat('klm', 0.55, 0.32)));
    // plates: one thin box per octagon side and layer; annular discs in the end caps
    const sides: number[] = [];
    for (let i = 0; i < 8; i++) if (!inCut(((i + 0.5) / 8) * TAU + Math.PI / 8)) sides.push(i);
    const lay = K.barrel.layers.filter((_, i) => !(o.quality < 0.5 && i % 2));
    const plates = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), fmat('klm', 0.55, dark ? 0.045 : 0.04), sides.length * lay.length);
    const pm4 = new T.Matrix4();
    let pi = 0;
    for (const ap of lay)
      for (const i of sides) {
        const a = ((i + 0.5) / 8) * TAU + Math.PI / 8;
        pm4.makeRotationZ(a);
        pm4.scale(new T.Vector3(0.047, 2 * ap * Math.tan(Math.PI / 8), K.barrel.z1 - K.barrel.z0));
        pm4.setPosition(ap * Math.cos(a), ap * Math.sin(a), (K.barrel.z0 + K.barrel.z1) / 2);
        plates.setMatrixAt(pi++, pm4);
      }
    plates.frustumCulled = false;
    part.klm.add(plates);
    const ringG = new T.RingGeometry(K.fwd.rIn, K.fwd.rOut, 40, 1, GEO.cut.phi1, TAU - (GEO.cut.phi1 - GEO.cut.phi0));
    const zs = [...K.fwd.layers, ...K.bwd.layers].filter((_, i) => !(o.quality < 0.5 && i % 2));
    const caps = new T.InstancedMesh(ringG, fmat('klm', 0.55, dark ? 0.03 : 0.025), zs.length);
    zs.forEach((z, i) => caps.setMatrixAt(i, pm4.makeTranslation(0, 0, z)));
    caps.frustumCulled = false;
    part.klm.add(caps);
  }

  function eclMatrix(i: number, out: THREE_NS.Matrix4) {
    const p = eclPose(i);
    const eph = new T.Vector3(-Math.sin(p.ph), Math.cos(p.ph), 0).multiplyScalar(p.wPh * 0.94);
    const eth = new T.Vector3(Math.cos(p.th) * Math.cos(p.ph), Math.cos(p.th) * Math.sin(p.ph), -Math.sin(p.th)).multiplyScalar(p.wTh * 0.94);
    const en = new T.Vector3(...p.n).multiplyScalar(GEO.ecl.depth);
    out.makeBasis(eph, eth, en);
    out.setPosition(...p.c);
    return out;
  }

  const accent = c.accent;
  const alpha: Record<string, number> = {};
  const acc: Record<string, number> = {};
  const applyP = (p: PartId) => {
    const a = alpha[p] ?? 1;
    const k = acc[p] ?? 0;
    part[p].visible = a > 0.005;
    for (const e of mats[p]) {
      e.m.opacity = e.base * a * (1 + 0.6 * k);
      e.m.color.copy(e.col).lerp(accent, k);
    }
  };
  const labelPos: Record<PartId, V3> = {
    beampipe: [0, -GEO.beampipeR, -0.25],
    pxd: [0, -0.022, 0.1],
    svd: [0, -0.135, 0.42],
    cdc: [0, -1.13, -0.6],
    top: [0, -1.2, 1.7],
    arich: [0, -1.11, 1.9],
    ecl: [0, -1.55, -0.9],
    solenoid: [0, -1.7, 2.4],
    klm: [0, -3.4, -1.8],
  };
  return {
    root,
    part,
    setAlpha(p, a) {
      alpha[p] = a;
      applyP(p);
    },
    setAccent(p, k) {
      acc[p] = k;
      applyP(p);
    },
    eclCount: ECL_N,
    eclCell,
    eclNeighbours,
    eclMatrix,
    topFrame,
    labelPos,
    dispose() {
      /* everything is under root; the stage disposes geometries and materials */
    },
  };
}
