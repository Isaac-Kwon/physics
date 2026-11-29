/**
 * obs.event — T2/T4, steps. A collision seen along the beam (transverse plane) of a CMS-like detector, B = 3.8 T.
 * Tracks: circles of radius R = p_T/(0.3 B) inside the tracker (1.1 m, drawn to scale); outside the tracker the layer radii are
 * schematic (calorimeters, muon chambers). Calorimeter wedges: length ∝ log(1 + E), colour = E (viridis).
 * Four simulated events (toy kinematics, deterministic):
 *   Z → μ⁺μ⁻ (states event, vertex, pair): μ p_T 44 and 41 GeV, Δφ = 2.95, η = 0.40 / −0.385 → m_μμ computed from the
 *     four-vectors (91 GeV); ~14 soft tracks; one K⁰_S → π⁺π⁻ decaying 10 cm from the primary vertex.
 *   W → eν (missing): electron p_T 38 GeV + soft tracks; p_T^miss = −Σ visible p_T (computed, not set).
 *   long-lived neutral → 3 tracks at r = 0.55 m (displaced): no inner hits; back-extrapolations miss the primary vertex.
 *   mono-jet (invisible): one jet of tracks + neutral deposits, nothing opposite; p_T^miss computed.
 * States:
 *   event: the Z event, layer names. vertex: zoom ×3.6 on the inner tracker, dashed back-extrapolations meet at the primary vertex,
 *   the V of the K⁰_S meets 10 cm away (its unseen flight path dotted). pair: muons in the accent colour reach the muon chambers;
 *   their p_T arrows and their sum. missing: W event; p_T arrows head to tail; the dashed arrow closes the sum = neutrino.
 *   displaced, invisible: as above. lightReady.
 */
import type { SceneModule } from '../shared/types';
import { mulberry32, smooth } from '../shared/canvas2d';
import { build, clamp, createStage, kit, xfade, type G } from './_obs-common';

const STATES = ['event', 'vertex', 'pair', 'missing', 'displaced', 'invisible'] as const;
const B = 3.8;
const RT = 1.1; // tracker radius, m

type Kind = 'mu' | 'e' | 'had' | 'jet';
interface Trk {
  x0: number;
  y0: number;
  phi: number;
  pT: number;
  q: number;
  kind: Kind;
  tag?: 'k0' | 'llp';
}
interface Dep {
  phi: number;
  E: number;
  ecal: number; // fraction in ECAL
}
interface Ev {
  trks: Trk[];
  deps: Dep[];
  miss?: { px: number; py: number };
}

const kappa = (t: Trk) => (t.q * 0.3 * B) / t.pT; // signed curvature, 1/m (q>0 turns clockwise for B out of page)
function at(t: Trk, s: number): [number, number] {
  const k = kappa(t);
  const ph = t.phi - k * s;
  return [t.x0 + (Math.sin(t.phi) - Math.sin(ph)) / k, t.y0 - (Math.cos(t.phi) - Math.cos(ph)) / k];
}
/** Arc length at which the track leaves the tracker (Infinity if it curls up inside). */
function exitS(t: Trk): number {
  const R = 1 / Math.abs(kappa(t));
  const smax = Math.min(Math.PI * R * 1.999, 6);
  for (let s = 0; s < smax; s += 0.004) {
    const [x, y] = at(t, s);
    if (x * x + y * y > RT * RT) return s;
  }
  return Infinity;
}
const angleAt = (t: Trk, s: number) => t.phi - kappa(t) * s;

function softTracks(rnd: () => number, n: number, out: Trk[], deps: Dep[]) {
  for (let i = 0; i < n; i++) {
    const pT = 0.35 + -Math.log(1 - rnd() * 0.99) * 0.9;
    const t: Trk = { x0: 0, y0: 0, phi: rnd() * Math.PI * 2, pT, q: rnd() < 0.5 ? 1 : -1, kind: 'had' };
    out.push(t);
  }
  for (let i = 0; i < Math.round(n / 3); i++) deps.push({ phi: rnd() * Math.PI * 2, E: 0.5 + rnd() * 2, ecal: rnd() < 0.6 ? 1 : 0 });
}

function makeEvents() {
  const rnd = mulberry32(2718);
  // Z → μμ
  const Z: Ev = { trks: [], deps: [] };
  const mu1: Trk = { x0: 0, y0: 0, phi: 0.62, pT: 44, q: 1, kind: 'mu' };
  const mu2: Trk = { x0: 0, y0: 0, phi: 0.62 + 2.95, pT: 41, q: -1, kind: 'mu' };
  Z.trks.push(mu1, mu2);
  softTracks(rnd, 14, Z.trks, Z.deps);
  const kphi = -1.05;
  const kr = 0.1;
  const kx = kr * Math.cos(kphi);
  const ky = kr * Math.sin(kphi);
  Z.trks.push({ x0: kx, y0: ky, phi: kphi + 0.24, pT: 0.95, q: 1, kind: 'had', tag: 'k0' });
  Z.trks.push({ x0: kx, y0: ky, phi: kphi - 0.27, pT: 0.8, q: -1, kind: 'had', tag: 'k0' });
  Z.deps.push({ phi: 2.2, E: 4, ecal: 1 }, { phi: 2.26, E: 2.5, ecal: 1 });
  const eta1 = 0.4;
  const eta2 = -0.385;
  const mZ = Math.sqrt(2 * mu1.pT * mu2.pT * (Math.cosh(eta1 - eta2) - Math.cos(mu2.phi - mu1.phi)));

  // W → eν
  const Wv: Ev = { trks: [], deps: [] };
  const el: Trk = { x0: 0, y0: 0, phi: 1.72, pT: 38, q: -1, kind: 'e' };
  Wv.trks.push(el);
  softTracks(rnd, 11, Wv.trks, Wv.deps);
  Wv.deps.push({ phi: 1.72, E: 38 * Math.cosh(0.3), ecal: 1 });

  // long-lived neutral particle decaying at r = 0.55 m
  const LL: Ev = { trks: [], deps: [] };
  softTracks(rnd, 12, LL.trks, LL.deps);
  const dphi = 0.35;
  const dx = 0.55 * Math.cos(dphi);
  const dy = 0.55 * Math.sin(dphi);
  for (const [o, p, q] of [
    [0.32, 7, 1],
    [-0.2, 5, -1],
    [0.06, 3.5, 1],
  ] as const)
    LL.trks.push({ x0: dx, y0: dy, phi: dphi + o, pT: p, q, kind: 'had', tag: 'llp' });

  // mono-jet
  const MJ: Ev = { trks: [], deps: [] };
  softTracks(rnd, 8, MJ.trks, MJ.deps);
  const jphi = -2.5;
  const jp = [62, 41, 30, 22, 15, 11, 8, 6, 4];
  jp.forEach((p, i) => MJ.trks.push({ x0: 0, y0: 0, phi: jphi + (rnd() - 0.5) * 0.24, pT: p, q: i % 2 ? 1 : -1, kind: 'jet' }));
  MJ.deps.push({ phi: jphi + 0.03, E: 70, ecal: 0.7 }, { phi: jphi - 0.06, E: 45, ecal: 0.2 });

  // p_T balance (visible = tracks + deposits that have no track; deposits of tracks are not double-counted)
  for (const ev of [Wv, MJ]) {
    let sx = 0;
    let sy = 0;
    for (const t of ev.trks) {
      const ph = t.tag ? t.phi : t.phi;
      sx += t.pT * Math.cos(ph);
      sy += t.pT * Math.sin(ph);
    }
    if (ev === MJ)
      for (const d of ev.deps.slice(-2)) {
        sx += d.E * Math.cos(d.phi);
        sy += d.E * Math.sin(d.phi);
      }
    ev.miss = { px: -sx, py: -sy };
  }
  return { Z, Wv, LL, MJ, mZ, mu1, mu2, el, kx, ky, dx, dy };
}

type P = { z: number; w: number; ll: number; mj: number; zoom: number; lab: number; mu: number; vec: number; vtx: number };
const T: Record<string, P> = {
  event: { z: 1, w: 0, ll: 0, mj: 0, zoom: 1, lab: 1, mu: 0, vec: 0, vtx: 0 },
  vertex: { z: 1, w: 0, ll: 0, mj: 0, zoom: 7, lab: 0, mu: 0, vec: 0, vtx: 1 },
  pair: { z: 1, w: 0, ll: 0, mj: 0, zoom: 1, lab: 0, mu: 1, vec: 1, vtx: 0 },
  missing: { z: 0, w: 1, ll: 0, mj: 0, zoom: 1, lab: 0, mu: 0, vec: 1, vtx: 0 },
  displaced: { z: 0, w: 0, ll: 1, mj: 0, zoom: 1, lab: 0, mu: 0, vec: 0, vtx: 0 },
  invisible: { z: 0, w: 0, ll: 0, mj: 1, zoom: 1, lab: 0, mu: 0, vec: 1, vtx: 0 },
};
const GROW: readonly string[] = ['event', 'missing', 'displaced', 'invisible'];

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx) {
    const K = kit(ctx);
    const L = (k: string) => ctx.label(k);
    const E = makeEvents();
    const exits = new Map<Trk, number>();
    for (const ev of [E.Z, E.Wv, E.LL, E.MJ]) for (const t of ev.trks) exits.set(t, exitS(t));
    const fmt = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });

    return createStage<P>(ctx, {
      states: STATES,
      targets: T,
      tau: 0.4,
      anim: { event: 1, missing: 1, displaced: 1, invisible: 1 },
      draw(g: G, s, P, env) {
        const W = s.w;
        const H = s.h;
        const narrow = W < 560;
        const Rd = Math.min(W * (narrow ? 0.47 : 0.4), H * 0.47);
        const cx = narrow ? W / 2 : W * 0.42;
        const cy = H / 2;
        const sT = (0.46 * Rd) / RT; // px per metre in the tracker
        // zoom centres between the primary and the K0 vertex
        const zf = (P.zoom - 1) / 6;
        const fx = E.kx * 0.5 * zf;
        const fy = E.ky * 0.5 * zf;
        const X = (x: number) => cx + (x - fx) * sT * P.zoom;
        const Y = (y: number) => cy - (y - fy) * sT * P.zoom;
        const outerA = clamp(1 - (P.zoom - 1) * 1.5);
        const grow = GROW.includes(env.state) && env.dir > 0 ? build(env.ts, 0.9) : 1;

        // --- detector layers
        const rr = (f: number) => f * Rd;
        g.save();
        g.beginPath();
        g.rect(0, 0, W, H);
        g.clip();
        for (const r of [0.03, 0.07, 0.11, 0.16, 0.25, 0.4, 0.55, 0.7, 0.85, 1.0]) K.ring(g, X(0), Y(0), r * sT * P.zoom, K.fg, 0.13, 1);
        K.ring(g, X(0), Y(0), RT * sT * P.zoom, K.fg, 0.4, 1);
        K.ring(g, X(0), Y(0), 0.022 * sT * P.zoom, K.fg, 0.45, 1); // beam pipe
        if (outerA > 0.01) {
          for (const [a, b2, al] of [
            [0.5, 0.6, 0.35],
            [0.62, 0.78, 0.3],
            [0.84, 0.88, 0.3],
            [0.92, 0.96, 0.3],
          ] as const) {
            K.ring(g, cx, cy, rr(a), K.fg, al * outerA, 1);
            K.ring(g, cx, cy, rr(b2), K.fg, al * outerA, 1);
          }
        }
        // layer names
        if (P.lab > 0.01 && outerA > 0.5) {
          const lx = cx + Rd + 14;
          const la = P.lab;
          const items: [number, string][] = [
            [0.3, L('tracker')],
            [0.6, L('ecal')],
            [0.72, L('hcal')],
            [0.9, L('muon')],
          ];
          if (!narrow)
            for (const [f, lab] of items) {
              const yy = cy - rr(f) * 0.5;
              const xx = cx + rr(f) * Math.cos(Math.asin(0.5));
              K.line(g, xx, yy, lx - 4, yy, K.fg, 0.3 * la, 1);
              K.txt(g, lab, lx, yy, { alpha: 0.8 * la });
            }
          K.txt(g, L('beamNote'), narrow ? 10 : lx, H - 18, { alpha: 0.6 * la });
        }

        // --- events
        const drawEv = (ev: Ev, a: number, hiMu: number) => {
          if (a < 0.01) return;
          for (const t of ev.trks) {
            const se = exits.get(t)!;
            const isMu = t.kind === 'mu';
            const col = isMu ? (hiMu > 0 ? K.accent : K.fg) : t.kind === 'e' ? K.accent : t.tag === 'k0' || t.tag === 'llp' ? K.accent2 : K.fg;
            const dim = hiMu > 0 && !isMu ? 1 - 0.6 * hiMu : 1;
            const baseA = (t.kind === 'had' && !t.tag ? 0.55 : 0.95) * dim * a;
            const len = Math.min(se === Infinity ? Math.PI / Math.abs(kappa(t)) : se, 6) * grow;
            const steps = Math.max(8, Math.ceil(len / 0.01));
            g.save();
            g.strokeStyle = col;
            g.globalAlpha = Math.min(1, baseA * K.k);
            g.lineWidth = isMu || t.kind === 'e' ? 1.6 : 1;
            g.beginPath();
            for (let i = 0; i <= steps; i++) {
              const [x, y] = at(t, (len * i) / steps);
              if (i) g.lineTo(X(x), Y(y));
              else g.moveTo(X(x), Y(y));
            }
            g.stroke();
            g.restore();
            // beyond the tracker (schematic radii)
            if (se !== Infinity && grow >= 1 && outerA > 0.01) {
              const [ex, ey] = at(t, se);
              const ps = Math.atan2(ey, ex);
              const ux = Math.cos(ps);
              const uy = -Math.sin(ps);
              if (isMu) {
                K.line(g, cx + ux * rr(0.46), cy + uy * rr(0.46), cx + ux * rr(0.97), cy + uy * rr(0.97), col, baseA * outerA * 0.9, 1.4);
                for (const f of [0.86, 0.94]) {
                  const hx = cx + ux * rr(f);
                  const hy = cy + uy * rr(f);
                  K.line(g, hx - uy * 5, hy + ux * 5, hx + uy * 5, hy - ux * 5, col, baseA * outerA, 2.5);
                }
              }
              const Ed = isMu ? 2 : t.kind === 'e' ? t.pT * 1.05 : t.pT;
              const ec = isMu ? 0.5 : t.kind === 'e' ? 1 : 0.3;
              wedge(ps, Ed, ec, a * dim * outerA);
            }
          }
          for (const d of ev.deps) wedge(d.phi, d.E, d.ecal, a * outerA * (hiMu > 0 ? 1 - 0.5 * hiMu : 1) * (grow >= 1 ? 1 : 0));
        };
        const wedge = (phi: number, Ed: number, ecal: number, a: number) => {
          if (a < 0.01) return;
          const t = clamp(Math.log10(1 + Ed) / 2.2);
          const lenTot = Math.log10(1 + Ed) * 0.12;
          const w = 0.035;
          const seg = (r0: number, r1max: number, frac: number) => {
            const l = lenTot * frac;
            if (l <= 0.001) return;
            const r1 = Math.min(r1max, r0 + l);
            g.save();
            g.fillStyle = K.seq(t);
            g.globalAlpha = Math.min(1, 0.9 * a);
            g.beginPath();
            g.arc(cx, cy, rr(r0), -phi - w, -phi + w);
            g.arc(cx, cy, rr(r1), -phi + w, -phi - w, true);
            g.closePath();
            g.fill();
            g.restore();
          };
          seg(0.505, 0.6, ecal * 1.6);
          seg(0.625, 0.78, (1 - ecal) * 1.3);
        };
        drawEv(E.Z, xfade(P.z), P.mu);
        drawEv(E.Wv, xfade(P.w), 0);
        drawEv(E.LL, xfade(P.ll), 0);
        drawEv(E.MJ, xfade(P.mj), 0);

        // --- vertex state: back-extrapolations, primary and secondary vertex, unseen K0 path
        if (P.vtx > 0.01) {
          const a = P.vtx;
          for (const t of E.Z.trks) {
            if (t.tag) continue;
            // the track starts at the vertex: draw a short dashed lead-in to mark "points back"
          }
          K.line(g, X(0), Y(0), X(E.kx), Y(E.ky), K.fg, 0.7 * a, 1.25, [2, 4]);
          for (const t of E.Z.trks.filter((u) => u.tag === 'k0')) {
            const [bx, by] = at(t, -0.06);
            K.line(g, X(bx), Y(by), X(t.x0), Y(t.y0), K.accent2, 0.7 * a, 1, [3, 3]);
          }
          K.ring(g, X(0), Y(0), 5, K.accent, a, 1.5);
          K.ring(g, X(E.kx), Y(E.ky), 5, K.accent2, a, 1.5);
          K.txt(g, L('pv'), X(0) - 12, Y(0) - 14, { align: 'right', alpha: 0.9 * a });
          K.txt(g, L('sv'), X(E.kx) + 12, Y(E.ky) + 4, { alpha: 0.9 * a, color: K.accent2 });
          K.txt(g, L('unseen'), (X(0) + X(E.kx)) / 2 - 10, (Y(0) + Y(E.ky)) / 2 + 2, { align: 'right', alpha: 0.75 * a });
          // 10 cm scale bar
          const bw = 0.1 * sT * P.zoom;
          const bx0 = 16;
          const by0 = H - 22;
          K.line(g, bx0, by0, bx0 + bw, by0, K.fg, 0.8 * a, 1);
          K.line(g, bx0, by0 - 4, bx0, by0 + 4, K.fg, 0.8 * a, 1);
          K.line(g, bx0 + bw, by0 - 4, bx0 + bw, by0 + 4, K.fg, 0.8 * a, 1);
          K.txt(g, '10 cm', bx0 + bw / 2, by0 - 11, { mono: true, align: 'center', alpha: 0.85 * a });
        }

        // --- displaced: back-extrapolations miss the primary vertex
        if (P.ll > 0.01) {
          const a = xfade(P.ll) * (grow >= 1 ? 1 : 0);
          for (const t of E.LL.trks.filter((u) => u.tag === 'llp')) {
            const [bx, by] = at(t, -0.45);
            K.line(g, X(bx), Y(by), X(t.x0), Y(t.y0), K.accent2, 0.6 * a, 1, [3, 3]);
          }
          K.ring(g, X(E.dx), Y(E.dy), 5, K.accent2, a, 1.5);
          K.ring(g, X(0), Y(0), 4, K.fg, 0.8 * a, 1.25);
          K.txt(g, L('dv'), X(E.dx) + 10, Y(E.dy) + 16, { alpha: 0.9 * a, color: K.accent2 });
          K.txt(g, L('pointsNowhere'), X(-0.25), Y(0.42), { align: 'center', alpha: 0.75 * a });
        }

        // --- p_T vectors
        if (P.vec > 0.01) {
          const a = P.vec;
          const ox = narrow ? W * 0.5 : W * 0.86;
          const oy = narrow ? H * 0.86 : H * 0.55;
          const box = narrow ? Math.min(W, H) * 0.13 : Math.min(W * 0.13, H * 0.3);
          if (P.z > 0.5 && P.mu > 0.01) {
            const sc = box / 44;
            const v1 = [E.mu1.pT * Math.cos(E.mu1.phi), E.mu1.pT * Math.sin(E.mu1.phi)];
            const v2 = [E.mu2.pT * Math.cos(E.mu2.phi), E.mu2.pT * Math.sin(E.mu2.phi)];
            K.arrow(g, ox, oy, ox + v1[0] * sc, oy - v1[1] * sc, { color: K.accent, alpha: a, width: 1.5 });
            K.arrow(g, ox, oy, ox + v2[0] * sc, oy - v2[1] * sc, { color: K.accent, alpha: a, width: 1.5 });
            const sx = v1[0] + v2[0];
            const sy = v1[1] + v2[1];
            K.arrow(g, ox, oy, ox + sx * sc, oy - sy * sc, { color: K.accent2, alpha: a, width: 2 });
            K.math(g, 'p_T^{\\mu^+}', ox + v1[0] * sc + 6, oy - v1[1] * sc - 6, { alpha: a, size: 14 });
            K.math(g, 'p_T^{\\mu^-}', ox + v2[0] * sc - 6, oy - v2[1] * sc + 12, { align: 'right', alpha: a, size: 14 });
            const mz = `m_{\\mu\\mu} = ${fmt(E.mZ)}\\ \\mathrm{GeV}`;
            K.math(g, mz, narrow ? W / 2 : ox, narrow ? 18 : oy + box + 26, { align: 'center', alpha: a, size: 15, color: K.accent });
            K.txt(g, L('zboson'), narrow ? W / 2 : ox, narrow ? 40 : oy + box + 48, { align: 'center', alpha: 0.8 * a });
          }
          const chain = (ev: Ev, lead: Trk[], scaleTo: number, tag: string) => {
            if (!ev.miss) return;
            const ms = Math.hypot(ev.miss.px, ev.miss.py);
            const sc = box / scaleTo;
            // all arrows from one origin: the leading object(s) summed, everything else summed, and the missing p_T that closes the sum
            let lx0 = 0;
            let ly0 = 0;
            let rx = 0;
            let ry = 0;
            for (const t of ev.trks) {
              if (lead.includes(t)) {
                lx0 += t.pT * Math.cos(t.phi);
                ly0 += t.pT * Math.sin(t.phi);
              } else {
                rx += t.pT * Math.cos(t.phi);
                ry += t.pT * Math.sin(t.phi);
              }
            }
            if (ev === E.MJ)
              for (const d of ev.deps.slice(-2)) {
                lx0 += d.E * Math.cos(d.phi);
                ly0 += d.E * Math.sin(d.phi);
              }
            K.arrow(g, ox, oy, ox + lx0 * sc, oy - ly0 * sc, { color: K.accent, alpha: a, width: 1.75 });
            if (Math.hypot(rx, ry) * sc > 3) K.arrow(g, ox, oy, ox + rx * sc, oy - ry * sc, { color: K.fg, alpha: 0.7 * a, width: 1.25, head: 5 });
            K.arrow(g, ox, oy, ox + ev.miss.px * sc, oy - ev.miss.py * sc, { color: K.accent2, alpha: a, width: 2, dash: [4, 3] });
            K.dot(g, ox, oy, 2.5, K.fg, a);
            // the same missing p_T drawn in the event display, from the collision point
            const mlen = rr(0.47);
            K.arrow(g, cx, cy, cx + (ev.miss.px / ms) * mlen, cy - (ev.miss.py / ms) * mlen, { color: K.accent2, alpha: a, width: 2, dash: [5, 4] });
            const lx = narrow ? W / 2 : ox;
            const ly = narrow ? 18 : oy + box + 26;
            K.math(g, `p_T^{\\mathrm{miss}} = ${fmt(ms)}\\ \\mathrm{GeV}`, lx, ly, { align: 'center', alpha: a, size: 15, color: K.accent2 });
            K.txt(g, tag, lx, ly + 22, { align: 'center', alpha: 0.85 * a });
          };
          if (P.w > 0.5) chain(E.Wv, [E.el], 38, L('neutrino'));
          if (P.mj > 0.5) {
            const lead = E.MJ.trks.filter((t) => t.kind === 'jet');
            chain(E.MJ, lead, 300, L('invisibleTag'));
          }
          if (!narrow && (P.w > 0.5 || P.mj > 0.5)) K.txt(g, L('arrowsNote'), ox, oy - box - 18, { align: 'center', alpha: 0.6 * a });
        }
        g.restore();
        void smooth;
      },
    });
  },
};
export default mod;
