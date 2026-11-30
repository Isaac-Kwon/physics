/**
 * bld.design-loop — how a detector is designed.
 *   loop:     five stages on a ring (a vertical list on a phone), iteration arrows; a dot (the design) goes round twice, then to production.
 *   coupled:  a chain of quantities, built one arrow at a time, with two side couplings in dim.
 *   timeline: ITS2 from 2011 to 2023: design documents, chips, production and installation.
 *   next:     material per inner layer, ITS2 as built and ITS3 design, silicon in accent.
 * Numbers come from src/data/building.ts and semiconductor.ts. Each state keeps its own clock; the leaving picture is held finished while it fades.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D } from '../shared/canvas2d';
import { BLD } from '../../data/building';
import { SC } from '../../data/semiconductor';
import { arrow, clamp, dot, easeAll, fillRect, isState, line, makeClock, nf, rect, smooth, textW, txt, wrapTxt } from './_common';

const STATES = ['loop', 'coupled', 'timeline', 'next'] as const;
type St = (typeof STATES)[number];
type Pt = [number, number];

const arr = (v: number | readonly number[]) => v as readonly number[];
const Y0 = 2011;
const Y1 = 2023;

interface Box {
  cx: number;
  cy: number;
  w: number;
  h: number;
  lines: string[];
}
interface Edge {
  pts: Pt[]; // drawn path (trimmed to the box borders)
  dpts: Pt[]; // path of the dot (centre to centre)
  dashed: boolean;
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const fg = th.fg;
    const L = (k: string, v: Record<string, string> = {}) => ctx.label(k).replace(/\{(\w+)\}/g, (m, k2) => v[k2] ?? m);
    const yr = (v: number) => ctx.formatNumber(v, { useGrouping: false });

    let state: St = 'loop';
    const clk = Object.fromEntries(STATES.map((s) => [s, makeClock(ctx)])) as Record<St, ReturnType<typeof makeClock>>;
    const lv = { loop: 1, coupled: 0, timeline: 0, next: 0 };
    const tgt = { ...lv };
    const setTargets = () => {
      for (const s of STATES) tgt[s] = s === state ? 1 : 0;
    };
    setTargets();

    const mk = (g: CanvasRenderingContext2D, a: number) => ({
      t: (s: string, x: number, y: number, o: { color: string; alpha?: number; align?: CanvasTextAlign; mono?: boolean }) => txt(g, s, x, y, { ...o, alpha: (o.alpha ?? 0.9) * a }),
      w: (s: string, x: number, y: number, maxW: number, o: { color: string; alpha?: number; align?: CanvasTextAlign; lineH?: number }) => wrapTxt(g, s, x, y, maxW, { ...o, alpha: (o.alpha ?? 0.9) * a }),
      l: (x0: number, y0: number, x1: number, y1: number, c: string, w = 1, al = 1, dash: number[] = []) => line(g, x0, y0, x1, y1, c, w, al * a, dash),
      ar: (x0: number, y0: number, x1: number, y1: number, c: string, w = 1.2, al = 1) => arrow(g, x0, y0, x1, y1, c, w, al * a),
      d: (x: number, y: number, r: number, c: string, al = 1) => dot(g, x, y, r, c, al * a),
      r: (x: number, y: number, w: number, h: number, c: string, lw = 1, al = 1, fill = 0) => rect(g, x, y, w, h, c, lw, al * a, fill * a),
      f: (x: number, y: number, w: number, h: number, c: string, al = 1) => fillRect(g, x, y, w, h, c, al * a),
    });
    type M = ReturnType<typeof mk>;

    /** Split a label into lines of at most maxW px. */
    const split = (g: CanvasRenderingContext2D, s: string, maxW: number): string[] => {
      const words = s.split(/\s+/);
      const out: string[] = [];
      let cur = '';
      for (const wd of words) {
        const t = cur ? `${cur} ${wd}` : wd;
        if (textW(g, t) > maxW && cur) {
          out.push(cur);
          cur = wd;
        } else cur = t;
      }
      if (cur) out.push(cur);
      return out;
    };
    const mkBox = (g: CanvasRenderingContext2D, s: string, cx: number, cy: number, w: number, fixedH = 0): Box => {
      const lines = split(g, s, w - 14);
      return { cx, cy, w, h: fixedH || lines.length * 15 + 12, lines };
    };
    const drawBox = (m: M, b: Box, col: string, al = 1, border = 0.6, borderCol = fg) => {
      m.r(b.cx - b.w / 2, b.cy - b.h / 2, b.w, b.h, borderCol, 1, border * al, 0);
      const y0 = b.cy - ((b.lines.length - 1) * 15) / 2;
      b.lines.forEach((s, i) => m.t(s, b.cx, y0 + i * 15, { color: col, align: 'center', alpha: 0.9 * al }));
    };
    const trim = (b: Box, dx: number, dy: number): Pt => {
      const d = Math.hypot(dx, dy) || 1;
      const ux = dx / d;
      const uy = dy / d;
      const t = Math.min(b.w / 2 / (Math.abs(ux) || 1e-9), b.h / 2 / (Math.abs(uy) || 1e-9));
      return [b.cx + ux * (t + 3), b.cy + uy * (t + 3)];
    };
    const link = (A: Box, B: Box, dashed = false): Edge => {
      const dx = B.cx - A.cx;
      const dy = B.cy - A.cy;
      return { pts: [trim(A, dx, dy), trim(B, -dx, -dy)], dpts: [[A.cx, A.cy], [B.cx, B.cy]], dashed };
    };
    const polyLen = (p: Pt[]) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
    const polyAt = (p: Pt[], f: number): Pt => {
      let d = polyLen(p) * clamp(f);
      for (let i = 1; i < p.length; i++) {
        const sl = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        if (d <= sl || i === p.length - 1) {
          const u = sl ? Math.min(1, d / sl) : 1;
          return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * u, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * u];
        }
        d -= sl;
      }
      return p[0];
    };
    /** Polyline with an arrowhead at the end; frac < 1 draws only the first part (no head until finished). */
    const drawEdge = (m: M, e: Edge, col: string, w = 1.2, al = 1, frac = 1) => {
      const p = e.pts;
      const total = polyLen(p);
      let d = total * clamp(frac);
      for (let i = 1; i < p.length && d > 0.1; i++) {
        const sl = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        const u = Math.min(1, d / sl);
        const x0 = p[i - 1][0];
        const y0 = p[i - 1][1];
        const x1 = x0 + (p[i][0] - x0) * u;
        const y1 = y0 + (p[i][1] - y0) * u;
        const last = i === p.length - 1 && frac >= 0.999;
        if (last) {
          const ux = (p[i][0] - x0) / (sl || 1);
          const uy = (p[i][1] - y0) / (sl || 1);
          if (e.dashed && sl > 14) m.l(x0, y0, x1 - ux * 8, y1 - uy * 8, col, w, al, [4, 4]);
          m.ar(e.dashed ? x1 - ux * 8 : x0, e.dashed ? y1 - uy * 8 : y0, x1, y1, col, w, al);
        } else m.l(x0, y0, x1, y1, col, w, al, e.dashed ? [4, 4] : []);
        d -= sl;
      }
    };

    // ------------------------------------------------------------------ loop
    const drawLoop = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => {
      const m = mk(g, a);
      const c = clk.loop;
      const narrow = w < 560;
      const pad = narrow ? 14 : 24;
      const names = [L('req'), L('sim'), L('proto'), L('beam'), L('review')];
      const boxes: Box[] = [];
      let prod: Box;
      const edges: Edge[] = [];
      if (!narrow) {
        const bwN = Math.min(150, w * 0.2);
        const probe = names.map((s) => mkBox(g, s, 0, 0, bwN));
        const bh = Math.max(...probe.map((b) => b.h));
        const pw = textW(g, L('prod')) + 22;
        const gapE = 34;
        const k = Math.sin((54 * Math.PI) / 180);
        const Rx = Math.max(90, (w - 2 * pad - bwN - gapE - pw) / (2 * 0.951));
        const cx = pad + bwN / 2 + 0.951 * Rx;
        const Ry = Math.max(70, Math.min(Rx * 0.9, (h - 2 * pad - 2 * bh) / (1 + k)));
        const cy = pad + bh / 2 + Ry + Math.max(0, (h - 2 * pad - (1 + k) * Ry - bh) / 2);
        names.forEach((s, i) => {
          const ang = ((54 + 72 * i) * Math.PI) / 180;
          boxes.push(mkBox(g, s, cx + Math.cos(ang) * Rx, cy + Math.sin(ang) * Ry, bwN, bh));
        });
        const rv = boxes[4];
        prod = mkBox(g, L('prod'), rv.cx + rv.w / 2 + gapE + pw / 2, rv.cy, pw, 30);
        for (let i = 0; i < 4; i++) edges.push(link(boxes[i], boxes[i + 1]));
        edges.push(link(boxes[4], boxes[0], true)); // 4 back to 0
        edges.push(link(boxes[4], prod)); // exit
        edges.push(link(boxes[2], boxes[0], true), link(boxes[3], boxes[1], true), link(boxes[4], boxes[2], true));
      } else {
        const bw = Math.min(w - 2 * pad - 30, 240);
        const cx = pad + bw / 2 + (w - 2 * pad - bw - 30) / 2;
        const bs = names.map((s) => mkBox(g, s, cx, 0, bw));
        const ps = mkBox(g, L('prod'), cx, 0, bw, 30);
        const all = [...bs, ps];
        const sumH = all.reduce((s, b) => s + b.h, 0);
        const gap = Math.max(18, Math.min(30, (h - 2 * pad - sumH) / 5));
        let y = Math.max(pad, (h - sumH - 5 * gap) / 2);
        for (const b of all) {
          b.cy = y + b.h / 2;
          y += b.h + gap;
        }
        boxes.push(...bs);
        prod = ps;
        for (let i = 0; i < 4; i++) edges.push(link(boxes[i], boxes[i + 1]));
        const xr = cx + bw / 2 + 16;
        const b4 = boxes[4];
        const b0 = boxes[0];
        edges.push({
          pts: [[cx + bw / 2 + 3, b4.cy], [xr, b4.cy], [xr, b0.cy], [cx + bw / 2 + 3, b0.cy]],
          dpts: [[cx, b4.cy], [xr, b4.cy], [xr, b0.cy], [cx, b0.cy]],
          dashed: true,
        });
        edges.push(link(boxes[4], prod));
      }
      // order the dot travels: round 1 (0→1→2→3→4→0), round 2 (0→1→2→3→4), exit
      const path = [0, 1, 2, 3, 4, 0, 1, 2, 3, 5];
      // edge index: fwd 0..3, back = 4, exit = 5
      const E_STEP = 1.05;
      const T0 = 0.5;
      const tEnd = T0 + path.length * E_STEP;
      const t = c.t;
      const k = Math.min(path.length - 1, Math.max(0, Math.floor((t - T0) / E_STEP)));
      const u = t < T0 ? 0 : smooth(0, 1, (t - T0 - k * E_STEP) / 1.0);
      const activeIdx = t < T0 || t >= tEnd ? -1 : path[k];
      // edges
      edges.forEach((e, i) => {
        const act = i === activeIdx;
        drawEdge(m, e, act ? th.accent : fg, act ? 1.6 : 1.1, act ? 1 : e.dashed ? 0.35 : 0.5);
      });
      // boxes
      const pDone = c.p(tEnd - 0.4, 0.4);
      boxes.forEach((b) => drawBox(m, b, fg));
      drawBox(m, prod, fg, 1, 0.6 + 0.4 * pDone, pDone > 0.5 ? th.accent : fg);
      // the design
      const e = edges[path[k]];
      const pos = polyAt(e.dpts, u);
      const sx = pos[0];
      const sy = pos[1];
      m.d(sx, sy, 5, th.accent, 1);
      const lab = L('design');
      const tw = textW(g, lab);
      const right = sx + 10 + tw < w - pad;
      const lx = right ? sx + 10 : sx - 10 - tw;
      m.f(lx - 3, sy - 24, tw + 6, 14, th.bg, 0.85);
      m.t(lab, lx, sy - 17, { color: th.accent, alpha: 1 });
    };

    // ------------------------------------------------------------------ coupled
    const drawCoupled = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => {
      const m = mk(g, a);
      const c = clk.coupled;
      const narrow = w < 560;
      const pad = narrow ? 14 : 24;
      const key = ['readout', 'power', 'heat', 'cooling', 'material', 'scatter', 'd0'];
      const sideKey = ['pixels', 'circuits', 'close', 'radiation'];
      const main: Box[] = [];
      const side: Box[] = [];
      if (!narrow) {
        const colW = (w - 2 * pad) / 4;
        const bw = Math.min(colW - 26, 156);
        const rowH = Math.min(120, (h - 2 * pad - 44) / 3);
        const y0 = (h - 3 * rowH - 44) / 2 + 22;
        const at = (col: number, row: number): Pt => [pad + colW * (col + 0.5), y0 + rowH * row];
        const mpos: Pt[] = [at(0, 1), at(1, 1), at(2, 1), at(3, 1), at(3, 2), at(2, 2), at(1, 2)];
        const spos: Pt[] = [at(0, 0), at(1, 0), at(0, 3), at(1, 3)];
        key.forEach((kk, i) => main.push(mkBox(g, L(kk), mpos[i][0], mpos[i][1], bw, 40)));
        sideKey.forEach((kk, i) => side.push(mkBox(g, L(kk), spos[i][0], spos[i][1], bw, 40)));
      } else {
        const bwM = 150;
        const bwS = Math.max(96, Math.min(140, w - 2 * pad - bwM - 34));
        const x0 = pad + (w - 2 * pad - bwM - 34 - bwS) / 2;
        const cxM = x0 + bwM / 2;
        const cxS = x0 + bwM + 34 + bwS / 2;
        const bh = 36;
        const vg = Math.max(14, Math.min(28, (h - 2 * pad - 7 * bh) / 6));
        const y0 = Math.max(pad, (h - 7 * bh - 6 * vg) / 2) + bh / 2;
        const Y = (r: number) => y0 + r * (bh + vg);
        key.forEach((kk, i) => main.push(mkBox(g, L(kk), cxM, Y(i), bwM, bh)));
        const sp: Pt[] = [[cxS, Y(0)], [cxS, Y(1)], [cxS, Y(4)], [cxS, Y(5)]];
        sideKey.forEach((kk, i) => side.push(mkBox(g, L(kk), sp[i][0], sp[i][1], bwS, bh)));
      }
      const STEP = 0.75;
      const nodeA = (i: number) => (i === 0 ? c.p(0.1, 0.35) : c.p(0.5 + (i - 1) * STEP + 0.5, 0.3));
      // main chain
      for (let i = 0; i < 6; i++) {
        const e = link(main[i], main[i + 1]);
        const f = c.p(0.5 + i * STEP, 0.6);
        if (f > 0.01) drawEdge(m, e, fg, 1.2, 0.8, f);
      }
      main.forEach((b, i) => {
        const al = nodeA(i);
        const last = i === main.length - 1;
        drawBox(m, b, last ? th.accent : fg, al, last ? 1 : 0.6, last ? th.accent : fg);
      });
      // side couplings, dim
      const s0 = 0.5 + 6 * STEP + 0.2;
      const dimA = 0.55;
      const sA = (t0: number) => c.p(t0, 0.35) * dimA;
      drawBox(m, side[0], fg, sA(s0), 0.6);
      const f1 = c.p(s0 + 0.3, 0.5);
      if (f1 > 0.01) drawEdge(m, link(side[0], side[1]), fg, 1.1, 0.5, f1);
      drawBox(m, side[1], fg, sA(s0 + 0.7), 0.6);
      const f2 = c.p(s0 + 1.0, 0.5);
      if (f2 > 0.01) drawEdge(m, link(side[1], main[1]), fg, 1.1, 0.5, f2);
      drawBox(m, side[2], fg, sA(s0 + 0.5), 0.6);
      const f3 = c.p(s0 + 0.9, 0.5);
      if (f3 > 0.01) drawEdge(m, link(side[2], side[3]), fg, 1.1, 0.5, f3);
      drawBox(m, side[3], fg, sA(s0 + 1.4), 0.6);
    };

    // ------------------------------------------------------------------ timeline
    const drawTimeline = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => {
      const m = mk(g, a);
      const c = clk.timeline;
      const vert = w < 640;
      const pad = vert ? 14 : 24;
      const prodYears = arr(BLD.PRODUCTION.value);
      const chipY0 = arr(BLD.PROTOS.value)[0];
      const chipNames = ['Explorer', 'pALPIDEss', 'pALPIDE-1', 'pALPIDE-2, -3', 'ALPIDE'];
      const when = (yv: number) => 0.2 + ((yv - Y0) / (Y1 - Y0)) * 3.0;
      const al = (yv: number) => c.p(when(yv), 0.35);
      const ev = {
        cdr: BLD.CDR_YEAR.value,
        tdr: BLD.TDR_YEAR.value,
        p0: prodYears[0],
        p1: prodYears[1],
        inst: BLD.INSTALL_OB.value,
        run3: BLD.RUN3.value,
      };
      if (!vert) {
        const x0 = pad + Math.min(112, w * 0.17);
        const x1 = w - pad - 22;
        const X = (yv: number) => x0 + ((yv - Y0) / (Y1 - Y0)) * (x1 - x0);
        const ay = h - pad - 24;
        const y0 = pad + 6;
        const rh = Math.min(100, (ay - y0 - 14) / 3);
        const top = Math.max(y0, (ay - 14 - 3 * rh) / 2);
        const rc = [top + rh * 0.5, top + rh * 1.5, top + rh * 2.5];
        const rows = [L('rowDocs'), L('rowChips'), L('rowBuild')];
        rows.forEach((s, i) => {
          m.l(pad, top + rh * i, x1, top + rh * i, fg, 1, 0.1);
          m.l(x0, rc[i], x1, rc[i], fg, 1, 0.2);
          m.w(s, pad, rc[i] - 7, x0 - pad - 10, { color: fg, alpha: 0.65 });
        });
        m.l(pad, top + rh * 3, x1, top + rh * 3, fg, 1, 0.1);
        // axis
        m.l(x0, ay, x1, ay, fg, 1, 0.55);
        for (let yv = Y0; yv <= Y1; yv++) {
          m.l(X(yv), ay - 3, X(yv), ay + 3, fg, 1, 0.5);
          m.t(yr(yv), X(yv), ay + 16, { color: fg, mono: true, align: 'center', alpha: 0.65 });
        }
        const label = (s: string, x: number, y: number, col: string, alpha: number) => {
          const tw = textW(g, s);
          m.t(s, Math.min(Math.max(x, pad + tw / 2), w - pad - tw / 2), y, { color: col, align: 'center', alpha });
        };
        // design documents
        [{ y: ev.cdr, k: 'cdr', up: true }, { y: ev.tdr, k: 'tdr', up: false }].forEach((e) => {
          const p = al(e.y);
          m.d(X(e.y), rc[0], 3.5, fg, p);
          label(L(e.k), X(e.y), rc[0] + (e.up ? -15 : 17), fg, 0.9 * p);
        });
        // chips
        chipNames.forEach((nm, i) => {
          const yv = chipY0 + i;
          const p = al(yv);
          m.d(X(yv), rc[1], 3.5, th.accent, p);
          label(nm, X(yv), rc[1] + (i % 2 === 0 ? -15 : 17), fg, 0.9 * p);
        });
        // production, installation, run 3
        const pb = c.p(when(ev.p0), 3 * 0.25 + 0.4);
        m.r(X(ev.p0), rc[2] - 4, (X(ev.p1) - X(ev.p0)) * pb, 8, fg, 1, 0.55 * pb, 0.25);
        const tb = L('chipTests');
        const tbw = textW(g, tb);
        m.t(tb, Math.min(X(ev.p0), w - pad - tbw), rc[2] + 17, { color: fg, alpha: 0.9 * pb });
        m.d(X(ev.inst), rc[2], 3.5, fg, al(ev.inst));
        label(L('install'), X(ev.inst), rc[2] - 15, fg, 0.9 * al(ev.inst));
        m.d(X(ev.run3), rc[2], 3.5, fg, al(ev.run3));
        label(L('run3'), X(ev.run3), rc[2] + 17, fg, 0.9 * al(ev.run3));
      } else {
        const ax = Math.round(w * 0.42);
        const yTop = pad + 10;
        const H = h - 2 * pad - 20;
        const Y = (yv: number) => yTop + ((yv - Y0) / (Y1 - Y0)) * H;
        m.l(ax, yTop - 6, ax, yTop + H + 6, fg, 1, 0.4);
        const xl = ax - 20;
        const xr = ax + 20;
        // events first, year labels on top
        [{ y: ev.cdr, k: 'cdr' }, { y: ev.tdr, k: 'tdr' }].forEach((e) => {
          const p = al(e.y);
          m.d(xl, Y(e.y), 3.5, fg, p);
          m.t(L(e.k), ax - 30, Y(e.y), { color: fg, align: 'right', alpha: 0.9 * p });
        });
        chipNames.forEach((nm, i) => {
          const yv = chipY0 + i;
          const p = al(yv);
          m.d(xr, Y(yv), 3.5, th.accent, p);
          m.t(nm, ax + 30, Y(yv), { color: fg, alpha: 0.9 * p });
        });
        const pb = c.p(when(ev.p0), 1.2);
        const ya = Y(ev.p0);
        const yb = Y(ev.p0 + (ev.p1 - ev.p0) * pb);
        m.r(xr - 3, ya, 6, yb - ya, fg, 1, 0.55 * pb, 0.25);
        m.w(L('chipTests'), ax + 30, (Y(ev.p0) + Y(ev.p1)) / 2 - 8, w - pad - ax - 30, { color: fg, alpha: 0.9 * pb });
        m.d(xr, Y(ev.inst), 3.5, fg, al(ev.inst));
        m.t(L('install'), ax + 30, Y(ev.inst), { color: fg, alpha: 0.9 * al(ev.inst) });
        m.d(xr, Y(ev.run3), 3.5, fg, al(ev.run3));
        m.t(L('run3'), ax + 30, Y(ev.run3), { color: fg, alpha: 0.9 * al(ev.run3) });
        for (let yv = Y0; yv <= Y1; yv++) {
          m.f(ax - 16, Y(yv) - 7, 32, 14, th.bg, 1);
          m.t(yr(yv), ax, Y(yv), { color: fg, mono: true, align: 'center', alpha: 0.65 });
        }
      }
    };

    // ------------------------------------------------------------------ next
    const drawNext = (g: CanvasRenderingContext2D, w: number, h: number, a: number) => {
      const m = mk(g, a);
      const c = clk.next;
      const narrow = w < 560;
      const pad = narrow ? 14 : 24;
      const AX = 0.4;
      const bw = Math.min(w - 2 * pad, 640);
      const x0 = (w - bw) / 2;
      const X = (v: number) => x0 + (v / AX) * bw;
      const si = (tUm: number) => ((tUm * 1e-4) / BLD.X0_SI_CM.value) * 100;
      const bars = [
        { name: L('its2'), tot: BLD.X0_IB_BUILT_PCT.value, si: si(BLD.THICK_IB_UM.value), t: BLD.THICK_IB_UM.value, t0: 0.2 },
        { name: L('its3'), tot: SC.ITS3_X0_PCT.value, si: si(SC.ITS3_SENSOR_THICKNESS_UM.value), t: SC.ITS3_SENSOR_THICKNESS_UM.value, t0: 1.6 },
      ];
      const blockH = 92;
      const total = 2 * blockH + 80;
      const top = Math.max(pad, (h - total) / 2);
      bars.forEach((b, i) => {
        const y = top + 22 + i * blockH;
        const p = c.p(b.t0, 1.0);
        const al = c.p(b.t0 - 0.1, 0.3);
        const xs = X(b.si * p);
        const xe = X(b.tot * p);
        m.t(b.name, x0, y - 14, { color: fg, alpha: 0.9 * al });
        m.r(x0, y, X(b.tot) - x0, 18, fg, 1, 0.3 * al);
        m.f(x0, y, xe - x0, 18, fg, (th.mode === 'dark' ? 0.28 : 0.2) * al);
        m.f(x0, y, xs - x0, 18, th.accent, 0.9 * al);
        const tot = L('total', { v: nf(ctx, b.tot, 2) });
        const totTxt = tot;
        const tw = textW(g, totTxt);
        if (X(b.tot) + 8 + tw < w - pad) m.t(totTxt, X(b.tot) + 8, y + 9, { color: fg, alpha: 0.9 * al });
        else m.t(totTxt, x0 + bw, y - 14, { color: fg, align: 'right', alpha: 0.9 * al });
        const l1 = c.p(b.t0 + 0.9, 0.4);
        m.t(L(narrow ? 'siliconS' : 'silicon', { t: nf(ctx, b.t), v: nf(ctx, b.si, 3) }), x0, y + 33, { color: th.accent, alpha: l1 });
        const rs = L('rest');
        const rw = textW(g, rs);
        const rx = Math.min(Math.max(X(b.si), x0), w - pad - rw);
        m.t(rs, rx, y + 51, { color: fg, alpha: 0.6 * l1 });
      });
      // axis
      const ay = top + 22 + 2 * blockH - 8;
      const ap = c.p(0.1, 0.5);
      m.l(x0, ay, x0 + bw, ay, fg, 1, 0.5 * ap);
      for (let v = 0; v <= AX + 1e-9; v += 0.1) {
        m.l(X(v), ay - 3, X(v), ay + 3, fg, 1, 0.5 * ap);
        m.t(nf(ctx, v, 1), X(v), ay + 16, { color: fg, mono: true, align: 'center', alpha: 0.65 * ap });
      }
      m.t(L('axisX0'), x0 + bw, ay + 34, { color: fg, align: 'right', alpha: 0.6 * ap });
      m.w(L('next'), x0, ay + 58, bw, { color: fg, alpha: 0.85 * c.p(2.8, 0.6) });
    };

    const draw = { loop: drawLoop, coupled: drawCoupled, timeline: drawTimeline, next: drawNext } as const;
    const cv = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      for (const k of STATES) clk[k].tick(dt);
      easeAll(lv, tgt, dt, 0.3);
      for (const k of STATES) if (lv[k] > 0.004) draw[k](g, w, h, lv[k]);
    });
    cv.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        const next = isState(STATES, st, 'loop');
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
