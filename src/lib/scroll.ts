/**
 * Client scroll engine (PLAN §3.4, §3.6, §4.3). Imported once per topic/lab page by TopicLayout.
 * Everything is progressive enhancement: the HTML is readable without any of this.
 *
 *  - Lenis smooth scroll (off under prefers-reduced-motion) wired into GSAP's ticker
 *  - Slides / arrows / snapping: src/lib/checkpoints.ts (one reference line for cards, snapping and stages)
 *  - Steps (P2) and scrub (P1): a step becomes current when its card centre crosses its anchor line
 *    (checkpoints.anchorY, with hysteresis) — highlight and setState happen together, so a snapped card is always the
 *    highlighted one and the figure shows its state. Scrub scenes then play the state as a timed build
 *    (setProgress 0→1 over `data-build` s): one ▼ = one animation build, and at rest the state is complete.
 *  - Layer title into the right pane of a leading two-column scene (O8); <Figure> captions under pinned stages (O6)
 *  - Portal (P3), Big Number (P4), Gallery (P6, with lead-in/out), Widgets (P5)
 *  - reduced motion: no smoothing, no pin/zoom; scenes get immediate state changes.
 */
import { prefersReducedMotion } from './device';
import { formatSci } from './format';
import type { Lang } from '../i18n';
import { useT } from '../i18n';
import { cardDelta, geometry, go, HYSTERESIS, initCheckpoints, layoutOf, measure, rebuild, slideById, list } from './checkpoints';

const widgetLoaders = import.meta.glob('../components/widgets/*.svelte');

function initWidgets() {
  const els = document.querySelectorAll<HTMLElement>('[data-widget]:not([data-missing])');
  if (!els.length) return;
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        const el = e.target as HTMLElement;
        const name = el.dataset.widget!;
        const lang = (el.dataset.lang ?? 'en') as Lang;
        const key = Object.keys(widgetLoaders).find((p) => p.endsWith(`/${name}.svelte`));
        if (!key) continue;
        void Promise.all([import('svelte'), widgetLoaders[key]()])
          .then(([{ mount }, mod]) => {
            el.replaceChildren();
            mount((mod as { default: never }).default, { target: el, props: { lang, ...JSON.parse(el.dataset.props || '{}') } });
          })
          .catch((err) => {
            console.warn(`[widget ${name}]`, err);
            const s = el.querySelector('.widget__status');
            if (s) s.textContent = useT(lang)('scrolly.widget.error');
          });
      }
    },
    { rootMargin: '300px 0px' },
  );
  els.forEach((el) => io.observe(el));
}

// ---- figures: captions (O6) --------------------------------------------------------------------------------------
function initFigures() {
  for (const fig of document.querySelectorAll<HTMLElement>('.fig')) {
    const cap = fig.querySelector<HTMLElement>(':scope > .fig__caption');
    if (!cap) continue;
    const stepped = fig.querySelector<HTMLElement>(':scope > .fig__frame > .scene--steps, :scope > .fig__frame > .scene--scrub');
    if (stepped) {
      // keep the caption visible under the pinned stage while the steps scroll
      stepped.querySelector('.scene__pin')?.appendChild(cap);
      continue;
    }
    // inline figure: its stage height leaves room for the caption (Scene.astro uses --cap-h)
    new ResizeObserver(() => fig.style.setProperty('--cap-h', `${cap.offsetHeight}px`)).observe(cap);
  }
}

// ---- layer titles in the right pane (O8) -------------------------------------------------------------------------
type Moved = { layer: HTMLElement; body: HTMLElement; head: HTMLElement; asides: HTMLElement[]; first: HTMLElement; pane: HTMLElement };
const moved: Moved[] = [];
const isInlineAside = (el: HTMLElement) => el.matches('.aside, .primer--missing, .bridge-wrap') && getComputedStyle(el).float === 'none';

function placeLayerHeads() {
  // restore everything first, then decide again for the current viewport
  for (const m of moved.splice(0)) {
    m.layer.insertBefore(m.head, m.body);
    for (const a of m.asides) m.body.insertBefore(a, m.first);
    m.pane.remove();
  }
  for (const layer of document.querySelectorAll<HTMLElement>('section[data-layer]')) {
    const head = layer.querySelector<HTMLElement>(':scope > .layer__head');
    const body = layer.querySelector<HTMLElement>(':scope > .layer__body');
    if (!head || !body || head.classList.contains('layer__head--quiet')) continue;
    const asides: HTMLElement[] = [];
    let first: HTMLElement | null = null;
    for (const c of Array.from(body.children) as HTMLElement[]) {
      if (c.matches('script, style')) continue;
      if (isInlineAside(c)) {
        asides.push(c);
        continue;
      }
      if (c.matches('.aside, .bridge-wrap')) continue; // floating margin note
      first = c;
      break;
    }
    if (!first) continue;
    const scene = first.matches('.scene--steps, .scene--scrub') ? first : first.querySelector<HTMLElement>(':scope.fig > .fig__frame > .scene--steps, :scope.fig > .fig__frame > .scene--scrub');
    if (!scene || layoutOf(scene) !== 'side') continue;
    const steps = scene.querySelector<HTMLElement>(':scope > .scene__steps');
    if (!steps) continue;
    const pane = document.createElement('div');
    pane.className = 'scene__pane-head';
    pane.append(head, ...asides);
    steps.prepend(pane);
    moved.push({ layer, body, head, asides, first, pane });
  }
}

// ---- steps / scrub ------------------------------------------------------------------------------------------------
type StepScene = {
  root: HTMLElement;
  mode: string;
  steps: HTMLElement[];
  cards: HTMLElement[];
  current: number;
  fresh: boolean;
  tween: number;
  ctrl: { setState(s: string, o: { direction: 1 | -1; immediate: boolean }): void; setProgress(p: number): void };
};
const stepScenes: StepScene[] = [];
const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function activate(sc: StepScene, i: number, reduced: boolean) {
  const prev = sc.current;
  const direction: 1 | -1 = i > prev ? 1 : -1;
  sc.current = i;
  sc.steps.forEach((s, j) => s.classList.toggle('is-active', j === i));
  // Above the first card: keep the first state on the stage (no highlight).
  const target = i < 0 ? 0 : i;
  if (i < 0 && prev <= 0) return;
  const state = sc.steps[target].dataset.state;
  if (!state) return;
  // The first state is already on the stage (set at init): don't replay it on first arrival.
  if (sc.fresh && target === 0) {
    sc.fresh = false;
    return;
  }
  sc.fresh = false;
  cancelAnimationFrame(sc.tween);
  const dir: 1 | -1 = i < 0 ? -1 : direction;
  if (sc.mode === 'scrub') {
    if (reduced || dir < 0) {
      sc.ctrl.setState(state, { direction: dir, immediate: reduced });
      sc.ctrl.setProgress(1);
      return;
    }
    sc.ctrl.setState(state, { direction: 1, immediate: false });
    sc.ctrl.setProgress(0);
    const dur = (Number(sc.root.dataset.build) || 1.8) * 1000;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      sc.ctrl.setProgress(easeInOut(p));
      if (p < 1) sc.tween = requestAnimationFrame(tick);
    };
    sc.tween = requestAnimationFrame(tick);
  } else {
    sc.ctrl.setState(state, { direction: dir, immediate: reduced });
  }
}

function updateSteps(reduced: boolean) {
  const vh = innerHeight;
  for (const sc of stepScenes) {
    const r = sc.root.getBoundingClientRect();
    if (r.bottom < -vh || r.top > 2 * vh) continue; // far away: nothing visible changes
    let cand = -1;
    for (let j = 0; j < sc.cards.length; j++) if (cardDelta(sc.cards[j]) <= HYSTERESIS) cand = j;
    // hysteresis going back: the current card stays until its centre is clearly below its line
    if (cand < sc.current && sc.current >= 0 && cardDelta(sc.cards[sc.current]) <= 2 * HYSTERESIS) cand = sc.current;
    if (cand !== sc.current) activate(sc, cand, reduced);
  }
}

// ---- gallery (P6): lead-in/out so the first item is fully visible when pinning begins and the last when it ends ----
function initGalleries(header: () => number, ScrollTrigger: typeof import('gsap/ScrollTrigger').ScrollTrigger) {
  const mq = matchMedia('(min-width: 900px)');
  if (!mq.matches) return;
  document.querySelectorAll<HTMLElement>('[data-gallery]').forEach((g) => {
    const pin = g.querySelector<HTMLElement>('[data-gallery-pin]')!;
    const track = g.querySelector<HTMLElement>('[data-gallery-track]')!;
    const items = [...track.querySelectorAll<HTMLElement>('.gallery__item')];
    g.classList.add('is-pinned');
    const distance = () => Math.max(0, track.scrollWidth - pin.clientWidth);
    const lead = () => geometry().vis * 0.35;
    const setHeight = () => (g.style.height = `${distance() + pin.clientHeight + 2 * lead()}px`);
    setHeight();
    new ResizeObserver(() => {
      setHeight();
      ScrollTrigger.refresh();
    }).observe(pin);
    const xFor = (scrolled: number) => Math.max(0, Math.min(distance(), scrolled - lead()));
    ScrollTrigger.create({
      trigger: g,
      start: () => `top top+=${header()}`,
      end: 'bottom bottom',
      onUpdate: (self) => {
        const scrolled = self.progress * (self.end - self.start);
        track.style.transform = `translate3d(${-xFor(scrolled)}px,0,0)`;
      },
    });
    // checkpoints: one slide per item = the scroll position that centres it in the pin
    (g as HTMLElement & { __itemTarget?: (k: number) => number }).__itemTarget = (k) => {
      const it = items[k];
      const x = Math.max(0, Math.min(distance(), it.offsetLeft + it.offsetWidth / 2 - pin.clientWidth / 2));
      const top = g.getBoundingClientRect().top + scrollY - header();
      return top + lead() + x;
    };
  });
}

/** `#s-3-4` deep links (O9): go to that slide once the layout has settled. */
function initDeepLink() {
  const m = /^#s-(\d+)-(\d+)$/.exec(location.hash);
  if (!m) return;
  const id = `${m[1]}.${m[2]}`;
  const jump = () => {
    const s = slideById(id);
    if (s) go(list().indexOf(s), { immediate: true });
  };
  setTimeout(jump, 60);
  addEventListener('load', () => setTimeout(jump, 300), { once: true });
  setTimeout(jump, 1200);
}

export async function initScrolly(): Promise<void> {
  const reduced = prefersReducedMotion();
  const root = document.documentElement;
  root.classList.add('scrolly-on');
  measure();
  initWidgets();
  initFigures();

  const { initScenes, getController } = await import('../scenes/shared/runtime');
  initScenes();

  const header = () => geometry().header;
  const [{ gsap }, { ScrollTrigger }] = await Promise.all([import('gsap'), import('gsap/ScrollTrigger')]);
  gsap.registerPlugin(ScrollTrigger);

  if (!reduced) {
    const { default: Lenis } = await import('lenis');
    const lenis = new Lenis({ autoRaf: false, anchors: { offset: -48 } });
    (window as unknown as { __lenis?: unknown }).__lenis = lenis;
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  // O8: layer titles into the right pane of a leading two-column scene (desktop only; re-decided on breakpoint change).
  placeLayerHeads();
  const desk = matchMedia('(min-width: 900px)');
  desk.addEventListener('change', () => {
    measure();
    placeLayerHeads();
    rebuild();
  });

  if (!reduced) initGalleries(header, ScrollTrigger);

  // ---- Scenes: steps / scrub / portal ----
  document.querySelectorAll<HTMLElement>('[data-scene-root]:not([data-missing])').forEach((rootEl) => {
    const ctrl = getController(rootEl);
    if (!ctrl) return;
    const mode = rootEl.dataset.mode ?? 'steps';
    if (mode === 'portal') {
      const zoom = rootEl.querySelector<HTMLElement>('.scene__zoom');
      if (reduced) {
        rootEl.classList.add('is-static');
        return;
      }
      ScrollTrigger.create({
        trigger: rootEl,
        start: () => `top top+=${header()}`,
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          const p = self.progress;
          if (zoom) {
            zoom.style.transform = `scale(${1 + p ** 3 * 9})`;
            zoom.style.opacity = String(1 - Math.max(0, p - 0.8) * 5);
          }
          ctrl.setProgress(p);
        },
      });
      return;
    }
    const steps = [...rootEl.querySelectorAll<HTMLElement>('[data-step]')];
    if (!steps.length) return;
    const cards = steps.map((s) => s.querySelector<HTMLElement>('.step__card') ?? s);
    // Show the first step's state before its card arrives (complete, no animation).
    const first = steps[0].dataset.state;
    if (first && !rootEl.dataset.initialState) ctrl.setState(first, { direction: 1, immediate: true });
    stepScenes.push({ root: rootEl, mode, steps, cards, current: -1, fresh: true, tween: 0, ctrl });
  });

  // Slides (O5) — after pane heads and galleries, which change what the slides are.
  initCheckpoints({ snap: !reduced });
  let raf = 0;
  const onScroll = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => updateSteps(reduced));
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  updateSteps(reduced);

  // ---- P4 Big Number ----
  document.querySelectorAll<HTMLElement>('[data-bignumber]').forEach((el) => {
    if (reduced) return;
    const textEl = el.querySelector<HTMLElement>('[data-bignumber-text]');
    if (!textEl) return;
    const value = Number(el.dataset.value);
    const lang = (el.dataset.lang ?? 'en') as Lang;
    const final = textEl.textContent ?? '';
    const big = value >= 1e5;
    const state = { p: 0 };
    ScrollTrigger.create({
      trigger: el,
      start: 'top 70%',
      once: true,
      onEnter: () =>
        gsap.to(state, {
          p: 1,
          duration: 1.8,
          ease: 'power2.out',
          onUpdate: () => {
            const v = big ? value ** state.p : value * state.p;
            textEl.textContent = formatSci(lang, v);
          },
          onComplete: () => {
            textEl.textContent = final;
          },
        }),
    });
  });

  const { initSlideNumbers } = await import('./slide-numbers');
  initSlideNumbers();
  const { initMemo } = await import('./memo');
  initMemo();
  initDeepLink();

  // Images/fonts/sticky layout may shift positions after load.
  window.addEventListener('load', () => ScrollTrigger.refresh(), { once: true });
  // Scenes/widgets above a gallery mount lazily while the reader scrolls and grow the page by thousands of px; a stale
  // trigger start makes the gallery slide sideways before it is pinned, so the first items are already gone.
  const content = document.querySelector<HTMLElement>('.topic__content') ?? document.body;
  let lastH = 0;
  let refreshTimer = 0;
  new ResizeObserver((es) => {
    const h = es[0].contentRect.height;
    if (Math.abs(h - lastH) < 2) return;
    lastH = h;
    clearTimeout(refreshTimer);
    refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 150);
  }).observe(content);
}
