/**
 * Geometry builders for nu.ibd (JUNO, wave 8). Private module. Metres, origin at the centre of the acrylic sphere, y up.
 *   PMT shell : the 17,612 20-inch PMTs (JUNO_PMT20) as one InstancedMesh of discs (radius 0.23 m, about 75 % coverage as in the
 *               real detector) on a Fibonacci sphere of radius JUNO_PMT_R_M, facing the centre. On low-quality devices 40 % of them
 *               are drawn, enlarged to keep the coverage. NOT drawn: the 25,600 3-inch PMTs between them, the 2,400 PMTs of the
 *               water pool, the acrylic nodes and the calibration chimney.
 *   truss     : a geodesic frame (frequency 4) at 20 m radius, schematic of the stainless-steel truss (about 40 m across).
 *   pool      : the water pool (cylinder 43.5 m x 44 m).
 *   rock      : a 700 m column of rock above the detector (JUNO_OVERBURDEN_M).
 *   site      : the two reactor plants at 52.5 km (directions and size schematic) and the antineutrinos streaming to the detector.
 */
import type * as THREE_NS from 'three';
import type { V3 } from '../shared/orbit';
import { NU } from '../../data/neutrinos';
import { circlePts, boxEdges, segs, fibSphere } from './_n7a-common';
import { R_SPH, R_PMT, N_PMT, L_KM } from './_n8j-physics';

type T3 = typeof THREE_NS;
export const POOL_D = (NU.JUNO_POOL_M.value as readonly number[])[0];
export const POOL_H = (NU.JUNO_POOL_M.value as readonly number[])[1];
export const ROCK_M = NU.JUNO_OVERBURDEN_M.value as number;

export interface PmtShell {
  mesh: THREE_NS.InstancedMesh;
  pos: Float32Array;
  n: number;
  /** Unlit colour of every tube. */
  reset(color: THREE_NS.Color): void;
  setColor(i: number, r: number, g: number, b: number): void;
  commitColors(): void;
  /** Hide the tubes on the side of the camera (unit direction from the centre), so the inside can be seen; null = show all. */
  cull(dir: V3 | null): void;
}

export function buildPmts(T: T3, quality: number): PmtShell {
  const n = quality >= 0.6 ? N_PMT : Math.round(N_PMT * 0.4);
  const pts = fibSphere(n, R_PMT);
  const pos = new Float32Array(n * 3);
  const base = new Float32Array(n * 16);
  const rad = 0.23 * Math.sqrt(N_PMT / n);
  const mesh = new T.InstancedMesh(new T.CircleGeometry(rad, 7), new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide }), n);
  mesh.frustumCulled = false;
  const m = new T.Matrix4();
  const q = new T.Quaternion();
  const z = new T.Vector3(0, 0, 1);
  const nv = new T.Vector3();
  const pv = new T.Vector3();
  const sv = new T.Vector3(1, 1, 1);
  pts.forEach((p, i) => {
    pos.set(p, i * 3);
    nv.set(-p[0], -p[1], -p[2]).normalize();
    q.setFromUnitVectors(z, nv);
    pv.set(p[0], p[1], p[2]);
    m.compose(pv, q, sv);
    m.toArray(base, i * 16);
  });
  (mesh.instanceMatrix.array as Float32Array).set(base);
  mesh.setColorAt(0, new T.Color(0));
  const col = mesh.instanceColor!.array as Float32Array;
  const vis = new Uint8Array(n).fill(1);
  return {
    mesh,
    pos,
    n,
    reset(c) {
      for (let i = 0; i < n; i++) {
        col[3 * i] = c.r;
        col[3 * i + 1] = c.g;
        col[3 * i + 2] = c.b;
      }
      mesh.instanceColor!.needsUpdate = true;
    },
    setColor(i, r, g, b) {
      col[3 * i] = r;
      col[3 * i + 1] = g;
      col[3 * i + 2] = b;
    },
    commitColors() {
      mesh.instanceColor!.needsUpdate = true;
    },
    cull(dir) {
      const arr = mesh.instanceMatrix.array as Float32Array;
      let changed = false;
      for (let i = 0; i < n; i++) {
        const show = dir ? (pos[3 * i] * dir[0] + pos[3 * i + 1] * dir[1] + pos[3 * i + 2] * dir[2]) / R_PMT < 0.22 : true;
        if ((show ? 1 : 0) === vis[i]) continue;
        vis[i] = show ? 1 : 0;
        changed = true;
        if (show) for (let k = 0; k < 16; k++) arr[i * 16 + k] = base[i * 16 + k];
        else arr.fill(0, i * 16, i * 16 + 16);
      }
      if (changed) mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

/** Edges of a geodesic sphere (icosahedron, each triangle split into freq^2). */
export function geodesic(freq: number, R: number): number[] {
  const t = (1 + Math.sqrt(5)) / 2;
  const V: V3[] = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const out: number[] = [];
  const seen = new Set<string>();
  const P = (a: V3, b: V3, c: V3, i: number, j: number): V3 => {
    const u = i / freq;
    const v = j / freq;
    const p: V3 = [a[0] + (b[0] - a[0]) * u + (c[0] - a[0]) * v, a[1] + (b[1] - a[1]) * u + (c[1] - a[1]) * v, a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v];
    const l = Math.hypot(...p) / R;
    return [p[0] / l, p[1] / l, p[2] / l];
  };
  const key = (p: V3) => p.map((x) => Math.round(x * 100)).join(',');
  const edge = (p: V3, q: V3) => {
    const k = key(p) < key(q) ? key(p) + '|' + key(q) : key(q) + '|' + key(p);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(...p, ...q);
  };
  for (const [ia, ib, ic] of F) {
    const a = V[ia];
    const b = V[ib];
    const c = V[ic];
    for (let i = 0; i < freq; i++)
      for (let j = 0; j < freq - i; j++) {
        edge(P(a, b, c, i, j), P(a, b, c, i + 1, j));
        edge(P(a, b, c, i, j), P(a, b, c, i, j + 1));
        edge(P(a, b, c, i + 1, j), P(a, b, c, i, j + 1));
      }
  }
  return out;
}

export interface Detector {
  group: THREE_NS.Group; // sphere, truss, pool, PMTs
  pmt: PmtShell;
  rock: THREE_NS.Group;
  site: THREE_NS.Group;
  /** moving antineutrino dots in the site view */
  stream: THREE_NS.InstancedMesh;
  streamLines: { from: V3; to: V3 }[];
  trussMat: THREE_NS.LineBasicMaterial;
  poolLines: THREE_NS.LineSegments;
  sphereShell: THREE_NS.Mesh;
  mats: { shell: THREE_NS.MeshBasicMaterial };
}

export function buildDetector(T: T3, quality: number, c: { fg: THREE_NS.Color; accent: THREE_NS.Color; accent2: THREE_NS.Color }, dark: boolean): Detector {
  const group = new T.Group();
  const pmt = buildPmts(T, quality);
  group.add(pmt.mesh);
  // acrylic sphere: translucent shell + a few circles
  const shell = new T.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.06 : 0.07, depthWrite: false, side: T.DoubleSide });
  const sphereShell = new T.Mesh(new T.SphereGeometry(R_SPH, 40, 24), shell);
  group.add(sphereShell);
  {
    const p: number[] = [];
    for (let i = 1; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      p.push(...circlePts([0, R_SPH * Math.cos(a), 0], [1, 0, 0], [0, 0, 1], R_SPH * Math.sin(a), 64));
    }
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      p.push(...circlePts([0, 0, 0], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], R_SPH, 64));
    }
    group.add(segs(T, p, c.accent2, 0.35));
  }
  const truss = segs(T, geodesic(4, R_PMT + 0.7), c.fg, 0.15);
  group.add(truss);
  // water pool
  const pp: number[] = [];
  for (const y of [-POOL_H / 2, POOL_H / 2]) pp.push(...circlePts([0, y, 0], [1, 0, 0], [0, 0, 1], POOL_D / 2, 72));
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    pp.push((POOL_D / 2) * Math.cos(a), -POOL_H / 2, (POOL_D / 2) * Math.sin(a), (POOL_D / 2) * Math.cos(a), POOL_H / 2, (POOL_D / 2) * Math.sin(a));
  }
  const poolLines = segs(T, pp, c.accent, 0.5);
  group.add(poolLines);

  // rock overburden: a column of 700 m (the surface is at y = ROCK_M above the sphere centre)
  const rock = new T.Group();
  const RW = 260;
  const yb = -POOL_H / 2 - 12;
  const fill = new T.Mesh(new T.BoxGeometry(2 * RW, ROCK_M - yb, 2 * RW), new T.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: dark ? 0.06 : 0.05, depthWrite: false, side: T.BackSide }));
  fill.position.set(0, (ROCK_M + yb) / 2, 0);
  rock.add(fill);
  rock.add(segs(T, boxEdges(-RW, RW, yb, ROCK_M, -RW, RW), c.fg, 0.4));
  rock.add(segs(T, boxEdges(-RW * 1.8, RW * 1.8, ROCK_M, ROCK_M, -RW * 1.8, RW * 1.8), c.fg, 0.35));
  {
    const p: number[] = [];
    for (let d = 0; d <= ROCK_M; d += 100) {
      const y = ROCK_M - d;
      p.push(RW, y, RW, RW + (d % 500 === 0 ? 44 : 20), y, RW);
    }
    rock.add(segs(T, p, c.fg, 0.65));
  }
  // cosmic-ray muon arrows from the surface are not drawn: the rock only needs to read as "a lot of it"

  // site: two reactor plants at the same distance, in directions 24 degrees either side of -x (schematic)
  const site = new T.Group();
  const D = L_KM * 1000;
  const lines: { from: V3; to: V3 }[] = [];
  for (const a of [-0.42, 0.42]) {
    const x = -D * Math.cos(a);
    const z = D * Math.sin(a);
    const p: number[] = [];
    const H = 2600;
    const R = 900;
    p.push(...circlePts([x, 0, z], [1, 0, 0], [0, 0, 1], R, 24), ...circlePts([x, H, z], [1, 0, 0], [0, 0, 1], R * 0.7, 24));
    for (let i = 0; i < 8; i++) {
      const t = (i / 8) * Math.PI * 2;
      p.push(x + R * Math.cos(t), 0, z + R * Math.sin(t), x + R * 0.7 * Math.cos(t), H, z + R * 0.7 * Math.sin(t));
    }
    site.add(segs(T, p, c.fg, 0.9));
    lines.push({ from: [x + 1200 * Math.cos(a), 0, z - 1200 * Math.sin(a)], to: [0, 0, 0] });
    site.add(segs(T, [x + 1200 * Math.cos(a), 0, z - 1200 * Math.sin(a), 0, 0, 0], c.fg, 0.4));
  }
  const stream = new T.InstancedMesh(new T.SphereGeometry(1, 6, 4), new T.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.9 }), 60);
  stream.frustumCulled = false;
  site.add(stream);
  return { group, pmt, rock, site, stream, streamLines: lines, trussMat: truss.material as THREE_NS.LineBasicMaterial, poolLines, sphereShell, mats: { shell } };
}
