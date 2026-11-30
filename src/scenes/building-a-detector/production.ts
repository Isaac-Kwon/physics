/**
 * bld.production — from tested chips to a running detector (ITS2).
 *   test:       400 squares (1 square = 100 chips) fill in; the rejected ones turn to outlines; a bar compares the chips needed.
 *   modules:    a schematic outer-barrel module (2 × 7 chips, 15 × 30 mm each), the 150 µm gap, the 5 µm placement, 80 weeks.
 *   staves:     stave yields (inner 73 %, outer ≈ 90 %) and staves placed one by one on a support half-ring.
 *   install:    end view: two half-barrels slide in around the beam pipe; March / May 2021.
 *   commission: log axis of the fake-hit probability: design limit, achieved after masking.
 * Numbers come from src/data/building.ts. Each state keeps its own clock; the leaving picture is held finished while it fades.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D, mulberry32 } from '../shared/canvas2d';
import { BLD } from '../../data/building';
import { arrow, dot, easeAll, fillRect, isNarrow, isState, line, makeClock, mix, nf, rect, rgba, textW, txt, wrapTxt } from './_common';

const STATES = ['test', 'modules', 'staves', 'install', 'commission'] as const;
type St = (typeof STATES)[number];

const arr = (v: number | readonly number[]) => v as readonly number[];
const PER = 100; // chips per square
const N_SQ = Math.round(BLD.CHIPS_TESTED.value / PER);
const N_REJ = Math.round(N_SQ * (1 - BLD.CHIP_YIELD_PCT.value / 100));
const N_NEED = Math.round(BLD.N_CHIPS.value / PER);

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const fg = th.fg;
    const dark = th.mode === 'dark';
    const L = (k: string, v: Record<string, string> = {}) => ctx.label(k).replace(/\{(\w+)\}/g, (m, k2) => v[k2] ?? m);
    const yr = (v: number) => ctx.formatNumber(v, { useGrouping: false });

    let state: St = 'test';
    const clk = Object.fromEntries(STATES.map((s) => [s, makeClock(ctx)])) as Record<St, ReturnType<typeof makeClock>>;
    const lv = { test: 1, modules: 0, staves: 0, install: 0, commission: 0 };
    const tgt = { ...lv };
    const setTargets = () => {
      for (const s of STATES) tgt[s] = s === state ? 1 : 0;
    };
    setTargets();

    // rejected squares, spread pseudo-randomly with a fixed seed
    const rnd = mulberry32(20170919);
    const order = Array.from({ length: N_SQ }, (_, i) => i);
    for (let i = N_SQ - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const rejected = new Set(order.slice(0, N_REJ));

    const mk = (g: CanvasRenderingContext2D, a: number) => ({
      t: (s: string, x: number, y: number, o: { color: string; alpha?: number; align?: CanvasTextAlign; mono?: boolean }) => txt(g, s, x, y, { ...o, alpha: (o.alpha ?? 0.9) * a }),
      w: (s: string, x: number, y: number, maxW: number, o: { color: string; alpha?: number; align?: CanvasTextAlign; lineH?: number }) => wrapTxt(g, s, x, y, maxW, { ...o, alpha: (o.alpha ?? 0.9) * a }),
      l: (x0: number, y0: number, x1: number, y1: number, c: string, w = 1, al = 1, dash: number[] = []) => line(g, x0, y0, x1, y1, c, w, al * a, dash),
      ar: (x0: number, y0: number, x1: number, y1: number, c: string, w = 1.2, al = 1) => arrow(g, x0, y0, x1, y1, c, w, al * a),
      d: (x: number, y: number, r: number, c: string, al = 1) => dot(g, x, y, r, c, al * a),
      r: (x: number, y: number, w: number, h: number, c: string, lw = 1, al = 1, fill = 0) => rect(g, x, y, w, h, c, lw, al * a, fill * a),
      f: (x: number, y: number, w: number, h: number, c: string, al = 1) => fillRect(g, x, y, w, h, c, al * a),
    });

    // ------------------------------------------------------------------ test
    const drawTest = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => {
      const M = mk(g, a);
      const c = clk.test;
      const narrow = isNarrow(w);
      const pad = narrow ? 14 : 24;
      const cols = narrow ? 20 : 25;
      const rows = Math.ceil(N_SQ / cols);
      const y0 = pad;
      const title = L(narrow ? 'testedS' : 'tested', { n: nf(ctx, BLD.CHIPS_TESTED.value), y0: yr(arr(BLD.PRODUCTION.value)[0]), y1: yr(arr(BLD.PRODUCTION.value)[1]) });
      M.t(title, pad, y0 + 6, { color: fg, alpha: 0.9 });
      M.t(L('square', { n: nf(ctx, PER) }), pad, y0 + 24, { color: fg, alpha: 0.6 });
      const gy = y0 + 46;
      const availH = h - gy - pad - 84;
      const cell = Math.max(6, Math.min((w - 2 * pad) / cols, availH / rows, 26));
      const gw = cols * cell;
      const gx = (w - gw) / 2;
      const s = cell * 0.76;
      const fillP = c.p(0.2, 2.0);
      const dim = c.p(2.5, 0.9);
      const shown = Math.floor(fillP * N_SQ);
      for (let i = 0; i < shown; i++) {
        const x = gx + (i % cols) * cell + (cell - s) / 2;
        const y = gy + Math.floor(i / cols) * cell + (cell - s) / 2;
        if (rejected.has(i)) {
          M.f(x, y, s, s, fg, (dark ? 0.5 : 0.45) * (1 - dim));
          if (dim > 0.01) M.r(x + 0.5, y + 0.5, s - 1, s - 1, fg, 1, 0.35 * dim);
        } else {
          M.f(x, y, s, s, mix(fg, th.accent, dim), dark ? 0.55 + 0.35 * dim : 0.5 + 0.4 * dim);
        }
      }
      // yield bar and the number of chips needed
      const bp = c.p(3.6, 0.8);
      if (bp > 0.01) {
        const by = gy + rows * cell + 26;
        const bw = gw;
        const good = (bw * BLD.CHIP_YIELD_PCT.value) / 100;
        const need = (bw * N_NEED) / N_SQ;
        M.t(L('grade', { p: nf(ctx, BLD.CHIP_YIELD_PCT.value, 1) }), gx, by - 12, { color: fg, alpha: 0.85 * bp });
        M.r(gx, by, bw, 8, fg, 1, 0.45 * bp);
        M.f(gx, by, good * bp, 8, th.accent, 0.85 * bp);
        const bx = gx + need * bp;
        M.l(gx, by + 16, bx, by + 16, th.accent, 1.2, bp);
        M.l(gx, by + 12, gx, by + 20, th.accent, 1.2, bp);
        M.l(bx, by + 12, bx, by + 20, th.accent, 1.2, bp);
        M.t(L(narrow ? 'neededS' : 'needed', { n: nf(ctx, BLD.N_CHIPS.value), s: nf(ctx, N_NEED) }), gx, by + 34, { color: th.accent, alpha: bp });
      }
    };

    // ------------------------------------------------------------------ modules
    const drawModules = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => {
      const M = mk(g, a);
      const c = clk.modules;
      const narrow = isNarrow(w);
      const pad = narrow ? 14 : 24;
      const cw = Math.max(16, Math.min(58, (w - 2 * pad - 16) / 7.3, (h - 250) / 4.2));
      const gp = 3;
      const mw = 7 * cw + 6 * gp;
      const mh = 4 * cw + gp;
      const fm = 6; // flex margin
      const total = 22 + mh + 22 + 22 + 96;
      const top = Math.max(pad, (h - total) / 2);
      const x0 = (w - mw) / 2;
      const ym = top + 22;
      // flex strip under the chips
      M.r(x0 - fm, ym - fm, mw + 2 * fm, mh + 2 * fm, fg, 1, 0.3, 0.05);
      const chipA = (k: number) => c.p(0.1 + k * 0.07, 0.35);
      for (let row = 0; row < 2; row++) {
        for (let j = 0; j < 7; j++) {
          const k = row * 7 + j;
          const al = chipA(k);
          const x = x0 + j * (cw + gp);
          const y = ym + row * (2 * cw + gp);
          M.r(x, y, cw, 2 * cw, fg, 1, 0.55 * al, 0.1 * al);
        }
      }
      // callouts on one gap each
      const gapX = (j: number) => x0 + (j + 1) * (cw + gp) - gp / 2;
      const co = c.p(1.5, 0.6);
      if (co > 0.01) {
        const gx1 = gapX(2);
        const gx2 = gapX(4);
        M.l(gx1, ym - 2, gx1, ym + 2 * cw, th.accent, 1.4, co);
        M.l(gx2, ym + 2 * cw + gp, gx2, ym + mh, th.accent, 1.4, co);
        const t1 = L('gap', { n: nf(ctx, 150) });
        const t2 = L('place', { n: nf(ctx, BLD.PLACE_UM.value) });
        const c1 = Math.min(Math.max(gx1, pad + textW(g, t1) / 2), w - pad - textW(g, t1) / 2);
        const c2 = Math.min(Math.max(gx2, pad + textW(g, t2) / 2), w - pad - textW(g, t2) / 2);
        M.l(gx1, ym - 14, gx1, ym - 2, th.accent, 1, co);
        M.t(t1, c1, ym - 20, { color: th.accent, align: 'center', alpha: co });
        M.l(gx2, ym + mh, gx2, ym + mh + 12, th.accent, 1, co);
        M.t(t2, c2, ym + mh + 20, { color: th.accent, align: 'center', alpha: co });
      }
      // 80 weeks progress
      const by = ym + mh + 66;
      const bw = w - 2 * pad;
      const prog = c.p(2.0, 2.6);
      M.t(L(narrow ? 'modulesInS' : 'modulesIn', { n: nf(ctx, BLD.OB_HICS.value), w: nf(ctx, BLD.OB_HIC_WEEKS.value) }), pad, by - 14, { color: fg, alpha: 0.9 });
      M.r(pad, by, bw, 8, fg, 1, 0.45);
      M.f(pad, by, bw * prog, 8, th.accent, 0.85);
      M.t(L('week', { n: nf(ctx, Math.round(BLD.OB_HIC_WEEKS.value * prog)) }), pad, by + 22, { color: fg, mono: true, alpha: 0.65 });
      const fin = c.p(4.4, 0.6);
      M.t(L('yield', { p: nf(ctx, BLD.OB_HIC_YIELD_PCT.value) }), pad, by + 44, { color: fg, alpha: 0.9 * fin });
      M.t(L('sites', { n: nf(ctx, BLD.SITES.value) }), w - pad, by + 44, { color: fg, alpha: 0.9 * fin, align: 'right' });
    };

    // ------------------------------------------------------------------ staves
    const drawStaves = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => {
      const M = mk(g, a);
      const c = clk.staves;
      const narrow = isNarrow(w);
      const pad = narrow ? 14 : 24;
      const wideL = !narrow;
      const colX = pad;
      const colW = wideL ? w * 0.5 - pad - 14 : w - 2 * pad;
      const bar = (yy: number, name: string, pct: number, valTxt: string, t0: number) => {
        M.t(name, colX, yy, { color: fg, alpha: 0.9 });
        M.t(valTxt, colX + colW, yy, { color: fg, mono: true, align: 'right', alpha: 0.9 });
        M.r(colX, yy + 12, colW, 8, fg, 1, 0.45);
        M.f(colX, yy + 12, (colW * pct * c.p(t0, 1.2)) / 100, 8, th.accent, 0.85);
      };
      const topBars = wideL ? Math.max(pad + 10, h / 2 - 90) : pad + 10;
      bar(topBars, L('inner'), BLD.IB_STAVE_YIELD_PCT.value, `${nf(ctx, BLD.IB_STAVE_YIELD_PCT.value)} %`, 0.2);
      const noteA = c.p(1.5, 0.6);
      let yy = M.w(L(narrow ? 'goodS' : 'good', { n: nf(ctx, BLD.IB_STAVES_BUILT.value) }), colX, topBars + 36, colW, { color: fg, alpha: 0.7 * noteA });
      yy = Math.max(yy, topBars + 54) + 8;
      bar(yy, L('outer'), BLD.OB_STAVE_YIELD_PCT.value, `≈ ${nf(ctx, BLD.OB_STAVE_YIELD_PCT.value)} %`, 0.8);
      const sc = yy + 34;
      M.t('0', colX, sc, { color: fg, mono: true, alpha: 0.5 });
      M.t(`${nf(ctx, 100)} %`, colX + colW, sc, { color: fg, mono: true, alpha: 0.5, align: 'right' });
      // half ring with staves placed one by one
      let cx: number, cy: number, R: number;
      if (wideL) {
        const x0 = w * 0.5 + 14;
        const x1 = w - pad;
        cx = (x0 + x1) / 2;
        R = Math.max(40, Math.min((x1 - x0) / 2 - 22, h * 0.34));
        cy = h / 2 + R * 0.45;
      } else {
        const rt = sc + 34;
        R = Math.max(36, Math.min((w - 2 * pad) / 2 - 22, h - rt - 72));
        cy = rt + R + 14;
        cx = w / 2;
      }
      g.save();
      g.strokeStyle = fg;
      g.globalAlpha = 0.3 * a;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(cx, cy, R, Math.PI, 2 * Math.PI);
      g.stroke();
      g.restore();
      const NS = 10;
      const a0 = Math.PI + 0.14;
      const a1 = 2 * Math.PI - 0.14;
      const len = ((a1 - a0) * R) / (NS - 1) * 0.92;
      for (let i = 0; i < NS; i++) {
        const q = c.p(0.5 + i * 0.3, 0.4);
        if (q < 0.01) continue;
        const th2 = a0 + ((a1 - a0) * i) / (NS - 1);
        const rr = R + (1 - q) * 26;
        const px = cx + Math.cos(th2) * rr;
        const py = cy + Math.sin(th2) * rr;
        g.save();
        g.translate(px, py);
        g.rotate(th2 + Math.PI / 2 + 0.22);
        const busy = q < 0.98;
        g.globalAlpha = q * a * 0.9;
        g.fillStyle = rgba(busy ? th.accent : fg, busy ? 0.7 : 0.18);
        g.strokeStyle = busy ? th.accent : fg;
        g.lineWidth = 1.2;
        g.fillRect(-len / 2, -3, len, 6);
        g.strokeRect(-len / 2, -3, len, 6);
        g.restore();
      }
      const tl = c.p(0.5 + NS * 0.3 + 0.2, 0.5);
      M.t(L('ring'), cx, cy + 16, { color: fg, align: 'center', alpha: 0.7 * tl });
      M.w(L('positioned'), cx, cy + 34, Math.min(w - 2 * pad, 240), { color: th.accent, align: 'center', alpha: tl });
    };

    // ------------------------------------------------------------------ install
    const drawInstall = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => {
      const M = mk(g, a);
      const c = clk.install;
      const narrow = isNarrow(w);
      const pad = narrow ? 14 : 24;
      const radii = arr(BLD.R_LAYERS_MM.value).slice(0, 3);
      const rOut = radii[radii.length - 1];
      const rp = Math.max(40, Math.min(w * 0.34, (h - pad * 2 - 190) / 2));
      const k = rp / rOut;
      const cx = w / 2;
      const cy = pad + 24 + rp;
      const q = c.p(0.4, 2.4);
      const shift = (1 - q) * (cx + 20);
      // beam pipe
      const pipe = BLD.BEAMPIPE_R_MM.value * k;
      g.save();
      g.globalAlpha = a;
      g.fillStyle = rgba(fg, 0.06);
      g.strokeStyle = rgba(fg, 0.7);
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(cx, cy, pipe, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.restore();
      M.t(L('pipe'), cx, cy, { color: fg, align: 'center', alpha: 0.6 });
      // two half-barrels, three layers each
      for (let side = 0; side < 2; side++) {
        const sx = side === 0 ? -shift : shift;
        radii.forEach((r, i) => {
          g.save();
          g.globalAlpha = a * Math.min(1, 0.25 + q);
          g.strokeStyle = i === 0 ? th.accent : rgba(fg, 0.8);
          g.lineWidth = i === 0 ? 1.6 : 1.2;
          g.beginPath();
          if (side === 0) g.arc(cx + sx, cy, r * k, Math.PI / 2, (3 * Math.PI) / 2);
          else g.arc(cx + sx, cy, r * k, -Math.PI / 2, Math.PI / 2);
          g.stroke();
          g.restore();
        });
      }
      M.t(L('layers', { r: radii.map((r) => nf(ctx, r)).join(', ') }), cx, cy + rp + 18, { color: fg, alpha: 0.7 });
      // clearance callout above the pipe, through the seam
      const co = c.p(2.9, 0.6);
      if (co > 0.01) {
        const gy0 = cy - ((BLD.BEAMPIPE_R_MM.value + radii[0]) / 2) * k;
        M.l(cx, gy0, cx, cy - rp - 8, th.accent, 1, co);
        M.d(cx, gy0, 2.4, th.accent, co);
        M.t(L('clear', { n: nf(ctx, BLD.IB_PIPE_GAP_MM.value) }), cx, cy - rp - 16, { color: th.accent, align: 'center', alpha: co });
      }
      // timeline strip
      const ty = cy + rp + 62;
      const ax0 = pad + 40;
      const ax1 = w - pad - 40;
      M.l(ax0, ty, ax1, ty, fg, 1, 0.45);
      for (let i = 0; i < 5; i++) {
        const x = ax0 + ((ax1 - ax0) * i) / 4;
        M.l(x, ty - 3, x, ty + 3, fg, 1, 0.3);
      }
      const ev = [
        { f: 1 / 4, when: L('obWhen', { y: yr(BLD.INSTALL_OB.value) }), what: L('obWhat'), t0: 0.2 },
        { f: 3 / 4, when: L('ibWhen', { y: yr(BLD.INSTALL_IB.value) }), what: L('ibWhat'), t0: 2.6 },
      ];
      for (const e of ev) {
        const p = c.p(e.t0, 0.5);
        const x = ax0 + (ax1 - ax0) * e.f;
        M.d(x, ty, 4, th.accent, p);
        M.t(e.when, x, ty + 18, { color: fg, align: 'center', alpha: 0.9 * p });
        M.t(e.what, x, ty + 34, { color: fg, align: 'center', alpha: 0.6 * p });
      }
    };

    // ------------------------------------------------------------------ commission
    const drawCommission = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => {
      const M = mk(g, a);
      const c = clk.commission;
      const narrow = isNarrow(w);
      const pad = narrow ? 14 : 24;
      const e0 = -11;
      const e1 = -4;
      const x0 = pad + 8;
      const x1 = w - pad - 8;
      const X = (v: number) => x0 + ((Math.log10(v) - e0) / (e1 - e0)) * (x1 - x0);
      const ay = Math.round(h / 2 - 16);
      const ap = c.p(0, 0.6);
      M.l(x0, ay, x1, ay, fg, 1, 0.55 * ap);
      for (let e = e0; e <= e1; e++) {
        const x = X(Math.pow(10, e));
        M.l(x, ay - 3, x, ay + 3, fg, 1, 0.5 * ap);
        M.t(`$10^{${e}}$`, x, ay + 18, { color: fg, align: 'center', alpha: 0.7 * ap });
      }
      M.t(L(narrow ? 'axisS' : 'axis'), x1, ay + 40, { color: fg, align: 'right', alpha: 0.6 * ap });
      const fmtV = (v: number) => `$10^{${Math.round(Math.log10(v))}}$`;
      const xl = X(BLD.FAKE_REQ.value);
      const xa = X(BLD.FAKE_BUILT.value);
      const lp = c.p(0.4, 0.6);
      const place = (s: string, x: number, y: number, col: string, al: number) => {
        const tw = textW(g, s);
        M.t(s, Math.min(Math.max(x, pad + tw / 2), w - pad - tw / 2), y, { color: col, align: 'center', alpha: al });
      };
      // design limit
      M.l(xl, ay, xl, ay - 52, fg, 1, 0.6 * lp);
      M.d(xl, ay, 3.5, th.bg, lp);
      g.save();
      g.globalAlpha = lp * a;
      g.strokeStyle = fg;
      g.lineWidth = 1.4;
      g.beginPath();
      g.arc(xl, ay, 3.5, 0, Math.PI * 2);
      g.stroke();
      g.restore();
      place(L(narrow ? 'limitS' : 'limit', { v: fmtV(BLD.FAKE_REQ.value) }), xl, ay - 64, fg, 0.9 * lp);
      // achieved
      const ap2 = c.p(1.6, 0.7);
      M.l(xa, ay, xa, ay - 52, th.accent, 1, 0.8 * ap2);
      M.d(xa, ay, 4.5, th.accent, ap2);
      place(L(narrow ? 'achievedS' : 'achieved', { v: fmtV(BLD.FAKE_BUILT.value) }), xa, ay - 64, th.accent, ap2);
      // arrow between them after ~1 s
      const arp = c.p(1.0, 0.8);
      if (arp > 0.02) {
        const yA = ay - 26;
        const xe = xl + (xa - xl) * arp;
        M.ar(xl, yA, xe, yA, fg, 1.2, 0.9);
        const factor = `÷ ${nf(ctx, BLD.FAKE_REQ.value / BLD.FAKE_BUILT.value)}`;
        M.t(factor, (xl + xa) / 2, yA - 12, { color: fg, mono: true, align: 'center', alpha: 0.75 * arp });
      }
      const nt = c.p(2.6, 0.6);
      const maxW = w - 2 * pad;
      let yy = M.w(L('noisy', { n: nf(ctx, Math.round(1 / BLD.NOISY_FRAC.value)) }), pad, ay + 76, maxW, { color: fg, alpha: 0.85 * nt });
      M.w(L('then'), pad, yy + 4, maxW, { color: fg, alpha: 0.6 * c.p(3.3, 0.6) });
    };

    const draw = {
      test: drawTest,
      modules: drawModules,
      staves: drawStaves,
      install: drawInstall,
      commission: drawCommission,
    } as const;

    const cv = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      for (const k of STATES) clk[k].tick(dt);
      easeAll(lv, tgt, dt, 0.3);
      for (const k of STATES) if (lv[k] > 0.004) draw[k](g, w, h, lv[k]);
    });
    cv.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        const next = isState(STATES, st, 'test');
        if (next !== state) {
          clk[state].finish();
          state = next;
          clk[state].reset();
          setTargets();
        }
        if (o.immediate || ctx.reducedMotion) {
          clk[state].finish();
          Object.assign(lv, tgt);
        }
        cv.invalidate();
      },
      resize: cv.resize,
      setActive: cv.setActive,
      dispose: cv.dispose,
    };
  },
};
export default mod;
