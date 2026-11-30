/**
 * imp.bragg — why a proton beam suits a deep tumour better than an X-ray beam (schematic depth–dose curves in water).
 *   xray:   one megavoltage X-ray beam: dose builds up in the first ~1.5 cm, then falls slowly; tissue in front of
 *           and behind the tumour (10–14 cm) gets a large share.
 *   proton: one proton beam of about 140 MeV: little dose on the way in, a sharp peak at the end of the range
 *           (the Bragg peak, found by Bragg and Kleeman in 1904 for alpha particles), nothing behind it.
 *   sobp:   peaks of slightly different energies, weighted and added, cover the whole tumour ("spread-out Bragg
 *           peak"); the X-ray curve is shown again, scaled to the same dose at the tumour centre.
 * Proton curve: stopping power from the range–energy rule R = αE^p (Bortfeld 1997, α = 0.0022 cm MeV^-p, p = 1.77),
 * fluence falling ~1.2 %/cm from nuclear interactions, smeared by range straggling σ ≈ 1.2 % R. Schematic, one beam each.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D } from '../shared/canvas2d';
import { plot } from '../shared/plot';
import { BRAGG } from '../../data/impact';
import { isState, makeClock, txt } from './_common';

const STATES = ['xray', 'proton', 'sobp'] as const;
type St = (typeof STATES)[number];

const ZMAX = 20; // cm
const DZ = 0.05;
const NZ = Math.round(ZMAX / DZ) + 1;
const T0 = 10; // tumour, cm
const T1 = 14;

/** Pristine Bragg curve for range R (cm), sampled on the grid, peak-normalised = 1. */
function pristine(R: number): Float64Array {
  const { P, STRAGGLE_FRAC } = BRAGG;
  const beta = 0.012;
  const raw = new Float64Array(NZ);
  for (let i = 0; i < NZ; i++) {
    const z = i * DZ;
    const r = R - z;
    if (r <= 0) continue;
    const S = Math.pow(Math.max(r, 0.02), 1 / P - 1);
    const phi = (1 + beta * r) / (1 + beta * R);
    raw[i] = S * phi;
  }
  const sig = Math.max(0.08, STRAGGLE_FRAC * R);
  const k = Math.ceil((3 * sig) / DZ);
  const out = new Float64Array(NZ);
  let mx = 0;
  for (let i = 0; i < NZ; i++) {
    let s = 0;
    let ws = 0;
    for (let j = -k; j <= k; j++) {
      const ii = i + j;
      if (ii < 0 || ii >= NZ) continue;
      const wgt = Math.exp(-((j * DZ) ** 2) / (2 * sig * sig));
      s += wgt * raw[ii];
      ws += wgt;
    }
    out[i] = s / ws;
    mx = Math.max(mx, out[i]);
  }
  for (let i = 0; i < NZ; i++) out[i] /= mx;
  return out;
}

const xray = (z: number) => (1 - Math.exp(-z / BRAGG.XRAY_BUILDUP_CM)) * Math.exp(-BRAGG.XRAY_MU_PER_CM * z);
const XRAY_MAX = (() => {
  let m = 0;
  for (let z = 0; z < 5; z += 0.01) m = Math.max(m, xray(z));
  return m;
})();

/** Spread-out Bragg peak: weights chosen from the deepest peak outward so the sum is flat across the tumour. */
function sobp(): { total: Float64Array; parts: Float64Array[] } {
  const ranges: number[] = [];
  for (let R = T1 + 0.25; R >= T0 + 0.1; R -= 0.4) ranges.push(R);
  const peaks = ranges.map((R) => pristine(R));
  const total = new Float64Array(NZ);
  const parts: Float64Array[] = [];
  let target = 0;
  ranges.forEach((_R, k) => {
    const pk = peaks[k];
    // position of this peak's maximum
    let im = 0;
    for (let i = 1; i < NZ; i++) if (pk[i] > pk[im]) im = i;
    const have = total[im];
    if (k === 0) target = 1;
    const wgt = Math.max(0, (target - have) / pk[im]);
    const part = new Float64Array(NZ);
    for (let i = 0; i < NZ; i++) {
      part[i] = wgt * pk[i];
      total[i] += part[i];
    }
    parts.push(part);
  });
  // normalise the plateau (mean over the tumour) to 1
  let s = 0;
  let c = 0;
  for (let z = T0; z <= T1; z += DZ) {
    s += total[Math.round(z / DZ)];
    c++;
  }
  const norm = s / c;
  for (let i = 0; i < NZ; i++) total[i] /= norm;
  parts.forEach((p) => p.forEach((v, i) => (p[i] = v / norm)));
  return { total, parts };
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const clk = makeClock(ctx);
    let state: St = 'xray';
    const single = pristine(T1 + 0.25);
    const sp = sobp();
    const at = (arr: Float64Array, z: number) => arr[Math.min(NZ - 1, Math.max(0, Math.round(z / DZ)))];
    const xrayNormTumour = xray((T0 + T1) / 2);

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      const narrow = w < 560;
      const r = { x: narrow ? 40 : 60, y: narrow ? 40 : 52, w: w - (narrow ? 52 : 86), h: h - (narrow ? 40 : 52) - (narrow ? 52 : 60) };
      const yMax = state === 'sobp' ? 1.9 : 1.15;
      const p = plot(
        g,
        ctx,
        r,
        { min: 0, max: ZMAX, label: L('depth'), ticks: [0, 5, 10, 15, 20].map((v) => ({ v, label: String(v) })) },
        { min: 0, max: yMax, label: L('dose'), ticks: [0, 0.5, 1, 1.5].filter((v) => v <= yMax).map((v) => ({ v, label: ctx.formatNumber(v) })) },
      );
      // tumour band
      g.save();
      g.fillStyle = th.fg;
      g.globalAlpha = 0.07;
      g.fillRect(p.X(T0), r.y, p.X(T1) - p.X(T0), r.h);
      g.restore();
      const yb = r.y + r.h - 10;
      txt(g, L('tumour'), (p.X(T0) + p.X(T1)) / 2, yb, { color: th.fg, align: 'center', alpha: 0.8 });
      if (!narrow) {
        txt(g, L('before'), (p.X(0) + p.X(T0)) / 2, yb, { color: th.fg, align: 'center', alpha: 0.55 });
        txt(g, L('behind'), (p.X(T1) + p.X(ZMAX)) / 2, yb, { color: th.fg, align: 'center', alpha: 0.55 });
      }
      p.axes();

      const draw = clk.p(0.15, 1.2);
      if (state === 'xray') {
        p.curve((z) => xray(z) / XRAY_MAX, { color: th.accent2, width: 1.6, progress: draw }, 300);
        const b = clk.p(1.2, 0.6);
        txt(g, L('xray'), p.X(4), p.Y(xray(4) / XRAY_MAX) - 14, { color: th.accent2, alpha: b });
        txt(g, L('xrayBehind'), r.x + r.w, p.Y(xray(T1 + 3) / XRAY_MAX) - 22, { color: th.fg, align: 'right', alpha: 0.75 * b });
      } else if (state === 'proton') {
        p.curve((z) => xray(z) / XRAY_MAX, { color: th.accent2, width: 1.2, dash: [5, 4], alpha: 0.6 }, 300);
        p.curve((z) => at(single, z), { color: th.accent, width: 1.7, progress: draw }, 400);
        const b = clk.p(1.2, 0.6);
        txt(g, L('peak'), p.X(T1 + 0.25) + 8, p.Y(1) + 2, { color: th.accent, alpha: b });
        txt(g, L('proton'), p.X(3), p.Y(at(single, 3)) - 14, { color: th.accent, alpha: b });
        txt(g, L('nothingBehind'), r.x + r.w, p.Y(0.12), { color: th.fg, align: 'right', alpha: 0.75 * b });
      } else {
        const ax = (z: number) => xray(z) / xrayNormTumour;
        p.curve(ax, { color: th.accent2, width: 1.2, dash: [5, 4], alpha: 0.75 }, 300);
        const shown = Math.round(sp.parts.length * clk.p(0.1, 1.0));
        sp.parts.slice(0, shown).forEach((part) => p.curve((z) => at(part, z), { color: th.accent, width: 1, alpha: 0.35 }, 300));
        const b = clk.p(1.0, 0.8);
        p.curve((z) => at(sp.total, z), { color: th.accent, width: 1.8, alpha: b }, 400);
        txt(g, L('sobp'), p.X(T0) - 6, p.Y(1) - 14, { color: th.accent, align: 'right', alpha: b });
        txt(g, L('xraySame'), p.X(2.5), p.Y(ax(2.5)) - 14, { color: th.accent2, alpha: 0.9 });
        txt(g, L('entrance'), p.X(1), p.Y(at(sp.total, 1)) + 16, { color: th.accent, alpha: b });
      }
      txt(g, L('note'), r.x + r.w, h - 10, { color: th.fg, align: 'right', alpha: 0.6 });
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'xray');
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
