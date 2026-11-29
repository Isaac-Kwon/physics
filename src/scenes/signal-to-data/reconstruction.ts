/**
 * sig.reconstruction — from hits to particles, on one simulated toy event (W → eν plus a jet, a muon, a photon,
 * a neutral hadron and soft tracks), transverse plane, B = 3.8 T (see _event.ts for the helix model).
 *   hits:     tracker hits (dots, incl. a few noise hits) and calorimeter tower energies (radial bars, log E).
 *   clusters: hits become cluster points (small crosses); inset: a 6 × 6 patch of 50 µm pixels, three fired, shaded by
 *             charge; the charge-weighted centre (accent) is closer to the true crossing than any pixel centre.
 *             Calorimeter clusters outlined.
 *   seeds:    triplets on the three innermost layers: true ones (accent) and random wrong combinations (dashed) that
 *             are dropped.
 *   tracks:   each seed is extended layer by layer (arc grows outward; a small search window at the next layer);
 *             pT labels on two tracks (R = pT / 0.3B).
 *   vertices: side view (beam axis z horizontal, radius up to 12 cm): the hard vertex (accent) and ~12 pile-up vertices
 *             spread with σz ≈ 4.5 cm, straight tracks in r–z. Inset ×40: a secondary vertex 3 mm from the primary;
 *             its tracks, extended back (dashed), miss the primary.
 *   objects:  particle-flow labels: electron (track + ECAL), photon (ECAL, no track; dashed line), muon (track to
 *             the muon chambers), charged hadrons, neutral hadron (HCAL, no track; dashed), jet (bounding lines) and
 *             missing transverse momentum (arrow = −Σ visible pT; here the neutrino of the W).
 */
import type { SceneInstance, SceneModule, SetStateOptions } from '../shared/types';
import { approach, createCanvas2D, gaussian, mulberry32 } from '../shared/canvas2d';
import { GEO, LAYERS_M, phiAt, pointAt, radiusM, softCollision, towers, TRACKER_M, type Track } from './_event';
import { arrow, cmap, dot, fmt, isState, line, makeClock, rect, ring, txt, txtIn, wrapTxt } from './_common';

const STATES = ['hits', 'clusters', 'seeds', 'tracks', 'vertices', 'objects'] as const;
type St = (typeof STATES)[number];

function event(): { trk: Track[]; neu: Track[]; nu: Track } {
  const rnd = mulberry32(512);
  const T = (pt: number, phi0: number, q: 1 | -1, kind: Track['kind']): Track => ({ pt, phi0, q, kind, vtx: 0, cot: 0, z0: 0 });
  const trk: Track[] = [T(35, 2.35, -1, 'electron'), T(28, 4.15, 1, 'muon')];
  for (let i = 0; i < 6; i++) trk.push(T(3 + 12 * rnd(), 0.45 + 0.22 * (rnd() - 0.5), rnd() < 0.5 ? 1 : -1, 'hadron'));
  trk.push(...softCollision(9, 0, 6).map((t) => ({ ...t, pt: 0.45 + 0.9 * rnd() })));
  const neu = [T(18, 5.45, 1, 'photon'), T(9, 0.62, 1, 'neutral')];
  const nu = T(30, 2.35 + Math.PI - 0.35, 1, 'neutral');
  return { trk, neu, nu };
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  mount(ctx): SceneInstance {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const clk = makeClock(ctx);
    let state: St = 'hits';
    const { trk, neu, nu } = event();
    const tw = towers([...trk, ...neu]);
    const nrnd = mulberry32(3);
    const noise: [number, number][] = Array.from({ length: 14 }, () => {
      const r = LAYERS_M[Math.floor(nrnd() * LAYERS_M.length)];
      const ph = nrnd() * Math.PI * 2;
      const f = (r / TRACKER_M) * GEO.tracker;
      return [f * Math.cos(ph), f * Math.sin(ph)];
    });
    // wrong seed combinations: random hits on layers 0..2 from different tracks
    const fakes: [number, number][][] = [];
    for (let k = 0; k < 14; k++) {
      const pick = (li: number) => pointAt(trk[Math.floor(nrnd() * trk.length)], LAYERS_M[li]);
      const a = pick(0);
      const b = pick(1);
      const c2 = pick(2);
      if (a && b && c2) fakes.push([a, b, c2]);
    }
    // pile-up vertices for the side view
    const vrnd = mulberry32(77);
    const verts = Array.from({ length: 12 }, () => ({ z: 4.5 * gaussian(vrnd), n: 4 + Math.floor(5 * vrnd()), seed: Math.floor(vrnd() * 1e6) }));
    const pvZ = 1.2;

    const lv = { side: 0, zoom: 1 };
    const tgt = { side: 0, zoom: 1 };

    const c = createCanvas2D(ctx, (g, s) => {
      const { w, h, dt } = s;
      clk.tick(dt);
      lv.side = approach(lv.side, tgt.side, dt, 0.35);
      lv.zoom = approach(lv.zoom, tgt.zoom, dt, 0.5);
      const narrow = w < 560;
      const pad = narrow ? 12 : 22;
      const wide = w > h * 1.15;
      const R0 = wide ? Math.min(h * 0.47, w * (narrow ? 0.3 : 0.34)) : Math.min(w * 0.47, h * 0.36);
      const R = R0 * lv.zoom;
      const cx = wide ? pad + R0 + 10 : w / 2;
      const cy = wide ? h / 2 : pad + R0 + 6;
      const P = (p: [number, number]) => [cx + p[0] * R, cy + p[1] * R] as const;
      const aT = 1 - lv.side;
      const si = STATES.indexOf(state);

      // ---------------- transverse view
      if (aT > 0.01) {
        g.save();
        if (lv.zoom > 1.01) {
          g.beginPath();
          g.arc(cx, cy, R0, 0, Math.PI * 2);
          g.clip();
          ring(g, cx, cy, R0, th.fg, 1, 0.5 * aT);
        }
        for (const r of LAYERS_M) ring(g, cx, cy, (r / TRACKER_M) * GEO.tracker * R, th.fg, 1, (dark ? 0.12 : 0.16) * aT);
        for (const rr of [GEO.ecal[0], GEO.ecal[1], GEO.hcal[0], GEO.hcal[1]]) ring(g, cx, cy, rr * R, th.fg, 1, 0.2 * aT);
        ring(g, cx, cy, GEO.muon[0] * R, th.fg, 1, 0.2 * aT, [3, 4]);
        ring(g, cx, cy, GEO.muon[1] * R, th.fg, 1, 0.2 * aT, [3, 4]);
        // towers
        const n = tw.ecal.length;
        for (let i = 0; i < n; i++) {
          for (const [e, r0, r1] of [
            [tw.ecal[i], GEO.ecal[0], GEO.ecal[1]],
            [tw.hcal[i], GEO.hcal[0], GEO.hcal[1]],
          ] as const) {
            if (e < 0.2) continue;
            const u = Math.min(1, Math.log1p(e) / Math.log1p(40));
            const ph = ((i + 0.5) / n) * Math.PI * 2;
            const a0 = r0 + 0.005;
            const a1 = r0 + (r1 - r0) * u;
            line(g, cx + Math.cos(ph) * a0 * R, cy + Math.sin(ph) * a0 * R, cx + Math.cos(ph) * a1 * R, cy + Math.sin(ph) * a1 * R, cmap(th, u), Math.max(1.5, (Math.PI * 2 * r0 * R) / n - 1.5), 0.9 * aT);
          }
        }
        // muon chamber hits
        const mu = trk[1];
        const pm = phiAt(mu, 1.05)!;
        for (const f of [0.92, 0.96]) dot(g, cx + Math.cos(pm) * f * R, cy + Math.sin(pm) * f * R, 2.2, si >= 3 ? th.accent : th.fg, 0.9 * aT);

        // hits / clusters
        const asCross = si >= 1;
        const hitCol = th.fg;
        const hitA = (si >= 3 ? 0.35 : dark ? 0.75 : 0.8) * aT;
        const drawHit = (p: [number, number]) => {
          const [x, y] = P(p);
          if (asCross) {
            line(g, x - 2.2, y, x + 2.2, y, hitCol, 1, hitA);
            line(g, x, y - 2.2, x, y + 2.2, hitCol, 1, hitA);
          } else dot(g, x, y, 1.6, hitCol, hitA);
        };
        for (const t of trk) for (const r of LAYERS_M) {
          const p = pointAt(t, r);
          if (p) drawHit(p);
        }
        for (const p of noise) drawHit(p);

        // calorimeter cluster outlines (clusters state onward)
        if (si >= 1) {
          const ca = (si === 1 ? clk.p(0.6, 0.6) : 1) * aT;
          const outline = (phi: number, r0: number, r1: number, half: number, col: string) => {
            g.save();
            g.strokeStyle = col;
            g.globalAlpha = 0.8 * ca;
            g.lineWidth = 1;
            g.beginPath();
            g.arc(cx, cy, r0 * R - 2, phi - half, phi + half);
            g.arc(cx, cy, r1 * R + 2, phi + half, phi - half, true);
            g.closePath();
            g.stroke();
            g.restore();
          };
          for (const t of [...trk.slice(0, 1), ...neu.slice(0, 1)]) outline(phiAt(t, TRACKER_M)!, GEO.ecal[0], GEO.ecal[1], 0.07, th.accent2);
          outline(0.5, GEO.hcal[0], GEO.hcal[1], 0.2, th.accent2);
        }

        // seeds
        if (si === 2) {
          const fa = 1 - clk.p(1.3, 0.7);
          for (const f of fakes) {
            const [a, b, c2] = f.map((p) => P(p));
            line(g, a[0], a[1], b[0], b[1], th.fg, 1, 0.5 * fa, [3, 3]);
            line(g, b[0], b[1], c2[0], c2[1], th.fg, 1, 0.5 * fa, [3, 3]);
          }
          const ta = clk.p(0.2, 0.6);
          for (const t of trk) {
            const pts = [0, 1, 2].map((i) => pointAt(t, LAYERS_M[i])).filter(Boolean) as [number, number][];
            if (pts.length < 3) continue;
            const [a, b, c2] = pts.map((p) => P(p));
            line(g, cx, cy, a[0], a[1], th.accent, 1, 0.35 * ta, [2, 3]);
            line(g, a[0], a[1], b[0], b[1], th.accent, 1.5, ta);
            line(g, b[0], b[1], c2[0], c2[1], th.accent, 1.5, ta);
          }
        }

        // tracks (Kalman following outward)
        if (si >= 3) {
          const grow = si === 3 ? clk.p(0.1, 2.2) : 1;
          const rMax = TRACKER_M * grow;
          for (const t of trk) {
            const Rc = radiusM(t.pt);
            const rEnd = Math.min(rMax, 2 * Rc * 0.999, TRACKER_M);
            g.save();
            g.strokeStyle = th.accent;
            g.globalAlpha = (si === 5 && t.kind === 'hadron' ? 0.75 : 1) * aT;
            g.lineWidth = 1.3;
            g.beginPath();
            const nS = 60;
            for (let k = 0; k <= nS; k++) {
              const r = (rEnd * k) / nS;
              const p = pointAt(t, r)!;
              const [x, y] = P(p);
              k ? g.lineTo(x, y) : g.moveTo(x, y);
            }
            // muon continues to the chambers (straight, schematic: field outside not modelled)
            if (t.kind === 'muon' && grow >= 1) {
              const ph = phiAt(t, TRACKER_M)!;
              g.lineTo(cx + Math.cos(ph) * GEO.muon[1] * R, cy + Math.sin(ph) * GEO.muon[1] * R);
            }
            g.stroke();
            g.restore();
            // search window at the next layer
            if (si === 3 && grow < 1) {
              const next = LAYERS_M.find((r) => r > rMax);
              if (next && next < 2 * Rc) {
                const p = pointAt(t, next)!;
                const [x, y] = P(p);
                ring(g, x, y, 4.5, th.accent, 1, 0.7);
              }
            }
          }
          if (si === 3) {
            const la = clk.p(2.3, 0.5);
            for (const t of [trk[0], trk[trk.length - 1]]) {
              const r = Math.min(TRACKER_M * 0.9, 2 * radiusM(t.pt) * 0.8);
              const [x, y] = P(pointAt(t, r)!);
              txt(g, `${fmt(ctx, t.pt)} GeV/c`, x + 8, y - 8, { mono: true, color: th.accent, alpha: la });
            }
          }
        }

        // objects
        if (si === 5) {
          const oa = clk.p(0.3, 0.8);
          const lab = (phi: number, rr: number, key: string, col: string) => {
            const x = cx + Math.cos(phi) * rr * R;
            const y = cy + Math.sin(phi) * rr * R;
            const right = Math.cos(phi) >= 0;
            txtIn(g, L(key), x + (right ? 6 : -6), y, 4, w - 4, { color: col, align: right ? 'left' : 'right', alpha: oa });
          };
          lab(phiAt(trk[0], TRACKER_M)!, GEO.ecal[1] + 0.03, 'electron', th.accent);
          lab(phiAt(trk[1], TRACKER_M)!, GEO.muon[1] + 0.02, 'muon', th.accent);
          const pg = neu[0].phi0;
          line(g, cx, cy, cx + Math.cos(pg) * GEO.ecal[0] * R, cy + Math.sin(pg) * GEO.ecal[0] * R, th.accent2, 1.2, oa, [4, 3]);
          lab(pg, GEO.ecal[1] + 0.03, 'photon', th.accent2);
          const pn = neu[1].phi0;
          line(g, cx, cy, cx + Math.cos(pn) * GEO.hcal[0] * R, cy + Math.sin(pn) * GEO.hcal[0] * R, th.accent2, 1.2, oa, [4, 3]);
          // jet: two bounding lines
          for (const d of [-0.28, 0.28]) {
            const ph = 0.5 + d;
            line(g, cx, cy, cx + Math.cos(ph) * GEO.hcal[1] * R, cy + Math.sin(ph) * GEO.hcal[1] * R, th.fg, 1, 0.6 * oa, [2, 4]);
          }
          lab(0.5, GEO.hcal[1] + 0.03, 'jet', th.fg);
          lab(pn + 0.4, GEO.hcal[1] + 0.03, 'neutralHad', th.accent2);
          // missing pT = −Σ visible
          let sx = 0;
          let sy = 0;
          for (const t of [...trk, ...neu]) {
            const ph = t.kind === 'photon' || t.kind === 'neutral' ? t.phi0 : t.phi0;
            sx += t.pt * Math.cos(ph);
            sy += t.pt * Math.sin(ph);
          }
          const met = Math.hypot(sx, sy);
          const mph = Math.atan2(-sy, -sx);
          const ml = Math.min(0.5, met / 60) * R;
          arrow(g, cx, cy, cx + Math.cos(mph) * ml, cy + Math.sin(mph) * ml, th.fg, 2, oa, 8);
          txtIn(g, `${L('met')} ${fmt(ctx, met)} GeV`, cx + Math.cos(mph) * ml + (Math.cos(mph) > 0 ? 8 : -8), cy + Math.sin(mph) * ml + 12, 4, w - 4, { color: th.fg, align: Math.cos(mph) > 0 ? 'left' : 'right', alpha: oa });
          void nu;
        }

        // clusters inset (pixel patch)
        g.restore();
        if (lv.zoom > 1.3) txt(g, `${L('zoomed')} ×${Math.round(lv.zoom)}`, cx, cy + R0 + 14, { color: th.fg, align: 'center', alpha: 0.75 });
        if (si === 1) {
          const ia = clk.p(0.2, 0.6);
          const S = wide ? Math.min(w - (cx + R0) - 2 * pad - 14, 200) : Math.min(150, h - (cy + R0) - 70);
          if (S > 70) {
            const ix = wide ? cx + R0 + pad + 14 : pad + 8;
            const iy = wide ? cy - S / 2 : cy + R0 + 46;
            const np = 6;
            const ps = S / np;
            wrapTxt(g, L('pixInset'), ix, iy - (S < 140 ? 30 : 14), Math.max(S, 110), { color: th.fg, alpha: 0.85 * ia, lineH: 15 });
            for (let i = 0; i <= np; i++) {
              line(g, ix + i * ps, iy, ix + i * ps, iy + S, th.fg, 1, 0.25 * ia);
              line(g, ix, iy + i * ps, ix + S, iy + i * ps, th.fg, 1, 0.25 * ia);
            }
            // a track crossing a 50 µm pixel patch obliquely: path through pixels (2,2)->(4,3); charge ∝ path length
            const x0 = 1.7;
            const y0 = 2.35;
            const x1 = 4.1;
            const y1 = 3.15;
            const fired: [number, number, number][] = [
              [2, 2, 0.55],
              [3, 2, 0.25],
              [3, 3, 0.45],
            ];
            let mx = 0;
            let my = 0;
            let qs = 0;
            for (const [px, py, q] of fired) {
              g.save();
              g.fillStyle = cmap(th, 0.25 + q);
              g.globalAlpha = 0.85 * ia;
              g.fillRect(ix + px * ps + 1, iy + py * ps + 1, ps - 2, ps - 2);
              g.restore();
              mx += (px + 0.5) * q;
              my += (py + 0.5) * q;
              qs += q;
            }
            mx /= qs;
            my /= qs;
            line(g, ix + x0 * ps, iy + y0 * ps, ix + x1 * ps, iy + y1 * ps, th.fg, 1, 0.8 * ia, [3, 2]);
            const tx = ix + ((x0 + x1) / 2) * ps;
            const ty = iy + ((y0 + y1) / 2) * ps;
            dot(g, tx, ty, 2, th.fg, ia);
            const kx = ix + mx * ps;
            const ky = iy + my * ps;
            line(g, kx - 5, ky, kx + 5, ky, th.accent, 1.6, ia);
            line(g, kx, ky - 5, kx, ky + 5, th.accent, 1.6, ia);
            const yy = wrapTxt(g, L('centroid'), ix, iy + S + 30, Math.max(S, 110), { color: th.accent, alpha: ia, lineH: 15 });
            wrapTxt(g, L('trueCross'), ix, yy, Math.max(S, 110), { color: th.fg, alpha: 0.75 * ia, lineH: 15 });
            txt(g, '50 µm', ix + S, iy + S + 12, { mono: true, color: th.fg, align: 'right', alpha: 0.7 * ia });
          }
        }
        if (si === 0) {
          wrapTxt(g, L('constants'), wide ? cx + R0 + pad + 14 : pad, wide ? cy + R0 - 24 : h - 14, wide ? w - (cx + R0) - 2 * pad - 14 : w - 2 * pad, { color: th.fg, alpha: 0.7 * clk.p(0.5, 0.5) });
        }
      }

      // ---------------- side view: vertices
      if (lv.side > 0.01) {
        const a = lv.side;
        const zMax = 15; // cm
        const rMax = 12; // cm
        const Xz = (z: number) => pad + ((z + zMax) / (2 * zMax)) * (w - 2 * pad);
        const ym = h * 0.6;
        const sc = (ym - 60) / rMax;
        const Yr = (r: number) => ym - r * sc;
        line(g, pad, ym, w - pad, ym, th.fg, 1.2, 0.6 * a);
        txt(g, L('beam'), w - pad, ym - 10, { color: th.fg, align: 'right', alpha: 0.7 * a });
        for (const r of [3, 7, 11]) line(g, pad, Yr(r), w - pad, Yr(r), th.fg, 1, 0.14 * a);
        if (!narrow) txt(g, L('pixLayers'), pad, Yr(11) - 8, { color: th.fg, alpha: 0.55 * a });
        for (let z = -15; z <= 15; z += 5) {
          line(g, Xz(z), ym + 2, Xz(z), ym + 7, th.fg, 1, 0.5 * a);
          txt(g, String(z), Xz(z), ym + 18, { mono: true, color: th.fg, align: 'center', alpha: 0.6 * a });
        }
        txt(g, L('zAxis'), pad, ym + 36, { color: th.fg, alpha: 0.7 * a });
        const grow = clk.p(0.2, 1.2);
        const drawV = (z0: number, nT: number, seed: number, col: string, al: number, wdt: number) => {
          const r2 = mulberry32(seed);
          for (let k = 0; k < nT; k++) {
            const cot = 1.4 * (r2() - 0.5);
            const rEnd = rMax * grow;
            line(g, Xz(z0), ym, Xz(z0 + cot * rEnd), Yr(rEnd), col, wdt, al * a);
          }
          dot(g, Xz(z0), ym, 3, col, a);
        };
        for (const v of verts) drawV(v.z, Math.min(5, v.n), v.seed, th.fg, dark ? 0.35 : 0.38, 1);
        drawV(pvZ, 12, 4242, th.accent, 1, 1.3);
        txt(g, L('pv'), Xz(pvZ), Yr(rMax) - 10, { color: th.accent, align: 'center', alpha: a });
        txt(g, L('puv'), pad, Yr(rMax) - 10, { color: th.fg, alpha: 0.7 * a });
        // inset: secondary vertex
        const ia = clk.p(1.3, 0.6) * a;
        const iw = Math.min(260, w * 0.42);
        const ih = Math.min(130, h - ym - 70);
        const ix = w - pad - iw;
        const iy = ym + 56;
        if (ih > 60) {
          rect(g, ix, iy, iw, ih, th.fg, 1, 0.45 * ia);
          txt(g, L('svInset'), ix, iy - 12, { color: th.fg, alpha: 0.85 * ia });
          const mm = iw / 8; // 8 mm across
          const px = ix + mm * 1.2;
          const py = iy + ih * 0.62;
          dot(g, px, py, 3, th.accent, ia);
          txt(g, L('pvShort'), px, py + 14, { color: th.accent, align: 'center', alpha: ia });
          const sx = px + 3 * mm;
          const sy = py - 0.9 * mm;
          line(g, px, py, sx, sy, th.fg, 1, 0.5 * ia, [2, 3]);
          for (const ang of [-0.55, -0.15, 0.3]) {
            const ex = sx + Math.cos(ang) * 4 * mm;
            const ey = sy + Math.sin(ang) * 4 * mm;
            line(g, sx, sy, Math.min(ix + iw - 4, ex), ey, th.accent2, 1.3, ia);
            line(g, sx, sy, sx - Math.cos(ang) * 1.8 * mm, sy - Math.sin(ang) * 1.8 * mm, th.accent2, 1, 0.6 * ia, [3, 3]);
          }
          dot(g, sx, sy, 3, th.accent2, ia);
          txt(g, L('sv'), sx, sy - 12, { color: th.accent2, align: 'center', alpha: ia });
          line(g, ix + 8, iy + ih - 10, ix + 8 + mm, iy + ih - 10, th.fg, 1.2, ia);
          txt(g, '1 mm', ix + 12 + mm, iy + ih - 10, { mono: true, color: th.fg, alpha: 0.75 * ia });
        }
      }
    });
    c.animate = true;
    return {
      setState(st: string, o: SetStateOptions) {
        state = isState(STATES, st, 'hits');
        tgt.side = state === 'vertices' ? 1 : 0;
        tgt.zoom = state === 'seeds' ? 6 : 1;
        clk.reset();
        if (o.immediate || ctx.reducedMotion) {
          clk.finish();
          lv.side = tgt.side;
          lv.zoom = tgt.zoom;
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
