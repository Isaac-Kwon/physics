/**
 * sc.walkthrough-its3-heavyflavour — D⁰ → K⁻π⁺ and the impact-parameter resolution of ITS3, as a rotatable 3D figure.
 *
 * Geometry (mm, beam along x; the figure zooms from the whole barrel down to micrometres with the camera, scale bar in the view):
 *   ITS3: beam pipe r = 16 mm (1.4 permille X0), three truly cylindrical bent half-layers r = 19 / 25.2 / 31.5 mm, 0.07 % X0 each,
 *         266 mm long, two half-shells per layer. ITS2 (the choice "ITS2"): beam pipe r = 18.2 mm (2.3 permille X0), staves in
 *         polygons of 12 / 16 / 20 around r = 22.4 / 30.1 / 37.8 mm, 0.35 % X0, 271 mm. Outer ITS2 layers (r = 194, 247 mm L = 843 mm;
 *         r = 353, 405 mm L = 1475 mm) are faint context. Numbers from the ITS3 TDR / ITS2 paper as already used by _sc3-common.ts.
 * Physics (the same model as the old 2D figure, now in 3D):
 *   D⁰ with p = 5 GeV/c, βγ = p/m = 5/1.865, flight L = βγ·cτ = 2.68 × 123 µm ≈ 330 µm (default event; "New event" draws L from the
 *   exponential decay law around that mean, a new direction and new decay angles). K⁻ at +0.15 rad and π⁺ at −0.09 rad to the D⁰
 *   direction in the default event, so d₀ = L sin θ = 49 and 30 µm. Tracks are straight lines (the 0.5 T bending is neglected).
 *   Hits are smeared by σ_hit = 5 µm in the plane perpendicular to the track. Multiple scattering: a random kink of
 *   θ₀ = 13.6 MeV/p · √(x/X0) (p = 1 GeV/c, as in the old figure) in the beam pipe and in layer 0, drawn as part of the true path.
 *   The drawn straight line is the least-squares fit through the measured hits; d₀ is its closest approach to the primary vertex.
 *   The bands are the analytic 1σ extrapolation error from _sc3-common.ts (hit part ⊕ scattering part), real scale.
 * Simplifications stated in the figure: the hits and tracks of the 13 other particles are drawn to show the collision, not fitted.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { gaussian, mulberry32 } from '../shared/canvas2d';
import { createStage3D, type Anchor, type OrbitPose } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { ITS2, SIGMA_HIT, sigmaD0, sigmaHit, sigmaMs, theta0, type Geom } from './_sc3-common';
import { add, createScaleBar, cross, dot, dotTexture, fitClip, len, lerp3, mul, nrm, perp, seg01, sstep, sub, viewAngles, type V } from './_sc7b-3d';

const STATES = ['goal', 'vertex', 'extrapolate', 'displaced', 'trick'] as const;
type St = (typeof STATES)[number];
type Mode = 'its2' | 'its3';

const CTAU = 123; // µm
const M_D = 1.865; // GeV
const P_D = 5;
const L_MEAN = (P_D / M_D) * CTAU; // µm
const P_TRK = 1; // GeV/c for the scattering kicks
const NPRIM = 14;

const ITS3G: Geom = { rPipe: 16, xPipe: 0.0014, r: [19, 25.2, 31.5], x: 0.0007 };
const GEO: Record<Mode, Geom> = { its2: ITS2, its3: ITS3G };
const LEN: Record<Mode, number> = { its2: 271, its3: 266 };
const NSEG: Record<Mode, number[] | null> = { its2: [12, 16, 20], its3: null };
const OUTER: { r: number; l: number }[] = [
  { r: 194, l: 843 },
  { r: 247, l: 843 },
  { r: 353, l: 1475 },
  { r: 405, l: 1475 },
];

// ---------------------------------------------------------------- event model
interface TrkR {
  k: number[]; // 4 unit gaussians: kink in pipe (2) and in layer 0 (2)
  s: number[]; // 6 unit gaussians: hit smearing of 3 layers
}
interface Evt {
  L: number; // µm
  thK: number;
  thPi: number;
  dD: V;
  n: V; // normal of the decay plane
  e: V;
  SV: V; // mm
  K: { d: V; r: TrkR };
  Pi: { d: V; r: TrkR };
  prim: { d: V; r: TrkR }[];
}
const dirFrom = (c: number, phi: number): V => {
  const s = Math.sqrt(1 - c * c);
  return [c, s * Math.cos(phi), s * Math.sin(phi)];
};
function makeEvent(seed: number): Evt {
  const rnd = mulberry32(seed * 7919 + 13);
  const g = () => gaussian(rnd);
  const trk = (): TrkR => ({ k: [g(), g(), g(), g()], s: [g(), g(), g(), g(), g(), g()] });
  // seed 0 reproduces the numbers of the walkthrough text: L = 330 µm, K +0.15 rad, π −0.09 rad
  const L = seed === 0 ? L_MEAN : Math.min(900, Math.max(110, -Math.log(1 - rnd()) * L_MEAN));
  const thK = seed === 0 ? 0.15 : 0.1 + 0.1 * rnd();
  const thPi = seed === 0 ? 0.09 : thK * (0.4 + 0.5 * rnd());
  const dD = dirFrom((rnd() - 0.5) * 0.7, rnd() * 2 * Math.PI);
  let n: V = [0, 0, 1];
  for (let i = 0; i < 30; i++) {
    const c: V = [g(), 0.5 * g(), g()];
    const p = nrm(sub(c, mul(dD, dot(c, dD))));
    n = p;
    if (Math.abs(p[1]) < 0.55) break;
  }
  const e = nrm(cross(n, dD));
  const Kd = nrm(add(mul(dD, Math.cos(thK)), mul(e, Math.sin(thK))));
  const Pd = nrm(sub(mul(dD, Math.cos(thPi)), mul(e, Math.sin(thPi))));
  const prim = Array.from({ length: NPRIM }, () => ({ d: dirFrom((rnd() - 0.5) * 1.5, rnd() * 2 * Math.PI), r: trk() }));
  return { L, thK, thPi, dD, n, e, SV: mul(dD, L / 1000), K: { d: Kd, r: trk() }, Pi: { d: Pd, r: trk() }, prim };
}

/** Distance along d from p (inside) to the cylinder of radius r around the x axis. */
function toCyl(p: V, d: V, r: number): number {
  const a = d[1] * d[1] + d[2] * d[2];
  const b = 2 * (p[1] * d[1] + p[2] * d[2]);
  const c = p[1] * p[1] + p[2] * p[2] - r * r;
  return (-b + Math.sqrt(Math.max(0, b * b - 4 * a * c))) / (2 * a);
}
interface Trace {
  pts: V[]; // true path: start, pipe, layers..., end
  hits: V[]; // measured hits in the three layers
}
function trace(gm: Geom, S: V, d0: V, r: TrkR): Trace {
  const pts: V[] = [S];
  const hits: V[] = [];
  let cur = S;
  let d = d0;
  const surf = [
    { r: gm.rPipe, kink: theta0(P_TRK, gm.xPipe), ki: 0, hit: -1 },
    { r: gm.r[0], kink: theta0(P_TRK, gm.x), ki: 2, hit: 0 },
    { r: gm.r[1], kink: 0, ki: 0, hit: 1 },
    { r: gm.r[2], kink: 0, ki: 0, hit: 2 },
  ];
  for (const s of surf) {
    const p = add(cur, mul(d, toCyl(cur, d, s.r)));
    pts.push(p);
    const [u, v] = perp(d);
    if (s.hit >= 0) hits.push(add(p, add(mul(u, (r.s[2 * s.hit] * SIGMA_HIT) / 1000), mul(v, (r.s[2 * s.hit + 1] * SIGMA_HIT) / 1000))));
    if (s.kink > 0) d = nrm(add(d, add(mul(u, r.k[s.ki] * s.kink), mul(v, r.k[s.ki + 1] * s.kink))));
    cur = p;
  }
  pts.push(add(cur, mul(d, 6)));
  return { pts, hits };
}
/** Least-squares straight line through hits; closest approach to the origin. */
function fitLine(hs: V[]) {
  const n = hs.length;
  const b0 = nrm(sub(hs[n - 1], hs[0]));
  const ss = hs.map((h) => dot(sub(h, hs[0]), b0));
  const sb = ss.reduce((p, q) => p + q, 0) / n;
  const hb = hs.reduce((p: V, q) => add(p, q), [0, 0, 0] as V).map((x) => x / n) as V;
  let sxx = 0;
  const sl: V = [0, 0, 0];
  hs.forEach((h, i) => {
    const w = ss[i] - sb;
    sxx += w * w;
    for (let c = 0; c < 3; c++) sl[c] += w * (h[c] - hb[c]);
  });
  const b = nrm(mul(sl, 1 / sxx));
  const a = sub(hb, mul(sl, sb / sxx)); // point at parameter 0
  const ts = -dot(a, b);
  const c = add(a, mul(b, ts));
  return { a, b, c, d0: len(c), tStar: ts };
}

// ---------------------------------------------------------------- poses
const WIDE: OrbitPose = { az: 0.55, polar: 1.12, radius: 420, target: [0, 0, 0] };
const INNER: OrbitPose = { az: 0.6, polar: 1.12, radius: 170, target: [0, 0, 0] };

const mod: SceneModule = {
  lightReady: true,
  states: STATES,
  async mount(ctx) {
    const L = (k: string) => ctx.label(k);
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const fx = (v: number, o?: Intl.NumberFormatOptions) => ctx.formatNumber(v, o);

    let state: St = 'goal';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let mode: Mode = 'its3';
    let seed = 0;
    let camStage = -1;
    let ev = makeEvent(seed);

    const st = await createStage3D(ctx, THREE, {
      pose: WIDE,
      autoRotate: 0.035,
      tick(dt) {
        ts += dt;
        frame();
        return ts < 8;
      },
    });
    const { scene, c } = st;
    const bar = createScaleBar(st, THREE, c.fg.clone(), fx);
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const hud = st.hud;

    // ---------- shared materials
    const dotTex = dotTexture(THREE);
    const ringTex = dotTexture(THREE, true);
    const mTube = (col: THREE.Color, o = 1) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, depthWrite: false });
    const mat = {
      prim: mTube(c.mix(dark ? 0.55 : 0.5)),
      pstar: mTube(c.fg),
      k: mTube(c.accent),
      pi: mTube(c.accent2),
      d0: mTube(c.accent),
    };
    const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false);
    const dashMats: THREE.LineDashedMaterial[] = [];
    const mkDashMat = (col: THREE.Color) => {
      const m = new THREE.LineDashedMaterial({ color: col, dashSize: 1, gapSize: 0.7, transparent: true });
      dashMats.push(m);
      return m;
    };
    const dashFit = mkDashMat(c.fg);
    const dashFlight = mkDashMat(c.mix(0.9));
    const mPts = (col: THREE.Color, size: number, tex: THREE.Texture) => new THREE.PointsMaterial({ color: col, size, sizeAttenuation: false, map: tex, alphaTest: 0.35, transparent: true });
    const ptsMat = {
      prim: mPts(c.mix(dark ? 0.55 : 0.5), 4, dotTex),
      pstar: mPts(c.fg, 6, dotTex),
      k: mPts(c.accent, 6, dotTex),
      pi: mPts(c.accent2, 6, dotTex),
      pv: mPts(c.fg, 11, dotTex),
      sv: mPts(c.fg, 17, ringTex),
      ion: mPts(c.mix(0.9), 12, dotTex),
    };
    const bandIn = new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.26, side: THREE.DoubleSide, depthWrite: false });
    const bandOut = new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false });

    // ---------- detector geometry (both variants, one visible)
    interface GeoObj {
      g: THREE.Group;
      mats: { m: THREE.Material & { opacity: number }; base: number }[];
      anchors: V[]; // pipe, layer 0..2 label points
    }
    const reg: THREE.Object3D[] = [];
    const makeGeo = (m: Mode): GeoObj => {
      const gm = GEO[m];
      const half = LEN[m] / 2;
      const grp = new THREE.Group();
      const mats: GeoObj['mats'] = [];
      const lineMat = (col: THREE.Color, o: number) => {
        const lm = new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: o });
        mats.push({ m: lm, base: o });
        return lm;
      };
      const surfMat = (col: THREE.Color, o: number) => {
        const sm = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false });
        mats.push({ m: sm, base: o });
        return sm;
      };
      const rings = (r: number, a0: number, a1: number, nseg: number, xs: number[]) => {
        const pts: number[] = [];
        for (const x of xs)
          for (let i = 0; i < nseg; i++) {
            const t0 = a0 + ((a1 - a0) * i) / nseg;
            const t1 = a0 + ((a1 - a0) * (i + 1)) / nseg;
            pts.push(x, r * Math.cos(t0), r * Math.sin(t0), x, r * Math.cos(t1), r * Math.sin(t1));
          }
        return pts;
      };
      const longi = (r: number, angles: number[]) => {
        const pts: number[] = [];
        for (const a of angles) pts.push(-half, r * Math.cos(a), r * Math.sin(a), half, r * Math.cos(a), r * Math.sin(a));
        return pts;
      };
      const addLines = (pts: number[], mt: THREE.Material) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const l = new THREE.LineSegments(g, mt);
        l.frustumCulled = false;
        grp.add(l);
      };
      // beam pipe
      const pg = new THREE.CylinderGeometry(gm.rPipe, gm.rPipe, 2 * half * 1.05, 48, 1, true);
      pg.rotateZ(-Math.PI / 2);
      grp.add(new THREE.Mesh(pg, surfMat(c.mix(0.5), 0.03)));
      addLines(rings(gm.rPipe, 0, 2 * Math.PI, 48, [-half * 1.05, half * 1.05]), lineMat(c.mix(0.55), 0.6));
      const ns = NSEG[m];
      gm.r.forEach((r, i) => {
        if (ns) {
          const lg = new THREE.CylinderGeometry(r, r, 2 * half, ns[i], 1, true);
          lg.rotateZ(-Math.PI / 2);
          grp.add(new THREE.Mesh(lg, surfMat(c.accent, 0.035)));
          addLines(rings(r, 0, 2 * Math.PI, ns[i], [-half, half]), lineMat(c.accent, 0.6));
          addLines(longi(r, Array.from({ length: ns[i] }, (_, k) => (k / ns[i]) * 2 * Math.PI)), lineMat(c.accent, 0.35));
        } else {
          // two half-shells with a small gap, as a bent wafer pair
          const gap = 0.05;
          for (const s0 of [gap, Math.PI + gap]) {
            const lg = new THREE.CylinderGeometry(r, r, 2 * half, 40, 1, true, s0 - Math.PI / 2, Math.PI - 2 * gap);
            lg.rotateZ(-Math.PI / 2);
            grp.add(new THREE.Mesh(lg, surfMat(c.accent, 0.035)));
            addLines(rings(r, s0, s0 + Math.PI - 2 * gap, 24, [-half, half]), lineMat(c.accent, 0.65));
            addLines(longi(r, [s0, s0 + (Math.PI - 2 * gap) / 3, s0 + (2 * (Math.PI - 2 * gap)) / 3, s0 + Math.PI - 2 * gap]), lineMat(c.accent, 0.4));
          }
        }
      });
      return { g: grp, mats, anchors: [[half, gm.rPipe, 0], ...gm.r.map((r): V => [half, r, 0])] };
    };
    const geos: Record<Mode, GeoObj> = { its2: makeGeo('its2'), its3: makeGeo('its3') };
    scene.add(geos.its2.g, geos.its3.g);
    // outer ITS2 layers: faint context
    const outer = new THREE.Group();
    const outerMat = new THREE.LineBasicMaterial({ color: c.mix(0.5), transparent: true, opacity: 0.0 });
    {
      const pts: number[] = [];
      for (const { r, l } of OUTER) {
        for (const x of [-l / 2, l / 2]) for (let i = 0; i < 72; i++) pts.push(x, r * Math.cos((i / 72) * 6.2832), r * Math.sin((i / 72) * 6.2832), x, r * Math.cos(((i + 1) / 72) * 6.2832), r * Math.sin(((i + 1) / 72) * 6.2832));
        for (let k = 0; k < 20; k++) pts.push(-l / 2, r * Math.cos((k / 20) * 6.2832), r * Math.sin((k / 20) * 6.2832), l / 2, r * Math.cos((k / 20) * 6.2832), r * Math.sin((k / 20) * 6.2832));
      }
      const og = new THREE.BufferGeometry();
      og.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      outer.add(new THREE.LineSegments(og, outerMat));
      scene.add(outer);
    }

    // ---------- the event (rebuilt on New event / ITS2 <-> ITS3)
    interface Tube {
      pts: V[];
      cum: number[];
      meshes: THREE.Mesh[];
      kw: number;
      f: number;
    }
    interface Dash {
      line: THREE.Line;
      a: V;
      b: V;
    }
    interface Built {
      g: THREE.Group;
      tubes: { prim: Tube[]; pstar: Tube; k: Tube; pi: Tube; d0K: Tube; d0Pi: Tube };
      hits: { prim: THREE.Points; pstar: THREE.Points; k: THREE.Points; pi: THREE.Points };
      fitPstar2: Dash;
      fitPstar3: Dash;
      fitK: Dash;
      fitPi: Dash;
      flight: Dash;
      bandsP: THREE.Group;
      bandsK: THREE.Group;
      pvPts: THREE.Points;
      svPts: THREE.Points;
      ions: THREE.Points;
      tr: { k: Trace; pi: Trace; p: Trace };
      fit: { p2: ReturnType<typeof fitLine>; p3: ReturnType<typeof fitLine>; k: ReturnType<typeof fitLine>; pi: ReturnType<typeof fitLine> };
      sig0: number;
      dK: number;
      dPi: number;
    }
    let B!: Built;
    const allTubes = (b: Built): Tube[] => [...b.tubes.prim, b.tubes.pstar, b.tubes.k, b.tubes.pi, b.tubes.d0K, b.tubes.d0Pi];
    const dispose = (o: THREE.Object3D) =>
      o.traverse((x) => {
        const m = x as THREE.Mesh;
        if (m.geometry && m.geometry !== unitCyl) m.geometry.dispose();
      });

    const build = () => {
      if (B) {
        scene.remove(B.g);
        dispose(B.g);
      }
      const gm = GEO[mode];
      const g = new THREE.Group();
      const q = new THREE.Quaternion();
      const Y = new THREE.Vector3(0, 1, 0);
      const mkTube = (pts: V[], m: THREE.MeshBasicMaterial, kw: number): Tube => {
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1])));
        const meshes = pts.slice(1).map(() => {
          const me = new THREE.Mesh(unitCyl, m);
          me.visible = false;
          me.frustumCulled = false;
          g.add(me);
          return me;
        });
        return { pts, cum, meshes, kw, f: 0 };
      };
      const mkDash = (a: V, b: V, m: THREE.LineDashedMaterial): Dash => {
        const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(...a), new THREE.Vector3(...a)]);
        const line = new THREE.Line(geo, m);
        line.frustumCulled = false;
        line.visible = false;
        g.add(line);
        return { line, a, b };
      };
      const mkPts = (ps: V[], m: THREE.PointsMaterial): THREE.Points => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(ps.flat(), 3));
        const p = new THREE.Points(geo, m);
        p.frustumCulled = false;
        g.add(p);
        return p;
      };
      // traces
      const trK = trace(gm, ev.SV, ev.K.d, ev.K.r);
      const trPi = trace(gm, ev.SV, ev.Pi.d, ev.Pi.r);
      const trPrim = ev.prim.map((p) => trace(gm, [0, 0, 0], p.d, p.r));
      const tubes = {
        prim: trPrim.slice(1).map((t) => mkTube(t.pts, mat.prim, 0.0011)),
        pstar: mkTube(trPrim[0].pts, mat.pstar, 0.0019),
        k: mkTube(trK.pts, mat.k, 0.0019),
        pi: mkTube(trPi.pts, mat.pi, 0.0019),
        d0K: mkTube([[0, 0, 0], [0, 0, 0]], mat.d0, 0.0016),
        d0Pi: mkTube([[0, 0, 0], [0, 0, 0]], mat.d0, 0.0016),
      };
      // layer-major hit lists
      const layerMajor = (trs: Trace[]): V[] => [0, 1, 2].flatMap((l) => trs.map((t) => t.hits[l]));
      const hits = {
        prim: mkPts(layerMajor(trPrim.slice(1)), ptsMat.prim),
        pstar: mkPts(trPrim[0].hits, ptsMat.pstar),
        k: mkPts(trK.hits, ptsMat.k),
        pi: mkPts(trPi.hits, ptsMat.pi),
      };
      // fits
      const p2 = fitLine(trPrim[0].hits.slice(0, 2));
      const p3 = fitLine(trPrim[0].hits);
      const fk = fitLine(trK.hits);
      const fpi = fitLine(trPi.hits);
      const dashFrom = (hit: V, fit: ReturnType<typeof fitLine>) => mkDash(hit, add(fit.c, mul(fit.b, -0.45)), dashFit);
      const fitPstar2 = dashFrom(trPrim[0].hits[1], p2);
      const fitPstar3 = dashFrom(trPrim[0].hits[2], p3);
      const fitK = dashFrom(trK.hits[2], fk);
      const fitPi = dashFrom(trPi.hits[2], fpi);
      const flight = mkDash([0, 0, 0], ev.SV, dashFlight);
      // d0 segments: PV -> closest point of the measured line
      tubes.d0K.pts = [[0, 0, 0], fk.c];
      tubes.d0K.cum = [0, len(fk.c)];
      tubes.d0Pi.pts = [[0, 0, 0], fpi.c];
      tubes.d0Pi.cum = [0, len(fpi.c)];
      // 1-sigma bands along a fitted line (hit part inside, hit + scattering outside), real scale
      const bands = (hit: V, fit: ReturnType<typeof fitLine>) => {
        const bg = new THREE.Group();
        const t0 = dot(sub(hit, fit.a), fit.b);
        const t1 = fit.tStar;
        const N = 14;
        const rad = (t: number) => {
          const p = add(fit.a, mul(fit.b, t));
          const rho = Math.hypot(p[1], p[2]);
          const sh = sigmaHit(gm, rho);
          return [sh / 1000, Math.hypot(sh, sigmaMs(gm, rho, P_TRK)) / 1000];
        };
        for (let i = 0; i < N; i++) {
          const ta = t0 + ((t1 - t0) * i) / N;
          const tb = t0 + ((t1 - t0) * (i + 1)) / N;
          const A = add(fit.a, mul(fit.b, ta));
          const Bp = add(fit.a, mul(fit.b, tb));
          const ra = rad(ta);
          const rb = rad(tb);
          [[0, bandIn], [1, bandOut]].forEach(([k, m]) => {
            const geo = new THREE.CylinderGeometry(ra[k as number], rb[k as number], len(sub(Bp, A)), 14, 1, true);
            const me = new THREE.Mesh(geo, m as THREE.Material);
            me.position.set(...lerp3(A, Bp, 0.5));
            me.quaternion.copy(q.setFromUnitVectors(Y, new THREE.Vector3(...nrm(sub(Bp, A)))));
            me.frustumCulled = false;
            bg.add(me);
          });
        }
        bg.visible = false;
        g.add(bg);
        return bg;
      };
      const bandsP = bands(trPrim[0].hits[2], p3);
      const bandsK = bands(trK.hits[2], fk);
      const pvPts = mkPts([[0, 0, 0]], ptsMat.pv);
      const svPts = mkPts([ev.SV], ptsMat.sv);
      const ions = mkPts([[-40, 0, 0], [40, 0, 0]], ptsMat.ion);
      scene.add(g);
      B = {
        g,
        tubes,
        hits,
        fitPstar2,
        fitPstar3,
        fitK,
        fitPi,
        flight,
        bandsP,
        bandsK,
        pvPts,
        svPts,
        ions,
        tr: { k: trK, pi: trPi, p: trPrim[0] },
        fit: { p2, p3, k: fk, pi: fpi },
        sig0: sigmaD0(gm, P_TRK),
        dK: fk.d0 * 1000,
        dPi: fpi.d0 * 1000,
      };
    };

    // ---------- labels
    const A = (key: string, o: Parameters<typeof hud.anchor>[2] = {}): Anchor => hud.anchor(key ? L(key) : '', [0, 0, 0], o);
    const aPV = A('pv', { dx: 10, dy: 16 });
    const aSV = A('sv', { align: 'right', dx: -12, dy: 14 });
    const aK = A('', { color: th.accent, mono: true, dx: 6, dy: -8 });
    const aPi = A('', { color: th.accent2, mono: true, dx: 6, dy: 8 });
    const aPrim = A('primaries', { dx: 6, dy: -6 });
    const aPstar = A('primaryTrack', { dx: 6, dy: -8 });
    const aPbpb = A('pbpb', { align: 'center', dy: -30 });
    const aIonL = A('ion', { align: 'center', dy: -14 });
    const aIonR = A('ion', { align: 'center', dy: -14 });
    const aFlight = A('flight', { align: 'center', dy: 22 });
    const aLen = A('', { mono: true, align: 'center', dy: 38 });
    const aPipe = A('pipe', { dx: 6 });
    const aLay = [0, 1, 2].map((i) => hud.anchor(`${L('layer')} ${i}`, [0, 0, 0], { dx: 6, color: th.accent }));
    const aH0 = A('hit0', { dx: 8, dy: -10, color: th.fg });
    const aH1 = A('hit1', { dx: 8, dy: -10, color: th.fg });
    const aLine = A('lineTwo', { dx: 8, dy: 10 });
    const aD0K = A('', { mono: true, color: th.accent, dx: 8, dy: 4 });
    const aD0Pi = A('', { mono: true, color: th.accent2, dx: 8, dy: 4 });
    const aSig = A('', { mono: true, color: th.accent2, dx: 10, dy: -14 });
    const aOuter = A('outer', { dx: 4, dy: -4 });
    const hInfo = hud.fixed('left:14px;top:10px;line-height:1.55;max-width:calc(100% - 160px);white-space:normal');
    const hNote = hud.fixed('left:14px;bottom:52px;opacity:.85;max-width:calc(100% - 28px);white-space:normal;line-height:1.45');
    const hLegend = hud.fixed('right:14px;top:62px;text-align:right;line-height:1.5');

    // ---------- controls
    const bNew = ui.button(L('ctlNew'), () => {
      seed++;
      ev = makeEvent(seed);
      build();
      replay();
    });
    const cMode = ui.choice<Mode>(
      L('ctlInner'),
      [
        { value: 'its2', label: 'ITS2' },
        { value: 'its3', label: 'ITS3' },
      ],
      'its3',
      (v) => {
        mode = v;
        build();
        ts = 1e3;
        camStage = -1;
        frame(true);
      },
    );

    // ---------- poses
    const microDecay = (): OrbitPose => {
      const a = viewAngles(add(ev.n, [0, 0.12, 0]));
      return { ...a, radius: Math.max(0.75, (ev.L / 1000) * 2.6), target: mul(ev.SV, 0.5) };
    };
    const microPV = (): OrbitPose => {
      const a = viewAngles(perp(B.fit.p3.b)[0]);
      return { ...a, radius: 0.5, target: [0, 0, 0] };
    };
    const microTrick = (): OrbitPose => {
      const k = B.fit.k;
      const nn = len(k.c) > 1e-5 ? nrm(cross(k.b, k.c)) : perp(k.b)[0];
      const a = viewAngles(nn);
      return { ...a, radius: Math.max(0.45, (B.dK / 1000) * 6), target: mul(k.c, 0.5) };
    };
    /** Camera stage per state: 0 = overview, 1 = zoomed to micrometres. */
    const stageOf = (): number => {
      const t = ts;
      if (state === 'goal') return t >= 2.7 ? 1 : 0;
      if (state === 'extrapolate') return t >= 3.1 ? 1 : 0;
      if (state === 'trick') return t >= 2.4 ? 1 : 0;
      if (state === 'displaced') return 1;
      return 0;
    };
    const poseFor = (s: St, stage: number): OrbitPose => {
      if (s === 'goal') return stage ? microDecay() : WIDE;
      if (s === 'vertex') return INNER;
      if (s === 'extrapolate') return stage ? microPV() : INNER;
      if (s === 'displaced') return microDecay();
      return stage ? microTrick() : INNER;
    };

    // ---------- per-frame
    const q4 = new THREE.Quaternion();
    const Yv = new THREE.Vector3(0, 1, 0);
    const setTube = (tb: Tube, f: number, r: number, vis = true) => {
      tb.f = f;
      const total = tb.cum[tb.cum.length - 1];
      const w = tb.kw * r;
      tb.meshes.forEach((me, j) => {
        const a = tb.pts[j];
        const b = tb.pts[j + 1];
        const l0 = tb.cum[j];
        const l1 = tb.cum[j + 1];
        const shown = Math.min(l1 - l0, Math.max(0, f * total - l0));
        me.visible = vis && shown > 1e-9;
        if (!me.visible) return;
        const dir = nrm(sub(b, a));
        const e = add(a, mul(dir, shown));
        me.position.set(...lerp3(a, e, 0.5));
        me.quaternion.copy(q4.setFromUnitVectors(Yv, new THREE.Vector3(...dir)));
        me.scale.set(w, shown, w);
      });
    };
    const setDash = (d: Dash, f: number, vis: boolean) => {
      d.line.visible = vis && f > 0.001;
      if (!d.line.visible) return;
      const e = lerp3(d.a, d.b, f);
      const pa = d.line.geometry.getAttribute('position') as THREE.BufferAttribute;
      pa.setXYZ(0, d.a[0], d.a[1], d.a[2]);
      pa.setXYZ(1, e[0], e[1], e[2]);
      pa.needsUpdate = true;
      d.line.computeLineDistances();
    };
    const setHits = (p: THREE.Points, layers: number, per: number, vis: boolean) => {
      p.visible = vis && layers > 0;
      p.geometry.setDrawRange(0, Math.min(3, layers) * per);
    };
    const place = (a: Anchor, p: V, alpha: number) => {
      a.pos = p;
      a.alpha = alpha;
    };

    const info = () => {
      const g = GEO[mode];
      const s0 = B.sig0;
      return `${mode === 'its3' ? 'ITS3' : 'ITS2'}: r₁ = ${f1(g.r[0])} mm, x/X₀ = ${ctx.formatNumber(g.x * 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %, σ(d₀) = ${f1(s0)} µm`;
    };
    let lastKey = '';
    let narrowNow = false;
    function frame(force = false) {
      if (!B) return;
      fitClip(st);
      const r = st.orbit.pose.radius;
      const fin = ts >= 1e2;
      const t = ts;
      // camera stages
      const sg = stageOf();
      if (sg !== camStage) {
        camStage = sg;
        st.orbit.goTo(poseFor(state, sg), fin && force);
      }
      // detector visibility
      const detVis = sstep(3, 14, r);
      for (const m of ['its2', 'its3'] as Mode[]) {
        const go = geos[m];
        go.g.visible = m === mode && detVis > 0.01;
        for (const x of go.mats) x.m.opacity = x.base * detVis;
      }
      outerMat.opacity = 0.32 * sstep(170, 330, r) * (state === 'goal' ? 1 : 0.6);
      outer.visible = outerMat.opacity > 0.01;
      const dash = r * 0.022;
      for (const m of dashMats) {
        m.dashSize = dash;
        m.gapSize = dash * 0.7;
      }
      // reset
      const S = state;
      const dimP = S === 'goal' ? 0.85 : 0.28;
      mat.prim.opacity = dimP;
      ptsMat.prim.opacity = S === 'goal' ? 0.9 : 0.3;
      const showKPi = S === 'goal' || S === 'displaced' || S === 'trick';
      const showP = S !== 'goal';
      const showPstarTube = S !== 'trick';
      const trkF = S === 'goal' ? seg01(t, 0.9, 2.1) : 1;
      let layerHits = S === 'goal' ? (trkF >= 0.52 ? 1 : 0) + (trkF >= 0.68 ? 1 : 0) + (trkF >= 0.85 ? 1 : 0) : 3;
      B.tubes.prim.forEach((tb) => setTube(tb, trkF, r, S !== 'trick'));
      setTube(B.tubes.pstar, S === 'goal' ? trkF : 1, r, S === 'goal' || S === 'displaced');
      mat.pstar.opacity = S === 'goal' ? 0.85 : S === 'vertex' || S === 'extrapolate' ? 0.3 : 0.95;
      setTube(B.tubes.k, trkF, r, showKPi);
      setTube(B.tubes.pi, trkF, r, showKPi && S !== 'trick');
      setHits(B.hits.prim, layerHits, NPRIM - 1, S === 'goal');
      // hits of the example primary track (vertex / extrapolate) are timed
      let pHits = S === 'goal' ? layerHits : 3;
      if (S === 'vertex') pHits = seg01(t, 0.5, 0.51) + seg01(t, 1.5, 1.51);
      if (S === 'extrapolate') pHits = seg01(t, 0.3, 0.31) + seg01(t, 0.8, 0.81) + seg01(t, 1.3, 1.31);
      setHits(B.hits.pstar, Math.round(pHits), 1, S === 'goal' || S === 'vertex' || S === 'extrapolate' || S === 'displaced');
      let kHits = layerHits;
      if (S === 'trick') kHits = Math.round(seg01(t, 0.3, 0.31) + seg01(t, 0.7, 0.71) + seg01(t, 1.1, 1.11));
      setHits(B.hits.k, kHits, 1, showKPi);
      setHits(B.hits.pi, S === 'trick' ? 0 : layerHits, 1, showKPi);
      // fitted lines and bands
      const fv = S === 'vertex' ? seg01(t, 2.3, 3.5) : 0;
      setDash(B.fitPstar2, fv, S === 'vertex');
      const fe = S === 'extrapolate' ? seg01(t, 1.6, 2.6) : 1;
      setDash(B.fitPstar3, fe, S === 'extrapolate' || S === 'displaced');
      const fd = S === 'displaced' ? seg01(t, 0.8, 1.8) : 1;
      setDash(B.fitK, S === 'trick' ? seg01(t, 1.4, 2.2) : fd, S === 'displaced' || S === 'trick');
      setDash(B.fitPi, fd, S === 'displaced');
      const bandA = S === 'extrapolate' ? sstep(2.6, 3.4, t) : S === 'trick' ? sstep(2.2, 3.0, t) : S === 'displaced' ? sstep(1.8, 2.6, t) : 0;
      bandIn.opacity = 0.26 * bandA;
      bandOut.opacity = 0.13 * bandA;
      B.bandsP.visible = S === 'extrapolate' && bandA > 0.01;
      B.bandsK.visible = (S === 'trick' || S === 'displaced') && bandA > 0.01;
      // flight, vertices, ions, d0
      const fl = S === 'goal' ? seg01(t, 4.0, 5.1) : S === 'displaced' || S === 'trick' ? 1 : 0;
      setDash(B.flight, fl, S === 'goal' || S === 'displaced' || S === 'trick');
      B.svPts.visible = (S === 'goal' && t > 5.1) || S === 'displaced' || S === 'trick';
      B.pvPts.visible = true;
      const ionT = S === 'goal' ? seg01(t, 0, 0.9) : 1;
      B.ions.visible = S === 'goal' && t < 1.1;
      {
        const pa = B.ions.geometry.getAttribute('position') as THREE.BufferAttribute;
        pa.setXYZ(0, -60 * (1 - ionT), 0, 0);
        pa.setXYZ(1, 60 * (1 - ionT), 0, 0);
        pa.needsUpdate = true;
      }
      const dK = S === 'displaced' || S === 'trick' ? seg01(t, S === 'trick' ? 2.6 : 1.8, S === 'trick' ? 3.2 : 2.6) : 0;
      setTube(B.tubes.d0K, dK, r, dK > 0);
      setTube(B.tubes.d0Pi, dK, r, dK > 0 && S === 'displaced');

      // labels
      const gl = geos[mode];
      const detA = detVis;
      const showLayers = (S === 'vertex' || S === 'extrapolate' || S === 'trick') && detA > 0.05;
      place(aPipe, gl.anchors[0], showLayers || S === 'goal' ? detA : 0);
      aLay.forEach((a, i) => place(a, gl.anchors[i + 1], showLayers || S === 'goal' ? detA : 0));
      const endDist = (tr: Trace, from: V, want: number) => {
        const dir = nrm(sub(tr.pts[tr.pts.length - 1], from));
        const maxd = len(sub(tr.pts[tr.pts.length - 1], from));
        return add(from, mul(dir, Math.min(maxd * 0.97, want)));
      };
      const kp = endDist(B.tr.k, ev.SV, r * 0.3);
      const pp = endDist(B.tr.pi, ev.SV, r * 0.3);
      place(aK, kp, showKPi && (S !== 'goal' || trkF > 0.99) ? 1 : 0);
      aK.el.textContent = 'K⁻';
      place(aPi, pp, showKPi && S !== 'trick' && (S !== 'goal' || trkF > 0.99) ? 1 : 0);
      aPi.el.textContent = 'π⁺';
      place(aPV, [0, 0, 0], (S === 'goal' && t > 3.6) || S === 'displaced' || S === 'trick' || (S === 'vertex' && t > 3.5) || (S === 'extrapolate' && t > 3.3) ? 1 : 0);
      place(aSV, ev.SV, B.svPts.visible && (S !== 'goal' || t > 5.2) ? 1 : 0);
      place(aPbpb, [0, 0, 0], S === 'goal' && t > 0.9 && t < 2.7 ? 1 : 0);
      place(aIonL, [-60 * (1 - ionT), 0, 0], B.ions.visible ? 1 : 0);
      place(aIonR, [60 * (1 - ionT), 0, 0], B.ions.visible ? 1 : 0);
      place(aPrim, endDist(B.tr.p, [0, 0, 0], r * 0.3), S === 'goal' && t > 2.2 && camStage === 0 ? 0.9 : 0);
      aPrim.dy = 18;
      place(aOuter, [OUTER[3].l / 2 * 0.0, OUTER[3].r, 0], S === 'goal' && camStage === 0 ? 0.8 * sstep(250, 380, r) : 0);
      place(aFlight, mul(ev.SV, 0.5), S === 'goal' && t > 5.2 ? 1 : 0);
      place(aLen, mul(ev.SV, 0.5), S === 'goal' && t > 5.2 ? 1 : 0);
      aLen.el.textContent = `L = βγ·cτ ≈ ${f0(ev.L)} µm`;
      const pst = B.tr.p.hits;
      place(aPstar, endDist(B.tr.p, [0, 0, 0], r * 0.25), S === 'displaced' && t > 2.4 ? 0.9 : 0);
      place(aH0, pst[0], S === 'vertex' && t > 0.5 ? 1 : 0);
      place(aH1, pst[1], S === 'vertex' && t > 1.5 ? 1 : 0);
      place(aLine, lerp3(pst[1], B.fit.p2.c, 0.55), S === 'vertex' && t > 3.5 && detA > 0.05 ? 1 : 0);
      place(aD0K, mul(B.fit.k.c, 0.5), dK > 0.99 ? 1 : 0);
      aD0K.el.textContent = `d₀ = ${f0(B.dK)} µm`;
      aD0K.dx = 10;
      aD0Pi.el.textContent = `d₀ = ${f0(B.dPi)} µm`;
      place(aD0Pi, mul(B.fit.pi.c, 0.5), dK > 0.99 && S === 'displaced' && !narrowNow ? 1 : 0);
      aD0Pi.dy = narrowNow ? 18 : -10;
      { const ft = S === 'extrapolate' ? B.fit.p3 : B.fit.k; place(aSig, add(ft.c, mul(S === 'trick' && len(ft.c) > 1e-5 ? nrm(ft.c) : perp(ft.b)[1], 0.1 * (r / 0.5))), (S === 'extrapolate' && t > 3.6) || (S === 'trick' && t > 3.2) ? 1 : 0); }
      aSig.el.textContent = `σ(d₀) = ${f1(B.sig0)} µm`;
      aSig.dy = 0;
      aSig.dx = 8;

      bar.setVisible(true);
      bar.update();

      // fixed text
      const key = `${S}|${mode}|${seed}|${Math.floor(t > 1e2 ? 99 : t * 2)}`;
      if (key !== lastKey || force) {
        lastKey = key;
        let lines = '';
        let note = '';
        let legend = '';
        if (S === 'goal') {
          lines = camStage === 0 || t < 2.9 ? `${L('detector')}: ${L('pipe')} + 3 ${mode === 'its3' ? L('halfLayers') : L('staves')}` : `D⁰: p = ${P_D} GeV/c · βγ = ${f1(P_D / M_D)} · cτ = ${f0(CTAU)} µm`;
          note = t < 2.9 ? L('noteGoalWide') : L('noteGoalMicro');
        }
        if (S === 'vertex') {
          lines = info();
          note = L('noteVertex');
        }
        if (S === 'extrapolate') {
          lines = info();
          note = t > 3.1 ? L('noteExtrap') : L('noteExtrapWide');
          if (t > 3) legend = `<span style="color:${th.accent}">▬</span> ${L('bandHit')} (5 µm)<br><span style="color:${th.accent2}">▬</span> ${L('bandMs')}`;
        }
        if (S === 'displaced') {
          const sd = B.sig0;
          lines = `${L('displacedTrack')}: K⁻ d₀ = ${f0(B.dK)} µm = ${f1(B.dK / sd)} σ<br>${L('primaryTrack')}: d₀ = ${f1(B.fit.p3.d0 * 1000)} µm = ${f1((B.fit.p3.d0 * 1000) / sd)} σ`;
          note = L('noteDisplaced');
          legend = `<span style="color:${th.accent}">▬</span> ${L('bandHit')}<br><span style="color:${th.accent2}">▬</span> ${L('bandMs')}`;
        }
        if (S === 'trick') {
          const o: Mode = mode === 'its3' ? 'its2' : 'its3';
          const go = GEO[o];
          const so = sigmaD0(go, P_TRK);
          lines = `${info()}<br>K⁻: d₀ = ${f0(B.dK)} µm = ${f1(B.dK / B.sig0)} σ<br><span style="opacity:.6">${o === 'its3' ? 'ITS3' : 'ITS2'}: r₁ = ${f1(go.r[0])} mm, x/X₀ = ${ctx.formatNumber(go.x * 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %, σ(d₀) = ${f1(so)} µm</span>`;
          note = L('noteTrick');
          legend = `<span style="color:${th.accent}">▬</span> ${L('bandHit')}<br><span style="color:${th.accent2}">▬</span> ${L('bandMs')}`;
        }
        hInfo.innerHTML = narrowNow && legend ? `${lines}<br>${legend.replace('<br>', ' · ')}` : lines;
        hNote.textContent = narrowNow ? '' : note;
        hLegend.innerHTML = narrowNow ? '' : legend;
      }
    }

    function replay() {
      ts = ctx.reducedMotion ? 1e3 : 0;
      camStage = -1;
      lastKey = '';
      frame(true);
      st.wake();
    }

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      camStage = -1;
      lastKey = '';
      ui.only(s === 'goal' || s === 'vertex' ? [bNew] : [bNew, cMode]);
      frame(immediate || ctx.reducedMotion);
      st.render();
      st.wake();
    };

    build();
    apply('goal', true);

    // narrow panels: the control bar sits top-left, so the info text moves below it and the legend under the drag hint
    const layout = (w: number) => {
      const narrow = w < 600;
      narrowNow = narrow;
      camStage = -1;
      hInfo.style.top = narrow ? '' : '10px';
      hInfo.style.bottom = narrow ? '10px' : '';
      hInfo.style.maxWidth = narrow ? 'calc(100% - 130px)' : 'calc(100% - 160px)';
      hNote.style.bottom = '52px';
      lastKey = '';
    };
    layout(800);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        layout(w);
        fitClip(st);
        frame(true);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        bar.dispose();
        [dotTex, ringTex, unitCyl, outerMat, bandIn, bandOut, ...Object.values(mat), ...Object.values(ptsMat), ...dashMats].forEach((x) => x.dispose());
        dispose(scene);
        st.dispose();
        void reg;
      },
    };
  },
};
export default mod;
