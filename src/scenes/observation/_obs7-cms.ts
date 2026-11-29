/**
 * CMS detector geometry for obs.event (wave 7). All lengths in metres, beam along z, x to the right, y up.
 * Design values (approximate, rounded; simplified boxes where the real detector is segmented):
 *   field            B = 3.8 T in the solenoid bore, about -1.8 T in the iron return yoke (CMS Physics TDR vol. I, 2006)
 *   beam pipe        outer radius 22.5 mm (beryllium section)                      (CMS Phase-1 pixel TDR, 2012)
 *   pixel barrel     4 layers at r = 2.9, 6.8, 10.9, 16.0 cm, |z| < 26.5 cm        (Phase-1 pixel TDR)
 *   pixel end discs  3 per side at |z| = 34.5, 46.5, 61.5 cm, r = 4.5 to 16.1 cm   (Phase-1 pixel TDR)
 *   strip barrel     TIB 4 layers r = 25.5 to 49.8 cm, |z| < 70 cm; TOB 6 layers r = 60.8 to 108 cm, |z| < 118 cm
 *   tracker envelope r < 1.1 m, |z| < 2.7 m (strip end caps TID/TEC fill the ends)  (CMS Tracker TDR, 1998)
 *   ECAL (PbWO4)     barrel r = 1.29 to 1.52 m, |z| < 3.045 m (|eta| < 1.479); end caps z = 3.154 to 3.40 m, r = 0.31 to 1.7 m
 *   HCAL (brass)     barrel r = 1.81 to 2.95 m, |z| < 3.9 m; end caps z = 3.9 to 5.6 m, r = 0.4 to 2.95 m (boxes: no wedge detail)
 *   solenoid         coil r = 2.95 to 3.4 m, |z| < 6.25 m (12.5 m long)
 *   iron yoke        5 barrel wheels of 2.5 m (|z| < 6.25 m), out to r = 7.4 m; end caps out to |z| = 10.8 m (21.6 m in all)
 *   muon stations    barrel MB1-4 at r = 4.0, 4.9, 5.9, 7.0 m; end cap ME1-4 at |z| = 6.4, 7.6, 8.9, 10.2 m (CMS muon TDR, 1997)
 * A quarter (x > 0, y > 0) of every shell is cut away so the event inside can be seen.
 */
import * as THREE from 'three';

export const DET = {
  B: 3.8,
  B_RETURN: -1.8,
  BP_R: 0.0225,
  PIX_R: [0.029, 0.068, 0.109, 0.16],
  PIX_HZ: 0.265,
  PIX_DISC_Z: [0.345, 0.465, 0.615],
  PIX_DISC_R: [0.045, 0.161],
  TIB_R: [0.255, 0.339, 0.419, 0.498],
  TIB_HZ: 0.7,
  TOB_R: [0.608, 0.692, 0.78, 0.868, 0.965, 1.08],
  TOB_HZ: 1.18,
  TRK_R: 1.1,
  TRK_HZ: 2.7,
  ECAL_RI: 1.29,
  ECAL_RO: 1.52,
  ECAL_HZ: 3.045,
  EE_ZI: 3.154,
  EE_ZO: 3.4,
  EE_RI: 0.31,
  EE_RO: 1.7,
  HB_RI: 1.81,
  HB_RO: 2.95,
  HB_HZ: 3.9,
  HE_ZI: 3.9,
  HE_ZO: 5.6,
  HE_RI: 0.4,
  COIL_RI: 2.95,
  COIL_RO: 3.4,
  COIL_HZ: 6.25,
  MB_R: [4.0, 4.9, 5.9, 7.0],
  MB_T: 0.3,
  ME_Z: [6.4, 7.6, 8.9, 10.2],
  ME_RI: 0.8,
  ME_RO: 7.0,
  YOKE_R: [
    [4.15, 4.75],
    [5.05, 5.75],
    [6.05, 6.85],
    [7.1, 7.4],
  ] as [number, number][],
  YOKE_HZ: 6.25,
  YOKE_ZMAX: 10.8,
  WHEEL: 2.5,
} as const;
export const TRACKER_LAYERS: { r: number; hz: number }[] = [
  ...DET.PIX_R.map((r) => ({ r, hz: DET.PIX_HZ })),
  ...DET.TIB_R.map((r) => ({ r, hz: DET.TIB_HZ })),
  ...DET.TOB_R.map((r) => ({ r, hz: DET.TOB_HZ })),
];
export const DET_LENGTH = 2 * DET.YOKE_ZMAX;
export const DET_DIAMETER = 2 * 7.4;

export type LayerId = 'tracker' | 'ecal' | 'hcal' | 'coil' | 'muon';
export type LayerMode = 'all' | 'calo' | 'tracker';

// the removed quarter: phi in [0, pi/2]
const A0 = Math.PI / 2;
const A1 = Math.PI * 2;

interface Acc {
  tri: number[];
  ln: number[];
}
const newAcc = (): Acc => ({ tri: [], ln: [] });
const P = (r: number, a: number, z: number): [number, number, number] => [r * Math.cos(a), r * Math.sin(a), z];

function arc(acc: Acc, r: number, z: number, n: number) {
  for (let i = 0; i < n; i++) {
    const a = A0 + ((A1 - A0) * i) / n;
    const b = A0 + ((A1 - A0) * (i + 1)) / n;
    acc.ln.push(...P(r, a, z), ...P(r, b, z));
  }
}
function quad(acc: Acc, p: number[][]) {
  acc.tri.push(...p[0], ...p[1], ...p[2], ...p[0], ...p[2], ...p[3]);
}
/** Cylinder side from z0 to z1 (fill) and `m` longitudinal edge lines. */
function side(acc: Acc, r: number, z0: number, z1: number, n: number, m: number, fill = true) {
  if (fill)
    for (let i = 0; i < n; i++) {
      const a = A0 + ((A1 - A0) * i) / n;
      const b = A0 + ((A1 - A0) * (i + 1)) / n;
      quad(acc, [P(r, a, z0), P(r, b, z0), P(r, b, z1), P(r, a, z1)]);
    }
  for (let i = 0; m > 0 && i <= m; i++) {
    const a = A0 + ((A1 - A0) * i) / m;
    acc.ln.push(...P(r, a, z0), ...P(r, a, z1));
  }
}
function annulus(acc: Acc, ri: number, ro: number, z: number, n: number, fill = true) {
  if (fill)
    for (let i = 0; i < n; i++) {
      const a = A0 + ((A1 - A0) * i) / n;
      const b = A0 + ((A1 - A0) * (i + 1)) / n;
      quad(acc, [P(ri, a, z), P(ro, a, z), P(ro, b, z), P(ri, b, z)]);
    }
  arc(acc, ro, z, n);
  if (ri > 0.01) arc(acc, ri, z, n);
  for (const a of [A0, A1]) acc.ln.push(...P(ri, a, z), ...P(ro, a, z));
}
/** Barrel-type shell: radii ri..ro, z from -hz to hz (or z0..z1 for end caps). */
function shell(acc: Acc, ri: number, ro: number, z0: number, z1: number, n: number, m: number) {
  side(acc, ro, z0, z1, n, m);
  if (ri > 0.01) side(acc, ri, z0, z1, n, 4, true);
  annulus(acc, ri, ro, z0, n);
  annulus(acc, ri, ro, z1, n);
}
function wire(acc: Acc, r: number, hz: number, n: number, m: number) {
  side(acc, r, -hz, hz, n, m, false);
  arc(acc, r, -hz, n);
  arc(acc, r, hz, n);
}

export interface Detector {
  root: THREE.Group;
  groups: Record<LayerId, THREE.Group>;
  setMode(m: LayerMode): void;
  /** 0 = overview, 1 = zoomed into the pixel region: all shells except the thin tracker layers fade out */
  setZoom(z: number): void;
  /** 1 = normal; < 1 fades every shell except the muon system (pair state) */
  setFocus(f: number): void;
}

export function buildDetector(c: { fg: THREE.Color; mix(k: number): THREE.Color }, dark: boolean, quality: number): Detector {
  const n = quality < 0.5 ? 40 : 64;
  const root = new THREE.Group();
  const groups = {} as Record<LayerId, THREE.Group>;
  const fillOp = dark ? 0.014 : 0.01;
  const edgeCol = c.mix(dark ? 0.4 : 0.45);
  const mats: { m: THREE.Material & { opacity: number }; base: number; keep: boolean; id: LayerId }[] = [];
  const mk = (id: LayerId, acc: Acc, fillMul: number, edgeMul = 1) => {
    const g = new THREE.Group();
    if (acc.tri.length) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(acc.tri, 3));
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: fillOp * fillMul, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = 1;
      g.add(m);
      mats.push({ m: m.material as THREE.MeshBasicMaterial, base: fillOp * fillMul, keep: false, id });
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(acc.ln, 3));
    const l = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: edgeCol, transparent: true, opacity: 0.6 * edgeMul, depthWrite: false }));
    l.renderOrder = 2;
    g.add(l);
    mats.push({ m: l.material as THREE.LineBasicMaterial, base: 0.6 * edgeMul, keep: id === 'tracker', id });
    groups[id] = g;
    root.add(g);
  };

  // tracker: beam pipe, 14 barrel layers (wire), pixel discs, envelope
  const tr = newAcc();
  for (const L of TRACKER_LAYERS) wire(tr, L.r, L.hz, 24, 6);
  for (const z of DET.PIX_DISC_Z) for (const s of [1, -1]) annulus(tr, DET.PIX_DISC_R[0], DET.PIX_DISC_R[1], s * z, 12, false);
  shell(tr, 0, DET.TRK_R, -DET.TRK_HZ, DET.TRK_HZ, n, 12);
  // beam pipe: full circles, not cut (a thin line pair)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    tr.ln.push(...P(DET.BP_R, a, -DET.YOKE_ZMAX), ...P(DET.BP_R, a, DET.YOKE_ZMAX));
  }
  mk('tracker', tr, 0.5);

  const ec = newAcc();
  shell(ec, DET.ECAL_RI, DET.ECAL_RO, -DET.ECAL_HZ, DET.ECAL_HZ, n, 12);
  for (const s of [1, -1]) shell(ec, DET.EE_RI, DET.EE_RO, s * DET.EE_ZI, s * DET.EE_ZO, n, 8);
  mk('ecal', ec, 1);

  const hc = newAcc();
  shell(hc, DET.HB_RI, DET.HB_RO, -DET.HB_HZ, DET.HB_HZ, n, 12);
  for (const s of [1, -1]) shell(hc, DET.HE_RI, DET.HB_RO, s * DET.HE_ZI, s * DET.HE_ZO, n, 8);
  mk('hcal', hc, 1);

  const co = newAcc();
  shell(co, DET.COIL_RI, DET.COIL_RO, -DET.COIL_HZ, DET.COIL_HZ, n, 12);
  mk('coil', co, 1);

  // muon system: iron plates, chamber stations, wheel rings, end-cap stations
  const mu = newAcc();
  for (const [ri, ro] of DET.YOKE_R) {
    side(mu, ro, -DET.YOKE_HZ, DET.YOKE_HZ, n, 0, true);
    arc(mu, ro, -DET.YOKE_HZ, n);
    arc(mu, ro, DET.YOKE_HZ, n);
    if (ri > 4) side(mu, ri, -DET.YOKE_HZ, DET.YOKE_HZ, n, 0, true);
  }
  for (const r of DET.MB_R) shell(mu, r - DET.MB_T / 2, r + DET.MB_T / 2, -DET.YOKE_HZ, DET.YOKE_HZ, n, 12);
  for (let w = -2; w <= 3; w++) arc(mu, 7.4, -DET.YOKE_HZ + (w + 2) * DET.WHEEL, n);
  for (const z of DET.ME_Z) for (const s of [1, -1]) annulus(mu, DET.ME_RI, DET.ME_RO, s * z, n, false);
  annulus(mu, 0.5, 7.4, DET.YOKE_ZMAX, n, false);
  annulus(mu, 0.5, 7.4, -DET.YOKE_ZMAX, n, false);
  mk('muon', mu, 0.5, 0.7);

  let zoom = 0;
  let focus = 1;
  const paint = () => {
    for (const o of mats) o.m.opacity = o.base * (o.keep ? 1 - 0.6 * zoom : 1 - zoom) * (o.keep ? focus * (1 - zoom) + 0.18 * zoom : o.id === 'muon' ? 1 + (1 - focus) * 0.8 : focus);
  };
  const vis: Record<LayerId, boolean> = { tracker: true, ecal: true, hcal: true, coil: true, muon: true };
  return {
    root,
    groups,
    setFocus(f) {
      focus = f;
      paint();
    },
    setZoom(z) {
      zoom = z;
      paint();
      for (const id of Object.keys(groups) as LayerId[]) if (id !== 'tracker') groups[id].visible = z < 0.99 && vis[id];
    },
    setMode(m) {
      vis.ecal = vis.hcal = m !== 'tracker';
      vis.coil = vis.muon = m === 'all';
      for (const id of Object.keys(groups) as LayerId[]) if (id !== 'tracker') groups[id].visible = zoom < 0.99 && vis[id];
    },
  };
}
