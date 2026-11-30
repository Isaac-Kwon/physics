/**
 * det.cloud-chamber — a diffusion cloud chamber (the kind Wilson's expansion chamber led to) as a rotatable, operable 3D figure.
 * Box 20 x 20 cm wide, 15 cm high (scale bar 5 cm), cold plate at the bottom on dry ice (default -78 C), felt soaked in alcohol at the
 * top (room temperature, taken as +20 C). Units in the scene: cm.
 * Physics (textbook, schematic numbers, unchanged from the 2D version): the temperature falls linearly with depth, so the
 * saturation pressure falls exponentially, p_sat(z) = exp(-a (1 - z)); vapour diffuses from the pool to the plate:
 * p_v(z) = p_sat(0) + (1 - p_sat(0)) z, z = height / box height. S = p_v / p_sat; droplets form on ions only where S > 3.
 * The exponent follows the plate temperature through a = 3.5 (20 - T_plate) / 98 (a = 3.5 at -78 C; linear in the temperature
 * difference, a schematic assumption): warmer plate -> weaker supersaturation, the layer thins and vanishes; colder -> thicker.
 * Ions are made along the whole path, droplets grow only inside the layer, then fall and fade (about 2 s).
 * Tracks: alpha ~ 4 cm range, thick, straight, dense; beta: long (8-15 cm), thin, wiggly (random-walk direction); cosmic muon:
 * straight through the box with cos^2 zenith distribution (cos(theta) = u^(1/3)). Droplets and ions are InstancedMeshes.
 * Time-lapse: in the muon step one muon appears every 1.1 s, far faster than the real rate (about one per cm^2 per minute).
 */
import * as THREE from 'three';
import type { SceneModule } from '../shared/types';
import { clamp, mulberry32, smooth } from '../shared/canvas2d';
import { createStage3D, type OrbitPose, type V3 } from '../shared/orbit';
import { createFigureControls } from '../shared/figure-controls';
import { drawMath, mathFontsReady } from '../shared/math-label';

const STATES = ['vapour', 'track', 'muons'] as const;
type St = (typeof STATES)[number];
type Kind = 'alpha' | 'beta' | 'muon';

const A_REF = 3.5;
const S_CRIT = 3;
const T_REF = -78;
const T_POOL = 20;
const W = 20; // cm
const H = 15; // cm
const SLOTS = 5;
const PER = 420; // droplets per slot
const PER_ION = 100;
const LIFE = 2.6; // s

const aOf = (tPlate: number) => (A_REF * (T_POOL - tPlate)) / (T_POOL - T_REF);
const mk = (a: number) => {
  const ps = (z: number) => Math.exp(-a * (1 - z));
  const p0 = ps(0);
  const pv = (z: number) => p0 + (1 - p0) * z;
  let lo = -1;
  let hi = -1;
  for (let i = 0; i <= 1000; i++) {
    const z = i / 1000;
    if (pv(z) / ps(z) > S_CRIT) {
      if (lo < 0) lo = z;
      hi = z;
    }
  }
  return { ps, pv, lo, hi, has: lo >= 0 };
};

const POSES0: Record<St, OrbitPose> = {
  vapour: { az: 0.55, polar: 0.85, radius: 56, target: [0, 4, 0] },
  track: { az: 0.45, polar: 0.85, radius: 52, target: [0, 4, 0] },
  muons: { az: 0.35, polar: 0.85, radius: 52, target: [0, 4, 0] },
};

const poseOf = (s: St, narrow: boolean): OrbitPose => {
  const b = POSES0[s];
  return narrow ? { ...b, radius: b.radius * 1.0, target: [0, 12, 0] } : b;
};
interface Pt {
  p: V3;
  inBand: boolean;
}
interface Slot {
  t0: number;
  kind: Kind;
  pts: Pt[];
  ions: V3[];
}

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
    let tPlate = T_REF;
    let model = mk(aOf(tPlate));
    let kind: Kind = 'muon';
    let seed = 11;
    let state: St = 'vapour';
    let ts = ctx.reducedMotion ? 1e3 : 0;
    let lastKey = '';
    let lastSpawn = -1;
    let nextSlot = 0;
    const slots: Slot[] = Array.from({ length: SLOTS }, () => ({ t0: -99, kind: 'muon', pts: [], ions: [] }));

    const st = await createStage3D(ctx, THREE, {
      pose: POSES0.vapour,
      autoRotate: 0.03,
      tick(dt) {
        ts += dt;
        update(dt);
        if (ctx.reducedMotion) return false;
        return true;
      },
    });
    const { scene, c } = st;
    const mix = (k: number) => c.mix(k);

    // ------------------------------------------------------------------ static box
    const glass = new THREE.Mesh(new THREE.BoxGeometry(W, H, W), new THREE.MeshBasicMaterial({ color: c.fg, transparent: true, opacity: dark ? 0.04 : 0.035, depthWrite: false, side: THREE.DoubleSide }));
    glass.position.y = H / 2;
    scene.add(glass);
    const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, H, W)), new THREE.LineBasicMaterial({ color: mix(0.55) }));
    edge.position.y = H / 2;
    scene.add(edge);
    const slab = (y0: number, y1: number, col: THREE.Color, op = 1) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, y1 - y0, W + 0.6), new THREE.MeshBasicMaterial({ color: col, transparent: op < 1, opacity: op }));
      m.position.y = (y0 + y1) / 2;
      scene.add(m);
      return m;
    };
    const plateTop = slab(-1.0, 0, new THREE.Color(0x15171a)); // black anodised cold plate (dark in both themes)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, W), new THREE.MeshBasicMaterial({ color: 0x15171a }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.02;
    scene.add(floor);
    void plateTop;
    slab(-4.2, -1.0, mix(dark ? 0.28 : 0.18)); // dry ice
    // felt soaked in alcohol: a ring along the top rim (the lid stays clear so one can look into the chamber)
    {
      const feltMat = new THREE.MeshBasicMaterial({ color: c.accent2.clone().lerp(c.fg, 0.25) });
      for (const [sx, sz, bx, bz] of [[0, 1, W, 0.7], [0, -1, W, 0.7], [1, 0, 0.7, W], [-1, 0, 0.7, W]] as [number, number, number, number][]) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(bx, 0.9, bz), feltMat);
        m.position.set(sx * (W / 2 - 0.35), H - 0.45, sz * (W / 2 - 0.35));
        scene.add(m);
      }
    }
    // sensitive layer
    const band = new THREE.Mesh(new THREE.BoxGeometry(W, 1, W), new THREE.MeshBasicMaterial({ color: c.accent, transparent: true, opacity: dark ? 0.12 : 0.13, depthWrite: false }));
    scene.add(band);
    const bandEdge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(W, 1, W)), new THREE.LineBasicMaterial({ color: c.accent, transparent: true, opacity: 0.55 }));
    scene.add(bandEdge);
    // scale bar 5 cm (front, bottom)
    {
      const y = -4.8;
      const z = W / 2 + 0.5;
      const pts = [-10, y, z, -5, y, z, -10, y - 0.5, z, -10, y + 0.5, z, -5, y - 0.5, z, -5, y + 0.5, z].map((v) => v);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: mix(0.8) })));
    }
    // alpha source
    const src = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshBasicMaterial({ color: c.fg }));
    scene.add(src);

    // vapour molecules
    const N = Math.round(60 * Math.max(0.5, ctx.quality));
    const rv = mulberry32(1911);
    const sampleZ = () => {
      for (;;) {
        const z = rv();
        if (rv() < model.pv(z)) return z;
      }
    };
    const mol = Array.from({ length: N }, () => ({ x: (rv() - 0.5) * (W - 1), z: (rv() - 0.5) * (W - 1), h: sampleZ(), ph: rv() * 6.28 }));
    const molMat = new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.3 });
    // vapour as a faint tint following p_v(z): 18 stacked horizontal sheets
    const NSH = 18;
    const sheets = Array.from({ length: NSH }, (_, i) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.2, W - 0.2), new THREE.MeshBasicMaterial({ color: c.accent2, transparent: true, opacity: 0.05, depthWrite: false, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      m.position.y = ((i + 0.5) / NSH) * H;
      scene.add(m);
      return m;
    });
    const tintVapour = (on: number) => sheets.forEach((m, i) => ((m.material as THREE.MeshBasicMaterial).opacity = on * 0.11 * model.pv((i + 0.5) / NSH)));
    const molMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 6, 5), molMat, N);
    molMesh.frustumCulled = false;
    scene.add(molMesh);
    // droplets + ions
    const dropMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: 0xf1f3f5, transparent: true, opacity: 0.92 }), SLOTS * PER);
    dropMesh.frustumCulled = false;
    scene.add(dropMesh);
    const ionMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 6, 5), new THREE.MeshBasicMaterial({ color: c.accent }), SLOTS * PER_ION);
    ionMesh.frustumCulled = false;
    scene.add(ionMesh);
    const m4 = new THREE.Matrix4();
    const zero = new THREE.Matrix4().makeScale(0, 0, 0);

    // ------------------------------------------------------------------ tracks
    const inside = (p: V3) => Math.abs(p[0]) < W / 2 - 0.2 && Math.abs(p[2]) < W / 2 - 0.2 && p[1] > 0.1 && p[1] < H - 0.1;
    const bandOf = (y: number) => model.has && y / H >= model.lo && y / H <= model.hi;
    const makeTrack = (k: Kind, sd: number): { pts: Pt[]; ions: V3[] } => {
      const r = mulberry32(sd * 7757 + 5);
      const pts: Pt[] = [];
      const ions: V3[] = [];
      const bandMid = model.has ? ((model.lo + model.hi) / 2) * H : 0.3 * H;
      let p: V3;
      let dir: V3;
      let len: number;
      let ds: number;
      if (k === 'alpha') {
        p = [-W / 2 + 0.8, bandMid + (r() - 0.5) * 1.2, (r() - 0.5) * 8];
        const a = (r() - 0.5) * 0.5;
        const b = (r() - 0.5) * 0.4;
        dir = [Math.cos(a), Math.sin(a) * 0.5, Math.sin(b)];
        len = 4;
        ds = 0.2;
      } else if (k === 'beta') {
        p = [-W / 2 + 0.8, bandMid + (r() - 0.5) * 4, (r() - 0.5) * 8];
        const a = (r() - 0.5) * 0.8;
        dir = [Math.cos(a), Math.sin(a) * 0.6, (r() - 0.5) * 0.5];
        len = 8 + r() * 7;
        ds = 0.3;
      } else {
        const c3 = Math.cbrt(0.06 + 0.94 * r());
        const thz = Math.acos(c3);
        const az = r() * Math.PI * 2;
        dir = [Math.sin(thz) * Math.cos(az), -c3, Math.sin(thz) * Math.sin(az)];
        const t0 = (H - 0.2) / c3;
        p = [(r() - 0.5) * 12 - dir[0] * t0 * 0.5, H - 0.2, (r() - 0.5) * 12 - dir[2] * t0 * 0.5];
        len = 40;
        ds = 0.3;
      }
      // coarse polyline (the beta direction does a random walk: multiple scattering), then dense droplet samples on it
      let heading = dir;
      const q = [...p] as V3;
      const poly: V3[] = [[q[0], q[1], q[2]]];
      for (let s0 = 0; s0 < len; s0 += ds) {
        if (k === 'beta') {
          const n = [(r() - 0.5) * 0.5, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5];
          const h2: V3 = [heading[0] + n[0], heading[1] + n[1], heading[2] + n[2]];
          const l = Math.hypot(...h2);
          heading = [h2[0] / l, h2[1] / l, h2[2] / l];
        }
        q[0] += heading[0] * ds;
        q[1] += heading[1] * ds;
        q[2] += heading[2] * ds;
        poly.push([q[0], q[1], q[2]]);
        if (!inside(q)) break;
      }
      const dens = k === 'alpha' ? 60 : 8; // droplets per cm (alpha: dense, 4 cm range; beta, muon: sparse)
      const sig = k === 'alpha' ? 0.05 : k === 'beta' ? 0.03 : 0.015; // lateral spread, cm (0.5 mm for alpha)
      const gs = () => (r() + r() + r() - 1.5) * 1.4;
      const step = 1 / dens;
      let seg = 0;
      let segStart = 0;
      let n = 0;
      for (let sd2 = 0; seg < poly.length - 1; sd2 += step, n++) {
        let sl = Math.hypot(poly[seg + 1][0] - poly[seg][0], poly[seg + 1][1] - poly[seg][1], poly[seg + 1][2] - poly[seg][2]);
        while (sd2 - segStart > sl && seg < poly.length - 2) {
          segStart += sl;
          seg++;
          sl = Math.hypot(poly[seg + 1][0] - poly[seg][0], poly[seg + 1][1] - poly[seg][1], poly[seg + 1][2] - poly[seg][2]);
        }
        const f = (sd2 - segStart) / sl;
        if (f > 1) break;
        const a = poly[seg];
        const b = poly[seg + 1];
        const pp: V3 = [a[0] + (b[0] - a[0]) * f + gs() * sig, a[1] + (b[1] - a[1]) * f + gs() * sig, a[2] + (b[2] - a[2]) * f + gs() * sig];
        if (!inside(pp)) continue;
        pts.push({ p: pp, inBand: bandOf(pp[1]) });
        if (n % Math.max(1, Math.round(dens / 3)) === 0 && ions.length < PER_ION) ions.push(pp);
        if (pts.length >= PER) break;
      }
      return { pts, ions };
    };
    const spawn = (k: Kind, sd: number) => {
      const t = makeTrack(k, sd);
      const sl = slots[nextSlot];
      nextSlot = (nextSlot + 1) % SLOTS;
      sl.t0 = ts;
      sl.kind = k;
      sl.pts = t.pts;
      sl.ions = t.ions;
    };
    const clearSlots = () => slots.forEach((s) => ((s.t0 = -99), (s.pts = []), (s.ions = [])));
    const thickOf = (k: Kind) => (k === 'alpha' ? 0.2 : k === 'beta' ? 0.12 : 0.14);

    // ------------------------------------------------------------------ labels, inset, controls
    const hud = st.hud;
    const aPool = hud.anchor(L('felt'), [-W / 2, H + 0.5, W / 2], { dx: 0, dy: -10 });
    const aPlate = hud.anchor('', [W / 2, -0.5, W / 2], { dx: 8, dy: 4 });
    const aLayer = hud.anchor(L('layer'), [W / 2, 0, W / 2], { color: th.accent, dx: 8, dy: 0 });
    const aIons = hud.anchor(L('ions'), [0, 0, 0], { color: th.accent, dx: 10, dy: -8 });
    const aDrops = hud.anchor(L('droplets'), [0, 0, 0], { dx: 10, dy: 10 });
    const aKind = hud.anchor('', [W / 2, H + 0.5, W / 2], { dx: 0, dy: -24, align: 'right' });
    const aAlpha = hud.anchor(L('alpha'), [-W / 2 + 4, 0, 0], { dx: 4, dy: 18 });
    const aScale = hud.anchor('5 cm', [-7.5, -4.8, W / 2 + 0.5], { mono: true, align: 'center', dy: 12 });
    const aNone = hud.anchor(L('noLayer'), [0, H / 2, 0], { color: th.accent, align: 'center' });
    const hTL = hud.fixed('left:14px;top:10px;line-height:1.55;white-space:normal;max-width:calc(100% - 28px)');
    const hNote = hud.fixed('right:14px;top:62px;text-align:right;opacity:.7;max-width:46%;white-space:normal');

    // inset: p_v and p_sat against height, band shaded, threshold edges
    const cv = document.createElement('canvas');
    cv.style.cssText = 'position:absolute;pointer-events:none;z-index:1';
    ctx.container.appendChild(cv);
    const drawInset = () => {
      const w = st.size.w;
      const narrow = w < 600;
      const iw = narrow ? 118 : 156;
      const ih = narrow ? 104 : 140;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = iw * dpr;
      cv.height = ih * dpr;
      cv.style.width = `${iw}px`;
      cv.style.height = `${ih}px`;
      cv.style.right = '14px';
      if (narrow) {
        cv.style.top = '62px';
        cv.style.bottom = '';
      } else {
        cv.style.top = '92px';
        cv.style.bottom = '';
      }
      const g = cv.getContext('2d')!;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, iw, ih);
      const px = 8;
      const pt = 6;
      const pw = iw - px - 6;
      const ph = ih - pt - 22;
      const X = (v: number) => px + v * pw;
      const Y = (z: number) => pt + ph * (1 - z);
      g.font = `10px ${getComputedStyle(ctx.container).fontFamily || 'sans-serif'}`;
      g.fillStyle = th.fg;
      g.strokeStyle = th.fg;
      g.globalAlpha = 0.5;
      g.lineWidth = 1;
      g.strokeRect(px, pt, pw, ph);
      g.globalAlpha = 1;
      if (model.has) {
        g.fillStyle = th.accent;
        g.globalAlpha = 0.14;
        g.fillRect(px, Y(model.hi), pw, Y(model.lo) - Y(model.hi));
        g.globalAlpha = 0.6;
        g.setLineDash([3, 3]);
        g.strokeStyle = th.accent;
        for (const z of [model.lo, model.hi]) {
          g.beginPath();
          g.moveTo(px, Y(z));
          g.lineTo(px + pw, Y(z));
          g.stroke();
        }
        g.setLineDash([]);
        g.globalAlpha = 1;
      }
      const curve = (fn: (z: number) => number, col: string, wd: number) => {
        g.strokeStyle = col;
        g.lineWidth = wd;
        g.beginPath();
        for (let i = 0; i <= 60; i++) {
          const z = i / 60;
          i ? g.lineTo(X(fn(z)), Y(z)) : g.moveTo(X(fn(z)), Y(z));
        }
        g.stroke();
      };
      curve(model.ps, th.fg, 1.4);
      curve(model.pv, th.accent, 1.6);
      g.globalAlpha = 0.8;
      g.fillStyle = th.fg;
      g.textAlign = 'left';
      g.fillText(L('pressure'), px, ih - 6);
      g.globalAlpha = 1;
      // curve and band labels (math)
      drawMath(g, 'p_{\\mathrm{sat}}', X(model.ps(0.86)) + 5, Y(0.86), { size: 11, color: th.fg, align: 'left', baseline: 'middle' });
      drawMath(g, 'p_v', X(model.pv(0.5)) + 6, Y(0.5) + (model.has ? -2 : 0), { size: 11, color: th.accent, align: 'left', baseline: 'bottom' });
      if (model.has) drawMath(g, 'S > 3', px + pw - 4, (Y(model.hi) + Y(model.lo)) / 2, { size: 10, color: th.accent, align: 'right', baseline: 'middle' });
    };

    const ui = createFigureControls(ctx, { onChange: () => st.wake() });
    const kindCtl = ui.choice(L('ctlSource'), [{ value: 'alpha', label: 'α' }, { value: 'beta', label: 'β' }, { value: 'muon', label: 'μ' }], kind, (v) => {
      kind = v as Kind;
      restart();
    });
    const newCtl = ui.button(L('ctlNew'), () => {
      seed++;
      restart();
    });
    const tSlider = ui.slider(L('ctlPlate'), { min: -90, max: -60, step: 2, value: tPlate, format: (v) => `${f0(v)} °C` }, (v) => {
      tPlate = v;
      model = mk(aOf(tPlate));
      lastKey = '';
      restart();
    });
    const restart = () => {
      clearSlots();
      lastSpawn = -1;
      ts = ctx.reducedMotion ? 1e3 : 0;
      update(0);
      st.render();
      st.wake();
    };

    const layoutText = () => {
      const w = st.size.w;
      const bar = tSlider.el.parentElement as HTMLElement;
      const narrow = w < 600;
      const barH = bar.style.display !== 'none' ? bar.offsetHeight : 0;
      hTL.style.top = narrow ? `${34 + barH + 6}px` : '10px';
      hTL.style.maxWidth = narrow ? 'calc(100% - 150px)' : '62%';
      hTL.style.fontSize = narrow ? '11px' : '12px';
      hNote.style.display = narrow ? 'none' : '';
      hNote.style.top = '62px';
    };
    const hudText = () => {
      const mono = (t: string) => `<span style="font:11px var(--font-mono,monospace)">${t}</span>`;
      const layerTxt = model.has ? `${L('layerAt')} ${f1(model.lo * H)}–${f1(model.hi * H)} cm ${L('abovePlate')}` : L('noLayer');
      hTL.innerHTML = `${mono(`${L('plate')}: ${f0(tPlate)} °C · ${L('pool')}: +${f0(T_POOL)} °C`)}<br>${layerTxt}<br><span style="opacity:.8">${mono(`S = p_v / p_sat > ${S_CRIT}`)}</span>`;
      hNote.textContent = state === 'muons' ? L('timelapse') : '';
      if (st.size.w < 520 && state !== 'vapour') hTL.innerHTML += `<br>${kind === 'alpha' ? L('alpha') : kind === 'beta' ? L('beta') : L('muonKind')}`;
      layoutText();
    };

    // ------------------------------------------------------------------ per frame
    function update(dt: number) {
      const s = state;
      const reduced = ctx.reducedMotion;
      const key = `${s}|${tPlate}|${kind}`;
      if (key !== lastKey) {
        lastKey = key;
        hudText();
        ui.only(s === 'vapour' ? [tSlider] : [kindCtl, newCtl, tSlider]);
        layoutText();
        drawInset();
      }
      // layer
      band.visible = bandEdge.visible = model.has;
      if (model.has) {
        const y0 = model.lo * H;
        const y1 = model.hi * H;
        band.scale.y = bandEdge.scale.y = Math.max(0.01, y1 - y0);
        band.position.y = bandEdge.position.y = (y0 + y1) / 2;
      }
      // vapour molecules
      molMat.opacity = s === 'vapour' ? 0.3 : 0;
      tintVapour(s === 'vapour' ? 1 : 0.4);
      const T = ts;
      mol.forEach((m, i) => {
        const wob = reduced ? 0 : 1;
        const y = clamp(m.h + wob * 0.012 * Math.sin(T * 0.9 + m.ph), 0.01, 0.99);
        m4.makeTranslation(m.x + wob * 0.4 * Math.sin(T * 0.6 + m.ph * 2), y * H, m.z + wob * 0.4 * Math.cos(T * 0.5 + m.ph));
        molMesh.setMatrixAt(i, m4);
      });
      molMesh.instanceMatrix.needsUpdate = true;
      molMesh.visible = s === 'vapour';

      // source / spawning
      const tracksOn = s !== 'vapour';
      src.visible = s === 'muons' || (s === 'track' && kind !== 'muon');
      const bandMid = model.has ? ((model.lo + model.hi) / 2) * H : 0.3 * H;
      src.position.set(-W / 2 + 0.5, bandMid, 0);
      if (tracksOn && !reduced) {
        if (s === 'track') {
          const period = 3.6;
          const k = Math.floor(ts / period);
          if (k !== lastSpawn) {
            lastSpawn = k;
            spawn(kind, seed + k);
          }
        } else {
          const k = Math.floor(ts / 1.1);
          if (k !== lastSpawn) {
            lastSpawn = k;
            spawn(kind, seed * 31 + k);
            if (kind === 'muon' && k % 4 === 0) spawn('alpha', seed * 17 + k);
          }
        }
      } else if (tracksOn && reduced && slots[0].pts.length === 0) {
        if (s === 'track') spawn(kind, seed);
        else {
          spawn(kind, seed * 31 + 1);
          spawn(kind, seed * 31 + 2);
          if (kind === 'muon') spawn('alpha', seed * 17);
        }
      }
      // draw slots
      let io = 0;
      let firstIon: V3 | null = null;
      let firstDrop: V3 | null = null;
      slots.forEach((sl, si) => {
        const age = reduced ? 0.95 : ts - sl.t0;
        const alive = sl.pts.length > 0 && age >= 0 && age < LIFE && tracksOn;
        const th0 = thickOf(sl.kind);
        const grow = clamp(age / 0.25);
        for (let i = 0; i < PER; i++) {
          const pt = sl.pts[i];
          const k = si * PER + i;
          if (!alive || !pt || !pt.inBand || i / sl.pts.length > grow) {
            dropMesh.setMatrixAt(k, zero);
            continue;
          }
          const a = clamp((age - 0.12) / 0.35);
          const rad = (0.5 + 1.3 * Math.sqrt(clamp((age - 0.12) / 1.0))) * th0 * 0.85;
          const fade = 1 - smooth(1.1, 2.3, age);
          const fall = 0.9 * Math.max(0, age - 0.5) ** 2;
          const sz = a > 0 ? rad * fade : 0;
          m4.makeTranslation(pt.p[0], Math.max(0.05, pt.p[1] - fall), pt.p[2]);
          m4.scale(new THREE.Vector3(sz, sz, sz));
          dropMesh.setMatrixAt(k, sz > 0.002 ? m4 : zero);
          if (sz > 0.01 && !firstDrop) firstDrop = pt.p;
        }
        for (let i = 0; i < PER_ION; i++) {
          const k = si * PER_ION + i;
          const ion = sl.ions[i];
          const ia = 1 - smooth(0.35, 0.7, age);
          if (!alive || !ion || ia < 0.02 || i / Math.max(1, sl.ions.length) > grow || sl.kind === 'muon' && s === 'muons') {
            ionMesh.setMatrixAt(k, zero);
            continue;
          }
          m4.makeTranslation(ion[0], ion[1], ion[2]);
          m4.scale(new THREE.Vector3(ia, ia, ia));
          ionMesh.setMatrixAt(k, m4);
          if (!firstIon) firstIon = ion;
          io++;
        }
      });
      dropMesh.instanceMatrix.needsUpdate = true;
      ionMesh.instanceMatrix.needsUpdate = true;

      // anchors
      const wide = st.size.w >= 520;
      const nrw = !wide;
      aPool.alpha = nrw ? 0 : 1;
      aPlate.el.textContent = `${L('plate')} · ${f0(tPlate)} °C`;
      aPlate.alpha = nrw ? 0 : 1;
      aLayer.alpha = model.has && !nrw ? 1 : 0;
      aLayer.pos = [W / 2, bandMid, W / 2];
      aIons.alpha = s === 'track' && firstIon && !nrw ? 1 : 0;
      if (firstIon) aIons.pos = firstIon;
      aDrops.alpha = s === 'track' && firstDrop && wide ? 1 : 0;
      if (firstDrop) aDrops.pos = firstDrop;
      aAlpha.alpha = s === 'muons' && !nrw ? 1 : 0; // phone: the kind text is in the top-left block
      aAlpha.pos = [-W / 2 + 0.5, bandMid, 0];
      aKind.alpha = tracksOn && !nrw ? 1 : 0;
      aKind.el.textContent = kind === 'alpha' ? L('alpha') : kind === 'beta' ? L('beta') : L('muonKind');
      aNone.alpha = tracksOn && !model.has ? 1 : 0;
      aScale.alpha = 1;
      void dt;
      void io;
    }

    const apply = (s: St, immediate: boolean) => {
      state = s;
      ts = immediate || ctx.reducedMotion ? 1e3 : 0;
      if (s === 'vapour') ts = ctx.reducedMotion ? 1e3 : 0;
      kind = s === 'muons' ? 'muon' : s === 'track' ? 'beta' : kind;
      kindCtl.set(kind);
      clearSlots();
      lastSpawn = -1;
      lastKey = '';
      st.orbit.goTo(poseOf(s, st.size.w < 520), immediate);
      if (ctx.reducedMotion) ts = 1e3;
      update(0);
      st.render();
      st.wake();
    };
    apply('vapour', true);

    return {
      setState(s, opts) {
        if ((STATES as readonly string[]).includes(s)) apply(s as St, opts.immediate);
      },
      resize(w, h) {
        st.resize(w, h);
        ui.resize(w, h);
        st.orbit.goTo(poseOf(state, w < 520), true);
        lastKey = '';
        update(0);
        st.render();
      },
      setActive: (a) => st.setActive(a),
      dispose() {
        ui.dispose();
        cv.remove();
        st.dispose();
      },
    };
  },
};
export default mod;
