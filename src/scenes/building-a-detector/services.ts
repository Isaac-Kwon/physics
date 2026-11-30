/**
 * bld.services — power in, data out (schematic chain; counts and rates from the ALICE papers, cable routes simplified).
 *   power: power boards → modules, 1.8 V and substrate bias (accent); a small voltage-vs-distance sketch (cable drop, flat after
 *          the regulator). Data path dim.
 *   data:  chips → copper (up to 8 m) → readout units (FPGA) → optical fibre → counting room (accent2); dots = packets, slowed down.
 *   rate:  chain compresses and dims; a log rate axis with ITS1 limit, Pb–Pb rate at the LHC, ITS2 saturation and the margin.
 * Wide panel: horizontal chain (left = inside the detector). Narrow panel: vertical chain (top = detector).
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D } from '../shared/canvas2d';
import { FONT_MONO } from '../shared/plot';
import { BLD } from '../../data/building';
import { arrow, clamp, dot, easeAll, isNarrow, isState, line, makeClock, nf, textW, txt as txtRaw } from './_common';

/** Text that is skipped when (nearly) invisible. */
const txt: typeof txtRaw = (g, s, x, y, o) => {
  if ((o.alpha ?? 0.9) > 0.02) txtRaw(g, s, x, y, o);
};

const STATES = ['power', 'data', 'rate'] as const;
type St = (typeof STATES)[number];

/** Up to three upstream optical links per readout unit (BLD.UPLINK_GBPS note: "up to three upstream links per readout unit"). */
const UPLINKS_PER_RU = 3;
const KHZ_MIN = 0.5;
const KHZ_MAX = 500;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Lay {
  narrow: boolean;
  compact?: boolean;
  stave: Box;
  mods: Box;
  chips: Box;
  pb: Box;
  ru: Box;
  cr: Box;
  /** power path pb → modules, data paths chips → ru, ru → cr: [x0, y0, x1, y1] */
  pw: [number, number, number, number];
  d1: [number, number, number, number];
  d2: [number, number, number, number];
  /** perpendicular offset between the two power arrows */
  off: [number, number];
  bottom: number;
}

function layout(w: number, h: number, rate: number, pc = 0): Lay {
  if (!isNarrow(w) || h < 420) {
    const c = h < 420; // compact: short panel, any width
    const pad = c ? 8 : 24;
    let yP: number;
    let yD: number;
    if (c) {
      yP = 40;
      yD = yP + (116 - 52 * pc) * (1 - rate) + 54 * rate;
    } else {
      const Hf = clamp(h * 0.52, 210, 320);
      const H = Hf + (124 - Hf) * rate;
      yP = 56 + H * 0.2;
      yD = 56 + H * 0.8;
    }
    const bw = c ? clamp(w * 0.17, 68, 110) : clamp(w * 0.15, 92, 124);
    const mw = c ? clamp(w * 0.22, 88, 130) : clamp(w * 0.17, 96, 132);
    const cw = c ? clamp(w * 0.16, 62, 110) : bw;
    const ph = c ? 40 : 44;
    const ih = c ? 24 : 28;
    const sTop = c ? 34 : 42;
    const sBot = c ? 26 : 32;
    const stave = { x: pad, y: yP - sTop, w: bw, h: yD + sBot - (yP - sTop) };
    const mods = { x: pad + (c ? 6 : 8), y: yP - ih / 2, w: bw - (c ? 12 : 16), h: ih };
    const chips = { ...mods, y: yD - ih / 2 };
    const cr = { x: w - pad - cw, y: yD - (c ? 26 : 30), w: cw, h: c ? 52 : 60 };
    const xm = (pad + bw + cr.x) / 2;
    const pb = { x: xm - mw / 2, y: yP - ph / 2, w: mw, h: ph };
    const ru = { x: xm - mw / 2, y: yD - ph / 2, w: mw, h: ph };
    return {
      narrow: false,
      compact: c,
      stave,
      mods,
      chips,
      pb,
      ru,
      cr,
      pw: [pb.x, yP, mods.x + mods.w, yP],
      d1: [chips.x + chips.w, yD, ru.x, yD],
      d2: [ru.x + ru.w, yD, cr.x, yD],
      off: [0, 6],
      bottom: stave.y + stave.h,
    };
  }
  const pad = 14;
  const top = 14;
  const gap = 86 + (30 - 86) * rate;
  const y0 = top;
  const y1 = y0 + 62 + gap;
  const y2 = y1 + 44 + gap;
  const xl = w * 0.22;
  const xr = w * 0.6;
  const stave = { x: pad, y: y0, w: w - 2 * pad, h: 62 };
  const mods = { x: xl - 48, y: y0 + 24, w: 96, h: 28 };
  const chips = { x: xr - 48, y: y0 + 24, w: 96, h: 28 };
  const pb = { x: xl - 52, y: y1, w: 104, h: 44 };
  const ru = { x: xr - 56, y: y1, w: 112, h: 44 };
  const cr = { x: pad, y: y2, w: w - 2 * pad, h: 34 };
  return {
    narrow: true,
    stave,
    mods,
    chips,
    pb,
    ru,
    cr,
    pw: [xl, pb.y, xl, mods.y + mods.h],
    d1: [xr, chips.y + chips.h, xr, ru.y],
    d2: [xr, ru.y + ru.h, xr, cr.y],
    off: [12, 0],
    bottom: cr.y + cr.h,
  };
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const clk = makeClock(ctx);
    let state: St = 'power';
    let tm = 0;

    const lv = { pw: 1, dt: 0.28, rate: 0, dots: 0, sketch: 1, slow: 0, pc: 1 };
    const tgt = { ...lv };
    const setTargets = () => {
      tgt.pw = state === 'power' ? 1 : state === 'data' ? 0.28 : 0.2;
      tgt.dt = state === 'data' ? 1 : state === 'power' ? 0.28 : 0.2;
      tgt.rate = state === 'rate' ? 1 : 0;
      tgt.dots = state === 'data' ? 1 : 0;
      tgt.sketch = state === 'power' ? 1 : 0;
      tgt.slow = state === 'data' ? 1 : 0;
      tgt.pc = state === 'power' ? 1 : 0;
    };
    setTargets();
    Object.assign(lv, tgt);

    const roundBox = (g: CanvasRenderingContext2D, b: Box, a: number, color = th.fg, dash: number[] = []) => {
      const r = 3;
      g.save();
      g.strokeStyle = color;
      g.globalAlpha = a;
      g.lineWidth = 1;
      g.setLineDash(dash);
      g.beginPath();
      g.moveTo(b.x + r, b.y);
      g.arcTo(b.x + b.w, b.y, b.x + b.w, b.y + b.h, r);
      g.arcTo(b.x + b.w, b.y + b.h, b.x, b.y + b.h, r);
      g.arcTo(b.x, b.y + b.h, b.x, b.y, r);
      g.arcTo(b.x, b.y, b.x + b.w, b.y, r);
      g.closePath();
      g.stroke();
      g.restore();
    };
    /** Sans word followed by a mono value, centred or left/right aligned on x. */
    const duo = (g: CanvasRenderingContext2D, name: string, val: string, x: number, y: number, align: 'left' | 'center' | 'right', color: string, a: number, gap = 5) => {
      const nw = textW(g, name);
      const vw = textW(g, val, true);
      const tot = nw + gap + vw;
      const sx = align === 'left' ? x : align === 'center' ? x - tot / 2 : x - tot;
      txt(g, name, sx, y, { color, alpha: a });
      txt(g, val, sx + nw + gap, y, { mono: true, color, alpha: a * 0.9 });
    };

    // ---------------- chain -------------------------------------------------------------------------------------------
    const drawChain = (g: CanvasRenderingContext2D, w: number, lay: Lay) => {
      const { narrow } = lay;
      const bA = 0.6 - 0.3 * lv.rate;
      const lab = 1 - lv.rate;
      const pA = 0.12 + 0.83 * lv.pw;
      const dA = 0.12 + 0.83 * lv.dt;
      const pP = state === 'power' ? clk.p(0.2, 1.0) : 1;

      // boxes
      roundBox(g, lay.stave, bA);
      roundBox(g, lay.mods, bA * 0.8);
      roundBox(g, lay.chips, bA * 0.8);
      roundBox(g, lay.pb, bA);
      roundBox(g, lay.ru, bA);
      roundBox(g, lay.cr, bA);
      duo(g, L('stave'), `×${nf(ctx, BLD.N_STAVES.value)}`, lay.stave.x + 8, lay.stave.y + 11, 'left', th.fg, 0.85);
      txt(g, L('modules'), lay.mods.x + lay.mods.w / 2, lay.mods.y + lay.mods.h / 2, { color: th.fg, align: 'center', alpha: 0.75 });
      txt(g, L('chips'), lay.chips.x + lay.chips.w / 2, lay.chips.y + lay.chips.h / 2, { color: th.fg, align: 'center', alpha: 0.75 });
      const two = (b: Box, name: string, val: string, extra = '') => {
        const cx = b.x + b.w / 2;
        txt(g, name, cx, b.y + b.h / 2 - 8, { color: th.fg, align: 'center', alpha: 0.85 });
        if (extra) {
          const vw = textW(g, val, true);
          const sx = cx - (vw + 5 + textW(g, extra)) / 2;
          txt(g, val, sx, b.y + b.h / 2 + 9, { mono: true, color: th.fg, alpha: 0.8 });
          txt(g, extra, sx + vw + 5, b.y + b.h / 2 + 9, { color: th.fg, alpha: 0.85 });
        } else txt(g, val, cx, b.y + b.h / 2 + 9, { mono: true, color: th.fg, align: 'center', alpha: 0.8 });
      };
      two(lay.pb, L('powerBoards'), `×${nf(ctx, BLD.N_POWER_BOARDS.value)}`);
      two(lay.ru, L('readoutUnits'), `×${nf(ctx, BLD.N_READOUT_UNITS.value)}`, L('fpga'));
      {
        const nm = L('countingRoom');
        const lines = textW(g, nm) > lay.cr.w - 8 ? nm.split(/s+/) : [nm];
        lines.forEach((t, i) => txt(g, t, lay.cr.x + lay.cr.w / 2, lay.cr.y + lay.cr.h / 2 + (i - (lines.length - 1) / 2) * 14, { color: th.fg, align: 'center', alpha: 0.85 }));
      }

      // power path: two arrows, board → modules
      const [px0, py0, px1, py1] = lay.pw;
      const [ox, oy] = lay.off;
      const tip = (t: number, k: number): [number, number] => [px0 + (px1 - px0) * t + ox * k, py0 + (py1 - py0) * t + oy * k];
      const a0 = tip(0, -1);
      const a1 = tip(pP, -1);
      const b0 = tip(0, 1);
      const b1 = tip(pP, 1);
      if (pP > 0.02) {
        arrow(g, a0[0], a0[1], a1[0], a1[1], th.accent, 1.2, pA, 6);
        g.save();
        g.setLineDash([4, 3]);
        arrow(g, b0[0], b0[1], b1[0], b1[1], th.accent, 1, pA * 0.85, 5);
        g.restore();
      }
      // data path lines: copper (solid) and optical fibre (dashed)
      for (const [seg, dash] of [
        [lay.d1, []],
        [lay.d2, [2, 3]],
      ] as [[number, number, number, number], number[]][]) line(g, seg[0], seg[1], seg[2], seg[3], th.accent2, 1.2, dA, dash);

      const pl = lab * Math.max(0, (lv.pw - 0.3) / 0.7);
      const dl = lab * Math.max(0, (lv.dt - 0.3) / 0.7);
      const mid = (s: [number, number, number, number]) => [(s[0] + s[2]) / 2, (s[1] + s[3]) / 2];
      const v18 = `${nf(ctx, BLD.SUPPLY_V.value, 1)} V`;
      const r1 = `${nf(ctx, BLD.LINK_IB_GBPS.value, 1)} Gb/s`;
      const r2 = `${nf(ctx, BLD.LINK_OB_MBPS.value)} Mb/s`;
      const r3 = `${UPLINKS_PER_RU} × ${nf(ctx, BLD.UPLINK_GBPS.value, 1)} Gb/s`;
      const cu = `${L('copper')} ${nf(ctx, BLD.CABLE_M.value)} m`;
      if (!narrow) {
        const wrap = (t: string, maxW: number) => {
          const out: string[] = [];
          let cur = '';
          for (const wd of t.split(/s+/)) {
            const tt = cur ? `${cur} ${wd}` : wd;
            if (textW(g, tt) > maxW && cur) {
              out.push(cur);
              cur = wd;
            } else cur = tt;
          }
          if (cur) out.push(cur);
          return out;
        };
        const gP = Math.abs(lay.pw[0] - lay.pw[2]) - 6;
        const [mx, my] = mid(lay.pw);
        txt(g, v18, mx, my - 17, { mono: true, color: th.accent, align: 'center', alpha: pl * pP });
        wrap(L('bias'), gP).forEach((t, i) => txt(g, t, mx, my + 19 + 13 * i, { color: th.accent, align: 'center', alpha: 0.9 * pl * pP }));
        const [c1x, c1y] = mid(lay.d1);
        const g1 = lay.d1[2] - lay.d1[0] - 6;
        const up: { t: string; m: boolean }[] = [
          { t: r1, m: true },
          ...wrap(L('perInner'), g1).map((t) => ({ t, m: false })),
          { t: r2, m: true },
          ...wrap(L('perOuter'), g1).map((t) => ({ t, m: false })),
        ];
        up.forEach((u, i) => txt(g, u.t, c1x, c1y - 11 - 13 * (up.length - 1 - i), { mono: u.m, color: th.accent2, align: 'center', alpha: (u.m ? 1 : 0.85) * dl }));
        wrap(cu, g1).forEach((t, i) => txt(g, t, c1x, c1y + 15 + 13 * i, { color: th.fg, align: 'center', alpha: 0.7 * dl }));
        const [c2x, c2y] = mid(lay.d2);
        const g2 = lay.d2[2] - lay.d2[0] - 6;
        const r3t = textW(g, r3, true) > g2 ? r3.replace(' × ', '×') : r3;
        const up2: { t: string; m: boolean }[] = [{ t: r3t, m: true }, ...wrap(L('perStave'), g2).map((t) => ({ t, m: false }))];
        up2.forEach((u, i) => txt(g, u.t, c2x, c2y - 11 - 13 * (up2.length - 1 - i), { mono: u.m, color: th.accent2, align: 'center', alpha: (u.m ? 1 : 0.85) * dl }));
        wrap(L('fibre'), g2).forEach((t, i) => txt(g, t, c2x, c2y + 15 + 13 * i, { color: th.fg, align: 'center', alpha: 0.7 * dl }));
      } else {
        txt(g, v18, lay.pw[0] - ox - 6, (py0 + py1) / 2, { mono: true, color: th.accent, align: 'right', alpha: pl * pP });
        txt(g, L('bias'), lay.pw[0] + ox + 6, (py0 + py1) / 2, { color: th.accent, align: 'left', alpha: 0.9 * pl * pP });
        const x = lay.d1[0] + 10;
        const y = lay.stave.y + lay.stave.h + 10;
        txt(g, r1, x, y, { mono: true, color: th.accent2, alpha: dl });
        txt(g, L('perInnerS'), x, y + 14, { color: th.accent2, alpha: 0.85 * dl });
        txt(g, r2, x, y + 28, { mono: true, color: th.accent2, alpha: dl });
        txt(g, L('perOuterS'), x, y + 42, { color: th.accent2, alpha: 0.85 * dl });
        txt(g, cu, x, y + 58, { color: th.fg, alpha: 0.7 * dl });
        const y2 = lay.ru.y + lay.ru.h + 12;
        txt(g, r3, x, y2, { mono: true, color: th.accent2, alpha: dl });
        txt(g, L('perStave'), x, y2 + 14, { color: th.accent2, alpha: 0.85 * dl });
        txt(g, L('fibre'), x, y2 + 28, { color: th.fg, alpha: 0.7 * dl });
      }

      // data packets: dots on the two gaps, slowed down
      if (lv.dots > 0.02) {
        const segs = [lay.d1, lay.d2];
        const lens = segs.map((s) => Math.hypot(s[2] - s[0], s[3] - s[1]));
        const tot = lens[0] + lens[1];
        const n = Math.max(6, Math.round(tot / 24));
        const t = ctx.reducedMotion ? 0 : tm;
        for (let k = 0; k < n; k++) {
          let s = ((k / n + t * 0.07) % 1) * tot;
          const i = s < lens[0] ? 0 : 1;
          if (i === 1) s -= lens[0];
          const f = s / lens[i];
          const sg = segs[i];
          dot(g, sg[0] + (sg[2] - sg[0]) * f, sg[1] + (sg[3] - sg[1]) * f, 2.4, th.accent2, 0.95 * lv.dots);
        }
        const sx = narrow ? lay.d1[0] + 10 : lay.stave.x;
        const sy = narrow ? lay.bottom + 14 : lay.bottom + 16;
        txt(g, L('slowed'), sx, sy, { color: th.fg, alpha: 0.6 * lv.slow });
      }
    };

    // ---------------- voltage sketch (power) ---------------------------------------------------------------------------
    const drawSketch = (g: CanvasRenderingContext2D, w: number, h: number, lay: Lay) => {
      const a = lv.sketch;
      if (a < 0.02) return;
      const nr = isNarrow(w);
      const xs = (nr ? 14 : 24) + 12;
      const sw = nr ? w - 2 * 14 - 12 - 44 : Math.min(300, w * 0.42);
      const yTop = lay.bottom + (lay.narrow ? 34 : lay.compact ? 30 : 44);
      if (h - yTop - 28 < 50) return;
      const sh = clamp(h - yTop - 28, 50, 118);
      const ys = yTop + sh;
      const p = state === 'power' ? clk.p(0.9, 1.1) : 1;
      line(g, xs, yTop - 4, xs, ys, th.fg, 1, 0.4 * a);
      line(g, xs, ys, xs + sw, ys, th.fg, 1, 0.4 * a);
      txt(g, L('voltage'), xs + 4, yTop - 6, { color: th.fg, alpha: 0.6 * a });
      txt(g, L('distance'), xs + sw, ys + 14, { color: th.fg, align: 'right', alpha: 0.6 * a });
      const U = 0.55;
      const V = (u: number) => (u < U ? 1 - 0.3 * (u / U) : 0.7);
      const Y = (u: number) => ys - 6 - V(u) * (sh - 14);
      g.save();
      g.strokeStyle = th.accent;
      g.lineWidth = 1.5;
      g.globalAlpha = a;
      g.beginPath();
      const N = 60;
      for (let i = 0; i <= N * p; i++) {
        const u = i / N;
        if (i === 0) g.moveTo(xs + u * sw, Y(u));
        else g.lineTo(xs + u * sw, Y(u));
      }
      g.stroke();
      g.restore();
      if (p > 0.55 / 1 + 0.05) {
        const rx = xs + U * sw;
        line(g, rx, Y(U) - 6, rx, Y(U) + 6, th.fg, 1.2, 0.8 * a);
        txt(g, L('regulator'), rx, Y(U) - 18, { color: th.fg, align: 'center', alpha: 0.75 * a });
      }
      txt(g, L('fallsCable'), xs + 0.27 * sw, Y(0.27) + 22, { color: th.fg, align: 'center', alpha: 0.7 * a * clamp(p * 3 - 0.3) });
      if (p > 0.97) txt(g, `${nf(ctx, BLD.SUPPLY_V.value, 1)} V`, xs + sw + 6, Y(1), { mono: true, color: th.accent, alpha: a });
    };

    // ---------------- rate gauge ------------------------------------------------------------------------------------------
    const drawRate = (g: CanvasRenderingContext2D, w: number, h: number) => {
      const a = lv.rate;
      if (a < 0.02) return;
      const small = layout(w, h, 1, 0);
      const narrow = isNarrow(w);
      const xa = narrow ? 24 : 38;
      const xb = w - xa;
      const yAx = small.bottom + (small.compact ? 52 : narrow ? 70 : 76);
      const r0 = small.compact ? 30 : 38;
      const rs = small.compact ? 17 : 18;
      const lg0 = Math.log10(KHZ_MIN);
      const X = (k: number) => xa + ((Math.log10(k) - lg0) / (Math.log10(KHZ_MAX) - lg0)) * (xb - xa);
      line(g, xa, yAx, xb, yAx, th.fg, 1, 0.5 * a);
      for (const k of [1, 10, 100]) {
        line(g, X(k), yAx - 3, X(k), yAx + 3, th.fg, 1, 0.5 * a);
        txt(g, `${nf(ctx, k)} kHz`, X(k), yAx + 14, { mono: true, color: th.fg, align: 'center', alpha: 0.6 * a });
      }
      const rp = (t0: number) => (state === 'rate' ? clk.p(t0, 0.6) : 1);
      const pb = BLD.RATE_PBPB_KHZ.value;
      const sat = BLD.SATURATION_KHZ.value;
      const M = [
        { name: L(narrow ? 'rIts1S' : 'rIts1'), v: BLD.ITS1_RATE_KHZ.value, c: th.fg, row: 2, right: false, t: rp(0.4) },
        { name: L(narrow ? 'rPbpbS' : 'rPbpb'), v: pb, c: th.accent, row: 0, right: true, t: rp(1.2) },
        { name: L(narrow ? 'rSatS' : 'rSat'), v: sat, c: th.accent2, row: 1, right: false, t: rp(2.0) },
      ];
      for (const m of M) {
        const x = X(m.v);
        const al = a * m.t;
        const val = `${nf(ctx, m.v)} kHz`;
        const nw = textW(g, m.name);
        const tot = nw + 5 + textW(g, val, true);
        const ly = yAx + r0 + m.row * rs;
        line(g, x, yAx - 9, x, yAx + 9, m.c, 2.5, al);
        line(g, x, yAx + 9, x, ly - 7, m.c, 1, 0.5 * al);
        const sx = m.right ? x - 4 - tot : Math.min(x + 4, xb - tot);
        txt(g, m.name, sx, ly, { color: m.c, alpha: 0.95 * al });
        txt(g, val, sx + nw + 5, ly, { mono: true, color: m.c, alpha: 0.9 * al });
      }
      const bt = rp(2.9);
      if (bt > 0.01) {
        const x50 = X(pb);
        const x200 = X(sat);
        const by = yAx - 16;
        const xe = x50 + (x200 - x50) * bt;
        line(g, x50, by, xe, by, th.fg, 1.2, 0.85 * a);
        line(g, x50, by - 4, x50, by + 4, th.fg, 1.2, 0.85 * a);
        if (bt > 0.98) {
          line(g, x200, by - 4, x200, by + 4, th.fg, 1.2, 0.85 * a);
          duo(g, `×${nf(ctx, sat / pb)}`, L('margin'), (x50 + x200) / 2, by - 14, 'center', th.fg, 0.9 * a);
        }
      }
    };

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      tm += Math.min(dt, 0.1);
      if (ctx.reducedMotion) Object.assign(lv, tgt);
      else easeAll(lv, tgt, dt, 0.4);
      g.font = FONT_MONO;
      const lay = layout(w, h, lv.rate, lv.pc);
      drawChain(g, w, lay);
      drawSketch(g, w, h, lay);
      drawRate(g, w, h);
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        const next = isState(STATES, st, 'power');
        if (next === state && !o.immediate && !ctx.reducedMotion) return;
        state = next;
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
