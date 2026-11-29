/**
 * Orbit helpers for rotatable three.js figures (no runtime dependency on three: poses are plain numbers).
 *
 *   const orbit = createOrbit({ element: view.canvas, container: ctx.container, pose, reducedMotion, hint: ctx.label('dragHint'), onWake });
 *   orbit.goTo(presetPose, immediate);   // a step change: animates the camera, unless the reader has already dragged
 *   // each frame:  const moving = orbit.update(dt);  orbit.apply(camera);
 *
 *  - pointer drag (mouse / pen: both axes; touch: both axes when the figure sits beside the text, else `touch-action: pan-y`
 *    so a vertical swipe scrolls the page and only
 *    horizontal-dominant drags rotate), arrow keys when the canvas has focus (it is focusable), NO wheel handling;
 *  - exponential damping; a gentle auto-rotate that stops for good on the first drag and is off under reduced motion;
 *  - a small hint label that fades out on the first interaction;
 *  - once dragged, goTo() only moves target and radius (so the new content stays in frame), the reader's angles are kept.
 *
 * Also here: createHud (text anchored to 3D points, projected each frame), createLoop (one rAF loop that stops itself when
 * nothing moves), cssColor (any CSS colour string -> '#rrggbb' that three.js can parse).
 */

import type { SceneContext } from './types';
import { createThreeView, type ThreeView } from './three-view';

export type V3 = [number, number, number];

export interface OrbitPose {
  /** Azimuth around the vertical (y) axis, radians. */
  az: number;
  /** Polar angle from +y, radians (PI/2 = horizon). */
  polar: number;
  radius: number;
  target: V3;
}

export interface OrbitOptions {
  element: HTMLElement;
  /** Where the hint label goes (position:relative/absolute container). */
  container: HTMLElement;
  pose: OrbitPose;
  reducedMotion: boolean;
  /** Auto-rotate speed in rad/s (0 = off). Default 0.1. */
  autoRotate?: number;
  /** Text of the "Drag to rotate" hint (omit for none). */
  hint?: string;
  hintColor?: string;
  /** Called on any input so the owner can restart its render loop. */
  onWake?: () => void;
}

export interface Orbit {
  /** The reader has rotated the view (drag or keys). */
  readonly dragged: boolean;
  readonly pose: OrbitPose;
  goTo(p: OrbitPose, immediate?: boolean): void;
  /** Advance by dt seconds; true while the camera is still moving (keep rendering). */
  update(dt: number): boolean;
  /** Write position and orientation into a camera (anything with position.set and lookAt). */
  apply(camera: { position: { set(x: number, y: number, z: number): unknown }; lookAt(x: number, y: number, z: number): unknown }): void;
  dispose(): void;
}

const clampPolar = (p: number) => Math.min(Math.PI - 0.12, Math.max(0.12, p));

export function createOrbit(o: OrbitOptions): Orbit {
  const cur: OrbitPose = { ...o.pose, target: [...o.pose.target] };
  const goal: OrbitPose = { ...o.pose, target: [...o.pose.target] };
  const el = o.element;
  const auto = o.reducedMotion ? 0 : (o.autoRotate ?? 0.1);
  let dragged = false;
  let preset = false; // camera is travelling to a preset (slower damping)
  let down: { id: number; x: number; y: number; moved: boolean; touch: boolean } | null = null;

  // Touch: when the figure sits beside the text (tablet / desktop layout), the page can be scrolled on the text column,
  // so the figure takes both axes (touch-action: none). When it fills the width (phone overlay), a vertical swipe must
  // scroll the page, so only horizontal-dominant drags rotate (pan-y). Re-evaluated on resize; touch-action has to be
  // set before the gesture starts, so it can't be decided in pointerdown.
  let touchBoth = false;
  const setTouchMode = () => {
    const w = el.getBoundingClientRect().width;
    touchBoth = w > 0 && w < window.innerWidth * 0.75;
    el.style.touchAction = touchBoth ? 'none' : 'pan-y';
  };
  setTouchMode();
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(setTouchMode) : null;
  ro?.observe(el);
  window.addEventListener('resize', setTouchMode);
  el.style.cursor = 'grab';
  el.style.outlineOffset = '-2px';
  el.tabIndex = 0;
  el.setAttribute('role', 'img');
  if (o.hint) el.setAttribute('aria-label', o.hint);

  let hintEl: HTMLDivElement | null = null;
  if (o.hint) {
    hintEl = document.createElement('div');
    hintEl.textContent = o.hint;
    hintEl.style.cssText = `position:absolute;right:14px;top:34px;padding:3px 10px;border-radius:999px;font:12px/1.3 var(--font-sans,system-ui,sans-serif);color:${o.hintColor ?? 'inherit'};background:color-mix(in srgb, currentColor 10%, transparent);pointer-events:none;opacity:.85;transition:opacity .8s;white-space:nowrap;z-index:2`;
    o.container.appendChild(hintEl);
  }
  const touched = () => {
    if (!dragged) {
      dragged = true;
      if (hintEl) hintEl.style.opacity = '0';
    }
    preset = false;
    o.onWake?.();
  };

  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, touch: e.pointerType === 'touch' };
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    el.style.cursor = 'grabbing';
  };
  const onMove = (e: PointerEvent) => {
    if (!down || e.pointerId !== down.id) return;
    const dx = e.clientX - down.x;
    const dy = e.clientY - down.y;
    down.x = e.clientX;
    down.y = e.clientY;
    if (!down.moved && Math.abs(dx) + Math.abs(dy) < 1) return;
    // touch: only horizontal-dominant drags rotate; vertical ones belong to the page scroll
    if (down.touch && !touchBoth && Math.abs(dy) > Math.abs(dx) * 1.2 && !down.moved) return;
    down.moved = true;
    touched();
    goal.az -= dx * 0.0065;
    if (!down.touch || touchBoth) goal.polar = clampPolar(goal.polar - dy * 0.0065);
  };
  const onUp = (e: PointerEvent) => {
    if (down && e.pointerId === down.id) {
      down = null;
      el.style.cursor = 'grab';
    }
  };
  const onKey = (e: KeyboardEvent) => {
    const k = e.key;
    if (k !== 'ArrowLeft' && k !== 'ArrowRight' && k !== 'ArrowUp' && k !== 'ArrowDown') return;
    e.preventDefault();
    touched();
    if (k === 'ArrowLeft') goal.az -= 0.15;
    if (k === 'ArrowRight') goal.az += 0.15;
    if (k === 'ArrowUp') goal.polar = clampPolar(goal.polar - 0.1);
    if (k === 'ArrowDown') goal.polar = clampPolar(goal.polar + 0.1);
  };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', onUp);
  el.addEventListener('keydown', onKey);

  const settle = () => {
    cur.az = goal.az;
    cur.polar = goal.polar;
    cur.radius = goal.radius;
    cur.target = [...goal.target];
  };

  return {
    get dragged() {
      return dragged;
    },
    pose: cur,
    goTo(p, immediate) {
      goal.radius = p.radius;
      goal.target = [...p.target];
      if (!dragged) {
        goal.az = p.az;
        goal.polar = p.polar;
      }
      preset = true;
      if (immediate || o.reducedMotion) {
        settle();
        preset = false;
      }
      o.onWake?.();
    },
    update(dt) {
      if (auto && !dragged && dt > 0) goal.az += auto * dt;
      const k = dt > 0 ? 1 - Math.exp(-dt / (preset ? 0.45 : 0.09)) : 1;
      cur.az += (goal.az - cur.az) * k;
      cur.polar += (goal.polar - cur.polar) * k;
      cur.radius += (goal.radius - cur.radius) * k;
      for (let i = 0; i < 3; i++) cur.target[i] += (goal.target[i] - cur.target[i]) * k;
      const err = Math.abs(goal.az - cur.az) + Math.abs(goal.polar - cur.polar) + Math.abs(goal.radius - cur.radius) + Math.abs(goal.target[0] - cur.target[0]) + Math.abs(goal.target[1] - cur.target[1]) + Math.abs(goal.target[2] - cur.target[2]);
      if (err < 1e-4) {
        settle();
        preset = false;
      }
      return err >= 1e-4 || (auto > 0 && !dragged);
    },
    apply(camera) {
      const sp = Math.sin(cur.polar);
      const [tx, ty, tz] = cur.target;
      camera.position.set(tx + cur.radius * sp * Math.sin(cur.az), ty + cur.radius * Math.cos(cur.polar), tz + cur.radius * sp * Math.cos(cur.az));
      camera.lookAt(tx, ty, tz);
    },
    dispose() {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('keydown', onKey);
      ro?.disconnect();
      window.removeEventListener('resize', setTouchMode);
      hintEl?.remove();
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------

/** One rAF loop: `step(dt)` returns true to run again. start() is idempotent; setActive(false) pauses. */
export function createLoop(step: (dt: number) => boolean) {
  let raf = 0;
  let active = false;
  let last = 0;
  const tick = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (step(dt) && active) raf = requestAnimationFrame(tick);
  };
  const start = () => {
    if (!active || raf) return;
    last = 0;
    raf = requestAnimationFrame(tick);
  };
  return {
    start,
    setActive(a: boolean) {
      active = a;
      if (a) start();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    dispose() {
      active = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------

export interface Anchor {
  el: HTMLElement;
  pos: V3;
  /** Pixel offset from the projected point. */
  dx: number;
  dy: number;
  /** 0..1 opacity (0 hides it). */
  alpha: number;
}

export interface Hud {
  /** Text fixed to the panel (top-left etc.): returns the element. */
  fixed(css: string, mono?: boolean): HTMLDivElement;
  /** Text attached to a 3D point. */
  anchor(text: string, pos: V3, o?: { dx?: number; dy?: number; color?: string; mono?: boolean; align?: 'left' | 'center' | 'right' }): Anchor;
  /** Re-project all anchors (call after the camera has been applied). `camera` must have up-to-date matrices. */
  update(camera: { updateMatrixWorld(): void; matrixWorldInverse: { elements: number[] }; projectionMatrix: { elements: number[] } }, w: number, h: number): void;
  dispose(): void;
}

export function createHud(container: HTMLElement, th: { fg: string; bg: string }): Hud {
  const root = document.createElement('div');
  root.style.cssText = 'position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:1';
  container.appendChild(root);
  const base = `position:absolute;white-space:nowrap;color:${th.fg};text-shadow:0 0 3px ${th.bg},0 0 3px ${th.bg},0 0 6px ${th.bg};`;
  const anchors: Anchor[] = [];
  return {
    fixed(css, mono) {
      const d = document.createElement('div');
      d.style.cssText = `${base}font:${mono ? '11px/1.3 var(--font-mono,ui-monospace,monospace)' : '12px/1.3 var(--font-sans,system-ui,sans-serif)'};${css}`;
      root.appendChild(d);
      return d;
    },
    anchor(text, pos, o = {}) {
      const d = document.createElement('div');
      d.textContent = text;
      const al = o.align ?? 'left';
      d.style.cssText = `${base}font:${o.mono ? '11px/1.3 var(--font-mono,ui-monospace,monospace)' : '12px/1.3 var(--font-sans,system-ui,sans-serif)'};${o.color ? `color:${o.color};` : ''}transform:translate(${al === 'center' ? '-50%' : al === 'right' ? '-100%' : '0'},-50%);opacity:0`;
      root.appendChild(d);
      const a: Anchor = {
        el: d,
        pos,
        dx: o.dx ?? 0,
        dy: o.dy ?? 0,
        alpha: 0,
      };
      anchors.push(a);
      return a;
    },
    update(camera, w, h) {
      camera.updateMatrixWorld();
      const v = camera.matrixWorldInverse.elements;
      const p = camera.projectionMatrix.elements;
      for (const a of anchors) {
        const al = a.alpha;
        if (al <= 0.01) {
          a.el.style.opacity = '0';
          continue;
        }
        const [x, y, z] = a.pos;
        const vx = v[0] * x + v[4] * y + v[8] * z + v[12];
        const vy = v[1] * x + v[5] * y + v[9] * z + v[13];
        const vz = v[2] * x + v[6] * y + v[10] * z + v[14];
        const cx = p[0] * vx + p[4] * vy + p[8] * vz + p[12];
        const cy = p[1] * vx + p[5] * vy + p[9] * vz + p[13];
        const cw = p[3] * vx + p[7] * vy + p[11] * vz + p[15];
        if (cw <= 0) {
          a.el.style.opacity = '0';
          continue;
        }
        a.el.style.opacity = String(al);
        a.el.style.left = `${((cx / cw) * 0.5 + 0.5) * w + a.dx}px`;
        a.el.style.top = `${(1 - ((cy / cw) * 0.5 + 0.5)) * h + a.dy}px`;
      }
    },
    dispose() {
      root.remove();
    },
  };
}

/** Any CSS colour (rgb(), color(srgb …), oklch …) -> '#rrggbb' via a 1-px canvas, so three.js can always parse it. */
export function cssColor(css: string): string {
  const c = document.createElement('canvas');
  c.width = c.height = 1;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#000';
  g.fillStyle = css;
  g.fillRect(0, 0, 1, 1);
  const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
  return '#' + [r, gg, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------------------------------------------

type ThreeNS = typeof import('three');

export interface Stage3DOptions {
  pose: OrbitPose;
  fov?: number;
  autoRotate?: number;
  /** Advance the figure by dt seconds; return true while it still animates. */
  tick(dt: number): boolean;
}

export interface Stage3D {
  T: ThreeNS;
  view: ThreeView;
  scene: import('three').Scene;
  camera: import('three').PerspectiveCamera;
  orbit: Orbit;
  hud: Hud;
  /** Theme colours as three.js colours (+ a blend helper: mix(k) = bg -> fg). */
  c: { bg: import('three').Color; fg: import('three').Color; accent: import('three').Color; accent2: import('three').Color; mix(k: number): import('three').Color };
  size: { w: number; h: number };
  /** Draw one frame now (no simulation step). */
  render(): void;
  /** Make sure the loop runs (call after changing anything). */
  wake(): void;
  setActive(a: boolean): void;
  resize(w: number, h: number): void;
  dispose(): void;
}

/** three.js scene on the shared renderer with a draggable orbit camera, HUD layer and a self-stopping loop. */
export async function createStage3D(ctx: SceneContext, T: ThreeNS, o: Stage3DOptions): Promise<Stage3D> {
  const view = await createThreeView(ctx);
  const th = ctx.theme;
  const col = (s: string) => new T.Color(cssColor(s));
  const bg = col(th.bg);
  const fg = col(th.fg);
  const c = { bg, fg, accent: col(th.accent), accent2: col(th.accent2), mix: (k: number) => bg.clone().lerp(fg, k) };
  const scene = new T.Scene();
  scene.background = bg;
  const camera = new T.PerspectiveCamera(o.fov ?? 35, 1, 0.05, 200);
  const size = { w: 1, h: 1 };
  const hud = createHud(ctx.container, { fg: th.fg, bg: th.bg });
  let loop: ReturnType<typeof createLoop>;
  const orbit = createOrbit({
    element: view.canvas,
    container: ctx.container,
    pose: o.pose,
    reducedMotion: ctx.reducedMotion,
    autoRotate: o.autoRotate,
    hint: ctx.label('dragHint'),
    hintColor: th.fg,
    onWake: () => loop?.start(),
  });
  const render = () => {
    orbit.apply(camera);
    camera.updateMatrixWorld();
    hud.update(camera, size.w, size.h);
    view.render(scene, camera);
  };
  loop = createLoop((dt) => {
    const moving = orbit.update(dt || 1 / 60);
    const sim = o.tick(dt);
    render();
    return moving || sim;
  });
  return {
    T,
    view,
    scene,
    camera,
    orbit,
    hud,
    c,
    size,
    render,
    wake: () => loop.start(),
    setActive: (a) => loop.setActive(a),
    resize(w, h) {
      size.w = Math.max(1, w);
      size.h = Math.max(1, h);
      view.resize(size.w, size.h);
      camera.aspect = size.w / size.h;
      // keep the figure in frame on tall/narrow panels: widen the vertical field of view
      camera.fov = (o.fov ?? 35) * Math.max(1, Math.min(1.7, 1.25 / camera.aspect));
      camera.updateProjectionMatrix();
      render();
    },
    dispose() {
      loop.dispose();
      orbit.dispose();
      hud.dispose();
      view.dispose();
      scene.traverse((ob) => {
        const m = ob as import('three').Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as import('three').Material | import('three').Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
    },
  };
}
