/**
 * hi.lamps — LAMPS (Large Acceptance Multi-Purpose Spectrometer) at RAON, IBS, Korea, as one rotatable 3D figure
 * (wave 12, track W12-lamps). Index-only explainer. LAMPS is BUILT BUT HAS NOT RUN WITH BEAM (as of 2026): the high-energy
 * linac SCL2 it needs is not built, so every event in this figure is a simulation of the design (said in the badge).
 *
 * States: goal (the whole setup in its hall; inset: symmetry energy vs density, soft / stiff, schematic) → collision (zoom
 * from the setup into the target; a nucleus–nucleus collision drawn in the centre-of-mass frame, femtometres, as a separate
 * group in place of the target: approach, compression, expansion with nucleons, light fragments and pions) → tpc (the
 * opened solenoid: tracks curl in the field; ionisation electrons drift along −z to the pad plane at the upstream end; pads
 * light, colour = arrival time = the third coordinate) → pid (tracks coloured by particle type; inset dE/dx vs p/Z filling
 * with events) → neutrons (neutrons leave no track: dashed paths to the neutron detector array, bars light in time order;
 * veto bars catch charged particles; inset: speed from time of flight) → ratios (system and soft / stiff ILLUSTRATIVE model;
 * the event's neutron and pion numbers follow the model; inset: n/p and π⁻/π⁺ bars) → status (the magnet closed; what the
 * detector really sees today: cosmic muons, straight, without field).
 *
 * Geometry: _hi12l-geo.ts (G, buildLamps; contract docs/research/w12-lamps-geo-contract.md). Physics: _hi12l-phys.ts
 * (schematic emission, helices, drift, Bethe–Bloch shape, illustrative ratio model). Numbers printed in text/HUD come only
 * from the LAMPS block in src/data/heavy-ion.ts (fact sheet docs/research/w12-lamps.md); while a value is missing there,
 * the label is shown without it.
 * Drawn schematically (HUD notes): event multiplicities and spectra; no energy loss or scattering; electron clouds are
 * points; nuclei in the collision view are enlarged about 10¹² times and not to scale with the detector.
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { clamp, mulberry32 } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { plot } from '../shared/plot';
import { mathFontsReady, measureRich, splitWords } from '../shared/math-label';
import * as HID from '../../data/heavy-ion';
import { createCamTween, createOverlay, createFader, otext, panel, instSpheres, setInst, sstep, v3, type Fader } from '../neutrinos/_n7a-common';
import { trackLines, scaleBar, fmtLen, viridisFor, pxPerMetre, type TrackPath } from './_hi7-common';
import { G, buildLamps } from './_hi12l-geo';
import { makeEvent, cosmic, neutronSpeeds, ratios, esym, dedx, betaOfBeam, SPECIES, C_M_NS, type LampsEvent, type Model, type Sp, type Indexers } from './_hi12l-phys';

const STATES = ['goal', 'collision', 'tpc', 'pid', 'neutrons', 'ratios', 'status'] as const;
type St = (typeof STATES)[number];
type Sys = 'rich' | 'poor';

// ------------------------------------------------------------------------------------------------ sourced values (or none)
type DV = { value: number | readonly number[] };
const LD = ((HID as unknown as Record<string, unknown>).LAMPS ?? {}) as Record<string, DV | undefined>;
const dnum = (k: string, i = 0): number | undefined => {
  const v = LD[k]?.value;
  if (v === undefined) return undefined;
  return typeof v === 'number' ? v : v[i];
};
// shape only (placeholders until the data block exists; never printed unless dnum() returns them)
const B_T = dnum('LAMPS_SOLENOID_T') ?? 1;
const EBEAM = dnum('LAMPS_BEAM_MAX_MEV_U') ?? 250;
const TRES = (dnum('LAMPS_NDA_TIME_RES_PS') ?? 309) / 1000 / 2.355;
const NZ_LIST = LD.LAMPS_SYSTEMS_NZ?.value as readonly number[] | undefined;
const NZ: Record<Sys, number> = { poor: NZ_LIST?.[0] ?? 1.18, rich: NZ_LIST?.[3] ?? 1.56 };
const NUC: Record<Sys, [number, number, number, number]> = { rich: [132, 50, 124, 50], poor: [106, 50, 112, 50] }; // A, Z projectile; A, Z target
const FM = 0.003; // metres per femtometre in the collision view

const mod: SceneModule = {
  states: STATES,
  lightReady: true,
  async mount(ctx) {
    await mathFontsReady();
    const th = ctx.theme;
    const dark = th.mode === 'dark';
    const L = (k: string) => ctx.label(k);
    const f0 = (v: number) => ctx.formatNumber(v, { maximumFractionDigits: 0 });
    const f2 = (v: number) => ctx.formatNumber(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const reduced = ctx.reducedMotion;
    const q = Math.max(0.4, Math.min(1, ctx.quality));
    const vir = viridisFor(dark);

    let state: St = 'goal';
    let ts = 1e3;
    let tw = 0;
    let sys: Sys = 'rich';
    let model: Model = 'stiff';
    let seed = 7;
    let cosSeed = 3;
    let tickFn: (dt: number) => boolean = () => false;
    const st = await createStage3D(ctx, THREE, { pose: { az: 1.1, polar: 1.1, radius: 14, target: [0, 0, 2] }, fov: 32, autoRotate: 0, tick: (dt) => tickFn(dt) });
    const { scene, c, hud } = st;
    const cam = createCamTween(st, reduced);
    const ov = createOverlay(ctx);
    const narrow = () => st.size.w < 560;

    // =========================================================== detector
    const geo = buildLamps(THREE, c, dark, ctx.quality);
    scene.add(geo.group);
    const PARTS = ['magnetFar', 'magnetNear', 'tpc', 'padPlane', 'tof', 'beamline', 'nda'] as const;
    type Part = (typeof PARTS)[number];
    const fad = {} as Record<Part, Fader>;
    const cur = {} as Record<Part, number>;
    for (const k of PARTS) {
      fad[k] = createFader(geo.parts[k]);
      fad[k].add(geo.parts[k]);
      cur[k] = 1;
    }
    const VIS: Record<St, Record<Part, number>> = {
      goal: { magnetNear: 1, magnetFar: 1, tpc: 0.3, padPlane: 0.3, tof: 0.3, beamline: 1, nda: 1 },
      collision: { magnetNear: 0, magnetFar: 0.3, tpc: 0.15, padPlane: 0, tof: 0, beamline: 0.6, nda: 0.2 },
      tpc: { magnetNear: 0, magnetFar: 0.5, tpc: 1, padPlane: 1, tof: 0.6, beamline: 0.6, nda: 0 },
      pid: { magnetNear: 0, magnetFar: 0.4, tpc: 0.8, padPlane: 1, tof: 0.4, beamline: 0.4, nda: 0 },
      neutrons: { magnetNear: 0.4, magnetFar: 1, tpc: 0.3, padPlane: 0.2, tof: 0.6, beamline: 0.6, nda: 1 },
      ratios: { magnetNear: 0.6, magnetFar: 1, tpc: 0.6, padPlane: 0.6, tof: 0.6, beamline: 1, nda: 1 },
      status: { magnetNear: 0.35, magnetFar: 1, tpc: 1, padPlane: 1, tof: 1, beamline: 1, nda: 1 },
    };
    const rest = c.mix(dark ? 0.3 : 0.22);
    const N = G.nda;
    const ndaAxis: V3 = [Math.sin(N.angle), 0, Math.cos(N.angle)];
    const ndaC: V3 = v3.mul(ndaAxis, N.dist + (N.layers * N.bar) / 2);
    const T = G.tpc;
    const tpcC: V3 = [0, 0, (T.z0 + T.z1) / 2];
    const idx: Indexers = { tof: (p) => geo.tofBars.index(p), nda: (p) => geo.ndaBars.index(p), veto: (p) => geo.veto.index(p) };

    // =========================================================== beam ions (goal)
    const NB = 6;
    const beamDots = instSpheres(THREE, NB, 0.025, c.accent, 1, 8);
    scene.add(beamDots);

    // =========================================================== collision view (fm, drawn at the target)
    const gMicro = new THREE.Group();
    scene.add(gMicro);
    const NMAX = 132 + 124;
    const nucl = instSpheres(THREE, NMAX, 0.75 * FM, c.accent, 1, 10);
    gMicro.add(nucl);
    const NPI = 8;
    const pions = instSpheres(THREE, NPI, 0.45 * FM, c.accent2, 1, 8);
    gMicro.add(pions);
    const glow = new THREE.Mesh(new THREE.SphereGeometry(6 * FM, 24, 16), new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: 0, depthWrite: false, blending: dark ? THREE.AdditiveBlending : THREE.NormalBlending }));
    gMicro.add(glow);
    const fMicro = createFader(gMicro);
    fMicro.add(gMicro);
    interface Nu {
      p0: V3; // position in its nucleus (fm), x already shifted by ±b/2
      proj: boolean;
      proton: boolean;
      part: boolean; // participant
      v: V3; // velocity after the collision (fm per display second)
    }
    let nus: Nu[] = [];
    let piV: V3[] = [];
    let micKey = '';
    const buildMicro = () => {
      const key = `${sys}|${seed}`;
      if (key === micKey) return;
      micKey = key;
      const r = mulberry32(seed * 7 + 1);
      const [Ap, Zp, At, Zt] = NUC[sys];
      const Rp = 1.12 * Math.cbrt(Ap);
      const Rt = 1.12 * Math.cbrt(At);
      const b = r() * 2.5; // impact parameter (fm): a central collision
      nus = [];
      const sample = (R: number): V3 => {
        for (;;) {
          const p: V3 = [(2 * r() - 1) * R, (2 * r() - 1) * R, (2 * r() - 1) * R];
          if (v3.len(p) <= R) return p;
        }
      };
      const add = (A: number, Z: number, R: number, proj: boolean) => {
        const prot = new Set<number>();
        while (prot.size < Z) prot.add(Math.floor(r() * A));
        const cx = proj ? -b / 2 : b / 2;
        for (let i = 0; i < A; i++) {
          const p0 = v3.add(sample(R), [cx, 0, 0]);
          // participant: inside the other nucleus' cylinder (transverse distance from its axis at x = −cx)
          const part = Math.hypot(p0[0] + cx, p0[1]) < (proj ? Rt : Rp);
          let v: V3;
          if (part) {
            const d = v3.norm([2 * r() - 1, 2 * r() - 1, 2 * r() - 1]);
            v = v3.mul(d, 5 + 6 * r());
          } else v = [0, 0, proj ? 7 : -7];
          nus.push({ p0, proj, proton: prot.has(i), part, v });
        }
      };
      add(Ap, Zp, Rp, true);
      add(At, Zt, Rt, false);
      // light fragments: some participants move together (d, t, α)
      const parts = nus.filter((n) => n.part);
      for (let k = 0; k + 3 < parts.length; k += 9) {
        const lead = parts[k];
        const size = 2 + Math.floor(r() * 3);
        for (let j = 1; j < size; j++) parts[k + j].v = lead.v;
      }
      piV = Array.from({ length: NPI }, () => v3.mul(v3.norm([2 * r() - 1, 2 * r() - 1, 2 * r() - 1]), 14 + 6 * r()));
    };
    const tmpC = new THREE.Color();
    const neutC = c.mix(0.55);
    const drawMicro = (t: number) => {
      buildMicro();
      // t: seconds since the collision view started; contact at t = 1.4, densest at 2.4, expansion after 2.6
      const [Ap, , At] = NUC[sys];
      const Rp = 1.12 * Math.cbrt(Ap);
      const Rt = 1.12 * Math.cbrt(At);
      const D = (Rp + Rt) * 1.3;
      const ap = sstep(t / 1.6);
      const comp = sstep((t - 1.4) / 1.0) * (1 - sstep((t - 2.6) / 0.8));
      const ex = Math.max(0, t - 2.6);
      const sc = 1;
      nus.forEach((n, i) => {
        const zc = (n.proj ? -1 : 1) * D * (1 - ap);
        let p: V3 = [n.p0[0], n.p0[1], n.p0[2] + zc];
        if (n.part) p = v3.mul(p, 1 - 0.3 * comp);
        if (ex > 0) p = v3.add(p, v3.mul(n.v, ex));
        setInst(THREE, nucl, i, v3.mul(p, FM), sc);
        nucl.setColorAt(i, n.proton ? c.accent : neutC);
      });
      for (let i = nus.length; i < NMAX; i++) setInst(THREE, nucl, i, [0, 0, 0], 0);
      nucl.instanceMatrix.needsUpdate = true;
      if (nucl.instanceColor) nucl.instanceColor.needsUpdate = true;
      piV.forEach((v, i) => setInst(THREE, pions, i, v3.mul(v, ex * FM), ex > 0.05 ? 1 : 0));
      pions.instanceMatrix.needsUpdate = true;
      fMicro.base(glow.material as THREE.Material, (dark ? 0.35 : 0.25) * comp);
      return { comp, ex };
    };

    // =========================================================== event: tracks, drift electrons, pads, neutrons
    let ev: LampsEvent | null = null;
    let tl: ReturnType<typeof trackLines> | null = null;
    let nl: ReturnType<typeof trackLines> | null = null;
    let tMax = 10;
    const SPC: Record<Sp, number> = { pim: 0, pip: 0, p: 0.25, d: 0.45, t: 0.62, he3: 0.8, a: 0.97 };
    const spCol = (s: Sp) => new THREE.Color(vir(SPC[s]));
    interface El {
      p: V3;
      pad: number;
      dz: number;
    }
    let els: El[] = [];
    const NEL = Math.round(3500 * q);
    const elDots = instSpheres(THREE, NEL, 0.0045, c.accent2, 1, 6);
    scene.add(elDots);
    const fEl = createFader(elDots);
    fEl.add(elDots);
    const disposeLines = () => {
      for (const x of [tl, nl]) if (x) {
        scene.remove(x.obj);
        x.obj.geometry.dispose();
        (x.obj.material as THREE.Material).dispose();
      }
      tl = nl = null;
    };
    const buildEvent = () => {
      ev = makeEvent(seed, { nz: NZ[sys], model, ebeam: EBEAM, B: B_T, quality: ctx.quality, tRes: TRES }, idx);
      disposeLines();
      const paths: TrackPath[] = ev.tracks.map((t) => ({ pts: t.pts, ts: t.ts, col: c.accent.clone(), cut: 99 }));
      tl = trackLines(THREE, paths, 0.95);
      scene.add(tl.obj);
      tMax = Math.max(4, ...ev.tracks.map((t) => Math.min(30, t.ts[t.ts.length - 1])));
      colMode = '';
      // neutrons: dashed (0.12 m on, 0.12 m off) from the target to the first hit / the end of the drawn path
      const np: TrackPath[] = [];
      let nMax = 10;
      for (const n of ev.neutrons) {
        const Ln = v3.len(n.end);
        for (let s = 0.15; s + 0.12 < Ln; s += 0.24) {
          const a = v3.mul(n.dir, s);
          const b = v3.mul(n.dir, s + 0.12);
          np.push({ pts: [a, b], ts: [s / (n.beta * C_M_NS), (s + 0.12) / (n.beta * C_M_NS)], col: c.fg.clone(), cut: 99 });
        }
        for (const h of n.hits) nMax = Math.max(nMax, h.t);
      }
      tMaxN = nMax * 1.08;
      nl = trackLines(THREE, np.length ? np : [{ pts: [[0, 0, 0], [0, 0, 0.01]], ts: [0, 0], col: c.fg.clone(), cut: 99 }], dark ? 0.55 : 0.65);
      scene.add(nl.obj);
      // drift electrons (subsampled)
      const all: El[] = [];
      for (const t of ev.tracks) for (const p of t.ion) all.push({ p, pad: geo.pads.index(p), dz: p[2] - T.z0 });
      const step = Math.max(1, Math.ceil(all.length / NEL));
      els = all.filter((_, i) => i % step === 0).slice(0, NEL);
      dedxPts.length = 0;
      for (const t of ev.tracks) if (t.ion.length > 8) dedxPts.push({ sp: t.sp, x: t.rig, y: t.dedx, cur: true });
    };
    let tMaxN = 40;
    let colMode = '';
    // accumulated insets
    const dedxBg: { sp: Sp; x: number; y: number }[] = [];
    const dedxPts: { sp: Sp; x: number; y: number; cur: boolean }[] = [];
    const betaHist: number[] = [];
    const prefill = () => {
      if (dedxBg.length) return;
      for (let k = 0; k < 14; k++) {
        const e = makeEvent(1000 + k * 17, { nz: NZ[sys], model, ebeam: EBEAM, B: B_T, quality: ctx.quality, tRes: TRES }, idx);
        for (const t of e.tracks) if (t.ion.length > 8) dedxBg.push({ sp: t.sp, x: t.rig, y: t.dedx });
      }
      betaHist.push(...neutronSpeeds(4242, Math.round(30000 * q), EBEAM, TRES, idx));
    };
    const cosEv = { cur: null as ReturnType<typeof cosmic> | null, line: null as THREE.LineSegments | null, els: [] as El[] };
    const buildCosmic = () => {
      cosEv.cur = cosmic(cosSeed, idx);
      if (cosEv.line) {
        scene.remove(cosEv.line);
        cosEv.line.geometry.dispose();
        (cosEv.line.material as THREE.Material).dispose();
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([...cosEv.cur.a, ...cosEv.cur.b], 3));
      cosEv.line = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: c.accent, transparent: true, opacity: 0 }));
      cosEv.line.frustumCulled = false;
      scene.add(cosEv.line);
      cosEv.els = cosEv.cur.ion.filter((_, i) => i % 2 === 0).map((p) => ({ p, pad: geo.pads.index(p), dz: p[2] - T.z0 }));
    };

    // drift drawing: electrons move toward the pad plane; pads light by arrival time
    const DRIFT_S = 2.8; // display seconds for the full drift length
    const vDisp = (T.z1 - T.z0) / DRIFT_S;
    const drawDrift = (list: El[], tau: number, showDots: boolean) => {
      geo.pads.reset(rest);
      let n = 0;
      const cm = geo.pads.mesh;
      for (const e of list) {
        const z = e.p[2] - vDisp * Math.max(0, tau);
        const arrived = z <= T.z0;
        if (arrived) {
          if (e.pad >= 0) cm.setColorAt(e.pad, tmpC.set(vir(clamp(e.dz / (T.z1 - T.z0)))));
        } else if (showDots && n < NEL) {
          setInst(THREE, elDots, n++, [e.p[0], e.p[1], tau < 0 ? e.p[2] : z], 1);
        }
      }
      for (let i = n; i < NEL; i++) setInst(THREE, elDots, i, [0, 0, 0], 0);
      elDots.instanceMatrix.needsUpdate = true;
      if (cm.instanceColor) cm.instanceColor.needsUpdate = true;
    };
    const drawNda = (clock: number, withN: boolean) => {
      geo.ndaBars.reset(rest);
      geo.veto.reset(rest);
      if (!ev) return 0;
      let hits = 0;
      if (withN)
        for (const n of ev.neutrons)
          for (const h of n.hits)
            if (h.t <= clock) {
              geo.ndaBars.mesh.setColorAt(h.bar, tmpC.set(vir(clamp(h.t / tMaxN))));
              hits++;
            }
      for (const h of ev.charged)
        if (h.t <= clock) {
          geo.veto.mesh.setColorAt(h.veto, c.accent);
          if (h.nda >= 0) geo.ndaBars.mesh.setColorAt(h.nda, c.accent);
        }
      for (const m of [geo.ndaBars.mesh, geo.veto.mesh]) if (m.instanceColor) m.instanceColor.needsUpdate = true;
      return hits;
    };
    const drawTof = (bars: number[]) => {
      geo.tofBars.reset(rest);
      for (const b of bars) geo.tofBars.mesh.setColorAt(b, c.accent);
      if (geo.tofBars.mesh.instanceColor) geo.tofBars.mesh.instanceColor.needsUpdate = true;
    };

    // =========================================================== HUD
    const A = (k: string, pos: V3, o: Parameters<typeof hud.anchor>[2] = {}) => hud.anchor(k, pos, o);
    const M = G.magnet;
    const bT = dnum('LAMPS_SOLENOID_T');
    const aMag = A(bT !== undefined ? `${L('magnet')}, ${f0(bT)} T` : L('magnet'), [-M.w / 2, M.h / 2, M.zc], { dy: -12, align: 'center' });
    const aTpc = A(L('tpc'), [0, -T.rOct, tpcC[2]], { dy: 16, align: 'center' });
    const aPad = A(L('padPlane'), [0, T.rOut, T.z0], { dx: -8, align: 'right', color: th.accent2 });
    const aCath = A(L('cathode'), [0, T.rOut, T.z1], { dx: 8, align: 'left' });
    const aTof = A(L('tof'), [0, G.tof.r, G.tof.zc + G.tof.len / 2], { dx: 8, align: 'left' });
    const ndaD = dnum('LAMPS_NDA_DIST_M');
    const aNda = A(ndaD !== undefined ? `${L('nda')}, ${f0(ndaD)} m` : L('nda'), v3.add(ndaC, [0, N.h / 2, 0]), { dy: -12, align: 'center' });
    const aNdaNow = A(L('ndaNow'), v3.add(ndaC, [0, -N.h / 2, 0]), { dy: 14, align: 'center' });
    const aVeto = A(L('veto'), v3.add(v3.mul(ndaAxis, N.dist - N.vetoGap), [0, -N.h / 2, 0]), { dy: 14, align: 'center' });
    const aBeam = A(L('beam'), [0, 0, G.beamline.zStart], { dy: -12, align: 'left' });
    const aTarget = A(L('target'), [0, 0, 0], { dx: 10, dy: 10, align: 'left' });
    const aDrift = A(L('drift'), [0, T.rOut * 0.7, tpcC[2]], { dx: 8, align: 'left', color: th.accent2 });
    const aProj = A('', [0, 0, 0], { dy: -14, align: 'center', color: th.accent });
    const aTarg = A('', [0, 0, 0], { dy: -14, align: 'center', color: th.accent });
    const aDense = A(L('dense'), [0, 0, 0], { dx: 12, dy: 18, align: 'left', color: th.accent2 });
    const hSb = hud.fixed('right:14px;bottom:30px;text-align:center;font-size:11px');
    const sb = scaleBar(hSb, th.fg);
    const isoName = (A_: number) => `${String(A_).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d])}Sn`;

    // =========================================================== controls
    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const bNew = ui.button(L('ctl.newEvent'), () => {
      seed = (seed * 48271 + 11) % 2147483647;
      newEvent();
    });
    const cSys = ui.choice(L('ctl.system'), [{ value: 'rich', label: L('ctl.rich') }, { value: 'poor', label: L('ctl.poor') }], 'rich', (v) => {
      sys = v;
      newEvent();
    });
    const cModel = ui.choice(L('ctl.model'), [{ value: 'soft', label: L('ctl.soft') }, { value: 'stiff', label: L('ctl.stiff') }], 'stiff', (v) => {
      model = v;
      if (state === 'goal') redraw();
      else newEvent();
    });
    const bCos = ui.button(L('ctl.cosmic'), () => {
      cosSeed = (cosSeed * 48271 + 5) % 2147483647;
      buildCosmic();
      restart();
    });
    const newEvent = () => {
      micKey = '';
      buildEvent();
      restart();
    };
    const restart = () => {
      ts = reduced ? 1e3 : 0;
      tw = 0;
      refreshText();
      dirty = true;
      st.wake();
    };

    // =========================================================== layout + camera
    const ctlRoot = () => ctx.container.querySelector<HTMLElement>('[class^="figctl-"]');
    const wrap = (g: CanvasRenderingContext2D, s: string, maxW: number): string[] => {
      g.font = '12px sans-serif';
      const lines: string[] = [];
      let cu = '';
      for (const wd of splitWords(s)) {
        const t = cu ? `${cu} ${wd}` : wd;
        if (cu && measureRich(g, t) > maxW) {
          lines.push(cu);
          cu = wd;
        } else cu = t;
      }
      if (cu) lines.push(cu);
      return lines;
    };
    const hasInset = (s: St) => s === 'goal' || s === 'pid' || s === 'neutrons' || s === 'ratios';
    let topLines: string[] = [];
    let note = '';
    const lay = () => {
      const w = st.size.w;
      const h = st.size.h;
      const nrw = narrow();
      const ins = hasInset(state);
      const below = nrw || w / h < 1.25;
      const rb = ctlRoot();
      const ctlH = rb && rb.style.display !== 'none' ? rb.offsetHeight : 0;
      const pw = below ? Math.min(w - 28, 520) : Math.min(340, w * 0.38);
      const ph = below ? Math.min(nrw ? 150 : 210, h * (nrw ? 0.32 : 0.3)) : Math.min(250, h * 0.5);
      const px = below ? (w - pw) / 2 : w - pw - 14;
      const py = below ? h - ph - 14 - (nrw ? 0 : ctlH + 10) : 58;
      const topY = nrw ? 34 + ctlH + 16 : 16;
      const nTop = nrw && ins ? 2 : topLines.length;
      const bandTop = topY + nTop * 18 + 6;
      const bandBot = ins && below ? py - 8 : nrw ? h * 0.7 : h - ctlH - 30;
      const bandR = ins && !below ? px - 10 : w;
      return { w, h, nrw, ins, below, pw, ph, px, py, topY, nTop, bandTop, bandBot, bandR, ctlH };
    };
    const fit = (az: number, polar: number, target: V3, hw: number, hh: number): OrbitPose => {
      const b = lay();
      const t = Math.tan(((st.camera.fov / 2) * Math.PI) / 180);
      const asp = b.w / Math.max(1, b.h);
      const bw = Math.max(80, b.bandR);
      const bh = Math.max(60, b.bandBot - b.bandTop);
      const radius = Math.max((hw / (t * asp)) * (b.w / bw), (hh / t) * (b.h / bh));
      const half = radius * t;
      const sx = (b.w / 2 - bw / 2) / (b.w / 2);
      const sy = ((b.bandTop + b.bandBot) / 2 - b.h / 2) / (b.h / 2);
      return { az, polar, radius, target: [target[0] + Math.cos(az) * sx * half * asp, target[1] + sy * half, target[2] - Math.sin(az) * sx * half * asp] };
    };
    const z0all = G.beamline.zStart;
    const zEndAll = ndaC[2] + 1;
    const poseFor = (s: St): OrbitPose => {
      switch (s) {
        case 'goal':
          return fit(1.15, 1.12, [ndaC[0] * 0.4, 0, (z0all + zEndAll) / 2], (zEndAll - z0all) * 0.5, 1.6);
        case 'collision':
          return fit(1.25, 1.2, [0, 0, 0], 28 * FM, 16 * FM);
        case 'tpc':
          return fit(1.35, 1.15, tpcC, 0.95, 0.62);
        case 'pid':
          return fit(1.0, 1.05, tpcC, 0.85, 0.6);
        case 'neutrons':
          return fit(1.3, 1.08, [ndaC[0] * 0.5, 0, (M.zc - M.len / 2 + ndaC[2] + 0.5) / 2], (ndaC[2] + 0.5 - (M.zc - M.len / 2)) / 2 + 0.4, 1.4);
        case 'ratios':
          return fit(1.15, 1.1, [ndaC[0] * 0.5, 0, (M.zc - M.len / 2 + ndaC[2] + 0.5) / 2], (ndaC[2] + 0.5 - (M.zc - M.len / 2)) / 2 + 0.6, 1.5);
        default:
          return fit(0.85, 1.12, [0, 0, M.zc], M.len * 0.75, M.h * 0.62);
      }
    };

    // =========================================================== insets
    const SP_LAB: Record<Sp, string> = { pim: '$\\pi$', pip: '$\\pi$', p: 'p', d: 'd', t: 't', he3: '$^3$He', a: '$\\alpha$' };
    const drawInset = (g: CanvasRenderingContext2D, b: ReturnType<typeof lay>, u: number) => {
      const { px, py, pw, ph } = b;
      panel(g, th, px, py, pw, ph);
      const Rr = { x: px + 46, y: py + 28, w: pw - 62, h: ph - 66 };
      if (state === 'goal') {
        const p = plot(g, ctx, Rr, { min: 0, max: 3, label: L('axDensity'), ticks: [{ v: 1, label: '$\\rho_0$' }, { v: 2, label: '$2\\rho_0$' }, { v: 3, label: '$3\\rho_0$' }] }, { min: 0, max: 4.8, label: L('axEsym'), ticks: [{ v: 0, label: '' }] });
        p.axes();
        g.save();
        g.globalAlpha = dark ? 0.12 : 0.09;
        g.fillStyle = th.accent;
        g.fillRect(p.X(1), Rr.y, p.X(3) - p.X(1), Rr.h);
        g.restore();
        const xs = Array.from({ length: 61 }, (_, i) => (i / 60) * 3);
        for (const m of ['soft', 'stiff'] as Model[]) {
          p.path(xs.map((x) => [x, esym(x, m)] as [number, number]), { color: m === 'stiff' ? th.accent : th.accent2, width: m === model ? 2 : 1.1, alpha: m === model ? 1 : 0.6, dash: m === model ? [] : [4, 3] });
          otext(g, L(m === 'stiff' ? 'ctl.stiff' : 'ctl.soft'), p.X(3) - 2, p.Y(esym(3, m)) - 9, { color: m === 'stiff' ? th.accent : th.accent2, align: 'right', size: 11 });
        }
        p.vline(1, { color: th.fg, dash: [3, 3], alpha: 0.5 });
        otext(g, L('insGoal'), px + 10, py + 14, { color: th.fg, alpha: 0.85 });
        otext(g, L('insGoalRegion'), p.X(2), Rr.y + 8, { color: th.accent, align: 'center', size: 11 });
      } else if (state === 'pid') {
        const p = plot(g, ctx, Rr, { min: 0, max: 2000, label: L('axRig'), ticks: [0, 500, 1000, 1500, 2000].map((v) => ({ v, label: f0(v) })) }, { min: 0.6, max: 60, log: true, label: L('axDedx') });
        p.axes();
        for (const sp of ['pip', 'p', 'd', 't', 'he3', 'a'] as Sp[]) {
          const { m, z } = SPECIES[sp];
          const az = Math.abs(z);
          const pts: [number, number][] = [];
          for (let x = 30; x <= 2000; x += 20) {
            const y = dedx((x * az) / m, az);
            if (y < 60 && y > 0.6) pts.push([x, y]);
          }
          const col = vir(SPC[sp]);
          p.path(pts, { color: col, width: 1, alpha: 0.55 });
          const lp = pts.find((pp) => pp[1] < 50) ?? pts[0];
          if (lp) otext(g, SP_LAB[sp], p.X(lp[0]) + 4, p.Y(lp[1]) - 7, { color: col, size: 11 });
        }
        const shown = Math.round(dedxBg.length * (reduced ? 1 : clamp(u)));
        for (let i = 0; i < shown; i++) {
          const d = dedxBg[i];
          if (d.x < 2000 && d.y > 0.6 && d.y < 60) p.dot(d.x, d.y, 1.6, vir(SPC[d.sp]));
        }
        if (u > 0.4 || reduced) for (const d of dedxPts) if (d.x < 2000 && d.y > 0.6 && d.y < 60) p.dot(d.x, d.y, 3.2, vir(SPC[d.sp]));
        otext(g, L('insPid'), px + 10, py + 14, { color: th.fg, alpha: 0.85 });
      } else if (state === 'neutrons') {
        const bins = 32;
        const hist = new Array(bins).fill(0);
        const cur: number[] = [];
        if (ev) for (const n of ev.neutrons) for (const h of n.hits.slice(0, 1)) if (h.t <= clockN) cur.push(v3.len(h.pos) / (C_M_NS * h.t));
        for (const bb of [...betaHist, ...cur]) {
          const k = Math.floor(bb * bins);
          if (k >= 0 && k < bins) hist[k]++;
        }
        const ymax = Math.max(4, ...hist) * 1.15;
        const p = plot(g, ctx, Rr, { min: 0, max: 1, label: L('axBeta'), ticks: [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: f2(v) })) }, { min: 0, max: ymax, label: L('axCount'), ticks: [{ v: 0, label: '0' }] });
        p.axes();
        g.save();
        g.fillStyle = th.accent2;
        g.globalAlpha = 0.75;
        hist.forEach((v, k) => {
          if (!v) return;
          const x0 = p.X(k / bins);
          const x1 = p.X((k + 1) / bins);
          g.fillRect(x0 + 0.5, p.Y(v), x1 - x0 - 1, p.Y(0) - p.Y(v));
        });
        g.restore();
        for (const bb of cur) p.dot(bb, ymax * 0.06, 3, th.accent);
        const bB = betaOfBeam(EBEAM);
        if (dnum('LAMPS_BEAM_MAX_MEV_U') !== undefined) {
          p.vline(bB, { color: th.fg, dash: [3, 3], alpha: 0.6 });
          otext(g, L('beamSpeed'), p.X(bB) + 4, Rr.y + 6, { color: th.fg, size: 11 });
        }
        otext(g, L('insNeutrons'), px + 10, py + 14, { color: th.fg, alpha: 0.85 });
      } else if (state === 'ratios') {
        const rows: [string, (s: Sys, m: Model) => number][] = [
          [L('barNp'), (s, m) => ratios(NZ[s], m).np],
          [L('barPi'), (s, m) => ratios(NZ[s], m).pi],
        ];
        const lw = Math.min(110, pw * 0.3);
        const bx = px + 12 + lw;
        const bw = pw - lw - 40;
        const rowH = (ph - 56) / 2;
        const vmax = Math.max(...(['rich', 'poor'] as Sys[]).flatMap((s) => (['soft', 'stiff'] as Model[]).flatMap((m) => rows.map((r) => r[1](s, m))))) * 1.05;
        rows.forEach(([lab, fn], i) => {
          const y = py + 34 + i * rowH;
          otext(g, lab, px + 12, y + 12, { color: th.fg, alpha: 0.9 });
          (['poor', 'rich'] as Sys[]).forEach((s, k) => {
            const v = fn(s, model);
            const vo = fn(s, model === 'soft' ? 'stiff' : 'soft');
            const yy = y + k * 15;
            g.save();
            g.globalAlpha = s === sys ? 0.9 : 0.4;
            g.fillStyle = s === 'rich' ? th.accent : th.accent2;
            g.fillRect(bx, yy, (bw * v) / vmax, 11);
            g.globalAlpha = 0.85;
            g.fillStyle = th.fg;
            g.fillRect(bx + (bw * vo) / vmax - 1, yy - 2, 2, 15);
            g.restore();
            otext(g, s === 'rich' ? L('shortRich') : L('shortPoor'), bx + (bw * v) / vmax + 5, yy + 6, { color: s === 'rich' ? th.accent : th.accent2, size: 10 });
          });
        });
        otext(g, `${L('insRatios')} (${model === 'stiff' ? L('ctl.stiff') : L('ctl.soft')})`, px + 10, py + 14, { color: th.fg, alpha: 0.85 });
        otext(g, L('insRatiosTick'), px + pw - 10, py + ph - 10, { color: th.fg, alpha: 0.7, align: 'right', size: 10 });
      }
    };

    // =========================================================== text
    const refreshText = () => {
      const badge = L('badge');
      const [Ap, , At] = NUC[sys];
      const sysName = `${isoName(Ap)} + ${isoName(At)}`;
      switch (state) {
        case 'goal':
          topLines = [badge, L('topGoal'), L('topGoal2')];
          note = L('noteGoal');
          break;
        case 'collision':
          topLines = [badge, `${sysName}: ${L('topCollision')}`, L('topCollision2')];
          note = L('noteCollision');
          break;
        case 'tpc':
          topLines = [badge, L('topTpc'), L('topTpc2')];
          note = L('noteTpc');
          break;
        case 'pid':
          topLines = [badge, L('topPid'), L('topPid2')];
          note = L('notePid');
          break;
        case 'neutrons':
          topLines = [badge, L('topNeutrons'), L('topNeutrons2')];
          note = L('noteNeutrons');
          break;
        case 'ratios': {
          const cnt = (s: Sp) => ev?.tracks.filter((t) => t.sp === s).length ?? 0;
          const nn = ev?.neutrons.length ?? 0;
          const nz = NZ_LIST ? `, N/Z ${f2(NZ[sys])}` : '';
          topLines = [badge, `${sysName}${nz} · ${model === 'stiff' ? L('ctl.stiff') : L('ctl.soft')}`, `${L('thisEvent')} n ${f0(nn)} · p ${f0(cnt('p'))} · $\\pi^-$ ${f0(cnt('pim'))} · $\\pi^+$ ${f0(cnt('pip'))}`];
          note = L('noteRatios');
          break;
        }
        case 'status':
          topLines = [badge, L('topStatus'), L('topStatus2')];
          note = L('noteStatus');
          break;
      }
    };

    // =========================================================== per frame
    const DUR: Record<St, number> = { goal: 3.2, collision: 5.4, tpc: 5, pid: 2.2, neutrons: 4.5, ratios: 4, status: 3.4 };
    const tt = () => (ts >= 1e3 ? DUR[state] : Math.max(0, ts - tw));
    let clockN = 0;
    const halo = (g: CanvasRenderingContext2D) => {
      g.shadowColor = th.bg;
      g.shadowBlur = 5;
    };
    const update = (dt: number) => {
      st.scene.updateMatrixWorld();
      const t = tt();
      const nrw = narrow();
      // part fades (smooth)
      let fading = false;
      for (const k of PARTS) {
        const goal = VIS[state][k] * (state === 'collision' ? 1 - sstep((0.6 - st.orbit.pose.radius) / 0.4) * (k === 'beamline' ? 0.6 : 1) : 1);
        const nv = reduced || dt === 0 ? goal : cur[k] + (goal - cur[k]) * Math.min(1, dt * 4);
        if (Math.abs(nv - goal) > 0.005) fading = true;
        cur[k] = Math.abs(nv - goal) < 0.005 ? goal : nv;
        fad[k].set(cur[k]);
      }
      // beam ions (goal)
      beamDots.visible = state === 'goal';
      if (state === 'goal') {
        for (let i = 0; i < NB; i++) {
          const z = G.beamline.zStart + ((t * 1.4 + i * 0.5) % 1) * (0 - G.beamline.zStart) * (t >= DUR.goal ? 0 : 1);
          setInst(THREE, beamDots, i, [0, 0, t >= DUR.goal ? G.beamline.zStart + (i / NB) * -G.beamline.zStart : z], 1);
        }
        beamDots.instanceMatrix.needsUpdate = true;
      }
      // micro
      const micA = state === 'collision' ? sstep((0.9 - st.orbit.pose.radius) / 0.4) : 0;
      fMicro.set(micA);
      geo.parts.target.visible = micA < 0.5;
      let comp = 0;
      if (state === 'collision') comp = drawMicro(Math.max(0, t - 0.2)).comp;
      // tracks
      const trA = state === 'tpc' || state === 'pid' ? 1 : state === 'neutrons' ? 0.3 : state === 'ratios' ? 0.8 : 0;
      let trClock = 1e9;
      if (state === 'tpc') trClock = (clamp(t / 1.4) * tMax);
      if (tl) {
        tl.set(trClock, 0, trA);
        tl.obj.visible = trA > 0;
        const mode = `${state === 'pid'}|${seed}|${sys}|${model}`;
        if (mode !== colMode) {
          colMode = mode;
          tl.recolor((i) => (state === 'pid' && ev ? spCol(ev.tracks[i].sp) : c.accent));
        }
      }
      // drift
      const driftSt = state === 'tpc' || state === 'pid' || state === 'ratios' || state === 'status';
      const tau = state === 'tpc' ? t - 1.5 : state === 'status' ? t - 0.4 : 1e3;
      const list = state === 'status' ? cosEv.els : state === 'pid' ? [] : els;
      if (driftSt) drawDrift(list, tau, state === 'tpc' || state === 'status');
      else drawDrift([], 1e3, false);
      fEl.set(state === 'tpc' || state === 'status' ? 1 : 0);
      // neutrons
      const nSt = state === 'neutrons' || state === 'ratios';
      clockN = state === 'neutrons' ? clamp(t / 3.6) * tMaxN : state === 'ratios' ? clamp(t / 2.6) * tMaxN : 0;
      if (nl) {
        nl.set(nSt ? clockN : 0, 0, nSt ? (dark ? 0.55 : 0.65) : 0);
        nl.obj.visible = nSt;
      }
      if (tl && nSt) tl.set(state === 'ratios' ? clockN : 1e9, 0, trA);
      const hits = drawNda(nSt ? clockN : -1, nSt);
      // ToF
      if (state === 'status' && cosEv.cur) drawTof(t > 0.2 ? cosEv.cur.tof : []);
      else if (ev && (state === 'tpc' || state === 'pid' || nSt)) drawTof(ev.tracks.filter((x) => x.tof >= 0 && (state !== 'tpc' || x.tofT <= trClock)).map((x) => x.tof));
      else drawTof([]);
      if (cosEv.line) {
        cosEv.line.visible = state === 'status';
        (cosEv.line.material as THREE.LineBasicMaterial).opacity = state === 'status' ? clamp(t / 0.3) : 0;
      }
      // labels
      const big = state === 'goal' || state === 'neutrons' || state === 'ratios' || state === 'status';
      const inside = state === 'tpc' || state === 'pid';
      aMag.alpha = big ? 1 : 0;
      aTpc.alpha = inside || state === 'status' ? 1 : 0;
      aPad.alpha = inside || state === 'status' ? 1 : 0;
      aCath.alpha = inside && !nrw ? 1 : 0;
      aTof.alpha = inside && !nrw ? 0.9 : 0;
      aNda.alpha = state === 'goal' || nSt || state === 'status' ? 1 : 0;
      aNdaNow.alpha = (state === 'goal' || state === 'status') && !nrw ? 0.85 : 0;
      aVeto.alpha = nSt && !nrw ? 1 : 0;
      aBeam.alpha = state === 'goal' ? 1 : 0;
      aTarget.alpha = state === 'goal' || (state === 'collision' && micA < 0.3) ? 1 : 0;
      aDrift.alpha = state === 'tpc' && t > 1.5 && t < 4.8 ? 1 : 0;
      const [Ap, , At] = NUC[sys];
      const Rp = 1.12 * Math.cbrt(Ap);
      const Rt = 1.12 * Math.cbrt(At);
      const apr = sstep(Math.max(0, t - 0.2) / 1.6);
      aProj.el.textContent = isoName(Ap);
      aTarg.el.textContent = isoName(At);
      aProj.pos = [0, Rp * FM, -(Rp + Rt) * 1.3 * (1 - apr) * FM];
      aTarg.pos = [0, Rt * FM, (Rp + Rt) * 1.3 * (1 - apr) * FM];
      const preA = micA * (1 - sstep((t - 1.3) / 0.3));
      aProj.alpha = preA;
      aTarg.alpha = preA;
      aDense.alpha = micA * (comp > 0.4 ? 1 : 0);
      // scale bar
      const pxm = pxPerMetre(st.camera.fov, st.orbit.pose.radius, st.size.h);
      sb(micA > 0.5 ? pxm * FM : pxm, micA > 0.5 ? (m) => `${f0(m)} fm` : fmtLen, true);
      void hits;
      return fading;
    };

    const drawOverlay = () => {
      const b = lay();
      const { w, h, nrw } = b;
      const g = ov.begin(w, h);
      g.save();
      halo(g);
      topLines.slice(0, b.nTop).forEach((s, i) => otext(g, s, 14, b.topY + i * 18, { color: i === 0 ? th.accent2 : th.fg, alpha: i === 1 ? 0.95 : 0.85 }));
      const showNote = !!note && !(nrw && b.ins);
      if (showNote) {
        const noteW = nrw ? w - 28 : Math.min(340, w * 0.42);
        const lines = wrap(g, note, noteW);
        const bottomFree = !(b.ins && b.below) && !nrw;
        const ny = h - 14 - (lines.length - 1) * 16 - (bottomFree ? 34 : 0);
        if (bottomFree) lines.forEach((s, i) => otext(g, s, w - 14, ny + i * 16, { color: th.fg, align: 'right', alpha: 0.8 }));
        else if (!nrw) lines.forEach((s, i) => otext(g, s, w - 14, 16 + i * 16, { color: th.fg, align: 'right', alpha: 0.8 }));
        else lines.forEach((s, i) => otext(g, s, 14, ny + i * 16, { color: th.fg, alpha: 0.8 }));
      }
      if (state === 'tpc' && tt() > 1.5) {
        // colour key for the pads: arrival time = distance from the pad plane
        const x0 = 14;
        const y0 = nrw ? h * 0.72 : h - (b.ctlH || 0) - 44;
        for (let i = 0; i < 60; i++) {
          g.fillStyle = vir(i / 59);
          g.fillRect(x0 + i * 2, y0, 2, 7);
        }
        otext(g, L('keyEarly'), x0, y0 + 16, { color: th.fg, size: 10 });
        otext(g, L('keyLate'), x0 + 120, y0 + 16, { color: th.fg, size: 10, align: 'right' });
      }
      g.restore();
      if (b.ins) drawInset(g, b, tt() / DUR[state]);
    };

    let dirty = true;
    const redraw = () => {
      dirty = true;
      st.wake();
    };
    let lastPose = '';
    tickFn = (dt) => {
      ts = ts >= 1e3 ? ts : ts + dt;
      const moving = cam.tick(dt);
      const pp = st.orbit.pose;
      const key = `${pp.radius.toPrecision(5)},${pp.az.toFixed(4)},${pp.polar.toFixed(4)},${pp.target.map((v) => v.toPrecision(6)).join()}`;
      const camMoved = key !== lastPose;
      lastPose = key;
      const animating = ts < 1e3 && ts < tw + DUR[state];
      let fading = false;
      if (animating || camMoved || dirty) {
        fading = update(dt);
        drawOverlay();
        dirty = fading;
      }
      if (ts < 1e3 && ts >= tw + DUR[state]) {
        ts = 1e3;
        dirty = true;
      }
      return moving || animating || camMoved || fading || dirty;
    };

    const apply = (s: St, immediate: boolean) => {
      state = s;
      const imm = immediate || reduced;
      ui.only(s === 'goal' ? [cModel] : s === 'collision' ? [cSys, bNew] : s === 'tpc' || s === 'pid' || s === 'neutrons' ? [bNew] : s === 'ratios' ? [cSys, cModel, bNew] : [bCos]);
      if (s === 'pid' || s === 'neutrons') prefill();
      if (s === 'status' && !cosEv.cur) buildCosmic();
      refreshText();
      const pose = poseFor(s);
      const r0 = st.orbit.pose.radius;
      tw = imm ? 0 : clamp(0.6 + 0.35 * Math.abs(Math.log(pose.radius / r0)), 0.7, 3);
      ts = imm ? 1e3 : 0;
      cam.to(pose, { immediate: imm, dur: tw });
      dirty = true;
      update(imm ? 0 : 0.016);
      drawOverlay();
      st.render();
      st.wake();
    };
    buildEvent();
    apply('goal', true);

    return {
      setState(s, o) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, o.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        if (!cam.busy) cam.to(poseFor(state), { immediate: true });
        dirty = true;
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
        disposeLines();
        geo.dispose();
        st.dispose();
      },
    };
  },
};
export default mod;
