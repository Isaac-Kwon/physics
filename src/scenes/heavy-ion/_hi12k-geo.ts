/**
 * KoBRA beam line geometry for hi.kobra (wave 12). Contract: docs/research/w12-kobra-geo-contract.md.
 * Facts: docs/research/w12-kobra.md (K. Tshoo et al., NIM B 541 (2023) 56-60 = [T23]; D. G. Kim et al., JPCS 2586 (2023) 012146 = [K23]).
 *
 * Frame: metres; F0 (production target) at the origin; the primary beam arrives along +z; y up; the two 45 deg dipoles bend
 * toward +x, so after D2 the reference orbit runs along +x. `s` = path length along the reference orbit (s < 0 upstream
 * of F0). Optics coordinates: x along n(s) = t x y (horizontal, pointing to the OUTSIDE of the bends: a particle with more
 * magnetic rigidity than the setting ends up at x > 0), y vertical.  NOTE: with both bends toward +x the outside is
 * toward world -x at F0, so the primary beam dump (unbent beam) sits on the +n side, not -n.
 *
 * SOURCED (hard values): bend 45 deg, rho 2 m, ~50 t, 1.5 T [T23 Table 3]; quad bores LQ 205 mm, SQ 105 mm and hexapole
 * bore 205 mm, 7 large + 8 small quads, 2 hexapoles [T23, K23]; effective lengths SQ 668.5, LQ 640.5, H 527.5 mm [T23
 * Table 3, mapping to be verified]; Wien filter effective length 2.5 m, yoke 2.38 m, electrode gap 150 mm, B 0.2 T
 * [T23]; large PPAC 40x20 cm2 at F1, small PPACs 10x10 cm2, plastic 10x10 cm2 x 50 um with 2-inch PMTs on both sides,
 * Si 16 strips 5x5 cm2 [T23 sec.5]; element order F0-Q1-D1-Q2-H1/Q3/Q4-F1-Q5/Q6/H2-D2-Q7..Q9-F2-Q10..Q12-WF-Q13..Q15-F3.
 *
 * APPROXIMATE (scaled off the published drawings, +-10..15 %): F1 ~ 10 m, F2 ~ 23 m, F3 ~ 37 m and every s position
 * of the elements in between; the large/small assignment (assumed: Q1..Q7 large, Q8..Q15 small, which matches the 7 + 8
 * count); the exact order of the hexapoles and quads around F1.
 * INVENTED / THINNED OUT (figure only, never printed): yoke and coil sizes of the dipoles, quads, Wien magnet and
 * swinger (swinger dimensions are not sourced), the curvature of the curved pole edges, chamber sizes, the detector
 * holders, PMT sizes, the position and size of the dump chamber, shielding outline, and the floor/wall heights.
 * The "stage 2" part is only a schematic dashed continuation: the 2015 stage 2 (F4, F5, second Wien filter) was not
 * built and is not drawn as such.
 */
import type * as THREE_NS from 'three';

type T3 = typeof THREE_NS;
export type P3 = [number, number, number];

export interface Frame {
  /** Point on the reference orbit. */
  p: P3;
  /** Unit tangent (beam direction). */
  t: P3;
  /** Unit horizontal normal, t x y (outside of the bends). */
  n: P3;
}

export type ElemKind = 'swinger' | 'target' | 'dump' | 'dipole' | 'quad' | 'hexapole' | 'wien' | 'focus';

export interface Elem {
  id: string;
  kind: ElemKind;
  /** Start and end along the reference orbit, m (s0 = s1 for a focus / target). */
  s0: number;
  s1: number;
  /** Half aperture in x and y, m (what a particle must stay inside). */
  ax: number;
  ay: number;
}

/** Bending magnets D1, D2: radius and angle of the reference orbit (sourced: 45 deg, rho 2 m). */
export const BEND = { rho: 2.0, angle: Math.PI / 4 };
const ARC = BEND.rho * BEND.angle;

/** Key positions along the reference orbit, m. F1 / F2 / F3 scaled from the drawing (+-10-15 %), figure only, never printed. */
export const S = {
  SW1: -3.2,
  SW2: -1.7,
  F0: 0,
  D1: [4.0, 4.0 + ARC] as const,
  F1: 10.0,
  D2: [15.0, 15.0 + ARC] as const,
  F2: 23.0,
  WF: [28.3, 30.8] as const,
  F3: 37.0,
  /** End of the built stage 1 (F0-F3). */
  END1: 38.0,
  /** End of the schematic dashed continuation. */
  END2: 44.0,
};

/** Horizontal momentum dispersion at F1 (sourced: 4.10 m design, 4.08 +- 0.03 m measured). */
export const D_F1 = 4.1;

const LQ_L = 0.64; // [T23] 640.5 mm (mapping to verify)
const SQ_L = 0.67; // [T23] 668.5 mm
const H_L = 0.53; // [T23] 527.5 mm
const LQ_R = 0.205;
const SQ_R = 0.105;
const q = (id: string, s0: number, large: boolean): Elem => ({
  id,
  kind: 'quad',
  s0,
  s1: s0 + (large ? LQ_L : SQ_L),
  ax: large ? LQ_R : SQ_R,
  ay: large ? LQ_R : SQ_R,
});
const hx = (id: string, s0: number): Elem => ({ id, kind: 'hexapole', s0, s1: s0 + H_L, ax: 0.205, ay: 0.205 });

/** Element list along the beam (stage 1 only). Quads: 7 large-bore (F0 -> just after D2), 8 small-bore (-> F3). */
export const LATTICE: Elem[] = [
  { id: 'SW1', kind: 'swinger', s0: S.SW1 - 0.28, s1: S.SW1 + 0.28, ax: 0.06, ay: 0.03 },
  { id: 'SW2', kind: 'swinger', s0: S.SW2 - 0.28, s1: S.SW2 + 0.28, ax: 0.06, ay: 0.03 },
  { id: 'F0', kind: 'target', s0: 0, s1: 0, ax: 0.2, ay: 0.2 },
  q('LQ1', 1.6, true),
  { id: 'D1', kind: 'dipole', s0: S.D1[0], s1: S.D1[1], ax: 0.2, ay: 0.12 },
  { id: 'DUMP', kind: 'dump', s0: S.D1[1] + 0.2, s1: S.D1[1] + 0.6, ax: 0.2, ay: 0.12 },
  q('LQ2', 6.4, true),
  hx('H1', 7.2),
  q('LQ3', 8.0, true),
  q('LQ4', 8.85, true),
  { id: 'F1', kind: 'focus', s0: S.F1, s1: S.F1, ax: 0.2, ay: 0.12 },
  q('LQ5', 10.8, true),
  q('LQ6', 11.7, true),
  hx('H2', 12.7),
  { id: 'D2', kind: 'dipole', s0: S.D2[0], s1: S.D2[1], ax: 0.2, ay: 0.12 },
  q('LQ7', 17.6, true),
  q('SQ1', 19.3, false),
  q('SQ2', 21.0, false),
  { id: 'F2', kind: 'focus', s0: S.F2, s1: S.F2, ax: 0.1, ay: 0.1 },
  q('SQ3', 24.3, false),
  q('SQ4', 25.3, false),
  q('SQ5', 26.3, false),
  { id: 'WF', kind: 'wien', s0: S.WF[0], s1: S.WF[1], ax: 0.075, ay: 0.05 },
  q('SQ6', 32.0, false),
  q('SQ7', 33.3, false),
  q('SQ8', 34.6, false),
  { id: 'F3', kind: 'focus', s0: S.F3, s1: S.F3, ax: 0.1, ay: 0.1 },
];

/** Reference orbit frame at s (any s; straight beyond both ends). */
export function frameAt(s: number): Frame {
  const { rho, angle } = BEND;
  const [a0, a1] = S.D1;
  const [b0, b1] = S.D2;
  let phi: number;
  let p: P3;
  const pD1x = rho * (1 - Math.cos(angle));
  const pD1z = a0 + rho * Math.sin(angle);
  const dirA: P3 = [Math.sin(angle), 0, Math.cos(angle)];
  const pD2: P3 = [pD1x + dirA[0] * (b0 - a1), 0, pD1z + dirA[2] * (b0 - a1)];
  if (s <= a0) {
    phi = 0;
    p = [0, 0, s];
  } else if (s <= a1) {
    phi = (s - a0) / rho;
    p = [rho * (1 - Math.cos(phi)), 0, a0 + rho * Math.sin(phi)];
  } else if (s <= b0) {
    phi = angle;
    p = [pD1x + dirA[0] * (s - a1), 0, pD1z + dirA[2] * (s - a1)];
  } else {
    const u = Math.min(s, b1) - b0;
    const ph = angle + u / rho;
    const cx = pD2[0] + rho * Math.cos(angle);
    const cz = pD2[2] - rho * Math.sin(angle);
    const qq: P3 = [cx - rho * Math.cos(ph), 0, cz + rho * Math.sin(ph)];
    if (s <= b1) {
      phi = ph;
      p = qq;
    } else {
      phi = 2 * angle;
      p = [qq[0] + Math.sin(phi) * (s - b1), 0, qq[2] + Math.cos(phi) * (s - b1)];
    }
  }
  const t: P3 = [Math.sin(phi), 0, Math.cos(phi)];
  const n: P3 = [-t[2], 0, t[0]]; // t x y
  return { p, t, n };
}

/** World point of optics coordinates (x along n, y up) at s. */
export function toWorld(s: number, x: number, y: number): P3 {
  const f = frameAt(s);
  return [f.p[0] + f.n[0] * x, f.p[1] + y, f.p[2] + f.n[2] * x];
}

export type PartName =
  | 'beamIn'
  | 'swinger'
  | 'targetChamber'
  | 'target'
  | 'dump'
  | 'D1'
  | 'D2'
  | 'quads'
  | 'hexapoles'
  | 'wien'
  | 'chamberF1'
  | 'chamberF2'
  | 'chamberF3'
  | 'slitF1'
  | 'slitF2'
  | 'slitF3'
  | 'ppacF1'
  | 'ppacF2'
  | 'ppacF3'
  | 'plasticF2'
  | 'plasticF3'
  | 'siF3'
  | 'beamPipe'
  | 'shielding'
  | 'stage2'
  | 'secondaryTarget';

export interface ThemeColors {
  bg: THREE_NS.Color;
  fg: THREE_NS.Color;
  accent: THREE_NS.Color;
  accent2: THREE_NS.Color;
  mix(k: number): THREE_NS.Color;
}

export interface KobraGeo {
  /** Everything; add to the scene once. */
  group: THREE_NS.Group;
  parts: Record<PartName, THREE_NS.Object3D>;
  /** 0 = hidden, ~0.3 = faint context, 1 = normal, 2 = emphasised (accent edges). Cheap: call every frame if needed. */
  setLevel(part: PartName, level: number): void;
  /** Move the F1 momentum-slit jaws: half opening in metres (along x). */
  setSlitF1(half: number): void;
  /** Wien filter on: plates and field indicated; off: plain (dim) electrodes. */
  setWien(on: boolean): void;
  /** A point for a HUD label next to each part (world coordinates, above/beside the part). */
  anchors: Record<PartName, P3>;
  dispose(): void;
}

type Role = 'edge' | 'fill' | 'plateFill' | 'plateEdge' | 'field';
type AnyMat = THREE_NS.Material & { opacity: number; color: THREE_NS.Color };
interface Reg {
  m: AnyMat;
  op: number;
  col: THREE_NS.Color;
  role: Role;
}

/** Build the beam line. `quality` = ctx.quality (0.4 ... 1): scales arc / cylinder segment counts and instance detail. */
export function buildKobra(T: T3, c: ThemeColors, o: { dark: boolean; quality: number }): KobraGeo {
  const Q = Math.max(0.4, Math.min(1, o.quality));
  const group = new T.Group();
  const mats: THREE_NS.Material[] = [];
  const geos: THREE_NS.BufferGeometry[] = [];
  const insts: THREE_NS.InstancedMesh[] = [];
  const parts = {} as Record<PartName, THREE_NS.Group>;
  const reg = {} as Record<PartName, Reg[]>;
  const fillOp = o.dark ? 0.1 : 0.06;
  const edgeOp = o.dark ? 0.55 : 0.6;
  const struct = c.mix(o.dark ? 0.55 : 0.5).clone();
  const coilCol = c.mix(o.dark ? 0.8 : 0.75).clone();
  const seg = (n: number) => Math.max(6, Math.round(n * Q));
  const Y = new T.Vector3(0, 1, 0);

  const kit = (name: PartName) => {
    const g = new T.Group();
    g.name = name;
    group.add(g);
    parts[name] = g;
    const list: Reg[] = [];
    reg[name] = list;
    const mk = <M extends THREE_NS.Material>(m: M, op: number, col: THREE_NS.Color, role: Role): M => {
      const mm = m as unknown as AnyMat;
      mm.transparent = true;
      mm.opacity = op;
      mm.depthWrite = false;
      list.push({ m: mm, op, col: col.clone(), role });
      mats.push(m);
      return m;
    };
    return {
      g,
      e: (col: THREE_NS.Color = struct, op = edgeOp, role: Role = 'edge') => mk(new T.LineBasicMaterial({ color: col }), op, col, role),
      d: (col: THREE_NS.Color = struct, op = edgeOp) => mk(new T.LineDashedMaterial({ color: col, dashSize: 0.16, gapSize: 0.12 }), op, col, 'edge'),
      f: (col: THREE_NS.Color = struct, op = fillOp, role: Role = 'fill') =>
        mk(new T.MeshBasicMaterial({ color: col, side: T.DoubleSide }), op, col, role),
    };
  };
  type Kit = ReturnType<typeof kit>;

  /** Group in the local frame of the orbit at s: local x = -n (so a normal right-handed basis), y up, z = beam. */
  const station = (parent: THREE_NS.Object3D, s: number) => {
    const f = frameAt(s);
    const gg = new T.Group();
    gg.matrixAutoUpdate = false;
    gg.matrix.makeBasis(new T.Vector3(-f.n[0], 0, -f.n[2]), Y, new T.Vector3(...f.t)).setPosition(f.p[0], f.p[1], f.p[2]);
    parent.add(gg);
    return gg;
  };
  const basisM = (s: number) => {
    const f = frameAt(s);
    return new T.Matrix4().makeBasis(new T.Vector3(-f.n[0], 0, -f.n[2]), Y, new T.Vector3(...f.t)).setPosition(f.p[0], f.p[1], f.p[2]);
  };

  // cached unit boxes (fill + edges)
  const boxCache = new Map<string, [THREE_NS.BufferGeometry, THREE_NS.BufferGeometry]>();
  const boxGeo = (w: number, h: number, l: number) => {
    const key = `${w}|${h}|${l}`;
    let v = boxCache.get(key);
    if (!v) {
      const g = new T.BoxGeometry(w, h, l);
      const eg = new T.EdgesGeometry(g);
      geos.push(g, eg);
      v = [g, eg];
      boxCache.set(key, v);
    }
    return v;
  };
  /** Box in a station group. cn = offset along n (outside), cy = up, cs = along the beam. */
  const lbox = (
    g: THREE_NS.Object3D,
    fm: THREE_NS.Material | null,
    em: THREE_NS.Material | null,
    cn: number,
    cy: number,
    cs: number,
    w: number,
    h: number,
    l: number,
  ) => {
    const [bg, eg] = boxGeo(w, h, l);
    const out: THREE_NS.Object3D[] = [];
    if (fm) {
      const m = new T.Mesh(bg, fm);
      m.position.set(-cn, cy, cs);
      g.add(m);
      out.push(m);
    }
    if (em) {
      const e = new T.LineSegments(eg, em);
      e.position.set(-cn, cy, cs);
      g.add(e);
      out.push(e);
    }
    return out;
  };
  /** Cylinder (or cone) along an axis, in a station group. */
  const lcyl = (
    g: THREE_NS.Object3D,
    fm: THREE_NS.Material | null,
    em: THREE_NS.Material | null,
    axis: 'x' | 'y' | 'z',
    cn: number,
    cy: number,
    cs: number,
    rTop: number,
    rBot: number,
    len: number,
    sg: number,
  ) => {
    const geo = new T.CylinderGeometry(rTop, rBot, len, sg);
    if (axis === 'z') geo.rotateX(Math.PI / 2);
    if (axis === 'x') geo.rotateZ(Math.PI / 2);
    const eg = new T.EdgesGeometry(geo, 20);
    geos.push(geo, eg);
    if (fm) {
      const m = new T.Mesh(geo, fm);
      m.position.set(-cn, cy, cs);
      g.add(m);
    }
    if (em) {
      const e = new T.LineSegments(eg, em);
      e.position.set(-cn, cy, cs);
      g.add(e);
    }
  };
  const segsLine = (pts: number[], mat: THREE_NS.Material, parent: THREE_NS.Object3D) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    geos.push(geo);
    const l = new T.LineSegments(geo, mat);
    parent.add(l);
    return l;
  };
  const circlePts = (r: number, cx: number, cy: number, z: number, n: number, out: number[]) => {
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      out.push(cx + r * Math.cos(a0), cy + r * Math.sin(a0), z, cx + r * Math.cos(a1), cy + r * Math.sin(a1), z);
    }
  };

  // ---------- beam pipe and incoming beam ----------
  {
    const k = kit('beamPipe');
    const em = k.e(c.fg, 0.25);
    const fm = k.f(c.fg, o.dark ? 0.16 : 0.1);
    const n = Math.max(60, Math.round(170 * Q));
    const pts: THREE_NS.Vector3[] = [];
    for (let i = 0; i <= n; i++) pts.push(new T.Vector3(...frameAt(S.F0 + ((S.END1 - S.F0) * i) / n).p));
    const geo = new T.BufferGeometry().setFromPoints(pts);
    geos.push(geo);
    k.g.add(new T.Line(geo, em));
    const tube = new T.TubeGeometry(new T.CatmullRomCurve3(pts), n, 0.03, 6, false);
    geos.push(tube);
    k.g.add(new T.Mesh(tube, fm));
    const kb = kit('beamIn');
    const gi = new T.BufferGeometry().setFromPoints([new T.Vector3(0, 0, -4.5), new T.Vector3(0, 0, 0)]);
    geos.push(gi);
    kb.g.add(new T.Line(gi, kb.e(c.fg, 0.4)));
    const ti = new T.CylinderGeometry(0.03, 0.03, 4.3, 6);
    ti.rotateX(Math.PI / 2);
    ti.translate(0, 0, -2.35);
    geos.push(ti);
    kb.g.add(new T.Mesh(ti, kb.f(c.fg, o.dark ? 0.16 : 0.1)));
  }

  // ---------- swinger: two small rectangular C dipoles ----------
  {
    const k = kit('swinger');
    const fm = k.f();
    const em = k.e();
    const cf = k.f(coilCol, fillOp * 1.4);
    const ce = k.e(coilCol, edgeOp * 0.8);
    for (const s of [S.SW1, S.SW2]) {
      const g = station(k.g, s);
      lbox(g, fm, em, 0, 0.19, 0, 0.74, 0.14, 0.56); // top yoke
      lbox(g, fm, em, 0, -0.19, 0, 0.74, 0.14, 0.56); // bottom yoke
      lbox(g, fm, em, 0.31, 0, 0, 0.12, 0.24, 0.56); // return leg
      lbox(g, fm, em, -0.31, 0, 0, 0.12, 0.24, 0.56);
      lbox(g, cf, ce, 0.17, 0, 0, 0.16, 0.2, 0.7); // coils (end turns stick out)
      lbox(g, cf, ce, -0.17, 0, 0, 0.16, 0.2, 0.7);
    }
  }

  // ---------- target chamber and target ----------
  {
    const k = kit('targetChamber');
    const fm = k.f(struct, fillOp * 0.6);
    const em = k.e();
    const g = station(k.g, 0);
    lcyl(g, fm, em, 'y', 0, 0, 0, 0.4, 0.4, 0.7, seg(28));
    lcyl(g, fm, em, 'z', 0, 0, -0.45, 0.1, 0.1, 0.25, seg(16)); // beam ports
    lcyl(g, fm, em, 'z', 0, 0, 0.45, 0.1, 0.1, 0.25, seg(16));
    lcyl(g, fm, em, 'x', -0.5, 0.0, 0, 0.09, 0.09, 0.2, seg(14)); // side view port
    const kt = kit('target');
    const gt = station(kt.g, 0);
    const tf = kt.f(c.fg, 0.6);
    const te = kt.e(c.fg, 0.9);
    lbox(gt, null, te, 0, 0, 0, 0.05, 0.12, 0.004); // ladder frame
    lcyl(gt, tf, te, 'z', 0, 0, 0, 0.015, 0.015, 0.002, seg(16)); // graphite foil
  }

  // ---------- dump chamber for the unbent primary beam (outside of D1, on the +n side) ----------
  const DUMP_Z = S.D1[0] + 3.4;
  {
    const k = kit('dump');
    const fm = k.f();
    const em = k.e();
    const g = new T.Group();
    g.position.set(0, 0, DUMP_Z);
    k.g.add(g);
    // local frame of g is the world frame with beam along +z (primary beam, unbent)
    lbox(g, fm, em, 0, 0, 0, 0.5, 0.4, 0.9);
    lbox(g, null, em, 0, 0, 0.15, 0.3, 0.24, 0.5); // beam stop inside
    const pts = [0, 0, -(DUMP_Z - S.D1[0]) + 2.3, 0, 0, -0.45];
    segsLine(pts, k.e(c.fg, 0.35), g);
  }

  // ---------- dipoles: H yoke following the arc, curved pole edges ----------
  const slabGeo = (x0: number, x1: number, y0: number, y1: number, sA: (x: number) => number, sB: (x: number) => number, nx: number, ns: number) => {
    const pos: number[] = [];
    const idx: number[] = [];
    const P = (x: number, u: number, y: number) => toWorld(sA(x) + (sB(x) - sA(x)) * u, x, y);
    const face = (na: number, nb: number, fn: (a: number, b: number) => P3) => {
      const base = pos.length / 3;
      for (let i = 0; i <= na; i++) for (let j = 0; j <= nb; j++) pos.push(...fn(i / na, j / nb));
      for (let i = 0; i < na; i++)
        for (let j = 0; j < nb; j++) {
          const a = base + i * (nb + 1) + j;
          const b = a + 1;
          const cc = a + nb + 1;
          idx.push(a, b, cc, b, cc + 1, cc);
        }
    };
    const X = (a: number) => x0 + (x1 - x0) * a;
    const Yy = (a: number) => y0 + (y1 - y0) * a;
    face(nx, ns, (a, b) => P(X(a), b, y1));
    face(nx, ns, (a, b) => P(X(a), b, y0));
    face(ns, 1, (a, b) => P(x0, a, Yy(b)));
    face(ns, 1, (a, b) => P(x1, a, Yy(b)));
    face(nx, 1, (a, b) => P(X(a), 0, Yy(b)));
    face(nx, 1, (a, b) => P(X(a), 1, Yy(b)));
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    const eg = new T.EdgesGeometry(geo, 25);
    geos.push(geo, eg);
    return [geo, eg] as const;
  };
  const EDGE = 0.06; // curvature of the pole edges (m of s per m^2 of x), invented
  for (const [name, [a, b]] of [
    ['D1', S.D1],
    ['D2', S.D2],
  ] as const) {
    const k = kit(name);
    const fm = k.f();
    const em = k.e();
    const cf = k.f(coilCol, fillOp * 1.4);
    const ce = k.e(coilCol, edgeOp * 0.8);
    const nx = seg(10);
    const ns = seg(16);
    const sA = (x: number) => a + EDGE * x * x;
    const sB = (x: number) => b - EDGE * x * x;
    const sAc = (x: number) => a - 0.2 + EDGE * x * x;
    const sBc = (x: number) => b + 0.2 - EDGE * x * x;
    const add = (x0: number, x1: number, y0: number, y1: number, f: THREE_NS.Material, e: THREE_NS.Material, sa = sA, sb = sB) => {
      const [geo, eg] = slabGeo(x0, x1, y0, y1, sa, sb, nx, ns);
      k.g.add(new T.Mesh(geo, f), new T.LineSegments(eg, e));
    };
    add(-1.2, 1.2, 0.35, 0.6, fm, em); // top plate
    add(-1.2, 1.2, -0.6, -0.35, fm, em);
    add(0.95, 1.2, -0.35, 0.35, fm, em); // outer return leg
    add(-1.2, -0.95, -0.35, 0.35, fm, em); // inner return leg
    add(-0.45, 0.45, 0.125, 0.35, fm, em); // poles (gap 250 mm, invented)
    add(-0.45, 0.45, -0.35, -0.125, fm, em);
    add(-0.78, 0.78, 0.14, 0.3, cf, ce, sAc, sBc); // coils, the end turns reach past the pole edges
    add(-0.78, 0.78, -0.3, -0.14, cf, ce, sAc, sBc);
  }

  // ---------- quads and hexapoles: InstancedMesh yokes + merged edges ----------
  const multipole = (
    name: PartName,
    list: { s0: number; s1: number; r: number; half: number }[],
    sides: number,
    poles: number,
  ) => {
    const k = kit(name);
    const fm = k.f();
    const em = k.e();
    const geo = new T.CylinderGeometry(1, 1, 1, sides);
    geo.rotateX(Math.PI / 2);
    geo.rotateZ(Math.PI / sides);
    const eg = new T.EdgesGeometry(geo, 20);
    geos.push(geo, eg);
    const inst = new T.InstancedMesh(geo, fm, list.length);
    inst.frustumCulled = false;
    insts.push(inst);
    const ep = eg.getAttribute('position');
    const lines: number[] = [];
    const v = new T.Vector3();
    const ringN = seg(28);
    list.forEach((el, i) => {
      const sm = (el.s0 + el.s1) / 2;
      const len = el.s1 - el.s0;
      const R = el.half / Math.cos(Math.PI / sides);
      const bm = basisM(sm);
      inst.setMatrixAt(i, bm.clone().multiply(new T.Matrix4().makeScale(R, R, len)));
      const M = bm.clone().multiply(new T.Matrix4().makeScale(R, R, len));
      for (let j = 0; j < ep.count; j++) {
        v.fromBufferAttribute(ep, j).applyMatrix4(M);
        lines.push(v.x, v.y, v.z);
      }
      // bore rings and pole tips at both ends
      for (const z of [-len / 2, len / 2]) {
        const loc: number[] = [];
        circlePts(el.r, 0, 0, z, ringN, loc);
        for (let p = 0; p < poles; p++) {
          const ang = Math.PI / poles + (p * 2 * Math.PI) / poles;
          loc.push(Math.cos(ang) * el.r, Math.sin(ang) * el.r, z, Math.cos(ang) * el.r * 1.6, Math.sin(ang) * el.r * 1.6, z);
        }
        for (let j = 0; j < loc.length; j += 3) {
          v.set(loc[j], loc[j + 1], loc[j + 2]).applyMatrix4(bm);
          lines.push(v.x, v.y, v.z);
        }
      }
    });
    inst.instanceMatrix.needsUpdate = true;
    k.g.add(inst);
    segsLine(lines, em, k.g);
  };
  {
    const qs = LATTICE.filter((e) => e.kind === 'quad').map((e) => ({ s0: e.s0, s1: e.s1, r: e.ax, half: e.ax > 0.15 ? 0.55 : 0.3 }));
    // large and small share one part; build as two instanced sets under 'quads'
    const kq = kit('quads');
    const fm = kq.f();
    const em = kq.e();
    const geo = new T.CylinderGeometry(1, 1, 1, 8);
    geo.rotateX(Math.PI / 2);
    geo.rotateZ(Math.PI / 8);
    const eg = new T.EdgesGeometry(geo, 20);
    geos.push(geo, eg);
    const inst = new T.InstancedMesh(geo, fm, qs.length);
    inst.frustumCulled = false;
    insts.push(inst);
    const ep = eg.getAttribute('position');
    const lines: number[] = [];
    const v = new T.Vector3();
    const ringN = seg(28);
    qs.forEach((el, i) => {
      const len = el.s1 - el.s0;
      const R = el.half / Math.cos(Math.PI / 8);
      const bm = basisM((el.s0 + el.s1) / 2);
      const M = bm.clone().multiply(new T.Matrix4().makeScale(R, R, len));
      inst.setMatrixAt(i, M);
      for (let j = 0; j < ep.count; j++) {
        v.fromBufferAttribute(ep, j).applyMatrix4(M);
        lines.push(v.x, v.y, v.z);
      }
      for (const z of [-len / 2, len / 2]) {
        const loc: number[] = [];
        circlePts(el.r, 0, 0, z, ringN, loc);
        for (let p = 0; p < 4; p++) {
          const ang = Math.PI / 4 + (p * Math.PI) / 2;
          loc.push(Math.cos(ang) * el.r, Math.sin(ang) * el.r, z, Math.cos(ang) * el.r * 1.6, Math.sin(ang) * el.r * 1.6, z);
        }
        for (let j = 0; j < loc.length; j += 3) {
          v.set(loc[j], loc[j + 1], loc[j + 2]).applyMatrix4(bm);
          lines.push(v.x, v.y, v.z);
        }
      }
    });
    inst.instanceMatrix.needsUpdate = true;
    kq.g.add(inst);
    segsLine(lines, em, kq.g);
    multipole(
      'hexapoles',
      LATTICE.filter((e) => e.kind === 'hexapole').map((e) => ({ s0: e.s0, s1: e.s1, r: e.ax, half: 0.5 })),
      12,
      6,
    );
  }

  // ---------- Wien filter ----------
  const fieldMats: AnyMat[] = [];
  {
    const k = kit('wien');
    const L = S.WF[1] - S.WF[0];
    const sm = (S.WF[0] + S.WF[1]) / 2;
    const g = station(k.g, sm);
    const fm = k.f(struct, fillOp * 0.6);
    const em = k.e();
    const cf = k.f(coilCol, fillOp * 1.4);
    const ce = k.e(coilCol, edgeOp * 0.8);
    lbox(g, fm, em, 0, 0, 0, 0.26, 0.2, L); // vacuum chamber
    // magnet: poles above and below (B vertical), yoke plates, return legs, coils
    lbox(g, fm, em, 0, 0.17, 0, 0.5, 0.06, 2.38);
    lbox(g, fm, em, 0, -0.17, 0, 0.5, 0.06, 2.38);
    lbox(g, fm, em, 0, 0.26, 0, 0.9, 0.12, 2.38);
    lbox(g, fm, em, 0, -0.26, 0, 0.9, 0.12, 2.38);
    lbox(g, fm, em, 0.44, 0, 0, 0.1, 0.4, 2.38);
    lbox(g, fm, em, -0.44, 0, 0, 0.1, 0.4, 2.38);
    lbox(g, cf, ce, 0.3, 0, 0, 0.14, 0.26, 2.5);
    lbox(g, cf, ce, -0.3, 0, 0, 0.14, 0.26, 2.5);
    // electrodes: gap 150 mm (sourced), +-0.075
    const pf = k.f(struct, 0.05, 'plateFill');
    const pe = k.e(struct, 0.4, 'plateEdge');
    for (const sx of [-1, 1]) lbox(g, pf, pe, sx * 0.08, 0, 0, 0.01, 0.16, L - 0.1);
    // field indicators (only when active): E across the gap (accent2), B vertical (accent)
    const eL: number[] = [];
    const bL: number[] = [];
    const nS = Math.max(5, Math.round(9 * Q));
    for (let i = 0; i < nS; i++) {
      const z = -L / 2 + 0.2 + (i * (L - 0.4)) / (nS - 1);
      for (const yy of [-0.05, 0.05]) {
        eL.push(-0.07, yy, z, 0.07, yy, z, 0.07, yy, z, 0.05, yy + 0.012, z, 0.07, yy, z, 0.05, yy - 0.012, z);
      }
      const zb = z + 0.5 * (L - 0.4) / (nS - 1);
      bL.push(0, -0.13, zb, 0, 0.13, zb, 0, 0.13, zb, 0.012, 0.11, zb, 0, 0.13, zb, -0.012, 0.11, zb);
    }
    const em2 = k.e(c.accent2, 0.85, 'field');
    const em3 = k.e(c.accent, 0.85, 'field');
    fieldMats.push(em2 as unknown as AnyMat, em3 as unknown as AnyMat);
    segsLine(eL, em2, g);
    segsLine(bL, em3, g);
  }

  // ---------- focal-plane chambers, slits, detectors ----------
  const chamber = (name: PartName, s: number, w: number, h: number, l: number, cs: number) => {
    const k = kit(name);
    const g = station(k.g, s);
    const fm = k.f(struct, fillOp * 0.5);
    const em = k.e();
    lbox(g, fm, em, 0, 0, cs, w, h, l);
    for (const sg of [-1, 1]) lcyl(g, fm, em, 'z', 0, 0, cs + sg * (l / 2 + 0.07), 0.1, 0.1, 0.14, seg(14));
  };
  chamber('chamberF1', S.F1, 1.0, 0.4, 0.7, 0);
  chamber('chamberF2', S.F2, 0.5, 0.5, 0.6, 0);
  chamber('chamberF3', S.F3, 0.5, 0.5, 1.0, 0.15);

  // F1 momentum slit: two jaws moving along x
  const jaws: THREE_NS.Group[] = [];
  const JW = 0.3;
  {
    const k = kit('slitF1');
    const g = station(k.g, S.F1 - 0.15);
    const fm = k.f(c.fg, 0.35);
    const em = k.e(c.fg, 0.7);
    for (const sx of [-1, 1]) {
      const jg = new T.Group();
      lbox(jg, fm, em, 0, 0, 0, JW, 0.24, 0.04);
      g.add(jg);
      jaws.push(jg);
    }
  }
  const slitFixed = (name: PartName, s: number) => {
    const k = kit(name);
    const g = station(k.g, s);
    const fm = k.f(c.fg, 0.35);
    const em = k.e(c.fg, 0.7);
    for (const sx of [-1, 1]) lbox(g, fm, em, sx * (0.05 + 0.06), 0, 0, 0.12, 0.2, 0.03);
  };
  slitFixed('slitF2', S.F2 - 0.15);
  slitFixed('slitF3', S.F3 - 0.25);

  // PPACs
  {
    const k = kit('ppacF1');
    const g = station(k.g, S.F1 + 0.12);
    const fm = k.f(c.accent2, 0.22);
    const em = k.e(c.accent2, 0.7);
    lbox(g, fm, em, 0, 0, 0, 0.4, 0.2, 0.03); // 40 x 20 cm2 active area [T23]
    lbox(g, null, em, 0, 0, 0, 0.46, 0.26, 0.05);
  }
  const ppacSmall = (name: PartName, s: number) => {
    const k = kit(name);
    const g = station(k.g, s);
    const fm = k.f(c.accent2, 0.22);
    const em = k.e(c.accent2, 0.7);
    lbox(g, fm, em, 0, 0, 0, 0.1, 0.1, 0.02); // 10 x 10 cm2 [T23]
    lbox(g, null, em, 0, 0, 0, 0.14, 0.14, 0.035);
  };
  ppacSmall('ppacF2', S.F2);
  ppacSmall('ppacF3', S.F3 - 0.1);

  // plastic scintillators with a PMT on each side
  const plastic = (name: PartName, s: number) => {
    const k = kit(name);
    const g = station(k.g, s);
    const fm = k.f(c.accent, 0.3);
    const em = k.e(c.accent, 0.8);
    lbox(g, fm, em, 0, 0, 0, 0.1, 0.1, 0.004);
    for (const sx of [-1, 1]) {
      lcyl(g, fm, em, 'x', sx * 0.09, 0, 0, 0.05, 0.025, 0.08, 8); // light guide
      lcyl(g, fm, em, 'x', sx * 0.2, 0, 0, 0.025, 0.025, 0.15, seg(12)); // 2-inch PMT
    }
  };
  plastic('plasticF2', S.F2 + 0.1);
  plastic('plasticF3', S.F3 + 0.02);

  // Si strip detector at F3
  {
    const k = kit('siF3');
    const g = station(k.g, S.F3 + 0.1);
    const fm = k.f(c.accent, 0.35);
    const em = k.e(c.accent, 0.9);
    lbox(g, fm, em, 0, 0, 0, 0.05, 0.05, 0.003); // 5 x 5 cm2 [T23]
    const st: number[] = [];
    for (let i = 1; i < 16; i++) {
      const x = -0.025 + (0.05 * i) / 16;
      st.push(x, -0.025, 0.002, x, 0.025, 0.002);
    }
    segsLine(st, k.e(c.accent, 0.6), g);
  }

  // secondary reaction target at F3
  {
    const k = kit('secondaryTarget');
    const g = station(k.g, S.F3 + 0.4);
    const fm = k.f(c.fg, 0.6);
    const em = k.e(c.fg, 0.9);
    lbox(g, null, em, 0, 0, 0, 0.06, 0.1, 0.004);
    lcyl(g, fm, em, 'z', 0, 0, 0, 0.018, 0.018, 0.002, seg(16));
    lbox(g, null, em, 0, -0.17, 0, 0.012, 0.14, 0.012); // holder rod
  }

  // ---------- schematic dashed continuation (not built) ----------
  {
    const k = kit('stage2');
    const dm = k.d(struct, 0.6);
    const pts = [new T.Vector3(...frameAt(S.END1).p), new T.Vector3(...frameAt(S.END2).p)];
    const geo = new T.BufferGeometry().setFromPoints(pts);
    geos.push(geo);
    const l = new T.Line(geo, dm);
    l.computeLineDistances();
    k.g.add(l);
    const dbox = (s0: number, s1: number, w: number, h: number) => {
      const g = station(k.g, (s0 + s1) / 2);
      const bg = new T.BoxGeometry(w, h, s1 - s0);
      const eg = new T.EdgesGeometry(bg);
      geos.push(bg, eg);
      const ls = new T.LineSegments(eg, dm);
      ls.computeLineDistances();
      g.add(ls);
    };
    dbox(39.2, 39.9, 0.6, 0.6);
    dbox(40.4, 41.1, 0.6, 0.6);
    dbox(41.8, 44.0, 0.9, 0.5);
  }

  // ---------- shielding outline (light, never a solid block) ----------
  {
    const k = kit('shielding');
    const em = k.e(struct, 0.3);
    const lo = -1.5;
    const hi = S.F2 + 1.5;
    const offs = [-1.4, 3.0];
    const yT = 1.8;
    const yB = -1.0;
    const pts: number[] = [];
    const nS = Math.max(60, Math.round(160 * Q));
    for (const off of offs) {
      for (let i = 0; i < nS; i++) {
        const sa = lo + ((hi - lo) * i) / nS;
        const sb = lo + ((hi - lo) * (i + 1)) / nS;
        for (const yy of [yT, yB]) pts.push(...toWorld(sa, off, yy), ...toWorld(sb, off, yy));
      }
      const post = Math.round((hi - lo) / 2.5);
      for (let i = 0; i <= post; i++) {
        const s = lo + ((hi - lo) * i) / post;
        pts.push(...toWorld(s, off, yB), ...toWorld(s, off, yT));
      }
    }
    for (const s of [lo, hi]) for (const yy of [yT, yB]) pts.push(...toWorld(s, offs[0], yy), ...toWorld(s, offs[1], yy));
    segsLine(pts, em, k.g);
  }

  // ---------- anchors ----------
  const mid = (a: number, b: number) => (a + b) / 2;
  const lq2 = LATTICE.find((e) => e.id === 'LQ2')!;
  const h1 = LATTICE.find((e) => e.id === 'H1')!;
  const anchors: Record<PartName, P3> = {
    beamIn: [0, 0.3, -3.9],
    swinger: toWorld(mid(S.SW1, S.SW2), 0, 0.5),
    targetChamber: toWorld(0, 0, 0.8),
    target: toWorld(0, 0, 0.16),
    dump: [0, 0.5, DUMP_Z],
    D1: toWorld(mid(S.D1[0], S.D1[1]), 0, 0.85),
    D2: toWorld(mid(S.D2[0], S.D2[1]), 0, 0.85),
    quads: toWorld(mid(lq2.s0, lq2.s1), 0, 0.75),
    hexapoles: toWorld(mid(h1.s0, h1.s1), 0, 0.7),
    wien: toWorld(mid(S.WF[0], S.WF[1]), 0, 0.65),
    chamberF1: toWorld(S.F1, 0, 0.5),
    chamberF2: toWorld(S.F2, 0, 0.6),
    chamberF3: toWorld(S.F3, 0, 0.6),
    slitF1: toWorld(S.F1 - 0.15, 0.35, 0.22),
    slitF2: toWorld(S.F2 - 0.15, 0.2, 0.2),
    slitF3: toWorld(S.F3 - 0.25, 0.2, 0.2),
    ppacF1: toWorld(S.F1 + 0.12, 0, 0.3),
    ppacF2: toWorld(S.F2, 0, 0.14),
    ppacF3: toWorld(S.F3 - 0.1, 0, 0.14),
    plasticF2: toWorld(S.F2 + 0.1, 0.1, 0.1),
    plasticF3: toWorld(S.F3 + 0.02, 0.1, 0.1),
    siF3: toWorld(S.F3 + 0.1, 0, 0.1),
    beamPipe: toWorld(S.F2 + 3, 0, 0.1),
    shielding: toWorld(S.F1, 3.0, 1.8),
    stage2: toWorld(mid(S.END1, S.END2), 0, 0.5),
    secondaryTarget: toWorld(S.F3 + 0.4, 0, 0.22),
  };

  // ---------- level / state ----------
  const levels: Partial<Record<PartName, number>> = {};
  let wienOn = false;
  const apply = (part: PartName) => {
    const lv = levels[part] ?? 1;
    parts[part].visible = lv > 0.01;
    const k = lv <= 1 ? lv : 1 + 0.6 * (lv - 1);
    for (const r of reg[part]) {
      const m = r.m;
      if (r.role === 'plateFill') {
        m.opacity = Math.min(1, (wienOn ? 0.32 : r.op) * k);
        m.color.copy(wienOn ? c.accent2 : r.col);
      } else if (r.role === 'plateEdge') {
        m.opacity = Math.min(1, (wienOn ? 0.9 : r.op) * k);
        m.color.copy(wienOn ? c.accent2 : r.col);
      } else if (r.role === 'field') {
        m.opacity = wienOn ? Math.min(1, r.op * k) : 0;
      } else {
        m.opacity = Math.min(1, r.op * k);
        if (r.role === 'edge') m.color.copy(lv > 1.5 ? c.accent : r.col);
      }
    }
  };
  (Object.keys(parts) as PartName[]).forEach(apply);
  void fieldMats;

  const setSlit = (half: number) => {
    const h = Math.max(0.02, Math.min(0.2, half));
    jaws.forEach((j, i) => {
      const sx = i === 0 ? -1 : 1;
      j.position.x = -sx * (h + JW / 2); // local x = -n
    });
  };
  setSlit(0.1);

  return {
    group,
    parts,
    anchors,
    setLevel(part, lv) {
      if (levels[part] === lv) return;
      levels[part] = lv;
      apply(part);
    },
    setSlitF1: setSlit,
    setWien(on) {
      if (wienOn === on) return;
      wienOn = on;
      apply('wien');
    },
    dispose() {
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      insts.forEach((i) => i.dispose());
    },
  };
}
