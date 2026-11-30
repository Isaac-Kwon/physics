/**
 * sc.future — where silicon tracking goes next (schematic; all "as of 2025").
 *  timing-4d: two vertices 0.35 mm apart in z (overlapping, since the track z-resolution is 0.25 mm) but 180 ps apart in time;
 *             track times smeared by σ_t = 40 ps (SC.LGAD_TIME_PS 30–50 ps). Simulated points (seeded), marginal histograms.
 *  alice3:    end view, true scale (mm): the ALICE 3 vertex detector "IRIS" as 4 petals, each holding a quarter of the 3 layers
 *             (r = 5, 12, 25 mm) in its own thin vacuum case inside the LHC beam vacuum. For injection the petals slide outwards
 *             like the blades of a camera iris (drawn: each slides along one straight edge) until ≈ 16 mm around the beam is clear;
 *             for stable beams they close to a ≈ 10 mm bore. Dashed circle: the aperture the beam needs (≈ 15 mm at injection,
 *             ≈ 5 mm at top energy). Petal outlines are simplified (straight-sided quarters; with them the open envelope is ≈ 42 mm, the published curved petals reach ≈ 35 mm).
 *             Below (portrait) / beside (landscape): quarter section r–z of the whole tracker, to scale, 2025 layout
 *             (3 + 4 + 4 barrel layers, 3 + 3 + 6 discs per side). Numbers and sources: ALICE3 in src/data/semiconductor.ts.
 *  fcc:       concept: three barrel layers (r ≈ 17, 37, 57 mm indicative) of thin monolithic sensors with overlapping staves.
 *  beyond:    three pictograms (space tracker, X-ray imaging with a pixel detector, radiation monitor).
 */
import type { SceneModule } from '../shared/types';
import { gaussian, mulberry32 } from '../shared/canvas2d';
import { plot, type Rect } from '../shared/plot';
import { ALICE3, SC } from '../../data/semiconductor';
import { dim, dot, ease, fadeStage, ln, poly, rect, seg, tw, txt, type Fr, type G, wideOf } from './_sc3-common';

const STATES = ['timing-4d', 'alice3', 'fcc', 'beyond'] as const;
const SIG_T = 40; // ps
const SIG_Z = 0.25; // mm per track
const VA = { z: 0, t: -70 };
const VB = { z: 0.35, t: 110 };

const mod: SceneModule = {
  lightReady: true,
  states: STATES,
  mount(ctx) {
    const L = (k: string) => ctx.label(k);
    const { accent, accent2, fg } = ctx.theme;
    const rnd = mulberry32(4040);
    const pts = [VA, VB].flatMap((v, k) => Array.from({ length: 36 }, () => ({ z: v.z + SIG_Z * gaussian(rnd), t: v.t + SIG_T * gaussian(rnd), k })));
    void SC;

    const hist = (vals: number[], lo: number, hi: number, nb: number) => {
      const c = new Array(nb).fill(0);
      vals.forEach((v) => {
        const b = Math.floor(((v - lo) / (hi - lo)) * nb);
        if (b >= 0 && b < nb) c[b]++;
      });
      return c;
    };

    // ---- timing
    const dTiming = (g: G, f: Fr) => {
      const wide = wideOf(f);
      const top = wide ? 80 : 88;
      const right = wide ? 90 : 60;
      const R: Rect = { x: 56, y: top + 14, w: f.w - 56 - right - 24, h: f.h - top - 14 - 54 };
      const zl = -1;
      const zh = 1.6;
      const tl = -300;
      const th = 300;
      const pl = plot(g, ctx, R, { min: zl, max: zh, label: 'z (mm)', ticks: [-1, 0, 1].map((v) => ({ v, label: String(v) })) }, { min: tl, max: th, label: 't (ps)', ticks: [-200, 0, 200].map((v) => ({ v, label: String(v) })) });
      pl.axes();
      const col = seg(f.ts, 1.2, 2.2);
      pts.forEach((p) => {
        const c = col > 0.5 ? (p.k ? accent2 : accent) : fg;
        dot(g, pl.X(p.z), pl.Y(p.t), 2.6, c, col > 0.5 ? 1 : 0.7);
      });
      // marginals
      const nb = 16;
      const hz = hist(pts.map((p) => p.z), zl, zh, nb);
      const ht = hist(pts.map((p) => p.t), tl, th, nb);
      const mz = Math.max(...hz);
      const mt = Math.max(...ht);
      const m = seg(f.ts, 0.4, 1.4);
      hz.forEach((c, i) => {
        const x0 = pl.X(zl + ((zh - zl) * i) / nb);
        const x1 = pl.X(zl + ((zh - zl) * (i + 1)) / nb);
        const hh = ((c / mz) * (top - 44)) * m;
        rect(g, x0, R.y - 6 - hh, x1 - x0 - 1, hh, { fill: fg, fillAlpha: 0.45 });
      });
      ht.forEach((c, i) => {
        const y0 = pl.Y(tl + ((th - tl) * i) / nb);
        const y1 = pl.Y(tl + ((th - tl) * (i + 1)) / nb);
        const ww = ((c / mt) * (right - 14)) * m;
        rect(g, R.x + R.w + 8, y1, ww, y0 - y1 - 1, { fill: fg, fillAlpha: 0.45 });
      });
      txt(g, L('zOnly'), R.x + 6, 16, { alpha: 0.85 });
      if (f.h >= 300) txt(g, L('zOnly2'), R.x + 6, 34, { alpha: 0.6 });
      txt(g, L('overlap'), R.x + 6, 52 - (wide ? 0 : 8), { alpha: 0 });
      if (col > 0.5) {
        txt(g, L('vertexA'), pl.X(VA.z) - 12, pl.Y(VA.t) + 38, { align: 'right', color: accent, alpha: 1 });
        txt(g, L('vertexB'), pl.X(VB.z) + 12, pl.Y(VB.t) - 38, { color: accent2, alpha: 1 });
        if (f.h >= 300) txt(g, L('tResolved'), R.x + R.w - 4, R.y + R.h - 12, { align: 'right', alpha: 0.85, mono: true });
      }
      txt(g, L('tProj'), R.x + R.w + 8, R.y - 8, { alpha: 0.6 });
    };

    // ---- ALICE 3
    // End view, true scale in mm: the four IRIS petals (each holds one quarter of the three layers inside its own thin
    // vacuum case) slide out like the blades of a camera iris for injection and back in for stable beams.
    // Numbers: ALICE3 in src/data/semiconductor.ts (LoI CERN-LHCC-2022-009 §4.2; Larionov, SQM 2024; Agarwal, HSTD-14 2025).
    const A3 = {
      layers: ALICE3.vdRadiiMm.value,
      rIn: 4.6, // inner case wall, just inside the first layer (closed bore ≈ 10 mm across)
      rOut: 26.5, // outer case wall, around the third layer and its cold plate
      open: ALICE3.openBoreMm.value, // clear radius with the petals open
      apTop: ALICE3.apertureMm.value[0],
      apInj: ALICE3.apertureMm.value[1],
      half: Math.PI / 4 - 0.012, // angular half-width of a petal (small gap between neighbours)
      slide: Math.PI / 4, // each petal slides along one of its straight edges, 45° off radial (pinwheel, as in HSTD 2025 slide 19)
    };
    // outline of the petal centred on angle 0, closed position (mm)
    const petalOutline: [number, number][] = (() => {
      const pts: [number, number][] = [];
      const n = 24;
      for (let i = 0; i <= n; i++) {
        const a = -A3.half + (2 * A3.half * i) / n;
        pts.push([A3.rIn * Math.cos(a), A3.rIn * Math.sin(a)]);
      }
      for (let i = n; i >= 0; i--) {
        const a = -A3.half + (2 * A3.half * i) / n;
        pts.push([A3.rOut * Math.cos(a), A3.rOut * Math.sin(a)]);
      }
      return pts;
    })();
    // travel (mm) that leaves A3.open mm clear around the beam axis when open (bisection on the nearest outline point)
    const travel = (() => {
      const ux = Math.cos(A3.slide);
      const uy = Math.sin(A3.slide);
      const clear = (d: number) => {
        let m = Infinity;
        for (let i = 0; i < petalOutline.length; i++) {
          const [x0, y0] = petalOutline[i];
          const [x1, y1] = petalOutline[(i + 1) % petalOutline.length];
          for (let k = 0; k <= 8; k++) m = Math.min(m, Math.hypot(x0 + ((x1 - x0) * k) / 8 + d * ux, y0 + ((y1 - y0) * k) / 8 + d * uy));
        }
        return m;
      };
      let lo = 0;
      let hi = 40;
      for (let it = 0; it < 40; it++) {
        const mid = (lo + hi) / 2;
        if (clear(mid) < A3.open) lo = mid;
        else hi = mid;
      }
      return hi;
    })();
    // one fill cycle (s): stable beams (closed) → beam dumped, petals open → injection → ramp (the aperture the beam needs
    // shrinks) → petals close → stable beams
    const CYC = 11;
    const cycle = (t: number) => {
      const u = t % CYC;
      const open = u < 3.5 ? 0 : u < 4.7 ? ease((u - 3.5) / 1.2) : u < 8.6 ? 1 : u < 9.8 ? 1 - ease((u - 8.6) / 1.2) : 0;
      const ap = u < 3.5 ? A3.apTop : u < 4.7 ? NaN : u < 6.8 ? A3.apInj : u < 7.8 ? A3.apInj + (A3.apTop - A3.apInj) * ease(u - 6.8) : A3.apTop;
      return { open, ap };
    };

    const dAlice3 = (g: G, f: Fr) => {
      const wide = wideOf(f);
      const stacked = !wide && f.h >= 500; // portrait stage: end view on top, quarter section of the whole tracker below
      const labRight = !wide && f.w >= 760; // labels beside the end view instead of under it
      const endW = wide ? f.w * 0.42 : labRight ? f.w * 0.5 : f.w;
      const endH = stacked ? f.h * 0.5 : f.h;
      const S = Math.max(0.3, Math.min(endW * (wide ? 0.8 : labRight ? 0.85 : 0.5), endH - (labRight ? 50 : wide ? 150 : 130)) / 2 / 43); // px per mm; open petals reach ≈ 43 mm (≥ 0.3 so a not-yet-sized stage never gives a negative arc radius)
      const cx = wide ? 24 + 43 * S + 10 : labRight ? endW / 2 + 10 : f.w * 0.5;
      const cy = 34 + 43 * S;
      const { open, ap } = f.reduced ? { open: 0, ap: A3.apTop } : cycle(f.t);
      const d = open * travel * S;
      // petals: faint case (its own vacuum), three accent arcs (the layers)
      for (let q = 0; q < 4; q++) {
        const phi = (q * Math.PI) / 2; // centred on the axes, cuts along the diagonals (as in the published end view)
        const at = (dd: number) => {
          const ox = cx + dd * Math.cos(phi + A3.slide);
          const oy = cy + dd * Math.sin(phi + A3.slide);
          return { ox, oy, pts: petalOutline.map(([x, y]) => [ox + S * (x * Math.cos(phi) - y * Math.sin(phi)), oy + S * (x * Math.sin(phi) + y * Math.cos(phi))] as [number, number]) };
        };
        const cur = at(d);
        if (f.reduced) poly(g, at(travel * S).pts, { close: true, color: fg, alpha: 0.35, dash: [3, 3] }); // open position, dashed
        poly(g, cur.pts, { close: true, fill: accent, fillAlpha: 0.07, color: fg, alpha: 0.45, width: 1 });
        for (const r of A3.layers) {
          g.save();
          g.beginPath();
          g.arc(cur.ox, cur.oy, r * S, phi - A3.half + 0.02, phi + A3.half - 0.02);
          g.strokeStyle = accent;
          g.lineWidth = 2;
          g.stroke();
          g.restore();
        }
      }
      // the aperture the beam needs (dashed), and the beam axis
      if (Number.isFinite(ap)) {
        g.save();
        g.beginPath();
        g.arc(cx, cy, ap * S, 0, Math.PI * 2);
        g.strokeStyle = accent2;
        g.lineWidth = 1.25;
        g.setLineDash([4, 3]);
        g.stroke();
        g.restore();
      }
      ln(g, cx - 3, cy, cx + 3, cy, { alpha: 0.9 });
      ln(g, cx, cy - 3, cx, cy + 3, { alpha: 0.9 });
      // labels under the end view
      const lx = wide ? 24 : labRight ? cx + 43 * S + 24 : 16;
      let ly = labRight ? cy - 27 : cy + 43 * S + 16;
      const dumped = !Number.isFinite(ap);
      const phase = dumped ? L('phaseDump') : open < 0.5 ? L('phaseClosed') : ap > A3.apInj - 0.5 ? L('phaseOpen') : L('phaseRamp');
      const apTxt = dumped ? '' : L('aperture').replace('{r}', ctx.formatNumber(Math.round(ap)));
      txt(g, L('endTitle'), 16, 14, { alpha: 0.75 });
      txt(g, L('layersR'), lx, ly, { color: accent, alpha: 1 });
      txt(g, phase, lx, (ly += 18), { alpha: 0.95 });
      txt(g, apTxt, lx, (ly += 18), { color: accent2, alpha: 1 });
      if (wide || f.h >= 380) txt(g, L('its3cmp'), lx, (ly += 18), { alpha: 0.6 });

      // quarter section (r–z) of the whole tracker, to scale (cm); layout: Agarwal, HSTD-14 (2025), after the scoping document
      if (!wide && !stacked) return;
      const T = ALICE3.tracker;
      const bx = wide ? Math.max(f.w * 0.46, cx + 43 * S + 70) : 46;
      const avail = (wide ? f.w - 40 : f.w - 24) - bx;
      const bh = Math.min(avail * (80 / 350), wide ? f.h * 0.45 : f.h - Math.max(ly, cy + 43 * S) - 120);
      const R: Rect = { x: bx, y: wide ? Math.max(70, cy - bh / 2) : Math.max(ly, cy + 43 * S) + 58, w: bh * (350 / 80), h: bh };
      if (R.w < 150) return;
      const pl = plot(g, ctx, R, { min: 0, max: 350, label: L('zAxis'), ticks: [0, 100, 200, 300].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 80, label: L('rAxis'), ticks: [0, 40, 80].map((v) => ({ v, label: String(v) })) });
      pl.axes();
      const bar = (r: number, z: number, col: string, a: number, w = 1.25) => ln(g, pl.X(0), pl.Y(r), pl.X(z), pl.Y(r), { color: col, alpha: a, width: w });
      const disc = (z: number, r0: number, r1: number, col: string, a: number, w = 1.25) => ln(g, pl.X(z), pl.Y(r0), pl.X(z), pl.Y(r1), { color: col, alpha: a, width: w });
      T.ml.r.forEach((r) => bar(r, T.ml.halfZ, fg, 0.7));
      T.ot.r.forEach((r, i) => bar(r, T.ot.halfZ[i], fg, 0.7));
      T.ml.discZ.forEach((z) => disc(z, T.ml.discR[0], T.ml.discR[1], accent2, 0.85));
      T.ot.discZ.forEach((z) => disc(z, T.ot.discR[0], T.ot.discR[1], accent2, 0.85));
      T.vd.r.forEach((r) => bar(r, T.vd.halfZ, accent, 1, 1.75));
      T.vd.discZ.forEach((z) => disc(z, T.vd.discR[0], T.vd.discR[1], accent, 1, 1.75));
      txt(g, L('sideTitle'), R.x - (wide ? 0 : 30), R.y - 36, { alpha: 0.8 });
      // vertex detector (tiny at this scale): leader straight down from its end to a label under the z ticks
      const vy = R.y + R.h + 40;
      ln(g, pl.X(T.vd.halfZ + 4), pl.Y(1.5), pl.X(T.vd.halfZ + 4), vy - 8, { color: accent, alpha: 0.6 });
      txt(g, L('sideVd'), pl.X(T.vd.halfZ + 4) - 4, vy, { color: accent, alpha: 1 });
      const bl = L('sideBarrelAll');
      txt(g, bl, Math.max(pl.X(T.ot.halfZ[1]), R.x + 52 + tw(g, bl)), pl.Y(80) - 10, { alpha: 0.8, align: 'right' }); // clear of the r label
      txt(g, L('sideDiscsAll'), pl.X(350), pl.Y(75), { color: accent2, alpha: 0.95, align: 'right' });
    };

    // ---- FCC
    const dFcc = (g: G, f: Fr) => {
      const wide = wideOf(f);
      const S = (Math.min(f.h, wide ? f.w * 0.55 : f.w * 0.4) * 0.42) / 62;
      const cx = wide ? f.w * 0.36 : f.w * 0.27;
      const cy = f.h / 2 + 6;
      const radii = [17, 37, 57];
      const nst = [12, 22, 32];
      g.save();
      g.beginPath();
      g.arc(cx, cy, 10 * S, 0, Math.PI * 2);
      g.strokeStyle = accent2;
      g.globalAlpha = 0.8;
      g.setLineDash([4, 3]);
      g.stroke();
      g.restore();
      radii.forEach((r, li) => {
        const n = nst[li];
        for (let i = 0; i < n; i++) {
          // each stave is a short flat tile; alternate tiles sit slightly higher so neighbours overlap
          const a = (i / n) * Math.PI * 2;
          const rr = (r + (i % 2) * 1.3) * S;
          const hl = Math.PI * r / n * 1.12 * S;
          const x = cx + rr * Math.cos(a);
          const y = cy + rr * Math.sin(a);
          const tx = -Math.sin(a);
          const ty = Math.cos(a);
          ln(g, x - tx * hl, y - ty * hl, x + tx * hl, y + ty * hl, { color: accent, alpha: 0.95, width: 1.75 });
        }
      });
      const lx = cx + 62 * S + 20;
      const a1 = -0.8;
      ln(g, cx + 17 * S * Math.cos(a1), cy + 17 * S * Math.sin(a1), lx - 4, cy - 70, { alpha: 0.4 });
      txt(g, L('less'), lx, cy - 70, { color: accent, alpha: 1 });
      txt(g, L('lessSub'), lx, cy - 52, { alpha: 0.65 });
      txt(g, L('few'), lx, cy - 14, { color: accent, alpha: 1 });
      txt(g, L('fewSub'), lx, cy + 4, { alpha: 0.65 });
      txt(g, L('inner'), lx, cy + 40, { alpha: 0.85 });
      txt(g, L('concept'), 16, f.h - 14, { alpha: 0.6 });
      dim(g, cx - 62 * S, cy + 62 * S + 14, cx + 62 * S, cy + 62 * S + 14, '', { alpha: 0 });
    };

    // ---- beyond
    const dBeyond = (g: G, f: Fr) => {
      const cols = wideOf(f) || f.h < 450;
      const wide = cols;
      const subs = wideOf(f) || f.h >= 450;
      const cw = cols ? f.w / 3 : f.w;
      const ch = cols ? f.h : f.h / 3;
      const cell = (i: number): Rect => (cols ? { x: i * cw, y: 0, w: cw, h: ch } : { x: 0, y: i * ch, w: cw, h: ch });
      const a = [seg(f.ts, 0, 1), seg(f.ts, 0.5, 1.5), seg(f.ts, 1, 2)];
      // 1: space tracker — a photon converts, e⁺e⁻ cross silicon planes
      {
        const c = cell(0);
        const x0 = c.x + 30;
        const x1 = c.x + c.w - 30;
        const y0 = c.y + c.h * 0.22;
        const y1 = c.y + c.h * 0.7;
        const n = 6;
        for (let i = 0; i < n; i++) {
          const y = y0 + ((y1 - y0) * i) / (n - 1);
          ln(g, x0, y, x1, y, { color: accent, alpha: 0.85 * a[0], width: 2 });
        }
        const conv = y0 + (y1 - y0) * 0.3;
        const px = (x0 + x1) / 2;
        ln(g, px - 22, y0 - 26, px, conv, { color: fg, alpha: 0.8 * a[0], dash: [4, 3] });
        ln(g, px, conv, px - 28, y1 + 10, { color: accent2, alpha: a[0], width: 1.25 });
        ln(g, px, conv, px + 36, y1 + 10, { color: accent2, alpha: a[0], width: 1.25 });
        for (let i = 2; i < n; i++) {
          const y = y0 + ((y1 - y0) * i) / (n - 1);
          const t = (y - conv) / (y1 + 10 - conv);
          dot(g, px - 28 * t, y, 2.5, accent2, a[0]);
          dot(g, px + 36 * t, y, 2.5, accent2, a[0]);
        }
        txt(g, L('space'), c.x + c.w / 2, y1 + 34, { align: 'center', alpha: a[0] });
        if (subs) txt(g, L('spaceSub'), c.x + c.w / 2, y1 + 52, { align: 'center', alpha: 0.6 * a[0] });
      }
      // 2: imaging — fan of X-rays through a body onto a pixel row
      {
        const c = cell(1);
        const sx = c.x + c.w * 0.5;
        const sy = c.y + c.h * 0.16;
        const dy = c.y + c.h * 0.66;
        const nPix = 15;
        const pw = Math.min(14, (c.w - 60) / nPix);
        for (let i = 0; i < nPix; i++) {
          const x = sx + (i - (nPix - 1) / 2) * pw;
          const atten = Math.exp(-3 * Math.max(0, 1 - ((i - 7) / 5) ** 2));
          ln(g, sx, sy, x, dy, { alpha: 0.35 * a[1], width: 1 });
          rect(g, x - pw / 2 + 1, dy, pw - 2, 12, { fill: accent, fillAlpha: (0.15 + 0.8 * atten) * a[1], stroke: accent, alpha: 0.5 * a[1] });
        }
        g.save();
        g.beginPath();
        g.ellipse(sx, (sy + dy) / 2, pw * 5, (dy - sy) * 0.2, 0, 0, Math.PI * 2);
        g.strokeStyle = fg;
        g.globalAlpha = 0.6 * a[1];
        g.stroke();
        g.restore();
        dot(g, sx, sy, 3, accent2, a[1]);
        txt(g, L('imaging'), c.x + c.w / 2, dy + 38, { align: 'center', alpha: a[1] });
        if (subs) txt(g, L('imagingSub'), c.x + c.w / 2, dy + 56, { align: 'center', alpha: 0.6 * a[1] });
      }
      // 3: radiation monitor — counts per time bin
      {
        const c = cell(2);
        const bx = c.x + 40;
        const by = c.y + c.h * 0.68;
        const bw = c.w - 80;
        const bh = c.h * 0.42;
        const nbars = 14;
        const bwid = bw / nbars;
        ln(g, bx, by, bx + bw, by, { alpha: 0.5 });
        for (let i = 0; i < nbars; i++) {
          const v = (0.25 + 0.6 * Math.exp(-((i - 8.5) ** 2) / 6) + 0.05 * Math.sin(i * 3.1)) * bh * a[2];
          rect(g, bx + i * bwid + 1, by - v, bwid - 2, v, { fill: accent, fillAlpha: 0.7, stroke: accent, alpha: 0.9 });
        }
        txt(g, 't', bx + bw, by + 14, { mono: true, align: 'right', alpha: 0.6 * a[2] });
        txt(g, L('counts'), bx, by - bh - 10, { alpha: 0.7 * a[2] });
        txt(g, L('monitor'), c.x + c.w / 2, by + 38, { align: 'center', alpha: a[2] });
        if (subs) txt(g, L('monitorSub'), c.x + c.w / 2, by + 56, { align: 'center', alpha: 0.6 * a[2] });
      }
    };

    return fadeStage(ctx, { states: STATES, draws: { 'timing-4d': dTiming, alice3: dAlice3, fcc: dFcc, beyond: dBeyond }, loop: ['alice3'], anim: 3 });
  },
};
export default mod;
