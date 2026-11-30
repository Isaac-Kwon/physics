/**
 * Private helper of dm.darkside (wave 11): DarkSide-20k and DarkSide-50 geometry as three.js objects. Not registered.
 * Units: metres, y up. Numbers from src/data/dark-matter.ts (DS20K_*, DS50_*), with these drawing choices:
 *  - TPC: regular octagonal prism, inscribed diameter 3.5 m, 3.48 m from gate to cathode. Vertices at AZ0 + k pi/4, so the
 *    two faces either side of AZ0 are cut away (the reader looks in there). Gd-loaded acrylic walls 15 cm thick.
 *  - Optical planes: the 264 squares of a 20 cm grid (aligned with four of the octagon faces) closest to the axis in the
 *    octagon metric, top and bottom. Real PDU arrangement approximate. Each PDU is coloured as one unit (it has 4 channels).
 *    Top plane 4 cm above the anode, bottom plane 4 cm below the cathode (approximate; acrylic lids not drawn).
 *  - Liquid surface 3 mm above the gate (approximate), gas pocket 7 mm (real).
 *  - Stainless-steel vessel holding TPC + inner veto: drawn as a 4.6 m x 4.6 m cylinder, sized so that the argon around the
 *    TPC is ~32 t (the vessel dimensions were not found in the sources). 7 cm plastic shield around it.
 *  - 120 inner veto PDUs on the barrel (8 faces x 3 x 5) looking out; 32 outer veto PDUs on the shield (4 rings of 8).
 *  - Membrane cryostat: ~600 m^3 inside, drawn as an 8.4 m cube (membrane) inside a 10 m cube (80 cm insulation + steel
 *    frame). Its real proportions were not found; the shape is a stand-in.
 *  - DarkSide-50 (for the scale comparison, placed 12 m to the side): water tank 11 m x 10 m, scintillator sphere 4 m,
 *    TPC 35.6 cm x 35.6 cm with 19 + 19 three-inch PMTs (hexagonal, 7.6 cm pitch, approximate).
 */
import type * as THREE_NS from 'three';
import { DM } from '../../data/dark-matter';
import { segs, arc } from './_dm7-common';

type T3 = typeof THREE_NS;
const num = (k: keyof typeof DM) => DM[k].value as number;
const two = (k: keyof typeof DM) => DM[k].value as readonly [number, number];

export const AZ0 = 0.5;
export const APO = two('DS20K_TPC_M')[0] / 2;
export const LD = two('DS20K_TPC_M')[1];
export const RC = APO / Math.cos(Math.PI / 8); // octagon circumradius
export const YG = LD / 2;
export const YC = -LD / 2;
export const YS = YG + 0.003;
export const YA = YS + num('DS20K_GAS_POCKET_MM') / 1000;
export const YGAS = (YS + YA) / 2;
export const YT = YA + 0.04;
export const YB = YC - 0.04;
export const WALL = num('DS20K_GD_PMMA_CM') / 100;
export const VES_R = 2.3;
export const VES_H = 4.6;
export const SHIELD = num('DS20K_PLASTIC_SHIELD_CM') / 100;
export const CRYO_IN = 8.4;
export const CRYO_OUT = 10;
export const PDU = num('DS20K_PDU_CM') / 100;
export const N_PDU = num('DS20K_PDU_PER_PLANE');
export const DS50_X = 12;
export const DS50_R = two('DS50_TPC_M')[0] / 2;
export const DS50_H = two('DS50_TPC_M')[1];
export const DS50_LSV_R = two('DS50_LSV')[0] / 2;
export const [DS50_WCV_D, DS50_WCV_H] = two('DS50_WCV');

const ROT = AZ0 - Math.PI / 8;
/** Octagon-local (u, v) -> world (x, z). In local coordinates the faces are normal to u, v and the diagonals. */
export const toWorld = (u: number, v: number): [number, number] => [u * Math.cos(ROT) + v * Math.sin(ROT), v * Math.cos(ROT) - u * Math.sin(ROT)];
export const toLocal = (x: number, z: number): [number, number] => [x * Math.cos(ROT) - z * Math.sin(ROT), x * Math.sin(ROT) + z * Math.cos(ROT)];
/** Octagon "radius": inside the octagon of apothem a when octNorm <= a. */
export const octNorm = (u: number, v: number) => Math.max(Math.abs(u), Math.abs(v), (Math.abs(u) + Math.abs(v)) / Math.SQRT2);

/** PDU centres (world x, z) of one optical plane. */
export function pduSites(): [number, number][] {
  const out: { u: number; v: number; n: number }[] = [];
  for (let i = -12; i < 12; i++)
    for (let j = -12; j < 12; j++) {
      const u = (i + 0.5) * PDU;
      const v = (j + 0.5) * PDU;
      out.push({ u, v, n: octNorm(u, v) + 1e-6 * (i * 31 + j) });
    }
  out.sort((a, b) => a.n - b.n);
  return out.slice(0, N_PDU).map((p) => toWorld(p.u, p.v));
}

export interface VPdu {
  p: [number, number, number];
  n: [number, number, number];
}
/** 120 inner veto PDUs on the outside of the Gd-acrylic barrel (looking out into the inner veto). */
export function innerVetoSites(): VPdu[] {
  const out: VPdu[] = [];
  const r = APO + WALL + 0.01;
  for (let f = 0; f < 8; f++) {
    const a = AZ0 + Math.PI / 8 + (f * Math.PI) / 4; // face normal
    const nx = Math.sin(a);
    const nz = Math.cos(a);
    const tx = Math.cos(a);
    const tz = -Math.sin(a);
    for (let c = -1; c <= 1; c++)
      for (let k = 0; k < 5; k++) {
        const y = -1.6 + k * 0.8;
        out.push({ p: [r * nx + c * 0.45 * tx, y, r * nz + c * 0.45 * tz], n: [nx, 0, nz] });
      }
  }
  return out;
}
/** 32 outer veto PDUs on the plastic shield (looking out into the atmospheric argon). */
export function outerVetoSites(): VPdu[] {
  const out: VPdu[] = [];
  const r = VES_R + SHIELD + 0.01;
  for (let k = 0; k < 4; k++)
    for (let j = 0; j < 8; j++) {
      const a = ((j + (k % 2) * 0.5) / 8) * Math.PI * 2 + AZ0;
      out.push({ p: [r * Math.sin(a), -1.65 + k * 1.1, r * Math.cos(a)], n: [Math.sin(a), 0, Math.cos(a)] });
    }
  return out;
}

/** Octagon outline at height y (world), apothem a. Cut faces (the two beside AZ0) skipped when cut = true. */
export function octRing(out: number[], a: number, y: number, cut: boolean) {
  const rc = a / Math.cos(Math.PI / 8);
  for (let k = 0; k < 8; k++) {
    if (cut && (k === 7 || k === 0)) continue; // faces between vertices 7-0 and 0-1 face the reader
    const t0 = AZ0 + (k * Math.PI) / 4;
    const t1 = t0 + Math.PI / 4;
    out.push(rc * Math.sin(t0), y, rc * Math.cos(t0), rc * Math.sin(t1), y, rc * Math.cos(t1));
  }
}
/** Octagonal prism mesh (open) with the two reader-facing faces cut. */
export function octPrism(T: T3, a: number, y0: number, y1: number, mat: THREE_NS.Material, cut = true) {
  const rc = a / Math.cos(Math.PI / 8);
  const g = cut ? new T.CylinderGeometry(rc, rc, y1 - y0, 6, 1, true, AZ0 + Math.PI / 4, 1.5 * Math.PI) : new T.CylinderGeometry(rc, rc, y1 - y0, 8, 1, true, AZ0, 2 * Math.PI);
  const m = new T.Mesh(g, mat);
  m.position.y = (y0 + y1) / 2;
  return m;
}

/** Box wireframe (12 edges), centred at the origin. */
export function boxEdges(out: number[], s: number, h = s, cx = 0) {
  const a = s / 2;
  const b = h / 2;
  const c: [number, number, number][] = [];
  for (const x of [-a, a]) for (const y of [-b, b]) for (const z of [-a, a]) c.push([cx + x, y, z]);
  const e = [
    [0, 1], [2, 3], [4, 5], [6, 7],
    [0, 2], [1, 3], [4, 6], [5, 7],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  for (const [i, j] of e) out.push(...c[i], ...c[j]);
}

export interface Mats {
  line(col: THREE_NS.Color, op: number): THREE_NS.LineBasicMaterial;
  fill(col: THREE_NS.Color, op: number, side?: THREE_NS.Side): THREE_NS.MeshBasicMaterial;
}

/** DarkSide-50 group: water tank, scintillator sphere, TPC with PMTs. */
export function buildDs50(T: T3, mats: Mats, c: { fg: THREE_NS.Color; accent2: THREE_NS.Color; mix(k: number): THREE_NS.Color }, dark: boolean) {
  const g = new T.Group();
  g.position.x = DS50_X;
  const lines: THREE_NS.LineBasicMaterial[] = [];
  const fills: THREE_NS.MeshBasicMaterial[] = [];
  const wl = mats.line(c.mix(0.5), 0.5);
  lines.push(wl);
  const pts: number[] = [];
  const R = DS50_WCV_D / 2;
  for (const y of [DS50_WCV_H / 2, -DS50_WCV_H / 2]) arc(pts, R, y, 0, Math.PI * 2, 64);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    pts.push(R * Math.sin(a), DS50_WCV_H / 2, R * Math.cos(a), R * Math.sin(a), -DS50_WCV_H / 2, R * Math.cos(a));
  }
  g.add(segs(T, pts, wl));
  // sphere: latitude and longitude lines
  const sl = mats.line(c.mix(0.55), 0.55);
  lines.push(sl);
  const sp: number[] = [];
  for (let k = 1; k < 8; k++) {
    const th = (k / 8) * Math.PI;
    arc(sp, DS50_LSV_R * Math.sin(th), DS50_LSV_R * Math.cos(th), 0, Math.PI * 2, 40);
  }
  for (let j = 0; j < 8; j++) {
    const ph = (j / 8) * Math.PI;
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const b = ((i + 1) / 32) * Math.PI * 2;
      sp.push(
        DS50_LSV_R * Math.sin(a) * Math.sin(ph), DS50_LSV_R * Math.cos(a), DS50_LSV_R * Math.sin(a) * Math.cos(ph),
        DS50_LSV_R * Math.sin(b) * Math.sin(ph), DS50_LSV_R * Math.cos(b), DS50_LSV_R * Math.sin(b) * Math.cos(ph),
      );
    }
  }
  g.add(segs(T, sp, sl));
  const sf = mats.fill(c.mix(0.5), dark ? 0.05 : 0.05);
  fills.push(sf);
  g.add(new T.Mesh(new T.SphereGeometry(DS50_LSV_R, 32, 16), sf));
  // TPC
  const tf = mats.fill(c.accent2.clone(), dark ? 0.35 : 0.25);
  fills.push(tf);
  const tpc = new T.Mesh(new T.CylinderGeometry(DS50_R, DS50_R, DS50_H, 24, 1, true), tf);
  g.add(tpc);
  const tl = mats.line(c.fg.clone(), 0.7);
  lines.push(tl);
  const tp: number[] = [];
  for (const y of [DS50_H / 2, -DS50_H / 2]) arc(tp, DS50_R, y, 0, Math.PI * 2, 32);
  g.add(segs(T, tp, tl));
  // 19 + 19 PMTs
  const sites: [number, number][] = [[0, 0]];
  const P = 0.076;
  for (let ring = 1; ring <= 2; ring++)
    for (let s = 0; s < 6 * ring; s++) {
      const side = Math.floor(s / ring);
      const k = s % ring;
      const a0 = (side * Math.PI) / 3;
      const a1 = ((side + 1) * Math.PI) / 3;
      const x = ring * P * Math.cos(a0) + k * P * (Math.cos(a1) - Math.cos(a0));
      const z = ring * P * Math.sin(a0) + k * P * (Math.sin(a1) - Math.sin(a0));
      sites.push([x, z]);
    }
  const pm = new T.InstancedMesh(new T.CylinderGeometry(0.036, 0.036, 0.1, 10), mats.fill(c.mix(dark ? 0.35 : 0.45), 0.9), sites.length * 2);
  fills.push(pm.material as THREE_NS.MeshBasicMaterial);
  const m4 = new T.Matrix4();
  sites.forEach(([x, z], i) => {
    m4.makeTranslation(x, DS50_H / 2 + 0.06, z);
    pm.setMatrixAt(2 * i, m4);
    m4.makeTranslation(x, -DS50_H / 2 - 0.06, z);
    pm.setMatrixAt(2 * i + 1, m4);
  });
  pm.frustumCulled = false;
  g.add(pm);
  return { g, lines, fills };
}
