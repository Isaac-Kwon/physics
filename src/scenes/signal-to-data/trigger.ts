/**
 * sig.trigger — the trigger and data-acquisition chain.
 *   pipeline:  a 128-cell pipeline (CMS: 3.2 µs / 25 ns) drawn as a conveyor belt; one cell per crossing, fill alpha ∝ data
 *              in that crossing. The level-1 decision arrives as a cell reaches the end: accepted cells are copied to the
 *              readout buffer (accent), rejected ones vanish. Slowed down; accepts drawn 1 in 131 instead of 1 in 400.
 *   level1:    coarse calorimeter towers (pseudorapidity × azimuth grid), colour = tower energy (log, viridis);
 *              pile-up gives a low floor, one electron and one jet stand out. A 2 × 2 window scans and finds the
 *              electron candidate above a 30 GeV threshold → accept.
 *   building:  12 readout boards (of hundreds) send fragments tagged with the crossing number through a switch; all
 *              fragments of crossing n go to builder node n mod 8. Colour = crossing number.
 *   farm:      600 squares, 1 square = 50 cores (~30 000). Fill = progress of the event on that core; about 1 in 60
 *              finished events is kept (accent) and moves to storage. Slowed down.
 *   funnel:    rates on log axes: events per second (40 MHz → 100 kHz → 1–3 kHz) and bytes per second
 *              (×1 MB per event: 40 TB/s → 100 GB/s → a few GB/s). Bars grow left to right.
 *   streaming: continuous readout: hits from three collisions arrive mixed (top lane, arrival time = collision time +
 *              channel delay); software uses the time stamps (arrival − known delay) to sort them into collisions
 *              (bottom lane, colour = collision).
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D, gaussian, lerp, mulberry32 } from '../shared/canvas2d';
import { SIG, arrow, bytesLabel, cmap, dot, hzLabel, isState, line, makeClock, rect, rgba, txt, wrapTxt } from './_common';

const STATES = ['pipeline', 'level1', 'building', 'farm', 'funnel', 'streaming'] as const;
type St = (typeof STATES)[number];
const DEPTH = SIG.L1_LATENCY_BX;
const hash = (n: number) => {
  let x = (n * 2654435761) >>> 0;
  x ^= x >>> 15;
  x = Math.imul(x, 2246822519) >>> 0;
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
};

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const nf = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const clk = makeClock(ctx);
    let state: St = 'pipeline';
    let tRun = 0; // continuous animation time per state

    // ---- level-1 tower map
    const NE = 28;
    const NP = 36;
    const rnd = mulberry32(31);
    const tow = Array.from({ length: NE * NP }, () => 0.15 + -0.7 * Math.log(1 - rnd() * 0.97));
    const add = (ie: number, ip: number, e: number) => (tow[ie * NP + ((ip + NP) % NP)] += e);
    add(9, 7, 31);
    add(9, 8, 13); // electron: 44 GeV in a 2 × 2 window
    for (let de = -1; de <= 1; de++) for (let dp = -1; dp <= 1; dp++) add(19 + de, 24 + dp, de === 0 && dp === 0 ? 24 : 6 + 5 * rnd());
    let best = { ie: 0, ip: 0, e: 0 };
    for (let ie = 0; ie < NE - 1; ie++)
      for (let ip = 0; ip < NP; ip++) {
        const e = tow[ie * NP + ip] + tow[ie * NP + ((ip + 1) % NP)] + tow[(ie + 1) * NP + ip] + tow[(ie + 1) * NP + ((ip + 1) % NP)];
        if (e > best.e) best = { ie, ip, e };
      }
    // the electron is a narrow e/γ cluster; the jet is wider (its 2 × 2 sum is also large, but it fails the e/γ shape test)
    const ele = { ie: 9, ip: 7 };
    const eleE = tow[9 * NP + 7] + tow[9 * NP + 8] + tow[10 * NP + 7] + tow[10 * NP + 8];

    // ---- streaming hits
    const srnd = mulberry32(404);
    const T0s = [16, 47, 81];
    const hitsS = T0s.flatMap((t0, ci) => Array.from({ length: 18 }, () => ({ ci, t: t0 + 1.4 * gaussian(srnd), delay: 32 * srnd() })));
    const ord = hitsS.map((hh, i) => ({ ...hh, arr: hh.t + hh.delay, i })).sort((a, b) => a.arr - b.arr);

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      if (!ctx.reducedMotion) tRun += dt;
      const T = tRun;
      const narrow = w < 560;
      const pad = narrow ? 12 : 26;
      const W = w - 2 * pad;
      const fgA = dark ? 0.6 : 0.65;

      if (state === 'pipeline') {
        const speed = 16; // cells per second (slowed down from 40 per microsecond)
        const pos = T * speed;
        const cur = Math.floor(pos);
        const frac = pos - cur;
        const rows = W / DEPTH >= 6 ? 1 : W / (DEPTH / 2) >= 5 ? 2 : 4;
        const perRow = DEPTH / rows;
        const cw = W / perRow;
        const ch = Math.min(26, cw * 3.2);
        const blockH = 34 + 60 + rows * (ch + 22) + 90;
        const top = Math.max(30, (h - blockH) / 2);
        const y0 = top + 94;
        const rowGap = ch + 22;
        const cellXY = (u: number) => {
          // u in [0, DEPTH): 0 = entry, DEPTH = end
          const row = Math.min(rows - 1, Math.floor(u / perRow));
          const col = u - row * perRow;
          const x = row % 2 === 0 ? pad + col * cw : pad + W - (col + 1) * cw;
          return { x, y: y0 + row * rowGap };
        };
        // belt
        for (let r = 0; r < rows; r++) rect(g, pad, y0 + r * rowGap, W, ch, th.fg, 1, 0.3);
        for (let i = 0; i < DEPTH; i++) {
          const m = cur - i;
          const { x, y } = cellXY(i + frac);
          if (i + frac > DEPTH - 0.01) continue;
          const occ = 0.25 + 0.6 * hash(m * 3 + 1);
          g.save();
          g.fillStyle = th.fg;
          g.globalAlpha = occ * (dark ? 0.55 : 0.5);
          g.fillRect(x + 0.6, y + 1, Math.max(0.8, cw - 1.2), ch - 2);
          g.restore();
        }
        const acc = (m: number) => m >= 0 && m % 131 === 37;
        // end of belt and decision
        const endP = cellXY(DEPTH - 0.001);
        const ex = rows % 2 === 1 ? pad + W : pad;
        const ey = endP.y;
        const entry = cellXY(0);
        // L1 processor
        const px = pad + W * 0.35;
        const pw = W * 0.3;
        const py = top;
        rect(g, px, py, pw, 34, th.accent, 1.2, 0.9, 0.06);
        txt(g, L('l1box'), px + pw / 2, py + 17, { color: th.accent, align: 'center', alpha: 1 });
        arrow(g, entry.x + 4, y0 - 4, px, py + 26, th.fg, 1, 0.55, 5);
        arrow(g, px + pw, py + 26, ex + (rows % 2 === 1 ? -4 : 4), ey - 4, th.accent, 1, 0.8, 5);
        txt(g, L('in'), entry.x + (rows > 1 ? 0 : 0), rows > 1 ? y0 - 10 : y0 + rows * rowGap - 6, { color: th.fg, alpha: 0.75 });
        txt(g, L('end'), ex, ey + ch + 14, { color: th.fg, align: rows % 2 === 1 ? 'right' : 'left', alpha: 0.75 });
        txt(g, `${DEPTH} ${L('cells')} = ${fmtUs(ctx, (DEPTH * SIG.BX_NS) / 1000)} μs`, pad + W / 2, y0 + rows * rowGap + 4, { mono: true, color: th.fg, align: 'center', alpha: 0.85 });
        // readout buffer: last accepted crossings
        const by = y0 + rows * rowGap + 50;
        txt(g, L('buffer'), pad, by - 14, { color: th.accent, alpha: 0.95 });
        rect(g, pad, by, Math.min(W, 8 * 22 + 6), 22, th.accent, 1, 0.6);
        const lastDone = cur - DEPTH; // crossings with index ≤ lastDone have left the belt
        let k = 0;
        for (let m = lastDone; m >= 0 && k < 8; m--)
          if (acc(m)) {
            g.save();
            g.fillStyle = th.accent;
            g.globalAlpha = 0.85;
            g.fillRect(pad + 4 + k * 22, by + 4, 18, 14);
            g.restore();
            k++;
          }
        // crossing about to leave: highlight accepted at the end
        for (let i = DEPTH - 6; i < DEPTH; i++) {
          const m = cur - i;
          if (!acc(m)) continue;
          const { x, y } = cellXY(i + frac);
          rect(g, x, y, cw, ch, th.accent, 1.5, 1, 0.7);
        }
        wrapTxt(g, L(narrow ? 'pipeNoteS' : 'pipeNote'), pad, Math.min(h - 14, by + 40), W, { color: th.fg, alpha: 0.6 });
        return;
      }

      if (state === 'level1') {
        const side = !narrow && w > 720;
        const mapW = side ? W * 0.62 : W;
        const cs = Math.min((mapW - 40) / NP, (h - (side ? 110 : narrow ? 150 : 200)) / NE);
        const mx = pad + 34;
        const my = 56;
        txt(g, L('towersTitle'), pad, 26, { color: th.fg, alpha: 0.85 });
        for (let ie = 0; ie < NE; ie++)
          for (let ip = 0; ip < NP; ip++) {
            const e = tow[ie * NP + ip];
            const u = Math.min(1, Math.log1p(e) / Math.log1p(35));
            g.fillStyle = cmap(th, u);
            g.globalAlpha = 0.25 + 0.75 * u;
            g.fillRect(mx + ip * cs, my + ie * cs, cs - 0.6, cs - 0.6);
          }
        g.globalAlpha = 1;
        txt(g, L('phi'), mx + (NP * cs) / 2, my + NE * cs + 14, { color: th.fg, align: 'center', alpha: 0.7 });
        g.save();
        g.translate(mx - 14, my + (NE * cs) / 2);
        g.rotate(-Math.PI / 2);
        txt(g, L('eta'), 0, 0, { color: th.fg, align: 'center', alpha: 0.7 });
        g.restore();
        // scanning window
        const scan = clk.p(0.2, 1.6);
        const total = (NE - 1) * NP;
        const target = ele.ie * NP + ele.ip;
        const idx = Math.floor(lerp(0, target, scan));
        const wi = Math.floor(idx / NP);
        const wp = idx % NP;
        rect(g, mx + wp * cs - 1, my + wi * cs - 1, 2 * cs + 1, 2 * cs + 1, th.fg, 1.5, scan < 1 ? 0.9 : 0);
        void total;
        const done = clk.p(1.9, 0.5);
        rect(g, mx + ele.ip * cs - 1.5, my + ele.ie * cs - 1.5, 2 * cs + 2, 2 * cs + 2, th.accent, 2, done);
        rect(g, mx + 23 * cs - 1, my + 18 * cs - 1, 3 * cs + 1, 3 * cs + 1, th.fg, 1, 0.6 * done);
        // decision panel
        const dx = side ? pad + mapW + 10 : pad;
        const dy = side ? my + 10 : my + NE * cs + 34;
        txt(g, `${L('egamma')}: ${nf(eleE)} GeV  >  30 GeV`, dx, dy, { mono: false, color: th.accent, alpha: done });
        if (!narrow) txt(g, `${L('jet')}: ${L('jetNote')}`, dx, dy + 22, { color: th.fg, alpha: 0.8 * done });
        txt(g, `${L('decision')}: ${L('accept')}`, dx, dy + (narrow ? 20 : 48), { color: th.accent, alpha: done });
        txt(g, `${hzLabel(ctx, SIG.BX_HZ)} → ${hzLabel(ctx, SIG.L1_HZ)}  ·  1 : 400`, dx, dy + (narrow ? 40 : 74), { mono: true, color: th.fg, alpha: 0.85 * done });
        if (!narrow) txt(g, L('floor'), dx, dy + 100, { color: th.fg, alpha: 0.6 * done });
        void best;
        return;
      }

      if (state === 'building') {
        const NB = 12;
        const NN = 8;
        const top = 54;
        const bot = h - 40;
        const yB = (i: number) => lerp(top, bot, (i + 0.5) / NB);
        const yN = (i: number) => lerp(top, bot, (i + 0.5) / NN);
        const xb = pad + (narrow ? 34 : 70);
        const xs = w / 2;
        const xn = w - pad - (narrow ? 60 : 110);
        txt(g, L('boards'), xb, top - 22, { color: th.fg, align: 'center', alpha: 0.85 });
        txt(g, L('switch'), xs, top - 22, { color: th.fg, align: 'center', alpha: 0.85 });
        txt(g, L('nodes'), xn + (narrow ? 22 : 40), top - 22, { color: th.fg, align: 'center', alpha: 0.85 });
        for (let i = 0; i < NB; i++) rect(g, xb - 14, yB(i) - 6, 28, 12, th.fg, 1, 0.55);
        rect(g, xs - 16, top, 32, bot - top, th.fg, 1, 0.45, 0.04);
        const nodeW = narrow ? 44 : 80;
        for (let i = 0; i < NN; i++) rect(g, xn, yN(i) - 9, nodeW, 18, th.fg, 1, 0.55);
        const period = 0.8;
        const travel = 2.2;
        const eNow = Math.floor(T / period);
        for (let e = Math.max(0, eNow - 12); e <= eNow; e++) {
          const node = e % NN;
          const col = cmap(th, (e % 6) / 5);
          let arrived = 0;
          for (let b = 0; b < NB; b++) {
            const t0 = e * period + 0.5 * hash(e * 17 + b);
            const u = (T - t0) / travel;
            if (u < 0) continue;
            if (u >= 1) {
              arrived++;
              continue;
            }
            const x = u < 0.5 ? lerp(xb + 14, xs, u * 2) : lerp(xs, xn, (u - 0.5) * 2);
            const y = u < 0.5 ? lerp(yB(b), lerp(top + 10, bot - 10, (b + 0.5) / NB), u * 2) : lerp(lerp(top + 10, bot - 10, (b + 0.5) / NB), yN(node), (u - 0.5) * 2);
            g.save();
            g.fillStyle = col;
            g.globalAlpha = 0.95;
            g.fillRect(x - 3, y - 3, 6, 6);
            g.restore();
          }
          const age = T - (e * period + 0.5 + travel);
          if (arrived > 0 && age < NN * period - 0.3) {
            const fillW = (nodeW - 6) * (arrived / NB);
            g.save();
            g.fillStyle = col;
            g.globalAlpha = 0.75;
            g.fillRect(xn + 3, yN(node) - 6, fillW, 12);
            g.restore();
            if (arrived === NB) {
              rect(g, xn, yN(node) - 9, nodeW, 18, th.accent, 1.5, 1);
              txt(g, `#${e}`, xn + nodeW + 6, yN(node), { mono: true, color: th.accent, alpha: 0.9 });
            }
          }
        }
        wrapTxt(g, L('fragNote'), pad, h - (narrow ? 22 : 14), W, { color: th.fg, alpha: 0.6, lineH: 14 });
        return;
      }

      if (state === 'farm') {
        const cols = narrow ? 30 : 40;
        const rowsN = narrow ? 20 : 15;
        const sideStore = !narrow;
        const gw = sideStore ? W * 0.74 : W;
        const cs = Math.min(gw / cols, (h - (sideStore ? 120 : 150)) / rowsN);
        const gx = pad;
        const gy = Math.max(60, (h - rowsN * cs) / 2 - (sideStore ? 0 : 40));
        txt(g, L('farmTitle'), pad, gy - 26, { color: th.fg, alpha: 0.85 });
        const periodBase = 3.0; // displayed seconds per event (real: ~0.3 s)
        let keptNow = 0;
        const stx = sideStore ? gx + cols * cs + 40 : pad;
        const sty = sideStore ? gy + 10 : gy + rowsN * cs + 16;
        for (let i = 0; i < cols * rowsN; i++) {
          const x = gx + (i % cols) * cs;
          const y = gy + Math.floor(i / cols) * cs;
          const per = periodBase * (0.6 + 0.8 * hash(i * 5 + 3));
          const ph = hash(i * 11 + 7) * per;
          const tt = T + ph;
          const n = Math.floor(tt / per);
          const u = (tt % per) / per;
          rect(g, x + 0.5, y + 0.5, cs - 1.5, cs - 1.5, th.fg, 0.8, 0.22);
          g.save();
          g.fillStyle = th.fg;
          g.globalAlpha = (dark ? 0.5 : 0.45) * u;
          g.fillRect(x + 1, y + 1, cs - 2.5, cs - 2.5);
          g.restore();
          // previous event just finished and was kept → flash and fly to storage
          if (hash(i * 131 + n * 7) < 1 / 60) {
            const fly = u * per;
            if (fly < 0.9) {
              const k = fly / 0.9;
              dot(g, lerp(x + cs / 2, stx + 10, k), lerp(y + cs / 2, sty + 10, k), 2.4, th.accent, 1 - k * 0.3);
              rect(g, x + 0.5, y + 0.5, cs - 1.5, cs - 1.5, th.accent, 1.2, 1 - k);
              keptNow++;
            }
          }
        }
        rect(g, stx, sty, 20, 20, th.accent, 1.2, 0.9, 0.15);
        txt(g, L('storage'), stx + 28, sty + 10, { color: th.accent, alpha: 1 });
        txt(g, `${L('inRate')} ${hzLabel(ctx, SIG.L1_HZ)}`, stx + (sideStore ? 0 : 160), sty + (sideStore ? 50 : 10), { mono: false, color: th.fg, alpha: 0.85 });
        txt(g, `${L('outRate')} ${L('outRateV')}`, stx + (sideStore ? 0 : 160), sty + (sideStore ? 72 : 30), { mono: false, color: th.accent, alpha: 0.95 });
        wrapTxt(g, L('farmScale'), pad, Math.min(h - 30, gy + rowsN * cs + (sideStore ? 30 : 70)), W, { color: th.fg, alpha: 0.6, lineH: 14 });
        void keptNow;
        return;
      }

      if (state === 'funnel') {
        const lo1 = 2;
        const hi1 = 8;
        const lo2 = 8;
        const hi2 = 14;
        const axW = W - (narrow ? 70 : 110);
        const X = (v: number, lo: number, hi: number) => pad + ((Math.log10(v) - lo) / (hi - lo)) * axW;
        const rs = narrow ? 30 : 40;
        const panel = (y0: number, title: string, lo: number, hi: number, vals: [number, number, string, string][]) => {
          txt(g, title, pad, y0, { color: th.fg, alpha: 0.9 });
          const bh = 14;
          vals.forEach(([v, vHi, key, col], i) => {
            const y = y0 + 30 + i * rs;
            const q = clk.p(0.3 + i * 0.45, 0.7);
            txt(g, L(key), pad, y - 9, { color: col, alpha: 0.9 });
            g.save();
            g.fillStyle = col;
            g.globalAlpha = col === th.fg ? 0.5 : 0.85;
            g.fillRect(pad, y, (X(v, lo, hi) - pad) * q, bh);
            if (vHi > v) {
              g.globalAlpha = 0.35;
              g.fillRect(X(v, lo, hi), y, (X(vHi, lo, hi) - X(v, lo, hi)) * q, bh);
            }
            g.restore();
            const lab = key.startsWith('b') ? (vHi > v ? `${bytesLabel(ctx, v, true)} – ${bytesLabel(ctx, vHi, true)}` : bytesLabel(ctx, v, true)) : vHi > v ? `${hzLabel(ctx, v)} – ${hzLabel(ctx, vHi)}` : hzLabel(ctx, v);
            txt(g, lab, X(Math.max(v, vHi), lo, hi) + 8, y + bh / 2, { mono: true, color: col, alpha: q });
          });
          const ya = y0 + 30 + vals.length * rs - 14;
          line(g, pad, ya, pad + axW, ya, th.fg, 1, 0.45);
          for (let e = lo; e <= hi; e += 2) {
            line(g, X(10 ** e, lo, hi), ya, X(10 ** e, lo, hi), ya + 4, th.fg, 1, 0.5);
            txt(g, pow(e), X(10 ** e, lo, hi), ya + 14, { mono: true, color: th.fg, align: 'center', alpha: 0.6 });
          }
          return ya;
        };
        const ya = panel(Math.max(26, h * 0.5 - (narrow ? 160 : 190)), L('eventsPerS'), lo1, hi1, [
          [SIG.BX_HZ, 0, 'eCross', th.fg],
          [SIG.L1_HZ, 0, 'eL1', th.fg],
          [SIG.HLT_HZ, 3e3, 'eStored', th.accent],
        ]);
        const y2 = ya + (narrow ? 38 : 60);
        panel(y2, L('bytesPerS'), lo2, hi2, [
          [SIG.BX_HZ * SIG.EVENT_BYTES, 0, 'bCross', th.fg],
          [SIG.L1_HZ * SIG.EVENT_BYTES, 0, 'bL1', th.fg],
          [SIG.HLT_HZ * SIG.EVENT_BYTES, 3e9, 'bStored', th.accent],
        ]);
        if (!narrow) txt(g, L('logNote'), w - pad, Math.min(h - 12, y2 + 175), { color: th.fg, align: 'right', alpha: 0.55 });
        return;
      }

      // streaming
      const ya = Math.max(96, h * 0.5 - 140);
      const yb = Math.min(h - 110, ya + 170);
      const Tm = 120;
      const X = (t: number) => pad + (t / Tm) * W;
      txt(g, L('arrival'), pad, ya - 44, { color: th.fg, alpha: 0.85 });
      txt(g, L('timestamp'), pad, yb - 44, { color: th.accent, alpha: 0.9 });
      line(g, pad, ya, pad + W, ya, th.fg, 1, 0.35);
      line(g, pad, yb, pad + W, yb, th.fg, 1, 0.35);
      for (let t = 0; t <= Tm; t += 20) {
        line(g, X(t), yb, X(t), yb + 4, th.fg, 1, 0.5);
        txt(g, String(t), X(t), yb + 16, { mono: true, color: th.fg, align: 'center', alpha: 0.6 });
      }
      txt(g, 'ns', pad + W, yb + 32, { mono: true, color: th.fg, align: 'right', alpha: 0.7 });
      const mv = clk.p(0.9, 1.4);
      ord.forEach((hh, k) => {
        const xa = X(Math.min(Tm, hh.arr));
        const xb = X(hh.t);
        const y1 = ya + ((k % 5) - 2) * 8;
        const y2 = yb - 14 + ((hh.i % 4) - 1.5) * 6;
        const x = lerp(xa, xb, mv);
        const y = lerp(y1, y2, mv);
        dot(g, xa, y1, 2.2, th.fg, 0.25);
        dot(g, x, y, 2.4, mv > 0.6 ? cmap(th, 0.1 + 0.4 * hh.ci) : th.fg, 0.95);
      });
      T0s.forEach((t0, i) => {
        const a = clk.p(2.2, 0.5);
        line(g, X(t0 - 6), yb + 40, X(t0 + 6), yb + 40, cmap(th, 0.1 + 0.4 * i), 2, a);
        txt(g, `${L('coll')} ${i + 1}`, X(t0), yb + 54, { color: cmap(th, 0.1 + 0.4 * i), align: 'center', alpha: a });
      });
      arrow(g, pad + W / 2, ya + 26, pad + W / 2, yb - 34, th.fg, 1, 0.5 * clk.p(0.6, 0.4), 6);
      txt(g, L('sort'), pad + W / 2 + 10, (ya + yb) / 2 - 4, { color: th.fg, alpha: 0.75 * clk.p(0.6, 0.4) });
      wrapTxt(g, L('streamNote'), pad, Math.min(h - 30, yb + 80), W, { color: th.fg, alpha: 0.65 * clk.p(2.4, 0.5), lineH: 14 });
      void rgba;
    });

    function pow(e: number) {
      const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
      return `10${String(e)
        .split('')
        .map((d) => SUP[Number(d)])
        .join('')}`;
    }
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'pipeline');
        clk.reset();
        tRun = state === 'pipeline' ? 18.3 : state === 'building' ? 5.1 : state === 'farm' ? 4 : 0;
        if (o.immediate || ctx.reducedMotion) clk.finish();
        c.invalidate();
      },
      resize: c.resize,
      setActive: c.setActive,
      dispose: c.dispose,
    };
  },
};

function fmtUs(ctx: { formatNumber(n: number, o?: Intl.NumberFormatOptions): string }, v: number) {
  return ctx.formatNumber(v, { maximumFractionDigits: 1 });
}
export default mod;
