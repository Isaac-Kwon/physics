/**
 * hi.stopping — Canvas2D, self-timed (each state plays from the approach: works in steps and scrub mode, ~6.5 s, final frame held).
 * Top: side view of a central collision (beam axis horizontal): the nuclei approach at constant speed, meet at u = 0.5, and
 * what happens next depends on the energy. Bottom: the net-baryon rapidity distribution dN_B/dy, the quantity that tells
 * transparent from stopped (it starts at the two beam rapidities in both states).
 *
 * transparent (√s_NN ≈ 5 TeV, γ ≈ 2700): the pancakes (blue dots = net baryons, Woods–Saxon positions) pass through each other
 *   and keep going at ±c; the hot central matter (dot colour = temperature, inferno) carries almost no net baryon number.
 *   dN_B/dy keeps its two peaks at large |y| and a valley at y = 0.
 * stopped (√s_NN ≈ 4.5 GeV, γ ≈ 2.4): thick nuclei (14 fm/γ ≈ 6 fm) decelerate and pile up in the centre; the matter is cooler
 *   and baryon-rich. dN_B/dy turns into a single peak at y = 0.
 * Both distributions have equal area (net baryon number is conserved). Schematic shapes (Gaussians), no data.
 */
import { interpolateInferno } from 'd3';
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { clamp, createCanvas2D, gaussian, lerp, mulberry32, smooth } from '../shared/canvas2d';
import { plot } from '../shared/plot';
import { arrow, label } from './_s2-draw';
import { sampleNucleus } from './_s2-nuclei';

const STATES = ['transparent', 'stopped'] as const;
const DUR = 6.5; // s for the whole sequence
const U_HIT = 0.5; // the nuclei meet
const Z0 = 13; // starting distance of each nucleus centre (picture units, fm)

const gauss = (y: number, mu: number, s: number) => Math.exp(-0.5 * ((y - mu) / s) ** 2) / (s * Math.sqrt(2 * Math.PI));

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const lab = ctx.label;
    const dark = th.mode !== 'light';
    const BARYON = dark ? '#6fa8ff' : '#2563c9';
    // inferno: the pale-yellow end vanishes on a light ground
    const tColor = (tt: number) => interpolateInferno((dark ? 0.45 : 0.4) + (dark ? 0.52 : 0.45) * Math.pow(clamp((tt - 0.7) / 2.7), 0.7));
    const rnd = mulberry32(31);

    const nA = sampleNucleus(11);
    const nB = sampleNucleus(29);
    const baryons = [...nA.map((n) => ({ n, side: -1 })), ...nB.map((n) => ({ n, side: 1 }))].map(({ n, side }) => ({
      x: n.x,
      zJit: (rnd() - 0.5) * 0.35,
      zThick: n.z / 2.4, // Lorentz-contracted at gamma = 2.4 (the stopped case)
      side,
      zStop: gaussian(rnd) * 2.4,
      xStop: n.x * 0.62,
    }));
    const nM = Math.round(520 * ctx.quality);
    const matter = Array.from({ length: nM }, () => {
      const rho = Math.sqrt(rnd());
      const ph = 2 * Math.PI * rnd();
      return { rz: rho * Math.cos(ph), rx: rho * Math.sin(ph), rho };
    });

    let stopped = false;
    let ts = 1e3; // seconds since the state was entered (1e3 = final frame)
    // The first state is applied immediately at mount, which would show its final frame; replay it once the figure is on screen.
    let replay = !ctx.reducedMotion;
    const c = createCanvas2D(ctx, draw);

    function draw(g: CanvasRenderingContext2D, s: { w: number; h: number; dt: number }) {
      const { w, h } = s;
      // dt = 0 frames (first tick, resize, repaint off-screen) never fast-forward the sequence
      if (ctx.reducedMotion) ts = 1e3;
      else ts += s.dt;
      c.animate = ts < DUR && !ctx.reducedMotion;
      const u = clamp(ts / DUR);
      const e = smooth(0.46, 0.9, u); // after-collision development (stopping)
      const gm = smooth(U_HIT, U_HIT + 0.25, u); // matter appears
      const es = stopped ? e : 0;

      const compact = h < 340;
      const picH = h * (compact ? 0.5 : 0.56);
      const cy = picH / 2 + 22;
      const cx = w / 2;
      const sc = Math.min((w - 40) / 38, (picH - 60) / 16.5);

      // beam axis
      g.strokeStyle = th.fg;
      g.globalAlpha = 0.18;
      g.setLineDash([4, 5]);
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(10, cy);
      g.lineTo(w - 10, cy);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;

      // central matter: colour = temperature (T/Tc about 2.4 when transparent, 1.0 when stopped), only after the collision
      if (gm > 0.01) {
        const Tm = lerp(3.0, stopped ? 1.0 : 2.4, smooth(U_HIT, 1, u));
        const az = lerp(0.6, stopped ? 4.2 : 7.5, gm) * sc;
        const ax = lerp(0.6, stopped ? 4.6 : 5.2, gm) * sc;
        const dr = clamp(0.13 * sc, 1.1, 1.6);
        for (const p of matter) {
          g.fillStyle = tColor(Tm * (1.2 - 0.2 * p.rho * p.rho));
          g.globalAlpha = 0.85 * gm;
          g.beginPath();
          g.arc(cx + p.rz * az, cy - p.rx * ax, dr, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
      }

      // baryons: constant-speed approach, then pass through (transparent) or decelerate and pile up (stopped)
      const dB = clamp(0.2 * sc, 1.3, 2.2);
      g.fillStyle = BARYON;
      g.globalAlpha = 0.9;
      g.beginPath();
      // nucleus centre; the one that starts on the left (start = -1) moves right
      const zc = (start: number, uu: number) => start * (Z0 - 2 * Z0 * uu);
      for (const b of baryons) {
        const off = stopped ? b.zThick : b.zJit;
        const zFree = zc(b.side, Math.min(u, stopped ? 0.46 : 1)) + off;
        const z = stopped ? lerp(zFree, b.zStop, es) : zFree;
        const x = lerp(b.x, b.xStop, es);
        const px = cx + z * sc;
        const py = cy - x * sc;
        g.moveTo(px + dB, py);
        g.arc(px, py, dB, 0, Math.PI * 2);
      }
      g.fill();
      g.globalAlpha = 1;

      // velocity arrows follow each nucleus while it keeps going (the stopped nuclei lose theirs)
      if (!compact) {
        const aA = stopped ? 1 - smooth(0.4, 0.55, u) : 1;
        for (const start of [-1, 1]) {
          const zz = zc(start, Math.min(u, stopped ? 0.46 : 1));
          const dir = -start;
          const x0 = cx + zz * sc + dir * 10;
          arrow(g, x0, cy - 8.4 * sc, x0 + dir * 28, cy - 8.4 * sc, th.fg, 1.2, aA);
        }
      }

      // labels
      const aAfter = smooth(0.62, 0.8, u);
      const a0 = stopped ? 0 : aAfter;
      const a1 = stopped ? aAfter : 0;
      const phase = u < U_HIT - 0.04 ? 'phase.before' : u < 0.62 ? 'phase.collide' : 'phase.after';
      label(g, lab(phase), cx, picH + 12, th.fg, { align: 'center', alpha: 0.8, mono: true });
      label(g, lab('t.baryons'), compact ? cx : cx - Z0 * sc, cy + 8.3 * sc + (compact ? 14 : 26), BARYON, { align: 'center', alpha: a0 * 0.95 });
      if (!compact) label(g, lab('t.baryons'), cx + Z0 * sc, cy + 8.3 * sc + 26, BARYON, { align: 'center', alpha: a0 * 0.95 });
      label(g, lab('t.matter'), cx, cy - 5.2 * sc - 8, th.fg, { align: 'center', alpha: a0 * 0.9 });
      label(g, lab('s.baryons'), cx, cy + 6.2 * sc + 16, BARYON, { align: 'center', alpha: a1 * 0.95 });
      label(g, lab('s.matter'), cx, cy - 4.8 * sc - 8, th.fg, { align: 'center', alpha: a1 * 0.9 });
      const k0 = stopped ? 0 : 1;
      const k1 = stopped ? 1 : 0;
      label(g, lab('t.title'), 16, 24, th.fg, { alpha: k0 * 0.95 });
      label(g, lab('s.title'), 16, 24, th.fg, { alpha: k1 * 0.95 });
      label(g, lab('t.energy'), w - 16, 24, th.fg, { mono: true, align: 'right', alpha: k0 * 0.9 });
      label(g, lab('s.energy'), w - 16, 24, th.fg, { mono: true, align: 'right', alpha: k1 * 0.9 });
      if (!compact) label(g, lab('t.thick'), w - 16, 40, th.fg, { mono: true, align: 'right', alpha: k0 * 0.6 });
      if (!compact) label(g, lab('s.thick'), w - 16, 40, th.fg, { mono: true, align: 'right', alpha: k1 * 0.6 });
      // keys
      if (!compact) {
        g.fillStyle = BARYON;
        g.beginPath();
        g.arc(20, 44, 3, 0, Math.PI * 2);
        g.fill();
        label(g, lab('keyBaryon'), 30, 48, th.fg, { alpha: 0.75 });
        g.fillStyle = tColor(2);
        g.beginPath();
        g.arc(20, 60, 3, 0, Math.PI * 2);
        g.fill();
        label(g, lab('keyNew'), 30, 64, th.fg, { alpha: 0.75 });
      }

      // ---- net-baryon rapidity distribution ----
      const py0 = picH + 40;
      const ph = Math.max(50, h - py0 - 40);
      const pl = plot(g, ctx, { x: 56, y: py0, w: Math.max(80, w - 56 - 24), h: ph }, {
        min: -1,
        max: 1,
        label: lab('xlabel'),
        ticks: [
          { v: -1, label: '$-y_b$' },
          { v: 0, label: '0' },
          { v: 1, label: '$+y_b$' },
        ],
      }, {
        min: 0,
        max: 1.45,
        label: lab('ylabel'),
        ticks: [{ v: 0, label: '0' }],
      });
      pl.axes();
      const dens = (y: number) => (1 - es) * (0.5 * gauss(y, -0.72, 0.2) + 0.5 * gauss(y, 0.72, 0.2)) + es * gauss(y, 0, 0.32);
      // area under curve is the same in both states: fill lightly to show it
      pl.band(() => 0, dens, BARYON, 0.18);
      pl.curve(dens, { color: BARYON, width: 1.8 }, 240);
      if (!compact) pl.text(1, 1.3, lab('area'), { align: 'right', alpha: 0.7 });
    }

    return {
      setState(state: string, opts: SetStateOptions) {
        stopped = state === 'stopped';
        if (!opts.immediate) replay = false;
        ts = opts.immediate || ctx.reducedMotion ? 1e3 : 0;
        c.animate = ts < DUR;
        c.invalidate();
      },
      resize: c.resize,
      setActive(a: boolean) {
        if (a && replay) {
          replay = false;
          ts = 0;
          c.animate = true;
        }
        c.setActive(a);
      },
      dispose: c.dispose,
    };
  },
};
export default mod;
