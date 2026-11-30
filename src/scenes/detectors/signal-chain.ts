/**
 * det.signal-chain — from a trace in matter to an electrical signal.
 *  charge: gas tube (a 3 cm tube, 100 pairs/cm; electrons drift at constant speed to the wire, avalanche gain 10⁴) and a 50 µm silicon wafer
 *    (80 pairs/µm, 3.6 eV per pair, electrons ≈ 3× faster than holes); collected charge on a log axis.
 *  scintillation: flash → light guide → PMT drawn as a linear-focused tube (glass envelope, photocathode, focusing electrode, 10 curved dynodes in two staggered rows,
 *    anode): one photoelectron hops along dashed arcs from dynode to dynode, bunch 1, 4, 16, 64 … ≈ 10⁶ (10 × gain 4 = 4¹⁰), 9 s cycle with a 4.5 s cascade;
 *    and a SiPM (cells that fire on one photon).
 *  cherenkov: same radiator/air-gap/sensor-plane geometry as det.matter-block, plus the ring fit and the way back to β.
 *  timing: time of flight π vs K at 2 GeV/c over 1 m (Δt = 92 ps) against a 30 ps resolution; light travels 3 mm in 10 ps.
 */
import type { SceneModule } from '../shared/types';
import { clamp, mulberry32, smooth } from '../shared/canvas2d';
import { betaOf } from '../../components/widgets/_physics';
import { DET } from '../../data/detectors';
import { arrow, createStage, dot, glow, hash01, line, makeLayer, para, rgba, txt, type Env, type G, type Rect, lightOp } from './_d1-common';
import { makeB } from './_d1-matter-b';

const STATES = ['charge', 'scintillation', 'cherenkov', 'timing'] as const;
type P = Record<(typeof STATES)[number], number>;
const TARGETS = Object.fromEntries(STATES.map((s) => [s, Object.fromEntries(STATES.map((t) => [t, t === s ? 1 : 0]))])) as Record<string, P>;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx) {
    const { accent, accent2, fg } = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const B = makeB(ctx);
    const layers = STATES.map(() => makeLayer());
    const prog = (e: Env, d: number) => (e.reduced ? 1 : clamp(e.ts / d));
    const sci = (v: number) => `${ctx.formatNumber(v / 10 ** Math.floor(Math.log10(v)), { maximumSignificantDigits: 2 })} × 10${'⁰¹²³⁴⁵⁶⁷⁸⁹'[Math.floor(Math.log10(v))] ?? ''}`;

    // ------------------------------------------------------------------ charge
    const PAIRS_CM = DET.PAIRS_PER_CM_GAS.value as number;
    const PAIRS_UM = DET.PAIRS_PER_UM_SILICON.value as number;
    const W_SI = DET.W_SILICON_EV.value as number;
    const TUBE_R_CM = 1.5;
    const OFF_CM = 0.7;
    const CHORD_CM = 2 * Math.sqrt(TUBE_R_CM ** 2 - OFF_CM ** 2);
    const N_GAS = Math.round((PAIRS_CM * CHORD_CM) / 10) * 10;
    const GAIN = 1e4;
    const SI_UM = 50;
    const TILT = 0.44;
    const N_SI = Math.round((PAIRS_UM * SI_UM) / Math.cos(TILT) / 100) * 100;
    const charge = (g: G, A: Rect, e: Env) => {
      const wide = A.w >= 560 && A.w > A.h * 1.1;
      const cell = (i: number): Rect => (wide ? { x: A.x + (A.w * [0, 0.34, 0.7][i]), y: A.y, w: A.w * [0.34, 0.36, 0.3][i], h: A.h } : { x: A.x, y: A.y + A.h * [0, 0.34, 0.6][i], w: A.w, h: A.h * [0.34, 0.26, 0.4][i] });
      const ph = e.reduced ? 0.55 : (e.t % 4) / 4;
      // ---- gas tube (end view)
      {
        const c = cell(0);
        const R = Math.max(30, Math.min(c.w * 0.4, (c.h - 70) * (wide ? 0.5 : 0.5)));
        const cx = c.x + c.w / 2;
        const cy = c.y + 34 + R + (wide ? 18 : 0);
        txt(g, L('gasTitle'), c.x + 12, c.y + 16, { bold: true, alpha: 0.95 });
        g.strokeStyle = rgba(fg, 0.55);
        g.lineWidth = 1;
        g.beginPath();
        g.arc(cx, cy, R, 0, Math.PI * 2);
        g.stroke();
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          line(g, cx + Math.cos(a) * R * 0.14, cy + Math.sin(a) * R * 0.14, cx + Math.cos(a) * R, cy + Math.sin(a) * R, fg, 0.1, 1);
        }
        dot(g, cx, cy, 2.6, fg, 0.95);
        txt(g, L('wire'), cx + 8, cy + 14, { alpha: 0.8 });
        // track chord and ionization clusters, 1 dot = 10 electrons
        const dOff = (OFF_CM / TUBE_R_CM) * R;
        const half = Math.sqrt(R * R - dOff * dOff);
        const yTr = cy - dOff;
        const k0 = clamp(ph / 0.08);
        line(g, cx - half - 10, yTr, cx - half - 10 + (2 * half + 20) * k0, yTr, accent, 0.7, 1.25);
        const nD = N_GAS / 10;
        const vDrift = 0.55; // R per second (constant drift speed)
        const arrived: number[] = [];
        let nArr = 0;
        for (let i = 0; i < nD; i++) {
          const x = -half + ((i + 0.5 + (hash01(i + 5) - 0.5) * 0.7) / nD) * 2 * half;
          const y = -dOff;
          const r0 = Math.hypot(x, y);
          const ang = Math.atan2(y, x);
          const tDrift = Math.max(0, ph * 4 - 0.35);
          const r = r0 - vDrift * R * tDrift;
          if (x + half > 2 * half * k0) continue;
          const px = cx + Math.cos(ang) * Math.max(r, 0);
          const py = cy + Math.sin(ang) * Math.max(r, 0);
          if (r > R * 0.1) {
            dot(g, px, py, 1.5, accent, 0.95);
            if (tDrift > 0) {
              g.strokeStyle = rgba(fg, 0.55);
              g.lineWidth = 1;
              g.beginPath();
              g.arc(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0, 1.5, 0, Math.PI * 2);
              g.stroke();
            }
          } else {
            nArr++;
            arrived.push(i);
          }
        }
        // avalanche: each arriving electron multiplies in the strong field near the wire
        if (nArr > 0) {
          const nA = Math.min(160, nArr * 14);
          g.save();
          lightOp(g);
          for (let i = 0; i < nA; i++) {
            const a = hash01(i * 3 + 1) * Math.PI * 2;
            const rr = R * 0.12 * Math.sqrt(hash01(i * 3 + 2));
            dot(g, cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1.1, accent2, 0.75);
          }
          g.restore();
          txt(g, `${L('avalanche')} ×${sci(GAIN).replace(' × 10', '·10')}`, cx + R * 0.2, cy - R * 0.38, { alpha: 0.8, color: accent2 });
        }
        if (wide) txt(g, `${L('trackNote')}  ·  1 ${L('dot')} = 10 $e^-$`, c.x + 12, c.y + c.h - 8, { alpha: 0.7 });
        if (wide) txt(g, `${L('drift')} ≈ ${ctx.formatNumber(DET.DRIFT_VELOCITY_GAS_CM_US.value as number)} cm/µs`, c.x + 12, cy + R + 16, { mono: true, alpha: 0.7 });
      }
      // ---- silicon wafer (side view)
      {
        const c = cell(1);
        txt(g, L('siTitle'), c.x + 12, c.y + 16, { bold: true, alpha: 0.95 });
        const wx = c.x + 24;
        const ww = c.w - 48;
        const wh = Math.min(c.h * 0.46, ww * 0.55);
        const wy = c.y + (c.h - wh) / 2 + 6;
        g.fillStyle = rgba(fg, 0.07);
        g.fillRect(wx, wy, ww, wh);
        g.strokeStyle = rgba(fg, 0.45);
        g.lineWidth = 1;
        g.strokeRect(wx, wy, ww, wh);
        line(g, wx, wy - 3, wx + ww, wy - 3, fg, 0.85, 2);
        line(g, wx, wy + wh + 3, wx + ww, wy + wh + 3, fg, 0.85, 2);
        txt(g, '+', wx + ww + 8, wy - 3, { mono: true, alpha: 0.85 });
        txt(g, '−', wx + ww + 8, wy + wh + 3, { mono: true, alpha: 0.85 });
        // 50 µm dimension
        line(g, wx - 12, wy, wx - 12, wy + wh, fg, 0.7, 1);
        if (wide) txt(g, `${SI_UM} µm`, wx - 6, wy + wh + 18, { mono: true, align: 'right', alpha: 0.75 });
        const k0 = clamp(ph / 0.1);
        const x0 = wx + ww * 0.3;
        const dxT = Math.tan(TILT) * wh;
        line(g, x0 - 6 * Math.sin(TILT), wy - 6, x0 + dxT * k0, wy + wh * k0, accent, 0.7, 1.25);
        const nD = N_SI / 100;
        const tD = clamp((ph * 4 - 0.35) / 2.4);
        for (let i = 0; i < nD; i++) {
          const f = (i + 0.5) / nD;
          if (f > k0) continue;
          const px = x0 + dxT * f;
          const py = wy + wh * f;
          const pe = clamp(tD); // electrons: toward + (up)
          const ph2 = clamp(tD * 0.36); // holes ≈ 2.8× slower
          dot(g, px, py - pe * (py - wy), 1.5, accent, 0.95);
          g.strokeStyle = rgba(fg, 0.85);
          g.lineWidth = 1;
          g.beginPath();
          g.arc(px, py + ph2 * (wy + wh - py), 1.6, 0, Math.PI * 2);
          g.stroke();
        }
        arrow(g, wx + ww * 0.82, wy + wh * 0.75, wx + ww * 0.82, wy + wh * 0.2, { color: accent, alpha: 0.8, head: 6 });
        txt(g, '$e^-$', wx + ww * 0.82 + 8, wy + wh * 0.3, { alpha: 0.85, color: accent });
        arrow(g, wx + ww * 0.92, wy + wh * 0.25, wx + ww * 0.92, wy + wh * 0.8, { color: fg, alpha: 0.7, head: 6 });
        txt(g, '$h^+$', wx + ww * 0.92 + 8, wy + wh * 0.72, { alpha: 0.8 });
        if (wide) para(g, `${PAIRS_UM} ${L('pairsPerUm')}, ${ctx.formatNumber(W_SI, { minimumFractionDigits: 1 })} eV ${L('perPair')}`, c.x + 12, c.y + c.h - 24, c.w - 20, { alpha: 0.7, lh: 14 });
        if (wide) txt(g, `1 ${L('dot')} = 100 ${L('pairs')}`, c.x + 12, c.y + c.h - 8, { alpha: 0.7 });
      }
      // ---- collected charge on a log axis
      {
        const c = cell(2);
        txt(g, L('chargeTitle'), c.x + 12, c.y + 16, { bold: true, alpha: 0.95 });
        const bx = c.x + 14;
        const bw = c.w - 28;
        const lo = 1;
        const hi = 7;
        const X = (n: number) => bx + ((Math.log10(n) - lo) / (hi - lo)) * bw;
        const rows = [
          { n: N_GAS, key: 'barGasPrimary', col: rgba(fg, 0.6) },
          { n: N_SI, key: 'barSilicon', col: rgba(accent, 0.75) },
          { n: N_GAS * GAIN, key: 'barGasAmp', col: rgba(accent2, 0.75) },
        ];
        const y0 = c.y + (wide ? 44 : 34);
        const rh = wide ? Math.min(52, (c.h - 86) / 3) : Math.max(20, Math.min(52, (c.h - 56) / 3));
        const grow = smooth(0.0, 0.6, ph * 2);
        rows.forEach((r, i) => {
          const y = y0 + i * rh;
          txt(g, L(r.key), bx, y, { alpha: 0.85 });
          g.fillStyle = r.col;
          const wBar = (X(r.n) - bx) * (e.reduced ? 1 : Math.min(1, grow + 0.0));
          g.fillRect(bx, y + (wide ? 8 : 7), wBar, wide ? 9 : 7);
          txt(g, '≈ ' + (r.n >= 1e5 ? sci(r.n) : ctx.formatNumber(r.n, { maximumSignificantDigits: 2 })), bx + bw, y, { mono: true, alpha: 0.9, align: 'right' });
        });
        const ya = y0 + 3 * rh - 6;
        line(g, bx, ya, bx + bw, ya, fg, 0.6, 1);
        for (let p = lo; p <= hi; p += 2) {
          line(g, X(10 ** p), ya, X(10 ** p), ya + 4, fg, 0.6, 1);
          txt(g, '10' + '⁰¹²³⁴⁵⁶⁷⁸⁹'[p], X(10 ** p), ya + 15, { mono: true, align: 'center', alpha: 0.75 });
        }
        txt(g, L('logAxis'), bx + bw, ya + 30, { align: 'right', alpha: 0.65 });
      }
    };

    // ------------------------------------------------------------------ scintillation chain
    const scint = (g: G, A: Rect, e: Env) => {
      const VW = 640;
      const VH = 352;
      const s = Math.min((A.w - 8) / VW, (A.h - 8) / VH);
      const ox = A.x + (A.w - VW * s) / 2;
      const oy = A.y + (A.h - VH * s) / 2;
      const P = (x: number, y: number): [number, number] => [ox + x * s, oy + y * s];
      const small = s < 0.8;
      const CYC = 9; // s; the cascade itself takes 0.5 × 9 = 4.5 s, 11 hops
      const ph = e.reduced ? 0.6 : (e.t % CYC) / CYC;
      const line2 = (x0: number, y0: number, x1: number, y1: number, a: number, w = 1) => {
        const [a0, b0] = P(x0, y0);
        const [a1, b1] = P(x1, y1);
        line(g, a0, b0, a1, b1, fg, a, w);
      };
      const T = (str: string, x: number, y: number, o: Parameters<typeof txt>[4] = {}, dx = 0, dy = 0) => {
        const [px, py] = P(x, y);
        txt(g, str, px + dx, py + dy, o);
      };
      type V = [number, number];
      // polyline through virtual points
      const stroke = (pts: V[], col: string, a: number, w: number, dash: number[] = []) => {
        g.save();
        g.globalAlpha = a;
        g.strokeStyle = col;
        g.lineWidth = w;
        g.setLineDash(dash);
        g.beginPath();
        pts.forEach(([x, y], i) => {
          const [px, py] = P(x, y);
          i ? g.lineTo(px, py) : g.moveTo(px, py);
        });
        g.stroke();
        g.restore();
      };
      const bez = (p0: V, c: V, p2: V, t: number): V => [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p2[1]];
      const arcPts = (p0: V, c: V, p2: V): V[] => Array.from({ length: 21 }, (_, i) => bez(p0, c, p2, i / 20));
      // crystal
      const [cx0, cy0] = P(22, 77);
      g.strokeStyle = rgba(fg, 0.6);
      g.lineWidth = 1;
      g.strokeRect(cx0, cy0, 92 * s, 88 * s);
      g.fillStyle = rgba(accent, 0.06);
      g.fillRect(cx0, cy0, 92 * s, 88 * s);
      T(L('crystal'), 22, 64, { alpha: 0.9, bold: true });
      // light guide
      g.strokeStyle = rgba(fg, 0.5);
      g.beginPath();
      const poly: V[] = [[114, 77], [176, 103], [176, 139], [114, 165]];
      poly.forEach(([x, y], i) => {
        const [px, py] = P(x, y);
        i ? g.lineTo(px, py) : g.moveTo(px, py);
      });
      g.closePath();
      g.stroke();
      T(L('lightGuide'), 146, 90, { align: 'center', alpha: 0.75 }, 0, -10);
      // incoming particle and flash
      const [p0x, p0y] = P(0, 121);
      const [p1x, p1y] = P(22 + 92 * clamp(ph / 0.05), 121);
      line(g, p0x, p0y, p1x, p1y, accent, 0.95, 1.5);
      const flash = smooth(0.04, 0.07, ph) * (1 - smooth(0.1, 0.2, ph));
      const [fx, fy] = P(68, 121);
      glow(g, fx, fy, 46 * s, accent, 0.7 * flash);
      // photons in transit: along the guide to the PMT and down to the SiPM
      g.save();
      lightOp(g);
      for (let i = 0; i < 18; i++) {
        const t = clamp((ph - 0.06 - hash01(i) * 0.06) / 0.12);
        if (t <= 0 || t >= 1) continue;
        const [qx, qy] = P(68 + (172 - 68) * t, 121 + (hash01(i + 40) - 0.5) * 36 * (1 - t));
        dot(g, qx, qy, 1.5, accent2, 0.9);
      }
      for (let i = 0; i < 8; i++) {
        const t = clamp((ph - 0.06 - hash01(i + 90) * 0.06) / 0.1);
        if (t <= 0 || t >= 1) continue;
        const [qx, qy] = P(30 + hash01(i + 70) * 70, 165 + (258 - 165) * t);
        dot(g, qx, qy, 1.5, accent2, 0.9);
      }
      g.restore();

      // ---- PMT: glass envelope (rounded ends), window + photocathode, focusing electrode, 10 curved dynodes, anode
      const TX0 = 176;
      const TX1 = 628;
      const TY0 = 66;
      const TY1 = 176;
      {
        const [a0, b0] = P(TX0, TY0);
        const [a1, b1] = P(TX1, TY1);
        const r = 30 * s;
        g.strokeStyle = rgba(fg, 0.55);
        g.lineWidth = 1.25;
        g.beginPath();
        g.moveTo(a0 + r, b0);
        g.lineTo(a1 - r, b0);
        g.arcTo(a1, b0, a1, b0 + r, r);
        g.lineTo(a1, b1 - r);
        g.arcTo(a1, b1, a1 - r, b1, r);
        g.lineTo(a0 + r, b1);
        g.arcTo(a0, b1, a0, b1 - r, r);
        g.lineTo(a0, b0 + r);
        g.arcTo(a0, b0, a0 + r, b0, r);
        g.closePath();
        g.stroke();
      }
      const AX = 121; // tube axis
      const CATH: V = [190, AX];
      // photocathode: thin coloured layer on the inside of the window (slightly curved)
      stroke(arcPts([194, 93], [184, AX], [194, 149]), accent, 0.95, 3);
      // focusing electrode: a short funnel
      line2(198, 101, 224, 109, 0.7, 2);
      line2(198, 141, 224, 133, 0.7, 2);
      const XD = (i: number) => 250 + i * 37;
      const nDyn = 10;
      const lowerRow = (i: number) => i % 2 === 0; // D1 lower, D2 upper, ...
      const node = (k: number): V => (k === 0 ? CATH : k === nDyn + 1 ? [606, AX] : lowerRow(k - 1) ? [XD(k - 1), 159] : [XD(k - 1), 82]);
      for (let i = 0; i < nDyn; i++) {
        const x = XD(i);
        const lo = lowerRow(i);
        const yb = lo ? 155 : 87;
        stroke(arcPts([x - 13, yb], [x, lo ? 167 : 73], [x + 13, yb]), fg, 0.85, 2.2);
      }
      line2(610, AX - 17, 610, AX + 17, 0.9, 3);
      // trajectories: one arc per hop, leaving a dynode steeply and arriving at the next
      const hop = (k: number): [V, V, V] => {
        const p0 = node(k);
        const p2 = node(k + 1);
        return [p0, [p0[0] + 0.2 * (p2[0] - p0[0]), p0[1] + 0.75 * (p2[1] - p0[1])], p2];
      };
      for (let k = 0; k <= nDyn; k++) {
        const [p0, c, p2] = hop(k);
        stroke(arcPts(p0, c, p2), fg, 0.3, 1, [3, 4]);
      }
      // the one photon reaches the photocathode (it is the only photon in the tube)
      {
        const tp = e.reduced ? 0.4 : clamp((ph - 0.17) / 0.1);
        if (e.reduced || (tp > 0 && tp < 1)) {
          const xp = 140 + (178 - 140) * tp;
          const pts: V[] = Array.from({ length: 25 }, (_, i) => [xp + (i / 24) * 14, AX + 2.5 * Math.sin((i / 24) * Math.PI * 4)]);
          stroke(pts, accent2, 0.95, 1.5);
        }
      }
      // electron cascade: bunch size 4^k leaves node k. Dots: one per electron up to 16, then growing with log(count)
      // (16 + 8 per stage, 80 at the anode), so every stage is visibly bigger than the one before.
      const started = e.reduced || ph >= 0.27;
      const u = e.reduced ? nDyn + 1 : clamp((ph - 0.28) / 0.5) * (nDyn + 1);
      const nDots = (n: number) => (n <= 16 ? n : Math.round(16 + 8 * Math.log(n / 16) / Math.log(4)));
      const bunch = (k: number, f: number) => {
        const [p0, c, p2] = hop(k);
        const nd = nDots(4 ** k);
        const spread = nd === 1 ? 0 : 3 + 2.6 * Math.log2(nd);
        for (let j = 0; j < nd; j++) {
          const tj = nd === 1 ? f : clamp(f + (hash01(k * 31 + j) - 0.5) * (0.1 + 0.025 * Math.log2(nd)));
          const [x, y] = bez(p0, c, p2, tj);
          const [x2, y2] = bez(p0, c, p2, Math.min(1, tj + 0.02));
          const [x1, y1] = bez(p0, c, p2, Math.max(0, tj - 0.02));
          const len = Math.hypot(x2 - x1, y2 - y1) || 1;
          const off = (hash01(k * 17 + j + 3) - 0.5) * spread;
          const [qx, qy] = P(x - ((y2 - y1) / len) * off, y + ((x2 - x1) / len) * off);
          dot(g, qx, qy, nd === 1 ? 2.2 : nd > 40 ? 1.25 : 1.6, accent, 0.95);
        }
      };
      if (started) {
        if (e.reduced) {
          for (let k = 0; k <= nDyn; k++) {
            const [p0, c, p2] = hop(k);
            stroke(arcPts(p0, c, p2), accent, 0.35, 1.2);
            bunch(k, 0.5);
          }
        } else {
          const kc = Math.min(nDyn, Math.floor(u));
          for (let k = 0; k < kc; k++) {
            const [p0, c, p2] = hop(k);
            stroke(arcPts(p0, c, p2), accent, 0.3, 1.2);
          }
          bunch(kc, u >= nDyn + 1 ? 1 : u - kc);
          for (let k = 0; k <= nDyn; k++) {
            const d = u - k; // a flash where the bunch has just arrived
            if (d >= 0 && d < 0.6) {
              const [fx2, fy2] = P(...node(k));
              glow(g, fx2, fy2, 12 * s + 4, accent, 0.8 * (1 - d / 0.6));
            }
          }
        }
      }
      // running counts, outside the tube next to the node the bunch leaves (lower row: below, upper row: above)
      const countAt = (k: number, lab: string, dy = 14) => {
        if (!started || !(e.reduced || u >= k)) return;
        const up = k >= 1 && k <= nDyn && !lowerRow(k - 1);
        const [x] = node(k);
        T(lab, x, up ? TY0 : TY1, { mono: true, align: 'center', alpha: 0.95, color: accent }, 0, up ? -dy : dy);
      };
      // every stage: 1, 4, 16, 64, 256, then compact (1 k, 4.1 k … in the reader's locale), ≈ 10⁶ at the anode
      for (let k = 0; k <= nDyn; k++) {
        const n = 4 ** k;
        countAt(k, n < 1000 ? String(n) : ctx.formatNumber(n, { notation: 'compact', maximumSignificantDigits: 2 }));
      }
      countAt(nDyn + 1, '≈ 10⁶', 28); // one row lower than D9's count, which sits just to its left
      // names
      T('D1', XD(0), TY1, { mono: true, align: 'center', alpha: 0.8 }, 0, 28);
      T('D10', XD(9), TY0, { mono: true, align: 'center', alpha: 0.8 }, 0, -28);
      T(L('photocathode'), TX0, TY0, { align: 'left', alpha: 0.8, color: accent }, 0, -28);
      T('PMT', 400, TY0, { align: 'center', alpha: 0.85, bold: true }, 0, -28);
      T(L('anode'), 610, TY0, { align: 'center', alpha: 0.8 }, 0, -14);
      if (!small) {
        T(`${L('dynodes')}: $4^{10} \\approx 10^6$`, TX0, TY1, { align: 'left', alpha: 0.75 }, 0, 44);
        T(L('voltageCue'), TX0, TY1, { align: 'left', alpha: 0.7, mono: true }, 0, 60);
      }
      // legend: photon vs electron
      {
        const ly = small ? 44 : 60;
        const [lx0, lyy] = P(small ? TX0 : TX1, TY1);
        const pw = 56;
        const ew = 66;
        const x0 = small ? lx0 : lx0 - pw - ew - 20;
        dot(g, x0 + 4, lyy + ly, 3, accent2, 0.95);
        txt(g, L('photon'), x0 + 12, lyy + ly, { alpha: 0.75 });
        dot(g, x0 + pw + 14, lyy + ly, 3, accent, 0.95);
        txt(g, L('electron'), x0 + pw + 22, lyy + ly, { alpha: 0.75 });
      }
      // SiPM: grid of cells, each fires on one photon
      const cell = 12;
      const gx = 22;
      const gy = 266;
      const nC = 6;
      T(L('sipm'), 22, 256, { alpha: 0.9, bold: true });
      for (let i = 0; i < nC; i++)
        for (let j = 0; j < nC; j++) {
          const [qx, qy] = P(gx + i * cell, gy + 8 + j * cell);
          const fired = ph > 0.14 && hash01(i * 9 + j + 5) < 0.28 * smooth(0.14, 0.22, ph);
          g.strokeStyle = rgba(fg, 0.4);
          g.lineWidth = 1;
          g.strokeRect(qx, qy, (cell - 2) * s, (cell - 2) * s);
          if (fired) {
            g.fillStyle = accent;
            g.fillRect(qx + 1, qy + 1, (cell - 4) * s, (cell - 4) * s);
          }
        }
      if (!small) para(g, L('sipmNote'), ...P(112, 268), 210 * s, { alpha: 0.75, lh: 15 });
      // flow caption
      if (small) para(g, L('flow'), ...P(112, TY1 + 62 / s), (VW - 112 - 8) * s, { alpha: 0.8, lh: 16 });
      else para(g, L('flow'), ...P(340, 268), (VW - 340) * s, { alpha: 0.8, lh: 16 });
      void arrow;
    };

    // ------------------------------------------------------------------ timing
    const timing = (g: G, A: Rect, e: Env) => {
      const compact = A.h < 420;
      const narrow = A.w < 520;
      const p = 2.0; // GeV/c
      const D = 100; // cm
      const bPi = betaOf(p, 0.13957);
      const bK = betaOf(p, 0.49368);
      const tPi = D / (bPi * 30);
      const tK = D / (bK * 30);
      const dtPs = (tK - tPi) * 1000;
      const sigma = 30;
      const xa = A.x + (narrow ? 40 : 150);
      const xb = A.x + A.w - (narrow ? 40 : 70);
      const yTop = A.y + A.h * (compact ? 0.2 : 0.2);
      for (const [x, lab] of [[xa, 'A'], [xb, 'B']] as [number, string][]) {
        line(g, x, yTop - 40, x, yTop + 40, fg, 0.85, 3);
        txt(g, `${L('timingLayer')} ${lab}`, x, yTop - 54, { align: 'center', alpha: 0.85 });
      }
      // 1 m dimension
      const yd = yTop + 54;
      line(g, xa, yd, xb, yd, fg, 0.5, 1);
      txt(g, `${D / 100} m`, (xa + xb) / 2, yd + 12, { mono: true, align: 'center', alpha: 0.75 });
      const u = e.reduced ? 1 : clamp((e.t % 4.5) / 3.2);
      const xPi = xa + (xb - xa) * u;
      const xK = xa + (xb - xa) * u * (tPi / tK);
      line(g, xa, yTop - 9, xPi, yTop - 9, accent, 0.9, 1.25);
      dot(g, xPi, yTop - 9, 3, accent, 1);
      line(g, xa, yTop + 9, xK, yTop + 9, accent2, 0.9, 1.25);
      dot(g, xK, yTop + 9, 3, accent2, 1);
      txt(g, `$\\pi$  $p = ${ctx.formatNumber(p, { minimumFractionDigits: 1 })}\\,\\mathrm{GeV}/c$`, narrow ? xa : xa - 8, narrow ? yTop - 22 : yTop - 9, { align: narrow ? 'left' : 'right', alpha: 0.9, color: accent, base: 'middle' });
      txt(g, 'K', narrow ? xa : xa - 8, narrow ? yTop + 24 : yTop + 9, { align: narrow ? 'left' : 'right', alpha: 0.9, color: accent2 });
      // time axis: t − t(π), Gaussians of width σ at 0 and Δt
      const ya = A.y + A.h * (compact ? 0.78 : 0.8);
      const hh = A.h * (compact ? 0.26 : 0.3);
      const tx = (t: number) => (xa + xb) / 2 + ((t - dtPs / 2) / 340) * (xb - xa);
      line(g, xa, ya, xb, ya, fg, 0.6, 1);
      for (const t of [-100, 0, 100, 200]) {
        line(g, tx(t), ya, tx(t), ya + 4, fg, 0.6, 1);
        txt(g, ctx.formatNumber(t), tx(t), ya + 15, { mono: true, align: 'center', alpha: 0.75 });
      }
      txt(g, `$t - t(\\pi)$  (ps)`, xb, ya + 31, { mono: true, align: 'right', alpha: 0.65 });
      const gauss = (t: number, c: number) => Math.exp(-((t - c) ** 2) / (2 * sigma * sigma));
      for (const [c, col] of [[0, accent], [dtPs, accent2]] as [number, string][]) {
        g.fillStyle = rgba(col, 0.2);
        g.strokeStyle = col;
        g.lineWidth = 1.5;
        g.beginPath();
        for (let t = -140; t <= 260; t += 4) {
          const x = tx(t);
          const y = ya - gauss(t, c) * hh;
          t === -140 ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.stroke();
        g.lineTo(tx(260), ya);
        g.lineTo(tx(-140), ya);
        g.closePath();
        g.fill();
      }
      const yb = ya - hh - 12;
      arrow(g, tx(0), yb, tx(dtPs), yb, { color: fg, alpha: 0.8, width: 1, head: 5 });
      arrow(g, tx(dtPs), yb, tx(0), yb, { color: fg, alpha: 0.8, width: 1, head: 5 });
      txt(g, `$\\Delta t = ${ctx.formatNumber(dtPs, { maximumFractionDigits: 0 })}\\,\\mathrm{ps} = ${ctx.formatNumber(dtPs / sigma, { maximumFractionDigits: 1 })}\\,\\sigma$`, tx(dtPs / 2), yb - 12, { mono: true, align: 'center', alpha: 0.95 });
      txt(g, `$\\sigma$ = ${sigma} ps`, tx(dtPs) + hh * 0.0 + 56, ya - hh * 0.6, { mono: true, alpha: 0.75, color: accent2 });
      // light ruler: 10 ps ↔ 3 mm
      const ry = yd + 40;
      const mm = Math.min(5, (xb - xa) / 160);
      line(g, xa, ry, xa + 9 * mm * 1, ry, fg, 0.9, 2);
      const ruler = `${L('lightRuler')}: ${sigma} ps = ${ctx.formatNumber((sigma * (DET.LIGHT_CM_PER_NS.value as number)) / 10, { maximumFractionDigits: 0 })} mm (10 ps = 3 mm)`;
      if (narrow) {
        para(g, ruler, A.x + 12, ry + 16, A.w - 24, { alpha: 0.8, lh: 15 });
        para(g, L('timingNote'), A.x + 12, ry + 50, A.w - 24, { alpha: 0.65, lh: 15 });
      } else {
        txt(g, ruler, xa + 9 * mm + 10, ry, { alpha: 0.8 });
        txt(g, L('timingNote'), xa, ry + 20, { alpha: 0.65 });
      }
    };

    return createStage<P>(ctx, {
      states: STATES,
      targets: TARGETS,
      tau: 0.35,
      loop: ['charge', 'scintillation', 'cherenkov', 'timing'],
      draw(g, s, Pp, env) {
        const A: Rect = { x: 12, y: 10, w: s.w - 24, h: s.h - 20 };
        const fns = [charge, scint, (g2: G, A2: Rect, e2: Env) => B.cherenkov(g2, A2, e2, 'readout'), timing];
        fns.forEach((fn, i) => layers[i](g, s.w, s.h, Pp[STATES[i]], (g2) => fn(g2, A, env.state === STATES[i] ? env : { ...env, ts: 1e3 })));
      },
    });
  },
};
export default mod;
