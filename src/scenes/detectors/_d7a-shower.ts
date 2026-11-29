/**
 * Toy electromagnetic shower in lead tungstate for det.walkthrough-calorimeter (wave 7). Copy of the _d2-shower.ts model with
 * two changes so that the lateral profile matches CMS (about 80 / 94 / 97 % of a centred electron in 1x1 / 3x3 / 5x5 crystals,
 * CMS ECAL TDR): multiple scattering scale SCAT = 1.0 (was 3.0), and photons that fall below E_CUT travel an exponential
 * distance (mean 3.5 cm, isotropic) before they deposit, which gives the long lateral tail of real showers.
 * Electrons radiate photons (mean free path 0.7 X0, energy fraction uniform in 0.1..0.9), photons convert to pairs
 * (mean free path 9/7 X0), charged particles lose E_c per X0 (E_c = 9.3 MeV) and scatter with
 * theta_rms = SCAT * 21 MeV / E * sqrt(ds / X0). Coordinates in cm: z along the crystal axis, x and y transverse.
 */
export const X0 = 0.89; // cm, PbWO4
export const L_CRYSTAL = 23; // cm, CMS barrel crystal (25.8 X0)
export const EC = 0.0093; // GeV, critical energy
const E_CUT = 0.03; // GeV
const SCAT = 1.0;
const LAM_SOFT = 3.5; // cm

export interface Seg {
  a: [number, number, number];
  b: [number, number, number];
  E: number;
  gamma: boolean;
}
export interface Dep {
  x: number;
  y: number;
  z: number;
  e: number;
}
export interface Shower {
  segs: Seg[];
  deps: Dep[];
  E0: number;
  /** number of charged-particle tracks (electrons and positrons) started */
  nCharged: number;
}

export function simulate(E0: number, rnd: () => number, x0 = 0, y0 = 0): Shower {
  const segs: Seg[] = [];
  const deps: Dep[] = [];
  let nCharged = 0;
  type P = { E: number; gamma: boolean; p: [number, number, number]; d: [number, number, number] };
  const stack: P[] = [{ E: E0, gamma: false, p: [0, x0, y0], d: [1, 0, 0] }];
  const exp = (m: number) => -m * Math.log(1 - rnd());
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  let guard = 0;
  const LMAX = L_CRYSTAL + 20;
  while (stack.length && guard++ < 90000) {
    const q = stack.pop()!;
    let { E, p } = q;
    const gamma = q.gamma;
    let d = q.d;
    const dep = (pt: [number, number, number], e: number) => deps.push({ z: pt[0], x: pt[1], y: pt[2], e });
    if (E < E_CUT) {
      if (gamma) {
        const s = exp(LAM_SOFT);
        const ct = 2 * rnd() - 1;
        const ph = 2 * Math.PI * rnd();
        const st = Math.sqrt(1 - ct * ct);
        const b: [number, number, number] = [p[0] + ct * s, p[1] + st * Math.cos(ph) * s, p[2] + st * Math.sin(ph) * s];
        segs.push({ a: p, b, E, gamma });
        dep(b, E);
      } else dep(p, E);
      continue;
    }
    if (gamma) {
      const s = exp((9 / 7) * X0);
      const b: [number, number, number] = [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s];
      segs.push({ a: p, b, E, gamma });
      if (b[0] > LMAX || b[0] < 0) continue;
      const f = 0.1 + 0.8 * rnd();
      stack.push({ E: E * f, gamma: false, p: b, d }, { E: E * (1 - f), gamma: false, p: b, d });
    } else {
      nCharged++;
      const sRad = exp(0.7 * X0);
      let s = 0;
      const ds = 0.3 * X0;
      while (s < sRad && E >= E_CUT) {
        const st = Math.min(ds, sRad - s);
        const th = (SCAT * 0.021 * Math.sqrt(st / X0)) / Math.max(E, 0.005);
        let nd: [number, number, number] = [d[0] + th * gauss(), d[1] + th * gauss(), d[2] + th * gauss()];
        const n = Math.hypot(...nd);
        nd = [nd[0] / n, nd[1] / n, nd[2] / n];
        d = nd;
        const b: [number, number, number] = [p[0] + d[0] * st, p[1] + d[1] * st, p[2] + d[2] * st];
        const loss = Math.min(E, (EC * st) / X0);
        dep([(p[0] + b[0]) / 2, (p[1] + b[1]) / 2, (p[2] + b[2]) / 2], loss);
        E -= loss;
        segs.push({ a: p, b, E, gamma: false });
        p = b;
        s += st;
        if (p[0] > LMAX || p[0] < -5) break;
      }
      if (E >= E_CUT && s >= sRad - 1e-9) {
        const f = 0.1 + 0.8 * rnd();
        stack.push({ E: E * (1 - f), gamma: false, p, d }, { E: E * f, gamma: true, p, d });
      } else if (E < E_CUT && E > 0) dep(p, E);
    }
  }
  return { segs, deps, E0, nCharged };
}
