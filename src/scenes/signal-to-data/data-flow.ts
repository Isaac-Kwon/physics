/**
 * sig.data-flow — storing, sharing, analysing (schematic; orders of magnitude).
 *   tiers:    event size per format on a log axis (1 kB … 10 MB): raw ≈ 1 MB, analysis objects ≈ 300 kB, compact
 *             ≈ 40 kB, smallest ≈ 1.5 kB; right column: the same × 10¹⁰ events in a year.
 *   grid:     WLCG tiers as rings (not geography): Tier-0 at the centre, 13 Tier-1 dots, ~160 Tier-2 dots; moving dots
 *             along Tier-0 → Tier-1 lines are copies of raw data. KISTI and CNAF are labelled among the Tier-1s.
 *   analysis: expected di-photon mass spectrum 100–160 GeV: a falling exponential background plus a Gaussian at
 *             125 GeV (σ = 1.7 GeV), drawn as a smooth histogram of expectations (no random fluctuations, no error bars).
 *             The background-only prediction (dashed) and signal + background (solid).
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D, mulberry32 } from '../shared/canvas2d';
import { plot } from '../shared/plot';
import { bytesLabel, dot, isState, line, makeClock, pow10, ring, txt } from './_common';

const STATES = ['tiers', 'grid', 'analysis'] as const;
type St = (typeof STATES)[number];
const FORMATS: [string, number][] = [
  ['raw', 1e6],
  ['aod', 3e5],
  ['compact', 4e4],
  ['nano', 1.5e3],
];
const EVENTS_PER_YEAR = 1e10;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const clk = makeClock(ctx);
    let state: St = 'tiers';
    let tRun = 0;
    const rnd = mulberry32(170);
    const t1 = Array.from({ length: 13 }, (_, i) => ((i + 0.5) / 13) * Math.PI * 2 + 0.08 * (rnd() - 0.5));
    const t2 = Array.from({ length: 160 }, (_, i) => ({ a: ((i + rnd() * 0.6) / 160) * Math.PI * 2, r: 0.82 + 0.16 * rnd(), parent: Math.floor(((i + 0.3) / 160) * 13) % 13 }));

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      if (!ctx.reducedMotion) tRun += dt;
      const narrow = w < 560;
      const pad = narrow ? 12 : 26;

      if (state === 'tiers') {
        const colW = narrow ? 0 : 150;
        const x0 = pad + (narrow ? 0 : 150);
        const axW = w - x0 - pad - colW - 10;
        const lo = 3;
        const hi = 7;
        const X = (v: number) => x0 + ((Math.log10(v) - lo) / (hi - lo)) * axW;
        const rowH = Math.min(70, (h - 120) / FORMATS.length);
        const y0 = Math.max(60, (h - FORMATS.length * rowH) / 2 - 20);
        txt(g, L('perEvent'), x0, y0 - 32, { color: th.fg, alpha: 0.85 });
        if (!narrow) txt(g, L('perYear'), w - pad, y0 - 32, { color: th.fg, align: 'right', alpha: 0.85 });
        FORMATS.forEach(([key, b], i) => {
          const y = y0 + i * rowH;
          const q = clk.p(0.2 + i * 0.35, 0.7);
          const col = i === 0 ? th.fg : th.accent;
          if (narrow) txt(g, L(key), x0, y - 4, { color: col, alpha: 0.9 });
          else txt(g, L(key), x0 - 12, y + 9, { color: col, align: 'right', alpha: 0.9 });
          g.save();
          g.fillStyle = col;
          g.globalAlpha = i === 0 ? 0.55 : 0.85;
          const yb = narrow ? y + 4 : y;
          g.fillRect(x0, yb, (X(b) - x0) * q, 18);
          g.restore();
          txt(g, bytesLabel(ctx, b), X(b) + 8, yb + 9, { mono: true, color: col, alpha: q });
          const yr = bytesLabel(ctx, b * EVENTS_PER_YEAR);
          if (!narrow) txt(g, yr, w - pad, yb + 9, { mono: true, color: col, align: 'right', alpha: q });
          else txt(g, `${L('yearShort')} ${yr}`, w - pad, y - 4, { mono: true, color: col, align: 'right', alpha: q });
        });
        const ya = y0 + FORMATS.length * rowH + (narrow ? 8 : 0);
        line(g, x0, ya, x0 + axW, ya, th.fg, 1, 0.45);
        for (let e = lo; e <= hi; e++) {
          line(g, X(10 ** e), ya, X(10 ** e), ya + 4, th.fg, 1, 0.5);
          txt(g, bytesLabel(ctx, 10 ** e), X(10 ** e), ya + 16, { mono: true, color: th.fg, align: 'center', alpha: 0.6 });
        }
        txt(g, `${L('yearNote')} ${pow10(10)} ${L('events')}`, w - pad, Math.min(h - 14, ya + 50), { color: th.fg, align: 'right', alpha: 0.6 });
        return;
      }

      if (state === 'grid') {
        const wide = w > h * 1.15;
        const R = Math.min(wide ? h * 0.44 : w * 0.44, h * 0.4);
        const cx = wide ? pad + R + 20 : w / 2;
        const cy = wide ? h / 2 : R + 50;
        const r1 = R * 0.45;
        const app = clk.p(0.1, 1.0);
        ring(g, cx, cy, r1, th.fg, 1, 0.15);
        ring(g, cx, cy, R * 0.9, th.fg, 1, 0.12);
        // tier-2
        t2.forEach((d, i) => {
          if (i / t2.length > app) return;
          const x = cx + Math.cos(d.a) * d.r * R;
          const y = cy + Math.sin(d.a) * d.r * R;
          const pa = t1[d.parent];
          line(g, cx + Math.cos(pa) * r1, cy + Math.sin(pa) * r1, x, y, th.fg, 1, 0.08);
          dot(g, x, y, 1.8, th.fg, dark ? 0.7 : 0.65);
        });
        // tier-1 and transfers
        t1.forEach((a, i) => {
          const x = cx + Math.cos(a) * r1;
          const y = cy + Math.sin(a) * r1;
          line(g, cx, cy, x, y, th.accent, 1, 0.35 * app);
          const u = ((tRun * 0.35 + i * 0.37) % 1 + 1) % 1;
          dot(g, cx + Math.cos(a) * r1 * u, cy + Math.sin(a) * r1 * u, 2, th.accent, 0.9 * app);
          dot(g, x, y, 3.6, th.accent, app);
        });
        dot(g, cx, cy, 6, th.accent, 1);
        txt(g, L('t0'), cx, cy - 16, { color: th.accent, align: 'center', alpha: 1 });
        // named tier-1s
        const la = clk.p(1.0, 0.6);
        const name = (i: number, key: string) => {
          const a = t1[i];
          const x = cx + Math.cos(a) * r1;
          const y = cy + Math.sin(a) * r1;
          const right = Math.cos(a) >= 0;
          txt(g, L(key), x + (right ? 8 : -8), y - 10, { color: th.accent, align: right ? 'left' : 'right', alpha: la });
        };
        name(2, 'kisti');
        name(8, 'cnaf');
        // legend column
        const lx = wide ? cx + R + 40 : pad;
        const ly = wide ? cy - 60 : cy + R + 34;
        if (lx < w - 120) {
          txt(g, L('t0Legend'), lx, ly, { color: th.accent, alpha: 0.95 });
          txt(g, L('t1Legend'), lx, ly + 24, { color: th.accent, alpha: 0.95 });
          txt(g, L('t2Legend'), lx, ly + 48, { color: th.fg, alpha: 0.85 });
          txt(g, L('notMap'), lx, ly + 80, { color: th.fg, alpha: 0.6 });
        }
        return;
      }

      // analysis
      const r = { x: pad + (narrow ? 40 : 56), y: 50, w: w - 2 * pad - (narrow ? 46 : 70), h: h - 50 - 64 };
      const bkg = (m: number) => 1000 * Math.exp(-(m - 100) / 22);
      const sigF = (m: number) => 70 * Math.exp(-((m - 125) ** 2) / (2 * 1.7 ** 2));
      const p = plot(
        g,
        ctx,
        r,
        { min: 100, max: 160, label: L('massAxis'), ticks: [100, 110, 120, 130, 140, 150, 160].map((v) => ({ v, label: String(v) })) },
        { min: 0, max: 1100, label: L('eventsAxis'), ticks: [0, 250, 500, 750, 1000].map((v) => ({ v, label: ctx.formatNumber(v) })) },
      );
      p.axes();
      const binW = 1;
      const nb = 60;
      const prog = clk.p(0.1, 1.4);
      g.save();
      g.strokeStyle = th.fg;
      g.lineWidth = 1.2;
      g.globalAlpha = 0.9;
      g.beginPath();
      for (let i = 0; i < Math.round(nb * prog); i++) {
        const m0 = 100 + i * binW;
        const v = bkg(m0 + 0.5) + sigF(m0 + 0.5);
        const y = p.Y(v);
        if (i === 0) g.moveTo(p.X(m0), y);
        else g.lineTo(p.X(m0), y);
        g.lineTo(p.X(m0 + binW), y);
      }
      g.stroke();
      g.lineTo(p.X(100 + Math.round(nb * prog) * binW), p.Y(0));
      g.lineTo(p.X(100), p.Y(0));
      g.closePath();
      g.fillStyle = th.fg;
      g.globalAlpha = 0.08;
      g.fill();
      g.restore();
      const b = clk.p(1.5, 0.7);
      p.curve(bkg, { color: th.accent2, dash: [6, 4], width: 1.3, alpha: b });
      p.curve((m) => bkg(m) + sigF(m), { color: th.accent, width: 1.5, alpha: b });
      txt(g, L('bkgOnly'), p.X(150), p.Y(bkg(150)) - 16, { color: th.accent2, align: 'center', alpha: b });
      txt(g, L('bump'), p.X(126.5), p.Y(bkg(125) + sigF(125)) - 20, { color: th.accent, alpha: b });
      txt(g, L('histNote'), r.x + r.w, r.y + 4, { color: th.fg, align: 'right', alpha: 0.7 });
      txt(g, L('simNote'), r.x + r.w, r.y + 22, { color: th.fg, align: 'right', alpha: 0.7 * b });
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'tiers');
        clk.reset();
        tRun = 0.6;
        if (o.immediate || ctx.reducedMotion) clk.finish();
        c.invalidate();
      },
      resize: c.resize,
      setActive: c.setActive,
      dispose: c.dispose,
    };
  },
};
export default mod;
