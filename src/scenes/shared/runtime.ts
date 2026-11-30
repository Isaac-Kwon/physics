/**
 * Scene runtime (PLAN §4.2/§4.3): finds every [data-scene-root] on the page, lazily mounts the scene module when the
 * root is near the viewport, pauses it off-screen and forwards resize. scroll.ts drives it via getController().
 *
 * Light/dark figures (O12): a module that exports `lightReady: true` gets a stage that follows the page theme
 * (`.theme-page` instead of `.theme-dark`, set after the module loads and before mount, so readTheme sees the right
 * color-scheme). When the reader toggles the theme (html[data-theme]), every mounted lightReady scene is disposed and
 * remounted with its last state and progress applied immediately.
 */
import type { SceneContext, SceneInstance, SceneModule, SetStateOptions } from './types';
import { getSharedRenderer } from './renderer';
import { prefersReducedMotion, qualityHint } from '../../lib/device';
import { useT } from '../../i18n';
import { NUMBER_LOCALE, type Lang } from '../../i18n';

export interface SceneController {
  id: string;
  root: HTMLElement;
  setState(state: string, opts: SetStateOptions): void;
  setProgress(p: number): void;
}

let noteUid = 0;
const controllers = new WeakMap<HTMLElement, SceneController>();
const remounters = new Set<() => void>();
export const getController = (root: HTMLElement) => controllers.get(root);

/**
 * Resolve theme tokens to concrete colours *inside the scene's container*.
 * Tokens are `light-dark(…)` expressions (tokens.css; the topic accent too), so reading the raw custom property would
 * return the unresolved expression; a probe element resolves them for the container's color-scheme
 * (`.theme-dark` stage → dark-ground colours; `.theme-page` stage → the page's current scheme).
 */
function readTheme(el: HTMLElement): SceneContext['theme'] {
  const probe = document.createElement('span');
  // transition:none: the reduced-motion rule gives every element a 0.01ms transition, so a colour read right after setting it
  // returned the previous value and every theme colour came out the same (figures blank under reduced motion).
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;transition:none !important';
  el.appendChild(probe);
  const v = (name: string, fallback: string) => {
    probe.style.color = fallback;
    probe.style.color = `var(${name})`;
    return getComputedStyle(probe).color || fallback;
  };
  const mode: 'light' | 'dark' = getComputedStyle(el).colorScheme.includes('dark') ? 'dark' : 'light';
  const theme = { mode, accent: v('--accent', '#5fe1ff'), accent2: v('--accent-2', '#fff'), bg: v('--bg', '#05060a'), fg: v('--fg', '#e8e9ee'), grid: v('--grid', '#1a1e29') };
  probe.remove();
  return theme;
}

function createController(root: HTMLElement): SceneController {
  const id = root.dataset.sceneId ?? '';
  const lang = (root.dataset.lang ?? 'en') as Lang;
  const container = root.querySelector<HTMLElement>('[data-scene-canvas]')!;
  const stage = root.querySelector<HTMLElement>('.scene__stage');
  const t = useT(lang);
  let mod: SceneModule | null = null;
  let instance: SceneInstance | null = null;
  // Last requested state / progress: applied on mount and re-applied (immediately) on a theme remount.
  let lastState: string | null = root.dataset.initialState ?? null;
  let lastOpts: SetStateOptions = { direction: 1, immediate: true };
  let progress: number | null = null;
  let active = false;
  let started = false;
  let generation = 0; // bumps on every (re)mount; stale async mounts are disposed (no two instances in one stage)

  const controller: SceneController = {
    id,
    root,
    setState(state, opts) {
      lastState = state;
      lastOpts = opts;
      instance?.setState(state, opts);
    },
    setProgress(p) {
      progress = p;
      instance?.setProgress?.(p);
    },
  };
  controllers.set(root, controller);

  const context = (): SceneContext => ({
    container,
    getRenderer: getSharedRenderer,
    theme: readTheme(container),
    lang,
    label: (key) => (t(`scene.${id}.${key}`) === `scene.${id}.${key}` ? key : t(`scene.${id}.${key}`)),
    formatNumber: (n, o) => new Intl.NumberFormat(NUMBER_LOCALE[lang], o).format(n),
    reducedMotion: prefersReducedMotion(),
    quality: qualityHint(),
  });

  /** A3 (WCAG 2.1.1): a focusable 3D canvas (orbit.ts) turns with the arrow keys — say so, in the page language. */
  function describeKeyboardCanvases() {
    container.querySelectorAll<HTMLElement>('canvas[tabindex]').forEach((cv, i) => {
      if (cv.hasAttribute('aria-describedby')) return;
      const note = document.createElement('span');
      note.id = `orbit-keys-${id.replace(/\W/g, '-')}-${i}-${++noteUid}`;
      note.className = 'visually-hidden';
      note.textContent = t('scrolly.orbit.keys');
      container.appendChild(note);
      cv.setAttribute('aria-describedby', note.id);
    });
  }

  async function mountInstance() {
    if (!mod) return;
    const gen = ++generation;
    const inst = await mod.mount(context());
    if (gen !== generation) {
      inst.dispose(); // a newer mount (theme toggled again) superseded this one
      return;
    }
    instance = inst;
    root.dataset.sceneReady = '';
    describeKeyboardCanvases();
    const r = container.getBoundingClientRect();
    inst.resize(r.width, r.height);
    const state = lastState ?? mod.states[0];
    if (state) inst.setState(state, { direction: lastOpts.direction, immediate: true });
    if (progress !== null) inst.setProgress?.(progress);
    inst.setActive(active);
  }

  async function start() {
    if (started) return;
    started = true;
    try {
      const { scenes } = await import('../registry');
      const loader = scenes[id];
      if (!loader) return; // build-time placeholder already shown
      mod = (await loader()).default;
      if (mod.lightReady && stage) {
        stage.classList.remove('theme-dark');
        stage.classList.add('theme-page');
      }
      await mountInstance();
      if (mod.lightReady) remounters.add(remount);
    } catch (err) {
      console.warn(`[scene ${id}]`, err);
      const msg = document.createElement('p');
      msg.className = 'scene__error';
      msg.setAttribute('role', 'status');
      msg.textContent = t('scrolly.scene.error');
      container.appendChild(msg);
    }
  }

  /** Theme changed: rebuild the instance with the new colours, same state and progress, no transition. */
  function remount() {
    if (!instance) return;
    instance.setActive(false);
    instance.dispose();
    instance = null;
    container.replaceChildren(); // never leave an old canvas behind (O18)
    mountInstance().catch((err) => console.warn(`[scene ${id}] remount`, err));
  }

  new IntersectionObserver(
    (es) => {
      if (es.some((e) => e.isIntersecting)) {
        void start();
      }
    },
    { rootMargin: '100% 0px' },
  ).observe(root);

  new IntersectionObserver((es) => {
    active = es[es.length - 1].isIntersecting;
    instance?.setActive(active);
  }).observe(root);

  new ResizeObserver((es) => {
    const r = es[0].contentRect;
    instance?.resize(r.width, r.height);
  }).observe(container);

  return controller;
}

let themeWatch = false;
function watchTheme() {
  if (themeWatch) return;
  themeWatch = true;
  let last = document.documentElement.dataset.theme ?? '';
  new MutationObserver(() => {
    const now = document.documentElement.dataset.theme ?? '';
    if (now === last) return;
    last = now;
    // let the new color-scheme apply before reading tokens
    requestAnimationFrame(() => remounters.forEach((fn) => fn()));
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

export function initScenes(): SceneController[] {
  watchTheme();
  return [...document.querySelectorAll<HTMLElement>('[data-scene-root]')]
    .filter((el) => !el.hasAttribute('data-missing'))
    .map((el) => controllers.get(el) ?? createController(el));
}
