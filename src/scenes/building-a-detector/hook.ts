/**
 * bld.hook — a chip is not a detector (topic hero).
 *   chip:   one ALPIDE chip, 30 × 15 mm (proportions true), its 32 matrix regions and the periphery strip (1.2 mm) along one
 *           long edge, with dimension lines.
 *   stave:  nine chips in a row = one inner-barrel stave (271 mm, plan view, to scale), and an end-on cross-section of what
 *           the chips sit on: flex circuit, chips, cold plate with two water pipes, carbon space frame. The cross-section is
 *           schematic (thicknesses exaggerated); layers appear one after another.
 *   barrel: end view of ITS2 to scale: 7 layers (r 23 … 393 mm), 12/16/20/24/30/42/48 staves, built from the inside out;
 *           an inset magnifies the inner barrel around the beam pipe (r 19.8 mm).
 *   share:  material of one outer-barrel half-stave (0.813 % X0, design report): the silicon chips (0.053 %) against everything
 *           else. Numbers from src/data/building.ts.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D } from '../shared/canvas2d';
import { BLD, OB_PARTS } from '../../data/building';
import { bold, clamp, easeAll, fillRect, isNarrow, isState, line, makeClock, mix, nf, rect, ring, rgba, txt, wrapTxt } from './_common';

const STATES = ['chip', 'stave', 'barrel', 'share'] as const;
type St = (typeof STATES)[number];

const R_MM = BLD.R_LAYERS_MM.value as readonly number[];
const N_STAVES = [12, 16, 20, 24, 30, 42, 48]; // BLD.N_STAVES note (LS2 paper, Table 4)
const STAVE_W_MM = [15, 15, 15, 60, 60, 60, 60]; // IB 15 mm; OB two half-staves of 30 mm side by side
const TOTAL = BLD.OB_BREAKDOWN.value as number;
const SI = OB_PARTS.find((p) => p.key === 'chip')!.pct;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const clk = makeClock(ctx);
    let state: St = 'chip';
    const lv = { chip: 1, stave: 0, barrel: 0, share: 0 };
    const tgt = { ...lv };
    const setTargets = () => {
      for (const k of STATES) tgt[k] = state === k ? 1 : 0;
    };
    const chipFill = mix(th.bg, th.accent, dark ? 0.28 : 0.2);
    const periFill = mix(th.bg, th.fg, dark ? 0.32 : 0.22);

    const drawChip = (g: CanvasRenderingContext2D, x: number, y: number, cw: number, ch: number, a: number, regions = true) => {
      fillRect(g, x, y, cw, ch, chipFill, a);
      const ph = (ch * 1.2) / 15;
      fillRect(g, x, y + ch - ph, cw, ph, periFill, a);
      if (regions && cw > 60) for (let k = 1; k < 32; k++) line(g, x + (k * cw) / 32, y, x + (k * cw) / 32, y + ch - ph, th.fg, 1, 0.12 * a);
      rect(g, x, y, cw, ch, th.fg, 1, 0.55 * a);
    };

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      easeAll(lv, tgt, dt, 0.4);
      const nar = isNarrow(w);
      const pad = nar ? 14 : 24;

      // ---------------- chip ----------------
      if (lv.chip > 0.01) {
        const a = lv.chip;
        const cw = Math.min(w - 2 * pad - (nar ? 30 : 120), (h - 140) * 2);
        const ch = cw / 2;
        const x = (w - cw) / 2;
        const y = (h - ch) / 2 - 10;
        drawChip(g, x, y, cw, ch, a);
        // dimension lines
        line(g, x, y - 16, x + cw, y - 16, th.fg, 1, 0.6 * a);
        line(g, x, y - 21, x, y - 11, th.fg, 1, 0.6 * a);
        line(g, x + cw, y - 21, x + cw, y - 11, th.fg, 1, 0.6 * a);
        txt(g, '30 mm', x + cw / 2, y - 28, { mono: true, color: th.fg, align: 'center', alpha: 0.85 * a });
        line(g, x - 16, y, x - 16, y + ch, th.fg, 1, 0.6 * a);
        line(g, x - 21, y, x - 11, y, th.fg, 1, 0.6 * a);
        line(g, x - 21, y + ch, x - 11, y + ch, th.fg, 1, 0.6 * a);
        g.save();
        g.translate(x - 26, y + ch / 2);
        g.rotate(-Math.PI / 2);
        txt(g, '15 mm', 0, 0, { mono: true, color: th.fg, align: 'center', alpha: 0.85 * a });
        g.restore();
        const ph = (ch * 1.2) / 15;
        txt(g, L(nar ? 'peripheryS' : 'periphery'), x + cw / 2, y + ch - ph / 2, { color: th.fg, align: 'center', alpha: 0.8 * a });
        bold(g, L('chipName'), x, y + ch + 24, { color: th.fg, alpha: a });
        txt(g, `${nf(ctx, 512)} × ${nf(ctx, 1024)} ${L('pixels')}`, x, y + ch + 44, { mono: true, color: th.fg, alpha: 0.8 * a });
      }

      // ---------------- stave ----------------
      if (lv.stave > 0.01) {
        const a = lv.stave;
        const Ls = w - 2 * pad;
        const cw = Ls / 9;
        const chh = cw / 2;
        const y0 = nar ? 46 : 54;
        bold(g, L('staveTitle'), pad, y0 - 24, { color: th.fg, alpha: a });
        for (let i = 0; i < 9; i++) {
          const ai = clk.p(0.1 + i * 0.09, 0.3) * a;
          drawChip(g, pad + i * cw + 0.5, y0, cw - 1, chh, ai, false);
        }
        const k = clk.p(0.9, 0.4) * a;
        line(g, pad, y0 + chh + 12, pad + Ls, y0 + chh + 12, th.fg, 1, 0.6 * k);
        line(g, pad, y0 + chh + 7, pad, y0 + chh + 17, th.fg, 1, 0.6 * k);
        line(g, pad + Ls, y0 + chh + 7, pad + Ls, y0 + chh + 17, th.fg, 1, 0.6 * k);
        txt(g, `${nf(ctx, (BLD.IB_STAVE_MM.value as readonly number[])[0])} mm`, pad + Ls / 2, y0 + chh + 26, { mono: true, color: th.fg, align: 'center', alpha: 0.85 * k });
        // cross-section (schematic)
        const yc = y0 + chh + 58;
        const avail = h - yc - pad - 20;
        const sw = Math.min(nar ? w * 0.42 : 260, avail * 1.4);
        const sx = pad + (nar ? 0 : Math.max(0, (w * 0.5 - sw) / 2));
        const u = sw / 15; // px per mm across the stave
        const hF = Math.max(3, 0.9 * u);
        const hC = Math.max(3, 0.7 * u);
        const hP = Math.max(5, 1.6 * u);
        const hT = 6.5 * u;
        const layers = [
          { key: 'lFlex', y: yc, hh: hF, fill: mix(th.bg, th.accent, dark ? 0.45 : 0.35), t0: 1.3 },
          { key: 'lChips', y: yc + hF, hh: hC, fill: chipFill, t0: 1.7 },
          { key: 'lPlate', y: yc + hF + hC, hh: hP, fill: mix(th.bg, th.fg, dark ? 0.3 : 0.28), t0: 2.1 },
          { key: 'lFrame', y: yc + hF + hC + hP, hh: hT, fill: '', t0: 2.5 },
        ];
        if (avail > 40) {
          txt(g, L('section'), sx, yc - 16, { color: th.fg, alpha: 0.7 * a });
          for (const ly of layers) {
            const la = clk.p(ly.t0, 0.4) * a;
            if (la < 0.01) continue;
            if (ly.key === 'lFrame') {
              // triangular carbon truss
              g.save();
              g.globalAlpha = 0.8 * la;
              g.strokeStyle = th.fg;
              g.lineWidth = 1.2;
              g.beginPath();
              g.moveTo(sx + 0.6 * u, ly.y);
              g.lineTo(sx + sw / 2, ly.y + ly.hh);
              g.lineTo(sx + sw - 0.6 * u, ly.y);
              g.stroke();
              g.restore();
            } else {
              fillRect(g, sx, ly.y, sw, ly.hh, ly.fill, 0.95 * la);
              rect(g, sx, ly.y, sw, ly.hh, th.fg, 1, 0.4 * la);
            }
            if (ly.key === 'lPlate') {
              for (const f of [0.26, 0.74]) {
                g.save();
                g.globalAlpha = 0.9 * la;
                g.fillStyle = th.accent2;
                g.beginPath();
                g.arc(sx + f * sw, ly.y + ly.hh / 2, Math.max(2, ly.hh * 0.32), 0, Math.PI * 2);
                g.fill();
                g.restore();
              }
            }
            // label to the right
            const lx = sx + sw + 14;
            const ly0 = ly.y + Math.min(ly.hh, 14) / 2;
            line(g, sx + sw + 2, ly0, lx - 3, ly0, th.fg, 1, 0.4 * la);
            wrapTxt(g, L(nar ? `${ly.key}S` : ly.key), lx, ly0, w - lx - pad, { color: ly.key === 'lPlate' ? th.fg : th.fg, alpha: 0.88 * la });
          }
          txt(g, L('schematic'), sx, layers[3].y + layers[3].hh + 18, { color: th.fg, alpha: 0.55 * clk.p(2.6, 0.4) * a });
        }
      }

      // ---------------- barrel ----------------
      if (lv.barrel > 0.01 || lv.share > 0.01) {
        const a = lv.barrel + 0.25 * lv.share;
        const R = (nar ? Math.min(w * 0.3, (h - 50) / 2) : Math.min(w * 0.3, h * 0.44)) * (1 - 0.45 * lv.share);
        const cx = nar ? pad + R + 6 : pad + R + 10 + (w * 0.5 - R - pad) * 0.35 * (1 - lv.share);
        const cy = nar ? h / 2 + 10 - (h / 2 - R - pad) * lv.share : h / 2 - 0.25 * h * lv.share;
        const k = R / 400;
        for (let li = 0; li < 7; li++) {
          const la = (state === 'barrel' ? clk.p(0.15 + li * 0.25, 0.35) : 1) * a;
          if (la < 0.01) continue;
          const r = R_MM[li] * k;
          const n = N_STAVES[li];
          const half = (STAVE_W_MM[li] * k) / 2;
          const tilt = li < 3 ? 0.21 : 0.05;
          g.save();
          g.strokeStyle = li < 3 ? th.accent : th.fg;
          g.globalAlpha = (li < 3 ? 0.95 : dark ? 0.65 : 0.7) * la;
          g.lineWidth = li < 3 ? 1 : 1.4;
          g.beginPath();
          for (let s2 = 0; s2 < n; s2++) {
            const ph = (s2 * 2 * Math.PI) / n;
            const px = cx + Math.cos(ph) * r;
            const py = cy + Math.sin(ph) * r;
            const tx = -Math.sin(ph + tilt);
            const ty = Math.cos(ph + tilt);
            g.moveTo(px - tx * half, py - ty * half);
            g.lineTo(px + tx * half, py + ty * half);
          }
          g.stroke();
          g.restore();
        }
        // inset: inner barrel magnified
        const ia = clk.p(1.0, 0.5) * lv.barrel;
        if (ia > 0.01) {
          const Ri = nar ? Math.min(w - pad - (cx + R) - 28, 64) / 1 : Math.min(R * 0.55, 110);
          const ix = nar ? w - pad - Ri : cx + R + 24 + Ri;
          const iy = nar ? cy + 6 : cy - R * 0.25;
          if (Ri > 30 && ix + Ri < w && iy + Ri + 16 < h) {
            const ki = Ri / 45;
            ring(g, ix, iy, Ri, th.fg, 1, 0.35 * ia);
            line(g, cx + (Ri / ki) * k * 0.98, cy, ix - Ri, iy, th.fg, 1, 0.25 * ia, [3, 3]);
            ring(g, cx, cy, 45 * k, th.fg, 1, 0.35 * ia);
            ring(g, ix, iy, (BLD.BEAMPIPE_R_MM.value as number) * ki, th.fg, 1, 0.5 * ia);
            for (let li = 0; li < 3; li++) {
              const r = R_MM[li] * ki;
              const n = N_STAVES[li];
              const half = (15 * ki) / 2;
              g.save();
              g.strokeStyle = th.accent;
              g.globalAlpha = 0.95 * ia;
              g.lineWidth = 1.6;
              g.beginPath();
              for (let s2 = 0; s2 < n; s2++) {
                const ph = (s2 * 2 * Math.PI) / n;
                const tx = -Math.sin(ph + 0.21);
                const ty = Math.cos(ph + 0.21);
                const px = ix + Math.cos(ph) * r;
                const py = iy + Math.sin(ph) * r;
                g.moveTo(px - tx * half, py - ty * half);
                g.lineTo(px + tx * half, py + ty * half);
              }
              g.stroke();
              g.restore();
            }
            txt(g, L('innerBarrel'), ix, iy + Ri + 14, { color: th.fg, align: 'center', alpha: 0.8 * ia });
            txt(g, L('beamPipe'), ix, iy, { color: th.fg, align: 'center', alpha: 0.6 * ia });
          }
        }
        const ta = clk.p(2.0, 0.5) * lv.barrel;
        if (ta > 0.01) {
          const tx0 = nar ? pad : Math.min(w - 230, cx + R + 24);
          const ty0 = nar ? 18 : cy + R * 0.55;
          const lines = [
            `${nf(ctx, 7)} ${L('layers')} · ${nf(ctx, BLD.N_STAVES.value as number)} ${L('staves')}`,
            `${nf(ctx, BLD.N_CHIPS.value as number)} ${L('chipsWord')}`,
          ];
          if (nar) txt(g, lines.join(' · '), tx0, ty0, { color: th.fg, alpha: 0.9 * ta });
          else {
            bold(g, lines[0], tx0, ty0, { color: th.fg, alpha: ta });
            txt(g, lines[1], tx0, ty0 + 20, { color: th.fg, alpha: 0.9 * ta });
            txt(g, `r = ${nf(ctx, R_MM[0])} … ${nf(ctx, R_MM[6])} mm`, tx0, ty0 + 40, { mono: true, color: th.fg, alpha: 0.75 * ta });
          }
        }
      }

      // ---------------- share ----------------
      if (lv.share > 0.01) {
        const a = lv.share;
        const bw = w - 2 * pad;
        const by = nar ? h * 0.6 : h * 0.62;
        const bh = 22;
        const grow = clk.p(0.3, 1.0);
        const xs = pad + (SI / TOTAL) * bw;
        wrapTxt(g, L('shareTitle'), pad, by - 46, bw, { color: th.fg, alpha: 0.9 * a });
        fillRect(g, pad, by, (xs - pad) * grow, bh, th.accent, 0.95 * a);
        const ra = clk.p(1.1, 0.8) * a;
        fillRect(g, xs + 1, by, (pad + bw - xs - 1) * grow, bh, mix(th.bg, th.fg, dark ? 0.35 : 0.3), ra);
        rect(g, pad, by, bw * grow, bh, th.fg, 1, 0.45 * a);
        txt(g, `${L('silicon')} ${ctx.formatNumber(SI, { maximumFractionDigits: 3 })} %`, pad, by - 12, { color: th.accent, alpha: a });
        const restTxt = `${L('everythingElse')} ${ctx.formatNumber(TOTAL - SI, { maximumFractionDigits: 2 })} %`;
        txt(g, restTxt, pad + bw, by + bh + 16, { color: th.fg, align: 'right', alpha: 0.9 * ra });
        wrapTxt(g, L('restList'), pad + (nar ? 0 : bw * 0.3), by + bh + (nar ? 38 : 38), nar ? bw : bw * 0.7, { color: th.fg, alpha: 0.65 * ra, align: 'left' });
        void rgba;
      }
      void clamp;
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'chip');
        setTargets();
        clk.reset();
        if (o.immediate || ctx.reducedMotion) {
          clk.finish();
          Object.assign(lv, tgt);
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
