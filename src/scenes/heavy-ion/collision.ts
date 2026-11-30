/**
 * hi.collision — Canvas2D side view (reaction plane x–z, beam axis horizontal) of a Pb–Pb collision, with a clock in fm/c.
 *
 * Time model (fm/c, c = 1): nuclei move at ±c along z, centres at z = ±|t| before t = 0. `setProgress(p)` maps linearly to
 * physical time inside the current state:
 *   initial 0→0.3 · preeq 0.3→1 · qgp 1→10 · hadronization 10→13 · freezeout 13→20 · free-stream 20→50.
 * The first three states (approach, lorentz, impact) are eased steps at t = −18, −12, −2 fm/c.
 *
 * Early stage = Bjorken's boost-invariant picture (wave 8, B4): after the pancakes pass, matter fills the whole overlap
 * (|x| < R − b/2 = 4 fm, every transverse position) between them, and every piece moves along the beam with v_z = z/t (it left
 * z = 0 at t = 0). Drawn: a slab |z| < 0.9 t (a cylinder in Bjorken's estimate), uniform along z (boost invariance; we take
 * the proper time τ ≈ t across the drawn slab and ignore the time dilation of the fast ends), with the colour profile only
 * across the beam. Early velocity arrows sit on the two faces of the thin slab (v_z = ±0.9 c, no sideways motion yet), later a
 * grid inside (v_z = z/t). A space–time inset shows the light cone, the worldlines z = v t and the hyperbola τ = 10 fm/c.
 * Transverse expansion starts slowly: v_T → 0.55 c.
 * Cooling: ideal 1-D (Bjorken) law T = T_c (10 fm/c / t)^(1/3) (T = 2.2 T_c at 1 fm/c, T_c at 10 fm/c), smooth crossover,
 * ~0.8 T_c at kinetic freeze-out (20 fm/c). Hadronization proceeds from the transverse surface inward. Colour = temperature.
 */
import { interpolateInferno, interpolateRgb } from 'd3';
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { approach, clamp, createCanvas2D, gaussian, lerp, mulberry32, smooth } from '../shared/canvas2d';
import { fillTextMath } from '../shared/math-label';
import { FONT_MONO, FONT_SANS } from '../shared/plot';
import { HI } from '../../data/heavy-ion';
import { luminance, markParticipants, sampleNucleus, sciSeconds, type Nucleon } from './_s2-nuclei';

const STATES = ['approach', 'lorentz', 'impact', 'initial', 'preeq', 'qgp', 'hadronization', 'freezeout', 'free-stream'] as const;
type St = (typeof STATES)[number];

const R = HI.R_PB_FM.value as number; // 7 fm
const GAMMA = HI.GAMMA_LHC.value as number; // 2700
const B_FM = 6; // impact parameter drawn
const TF = 20; // kinetic freeze-out time
const T_END = 50;

/** (t0, t1) in fm/c for the states driven by progress. */
const RANGE: Partial<Record<St, [number, number]>> = {
  initial: [0, 0.3],
  preeq: [0.3, 1],
  qgp: [1, 10],
  hadronization: [10, 13],
  freezeout: [13, 20],
  'free-stream': [20, T_END],
};
const STEP_T: Partial<Record<St, number>> = { approach: -18, lorentz: -12, impact: -2 };

// ---- model ----------------------------------------------------------------
/** Half-extents in fm of the fireball ellipse: x (reaction plane) and z (beam). */
const axOf = (t: number) => 4 + 0.55 * (t - 5 * (1 - Math.exp(-t / 5)));
const azOf = (t: number) => Math.max(0.08, 0.9 * t);
const vxOf = (t: number) => 0.55 * (1 - Math.exp(-t / 5));
/** Mean temperature in units of T_c. */
function tempOf(t: number): number {
  // Smooth crossover at LHC energies (no mixed-phase plateau): one Bjorken-like law T ∝ t^(-1/3) throughout,
  // giving T_c at 10 fm/c and ~0.8 T_c at kinetic freeze-out (20 fm/c).
  return Math.cbrt(10 / Math.max(t, 0.3));
}
/** Perceptual colour for T/T_c ∈ [0.7, 3.4]; T_c is red-orange, 3 T_c pale yellow. */
// The pale-yellow end of inferno vanishes on a light ground: clip it there (set at mount from ctx.theme.mode).
let lightGround = false;
const tColor = (tt: number) => interpolateInferno((lightGround ? 0.4 : 0.45) + (lightGround ? 0.45 : 0.52) * Math.pow(clamp((tt - 0.7) / 2.7), 0.7));

function timeOf(state: St, p: number): number {
  const r = RANGE[state];
  if (r) return lerp(r[0], r[1], p);
  return STEP_T[state] ?? 0;
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    lightGround = ctx.theme.mode === 'light';
    const fmt = (n: number, o?: Intl.NumberFormatOptions) => ctx.formatNumber(n, o);
    const lab = ctx.label;
    const th = ctx.theme;

    // --- seeded content ---
    // back to front (viewer on the +y side) so nearer nucleons are drawn over farther ones
    const nucA = sampleNucleus(11).sort((p, q) => p.y - q.y);
    const nucB = sampleNucleus(29).sort((p, q) => p.y - q.y);
    const nPart = markParticipants(nucA, nucB, B_FM);
    const colCache = new Map<string, string>();
    /** Opaque mix of two colours (k = weight of b), quantised and cached. */
    const mixCol = (a: string, b: string, k: number) => {
      const q = Math.round(clamp(k) * 32);
      const key = a + '|' + b + '|' + q;
      let v = colCache.get(key);
      if (!v) {
        v = interpolateRgb(a, b)(q / 32);
        colCache.set(key, v);
      }
      return v;
    };
    const nTot = nucA.length + nucB.length;
    const rnd = mulberry32(5);
    const nH = Math.round(520 * ctx.quality);
    // hadrons fill the slab uniformly (boost invariance along z); 'rho' = transverse depth, the order of hadronization
    const hadrons = Array.from({ length: nH }, () => {
      let rz = 2 * rnd() - 1;
      let rx = 2 * rnd() - 1;
      while (rz ** 4 + rx ** 4 > 1) {
        rz = 2 * rnd() - 1;
        rx = 2 * rnd() - 1;
      }
      const m = Math.hypot(gaussian(rnd), gaussian(rnd)) * 0.3;
      const a = 2 * Math.PI * rnd();
      return { rz, rx, rho: Math.abs(rx), thz: m * Math.cos(a), thx: m * Math.sin(a) };
    });
    const nFlash = Math.round(120 * ctx.quality);
    const flashes = Array.from({ length: nFlash }, () => ({
      k: Math.floor(rnd() * Math.max(1, nH)),
      t: 13.2 + 6.6 * rnd() * rnd(),
    }));

    // --- state ---
    let st: St = 'approach';
    let prog = 1;
    let t = STEP_T.approach!;
    let tT = t;
    let squeeze = 0; // u: contraction exponent, f = γ^-u
    let squeezeT = 0;
    let partsK = 0;
    let partsT = 0;
    let dims = 1;
    let dimsT = 1;
    let inset = 0;
    let insetT = 0;
    let first = true;

    const c = createCanvas2D(ctx, draw);

    function retarget(immediate = false) {
      tT = timeOf(st, prog);
      const i = STATES.indexOf(st);
      squeezeT = i >= 1 ? 1 : 0;
      partsT = i >= 2 ? 1 : 0;
      dimsT = i <= 1 ? 1 : 0;
      insetT = st === 'impact' ? 1 : 0;
      if (immediate || ctx.reducedMotion) {
        t = tT;
        squeeze = squeezeT;
        partsK = partsT;
        dims = dimsT;
        inset = insetT;
      }
      c.animate = true;
      c.invalidate();
    }

    // ---- drawing helpers ----
    function arrow(g: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, color: string, lw = 1.2) {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const L = Math.hypot(dx, dy);
      if (L < 1) return;
      const ux = dx / L;
      const uy = dy / L;
      const hs = Math.min(6, L * 0.5);
      g.strokeStyle = color;
      g.fillStyle = color;
      g.lineWidth = lw;
      g.beginPath();
      g.moveTo(x0, y0);
      g.lineTo(x1 - ux * hs * 0.6, y1 - uy * hs * 0.6);
      g.stroke();
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x1 - ux * hs - uy * hs * 0.45, y1 - uy * hs + ux * hs * 0.45);
      g.lineTo(x1 - ux * hs + uy * hs * 0.45, y1 - uy * hs - ux * hs * 0.45);
      g.closePath();
      g.fill();
    }
    function text(g: CanvasRenderingContext2D, s: string, x: number, y: number, o: { mono?: boolean; align?: CanvasTextAlign; alpha?: number; color?: string; size?: number; base?: CanvasTextBaseline } = {}) {
      g.font = (o.mono ? FONT_MONO : FONT_SANS).replace(/\d+px/, `${o.size ?? (o.mono ? 11 : 12)}px`);
      g.fillStyle = o.color ?? th.fg;
      g.globalAlpha = o.alpha ?? 0.85;
      g.textAlign = o.align ?? 'left';
      g.textBaseline = o.base ?? 'alphabetic';
      fillTextMath(g, s, x, y);
      g.globalAlpha = 1;
    }

    function update(dt: number): boolean {
      // smoothing in time: stiff enough to follow scrub, soft enough to hide jumps between states
      t = approach(t, tT, dt, first ? 0 : 0.45);
      squeeze = approach(squeeze, squeezeT, dt, 0.9);
      partsK = approach(partsK, partsT, dt, 0.8);
      dims = approach(dims, dimsT, dt, 0.7);
      inset = approach(inset, insetT, dt, 0.35);
      first = false;
      return (
        Math.abs(t - tT) > 1e-3 * (1 + Math.abs(tT)) ||
        Math.abs(squeeze - squeezeT) > 1e-3 ||
        Math.abs(partsK - partsT) > 1e-3 ||
        Math.abs(dims - dimsT) > 1e-3 ||
        Math.abs(inset - insetT) > 1e-3
      );
    }

    function draw(g: CanvasRenderingContext2D, s: { w: number; h: number; dt: number }) {
      const { w, h } = s;
      c.animate = update(s.dt);
      const top = 86;
      const bot = h - 62;
      const cx = w / 2;
      const cy = (top + bot) / 2;
      const sc = Math.min((w - 24) / 60, (bot - top) / 24);
      const f = Math.pow(GAMMA, -squeeze);
      const gammaNow = Math.pow(GAMMA, squeeze);
      const dotR = clamp(0.3 * sc, 1.3, 2.3);

      // beam axis
      g.strokeStyle = th.fg;
      g.globalAlpha = 0.18;
      g.lineWidth = 1;
      g.setLineDash([4, 5]);
      g.beginPath();
      g.moveTo(10, cy);
      g.lineTo(w - 10, cy);
      g.stroke();
      g.setLineDash([]);
      g.globalAlpha = 1;
      text(g, lab('beamAxis'), 12, cy - 5, { alpha: 0.5 });

      // ---------- nuclei (before and during the collision) ----------
      const tPos = t; // centre of nucleus A is at z = t (left, moving right), B at −t
      // participants: at LHC energy the nucleons themselves keep going near the light cone (transparency), dimmed: the new matter
      // between the receding pancakes is what the figure is about
      const fadeParts = 1 - 0.62 * smooth(0.0, 0.25, t);
      const drawNuc = (nuc: Nucleon[], sign: 1 | -1) => {
        // sign +1: nucleus A (up, moves +z), −1: nucleus B (down, moves −z)
        const zc = sign * tPos;
        const xOff = sign * (B_FM / 2);
        const px = (n: Nucleon) => cx + (zc + n.z * f) * sc;
        const py = (n: Nucleon) => cy - (n.x + xOff) * sc;
        // outline of the nucleus (R = 7 fm sphere → ellipse contracted along z)
        const outA = (1 - smooth(0, 0.35, t)) * 0.5;
        if (outA > 0.01) {
          g.strokeStyle = th.fg;
          g.globalAlpha = outA * 0.6;
          g.lineWidth = 1.2;
          g.beginPath();
          g.ellipse(cx + zc * sc, cy - xOff * sc, Math.max(1.2, R * f * sc), R * sc, 0, 0, Math.PI * 2);
          g.stroke();
          g.globalAlpha = 1;
        }
        // B5: opaque dots (colour pre-mixed with the ground) drawn back to front, nearer nucleons a little stronger: overlapping
        // dots no longer add up to darker spots that pulse while the nucleus moves or flattens, and the sphere reads in depth.
        const partCol = mixCol(th.fg, th.accent, partsK);
        for (const n of nuc) {
          const depth = 0.62 + 0.38 * clamp((n.y + R) / (2 * R));
          const k = n.part ? (0.78 * (1 - partsK) + partsK) * fadeParts : lerp(0.78, 0.38, partsK);
          if (k * depth < 0.02) continue;
          g.fillStyle = mixCol(th.bg, n.part ? partCol : th.fg, k * depth);
          g.beginPath();
          g.arc(px(n), py(n), dotR, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
        // velocity arrow (before the collision)
        const arrA = (1 - smooth(-3, 0, t)) * 0.8;
        if (arrA > 0.02 && st !== 'impact') {
          const ax0 = cx + zc * sc + sign * (R * f * sc + 14);
          const ay = cy - xOff * sc - sign * 0;
          g.globalAlpha = arrA;
          arrow(g, ax0, ay, ax0 + sign * 26, ay, th.fg, 1.2);
          g.globalAlpha = 1;
        }
      };
      drawNuc(nucA, 1);
      drawNuc(nucB, -1);

      // dimension lines on nucleus A (approach, lorentz)
      if (dims > 0.02) {
        const zA = cx + tPos * sc;
        const yTop = cy - (B_FM / 2 + R) * sc;
        const hw = Math.max(1.2, R * f * sc);
        g.globalAlpha = dims * 0.8;
        g.strokeStyle = th.fg;
        g.lineWidth = 1;
        // thickness along the beam
        const yd = yTop - 12;
        g.beginPath();
        g.moveTo(zA - hw, yd - 4);
        g.lineTo(zA - hw, yd + 4);
        g.moveTo(zA + hw, yd - 4);
        g.lineTo(zA + hw, yd + 4);
        g.moveTo(zA - hw, yd);
        g.lineTo(zA + hw, yd);
        g.stroke();
        const thick = 2 * R * f;
        const thickTxt = thick >= 1 ? `${fmt(thick, { maximumFractionDigits: thick < 10 ? 1 : 0 })} fm` : `${fmt(thick, { maximumSignificantDigits: 1 })} fm`;
        g.globalAlpha = 1;
        text(g, thickTxt, zA, yd - 8, { mono: true, align: 'center', alpha: dims * 0.9 });
        // transverse diameter (unchanged by the boost)
        const xd = zA + hw + 14;
        const y0 = cy - (B_FM / 2 + R) * sc;
        const y1 = cy - (B_FM / 2 - R) * sc;
        g.globalAlpha = dims * 0.8;
        g.beginPath();
        g.moveTo(xd - 4, y0);
        g.lineTo(xd + 4, y0);
        g.moveTo(xd - 4, y1);
        g.lineTo(xd + 4, y1);
        g.moveTo(xd, y0);
        g.lineTo(xd, y1);
        g.stroke();
        g.globalAlpha = 1;
        text(g, '14 fm', xd, y1 + 14, { mono: true, align: 'center', alpha: dims * 0.9 }); // below the bracket: mid-height collides with the velocity arrow
        if (squeeze > 0.02) {
          const gt = squeeze > 0.985 ? `γ ≈ ${fmt(GAMMA, { useGrouping: false })}` : `γ = ${fmt(gammaNow, { maximumFractionDigits: gammaNow < 10 ? 1 : 0, useGrouping: false })}`;
          text(g, gt, w - 16, 46, { mono: true, align: 'right', alpha: dims * 0.95, size: 13 });
          if (squeeze > 0.9) text(g, lab('notToScale'), w - 16, 64, { align: 'right', alpha: dims * 0.6 });
        }
        text(g, lab('speed'), cx + (st === 'approach' ? 0 : 0), cy + (B_FM / 2 + R) * sc + 20, { align: 'center', alpha: dims * 0.55 });
      } else if (t < 24) {
        // scale bar
        const L = 10 * sc;
        g.strokeStyle = th.fg;
        g.globalAlpha = 0.6;
        g.lineWidth = 1.2;
        g.beginPath();
        g.moveTo(16, bot - 2);
        g.lineTo(16 + L, bot - 2);
        g.moveTo(16, bot - 6);
        g.lineTo(16, bot + 2);
        g.moveTo(16 + L, bot - 6);
        g.lineTo(16 + L, bot + 2);
        g.stroke();
        g.globalAlpha = 1;
        text(g, '10 fm', 16 + L + 8, bot + 2, { mono: true, alpha: 0.7 });
      }

      // ---------- fireball ----------
      if (t > 0) drawFireball(g, cx, cy, sc);

      // ---------- spectators fly on / pancake note ----------
      if (st === 'impact' || st === 'initial' || (st === 'preeq' && t < 0.7)) {
        text(g, lab('notToScale'), 16, bot - 12, { alpha: 0.5 });
      }

      // ---------- end-view inset (impact) ----------
      if (inset > 0.02) drawInset(g, w, h, inset);
      // ---------- space–time inset (Bjorken picture), from the impact to hadronization ----------
      const stA = (st === 'impact' ? 0 : smooth(-0.3, 0.05, t)) * (1 - smooth(13, 16, t));
      if (stA > 0.02) drawSpacetime(g, w, stA);

      // ---------- clock, phase, key, timeline ----------
      drawClock(g, w);
      if (t > 0.2) drawKey(g, w, h, top, bot);
      drawTimeline(g, w, h);

      // free-stream pointer
      const fsA = smooth(26, 38, t);
      if (fsA > 0.01) {
        g.globalAlpha = fsA * 0.8;
        arrow(g, w - 70, bot - 4, w - 20, bot - 4, th.fg, 1.2);
        arrow(g, 70, bot - 4, 20, bot - 4, th.fg, 1.2);
        g.globalAlpha = 1;
        text(g, lab('toDetector'), cx, bot - 24, { align: 'center', alpha: fsA * 0.9 });
        text(g, lab('toDetector2'), cx, bot - 8, { align: 'center', alpha: fsA * 0.9, mono: true });
      }
    }

    /** Outline of the slab: a superellipse |z/hz|⁴ + |x/hx|⁴ = 1 (a cylinder with softened corners). */
    function slabPath(g: CanvasRenderingContext2D, cx: number, cy: number, hz: number, hx: number) {
      g.beginPath();
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        const c = Math.cos(a);
        const sn = Math.sin(a);
        const x = cx + hz * Math.sign(c) * Math.sqrt(Math.abs(c));
        const y = cy - hx * Math.sign(sn) * Math.sqrt(Math.abs(sn));
        i ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.closePath();
    }

    function drawFireball(g: CanvasRenderingContext2D, cx: number, cy: number, sc: number) {
      const ax = axOf(t);
      const az = azOf(t);
      const T = tempOf(t);
      const h = smooth(10, 13, t); // hadronized fraction (radial)
      const rhoC = 1 - h; // QGP core radius in units of the ellipse
      const rz = Math.max(2.2, az * sc);
      const rx = ax * sc;
      // glow strength: bright slab at first, thermal glow takes over from the pre-equilibrium marks
      const coreA = t < 0.3 ? 1 : 0.55 + 0.45 * smooth(0.3, 1, t);
      if (rhoC > 0.01) {
        // boost-invariant slab: the same along z, temperature profile only across the beam (hot centre, cooler rim)
        const hx = rx * rhoC;
        const gr = g.createLinearGradient(0, cy - hx, 0, cy + hx);
        const prof = (u: number) => (t >= 10 ? 1 : T * (1.3 - 0.3 * u * u));
        for (const u of [-1, -0.7, -0.35, 0, 0.35, 0.7, 1]) gr.addColorStop((u + 1) / 2, tColor(prof(u)));
        g.save();
        g.globalAlpha = coreA;
        g.fillStyle = gr;
        slabPath(g, cx, cy, rz, hx);
        g.fill();
        g.restore();
      }

      // velocity arrows, length ∝ local velocity on one scale (reference arrow bottom left). Early (t < ~1.5 fm/c): the slab
      // is still thin, so the arrows sit at its two faces at every height of the overlap: each face moves out at v_z = 0.9 c
      // while nothing moves sideways yet. Later: a grid inside, v_z = z/t (= 0.9 · z/z_edge) and v_x = v_T(t) · x/x_edge.
      const KV = Math.min(40, 3.4 * sc);
      const edgeA = smooth(0.02, 0.12, t) * (1 - smooth(1.1, 1.7, t));
      const arrA = smooth(1.1, 1.7, t) * (1 - smooth(9, 11, t));
      if (edgeA > 0.02) {
        g.globalAlpha = 0.9 * edgeA;
        for (const gx of [-0.8, -0.48, -0.16, 0.16, 0.48, 0.8]) {
          const y0 = cy - gx * rx;
          for (const sgn of [-1, 1]) {
            const x0 = cx + sgn * (rz + 2);
            arrow(g, x0, y0, x0 + sgn * 0.9 * KV, y0 - vxOf(t) * gx * KV, th.fg, 1.1);
          }
        }
        g.globalAlpha = 1;
      }
      if (arrA > 0.02) {
        for (const gz of [-0.75, -0.4, 0, 0.4, 0.75]) {
          for (const gx of [-0.6, 0, 0.6]) {
            if (gz === 0 && gx === 0) continue;
            const x0 = cx + gz * rz;
            const y0 = cy - gx * rx;
            const vz = 0.9 * gz;
            const vx = vxOf(t) * gx;
            const col = luminance(tColor(prof3(gz, gx))) > 0.5 ? 'rgba(12,10,14,0.85)' : 'rgba(255,255,255,0.9)';
            g.globalAlpha = arrA;
            arrow(g, x0, y0, x0 + vz * KV, y0 - vx * KV, col, 1.1);
          }
        }
        g.globalAlpha = 1;
      }
      const ra = Math.max(edgeA, arrA) * 0.9;
      if (ra > 0.02) {
        g.globalAlpha = ra;
        arrow(g, 16, h0(), 16 + 0.5 * KV, h0(), th.fg, 1.2);
        g.globalAlpha = 1;
        text(g, lab('flowRef'), 16 + 0.5 * KV + 8, h0() + 4, { mono: true, alpha: ra * 0.8 });
      }

      // hadrons: appear from the surface inward; comoving until freeze-out, then free streaming
      if (t >= 10) {
        const tH = tempOf(t);
        const col = tColor(tH);
        const tt = Math.min(t, TF);
        const azf = azOf(tt) * sc;
        const axf = axOf(tt) * sc;
        const flowZ = 0.9;
        const flowX = vxOf(TF);
        const dR = clamp(0.28 * sc, 1.6, 2.6);
        const streaming = t > TF;
        const dtS = Math.max(0, t - TF);
        // trails
        if (streaming) {
          g.strokeStyle = col;
          g.globalAlpha = 0.16;
          g.lineWidth = 1;
          g.beginPath();
          for (const hd of hadrons) {
            const x0 = cx + hd.rz * azOf(TF) * sc;
            const y0 = cy - hd.rx * axOf(TF) * sc;
            let vz = hd.rz * flowZ + hd.thz;
            let vx = hd.rx * flowX + hd.thx;
            const vm = Math.hypot(vz, vx);
            if (vm > 0.98) {
              vz *= 0.98 / vm;
              vx *= 0.98 / vm;
            }
            const d0 = Math.max(0, dtS - 5);
            g.moveTo(x0 + vz * d0 * sc, y0 - vx * d0 * sc);
            g.lineTo(x0 + vz * dtS * sc, y0 - vx * dtS * sc);
          }
          g.stroke();
        }
        g.fillStyle = col;
        for (const hd of hadrons) {
          const born = smooth(rhoC + 0.04, rhoC - 0.02, hd.rho) * (t < 13 ? 1 : 1);
          const vis = hd.rho >= rhoC ? 1 : 0;
          const al = Math.max(vis, born);
          if (al < 0.02) continue;
          let x = cx + hd.rz * azf;
          let y = cy - hd.rx * axf;
          if (streaming) {
            let vz = hd.rz * flowZ + hd.thz;
            let vx = hd.rx * flowX + hd.thx;
            const vm = Math.hypot(vz, vx);
            if (vm > 0.98) {
              vz *= 0.98 / vm;
              vx *= 0.98 / vm;
            }
            x += vz * dtS * sc;
            y -= vx * dtS * sc;
          }
          if (x < -10 || x > w0() + 10) continue;
          g.globalAlpha = al * 0.95;
          g.beginPath();
          g.arc(x, y, dR, 0, Math.PI * 2);
          g.fill();
        }
        g.globalAlpha = 1;
        // freeze-out: last scatterings
        if (t > 13 && t < TF + 0.5) {
          g.strokeStyle = th.fg;
          g.lineWidth = 1;
          for (const fl of flashes) {
            const d = Math.abs(t - fl.t);
            if (d > 0.45 || t > TF) continue;
            const hd = hadrons[fl.k];
            if (!hd) continue;
            g.globalAlpha = (1 - d / 0.45) * 0.9;
            g.beginPath();
            g.arc(cx + hd.rz * azf, cy - hd.rx * axf, dR + 3 + 4 * (d / 0.45), 0, Math.PI * 2);
            g.stroke();
          }
          g.globalAlpha = 1;
        }
      }
    }
    // small accessors so fireball helpers can see the latest canvas size
    let lw = 1;
    let lh = 1;
    const w0 = () => lw;
    const h0 = () => lh - 62 - 22;
    const prof3 = (_gz: number, gx: number) => tempOf(t) * (1.3 - 0.3 * gx * gx);

    function drawInset(g: CanvasRenderingContext2D, w: number, h: number, k: number) {
      const S = clamp(Math.min(w * 0.3, h * 0.42), 96, 170);
      const ix = w - S / 2 - 14;
      const iy = 86 + S / 2 + 12;
      const si = S / (2 * R + B_FM + 3);
      g.globalAlpha = k;
      text(g, lab('endView'), ix, iy - S / 2 - 8, { align: 'center', alpha: 0.7 * k });
      g.lineWidth = 1;
      g.strokeStyle = th.fg;
      for (const [nuc, sg] of [[nucA, 1], [nucB, -1]] as [Nucleon[], 1 | -1][]) {
        g.globalAlpha = 0.35 * k;
        g.beginPath();
        g.arc(ix, iy - sg * (B_FM / 2) * si, R * si, 0, Math.PI * 2);
        g.stroke();
        for (const n of nuc) {
          g.globalAlpha = k * (n.part ? 1 : 0.4);
          g.fillStyle = n.part ? th.accent : th.fg;
          g.beginPath();
          g.arc(ix + n.y * si, iy - (n.x + sg * B_FM / 2) * si, 1.2, 0, Math.PI * 2);
          g.fill();
        }
      }
      // b between the centres
      g.globalAlpha = 0.9 * k;
      g.strokeStyle = th.fg;
      g.lineWidth = 1;
      const bx = ix - R * si - 10;
      g.beginPath();
      g.moveTo(bx, iy - (B_FM / 2) * si);
      g.lineTo(bx, iy + (B_FM / 2) * si);
      g.moveTo(bx - 3, iy - (B_FM / 2) * si);
      g.lineTo(bx + 3, iy - (B_FM / 2) * si);
      g.moveTo(bx - 3, iy + (B_FM / 2) * si);
      g.lineTo(bx + 3, iy + (B_FM / 2) * si);
      g.stroke();
      text(g, `$b = ${fmt(B_FM)}$ fm`, bx - 5, iy + 4, { mono: true, align: 'right', alpha: 0.9 * k });
      // legend
      const ly = iy + S / 2 + 14;
      g.globalAlpha = k;
      g.fillStyle = th.accent;
      g.beginPath();
      g.arc(ix - S / 2 + 4, ly - 4, 3, 0, Math.PI * 2);
      g.fill();
      text(g, `${lab('participants')} ${fmt(nPart)}`, ix - S / 2 + 12, ly, { alpha: 0.85 * k });
      g.fillStyle = th.fg;
      g.globalAlpha = 0.45 * k;
      g.beginPath();
      g.arc(ix - S / 2 + 4, ly + 12, 3, 0, Math.PI * 2);
      g.fill();
      text(g, `${lab('spectators')} ${fmt(nTot - nPart)}`, ix - S / 2 + 12, ly + 16, { alpha: 0.85 * k });
      g.globalAlpha = 1;
    }

    /**
     * Minkowski diagram (z across, t up, c = 1): the receding nuclei on the light cone t = |z|, fluid worldlines z = v t from the
     * collision point (so v_z = z/t), the hyperbola of constant proper time τ = √(t² − z²) = 10 fm/c, and the present time t
     * as a horizontal line between the nuclei: that line is the slab drawn in the main view.
     */
    function drawSpacetime(g: CanvasRenderingContext2D, w: number, k: number) {
      const narrow = w < 520;
      const W = narrow ? 128 : 196;
      const H = narrow ? 92 : 132;
      const x0 = narrow ? 12 : 18;
      const y0 = narrow ? 30 : 34;
      const TM = 12;
      const s = Math.min(W / (2 * TM), H / TM);
      const ox = x0 + W / 2;
      const oy = y0 + H;
      const P = (z: number, tt: number): [number, number] => [ox + z * s, oy - tt * s];
      const ink = th.fg;
      g.save();
      g.globalAlpha = k;
      text(g, lab('st.title'), x0, y0 - 16, { alpha: 0.85 * k });
      // axes
      g.strokeStyle = ink;
      g.lineWidth = 1;
      g.globalAlpha = 0.45 * k;
      g.beginPath();
      g.moveTo(...P(-TM, 0));
      g.lineTo(...P(TM, 0));
      g.moveTo(...P(0, 0));
      g.lineTo(...P(0, TM));
      g.stroke();
      text(g, '$z$', P(TM, 0)[0] + 4, oy + 4, { alpha: 0.7 * k });
      text(g, '$t$', ox + 4, y0 + 6, { alpha: 0.7 * k });
      // light cone: where the two nuclei are
      g.globalAlpha = 0.6 * k;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(...P(-TM, TM));
      g.lineTo(...P(0, 0));
      g.lineTo(...P(TM, TM));
      g.stroke();
      // fluid worldlines z = v t
      g.strokeStyle = th.accent;
      g.lineWidth = 1;
      g.globalAlpha = 0.55 * k;
      g.beginPath();
      for (const v of [-0.75, -0.5, -0.25, 0.25, 0.5, 0.75]) {
        g.moveTo(...P(0, 0));
        g.lineTo(...P(v * TM, TM));
      }
      g.stroke();
      // constant proper time
      g.strokeStyle = ink;
      g.setLineDash([2, 3]);
      g.globalAlpha = 0.6 * k;
      for (const tau of [10]) {
        g.beginPath();
        let started = false;
        for (let zz = -TM; zz <= TM + 1e-6; zz += 0.25) {
          const tt = Math.sqrt(tau * tau + zz * zz);
          if (tt > TM) {
            started = false;
            continue;
          }
          const [px, py] = P(zz, tt);
          if (!started) {
            g.moveTo(px, py);
            started = true;
          } else g.lineTo(px, py);
        }
        g.stroke();
      }
      g.setLineDash([]);
      // label left of the t axis, just under the vertex of the hyperbola
      if (!narrow) text(g, lab('st.tau'), ox - 5, P(0, 10)[1] + 12, { alpha: 0.7 * k, align: 'right', size: 11 });
      // now: the slab between the two nuclei
      const tn = clamp(t, 0, TM);
      g.strokeStyle = th.accent;
      g.lineWidth = 2;
      g.globalAlpha = 0.95 * k;
      g.beginPath();
      g.moveTo(...P(-0.9 * tn, tn));
      g.lineTo(...P(0.9 * tn, tn));
      g.stroke();
      g.fillStyle = ink;
      for (const sg of [-1, 1]) {
        const [px, py] = P(sg * tn, tn);
        g.beginPath();
        g.arc(px, py, 2.2, 0, Math.PI * 2);
        g.fill();
      }
      // below the z axis: the rule every line obeys
      text(g, lab('st.law'), ox, oy + 17, { alpha: 0.9 * k, color: th.accent, align: 'center' });
      g.restore();
    }

    function phaseOf(tt: number): string {
      if (st === 'approach' || st === 'lorentz') return lab(st === 'approach' ? 'ph.approach' : 'ph.lorentz');
      if (tt < -0.2) return lab('ph.impact');
      if (tt < 0.3) return lab('ph.initial');
      if (tt < 1) return lab('ph.preeq');
      if (tt < 10) return lab('ph.qgp');
      if (tt < 13) return lab('ph.hadronization');
      if (tt < 20) return lab('ph.hadrongas');
      return lab('ph.free');
    }

    function drawClock(g: CanvasRenderingContext2D, w: number) {
      const i = STATES.indexOf(st);
      if (i <= 1) {
        text(g, phaseOf(t), w - 16, 28, { align: 'right', alpha: 0.9 });
        return;
      }
      const tt = Math.abs(t) < 0.0005 ? 0 : t;
      const digits = Math.abs(tt) < 1 ? 2 : Math.abs(tt) < 10 ? 1 : 0;
      const ts = `${tt < 0 ? '−' : ''}${fmt(Math.abs(tt), { minimumFractionDigits: tt === 0 ? 0 : digits, maximumFractionDigits: digits })}`;
      text(g, `t = ${ts} fm/c`, w - 16, 28, { align: 'right', mono: true, size: 13, alpha: 0.95 });
      text(g, tt === 0 ? '0 s' : `≈ ${sciSeconds(tt, fmt)}`, w - 16, 46, { align: 'right', mono: true, alpha: 0.55 });
      text(g, phaseOf(t), w - 16, 64, { align: 'right', alpha: 0.9 });
    }

    /** Temperature key (right edge): T/T_c from 0.7 to 3.4, ticks at T_c and 3 T_c. */
    function drawKey(g: CanvasRenderingContext2D, w: number, _h: number, top: number, bot: number) {
      const a = smooth(0.2, 0.6, t) * (st === 'free-stream' || t > 22 ? 0.5 : 1) * (1 - inset);
      if (a < 0.02) return;
      const kh = clamp((bot - top) * 0.45, 60, 110);
      const x = w - 22;
      const y0 = top + 4;
      g.globalAlpha = a;
      for (let i = 0; i < kh; i++) {
        g.fillStyle = tColor(3.4 - (2.7 * i) / kh);
        g.fillRect(x, y0 + i, 8, 1.5);
      }
      const yOf = (tt: number) => y0 + ((3.4 - tt) / 2.7) * kh;
      g.strokeStyle = th.fg;
      g.lineWidth = 1;
      g.globalAlpha = a * 0.8;
      for (const tt of [1, 3]) {
        g.beginPath();
        g.moveTo(x - 3, yOf(tt));
        g.lineTo(x, yOf(tt));
        g.stroke();
      }
      text(g, '$3\\,T_c$', x - 6, yOf(3) + 4, { mono: true, align: 'right', alpha: a * 0.8 });
      text(g, '$T_c$', x - 6, yOf(1) + 4, { mono: true, align: 'right', alpha: a * 0.8 });
      text(g, lab('tempKey'), x + 8, y0 - 8, { align: 'right', alpha: a * 0.75 });
      g.globalAlpha = 1;
    }

    function drawTimeline(g: CanvasRenderingContext2D, w: number, h: number) {
      const a = smooth(-0.3, 0.2, t);
      if (a < 0.02) return;
      const x0 = 20;
      // phones: the page's ▲/▼ buttons sit in the bottom-right corner, so the bar stops short of them and sits a little higher
      const narrow = w < 520;
      const x1 = narrow ? w - 78 : w - 20;
      const y = h - (narrow ? 34 : 24);
      const L0 = Math.log10(0.1);
      const L1 = Math.log10(T_END);
      const X = (tt: number) => x0 + ((Math.log10(Math.max(0.1, tt)) - L0) / (L1 - L0)) * (x1 - x0);
      g.globalAlpha = a;
      // temperature along time: colour of the bar encodes T(t)
      const seg = (t0: number, t1: number, col: (tt: number) => string, dash = false) => {
        const xa = X(t0);
        const xb = X(t1);
        const n = Math.max(2, Math.round(xb - xa));
        for (let i = 0; i < n; i++) {
          const tt = t0 * Math.pow(t1 / t0, (i + 0.5) / n);
          g.fillStyle = col(tt);
          if (dash && i % 6 > 3) continue;
          g.fillRect(xa + (i * (xb - xa)) / n, y - 3, (xb - xa) / n + 0.5, 5);
        }
      };
      seg(0.1, 0.3, () => tColor(3.2), true);
      seg(0.3, 1, (tt) => tColor(tempOf(tt)));
      seg(1, 10, (tt) => tColor(tempOf(tt)));
      seg(10, 13, () => tColor(1));
      seg(13, 20, (tt) => tColor(tempOf(tt)));
      g.fillStyle = th.fg;
      g.globalAlpha = a * 0.35;
      for (let xx = X(20); xx < x1; xx += 6) g.fillRect(xx, y - 1, 3, 2);
      g.globalAlpha = a;
      // ticks
      g.strokeStyle = th.fg;
      g.lineWidth = 1;
      for (const tt of [0.1, 1, 10]) {
        g.globalAlpha = a * 0.6;
        g.beginPath();
        g.moveTo(X(tt), y + 4);
        g.lineTo(X(tt), y + 8);
        g.stroke();
        text(g, tt < 1 ? fmt(tt) : fmt(tt, { useGrouping: false }), X(tt), y + 20, { mono: true, align: 'center', alpha: a * 0.65 });
      }
      text(g, 'fm/c', x1, y + 20, { mono: true, align: 'right', alpha: a * 0.5 });
      // phase names where they fit
      const names: [number, number, string][] = [
        [0.1, 1, lab('tl.preeq')],
        [1, 10, lab('tl.qgp')],
        [13, 20, lab('tl.hadrons')],
        [20, T_END, lab('tl.free')],
      ];
      for (const [t0, t1, nm] of names) {
        const mid = (X(t0) + X(t1)) / 2;
        g.font = FONT_SANS;
        const tw = g.measureText(nm).width;
        // the cursor triangle sits just above the bar: a name it would run into fades out instead
        const nearCursor = Math.abs(X(clamp(t, 0.1, T_END)) - mid) < tw / 2 + 8;
        if (tw < X(t1) - X(t0) - 6) text(g, nm, mid, y - 10, { align: 'center', alpha: a * (nearCursor ? 0.12 : 0.7) });
      }
      // cursor
      const xc = X(clamp(t, 0.1, T_END));
      g.fillStyle = th.fg;
      g.globalAlpha = a;
      g.beginPath();
      g.moveTo(xc, y - 5);
      g.lineTo(xc - 4, y - 12 + 0);
      g.lineTo(xc + 4, y - 12 + 0);
      g.closePath();
      g.fill();
      g.globalAlpha = 1;
    }

    return {
      setState(state: string, opts: SetStateOptions) {
        if (!(STATES as readonly string[]).includes(state)) return;
        st = state as St;
        // default progress: final frame, unless the engine says it is entering from below / scrolling back
        prog = opts.direction === -1 ? 1 : opts.immediate ? 1 : 0;
        retarget(opts.immediate);
      },
      setProgress(p: number) {
        prog = clamp(p);
        retarget(false);
      },
      resize(w, h) {
        lw = w;
        lh = h;
        c.resize(w, h);
      },
      setActive: c.setActive,
      dispose: c.dispose,
    };
  },
};
export default mod;
