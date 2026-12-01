/**
 * imp.pet — how a PET scanner turns the positron into a picture (schematic, transverse slice, not to scale for the
 * positron range).
 *   annihilation: a tracer nucleus emits a positron; it travels about a millimetre (drawn longer), meets an electron
 *                 and both vanish into two 511 keV photons going in opposite directions. Repeats with new angles.
 *   coincidence:  a ring of detector blocks, each a row of scintillator crystals read by photosensors. Two crystals
 *                 firing within a few nanoseconds = one annihilation somewhere on the line between their centres (the
 *                 line of response). The scanner knows only which crystal fired, so every line it draws joins two
 *                 crystal centres — not the exact points where the photons hit. A photon whose partner escaped the
 *                 ring is not used.
 *   image:        many lines from many decays, each between two crystal centres; where they cross, the tracer is
 *                 concentrated (two spots, one larger).
 *   tof:          time of flight: the difference in arrival times places the annihilation along the line to within
 *                 Δx = cΔt/2 — with Δt = 400 ps, about 6 cm. Each event becomes a short segment, not a whole line.
 * Ring: 76 cm across (a whole-body bore), 48 blocks of 4 crystals (fewer, wider crystals than a real scanner, so they
 * can be seen). Under reduced motion each state shows its end frame.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { createCanvas2D, gaussian, mulberry32 } from '../shared/canvas2d';
import { PET } from '../../data/impact';
import { arrow, dot, isState, lightOp, line, makeClock, ring, txt, wrapTxt } from './_common';

const STATES = ['annihilation', 'coincidence', 'image', 'tof'] as const;
type St = (typeof STATES)[number];
const RING_CM = 38; // radius
const BLOCKS = 48;
const CRYS = 4; // crystals per block (drawn; a real block has many more, smaller ones)
const FILL = 0.86; // share of a block's angle taken by crystals; the rest is the gap to the next block
const CRYS_SPAN = FILL / CRYS; // one crystal, in units of a block's angle
// tracer spots (cm, slice coordinates) and relative activity
const SPOTS = [
  { x: -7, y: -5, s: 1.6, wgt: 0.62 },
  { x: 8, y: 6, s: 1.0, wgt: 0.38 },
];

interface Ev {
  x: number;
  y: number;
  a: number; // photon direction
  dt: number; // TOF measurement error, cm along the line
  ca?: number; // crystals the two photons hit (index around the ring)
  cb?: number;
}

const TAU = Math.PI * 2;
// which crystal a photon reaching the ring at (x, y) lands in; a hit in a gap goes to the nearer crystal
const crystalOf = (x: number, y: number) => {
  const u = (((Math.atan2(y, x) + TAU) % TAU) / TAU) * BLOCKS;
  let i = Math.floor(u) % BLOCKS;
  const f = u - Math.floor(u);
  let j: number;
  if (f < FILL) j = Math.min(CRYS - 1, Math.floor(f / CRYS_SPAN));
  else if (f - FILL < (1 - FILL) / 2) j = CRYS - 1;
  else {
    i = (i + 1) % BLOCKS;
    j = 0;
  }
  return i * CRYS + j;
};
// angle of a crystal's centre
const crystalAngle = (c: number) => ((Math.floor(c / CRYS) + ((c % CRYS) + 0.5) * CRYS_SPAN) / BLOCKS) * TAU;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const clk = makeClock(ctx);
    let state: St = 'annihilation';
    const rnd = mulberry32(511);
    const tofSigmaCm = (PET.C_CM_PER_PS * PET.TOF_PS) / 2 / 2.355; // FWHM → σ
    const makeEv = (): Ev => {
      const sp = rnd() < SPOTS[0].wgt ? SPOTS[0] : SPOTS[1];
      // a few events from a faint background inside the body
      if (rnd() < 0.18) {
        const rr = 16 * Math.sqrt(rnd());
        const th0 = rnd() * Math.PI * 2;
        return { x: rr * Math.cos(th0), y: 0.8 * rr * Math.sin(th0), a: rnd() * Math.PI, dt: gaussian(rnd) * tofSigmaCm };
      }
      return { x: sp.x + gaussian(rnd) * sp.s, y: sp.y + gaussian(rnd) * sp.s, a: rnd() * Math.PI, dt: gaussian(rnd) * tofSigmaCm };
    };
    const events: Ev[] = Array.from({ length: Math.round(420 * Math.max(0.5, ctx.quality)) }, makeEv);
    // where a line from (x, y) at angle a meets the ring: the two crossing points
    const chord = (e: Ev): [number, number, number, number] => {
      const dx = Math.cos(e.a);
      const dy = Math.sin(e.a);
      const b = e.x * dx + e.y * dy;
      const cc = e.x * e.x + e.y * e.y - RING_CM * RING_CM;
      const s = Math.sqrt(b * b - cc);
      const t1 = -b + s;
      const t2 = -b - s;
      return [e.x + t1 * dx, e.y + t1 * dy, e.x + t2 * dx, e.y + t2 * dy];
    };
    // the line the scanner draws for an event: from crystal centre to crystal centre
    const hitCrystals = (e: Ev): [number, number] => {
      if (e.ca === undefined || e.cb === undefined) {
        const [ax, ay, bx, by] = chord(e);
        e.ca = crystalOf(ax, ay);
        e.cb = crystalOf(bx, by);
      }
      return [e.ca, e.cb];
    };
    for (const e of events) hitCrystals(e);
    let tRun = 0;

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      if (!ctx.reducedMotion) tRun += dt;
      const narrow = w < 640;
      const R = narrow ? Math.min(w * 0.4, h * 0.33) : Math.min(w * 0.34, h * 0.4);
      const cx = narrow ? w / 2 : Math.min(w * 0.4, R + 70);
      const cy = narrow ? h - R - 22 : h / 2;
      const k = R / RING_CM;
      const P = (x: number, y: number): [number, number] => [cx + x * k, cy - y * k];
      // crystal centres sit in the middle of the drawn ring band (radius R + 4 px)
      const rc = (R + 4) / k;
      const C = (c: number): [number, number] => [rc * Math.cos(crystalAngle(c)), rc * Math.sin(crystalAngle(c))];
      const fired = new Set<number>(); // crystals in a coincidence
      const firedSingle = new Set<number>(); // a crystal hit by a photon without partner
      const lx = narrow ? 12 : cx + R + 36; // legend column
      const ly = narrow ? 18 : cy - R * 0.6;
      const legW = Math.max(120, w - lx - 12);
      let legY = ly;
      const leg = (str: string, o: { color: string; alpha: number; mono?: boolean }) => {
        legY = wrapTxt(g, str, lx, legY, legW, { ...o, lineH: 17 }) + 3;
      };

      // body outline (ellipse) and the spots (true activity, faint)
      g.save();
      g.strokeStyle = th.fg;
      g.globalAlpha = 0.35;
      g.lineWidth = 1;
      g.beginPath();
      g.ellipse(cx, cy, 18 * k, 14 * k, 0, 0, Math.PI * 2);
      g.stroke();
      g.restore();

      const op = lightOp(th);
      if (state === 'annihilation') {
        // one decay every 2.4 s, new angle each time
        const period = 2.4;
        const cyc = ctx.reducedMotion ? 0 : Math.floor(tRun / period);
        const u = ctx.reducedMotion ? 0.8 : (tRun % period) / period;
        const r2 = mulberry32(100 + cyc);
        const a = r2() * Math.PI;
        const sp = SPOTS[0];
        const [nx, ny] = P(sp.x, sp.y);
        // positron path: a short kinked track, drawn ~20× too long so it is visible
        const pa = r2() * Math.PI * 2;
        const lenPx = 22;
        const ex = nx + Math.cos(pa) * lenPx;
        const ey = ny + Math.sin(pa) * lenPx;
        const mx = nx + Math.cos(pa + 0.5) * lenPx * 0.55;
        const my = ny + Math.sin(pa + 0.5) * lenPx * 0.55;
        dot(g, nx, ny, 3.2, th.fg, 0.9);
        const up = Math.min(1, u / 0.25);
        line(g, nx, ny, nx + (mx - nx) * Math.min(1, up * 2), ny + (my - ny) * Math.min(1, up * 2), th.accent2, 1.3, 0.95);
        if (up > 0.5) line(g, mx, my, mx + (ex - mx) * (up - 0.5) * 2, my + (ey - my) * (up - 0.5) * 2, th.accent2, 1.3, 0.95);
        if (u > 0.25) {
          const v = Math.min(1, (u - 0.25) / 0.6);
          const d = v * R * 1.05;
          g.save();
          g.globalCompositeOperation = op;
          dot(g, ex, ey, 5 * (1 - v) + 1.5, th.accent, dark ? 0.8 : 0.9);
          g.restore();
          arrow(g, ex, ey, ex + Math.cos(a) * d, ey - Math.sin(a) * d, th.accent, 1.4, 0.95, 7);
          arrow(g, ex, ey, ex - Math.cos(a) * d, ey + Math.sin(a) * d, th.accent, 1.4, 0.95, 7);
        }
        txt(g, L('nucleus'), nx - 8, ny + 16, { color: th.fg, align: 'right', alpha: 0.85 });
        leg(L('positron'), { color: th.accent2, alpha: 0.95 });
        leg(L('photons'), { color: th.accent, alpha: 0.95 });
        leg(L('notToScale'), { color: th.fg, alpha: 0.6 });
      } else if (state === 'coincidence') {
        // two events: one coincidence, one single (partner leaves the ring through the open end — drawn as a miss)
        const e: Ev = { x: SPOTS[0].x, y: SPOTS[0].y, a: 0.5, dt: 0 };
        const [ax, ay, bx, by] = chord(e);
        const q = clk.p(0.1, 0.9);
        const [sx, sy] = P(e.x, e.y);
        const [pax, pay] = P(ax, ay);
        const [pbx, pby] = P(bx, by);
        line(g, sx, sy, sx + (pax - sx) * q, sy + (pay - sy) * q, th.accent, 1.4, 0.95);
        line(g, sx, sy, sx + (pbx - sx) * q, sy + (pby - sy) * q, th.accent, 1.4, 0.95);
        dot(g, sx, sy, 3, th.accent, 1);
        const b = clk.p(1.0, 0.6);
        if (q >= 1) {
          // the line of response joins the centres of the two crystals that fired, not the photons' exact hits
          const [ca, cb] = hitCrystals(e);
          fired.add(ca);
          fired.add(cb);
          const [lax, lay] = P(...C(ca));
          const [lbx, lby] = P(...C(cb));
          line(g, lax, lay, lbx, lby, th.fg, 1, 0.75 * b, [4, 4]);
          dot(g, lax, lay, 2.4, th.fg, b);
          dot(g, lbx, lby, 2.4, th.fg, b);
        }
        leg(L('lor'), { color: th.fg, alpha: 0.95 * b });
        leg(L('window'), { color: th.fg, alpha: 0.7 * b });
        // a single
        const e2: Ev = { x: SPOTS[1].x, y: SPOTS[1].y, a: 2.2, dt: 0 };
        const [cx2, cy2] = chord(e2);
        const q2 = clk.p(1.6, 0.8);
        const [s2x, s2y] = P(e2.x, e2.y);
        const [p2x, p2y] = P(cx2, cy2);
        if (q2 > 0) {
          line(g, s2x, s2y, s2x + (p2x - s2x) * q2, s2y + (p2y - s2y) * q2, th.accent2, 1.2, 0.9);
          dot(g, s2x, s2y, 2.6, th.accent2, 1);
          if (q2 >= 1) firedSingle.add(crystalOf(cx2, cy2));
          leg(L('single'), { color: th.accent2, alpha: 0.95 * clk.p(2.4, 0.5) });
        }
      } else {
        const tof = state === 'tof';
        const shown = Math.round(events.length * clk.p(0.1, 2.2));
        g.save();
        g.globalCompositeOperation = op;
        for (let i = 0; i < shown; i++) {
          const e = events[i];
          const [ca, cb] = hitCrystals(e);
          const [ax, ay] = C(ca);
          const [bx, by] = C(cb);
          if (tof) {
            // the segment lies on the crystal-to-crystal line, around where the timing puts the annihilation
            const len = Math.hypot(bx - ax, by - ay);
            const dx = (bx - ax) / len;
            const dy = (by - ay) / len;
            const half = 3; // cm: ±FWHM/2 drawn as the segment
            const s0 = (e.x - ax) * dx + (e.y - ay) * dy + e.dt;
            const [p1x, p1y] = P(ax + (s0 - half) * dx, ay + (s0 - half) * dy);
            const [p2x, p2y] = P(ax + (s0 + half) * dx, ay + (s0 + half) * dy);
            line(g, p1x, p1y, p2x, p2y, th.accent, 1.2, dark ? 0.35 : 0.4);
          } else {
            const [pax, pay] = P(ax, ay);
            const [pbx, pby] = P(bx, by);
            line(g, pax, pay, pbx, pby, th.accent, 1, dark ? 0.05 : 0.06);
          }
        }
        g.restore();
        const b = clk.p(2.0, 0.6);
        if (!tof) {
          leg(L('crossings'), { color: th.fg, alpha: 0.95 * b });
          leg(`${ctx.formatNumber(events.length)} ${L('events')}`, { color: th.fg, alpha: 0.7 * b });
        } else {
          leg(L('tofTitle'), { color: th.fg, alpha: 0.95 });
          leg(`Δt = ${ctx.formatNumber(PET.TOF_PS)} ps → Δx ≈ ${ctx.formatNumber((PET.C_CM_PER_PS * PET.TOF_PS) / 2)} cm`, { mono: true, color: th.accent, alpha: 0.95 });
          leg(L('tofNote'), { color: th.fg, alpha: 0.7 * b });
        }
      }

      // detector ring: blocks, each a row of crystals with a hairline between them
      const gapC = CRYS_SPAN * 0.1;
      for (let c = 0; c < BLOCKS * CRYS; c++) {
        const i = Math.floor(c / CRYS);
        const j = c % CRYS;
        const a0 = ((i + j * CRYS_SPAN + gapC / 2) / BLOCKS) * TAU;
        const a1 = ((i + (j + 1) * CRYS_SPAN - gapC / 2) / BLOCKS) * TAU;
        const single = firedSingle.has(c);
        const hit = single || fired.has(c);
        g.save();
        g.strokeStyle = hit ? (single ? th.accent2 : th.accent) : th.fg;
        g.globalAlpha = hit ? 1 : 0.4;
        g.lineWidth = hit ? 8 : 6;
        g.beginPath();
        // angle in canvas space is mirrored in y
        g.arc(cx, cy, R + 4, -a1, -a0);
        g.stroke();
        g.restore();
      }
      ring(g, cx, cy, R + 9, th.fg, 1, 0.15);
      // scale bar 10 cm
      const sbx = cx - R;
      const sby = cy + R + 26;
      if (sby < h - 6) {
        line(g, sbx, sby, sbx + 10 * k, sby, th.fg, 1.2, 0.7);
        txt(g, '10 cm', sbx + 10 * k + 6, sby, { mono: true, color: th.fg, alpha: 0.7 });
      }
      if (!narrow) txt(g, L('ringLabel'), cx, cy - R - 22, { color: th.fg, align: 'center', alpha: 0.7 });
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'annihilation');
        clk.reset();
        tRun = 0;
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
