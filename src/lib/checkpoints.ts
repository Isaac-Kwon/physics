/**
 * Slides = the reading stops of a topic page (feedback O2, O3, O5, O6, O9, O10, O17).
 *
 * One ▼ press = one slide, like one PowerPoint slide or one animation build:
 *  - inside a scene, each step card is one slide (its centre sits on the scene's anchor line);
 *  - a figure (inline scene, <Figure>, widget) is one slide together with its caption; a heading directly before it
 *    joins it when both fit; the whole figure + caption is centred in the visible area;
 *  - outside scenes, consecutive blocks (heading + prose, asides, Big Number, lists) are grouped into one slide as
 *    long as the group fits in the visible area (a heading starts a new group); groups sit just below the header;
 *  - a block taller than the visible area is paged (▼ scrolls within it first);
 *  - a pinned gallery contributes one slide per item.
 *
 * ONE reference line: the centre of the visible area below the sticky header (`line()`). Step cards are activated
 * (highlight + scene state, src/lib/scroll.ts) when their centre crosses their anchor line, snapping puts the card
 * centre exactly there, and the sticky stage of a two-column scene is centred on the same line (Scene.astro CSS).
 * Anchor per scene layout (read from the scene's CSS `--layout`):
 *   side    (two columns, desktop)       → line()
 *   top     (phones: stage on top)       → centre of the area below the pinned stage
 *   overlay (hook, phone scrub)          → 3/4 down the visible area (card under the figure's centre)
 *
 * Slide list, numbering (`3.4` = layer 3, slide 4) and targets are rebuilt on resize / content size changes and
 * announced with `slides:change`; `checkpoint:change` { index } fires when the current slide changes.
 * Module singleton: the Depth Gauge, StepNav, slide numbers and scroll engine import the same instance.
 */
type LenisLike = { scrollTo(target: number, opts?: Record<string, unknown>): void };

export type SlideKind = 'hero' | 'step' | 'figure' | 'group' | 'item';
export interface Slide {
  kind: SlideKind;
  /** Elements of the slide; els[0] is the anchor (badge position). */
  els: HTMLElement[];
  /** 1-based layer number (0 = page title, layers+1 = related topics / references). */
  layer: number;
  layerId: string;
  /** 1-based index within the layer. */
  index: number;
  /** "3.4" */
  id: string;
  /** Wheel auto-snap target. */
  snap: boolean;
  /** Absolute scroll position for pinned-gallery items. */
  custom?: () => number;
}

const PAD = 24; // px gap between the header and a top-aligned slide
const HYST = 24; // px tolerance for "on the line"
const SNAP_RANGE = 0.4; // fraction of the visible height
const IDLE_MS = 380;

// ---- geometry -----------------------------------------------------------------------------------------------
const geo = { header: 56, vis: 844 };
let probe: HTMLElement | null = null;
const layoutCache = new WeakMap<HTMLElement, string>();
let layoutGen = 0;
const layoutGenOf = new WeakMap<HTMLElement, number>();

export function measure() {
  const hd = document.querySelector<HTMLElement>('.site-header') ?? document.querySelector<HTMLElement>('body > header');
  geo.header = hd ? hd.getBoundingClientRect().height : 56;
  if (!probe) {
    probe = document.createElement('div');
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:var(--vis-h);visibility:hidden;pointer-events:none';
    document.body.appendChild(probe);
  }
  geo.vis = probe.offsetHeight || innerHeight - geo.header;
  // scrollbar-free viewport width for full-bleed figures (100vw includes the scrollbar on Windows)
  document.documentElement.style.setProperty('--vw', `${document.documentElement.clientWidth}px`);
  layoutGen++;
}
export const geometry = () => ({ ...geo, line: geo.header + geo.vis / 2 });
/** Viewport y of the reference line: centre of the visible area below the header. */
export const line = () => geo.header + geo.vis / 2;

/** Layout of a scene as declared by its CSS (`--layout`): side | top | overlay | inline. */
export function layoutOf(scene: HTMLElement): string {
  if (layoutGenOf.get(scene) === layoutGen) return layoutCache.get(scene)!;
  const v = getComputedStyle(scene).getPropertyValue('--layout').trim() || 'side';
  layoutCache.set(scene, v);
  layoutGenOf.set(scene, layoutGen);
  return v;
}

/** Viewport y where the centre of this step card sits when it is the current slide. */
export function anchorY(card: HTMLElement): number {
  const scene = card.closest<HTMLElement>('.scene');
  const l = scene ? layoutOf(scene) : 'side';
  if (l === 'top' && scene) {
    const ph = scene.querySelector<HTMLElement>('.scene__pin')?.offsetHeight ?? 0;
    return geo.header + ph + (geo.vis - ph) / 2;
  }
  if (l === 'overlay') return geo.header + geo.vis * 0.75;
  return line();
}
/** Signed distance (px) from the card centre to its anchor line (negative = above). */
export function cardDelta(card: HTMLElement): number {
  const r = card.getBoundingClientRect();
  return r.top + r.height / 2 - anchorY(card);
}
export const HYSTERESIS = HYST;

// ---- slide list -----------------------------------------------------------------------------------------------
let slides: Slide[] = [];
let built = false;
let targets: number[] = [];
let targetsValid = false;

const CARD = '[data-step] .step__card';
const visible = (el: HTMLElement) => el.offsetHeight > 4 && getComputedStyle(el).display !== 'none';
const isHeading = (el: HTMLElement) => el.matches('h2, h3, h4, .layer__head, .walkthrough__head');
const isFigure = (el: HTMLElement) => el.matches('.fig, .scene, .widget, .gallery');
const span = (els: HTMLElement[]) => {
  let top = Infinity;
  let bottom = -Infinity;
  for (const e of els) {
    const r = e.getBoundingClientRect();
    top = Math.min(top, r.top);
    bottom = Math.max(bottom, r.bottom);
  }
  return { top, bottom, h: bottom - top };
};
const fits = (els: HTMLElement[]) => span(els).h <= geo.vis - 2 * PAD;

function build(): Slide[] {
  measure();
  const out: Slide[] = [];
  const hero = document.querySelector<HTMLElement>('.hero');
  if (hero) out.push({ kind: 'hero', els: [hero], layer: 0, layerId: '', index: 0, id: '0', snap: false, custom: () => 0 });
  const sections = [...document.querySelectorAll<HTMLElement>('section[data-layer]')];
  let layerNo = 0;
  let n = 0;
  let layerId = '';
  const add = (kind: SlideKind, els: HTMLElement[], snap: boolean, custom?: () => number) => {
    n++;
    out.push({ kind, els, layer: layerNo, layerId, index: n, id: `${layerNo}.${n}`, snap, custom });
  };
  let group: HTMLElement[] = [];
  const flush = () => {
    if (group.length) add('group', group, false);
    group = [];
  };
  const onlyHeadings = () => group.length > 0 && group.every(isHeading);

  const visit = (child: HTMLElement) => {
    if (!visible(child) || child.matches('script, style, hr, dialog')) return;
    if (child.matches('.aside, .bridge-wrap, .primer') && getComputedStyle(child).float !== 'none') return; // margin note
    const cards = child.matches(CARD) ? [child] : [...child.querySelectorAll<HTMLElement>(CARD)];
    if (cards.length) {
      const wh = child.querySelector<HTMLElement>(':scope > .walkthrough__head');
      if (wh && visible(wh)) {
        if (group.length && !onlyHeadings()) flush();
        group.push(wh);
      }
      flush();
      cards.forEach((c) => add('step', [c], true));
      return;
    }
    if (child.matches('.gallery.is-pinned') && (child as GalleryEl).__itemTarget) {
      flush();
      const g = child as GalleryEl;
      [...child.querySelectorAll<HTMLElement>('.gallery__item')].forEach((it, k) => add('item', [it], true, () => g.__itemTarget!(k)));
      return;
    }
    if (isFigure(child)) {
      const snap = !child.matches('.widget');
      if (onlyHeadings() && fits([...group, child])) {
        add('figure', [...group, child], snap);
        group = [];
      } else {
        flush();
        add('figure', [child], snap);
      }
      return;
    }
    if (isHeading(child) && group.length && !onlyHeadings()) flush();
    if (group.length && !fits([...group, child])) flush();
    group.push(child);
  };

  for (const layer of sections) {
    layerNo++;
    n = 0;
    layerId = layer.id;
    const head = layer.querySelector<HTMLElement>(':scope > .layer__head');
    const h2 = head?.querySelector('h2');
    if (head && h2 && !h2.classList.contains('visually-hidden') && visible(head)) group.push(head);
    const body = layer.querySelector<HTMLElement>(':scope > .layer__body');
    if (body) for (const c of Array.from(body.children) as HTMLElement[]) visit(c);
    flush();
  }
  const after = document.querySelector<HTMLElement>('.topic__after');
  if (after) {
    layerNo++;
    n = 0;
    layerId = '';
    for (const c of Array.from(after.children) as HTMLElement[]) {
      if (!visible(c)) continue;
      flush();
      group.push(c);
    }
    flush();
  }
  return out;
}

type GalleryEl = HTMLElement & { __itemTarget?: (k: number) => number };

export function list(): Slide[] {
  if (!built) {
    slides = build();
    built = true;
    targetsValid = false;
  }
  return slides;
}
export const slideById = (id: string) => list().find((s) => s.id === id);

/** Bottom of the slide's span (viewport px). */
const bottomOf = (s: Slide) => span(s.els).bottom;

function rawTarget(s: Slide, prev: number): number {
  if (s.custom) return s.custom();
  const y = scrollY;
  if (s.kind === 'step') return y + cardDelta(s.els[0]);
  const sp = span(s.els);
  const top = y + sp.top - (geo.header + PAD);
  if (s.kind === 'figure' && sp.h <= geo.vis - 2 * PAD) {
    const centred = y + (sp.top + sp.bottom) / 2 - line();
    return centred > prev + 2 ? centred : top;
  }
  return top;
}

/** Absolute scroll positions of every slide (monotonic, clamped to the scrollable range). */
function getTargets(fresh = false): number[] {
  const all = list();
  if (targetsValid && !fresh && targets.length === all.length) return targets;
  const max = document.documentElement.scrollHeight - innerHeight;
  const out: number[] = [];
  let prev = -Infinity;
  for (const s of all) {
    let t = rawTarget(s, prev);
    if (t <= prev) t = prev + 2;
    prev = t;
    out.push(t);
  }
  targets = out.map((t) => Math.round(Math.max(0, Math.min(max, t))));
  targetsValid = true;
  return targets;
}
export const targetOf = (i: number) => getTargets()[i];
/** Slide is taller than the visible area (▼ pages through it). */
const paged = (s: Slide) => s.kind !== 'step' && s.kind !== 'item' && s.kind !== 'hero' && span(s.els).h > geo.vis - 2 * PAD;

// ---- moving -------------------------------------------------------------------------------------------------
let busy = false;
let aim = -1; // slide a PageDown/PageUp glide is heading to (-1 when none)
let busyTimer = 0;
let idleTimer = 0;
let current = -1;
let autoSnap = false;

const lenis = (): LenisLike | undefined => (window as unknown as { __lenis?: LenisLike }).__lenis;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const glide = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2); // ease-in-out cubic

/**
 * Arrow / key / gauge navigation: a calm eased glide (O17), slower than wheel scrolling — 1.1 s for a short hop,
 * longer for long distances, capped at 1.6 s. Wheel auto-snap passes `fast` (shorter, it only corrects a few px).
 */
function scrollToY(target: number, { fast = false, immediate = false } = {}) {
  const dist = Math.abs(target - scrollY);
  const reduced = reducedMotion();
  busy = true;
  clearTimeout(busyTimer);
  const done = () => {
    busy = false;
    aim = -1;
    update();
  };
  const l = lenis();
  const duration = fast ? Math.min(0.7, 0.35 + dist / 2000) : Math.min(1.6, 1.1 + dist / 4000);
  if (immediate || reduced || dist < 1) {
    if (l) l.scrollTo(target, { immediate: true, force: true });
    else scrollTo({ top: target, behavior: 'auto' });
    busyTimer = window.setTimeout(done, 50);
  } else if (l) {
    l.scrollTo(target, { duration, easing: glide, force: true, onComplete: done });
    busyTimer = window.setTimeout(done, duration * 1000 + 400); // safety net
  } else {
    scrollTo({ top: target, behavior: 'smooth' });
    busyTimer = window.setTimeout(done, 900);
  }
}

export function go(i: number, opts: { immediate?: boolean; fast?: boolean } = {}) {
  const t = getTargets(true)[i];
  if (t === undefined) return;
  scrollToY(t, opts);
}

const lastReached = (T: number[], y: number, tol: number) => {
  let c = -1;
  for (let i = 0; i < T.length; i++) if (T[i] <= y + tol) c = i;
  return c;
};

/** Next slide (or the next page of a slide taller than the screen). */
export function next() {
  const T = getTargets(true);
  const y = scrollY;
  const cur = lastReached(T, y, 8);
  const nxt = T.findIndex((t) => t > y + 8);
  if (cur >= 0 && paged(list()[cur])) {
    const below = bottomOf(list()[cur]) - (innerHeight - PAD);
    if (below > 8) {
      const step = Math.min(below, geo.vis - 3 * PAD);
      if (nxt < 0 || y + step < T[nxt] - 8) return scrollToY(y + step);
    }
  }
  if (nxt >= 0) go(nxt);
}
/** Previous slide (or the start of the current one, when paged into it). */
export function prev() {
  const T = getTargets(true);
  const y = scrollY;
  for (let i = T.length - 1; i >= 0; i--) if (T[i] < y - 8) return go(i);
}
/**
 * PageDown / PageUp: exactly one slide per press, never a page inside a tall slide. Presses during a glide count
 * from the slide being glided to, so three quick presses move three slides. PageUp from part-way into a slide
 * first returns to that slide's start.
 */
export function pageStep(dir: 1 | -1) {
  const T = getTargets(true);
  const y = scrollY;
  let i: number;
  if (busy && aim >= 0) i = aim + dir;
  else if (dir > 0) i = T.findIndex((t) => t > y + 8);
  else {
    const cur = lastReached(T, y, 8);
    i = cur >= 0 && y > T[cur] + 8 ? cur : cur - 1;
  }
  if (i < 0 || i >= T.length) return;
  go(i);
  aim = i;
}
export const hasNext = () => {
  const T = getTargets();
  return T.some((t) => t > scrollY + 8);
};
export const hasPrev = () => getTargets().some((t) => t < scrollY - 8);

function update() {
  const i = lastReached(getTargets(), scrollY, HYST);
  if (i !== current) {
    current = i;
    document.dispatchEvent(new CustomEvent('checkpoint:change', { detail: { index: i } }));
  }
}

let lastInput: 'wheel' | 'key' | 'other' = 'other';
let raf = 0;
function onScroll() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(update);
  if (!autoSnap || busy || lastInput !== 'wheel') return;
  clearTimeout(idleTimer);
  idleTimer = window.setTimeout(() => {
    if (busy) return;
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'SELECT' || a.tagName === 'TEXTAREA')) return;
    if (String(getSelection() ?? '').length > 0) return;
    if (document.documentElement.classList.contains('has-modal')) return;
    // Snap only if the nearest slide of ANY kind is a step card / figure: a text group nearer to the reading
    // position wins, so the reader is never pulled past it.
    const T = getTargets(true);
    let best = -1;
    let bd = Infinity;
    T.forEach((t, i) => {
      const d = Math.abs(t - scrollY);
      if (d < bd) {
        bd = d;
        best = i;
      }
    });
    const s = list()[best];
    if (s && s.snap && bd > 2 && bd < geo.vis * SNAP_RANGE) go(best, { fast: true });
  }, IDLE_MS);
}

/**
 * ↑/↓ move slide by slide (paging through a tall slide), except in form fields, sliders, the gauge and open dialogs.
 * PageDown/PageUp move exactly one slide (pageStep); they also work from the gauge, a focused figure and a field
 * marked `data-page-keys` (the memo), but not in other form fields or sliders, where they have their own meaning.
 */
function onKey(e: KeyboardEvent) {
  lastInput = 'key';
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
  const page = e.key === 'PageDown' || e.key === 'PageUp';
  const down = e.key === 'ArrowDown' || e.key === 'PageDown';
  const up = e.key === 'ArrowUp' || e.key === 'PageUp';
  if (!down && !up) return;
  const t = e.target instanceof HTMLElement ? e.target : null;
  const skip = page
    ? 'input, select, textarea:not([data-page-keys]), [contenteditable]:not([data-page-keys]), [role="slider"], dialog'
    : 'input, select, textarea, [contenteditable], [data-gauge], [role="slider"], dialog';
  if (t && (t.closest(skip) || (t.isContentEditable && !t.closest('[data-page-keys]')))) return;
  if (document.documentElement.classList.contains('has-modal')) return;
  e.preventDefault();
  if (page) pageStep(down ? 1 : -1);
  else if (down) next();
  else prev();
}

let rebuildTimer = 0;
/** Rebuild the slide list (grouping depends on heights) and notify listeners. */
export function rebuild() {
  built = false;
  list();
  getTargets(true);
  current = -2;
  update();
  document.dispatchEvent(new CustomEvent('slides:change'));
}
const scheduleRebuild = (ms = 250) => {
  clearTimeout(rebuildTimer);
  rebuildTimer = window.setTimeout(rebuild, ms);
};

let started = false;
/** Start tracking (always) and wheel auto-snapping (unless reduced motion: CSS scroll-snap handles that case). */
export function initCheckpoints({ snap }: { snap: boolean }) {
  autoSnap = snap;
  if (started) return;
  started = true;
  measure();
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('wheel', () => (lastInput = 'wheel'), { passive: true });
  addEventListener('touchmove', () => (lastInput = 'wheel'), { passive: true });
  addEventListener('pointerdown', () => (lastInput = 'other'), { passive: true });
  addEventListener('keydown', onKey);
  addEventListener(
    'resize',
    () => {
      measure();
      targetsValid = false;
      scheduleRebuild(200);
    },
    { passive: true },
  );
  document.addEventListener('toggle', () => scheduleRebuild(50), true); // <details> change block heights
  // Content height changes (scenes/widgets mounting, fonts) move slides and may regroup them.
  const content = document.querySelector('.topic__content');
  let lastH = 0;
  if (content)
    new ResizeObserver((es) => {
      const h = es[0].contentRect.height;
      if (Math.abs(h - lastH) < 2) return;
      lastH = h;
      targetsValid = false;
      scheduleRebuild(300);
    }).observe(content);
  addEventListener('load', () => scheduleRebuild(50), { once: true });
  // for review scripts / the console: current slide id
  const w = window as unknown as { __slide?: () => string; __slides?: () => string[] };
  w.__slide = () => slides[current]?.id ?? '-';
  w.__slides = () => slides.map((s, i) => `${s.id} ${s.kind} @${getTargets()[i]}`);
  rebuild();
}

export const currentIndex = () => current;

// ---- names (Depth Gauge tooltips, O10) ----------------------------------------------------------------------------
const textOf = (el: Element | null | undefined) => {
  if (!el) return '';
  const c = el.cloneNode(true) as HTMLElement;
  c.querySelectorAll('.step__kind, .slide-badge, .katex-mathml, dialog, .fig__num, .layer__tier, svg, script, style').forEach((x) => x.remove());
  return (c.textContent ?? '').replace(/\s+/g, ' ').trim();
};
const sentence = (t: string, max = 90) => {
  const m = /^(.+?[.!?。])(\s|$)/.exec(t);
  const s = m ? m[1] : t;
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
};
/** Short human name of a slide: a step card's first sentence, a figure's caption start, a group's first heading. */
export function slideName(s: Slide): string {
  const el = s.els[0];
  if (s.kind === 'step') return sentence(textOf(el));
  if (s.kind === 'item') return sentence(textOf(el.querySelector('h3') ?? el), 70);
  if (s.kind === 'hero') return sentence(textOf(el.querySelector('h1')), 70);
  const heading = s.els.find((e) => e.matches('h2, h3, h4, .layer__head, .walkthrough__head'));
  if (heading) return sentence(textOf(heading.matches('.layer__head, .walkthrough__head') ? heading.querySelector('h2, h3') : heading), 70);
  if (s.kind === 'figure') {
    const cap = el.querySelector('.fig__caption, .bignum__caption, h3');
    if (cap) return sentence(textOf(cap), 80);
    if (el.matches('.widget')) return sentence(textOf(el.querySelector('h3, h4, legend, label, p')) || (el.dataset.widget ?? ''), 60);
  }
  return sentence(textOf(el), 60);
}
