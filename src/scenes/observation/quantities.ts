/**
 * obs.quantities — T3, steps. One positive kaon, p = 1 GeV/c, crosses a sequence of instruments (side view, schematic).
 *   position: 6 thin silicon layers; each hit = a short bar whose height is the position uncertainty (σ ≈ 10 μm, enlarged).
 *   momentum: field B = 2 T out of the page (⊙ marks) in the tracker; the track bends (display radius exaggerated); fitted arc
 *             dashed; sagitta s drawn; R = p/(0.3 B) = 1.67 m quoted.
 *   disturb:  multiple scattering: each layer adds a random angular kick (Gaussian, Highland θ₀ for 300 μm Si at this p and β,
 *             computed below ≈ 0.7 mrad), drawn ×150; the undisturbed path dashed.
 *   time:     two timing layers 1 m apart; t₂ − t₁ = L/(βc) = 3.72 ns for the kaon (a pion would take 3.37 ns).
 *   identity: inset β–p plot with the curves β = p/√(p² + m²) for π, K, p; the measured point (1 GeV/c, 0.897) sits on the K curve;
 *             m = p√(1/β² − 1) = 0.49 GeV.
 *   energy:   the kaon enters a calorimeter and starts a (hadronic) shower; it ends there. E = √(p² + m²) = 1.12 GeV.
 * lightReady.
 */
import type { SceneModule } from '../shared/types';
import { gaussian, mulberry32 } from '../shared/canvas2d';
import { plot } from '../shared/plot';
import { clamp, createStage, hash01, kit, xfade, type G } from './_obs-common';

const STATES = ['position', 'momentum', 'disturb', 'time', 'identity', 'energy'] as const;
type P = { bf: number; ms: number; tm: number; id: number; en: number; pos: number };
const T: Record<string, P> = {
  position: { bf: 0, ms: 0, tm: 0, id: 0, en: 0, pos: 1 },
  momentum: { bf: 1, ms: 0, tm: 0, id: 0, en: 0, pos: 0 },
  disturb: { bf: 1, ms: 1, tm: 0, id: 0, en: 0, pos: 0 },
  time: { bf: 1, ms: 0, tm: 1, id: 0, en: 0, pos: 0 },
  identity: { bf: 1, ms: 0, tm: 0, id: 1, en: 0, pos: 0 },
  energy: { bf: 1, ms: 0, tm: 0, id: 0, en: 1, pos: 0 },
};

const P_GEV = 1;
const M_K = 0.4937;
const M_PI = 0.1396;
const M_P = 0.9383;
const BETA = P_GEV / Math.hypot(P_GEV, M_K);
const B_T = 2;
const R_M = P_GEV / (0.3 * B_T);
const X_X0 = 0.03 / 9.37; // 300 μm of silicon
const THETA0 = (13.6e-3 / (BETA * P_GEV)) * Math.sqrt(X_X0) * (1 + 0.038 * Math.log(X_X0 / (BETA * BETA))); // rad
const C = 0.299792458; // m/ns
const TK = 1 / (BETA * C);
const TPI = Math.hypot(P_GEV, M_PI) / (P_GEV * C);
const NL = 6;
const MS_DRAW = 150; // exaggeration of the kicks

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx) {
    const K = kit(ctx);
    const L = (k: string) => ctx.label(k);
    const f = (v: number, d = 2) => ctx.formatNumber(v, { minimumFractionDigits: d, maximumFractionDigits: d });
    const rnd = mulberry32(31);
    const kicks = Array.from({ length: NL }, () => gaussian(rnd) * THETA0);

    return createStage<P>(ctx, {
      states: STATES,
      targets: T,
      draw(g: G, s, P0) {
        // overlays fade sequentially (no ghosting); the field strength bf drives geometry and stays continuous
        const P = { bf: P0.bf, ms: xfade(P0.ms), tm: xfade(P0.tm), id: xfade(P0.id), en: xfade(P0.en), pos: xfade(P0.pos) };
        const W = s.w;
        const H = s.h;
        const narrow = W < 560;
        const xa = W * 0.03;
        const ya = H * 0.6;
        const xt0 = W * 0.08;
        const xt1 = W * 0.46;
        const xT1 = W * 0.54;
        const xT2 = W * 0.72;
        const xc0 = W * 0.8;
        const xc1 = W * 0.96;
        const layerX = Array.from({ length: NL }, (_, i) => xt0 + ((xt1 - xt0) * i) / (NL - 1));
        const Lt = xt1 - xa;
        const Rd = Lt / 0.24; // display radius (exaggerated bend): the track turns by ~0.24 rad across the tracker
        const dark = K.dark;

        // ideal angle (screen, + = downward) as a function of x
        const ang0 = -0.06 - 0.11 * P.bf;
        const idealAng = (x: number) => {
          const xx = Math.min(x, xt1) - xa;
          return ang0 + P.bf * Math.asin(clamp(xx / Rd, -1, 1));
        };
        // integrate the path, adding the scattering kicks at each layer
        const path = (withMs: number, xEnd: number) => {
          const pts: [number, number][] = [[xa, ya]];
          let y = ya;
          let kick = 0;
          let li = 0;
          const dx = 2;
          for (let x = xa; x < xEnd; x += dx) {
            while (li < NL && layerX[li] <= x) {
              kick += kicks[li] * MS_DRAW * withMs;
              li++;
            }
            y += Math.tan(idealAng(x) + kick) * dx;
            pts.push([x + dx, y]);
          }
          return pts;
        };
        const xEnd = P.en > 0.01 ? xc0 + (xc1 - xc0) * 0.18 : W - 4;
        const pts = path(P.ms, xEnd);
        const yAt = (x: number, pp = pts) => {
          const i = clamp(Math.round((x - xa) / 2), 0, pp.length - 1);
          return pp[i][1];
        };

        // --- field region
        if (P.bf > 0.01) {
          g.save();
          g.fillStyle = K.accent;
          g.globalAlpha = (dark ? 0.05 : 0.06) * P.bf;
          g.fillRect(xt0 - 12, H * 0.14, xt1 - xt0 + 24, H * 0.76);
          g.restore();
          for (let gx = xt0; gx <= xt1 + 1; gx += (xt1 - xt0) / 4)
            for (const gy of [H * 0.2, H * 0.84]) {
              K.ring(g, gx, gy, 5, K.fg, 0.45 * P.bf, 1);
              K.dot(g, gx, gy, 1.4, K.fg, 0.6 * P.bf);
            }
          K.math(g, `B = ${B_T}\\ \\mathrm{T}`, xt1 + 4, H * 0.2, { size: 12, alpha: 0.8 * P.bf });
        }

        // --- instruments
        for (const x of layerX) K.line(g, x, H * 0.26, x, H * 0.78, K.fg, 0.45, 1.5);
        K.txt(g, L('silicon'), (xt0 + xt1) / 2, H * 0.94, { align: 'center', alpha: 0.75 });
        const tA = 0.4 + 0.6 * P.tm;
        K.line(g, xT1, H * 0.34, xT1, H * 0.8, K.fg, 0.5 * tA + 0.1, 3);
        K.line(g, xT2, H * 0.34, xT2, H * 0.8, K.fg, 0.5 * tA + 0.1, 3);
        K.txt(g, L('timing'), (xT1 + xT2) / 2, H * 0.94, { align: 'center', alpha: 0.75 });
        g.save();
        g.fillStyle = K.fg;
        g.globalAlpha = (dark ? 0.12 : 0.1) + 0.08 * P.en;
        g.fillRect(xc0, H * 0.34, xc1 - xc0, H * 0.5);
        g.restore();
        K.txt(g, L('calorimeter'), (xc0 + xc1) / 2, H * 0.94, { align: 'center', alpha: 0.75 });

        // --- undisturbed path (disturb)
        if (P.ms > 0.01) {
          const ideal = path(0, xEnd);
          K.poly(g, ideal, K.fg, 0.45 * P.ms, 1, [4, 4]);
        }
        // --- the track
        K.poly(g, pts, K.accent, 0.95, 1.5);
        K.dot(g, xa, ya, 3, K.accent, 1);
        K.math(g, 'K^+', xa + 2, ya - 16, { size: 14, color: K.accent });

        // hits
        const hy = layerX.map((x) => yAt(x));
        layerX.forEach((x, i) => {
          const y = hy[i];
          const hh = 5 + 3 * P.pos;
          K.line(g, x - 4, y - hh, x + 4, y - hh, K.accent2, 0.9, 1.25);
          K.line(g, x - 4, y + hh, x + 4, y + hh, K.accent2, 0.9, 1.25);
          K.line(g, x, y - hh, x, y + hh, K.accent2, 0.9, 1.25);
        });
        if (P.pos > 0.01) {
          const x = layerX[2];
          K.txt(g, L('hit'), x + 10, hy[2] - 24, { alpha: 0.9 * P.pos });
          K.math(g, '\\sigma \\approx 10\\ \\mu\\mathrm{m}', x + 10, hy[2] - 46, { size: 13, alpha: 0.9 * P.pos });
          K.txt(g, L('enlarged'), x + 10, hy[2] - 68, { alpha: 0.6 * P.pos });
        }

        // momentum: fitted arc + sagitta
        const mA = xfade(P0.bf * (1 - P0.ms) * (1 - P0.tm) * (1 - P0.id) * (1 - P0.en));
        if (mA > 0.01) {
          const x0 = layerX[0];
          const x1 = layerX[NL - 1];
          const y0 = hy[0];
          const y1 = hy[NL - 1];
          K.line(g, x0, y0, x1, y1, K.fg, 0.5 * mA, 1, [3, 3]);
          const xm = (x0 + x1) / 2;
          const ym = (y0 + y1) / 2;
          const yArc = yAt(xm);
          K.arrow(g, xm, ym, xm, yArc, { color: K.accent2, alpha: mA, width: 1.25, head: 5 });
          K.math(g, 's', xm + 8, (ym + yArc) / 2, { size: 14, alpha: mA });
          const tx = narrow ? W * 0.04 : xt0;
          K.math(g, `p = 0.3\\,B R = 0.3 \\times ${B_T} \\times ${f(R_M)} = ${f(P_GEV, 1)}\\ \\mathrm{GeV}/c`, tx, H * 0.08, { size: 13, alpha: mA });
        }

        // disturb label
        if (P.ms > 0.01) {
          const tx = narrow ? W * 0.04 : xt0;
          K.math(g, `\\theta_0 \\approx ${f(THETA0 * 1e3, 1)}\\ \\mathrm{mrad}`, tx, H * 0.08, { size: 13, alpha: P.ms });
          K.txt(g, L('perLayer').replace('{x}', String(MS_DRAW)), tx + (narrow ? 0 : 120), narrow ? H * 0.08 + 18 : H * 0.08, { alpha: 0.75 * P.ms });
        }

        // timing
        if (P.tm > 0.01) {
          const a = P.tm;
          const y1 = yAt(xT1);
          const y2 = yAt(xT2);
          K.dot(g, xT1, y1, 3, K.accent2, a);
          K.dot(g, xT2, y2, 3, K.accent2, a);
          K.math(g, `t_1 = 0.00\\ \\mathrm{ns}`, xT1, H * 0.3, { align: 'center', size: 12, alpha: a });
          K.math(g, `t_2 = ${f(TK)}\\ \\mathrm{ns}`, xT2, H * 0.3, { align: 'center', size: 12, alpha: a });
          const ly = H * 0.86;
          K.arrow(g, xT1 + 4, ly, xT2 - 4, ly, { color: K.fg, alpha: 0.6 * a, head: 5 });
          K.arrow(g, xT2 - 4, ly, xT1 + 4, ly, { color: K.fg, alpha: 0.6 * a, head: 5 });
          K.math(g, 'L = 1\\ \\mathrm{m}', (xT1 + xT2) / 2, ly - 10, { align: 'center', size: 12, alpha: 0.85 * a });
          if (P.id < 0.5) {
            K.math(g, `\\beta = \\frac{L}{c\\,\\Delta t} = ${f(BETA, 3)}`, narrow ? W * 0.04 : xt0, H * 0.08, { size: 13, alpha: a });
            if (!narrow) K.txt(g, L('pionWould').replace('{t}', f(TPI)), xt0 + 180, H * 0.08, { alpha: 0.7 * a });
          }
        }

        // identity inset
        if (P.id > 0.01) {
          const a = P.id;
          const r = narrow ? { x: W * 0.16, y: H * 0.07, w: W * 0.5, h: H * 0.14 } : { x: W * 0.6, y: H * 0.06, w: W * 0.34, h: H * 0.2 };
          g.save();
          g.globalAlpha = a;
          g.fillStyle = K.bg;
          g.fillRect(r.x - 40, r.y - 22, r.w + 56, r.h + 48);
          const p = plot(g, ctx, r, { min: 0.2, max: 3, label: '$p$ (GeV/$c$)', ticks: [1, 2, 3].map((v) => ({ v, label: String(v) })) }, { min: 0.3, max: 1.02, label: '$\\beta$', ticks: [0.5, 1].map((v) => ({ v, label: ctx.formatNumber(v) })) });
          p.axes();
          for (const [m, tex] of [
            [M_PI, '\\pi'],
            [M_K, 'K'],
            [M_P, 'p'],
          ] as const) {
            p.curve((x) => x / Math.hypot(x, m), { color: m === M_K ? K.accent : K.fg, alpha: m === M_K ? 1 : 0.55, width: 1.25 });
            const xl = m === M_P ? 1.3 : m === M_K ? 0.6 : 0.3;
            K.math(g, tex, p.X(xl) - 4, p.Y(xl / Math.hypot(xl, m)) + (m === M_PI ? -10 : 10), { align: 'right', size: 12, alpha: 0.9, color: m === M_K ? K.accent : undefined });
          }
          p.dot(P_GEV, BETA, 3.5, K.accent2);
          g.restore();
          K.math(g, `m = p\\sqrt{1/\\beta^2 - 1} = ${f(M_K)}\\ \\mathrm{GeV} \\to K^+`, narrow ? W * 0.04 : xt0, narrow ? H * 0.37 : H * 0.08, { size: narrow ? 12 : 13, alpha: a });
        }

        // energy: shower in the calorimeter
        if (P.en > 0.01) {
          const a = P.en;
          const ex = xEnd;
          const ey = yAt(xEnd);
          const E0 = Math.hypot(P_GEV, M_K);
          const branch = (x: number, y: number, th: number, e: number, d: number, id: number) => {
            if (d > 4 || x > xc1 - 4) return;
            const len = (xc1 - xc0) * (0.16 + 0.1 * hash01(id));
            const x2 = Math.min(xc1 - 3, x + Math.cos(th) * len);
            const y2 = y + Math.sin(th) * len;
            K.line(g, x, y, x2, y2, K.seq(0.3 + 0.7 * clamp(e / E0)), 0.95 * a, 1.25);
            const n = d < 2 ? 3 : 2;
            for (let k = 0; k < n; k++) branch(x2, y2, th + (hash01(id * 5 + k) - 0.5) * 0.9, e / n, d + 1, id * 7 + k + 1);
          };
          branch(ex, ey, Math.atan2(ey - yAt(xEnd - 10), 10), E0, 0, 3);
          K.math(g, `E = \\sqrt{p^2 + m^2} = ${f(E0)}\\ \\mathrm{GeV}`, narrow ? W * 0.04 : xt0, H * 0.08, { size: 13, alpha: a });
          K.txt(g, L('gone'), (xc0 + xc1) / 2, H * 0.28, { align: 'center', alpha: 0.85 * a });
        }
      },
    });
  },
};
export default mod;
