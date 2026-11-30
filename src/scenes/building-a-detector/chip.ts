/**
 * bld.chip — designing the ALPIDE chip.
 *   floorplan: the chip (30 × 15 mm, proportions true) with its pixel matrix and periphery strip (1.2 mm); a magnifier shows
 *              a few pixels of 29.24 × 26.88 µm (true aspect).
 *   pixel:     cross-section of one pixel drawn to scale in depth: epitaxial layer ≈ 25 µm on the substrate, thinned to
 *              50 µm in total; the small collection electrode; the in-pixel circuits (amplifier, discriminator, memory) on a
 *              deep p-well that keeps them from collecting charge; the metal stack is drawn 8 µm (schematic). Electrons freed
 *              along a track diffuse to the electrode (schematic motion).
 *   power:     power per chip, stacked: analogue 24 + digital 130 + data link 52 mW; then power density: inner barrel 47 vs the
 *              design-report limit 300 mW/cm², outer barrel 35 vs 100.
 *   thin:      thickness to scale: a typical 300 µm hybrid sensor, the 100 µm outer and 50 µm inner ALPIDE, with x/X0
 *              (X0 of silicon 9.37 cm); a 50 µm strip shown bent.
 * Numbers: src/data/building.ts (LS2 paper §2.3, TDR via Reidt 2014), src/data/semiconductor.ts (typical sensor).
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D, mulberry32 } from '../shared/canvas2d';
import { BLD } from '../../data/building';
import { SC } from '../../data/semiconductor';
import { bold, dot, easeAll, fillRect, isNarrow, isState, line, makeClock, mix, nf, rect, txt, wrapTxt } from './_common';

const STATES = ['floorplan', 'pixel', 'power', 'thin'] as const;
type St = (typeof STATES)[number];
const [PX, PZ] = BLD.PITCH_UM.value as readonly number[]; // 26.88 × 29.24
const EPI = 25;
const TOT = BLD.THICK_IB_UM.value as number;
const METAL = 8;
const X0_UM = (BLD.X0_SI_CM.value as number) * 1e4;
const x0pct = (um: number) => (um / X0_UM) * 100;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const F = (v: number, d = 0) => nf(ctx, v, d);
    const clk = makeClock(ctx);
    let state: St = 'floorplan';
    const lv = { floorplan: 1, pixel: 0, power: 0, thin: 0 };
    const tgt = { ...lv };
    const chipFill = mix(th.bg, th.accent, dark ? 0.28 : 0.2);
    const periFill = mix(th.bg, th.fg, dark ? 0.32 : 0.22);
    const rnd = mulberry32(11);
    const electrons = Array.from({ length: 26 }, (_, i) => ({ y: (i + rnd()) / 26, dx: (rnd() - 0.5) * 0.3, d: 0.6 + 0.8 * rnd() }));

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      easeAll(lv, tgt, dt, 0.4);
      const nar = isNarrow(w);
      const pad = nar ? 12 : 24;

      // ---------------- floorplan ----------------
      if (lv.floorplan > 0.01) {
        const a = lv.floorplan;
        const cw = nar ? w * 0.56 : Math.min(w * 0.5, (h - 160) * 2);
        const ch = cw / 2;
        const x = pad;
        const y = nar ? 40 : (h - ch) / 2 - 30;
        fillRect(g, x, y, cw, ch, chipFill, a);
        const ph = (ch * 1.2) / 15;
        fillRect(g, x, y + ch - ph, cw, ph, periFill, a);
        for (let k = 1; k < 32; k++) line(g, x + (k * cw) / 32, y, x + (k * cw) / 32, y + ch - ph, th.fg, 1, 0.1 * a);
        rect(g, x, y, cw, ch, th.fg, 1, 0.55 * a);
        bold(g, L('process'), x, y - 18, { color: th.fg, alpha: a });
        txt(g, `30 × 15 mm · ${F(512)} × ${F(1024)} ${L('pixels')}`, x, y + ch + 16, { mono: true, color: th.fg, alpha: 0.8 * a });
        wrapTxt(g, L(nar ? 'peripheryS' : 'periphery'), x, y + ch + 36, nar ? w - 2 * pad : cw, { color: th.fg, alpha: 0.75 * a });
        // magnifier
        const za = clk.p(0.6, 0.6) * a;
        const mx = x + cw * 0.08;
        const my = y + ch * 0.12;
        const ms = Math.max(6, cw * 0.05);
        rect(g, mx, my, ms, ms, th.accent, 1.2, za);
        const zw = nar ? w - x - cw - pad - 16 : Math.min(w - x - cw - pad - 40, 260);
        if (zw > 70) {
          const zx = x + cw + (nar ? 16 : 40);
          const nC = 5;
          const nR = 4;
          const cell = zw / nC;
          const cellH = (cell * PX) / PZ;
          const zy = nar ? y : y + ch / 2 - (nR * cellH) / 2;
          line(g, mx + ms, my, zx, zy, th.accent, 1, 0.5 * za, [3, 3]);
          line(g, mx + ms, my + ms, zx, zy + nR * cellH, th.accent, 1, 0.5 * za, [3, 3]);
          for (let r = 0; r < nR; r++)
            for (let k = 0; k < nC; k++) {
              const cx = zx + k * cell;
              const cy = zy + r * cellH;
              fillRect(g, cx + 1, cy + 1, cell - 2, cellH - 2, chipFill, za);
              rect(g, cx + 0.5, cy + 0.5, cell - 1, cellH - 1, th.fg, 1, 0.35 * za);
              dot(g, cx + cell * 0.5, cy + cellH * 0.5, Math.max(1.2, cell * 0.05), th.accent, 0.9 * za);
            }
          txt(g, `${ctx.formatNumber(PZ, { maximumFractionDigits: 2 })} µm`, zx + cell / 2, zy + nR * cellH + 14, { mono: true, color: th.fg, align: 'center', alpha: 0.8 * za });
          if (!nar) txt(g, `${ctx.formatNumber(PX, { maximumFractionDigits: 2 })} µm`, zx + nC * cell + 8, zy + cellH / 2, { mono: true, color: th.fg, alpha: 0.8 * za });
          if (!nar) txt(g, L('electrode'), zx, zy - 14, { color: th.fg, alpha: 0.7 * za });
        }
      }

      // ---------------- pixel cross-section ----------------
      if (lv.pixel > 0.01) {
        const a = lv.pixel;
        const k = Math.min((h - 70) / (TOT + METAL), (w * (nar ? 0.42 : 0.4)) / PZ);
        const pw = PZ * k;
        const x = pad + (nar ? 0 : 20);
        const ySurf = 36 + METAL * k;
        // metal stack (schematic)
        fillRect(g, x, ySurf - METAL * k, pw, METAL * k, mix(th.bg, th.accent2, dark ? 0.2 : 0.14), a);
        // epitaxial layer and substrate
        fillRect(g, x, ySurf, pw, EPI * k, mix(th.bg, th.accent, dark ? 0.16 : 0.12), a);
        fillRect(g, x, ySurf + EPI * k, pw, (TOT - EPI) * k, mix(th.bg, th.fg, dark ? 0.24 : 0.18), a);
        rect(g, x, ySurf - METAL * k, pw, (TOT + METAL) * k, th.fg, 1, 0.45 * a);
        line(g, x, ySurf + EPI * k, x + pw, ySurf + EPI * k, th.fg, 1, 0.35 * a, [3, 3]);
        // deep p-well under the circuits, opening around the electrode
        const ex = x + pw * 0.22;
        const ew = 2 * k;
        const hole = 3 * k;
        fillRect(g, ex + ew / 2 + hole, ySurf, x + pw - (ex + ew / 2 + hole), 3 * k, mix(th.bg, th.fg, dark ? 0.45 : 0.4), a);
        fillRect(g, x, ySurf, Math.max(0, ex - ew / 2 - hole - x), 3 * k, mix(th.bg, th.fg, dark ? 0.45 : 0.4), a);
        // collection electrode
        fillRect(g, ex - ew / 2, ySurf, ew, 1.6 * k, th.accent, a);
        // circuit blocks on the p-well (symbolic)
        const bx0 = ex + ew / 2 + hole + 1.5 * k;
        const bw = (x + pw - bx0 - 2 * k) / 3;
        const blocks = ['amp', 'disc', 'mem'];
        blocks.forEach((b, i) => {
          const bx = bx0 + i * bw;
          fillRect(g, bx + 1, ySurf - 2.2 * k, bw - 2, 2 * k, mix(th.bg, th.fg, dark ? 0.55 : 0.5), a);
          if (bw > 26) txt(g, L(b), bx + bw / 2, ySurf - 1.2 * k, { color: th.bg, align: 'center', alpha: a });
        });
        // a track through the pixel and its electrons diffusing to the electrode
        const tx = x + pw * 0.62;
        line(g, tx - 6, ySurf - METAL * k - 8, tx + 6, ySurf + TOT * k + 8, th.fg, 1.2, 0.7 * a);
        const pr = state === 'pixel' ? clk.p(0.8, 2.2) : 1;
        for (const e of electrons) {
          const y0 = ySurf + e.y * EPI * k;
          const x0 = tx - 6 + ((y0 - (ySurf - METAL * k - 8)) / (TOT * k + METAL * k + 16)) * 12;
          const t = Math.min(1, pr * e.d * 1.2);
          const px = x0 + (ex - x0) * t + Math.sin(e.y * 40 + t * 6) * 3 * (1 - t) + e.dx * k * 3 * (1 - t);
          const py = y0 + (ySurf + 1.6 * k - y0) * t;
          dot(g, px, py, 1.8, th.accent, (t < 1 ? 0.9 : 0.0) * a);
        }
        // labels
        const lx = x + pw + 16;
        const lw = w - lx - pad;
        const lab = (yy: number, key: string, mono = false, col = th.fg) => {
          line(g, x + pw + 2, yy, lx - 4, yy, th.fg, 1, 0.35 * a);
          wrapTxt(g, L(key), lx, yy, lw, { color: col, alpha: 0.88 * a, mono, lineH: 14 });
        };
        lab(ySurf - 1.2 * k - 4, nar ? 'circuitsS' : 'circuits');
        lab(ySurf + 2 * k + 10, nar ? 'pwellS' : 'pwell');
        lab(ySurf + EPI * k * 0.6, nar ? 'epiS' : 'epi');
        lab(ySurf + (EPI + (TOT - EPI) / 2) * k, nar ? 'substrateS' : 'substrate');
        txt(g, L('electrodeShort'), ex, ySurf - METAL * k - 10, { color: th.accent, align: 'center', alpha: a });
        const ny = Math.min(h - 18, ySurf + TOT * k + 22);
        txt(g, `${L('threshold')} ≈ ${F(BLD.THR_E.value as number)} e · ${L('noise')} ≈ ${F(BLD.ENC_E.value as number)} e`, pad, ny, { mono: true, color: th.fg, alpha: 0.85 * a * clk.p(1.6, 0.6) });
      }

      // ---------------- power ----------------
      if (lv.power > 0.01) {
        const a = lv.power;
        const bw = w - 2 * pad;
        const parts = [
          { k: 'pAnalog', v: BLD.P_ANALOG_MW.value as number, c: th.accent2 },
          { k: 'pDigital', v: BLD.P_DIGITAL_MW.value as number, c: th.accent },
          { k: 'pLink', v: BLD.P_LINK_MW.value as number, c: th.fg },
        ];
        const tot = parts.reduce((s2, p) => s2 + p.v, 0);
        const max = 250;
        const y1 = nar ? 46 : 70;
        bold(g, L('perChip'), pad, y1 - 20, { color: th.fg, alpha: a });
        let acc = 0;
        parts.forEach((p, i) => {
          const pa = clk.p(0.2 + 0.5 * i, 0.5) * a;
          const x = pad + (acc / max) * bw;
          const ww = (p.v / max) * bw;
          fillRect(g, x, y1, ww - 1, 20, p.c, (p.c === th.fg ? 0.45 : 0.85) * pa);
          const lbl = `${L(p.k)} ${F(p.v)} mW`;
          const ly = y1 + 34 + i * 16;
          line(g, x + 1, y1 + 21, x + 1, ly - 6, th.fg, 1, 0.35 * pa);
          txt(g, lbl, x + 4, ly, { color: th.fg, alpha: 0.85 * pa });
          acc += p.v;
        });
        const ta = clk.p(1.7, 0.5) * a;
        txt(g, `≈ ${F(tot)} mW`, pad + (tot / max) * bw + 6, y1 + 10, { mono: true, color: th.fg, alpha: ta });
        // power density vs limits
        const y2 = y1 + (nar ? 104 : 124);
        bold(g, L('density'), pad, y2 - 20, { color: th.fg, alpha: ta });
        const dmax = 320;
        const rows = [
          { k: 'ib', v: BLD.PD_IB.value as number, lim: BLD.POWER_REQ_IB.value as number },
          { k: 'ob', v: BLD.PD_OB.value as number, lim: BLD.POWER_REQ_OB.value as number },
        ];
        rows.forEach((r, i) => {
          const ra = clk.p(2.1 + 0.5 * i, 0.5) * a;
          const yy = y2 + i * (nar ? 46 : 52);
          const lw = nar ? 0 : 110;
          const bx = pad + lw;
          const bww = bw - lw - (nar ? 0 : 40);
          if (nar) txt(g, L(r.k), bx, yy - 8, { color: th.fg, alpha: 0.85 * ra });
          else txt(g, L(r.k), pad, yy + 8, { color: th.fg, alpha: 0.85 * ra });
          const yb = nar ? yy : yy;
          fillRect(g, bx, yb, (r.v / dmax) * bww, 16, th.accent, 0.9 * ra);
          txt(g, `${F(r.v)} mW/cm²`, bx + (r.v / dmax) * bww + 6, yb + 8, { mono: true, color: th.fg, alpha: ra });
          const lx = bx + (r.lim / dmax) * bww;
          line(g, lx, yb - 4, lx, yb + 20, th.fg, 1.2, 0.7 * ra, [3, 3]);
          txt(g, `${L('limit')} ${F(r.lim)}`, lx, yb + 30, { color: th.fg, align: lx > w - 90 ? 'right' : 'center', alpha: 0.7 * ra });
        });
        const fa = clk.p(3.0, 0.6) * a;
        const fy = y2 + 2 * (nar ? 46 : 52) + 18;
        if (fy < h - 8) wrapTxt(g, L('perPixel').replace('{p}', F(BLD.PIXEL_NW.value as number)), pad, fy, bw, { color: th.fg, alpha: 0.7 * fa });
      }

      // ---------------- thin ----------------
      if (lv.thin > 0.01) {
        const a = lv.thin;
        const slabs = [
          { k: 'typical', t: SC.SENSOR_THICKNESS_UM.value as number, c: th.fg },
          { k: 'outer', t: BLD.THICK_OB_UM.value as number, c: th.accent },
          { k: 'inner', t: BLD.THICK_IB_UM.value as number, c: th.accent },
        ];
        const k = Math.min((h * (nar ? 0.42 : 0.45)) / 300, 1.2);
        const sw = nar ? (w - 2 * pad) / 3 - 10 : Math.min(140, (w - 2 * pad) / 5);
        const base = 50 + 300 * k;
        slabs.forEach((sl, i) => {
          const sa = clk.p(0.2 + 0.4 * i, 0.5) * a;
          const x = pad + i * (sw + (nar ? 12 : 30));
          fillRect(g, x, base - sl.t * k, sw, sl.t * k, sl.c === th.fg ? mix(th.bg, th.fg, 0.35) : chipFill, sa);
          rect(g, x, base - sl.t * k, sw, sl.t * k, th.fg, 1, 0.5 * sa);
          txt(g, `${F(sl.t)} µm`, x, base + 14, { mono: true, color: th.fg, alpha: sa });
          txt(g, `${ctx.formatNumber(x0pct(sl.t), { maximumFractionDigits: 2, minimumFractionDigits: 2 })} % $X_0$`, x, base + 30, { mono: true, color: sl.c === th.fg ? th.fg : th.accent, alpha: sa });
          wrapTxt(g, L(nar ? `${sl.k}S` : sl.k), x, base + 48, sw + (nar ? 8 : 24), { color: th.fg, alpha: 0.75 * sa, lineH: 14 });
        });
        // a 50 µm strip, bent
        const ba = clk.p(1.6, 0.8) * a;
        if (!nar && ba > 0.01) {
          const bx = pad + 3 * (sw + 30) + 20;
          const R = Math.min(w - bx - pad, 160) * 0.6;
          if (R > 30) {
            g.save();
            g.globalAlpha = ba;
            g.strokeStyle = th.accent;
            g.lineWidth = Math.max(1.5, 50 * k);
            g.beginPath();
            g.arc(bx + R, base - 10, R, Math.PI * 1.05, Math.PI * 1.95);
            g.stroke();
            g.restore();
            wrapTxt(g, L('bent'), bx, base + 14, R * 2 + 10, { color: th.fg, alpha: 0.75 * ba });
          }
        }
        txt(g, L('toScale'), pad, 24, { color: th.fg, alpha: 0.6 * a });
      }
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'floorplan');
        for (const k of STATES) tgt[k] = state === k ? 1 : 0;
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
