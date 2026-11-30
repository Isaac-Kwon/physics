/**
 * Slide numbers for feedback (O9): every slide of src/lib/checkpoints.ts gets a small badge `3.4` (layer 3, slide 4)
 * at the top-left of its anchor block. Off by default; toggled by the header button [data-slides-toggle], the N key or
 * `?slides=1` / `?slides=0`, and remembered in localStorage. Clicking a badge copies a deep link `#s-3-4`
 * (src/lib/scroll.ts scrolls there on load).
 */
import { list, type Slide } from './checkpoints';

const KEY = 'physics.slides';
let on = false;
let layer: HTMLElement | null = null;
let badges: { b: HTMLButtonElement; s: Slide }[] = [];
/** Badges placed inside a gallery card (it moves sideways on its own, so document coordinates go stale). */
let inline: HTMLButtonElement[] = [];
let btn: HTMLButtonElement | null = null;

const load = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};
const save = () => {
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
};

export const slideNumbersOn = () => on;

function position() {
  if (!layer) return;
  const sx = scrollX;
  const sy = scrollY;
  for (const { b, s } of badges) {
    const r = s.els[0].getBoundingClientRect();
    if (!r.width && !r.height) {
      b.hidden = true;
      continue;
    }
    b.hidden = false;
    b.style.left = `${Math.max(4, r.left + sx)}px`;
    b.style.top = `${r.top + sy}px`;
  }
}

function render() {
  layer?.remove();
  layer = null;
  badges = [];
  for (const b of inline) b.remove();
  inline = [];
  if (!on) return;
  layer = document.createElement('div');
  layer.className = 'slide-badges';
  const copyLabel = btn?.dataset.labelCopy ?? 'Copy link to slide {id}';
  const copied = btn?.dataset.labelCopied ?? 'Link copied';
  for (const s of list()) {
    if (s.layer === 0) continue;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'slide-badge';
    b.textContent = s.id;
    b.dataset.slide = s.id;
    b.setAttribute('aria-label', copyLabel.replace('{id}', s.id));
    b.addEventListener('click', () => {
      const url = `${location.origin}${location.pathname}#s-${s.id.replace('.', '-')}`;
      const show = () => {
        b.textContent = copied;
        b.classList.add('is-copied');
        setTimeout(() => {
          b.textContent = s.id;
          b.classList.remove('is-copied');
        }, 1400);
      };
      navigator.clipboard?.writeText(url).then(show, () => window.prompt(copyLabel.replace('{id}', s.id), url));
      history.replaceState(null, '', `#s-${s.id.replace('.', '-')}`);
    });
    const card = s.els[0].closest<HTMLElement>('.gallery__item');
    if (card) {
      card.prepend(b);
      inline.push(b);
      continue;
    }
    layer.append(b);
    badges.push({ b, s });
  }
  document.body.append(layer);
  position();
}

function apply() {
  document.documentElement.classList.toggle('slides-on', on);
  btn?.setAttribute('aria-pressed', String(on));
  if (btn) btn.title = (on ? btn.dataset.labelHide : btn.dataset.labelShow) ?? "";
  render();
  document.dispatchEvent(new CustomEvent('slides:numbers', { detail: { on } }));
}
const set = (v: boolean) => {
  on = v;
  save();
  apply();
};

let started = false;
export function initSlideNumbers() {
  if (started) return;
  started = true;
  const p = new URLSearchParams(location.search).get('slides');
  if (p === '1' || p === '0') {
    on = p === '1';
    save();
  } else on = load();
  btn = document.querySelector<HTMLButtonElement>('[data-slides-toggle]');
  if (btn) {
    btn.hidden = false;
    btn.addEventListener('click', () => set(!on));
  }
  addEventListener('keydown', (e) => {
    if (e.key !== 'n' && e.key !== 'N') return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target instanceof HTMLElement ? e.target : null;
    if (t && (t.closest('input, select, textarea, [contenteditable], dialog') || t.isContentEditable)) return;
    set(!on);
  });
  document.addEventListener('slides:change', () => on && render());
  let raf = 0;
  const later = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(position);
  };
  new ResizeObserver(later).observe(document.body);
  addEventListener('resize', later, { passive: true });
  apply();
}
