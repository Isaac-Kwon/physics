/**
 * Three-flavour oscillation in matter of constant density, exact (no expansion), for nu.long-baseline (track W9-lbl).
 * Private module (leading underscore: not registered as a scene).
 *
 *   H = (1 / 2E) [ U diag(0, Δm²21, Δm²31) U† + diag(a, 0, 0) ],   a = 2√2 G_F N_e E = 7.63e-5 eV² · ρ[g/cm³] · E[GeV]  (Y_e = 1/2)
 *   antineutrinos: U -> U* (δ -> −δ), a -> −a.
 * The evolution operator exp(−i H L) is built from the three real eigenvalues λ_k of the Hermitian matrix M = 2E·H (eV²) with the
 * Lagrange (Sylvester) formula  exp(−i M x) = Σ_k e^{−i λ_k x} Π_{j≠k} (M − λ_j) / (λ_k − λ_j),  x = L/(2E) = 2.534 L[km]/E[GeV] per eV².
 * Only the ν_μ column is needed: amplitudes A(ν_μ -> ν_β; L) = Σ_k e^{−i λ_k x} P_k[β][μ].
 * Parameters: NuFIT 6.0 (src/data/neutrinos.ts). Normal ordering: Δm²31 = +2.513e-3; inverted: Δm²32 = −2.484e-3, so Δm²31 = Δm²32 + Δm²21.
 */
import { NU } from '../../data/neutrinos';

type C = [number, number];
type M3 = C[][];

const S12 = NU.NUFIT_SIN2_TH12.value;
const S23 = NU.NUFIT_SIN2_TH23.value;
const S13 = NU.NUFIT_SIN2_TH13.value;
const DM21 = NU.NUFIT_DM21_EV2.value;
const [DM31_NO, DM32_IO] = NU.NUFIT_DM3L_EV2.value;
const A_COEF = NU.MATTER_A_EV2.value;
/** Δm² L / (2E) in radians per (eV² · km / GeV). */
const X_COEF = 2 * 1.26693;

export type Ordering = 'no' | 'io';
export interface OscSet {
  E: number; // GeV
  anti: boolean;
  ord: Ordering;
  dcp: number; // radians
  rho: number; // g/cm³ (0 = vacuum)
}

const cm = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const conj = (a: C): C => [a[0], -a[1]];

function pmns(dcp: number, anti: boolean): M3 {
  const s12 = Math.sqrt(S12), c12 = Math.sqrt(1 - S12);
  const s23 = Math.sqrt(S23), c23 = Math.sqrt(1 - S23);
  const s13 = Math.sqrt(S13), c13 = Math.sqrt(1 - S13);
  const d = anti ? -dcp : dcp;
  const ep: C = [Math.cos(d), Math.sin(d)]; // e^{iδ}
  const em: C = [Math.cos(d), -Math.sin(d)];
  const k = (r: number, z: C, f: number): C => [r + f * z[0], f * z[1]];
  return [
    [[c12 * c13, 0], [s12 * c13, 0], [s13 * em[0], s13 * em[1]]],
    [k(-s12 * c23, ep, -c12 * s23 * s13), k(c12 * c23, ep, -s12 * s23 * s13), [s23 * c13, 0]],
    [k(s12 * s23, ep, -c12 * c23 * s13), k(-c12 * s23, ep, -s12 * c23 * s13), [c23 * c13, 0]],
  ];
}

export const dm31 = (ord: Ordering) => (ord === 'no' ? DM31_NO : DM32_IO + DM21);

/** Precomputed spectral data for one setting: eigenvalues and the ν_μ columns of the three projectors. */
export interface Osc {
  lam: number[];
  col: C[][]; // col[k][β]
  E: number;
}

export function makeOsc(o: OscSet): Osc {
  const U = pmns(o.dcp, o.anti);
  const m = [0, DM21, dm31(o.ord)];
  const a = (o.anti ? -1 : 1) * A_COEF * o.rho * o.E;
  // M = U diag(m) U† + diag(a,0,0)
  const M: M3 = [0, 1, 2].map((i) =>
    [0, 1, 2].map((j) => {
      let re = 0;
      let im = 0;
      for (let k = 0; k < 3; k++) {
        const p = cm(U[i][k], conj(U[j][k]));
        re += m[k] * p[0];
        im += m[k] * p[1];
      }
      return [re + (i === 0 && j === 0 ? a : 0), im] as C;
    }),
  );
  // eigenvalues (Hermitian 3x3, trigonometric method)
  const q = (M[0][0][0] + M[1][1][0] + M[2][2][0]) / 3;
  const ab2 = (z: C) => z[0] * z[0] + z[1] * z[1];
  const p1 = ab2(M[0][1]) + ab2(M[0][2]) + ab2(M[1][2]);
  const p2 = (M[0][0][0] - q) ** 2 + (M[1][1][0] - q) ** 2 + (M[2][2][0] - q) ** 2 + 2 * p1;
  const p = Math.sqrt(p2 / 6);
  const B = M.map((r, i) => r.map((z, j) => [(z[0] - (i === j ? q : 0)) / p, z[1] / p] as C));
  const det = (X: M3): number => {
    const t = (a: C, b: C, c: C) => cm(cm(a, b), c)[0];
    return t(X[0][0], X[1][1], X[2][2]) + t(X[0][1], X[1][2], X[2][0]) + t(X[0][2], X[1][0], X[2][1]) - t(X[0][2], X[1][1], X[2][0]) - t(X[0][1], X[1][0], X[2][2]) - t(X[0][0], X[1][2], X[2][1]);
  };
  const r = Math.max(-1, Math.min(1, det(B) / 2));
  const ph = Math.acos(r) / 3;
  const l1 = q + 2 * p * Math.cos(ph);
  const l3 = q + 2 * p * Math.cos(ph + (2 * Math.PI) / 3);
  const lam = [l1, 3 * q - l1 - l3, l3];
  // projector columns: P_k = Π_{j≠k} (M − λ_j) / (λ_k − λ_j); only column μ (index 1) is needed
  const col = lam.map((lk, k) => {
    let v: C[] = [[0, 0], [1, 0], [0, 0]]; // e_μ
    for (let j = 0; j < 3; j++) {
      if (j === k) continue;
      const lj = lam[j];
      const den = lk - lj;
      v = [0, 1, 2].map((i) => {
        let re = 0;
        let im = 0;
        for (let n = 0; n < 3; n++) {
          const z = M[i][n];
          const s = cm([z[0] - (i === n ? lj : 0), z[1]], v[n]);
          re += s[0];
          im += s[1];
        }
        return [re / den, im / den] as C;
      });
    }
    return v;
  });
  return { lam, col, E: o.E };
}

/** [P(ν_μ→ν_e), P(ν_μ→ν_μ), P(ν_μ→ν_τ)] after L km. */
export function probs(o: Osc, L: number): [number, number, number] {
  const x = (X_COEF * L) / o.E;
  const out: [number, number, number] = [0, 0, 0];
  for (let b = 0; b < 3; b++) {
    let re = 0;
    let im = 0;
    for (let k = 0; k < 3; k++) {
      const ang = -o.lam[k] * x;
      const z = cm([Math.cos(ang), Math.sin(ang)], o.col[k][b]);
      re += z[0];
      im += z[1];
    }
    out[b] = re * re + im * im;
  }
  return out;
}

/** Energy of the first oscillation maximum (vacuum, Δm²31) at distance L. */
export const firstMaxE = (L: number, ord: Ordering = 'no') => (2 * 1.26693 * Math.abs(dm31(ord)) * L) / Math.PI;
/** Distance of the first oscillation maximum at energy E. */
export const firstMaxL = (E: number, ord: Ordering = 'no') => (Math.PI * E) / (2 * 1.26693 * Math.abs(dm31(ord)));
