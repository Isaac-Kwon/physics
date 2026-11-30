/**
 * nu.ibd — JUNO, inverse beta decay (nu_e-bar + p -> e+ + n) as a rotatable 3D figure (wave 8, standard of wave 7).
 * Units: metres, y up, origin at the centre of the acrylic sphere. Numbers: NU in src/data/neutrinos.ts (JUNO_*), sources there.
 *   site      : the two reactor plants at 52.5 km (JUNO_REACTOR_KM; directions and plant size schematic) with antineutrinos
 *               streaming to the detector; the rock column above it (JUNO_OVERBURDEN_M = 700 m); the detector (water pool
 *               43.5 x 44 m, truss ~40 m, acrylic sphere R 17.7 m with 20 kt of liquid scintillator, 17,612 20-inch PMTs on R 19.4 m).
 *               Not drawn: 25,600 3-inch PMTs, 2,400 pool PMTs, the acrylic nodes (see _n8j-detector.ts).
 *   vertex    : zoom to the interaction point (camera move, scale ruler): positron range 0.55 cm/MeV, annihilation gammas ~25 cm,
 *               neutron random walk (to scale), capture after t ~ Exp(200 us) (time compressed), 2.2 MeV gamma.
 *   light     : the flash spreads at c/n_LS (n_LS = 1.48); every 20-inch PMT that gets a photoelectron lights in order of arrival
 *               (viridis); photoelectrons = 1,665 p.e./MeV x visible energy, shared by solid angle (cos/d^2) and Poisson-sampled.
 *               The tubes on the camera's side of the sphere are hidden so that the inside can be seen.
 *   energy    : events pile up in a histogram (0.1 MeV bins, 3 %/sqrt(E) resolution) over the expected spectra with and without
 *               oscillation (full three-flavour survival probability at L = 52.5 km).
 *   coinc.    : flashes at random places and times (rates exaggerated ~10^4 x) plus one pair; cuts on time and distance are
 *               sliders; kept signal and accidental pairs per day from 60/day and 0.9/day at 1 ms, 1.5 m (Yellow Book), scaled with
 *               the window and the volume.
 * Controls: antineutrino energy, zoom (vertex / whole), new event, signal vs accidental pair, time and distance windows.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, clamp } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { mathFontsReady } from '../shared/math-label';
import { NU } from '../../data/neutrinos';
import { interpolateViridis } from './_n2-common';
import { viewRegion } from './_n7b-common';
import { createCamTween, createOverlay, otext, panel, oline, segs, circlePts, instSpheres, setInst, softTexture, flashSprite, win, sstep, v3 } from './_n7a-common';
import { buildDetector, ROCK_M, POOL_D, POOL_H } from './_n8j-detector';
import { E_OFF, E_GAMMA, R_SPH, R_PMT, PE_MEV, L_KM, T_CAP_US, N_PMT, specNoOsc, smearedBins, cumulative, drawBin, BIN_W, NB, binCentre, makeEvent, posRange, hitPattern, effTime, effDistance, type Hits } from './_n8j-physics';

const STATES = ['reactor', 'inverse-beta', 'prompt', 'delayed', 'energy', 'coincidence'] as const;
type St = (typeof STATES)[number];

const VP: V3 = [-7.5, -4, 6.5]; // the interaction vertex (about 10 m from the centre)
const NU_DIR: V3 = [Math.cos(0.42), 0, -Math.sin(0.42)]; // from the reactors (schematic)
const AZ = 2.28; // camera side: opposite the vertex, so that its light is on the far wall
const POSE = {
  site: { az: 0.0, polar: 1.12, radius: 82000, target: [-26000, 0, 0] } as OrbitPose,
  rock: { az: 0.9, polar: 1.32, radius: 1950, target: [0, 330, 0] } as OrbitPose,
  detector: { az: AZ, polar: 1.18, radius: 100, target: [0, 0, 0] } as OrbitPose,
  whole: { az: AZ, polar: 1.18, radius: 80, target: [0, 0, 0] } as OrbitPose,
  vertex: { az: 0.5, polar: 1.2, radius: 1.5, target: VP } as OrbitPose,
};
const WALK_T = 5; // s the neutron walk (= the capture wait) takes on screen
const DUR: Record<St, number> = { reactor: 0, 'inverse-beta': 4, prompt: 7.5, delayed: 11, energy: 7, coincidence: 9 };
const SPH_N = 15; // random vertices are drawn inside this radius (m)

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    await mathFontsReady();
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const reduced = ctx.reducedMotion;
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const f2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    let state: St = 'reactor';
    let ts = 1e3;
    let tw = 0;
    let seed = 7;
    let enu = 4.5;
    let mode: 'signal' | 'accidental' = 'signal';
    let winUs = 1000;
    let cutM = 1.5;
    let nEv = 2000;
    let siteView: 'site' | 'rock' | 'detector' = 'detector';
    let autoAt: { at: number; fn: () => void }[] = [];
    let tickFn: (dt: number) => boolean = () => false;

    const st = await createStage3D(ctx, THREE, { pose: POSE.detector, autoRotate: 0.015, tick: (dt) => tickFn(dt) });
    const { scene, c, hud } = st;
    const cam = createCamTween(st, reduced);
    const ov = createOverlay(ctx);
    const tex = softTexture(THREE);
    const narrow = () => st.size.w < 560;

    // ===================================================================== detector, rock, site
    const det = buildDetector(THREE, ctx.quality, c, dark);
    scene.add(det.group, det.rock, det.site);
    const unlit = c.mix(dark ? 0.26 : 0.2);
    det.pmt.reset(unlit);
    const LUT = Array.from({ length: 64 }, (_, i) => new THREE.Color(interpolateViridis(dark ? 0.12 + 0.88 * (i / 63) : 0.9 * (i / 63))));

    // JUNO marker for the far views: a ring that keeps its apparent size
    const ringTex = (() => {
      const cv = document.createElement('canvas');
      cv.width = cv.height = 64;
      const g = cv.getContext('2d')!;
      g.strokeStyle = '#fff';
      g.lineWidth = 6;
      g.beginPath();
      g.arc(32, 32, 24, 0, Math.PI * 2);
      g.stroke();
      const t = new THREE.CanvasTexture(cv);
      t.needsUpdate = true;
      return t;
    })();
    const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTex, color: c.accent, transparent: true, depthTest: false }));
    scene.add(marker);

    // ===================================================================== the vertex (local frame, metres)
    const gV = new THREE.Group();
    gV.position.set(...VP);
    scene.add(gV);
    const dyn = (maxPts: number, color: THREE.Color, opacity: number, dashed = false) => {
      const geo = new THREE.BufferGeometry();
      const arr = new Float32Array(maxPts * 3);
      const at = new THREE.BufferAttribute(arr, 3);
      geo.setAttribute('position', at);
      geo.setDrawRange(0, 0);
      const mat = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.035, gapSize: 0.03, transparent: true, opacity }) : new THREE.LineBasicMaterial({ color, transparent: true, opacity });
      const obj = new THREE.Line(geo, mat);
      obj.frustumCulled = false;
      gV.add(obj);
      return {
        obj,
        set(pts: V3[]) {
          const n = Math.min(maxPts, pts.length);
          for (let i = 0; i < n; i++) arr.set(pts[i], i * 3);
          geo.setDrawRange(0, n);
          at.needsUpdate = true;
          if (dashed && n > 1) obj.computeLineDistances();
        },
        opacity(o: number) {
          mat.opacity = o;
        },
      };
    };
    const lnNu = dyn(2, c.fg, 0.8, true);
    const lnNeu = dyn(80, c.fg, 0.9);
    const lnGam = dyn(2, c.fg, 0.85);
    const lnGam2 = dyn(2, c.fg, 0.85);
    const lnCap = dyn(2, c.fg, 0.9);
    const lnDist = dyn(2, c.fg, 0.6, true);
    const beads = instSpheres(THREE, 16, 0.0022, c.accent, 1, 6);
    gV.add(beads);
    const dotP = new THREE.Mesh(new THREE.SphereGeometry(0.007, 12, 8), new THREE.MeshBasicMaterial({ color: c.fg }));
    const dotN = new THREE.Mesh(new THREE.SphereGeometry(0.005, 12, 8), new THREE.MeshBasicMaterial({ color: c.accent2 }));
    gV.add(dotP, dotN);
    const glowP = flashSprite(THREE, tex, c.accent2, dark, 0.4);
    const glowD = flashSprite(THREE, tex, c.accent2, dark, 0.4);
    gV.add(glowP, glowD);
    const ghostP = new THREE.Mesh(new THREE.SphereGeometry(0.01, 12, 8), new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.7 }));
    gV.add(ghostP);
    // the light front (expanding sphere) around the flash
    const front = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }));
    front.visible = false;
    scene.add(front);

    // flashes at random places (energy, coincidence)
    const POOL = 56;
    const pool = Array.from({ length: POOL }, () => {
      const s = flashSprite(THREE, tex, c.accent2, dark, 3);
      scene.add(s);
      return s;
    });
    const poolInfo = Array.from({ length: POOL }, () => ({ alive: false, born: 0, keep: 0, size: 3 }));
    let poolNext = 0;
    const cutSphere = new THREE.LineSegments(
      (() => {
        const g = new THREE.BufferGeometry();
        const p: number[] = [];
        for (const [u, v] of [[[1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, 1]], [[0, 1, 0], [0, 0, 1]]] as [V3, V3][]) p.push(...circlePts([0, 0, 0], u, v, 1, 40));
        g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        return g;
      })(),
      new THREE.LineBasicMaterial({ color: c.accent, transparent: true, opacity: 0.9 }),
    );
    cutSphere.visible = false;
    cutSphere.frustumCulled = false;
    scene.add(cutSphere);
    const linkLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), new THREE.LineBasicMaterial({ color: c.accent, transparent: true, opacity: 0.9 }));
    linkLine.visible = false;
    linkLine.frustumCulled = false;
    scene.add(linkLine);

    // ===================================================================== HUD
    const hTop = hud.fixed('left:14px;top:10px;line-height:1.5;white-space:normal;max-width:min(46%,340px)');
    const hNote = hud.fixed('left:14px;bottom:12px;opacity:.85;white-space:normal;max-width:calc(100% - 28px)');
    const A = (text: string, pos: V3, o: { dx?: number; dy?: number; color?: string; mono?: boolean; align?: 'left' | 'center' | 'right' } = {}) => hud.anchor(text, pos, o);
    const wp = (l: V3): V3 => [VP[0] + l[0], VP[1] + l[1], VP[2] + l[2]];
    const aNu = A('$\\bar\\nu_e$', VP, { dy: -12, color: th.fg });
    aNu.el.textContent = 'ν̄ₑ';
    const aP = A('p', VP, { mono: true, dx: 8, dy: 12 });
    const aE = A('e⁺', VP, { mono: true, color: th.accent, dx: -8, align: 'right', dy: 10 });
    const aN = A('n', VP, { mono: true, dx: 9, dy: -8 });
    const aGam = A(L('gammaPair'), VP, { dx: 8, dy: -6 });
    const aCap = A(L('gamma22'), VP, { dx: 8, dy: 10 });
    const aDist = A('', VP, { mono: true, align: 'center', dy: 12 });
    const aPrompt = A(L('tPrompt'), VP, { dx: -10, align: 'right', dy: 14 });
    const aDelay = A(L('tDelayed'), VP, { dx: 12, color: th.accent2, dy: -14 });
    const aJuno = A('JUNO', [0, 0, 0], { color: th.accent, dy: -18, align: 'center' });
    const aTai = A(L('plant1'), [0, 0, 0], { align: 'center', dy: -14 });
    const aYang = A(L('plant2'), [0, 0, 0], { align: 'center', dy: -14 });
    const aKm = A('', [0, 0, 0], { mono: true, align: 'center', dy: 14 });
    const aSurf = A(L('surface'), [ 280, ROCK_M, 280], { align: 'left', dx: 6 });
    const aRock = A('', [0, ROCK_M / 2, 280], { align: 'center', dy: 0 });
    const aSph = A(L('sphereLab'), [0, R_SPH, 0], { align: 'center', dy: -14 });
    const aPmtLab = A(`${f0(N_PMT)} ${L('pmtLab')}`, [R_PMT * 0.7, -R_PMT * 0.74, 0], { align: 'left', dx: 10 });
    const aPool = A(L('poolLab'), [0, -POOL_H / 2, POOL_D / 2], { align: 'center', dy: 14 });
    const aCoin: ReturnType<typeof A>[] = [];

    // ===================================================================== controls
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const cSite = ui.choice(L('ctl.view'), [{ value: 'site', label: L('ctl.site') }, { value: 'rock', label: L('ctl.rock') }, { value: 'detector', label: L('ctl.detector') }], 'detector', (v) => {
      autoAt = [];
      goSite(v, false);
    });
    const cZoom = ui.choice(L('ctl.zoom'), [{ value: 'vertex', label: L('ctl.vertex') }, { value: 'whole', label: L('ctl.whole') }], 'vertex', (v) => {
      autoAt = [];
      cam.to(v === 'vertex' ? POSE.vertex : POSE.whole, { dur: 2.2 });
    });
    const sE = ui.slider(L('ctl.energy'), { min: 2, max: 8, step: 0.1, value: enu, format: (v) => `${f1(v)} MeV` }, (v) => {
      enu = v;
      dirtyHits = true;
      refreshText();
      replay(true);
    });
    const bNew = ui.button(L('ctl.newEvent'), () => {
      seed++;
      newEvent();
      replay(false);
    });
    const cN = ui.choice(L('ctl.events'), [{ value: '200', label: '200' }, { value: '2000', label: '2,000' }, { value: '50000', label: '50,000' }], '2000', (v) => {
      nEv = Number(v);
      replay(false);
    });
    const cMode = ui.choice(L('ctl.pair'), [{ value: 'signal', label: L('ctl.signal') }, { value: 'accidental', label: L('ctl.accidental') }], 'signal', (v) => {
      mode = v;
      newEvent();
      replay(false);
    });
    const sWin = ui.slider(L('ctl.window'), { min: 50, max: 1500, step: 50, value: winUs, format: (v) => `${f0(v)} µs` }, (v) => (winUs = v));
    const sCut = ui.slider(L('ctl.cut'), { min: 0.1, max: 6, step: 0.1, value: cutM, format: (v) => `${f1(v)} m` }, (v) => (cutM = v));

    // ===================================================================== event state
    let ev = makeEvent(seed, NU_DIR);
    let hitsP: Hits | null = null;
    let hitsD: Hits | null = null;
    let dirtyHits = true;
    let rpos = posRange(enu);
    let ePt: V3 = [0, 0, 0]; // where the positron stops
    let ends: V3 = [0, 0, 0];
    let segLen: number[] = [];
    let totLen = 1;
    // coincidence events
    interface Flash {
      t: number;
      e: number;
      pos: V3;
      kind: 's' | 'p' | 'd';
    }
    let flashes: Flash[] = [];
    let pairInfo = { dt: 0, d: 0, eP: 0 };
    // energy histogram
    const smNo = smearedBins(false);
    const smOsc = smearedBins(true);
    const totNo = smNo.reduce((a, b) => a + b, 0);
    const totOsc = smOsc.reduce((a, b) => a + b, 0);
    const cum = cumulative(smOsc);
    let hist = new Float64Array(NB);
    let drawn = 0;
    let rEn = mulberry32(seed);
    let lastSpawn = 0;
    const rv = mulberry32(99);
    const randVtx = (r: () => number, R = SPH_N): V3 => {
      let p: V3;
      do p = [(r() * 2 - 1) * R, (r() * 2 - 1) * R, (r() * 2 - 1) * R];
      while (v3.len(p) > R);
      return p;
    };

    const geometry = () => {
      rpos = posRange(enu);
      ePt = v3.mul(ev.ePos, rpos);
      ends = ev.walk[ev.walk.length - 1];
      segLen = ev.walk.slice(1).map((p, i) => v3.len(v3.sub(p, ev.walk[i])));
      totLen = segLen.reduce((a, b) => a + b, 0);
    };
    const newEvent = () => {
      ev = makeEvent(seed, NU_DIR);
      geometry();
      dirtyHits = true;
      hist = new Float64Array(NB);
      drawn = 0;
      rEn = mulberry32(seed);
      const r = mulberry32(seed * 7 + 1);
      // coincidence flashes: singles plus one pair
      flashes = [];
      for (let i = 0; i < 9; i++) flashes.push({ t: 30 + r() * 1900, e: 0.3 + r() * 2.9, pos: randVtx(r), kind: 's' });
      const tP = 450 + r() * 350;
      const vis = enu - E_OFF;
      const pP = randVtx(r, 12);
      if (mode === 'signal') {
        const tD = Math.min(1990, tP + ev.tCap);
        flashes.push({ t: tP, e: vis, pos: pP, kind: 'p' }, { t: tD, e: E_GAMMA, pos: v3.add(pP, ends), kind: 'd' });
      } else {
        const tD = Math.min(1990, tP + 30 + r() * 1300);
        const pD = randVtx(r, 12);
        flashes.push({ t: tP, e: 0.9 + r() * 2.4, pos: pP, kind: 'p' }, { t: tD, e: 2 + r() * 0.4, pos: pD, kind: 'd' });
      }
      flashes.sort((a, b) => a.t - b.t);
      const p = flashes.find((f) => f.kind === 'p')!;
      const d = flashes.find((f) => f.kind === 'd')!;
      pairInfo = { dt: d.t - p.t, d: v3.len(v3.sub(d.pos, p.pos)), eP: p.e };
    };
    newEvent();

    const ensureHits = () => {
      if (!dirtyHits) return;
      dirtyHits = false;
      geometry();
      hitsP = hitPattern(det.pmt.pos, det.pmt.n, wp(ePt), PE_MEV * (enu - E_OFF), seed * 3 + 1);
      hitsD = hitPattern(det.pmt.pos, det.pmt.n, wp(ends), PE_MEV * E_GAMMA, seed * 3 + 2);
      owner = '';
    };

    // PMT painting: tubes light in order of the first photon's arrival
    let owner: '' | 'P' | 'D' = '';
    let order: number[] = [];
    let painted = 0;
    let curHits: Hits | null = null;
    const paint = (which: 'P' | 'D' | '', h: Hits | null, tau: number) => {
      if (which !== owner) {
        owner = which;
        det.pmt.reset(unlit);
        painted = 0;
        curHits = h;
        order = [];
        if (h) {
          for (let i = 0; i < det.pmt.n; i++) if (h.n[i]) order.push(i);
          order.sort((a, b) => h.t[a] - h.t[b]);
        }
        det.pmt.commitColors();
      }
      if (!curHits || which === '') return;
      const span = Math.max(1, curHits.tMax - curHits.tMin);
      let ch = false;
      if (painted > 0 && painted < order.length && curHits.t[order[painted - 1]] > tau) {
        // went backwards: start again
        det.pmt.reset(unlit);
        painted = 0;
        ch = true;
      }
      while (painted < order.length && curHits.t[order[painted]] <= tau) {
        const i = order[painted++];
        const col = LUT[Math.round(clamp((curHits.t[i] - curHits.tMin) / span) * 63)];
        det.pmt.setColor(i, col.r, col.g, col.b);
        ch = true;
      }
      if (ch) det.pmt.commitColors();
    };

    // ===================================================================== views, replay
    let lastCull = '';
    const camDir = (): V3 | null => {
      const p = st.camera.position;
      const d = Math.hypot(p.x, p.y, p.z);
      if (d < R_PMT + 2) return null;
      return [p.x / d, p.y / d, p.z / d];
    };
    const goSite = (v: 'site' | 'rock' | 'detector', imm: boolean, dur = 3.2) => {
      siteView = v;
      cSite.set(v);
      cam.to(POSE[v], { immediate: imm || reduced, dur });
      refreshText();
    };
    const regionTarget = { cx: 0, cy: 0, k: 1 };
    const region = { cx: 0, cy: 0, k: 1, init: false };
    const setRegion = () => {
      const w = st.size.w;
      const h = st.size.h;
      if (state === 'energy' || state === 'coincidence') {
        if (narrow()) Object.assign(regionTarget, { cx: w / 2, cy: h * 0.27, k: 0.5 });
        else Object.assign(regionTarget, { cx: w * 0.27, cy: h * 0.5, k: 0.86 });
      } else Object.assign(regionTarget, { cx: w / 2, cy: h / 2, k: 1 });
      if (!region.init) {
        Object.assign(region, regionTarget, { init: true });
      }
    };
    const replay = (keepCam: boolean) => {
      ts = reduced ? 1e3 : 0;
      tw = keepCam ? 0.2 : 0.4;
      autoAt = [];
      pool.forEach((_, i) => (poolInfo[i].alive = false));
      hist = new Float64Array(NB);
      drawn = 0;
      rEn = mulberry32(seed);
      if (state === 'coincidence') flashes.forEach((f) => ((f as Flash & { shown?: boolean }).shown = false));
      if (state === 'prompt' || state === 'delayed') {
        if (!keepCam || cZoom.value === 'vertex') {
          cam.to(POSE.vertex, { immediate: reduced, dur: 1.4 });
          cZoom.set('vertex');
        }
        scheduleOut();
      }
      refreshText();
      st.wake();
    };
    const scheduleOut = () => {
      if (reduced || ts >= 1e3) return;
      const at = tw + (state === 'prompt' ? 2.7 : WALK_T + 1.3);
      autoAt.push({
        at,
        fn: () => {
          cam.to(POSE.whole, { dur: 1.9 });
          cZoom.set('whole');
        },
      });
    };

    // ===================================================================== text
    const refreshText = () => {
      const vis = enu - E_OFF;
      const nrw = narrow();
      switch (state) {
        case 'reactor':
          hTop.innerHTML =
            siteView === 'site'
              ? `${L('siteTop')}<br>${f1(L_KM)} km`
              : siteView === 'rock'
                ? `${f0(ROCK_M)} m ${L('rockTop')}`
                : `${f0(NU.JUNO_MASS_KT.value as number)} kt ${L('scint')}<br>${f1(2 * R_SPH)} m ${L('acrylic')}`;
          break;
        case 'inverse-beta':
          hTop.innerHTML = `${L('ibTop')}<br>${L('enuIs')} ${f1(enu)} MeV`;
          break;
        case 'prompt':
          hTop.innerHTML = `${L('tPrompt')}: ${f1(vis)} MeV ${L('visible')}`;
          break;
        case 'delayed':
          hTop.innerHTML = `${L('tDelayed')}: ${f1(E_GAMMA)} MeV`;
          break;
        case 'energy':
          hTop.innerHTML = L('enTop');
          break;
        case 'coincidence':
          hTop.innerHTML = mode === 'signal' ? L('coTopSig') : L('coTopAcc');
          break;
      }
      const notes: Record<St, string> = {
        reactor: siteView === 'site' ? L('siteNote') : siteView === 'rock' ? L('rockNote') : L('detNote'),
        'inverse-beta': L('ibNote'),
        prompt: L('promptNote'),
        delayed: L('delayNote'),
        energy: L('enNote'),
        coincidence: L('coNote'),
      };
      hNote.textContent = nrw && (state === 'energy' || state === 'coincidence') ? '' : notes[state];
      layoutHud();
    };
    const layoutHud = () => {
      const nrw = narrow();
      const ctl = state === 'reactor' ? 1 : state === 'energy' ? 2 : state === 'coincidence' ? 3 : 2;
      hTop.style.top = nrw ? `${[0, 50, 86, 112][Math.min(3, ctl)] + 8}px` : '10px';
      hTop.style.maxWidth = nrw ? 'calc(100% - 28px)' : 'min(46%,340px)';
      hNote.style.display = nrw && (state === 'energy' || state === 'coincidence' || state === 'delayed') ? 'none' : '';
      hNote.style.bottom = nrw ? '12px' : state === 'prompt' || state === 'delayed' ? '84px' : '54px';
      hNote.style.maxWidth = nrw ? 'calc(100% - 28px)' : 'min(44%,360px)';
    };

    // ===================================================================== per-frame update
    const spawn = (pos: V3, size: number, keep: number, t: number) => {
      const i = poolNext++ % POOL;
      pool[i].position.set(...pos);
      poolInfo[i] = { alive: true, born: t, keep, size };
    };
    let clock = 0;
    const update = (dt: number) => {
      clock += dt;
      const fin = ts >= 1e3;
      const tt = fin ? 1e3 : Math.max(0, ts - tw);
      const r = st.orbit.pose.radius;
      const inSite = state === 'reactor';
      const nrw = narrow();
      ensureHits();
      const vis = enu - E_OFF;

      // ---------------- visibility of the big groups
      const farLook = r > 3000;
      det.site.visible = inSite && r > 1200;
      det.rock.visible = inSite && r > 200 && r < 40000;
      det.group.visible = !(inSite && r > 9000) && r > 8;
      marker.visible = inSite && r > 300;
      marker.scale.setScalar(r * 0.03);
      det.poolLines.visible = state === 'reactor' || state === 'energy' || state === 'coincidence';
      (det.poolLines.material as THREE.LineBasicMaterial).opacity = r > 55 ? 0.5 : 0;
      det.trussMat.opacity = r > 30 ? 0.15 : 0.05;
      gV.visible = state === 'inverse-beta' || state === 'prompt' || state === 'delayed';
      // antineutrino dots in the site view
      if (det.site.visible) {
        const k = r * 0.0035;
        det.streamLines.forEach((l, j) => {
          for (let i = 0; i < 30; i++) {
            const u = fin && reduced ? i / 30 : (i / 30 + clock * 0.05) % 1;
            setInst(THREE, det.stream, j * 30 + i, v3.lerp(l.from, l.to, u), k);
          }
        });
        det.stream.instanceMatrix.needsUpdate = true;
      }
      // the tubes on the camera's side are hidden once the camera is outside the sphere
      const cd = camDir();
      const key = cd ? cd.map((x) => Math.round(x * 25)).join(',') : 'in';
      if (key !== lastCull) {
        lastCull = key;
        det.pmt.cull(cd);
      }

      // ---------------- the vertex group
      const showV = gV.visible;
      const ibDone = state === 'inverse-beta' ? 4 : 0;
      if (showV) {
        const inIB = state === 'inverse-beta';
        const inP = state === 'prompt';
        const inD = state === 'delayed';
        const nuU = inIB ? (fin ? 1 : clamp(tt / 1.6)) : 1;
        const after = inIB ? (fin ? 1 : clamp((tt - 1.8) / 1.2)) : 1;
        const start = v3.mul(NU_DIR, -1.0);
        lnNu.set(inIB || inP ? [start, v3.mul(start, inIB ? 1 - nuU : 0)] : []);
        lnNu.obj.visible = inIB || inP;
        lnNu.opacity(inIB && nuU < 1 ? 0.85 : 0.4);
        dotP.visible = inIB && after < 1;
        // positron: beads along its track
        const nb = 16;
        for (let i = 0; i < nb; i++) setInst(THREE, beads, i, v3.mul(ePt, (i / (nb - 1)) * after), 1);
        beads.instanceMatrix.needsUpdate = true;
        beads.visible = after > 0.02;
        (beads.material as THREE.MeshBasicMaterial).opacity = inD ? 0.3 : 1;
        // neutron
        const f1v = v3.mul(ev.walk[1], 1.6);
        let nPts: V3[] = [];
        let head: V3 = [0, 0, 0];
        if (inIB) {
          nPts = after > 0 ? [[0, 0, 0], v3.mul(f1v, after)] : [];
          head = v3.mul(f1v, after);
        } else if (inP) {
          nPts = [[0, 0, 0], f1v];
          head = f1v;
        } else if (inD) {
          const u = fin ? 1 : clamp(tt / WALK_T);
          let rem = u * totLen;
          nPts = [ev.walk[0]];
          for (let i = 0; i < segLen.length && rem > 0; i++) {
            const f = Math.min(1, rem / segLen[i]);
            nPts.push(v3.lerp(ev.walk[i], ev.walk[i + 1], f));
            rem -= segLen[i];
          }
          head = nPts[nPts.length - 1];
        }
        lnNeu.set(nPts);
        lnNeu.opacity(inP ? 0.35 : 0.9);
        dotN.visible = nPts.length > 1;
        dotN.position.set(...head);
        // flash 1 at the annihilation point
        const annT = inP ? (fin ? 1e3 : tt) : 1e3;
        const f1k = inIB ? 0 : inP ? sstep(annT / 0.9) : 1 - 0.8 * sstep((fin ? 1e3 : tt) / 1.2);
        const cs = Math.max(0.3 + 0.1 * vis, r * 0.035);
        glowP.visible = f1k > 0.01;
        glowP.position.set(...ePt);
        glowP.scale.setScalar(cs * (inD ? 0.6 : 1));
        (glowP.material as THREE.SpriteMaterial).opacity = (dark ? 0.9 : 0.8) * f1k * (inD ? 0.7 : 1);
        ghostP.visible = inD;
        ghostP.position.set(...ePt);
        // annihilation gammas: 25 cm each way
        const gp = inP ? (fin ? 1 : win(tt, 0.7, 2.1)) : inD ? 1 : 0;
        const gl = 0.25 * gp;
        lnGam.set(gp > 0 ? [ePt, v3.add(ePt, v3.mul(ev.gam, gl))] : []);
        lnGam2.set(gp > 0 ? [ePt, v3.add(ePt, v3.mul(ev.gam, -gl))] : []);
        lnGam.opacity(inD ? 0.25 : 0.85);
        lnGam2.opacity(inD ? 0.25 : 0.85);
        // flash 2: capture
        const f2 = inD ? (fin ? 1 : sstep((tt - WALK_T) / 0.9)) : 0;
        glowD.visible = f2 > 0.01;
        glowD.position.set(...ends);
        glowD.scale.setScalar(Math.max(0.25, r * 0.03));
        (glowD.material as THREE.SpriteMaterial).opacity = (dark ? 0.9 : 0.8) * f2;
        lnCap.set(f2 > 0.05 ? [ends, v3.add(ends, v3.mul(ev.capDir, 0.28 * f2))] : []);
        lnDist.set(f2 > 0.05 ? [ePt, ends] : []);
        lnDist.opacity(0.7 * f2);
        // labels
        const zoomed = r < 12;
        aNu.pos = wp(v3.mul(start, 0.98));
        aNu.alpha = inIB && zoomed && nuU < 1 ? 1 : 0;
        aP.pos = wp([0, 0, 0]);
        aP.alpha = inIB && zoomed && after < 1 ? 1 : 0;
        aE.pos = wp(v3.mul(ePt, after));
        aE.alpha = inIB && zoomed && after > 0.9 ? 1 : 0;
        aN.pos = wp(head);
        aN.alpha = inIB && zoomed && after > 0.9 ? 1 : 0;
        aGam.pos = wp(v3.add(ePt, v3.mul(ev.gam, 0.25)));
        aGam.alpha = inP && zoomed && gp > 0.95 ? 1 : 0;
        aPrompt.pos = wp(ePt);
        aPrompt.alpha = inD && zoomed ? 0.9 : 0;
        aCap.pos = wp(v3.add(ends, v3.mul(ev.capDir, 0.28)));
        aCap.alpha = inD && zoomed && f2 > 0.9 ? 1 : 0;
        aDelay.pos = wp(ends);
        aDelay.alpha = inD && zoomed && f2 > 0.9 ? 1 : 0;
        aDist.pos = wp(v3.mul(v3.add(ePt, ends), 0.5));
        aDist.el.textContent = `${f0(v3.len(v3.sub(ends, ePt)) * 100)} cm`;
        aDist.alpha = inD && zoomed && f2 > 0.9 ? 1 : 0;
      } else {
        [aNu, aP, aE, aN, aGam, aPrompt, aCap, aDelay, aDist].forEach((a) => (a.alpha = 0));
        glowP.visible = glowD.visible = false;
      }
      void ibDone;

      // ---------------- the light and the PMT pattern (prompt and delayed)
      let tau = -1;
      let which: '' | 'P' | 'D' = '';
      let lightSite: V3 = ePt;
      let h: Hits | null = null;
      const tauOf = (hh: Hits, t0: number, t1: number) => {
        if (fin) return 1e9;
        const u = win(tt, t0, t1);
        return u <= 0 ? -1 : hh.tMin - 6 + u * (hh.tMax - hh.tMin + 12);
      };
      if (state === 'prompt' && hitsP) {
        which = 'P';
        h = hitsP;
        lightSite = ePt;
        tau = tauOf(hitsP, 3.2, 6.4);
      } else if (state === 'delayed' && hitsD) {
        which = 'D';
        h = hitsD;
        lightSite = ends;
        tau = tauOf(hitsD, WALK_T + 1.2, WALK_T + 4.2);
      }
      paint(which, h, tau);
      const fr = tau > 0 && tau < 1e8 && h ? (tau * 0.2998) / (NU.JUNO_NLS.value as number) : 0;
      front.visible = fr > 0.2 && fr < 40;
      front.position.set(...wp(lightSite));
      front.scale.setScalar(Math.max(0.01, fr));
      (front.material as THREE.MeshBasicMaterial).opacity = (dark ? 0.12 : 0.09) * (1 - clamp((fr - 20) / 20));

      // ---------------- flashes at random places: energy and coincidence
      const spawnAt = (p: V3, size: number, keep: number) => spawn(p, size, keep, clock);
      if (state === 'energy') {
        const n = Math.min(fin ? nEv : nEv * win(tt, 0.3, 6.3), nEv);
        let todo = Math.floor(n) - drawn;
        if (todo > 6000) todo = 6000;
        const t0 = drawn;
        for (let i = 0; i < todo; i++) hist[drawBin(cum, rEn())]++;
        drawn += todo;
        if (todo > 0 && clock - lastSpawn > 0.05 && !reduced && !fin) {
          lastSpawn = clock;
          spawnAt(randVtx(rv), 2.6, 0);
        }
        void t0;
      }
      let revealUs = 0;
      if (state === 'coincidence') {
        revealUs = fin ? 2000 : 2000 * win(tt, 0.4, 7.4);
        flashes.forEach((f, i) => {
          if (f.t <= revealUs && !(f as Flash & { shown?: boolean }).shown) {
            (f as Flash & { shown?: boolean }).shown = true;
            spawn(f.pos, f.kind === 'p' || f.kind === 'd' ? 2.4 : 2.0, f.kind === 's' ? 0.4 : 1, clock - (fin || reduced ? 5 : 0));
          }
          void i;
        });
      }
      pool.forEach((s, i) => {
        const inf = poolInfo[i];
        const on = (state === 'energy' || state === 'coincidence') && inf.alive;
        s.visible = on;
        if (!on) return;
        const age = clock - inf.born;
        const k = inf.keep > 0 ? Math.max(inf.keep, 1 - clamp((age - 0.2) / 1.5)) : 1 - clamp(age / 0.7);
        (s.material as THREE.SpriteMaterial).opacity = (dark ? 0.85 : 0.75) * k;
        s.scale.setScalar(inf.size * (1 + 0.5 * clamp(age / 0.2)));
      });
      // coincidence: cut sphere around the prompt flash, link line to the delayed one
      const pF = flashes.find((f) => f.kind === 'p')!;
      const dF = flashes.find((f) => f.kind === 'd')!;
      const showPair = state === 'coincidence' && revealUs >= dF.t + 5;
      cutSphere.visible = state === 'coincidence' && revealUs >= pF.t;
      cutSphere.position.set(...pF.pos);
      cutSphere.scale.setScalar(cutM);
      linkLine.visible = showPair;
      if (showPair) {
        const a = linkLine.geometry.attributes.position as THREE.BufferAttribute;
        a.setXYZ(0, ...pF.pos);
        a.setXYZ(1, ...dF.pos);
        a.needsUpdate = true;
      }
      // coincidence labels
      void aCoin;

      // ---------------- site labels
      const sv = inSite;
      const near = r < 9000;
      aJuno.pos = [0, r < 300 ? R_SPH + 6 : 0, 0];
      aJuno.alpha = sv && r > 300 ? (r > 9000 ? 1 : 0.9) : 0;
      const pl = (a: 1 | -1): V3 => [-L_KM * 1000 * Math.cos(0.42), 3200, a * L_KM * 1000 * Math.sin(0.42)];
      aTai.pos = pl(-1);
      aYang.pos = pl(1);
      aTai.alpha = aYang.alpha = sv && r > 30000 ? 1 : 0;
      aKm.pos = [-L_KM * 500 * Math.cos(0.42), 0, L_KM * 500 * Math.sin(0.42)];
      aKm.el.textContent = `${f1(L_KM)} km`;
      aKm.alpha = sv && r > 30000 ? 0.9 : 0;
      aSurf.alpha = sv && r > 800 && r < 6000 ? 0.9 : 0;
      aRock.pos = [0, ROCK_M / 2, 280];
      aRock.el.textContent = `${f0(ROCK_M)} m ${L('rockLab')}`;
      aRock.alpha = sv && r > 800 && r < 6000 ? 0.9 : 0;
      const detLook = sv && r < 140;
      aSph.alpha = detLook ? 1 : 0;
      aPmtLab.alpha = detLook && !nrw ? 1 : 0;
      aPool.alpha = detLook && !nrw ? 0.9 : 0;
      void near;
      void farLook;

      // ---------------- 3D picture region (energy, coincidence: leave room for the plot)
      setRegion();
      const kk = dt > 0 ? 1 - Math.exp(-dt / 0.35) : 1;
      region.cx += (regionTarget.cx - region.cx) * kk;
      region.cy += (regionTarget.cy - region.cy) * kk;
      region.k += (regionTarget.k - region.k) * kk;
      viewRegion(st.camera, st.size.w, st.size.h, region);

      // ---------------- scene clock: scheduled camera moves
      if (autoAt.length && !fin) {
        const due = autoAt.filter((a) => ts >= a.at);
        if (due.length) {
          autoAt = autoAt.filter((a) => ts < a.at);
          due.forEach((a) => a.fn());
        }
      }
    };

    // ===================================================================== 2D overlay
    const niceBar = (pxPerM: number): { m: number; label: string } => {
      const opts: [number, string][] = [[0.01, '1 cm'], [0.02, '2 cm'], [0.05, '5 cm'], [0.1, '10 cm'], [0.2, '20 cm'], [0.5, '50 cm'], [1, '1 m'], [2, '2 m'], [5, '5 m'], [10, '10 m'], [20, '20 m'], [50, '50 m'], [100, '100 m'], [200, '200 m'], [500, '500 m'], [1000, '1 km'], [2000, '2 km'], [5000, '5 km'], [10000, '10 km'], [20000, '20 km']];
      const best = opts.reduce((a, b) => (Math.abs(a[0] * pxPerM - 100) < Math.abs(b[0] * pxPerM - 100) ? a : b));
      return { m: best[0], label: best[1] };
    };
    const drawOverlay = () => {
      const w = st.size.w;
      const h = st.size.h;
      const g = ov.begin(w, h);
      const nrw = narrow();
      const fin = ts >= 1e3;
      const tt = fin ? 1e3 : Math.max(0, ts - tw);
      const r = st.orbit.pose.radius;
      const vis = enu - E_OFF;
      // scale ruler
      {
        const pxPerM = (h / (2 * r * Math.tan((st.camera.fov * Math.PI) / 360))) * region.k;
        const b = niceBar(pxPerM);
        const len = b.m * pxPerM;
        const x1 = w - 14;
        const y = h - 16;
        oline(g, x1 - len, y, x1, y, th.fg, 1.5, 0.85);
        oline(g, x1 - len, y - 4, x1 - len, y + 4, th.fg, 1, 0.85);
        oline(g, x1, y - 4, x1, y + 4, th.fg, 1, 0.85);
        otext(g, b.label, x1, y - 11, { color: th.fg, align: 'right', mono: true, alpha: 0.9 });
      }
      // equation
      const eq = state === 'inverse-beta' ? '$\\bar\\nu_e + p \\to e^+ + n$' : state === 'prompt' ? '$e^+ + e^- \\to \\gamma + \\gamma$' : state === 'delayed' ? '$n + p \\to d + \\gamma\\ (2.2\\ \\mathrm{MeV})$' : '';
      if (eq) otext(g, eq, w - 14, 18, { color: th.fg, align: 'right', mono: true, alpha: 0.95, size: 13 });
      // hit legend and counts
      if ((state === 'prompt' || state === 'delayed') && owner && curHits) {
        const t0 = state === 'prompt' ? 3.2 : WALK_T + 1.2;
        const a = fin ? 1 : win(tt, t0, t0 + 0.8);
        const lw = Math.min(170, w * 0.4);
        const lx = w - 14 - lw;
        const ly = 80;
        g.save();
        g.globalAlpha = a;
        const gr = g.createLinearGradient(lx, 0, lx + lw, 0);
        for (let i = 0; i <= 8; i++) gr.addColorStop(i / 8, `#${LUT[Math.round((i / 8) * 63)].getHexString()}`);
        g.fillStyle = gr;
        g.fillRect(lx, ly, lw, 7);
        otext(g, `${f0(curHits.tMin)}`, lx, ly + 17, { color: th.fg, mono: true, alpha: 0.9 });
        otext(g, `${f0(curHits.tMax)} ns`, lx + lw, ly + 17, { color: th.fg, mono: true, align: 'right', alpha: 0.9 });
        otext(g, L('firstPhoton'), lx + lw, ly - 8, { color: th.fg, align: 'right', alpha: 0.85 });
        const tot = f0(curHits.total);
        otext(g, `${tot} ${L('pe')} · ${f0(curHits.nHit)} ${L('tubesHit')}`, w - 14, ly + 36, { color: th.accent, align: 'right', mono: true, alpha: 0.95 });
        g.restore();
      }
      // timeline of the two flashes (delayed)
      if (state === 'delayed' && !nrw) {
        const pw = Math.min(330, w * 0.36);
        const ph = 96;
        const px = w - pw - 14;
        const py = h - ph - 44;
        panel(g, th, px - 6, py - 22, pw + 12, ph + 40, 0.85);
        const x0 = px + 30;
        const x1 = px + pw - 6;
        const yb = py + ph - 18;
        const TX = (t: number) => x0 + ((x1 - x0) * t) / 400;
        const EY = (e: number) => yb - e * 12;
        oline(g, x0, yb, x1, yb, th.fg, 1, 0.5);
        [0, 100, 200, 300, 400].forEach((t) => {
          oline(g, TX(t), yb, TX(t), yb + 4, th.fg, 1, 0.5);
          otext(g, String(t), TX(t), yb + 13, { color: th.fg, align: 'center', mono: true, alpha: 0.6 });
        });
        otext(g, L('usAxis'), x1, py - 10, { color: th.fg, align: 'right', alpha: 0.85 });
        otext(g, 'MeV', x0 - 4, py + 2, { color: th.fg, align: 'right', mono: true, alpha: 0.7 });
        oline(g, TX(0), yb, TX(0), EY(vis), th.accent, 2.5, 1);
        otext(g, `${f1(vis)} MeV`, TX(0) + 6, EY(vis) + 2, { color: th.accent, mono: true });
        const u = fin ? 1 : clamp(tt / WALK_T);
        const clk = u * ev.tCap;
        oline(g, TX(Math.min(400, clk)), yb - 5, TX(Math.min(400, clk)), yb, th.fg, 1.5, 0.9);
        const late = fin ? 1 : sstep((tt - WALK_T) / 0.6);
        if (late > 0) {
          const tx = TX(Math.min(395, ev.tCap));
          oline(g, tx, yb, tx, EY(E_GAMMA), th.accent, 2.5, late);
          g.save();
          g.globalAlpha = late;
          otext(g, `${f1(E_GAMMA)} MeV`, tx + 6, EY(E_GAMMA) + 2, { color: th.accent, mono: true });
          g.restore();
        }
      }
      // delayed clock
      if (state === 'delayed') {
        const u = fin ? 1 : clamp(tt / WALK_T);
        const clk = u * ev.tCap;
        const late = fin || tt >= WALK_T;
        const t = `t = +${f0(clk)} µs  ${late ? L('tDelayed') : L('tWaiting')}`;
        otext(g, t, 14, nrw ? h - 20 : h - 62, { color: late ? th.accent2 : th.fg, size: nrw ? 13 : 15, alpha: 0.95 });
      }
      if (state === 'prompt') otext(g, `t = 0  ${L('tPrompt')}`, 14, nrw ? h - 20 : h - 62, { color: th.accent2, size: nrw ? 13 : 15 });
      // ---- energy histogram
      if (state === 'energy') drawEnergy(g, w, h, tt, nrw, vis);
      if (state === 'coincidence') drawCoin(g, w, h, tt, nrw);
    };

    const drawEnergy = (g: CanvasRenderingContext2D, w: number, h: number, tt: number, nrw: boolean, vis: number) => {
      const pw = nrw ? w - 24 : Math.min(w * 0.55, 560);
      const ph = nrw ? Math.max(150, h * 0.5) : h - 90;
      const px = nrw ? 12 : w - pw - 12;
      const py = nrw ? h - ph - 34 : 46;
      const a = ts >= 1e3 ? 1 : win(tt, 0, 0.6);
      g.save();
      g.globalAlpha = a;
      panel(g, th, px, py, pw, ph, 0.9);
      const norm = nEv / (totOsc / totNo);
      const yMaxE = Math.max(...Array.from(smNo, (v) => (v / totNo) * norm)) * 1.25;
      const R = { x: px + 14, y: py + 26, w: pw - 26, h: ph - 70 };
      const p = plot(g, ctx, R, { min: 1, max: 8, label: L('promptAxis'), ticks: [1, 2, 3, 4, 5, 6, 7, 8].map((v) => ({ v, label: String(v) })) }, { min: 0, max: yMaxE, label: '', ticks: [] });
      p.axes();
      const noPts: [number, number][] = [];
      const osPts: [number, number][] = [];
      for (let i = 0; i < NB; i++) {
        noPts.push([binCentre(i), (smNo[i] / totNo) * norm]);
        osPts.push([binCentre(i), (smOsc[i] / totNo) * norm]);
      }
      p.path(noPts, { color: th.fg, dash: [4, 4], width: 1, alpha: 0.8 });
      p.path(osPts, { color: th.accent, width: 1.5, alpha: 0.9 });
      const sOsc = nEv; // expected count scaling for the dots: hist is counts
      void sOsc;
      for (let i = 0; i < NB; i++) if (hist[i] > 0) p.dot(binCentre(i), hist[i], 1.9, th.fg);
      p.vline(vis, { color: th.accent2, dash: [3, 3], alpha: 0.9 });
      p.text(vis + 0.1, yMaxE * 0.95, L('thisEvent'), { color: th.accent2, align: 'left' });
      p.vline(1.8 - E_OFF, { color: th.fg, dash: [2, 3], alpha: 0.5 });
      g.restore();
      g.save();
      g.globalAlpha = a;
      otext(g, `${f0(drawn)} ${L('eventsN')}`, px + 14, py + 12, { color: th.fg, mono: true, alpha: 0.95 });
      otext(g, L('noOsc'), px + pw - 14, py + 12, { color: th.fg, align: 'right', alpha: 0.8 });
      otext(g, L('withOsc'), px + pw - 14, py + 26, { color: th.accent, align: 'right', alpha: 0.95 });
      otext(g, L('resNote'), px + 14, py + ph - 10, { color: th.fg, alpha: 0.75 });
      g.restore();
    };

    const drawCoin = (g: CanvasRenderingContext2D, w: number, h: number, tt: number, nrw: boolean) => {
      const pw = nrw ? w - 24 : Math.min(w * 0.55, 560);
      const ph = nrw ? Math.max(170, h * 0.5) : Math.min(260, h - 90);
      const px = nrw ? 12 : w - pw - 12;
      const py = nrw ? h - ph - 34 : 46;
      const a = ts >= 1e3 ? 1 : win(tt, 0, 0.6);
      const fin = ts >= 1e3;
      const reveal = fin ? 2000 : 2000 * win(tt, 0.4, 7.4);
      g.save();
      g.globalAlpha = a;
      panel(g, th, px, py, pw, ph, 0.9);
      const x0 = px + 34;
      const x1 = px + pw - 12;
      const yb = py + ph - 80;
      const hh = Math.min(110, ph - 150);
      const TX = (t: number) => x0 + ((x1 - x0) * t) / 2000;
      const EY = (e: number) => yb - (e / 4) * hh;
      const pF = flashes.find((f) => f.kind === 'p')!;
      const dF = flashes.find((f) => f.kind === 'd')!;
      // window
      if (reveal >= pF.t) {
        g.save();
        g.globalAlpha *= 0.12;
        g.fillStyle = th.accent;
        g.fillRect(TX(pF.t), EY(4), TX(Math.min(2000, pF.t + winUs)) - TX(pF.t), hh);
        g.restore();
        otext(g, `${L('window')} ${f0(winUs)} µs`, TX(pF.t) + 4, EY(4) + 9, { color: th.accent, alpha: 0.95 });
      }
      oline(g, x0, yb, x1, yb, th.fg, 1, 0.5);
      [0, 500, 1000, 1500, 2000].forEach((t) => {
        oline(g, TX(t), yb, TX(t), yb + 4, th.fg, 1, 0.5);
        otext(g, String(t), TX(t), yb + 13, { color: th.fg, align: 'center', mono: true, alpha: 0.6 });
      });
      otext(g, L('usAxis2'), x1, yb + 27, { color: th.fg, align: 'right', alpha: 0.85 });
      [0, 2, 4].forEach((e) => {
        oline(g, x0 - 4, EY(e), x0, EY(e), th.fg, 1, 0.5);
        otext(g, String(e), x0 - 7, EY(e), { color: th.fg, align: 'right', mono: true, alpha: 0.6 });
      });
      otext(g, 'MeV', x0 - 6, EY(4) - 12, { color: th.fg, align: 'right', mono: true, alpha: 0.7 });
      flashes.forEach((f) => {
        if (f.t > reveal) return;
        const pairF = f.kind !== 's';
        oline(g, TX(f.t), yb, TX(f.t), EY(Math.min(4, f.e)), pairF ? th.accent : th.fg, pairF ? 2.5 : 1.5, pairF ? 1 : 0.55);
      });
      // verdict
      const dt = pairInfo.dt;
      const d = pairInfo.d;
      const okT = dt <= winUs;
      const okD = d <= cutM;
      const okE = dF.e >= 1.9 && dF.e <= 2.5 && pF.e >= 0.7;
      const done = reveal >= dF.t + 5;
      if (done) {
        const ok = okT && okD && okE;
        otext(g, `Δt = ${f0(dt)} µs ${okT ? '≤' : '>'} ${f0(winUs)} µs     d = ${d < 1 ? f0(d * 100) + ' cm' : f1(d) + ' m'} ${okD ? '≤' : '>'} ${f1(cutM)} m`, px + 14, py + ph - 40, { color: th.fg, mono: true, size: nrw ? 10 : 11, alpha: 0.95 });
        otext(g, ok ? L('accepted') : L('rejected'), px + 14, py + ph - 22, { color: ok ? th.accent : th.fg, size: 13, alpha: 1 });
      }
      // rates per day
      const sig = (NU.JUNO_IBD_PER_DAY.value as number) * effTime(winUs) * effDistance(cutM);
      const acc = 0.9 * (winUs / 1000) * (cutM / 1.5) ** 3;
      otext(g, `${L('perDay')}: ${L('signalN')} ${f1(sig)} · ${L('accN')} ${acc < 0.1 ? f2(acc) : f1(acc)}`, px + 14, py + 14, { color: th.fg, mono: true, size: nrw ? 10 : 11, alpha: 0.95 });
      g.restore();
    };

    tickFn = (dt) => {
      ts = ts >= 1e3 ? ts : ts + dt;
      const moving = cam.tick(dt);
      update(dt);
      drawOverlay();
      const siteAnim = state === 'reactor' && siteView === 'site' && !reduced;
      const poolAnim = (state === 'energy' || state === 'coincidence') && poolInfo.some((p) => p.alive && clock - p.born < 2.5);
      const regionMoving = Math.abs(region.cx - regionTarget.cx) + Math.abs(region.k - regionTarget.k) > 0.01;
      return moving || siteAnim || poolAnim || regionMoving || autoAt.length > 0 || (ts < 1e3 && ts < tw + DUR[state] + 0.5);
    };

    // ===================================================================== state changes
    const apply = (s: St, immediate: boolean) => {
      const prev = state;
      state = s;
      const imm = immediate || reduced;
      autoAt = [];
      ts = imm ? 1e3 : 0;
      const r0 = st.orbit.pose.radius;
      const travel = (p: OrbitPose) => clamp(0.7 + 0.3 * Math.abs(Math.log(p.radius / r0)), 0.8, 3);
      owner = '';
      det.pmt.reset(unlit);
      det.pmt.commitColors();
      pool.forEach((_, i) => (poolInfo[i].alive = false));
      if (s === 'reactor') {
        const entry = imm ? 'detector' : 'site';
        tw = 0;
        goSite(entry, imm, 2);
        if (!imm) {
          autoAt.push({ at: 2.4, fn: () => goSite('rock', false, 3.2) });
          autoAt.push({ at: 7.4, fn: () => goSite('detector', false, 3.6) });
        }
      } else if (s === 'inverse-beta' || s === 'prompt' || s === 'delayed') {
        tw = imm ? 0 : travel(POSE.vertex);
        const whole = imm && s !== 'inverse-beta';
        cam.to(whole ? POSE.whole : POSE.vertex, { immediate: imm, dur: tw });
        cZoom.set(whole ? 'whole' : 'vertex');
        if (s === 'delayed') dirtyHits = dirtyHits;
        if (!imm && s !== 'inverse-beta') {
          autoAt.push({ at: tw + (s === 'prompt' ? 2.7 : WALK_T + 1.3), fn: () => {
            cam.to(POSE.whole, { dur: 1.9 });
            cZoom.set('whole');
          } });
        }
      } else {
        tw = imm ? 0 : travel(POSE.whole);
        cam.to(POSE.whole, { immediate: imm, dur: tw });
        if (s === 'energy') {
          hist = new Float64Array(NB);
          drawn = 0;
          rEn = mulberry32(seed);
        }
        if (s === 'coincidence') {
          flashes.forEach((f) => ((f as Flash & { shown?: boolean }).shown = false));
          if (imm) flashes.forEach((f) => ((f as Flash & { shown?: boolean }).shown = false));
        }
        void prev;
      }
      if (s === 'reactor') ui.only([cSite]);
      else if (s === 'inverse-beta' || s === 'prompt') ui.only([sE, bNew, cZoom]);
      else if (s === 'delayed') ui.only([bNew, cZoom]);
      else if (s === 'energy') ui.only([cN, sE, bNew]);
      else ui.only([cMode, sWin, sCut, bNew]);
      refreshText();
      setRegion();
      Object.assign(region, regionTarget);
      update(0);
      drawOverlay();
      st.render();
      st.wake();
    };
    // the "shown" flags are reset when the pair is regenerated
    const origNew = newEvent;
    void origNew;
    apply('reactor', true);

    return {
      setState(s, o) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, o.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        refreshText();
        setRegion();
        Object.assign(region, regionTarget);
        update(0);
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
        ringTex.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
