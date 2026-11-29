/**
 * obs.probe — T1, steps. "To observe is to interact."
 *   kick:     close-up of one atom. A positive charged particle passes at impact distance b; the electron receives the
 *             transverse impulse, which builds up as f(x) = ½(1 + x/√(x²+b²)) (Coulomb field integrated along the straight
 *             path; the longitudinal part cancels). The arrow is Δp, perpendicular to the path.
 *   charged:  a slab of matter, lane 1: a charged particle crossing it frees electrons all along its path (dots, mean spacing
 *             constant = steady dE/dx). Electromagnetic.
 *   neutral:  lane 2: a photon (dashed: unseen) converts at one point into an e⁺e⁻ pair, which ionizes. Lane 3: a neutron
 *             (dashed) hits a nucleus at one point; the recoil proton leaves a short, dense trail (slow → ionizes densely).
 *   neutrino: lane 4: a neutrino crosses the whole slab; nothing is freed. Counter "interactions: 0".
 * Dots = freed electrons, i.e. the only marks an instrument could record. Dashed = path no instrument sees. lightReady.
 */
import type { SceneModule } from '../shared/types';
import { smooth } from '../shared/canvas2d';
import { clamp, createStage, hash01, kit, xfade, type G } from './_obs-common';

const STATES = ['kick', 'charged', 'neutral', 'neutrino'] as const;
type P = { close: number; l1: number; l2: number; l3: number; l4: number };
const T: Record<string, P> = {
  kick: { close: 1, l1: 0, l2: 0, l3: 0, l4: 0 },
  charged: { close: 0, l1: 1, l2: 0, l3: 0, l4: 0 },
  neutral: { close: 0, l1: 1, l2: 1, l3: 1, l4: 0 },
  neutrino: { close: 0, l1: 1, l2: 1, l3: 1, l4: 1 },
};
const NEW: Record<string, number[]> = { charged: [1], neutral: [2, 3], neutrino: [4] };
const CROSS = 1.6; // s for a particle to cross the slab (display)

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx) {
    const K = kit(ctx);
    const L = (k: string) => ctx.label(k);

    const drawClose = (g: G, W: number, H: number, a: number, ts: number) => {
      if (a < 0.01) return;
      g.save();
      g.globalAlpha = a;
      const m = Math.min(W, H);
      const ax = W * 0.5;
      const ay = H * 0.64;
      const b = m * 0.26;
      const py = ay - b;
      // particle position along x (in units of b), constant speed
      const xs = -3.2 + ts * 3.6;
      const x = Math.min(xs, 4.5);
      const f = 0.5 * (1 + x / Math.sqrt(x * x + 1)); // fraction of the final impulse received
      // atom: nucleus + electron (cloud ring)
      K.ring(g, ax, ay, m * 0.07, K.fg, 0.25, 1);
      K.dot(g, ax, ay, 3, K.fg, 0.8);
      K.txt(g, L('atom'), ax + m * 0.09, ay + m * 0.06, { alpha: 0.7 });
      // electron: starts on the cloud ring, moves toward the path once kicked (after the particle has gone, it keeps moving)
      const after = Math.max(0, ts - 1.0);
      const ey0 = ay - m * 0.07;
      const ey = ey0 - f * m * 0.05 - after * 0 - (x > 4.4 ? 0 : 0);
      const ex = ax;
      // path
      const pxL = W * 0.06;
      const pxR = W * 0.94;
      const px = ax + x * b * 0.85;
      K.line(g, pxL, py, Math.min(pxR, Math.max(pxL, px)), py, K.accent, 0.8, 1.25);
      if (px < pxR) {
        K.dot(g, px, py, 3.2, K.accent, 1);
        K.txt(g, '+', px, py - 12, { align: 'center', alpha: 0.8, color: K.accent, bold: true });
      }
      K.txt(g, L('charged'), pxL, py - 16, { alpha: 0.8 });
      // impact distance b
      K.line(g, ax - m * 0.2, py, ax - m * 0.2, ay, K.fg, 0.35, 1, [2, 3]);
      K.math(g, 'b', ax - m * 0.2 - 12, (py + ay) / 2, { align: 'right', alpha: 0.75 });
      K.dot(g, ex, ey, 2.6, K.accent2, 1);
      K.txt(g, L('electron'), ex - 10, ey + 2, { align: 'right', alpha: 0.75 });
      if (f > 0.08) {
        const len = f * m * 0.2;
        K.arrow(g, ex + 10, ey, ex + 10, ey - len, { color: K.accent2, width: 1.5 });
        K.math(g, '\\Delta p', ex + 16, ey - len * 0.6, { alpha: 0.85 });
      }
      if (f > 0.95) K.para(g, L('kickNote'), W * 0.06, H * 0.9, W * 0.88, { alpha: 0.75 * smooth(0.95, 1, f) });
      g.restore();
    };

    return createStage<P>(ctx, {
      states: STATES,
      targets: T,
      anim: { kick: 2.6, charged: CROSS + 0.2, neutral: CROSS + 0.2, neutrino: CROSS + 0.2 },
      draw(g, s, P, env) {
        const W = s.w;
        const H = s.h;
        drawClose(g, W, H, xfade(P.close), env.state === 'kick' ? env.ts : 1e3);
        const slabA = xfade(1 - P.close);
        if (slabA < 0.01) return;
        g.save();
        g.globalAlpha = slabA;
        const x0 = W * 0.05;
        const x1 = W * 0.95;
        const top = H * 0.1;
        const bot = H * 0.86;
        // slab of matter
        g.fillStyle = K.grid;
        g.globalAlpha = slabA * (K.dark ? 0.55 : 0.6);
        g.fillRect(x0, top, x1 - x0, bot - top);
        g.globalAlpha = slabA;
        K.txt(g, L('matter'), x1, top - 10, { align: 'right', alpha: 0.6 });
        const laneY = (i: number) => top + ((bot - top) * (i - 0.5)) / 4 + 6;
        const head = (i: number) => (NEW[env.state]?.includes(i) ? clamp(env.ts / CROSS) : 1);
        const X = (f: number) => x0 + (x1 - x0) * f;
        const ion = (fa: number, fb: number, y0: number, slope: number, spacing: number, seed: number, upto: number, alpha: number) => {
          // freed electrons along a straight segment from fa→fb (fractions of slab width), with constant mean spacing (px)
          const len = (fb - fa) * (x1 - x0);
          const n = Math.floor(len / spacing);
          for (let k = 0; k < n; k++) {
            const fr = (k + hash01(seed + k)) / n;
            const f = fa + (fb - fa) * fr;
            if (f > upto) break;
            const yy = y0 + slope * (X(f) - X(fa)) + (hash01(seed + 97 * k) - 0.5) * 12;
            K.dot(g, X(f), yy, 1.7, K.accent2, alpha);
          }
        };
        const lane = (i: number, a: number, label: string, force: string) => {
          if (a < 0.01) return false;
          K.txt(g, label, x0 + 8, laneY(i) - 22, { alpha: 0.85 * a });
          K.txt(g, force, x1 - 8, laneY(i) - 22, { align: 'right', alpha: 0.6 * a });
          return true;
        };
        // lane 1: charged particle
        if (lane(1, P.l1, L('l1'), L('em'))) {
          const h = head(1);
          const y = laneY(1);
          K.line(g, X(0), y, X(h), y, K.accent, 0.6 * P.l1, 1);
          ion(0, 1, y, 0, 7, 11, h, 0.9 * P.l1);
          if (h < 1) K.dot(g, X(h), y, 3, K.accent, P.l1);
        }
        // lane 2: photon → e+e− pair at fc
        if (lane(2, P.l2, L('l2'), L('em'))) {
          const h = head(2);
          const y = laneY(2);
          const fc = 0.46;
          K.line(g, X(0), y, X(Math.min(h, fc)), y, K.fg, 0.5 * P.l2, 1, [4, 4]);
          if (h < fc) K.dot(g, X(h), y, 2.6, K.fg, 0.7 * P.l2);
          else {
            const hh = h;
            for (const sgn of [-1, 1]) {
              const slope = sgn * 0.06;
              const xe = X(hh);
              K.line(g, X(fc), y, xe, y + slope * (xe - X(fc)), K.accent, 0.6 * P.l2, 1);
              ion(fc, 1, y, slope, 8, sgn > 0 ? 300 : 400, hh, 0.9 * P.l2);
            }
            K.dot(g, X(fc), y, 2, K.fg, 0.8 * P.l2);
            K.txt(g, L('convert'), X(fc), y + 18, { align: 'center', alpha: 0.7 * P.l2 });
          }
        }
        // lane 3: neutron → nuclear collision at fn, recoil proton
        if (lane(3, P.l3, L('l3'), L('strong'))) {
          const h = head(3);
          const y = laneY(3);
          const fn = 0.36;
          K.line(g, X(0), y, X(Math.min(h, fn)), y, K.fg, 0.5 * P.l3, 1, [4, 4]);
          if (h < fn) K.dot(g, X(h), y, 2.6, K.fg, 0.7 * P.l3);
          else {
            // neutron carries on, deflected, still unseen
            const xe = X(h);
            K.line(g, X(fn), y, xe, y + 0.08 * (xe - X(fn)), K.fg, 0.5 * P.l3, 1, [4, 4]);
            if (h < 1) K.dot(g, xe, y + 0.08 * (xe - X(fn)), 2.6, K.fg, 0.7 * P.l3);
            // recoil proton: short, densely ionizing, upward
            const pr = clamp((h - fn) / 0.12);
            const plen = (x1 - x0) * 0.09 * pr;
            const ang = -0.55;
            const pxe = X(fn) + Math.cos(ang) * plen;
            const pye = y + Math.sin(ang) * plen;
            K.line(g, X(fn), y, pxe, pye, K.accent, 0.85 * P.l3, 1.5);
            const nd = Math.floor(plen / 2.2);
            for (let k = 0; k < nd; k++) {
              const fr = (k + hash01(700 + k)) / Math.max(1, nd);
              K.dot(g, X(fn) + Math.cos(ang) * plen * fr + (hash01(900 + k) - 0.5) * 4, y + Math.sin(ang) * plen * fr + (hash01(800 + k) - 0.5) * 4, 1.4, K.accent2, 0.9 * P.l3);
            }
            K.dot(g, X(fn), y, 3, K.fg, 0.85 * P.l3);
            K.txt(g, L('nucleus'), X(fn), y + 18, { align: 'center', alpha: 0.7 * P.l3 });
          }
        }
        // lane 4: neutrino, nothing
        if (lane(4, P.l4, L('l4'), L('weak'))) {
          const h = head(4);
          const y = laneY(4);
          K.line(g, X(0), y, X(h), y, K.fg, 0.45 * P.l4, 1, [4, 4]);
          if (h < 1) K.dot(g, X(h), y, 2.6, K.fg, 0.7 * P.l4);
          K.txt(g, L('none'), X(0.5), y + 18, { align: 'center', alpha: 0.7 * P.l4 });
        }
        // legend
        const ly = H - 18;
        K.dot(g, x0 + 4, ly, 1.8, K.accent2, 1);
        const w1 = K.txt(g, L('legendDots'), x0 + 12, ly, { alpha: 0.7 });
        K.line(g, x0 + 30 + w1, ly, x0 + 50 + w1, ly, K.fg, 0.5, 1, [4, 4]);
        K.txt(g, L('legendDash'), x0 + 56 + w1, ly, { alpha: 0.7 });
        g.restore();
      },
    });
  },
};
export default mod;
