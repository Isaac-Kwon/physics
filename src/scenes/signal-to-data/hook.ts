/**
 * sig.hook — what a detector sees, and how much of it there is (topic hero).
 *   hits:   one hard collision in the transverse plane: only tracker hits (dots, accent) and calorimeter tower energies
 *           (radial bars, length and colour ∝ log energy). No track lines: the detector records hits, not particles.
 *   pileup: hits of ~40 further soft collisions of the same crossing are added; every hit turns the same colour,
 *           because the detector cannot tell which collision a hit came from.
 *   stream: the display moves aside; a time line of crossings 25 ns apart scrolls past. Each dot in a column is one
 *           proton–proton collision (Poisson, mean 40).
 *   keep:   10 000 crossings (= 250 µs) as a 100 × 100 grid; at 40 MHz → ~1–3 kHz stored, about one of them is kept.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { approach, createCanvas2D, mulberry32 } from '../shared/canvas2d';
import { GEO, LAYERS_M, pointAt, softCollision, towers, type Track } from './_event';
import { SIG, cmap, dot, isState, line, makeClock, ring, txt, wrapTxt } from './_common';

const STATES = ['hits', 'pileup', 'stream', 'keep'] as const;
type St = (typeof STATES)[number];
const N_PU = 40;

function hardCollision(): Track[] {
  const rnd = mulberry32(2025);
  const out: Track[] = [];
  const jet = (phi: number, n: number) => {
    for (let i = 0; i < n; i++) out.push({ pt: 1.5 + 18 * rnd() ** 2, phi0: phi + 0.18 * (rnd() - 0.5), q: rnd() < 0.5 ? 1 : -1, kind: 'hadron', vtx: 0, cot: 0, z0: 0 });
  };
  jet(0.55, 9);
  jet(0.55 + Math.PI + 0.1, 8);
  out.push({ pt: 42, phi0: 2.3, q: -1, kind: 'electron', vtx: 0, cot: 0, z0: 0 });
  out.push({ pt: 31, phi0: 4.25, q: 1, kind: 'muon', vtx: 0, cot: 0, z0: 0 });
  out.push(...softCollision(77, 0, 22));
  return out;
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const nf = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const clk = makeClock(ctx);
    let state: St = 'hits';

    const hard = hardCollision();
    const pu: Track[] = [];
    const nPU = Math.round(N_PU * Math.max(0.5, ctx.quality));
    for (let k = 1; k <= nPU; k++) pu.push(...softCollision(1000 + k, k, 12 + ((k * 7) % 13)));
    const hitsOf = (ts: Track[]) => {
      const out: [number, number][] = [];
      for (const t of ts) for (const r of LAYERS_M) {
        const p = pointAt(t, r);
        if (p) out.push(p);
      }
      return out;
    };
    const hardHits = hitsOf(hard);
    const puHits = hitsOf(pu);
    const twHard = towers(hard);
    const twAll = towers([...hard, ...pu]);
    // crossings for the time line: Poisson(40) collisions each
    const rnd = mulberry32(99);
    const pois = (mu: number) => {
      let k = 0;
      let p = Math.exp(-mu);
      let s = p;
      const u = rnd();
      while (u > s && k < 200) {
        k++;
        p *= mu / k;
        s += p;
      }
      return k;
    };
    const crossings = Array.from({ length: 400 }, () => pois(N_PU));
    const KEPT = 6203; // seeded pick among 10 000 (schematic: the criterion itself is not modelled)

    const lv = { pu: 0, mono: 0, side: 0, show: 1, grid: 0 };
    const tgt = { ...lv };
    const setTargets = () => {
      tgt.pu = state === 'hits' ? 0 : 1;
      tgt.mono = state === 'hits' ? 0 : 1;
      tgt.side = state === 'stream' ? 1 : 0;
      tgt.show = state === 'keep' ? 0 : 1;
      tgt.grid = state === 'keep' ? 1 : 0;
    };
    let scroll = 0;

    const drawDisplay = (g: CanvasRenderingContext2D, cx: number, cy: number, R: number) => {
      const a = lv.show;
      if (a < 0.01) return;
      // structure
      for (const r of LAYERS_M) ring(g, cx, cy, (r / 1.1) * GEO.tracker * R, th.fg, 1, (dark ? 0.12 : 0.16) * a);
      ring(g, cx, cy, GEO.ecal[0] * R, th.fg, 1, 0.22 * a);
      ring(g, cx, cy, GEO.hcal[0] * R, th.fg, 1, 0.22 * a);
      ring(g, cx, cy, GEO.hcal[1] * R, th.fg, 1, 0.22 * a);
      ring(g, cx, cy, GEO.muon[0] * R, th.fg, 1, 0.16 * a, [3, 4]);
      // towers: radial bars, length and colour ∝ log energy
      const n = twHard.ecal.length;
      const bar = (e: number, r0: number, r1: number, i: number) => {
        if (e < 0.15) return;
        const u = Math.min(1, Math.log1p(e) / Math.log1p(40));
        const ph = ((i + 0.5) / n) * Math.PI * 2;
        const c = Math.cos(ph);
        const s = Math.sin(ph);
        line(g, cx + c * r0 * R, cy + s * r0 * R, cx + c * (r0 + (r1 - r0) * u) * R, cy + s * (r0 + (r1 - r0) * u) * R, cmap(th, u), Math.max(1.5, (Math.PI * 2 * r0 * R) / n - 1.5), 0.9 * a);
      };
      for (let i = 0; i < n; i++) {
        const e1 = twHard.ecal[i] + (twAll.ecal[i] - twHard.ecal[i]) * lv.pu;
        const e2 = twHard.hcal[i] + (twAll.hcal[i] - twHard.hcal[i]) * lv.pu;
        bar(e1, GEO.ecal[0] + 0.005, GEO.ecal[1], i);
        bar(e2, GEO.hcal[0] + 0.005, GEO.hcal[1], i);
      }
      // muon chamber hits for the muon
      const mu = hard.find((t) => t.kind === 'muon')!;
      const pm = pointAt(mu, 1.05);
      if (pm) {
        const ph = Math.atan2(pm[1], pm[0]);
        for (const f of [0.91, 0.94, 0.97]) dot(g, cx + Math.cos(ph) * f * R, cy + Math.sin(ph) * f * R, 2, lv.mono > 0.5 ? th.fg : th.accent, 0.9 * a);
      }
      // hits
      const rr = R < 200 ? 1.1 : 1.5;
      const puA = dark ? 0.42 : 0.4;
      if (lv.pu > 0.01) for (const [x, y] of puHits) dot(g, cx + x * R, cy + y * R, rr * 0.8, th.fg, puA * lv.pu * a);
      const hc = lv.mono > 0.5 ? th.fg : th.accent;
      const ha = lv.mono > 0.5 ? puA : 0.95;
      for (const [x, y] of hardHits) dot(g, cx + x * R, cy + y * R, lv.mono > 0.5 ? rr * 0.8 : rr + 0.3, hc, ha * a);
    };

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      for (const k of Object.keys(tgt) as (keyof typeof tgt)[]) lv[k] = approach(lv[k], tgt[k], dt, 0.45);
      const wide = w > h * 1.1;
      const pad = w < 560 ? 14 : 24;
      // display position: centre → left (wide) or top (tall) in the stream state
      const R0 = Math.min(w, h) * 0.45;
      const R1 = wide ? Math.min(w * 0.22, h * 0.42) : Math.min(w * 0.4, h * 0.25);
      const cx0 = w / 2;
      const cy0 = h / 2;
      const cx1 = wide ? pad + R1 + 4 : w / 2;
      const cy1 = wide ? h / 2 : pad + R1 + 10;
      const R = R0 + (R1 - R0) * lv.side;
      const cx = cx0 + (cx1 - cx0) * lv.side;
      const cy = cy0 + (cy1 - cy0) * lv.side;
      drawDisplay(g, cx, cy, R);

      // labels for the first two states
      if (lv.side < 0.5 && lv.show > 0.5) {
        const nHits = hardHits.length + Math.round(puHits.length * lv.pu);
        txt(g, `${nf(nHits)} ${L('hits')}`, pad, h - pad - 18, { mono: true, color: th.fg, alpha: 0.75 });
        txt(g, lv.pu > 0.5 ? `${nf(1 + nPU)} ${L('collisions')}` : `1 ${L('collision')}`, pad, h - pad, { color: th.fg, alpha: 0.75 });
        txt(g, L('towers'), w - pad, h - pad, { color: th.fg, alpha: 0.6, align: 'right' });
      }

      // time line of crossings
      if (lv.side > 0.02) {
        const a = lv.side;
        if (!ctx.reducedMotion && state === 'stream') scroll += dt / 0.4;
        const x0 = wide ? cx1 + R1 + 36 : pad;
        const x1 = w - pad;
        const yB = wide ? Math.min(h / 2 + 90, h - (w < 640 ? 110 : 90)) : Math.min(h - 100, cy1 + R1 + 190);
        const sp = Math.max(16, Math.min(34, (x1 - x0) / 9));
        const dotR = 1.6;
        const step = Math.min(3.4, (yB - (wide ? 70 : cy1 + R1 + 40)) / 70);
        wrapTxt(g, L('timeline'), x0, wide ? 40 : cy1 + R1 + 26, x1 - x0, { color: th.fg, alpha: 0.85 * a });
        line(g, x0, yB + 6, x1, yB + 6, th.fg, 1, 0.45 * a);
        const off = scroll % 1;
        const base = Math.floor(scroll);
        const nCols = Math.floor((x1 - x0) / sp) + 1;
        for (let j = 0; j < nCols; j++) {
          const x = x1 - (j + 1 - off) * sp;
          if (x < x0 - 1) continue;
          const nC = crossings[(base + j) % crossings.length];
          const edge = Math.min(1, (x - x0) / sp);
          for (let k = 0; k < nC; k++) dot(g, x, yB - k * step, dotR, j === 0 ? th.accent : th.fg, (j === 0 ? 0.95 : dark ? 0.6 : 0.65) * a * edge);
          line(g, x, yB + 6, x, yB + 10, th.fg, 1, 0.5 * a * edge);
        }
        // 25 ns bracket between the two newest columns
        const xa = x1 - (1 - off) * sp;
        const xb = x1 - (2 - off) * sp;
        if (xb > x0) {
          line(g, xb, yB + 22, xa, yB + 22, th.accent, 1, a);
          txt(g, `${SIG.BX_NS} ns`, (xa + xb) / 2, yB + 36, { mono: true, color: th.accent, align: 'center', alpha: a });
        }
        let yy = wrapTxt(g, `${nf(SIG.BX_HZ)} ${L('perSecond')}`, x0, yB + 56, x1 - x0, { color: th.fg, alpha: 0.9 * a });
        yy = wrapTxt(g, L('dotIsCollision'), x0, yy + 2, x1 - x0, { color: th.fg, alpha: 0.65 * a });
        wrapTxt(g, L('slowed'), x0, yy + 2, x1 - x0, { color: th.fg, alpha: 0.55 * a });
      }

      // 10 000 crossings, one kept
      if (lv.grid > 0.02) {
        const a = lv.grid;
        const n = 100;
        const S = Math.min(w - 2 * pad, h - (w < 640 ? 120 : 110));
        const sp = S / n;
        const gx = (w - S) / 2 + sp / 2;
        const gy = 46 + sp / 2;
        const fill = clk.p(0.2, 1.4);
        const dim = clk.p(1.9, 0.8);
        const shown = Math.floor(fill * n * n);
        const r = Math.max(0.6, sp * 0.3);
        g.save();
        g.fillStyle = th.fg;
        g.globalAlpha = (dark ? 0.55 : 0.5) * (1 - 0.6 * dim) * a;
        for (let i = 0; i < shown; i++) {
          if (i === KEPT) continue;
          g.fillRect(gx + (i % n) * sp - r, gy + Math.floor(i / n) * sp - r, 2 * r, 2 * r);
        }
        g.restore();
        txt(g, L('gridTitle'), pad, 22, { color: th.fg, alpha: 0.85 * a });
        if (shown > KEPT) {
          const kx = gx + (KEPT % n) * sp;
          const ky = gy + Math.floor(KEPT / n) * sp;
          dot(g, kx, ky, Math.max(2.2, sp * 0.6), th.accent, a);
          ring(g, kx, ky, 9, th.accent, 1.2, dim * a);
          txt(g, L('kept'), kx + 14, ky - 12, { color: th.accent, alpha: dim * a });
        }
        txt(g, L('gridScale'), pad, gy + S + 12, { color: th.fg, alpha: 0.7 * a });
        txt(g, `${L('ratio')} 1 : 13 000 – 40 000`, w < 640 ? pad : w - pad, gy + S + (w < 640 ? 30 : 12), { color: th.fg, align: w < 640 ? 'left' : 'right', alpha: 0.8 * dim * a });
      }
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'hits');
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
