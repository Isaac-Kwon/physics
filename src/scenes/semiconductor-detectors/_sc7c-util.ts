/**
 * Private helpers for wave-7 track W7-sc-c (sc.its3, sc.cbm-silicon as 3D figures). Not a scene.
 * No window/document access at module top level.
 */
import * as THREE from 'three';

/** Smooth step 0..1 over [a, b]. */
export const seg01 = (x: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A group of materials that fade together (no ghosting: opacity approaches the target, objects hide when ~0). */
export class Fader {
  a = 0;
  target = 0;
  readonly mats: { m: THREE.Material & { opacity: number }; base: number }[] = [];
  readonly objs: THREE.Object3D[] = [];
  add<T extends THREE.Object3D>(o: T, mats: (THREE.Material & { opacity: number })[], bases: number[]) {
    this.objs.push(o);
    mats.forEach((m, i) => {
      m.transparent = true;
      this.mats.push({ m, base: bases[i] });
    });
    return o;
  }
  set(v: number, immediate = false) {
    this.target = v;
    if (immediate) this.a = v;
    this.apply();
  }
  /** Advance by dt; true while still fading. */
  step(dt: number) {
    if (Math.abs(this.a - this.target) < 1e-3) {
      if (this.a !== this.target) {
        this.a = this.target;
        this.apply();
      }
      return false;
    }
    this.a += (this.target - this.a) * (1 - Math.exp(-dt / 0.18));
    this.apply();
    return true;
  }
  apply() {
    const vis = this.a > 0.01;
    for (const o of this.objs) o.visible = vis;
    for (const { m, base } of this.mats) m.opacity = base * this.a;
  }
}

// ---------------------------------------------------------------- ALICE ITS2 / ITS3 geometry (mm)

/**
 * ITS2 (ALICE ITS TDR, CERN-LHCC-2013-024): seven layers, radii and stave counts as in the 2D figure.
 *  stave length: inner barrel (L0-2) 290 mm, middle barrel (L3-4) 900 mm, outer barrel (L5-6) 1500 mm (approximate, TDR);
 *  stave width: IB 15 mm (one row of 9 chips), OB 30 mm (two rows); drawn width is capped at the stave pitch (the real
 *  staves overlap slightly), thickness exaggerated;
 *  material per layer: 0.35 % X0 (inner barrel, SC.ITS2_X0_INNER_PCT) and about 1.0 % X0 (middle/outer barrel, TDR).
 */
export const ITS2_LAYERS = [
  { r: 22.4, n: 12, len: 290, w: 15, x0: 0.35 },
  { r: 30.1, n: 16, len: 290, w: 15, x0: 0.35 },
  { r: 37.8, n: 20, len: 290, w: 15, x0: 0.35 },
  { r: 194.4, n: 24, len: 900, w: 30, x0: 1.0 },
  { r: 243.9, n: 30, len: 900, w: 30, x0: 1.0 },
  { r: 342.3, n: 42, len: 1500, w: 30, x0: 1.0 },
  { r: 391.8, n: 48, len: 1500, w: 30, x0: 1.0 },
] as const;

/** ITS3 (TDR CERN-LHCC-2024-003, design values as of 2025): bent radii (layer 0 from SC.ITS3_R_INNER_MM), length 266 mm. */
export const ITS3_R = [19, 25.2, 31.5] as const;
export const ITS3_LEN = 266;
/** Repeating sensor units along the stitched length (MOSAIX design, approximate). */
export const ITS3_RSU = 12;
export const PIPE_R_ITS2 = 18.2; // mm, indicative (as in the 2D figure)
export const PIPE_R_ITS3 = 16;
/** 1 scene unit = 100 mm. */
export const K = 0.01;

/** A flat sheet of width pi*R0 and length L that can be bent about the z axis into a half-cylinder (c = 1). */
export class Sheet {
  readonly geo = new THREE.BufferGeometry();
  readonly edges = new THREE.BufferGeometry();
  readonly W: number;
  private nU = 28;
  private nZ = ITS3_RSU;
  private edgePts: [number, number, number][] = []; // [u index/nU, z index/nZ, unused] sample refs
  constructor(
    readonly R0: number,
    readonly L: number,
  ) {
    this.W = Math.PI * R0;
    const nv = (this.nU + 1) * (this.nZ + 1);
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < this.nU; i++)
      for (let j = 0; j < this.nZ; j++) {
        const a = i * (this.nZ + 1) + j;
        const b = a + 1;
        const c = a + this.nZ + 1;
        const d = c + 1;
        idx.push(a, b, c, b, d, c);
      }
    this.geo.setIndex(idx);
    // edges: stitch lines across u at every z boundary, plus two long edges (as polylines of segments)
    const seg: [number, number, number, number][] = []; // iu0,jz0,iu1,jz1
    for (let j = 0; j <= this.nZ; j++) for (let i = 0; i < this.nU; i++) seg.push([i, j, i + 1, j]);
    for (const i of [0, this.nU]) for (let j = 0; j < this.nZ; j++) seg.push([i, j, i, j + 1]);
    this.segs = seg;
    this.edges.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seg.length * 6), 3));
    void this.edgePts;
    this.bend(1);
  }
  private segs: [number, number, number, number][];
  /** c in (0, 1]: curvature relative to the final radius R0. The apex stays at y = R0. Positions in scene units. */
  bend(c: number) {
    const cc = Math.max(1e-3, Math.min(1, c));
    const rho = this.R0 / cc;
    const pa = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const P = (iu: number, jz: number): [number, number, number] => {
      const u = (iu / this.nU - 0.5) * this.W;
      const z = (jz / this.nZ - 0.5) * this.L;
      const phi = u / rho;
      return [rho * Math.sin(phi) * K, (this.R0 - rho + rho * Math.cos(phi)) * K, z * K];
    };
    for (let i = 0; i <= this.nU; i++)
      for (let j = 0; j <= this.nZ; j++) {
        const [x, y, z] = P(i, j);
        pa.setXYZ(i * (this.nZ + 1) + j, x, y, z);
      }
    pa.needsUpdate = true;
    const ea = this.edges.getAttribute('position') as THREE.BufferAttribute;
    this.segs.forEach(([i0, j0, i1, j1], k) => {
      const a = P(i0, j0);
      const b = P(i1, j1);
      ea.setXYZ(2 * k, ...a);
      ea.setXYZ(2 * k + 1, ...b);
    });
    ea.needsUpdate = true;
    this.geo.computeBoundingSphere();
    this.edges.computeBoundingSphere();
  }
  dispose() {
    this.geo.dispose();
    this.edges.dispose();
  }
}

// ---------------------------------------------------------------- CBM geometry (cm)

/**
 * CBM at FAIR (CBM Collaboration, Eur. Phys. J. A 53 (2017) 60; STS TDR GSI-2013-05499; MVD TDR 2022):
 *  MVD stations z = 5, 10, 15, 20 cm; STS stations z = 30 ... 100 cm in 10 cm steps; polar acceptance 2.5 deg - 25 deg,
 *  so station half-size = z tan 25 deg, beam hole = z tan 2.5 deg (MVD: hole 0.55 + 0.01 z cm for the vacuum pipe);
 *  dipole field about 1 T over z = 25 ... 105 cm; yoke and coils drawn schematically (aperture +-70 cm).
 */
export const CBM_MVD_Z = [5, 10, 15, 20];
export const CBM_STS_Z = [30, 40, 50, 60, 70, 80, 90, 100];
export const CBM_TAN_MAX = Math.tan((25 * Math.PI) / 180);
export const CBM_TAN_MIN = Math.tan((2.5 * Math.PI) / 180);
export const CBM_HALF_APERTURE = 70; // cm, schematic
