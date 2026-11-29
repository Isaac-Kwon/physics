/**
 * det.sim-compare — simulated and recorded events go through the same reconstruction; they are compared as distributions, never event by event.
 *   reconstruct: two sources (simulated, recorded) → one box → two histograms that fill.
 *   distribution: control sample, reconstructed mass 70–110 GeV (40 bins). Stack = simulation (resonance at 91 GeV, Breit–Wigner with
 *     Γ = 2.5 GeV convolved with a 2 GeV Gaussian, plus a falling background), deliberately off by −1.5 % in energy scale.
 *     Points = pseudo-data: Poisson draws from the correctly tuned model, fixed seed, error bars ±√N. Ratio strip below.
 *   tune: the energy scale moves from −1.5 % to 0, the stack follows, the ratio flattens, a systematic band appears.
 *   signal: a search region 150–450 GeV appears beside; the window 280–320 GeV is masked, then unmasked; pseudo-data follow the
 *     background-only model; the dashed outline shows "with the effect" (Gaussian bump at 300 GeV, σ = 8 GeV).
 * All numbers are illustrative. The points are the only data-like marks of the page: the surrounding <Figure kind="simulated"> says so.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { approach, clamp, createCanvas2D, gaussian, lerp, mulberry32, smooth } from '../shared/canvas2d';
import { plot } from '../shared/plot';
import { dot, line, rect, txt } from '../common/_draw';
import { makeClock } from './_d2-common';
import { para, setTheme } from './_d1-common';

const STATES = ['reconstruct', 'distribution', 'tune', 'signal'] as const;
type St = (typeof STATES)[number];

// ---- models ----
const M0 = 91;
const S_OFF = -0.015;
const NB1 = 40;
const NB2 = 30;
const NP = 2600;
// pseudo-Voigt table: Breit–Wigner (Γ = 2.5) convolved with a Gaussian (σ = 2), unit area, step 0.1 GeV
const SHAPE: number[] = (() => {
  const G = 2.5;
  const sg = 2;
  const out: number[] = [];
  for (let i = 0; i <= 800; i++) {
    const d = (i - 400) * 0.1;
    let sum = 0;
    for (let j = -150; j <= 150; j++) {
      const u = j * 0.1;
      const bw = G / 2 / (Math.PI * (u * u + (G / 2) ** 2));
      const ga = Math.exp(-((d - u) ** 2) / (2 * sg * sg)) / (sg * Math.sqrt(2 * Math.PI));
      sum += bw * ga * 0.1;
    }
    out.push(sum);
  }
  return out;
})();
const shapeAt = (d: number) => {
  const f = d * 10 + 400;
  if (f < 0 || f >= 800) return 0;
  const i = Math.floor(f);
  return SHAPE[i] + (SHAPE[i + 1] - SHAPE[i]) * (f - i);
};
const bg1 = (x: number) => 30 * Math.exp(-(x - 70) / 45);
const peak = (x: number, s: number) => NP * shapeAt(x - M0 * (1 + s));
const ctl = (x: number, s: number) => bg1(x) + peak(x, s);
const sB1 = (x: number) => 150 * (150 / x) ** 2;
const sB2 = (x: number) => 110 * (150 / x) ** 1.4;
const bump = (x: number) => ((70 * 10) / (8 * Math.sqrt(2 * Math.PI))) * Math.exp(-((x - 300) ** 2) / (2 * 8 * 8));

const rnd = mulberry32(90417);
const gauss = () => gaussian(rnd);
const poisson = (lam: number) => {
  if (lam > 40) return Math.max(0, Math.round(lam + Math.sqrt(lam) * gauss()));
  const L = Math.exp(-lam);
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rnd();
  } while (p > L);
  return k - 1;
};
const DATA1 = Array.from({ length: NB1 }, (_, k) => poisson(ctl(70.5 + k, 0)));
const DATA2 = Array.from({ length: NB2 }, (_, k) =>
  poisson(sB1(150.5 + 10 * k - 0.5 + 5) + sB2(150.5 + 10 * k - 0.5 + 5)),
);
const binX1 = (k: number) => 70 + k + 0.5;
const binX2 = (k: number) => 150 + 10 * k + 5;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    setTheme(ctx);
    const th = ctx.theme;
    const L = (k: string) => ctx.label(k);
    const clk = makeClock(ctx);
    let state: St = 'reconstruct';
    const lv = { recon: 1, p1: 0, ratio: 0, scale: 0, syst: 0, sp: 0, mask: 1, pts2: 0 };
    let sc = S_OFF;
    const tgtOf = (st: St) => ({
      recon: st === 'reconstruct' ? 1 : 0,
      p1: st === 'reconstruct' ? 0 : 1,
      ratio: st === 'distribution' || st === 'tune' ? 1 : st === 'signal' ? 0.35 : 0,
      scale: st === 'tune' ? 1 : st === 'signal' ? 0.35 : 0,
      syst: st === 'signal' ? 1 : 0,
      sp: st === 'signal' ? 1 : 0,
    });

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h } = s;
      clk.tick(s.dt);
      const dt = s.dt;
      const T = tgtOf(state);
      for (const k of Object.keys(T) as (keyof typeof T)[]) lv[k] = approach(lv[k], T[k], dt, 0.3);
      // the energy scale moves in `tune` after a short pause, and stays at 0 afterwards
      const sT = state === 'tune' ? (clk.t > 0.5 ? 0 : S_OFF) : state === 'signal' ? 0 : S_OFF;
      sc = ctx.reducedMotion ? sT : approach(sc, sT, dt, 0.5);
      if (Math.abs(sc - sT) < 2e-5) sc = sT;
      // syst band after the tune
      const systA = lv.syst > 0.02 ? lv.syst : state === 'tune' ? smooth(0, 1, (clk.t - 2.2) / 0.8) : 0;
      const maskT = state === 'signal' && clk.t > 1.4 ? 0 : 1;
      lv.mask = ctx.reducedMotion ? maskT : approach(lv.mask, maskT, dt, 0.35);

      const wide = w >= 640 && w > h * 1.05;
      if (lv.recon > 0.02) reconstruct(g, w, h, lv.recon);
      if (lv.p1 > 0.02) panels(g, w, h, wide, systA);

      // ---------------------------------------------------------------- reconstruct
      function reconstruct(g: CanvasRenderingContext2D, w: number, h: number, a: number) {
        const t = state === 'reconstruct' ? clk.t : 1e3;
        g.save();
        g.globalAlpha = a;
        const f = clamp(Math.min(w, h) / 420, 0.9, 1.6);
        const ev = (x: number, y: number, col: string, k: number, al: number) => {
          dot(g, x, y, 3.2 * f, col, al);
          for (let q = 0; q < 4; q++) {
            const ang = (q / 4) * Math.PI * 2 + k;
            line(g, x, y, x + Math.cos(ang) * 8 * f, y + Math.sin(ang) * 8 * f, col, 1, al * 0.8);
          }
        };
        const Lx = Math.max(24, w * 0.07);
        const rows = [h * 0.28, h * 0.66];
        const cols = [th.accent2, th.fg];
        const labs = ['simEvents', 'recEvents'];
        const boxX = w * 0.35;
        const boxW = w * 0.26;
        const boxY = h * 0.34;
        const boxH = h * 0.28;
        const hx = w * 0.7;
        const hw = w * 0.26;
        const hh = h * 0.16;
        rect(g, boxX, boxY, boxW, boxH, th.fg, 1.2, 0.8 * a, 0.05);
        para(g, L('sameReco'), boxX + boxW / 2, boxY + boxH / 2 - 7, boxW - 12, {
          align: 'center',
          alpha: 0.9 * a,
          lh: 14,
        });
        rows.forEach((y0, r) => {
          // stack of event icons
          for (let i = 0; i < 4; i++)
            for (let j = 0; j < 3; j++) ev(Lx + j * 20 * f - 8, y0 - 26 * f + i * 17 * f, cols[r], i * 3 + j + r, 0.85);
          txt(g, L(labs[r]), Lx - 14, y0 + 52, { color: cols[r], align: 'left', alpha: 0.95 });
          // flow of dots: icon stack → box → histogram
          const yBox = boxY + boxH * (r ? 0.72 : 0.28);
          const yH = r ? h * 0.72 : h * 0.18;
          const N = 14;
          for (let q = 0; q < N; q++) {
            const t0 = 0.3 + q * 0.16;
            const k = clamp((t - t0) / 1.2);
            if (k <= 0) continue;
            let x: number;
            let y: number;
            if (k < 0.5) {
              const u = k / 0.5;
              x = lerp(Lx + 30, boxX, u);
              y = lerp(y0, yBox, u);
            } else {
              const u = (k - 0.5) / 0.5;
              x = lerp(boxX + boxW, hx - 4, u);
              y = lerp(yBox, yH + hh * 0.5, u);
            }
            if (k > 0.45 && k < 0.55) continue; // inside the box
            dot(g, x, y, 1.8, cols[r], k < 1 ? 0.9 : 0);
          }
          // histogram that fills
          const nb = 12;
          const fill = clamp((t - 0.9) / 3.2);
          const baseY = yH + hh;
          line(g, hx, baseY, hx + hw, baseY, th.fg, 1, 0.5);
          line(g, hx, yH, hx, baseY, th.fg, 1, 0.5);
          for (let k = 0; k < nb; k++) {
            const sh = Math.exp(-(((k + 0.5) / nb - 0.45) ** 2) / 0.05) * 0.85 + 0.12;
            const hgt = hh * sh * clamp(fill * 1.4 - (k / nb) * 0.4) * (0.9 + 0.2 * Math.sin(k * 3.1 + r * 2));
            g.save();
            g.globalAlpha = 0.45 * a;
            g.fillStyle = cols[r];
            g.fillRect(hx + (k * hw) / nb + 1, baseY - hgt, hw / nb - 2, hgt);
            g.restore();
          }
          txt(g, L(r ? 'recHist' : 'simHist'), hx + hw / 2, baseY + 14, {
            color: th.fg,
            align: 'center',
            alpha: 0.75 * a,
          });
        });
        g.restore();
      }

      // ---------------------------------------------------------------- distribution / tune / signal
      function panels(g: CanvasRenderingContext2D, w: number, h: number, wide: boolean, systA: number) {
        const sp = lv.sp;
        // on a narrow stage the two panels do not share the height: the control sample gives way to the search region
        const a = wide ? lv.p1 : lv.p1 * (1 - sp);
        const full = wide ? w - 90 : w - 64;
        // control panel rect
        const x1 = wide ? 62 : 52;
        const top = wide ? 34 : 30;
        const stripH = 34;
        const sBar = 46;
        let r1: { x: number; y: number; w: number; h: number };
        let r2: { x: number; y: number; w: number; h: number };
        if (wide) {
          const w1 = lerp(full, w * 0.4, sp);
          r1 = {
            x: x1,
            y: top,
            w: w1,
            h: Math.max(90, h - top - 70 - (stripH + 56) * Math.max(lv.ratio, 0.3) - sBar * Math.max(lv.scale, 0.3)),
          };
          const x2 = r1.x + r1.w + 70;
          r2 = { x: x2, y: top, w: Math.max(60, w - x2 - 22), h: Math.max(90, h - top - 70) };
        } else {
          const avail = h - top - 50;
          const h1 = avail - (stripH + 50) * Math.max(lv.ratio, 0.25) - sBar * Math.max(lv.scale, 0.25);
          r1 = { x: x1, y: top, w: full, h: Math.max(70, h1) };
          r2 = { x: x1, y: top, w: full, h: Math.max(70, avail) };
        }
        if (wide || a > 0.03) {
          const prog = state === 'distribution' ? smooth(0, 1, clk.t / 1) : 1;
          const ymax1 = 460;
          const pl = plot(
            g,
            ctx,
            r1,
            { min: 70, max: 110, label: wide || sp < 0.5 ? L('mass') : undefined },
            { min: 0, max: ymax1, label: L('events'), ticks: [0, 200, 400].map((v) => ({ v, label: String(v) })) },
          );
          g.save();
          g.globalAlpha = a;
          pl.axes();
          stackBars(
            g,
            pl,
            NB1,
            binX1,
            (x) => bg1(x),
            (x) => peak(x, sc),
            prog * a,
          );
          // systematic band
          if (systA > 0.02) {
            for (let k = 0; k < NB1; k++) {
              const x = binX1(k);
              const tot = ctl(x, sc);
              const x0 = pl.X(70 + k);
              const x1b = pl.X(71 + k);
              g.save();
              g.globalAlpha = 0.18 * systA * a;
              g.fillStyle = th.fg;
              g.fillRect(x0, pl.Y(tot * 1.04), x1b - x0, pl.Y(tot * 0.96) - pl.Y(tot * 1.04));
              g.restore();
            }
            txt(g, L('syst'), pl.X(96), wide ? pl.Y(ctl(93.2, 0) * 0.78) : pl.Y(330), {
              color: th.fg,
              alpha: 0.75 * systA * a,
              align: 'left',
            });
          }
          // pseudo-data
          const pa = state === 'distribution' ? smooth(0.7, 1.3, clk.t) : 1;
          pts(g, pl, NB1, binX1, DATA1, pa * a);
          // direct labels
          txt(g, L('knownPeak'), pl.X(95), pl.Y(wide ? 260 : 420), { color: th.accent, alpha: 0.9 * a, align: 'left' });
          txt(g, L('background'), pl.X(101), pl.Y(bg1(100) + 70), { color: th.fg, alpha: 0.75 * a, align: 'left' });
          dot(g, pl.X(71), pl.Y(300), 2.6, th.fg, pa * a);
          txt(g, L('pseudoData'), pl.X(72), pl.Y(300), { color: th.fg, alpha: 0.85 * pa * a, align: 'left' });
          if (sp < 0.5 || wide)
            txt(g, L('control'), r1.x + r1.w, r1.y - 14, { color: th.fg, alpha: 0.7 * a, align: 'right' });
          g.restore();

          // ratio strip
          const ra = lv.ratio * a;
          if (ra > 0.02 && (wide || sp < 0.9)) {
            const rr = { x: r1.x, y: r1.y + r1.h + (wide ? 56 : 50), w: r1.w, h: stripH };
            const pr = plot(
              g,
              ctx,
              rr,
              { min: 70, max: 110 },
              {
                min: 0.7,
                max: 1.3,
                ticks: [
                  { v: 0.8, label: '0.8' },
                  { v: 1, label: '1' },
                  { v: 1.2, label: '1.2' },
                ],
              },
            );
            g.save();
            g.globalAlpha = ra;
            pr.axes();
            pr.hline(1, { alpha: 0.7 });
            for (let k = 0; k < NB1; k++) {
              const sim = ctl(binX1(k), sc);
              const rv = DATA1[k] / sim;
              const er = Math.sqrt(Math.max(DATA1[k], 1)) / sim;
              const xx = pr.X(binX1(k));
              line(g, xx, pr.Y(Math.min(1.3, rv + er)), xx, pr.Y(Math.max(0.7, rv - er)), th.fg, 1, 0.7);
              dot(g, xx, pr.Y(clamp(rv, 0.7, 1.3)), 1.8, th.fg, 0.9);
            }
            txt(g, L('ratio'), rr.x + 4, rr.y - (wide ? 5 : 9), { color: th.fg, alpha: 0.75, align: 'left' });
            g.restore();
          }
          // energy-scale bar
          const sa = lv.scale * a;
          if (sa > 0.02 && (wide || sp < 0.9)) {
            const by = r1.y + r1.h + (wide ? 56 : 50) + stripH + (wide ? 44 : 40);
            const bx0 = r1.x + 80;
            const bx1 = r1.x + Math.min(r1.w, 320) - 10;
            const bX = (v: number) => lerp(bx0, bx1, (v + 0.03) / 0.06);
            g.save();
            g.globalAlpha = sa;
            line(g, bx0, by, bx1, by, th.fg, 1, 0.6);
            [-0.03, 0, 0.03].forEach((v) => {
              line(g, bX(v), by - 4, bX(v), by + 4, th.fg, 1, 0.6);
              txt(g, `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v * 100)} %`, bX(v), by + 14, {
                mono: true,
                color: th.fg,
                align: 'center',
                alpha: 0.7,
              });
            });
            txt(g, L('energyScale'), r1.x, by, { color: th.fg, alpha: 0.85, align: 'left' });
            dot(g, bX(sc), by, 4.5, th.accent, 1);
            g.restore();
          }
        }

        // search region
        if (sp > 0.02) {
          const ymax2 = 270;
          const p2 = plot(
            g,
            ctx,
            r2,
            { min: 150, max: 450, label: L('mass') },
            { min: 0, max: ymax2, label: L('events'), ticks: [0, 100, 200].map((v) => ({ v, label: String(v) })) },
          );
          g.save();
          g.globalAlpha = sp;
          p2.axes();
          stackBars(g, p2, NB2, binX2, sB1, sB2, sp, true);
          // window
          const wx0 = p2.X(280);
          const wx1 = p2.X(320);
          g.save();
          g.globalAlpha = 0.1 * sp;
          g.fillStyle = th.accent2;
          g.fillRect(wx0, r2.y, wx1 - wx0, r2.h);
          g.restore();
          line(g, wx0, r2.y, wx0, r2.y + r2.h, th.accent2, 1, 0.6 * sp, [3, 3]);
          line(g, wx1, r2.y, wx1, r2.y + r2.h, th.accent2, 1, 0.6 * sp, [3, 3]);
          txt(g, L('window'), (wx0 + wx1) / 2, r2.y - 8, { color: th.accent2, align: 'center', alpha: 0.9 * sp });
          // with the effect: dashed outline
          g.save();
          g.globalAlpha = 0.9 * sp * (1 - lv.mask);
          g.strokeStyle = th.accent2;
          g.lineWidth = 1.5;
          g.setLineDash([5, 3]);
          g.beginPath();
          for (let k = 0; k < NB2; k++) {
            const x = binX2(k);
            const yv = p2.Y(sB1(x) + sB2(x) + bump(x));
            const xa = p2.X(150 + 10 * k);
            const xb = p2.X(160 + 10 * k);
            if (k) g.lineTo(xa, yv);
            else g.moveTo(xa, yv);
            g.lineTo(xb, yv);
          }
          g.stroke();
          g.restore();
          // pseudo-data (hidden in the window until the mask lifts)
          for (let k = 0; k < NB2; k++) {
            const x = binX2(k);
            const inWin = x > 280 && x < 320;
            const al = sp * (inWin ? 1 - lv.mask : 1);
            if (al < 0.02) continue;
            const n = DATA2[k];
            const xx = p2.X(x);
            line(
              g,
              xx,
              p2.Y(n + Math.sqrt(Math.max(n, 1))),
              xx,
              p2.Y(Math.max(0, n - Math.sqrt(Math.max(n, 1)))),
              th.fg,
              1,
              0.75 * al,
            );
            dot(g, xx, p2.Y(n), 2.4, th.fg, al);
          }
          // grey mask over the window
          if (lv.mask > 0.02) {
            g.save();
            g.globalAlpha = 0.5 * lv.mask * sp;
            g.fillStyle = th.fg;
            g.fillRect(wx0, r2.y, wx1 - wx0, r2.h);
            g.restore();
          }
          g.restore();
          const tx = wx1 + 8;
          const tw = Math.max(70, r2.x + r2.w - tx);
          if (lv.mask > 0.3) para(g, L('hidden'), tx, r2.y + 14, tw, { alpha: 0.8 * lv.mask * sp, lh: 14 });
          else {
            para(g, L('withoutEffect'), tx, r2.y + 14, tw, { alpha: 0.85 * (1 - lv.mask) * sp, lh: 14 });
            para(g, L('withEffect'), tx, r2.y + 50, tw, { alpha: 0.9 * (1 - lv.mask) * sp, lh: 14, color: th.accent2 });
          }
          txt(g, L('search'), r2.x + r2.w, r2.y - 22, { color: th.fg, alpha: 0.7 * sp, align: 'right' });
        }
      }

      function stackBars(
        g: CanvasRenderingContext2D,
        pl: ReturnType<typeof plot>,
        nb: number,
        bx: (k: number) => number,
        lo: (x: number) => number,
        hi: (x: number) => number,
        a: number,
        second = false,
      ) {
        const x0 = pl.X(pl.rect.x >= 0 ? (second ? 150 : 70) : 0);
        void x0;
        const lo0 = second ? 150 : 70;
        const wbin = second ? 10 : 1;
        for (let k = 0; k < nb; k++) {
          const x = bx(k);
          const v1 = lo(x) * a;
          const v2 = hi(x) * a;
          const xa = pl.X(lo0 + wbin * k);
          const xb = pl.X(lo0 + wbin * (k + 1));
          g.save();
          g.fillStyle = th.fg;
          g.globalAlpha = 0.2;
          g.fillRect(xa, pl.Y(v1), xb - xa, pl.Y(0) - pl.Y(v1));
          g.fillStyle = th.accent;
          g.globalAlpha = 0.35;
          g.fillRect(xa, pl.Y(v1 + v2), xb - xa, pl.Y(v1) - pl.Y(v1 + v2));
          g.restore();
        }
        // outline of the total
        g.save();
        g.strokeStyle = th.accent;
        g.globalAlpha = 0.85 * Math.min(1, a * 2);
        g.lineWidth = 1.2;
        g.beginPath();
        for (let k = 0; k < nb; k++) {
          const x = bx(k);
          const yv = pl.Y((lo(x) + hi(x)) * a);
          const xa = pl.X(lo0 + wbin * k);
          const xb = pl.X(lo0 + wbin * (k + 1));
          if (k) g.lineTo(xa, yv);
          else g.moveTo(xa, yv);
          g.lineTo(xb, yv);
        }
        g.stroke();
        g.restore();
      }

      function pts(
        g: CanvasRenderingContext2D,
        pl: ReturnType<typeof plot>,
        nb: number,
        bx: (k: number) => number,
        data: number[],
        a: number,
      ) {
        if (a < 0.02) return;
        for (let k = 0; k < nb; k++) {
          const n = data[k];
          const xx = pl.X(bx(k));
          const e = Math.sqrt(Math.max(n, 1));
          line(g, xx, pl.Y(n + e), xx, pl.Y(Math.max(0, n - e)), th.fg, 1, 0.75 * a);
          dot(g, xx, pl.Y(n), 2.4, th.fg, a);
        }
      }
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = (STATES as readonly string[]).includes(st) ? (st as St) : 'reconstruct';
        clk.reset();
        if (o.immediate || ctx.reducedMotion) {
          clk.finish();
          Object.assign(lv, tgtOf(state), { mask: state === 'signal' ? 0 : 1 });
          sc = state === 'reconstruct' || state === 'distribution' ? S_OFF : 0;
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
