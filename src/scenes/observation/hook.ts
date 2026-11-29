/**
 * obs.hook — T0, scrub. "Seeing means being hit."
 *   lamp 0–1:     a shaded lamp sends photons (dots) to the right; nothing is in their way, the eye below receives none.
 *   object 1–2:   a ball moves into the beam. Photons that hit it scatter (2D Lambert law off the surface normal); the few
 *                 that happen to enter the pupil are absorbed and mark the retina on the opposite side (inverted image).
 *   particle 2–3: the ball shrinks to one electron, the stream thins out, and progress becomes the time of ONE scattering:
 *                 a photon arrives, scatters toward a detector, and the electron recoils with Δp = p_in − p_out (momentum conservation).
 * Every dot is one photon at its position; light is slowed down for display (labelled). lightReady.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { approach, clamp, createCanvas2D, smooth } from '../shared/canvas2d';
import { hash01, kit, rgba, type G } from './_obs-common';

const STATES = ['lamp', 'object', 'particle'] as const;
const RATE = 260; // photons per second (display)
const LIFE = 3.2; // s

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const K = kit(ctx);
    const L = (k: string) => ctx.label(k);
    let u = 0;
    let uD = 0;
    let idx = 0;
    const c = createCanvas2D(ctx, (g, s) => {
      uD = approach(uD, u, s.dt, 0.12);
      if (Math.abs(uD - u) < 0.002) uD = u;
      c.animate = uD !== u || uD < 2.5;
      draw(g, s.w, s.h, uD, ctx.reducedMotion ? 6 : s.t + 6);
    });

    function draw(g: G, W: number, H: number, uu: number, T: number) {
      const m = Math.min(W, H);
      const narrow = W < 560;
      // lamp on the right, light travelling left, eye right of centre: the step cards of the T0 overlay sit bottom-left
      const Lx = W * (narrow ? 0.9 : 0.86);
      const Ly = H * 0.3;
      const Bx = W * (narrow ? 0.38 : 0.42);
      const By = H * 0.36;
      const Ex = W * (narrow ? 0.56 : 0.56);
      const Ey = H * (narrow ? 0.66 : 0.72);
      const eR = m * 0.075;
      const v = W * 0.42; // display speed of light, px/s

      const objIn = smooth(1.0, 1.55, uu); // ball moves in
      const toPart = smooth(2.0, 2.3, uu); // ball → electron
      const streamA = 1 - smooth(2.05, 2.3, uu);
      const rb = (m * 0.085 * (1 - toPart) + 3.2 * toPart) * (objIn > 0 ? 1 : 0);
      const bx = Bx;
      const by = By - (1 - objIn) * H * 0.75; // slides down into the beam from above
      const ballActive = objIn > 0.97;

      // eye: direction toward ball
      const ea = Math.atan2(By - Ey, Bx - Ex);

      // --- photon stream
      if (streamA > 0.01) {
        const n = Math.round(RATE * LIFE);
        const t0 = Math.floor(T * RATE);
        for (let j = 0; j < n; j++) {
          const id = t0 - j;
          const tau = T - id / RATE;
          if (tau < 0 || tau > LIFE) continue;
          const a = Math.atan2(By - Ly, Bx - Lx) + (hash01(id * 3 + 1) - 0.5) * 0.26; // shaded cone aimed at where the ball will be
          const dx = Math.cos(a);
          const dy = Math.sin(a);
          let px: number;
          let py: number;
          let tx = dx;
          let ty = dy;
          const dist = tau * v;
          let absorbed = false;
          // ray–ball intersection
          let sHit = Infinity;
          if (ballActive && rb > 1) {
            const ox = Lx - bx;
            const oy = Ly - by;
            const b = ox * dx + oy * dy;
            const cc = ox * ox + oy * oy - rb * rb;
            const disc = b * b - cc;
            if (disc > 0) {
              const s1 = -b - Math.sqrt(disc);
              if (s1 > 0) sHit = s1;
            }
          }
          if (dist < sHit) {
            px = Lx + dx * dist;
            py = Ly + dy * dist;
          } else {
            const hx = Lx + dx * sHit;
            const hy = Ly + dy * sHit;
            const nx = (hx - bx) / rb;
            const ny = (hy - by) / rb;
            const th = Math.asin(2 * hash01(id * 7 + 5) - 1); // Lambert in 2D: pdf ∝ cos θ
            const na = Math.atan2(ny, nx) + th;
            tx = Math.cos(na);
            ty = Math.sin(na);
            const d2 = dist - sHit;
            px = hx + tx * d2;
            py = hy + ty * d2;
            // enters the eye?
            const ox = hx - Ex;
            const oy = hy - Ey;
            const b = ox * tx + oy * ty;
            const cc = ox * ox + oy * oy - eR * eR;
            const disc = b * b - cc;
            if (disc > 0) {
              const sE = -b - Math.sqrt(disc);
              const ix = hx + tx * sE;
              const iy = hy + ty * sE;
              const facing = Math.cos(Math.atan2(iy - Ey, ix - Ex) - ea) > 0.55; // only through the pupil side
              if (sE > 0 && facing && d2 >= sE) {
                absorbed = true;
                const since = (d2 - sE) / v;
                if (since < 1.2) {
                  // retina point: through the centre, opposite side (inverted image)
                  const rx = Ex - (ix - Ex) * 0.92;
                  const ry = Ey - (iy - Ey) * 0.92;
                  K.dot(g, rx, ry, 2.2, K.accent2, streamA * (1 - since / 1.2));
                }
              }
            }
          }
          if (absorbed) continue;
          if (px < -10 || px > W + 10 || py < -10 || py > H + 10) continue;
          K.line(g, px - tx * 7, py - ty * 7, px, py, K.accent2, 0.35 * streamA, 1);
          K.dot(g, px, py, 1.6, K.accent2, 0.9 * streamA);
        }
      }

      // --- lamp
      K.glow(g, Lx, Ly, m * 0.06, K.accent2, 0.5);
      K.dot(g, Lx, Ly, 4, K.accent2, 1);
      g.save();
      g.strokeStyle = K.fg;
      g.globalAlpha = 0.55;
      g.lineWidth = 1.25;
      g.beginPath();
      const aDir = Math.atan2(By - Ly, Bx - Lx);
      g.arc(Lx, Ly, m * 0.04, aDir + 0.26, aDir + Math.PI * 2 - 0.26);
      g.stroke();
      g.restore();
      K.txt(g, L('lamp'), Lx, Ly + m * 0.08, { align: 'center', alpha: 0.75 });

      // --- eye → detector
      const eyeA = 1 - toPart;
      g.save();
      g.globalAlpha = 0.55 * eyeA + 0.0;
      g.strokeStyle = K.fg;
      g.lineWidth = 1.25;
      g.beginPath();
      g.arc(Ex, Ey, eR, 0, Math.PI * 2);
      g.stroke();
      // lens on the side facing the ball, retina opposite
      g.globalAlpha = 0.8 * eyeA;
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(Ex, Ey, eR, ea - 0.45, ea + 0.45);
      g.stroke();
      g.globalAlpha = 0.35 * eyeA;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(Ex, Ey, eR * 0.92, ea + Math.PI - 0.9, ea + Math.PI + 0.9);
      g.stroke();
      g.restore();
      if (eyeA > 0.02) K.txt(g, L('eye'), Ex, Ey + eR + 14, { align: 'center', alpha: 0.75 * eyeA });

      // --- ball
      if (objIn > 0 && toPart < 1) {
        g.save();
        g.globalAlpha = (1 - toPart) * (K.dark ? 0.25 : 0.18);
        g.fillStyle = K.accent;
        g.beginPath();
        g.arc(bx, by, rb, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = (1 - toPart) * 0.9;
        g.strokeStyle = K.accent;
        g.lineWidth = 1.5;
        g.stroke();
        g.restore();
        if (toPart < 0.5) K.txt(g, L('ball'), bx - rb - 10, by - rb * 0.6, { align: 'right', alpha: 0.75 * (1 - 2 * toPart) * objIn });
      }

      // --- particle: one Compton-like scattering, progress = time
      if (toPart > 0) {
        const p = clamp(uu - 2);
        const Dx = Ex;
        const Dy = Ey;
        // detector
        const dw = m * 0.16;
        const dh = 8;
        const dA = toPart;
        K.line(g, Dx - dw / 2, Dy, Dx + dw / 2, Dy, K.fg, 0.7 * dA, 3);
        K.txt(g, L('detector'), Dx, Dy + 18, { align: 'center', alpha: 0.75 * dA });
        // incoming photon from the lamp to the electron
        const t1 = smooth(0.3, 0.62, p);
        const t2 = smooth(0.62, 0.95, p);
        const ix = Lx + (bx - Lx) * t1;
        const iy = Ly + (by - Ly) * t1;
        if (p > 0.3 && p < 0.62) {
          K.line(g, Lx, Ly, ix, iy, K.accent2, 0.35, 1, [2, 3]);
          K.dot(g, ix, iy, 2.4, K.accent2, 1);
        }
        const inA = Math.atan2(by - Ly, bx - Lx);
        const outA = Math.atan2(Dy - dh - by, Dx - bx);
        if (p >= 0.62) {
          K.line(g, Lx, Ly, bx, by, K.accent2, 0.3, 1, [2, 3]);
          const ox = bx + (Dx - bx) * t2;
          const oy = by + (Dy - dh - by) * t2;
          K.line(g, bx, by, ox, oy, K.accent2, 0.5, 1, [2, 3]);
          if (p < 0.95) K.dot(g, ox, oy, 2.4, K.accent2, 1);
        }
        // electron, recoil: Δp ∝ (unit in) − (unit out) × (shorter, as the photon keeps most of its momentum)
        const rx = Math.cos(inA) - 0.85 * Math.cos(outA);
        const ry = Math.sin(inA) - 0.85 * Math.sin(outA);
        const rl = Math.hypot(rx, ry);
        const kick = p >= 0.62 ? smooth(0.62, 1, p) : 0;
        const ex = bx + (rx / rl) * kick * m * 0.12;
        const ey = by + (ry / rl) * kick * m * 0.12;
        if (kick > 0) K.line(g, bx, by, ex, ey, K.accent, 0.6, 1, [3, 3]);
        K.dot(g, ex, ey, 3.2, K.accent, toPart);
        K.txt(g, L('electron'), bx + 8, by + 16, { alpha: 0.8 * toPart });
        if (kick > 0.3) {
          K.arrow(g, ex + (rx / rl) * 8, ey + (ry / rl) * 8, ex + (rx / rl) * 54, ey + (ry / rl) * 54, { color: K.accent, alpha: smooth(0.3, 0.6, kick), width: 1.5 });
          K.math(g, '\\Delta p', ex + (rx / rl) * 64, ey + (ry / rl) * 64 - 10, { align: rx < 0 ? 'right' : 'left', alpha: smooth(0.3, 0.6, kick) });
        }
        if (p > 0.94) {
          const f = smooth(0.94, 1, p);
          K.line(g, Dx - 10, Dy, Dx + 10, Dy, K.accent2, f, 4);
          K.txt(g, L('click'), Dx + dw / 2 + 8, Dy, { alpha: 0.85 * f });
        }
      }

      // honest note on the display speed of light
      if (streamA > 0.05) K.txt(g, L('slowed'), 12, 16, { alpha: 0.55 * streamA });
      void rgba;
    }

    const set = (i: number, p: number, imm: boolean) => {
      idx = i;
      u = i + clamp(p);
      if (imm || ctx.reducedMotion) uD = u;
      else c.animate = true;
      c.invalidate();
    };
    return {
      setState(state: string, opts: SetStateOptions) {
        const i = Math.max(0, STATES.indexOf(state as (typeof STATES)[number]));
        set(i, opts.immediate || ctx.reducedMotion ? 1 : opts.direction > 0 ? 0 : 1, opts.immediate);
      },
      setProgress(p) {
        set(idx, p, false);
      },
      resize: c.resize,
      setActive: c.setActive,
      dispose: c.dispose,
    };
  },
};
export default mod;
