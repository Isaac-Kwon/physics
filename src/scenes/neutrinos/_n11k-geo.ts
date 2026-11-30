/**
 * Geography and detector geometry for nu.kno (track W11-kno). Private module (leading underscore: not registered as a scene).
 *
 * World frame (km): a sphere of radius R with its centre at (0, −R, 0); the top of the sphere (0, 0, 0) is the point REF
 * (36° N, 134.5° E, between Japan and Korea); x = east, y = up, z = south at REF, so a camera from +z sees north up.
 * Places (NU in src/data/neutrinos.ts): J-PARC, Super-K, Hyper-K, Mt. Bisul and Mt. Bohyun from their published coordinates.
 * The J-PARC beam axis is the direction FITTED to the published off-axis angles (JPARC_BEAM_DIR_DEG, 3.65° down, azimuth 269.7°).
 * Coastlines: hand-placed outline points about every 30–60 km (Hokkaido, Honshu, Shikoku, Kyushu, the whole Korean peninsula up to the Yalu and Tumen rivers and Mt. Baekdu, Jeju,
 * Tsushima, Ulleungdo), for orientation only; small bays and islands are left out, except Dokdo, which is far too small to
 * outline at this scale (two islets, 0.19 km²) and is drawn as a marked point (ISLANDS).
 * Site group (metres, local frame: x east, y up, z south, origin at sea level under the summit): the mountain is a schematic
 * smooth peak of the real height; the cavern sits so that the rock above the tank top is 1,000 m (the study's overburden); the
 * access tunnel has the published length (2.8 km Bisul, 3.9 km Bohyun) and a slight slope; the tank is a copy of Hyper-K
 * (68 m × 71 m), the size assumed in the 2016–18 study (later talks: up to ~500 kt, not drawn). The inner-detector wall is drawn
 * 1.5 m inside the tank (outer-detector layer 1–2 m); one PMT disc stands for about four 50 cm PMTs.
 */
import type * as THREE_NS from 'three';
import type { V3 } from '../shared/orbit';
import { NU } from '../../data/neutrinos';
import { segs, circlePts, v3 } from './_n7a-common';

type T3 = typeof THREE_NS;
const D2R = Math.PI / 180;
export const R: number = NU.EARTH_R_KM.value;
const REF = [36.0, 134.5] as const;

const ecef = (la: number, lo: number, r = R): V3 => [r * Math.cos(la * D2R) * Math.cos(lo * D2R), r * Math.cos(la * D2R) * Math.sin(lo * D2R), r * Math.sin(la * D2R)];
const UP0 = v3.norm(ecef(REF[0], REF[1]));
const EAST0 = v3.norm([-UP0[1], UP0[0], 0]);
const NORTH0 = v3.cross(UP0, EAST0);
/** ECEF (km) -> world (km). */
const toW = (p: V3): V3 => [v3.dot(p, EAST0), v3.dot(p, UP0) - R, -v3.dot(p, NORTH0)];
/** ECEF direction -> world direction. */
const dirW = (d: V3): V3 => [v3.dot(d, EAST0), v3.dot(d, UP0), -v3.dot(d, NORTH0)];
/** World position of a place (depth in km below sea level). */
export const W = (la: number, lo: number, depth = 0): V3 => toW(ecef(la, lo, R - depth));
export const CEN: V3 = [0, -R, 0];

/** Local east / up / south unit vectors (world) at a place. */
export function enu(la: number, lo: number): { e: V3; u: V3; s: V3 } {
  const u = v3.norm(ecef(la, lo));
  const e = v3.norm([-u[1], u[0], 0]);
  const n = v3.cross(u, e);
  return { e: dirW(e), u: dirW(u), s: dirW(v3.mul(n, -1)) };
}

const ll = (k: 'JPARC_LATLON' | 'SK_LATLON' | 'HK_LATLON' | 'KNO_BISUL_LATLON' | 'KNO_BOHYUN_LATLON') => NU[k].value as readonly [number, number];
export const LL = { j: ll('JPARC_LATLON'), sk: ll('SK_LATLON'), hk: ll('HK_LATLON'), bisul: ll('KNO_BISUL_LATLON'), bohyun: ll('KNO_BOHYUN_LATLON') };
export const J = W(LL.j[0], LL.j[1]);

/** The J-PARC beam axis (world unit vector), from the fitted dip and azimuth. */
export const AXIS: V3 = (() => {
  const [dip, az] = NU.JPARC_BEAM_DIR_DEG.value as readonly [number, number];
  const f = enu(LL.j[0], LL.j[1]);
  const n = v3.mul(f.s, -1);
  const h = v3.add(v3.mul(f.e, Math.sin(az * D2R)), v3.mul(n, Math.cos(az * D2R)));
  return v3.norm(v3.add(v3.mul(h, Math.cos(dip * D2R)), v3.mul(f.u, -Math.sin(dip * D2R))));
})();
/** Where the axis leaves the ground again (world). */
export const AXIS_OUT: V3 = (() => {
  const rel = v3.sub(J, CEN);
  const b = 2 * v3.dot(rel, AXIS);
  const c = v3.dot(rel, rel) - R * R;
  const t = (-b + Math.sqrt(b * b - 4 * c)) / 2;
  return v3.add(J, v3.mul(AXIS, t));
})();
/** Off-axis angle (degrees) of a point seen from J-PARC. */
export const oaa = (p: V3) => Math.acos(Math.max(-1, Math.min(1, v3.dot(AXIS, v3.norm(v3.sub(p, J)))))) / D2R;
/** Deepest point of the straight path between two surface points (km). */
export const sagOf = (L: number) => R * (1 - Math.cos(Math.asin(L / (2 * R))));

// ------------------------------------------------------------------------------------------------ map lines

type LL2 = [number, number];
/** Mt. Baekdu (2,744 m), where the Yalu and Tumen rise; and the two border rivers, approximate (outline only, unlabelled). */
const BAEKDU: LL2 = [42.0, 128.06];
const RIVER_YALU: LL2[] = [[39.85, 124.35], [40.1, 124.45], [40.45, 124.95], [40.9, 125.9], [41.15, 126.3], [41.5, 126.6], [41.8, 126.9], [41.55, 127.5], [41.45, 128.1], [41.75, 128.15], BAEKDU];
const RIVER_TUMEN: LL2[] = [BAEKDU, [42.05, 128.6], [42.25, 129.2], [42.45, 129.7], [42.75, 129.85], [43.0, 129.98], [42.85, 130.25], [42.55, 130.4], [42.29, 130.7]];
/** Outlines, [lat, lon]; approximate (see header). The Korean peninsula is drawn whole, up to the Yalu (Amnok) and Tumen
 *  rivers and Mt. Baekdu: east coast from the Tumen mouth, round the south, west coast to the Yalu mouth, then the river
 *  border back through Baekdu. */
const COAST: { pts: LL2[]; closed: boolean }[] = [
  {
    closed: false,
    pts: [[42.29, 130.7], [41.78, 129.8], [41.25, 129.55], [40.7, 129.2], [40.3, 128.7], [39.95, 128.05], [39.75, 127.55], [39.3, 127.55], [39.1, 127.4], [38.85, 127.85], [38.6, 128.35], [38.2, 128.6], [37.75, 128.95], [37.45, 129.17], [37.0, 129.42], [36.4, 129.4], [36.03, 129.38], [36.08, 129.57], [35.55, 129.45], [35.1, 129.1], [35.05, 128.6], [34.85, 128.45], [34.95, 127.8], [34.7, 127.7], [34.6, 127.3], [34.5, 126.9], [34.3, 126.53], [34.8, 126.38], [35.3, 126.4], [35.6, 126.5], [35.98, 126.7], [36.3, 126.55], [36.75, 126.15], [36.95, 126.75], [37.45, 126.6], [37.7, 126.5],
      // west coast north of the Han estuary to the Yalu mouth
      [37.75, 126.1], [37.9, 125.6], [37.75, 125.25], [38.15, 124.75], [38.55, 125.05], [38.75, 125.35], [39.25, 125.35], [39.6, 125.25], [39.7, 124.75], [39.85, 124.35],
      // the Yalu (Amnok) upstream to Mt. Baekdu, then the Tumen down to the sea
      ...RIVER_YALU.slice(1), ...RIVER_TUMEN.slice(1)],
  },
  { closed: true, pts: [[33.55, 126.55], [33.45, 126.95], [33.25, 126.8], [33.2, 126.3], [33.35, 126.15]] },
  { closed: true, pts: [[34.7, 129.45], [34.4, 129.35], [34.1, 129.2], [34.2, 129.3], [34.65, 129.5]] },
  // Hokkaido, clockwise from Hakodate: Matsumae, Shakotan, Wakkanai / Cape Soya, Okhotsk coast, Shiretoko, Nemuro,
  // Kushiro, Cape Erimo, Tomakomai, Muroran, Uchiura Bay
  {
    closed: true,
    pts: [[41.77, 140.73], [41.43, 140.1], [41.87, 140.13], [42.45, 139.85], [42.7, 140.05], [42.98, 140.5], [43.37, 140.47], [43.2, 141.0], [43.25, 141.35], [43.85, 141.52], [44.88, 141.75], [45.42, 141.68], [45.52, 141.94], [44.93, 142.58], [44.35, 143.35], [44.02, 144.27], [43.9, 144.67], [44.35, 145.32], [44.02, 145.19], [43.65, 145.13], [43.38, 145.82], [43.03, 144.85], [42.98, 144.38], [42.6, 143.55], [41.93, 143.25], [42.15, 142.77], [42.63, 141.6], [42.32, 140.97], [42.52, 140.38], [42.1, 140.58], [41.8, 141.18]],
  },
  // Ulleungdo (Korea): about 10 km across, centre 37.50° N, 130.87° E
  { closed: true, pts: [[37.548, 130.82], [37.54, 130.9], [37.5, 130.925], [37.46, 130.89], [37.465, 130.83], [37.5, 130.8]] },
  {
    closed: true,
    pts: [[33.95, 130.92], [34.4, 131.4], [34.7, 131.85], [35.15, 132.5], [35.55, 133.1], [35.5, 133.7], [35.53, 134.2], [35.65, 134.9], [35.75, 135.2], [35.5, 135.4], [35.65, 135.95], [35.65, 136.07], [36.2, 136.15], [36.6, 136.6], [37.0, 136.75], [37.5, 137.35], [37.05, 137.0], [36.8, 137.2], [37.05, 137.85], [37.35, 138.5], [37.92, 139.05], [38.45, 139.4], [38.9, 139.82], [39.7, 140.05], [39.95, 139.72], [40.55, 139.95], [41.0, 140.25], [41.25, 140.35], [40.85, 140.72], [41.15, 140.85], [41.5, 140.92], [41.43, 141.45], [40.95, 141.4], [40.5, 141.55], [39.65, 141.98], [39.0, 141.75], [38.3, 141.05], [37.8, 140.95], [37.05, 140.9], [36.45, 140.62], [35.75, 140.85], [35.1, 140.1], [34.9, 139.85], [35.6, 139.95], [35.45, 139.65], [35.2, 139.65], [35.3, 139.4], [34.6, 138.85], [35.1, 138.85], [34.6, 138.22], [34.7, 137.7], [34.6, 137.0], [35.05, 136.85], [34.5, 136.85], [34.25, 136.9], [33.45, 135.77], [33.7, 135.35], [34.2, 135.15], [34.65, 135.4], [34.7, 135.2], [34.8, 134.6], [34.6, 133.9], [34.4, 133.3], [34.35, 132.45], [34.05, 131.85], [33.95, 131.25]],
  },
  { closed: true, pts: [[34.35, 134.05], [34.25, 134.65], [33.9, 134.7], [33.25, 134.18], [33.55, 133.55], [32.72, 133.02], [33.2, 132.5], [33.85, 132.75], [34.05, 133.0]] },
  { closed: true, pts: [[33.95, 130.95], [33.6, 130.4], [33.5, 129.85], [33.15, 129.7], [32.75, 129.85], [32.6, 130.15], [32.8, 130.6], [32.2, 130.2], [31.6, 130.25], [31.2, 130.6], [31.35, 131.35], [31.9, 131.45], [32.6, 131.7], [33.25, 131.7], [33.65, 131.55]] },
];

/** Korean islands in the East Sea labelled on the map: Ulleungdo (72.9 km²) and Dokdo (two islets, 0.19 km², 87 km
 *  east-southeast of Ulleungdo), lat/lon of their centres. */
export const ISLANDS = { ulleung: [37.5, 130.865] as const, dokdo: [37.2417, 131.8647] as const };

export function coastSegs(): number[] {
  const out: number[] = [];
  for (const c of COAST) {
    const p = c.closed ? [...c.pts, c.pts[0]] : c.pts;
    for (let i = 1; i < p.length; i++) {
      // subdivide so long segments follow the curvature
      const a = p[i - 1];
      const b = p[i];
      for (let k = 0; k < 4; k++) out.push(...W(a[0] + ((b[0] - a[0]) * k) / 4, a[1] + ((b[1] - a[1]) * k) / 4), ...W(a[0] + ((b[0] - a[0]) * (k + 1)) / 4, a[1] + ((b[1] - a[1]) * (k + 1)) / 4));
    }
  }
  return out;
}

/** Map region: centred on the middle of the beam path from J-PARC to Korea (36.2° N 134.5° E for Bisul, 36.5° N 134.8° E
 *  for Bohyun), wide enough for Kyushu to Hokkaido and the whole Korean peninsula. */
export const MAP_C: LL2 = [36.3, 134.6];
const MAP_HALF: LL2 = [10, 12]; // degrees of latitude / longitude either side of the centre
/** The map's border and lines of latitude / longitude every `step` degrees inside it. */
export function graticuleSegs(step = 2): number[] {
  const out: number[] = [];
  const [la0, la1] = [MAP_C[0] - MAP_HALF[0], MAP_C[0] + MAP_HALF[0]];
  const [lo0, lo1] = [MAP_C[1] - MAP_HALF[1], MAP_C[1] + MAP_HALF[1]];
  const lats = [la0, la1];
  const lons = [lo0, lo1];
  for (let la = Math.ceil(la0 / step) * step; la < la1; la += step) lats.push(la);
  for (let lo = Math.ceil(lo0 / step) * step; lo < lo1; lo += step) lons.push(lo);
  const d = 0.5;
  for (const la of lats) for (let lo = lo0; lo < lo1 - 1e-9; lo += d) out.push(...W(la, lo), ...W(la, Math.min(lo1, lo + d)));
  for (const lo of lons) for (let la = la0; la < la1 - 1e-9; la += d) out.push(...W(la, lo), ...W(Math.min(la1, la + d), lo));
  return out;
}

/** Contour lines of the off-axis angle on the ground (marching squares on a 0.1° grid), one segment list per level. */
export function oaaContours(levels: number[]): number[][] {
  const la0 = 31;
  const lo0 = 124;
  const n = 110;
  const m = 180;
  const st = 0.1;
  const f = new Float32Array((n + 1) * (m + 1));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) f[i * (m + 1) + j] = oaa(W(la0 + i * st, lo0 + j * st));
  return levels.map((lv) => {
    const out: number[] = [];
    const P = (i: number, j: number, i2: number, j2: number): [number, number] => {
      const a = f[i * (m + 1) + j];
      const b = f[i2 * (m + 1) + j2];
      const t = (lv - a) / (b - a);
      return [la0 + (i + (i2 - i) * t) * st, lo0 + (j + (j2 - j) * t) * st];
    };
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const v = [f[i * (m + 1) + j], f[i * (m + 1) + j + 1], f[(i + 1) * (m + 1) + j + 1], f[(i + 1) * (m + 1) + j]].map((x) => x > lv);
        const pts: [number, number][] = [];
        const e: [number, number, number, number][] = [[i, j, i, j + 1], [i, j + 1, i + 1, j + 1], [i + 1, j + 1, i + 1, j], [i + 1, j, i, j]];
        for (let k = 0; k < 4; k++) if (v[k] !== v[(k + 1) % 4]) pts.push(P(...e[k]));
        for (let k = 0; k + 1 < pts.length; k += 2) out.push(...W(pts[k][0], pts[k][1]), ...W(pts[k + 1][0], pts[k + 1][1]));
      }
    return out;
  });
}

// ------------------------------------------------------------------------------------------------ the site (metres)

export const [HK_D, HK_H] = NU.HYPERK_TANK_M.value as readonly [number, number];
export const [SK_D, SK_H] = NU.SUPERK_TANK_M.value as readonly [number, number];
export const OVER = 1000; // m of rock above the tank top (both candidate sites in the study)
export const ID_R = HK_D / 2 - 1.5;
export const ID_H2 = HK_H / 2 - 1.5;

export interface SiteSpec {
  peak: number; // m above sea level
  tunnel: number; // m
}
export const SITE: Record<'bisul' | 'bohyun', SiteSpec> = {
  bisul: { peak: 1084, tunnel: 2800 },
  bohyun: { peak: 1124, tunnel: 3900 },
};
/** Tank centre height above sea level for a site. */
export const tankY = (s: SiteSpec) => s.peak - OVER - HK_H / 2;
/** Schematic mountain: smooth peak, base level 150 m. */
const hill = (s: SiteSpec, x: number, z: number) => 150 + (s.peak - 150) * Math.exp(-(x * x + z * z * 1.8) / (2 * 1500 * 1500));

/** Cylinder edges (rings + vertical lines) of radius r, from y0 to y1, centred at (cx, cz). */
export function cylEdges(cx: number, cz: number, r: number, y0: number, y1: number, nv = 16): number[] {
  const out: number[] = [...circlePts([cx, y0, cz], [1, 0, 0], [0, 0, 1], r, 64), ...circlePts([cx, y1, cz], [1, 0, 0], [0, 0, 1], r, 64)];
  for (let k = 0; k < nv; k++) {
    const a = (k / nv) * Math.PI * 2;
    out.push(cx + r * Math.cos(a), y0, cz + r * Math.sin(a), cx + r * Math.cos(a), y1, cz + r * Math.sin(a));
  }
  return out;
}

export interface SiteParts {
  group: THREE_NS.Group;
  /** The mountain wireframe and tunnel (rebuilt for each site). */
  setSite(s: SiteSpec): void;
  tank: THREE_NS.Group;
  sk: THREE_NS.LineSegments;
}

export function buildSite(T: T3, c: { fg: THREE_NS.Color; accent: THREE_NS.Color; accent2: THREE_NS.Color }, dark: boolean): SiteParts {
  const g = new T.Group();
  const gm = new T.Group();
  g.add(gm);
  const tank = new T.Group();
  g.add(tank);
  tank.add(segs(T, cylEdges(0, 0, HK_D / 2, -HK_H / 2, HK_H / 2, 24), c.accent, 0.95));
  const sk = segs(T, cylEdges(HK_D / 2 + 12 + SK_D / 2, 0, SK_D / 2, -HK_H / 2, -HK_H / 2 + SK_H, 12), c.fg, 0.6);
  tank.add(sk);
  // cavern dome above the tank (schematic)
  const dome: number[] = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI;
    const p: V3[] = [];
    for (let i = 0; i <= 12; i++) {
      const b = (i / 12) * Math.PI;
      p.push([Math.cos(b) * (HK_D / 2 + 2) * Math.cos(a), HK_H / 2 + Math.sin(b) * 14, Math.cos(b) * (HK_D / 2 + 2) * Math.sin(a)]);
    }
    for (let i = 1; i < p.length; i++) dome.push(...p[i - 1], ...p[i]);
  }
  tank.add(segs(T, dome, c.fg, 0.3));
  const setSite = (s: SiteSpec) => {
    gm.children.slice().forEach((o) => {
      gm.remove(o);
      (o as THREE_NS.LineSegments).geometry.dispose();
      ((o as THREE_NS.LineSegments).material as THREE_NS.Material).dispose();
    });
    const p: number[] = [];
    const X = 4200;
    const st = 300;
    for (let z = -X; z <= X; z += st) for (let x = -X; x < X; x += st / 2) p.push(x, hill(s, x, z), z, x + st / 2, hill(s, x + st / 2, z), z);
    for (let x = -X; x <= X; x += st) for (let z = -X; z < X; z += st / 2) p.push(x, hill(s, x, z), z, x, hill(s, x, z + st / 2), z + st / 2);
    gm.add(segs(T, p, c.fg, dark ? 0.2 : 0.16));
    // vertical cut through the summit (x–y plane): the rock profile above the cavern
    const prof: number[] = [];
    for (let x = -X; x < X; x += 50) prof.push(x, hill(s, x, 0), 0, x + 50, hill(s, x + 50, 0), 0);
    gm.add(segs(T, prof, c.fg, 0.75));
    // overburden ruler from the summit to the tank top
    const ty = tankY(s) + HK_H / 2;
    gm.add(segs(T, [0, s.peak, 0, 0, ty, 0, -60, ty, 0, 60, ty, 0, -60, s.peak, 0, 60, s.peak, 0], c.fg, 0.7));
    // access tunnel: a slightly inclined straight drift from a portal at the foot of the mountain to the cavern
    const yC = tankY(s) + HK_H / 2 + 6;
    const ang = Math.asin(Math.min(0.12, Math.max(0, (hill(s, 0, s.tunnel) - yC) / s.tunnel)));
    const zP = s.tunnel * Math.cos(ang);
    gm.add(segs(T, [0, yC, HK_D / 2, 0, yC + s.tunnel * Math.sin(ang), zP], c.accent2, 0.9));
    tank.position.set(0, tankY(s), 0);
  };
  return { group: g, setSite, tank, sk };
}

/** PMT positions on the inner-detector wall (barrel + caps), with inward normals; pitch chosen for about `n` discs. */
export function pmtWall(n: number): { p: V3; nrm: V3 }[] {
  const area = 2 * Math.PI * ID_R * 2 * ID_H2 + 2 * Math.PI * ID_R * ID_R;
  const pitch = Math.sqrt(area / n);
  const out: { p: V3; nrm: V3 }[] = [];
  const nPhi = Math.round((2 * Math.PI * ID_R) / pitch);
  const nZ = Math.round((2 * ID_H2) / pitch);
  for (let i = 0; i < nPhi; i++)
    for (let k = 0; k < nZ; k++) {
      const a = ((i + (k % 2) * 0.5) / nPhi) * Math.PI * 2;
      out.push({ p: [ID_R * Math.cos(a), -ID_H2 + (k + 0.5) * (2 * ID_H2) / nZ, ID_R * Math.sin(a)], nrm: [-Math.cos(a), 0, -Math.sin(a)] });
    }
  for (const y of [-ID_H2, ID_H2])
    for (let r = pitch / 2; r < ID_R - pitch / 3; r += pitch) {
      const m = Math.max(1, Math.round((2 * Math.PI * r) / pitch));
      for (let i = 0; i < m; i++) {
        const a = (i / m) * Math.PI * 2;
        out.push({ p: [r * Math.cos(a), y, r * Math.sin(a)], nrm: [0, -Math.sign(y), 0] });
      }
    }
  return out;
}
