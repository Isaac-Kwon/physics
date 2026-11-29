/**
 * det.hook — topic hero, scrub. End view (transverse plane) of a collision in a solenoid field.
 *   dark 0–1: what observing means: a lamp, a cup and an eye (light scattered by the cup is absorbed in the eye: two things interact, the
 *     interaction leaves a record) · burst 1–2: ~10² charged tracks grow from the vertex, drawn as hits (where each particle interacted)
 *     with a line through them · detector 2–3: camera pulls out, the barrel layers appear.
 * Physics: each track is a circle of radius R = pT / (0.3 B) with B = 3.8 T (the rule of thumb from the measurement layer),
 * pT = 0.25 GeV/c + exponential (mean 0.9); all particles travel at ≈ c, so the drawn arc length is the same for every track at one instant.
 * Tracks with 2R < tracker radius (1.1 m) curl up and never leave the tracker. Colour = pT (viridis, stiffer = brighter);
 * curvature sign = charge sign. The radial bar at the calorimeter is the energy deposit, length ∝ pT.
 * Layer radii follow a CMS-like barrel (metres): tracker 1.1, ECAL 1.29–1.75, HCAL 1.8–2.9, magnet 3.0–3.5, muon 4.0–7.4. Schematic.
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { approach, clamp, createCanvas2D, mulberry32, smooth } from '../shared/canvas2d';
import { dot, line, rgba, setTheme, txt, viridisLit, type G } from './_d1-common';

const STATES = ['dark', 'burst', 'detector'] as const;
const B_T = 3.8;
const R_TRK = 1.1;
const R_OUT = 7.3;

interface Trk {
  phi0: number;
  sig: number;
  R: number;
  sExit: number;
  pT: number;
  t: number;
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const rnd = mulberry32(4441);
    const n = Math.max(40, Math.round(110 * ctx.quality));
    const trks: Trk[] = [];
    for (let i = 0; i < n; i++) {
      const pT = 0.25 + -Math.log(1 - rnd() * 0.998) * 0.9;
      const R = pT / (0.3 * B_T);
      const sExit = 2 * R > R_TRK ? 2 * R * Math.asin(R_TRK / (2 * R)) : Infinity;
      trks.push({ phi0: rnd() * Math.PI * 2, sig: rnd() < 0.5 ? 1 : -1, R, sExit, pT, t: clamp(Math.log10(pT / 0.25) / Math.log10(30)) });
    }
    setTheme(ctx);
    const { fg, accent, accent2 } = ctx.theme;
    const L = (k: string) => ctx.label(k);

    const pos = (t: Trk, s: number): [number, number] => {
      // centre at the left (CCW) or right (CW) normal of the initial direction; rotate the vertex about it
      const cx = -t.sig * t.R * Math.sin(t.phi0);
      const cy = t.sig * t.R * Math.cos(t.phi0);
      const psi = (t.sig * s) / t.R;
      const vx = -cx;
      const vy = -cy;
      return [cx + vx * Math.cos(psi) - vy * Math.sin(psi), cy + vx * Math.sin(psi) + vy * Math.cos(psi)];
    };

    let u = 0;
    let uD = 0;
    let idx = 0;
    const c = createCanvas2D(ctx, (g, s) => {
      uD = approach(uD, u, s.dt, 0.12);
      if (Math.abs(uD - u) < 0.002) uD = u;
      c.animate = uD !== u;
      draw(g, s.w, s.h, uD);
    });

    /** Lamp, cup and eye. p in [0,1] builds the sequence: rays lamp to cup, rays cup to eye, absorption in the eye. */
    function observing(g: G, W: number, H: number, p: number, alpha: number) {
      if (alpha < 0.01) return;
      const narrow = W < 520;
      // on a wide stage the text card sits over the left part: keep the drawing in the right 60 %
      const bx = W > 900 ? W * 0.4 : 0;
      const bw = W - bx;
      const lamp = { x: bx + bw * (narrow ? 0.14 : 0.1), y: H * (narrow ? 0.2 : 0.3) };
      const cw = Math.max(40, Math.min(bw * 0.16, 92));
      const cup = { x: bx + bw * 0.44, y: H * (narrow ? 0.46 : 0.64) };
      const ew = Math.max(40, Math.min(bw * 0.15, 76));
      const eye = { x: bx + bw * 0.84, y: H * (narrow ? 0.28 : 0.38) };
      g.save();
      g.globalAlpha = alpha;
      // lamp
      dot(g, lamp.x, lamp.y, 7, accent, 0.9);
      txt(g, L('lamp'), lamp.x, lamp.y + 22, { align: 'center', alpha: 0.8 });
      // cup: a tapered outline and a handle
      const ch = cw * 0.85;
      g.fillStyle = rgba(accent, 0.1);
      g.strokeStyle = rgba(fg, 0.8);
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(cup.x - cw / 2, cup.y - ch / 2);
      g.lineTo(cup.x - cw * 0.36, cup.y + ch / 2);
      g.lineTo(cup.x + cw * 0.36, cup.y + ch / 2);
      g.lineTo(cup.x + cw / 2, cup.y - ch / 2);
      g.closePath();
      g.fill();
      g.stroke();
      g.beginPath();
      g.arc(cup.x + cw * 0.5, cup.y - ch * 0.05, ch * 0.25, -Math.PI * 0.5, Math.PI * 0.5);
      g.stroke();
      txt(g, L('cup'), cup.x, cup.y + ch / 2 + 16, { align: 'center', alpha: 0.8 });
      // eye: an almond, an iris and a pupil
      g.strokeStyle = rgba(fg, 0.8);
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(eye.x - ew / 2, eye.y);
      g.quadraticCurveTo(eye.x, eye.y - ew * 0.5, eye.x + ew / 2, eye.y);
      g.quadraticCurveTo(eye.x, eye.y + ew * 0.5, eye.x - ew / 2, eye.y);
      g.stroke();
      g.beginPath();
      g.arc(eye.x, eye.y, ew * 0.17, 0, Math.PI * 2);
      g.stroke();
      dot(g, eye.x, eye.y, ew * 0.07, fg, 0.85);
      txt(g, L('eye'), eye.x, eye.y + ew * 0.5 + 16, { align: 'center', alpha: 0.8 });
      // rays as photons: lamp to cup, then cup to eye
      const along = (a: [number, number], b: [number, number], t0: number, dur: number, col: string) => {
        const k = clamp((p - t0) / dur);
        if (k <= 0) return;
        const x = a[0] + (b[0] - a[0]) * k;
        const y = a[1] + (b[1] - a[1]) * k;
        line(g, a[0], a[1], x, y, col, 0.4, 1);
        dot(g, x, y, 2.4, col, k < 1 ? 1 : 0.5);
      };
      const top = cup.y - ch / 2;
      [-0.28, 0, 0.28].forEach((f, i) => along([lamp.x + 8, lamp.y + 3 + i * 3], [cup.x + cw * f, top], 0.05 + i * 0.03, 0.36, accent));
      [[0.5, -0.4], [0.5, 0.05], [0.28, -0.5]].forEach(([fx, fy], i) =>
        along([cup.x + cw * fx, cup.y + ch * fy], [eye.x - ew * 0.2, eye.y + (i - 1) * ew * 0.05], 0.5 + i * 0.03, 0.34, accent),
      );
      txt(g, L('scatter'), (cup.x + eye.x) / 2, Math.min(cup.y, eye.y) - 28, { align: 'center', alpha: 0.8 * smooth(0.45, 0.6, p) });
      // absorption: the record
      const ab = smooth(0.86, 1, p);
      if (ab > 0.01) {
        g.strokeStyle = accent2;
        g.lineWidth = 1.4;
        g.globalAlpha = alpha * (1 - 0.5 * ab);
        g.beginPath();
        g.arc(eye.x, eye.y, ew * 0.17 + 4 + 10 * ab, 0, Math.PI * 2);
        g.stroke();
        g.globalAlpha = alpha;
        txt(g, L('absorbed'), eye.x, eye.y - ew * 0.5 - 22, { align: 'center', color: accent2, alpha: ab });
      }
      g.restore();
    }

    function draw(g: G, W: number, H: number, uu: number) {
      const wide = W > 900;
      // on a tall phone stage the text card covers the lower ~35 %: compose everything in the upper part
      const Hn = !wide && H > 560 ? H * 0.56 : H;
      // final (whole-detector) layout: wide = drawing in the right 60 % with a label column at its right; narrow = circle above a legend
      const rows = 6;
      const legH = rows * 17 + 12;
      const R1 = wide ? Math.min(H / 2 - 62, W * 0.6 * 0.3) : Math.min(W * 0.44, (Hn - legH) / 2 - 6);
      const cx1 = wide ? W * 0.4 + W * 0.6 * 0.34 : W / 2;
      const cy1 = wide ? H / 2 - 16 : (Hn - legH) / 2;
      const S1 = R1 / R_OUT;
      const m = Math.min(W, H);
      const S0 = (m * 0.5) / 1.25;
      const kc = smooth(2, 3, uu);
      const cx0 = wide ? W * 0.7 : W / 2;
      const cx = cx0 + (cx1 - cx0) * kc;
      const cy0 = wide ? H / 2 : Hn / 2;
      const cy = cy0 + (cy1 - cy0) * kc;
      const S = uu <= 2 ? S0 : S0 * Math.pow(S1 / S0, kc);
      const X = (x: number) => cx + x * S;
      const Y = (y: number) => cy - y * S;

      observing(g, W, H, clamp(uu), 1 - smooth(0.98, 1.2, uu));

      // detector layers (end view): a CMS-like barrel, radii in metres. Fade in while the camera pulls out.
      const la = smooth(2.1, 2.75, uu);
      if (la > 0.01) {
        g.save();
        const TAU = Math.PI * 2;
        const ringR = (r: number, col: string, a: number, w = 1, dash: number[] = []) => {
          g.setLineDash(dash);
          g.strokeStyle = col;
          g.lineWidth = w;
          g.globalAlpha = la * a;
          g.beginPath();
          g.arc(cx, cy, r * S, 0, TAU);
          g.stroke();
          g.setLineDash([]);
        };
        const band = (r0: number, r1: number, col: string, a: number) => {
          g.fillStyle = col;
          g.globalAlpha = la * a;
          g.beginPath();
          g.moveTo(cx + r1 * S, cy);
          g.arc(cx, cy, r1 * S, 0, TAU);
          g.moveTo(cx + r0 * S, cy);
          g.arc(cx, cy, r0 * S, 0, TAU, true);
          g.fill();
        };
        const spokes = (r0: number, r1: number, n: number, a: number, off = 0) => {
          g.strokeStyle = fg;
          g.lineWidth = 0.8;
          g.globalAlpha = la * a;
          g.beginPath();
          for (let k = 0; k < n; k++) {
            const a0 = off + (k / n) * TAU;
            g.moveTo(cx + Math.cos(a0) * r0 * S, cy + Math.sin(a0) * r0 * S);
            g.lineTo(cx + Math.cos(a0) * r1 * S, cy + Math.sin(a0) * r1 * S);
          }
          g.stroke();
        };
        // tracker: 4 pixel layers (accent), 10 silicon strip layers
        [0.029, 0.068, 0.109, 0.16].forEach((r) => ringR(r, accent, 0.9, 1.2));
        [0.255, 0.34, 0.43, 0.52, 0.61, 0.7, 0.78, 0.87, 0.96, 1.08].forEach((r) => ringR(r, fg, 0.45));
        // ECAL: PbWO4 crystals, accent tint
        band(1.29, 1.75, accent, 0.16);
        ringR(1.29, fg, 0.6);
        ringR(1.75, fg, 0.6);
        spokes(1.29, 1.75, 120, 0.3);
        // HCAL: alternating brass absorber (grey band) and scintillator (gap), 36 wedges
        for (let i = 0; i < 9; i++) band(1.84 + i * 0.118, 1.84 + i * 0.118 + 0.07, fg, 0.2);
        ringR(1.8, fg, 0.6);
        ringR(2.9, fg, 0.6);
        spokes(1.8, 2.9, 36, 0.3, 0.04);
        // solenoid coil, 3.8 T inside
        band(3.0, 3.5, accent, 0.24);
        ringR(3.0, accent, 0.9, 1.5);
        ringR(3.5, accent, 0.9, 1.5);
        // iron return yoke (three layers) with four muon-chamber stations between and around them
        [[3.65, 3.9], [4.2, 4.75], [5.1, 5.8], [6.15, 6.85]].forEach(([a, b], i) => {
          band(a, b, fg, 0.15);
          ringR(a, fg, 0.5);
          ringR(b, fg, 0.5);
          if (i > 0) spokes(a, b, 12, 0.25);
        });
        [4.0, 4.95, 5.95, 7.1].forEach((r, i) => {
          const n = 24 + 4 * i;
          const len = (TAU * r * S) / n;
          ringR(r, accent, 0.75, Math.max(2, 0.11 * S), [len * 0.86, len * 0.14]);
        });
        g.restore();
      }

      // tracks
      const p = clamp((uu - 1.12) / 0.88);
      if (uu > 1.12) {
        const head = p * 1.45; // arc length reached by every particle (all at ≈ c)
        for (const t of trks) {
          const s = Math.min(head, t.sExit === Infinity ? 1.6 : t.sExit);
          const pts: [number, number][] = [];
          const steps = Math.max(2, Math.ceil(s / 0.02));
          for (let i = 0; i <= steps; i++) pts.push(pos(t, (s * i) / steps));
          g.strokeStyle = viridisLit(t.t);
          g.globalAlpha = 0.28 + 0.3 * t.t;
          g.lineWidth = 1;
          g.beginPath();
          pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
          g.stroke();
          // hits: the places where the particle interacted with the detector
          g.globalAlpha = 0.9;
          g.fillStyle = viridisLit(t.t);
          for (let hs = 0.1; hs <= s; hs += 0.1) {
            const [hx, hy] = pos(t, hs);
            g.beginPath();
            g.arc(X(hx), Y(hy), 1.3, 0, Math.PI * 2);
            g.fill();
          }
          // energy deposit in the calorimeter for tracks that reached it
          if (t.sExit !== Infinity && head > t.sExit + 0.08 && uu > 2.15) {
            const [ex, ey] = pos(t, t.sExit);
            const ang = t.phi0 + (t.sig * t.sExit) / t.R;
            const r0 = 1.29;
            const len = 0.1 + 0.34 * t.t;
            const gap = Math.max(0, r0 - R_TRK);
            const x0 = ex + Math.cos(ang) * gap;
            const y0 = ey + Math.sin(ang) * gap;
            g.strokeStyle = viridisLit(t.t);
            g.globalAlpha = la * 0.9;
            g.lineWidth = 1.6;
            g.beginPath();
            g.moveTo(X(x0), Y(y0));
            g.lineTo(X(x0 + Math.cos(ang) * len), Y(y0 + Math.sin(ang) * len));
            g.stroke();
          }
        }
        g.globalAlpha = 1;
      }

      // vertex
      const va = 0.9 * smooth(1, 1.12, uu);
      dot(g, cx, cy, 2, rgba(fg, 1), va);

      // legend while the tracks are shown close up
      const la2 = smooth(1.5, 1.9, uu) * (1 - smooth(2.0, 2.3, uu));
      if (la2 > 0.01) {
        dot(g, 22, 28, 2, fg, 0.9 * la2);
        txt(g, L('hit'), 34, 28, { alpha: 0.85 * la2 });
        line(g, 15, 48, 29, 48, fg, 0.5 * la2, 1);
        txt(g, L('track'), 34, 48, { alpha: 0.85 * la2 });
      }

      // scale: person next to the detector, size line, layer labels (wide) or legend (narrow)
      const sa = smooth(2.5, 2.95, uu);
      if (sa > 0.01) {
        const names: [string, string, number, number][] = [
          ['yoke', 'yokeD', 6.5, 35],
          ['sol', 'solD', 3.25, 20],
          ['hcal', 'hcalD', 2.35, 5],
          ['ecal', 'ecalD', 1.52, -10],
          ['trk', 'trkD', 0.7, -25],
        ];
        // a person, 1.8 m tall, standing on the floor line beside the detector
        const ph = 1.8 * S;
        const px = wide ? cx + R1 + 46 : W - 52;
        const py = wide ? cy + R1 : Hn - 24;
        const pc = rgba(fg, 0.8 * sa);
        g.save();
        g.strokeStyle = pc;
        g.fillStyle = pc;
        g.lineWidth = 1.3;
        g.beginPath();
        g.arc(px, py - ph + ph * 0.07, ph * 0.07, 0, Math.PI * 2);
        g.fill();
        g.moveTo(px, py - ph * 0.84);
        g.lineTo(px, py - ph * 0.45);
        g.moveTo(px - ph * 0.16, py - ph * 0.5);
        g.lineTo(px, py - ph * 0.74);
        g.lineTo(px + ph * 0.16, py - ph * 0.5);
        g.moveTo(px, py - ph * 0.45);
        g.lineTo(px - ph * 0.1, py);
        g.moveTo(px, py - ph * 0.45);
        g.lineTo(px + ph * 0.1, py);
        g.stroke();
        g.restore();
        txt(g, L('person'), px, py + 13, { align: 'center', alpha: 0.7 * sa });
        if (wide) {
          names.forEach(([k, kd, r, deg], i) => {
            const a = (deg * Math.PI) / 180;
            const sx = cx + Math.cos(a) * r * S;
            const sy = cy - Math.sin(a) * r * S;
            const ly = cy + R1 * (-0.72 + 0.32 * i);
            const lx = cx + R1 + 18;
            line(g, sx, sy, lx - 6, ly, fg, 0.45 * sa, 1);
            dot(g, sx, sy, 2, fg, 0.8 * sa);
            txt(g, L(k), lx, ly - 8, { bold: true, alpha: 0.9 * sa });
            txt(g, L(kd), lx, ly + 8, { alpha: 0.65 * sa });
          });
          // dimension line across the barrel
          const dy = cy + R1 + 14;
          const x0 = cx - R1;
          const x1 = cx + R1;
          line(g, x0, dy, x1, dy, fg, 0.7 * sa, 1);
          line(g, x0, dy - 4, x0, dy + 4, fg, 0.7 * sa, 1);
          line(g, x1, dy - 4, x1, dy + 4, fg, 0.7 * sa, 1);
          txt(g, L('size'), cx, dy + 14, { align: 'center', alpha: 0.85 * sa });
          txt(g, L('notToScale'), cx, dy + 31, { align: 'center', alpha: 0.55 * sa });
        } else {
          const y0 = Hn - legH + 12;
          names.forEach(([k, kd], i) => {
            txt(g, L(k) + ': ' + L(kd), 16, y0 + i * 17, { alpha: 0.85 * sa });
          });
          txt(g, L('size'), 16, y0 + 5 * 17, { alpha: 0.85 * sa });
        }
      }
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
