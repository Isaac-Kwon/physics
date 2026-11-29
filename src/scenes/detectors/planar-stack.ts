/**
 * det.planar-stack — one detector element at a time, added to a flat stack, then bent around the collision point.
 * Side view, beam axis horizontal: six particles (e, γ, μ, π, n, ν) enter from the left on six lanes, all with the same energy
 * (~20 GeV, schematic). Every state adds one element (tracker, magnet, ECAL, HCAL, identification) and fills the
 * "what we know" table. `hermetic` bends depth into radius and lane height into angle (polar morph) and ends on the
 * same ring picture as det.onion `assembled` (drawOnion with the same options).
 * Not to scale. Colour = deposited energy (inferno, clipped per ground); no additive blending. lightReady.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { approach, clamp, createCanvas2D, smooth } from '../shared/canvas2d';
import { arrow, dot, line, rect, txt } from '../common/_draw';
import { R_VIEW, drawOnion } from './_d2-onion';
import { makeClock } from './_d2-common';
import { infernoLit, rgba, setTheme } from './_d1-common';

const STATES = ['one-block', 'tracker', 'magnet', 'ecal', 'hcal', 'identity', 'hermetic'] as const;
type St = (typeof STATES)[number];
const SI = (s: St) => STATES.indexOf(s);

// lanes top to bottom
const LANES = ['e', 'gamma', 'mu', 'pi', 'n', 'nu'] as const;
const SYM = ['$e^-$', '$\\gamma$', '$\\mu^-$', '$\\pi^+$', '$n$', '$\\nu$'];
const CHARGED = [true, false, true, true, false, false];
const LY = LANES.map((_, i) => (i + 0.5) / 6);
// bend inside the field: sagitta (fraction of stack height); sign: + = down. p = 10, 40, 20 GeV/c, sag ~ 1/p
const SAG = [0.007, 0, 0.0015, -0.003, 0, 0];
const FX0 = 0.02;
const FX1 = 0.24;
const PLANES = [0.04, 0.08, 0.12, 0.16, 0.2];
const BLOCK = [0.28, 0.9] as const;
// calorimeter layout (identity layout is the final one): shift sh = 0 before `identity`, 0.06 from then on
const EC = [0.26, 0.38] as const;
const HC = [0.4, 0.66] as const;
const SPEED = 0.265;
const IRON = [0.76, 0.88] as const;
const CHAMB = [0.91, 0.95];
// longitudinal energy profiles (fractions of the maximum per column)
const P_EM = [0.3, 0.85, 1, 0.7, 0.4, 0.15];
const P_PI_EC = [0.4, 0.22, 0.1, 0.04, 0, 0];
const P_HAD = [0.2, 0.5, 0.8, 1, 0.9, 0.7, 0.5, 0.33, 0.2, 0.1];
const P_N = [0.05, 0.3, 0.6, 0.85, 0.9, 0.7, 0.5, 0.3, 0.15, 0.06];
const TAU = Math.PI * 2;
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// schematic radius (onion units) of a depth x in the final stack layout
const ANCH: [number, number][] = [
  [0, 0.06], [0.04, 0.17], [0.22, 0.42], [0.25, 0.43], [0.285, 0.435], [0.32, 0.44], [0.44, 0.52], [0.46, 0.53], [0.72, 0.7],
  [0.74, 0.765], [0.76, 0.775], [1, 1],
];
const rOf = (x: number) => {
  for (let i = 1; i < ANCH.length; i++)
    if (x <= ANCH[i][0]) {
      const [x0, r0] = ANCH[i - 1];
      const [x1, r1] = ANCH[i];
      return r0 + ((r1 - r0) * (x - x0)) / (x1 - x0);
    }
  return 1;
};

// visible transverse momenta (schematic) and the neutrino direction that balances them
const MAGS = [1.0, 0.8, 1.1, 0.7, 0.6];
const ANG = LY.map((y) => -Math.PI / 2 + y * TAU);
const SUM = MAGS.reduce((a, m, i) => [a[0] + m * Math.cos(ANG[i]), a[1] + m * Math.sin(ANG[i])], [0, 0]);
ANG[5] = Math.atan2(-SUM[1], -SUM[0]);
const MISS = Math.hypot(SUM[0], SUM[1]);

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    setTheme(ctx);
    const th = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const clk = makeClock(ctx);
    let state: St = 'one-block';
    let polar = 0;
    const lv: Record<string, number> = {};
    const tgt: Record<string, number> = {};
    const names = ['block', 'outline', 'planes', 'field', 'ecal', 'hcal', 'speed', 'muon', 'sh', 'flat', 'sag', 'bend'];
    for (const n of names) lv[n] = tgt[n] = 0;
    for (let i = 0; i < 6; i++) lv['end' + i] = tgt['end' + i] = 0.28;
    const tab: number[][] = Array.from({ length: 6 }, () => [0, 0, 0, 0]);
    const tabT: number[][] = Array.from({ length: 6 }, () => [0, 0, 0, 0]);
    let totalT = 1;
    let total = 1;

    const apply = (st: St) => {
      state = st;
      const k = SI(st);
      tgt.block = k === 0 ? 1 : 0;
      tgt.flat = k === 0 ? 1 : 0;
      tgt.outline = k === 1 || k === 2 ? 1 : 0;
      tgt.planes = k >= 1 ? 1 : 0;
      tgt.field = k === 2 ? 1 : k > 2 ? 0.35 : 0;
      tgt.sag = k === 2 ? 1 : 0;
      tgt.bend = k >= 2 ? 1 : 0;
      tgt.ecal = k >= 3 ? 1 : 0;
      tgt.hcal = k >= 4 ? 1 : 0;
      tgt.speed = k >= 5 ? 1 : 0;
      tgt.muon = k >= 5 ? 1 : 0;
      tgt.sh = k >= 5 ? 1 : 0;
      const ecEnd = EC[0] + 0.09;
      const hcEnd = HC[0] + 0.17;
      for (let i = 0; i < 6; i++) {
        let e = 0.97;
        if (k === 0) e = i === 2 || i === 5 ? 0.97 : BLOCK[0];
        if (k >= 3 && (i === 0 || i === 1)) e = ecEnd;
        if (k >= 4 && (i === 3 || i === 4)) e = hcEnd;
        tgt['end' + i] = e + (k >= 5 && e < 0.9 ? 0.06 : 0);
      }
      for (let i = 0; i < 6; i++) tabT[i] = [0, 0, 0, 0];
      const set = (rows: number[], col: number) => rows.forEach((r) => (tabT[r][col] = 1));
      if (k >= 1) set([0, 2, 3], 0);
      if (k >= 2) set([0, 2, 3], 1);
      if (k >= 3) set([0, 1], 2);
      if (k >= 4) set([3, 4], 2);
      if (k >= 5) set([0, 1, 2, 3, 4], 3);
      totalT = k === 0 ? 1 : 0;
    };
    apply('one-block');
    Object.assign(lv, tgt);

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h } = s;
      clk.tick(s.dt);
      const dt = s.dt;
      for (const n of Object.keys(tgt)) lv[n] = approach(lv[n], tgt[n], dt, 0.3);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) tab[i][j] = approach(tab[i][j], tabT[i][j], dt, 0.35);
      total = approach(total, totalT, dt, 0.3);
      if (state === 'hermetic') polar = clk.p(0.9, 1.5);
      else polar = approach(polar, 0, dt, 0.25);
      const hm = smooth(0, 1, polar);

      const wide = w >= 640 && w > h * 1.1;
      const gut = wide ? 96 : 34;
      const sx = gut + 6;
      const sy = wide ? 62 : 64;
      // on a tall phone stage the text card covers the lower ~35 %: compose everything in the upper part
      const Hn = !wide && h > 560 ? h * 0.56 : h;
      const rowH = wide ? 30 : Hn >= 440 ? 22 : 18;
      const showKnow = wide || Hn >= 440; // the column heads say it; on a short phone stage the title line is dropped
      const TB = (showKnow ? 22 : 8) + 7 * rowH; // height of the table when it sits below the stack
      const sw = wide ? w * 0.6 - gut - 6 : w - sx - 12;
      const sh = wide ? h - sy - 66 : Math.max(96, Hn - sy - TB - 72);
      const X = (x: number) => sx + x * sw;
      const Y = (y: number) => sy + y * sh;
      const shift = 0.06 * lv.sh;
      const ecX = [EC[0] + shift, EC[1] + shift];
      const hcX = [HC[0] + shift, HC[1] + shift];

      // ---- bend of the charged tracks ----
      const dy = (i: number, x: number) => {
        const sg = SAG[i];
        if (!sg) return 0;
        const a = 4 * sg; // offset at the end of the field region; the sagitta is a quarter of it
        const u = clamp((x - FX0) / (FX1 - FX0));
        const off = x <= FX0 ? 0 : x <= FX1 ? a * u * u : a + ((2 * a) / (FX1 - FX0)) * (x - FX1);
        return off * lv.bend;
      };
      const trk = (i: number, x: number): [number, number] => [x, LY[i] + dy(i, x)];

      // ---- polar morph ----
      // end view: on a narrow stage it may use the space above the stack as well (the table sits below)
      const evTop = wide ? sy : 8;
      const evH = wide ? sh : sy + sh + 28 - evTop;
      const K = (Math.min(sw * (wide ? 1 : 0.8), evH) / 2 - 6) / R_VIEW;
      const ocx = sx + sw / 2;
      const ocy = evTop + evH / 2;
      const P = (x: number, y: number, ang?: number): [number, number] => {
        const cx0 = X(x);
        const cy0 = Y(y);
        if (hm <= 0.001) return [cx0, cy0];
        const r = rOf(x) * K;
        const a = ang ?? -Math.PI / 2 + y * TAU;
        return [cx0 + (ocx + r * Math.cos(a) - cx0) * hm, cy0 + (ocy + r * Math.sin(a) - cy0) * hm];
      };
      const poly = (pts: [number, number][], col: string, a: number, lw = 1, fill = 0, dash: number[] = []) => {
        if (a < 0.01) return;
        g.save();
        g.globalAlpha = clamp(a);
        g.strokeStyle = col;
        g.lineWidth = lw;
        g.setLineDash(dash);
        g.beginPath();
        pts.forEach(([x, y], j) => (j ? g.lineTo(x, y) : g.moveTo(x, y)));
        if (fill > 0) {
          g.closePath();
          g.globalAlpha = clamp(a) * fill;
          g.fillStyle = col;
          g.fill();
          g.globalAlpha = clamp(a);
        }
        g.stroke();
        g.restore();
      };
      /** rectangle between depths x0, x1 and heights y0, y1, drawn as a (morphing) polygon */
      const box = (x0: number, x1: number, y0: number, y1: number, col: string, a: number, lw = 1, fill = 0, dash: number[] = [], dyo = 0) => {
        const n = hm > 0.001 ? 16 : 1;
        const pts: [number, number][] = [];
        const edge = (ax: number, ay: number, bx: number, by: number) => {
          for (let j = 0; j < n; j++) pts.push(P(ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n));
        };
        edge(x0, y0, x1, y0);
        edge(x1, y0, x1, y1);
        edge(x1, y1, x0, y1);
        edge(x0, y1, x0, y0);
        if (dyo) pts.forEach((p) => (p[1] += dyo * (1 - hm)));
        poly(pts, col, a, lw, fill, dash);
      };
      const shown = 1 - smooth(0, 0.25, hm); // cartesian details fade while bending
      const slide = (l: number) => (1 - l) * -22 * (1 - hm);

      // ---- lane labels ----
      LANES.forEach((_, i) => {
        const y = Y(LY[i]);
        const hi = state === 'hermetic' && i === 5;
        const col = hi ? th.accent2 : th.fg;
        txt(g, wide ? `${SYM[i]}  ${L(LANES[i])}` : SYM[i], sx - 8, y, { color: col, align: 'right', alpha: (hi ? 1 : 0.8) * (1 - hm) });
      });
      txt(g, `${L('energyIn')}`, sx, sy - 52, { color: th.fg, alpha: 0.6 * (1 - hm) });

      // ---- elements ----
      const alphaOf = (l: number) => clamp(l) * shown;
      // one block
      if (lv.block > 0.02 || lv.outline > 0.02) {
        const a = Math.max(lv.block, lv.outline);
        box(BLOCK[0], BLOCK[1], 0.01, 0.99, th.fg, a * shown * 0.7, 1.2, lv.block * 0.07, lv.outline > lv.block ? [5, 4] : []);
        txt(g, lv.block > 0.5 ? L('block') : L('later'), X((BLOCK[0] + BLOCK[1]) / 2), Y(0) - 10, { color: th.fg, align: 'center', alpha: a * shown * 0.85 });
      }
      // flat showers in the block: one colour, no information
      if (lv.flat > 0.02) {
        [0, 1, 3, 4].forEach((i) => {
          box(BLOCK[0], BLOCK[0] + 0.24, LY[i] - 0.06, LY[i] + 0.06, th.accent2, lv.flat * shown * 0.8, 0, 0.45);
        });
        const yb = Y(1) + 16;
        txt(g, `${L('eTotal')} = $${ctx.formatNumber(80)}\\ \\mathrm{GeV}$`, X((BLOCK[0] + BLOCK[1]) / 2), yb, { color: th.fg, align: 'center', alpha: lv.flat * shown });
      }
      // tracking planes
      if (lv.planes > 0.02) {
        PLANES.forEach((x) => box(x - 0.003, x + 0.003, 0.0, 1.0, th.fg, alphaOf(lv.planes) * 0.7, 1, 0.5, [], slide(lv.planes)));
        txt(g, L('tracker'), X(0.12), Y(0) - 38, { color: th.fg, align: 'center', alpha: alphaOf(lv.planes) * 0.85 });
      }
      // magnetic field region
      if (lv.field > 0.02) {
        box(FX0, FX1, 0.0, 1.0, th.accent, alphaOf(lv.field) * 0.5, 1, 0.06, [3, 3]);
        for (let r = 0; r < 6; r++)
          for (let q = 0; q < 3; q++) {
            const [fx, fy] = P(FX0 + ((q + 0.5) / 3) * (FX1 - FX0), (r + 0.5) / 6 + 0.083 * 0 + (q % 2 ? 0.08 : -0.08));
            g.save();
            g.globalAlpha = alphaOf(lv.field) * 0.55;
            g.strokeStyle = th.accent;
            g.fillStyle = th.accent;
            g.lineWidth = 1;
            g.beginPath();
            g.arc(fx, fy, 3.4, 0, TAU);
            g.stroke();
            g.beginPath();
            g.arc(fx, fy, 1, 0, TAU);
            g.fill();
            g.restore();
          }
        txt(g, L('field'), X(0.02), Y(0) - 24, { color: th.accent, align: 'left', alpha: alphaOf(lv.sag) * 0.9 });
      }
      // speed layer
      if (lv.speed > 0.02) {
        box(SPEED - 0.007, SPEED + 0.007, 0.0, 1.0, th.accent2, alphaOf(lv.speed) * 0.85, 1.2, 0.3, [], slide(lv.speed));
        txt(g, L('speed'), X(SPEED), Y(1) + 14, { color: th.fg, align: 'center', alpha: alphaOf(lv.speed) * 0.85 });
      }
      // calorimeters: frame + cells
      const cellColor = (v: number) => infernoLit(v);
      const cells = (x0: number, x1: number, prof: number[], i: number, spread: number, seedBase: number, a: number) => {
        const n = prof.length;
        for (let j = 0; j < n; j++) {
          const v = prof[j] * (0.85 + 0.3 * hash(seedBase + j * 7 + i));
          if (v < 0.03) continue;
          const xa = x0 + ((x1 - x0) * j) / n;
          const xb = x0 + ((x1 - x0) * (j + 1)) / n;
          const [, yc] = trk(i, (xa + xb) / 2);
          const half = 0.055 * spread * (0.8 + 0.4 * hash(seedBase + j * 3 + i));
          box(xa, xb, yc - half, yc + half, cellColor(clamp(v)), a * shown * 0.95, 0, 0.9);
        }
      };
      if (lv.ecal > 0.02) {
        const a = alphaOf(lv.ecal);
        box(ecX[0], ecX[1], 0.0, 1.0, th.fg, a * 0.7, 1.2, 0.05, [], slide(lv.ecal));
        for (let j = 1; j < 6; j++) {
          const x = ecX[0] + ((ecX[1] - ecX[0]) * j) / 6;
          poly([P(x, 0.0), P(x, 1.0)], th.fg, a * 0.18, 1);
        }
        txt(g, L('ecal'), X((ecX[0] + ecX[1]) / 2), Y(0) - 10, { color: th.fg, align: 'center', alpha: a * 0.85 });
        const sa = lv.ecal * smooth(0.5, 1, lv.ecal);
        cells(ecX[0], ecX[1], P_EM, 0, 1, 11, sa);
        cells(ecX[0], ecX[1], P_EM, 1, 1, 23, sa);
        if (SI(state) >= 3) cells(ecX[0], ecX[1], P_PI_EC, 3, 1.2, 31, sa);
        // minimum-ionising dots of the muon
        for (let j = 0; j < 6; j++) {
          const x = ecX[0] + ((ecX[1] - ecX[0]) * (j + 0.5)) / 6;
          const [, yc] = trk(2, x);
          const [px, py] = P(x, yc);
          dot(g, px, py, 1.6, th.accent2, sa * shown * 0.9);
        }
      }
      if (lv.hcal > 0.02) {
        const a = alphaOf(lv.hcal);
        box(hcX[0], hcX[1], 0.0, 1.0, th.fg, a * 0.7, 1.2, 0.05, [], slide(lv.hcal));
        for (let j = 1; j < 10; j++) {
          const x = hcX[0] + ((hcX[1] - hcX[0]) * j) / 10;
          poly([P(x, 0.0), P(x, 1.0)], th.fg, a * 0.3, 2.2);
        }
        txt(g, L('hcal'), X((hcX[0] + hcX[1]) / 2), Y(0) - 24, { color: th.fg, align: 'center', alpha: a * 0.85 });
        const sa = lv.hcal * smooth(0.5, 1, lv.hcal);
        cells(hcX[0], hcX[1], P_HAD, 3, 1.5, 41, sa);
        cells(hcX[0], hcX[1], P_N, 4, 1.5, 53, sa);
        for (let j = 0; j < 10; j++) {
          const x = hcX[0] + ((hcX[1] - hcX[0]) * (j + 0.5)) / 10;
          const [, yc] = trk(2, x);
          const [px, py] = P(x, yc);
          dot(g, px, py, 1.6, th.accent2, sa * shown * 0.9);
        }
      }
      // muon system
      if (lv.muon > 0.02) {
        const a = alphaOf(lv.muon);
        box(IRON[0], IRON[1], 0.0, 1.0, th.fg, a * 0.7, 1.2, 0.22, [], slide(lv.muon));
        CHAMB.forEach((x) => box(x - 0.004, x + 0.004, 0.0, 1.0, th.fg, a * 0.8, 1, 0.45, [], slide(lv.muon)));
        txt(g, L('absorber'), X((IRON[0] + IRON[1]) / 2), Y(0) - 10, { color: th.fg, align: 'center', alpha: a * 0.85 });
        txt(g, L('muonChambers'), X(1), Y(0) - 38, { color: th.fg, align: 'right', alpha: a * 0.85 });
        CHAMB.forEach((x) => {
          const [, yc] = trk(2, x);
          const [px, py] = P(x, yc);
          dot(g, px, py, 2.5, th.accent, a * lv.muon);
        });
      }

      // ---- particles ----
      LANES.forEach((_, i) => {
        const ch = CHARGED[i];
        const end = clamp(lv['end' + i], 0, 1);
        const ang0 = i === 5 ? ANG[5] : ANG[i];
        const pts: [number, number][] = [];
        const steps = 60;
        for (let q = 0; q <= steps; q++) {
          const x = (end * q) / steps;
          const [tx, ty] = trk(i, x);
          pts.push(P(tx, ty, hm > 0 ? ang0 + (ty - LY[i]) * TAU * 0.15 : undefined));
        }
        const hi = state === 'hermetic' && i === 5;
        if (ch) poly(pts, th.accent, 1, 1.5);
        else poly(pts, hi ? th.accent2 : th.fg, hi ? 0.8 : 0.3, hi ? 1.5 : 1, 0, [5, 4]);
      });
      // hits and fits
      if (lv.planes > 0.02) {
        [0, 2, 3].forEach((i) => {
          PLANES.forEach((x) => {
            const [tx, ty] = trk(i, x);
            const [px, py] = P(tx, ty);
            dot(g, px, py, 2.5, th.accent, alphaOf(lv.planes));
          });
          if (SI(state) === 1) {
            line(g, X(PLANES[0]), Y(LY[i]), X(0.34), Y(LY[i]), th.accent2, 1, 0.8 * lv.planes * shown, [2, 3]);
          }
        });
        if (SI(state) === 1 && wide) txt(g, L('fit'), X(0.31), Y(LY[0]) - 14, { color: th.accent2, alpha: lv.planes * shown * 0.9, align: 'left' });
      }
      // sagitta marker on the pion track
      if (lv.sag > 0.02 && hm < 0.01) {
        const i = 0;
        const [ex, ey] = trk(i, FX1);
        const x0 = FX0;
        const y0 = LY[i];
        line(g, X(x0), Y(y0), X(FX1), Y(ey), th.fg, 1, 0.5 * lv.sag, [3, 3]);
        const xm = (x0 + FX1) / 2;
        const [, ym] = trk(i, xm);
        const yc = (y0 + ey) / 2;
        line(g, X(xm), Y(yc), X(xm), Y(ym), th.accent2, 1.6, lv.sag);
        txt(g, L('sagitta'), X(xm) + 6, Y((yc + ym) / 2) - 10, { color: th.accent2, alpha: lv.sag, align: 'left' });
        // radius labels
        txt(g, L('bendNote'), X(0.02), Y(1) + 14, { color: th.fg, alpha: 0.7 * lv.sag, align: 'center' });
      }
      // speed marks on the charged tracks
      if (lv.speed > 0.02) {
        [0, 2, 3].forEach((i) => {
          const [tx, ty] = trk(i, SPEED);
          const [px, py] = P(tx, ty);
          const a = alphaOf(lv.speed);
          g.save();
          g.globalAlpha = a * 0.9;
          g.strokeStyle = th.accent2;
          g.lineWidth = 1.2;
          g.beginPath();
          g.moveTo(px, py);
          g.lineTo(px + 14, py - 7);
          g.moveTo(px, py);
          g.lineTo(px + 14, py + 7);
          g.stroke();
          g.restore();
        });
        txt(g, L('speedMass'), X(SPEED) + 4, Y(1) + 28, { color: th.accent2, alpha: alphaOf(lv.speed) * 0.9, align: 'left' });
      }
      // not seen labels where nothing records a neutral particle
      const k = SI(state);
      const unseen = [false, k < 3, false, false, k < 4, k < 6];
      unseen.forEach((u, i) => {
        if (!u || hm > 0.02) return;
        const nx = X(k >= 5 && i === 5 ? 0.97 : 0.97);
        const nw = wide ? 56 : 54;
        g.save();
        g.globalAlpha = 0.85 * (1 - hm);
        g.fillStyle = th.bg;
        g.fillRect(nx - nw - 2, Y(LY[i]) - 16, nw + 4, 15);
        g.restore();
        txt(g, L('notSeen'), nx, Y(LY[i]) - 8, { color: th.fg, align: 'right', alpha: 0.75 * (1 - hm) });
      });
      if (state === 'hermetic' && hm < 0.3) txt(g, '?', X(0.97), Y(LY[5]) - 10, { color: th.accent2, align: 'right', alpha: 1 - hm * 3 });

      // ---- ruler ----
      if (hm < 0.5) {
        const yr = sy + sh + (wide ? 34 : 42);
        line(g, X(0), yr + 2, X(1), yr + 2, th.fg, 1, 0.35 * (1 - hm * 2));
        if (wide) txt(g, L('depth'), X(1), yr + 14, { color: th.fg, align: 'right', alpha: 0.6 * (1 - hm * 2) });
        txt(g, L('notToScale'), X(0), yr + 14, { color: th.fg, align: 'left', alpha: 0.6 * (1 - hm * 2) });
      }

      // ---- end view: the same rings as det.onion `assembled`, then the momentum balance ----
      const fin = smooth(0.82, 1, hm);
      if (fin > 0.01) {
        g.save();
        g.globalAlpha = fin;
        const z = [0, 0, 0, 0, 0, 0, 0];
        drawOnion(g, ocx, ocy, K, th, { ex: z, emph: z, base: 0.7, field: 0 });
        g.restore();
        if (fin > 0.6) {
          const aa = (fin - 0.6) / 0.4;
          const R0 = K * 0.3;
          MAGS.forEach((m, i) => {
            arrow(g, ocx, ocy, ocx + Math.cos(ANG[i]) * R0 * m * 1.7, ocy + Math.sin(ANG[i]) * R0 * m * 1.7, th.accent, 1.5, aa, 6);
          });
          const mx = Math.cos(ANG[5]);
          const my = Math.sin(ANG[5]);
          line(g, ocx + mx * R0 * 1.7 * MISS, ocy + my * R0 * 1.7 * MISS, ocx + mx * K * 0.98, ocy + my * K * 0.98, th.fg, 1, 0.4 * aa, [5, 4]);
          arrow(g, ocx, ocy, ocx + mx * R0 * 1.7 * MISS, ocy + my * R0 * 1.7 * MISS, th.accent2, 1.8, aa, 7);
          txt(g, L('missing'), ocx + mx * (K + 6), ocy + my * (K + 6), { color: th.accent2, align: mx < 0 ? 'right' : 'left', alpha: aa });
        }
      }

      // ---- what we know ----
      const tx = wide ? w * 0.64 : 8;
      const tw = wide ? w - tx - 10 : w - 16;
      const ty = wide ? sy + 6 : Hn - 8 - 6.5 * rowH - 8;
      const c0 = tx + (wide ? 44 : 34);
      const cw = (tx + tw - c0) / 4;
      const heads = ['direction', wide ? 'momentum' : 'momentumS', 'energy', 'identity'];
      if (showKnow) txt(g, L('know'), tx, ty - (wide ? 14 : 6), { color: th.fg, alpha: 0.6 });
      const hy = ty + (wide ? 14 : 8);
      heads.forEach((hd, j) => txt(g, L(hd), c0 + cw * (j + 0.5), hy, { color: th.fg, align: 'center', alpha: 0.75 }));
      line(g, tx, hy + rowH * 0.5, tx + tw, hy + rowH * 0.5, th.fg, 1, 0.3);
      LANES.forEach((_, i) => {
        const yy = hy + rowH * (i + 1);
        txt(g, SYM[i], tx + 14, yy, { color: th.fg, align: 'center', alpha: 0.85 });
        for (let j = 0; j < 4; j++) {
          const v = tab[i][j];
          if (v > 0.02 && !(j === 2 && total > 0.02 && k === 0))
            txt(g, '✓', c0 + cw * (j + 0.5), yy, { color: th.accent, align: 'center', alpha: v * (i === 5 && hm > 0.5 ? 0 : 1) });
        }
      });
      // block-wide energy: one bracket for all rows
      if (total > 0.02) {
        const yTop = hy + rowH * 0.8;
        const yBot = hy + rowH * 6.2;
        const xb = c0 + cw * 2.5;
        line(g, xb - cw * 0.3, yTop, xb - cw * 0.3, yBot, th.accent2, 1.2, total);
        txt(g, L('totalOnly'), xb, (yTop + yBot) / 2, { color: th.accent2, align: 'center', alpha: total });
      }
      // neutrino row at the end
      if (state === 'hermetic') {
        const yy = hy + rowH * 6;
        txt(g, L('inferred'), c0 + cw * 2, yy, { color: th.accent2, align: 'center', alpha: smooth(0.7, 1, hm) });
      }
      void rect;
      void rgba;
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        apply((STATES as readonly string[]).includes(st) ? (st as St) : 'one-block');
        clk.reset();
        if (o.immediate || ctx.reducedMotion) {
          clk.finish();
          Object.assign(lv, tgt);
          for (let i = 0; i < 6; i++) tab[i] = [...tabT[i]];
          total = totalT;
          polar = state === 'hermetic' ? 1 : 0;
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
