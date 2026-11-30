/**
 * Private helpers of track W8-lgad (sc.walkthrough-lgad): geometry constants of the ATLAS HGTD, and the toy simulation of one
 * bunch crossing and of one LGAD hit (charge deposit, drift, gain, pulse, threshold crossing). Not a scene; no DOM access.
 *
 * HGTD (src/data/semiconductor.ts, HGTD_*): two end-cap discs at |z| ≈ 3.5 m, active r = 120–640 mm (2.4 < |η| < 4.0),
 *   modules 2 × 4 cm² with two LGAD sensors of 15 × 15 pads of 1.3 × 1.3 mm², 50 µm active thickness, ALTIROC ASIC,
 *   TDC bin 20 ps, track time resolution 30–50 ps.
 * Drawn: two instrumented layers per side (the real detector has two double-sided layers = four sensor layers per side) at
 *   |z| = 345 and 352 cm (spacing schematic, inside the ≈ 12.5 cm vessel), modules on rings of 4 cm radial pitch with the
 *   module count that fills the annulus (~1,480 per layer, not the exact 8,032 of the real detector).
 * Sensor (µm): n⁺⁺ electrode 0–1, p⁺ gain layer 1–3 (E ≈ 30 V/µm = 3×10⁵ V/cm), p bulk to 50 (E ≈ 3 V/µm = 3×10⁴ V/cm).
 * Signal model: electrons from ionisation drift to the gain layer at v_e = 100 µm/ns (saturated), are multiplied by M; the
 *   M − 1 extra holes drift back through the bulk at v_h = 80 µm/ns and give most of the current (Ramo: i = q v / d for a
 *   parallel-plate weighting field); the amplifier is a one-pole low-pass τ = 0.2 ns. Noise σₙ = 0.6 µA is schematic (chosen so that the electronics jitter at M = 20 is ≈ 20–25 ps, as measured for ALTIROC).
 */
import { mulberry32 } from '../shared/canvas2d';
import { SC } from '../../data/semiconductor';

export const Z0 = 345; // cm, first layer
export const Z1 = 352; // cm, second layer
export const R_IN = 12;
export const R_OUT = 64;
export const RING_PITCH = 4;
export const RING_R0 = 14; // first ring centre (cm)
export const FOCUS_RING = 5; // ring index of the focus module: r = 14 + 5·4 = 34 cm
export const PAD_MM = SC.HGTD_PAD_MM.value as number; // 1.3
export const NPAD = 15;
export const SENSOR_MM = NPAD * PAD_MM; // 19.5

export const T_UM = SC.LGAD_THICKNESS_UM.value as number; // 50
export const Y_E = -T_UM / 2; // electrode face (the particle enters here)
export const Y_B = T_UM / 2; // back
export const Y_NPP = Y_E + 1;
export const Y_GAIN = Y_E + 3; // gain layer from Y_NPP to Y_GAIN
export const V_E = SC.V_SAT_CM_S.value as number / 1e5; // 100 µm/ns
export const V_H = 80; // µm/ns, saturated hole velocity in silicon (≈ 0.8 × 10⁷ cm/s)
export const TAU = 0.2; // ns, amplifier
export const SIGMA_N = 0.6; // µA
export const THR = 5 * SIGMA_N; // µA
export const GAIN0 = 20; // SC.LGAD_GAIN is 10–30
export const E_PEAK = 30; // V/µm
export const E_BULK = 3;
export const Q_E = 1.602e-4; // fC per electron
export const T_END = 2.4; // ns, length of the waveform grid
const DT = 0.004;
export const N_GRID = Math.round(T_END / DT) + 1;
export const N_DOT = 64;

/** Field strength (V/µm) at depth y ∈ [Y_E, Y_B]. */
export const eField = (y: number) => {
  const u = y - Y_E;
  return u < 1 ? 0 : u < 3 ? E_PEAK - ((E_PEAK - E_BULK) * (u - 1)) / 2 : E_BULK - 0.8 * ((u - 3) / (T_UM - 3));
};

export interface Trk {
  v: 0 | 1;
  /** Hit position on layer 0 (cm, detector frame: y, z). */
  hy: number;
  hz: number;
  /** Measured z at the beam line (mm) and measured time at the vertex (ps), after removing the time of flight. */
  zMeas: number;
  tMeas: number;
}
export interface Dot {
  y: number;
  x: number;
  z: number;
  /** pairs represented */
  w: number;
}
export interface Ev {
  seed: number;
  vz: [number, number]; // mm
  vt: [number, number]; // ps
  trk: Trk[];
  /** Hit pad: sensor 0/1 (along the 4 cm), column and row (0–14). */
  sensor: 0 | 1;
  col: number;
  row: number;
  /** Local position of the hit pad centre in the module (mm): x (tangential), z (radial, from module centre). */
  padX: number;
  padZ: number;
  qPairs: number;
  dots: Dot[];
  noise: Float32Array;
}

const normal = (r: () => number) => Math.sqrt(-2 * Math.log(Math.max(1e-12, r()))) * Math.cos(2 * Math.PI * r());
const gumbel = (r: () => number) => -Math.log(-Math.log(Math.min(1 - 1e-9, Math.max(1e-9, r()))));
export const SIG_TRK_PS = 40; // per-track time resolution used for the z–t plot (inside 30–50 ps)
export const SIG_Z_MM = 0.9; // forward-region z₀ resolution of the toy plot

export function simulate(seed: number, rFocus = R_IN + 2 + RING_PITCH * FOCUS_RING): Ev {
  const r = mulberry32(seed * 7919 + 13);
  const dz = 0.8 + 0.6 * r();
  const dt = 100 + 100 * r();
  const vz: [number, number] = [0, r() < 0.5 ? dz : -dz];
  const vt: [number, number] = [0, dt];
  // hit pad
  const sensor = (r() < 0.5 ? 0 : 1) as 0 | 1;
  const col = 3 + Math.floor(r() * 9);
  const row = 3 + Math.floor(r() * 9);
  const padX = (col - 7) * PAD_MM;
  const padZ = (sensor ? 1 : -1) * (SENSOR_MM / 2 + 0.25) + (row - 7) * PAD_MM;
  const trk: Trk[] = [];
  for (const v of [0, 1] as const) {
    const n = 5 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      let hy: number;
      let hz: number;
      if (v === 0 && i === 0) {
        // the track that lands on the focus pad: local x → −y, local z → z
        hy = -padX * 0.1;
        hz = rFocus + padZ * 0.1;
      } else {
        const eta = 2.4 + 1.6 * r();
        const rr = Z0 / Math.sinh(eta);
        const ph = 2 * Math.PI * r();
        hy = rr * Math.cos(ph);
        hz = rr * Math.sin(ph);
      }
      trk.push({ v, hy, hz, zMeas: vz[v] + normal(r) * SIG_Z_MM, tMeas: vt[v] + normal(r) * SIG_TRK_PS });
    }
  }
  // charge deposit along the 50 µm: clustered (Landau-like), D macro-pairs of equal weight
  const nC = 22;
  const cy = Array.from({ length: nC }, () => Y_E + 0.5 + r() * (T_UM - 1));
  const cs = Array.from({ length: nC }, () => 0.35 + Math.pow(-Math.log(Math.max(1e-9, r())), 1.6));
  const cum: number[] = [];
  cs.reduce((a, v, i) => (cum[i] = a + v), 0);
  const tot = cum[nC - 1];
  const mpv = SC.PAIRS_PER_UM_MPV.value as number;
  const qPairs = mpv * T_UM * Math.min(1.7, Math.max(0.75, 0.97 + 0.1 * gumbel(r)));
  const dots: Dot[] = [];
  for (let i = 0; i < N_DOT; i++) {
    const u = r() * tot;
    let c = 0;
    while (cum[c] < u) c++;
    dots.push({ y: Math.min(Y_B - 0.3, Math.max(Y_E + 0.3, cy[c] + normal(r) * 0.8)), x: (r() - 0.5) * 8, z: (r() - 0.5) * 8, w: qPairs / N_DOT });
  }
  dots.sort((a, b) => a.y - b.y);
  const noise = new Float32Array(N_GRID);
  for (let i = 0; i < N_GRID; i++) noise[i] = normal(r) * SIGMA_N;
  return { seed, vz, vt, trk, sensor, col, row, padX, padZ, qPairs, dots, noise };
}

export interface Pulse {
  /** shaped current (µA) on the grid 0..T_END (ns), step DT */
  i: Float32Array;
  peak: number;
  /** threshold crossing (ns), −1 if never; slope there (µA/ns); noise-only jitter (ps) */
  tc: number;
  slope: number;
  sigT: number;
  /** total collected charge (fC) */
  charge: number;
}
export const GRID_DT = DT;

/** Arrival time (ns) of the electron of a dot at the gain layer. */
export const tArrive = (d: Dot) => Math.max(0, (d.y - Y_GAIN) / V_E);

export function pulse(ev: Ev, M: number): Pulse {
  const raw = new Float32Array(N_GRID);
  const tg = (Y_B - Y_GAIN) / V_H;
  let charge = 0;
  for (const d of ev.dots) {
    const qe = d.w * Q_E; // fC
    const ti = tArrive(d);
    const th = (Y_B - d.y) / V_H;
    const a = qe / T_UM;
    charge += qe * M;
    for (let k = 0; k < N_GRID; k++) {
      const t = k * DT;
      let v = 0;
      if (t < ti) v += V_E;
      if (t < th) v += V_H;
      if (M > 1 && t >= ti && t < ti + tg) v += (M - 1) * V_H;
      raw[k] += a * v;
    }
  }
  const out = new Float32Array(N_GRID);
  let y = 0;
  const al = DT / TAU;
  let peak = 0;
  for (let k = 0; k < N_GRID; k++) {
    y += (raw[k] - y) * al;
    out[k] = y;
    if (y > peak) peak = y;
  }
  let tc = -1;
  let slope = 0;
  for (let k = 1; k < N_GRID; k++) {
    if (out[k] >= THR && out[k - 1] < THR) {
      const f = (THR - out[k - 1]) / (out[k] - out[k - 1]);
      tc = (k - 1 + f) * DT;
      slope = (out[k] - out[k - 1]) / DT;
      break;
    }
  }
  const sigT = tc >= 0 ? (SIGMA_N / slope) * 1000 : 0;
  return { i: out, peak, tc, slope, sigT, charge };
}
