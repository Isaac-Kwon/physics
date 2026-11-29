/**
 * sig.pulse — the front-end chain of one silicon channel. Top: block diagram (sensor → charge amplifier → shaper →
 * discriminator), the active block in the accent colour. Bottom: the waveform at that point, time in ns.
 *   current:   induced current of a MIP in 300 µm silicon: Q = 3.5 fC (22 000 e⁻), uniform ionization, constant drift
 *              velocities and a uniform weighting field: electron current falls linearly to 0 in 7 ns, hole current
 *              in 20 ns, each carrying Q/2. Shaded area = Q.
 *   preamp:    output of a charge amplifier with Cf = 0.1 pF: the integral of the current / Cf → step of 35 mV,
 *              decaying with Rf·Cf = 2 µs (barely visible in 150 ns).
 *   shaper:    CR–RC² shaping, τ = 12.5 ns (peak 25 ns after a step): numerical convolution of the current with the
 *              shaper's step response; the preamp step is drawn dashed for comparison. Peak ∝ Q.
 *   noise:     the same pulse plus shaped Gaussian noise of rms 1000 e⁻ equivalent (σ = peak × 1000 / 22 000);
 *              the ±1σ band is shaded.
 *   threshold: threshold at 5σ (dashed); discriminator output (logic trace) is 1 while the pulse is above it; a
 *              noise-only trace (no particle) stays below.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D, gaussian, mulberry32 } from '../shared/canvas2d';
import { plot } from '../shared/plot';
import { SIG, arrow, fmt, isState, line, makeClock, rect, rgba, txt } from './_common';

const STATES = ['current', 'preamp', 'shaper', 'noise', 'threshold'] as const;
type St = (typeof STATES)[number];

const T_MAX = 150; // ns
const DT = 0.25; // ns grid
const T0 = 12; // particle arrives
const TE = 7; // electron collection time [ns]
const TH = 20; // hole collection time [ns]
const TAU = 12.5; // shaper time constant [ns], CR–RC², peak at 2τ
const TAU_F = 2000; // preamp feedback decay [ns]
const Q = SIG.SI_CHARGE_FC;

const N = Math.round(T_MAX / DT) + 1;
const tt = Float64Array.from({ length: N }, (_, i) => i * DT);
const cur = (t: number) => {
  const u = t - T0;
  if (u <= 0) return 0;
  return (u < TE ? (Q / 2 / TE) * 2 * (1 - u / TE) : 0) + (u < TH ? (Q / 2 / TH) * 2 * (1 - u / TH) : 0);
};
// current in µA (fC/ns)
const I = Float64Array.from(tt, cur);
// preamp output in mV: (∫ i dt) / Cf, Cf in pF → fC/pF = mV; with a slow exponential decay
const V = new Float64Array(N);
for (let i = 1; i < N; i++) V[i] = V[i - 1] * Math.exp(-DT / TAU_F) + ((I[i] + I[i - 1]) / 2) * DT / SIG.CF_PF;
// shaper step response for CR–RC²: (t/τ)² e^{-t/τ}; output = Σ dV · g(t − t')
const gStep = (t: number) => (t <= 0 ? 0 : (t / TAU) ** 2 * Math.exp(-t / TAU));
const S = new Float64Array(N);
for (let j = 1; j < N; j++) {
  const dV = V[j] - V[j - 1];
  if (Math.abs(dV) < 1e-9) continue;
  for (let i = j; i < N; i++) S[i] += dV * gStep(tt[i] - tt[j]);
}
const S_PEAK = Math.max(...S);
const SIGMA = (S_PEAK * SIG.ENC_E) / SIG.SI_ELECTRONS;
const THR = 5 * SIGMA;
// shaped noise: white noise smoothed with a kernel of width ~τ, rescaled to rms SIGMA
function shapedNoise(seed: number) {
  const rnd = mulberry32(seed);
  const pad = 200;
  const w = Array.from({ length: N + 2 * pad }, () => gaussian(rnd));
  const k = Math.round((TAU * 0.3) / DT);
  const out = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    let s = 0;
    for (let d = -3 * k; d <= 3 * k; d++) s += w[i + pad + d] * Math.exp(-(d * d) / (2 * k * k));
    out[i] = s;
  }
  const rms = Math.sqrt(out.reduce((a, b) => a + b * b, 0) / N);
  return out.map((v) => (v / rms) * SIGMA);
}
const NZ = shapedNoise(11);
const NZ2 = shapedNoise(23);

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const clk = makeClock(ctx);
    let state: St = 'current';

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      const narrow = w < 560;
      const pad = narrow ? 12 : 26;
      const si = STATES.indexOf(state);
      const active = [0, 1, 2, 1, 3][si];

      // ---- block diagram
      const yD = 44;
      const n = 4;
      const gap = narrow ? 18 : 40;
      const bw = Math.min(118, (w - 2 * pad - (n - 1) * gap - 30) / n);
      const bh = 34;
      const x0 = pad;
      const bx = (i: number) => x0 + i * (bw + gap);
      const keys = narrow ? ['sensorS', 'preampS', 'shaperS', 'discS'] : ['sensor', 'preamp', 'shaper', 'disc'];
      for (let i = 0; i < n; i++) {
        const x = bx(i);
        const on = i === active;
        const col = on ? th.accent : th.fg;
        const al = on ? 1 : 0.5;
        if (i === 0) {
          rect(g, x + bw * 0.25, yD, bw * 0.5, bh, col, 1, al, on ? 0.12 : 0.05);
          for (let k = 1; k < 4; k++) line(g, x + bw * 0.25 + 3, yD + (k * bh) / 4, x + bw * 0.75 - 3, yD + (k * bh) / 4, col, 1, al * 0.4);
        } else if (i === 1 || i === 3) {
          g.save();
          g.strokeStyle = col;
          g.globalAlpha = al;
          g.lineWidth = 1.2;
          g.fillStyle = rgba(col, on ? 0.12 : 0.04);
          g.beginPath();
          g.moveTo(x + bw * 0.2, yD);
          g.lineTo(x + bw * 0.8, yD + bh / 2);
          g.lineTo(x + bw * 0.2, yD + bh);
          g.closePath();
          g.fill();
          g.stroke();
          g.restore();
          if (i === 1) {
            // feedback capacitor above the amplifier
            const cy = yD - 9;
            line(g, x + bw * 0.12, yD + bh / 2, x + bw * 0.12, cy, col, 1, al);
            line(g, x + bw * 0.12, cy, x + bw * 0.46, cy, col, 1, al);
            line(g, x + bw * 0.46, cy - 5, x + bw * 0.46, cy + 5, col, 1.2, al);
            line(g, x + bw * 0.54, cy - 5, x + bw * 0.54, cy + 5, col, 1.2, al);
            line(g, x + bw * 0.54, cy, x + bw * 0.88, cy, col, 1, al);
            line(g, x + bw * 0.88, cy, x + bw * 0.88, yD + bh / 2, col, 1, al);
            txt(g, 'Cf', x + bw * 0.5, cy - 12, { color: col, align: 'center', alpha: al * 0.9 });
          } else {
            // threshold input
            line(g, x + bw * 0.1, yD + bh * 0.78, x + bw * 0.2, yD + bh * 0.78, col, 1, al, [2, 2]);
          }
        } else {
          rect(g, x + bw * 0.1, yD, bw * 0.8, bh, col, 1, al, on ? 0.12 : 0.04);
          txt(g, 'CR–RC²', x + bw / 2, yD + bh / 2, { color: col, align: 'center', alpha: al });
        }
        txt(g, L(keys[i]), x + bw / 2, yD + bh + 16, { color: col, align: 'center', alpha: on ? 1 : 0.7 });
        if (i < n - 1) arrow(g, x + bw * (i === 0 ? 0.75 : 0.85) + 2, yD + bh / 2, bx(i + 1) + bw * 0.12, yD + bh / 2, th.fg, 1, 0.5, 5);
      }
      arrow(g, bx(3) + bw * 0.8 + 2, yD + bh / 2, bx(3) + bw + 22, yD + bh / 2, th.fg, 1, 0.5, 5);
      txt(g, active === 3 ? L('hit') : '', bx(3) + bw + 26, yD + bh / 2, { color: th.accent, alpha: 1 });

      // ---- waveform plot
      const pt = yD + bh + 70;
      const logicH = state === 'threshold' ? 72 : 0;
      const r = { x: pad + (narrow ? 34 : 46), y: pt, w: w - 2 * pad - (narrow ? 40 : 56), h: Math.max(80, h - pt - 50 - logicH) };
      const isCur = state === 'current';
      const yMax = isCur ? 0.8 : 40;
      const p = plot(
        g,
        ctx,
        r,
        { min: 0, max: T_MAX, label: L('time'), ticks: [0, 25, 50, 75, 100, 125, 150].map((v) => ({ v, label: String(v) })) },
        { min: isCur ? 0 : -5, max: yMax, label: isCur ? L('currentAxis') : L('voltAxis'), ticks: (isCur ? [0, 0.2, 0.4, 0.6, 0.8] : [0, 10, 20, 30, 40]).map((v) => ({ v, label: fmt(ctx, v) })) },
      );
      p.axes();
      const at = (arr: ArrayLike<number>) => (t: number) => arr[Math.min(N - 1, Math.round(t / DT))];
      const prog = clk.p(0.1, 1.1);
      if (isCur) {
        // shaded area = Q
        const k = Math.round((prog * T_MAX) / DT);
        g.save();
        g.fillStyle = th.accent;
        g.globalAlpha = 0.18;
        g.beginPath();
        g.moveTo(p.X(0), p.Y(0));
        for (let i = 0; i <= k; i++) g.lineTo(p.X(tt[i]), p.Y(I[i]));
        g.lineTo(p.X(tt[k]), p.Y(0));
        g.closePath();
        g.fill();
        g.restore();
        p.curve(at(I), { color: th.accent, width: 1.5, progress: prog }, 600);
        const qa = clk.p(1.0, 0.5);
        txt(g, `Q ≈ ${fmt(ctx, Q)} fC ≈ ${ctx.formatNumber(SIG.SI_ELECTRONS)} e⁻`, p.X(T0 + 24), p.Y(0.42), { mono: true, color: th.accent, alpha: qa });
        txt(g, L('electrons'), p.X(T0 + 4), p.Y(0.7), { color: th.fg, alpha: 0.75 * qa });
        txt(g, L('holes'), p.X(T0 + 16), p.Y(0.16), { color: th.fg, alpha: 0.75 * qa });
        return;
      }
      p.hline(0, { color: th.fg, alpha: 0.25 });
      if (state === 'preamp') {
        p.curve(at(V), { color: th.accent, width: 1.5, progress: prog }, 600);
        const qa = clk.p(1.0, 0.5);
        txt(g, `${fmt(ctx, Q / SIG.CF_PF)} mV = ${fmt(ctx, Q)} fC / ${fmt(ctx, SIG.CF_PF)} pF`, p.X(50), p.Y(30), { mono: true, color: th.accent, alpha: qa });
        txt(g, L('slowDecay'), p.X(50), p.Y(24), { color: th.fg, alpha: 0.7 * qa });
        return;
      }
      if (state === 'shaper') {
        p.curve(at(V), { color: th.fg, width: 1, dash: [4, 4], alpha: 0.5 });
        p.curve(at(S), { color: th.accent, width: 1.5, progress: prog }, 600);
        const qa = clk.p(1.0, 0.5);
        const tPk = tt[S.indexOf(S_PEAK)];
        p.vline(tPk, { color: th.fg, alpha: 0.3 * qa, dash: [2, 3] });
        txt(g, L('peakQ'), p.X(tPk + 4), p.Y(S_PEAK + 3), { color: th.accent, alpha: qa });
        txt(g, L('preampDashed'), p.X(T_MAX), p.Y(37.5), { color: th.fg, align: 'right', alpha: 0.6 });
        return;
      }
      // noise / threshold
      const noisy = (t: number) => at(S)(t) + at(NZ)(t);
      p.band(
        () => -SIGMA,
        () => SIGMA,
        th.fg,
        0.12,
      );
      if (state === 'noise') {
        p.curve(at(S), { color: th.fg, width: 1, dash: [4, 4], alpha: 0.5 });
        p.curve(noisy, { color: th.accent, width: 1.3, progress: prog }, 600);
        txt(g, `${L('noiseRms')} ≈ ${ctx.formatNumber(SIG.ENC_E)} e⁻ = ${fmt(ctx, SIGMA)} mV`, p.X(T_MAX), p.Y(-2.8), { mono: false, color: th.fg, align: 'right', alpha: 0.8 * clk.p(0.8, 0.4) });
        txt(g, `S/N ≈ ${Math.round(SIG.SI_ELECTRONS / SIG.ENC_E)}`, p.X(T_MAX), p.Y(30), { mono: true, color: th.accent, align: 'right', alpha: clk.p(1, 0.4) });
        return;
      }
      // threshold
      const noiseOnly = (t: number) => at(NZ2)(t);
      p.curve(noiseOnly, { color: th.fg, width: 1, alpha: 0.6 }, 600);
      p.curve(noisy, { color: th.accent, width: 1.3 }, 600);
      p.hline(THR, { color: th.accent2, width: 1.2, alpha: 0.95, dash: [6, 4] });
      txt(g, `${L('threshold')} = 5 × ${L('noise')}`, p.X(T_MAX), p.Y(THR) - 9, { color: th.accent2, align: 'right', alpha: 1 });
      txt(g, L('noiseOnly'), p.X(T_MAX), p.Y(THR) + 14, { color: th.fg, align: 'right', alpha: 0.7 });
      // logic trace
      const ly = r.y + r.h + 66;
      const lh = 16;
      txt(g, L('discOut'), r.x, ly - lh - 12, { color: th.fg, alpha: 0.75 });
      const prog2 = clk.p(0.2, 1.0);
      g.save();
      g.strokeStyle = th.accent;
      g.lineWidth = 1.5;
      g.beginPath();
      const kmax = Math.round((prog2 * T_MAX) / DT);
      for (let i = 0; i <= kmax; i++) {
        const hi = noisy(tt[i]) > THR;
        const y = hi ? ly - lh : ly;
        if (i === 0) g.moveTo(p.X(tt[i]), y);
        else g.lineTo(p.X(tt[i]), y);
      }
      g.stroke();
      g.restore();
      line(g, r.x, ly, r.x + r.w, ly, th.fg, 1, 0.2);
      txt(g, '0', r.x - 7, ly, { mono: true, color: th.fg, align: 'right', alpha: 0.6 });
      txt(g, '1', r.x - 7, ly - lh, { mono: true, color: th.fg, align: 'right', alpha: 0.6 });
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'current');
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
