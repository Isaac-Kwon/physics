/**
 * bld.requirements — from the physics question to the specification table.
 *   decay:  side view, schematic (decay length magnified): the collision point on the beam line, a D⁰ flies ≈ 0.1 mm
 *           (cτ = 123 µm) and decays into two tracks that cross three detector layers.
 *   miss:   the two tracks extrapolated back (dashed) miss the collision point; the miss distance d₀ is marked; a band
 *           around each extrapolation shows the blur from hit precision and scattering in the first layer.
 *   radius … radiation: the diagram moves to the top; the specification table builds row by row (ITS1 → ITS2), the row of
 *           the current step highlighted. radius: the first layer moves in (39 → 23 mm, positions in proportion);
 *           material: the layers get thinner (line width ∝ x/X0) and the band narrows; pitch: hits become pixel squares.
 *   table:  all rows, plus the further requirements in one line.
 * Numbers: src/data/building.ts (TDR via Reidt 2014; as built: LS2 paper).
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D } from '../shared/canvas2d';
import { BLD } from '../../data/building';
import { arrow, bold, clamp, dot, easeAll, fillRect, isNarrow, isState, line, makeClock, mix, nf, rect, textW, txt, wrapTxt } from './_common';

const STATES = ['decay', 'miss', 'radius', 'material', 'pitch', 'rate', 'radiation', 'table'] as const;
type St = (typeof STATES)[number];
const ROWS = ['radius', 'material', 'pitch', 'rate', 'radiation'] as const;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const F = (v: number, d = 0) => nf(ctx, v, d);
    const clk = makeClock(ctx);
    let state: St = 'decay';
    const idx = () => STATES.indexOf(state);
    const lv = { top: 0, miss: 0, r0: 0, thin: 0, pix: 0, table: 0 };
    const tgt = { ...lv };
    const rowA = ROWS.map(() => 0);
    const rowT = ROWS.map(() => 0);
    const rowH = ROWS.map(() => 0);
    const rowHT = ROWS.map(() => 0);
    const setTargets = () => {
      const i = idx();
      tgt.top = i >= 2 ? 1 : 0;
      tgt.miss = i >= 1 ? 1 : 0;
      tgt.r0 = i >= 2 ? 1 : 0;
      tgt.thin = i >= 3 ? 1 : 0;
      tgt.pix = i >= 4 ? 1 : 0;
      tgt.table = i >= 2 ? 1 : 0;
      ROWS.forEach((r, k) => {
        rowT[k] = i >= STATES.indexOf(r) ? 1 : 0;
        rowHT[k] = state === r ? 1 : 0;
      });
    };

    const R1 = BLD.R0_ITS1_MM.value as number;
    const RL = BLD.R_LAYERS_MM.value as readonly number[];
    const X1 = BLD.X0_ITS1_PCT.value as number;
    const X2 = BLD.X0_IB_BUILT_PCT.value as number;

    let shortPanel = false;
    const drawDiagram = (g: CanvasRenderingContext2D, x0: number, y0: number, w: number, h: number) => {
      const nar = w < 520;
      const yb = y0 + h * 0.62;
      const pv = x0 + w * 0.12;
      // scale: layer radii in proportion along the track direction (schematic)
      const k = (w * 0.78) / 50; // px per mm
      const sv = pv + Math.min(w * 0.12, 70); // decay point, decay length magnified
      const anim = state === 'decay';
      const flyP = anim ? clk.p(0.2, 0.9) : 1;
      const decP = anim ? clk.p(1.1, 1.0) : 1;
      const a0 = state === 'decay' ? 1 : 1;
      // beam line
      line(g, x0, yb, x0 + w, yb, th.fg, 1, 0.35 * a0, [5, 4]);
      txt(g, L('beam'), x0 + 2, yb + 13, { color: th.fg, alpha: 0.55 });
      // layers (vertical lines), first one moves from 39 to 23 mm
      const xs = RL.slice(0, 3).map((r) => pv + r * k * 0.95);
      // ITS1's first layer (39 mm) as a dashed ghost, from the radius step on
      if (lv.r0 > 0.02) {
        const xg = pv + R1 * k * 0.95;
        if (state === 'radius') arrow(g, xg, y0 + 26, xs[0] + 3, y0 + 26, th.accent, 1.2, clk.p(0.3, 0.6) * lv.r0);
      }
      const thick = 1 + (X1 / X2 - 1) * (1 - lv.thin); // line width ∝ x/X0 (ITS1 / ITS2 ratio)
      for (let i = 0; i < 3; i++) line(g, xs[i], y0 + 8, xs[i], y0 + h - 8, i === 0 ? th.fg : th.fg, Math.min(6, thick * 1.1), (i === 0 ? 0.6 : 0.4), []);
      if (lv.r0 > 0.02 && state === 'radius' && !shortPanel) {
        const a = clk.p(0.6, 0.5);
        txt(g, `${L('first')} ${F(R1)} → ${F(RL[0])} mm`, xs[0] + 6, y0 + 12, { mono: true, color: th.accent, alpha: a });
      }
      // collision point
      dot(g, pv, yb, 3.2, th.fg, 0.95);
      if (!nar || lv.top < 0.5) txt(g, L('collision'), pv, yb + 28, { color: th.fg, align: 'center', alpha: 0.75 });
      // D0 flight
      const sx = pv + (sv - pv) * flyP;
      line(g, pv, yb, sx, yb, th.accent, 2, 0.95);
      if (flyP > 0.98) {
        dot(g, sv, yb, 2.6, th.accent, 1);
        if (lv.top < 0.5) {
          txt(g, 'D⁰', (pv + sv) / 2, yb - 12, { color: th.accent, align: 'center', alpha: 0.95 });
          txt(g, `≈ ${F(0.1, 1)} mm`, (pv + sv) / 2, yb + 13, { mono: true, color: th.accent, align: 'center', alpha: 0.85 });
        }
      }
      // daughters
      const angs = [-0.42, 0.3];
      const xEnd = x0 + w - 6;
      for (const an of angs) {
        const tx = Math.cos(an);
        const ty = Math.sin(an);
        const len = (xEnd - sv) / tx;
        const ex = sv + tx * len * decP;
        const ey = yb + ty * len * decP;
        if (decP > 0.01) line(g, sv, yb, ex, ey, th.fg, 1.3, 0.9);
        // hits on the layers
        for (const xl of xs) {
          if (ex < xl) continue;
          const yl = yb + ty * ((xl - sv) / tx);
          if (lv.pix > 0.02) {
            const s = 3 + 3 * (1 - lv.pix);
            fillRect(g, xl - s, yl - s, 2 * s, 2 * s, th.accent, 0.85 * lv.pix);
          }
          dot(g, xl, yl, 2.4 * (1 - 0.5 * lv.pix), th.fg, 0.95);
        }
        // back-extrapolation and blur band
        if (lv.miss > 0.02) {
          const a = lv.miss * (state === 'miss' ? clk.p(0.2, 0.8) : 1);
          const bx = pv - w * 0.08;
          const by = yb + ty * ((bx - sv) / tx);
          line(g, sv, yb, bx, by, th.fg, 1, 0.7 * a, [4, 3]);
          // blur band at the collision point ∝ σ(d0) (relative scale, ITS1 → ITS2)
          const blur = (8 + 10 * (1 - lv.thin) + 4 * (1 - lv.r0)) * a;
          g.save();
          g.globalAlpha = (dark ? 0.16 : 0.13) * a;
          g.fillStyle = th.fg;
          g.beginPath();
          const nx = -ty;
          const ny = tx;
          const w0 = blur * 0.25;
          g.moveTo(xs[0] + nx * w0, yb + ty * ((xs[0] - sv) / tx) + ny * w0);
          g.lineTo(bx + nx * blur, by + ny * blur);
          g.lineTo(bx - nx * blur, by - ny * blur);
          g.lineTo(xs[0] - nx * w0, yb + ty * ((xs[0] - sv) / tx) - ny * w0);
          g.closePath();
          g.fill();
          g.restore();
        }
      }
      // d0 of the lower track: perpendicular from the collision point to its extrapolated line
      if (lv.miss > 0.02) {
        const a = lv.miss * (state === 'miss' ? clk.p(1.0, 0.6) : 1);
        const an = angs[1];
        const tx = Math.cos(an);
        const ty = Math.sin(an);
        // foot of the perpendicular from PV onto the line through SV with direction (tx, ty)
        const t = (pv - sv) * tx;
        const fx = sv + tx * t;
        const fy = yb + ty * t;
        line(g, pv, yb, fx, fy, th.accent, 1.5, a);
        if (lv.top < 0.5 || !nar) txt(g, L('d0'), fx - 6, fy + 14, { color: th.accent, align: 'right', alpha: a });
        if (state === 'miss') {
          const b = clk.p(1.8, 0.6);
          wrapTxt(g, L('blur'), x0 + w * 0.42, y0 + h - 18, w * 0.56, { color: th.fg, alpha: 0.75 * b });
        }
      }
      if (lv.top < 0.5) txt(g, L('notToScale'), x0 + w - 4, y0 + 12, { color: th.fg, align: 'right', alpha: 0.5 });
    };

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      easeAll(lv, tgt, dt, 0.5);
      for (let k = 0; k < ROWS.length; k++) {
        rowA[k] = dt <= 0 && (ctx.reducedMotion) ? rowT[k] : rowA[k] + (rowT[k] - rowA[k]) * (dt <= 0 ? 1 : Math.min(1, dt / 0.35));
        rowH[k] = rowH[k] + (rowHT[k] - rowH[k]) * (dt <= 0 ? 1 : Math.min(1, dt / 0.3));
      }
      const nar = isNarrow(w);
      const pad = nar ? 12 : 22;
      // diagram area: whole panel → top band
      // short panels (phones): the table replaces the diagram; tall panels: the diagram shrinks to a band on top
      const short = h < 420;
      shortPanel = short;
      const dh = short ? h - 2 * pad : h - 2 * pad - (h * 0.6 - pad) * lv.top;
      const dw = w - 2 * pad;
      if (!short || lv.top < 0.995) drawDiagram(g, pad, pad, dw, Math.max(90, dh));
      if (short && lv.top > 0.005) fillRect(g, 0, 0, w, h, th.bg, lv.top);

      // ---------------- table ----------------
      if (lv.table > 0.01) {
        const a = lv.table;
        const ty = short ? pad : pad + Math.max(90, dh) + (nar ? 4 : 12);
        const avail = h - ty - pad;
        const nRows = ROWS.length;
        const foot = state === 'table' ? (nar ? 30 : 34) : 0;
        const rh = Math.max(nar ? 34 : 30, Math.min(nar ? 40 : 46, (avail - 22 - foot) / nRows));
        const tw = w - 2 * pad;
        const c0 = pad;
        const c1 = pad + tw * (nar ? 0.4 : 0.42);
        const c2 = pad + tw * (nar ? 0.66 : 0.66);
        txt(g, L('itsOld'), c1, ty + 8, { color: th.fg, alpha: 0.65 * a });
        bold(g, L('itsNew'), c2, ty + 8, { color: th.fg, alpha: 0.95 * a });
        line(g, pad, ty + 18, pad + tw, ty + 18, th.fg, 1, 0.3 * a);
        const cells: Record<(typeof ROWS)[number], [string, string, string, string?]> = {
          radius: [L(nar ? 'rRadiusS' : 'rRadius'), `${F(R1)} mm`, `${F(RL[0])} mm`],
          material: [L(nar ? 'rMaterialS' : 'rMaterial'), `${F(X1, 2)} % $X_0$`, `${F(X2, 2)} % $X_0$`, `${L('goal')} ${F(BLD.X0_IB_TDR_PCT.value as number, 1)} %`],
          pitch: [L(nar ? 'rPitchS' : 'rPitch'), '50 × 425 µm', '27 × 29 µm', `${L('points')} ${F(BLD.RES_IB_UM.value as number)} µm`],
          rate: [L(nar ? 'rRateS' : 'rRate'), `${F(BLD.ITS1_RATE_KHZ.value as number)} kHz`, `${F(BLD.RATE_PBPB_KHZ.value as number)} kHz`, L('allCollisions')],
          radiation: [L(nar ? 'rRadS' : 'rRad'), '', `${F(BLD.TID_IB_KRAD.value as number)} krad`, `$10^{13}$ ${L('neq')}`],
        };
        ROWS.forEach((r, k) => {
          const ra = rowA[k] * a;
          if (ra < 0.01) return;
          const y = ty + 22 + k * rh;
          if (rowH[k] > 0.01) fillRect(g, pad - 6, y, tw + 12, rh - 2, th.accent, (dark ? 0.12 : 0.08) * rowH[k] * ra);
          const [name, old, nw, sub] = cells[r];
          const ym = sub ? y + rh / 2 - 7 : y + rh / 2;
          wrapTxt(g, name, c0, y + rh / 2 - (textW(g, name) > c1 - c0 - 8 ? 7 : 0), c1 - c0 - 8, { color: th.fg, alpha: 0.9 * ra, lineH: 14 });
          txt(g, old, c1, y + rh / 2, { mono: true, color: th.fg, alpha: 0.6 * ra });
          txt(g, nw, c2, ym, { mono: true, color: rowH[k] > 0.5 ? th.accent : th.fg, alpha: ra });
          if (sub) txt(g, sub, c2, ym + 15, { color: th.fg, alpha: 0.65 * ra });
          line(g, pad, y + rh - 1, pad + tw, y + rh - 1, th.fg, 1, 0.12 * ra);
        });
        if (state === 'table') {
          const fa = clk.p(0.4, 0.6) * a;
          const fy = ty + 22 + nRows * rh + 12;
          if (fy < h - 6) wrapTxt(g, L('also'), pad, fy, tw, { color: th.fg, alpha: 0.7 * fa, lineH: 15 });
        }
        void rect;
        void mix;
      }
      void clamp;
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'decay');
        setTargets();
        clk.reset();
        if (o.immediate || ctx.reducedMotion) {
          clk.finish();
          Object.assign(lv, tgt);
          for (let k = 0; k < ROWS.length; k++) {
            rowA[k] = rowT[k];
            rowH[k] = rowHT[k];
          }
        }
        c.invalidate();
      },
      resize: c.resize,
      setActive: c.setActive,
      dispose: c.dispose,
    };
  },
};
export default mod;
