/**
 * nu.cevns — P9 walkthrough of coherent elastic neutrino-nucleus scattering (COHERENT, CsI[Na] at the SNS) as a 3D figure.
 * One scene, three groups on the shared stage (a camera move goes from the whole site down to the nucleus):
 *   site     : metres. SNS mercury target at x = 0 inside its shielding, the basement "neutrino alley" and, at x = NU.COHERENT_BASELINE_M
 *              (20 m; the real detector is at about 19 m), the CsI[Na] crystal of 14.6 kg (NU.COHERENT_CSI_MASS_KG) in layered shielding:
 *              polyethylene inside, lead, water outside, as 3 nested boxes. The crystal is drawn 34 cm long and 10 cm square, which
 *              matches 14.6 kg at the CsI density of 4.51 g/cm3 (a drawing choice, not a measured size); the layer thicknesses (poly 10 cm,
 *              lead 15 cm, water 30 cm) and the monolith are schematic. A PMT sits on a light guide at the top of the crystal.
 *   nucleus  : femtometres, scaled 1 fm = 2 cm and placed at the crystal (entered by a zoom). 133 nucleons (78 neutrons, 55 protons,
 *              Cs-133) in a sphere of R = 5.9 fm, a neutrino wave of wavelength hc / E = 1240 MeV fm / 30 MeV = 41 fm: ratio to the 12 fm
 *              nucleus 3.4. The whole nucleus moves together (coherent); sigma ~ N^2 (weak charge ~ N).
 *   xenon    : metres. A XENONnT-like TPC (1.3 m x 1.5 m, PMT arrays top and bottom, ~250 each drawn on a hex grid), for the fog state.
 * Timing (target, rate): the proton pulse hits the target at t = 0; prompt nu_mu (30 MeV, from pi+ decay) follow it within the 0.7 us
 * pulse; delayed nu_mu-bar and nu_e (mu+ decay, tau = 2.2 us, up to 52.8 MeV) are drawn from the same curve as the timing inset
 * (prompt 1 for t < 0.7, delayed 2.6 (1 - exp(-t/tau)) then exponential decay). The flight over the 20 m (0.07 us) is drawn 9 times
 * longer so that it can be seen; the clock in the HUD is the physical time after the pulse. Pulses repeat at 60 Hz.
 * Detections: far less than one per pulse in reality; each replayed pulse is given one detected neutrino (and about one background
 * count at a random time) so that something is seen; the histogram is Poisson-sampled from the same model (signal + flat background).
 * Recoil: T_max = 2 E^2 / M = 14.5 keV for 30 MeV on Cs (M = 123.8 GeV). CsI(Na) light: about 1 photoelectron per keV of recoil.
 * Rate inset: schematic recoil spectrum: sum over the neutrino energy spectra of (1 - T M / 2E^2), times the Helm form factor
 *   F^2(q) = [3 j1(qR)/(qR)]^2, q = sqrt(2 M T), R = 5.9 fm; detected = times an efficiency that turns on at ~5 keV.
 * Fog: same formula for 8B solar neutrinos on xenon (M = 122 GeV, E up to ~15 MeV, T_max ~ 3.7 keV) against an exponential
 *   light-WIMP-like recoil spectrum; both normalised to their own peak (shapes only). Events drawn from them look the same.
 * Controls: New pulse (target, recoil, rate), beam on / off (target, rate), exposure (fog).
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { mulberry32, gaussian, clamp, smooth, approach } from '../shared/canvas2d';
import { plot, type Rect } from '../shared/plot';
import { NU } from '../../data/neutrinos';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { arrow, dot, line, ring, txt, dim } from './_n2-common';
import { createOverlay, viewRegion, poisson, type Region } from './_n7b-common';

const STATES = ['goal', 'target', 'coherent', 'recoil', 'rate', 'fog'] as const;
type St = (typeof STATES)[number];

const M_CS = 123800; // MeV
const M_XE = 122300;
const R_FM = 5.9;
const HC = 197.327;
const j1 = (x: number) => (x < 1e-3 ? x / 3 : Math.sin(x) / (x * x) - Math.cos(x) / x);
const helm2 = (T: number, M: number) => {
  const q = Math.sqrt(2 * M * T) / HC; // fm^-1 (T in MeV)
  const x = q * R_FM;
  return x < 1e-3 ? 1 : ((3 * j1(x)) / x) ** 2;
};
/** SNS flux shapes in x = E / 52.8 MeV */
const michelNue = (x: number) => (x >= 0 && x <= 1 ? 12 * x * x * (1 - x) : 0);
const michelNuMuBar = (x: number) => (x >= 0 && x <= 1 ? 2 * x * x * (3 - 2 * x) : 0);
/** recoil spectrum for a neutrino energy distribution; T in keV */
function recoilSpec(Tk: number, M: number, flux: (E: number) => number, Emax: number) {
  const T = Tk / 1000;
  const Emin = Math.sqrt((T * M) / 2);
  if (Emin >= Emax) return 0;
  let s = 0;
  const n = 120;
  for (let i = 0; i < n; i++) {
    const E = Emin + ((Emax - Emin) * (i + 0.5)) / n;
    s += flux(E) * Math.max(0, 1 - (T * M) / (2 * E * E));
  }
  return ((s * (Emax - Emin)) / n) * helm2(T, M);
}
const sns = (Tk: number) => {
  const a = recoilSpec(Tk, M_CS, (E) => michelNue(E / 52.8), 52.8);
  const b = recoilSpec(Tk, M_CS, (E) => michelNuMuBar(E / 52.8), 52.8);
  const T = Tk / 1000;
  const E0 = 29.65;
  const c = E0 * E0 * 2 > T * M_CS ? (1 - (T * M_CS) / (2 * E0 * E0)) * 4 * helm2(T, M_CS) : 0; // prompt line, weight ~ one flux unit
  return a * 0.1 + b * 0.1 + c;
};
const B8 = (E: number) => (E < 15 ? Math.pow(E, 2.5) * Math.pow(1 - E / 15.5, 2.5) : 0);
const fogNu = (Tk: number) => recoilSpec(Tk, M_XE, B8, 15.5);
const fogDm = (Tk: number) => Math.exp(-Tk / 0.9) * helm2(Tk / 1000, M_XE);
const eff = (Tk: number) => smooth(3, 8, Tk);

// ---- SNS timing (as the timing inset of the 2D version) ----
const T_P = NU.SNS_PULSE_US.value as number; // 0.7
const TAU = NU.SNS_MU_DECAY_US.value as number; // 2.2
const T_MAX = 12; // us shown
const promptAt = (t: number) => (t >= 0 && t <= T_P ? 1 : 0);
const delayedAt = (t: number) => (t < 0 ? 0 : t < T_P ? (1 - Math.exp(-t / TAU)) * 2.6 : (1 - Math.exp(-T_P / TAU)) * Math.exp(-(t - T_P) / TAU) * 2.6);
const BASE = NU.COHERENT_BASELINE_M.value as number; // 20 m
const FLIGHT_US = 0.6; // drawn flight time (real: BASE / c = 0.067 us)
const REAL_FLIGHT_US = BASE / 299.792458;

// ---- site geometry (m) ----
const CRY = { x: 0.1, y: 0.34, z: 0.1 }; // CsI[Na] crystal drawn
const POLY = { x: 0.15, y: 0.45, z: 0.15 }; // half sizes of the shielding layers
const LEAD = { x: 0.3, y: 0.6, z: 0.3 };
const WATER = { x: 0.6, y: 0.9, z: 0.6 };
const ALLEY = { x0: 3.4, x1: BASE + 4.5, y: 1.5, z: 1.7 };
const NP = 55;
const NN = 78;
const NNUC = NP + NN;
const FM = 0.02; // m per fm in the nucleus group

const PRE = 0.9; // s: the proton bunch travels in
const DURP = 6; // s: the 12 us of the replay
const DUR_REC = 6.5;
const DUR_FOG = 8;

interface Lv {
  goal: number;
  target: number;
  rec: number;
  rate: number;
  fog: number;
}
const TG: Record<St, Lv> = {
  goal: { goal: 1, target: 0, rec: 0, rate: 0, fog: 0 },
  target: { goal: 0, target: 1, rec: 0, rate: 0, fog: 0 },
  coherent: { goal: 0, target: 0, rec: 0, rate: 0, fog: 0 },
  recoil: { goal: 0, target: 0, rec: 1, rate: 0, fog: 0 },
  rate: { goal: 0, target: 0, rec: 0, rate: 1, fog: 0 },
  fog: { goal: 0, target: 0, rec: 0, rate: 0, fog: 1 },
};

/** Random draw from a tabulated density on [a, b] (log spacing if log). */
function sampler(f: (x: number) => number, a: number, b: number, n = 240, log = false) {
  const xs = Array.from({ length: n + 1 }, (_, i) => (log ? a * (b / a) ** (i / n) : a + ((b - a) * i) / n));
  const cdf: number[] = [0];
  for (let i = 1; i <= n; i++) cdf.push(cdf[i - 1] + Math.max(0, (f(xs[i]) + f(xs[i - 1])) / 2) * (xs[i] - xs[i - 1]));
  const tot = cdf[n] || 1;
  return (rnd: () => number) => {
    const u = rnd() * tot;
    let lo = 0;
    let hi = n;
    while (lo < hi - 1) {
      const m = (lo + hi) >> 1;
      if (cdf[m] <= u) lo = m;
      else hi = m;
    }
    const w = cdf[hi] - cdf[lo] || 1;
    return xs[lo] + ((u - cdf[lo]) / w) * (xs[hi] - xs[lo]);
  };
}

interface Nu {
  te: number; // emission time (us)
  prompt: boolean;
  y0: number;
  z0: number; // start offsets at the target (m)
  y1: number;
  z1: number; // end offsets at the crystal (m)
}
interface Ev {
  t: number; // detection time (us), physical
  tv: number; // when the flash is drawn (the flight is drawn slowed down)
  E: number; // recoil energy (keV)
  pos: V3; // inside the crystal (m, crystal-local)
  bg: boolean;
  n: number; // photoelectrons
}
interface Pulse {
  nu: Nu[];
  ev: Ev[];
}

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f1 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

    // ---------- physics samples ----------
    const sampleDelayed = sampler(delayedAt, 0, T_MAX, 240);
    const sampleSns = sampler((T) => sns(T) * eff(T), 0.5, 40, 200);
    const sampleFogNu = sampler(fogNu, 0.1, 10, 200, true);
    const sampleFogDm = sampler(fogDm, 0.1, 10, 200, true);
    const sNorm = Math.max(...Array.from({ length: 80 }, (_, i) => sns(0.5 + i * 0.6)));
    const fogNuMax = Math.max(...Array.from({ length: 200 }, (_, i) => fogNu(0.05 + i * 0.05)));
    const fogDmMax = Math.max(...Array.from({ length: 200 }, (_, i) => fogDm(0.05 + i * 0.05)));
    const N_PROMPT = 36;
    const N_DELAYED = 100;
    const makePulse = (seed: number): Pulse => {
      const r = mulberry32(seed * 7919 + 13);
      const nu: Nu[] = [];
      for (let i = 0; i < N_PROMPT + N_DELAYED; i++) {
        const prompt = i < N_PROMPT;
        nu.push({
          te: prompt ? r() * T_P : sampleDelayed(r),
          prompt,
          y0: gaussian(r) * 0.25,
          z0: gaussian(r) * 0.25,
          y1: (r() - 0.5) * 1.4,
          z1: (r() - 0.5) * 1.4,
        });
      }
      const ev: Ev[] = [];
      // the one detection of this pulse: one of its neutrinos, so its time follows the neutrino curves
      const pick = nu[Math.floor(r() * nu.length)];
      const where = (): V3 => [(r() - 0.5) * 0.08, (r() - 0.5) * 0.26, (r() - 0.5) * 0.08];
      const pos = where();
      pick.y1 = pos[1];
      pick.z1 = pos[2];
      const E = Math.max(5, sampleSns(r));
      ev.push({ t: pick.te + REAL_FLIGHT_US, tv: pick.te + FLIGHT_US, E, pos, bg: false, n: Math.max(2, poisson(r, E)) });
      if (r() < 0.8) {
        const tb = r() * T_MAX;
        ev.push({ t: tb, tv: tb, E: 6 + r() * 5, pos: where(), bg: true, n: 5 });
      }
      ev.sort((a, b) => a.tv - b.tv);
      return { nu, ev };
    };
    /** Counts per 0.5 us bin for many pulses: signal (curves of the timing inset) + flat background; beam off: background only. */
    const NB = 24;
    const makeHist = (seed: number) => {
      const r = mulberry32(seed * 104729 + 5);
      const shape = Array.from({ length: NB }, (_, i) => {
        const a = (i / NB) * T_MAX;
        let s = 0;
        for (let k = 0; k < 10; k++) {
          const t = a + ((k + 0.5) / 10) * (T_MAX / NB);
          s += promptAt(t) + delayedAt(t);
        }
        return s;
      });
      const tot = shape.reduce((u, v) => u + v, 0);
      const sig = shape.map((v) => (v / tot) * 330);
      const bgMean = 22;
      return {
        on: sig.map((s) => poisson(r, s + bgMean)),
        off: sig.map(() => poisson(r, bgMean)),
        bg: bgMean,
      };
    };
    let seedN = 1;
    let pulse = makePulse(seedN);
    let hist = makeHist(seedN);
    // fog events: position, energy, time fraction, drawn from the two spectra (they cannot be told apart)
    const fogRnd = mulberry32(88);
    const NFOG = 150;
    const fogEv = Array.from({ length: NFOG }, (_, i) => {
      const nuLike = i % 2 === 0;
      const rr = 0.55 * Math.sqrt(fogRnd());
      const ph = fogRnd() * Math.PI * 2;
      return { t: fogRnd(), E: nuLike ? sampleFogNu(fogRnd) : sampleFogDm(fogRnd), pos: [rr * Math.cos(ph), (fogRnd() - 0.5) * 1.3, rr * Math.sin(ph)] as V3 };
    });
    let nFog = 60;

    // ---------- scene ----------
    let state: St = 'goal';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let beam: 'on' | 'off' = 'on';
    const lv: Lv = { ...TG.goal };
    const reg: Region = { cx: 0, cy: 0, k: 1 };
    let regInit = false;
    let ov: ReturnType<typeof createOverlay>;
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, {
      pose: { az: 0.25, polar: 1.2, radius: 40, target: [11, 0.5, 0] },
      autoRotate: 0.03,
      tick: (dt) => tickFn(dt),
    });
    const { scene, c } = st;
    const nrw = () => st.size.w < 520;
    const split = () => st.size.w >= 720;
    ov = createOverlay(ctx);
    const og = ov.g;
    const mix = (k: number) => c.mix(k);

    const lineMat = (col: THREE.Color, op = 1) => new THREE.LineBasicMaterial({ color: col, transparent: op < 1, opacity: op });
    const fillMat = (col: THREE.Color, op: number) => new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide });
    const boxEdges = (hx: number, hy: number, hz: number, mat: THREE.Material) => new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2 * hx, 2 * hy, 2 * hz)), mat);
    const boxFill = (hx: number, hy: number, hz: number, mat: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(2 * hx, 2 * hy, 2 * hz), mat);
    const addBox = (g: THREE.Group, hx: number, hy: number, hz: number, edge: THREE.Material, fill?: THREE.Material, at: V3 = [0, 0, 0]) => {
      const e = boxEdges(hx, hy, hz, edge);
      e.position.set(...at);
      g.add(e);
      if (fill) {
        const f = boxFill(hx, hy, hz, fill);
        f.position.set(...at);
        g.add(f);
      }
    };
    const shieldMats: { m: THREE.Material & { opacity: number }; base: number }[] = [];
    const sm = <M extends THREE.Material & { opacity: number }>(m: M, base: number): M => {
      m.transparent = true;
      m.opacity = base;
      shieldMats.push({ m, base });
      return m;
    };

    // ===== site group =====
    const site = new THREE.Group();
    scene.add(site);
    // mercury target, its monolith, the wall to the alley, the alley
    const tgtMat = new THREE.MeshBasicMaterial({ color: c.accent });
    const tgt = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.5, 0.5), tgtMat);
    site.add(tgt);
    const mono = new THREE.Group();
    addBox(mono, 2.4, 2.4, 2.4, sm(lineMat(mix(0.4)), 0.6), sm(fillMat(mix(0.4), 0.05), 0.05), [-0.2, 0, 0]);
    site.add(mono);
    const wall = new THREE.Group();
    addBox(wall, 0.6, 1.5, 1.7, sm(lineMat(mix(0.4)), 0.6), sm(fillMat(mix(0.4), 0.07), 0.07), [2.8, 0, 0]);
    site.add(wall);
    const alley = new THREE.Group();
    addBox(alley, (ALLEY.x1 - ALLEY.x0) / 2, ALLEY.y, ALLEY.z, sm(lineMat(mix(0.3)), 0.7), undefined, [(ALLEY.x0 + ALLEY.x1) / 2, 0, 0]);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(ALLEY.x1 - ALLEY.x0, 2 * ALLEY.z), sm(fillMat(mix(0.4), 0.06), 0.06));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set((ALLEY.x0 + ALLEY.x1) / 2, -ALLEY.y, 0);
    alley.add(floor);
    site.add(alley);
    // proton beam line and the dimension line
    const beamLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-12, 0, 0), new THREE.Vector3(-0.6, 0, 0)]), new THREE.LineDashedMaterial({ color: c.accent, dashSize: 0.5, gapSize: 0.35 }));
    beamLine.computeLineDistances();
    site.add(beamLine);
    const dimMat = lineMat(mix(0.7));
    const dimPts: THREE.Vector3[] = [];
    const DY = -2.0;
    dimPts.push(new THREE.Vector3(0, DY, 0), new THREE.Vector3(BASE, DY, 0), new THREE.Vector3(0, DY - 0.2, 0), new THREE.Vector3(0, DY + 0.2, 0), new THREE.Vector3(BASE, DY - 0.2, 0), new THREE.Vector3(BASE, DY + 0.2, 0));
    const dimLine = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(dimPts), dimMat);
    site.add(dimLine);
    // crystal in its shielding
    const stack = new THREE.Group();
    stack.position.set(BASE, 0, 0);
    site.add(stack);
    addBox(stack, WATER.x, WATER.y, WATER.z, sm(lineMat(c.accent2), 0.55), sm(fillMat(c.accent2, dark ? 0.05 : 0.06), dark ? 0.05 : 0.06));
    addBox(stack, LEAD.x, LEAD.y, LEAD.z, sm(lineMat(mix(0.75)), 0.75), sm(fillMat(mix(0.6), 0.1), 0.1));
    addBox(stack, POLY.x, POLY.y, POLY.z, sm(lineMat(mix(0.45)), 0.7), sm(fillMat(mix(0.35), 0.08), 0.08));
    const cryMat = new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: 0.35, depthWrite: false });
    const cryBox = new THREE.Mesh(new THREE.BoxGeometry(CRY.x, CRY.y, CRY.z), cryMat);
    stack.add(cryBox);
    stack.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(CRY.x, CRY.y, CRY.z)), lineMat(c.accent)));
    const pmtMat = new THREE.MeshBasicMaterial({ color: mix(0.55) });
    const pmt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 20), pmtMat);
    pmt.position.set(0, CRY.y / 2 + 0.1, 0);
    stack.add(pmt);
    // neutrinos, protons, flashes
    const nuGeo = new THREE.SphereGeometry(1, 8, 6);
    const nuMesh = new THREE.InstancedMesh(nuGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), N_PROMPT + N_DELAYED);
    nuMesh.frustumCulled = false;
    nuMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    site.add(nuMesh);
    const colP = c.accent.clone();
    const colD = c.accent2.clone();
    const protons = new THREE.InstancedMesh(nuGeo, new THREE.MeshBasicMaterial({ color: c.accent }), 5);
    protons.frustumCulled = false;
    site.add(protons);
    const flashMat = new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.85 : 0.9, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending });
    const flashT = new THREE.Mesh(nuGeo, flashMat); // at the target
    const flashC = new THREE.Mesh(nuGeo, flashMat); // in the crystal
    site.add(flashT);
    stack.add(flashC);
    // recoil detail: the neutrino, the recoiling Cs nucleus, its arrow, the photons
    const recG = new THREE.Group();
    stack.add(recG);
    const recNuLine = new THREE.Line(new THREE.BufferGeometry(), new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.04, gapSize: 0.03 }));
    recG.add(recNuLine);
    const csDot = new THREE.Mesh(new THREE.SphereGeometry(0.012, 14, 10), new THREE.MeshBasicMaterial({ color: c.accent }));
    const csRing = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0012, 6, 24), new THREE.MeshBasicMaterial({ color: c.fg }));
    const csArrow = new THREE.Group();
    csArrow.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, 0.05, 6), new THREE.MeshBasicMaterial({ color: c.accent })));
    const csHead = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.014, 10), new THREE.MeshBasicMaterial({ color: c.accent }));
    csHead.position.y = 0.032;
    csArrow.add(csHead);
    recG.add(csDot, csRing, csArrow);
    const NPH_MAX = 24;
    const phGeo = new THREE.BufferGeometry();
    phGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NPH_MAX * 3), 3));
    const phPts = new THREE.Points(phGeo, new THREE.PointsMaterial({ color: c.accent2, size: 5, sizeAttenuation: false, transparent: true, opacity: 1, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending }));
    phPts.frustumCulled = false;
    recG.add(phPts);

    // ===== nucleus group (fm, scaled) =====
    const nucG = new THREE.Group();
    nucG.position.set(BASE, 0, 0);
    nucG.scale.setScalar(FM);
    scene.add(nucG);
    const nucRnd = mulberry32(133);
    const order = Array.from({ length: NNUC }, (_, i) => i).sort(() => nucRnd() - 0.5);
    const isN = new Set(order.slice(0, NN));
    const nucPos: V3[] = Array.from({ length: NNUC }, (_, i) => {
      const r = R_FM * Math.cbrt((i + 0.5) / NNUC);
      const cz = 1 - 2 * ((i * 0.6180339887 + 0.31) % 1);
      const sz = Math.sqrt(1 - cz * cz);
      const ph = i * 2.39996323;
      return [r * sz * Math.cos(ph), r * cz, r * sz * Math.sin(ph)];
    });
    const nucMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1.0, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), NNUC);
    nucMesh.frustumCulled = false;
    const nucCol = new THREE.Color();
    const m4 = new THREE.Matrix4();
    nucPos.forEach((p, i) => {
      m4.makeTranslation(p[0], p[1], p[2]);
      nucMesh.setMatrixAt(i, m4);
      nucMesh.setColorAt(i, nucCol.copy(isN.has(i) ? c.accent2 : mix(0.5)));
    });
    nucG.add(nucMesh);
    const arrMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.42, 1.5, 10), new THREE.MeshBasicMaterial({ color: c.fg }), NN);
    arrMesh.frustumCulled = false;
    {
      let k = 0;
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
      nucPos.forEach((p, i) => {
        if (!isN.has(i)) return;
        m4.compose(new THREE.Vector3(p[0] + 1.5, p[1], p[2]), q, new THREE.Vector3(1, 1, 1));
        arrMesh.setMatrixAt(k++, m4);
      });
    }
    nucG.add(arrMesh);
    const nucShell = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos((i / 64) * Math.PI * 2) * (R_FM + 1.3), Math.sin((i / 64) * Math.PI * 2) * (R_FM + 1.3), 0))), new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.8, gapSize: 0.7, transparent: true, opacity: 0.5 }));
    nucShell.computeLineDistances();
    nucG.add(nucShell);
    // neutrino wave: lambda = 41 fm, drawn under the nucleus, travelling to +x
    const LAM = 41;
    const WAVE_Y = -14;
    const NW = 320;
    const waveGeo = new THREE.BufferGeometry();
    waveGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NW * 3), 3));
    const wave = new THREE.Line(waveGeo, new THREE.LineBasicMaterial({ color: c.fg }));
    wave.frustumCulled = false;
    nucG.add(wave);
    const nucDimPts = [new THREE.Vector3(-LAM / 2, WAVE_Y - 11, 0), new THREE.Vector3(LAM / 2, WAVE_Y - 11, 0), new THREE.Vector3(-LAM / 2, WAVE_Y - 12.5, 0), new THREE.Vector3(-LAM / 2, WAVE_Y - 9.5, 0), new THREE.Vector3(LAM / 2, WAVE_Y - 12.5, 0), new THREE.Vector3(LAM / 2, WAVE_Y - 9.5, 0),
      new THREE.Vector3(-6, 10.5, 0), new THREE.Vector3(6, 10.5, 0), new THREE.Vector3(-6, 9, 0), new THREE.Vector3(-6, 12, 0), new THREE.Vector3(6, 9, 0), new THREE.Vector3(6, 12, 0)];
    nucG.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(nucDimPts), lineMat(mix(0.75))));
    nucG.visible = false;

    // ===== xenon group =====
    const xe = new THREE.Group();
    xe.position.set(BASE, 0, 0);
    scene.add(xe);
    const [XD, XH] = NU.XENONNT_TPC_M.value as readonly [number, number];
    const XR = XD / 2;
    const xeEdge = lineMat(c.accent);
    for (const sy of [-1, 1]) xe.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 64 }, (_, i) => new THREE.Vector3(Math.cos((i / 64) * Math.PI * 2) * XR, (sy * XH) / 2, Math.sin((i / 64) * Math.PI * 2) * XR))), xeEdge));
    const vpts: THREE.Vector3[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      vpts.push(new THREE.Vector3(Math.cos(a) * XR, -XH / 2, Math.sin(a) * XR), new THREE.Vector3(Math.cos(a) * XR, XH / 2, Math.sin(a) * XR));
    }
    xe.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(vpts), lineMat(c.accent, 0.35)));
    const xeBody = new THREE.Mesh(new THREE.CylinderGeometry(XR, XR, XH, 48, 1, true), fillMat(c.accent2, dark ? 0.05 : 0.07));
    xe.add(xeBody);
    // PMT arrays (hex grid, ~250 each drawn)
    const hex: V3[] = [];
    const PITCH = 0.078;
    for (let j = -10; j <= 10; j++)
      for (let i = -10; i <= 10; i++) {
        const x = (i + (j % 2 ? 0.5 : 0)) * PITCH;
        const z = j * PITCH * 0.866;
        if (Math.hypot(x, z) < XR - 0.04) hex.push([x, 0, z]);
      }
    const pmtArr = new THREE.InstancedMesh(new THREE.CircleGeometry(0.03, 10), new THREE.MeshBasicMaterial({ color: mix(0.45), side: THREE.DoubleSide }), hex.length * 2);
    pmtArr.frustumCulled = false;
    hex.forEach((p, i) => {
      for (const s of [0, 1]) {
        m4.compose(new THREE.Vector3(p[0], s ? -XH / 2 - 0.01 : XH / 2 + 0.01, p[2]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), new THREE.Vector3(1, 1, 1));
        pmtArr.setMatrixAt(2 * i + s, m4);
      }
    });
    xe.add(pmtArr);
    // 8B neutrinos crossing, and the flashes
    const sunDir = new THREE.Vector3(0.6, -0.75, 0.25).normalize();
    const nuPts: THREE.Vector3[] = [];
    [[-0.3, 0.1], [0.2, -0.2], [0.4, 0.3], [-0.5, -0.3], [0.0, 0.5]].forEach(([a, b]) => {
      const mid = new THREE.Vector3(a, b, a * 0.4);
      nuPts.push(mid.clone().addScaledVector(sunDir, -1.7), mid.clone().addScaledVector(sunDir, 1.7));
    });
    const xeNu = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(nuPts), new THREE.LineDashedMaterial({ color: c.fg, dashSize: 0.1, gapSize: 0.08, transparent: true, opacity: 0.55 }));
    xeNu.computeLineDistances();
    xe.add(xeNu);
    const fogMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: dark ? 0.85 : 0.9, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending }), NFOG);
    fogMesh.frustumCulled = false;
    fogMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    xe.add(fogMesh);
    xe.visible = false;

    // ---------- labels ----------
    const hud = st.hud;
    const A = (text: string, pos: V3, o: Parameters<typeof hud.anchor>[2] = {}) => hud.anchor(text, pos, o);
    const aBeam = A(L('pBeam'), [-8, 0.5, 0], { color: th.accent, dy: -6, align: 'center' });
    const aTgt = A(L('tgtHg'), [0, 0.45, 0], { color: th.accent, dy: -10, align: 'center' });
    const aMono = A(L('tgtShield'), [-0.2, -2.4, 1.2], { dy: 12, align: 'center' });
    const aAlley = A(L('alley'), [ALLEY.x0 + 6.5, ALLEY.y, ALLEY.z], { dy: -14, align: 'center' });
    const aBase = A(`≈ ${f0(BASE)} m`, [BASE / 2, DY, 0], { mono: true, dy: 12, align: 'center' });
    const aCry = A(L('csiStack'), [BASE, WATER.y, 0], { color: th.accent, dy: -14, align: 'center' });
    const aWater = A(L('layerWater'), [BASE + WATER.x, 0.74, WATER.z], { dx: 8, color: th.accent2 });
    const aLead = A(L('layerLead'), [BASE + LEAD.x, 0.3, LEAD.z], { dx: 8 });
    const aPoly = A(L('layerPoly'), [BASE + POLY.x, -0.2, POLY.z], { dx: 8 });
    const aCsi = A(`${L('csiShort')} ${f1(NU.COHERENT_CSI_MASS_KG.value as number)} kg`, [BASE + CRY.x / 2, -0.1, CRY.z / 2], { dx: 10, dy: 22, color: th.accent });
    const aPmt = A(L('pmtLbl'), [BASE + 0.05, CRY.y / 2 + 0.2, 0], { dx: 10, dy: -4 });
    const aLam = A('λ ≈ 41 fm', [BASE, (WAVE_Y - 11) * FM, 0], { mono: true, dy: 14, align: 'center' });
    const aNuc = A(nrw() ? '12 fm' : L('nucSize'), [BASE, 10.5 * FM, 0], { mono: true, dy: -14, align: 'center' });
    const aWave = A(L('wave'), [BASE - 30 * FM, (WAVE_Y + 4) * FM, 0], { dy: -8, align: 'center' });
    const aCs = A(L('csRecoil'), [BASE, 0, 0], { color: th.accent, dx: 12, dy: -12 });
    const aNuIn = A('ν', [BASE - 0.5, 0, 0], { dx: -6, dy: -10, align: 'right' });
    const aXe = A(L('xeLbl'), [BASE, XH / 2, 0], { dy: -16, align: 'center' });
    const aXeNu = A(L('solarNu'), [BASE - 0.9, 0.9, 0], { dx: -4, dy: -6, align: 'right', color: th.accent });
    const aXeSz = A(`${ctx.formatNumber(XD)} m × ${ctx.formatNumber(XH)} m`, [BASE + XR, -XH / 2, 0], { mono: true, dx: 8, dy: 8 });
    const hLegend = hud.fixed('left:14px;top:10px;line-height:1.6');
    hLegend.style.display = 'none';
    const hClock = hud.fixed('right:14px;top:10px;text-align:right', true);
    const hNote = hud.fixed('left:14px;opacity:.8;max-width:calc(100% - 28px);white-space:normal;line-height:1.35');
    hNote.style.bottom = '36px';
    const neutronsHtml = `<span style="color:${th.accent2}">●</span> ${NN} ${L('neutrons')}<br><span style="color:${ctx.theme.fg};opacity:.6">●</span> ${NP} ${L('protons')}<br><span style="font:11px var(--font-mono,monospace);color:${th.accent}">σ ∝ N²</span>`;

    // ---------- controls ----------
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const restart = () => {
      ts = ctx.reducedMotion ? 1e3 : 0;
      hNote.textContent = notes();
      tickFn(0);
      st.render();
    };
    const beamCtl = ui.choice(L('ctl.beam'), [{ value: 'on' as const, label: L('ctl.on') }, { value: 'off' as const, label: L('ctl.off') }], 'on', (v) => {
      beam = v;
      restart();
    });
    const pulseCtl = ui.button(L('ctl.newPulse'), () => {
      seedN++;
      pulse = makePulse(seedN);
      hist = makeHist(seedN);
      restart();
    });
    const expoCtl = ui.slider(L('ctl.exposure'), { min: 10, max: 150, step: 10, value: nFog, format: (v) => `${v} ${L('ctl.recoils')}` }, (v) => {
      nFog = v;
      restart();
    });
    const ctlFor = (s: St) => (s === 'target' || s === 'rate' ? [beamCtl, pulseCtl] : s === 'recoil' ? [pulseCtl] : s === 'fog' ? [expoCtl] : []);

    // ---------- layout ----------
    const insetH = (s: St) => (s === 'goal' ? (nrw() ? 195 : 185) : s === 'target' ? (nrw() ? 215 : 235) : s === 'recoil' ? (nrw() ? 125 : 135) : 0);
    const regionFor = (s: St): Region => {
      const W = st.size.w;
      const H = st.size.h;
      if (s === 'goal' || s === 'target' || s === 'recoil') return { cx: W / 2, cy: (H - insetH(s)) / 2, k: 1 };
      if (s === 'rate' || s === 'fog') return split() ? { cx: W * 0.2, cy: H / 2, k: 1 } : { cx: W / 2, cy: H * 0.15, k: 1 };
      return { cx: W / 2, cy: H / 2, k: 1 };
    };
    const poseFor = (s: St): OrbitPose => {
      const n = nrw();
      const sp = split();
      switch (s) {
        case 'goal':
          return { az: 0.25, polar: 1.2, radius: n ? 44 : 40, target: [11, 0.5, 0] };
        case 'target':
          return { az: 0.35, polar: 1.28, radius: n ? 42 : 34, target: [11, 0, 0] };
        case 'coherent':
          return { az: 0.15, polar: 1.42, radius: n ? 4.6 : 3.5, target: [BASE, 0, 0] };
        case 'recoil':
          return { az: 0.75, polar: 1.25, radius: n ? 1.9 : 1.55, target: [BASE, 0.06, 0] };
        case 'rate':
          return { az: 0.7, polar: 1.2, radius: sp ? 5.4 : n ? 8.6 : 7.4, target: [BASE, 0.05, 0] };
        case 'fog':
          return { az: 0.5, polar: 1.25, radius: sp ? 4.4 : n ? 6.4 : 5.6, target: [BASE, 0, 0] };
      }
    };
    const sizeKey = () => `${nrw() ? 'n' : split() ? 'w' : 'm'}`;
    let lastSizeKey = '';

    // ---------- per-frame 3D ----------
    const tmp = new THREE.Vector3();
    const tauNow = () => {
      if (state !== 'target' && state !== 'rate') return -1;
      if (ts >= 1e3) return state === 'target' ? 1.0 : (pulse.ev.find((e) => !e.bg)?.tv ?? 1) + 0.3; // the held frame: neutrinos in flight / the detection
      return ((ts - PRE) / DURP) * T_MAX;
    };
    const final = () => ts >= 1e3;
    const setNu = (tau: number) => {
      const on = beam === 'on' && tau > -0.5;
      pulse.nu.forEach((q, i) => {
        const f = (tau - q.te) / FLIGHT_US;
        const vis = on && f > 0 && f < 1;
        if (!vis) {
          m4.makeScale(0, 0, 0);
          nuMesh.setMatrixAt(i, m4);
          return;
        }
        const x = f * BASE;
        tmp.set(x, q.y0 + (q.y1 - q.y0) * f, q.z0 + (q.z1 - q.z0) * f);
        const sc = q.prompt ? 0.17 : 0.14;
        m4.makeScale(sc, sc, sc);
        m4.setPosition(tmp);
        nuMesh.setMatrixAt(i, m4);
        nuMesh.setColorAt(i, q.prompt ? colP : colD);
      });
      nuMesh.instanceMatrix.needsUpdate = true;
      if (nuMesh.instanceColor) nuMesh.instanceColor.needsUpdate = true;
    };
    const update3D = () => {
      const tau = tauNow();
      const onSite = state === 'goal' || state === 'target' || state === 'rate' || state === 'recoil';
      site.visible = onSite;
      nucG.visible = state === 'coherent';
      xe.visible = state === 'fog';
      const timed = state === 'target' || state === 'rate';
      // shielding fades out when we look at the bare crystal
      const shA = state === 'recoil' ? 0 : 1;
      shieldMats.forEach(({ m, base }) => (m.opacity = base * shA));
      stack.visible = onSite;
      alley.visible = state !== 'rate' && state !== 'recoil';
      dimLine.visible = state === 'goal' || state === 'target';
      mono.visible = state === 'goal' || state === 'target';
      wall.visible = mono.visible;
      tgt.visible = state === 'goal' || state === 'target';
      beamLine.visible = tgt.visible;
      // protons arrive, the target flashes
      const pu = clamp(ts / PRE);
      const showP = timed && beam === 'on' && ts < PRE && ts < 1e3;
      for (let i = 0; i < 5; i++) {
        const x = -12 + 11.4 * pu - i * 0.55;
        m4.makeScale(showP ? 0.13 : 0, showP ? 0.13 : 0, showP ? 0.13 : 0);
        m4.setPosition(x, 0, 0);
        protons.setMatrixAt(i, m4);
      }
      protons.instanceMatrix.needsUpdate = true;
      const tf = beam === 'on' && timed && tau >= 0 && tau < 1.4 ? 1 - tau / 1.4 : 0;
      flashT.visible = tf > 0.01 && state === 'target';
      flashT.scale.setScalar(0.35 + 1.3 * (1 - tf));
      setNu(timed ? tau : -1);
      // crystal flashes: the detections of this pulse
      let cf = 0;
      let cfPos: V3 = [0, 0, 0];
      if (timed)
        for (const e of pulse.ev)
          if ((e.bg || beam === 'on') && tau >= e.tv && tau < e.tv + 1.4) {
            const k = 1 - (tau - e.tv) / 1.4;
            if (k > cf) {
              cf = k;
              cfPos = e.pos;
            }
          }
      flashC.visible = cf > 0.01 && timed;
      flashC.scale.setScalar(0.04 + 0.1 * (1 - cf));
      flashC.position.set(...cfPos);
      // the flash material is shared by the target and crystal flashes
      flashMat.opacity = (dark ? 0.85 : 0.9) * Math.max(cf, tf);
      pmtMat.color.copy(mix(0.55)).lerp(c.accent2, cf > 0.01 ? cf : 0);
      cryMat.opacity = 0.2 + 0.35 * cf;
      // recoil sequence (seconds)
      recG.visible = state === 'recoil';
      if (state === 'recoil') updateRecoil();
      // nucleus
      if (state === 'coherent') updateNucleus();
      // xenon
      if (state === 'fog') updateFog();
      // labels
      const atTarget = state === 'target' || state === 'goal';
      aBeam.alpha = aTgt.alpha = aAlley.alpha = aBase.alpha = atTarget ? 0.95 : 0;
      aMono.alpha = atTarget && !nrw() ? 0.9 : 0;
      aCry.alpha = atTarget ? 0.95 : 0;
      const rateOrRec = state === 'rate';
      aWater.alpha = aLead.alpha = aPoly.alpha = rateOrRec ? 0.95 : 0;
      aCsi.alpha = rateOrRec || state === 'recoil' ? 0.95 : 0;
      aPmt.alpha = state === 'recoil' ? 0.95 : 0;
      const co = state === 'coherent' ? 0.95 : 0;
      aLam.alpha = aNuc.alpha = aWave.alpha = co;
      aCs.alpha = state === 'recoil' ? clamp((ts - 2.3) / 0.5) : 0;
      aNuIn.alpha = state === 'recoil' ? 0.95 : 0;
      aXe.alpha = aXeSz.alpha = state === 'fog' ? 0.95 : 0;
      aXeNu.alpha = state === 'fog' && !nrw() ? 0.95 : 0;
      hLegend.style.display = state === 'coherent' ? 'block' : 'none';
      hClock.textContent = timed ? `t = ${f1(Math.max(0, Math.min(T_MAX, tau)))} µs` : '';
    };
    // the recoil timeline: neutrino arrives, the nucleus is nudged, the crystal flashes photons that reach the PMT
    const updateRecoil = () => {
      const e = pulse.ev.find((q) => !q.bg) ?? pulse.ev[0];
      const v = new THREE.Vector3(...e.pos);
      const tNu = clamp(ts / 1.6);
      const from = new THREE.Vector3(-0.85, v.y + 0.04, v.z);
      const head = from.clone().lerp(v, tNu);
      recNuLine.geometry.dispose();
      recNuLine.geometry = new THREE.BufferGeometry().setFromPoints([from, head]);
      recNuLine.computeLineDistances();
      const u = smooth(1.6, 2.6, ts);
      csDot.position.copy(v).add(new THREE.Vector3(0.004 * u, 0.0012 * u, 0));
      csRing.position.copy(v);
      csArrow.visible = u > 0.02;
      csArrow.position.copy(v).add(new THREE.Vector3(0.03 * u, 0.0085 * u, 0));
      csArrow.rotation.z = -Math.PI / 2 + 0.28;
      csArrow.scale.setScalar(Math.max(0.01, u));
      // photons: e.n of them, from the vertex to the PMT face, one after the other
      const pa = phGeo.getAttribute('position') as THREE.BufferAttribute;
      const nPh = Math.min(NPH_MAX, e.n);
      const rr = mulberry32(e.n * 31 + 7);
      for (let i = 0; i < NPH_MAX; i++) {
        if (i >= nPh) {
          pa.setXYZ(i, 0, -9, 0);
          continue;
        }
        const f = clamp((ts - 2.4 - i * 0.12) / 1.3);
        const wob = (rr() - 0.5) * 0.05;
        const tx = wob;
        const tz = (rr() - 0.5) * 0.05;
        if (f <= 0) pa.setXYZ(i, 0, -9, 0);
        else pa.setXYZ(i, v.x + (tx - v.x) * f, v.y + (CRY.y / 2 - v.y) * f, v.z + (tz - v.z) * f);
      }
      pa.needsUpdate = true;
      const hitP = clamp((ts - 3.6 - nPh * 0.04) / 0.4);
      pmtMat.color.copy(mix(0.55)).lerp(c.accent2, hitP * (1 - clamp((ts - 5.2) / 1)));
      aCs.pos = [BASE + v.x, v.y, v.z];
      aNuIn.pos = [BASE - 0.85, v.y + 0.04, v.z];
    };
    const updateNucleus = () => {
      const phase = final() ? 0.6 : (performance.now() / 1000) * 2.2;
      const disp = 1.3 * Math.sin(phase * 2); // fm, the same for every nucleon: the nucleus moves as a whole
      nucMesh.position.x = arrMesh.position.x = nucShell.position.x = disp;
      const pa = waveGeo.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < NW; i++) {
        const x = -60 + (120 * i) / (NW - 1);
        pa.setXYZ(i, x, WAVE_Y + 4.5 * Math.sin(((2 * Math.PI) / LAM) * x - phase * 2), 0);
      }
      pa.needsUpdate = true;
    };
    const updateFog = () => {
      const prog = ts >= 1e3 ? 2 : ts / DUR_FOG;
      for (let i = 0; i < NFOG; i++) {
        const e = fogEv[i];
        const age = (prog - e.t * 0.85) * DUR_FOG;
        const vis = i < nFog && age >= 0 && age < 1.2;
        const sc = vis ? 0.05 * (1 - age / 1.2) + 0.012 : 0;
        // the last events stay as small dots so the final frame shows them
        const rest = i < nFog && age >= 1.2 ? 0.012 : 0;
        const s = Math.max(sc, rest);
        m4.makeScale(s, s, s);
        m4.setPosition(e.pos[0], e.pos[1], e.pos[2]);
        fogMesh.setMatrixAt(i, m4);
      }
      fogMesh.instanceMatrix.needsUpdate = true;
    };

    // ---------- overlay (insets) ----------
    const text = (s: string, x: number, y: number, o: { align?: CanvasTextAlign; color?: string; alpha?: number; mono?: boolean } = {}) => txt(og, s, x, y, { color: o.color ?? th.fg, align: o.align, alpha: o.alpha, mono: o.mono });
    const drawGoal = (a: number) => {
      const W = st.size.w;
      const H = st.size.h;
      const nar = nrw();
      const x0 = 40;
      const x1 = W - 40;
      const y = H - (nar ? 100 : 92);
      const TX = (yr: number) => x0 + ((x1 - x0) * (yr - 1970)) / 50;
      const fin = ts >= 1e3;
      const grow = fin ? 1 : smooth(0, 3, ts);
      line(og, x0, y, x0 + (x1 - x0) * grow, y, th.fg, 1, 0.6 * a);
      [1970, 1980, 1990, 2000, 2010, 2020].forEach((yr) => {
        line(og, TX(yr), y, TX(yr), y + 5, th.fg, 1, 0.6 * a);
        text(String(yr), TX(yr), y + 18, { mono: true, align: 'center', alpha: 0.7 * a });
      });
      const k1 = smooth(0.2, 0.6, fin ? 9 : ts / 3);
      const k2 = fin ? 1 : smooth(1.1, 2.5, ts);
      line(og, TX(1974), y, TX(1974), y - 60, th.accent2, 1.2, a * k1);
      dot(og, TX(1974), y, 4, th.accent2, a * k1);
      text('1974', TX(1974), y - 74, { mono: true, color: th.accent2, alpha: a * k1 });
      text(L('predicted'), TX(1974), y - 92, { alpha: a * k1 });
      line(og, TX(2017), y, TX(2017), y - 60, th.accent, 1.6, a * k2);
      dot(og, TX(2017), y, 4.5, th.accent, a * k2);
      text('2017', TX(2017), y - 74, { mono: true, color: th.accent, align: 'right', alpha: a * k2 });
      text(L('observed'), TX(2017), y - 92, { align: 'right', alpha: a * k2 });
      text(L('sns'), TX(2017), y + (nar ? 70 : 52), { align: 'right', alpha: 0.85 * a * k2 });
      og.save();
      og.globalAlpha = a * k2;
      dim(og, TX(1974), y + 36, TX(2017), y + 36, `43 ${L('years')}`, th.fg, 0.7, true, -14);
      og.restore();
    };
    const drawTarget = (a: number) => {
      const W = st.size.w;
      const H = st.size.h;
      const nar = nrw();
      const ih = insetH('target');
      const R: Rect = { x: 52, y: H - ih + 26, w: W - 82, h: Math.max(60, ih - 26 - (nar ? 52 : 64)) };
      const p = plot(og, ctx, R, { min: 0, max: T_MAX, label: L('timeAxis'), ticks: [0, 2, 4, 6, 8, 10, 12].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 1.15, label: L('flux'), ticks: [] });
      og.save();
      og.globalAlpha = a;
      p.axes();
      const pts = (f: (t: number) => number) => Array.from({ length: 241 }, (_, i) => [(i / 240) * T_MAX, f((i / 240) * T_MAX)] as [number, number]);
      const on = beam === 'on';
      p.path(pts(promptAt), { color: th.accent, width: 1.8, alpha: on ? 1 : 0.3 });
      p.path(pts(delayedAt), { color: th.accent2, width: 1.5, alpha: on ? 1 : 0.3 });
      p.text(1.2, 1.0, L('prompt'), { align: 'left', color: th.accent, alpha: on ? 0.9 : 0.4 });
      p.text(3.2, 0.66, L('delayed'), { align: 'left', color: th.accent2, alpha: on ? 0.9 : 0.4 });
      const tau = clamp(tauNow(), 0, T_MAX);
      if (tauNow() > -0.2 && !final()) p.vline(tau, { color: th.fg, dash: [3, 3], alpha: 0.7 });
      if (!on) p.text(6, 0.3, L('offNote'), { align: 'left', alpha: 0.9 });
      og.restore();
      if (!nar) text(L('pulses'), R.x + R.w, R.y + R.h + 50, { align: 'right', alpha: 0.85 * a });
      void W;
    };
    const drawRecoil = (a: number) => {
      const W = st.size.w;
      const H = st.size.h;
      const nar = nrw();
      const ih = insetH('recoil');
      const cxs = nar ? 14 : 24;
      const cw = W - cxs - (nar ? 26 : 56);
      const E0 = 1e-3;
      const E1 = 100; // MeV
      const EX = (e: number) => cxs + ((Math.log10(e) - Math.log10(E0)) / (Math.log10(E1) - Math.log10(E0))) * cw;
      const rowH = nar ? 20 : 26;
      const gy = H - ih + (nar ? 30 : 34);
      const k = ts >= 1e3 ? 1 : smooth(0.6, 3, ts);
      [1e-3, 1e-2, 1e-1, 1, 10, 100].forEach((e, i) => {
        if (nar && i % 2 === 1) return;
        line(og, EX(e), gy + 3 * rowH - 6, EX(e), gy + 3 * rowH - 2, th.fg, 1, 0.6 * a);
        text(['1 keV', '10 keV', '100 keV', '1 MeV', '10 MeV', '100 MeV'][i], EX(e), gy + 3 * rowH + 8, { mono: true, align: 'center', alpha: 0.65 * a });
      });
      line(og, cxs, gy + 3 * rowH - 6, cxs + cw, gy + 3 * rowH - 6, th.fg, 1, 0.45 * a);
      const bar = (e0: number, e1: number, row: number, col: string, label: string) => {
        const xa = EX(e0);
        const xb = xa + (EX(e1) - xa) * k;
        og.save();
        og.globalAlpha = 0.85 * a;
        og.fillStyle = col;
        og.fillRect(xa, gy + row * rowH, Math.max(2, xb - xa), 10);
        og.restore();
        text(label, xa, gy + row * rowH - 8, { alpha: 0.95 * a });
      };
      bar(E0, 30, 0, th.fg, L('nuEnergy'));
      bar(1e-3, 1e-2, 1.8, th.accent, L('recoilEnergy'));
      text(L('ratio'), cxs + cw, gy - 18, { align: 'right', alpha: 0.8 * a * k });
    };
    const rateRects = (): [Rect, Rect] => {
      const W = st.size.w;
      const H = st.size.h;
      if (split()) {
        const x0 = W * 0.42 + 48;
        const w = W - x0 - 26;
        const hh = (H - 40) / 2 - 62;
        return [
          { x: x0, y: 34, w, h: hh },
          { x: x0, y: 34 + hh + 96, w, h: hh },
        ];
      }
      const y0 = H * 0.3 + 4;
      const slot = (H - y0) / 2;
      const hh = slot - (nrw() ? 72 : 62);
      return [
        { x: 44, y: y0 + 22, w: W - 62, h: hh },
        { x: 44, y: y0 + slot + 22, w: W - 62, h: hh },
      ];
    };
    const drawRate = (a: number) => {
      const [R1, R2] = rateRects();
      const nar = nrw();
      // (1) counts against the time after the pulse: beam on, and the beam-off background
      const maxC = Math.max(...hist.on) * 1.15;
      const p1 = plot(og, ctx, R1, { min: 0, max: T_MAX, label: L('timeAxis'), ticks: [0, 2, 4, 6, 8, 10, 12].map((v) => ({ v, label: String(v) })) }, { min: 0, max: maxC, label: L('countsAxis'), ticks: [] });
      og.save();
      og.globalAlpha = a;
      p1.axes();
      const on = beam === 'on';
      const grow = ts >= 1e3 ? 1 : smooth(0.2, 2.4, ts);
      const data = on ? hist.on : hist.off;
      for (let i = 0; i < NB; i++) {
        const x0 = p1.X((i / NB) * T_MAX) + 1;
        const x1 = p1.X(((i + 1) / NB) * T_MAX) - 1;
        const v = data[i] * grow;
        og.save();
        og.globalAlpha = (on ? 0.6 : 0.3) * a;
        og.fillStyle = on ? th.accent : th.fg;
        og.fillRect(x0, p1.Y(v), x1 - x0, p1.Y(0) - p1.Y(v));
        og.restore();
      }
      p1.hline(hist.bg, { color: th.fg, dash: [4, 4], alpha: 0.7 });
      p1.text(T_MAX, hist.bg + maxC * 0.07, L('bgLbl'), { align: 'right', alpha: 0.85 });
      p1.text(T_MAX * 0.5, maxC * 0.9, on ? (nar ? L('onNoteS') : L('onNote')) : nar ? L('offNoteS') : L('offNote'), { align: 'left', color: on ? th.accent : th.fg, alpha: 0.95 });
      // this pulse's own counts, as ticks under the axis
      const tau = tauNow();
      pulse.ev.forEach((e) => {
        if ((!on && !e.bg) || tau < e.tv) return;
        const x = p1.X(e.t);
        line(og, x, R1.y + R1.h, x, R1.y + R1.h - 14, th.accent2, 2, a);
        dot(og, x, R1.y + R1.h - 17, 2.6, th.accent2, a);
      });
      if (tau > -0.2 && !final()) p1.vline(clamp(tau, 0, T_MAX), { color: th.fg, dash: [3, 3], alpha: 0.5 });
      og.restore();
      // (2) the recoil-energy spectrum (as before)
      const p2 = plot(og, ctx, R2, { min: 0, max: 40, label: L('tAxis'), ticks: [0, 10, 20, 30, 40].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 1.1, label: L('events'), ticks: [] });
      og.save();
      og.globalAlpha = a;
      p2.axes();
      p2.curve((x) => sns(Math.max(0.3, x)) / sNorm, { color: th.fg, dash: [4, 4], width: 1, alpha: 0.55 }, 160);
      const bw = 2;
      for (let e = 0; e < 40; e += bw) {
        const v = ((sns(e + bw / 2) * eff(e + bw / 2)) / sNorm) * grow;
        const x0 = p2.X(e) + 1;
        const x1 = p2.X(e + bw) - 1;
        og.save();
        og.globalAlpha = 0.6 * a;
        og.fillStyle = th.accent;
        og.fillRect(x0, p2.Y(v), x1 - x0, p2.Y(0) - p2.Y(v));
        og.restore();
      }
      p2.vline(5, { color: th.fg, dash: [3, 3], alpha: 0.7 });
      p2.text(5.6, 1.02, L('threshold'), { align: 'left' });
      p2.text(13, 0.5, L('theory'), { align: 'left', alpha: 0.8 });
      p2.text(13, 0.38, L('detected'), { align: 'left', color: th.accent });
      // this pulse's recoil on the energy axis
      const ev1 = pulse.ev.find((e) => !e.bg);
      if (ev1 && on && tau >= ev1.tv) {
        const x = p2.X(ev1.E);
        line(og, x, R2.y + R2.h, x, R2.y + R2.h - 14, th.accent2, 2, a);
        dot(og, x, R2.y + R2.h - 17, 2.6, th.accent2, a);
      }
      og.restore();
    };
    const drawFog = (a: number) => {
      const W = st.size.w;
      const H = st.size.h;
      const nar = nrw();
      const R: Rect = split() ? { x: W * 0.42 + 48, y: 44, w: W * 0.58 - 74, h: H - 130 } : { x: 52, y: H * 0.3 + 40, w: Math.max(100, W - 80), h: H * 0.7 - 120 };
      const p = plot(og, ctx, R, { min: 0.1, max: 10, log: true, label: L('tAxisLog'), ticks: [0.1, 1, 10].map((v) => ({ v, label: String(v) })) }, { min: 0, max: 1.15, label: L('rateRel'), ticks: [] });
      og.save();
      og.globalAlpha = a;
      p.axes();
      const nu = (x: number) => fogNu(x) / fogNuMax;
      const dm = (x: number) => fogDm(x) / fogDmMax;
      p.band(() => 0, (x) => Math.min(nu(x), dm(x)), th.accent2, 0.22, 700);
      p.curve(nu, { color: th.accent, width: 1.8 }, 200);
      p.curve(dm, { color: th.fg, width: 1.5, dash: [5, 4] }, 200);
      p.text(1.3, 1.05, L('solarNu'), { align: 'left', color: th.accent });
      p.text(1.3, 0.92, nar ? L('dmLikeS') : L('dmLike'), { align: 'left' });
      p.text(0.14, 0.3, L('fog'), { align: 'left', color: th.accent2 });
      // the recoils seen so far, one tick each: they all look alike
      const prog = ts >= 1e3 ? 2 : ts / DUR_FOG;
      for (let i = 0; i < nFog; i++) {
        const e = fogEv[i];
        if (prog < e.t * 0.85) continue;
        const x = p.X(e.E);
        line(og, x, R.y + R.h, x, R.y + R.h - 12, th.accent2, 1.4, 0.8 * a);
      }
      og.restore();
      text(L('sameSignal'), R.x + R.w, R.y + R.h + 50, { align: 'right', alpha: 0.85 * a });
    };

    const overlay = () => {
      ov.begin(st.size.w, st.size.h);
      if (lv.goal > 0.01) drawGoal(lv.goal);
      if (lv.target > 0.01) drawTarget(lv.target);
      if (lv.rec > 0.01) drawRecoil(lv.rec);
      if (lv.rate > 0.01) drawRate(lv.rate);
      if (lv.fog > 0.01) drawFog(lv.fog);
    };

    // ---------- loop ----------
    /** The caption: top-left over the 3D picture when the inset is at the bottom; beside / under the plots otherwise. */
    const placeNote = () => {
      const bar = ctlFor(state).length > 0;
      const narrowBar = bar && st.size.w < 600;
      const topNote = state === 'goal' || state === 'target' || state === 'recoil';
      const s = hNote.style;
      if (topNote) {
        s.top = narrowBar ? '66px' : '10px';
        s.bottom = '';
        s.maxWidth = state === 'target' ? 'calc(100% - 170px)' : 'calc(100% - 28px)';
      } else if ((state === 'rate' || state === 'fog') && !split()) {
        s.top = '';
        s.bottom = '6px';
        s.maxWidth = 'calc(100% - 28px)';
      } else {
        s.top = '';
        s.bottom = bar && st.size.w >= 600 ? '54px' : '36px';
        s.maxWidth = state === 'rate' || state === 'fog' ? '36%' : 'calc(100% - 28px)';
      }
    };
    const dur = () => (state === 'target' || state === 'rate' ? PRE + DURP + 1.5 : state === 'recoil' ? DUR_REC : state === 'fog' ? DUR_FOG + 1.5 : state === 'goal' ? 3.2 : 0);
    tickFn = (dt) => {
      ts = ctx.reducedMotion ? 1e3 : ts + dt;
      let moving = false;
      const tg = TG[state];
      for (const k of Object.keys(tg) as (keyof Lv)[]) {
        lv[k] = approach(lv[k], tg[k], dt, 0.3);
        if (Math.abs(lv[k] - tg[k]) > 1e-3) moving = true;
        else lv[k] = tg[k];
      }
      const rt = regionFor(state);
      if (!regInit || dt <= 0) {
        Object.assign(reg, rt);
        regInit = true;
      } else {
        reg.cx = approach(reg.cx, rt.cx, dt, 0.35);
        reg.cy = approach(reg.cy, rt.cy, dt, 0.35);
        if (Math.abs(reg.cx - rt.cx) + Math.abs(reg.cy - rt.cy) > 0.5) moving = true;
        else Object.assign(reg, rt);
      }
      viewRegion(st.camera, st.size.w, st.size.h, reg);
      update3D();
      overlay();
      placeNote();
      return moving || ts < dur() || state === 'coherent';
    };

    const notes = (): string => {
      switch (state) {
        case 'target':
          return beam === 'on' ? `${L('flightNote').replace('{x}', ctx.formatNumber(REAL_FLIGHT_US, { maximumFractionDigits: 2 }))}` : L('offNote3d');
        case 'rate':
          return `${L('layerNote')} ${L('oneNote')}`;
        case 'recoil':
          return L('recoilNote');
        case 'coherent':
          return L('cohNote');
        case 'fog':
          return L('xeNote');
        case 'goal':
          return L('siteNote');
      }
    };
    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      beam = 'on';
      beamCtl.set('on');
      ui.only(ctlFor(s));
      hLegend.innerHTML = s === 'coherent' ? neutronsHtml : '';
      hNote.textContent = notes();
      lastSizeKey = sizeKey();
      st.orbit.goTo(poseFor(s), immediate);
      if (immediate) regInit = false;
      tickFn(immediate ? 0 : 1e-4);
      st.render();
      st.wake();
    };
    apply('goal', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        if (lastSizeKey !== sizeKey()) {
          lastSizeKey = sizeKey();
          st.orbit.goTo(poseFor(state), true);
        }
        aNuc.el.textContent = nrw() ? '12 fm' : L('nucSize');
        regInit = false;
        tickFn(0);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        ov.dispose();
        [nuMesh, protons, nucMesh, arrMesh, pmtArr, fogMesh].forEach((m) => m.dispose());
        st.dispose();
      },
    };
  },
};
export default mod;
void arrow;
void ring;
