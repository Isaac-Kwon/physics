/**
 * sig.digitize — from an analogue pulse to numbers.
 * One channel (states sample, amplitude, time): a CR–RC² pulse, τ = 25 ns (peak 50 ns after the start), on a pedestal
 * of 200 ADC counts, sampled every 25 ns by a 12-bit ADC (0–4095). Each sample is a stem + dot with its integer value.
 *   sample:    pulse (thin) and samples appearing one per clock tick.
 *   amplitude: the 5 samples around the peak (accent) with the known pulse shape fitted through them (dashed);
 *              amplitude A above pedestal; E = A × 40 MeV per count (calibration constant, illustrative).
 *   time:      a large and a small pulse starting at the same instant; their threshold crossings differ (time walk),
 *              their peaks coincide (CR–RC peak time does not depend on amplitude).
 * Many channels (states pedestal, zero-suppression, calibration): one crossing on 48 strips.
 *   pedestal:         raw ADC values (bars) and each channel's pedestal (tick), all different.
 *   zero-suppression: pedestal-subtracted values; a threshold at 5 × noise; channels below fade out; the kept list
 *                     (address: value) and the size ratio.
 *   calibration:      the same test charge in every channel gives unequal heights (gain spread ±15 %); after
 *                     per-channel constants they agree. Inset: Z → ee mass peak before/after the energy-scale
 *                     calibration (shape only: Breit–Wigner ⊗ Gaussian, schematic).
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D, gaussian, mulberry32 } from '../shared/canvas2d';
import { plot } from '../shared/plot';
import { dot, fmt, isState, line, makeClock, txt, wrapTxt } from './_common';

const STATES = ['sample', 'amplitude', 'time', 'pedestal', 'zero-suppression', 'calibration'] as const;
type St = (typeof STATES)[number];

const TAU = 25;
const T_START = 37;
const PED = 200;
const AMP = 2500;
const MEV_PER_COUNT = 40;
const shape = (t: number) => (t <= 0 ? 0 : (t / TAU) ** 2 * Math.exp(2 - t / TAU) / 4); // peak 1 at t = 2τ
const SAMPLES = Array.from({ length: 11 }, (_, k) => 12.5 + 25 * k);

// strips
const NCH = 48;
const rnd = mulberry32(48);
const ped = Array.from({ length: NCH }, () => Math.round(185 + 50 * rnd()));
const gain = Array.from({ length: NCH }, () => 1 + 0.15 * (2 * rnd() - 1));
const noiseCh = Array.from({ length: NCH }, () => Math.round(6 * gaussian(rnd)));
const sig = new Array(NCH).fill(0);
[[13, 0.18], [14, 0.62], [15, 1], [16, 0.35], [33, 0.55], [34, 0.8], [35, 0.12]].forEach(([i, f]) => (sig[i] = 560 * f));
const NOISE_SIG = 6;
const ZS_THR = 5 * NOISE_SIG;
const raw = ped.map((p, i) => p + Math.round(gain[i] * sig[i]) + noiseCh[i]);
const sub = raw.map((v, i) => v - ped[i]);
const kept = sub.map((v, i) => [i, v] as const).filter(([, v]) => v > ZS_THR);

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const nf = (v: number) => ctx.formatNumber(Math.round(v), { useGrouping: false });
    const clk = makeClock(ctx);
    let state: St = 'sample';
    const nRnd = mulberry32(7);
    const sNoise = SAMPLES.map(() => Math.round(5 * gaussian(nRnd)));

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      const narrow = w < 560;
      const pad = narrow ? 12 : 26;
      const single = state === 'sample' || state === 'amplitude' || state === 'time';

      if (single) {
        const r = { x: pad + (narrow ? 40 : 52), y: 64, w: w - 2 * pad - (narrow ? 46 : 64), h: h - 64 - 64 };
        const p = plot(
          g,
          ctx,
          r,
          { min: 0, max: 275, label: L('time'), ticks: [0, 50, 100, 150, 200, 250].map((v) => ({ v, label: String(v) })) },
          { min: 0, max: 4095, label: L('adcAxis'), ticks: [0, 1024, 2048, 3072, 4095].map((v) => ({ v, label: String(v) })) },
        );
        p.axes();
        p.hline(PED, { color: th.fg, alpha: 0.35, dash: [3, 3] });
        txt(g, L('pedestalLine'), r.x + r.w, p.Y(PED) - 9, { color: th.fg, align: 'right', alpha: 0.6 });
        // clock ticks on top
        for (const ts of SAMPLES) line(g, p.X(ts), r.y - 30, p.X(ts), r.y - 24, th.fg, 1, 0.5);
        txt(g, L('clock'), r.x + r.w, r.y - 44, { align: 'right', color: th.fg, alpha: 0.7 });
        if (state === 'time') {
          const big = (t: number) => PED + AMP * shape(t - T_START);
          const small = (t: number) => PED + 600 * shape(t - T_START);
          const thr = PED + 300;
          p.curve(big, { color: th.accent, width: 1.5 }, 400);
          p.curve(small, { color: th.accent2, width: 1.5 }, 400);
          p.hline(thr, { color: th.fg, alpha: 0.8, dash: [6, 4] });
          txt(g, L('tdcThreshold'), r.x + r.w, p.Y(thr) - 9, { color: th.fg, align: 'right', alpha: 0.8 });
          // crossing times (solve numerically)
          const cross = (f: (t: number) => number) => {
            for (let t = T_START; t < 200; t += 0.05) if (f(t) > thr) return t;
            return T_START;
          };
          const tb = cross(big);
          const tsm = cross(small);
          const a = clk.p(0.4, 0.6);
          dot(g, p.X(tb), p.Y(thr), 3, th.accent, a);
          dot(g, p.X(tsm), p.Y(thr), 3, th.accent2, a);
          const yw = p.Y(thr) - 34;
          line(g, p.X(tb), p.Y(thr), p.X(tb), yw, th.accent, 1, 0.7 * a, [2, 2]);
          line(g, p.X(tsm), p.Y(thr), p.X(tsm), yw, th.accent2, 1, 0.7 * a, [2, 2]);
          line(g, p.X(tb), yw, p.X(tsm), yw, th.fg, 1, a);
          txt(g, `${L('walk')} ≈ ${fmt(ctx, tsm - tb)} ns`, p.X(tsm) + 8, yw, { color: th.fg, alpha: a });
          const tp = T_START + 2 * TAU;
          const b = clk.p(1.0, 0.6);
          p.vline(tp, { color: th.fg, alpha: 0.45 * b, dash: [2, 3] });
          txt(g, L('samePeak'), p.X(tp) + 8, p.Y(PED + AMP + 450), { color: th.fg, alpha: 0.85 * b });
          txt(g, L('tdcBins'), r.x + r.w, r.y + 8, { color: th.fg, align: 'right', alpha: 0.7 * b });
          return;
        }
        const f = (t: number) => PED + AMP * shape(t - T_START);
        p.curve(f, { color: th.fg, width: 1, alpha: state === 'amplitude' ? 0.25 : 0.55 }, 400);
        const nShow = state === 'sample' ? Math.floor(clk.p(0.1, 2.2) * SAMPLES.length + 0.001) : SAMPLES.length;
        const pk = SAMPLES.map((t) => shape(t - T_START));
        const iMax = pk.indexOf(Math.max(...pk));
        for (let k = 0; k < nShow; k++) {
          const t = SAMPLES[k];
          const v = Math.round(f(t)) + sNoise[k];
          const used = state === 'amplitude' && Math.abs(k - iMax) <= 2 && pk[k] > 0.05;
          const col = state === 'sample' || used ? th.accent : th.fg;
          const al = state === 'amplitude' && !used ? 0.4 : 1;
          line(g, p.X(t), p.Y(0), p.X(t), p.Y(v), col, 1, 0.5 * al);
          dot(g, p.X(t), p.Y(v), 3, col, al);
          if (!narrow || k % 2 === 0) txt(g, nf(v), p.X(t), p.Y(v) - 12, { mono: true, color: col, align: 'center', alpha: 0.9 * al });
        }
        if (state === 'sample') {
          txt(g, L('bits'), r.x + r.w, r.y + 8, { color: th.fg, align: 'right', alpha: 0.7 * clk.p(1.6, 0.5) });
          return;
        }
        // amplitude: fitted template + arrow
        const a = clk.p(0.3, 0.8);
        p.curve(f, { color: th.accent, width: 1.2, dash: [5, 4], alpha: a }, 400);
        const tp = T_START + 2 * TAU;
        const xa = p.X(tp) - 26;
        line(g, xa, p.Y(PED), xa, p.Y(PED + AMP), th.accent, 1.2, a);
        line(g, xa - 6, p.Y(PED + AMP), xa + 6, p.Y(PED + AMP), th.accent, 1.2, a);
        line(g, xa - 6, p.Y(PED), xa + 6, p.Y(PED), th.accent, 1.2, a);
        txt(g, 'A', xa - 10, p.Y(PED + AMP / 2), { mono: true, color: th.accent, align: 'right', alpha: a });
        const b = clk.p(0.9, 0.6);
        const ax = r.x + r.w;
        const ay = p.Y(3800);
        txt(g, `A = ${nf(AMP)} ${L('counts')}`, ax, ay, { mono: true, color: th.accent, align: 'right', alpha: b });
        txt(g, `E = A × ${MEV_PER_COUNT} MeV = ${fmt(ctx, (AMP * MEV_PER_COUNT) / 1000, 3)} GeV`, ax, ay + 18, { mono: true, color: th.fg, align: 'right', alpha: 0.85 * b });
        txt(g, L('fitNote'), ax, ay + 36, { color: th.fg, align: 'right', alpha: 0.65 * b });
        return;
      }

      // ---- many channels
      const side = state === 'calibration' && !narrow && w > 700;
      const rw = side ? (w - 2 * pad) * 0.62 : w - 2 * pad;
      const bottomRoom = state === 'zero-suppression' ? (narrow ? 92 : 70) : state === 'calibration' && !side ? Math.min(190, h * 0.36) : 40;
      const r = { x: pad + 44, y: 52, w: rw - 50, h: h - 52 - 40 - bottomRoom };
      const bw = r.w / NCH;
      if (state === 'pedestal') {
        const p = plot(g, ctx, r, { min: 0, max: NCH, label: L('channel'), ticks: [0, 16, 32, 48].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 900, label: L('adcAxis'), ticks: [0, 200, 400, 600, 800].map((v) => ({ v, label: String(v) })) });
        p.axes();
        const grow = clk.p(0.1, 0.7);
        const pa = clk.p(0.8, 0.6);
        for (let i = 0; i < NCH; i++) {
          const x = p.X(i + 0.5);
          line(g, x, p.Y(0), x, p.Y(raw[i] * grow), th.fg, Math.max(1.5, bw * 0.55), 0.45);
          line(g, x - bw * 0.42, p.Y(ped[i]), x + bw * 0.42, p.Y(ped[i]), th.accent2, 2, pa);
        }
        txt(g, L('pedTicks'), r.x + r.w, r.y + 6, { color: th.accent2, align: 'right', alpha: pa });
        txt(g, L('rawBars'), r.x + r.w, r.y + 24, { color: th.fg, align: 'right', alpha: 0.7 });
        return;
      }
      if (state === 'zero-suppression') {
        const p = plot(g, ctx, r, { min: 0, max: NCH, label: L('channel'), ticks: [0, 16, 32, 48].map((v) => ({ v, label: String(v) })) }, { min: -60, max: 640, label: L('subAxis'), ticks: [0, 200, 400, 600].map((v) => ({ v, label: String(v) })) });
        p.axes();
        p.hline(0, { color: th.fg, alpha: 0.3 });
        const cut = clk.p(0.6, 0.7);
        for (let i = 0; i < NCH; i++) {
          const x = p.X(i + 0.5);
          const keep = sub[i] > ZS_THR;
          const al = keep ? 1 : 0.5 * (1 - 0.8 * cut);
          line(g, x, p.Y(0), x, p.Y(sub[i]), keep ? th.accent : th.fg, Math.max(1.5, bw * 0.55), al);
        }
        p.hline(ZS_THR, { color: th.accent2, alpha: 0.95, dash: [6, 4], width: 1.2 });
        txt(g, `${L('zsThr')} = 5 × ${L('noise')}`, r.x + 4, p.Y(ZS_THR) - 10, { color: th.accent2, alpha: 1 });
        const la = clk.p(1.2, 0.6);
        const list = kept.map(([i, v]) => `${i}:${nf(v)}`).join('  ');
        const yS = wrapTxt(g, `${L('sent')}  ${list}`, pad, r.y + r.h + 42, w - 2 * pad, { mono: true, color: th.accent, alpha: la, lineH: 15 });
        txt(g, `${NCH} ${L('values')} → ${kept.length} ${L('valuesAddr')}`, pad, yS + 2, { color: th.fg, alpha: 0.85 * la });
        return;
      }
      // calibration
      const p = plot(g, ctx, r, { min: 0, max: NCH, label: L('channel'), ticks: [0, 16, 32, 48].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 700, label: L('testAxis'), ticks: [0, 250, 500].map((v) => ({ v, label: String(v) })) });
      p.axes();
      const m = clk.p(1.0, 1.0);
      for (let i = 0; i < NCH; i++) {
        const x = p.X(i + 0.5);
        const v = 500 * (gain[i] + (1 - gain[i]) * m);
        line(g, x, p.Y(0), x, p.Y(v), m > 0.98 ? th.accent : th.fg, Math.max(1.5, bw * 0.55), m > 0.98 ? 0.9 : 0.55);
      }
      txt(g, m < 0.5 ? L('beforeCal') : L('afterCal'), r.x + 6, r.y + 6, { color: m < 0.5 ? th.fg : th.accent, alpha: 0.9 });
      // Z → ee inset
      const ir = side ? { x: pad + rw + 40, y: 70, w: w - pad - (pad + rw + 40) - 4, h: Math.min(220, h - 150) } : { x: pad + 44, y: r.y + r.h + 60, w: w - 2 * pad - 50, h: bottomRoom - 70 };
      if (ir.h > 40) {
        const q = plot(g, ctx, ir, { min: 76, max: 106, label: L('massAxis'), ticks: [80, 91, 100].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 1.1, ticks: [] });
        q.axes();
        const peak = (m0: number, sg: number) => (x: number) => {
          const G = 2.5 / 2;
          let s = 0;
          for (let k = -12; k <= 12; k++) {
            const u = x + (k / 4) * sg;
            s += Math.exp(-(k * k) / 32) * (G * G) / ((u - m0) ** 2 + G * G);
          }
          return s;
        };
        const before = peak(88.4, 3.2);
        const after = peak(91.19, 1.6);
        const nb = before(88.4);
        const na = after(91.19);
        const b = clk.p(1.4, 0.8);
        q.curve((x) => before(x) / na, { color: th.fg, width: 1.2, alpha: 0.6 });
        q.curve((x) => after(x) / na, { color: th.accent, width: 1.5, progress: b });
        q.vline(91.19, { color: th.accent, alpha: 0.5 * b, dash: [2, 3] });
        txt(g, L('zTitle'), ir.x, ir.y - 14, { color: th.fg, alpha: 0.85 });
        txt(g, L('zBefore'), q.X(80.5), q.Y((before(84) / na) * 1 + 0.08), { color: th.fg, alpha: 0.7, align: 'center' });
        txt(g, L('zAfter'), q.X(97), q.Y(0.75), { color: th.accent, alpha: b });
        void nb;
      }
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'sample');
        clk.reset();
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
