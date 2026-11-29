/**
 * obs.lifetimes — T2, steps (inside a schematic Figure). How far does a particle get before it decays?
 * Log axis of the mean decay length at rest, cτ (metres), 10⁻¹⁷ … 10¹² m, plus a "stable" column.
 * Values (PDG, rounded): Z 7.9e-17 · W 9.5e-17 · top 1.4e-16 (from widths, cτ = ħc/Γ) · H 4.8e-14 (SM width 4.1 MeV) · π⁰ 2.5e-8 ·
 * τ 8.7e-5 · D⁰ 1.2e-4 · B⁰ 4.6e-4 · K⁰_S 2.7e-2 · Λ 7.9e-2 · K± 3.7 · π± 7.8 · K⁰_L 15 · μ 659 · n 2.6e11 · stable: e, p, γ, ν.
 * Reference marks below the axis: proton radius ~1 fm, atom ~0.1 nm, a collider detector (beam pipe ~cm … outer ~10 m), Earth–Sun.
 *   ruler: every particle, same colour.
 *   reach: particles that typically cross a detector (cτ ≳ 1 m, or stable) in the accent colour; the detector band highlighted.
 *   short: two groups bracketed — a visible displaced decay point (μm–cm: τ, D, B, K⁰_S, Λ) in accent2, and
 *          "decay products only" (Z, W, top, H, π⁰).
 * The decay length in the lab is βγcτ, longer for fast particles (said in the text). lightReady.
 */
import type { SceneModule } from '../shared/types';
import { createStage, kit, xfade, type G } from './_obs-common';

const STATES = ['ruler', 'reach', 'short'] as const;
type P = { reach: number; short: number };
const T: Record<string, P> = { ruler: { reach: 0, short: 0 }, reach: { reach: 1, short: 0 }, short: { reach: 0, short: 1 } };

type Grp = 'reach' | 'vtx' | 'prod';
interface Pt {
  tex: string;
  ct: number; // m; Infinity = stable
  grp: Grp;
  row: number;
}
const PTS: Pt[] = [
  { tex: 'Z', ct: 7.9e-17, grp: 'prod', row: 0 },
  { tex: 'W', ct: 9.5e-17, grp: 'prod', row: 1 },
  { tex: 't', ct: 1.4e-16, grp: 'prod', row: 2 },
  { tex: 'H', ct: 4.8e-14, grp: 'prod', row: 0 },
  { tex: '\\pi^0', ct: 2.5e-8, grp: 'prod', row: 0 },
  { tex: '\\tau', ct: 8.7e-5, grp: 'vtx', row: 0 },
  { tex: 'D^0', ct: 1.23e-4, grp: 'vtx', row: 1 },
  { tex: 'B^0', ct: 4.55e-4, grp: 'vtx', row: 2 },
  { tex: 'K^0_S', ct: 2.68e-2, grp: 'vtx', row: 0 },
  { tex: '\\Lambda', ct: 7.89e-2, grp: 'vtx', row: 1 },
  { tex: 'K^\\pm', ct: 3.71, grp: 'reach', row: 0 },
  { tex: '\\pi^\\pm', ct: 7.8, grp: 'reach', row: 1 },
  { tex: 'K^0_L', ct: 15.3, grp: 'reach', row: 2 },
  { tex: '\\mu', ct: 659, grp: 'reach', row: 0 },
  { tex: 'n', ct: 2.63e11, grp: 'reach', row: 0 },
  { tex: 'e', ct: Infinity, grp: 'reach', row: 0 },
  { tex: 'p', ct: Infinity, grp: 'reach', row: 1 },
  { tex: '\\gamma', ct: Infinity, grp: 'reach', row: 2 },
  { tex: '\\nu', ct: Infinity, grp: 'reach', row: 3 },
];
const LMIN = -17;
const LMAX = 12;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx) {
    const K = kit(ctx);
    const L = (k: string) => ctx.label(k);
    return createStage<P>(ctx, {
      states: STATES,
      targets: T,
      draw(g: G, s, P0) {
        const P = { reach: xfade(P0.reach), short: xfade(P0.short) };
        const W = s.w;
        const H = s.h;
        const narrow = W < 560;
        const x0 = narrow ? 18 : 40;
        const xStable = W - (narrow ? 34 : 56);
        const x1 = xStable - (narrow ? 30 : 46);
        const X = (ct: number) => (ct === Infinity ? xStable : x0 + ((Math.log10(ct) - LMIN) / (LMAX - LMIN)) * (x1 - x0));
        const ay = H * 0.64;
        const rowH = Math.max(16, Math.min(H * 0.075, 34));

        // detector band
        const bx0 = X(1e-2);
        const bx1 = X(20);
        g.save();
        g.fillStyle = K.accent;
        g.globalAlpha = (K.dark ? 0.08 : 0.1) + 0.12 * P.reach;
        g.fillRect(bx0, ay - rowH * 4.6, bx1 - bx0, rowH * 4.6 + 26);
        g.restore();

        // axis
        K.line(g, x0, ay, x1, ay, K.fg, 0.55, 1);
        for (let e = LMIN + 2; e <= LMAX; e += 3) {
          const x = X(10 ** e);
          K.line(g, x, ay, x, ay + 4, K.fg, 0.55, 1);
          K.math(g, `10^{${e}}`, x, ay + 16, { align: 'center', size: narrow ? 10 : 13, alpha: 0.75 });
        }
        K.math(g, 'c\\tau\\ (\\mathrm{m})', x1, ay + 32, { align: 'right', size: 12, alpha: 0.8 });
        // stable column
        K.line(g, xStable - 14, ay, xStable + 14, ay, K.fg, 0.55, 1, [2, 3]);
        K.txt(g, L('stable'), xStable, ay + 14, { align: 'center', alpha: 0.7, size: narrow ? 10 : 13 });

        // reference marks below
        const ry = ay + (narrow ? 58 : 76);
        const refs: [number, string][] = [
          [1e-15, L('proton')],
          [1e-10, L('atom')],
          [1.5e11, L('sun')],
        ];
        for (const [v, lab] of refs) {
          const x = X(v);
          K.line(g, x, ry - 8, x, ry - 2, K.fg, 0.5, 1);
          K.txt(g, lab, x, ry + 8, { align: 'center', alpha: 0.65, size: narrow ? 10 : 13 });
        }
        K.line(g, bx0, ry - 5, bx1, ry - 5, K.accent, 0.8, 1.5);
        K.txt(g, L('detector'), (bx0 + bx1) / 2, ry + 8, { align: 'center', alpha: 0.8, color: K.accent, size: narrow ? 10 : 13 });

        // particles
        for (const p of PTS) {
          const x = X(p.ct);
          let col = K.fg;
          let a = 0.85;
          if (P.reach > 0) {
            col = p.grp === 'reach' ? K.accent : K.fg;
            a = p.grp === 'reach' ? 1 : 0.85 - 0.55 * P.reach;
          }
          if (P.short > 0) {
            col = p.grp === 'vtx' ? K.accent2 : p.grp === 'prod' ? K.fg : K.fg;
            a = p.grp === 'reach' ? 0.85 - 0.55 * P.short : 1;
          }
          const ly = ay - (narrow ? 14 : 18) - p.row * rowH;
          K.dot(g, x, ay, narrow ? 3 : 3.5, col, a);
          if (p.row > 0) K.line(g, x, ay - 4, x, ly + 7, K.fg, 0.25 * a, 1);
          K.math(g, p.tex, x, ly, { align: 'center', size: narrow ? 12 : 17, color: col === K.fg ? undefined : col, alpha: a });
        }

        // group brackets (short)
        if (P.short > 0.01) {
          const by = ay - rowH * 4.2;
          const br = (a0: number, a1: number, lab: string, col: string) => {
            K.line(g, a0, by, a1, by, col, 0.8 * P.short, 1.25);
            K.line(g, a0, by, a0, by + 6, col, 0.8 * P.short, 1.25);
            K.line(g, a1, by, a1, by + 6, col, 0.8 * P.short, 1.25);
            K.txt(g, lab, (a0 + a1) / 2, by - 12, { align: 'center', alpha: 0.9 * P.short, color: col === K.fg ? undefined : col, size: narrow ? 10 : 13 });
          };
          br(X(5e-17) - 6, X(4e-8) + 6, L('productsOnly'), K.fg);
          br(X(6e-5) - 6, X(1.2e-1) + 6, L('displaced'), K.accent2);
        }
        if (P.reach > 0.01) {
          const by = ay - rowH * 4.2;
          K.line(g, X(2), by, xStable + 10, by, K.accent, 0.8 * P.reach, 1.25);
          K.line(g, X(2), by, X(2), by + 6, K.accent, 0.8 * P.reach, 1.25);
          K.line(g, xStable + 10, by, xStable + 10, by + 6, K.accent, 0.8 * P.reach, 1.25);
          K.txt(g, L('finalState'), (X(2) + xStable) / 2, by - 12, { align: 'center', alpha: 0.95 * P.reach, color: K.accent, size: narrow ? 10 : 13 });
        }
      },
    });
  },
};
export default mod;
