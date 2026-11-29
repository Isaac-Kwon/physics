/**
 * obs.mass-peak — T2, steps (inside a "simulated" Figure). Toy Monte Carlo, deterministic seed; histograms only, no error bars.
 *   one:   the axis m_μμ 60–120 GeV and ONE event (m = 91.6 GeV) as a single mark.
 *   many:  8000 toy events fill 1-GeV bins over ~2.5 s: 88 % Z (Breit–Wigner M = 91.19, Γ = 2.495 GeV, ⊗ Gaussian resolution
 *          σ = 1.6 GeV) + 12 % falling continuum ∝ exp(−(m−60)/18).
 *   peak:  annotations: the peak position (= m_Z) and the full width at half maximum (detector blur + natural width Γ = ħ/τ).
 *   higgs: m_γγ 100–160 GeV, 40 000 events: background ∝ exp(−(m−100)/22) + 1.6 % Higgs (M = 125, σ = 1.7 GeV); the dashed curve is
 *          the background expectation. Signal fraction is larger than in real data (caption says so).
 * lightReady.
 */
import type { SceneModule } from '../shared/types';
import { gaussian, mulberry32 } from '../shared/canvas2d';
import { plot, plotRect } from '../shared/plot';
import { dprCap } from '../../lib/device';
import { build, createStage, kit, xfade, type G } from './_obs-common';

const STATES = ['one', 'many', 'peak', 'higgs'] as const;
type P = { z: number; fill: number; ann: number; h: number };
const T: Record<string, P> = {
  one: { z: 1, fill: 0, ann: 0, h: 0 },
  many: { z: 1, fill: 1, ann: 0, h: 0 },
  peak: { z: 1, fill: 1, ann: 1, h: 0 },
  higgs: { z: 0, fill: 1, ann: 0, h: 1 },
};

function sampleZ(n: number) {
  const r = mulberry32(91);
  const out: number[] = [];
  while (out.length < n) {
    let m: number;
    if (r() < 0.88) m = 91.19 + (2.495 / 2) * Math.tan(Math.PI * (r() - 0.5)) + 1.6 * gaussian(r);
    else m = 60 - 18 * Math.log(1 - r() * (1 - Math.exp(-60 / 18)));
    if (m >= 60 && m < 120) out.push(m);
  }
  return out;
}
function sampleH(n: number) {
  const r = mulberry32(125);
  const out: number[] = [];
  while (out.length < n) {
    let m: number;
    if (r() < 0.016) m = 125 + 1.7 * gaussian(r);
    else m = 100 - 22 * Math.log(1 - r() * (1 - Math.exp(-60 / 22)));
    if (m >= 100 && m < 160) out.push(m);
  }
  return out;
}
const niceTicks = (max: number) => {
  const raw = max / 4;
  const p10 = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p10).find((v) => v >= raw)!;
  const out: number[] = [];
  for (let v = 0; v <= max; v += step) out.push(v);
  return out;
};
const hist = (ms: number[], k: number, lo: number, nb: number) => {
  const h = new Array(nb).fill(0);
  for (let i = 0; i < k; i++) h[Math.floor(ms[i] - lo)]++;
  return h;
};

function makeLayer() {
  let cv: HTMLCanvasElement | null = null;
  return (g: G, w: number, h: number, alpha: number, fn: (g2: G) => void) => {
    if (alpha <= 0.004) return;
    cv ??= document.createElement('canvas');
    const dpr = dprCap();
    const W = Math.round(w * dpr);
    const H = Math.round(h * dpr);
    if (cv.width !== W || cv.height !== H) {
      cv.width = W;
      cv.height = H;
    }
    const g2 = cv.getContext('2d')!;
    g2.setTransform(dpr, 0, 0, dpr, 0, 0);
    g2.clearRect(0, 0, w, h);
    fn(g2);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = Math.min(1, alpha);
    g.drawImage(cv, 0, 0);
    g.restore();
  };
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx) {
    const K = kit(ctx);
    const L = (k: string) => ctx.label(k);
    const NZ = 8000;
    const NH = 40000;
    const mz = sampleZ(NZ);
    const mh = sampleH(NH);
    const hzFull = hist(mz, NZ, 60, 60);
    const hhFull = hist(mh, NH, 100, 60);
    const zMax = Math.max(...hzFull) * 1.12;
    const hMax = Math.max(...hhFull) * 1.15;
    const nB = NH * (1 - 0.016);
    const bkg = (m: number) => (nB * Math.exp(-(m - 100) / 22)) / (22 * (1 - Math.exp(-60 / 22)));
    const layZ = makeLayer();
    const layH = makeLayer();
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 1 });

    const bars = (g: G, p: ReturnType<typeof plot>, h: number[], lo: number, col: string) => {
      g.save();
      g.fillStyle = col;
      g.globalAlpha = K.dark ? 0.45 : 0.35;
      for (let i = 0; i < h.length; i++) {
        if (!h[i]) continue;
        const x0 = p.X(lo + i);
        const x1 = p.X(lo + i + 1);
        const y = p.Y(h[i]);
        g.fillRect(x0, y, x1 - x0, p.Y(0) - y);
      }
      g.globalAlpha = 0.95;
      g.strokeStyle = col;
      g.lineWidth = 1.25;
      g.beginPath();
      g.moveTo(p.X(lo), p.Y(0));
      for (let i = 0; i < h.length; i++) {
        g.lineTo(p.X(lo + i), p.Y(h[i]));
        g.lineTo(p.X(lo + i + 1), p.Y(h[i]));
      }
      g.lineTo(p.X(lo + h.length), p.Y(0));
      g.stroke();
      g.restore();
    };

    return createStage<P>(ctx, {
      states: STATES,
      targets: T,
      anim: { many: 2.6 },
      draw(g: G, s, P, env) {
        const W = s.w;
        const H = s.h;
        const narrow = W < 560;
        const r = plotRect(W, H, { l: narrow ? 48 : 64, r: narrow ? 14 : 28, t: 40, b: 52 });

        // Z layer
        layZ(g, W, H, xfade(P.z), (g2) => {
          const p = plot(g2, ctx, r, { min: 60, max: 120, label: L('xZ'), ticks: [60, 70, 80, 90, 100, 110, 120].map((v) => ({ v, label: String(v) })) }, { min: 0, max: zMax, label: L('y'), ticks: niceTicks(zMax).map((v) => ({ v, label: ctx.formatNumber(v) })) });
          p.axes();
          const fill = env.state === 'many' ? build(env.ts, 2.4) * P.fill : P.fill;
          const k = Math.round(NZ * fill * fill);
          if (k > 0) {
            bars(g2, p, k >= NZ ? hzFull : hist(mz, k, 60, 60), 60, K.accent);
            if (fill < 1) p.text(118, zMax * 0.92, `${ctx.formatNumber(k)} ${L('events')}`, { align: 'right', mono: true, alpha: 0.8 });
          } else {
            // one event
            const x = p.X(91.6);
            g2.save();
            g2.strokeStyle = K.accent;
            g2.lineWidth = 2;
            g2.beginPath();
            g2.moveTo(x, p.Y(0));
            g2.lineTo(x, p.Y(0) - 26);
            g2.stroke();
            g2.restore();
            K.dot(g2, x, p.Y(0) - 26, 3, K.accent, 1);
            K.math(g2, `m_{\\mu\\mu} = ${f0(91.6)}\\ \\mathrm{GeV}`, x + 10, p.Y(0) - 40, { size: 13, color: K.accent });
            K.txt(g2, L('oneEvent'), x + 10, p.Y(0) - 62, { alpha: 0.8 });
          }
          if (P.ann > 0.01) {
            const a = P.ann;
            const top = Math.max(...hzFull);
            p.vline(91.19, { color: K.fg, dash: [3, 3], alpha: 0.6 * a });
            K.math(g2, `m_Z = ${f0(91.19)}\\ \\mathrm{GeV}`, p.X(91.19) + 8, p.Y(top) - 4, { size: 13, alpha: a });
            // FWHM from the histogram
            let iL = 31;
            let iR = 31;
            while (iL > 0 && hzFull[iL] > top / 2) iL--;
            while (iR < 59 && hzFull[iR] > top / 2) iR++;
            const yH = p.Y(top / 2);
            K.arrow(g2, p.X(60 + iL + 1), yH, p.X(60 + iR), yH, { color: K.accent2, alpha: a, width: 1.5, head: 6 });
            K.arrow(g2, p.X(60 + iR), yH, p.X(60 + iL + 1), yH, { color: K.accent2, alpha: a, width: 1.5, head: 6 });
            K.txt(g2, L('width'), p.X(60 + iR) + 8, yH - 8, { alpha: 0.9 * a, color: K.accent2 });
            K.math(g2, '\\Gamma = \\hbar/\\tau', p.X(60 + iR) + 8, yH + 12, { size: 13, alpha: 0.9 * a });
            if (!narrow) K.txt(g2, L('bkgZ'), p.X(70), p.Y(zMax * 0.1), { align: 'center', alpha: 0.7 * a });
          }
        });

        // Higgs layer
        layH(g, W, H, xfade(P.h), (g2) => {
          const p = plot(g2, ctx, r, { min: 100, max: 160, label: L('xH'), ticks: [100, 110, 120, 130, 140, 150, 160].map((v) => ({ v, label: String(v) })) }, { min: 0, max: hMax, label: L('y'), ticks: niceTicks(hMax).map((v) => ({ v, label: ctx.formatNumber(v) })) });
          p.axes();
          bars(g2, p, hhFull, 100, K.accent);
          p.curve((m) => bkg(m), { color: K.fg, dash: [5, 4], alpha: 0.75, width: 1.25 });
          K.txt(g2, L('bkgH'), p.X(150), p.Y(bkg(150)) - 22, { align: 'center', alpha: 0.75 });
          const top = hhFull[25];
          K.arrow(g2, p.X(125.5), p.Y(top) - 44, p.X(125.5), p.Y(top) - 8, { color: K.accent2, width: 1.5 });
          K.math(g2, `m_H \\approx 125\\ \\mathrm{GeV}`, p.X(125.5), p.Y(top) - 56, { align: 'center', size: 13, color: K.accent2 });
          K.math(g2, 'H \\to \\gamma\\gamma', p.X(125.5), p.Y(top) - 76, { align: 'center', size: 13, alpha: 0.85 });
        });
      },
    });
  },
};
export default mod;
