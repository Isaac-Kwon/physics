/**
 * nu.long-baseline — the whole long-baseline oscillation experiment as one rotatable 3D figure (wave 9, track W9-lbl; B11).
 *
 * What it adds over the 2D figures: nu.oscillation draws flavour change against L/E on an abstract axis, and nu.setups' beam inset
 * draws P(ν_μ→ν_e) against energy at the far detector. Here the reader follows one real experiment through space: the LBNF beamline
 * at Fermilab (protons, target, horns, decay pipe, absorber, near detector, all in metres), then the 1,285 km straight path through
 * the Earth to scale, then the flavour content changing ALONG that path (exact three-flavour probabilities with matter), with the
 * knobs that DUNE is built around (energy, ν / ν̄, mass ordering, δ_CP) and the comparison with T2K and NOvA.
 *
 * Units: km in the world, y up. Earth centre at (0, −R, 0); the chord's plane is z = 0 with the beam heading +x; the top of the Earth
 * (x = 0) is the middle of the DUNE path. The beamline and the far site are groups in METRES (scale 0.001) placed on the sphere
 * (_n9l-beamline.ts). Numbers (NU in src/data/neutrinos.ts): DUNE_L_KM 1,285 km (text: 1,300 km), half-angle asin(L/2R) = 5.79° =
 * the 5.8° pitch of the beam (LBNF_PITCH_DEG), deepest point R(1 − cos) = 32 km; far detector 1,478 m down (DUNE_LEVEL_M);
 * T2K 295 km, NOvA 810 km; rock density 2.6 / 2.84 / 2.848 g/cm³; crust about 40 km (CRUST_KM, approximate); core radii (PREM).
 * Latitude lines and meridians on the globe are real: the frame is oriented with the coordinates of Fermilab (41.83° N, 88.26° W)
 * and Sanford Lab (44.35° N, 103.75° W).
 * Physics (_n9l-osc.ts): exact three-flavour evolution in constant-density matter, NuFIT 6.0 parameters (θ's of the normal-ordering
 * fit for both orderings), δ_CP chosen by the reader (default −90°).
 * Drawn schematically / exaggerated (also said in the HUD notes): the target thickness and horn shapes; the beam's spread (a cone of
 * 10 mrad half-angle, about 26 km across at the far end); neutrinos and pions are slowed down; each neutrino dot is coloured with the
 * flavour that a detector would find there (a fixed random number per dot against the cumulative probabilities), so the share of
 * colours at each distance is the probability.
 */
import * as THREE from 'three';
import { interpolateViridis } from 'd3-scale-chromatic';
import type { SceneModule } from '../shared/types';
import { clamp, mulberry32 } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { mathFontsReady, measureRich, splitWords } from '../shared/math-label';
import { NU } from '../../data/neutrinos';
import { createCamTween, createOverlay, createFader, otext, panel, oline, segs, circlePts, instSpheres, setInst, softTexture, flashSprite, sstep, v3 } from './_n7a-common';
import { buildBeamline, buildFarSite, makePulse, trackAt, B, PIPE_END, ND_HALL, ABS_S, HORNS, HILL, type Track } from './_n9l-beamline';
import { makeOsc, probs, firstMaxL, type Ordering } from './_n9l-osc';

const STATES = ['beamline', 'decay', 'chord', 'along', 'matter', 'cp', 'compare'] as const;
type St = (typeof STATES)[number];
type Exp = 't2k' | 'nova' | 'dune';

const R = NU.EARTH_R_KM.value;
const LD = NU.DUNE_L_KM.value;
const TH = Math.asin(LD / (2 * R));
const sagOf = (L: number) => R * (1 - Math.cos(Math.asin(L / (2 * R))));
const SAG = sagOf(LD);
const LEVEL = NU.DUNE_LEVEL_M.value; // m
const CRUST = NU.CRUST_KM.value;
const [RHO_T2K, RHO_DUNE] = NU.LBL_RHO_G_CM3.value;
const EXPS: Record<Exp, { L: number; E: number; rho: number }> = {
  t2k: { L: NU.T2K_L_KM.value, E: 0.6, rho: RHO_T2K },
  nova: { L: NU.NOVA_L_KM.value, E: 2.0, rho: 2.84 },
  dune: { L: LD, E: 2.6, rho: RHO_DUNE },
};
const CONE = 0.01; // rad, drawn half-angle of the beam
const FLAV = [interpolateViridis(0.4), interpolateViridis(0.65), interpolateViridis(0.9)]; // e, μ, τ (as in nu.oscillation)

/** Point at angle φ from the top of the Earth (toward +x), depth d (km), across angle ψ. */
const P = (phi: number, d = 0, psi = 0): V3 => [(R - d) * Math.sin(phi) * Math.cos(psi), (R - d) * Math.cos(phi) * Math.cos(psi) - R, (R - d) * Math.sin(psi)];
const CEN: V3 = [0, -R, 0];
const F = P(-TH);
const S = P(TH);
const FD = P(TH, LEVEL / 1000);
const endOf = (e: Exp): V3 => (e === 'dune' ? FD : P(-TH + 2 * Math.asin(EXPS[e].L / (2 * R))));
const rotZ = (p: V3, a: number): V3 => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a), p[2]];
/** Beamline metres -> world km. */
const WB = (p: V3): V3 => v3.add(F, v3.mul(rotZ(p, TH), 0.001));
/** Far-site metres -> world km. */
const WF = (p: V3): V3 => v3.add(S, v3.mul(rotZ(p, -TH), 0.001));

/** Real latitude lines / meridians: orient an Earth-centred frame by the two sites. */
function graticule(): number[] {
  const ecef = (la: number, lo: number): V3 => {
    const a = (la * Math.PI) / 180;
    const o = (lo * Math.PI) / 180;
    return [Math.cos(a) * Math.cos(o), Math.cos(a) * Math.sin(o), Math.sin(a)];
  };
  const f = ecef(41.832, -88.257);
  const s = ecef(44.352, -103.751);
  const up = v3.norm(v3.add(f, s));
  const d = v3.sub(s, f);
  const xd = v3.norm(v3.sub(d, v3.mul(up, v3.dot(d, up))));
  const zd = v3.cross(xd, up);
  const W = (p: V3): V3 => v3.add(CEN, v3.mul([v3.dot(p, xd), v3.dot(p, up), v3.dot(p, zd)], R * 1.0005));
  const out: number[] = [];
  for (let la = -60; la <= 60; la += 30) for (let lo = 0; lo < 360; lo += 5) out.push(...W(ecef(la, lo)), ...W(ecef(la, lo + 5)));
  for (let lo = 0; lo < 360; lo += 30) for (let la = -90; la < 90; la += 5) out.push(...W(ecef(la, lo)), ...W(ecef(la + 5, lo)));
  return out;
}

const FOV = 30;

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    await mathFontsReady();
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const reduced = ctx.reducedMotion;
    const budget = Math.max(0.5, Math.min(1, ctx.quality));

    let state: St = 'beamline';
    let ts = 1e3; // time in the state (1e3 = final frame)
    let tw = 0; // camera travel before the state's animation starts
    let anti = false;
    let ord: Ordering = 'no';
    let dcp = -Math.PI / 2;
    let E = EXPS.dune.E;
    let exp: Exp = 'dune';
    let view: 'earth' | 'path' | 'far' = 'path';
    let introAt = -1;
    let seed = 7;
    let tracks: Track[] = makePulse(seed, Math.round(64 * budget));
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: { az: -0.5, polar: 1.2, radius: 0.05, target: WB(B(10)) }, fov: FOV, autoRotate: 0, tick: (dt) => tickFn(dt) });
    const { scene, c, hud } = st;
    const cam = createCamTween(st, reduced);
    const ov = createOverlay(ctx);
    const tex = softTexture(THREE);
    const narrow = () => st.size.w < 560;
    const flavC = FLAV.map((s) => new THREE.Color(s));

    // =========================================================== beamline (metres, on the sphere at Fermilab)
    const bl = buildBeamline(THREE, c, dark);
    const gBeam = bl.group;
    gBeam.position.set(...F);
    gBeam.rotation.z = TH;
    gBeam.scale.setScalar(0.001);
    scene.add(gBeam);
    const MAXV = 3000;
    const trGeo = new THREE.BufferGeometry();
    trGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MAXV * 3), 3));
    trGeo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(MAXV * 3), 3));
    trGeo.setDrawRange(0, 0);
    const trLines = new THREE.LineSegments(trGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.95 }));
    trLines.frustumCulled = false;
    gBeam.add(trLines);
    const heads = instSpheres(THREE, 260, 1, c.fg, 1, 8);
    gBeam.add(heads);
    const flash = flashSprite(THREE, tex, c.accent2, dark, 4);
    gBeam.add(flash);
    const fBeam = createFader(gBeam);
    fBeam.add(gBeam);
    fBeam.base(flash.material, 0);

    // =========================================================== far site (metres, at Sanford Lab)
    const gFar = buildFarSite(THREE, c, dark);
    {
      const y = -LEVEL;
      gFar.add(segs(THREE, [0, y, 0, -1500 * Math.cos(TH), y - 1500 * Math.sin(TH), 0], c.accent, 0.8));
    }
    gFar.position.set(...S);
    gFar.rotation.z = -TH;
    gFar.scale.setScalar(0.001);
    scene.add(gFar);
    const fFar = createFader(gFar);
    fFar.add(gFar);

    // =========================================================== the Earth near the path (km)
    const gEarth = new THREE.Group();
    scene.add(gEarth);
    const PH0 = -TH - 0.02;
    const PH1 = TH + 0.02;
    {
      // the surface as a curved grid, 300 km wide across the path
      const p: number[] = [];
      const n = 80;
      for (const z of [-150, -75, 0, 75, 150]) for (let i = 0; i < n; i++) p.push(...P(PH0 + ((PH1 - PH0) * i) / n, 0, z / R), ...P(PH0 + ((PH1 - PH0) * (i + 1)) / n, 0, z / R));
      for (let a = PH0; a <= PH1 + 1e-9; a += 100 / R) for (let k = 0; k < 6; k++) p.push(...P(a, 0, (-150 + k * 50) / R), ...P(a, 0, (-150 + (k + 1) * 50) / R));
      gEarth.add(segs(THREE, p, c.fg, dark ? 0.18 : 0.14));
      // the cut through the Earth along the path (z = 0), down to 60 km
      const pos: number[] = [];
      for (let i = 0; i < n; i++) {
        const a0 = PH0 + ((PH1 - PH0) * i) / n;
        const a1 = PH0 + ((PH1 - PH0) * (i + 1)) / n;
        pos.push(...P(a0), ...P(a0, 60), ...P(a1), ...P(a1), ...P(a0, 60), ...P(a1, 60));
      }
      const sg = new THREE.BufferGeometry();
      sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      gEarth.add(new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: dark ? 0.07 : 0.05, depthWrite: false, side: THREE.DoubleSide })));
      const e: number[] = [];
      for (let i = 0; i < n; i++) {
        const a0 = PH0 + ((PH1 - PH0) * i) / n;
        const a1 = PH0 + ((PH1 - PH0) * (i + 1)) / n;
        e.push(...P(a0), ...P(a1), ...P(a0, 60), ...P(a1, 60));
        if (i % 2 === 0) e.push(...P(a0, CRUST), ...P(a1, CRUST)); // base of the crust, dashed
      }
      e.push(...P(PH0), ...P(PH0, 60), ...P(PH1), ...P(PH1, 60));
      gEarth.add(segs(THREE, e, c.fg, 0.4));
      // depth ruler at the middle of the path
      const yC = F[1] + (FD[1] - F[1]) * ((0 - F[0]) / (FD[0] - F[0]));
      gEarth.add(segs(THREE, [0, 0, 0, 0, yC, 0, -12, yC, 0, 12, yC, 0, -12, 0, 0, 12, 0, 0], c.fg, 0.75));
      // the horizon at Fermilab and the 5.8° between it and the beam
      const tg: V3 = [Math.cos(TH), Math.sin(TH), 0];
      const pitch: number[] = [...F, ...v3.add(F, v3.mul(tg, 260))];
      const arc: V3[] = [];
      for (let i = 0; i <= 12; i++) arc.push(v3.add(F, v3.mul(rotZ([1, 0, 0], TH * (1 - i / 12)), 200)));
      for (let i = 1; i < arc.length; i++) pitch.push(...arc[i - 1], ...arc[i]);
      gEarth.add(segs(THREE, pitch, c.fg, 0.55));
    }
    const chordOf = (e: Exp, color: THREE.Color, op: number) => {
      const end = endOf(e);
      const l = segs(THREE, [...F, ...end], color, op);
      gEarth.add(l);
      return l;
    };
    const chordD = chordOf('dune', c.accent, 0.95);
    // the beam's spread: a cone of 10 mrad half-angle
    const gCone = new THREE.Group();
    gEarth.add(gCone);
    const coneDir = (e: Exp) => v3.norm(v3.sub(endOf(e), F));
    const buildCone = (e: Exp) => {
      gCone.children.slice().forEach((o) => {
        gCone.remove(o);
        (o as THREE.LineSegments).geometry.dispose();
        ((o as THREE.LineSegments).material as THREE.Material).dispose();
      });
      const end = endOf(e);
      const d = coneDir(e);
      const Lc = v3.len(v3.sub(end, F));
      const n1 = v3.norm(v3.cross(d, [0, 0, 1]));
      const n2: V3 = [0, 0, 1];
      const r = CONE * Lc;
      const p: number[] = [...circlePts(end, n1, n2, r, 40)];
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.push(...F, ...v3.add(end, v3.add(v3.mul(n1, a * r), v3.mul(n2, b * r))));
      const l = segs(THREE, p, c.accent, 0.3);
      gCone.add(l);
      fEarth.add(l);
      fEarth.set(fEarth.alpha);
    };
    const chordT = chordOf('t2k', c.fg, 0.8);
    const chordN = chordOf('nova', c.fg, 0.8);
    const fEarth = createFader(gEarth);
    fEarth.add(gEarth);
    buildCone('dune');

    // =========================================================== the whole Earth (km)
    const gGlobe = new THREE.Group();
    scene.add(gGlobe);
    {
      gGlobe.add(segs(THREE, graticule(), c.fg, dark ? 0.16 : 0.13));
      const p: number[] = [...circlePts(CEN, [1, 0, 0], [0, 1, 0], R, 160)];
      gGlobe.add(segs(THREE, p, c.fg, 0.6));
      const core: number[] = [...circlePts(CEN, [1, 0, 0], [0, 1, 0], 3480, 96)];
      const ic = circlePts(CEN, [1, 0, 0], [0, 1, 0], 1221, 64);
      for (let i = 0; i < ic.length; i += 12) core.push(...ic.slice(i, i + 6));
      gGlobe.add(segs(THREE, core, c.fg, 0.35));
      const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 120), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: dark ? 0.05 : 0.04, depthWrite: false, side: THREE.DoubleSide }));
      disc.position.set(...CEN);
      gGlobe.add(disc);
    }
    const fGlobe = createFader(gGlobe);
    fGlobe.add(gGlobe);

    // =========================================================== neutrinos along the path
    const ND = Math.round(260 * budget);
    const dots = instSpheres(THREE, ND, 1, c.accent, 1, 8);
    scene.add(dots);
    const fDots = createFader(dots);
    fDots.add(dots);
    const rndD = mulberry32(99);
    const dot = Array.from({ length: ND }, () => {
      const a = rndD() * Math.PI * 2;
      const r = Math.sqrt(rndD());
      return { ph: rndD(), u: rndD(), a: r * Math.cos(a), b: r * Math.sin(a) };
    });

    // =========================================================== probabilities for the current setting
    const NT = 240;
    let tbl = new Float32Array(3 * (NT + 1));
    let tblL: number = LD;
    const setting = () => {
      if (state === 'compare') return { ...EXPS[exp], dcp, anti, ord };
      if (state === 'cp') return { ...EXPS.dune, dcp, anti, ord };
      // the 'along' step is about plain flavour change (its note says: neutrinos, normal ordering, δ = −90°)
      if (state === 'along' || state === 'chord') return { L: LD, E, rho: RHO_DUNE, dcp: -Math.PI / 2, anti: false, ord: 'no' as Ordering };
      return { L: LD, E, rho: RHO_DUNE, dcp: -Math.PI / 2, anti: false, ord }; // matter: the dots are the neutrino beam; the inset shows both
    };
    const recompute = () => {
      const s = setting();
      const o = makeOsc({ E: s.E, anti: s.anti, ord: s.ord, dcp: s.dcp, rho: s.rho });
      tblL = s.L;
      for (let k = 0; k <= NT; k++) {
        const p = probs(o, (k / NT) * s.L);
        tbl[3 * k] = p[0];
        tbl[3 * k + 1] = p[1];
        tbl[3 * k + 2] = p[2];
      }
    };

    // =========================================================== HUD (words only; math goes on the overlay)
    const A = (k: string, pos: V3, o: Parameters<typeof hud.anchor>[2] = {}) => hud.anchor(k, pos, o);
    const aProt = A(L('protons'), WB([-14, 1.4, 0]), { dy: -14, align: 'left' });
    const aTarget = A(L('target'), WB(B(0.3, -0.4)), { dx: 6, dy: 16, align: 'right', color: th.accent2 });
    const aHorns = A(L('horns'), WB(B(HORNS[1].s0 + 2, HORNS[1].r + 0.1)), { dy: -14, align: 'center', color: th.accent });
    const aFocus = A('', WB(B(27, 0.4)), { dy: -14, align: 'center', color: th.accent });
    const aOut = A('', WB(B(12, -1.5)), { dy: 16, align: 'left' });
    const aHill = A(L('hill'), WB([-20, HILL, 0]), { dy: -12, align: 'left' });
    const aPipe = A(L('pipe'), WB(B(124, -2.2)), { dy: 14, align: 'center' });
    const aAbs = A(L('absorber'), WB(B(ABS_S[1], 3)), { dx: 6, dy: -10 });
    const aND = A(L('nd'), WB([(ND_HALL.x0 + ND_HALL.x1) / 2, ND_HALL.y1, 0]), { dy: -12, align: 'center', color: th.accent });
    const aNDd = A(L('ndDepth'), WB([ND_HALL.x0, (ND_HALL.y0 + ND_HALL.y1) / 2, 0]), { dx: -8, align: 'right' });
    const aRock = A(L('rock'), WB(B(PIPE_END + 22, -6)), { dy: 14, align: 'left' });
    const aFermi = A(L('fermilab'), F, { dx: -4, dy: -14, align: 'left' });
    const aSurf = A(L('surf'), S, { dx: 4, dy: -14, align: 'right' });
    const yMid = F[1] + (FD[1] - F[1]) * (-F[0] / (FD[0] - F[0]));
    const aDeep = A(`${f0(SAG)} km`, [0, yMid / 2, 0], { dx: -10, mono: true, align: 'right' });
    const aLen = A(`${f0(LD)} km`, [-LD * 0.2, F[1] + (yMid - F[1]) * 0.7, 0], { dy: 14, align: 'center', mono: true, color: th.accent });
    const aPitch = A(L('pitch'), v3.add(F, [200, 0, 0]), { dx: 6, dy: -14 });
    const aCrust = A(L('crust'), P(0, CRUST), { dy: 12, align: 'center' });
    const aCone = A(L('cone'), v3.add(FD, [0, -13, 0]), { dx: 6, dy: 14, align: 'right' });
    const aEarth = A(L('earth'), [0, -2 * R, 0], { dy: 14, align: 'center' });
    const aCore = A(L('core'), [0, -R - 3480, 0], { dy: -10, align: 'center' });
    const aFD = A(L('fd'), WF([90, -LEVEL + 14, 0]), { dx: 8, color: th.accent });
    const aFDd = A(`${f0(LEVEL)} m ${L('fdDepth')}`, WF([340, -LEVEL, 200]), { dx: 6, mono: true });
    const aFDs = A(L('surface'), WF([-650, 0, 450]), { dy: -10 });
    const cmpLab = (['t2k', 'nova', 'dune'] as Exp[]).map((e) => A(`${L(e)} · ${f0(EXPS[e].L)} km · ${f1(sagOf(EXPS[e].L))} km ${L('deepShort')}`, endOf(e), { dx: e === 't2k' ? -4 : 4, dy: e === 't2k' ? -14 : e === 'nova' ? -33 : 16, align: e === 't2k' ? 'left' : 'right', color: e === 'dune' ? th.accent : undefined }));

    // =========================================================== controls
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const restartPulse = () => {
      ts = reduced ? 1e3 : 0;
      tw = 0;
      st.wake();
    };
    const cMode = ui.choice(L('ctl.mode'), [{ value: 'nu', label: L('ctl.nu') }, { value: 'nubar', label: L('ctl.nubar') }], 'nu', (v) => {
      anti = v === 'nubar';
      recompute();
      refreshText();
      if (state === 'beamline' || state === 'decay') restartPulse();
      redraw();
    });
    const bNew = ui.button(L('ctl.newPulse'), () => {
      seed = (seed * 48271 + 11) % 2147483647;
      tracks = makePulse(seed, Math.round(64 * budget));
      restartPulse();
      redraw();
    });
    const cView = ui.choice(L('ctl.view'), [{ value: 'earth', label: L('ctl.earth') }, { value: 'path', label: L('ctl.path') }, { value: 'far', label: L('ctl.far') }], 'path', (v) => {
      introAt = -1;
      view = v;
      cam.to(poseFor('chord'), { dur: 2.6 });
      refreshText();
      redraw();
    });
    const sE = ui.slider(L('ctl.energy'), { min: 0.5, max: 6, step: 0.1, value: E, format: (v) => `${f1(v)} GeV` }, (v) => {
      E = v;
      recompute();
      refreshText();
      redraw();
    });
    const cOrd = ui.choice(L('ctl.ordering'), [{ value: 'no', label: L('ctl.no') }, { value: 'io', label: L('ctl.io') }], 'no', (v) => {
      ord = v;
      recompute();
      refreshText();
      redraw();
    });
    const sD = ui.slider(L('ctl.dcp'), { min: -180, max: 180, step: 15, value: -90, format: (v) => `${f0(v)}°` }, (v) => {
      dcp = (v * Math.PI) / 180;
      recompute();
      refreshText();
      redraw();
    });
    const cExp = ui.choice(L('ctl.exp'), [{ value: 't2k', label: L('t2k') }, { value: 'nova', label: L('nova') }, { value: 'dune', label: L('dune') }], 'dune', (v) => {
      exp = v;
      buildCone(v);
      recompute();
      refreshText();
      redraw();
    });

    // =========================================================== camera poses (depend on the panel)
    const fitR = (hw: number, hh: number) => {
      const t = Math.tan(((st.camera.fov / 2) * Math.PI) / 180);
      const asp = st.size.w / Math.max(1, st.size.h);
      return Math.max(hw / (t * asp), hh / t);
    };
    const shift = (p: OrbitPose, sx: number, sy: number): OrbitPose => {
      const asp = st.size.w / Math.max(1, st.size.h);
      const half = p.radius * Math.tan(((st.camera.fov / 2) * Math.PI) / 180);
      return { ...p, target: [p.target[0] + Math.cos(p.az) * sx * half * asp, p.target[1] + sy * half, p.target[2] - Math.sin(p.az) * sx * half * asp] };
    };
    const wrap = (g: CanvasRenderingContext2D, s: string, maxW: number): string[] => {
      g.font = '12px sans-serif';
      const words = splitWords(s);
      const lines: string[] = [];
      let cur = '';
      for (const wd of words) {
        const t = cur ? `${cur} ${wd}` : wd;
        if (cur && measureRich(g, t) > maxW) {
          lines.push(cur);
          cur = wd;
        } else cur = t;
      }
      if (cur) lines.push(cur);
      return lines;
    };
    const hasInset = (s: St) => s === 'along' || s === 'matter' || s === 'cp' || s === 'compare';
    const ctlRoot = () => ctx.container.querySelector<HTMLElement>('[class^="figctl-"]');
    let topLines: string[] = [];
    let note = '';
    /** Where things go on the panel: inset (right, or below on narrow / tall panels), top text, note, and the free band for the path. */
    const lay = () => {
      const w = st.size.w;
      const h = st.size.h;
      const nrw = narrow();
      const ins = hasInset(state);
      const below = nrw || w / h < 1.25;
      const rb = ctlRoot();
      const ctlH = rb && rb.style.display !== 'none' ? rb.offsetHeight : 0;
      const pw = below ? Math.min(w - 28, 560) : Math.min(360, w * 0.38);
      const ph = below ? Math.min(nrw ? 150 : 230, h * (nrw ? 0.36 : 0.32)) : Math.min(260, h * 0.5);
      const px = below ? (w - pw) / 2 : w - pw - 14;
      const py = below ? h - ph - 14 - (nrw ? 0 : ctlH + 10) : 58;
      const topY = nrw ? 34 + ctlH + 16 : 16;
      const nTop = nrw && ins ? 1 : topLines.length;
      const noteTop = ins && below && !nrw; // tall desktop panel: the note goes top-right
      const showNote = !!note && !(nrw && ins);
      const bandTop = topY + nTop * 18;
      const noteW = nrw ? w - 28 : Math.min(noteTop ? 330 : 360, w * (noteTop ? 0.4 : 0.44));
      const bandBot = ins && below ? py - 8 : nrw ? h * 0.62 : h - ctlH - 30; // phone: the step card covers the lower part
      const bandR = ins && !below ? px - 10 : w;
      const noteBottom = noteTop && showNote ? 16 + wrap(ov.g, note, noteW).length * 16 : 0;
      return { w, h, nrw, ins, below, pw, ph, px, py, topY, nTop, noteTop, showNote, noteW, bandTop, bandBot, bandR, ctlH, noteBottom };
    };
    let rPath = 2000;
    const posePath = (s: St): OrbitPose => {
      const b = lay();
      const top = Math.max(b.bandTop, b.noteBottom) + 6;
      const bw = Math.max(80, b.bandR);
      const bh = Math.max(40, b.bandBot - top);
      const t = Math.tan(((st.camera.fov / 2) * Math.PI) / 180);
      const asp = b.w / Math.max(1, b.h);
      const radius = Math.max((720 / (t * asp)) * (b.w / bw), (75 / t) * (b.h / bh));
      const p: OrbitPose = { az: 0.32, polar: 1.42, radius, target: [0, -16, 0] };
      const xc = bw / 2;
      const yc = (top + b.bandBot) / 2;
      return shift(p, (b.w / 2 - xc) / (b.w / 2), (yc - b.h / 2) / (b.h / 2));
    };
    const poseFor = (s: St): OrbitPose => {
      const nrw = narrow();
      switch (s) {
        case 'beamline':
          return shift({ az: -0.55, polar: 1.22, radius: fitR(0.03, 0.012), target: WB(B(9)) }, 0, nrw ? -0.15 : -0.05);
        case 'decay':
          return shift({ az: -0.35, polar: 1.32, radius: fitR(0.4, 0.07), target: WB([300, -24, 0]) }, 0, nrw ? -0.15 : 0);
        case 'chord':
          if (view === 'earth') return { az: 0.25, polar: 1.32, radius: fitR(R * 1.15, R * 1.15), target: CEN };
          if (view === 'far') return shift({ az: -0.55, polar: 1.3, radius: fitR(0.85, 0.95), target: WF([0, -760, 0]) }, 0, nrw ? -0.12 : 0);
          return posePath(s);
        default:
          return posePath(s);
      }
    };

    // =========================================================== per frame
    const DUR: Record<St, number> = { beamline: 4.2, decay: 4.4, chord: 12, along: 12, matter: 12, cp: 12, compare: 12 };
    const tt = () => (ts >= 1e3 ? 1e3 : Math.max(0, ts - tw));
    const pLen = -tracks[0].t0;
    /** Clock of the pulse in light-metres. */
    const pulseT = (): number => {
      const t = tt();
      if (state === 'beamline') return t >= 1e3 ? 32 : t < 1.2 ? -pLen * (1 - t / 1.2) : Math.min(32, (t - 1.2) * 12);
      if (state === 'decay') return t >= 1e3 ? 700 : Math.min(700, 32 + t * 170);
      return 700;
    };
    const kindCol = (k: Track['kind']) => (k === 'p' ? c.mix(0.75) : k === 'piR' ? c.accent : k === 'piW' ? c.mix(0.45) : k === 'mu' ? c.mix(0.85) : flavC[1]);
    let lastT = NaN;
    const drawTracks = () => {
      const T = pulseT();
      const r = st.orbit.pose.radius * 1000; // m
      const pa = trGeo.getAttribute('position') as THREE.BufferAttribute;
      const ca = trGeo.getAttribute('color') as THREE.BufferAttribute;
      const pv = pa.array as Float32Array;
      const cv = ca.array as Float32Array;
      let n = 0;
      let h = 0;
      const hs = r * 0.0035;
      for (const tr of tracks) {
        if (state === 'beamline' && (tr.kind === 'mu' || tr.kind === 'nu')) continue;
        const l = T - tr.t0;
        if (l <= 0) continue;
        const col = kindCol(tr.kind);
        const total = tr.cum[tr.cum.length - 1];
        for (let i = 1; i < tr.pts.length && n < MAXV - 2; i++) {
          if (tr.cum[i - 1] >= l) break;
          const a = tr.pts[i - 1];
          const b = tr.cum[i] <= l ? tr.pts[i] : trackAt(tr, l);
          pv.set(a, n * 3);
          pv.set(b, n * 3 + 3);
          cv.set([col.r, col.g, col.b, col.r, col.g, col.b], n * 3);
          n += 2;
        }
        if (l < total && h < 260 && !reduced) {
          setInst(THREE, heads, h, trackAt(tr, l), tr.kind === 'nu' ? hs * 0.7 : hs);
          heads.setColorAt(h, col);
          h++;
        }
      }
      pa.needsUpdate = true;
      ca.needsUpdate = true;
      trGeo.setDrawRange(0, n);
      heads.count = h;
      heads.instanceMatrix.needsUpdate = true;
      if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
      const fl = state === 'beamline' && ts < 1e3 ? Math.max(0, 1 - Math.abs(T) / 8) : 0;
      fBeam.base(flash.material, fl * (dark ? 0.95 : 0.75));
      flash.scale.setScalar(Math.max(3, r * 0.03));
      lastT = T;
    };
    let frozenT = 0;
    const dotsT = () => (reduced ? 0 : ts >= 1e3 ? frozenT : tt());
    const drawDots = () => {
      const e: Exp = state === 'compare' ? exp : 'dune';
      const end = endOf(e);
      const d = v3.sub(end, F);
      const Lc = v3.len(d);
      const n1 = v3.norm(v3.cross(v3.norm(d), [0, 0, 1]));
      const t = dotsT();
      const s = st.orbit.pose.radius * 0.0028;
      const flav = state !== 'chord';
      for (let i = 0; i < ND; i++) {
        const q = dot[i];
        const f = (q.ph + t * 0.25) % 1;
        const w = CONE * Lc * f;
        const p = v3.add(v3.add(F, v3.mul(d, f)), [n1[0] * q.a * w, n1[1] * q.a * w, q.b * w]);
        setInst(THREE, dots, i, p, s);
        let col = c.accent;
        if (flav) {
          const k = Math.min(NT, Math.round(((f * Lc) / tblL) * NT));
          const pe = tbl[3 * k];
          const pm = tbl[3 * k + 1];
          col = q.u < pe ? flavC[0] : q.u < pe + pm ? flavC[1] : flavC[2];
        }
        dots.setColorAt(i, col);
      }
      dots.instanceMatrix.needsUpdate = true;
      if (dots.instanceColor) dots.instanceColor.needsUpdate = true;
    };

    const update = () => {
      const r = st.orbit.pose.radius;
      const tg = st.orbit.pose.target;
      const nearF = v3.len(v3.sub(tg, F)) < 40;
      const nearS = v3.len(v3.sub(tg, S)) < 40;
      const bA = nearF ? 1 - sstep((r - 1.5) / 3) : 0;
      const farA = nearS ? 1 - sstep((r - 6) / 8) : 0;
      const eA = sstep((r - 4) / 40);
      const gA = sstep((r - 3000) / 6000);
      fBeam.set(bA);
      fFar.set(farA);
      fEarth.set(eA);
      fGlobe.set(gA);
      const pathSt = state !== 'beamline' && state !== 'decay';
      fDots.set(pathSt ? sstep((r - 60) / 200) * (1 - gA * 0.7) : 0);
      chordT.visible = state === 'compare';
      chordN.visible = state === 'compare';
      fEarth.base(chordD.material as THREE.Material, state === 'compare' && exp !== 'dune' ? 0.5 : 0.95);
      fEarth.base(chordT.material as THREE.Material, exp === 't2k' ? 0.95 : 0.45);
      fEarth.base(chordN.material as THREE.Material, exp === 'nova' ? 0.95 : 0.45);
      drawTracks();
      if (pathSt) drawDots();

      // labels
      const nrw = narrow();
      const bl1 = state === 'beamline' ? bA * sstep((0.25 - r) / 0.1) : 0;
      const bl2 = state === 'decay' ? bA * sstep((2 - r) / 0.8) * sstep((r - 0.12) / 0.1) : 0;
      const fin = ts >= 1e3 || tt() > 2;
      aProt.alpha = bl1 * (nrw ? 0 : 1);
      aTarget.alpha = bl1;
      aHorns.alpha = bl1;
      aFocus.el.textContent = anti ? L('focusMinus') : L('focusPlus');
      aOut.el.textContent = anti ? L('outPlus') : L('outMinus');
      aFocus.alpha = bl1 * (fin ? 1 : 0);
      aOut.alpha = bl1 * (fin ? 1 : 0);
      aHill.alpha = bl2 * (nrw ? 0 : 1);
      aPipe.alpha = bl2;
      aAbs.alpha = bl2 * (nrw ? 0 : 1);
      aND.alpha = bl2;
      aNDd.alpha = bl2 * (nrw ? 0 : 1);
      aRock.alpha = bl2 * (fin ? 1 : 0) * (nrw ? 0 : 1);
      const pathA = pathSt ? eA * (1 - sstep((r - 1.4 * rPath) / (0.6 * rPath))) * sstep((r - 150) / 150) : 0;
      const cmp = state === 'compare';
      aFermi.alpha = pathA;
      aFermi.dy = cmp ? 16 : -14;
      aSurf.alpha = cmp ? 0 : aFermi.alpha;
      aDeep.alpha = cmp ? 0 : pathA;
      aLen.alpha = cmp ? 0 : pathA;
      aPitch.alpha = state === 'chord' ? pathA * (nrw ? 0 : 1) : 0;
      aCrust.alpha = state === 'chord' ? pathA * (nrw ? 0 : 1) : 0;
      aCone.alpha = state === 'chord' ? pathA * (nrw ? 0 : 1) : 0;
      const glA = pathSt ? sstep((r - 15000) / 8000) : 0;
      aEarth.alpha = glA;
      aCore.alpha = glA;
      aFD.alpha = state === 'chord' ? farA : 0;
      aFDd.alpha = state === 'chord' ? farA : 0;
      aFDs.alpha = state === 'chord' ? farA * (nrw ? 0 : 1) : 0;
      cmpLab.forEach((a) => (a.alpha = cmp ? pathA : 0));
    };

    // =========================================================== overlay: top text, note, insets, math labels
    const halo = (g: CanvasRenderingContext2D) => {
      g.shadowColor = th.bg;
      g.shadowBlur = 5;
    };
    const project = (p: V3): [number, number] | null => {
      const v = new THREE.Vector3(...p).project(st.camera);
      if (v.z > 1) return null;
      return [((v.x + 1) / 2) * st.size.w, ((1 - v.y) / 2) * st.size.h];
    };
    // ellipse cache: P(ν) and P(ν̄) at the far end for δ around the circle, both orderings
    let ellKey = '';
    let ell: Record<Ordering, [number, number][]> = { no: [], io: [] };
    const ellipses = (e: Exp) => {
      const key = `${e}`;
      if (key === ellKey) return ell;
      ellKey = key;
      const s = EXPS[e];
      const pt = (o: Ordering, d: number): [number, number] => [probs(makeOsc({ E: s.E, anti: false, ord: o, dcp: d, rho: s.rho }), s.L)[0], probs(makeOsc({ E: s.E, anti: true, ord: o, dcp: d, rho: s.rho }), s.L)[0]];
      ell = { no: [], io: [] };
      for (const o of ['no', 'io'] as Ordering[]) for (let i = 0; i <= 72; i++) ell[o].push(pt(o, (i / 72) * 2 * Math.PI));
      return ell;
    };
    const pAt = (e: Exp, o: Ordering, d: number, a: boolean) => {
      const s = EXPS[e];
      return probs(makeOsc({ E: s.E, anti: a, ord: o, dcp: d, rho: s.rho }), s.L)[0];
    };
    const curve = (o: { E: number; rho: number; a: boolean; ord: Ordering }, L1: number, idx: number, n = 160): [number, number][] => {
      const os = makeOsc({ E: o.E, anti: o.a, ord: o.ord, dcp: -Math.PI / 2, rho: o.rho });
      const out: [number, number][] = [];
      for (let i = 0; i <= n; i++) out.push([(i / n) * L1, probs(os, (i / n) * L1)[idx]]);
      return out;
    };

    const drawOverlay = () => {
      const b = lay();
      const { w, h, nrw, ins, pw, ph, px, py } = b;
      const g = ov.begin(w, h);
      g.save();
      halo(g);
      topLines.slice(0, b.nTop).forEach((s, i) => otext(g, s, 14, b.topY + i * 18, { color: th.fg, alpha: i === 0 ? 0.95 : 0.8 }));
      // note: bottom-right (wide), bottom-left (phone, no inset), top-right (tall desktop panel with the inset below)
      if (b.showNote) {
        const lines = wrap(g, note, b.noteW);
        if (b.noteTop) {
          lines.forEach((s, i) => otext(g, s, w - 14, 16 + i * 16, { color: th.fg, align: 'right', alpha: 0.8 }));
        } else {
          const ny = h - 14 - (lines.length - 1) * 16;
          lines.forEach((s, i) => otext(g, s, nrw ? 14 : w - 14, ny + i * 16, { color: th.fg, align: nrw ? 'left' : 'right', alpha: 0.8 }));
        }
      }
      // math labels in 3D: the neutrinos leaving the decay pipe
      if (state === 'decay' && fBeam.alpha > 0.5 && (ts >= 1e3 || tt() > 2.4)) {
        const q = project(WB(B(470, 4)));
        if (q) otext(g, anti ? '$\\bar\\nu_\\mu$' : '$\\nu_\\mu$', q[0], q[1] - 12, { color: FLAV[1], align: 'center', size: 13 });
      }
      g.restore();
      if (!ins) return;
      panel(g, th, px, py, pw, ph);
      const Rr = { x: px + 50, y: py + 30, w: pw - 66, h: ph - 72 };
      if (state === 'along') {
        const p = plot(g, ctx, Rr, { min: 0, max: 1300, label: L('plotL'), ticks: [0, 500, 1000].map((v) => ({ v, label: f0(v) })) }, { min: 0, max: 1, label: L('plotP'), ticks: [0, 0.5, 1].map((v) => ({ v, label: f1(v) })) });
        p.axes();
        const pts = (idx: number): [number, number][] => Array.from({ length: NT + 1 }, (_, k) => [(k / NT) * tblL, tbl[3 * k + idx]]);
        const keys = ['pme', 'pmm', 'pmt'];
        const ends = [0, 1, 2].map((i) => tbl[3 * NT + i]);
        [1, 2, 0].forEach((i) => p.path(pts(i), { color: FLAV[i], width: 1.8 }));
        p.vline(LD, { color: th.fg, dash: [3, 3], alpha: 0.5 });
        // labels at the right end, spread so they don't collide
        const ys = [0, 1, 2].map((i) => p.Y(ends[i]));
        const order = [0, 1, 2].sort((a, b) => ys[a] - ys[b]);
        let last = -1e9;
        for (const i of order) {
          const y = Math.max(ys[i], last + 14);
          last = y;
          otext(g, L(keys[i]), Rr.x + Rr.w - 4, y - 8, { color: FLAV[i], align: 'right' });
        }
        otext(g, `$E$ = ${f1(E)} GeV · ${L('atFd')} ${f0(LD)} km`, px + 10, py + 14, { color: th.fg, alpha: 0.85 });
      } else if (state === 'matter') {
        const cN = curve({ E, rho: RHO_DUNE, a: false, ord }, 1300, 0);
        const cA = curve({ E, rho: RHO_DUNE, a: true, ord }, 1300, 0);
        const vN = curve({ E, rho: 0, a: false, ord }, 1300, 0);
        const vA = curve({ E, rho: 0, a: true, ord }, 1300, 0);
        const ymax = Math.max(0.1, Math.ceil((Math.max(...cN.map((q) => q[1]), ...cA.map((q) => q[1]), ...vN.map((q) => q[1])) * 1.1) / 0.05) * 0.05);
        const p = plot(g, ctx, Rr, { min: 0, max: 1300, label: L('plotL'), ticks: [0, 500, 1000].map((v) => ({ v, label: f0(v) })) }, { min: 0, max: ymax, label: L('pmeAxis'), ticks: [0, ymax / 2, ymax].map((v) => ({ v, label: ctx.formatNumber(v, { maximumFractionDigits: 3 }) })) });
        p.axes();
        p.path(vN, { color: th.accent, width: 1, dash: [4, 3], alpha: 0.7 });
        p.path(vA, { color: th.accent2, width: 1, dash: [4, 3], alpha: 0.7 });
        p.path(cN, { color: th.accent, width: 1.8 });
        p.path(cA, { color: th.accent2, width: 1.8 });
        const yN = p.Y(cN[cN.length - 1][1]);
        const yA = p.Y(cA[cA.length - 1][1]);
        const gap = Math.abs(yN - yA) < 14 ? (yN < yA ? -7 : 7) : 0;
        otext(g, L('nuCurve'), Rr.x + Rr.w - 4, yN - 9 + gap, { color: th.accent, align: 'right' });
        otext(g, L('nubarCurve'), Rr.x + Rr.w - 4, yA + 9 - gap, { color: th.accent2, align: 'right' });
        otext(g, `$E$ = ${f1(E)} GeV · ${ord === 'no' ? L('ordNo') : L('ordIo')}`, px + 10, py + 14, { color: th.fg, alpha: 0.85 });
      } else {
        const e: Exp = state === 'cp' ? 'dune' : exp;
        const el = ellipses(e);
        const M = 0.09;
        const tk = [0, 0.03, 0.06, 0.09].map((v) => ({ v, label: ctx.formatNumber(v, { maximumFractionDigits: 2 }) }));
        const sq = Math.min(Rr.w, Rr.h);
        const R2 = { x: Rr.x, y: Rr.y, w: sq, h: sq };
        const p = plot(g, ctx, R2, { min: 0, max: M, label: L('pmeAxis'), ticks: tk }, { min: 0, max: M, label: L('pmebAxis'), ticks: tk });
        p.axes();
        p.path([[0, 0], [M, M]], { color: th.fg, dash: [3, 3], alpha: 0.4 });
        for (const o of ['no', 'io'] as Ordering[]) {
          const col = o === 'no' ? th.accent : th.accent2;
          p.path(el[o], { color: col, width: o === ord ? 1.8 : 1.2, alpha: o === ord ? 1 : 0.75 });
          const q = el[o][27]; // a point on the outer side of each ellipse for its name
          otext(g, o === 'no' ? L('ordNo') : L('ordIo'), p.X(q[0]) + (o === 'no' ? 8 : -8), p.Y(q[1]) + (o === 'no' ? 8 : -8), { color: col, align: o === 'no' ? 'left' : 'right' });
          const pd: [number, number] = [pAt(e, o, dcp, false), pAt(e, o, dcp, true)];
          p.dot(pd[0], pd[1], o === ord ? 4 : 3, col);
        }
        const dd = Math.round((dcp * 180) / Math.PI);
        otext(g, `${L(e)} · $\\delta_{CP}$ = ${f0(dd)}°`, px + 10, py + 14, { color: th.fg, alpha: 0.85 });
        if (state === 'compare') {
          const lines = wrap(g, L(e === 'dune' ? 'apart' : 'overlap'), Math.max(80, pw - sq - 70));
          if (!nrw || pw - sq > 120) lines.forEach((s, i) => otext(g, s, R2.x + sq + 14, R2.y + 10 + i * 15, { color: th.fg, alpha: 0.8 }));
        }
      }
    };

    // =========================================================== text per state
    const refreshText = () => {
      const pct = (v: number) => `${f1(v * 100)} %`;
      switch (state) {
        case 'beamline':
          topLines = [L('topBeam'), L('topBeam2')];
          note = L('noteBeam');
          break;
        case 'decay':
          topLines = [anti ? L('topDecayBar') : L('topDecay'), L('topDecay2')];
          note = L('noteDecay');
          break;
        case 'chord':
          topLines = [`${L('topChord')}: ${f0(LD)} km`, `${f0(SAG)} km ${L('topChord2')}`];
          note = view === 'far' ? L('noteFar') : L('noteChord');
          break;
        case 'along':
          topLines = [`${L('topAlong')}, $E$ = ${f1(E)} GeV`, `${L('firstMax')} $L$ = ${f0(firstMaxL(E))} km`];
          note = L('noteAlong');
          break;
        case 'matter':
          topLines = [L('topMatter'), ord === 'no' ? L('matterNo') : L('matterIo')];
          note = L('noteMatter');
          break;
        case 'cp': {
          const pn = pAt('dune', ord, dcp, false);
          const pa = pAt('dune', ord, dcp, true);
          topLines = [L('topCp'), `${L('nuCurve')} ${pct(pn)} · ${L('nubarCurve')} ${pct(pa)}`];
          note = L('noteCp');
          break;
        }
        case 'compare':
          topLines = [L('topCompare'), `${L(exp)}: ${f0(EXPS[exp].L)} km, ${f1(EXPS[exp].E)} GeV ${L('compareTop2')}`];
          note = L('noteCompare');
          break;
      }
    };

    let dirty = true;
    const redraw = () => {
      dirty = true;
      st.wake();
    };
    let lastPose = '';
    tickFn = (dt) => {
      ts = ts >= 1e3 ? ts : ts + dt;
      if (introAt >= 0 && ts >= introAt && state === 'chord') {
        introAt = -1;
        view = 'path';
        cView.set('path');
        cam.to(poseFor('chord'), { dur: 2.8 });
        refreshText();
        dirty = true;
      }
      const moving = cam.tick(dt);
      const pp = st.orbit.pose;
      const key = `${pp.radius.toPrecision(5)},${pp.az.toFixed(4)},${pp.polar.toFixed(4)},${pp.target.map((v) => v.toPrecision(6)).join()}`;
      const camMoved = key !== lastPose;
      lastPose = key;
      const animating = ts < 1e3 && ts < tw + DUR[state];
      if (animating || camMoved || dirty) {
        update();
        drawOverlay();
        dirty = false;
      }
      if (ts < 1e3 && ts >= tw + DUR[state]) {
        frozenT = tt(); // hold the final frame: the dots stop where they are
        ts = 1e3;
      }
      return moving || introAt >= 0 || animating || camMoved;
    };

    const apply = (s: St, immediate: boolean) => {
      const prev = state;
      state = s;
      const imm = immediate || reduced;
      introAt = -1;
      if (s !== 'compare' && exp !== 'dune') {
        exp = 'dune';
        cExp.set('dune');
        buildCone('dune');
      }
      if (s === 'chord') {
        view = 'path';
        cView.set('path');
      }
      ui.only(s === 'beamline' || s === 'decay' ? [cMode, bNew] : s === 'chord' ? [cView] : s === 'along' ? [sE] : s === 'matter' ? [cOrd, sE] : s === 'cp' ? [sD, cMode] : [cExp]);
      recompute();
      refreshText();
      const pose = poseFor(s);
      rPath = posePath(s).radius;
      const r0 = st.orbit.pose.radius;
      tw = imm ? 0 : clamp(0.6 + 0.3 * Math.abs(Math.log(pose.radius / r0)), 0.7, 3.2);
      ts = imm ? 1e3 : 0;
      frozenT = 0;
      if (s === 'chord' && !imm && prev !== 'chord') {
        // out to the whole Earth first (the path to scale), then down to the path
        view = 'earth';
        cView.set('earth');
        cam.to(poseFor('chord'), { dur: tw });
        introAt = tw + 1.6;
        view = 'earth';
      } else cam.to(pose, { immediate: imm, dur: tw });
      if (s === 'chord' && introAt >= 0) tw = introAt + 2.8;
      lastT = NaN;
      dirty = true;
      update();
      drawOverlay();
      st.render();
      st.wake();
    };
    recompute();
    apply('beamline', true);
    void lastT;

    return {
      setState(s, o) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, o.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        rPath = posePath(state).radius;
        if (!cam.busy && introAt < 0) cam.to(poseFor(state), { immediate: true });
        dirty = true;
        update();
        drawOverlay();
        st.render();
      },
      setActive(a) {
        st.setActive(a);
        cam.setActive(a);
      },
      dispose() {
        cam.dispose();
        ui.dispose();
        ov.dispose();
        tex.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
