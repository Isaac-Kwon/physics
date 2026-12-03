/**
 * Memo (hidden): a small panel (bottom left) with one memo field per slide of src/lib/checkpoints.ts.
 *
 *  - The field follows the current slide (it stays on its slide while you type). Every keystroke is saved in
 *    localStorage, per page, so closing the tab or the browser at any moment loses nothing (saved again on IME end,
 *    change and pagehide; a failed write is shown). Other open tabs pick up changes (storage event).
 *  - A memo belongs to a block of the page, not to a slide number: it is saved against the block's permanent anchor
 *    (`anchorOf`: the MDX marker id of src/lib/remark-memo-anchors.mjs, a layer id, …). Rewriting the text, adding
 *    content or pages, or another screen size that groups the slides differently do not move it. A memo whose block
 *    is gone is listed under "Slide not found" with its last number, and can be attached to the current slide.
 *    Memos saved under a slide number (before the anchors) move to the anchor of that slide once the page settles.
 *  - ‹ › jump to the previous / next slide with a memo on this page; "List" shows the memos of this page (click =
 *    go to that slide) and of the other pages (links). Slides with a memo get a dot on their slide-number badge and
 *    on their Depth Gauge tick.
 *  - Quote: select text on the page and a "Quote in memo" button appears; it adds `> the text` to the memo of the
 *    slide the text belongs to (KaTeX becomes `$tex$`).
 *  - ⋯: copy all / copy this page as Markdown, download a .md file, import (paste or pick an exported file; memos of
 *    the same slide are overwritten, others kept), clear all.
 *  - The panel is dragged by its bar (position remembered, kept inside the window); a double click on the bar resets it.
 *  - Memo window (desktop browsers and the installed app; not on touch devices), src/lib/memo-window.ts:
 *      ⧉            the editor moves to a window of its own (the panel here hides), with an optional pane showing all
 *                   memos read only (Markdown or rendered preview);
 *      ⋯ → All memos in a window   the panel stays here, the window shows all memos only.
 *    The window follows this tab's current slide; PageDown / PageUp in it turn this page. Closing it (or "Back to
 *    page") brings the panel back. Store, labels and the message format: src/lib/memo-store.ts.
 *
 * Export format: `exported time: …`, then per page `# <page title>` and per memo `[3.4 m:k3x9]` (number when
 * exported, anchor) + a fenced block. Pages are matched by title on import; a page not seen in this browser yet is
 * kept under its title and joined to the page on its first visit. Files from before the anchors (`[3.4]`) still import.
 *
 * Not linked anywhere. Switched on and off by typing m e m o (physical keys, so the Korean IME does not matter)
 * outside a form field, or with `?memo=1` / `?memo=0`; the state is remembered.
 */
import { list, currentIndex, go, pageStep, type Slide } from './checkpoints';
import {
  BY_TITLE, CHANNEL, KEY_DATA, KEY_ON, KEY_POS, KEY_SIZE, KEY_VIEW, L, bindFileDrop, canPopOut, downloadMarkdown,
  exportMarkdown, fill, hrefOf, importMarkdown, isNum, keysOf, numOf, read, same, saveMemo, total, winName, winUrl,
  write, type LinkMsg,
} from './memo-store';

const SEQ = ['KeyM', 'KeyE', 'KeyM', 'KeyO'];

const page = () => location.pathname.replace(/\/+$/, '') || '/';
const title = () => (document.querySelector('.hero h1')?.textContent ?? document.title).replace(/\s+/g, ' ').trim();

// ---- anchors: which memo belongs to which slide -------------------------------------------------------------------
/** Permanent anchor of one element of a slide (null: none, the slide then falls back to its number). */
function anchorOf(el: HTMLElement): string | null {
  if (el.matches('.hero')) return 'hero';
  const step = el.closest<HTMLElement>('[data-step]');
  if (step) {
    if (step.dataset.m) return `m:${step.dataset.m}`;
    const scene = step.closest('[data-scene-id]')?.getAttribute('data-scene-id');
    return scene && step.dataset.state ? `step:${scene}:${step.dataset.state}` : null;
  }
  if (el.dataset.m) return `m:${el.dataset.m}`;
  if (el.matches('.layer__head')) {
    const id = el.closest('section[data-layer]')?.id;
    return id ? `layer:${id}` : null;
  }
  const own = el.closest<HTMLElement>('[data-m]'); // e.g. the head of a <Walkthrough>
  if (own) return `m:${own.dataset.m}`;
  const after = el.closest('.topic__after') && (el.id || el.classList[0]);
  return after ? `after:${after}` : null;
}

/** Anchor → slide index for the current slide list (rebuilt with it). */
let anchorCache: { slides: Slide[]; map: Map<string, number> } | null = null;
function anchorMap() {
  const slides = list();
  if (anchorCache?.slides === slides) return anchorCache.map;
  const map = new Map<string, number>();
  slides.forEach((s, i) => {
    for (const el of s.els) {
      const a = anchorOf(el);
      if (a && !map.has(a)) map.set(a, i);
    }
  });
  anchorCache = { slides, map };
  return map;
}

/** Slide index of a memo key on this page; -1 when its block is not on the page (any more). */
function indexOf(key: string): number {
  const i = anchorMap().get(key);
  if (i !== undefined) return i;
  return isNum(key) ? list().findIndex((s) => s.id === key) : -1;
}

/** Memo key of a slide: an anchor of it that has a memo, an old number memo, its first anchor, its number. */
function keyOf(s: Slide): string {
  const memos = read()[page()]?.memos ?? {};
  const anchors = s.els.map(anchorOf).filter((a): a is string => !!a);
  return anchors.find((a) => memos[a]?.trim()) ?? (memos[s.id]?.trim() ? s.id : (anchors[0] ?? s.id));
}

/**
 * Numbering settles after load (lazy figures mount and regroup the slides); until then old number memos are not
 * moved and the stored numbers are not rewritten.
 */
let settled = false;

/** Memos saved under a slide number (before the anchors) move to that slide's anchor. */
function migrate() {
  if (!settled) return;
  const s = read();
  const p = s[page()];
  if (!p) return;
  let changed = false;
  for (const k of Object.keys(p.memos)) {
    if (!isNum(k)) continue;
    const a = list()
      .find((x) => x.id === k)
      ?.els.map(anchorOf)
      .find((x): x is string => !!x);
    if (!a) continue;
    const text = p.memos[k];
    p.memos[a] = p.memos[a]?.trim() ? `${p.memos[a].replace(/\s+$/, '')}\n\n${text}` : text;
    p.nums = { ...p.nums, [a]: k };
    delete p.memos[k];
    delete p.nums[k];
    changed = true;
  }
  if (changed) write(s);
}

/** Keep each memo's stored number (order, export, other pages' lists, the memo window) in step with the page. */
function syncNums() {
  if (!settled) return;
  const s = read();
  const p = s[page()];
  if (!p) return;
  p.nums ??= {};
  let changed = false;
  for (const k of Object.keys(p.memos)) {
    const i = indexOf(k);
    if (i < 0 || isNum(k)) continue;
    if (p.nums[k] !== list()[i].id) {
      p.nums[k] = list()[i].id;
      changed = true;
    }
  }
  if (changed) write(s);
}

/** An imported page kept under its title becomes this page on its first visit (fills only slides without a memo). */
function adopt() {
  const s = read();
  const t = title();
  const keys = Object.keys(s).filter((k) => k.startsWith(BY_TITLE) && same(s[k].title, t));
  if (!keys.length) return;
  const p = (s[page()] ??= { title: t, memos: {} });
  p.nums ??= {};
  for (const k of keys) {
    for (const [id, v] of Object.entries(s[k].memos))
      if (!p.memos[id]?.trim()) {
        p.memos[id] = v;
        p.nums[id] = numOf(s[k], id);
      }
    delete s[k];
  }
  write(s);
}

// ---- panel --------------------------------------------------------------------------------------------------------
let on = false;
let panel: HTMLElement | null = null;
let field: HTMLTextAreaElement | null = null;
let previewBox: HTMLElement | null = null;
let label: HTMLElement | null = null;
let count: HTMLElement | null = null;
let listBox: HTMLElement | null = null;
let previewing = false;
let renderMod: Promise<typeof import('./memo-render')> | null = null;
let renderSeq = 0;
/** The memo in the field: its key and the number of its slide now. */
let cur = { key: '', num: '' };

const $ = <T extends HTMLElement>(sel: string) => panel!.querySelector<T>(sel)!;

function renderPreview() {
  if (!previewBox || !field || !previewing) return;
  const text = field.value;
  const seq = ++renderSeq;
  if (!text.trim()) {
    previewBox.replaceChildren();
    const p = document.createElement('p');
    p.className = 'memo__empty';
    p.textContent = L().empty;
    previewBox.append(p);
    requestAnimationFrame(place);
    return;
  }
  renderMod ??= import('./memo-render');
  void renderMod.then(({ fillMemoBody }) => {
    if (!previewBox || !previewing || seq !== renderSeq) return;
    fillMemoBody(previewBox, text);
    requestAnimationFrame(place);
  });
}

function setPreview(v: boolean) {
  if (!field || !previewBox || !panel) return;
  previewing = v;
  field.hidden = v;
  previewBox.hidden = !v;
  panel.querySelector('[data-act="preview"]')?.setAttribute('aria-pressed', String(v));
  if (v) renderPreview();
  else requestAnimationFrame(place);
}

/** Show a slide's memo (or the given memo of it, when several memos ended up on one slide). */
function show(s: Slide | undefined, key?: string) {
  if (!field || !label) return;
  cur = s ? { key: key ?? keyOf(s), num: s.id } : { key: '', num: '' };
  label.textContent = cur.key ? `${L().name} ${cur.num}` : L().name;
  field.disabled = !cur.key;
  field.value = cur.key ? (read()[page()]?.memos[cur.key] ?? '') : '';
  if (previewing) renderPreview();
}

/** This page's memos found on the page, in slide order: [key, slide index]. */
const placed = () =>
  keysOf(read()[page()])
    .map((k) => [k, indexOf(k)] as const)
    .filter(([, i]) => i >= 0)
    .sort((a, b) => a[1] - b[1]);
const curIndex = () => (cur.key && indexOf(cur.key) >= 0 ? indexOf(cur.key) : currentIndex());

/** Count, ‹ › state, the list and the dots on badges / gauge ticks. */
function refresh() {
  document.documentElement.classList.toggle('memo-on', on);
  if (!panel) return;
  const at = placed();
  const set = new Set(at.map(([, i]) => list()[i].id));
  document.querySelectorAll<HTMLElement>('.slide-badge[data-slide], .gauge__sub[data-slide]').forEach((el) => {
    el.classList.toggle('has-memo', on && set.has(el.dataset.slide!));
  });
  if (count) count.textContent = String(total());
  const ci = curIndex();
  $<HTMLButtonElement>('[data-act="prev"]').disabled = !at.some(([, i]) => i < ci);
  $<HTMLButtonElement>('[data-act="next"]').disabled = !at.some(([, i]) => i > ci);
  if (listBox && !listBox.hidden) renderList();
}

/** PageDown/PageUp pressed in the field: it follows the slide while focused, until the next keystroke that types. */
let paging = false;

function follow() {
  if (!on) return;
  sendState();
  if (document.activeElement === field && !paging) return;
  show(list()[currentIndex()]);
  refresh();
}

function save() {
  if (!field || !cur.key) return;
  const ok = saveMemo(page(), title(), cur.key, cur.num, field.value);
  panel?.classList.toggle('is-unsaved', !ok);
  if (label) label.textContent = ok ? `${L().name} ${cur.num}` : `⚠ ${L().name} ${cur.num} · ${L().unsaved}`;
  refresh();
}

function goTo(key: string) {
  const i = indexOf(key);
  if (i < 0) return;
  show(list()[i], key);
  go(i);
  refresh();
}

/** ‹ ›: the previous / next memo of this page (by slide order). */
function step(dir: 1 | -1) {
  const ci = curIndex();
  const at = placed();
  const hit = dir > 0 ? at.find(([, i]) => i > ci) : at.reverse().find(([, i]) => i < ci);
  if (hit) goTo(hit[0]);
}

/** A memo whose block is gone joins the memo of the current slide. */
function attach(key: string) {
  const s = list()[currentIndex()];
  const p = read()[page()];
  if (!s || !p?.memos[key]) return;
  const to = keyOf(s);
  if (to === key || !confirm(`${L().attach} (${s.id})?`)) return;
  const old = p.memos[to]?.replace(/\s+$/, '') ?? '';
  saveMemo(page(), title(), to, s.id, old ? `${old}\n\n${p.memos[key]}` : p.memos[key]);
  saveMemo(page(), title(), key, '', '');
  show(s, to);
  refresh();
  sendState();
}

const firstLine = (t: string) => {
  const l = t.split('\n').find((x) => x.trim()) ?? '';
  return l.length > 80 ? `${l.slice(0, 79)}…` : l;
};

function renderList() {
  if (!listBox) return;
  const l = L();
  const s = read();
  listBox.replaceChildren();
  const head = (text: string, sub = '') => {
    const h = document.createElement('p');
    h.className = 'memo__head';
    h.textContent = text;
    if (sub) {
      const em = document.createElement('span');
      em.textContent = ` · ${sub}`;
      h.append(em);
    }
    listBox!.append(h);
  };
  const row = (el: HTMLElement, num: string, text: string) => {
    el.className = 'memo__row';
    const a = document.createElement('span');
    a.className = 'memo__rid';
    a.textContent = num;
    const b = document.createElement('span');
    b.textContent = firstLine(text);
    el.append(a, b);
    listBox!.append(el);
    return el;
  };
  const button = (num: string, text: string, onClick: () => void, title = '') => {
    const b = row(document.createElement('button'), num, text) as HTMLButtonElement;
    b.type = 'button';
    if (title) b.title = title;
    b.addEventListener('click', onClick);
    return b;
  };
  const here = s[page()];
  head(l.thisPage);
  const at = placed();
  if (!at.length) {
    const p = document.createElement('p');
    p.className = 'memo__empty';
    p.textContent = l.empty;
    listBox.append(p);
  }
  for (const [k, i] of at) {
    const b = button(list()[i].id, here!.memos[k], () => goTo(k));
    if (k === cur.key) b.setAttribute('aria-current', 'true');
  }
  const lost = keysOf(here).filter((k) => indexOf(k) < 0);
  if (lost.length) {
    head(l.lost);
    for (const k of lost) button(numOf(here, k), here!.memos[k], () => attach(k), l.attach);
  }
  for (const [key, p] of Object.entries(s)) {
    if (key === page()) continue;
    const keys = keysOf(p);
    if (!keys.length) continue;
    const away = key.startsWith(BY_TITLE);
    head(p.title, away ? l.notVisited : '');
    for (const k of keys) {
      if (away) {
        row(document.createElement('span'), numOf(p, k), p.memos[k]);
        continue;
      }
      const a = row(document.createElement('a'), numOf(p, k), p.memos[k]) as HTMLAnchorElement;
      a.href = hrefOf(key, numOf(p, k))!;
    }
  }
}

function flash(b: HTMLButtonElement, text: string) {
  const was = b.textContent;
  b.textContent = text;
  setTimeout(() => (b.textContent = was), 1400);
}

function copy(b: HTMLButtonElement, md: string) {
  navigator.clipboard?.writeText(md).then(
    () => flash(b, L().copied),
    () => window.prompt(L().name, md),
  );
}

/** Open one of the drawers under the field (list / more / import); the same one again closes it unless forced open. */
function drawer(name: 'list' | 'more' | 'import' | null, forceOpen = false) {
  for (const d of ['list', 'more', 'import'] as const) {
    const el = $(`.memo__${d}`);
    el.hidden = d !== name || (!forceOpen && !el.hidden);
    panel!.querySelector(`[data-act="${d}"]`)?.setAttribute('aria-expanded', String(!el.hidden));
  }
  if (!listBox!.hidden) renderList();
  requestAnimationFrame(place);
}

// ---- position & size: dragged by the bar / bottom-right triangle, remembered, kept inside the window --------------
const MIN_W = 240;
const MIN_H = 140;
let pos: { x: number; y: number } | null = null;
let size: { w: number; h: number } | null = null;
function applySize() {
  if (!panel) return;
  panel.classList.toggle('has-size', !!size);
  if (!size) {
    panel.style.removeProperty('width');
    panel.style.removeProperty('height');
    return;
  }
  const w = Math.min(Math.max(MIN_W, size.w), Math.max(MIN_W, innerWidth - 16));
  const h = Math.min(Math.max(MIN_H, size.h), Math.max(MIN_H, innerHeight - 16));
  panel.style.width = `${w}px`;
  panel.style.height = `${h}px`;
}
function place() {
  if (!panel) return;
  applySize();
  if (!pos) {
    panel.style.removeProperty('left');
    panel.style.removeProperty('top');
    panel.style.removeProperty('bottom');
    return;
  }
  const r = panel.getBoundingClientRect();
  const x = Math.min(Math.max(0, pos.x), Math.max(0, innerWidth - r.width));
  const y = Math.min(Math.max(0, pos.y), Math.max(0, innerHeight - r.height));
  panel.style.left = `${x}px`;
  panel.style.top = `${y}px`;
  panel.style.bottom = 'auto';
}
const loadPos = (v: string | null) => {
  try {
    pos = JSON.parse(v ?? 'null') as typeof pos;
  } catch {
    pos = null;
  }
};
const loadSize = (v: string | null) => {
  try {
    const s = JSON.parse(v ?? 'null') as Partial<{ w: number; h: number }> | null;
    size = s && typeof s.w === 'number' && typeof s.h === 'number' ? { w: s.w, h: s.h } : null;
  } catch {
    size = null;
  }
};
function savePos() {
  try {
    if (pos) localStorage.setItem(KEY_POS, JSON.stringify(pos));
    else localStorage.removeItem(KEY_POS);
  } catch {
    /* storage unavailable */
  }
}
function saveSize() {
  try {
    if (size) localStorage.setItem(KEY_SIZE, JSON.stringify(size));
    else localStorage.removeItem(KEY_SIZE);
  } catch {
    /* storage unavailable */
  }
}
function draggable(bar: HTMLElement) {
  try {
    loadPos(localStorage.getItem(KEY_POS));
  } catch {
    pos = null;
  }
  let dx = 0;
  let dy = 0;
  bar.addEventListener('pointerdown', (e) => {
    if (!panel || e.button !== 0 || (e.target as HTMLElement).closest('button')) return;
    const r = panel.getBoundingClientRect();
    dx = e.clientX - r.left;
    dy = e.clientY - r.top;
    bar.setPointerCapture(e.pointerId);
    panel.classList.add('is-dragging');
    e.preventDefault();
  });
  bar.addEventListener('pointermove', (e) => {
    if (!bar.hasPointerCapture(e.pointerId)) return;
    pos = { x: e.clientX - dx, y: e.clientY - dy };
    place();
  });
  const end = (e: PointerEvent) => {
    if (!bar.hasPointerCapture(e.pointerId)) return;
    bar.releasePointerCapture(e.pointerId);
    panel?.classList.remove('is-dragging');
    savePos();
  };
  bar.addEventListener('pointerup', end);
  bar.addEventListener('pointercancel', end);
  bar.addEventListener('dblclick', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    pos = null;
    size = null;
    savePos();
    saveSize();
    place();
  });
  addEventListener('resize', place, { passive: true });
}
function resizable(handle: HTMLElement) {
  try {
    loadSize(localStorage.getItem(KEY_SIZE));
  } catch {
    size = null;
  }
  let sx = 0;
  let sy = 0;
  let sw = 0;
  let sh = 0;
  handle.addEventListener('pointerdown', (e) => {
    if (!panel || e.button !== 0) return;
    const r = panel.getBoundingClientRect();
    if (!pos) {
      pos = { x: r.left, y: r.top };
      panel.style.left = `${pos.x}px`;
      panel.style.top = `${pos.y}px`;
      panel.style.bottom = 'auto';
    }
    sx = e.clientX;
    sy = e.clientY;
    sw = r.width;
    sh = r.height;
    handle.setPointerCapture(e.pointerId);
    panel.classList.add('is-resizing');
    e.preventDefault();
  });
  handle.addEventListener('pointermove', (e) => {
    if (!handle.hasPointerCapture(e.pointerId) || !pos) return;
    const maxW = Math.max(MIN_W, innerWidth - pos.x - 4);
    const maxH = Math.max(MIN_H, innerHeight - pos.y - 4);
    size = {
      w: Math.min(Math.max(MIN_W, sw + (e.clientX - sx)), maxW),
      h: Math.min(Math.max(MIN_H, sh + (e.clientY - sy)), maxH),
    };
    place();
  });
  const end = (e: PointerEvent) => {
    if (!handle.hasPointerCapture(e.pointerId)) return;
    handle.releasePointerCapture(e.pointerId);
    panel?.classList.remove('is-resizing');
    savePos();
    saveSize();
  };
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
  handle.addEventListener('dblclick', () => {
    size = null;
    saveSize();
    place();
  });
}

function build() {
  const l = L();
  panel = document.createElement('section');
  panel.className = 'memo';
  panel.setAttribute('aria-label', l.name);
  panel.setAttribute('data-lenis-prevent', '');
  panel.innerHTML = `
    <div class="memo__inner">
      <div class="memo__bar">
        <span class="memo__id"></span>
        <span class="memo__count" title="${l.total}"></span>
        <button type="button" data-act="prev" aria-label="${l.prev}" title="${l.prev}">‹</button>
        <button type="button" data-act="next" aria-label="${l.next}" title="${l.next}">›</button>
        <button type="button" data-act="preview" aria-pressed="false">${l.preview}</button>
        <button type="button" data-act="list" aria-expanded="false">${l.list}</button>
        <button type="button" data-act="pop" class="memo__win" aria-label="${l.popOut}" title="${l.popOut}">⧉</button>
        <button type="button" data-act="more" aria-expanded="false" aria-label="${l.more}" title="${l.more}">⋯</button>
        <button type="button" data-act="close" aria-label="${l.hide}" title="${l.hide}">×</button>
      </div>
      <textarea class="memo__field" rows="4" aria-label="${l.field}" data-page-keys></textarea>
      <div class="memo__preview memo-md" hidden></div>
      <div class="memo__more memo__tools" hidden>
        <button type="button" data-act="copy">${l.copy}</button>
        <button type="button" data-act="copy-page">${l.copyPage}</button>
        <button type="button" data-act="download">${l.download}</button>
        <button type="button" data-act="view-win" class="memo__win">${l.viewWin}</button>
        <button type="button" data-act="import" aria-expanded="false">${l.import}</button>
        <button type="button" data-act="clear">${l.clear}</button>
      </div>
      <div class="memo__import" hidden>
        <textarea class="memo__src" rows="5" placeholder="${l.importHint}" aria-label="${l.importHint}"></textarea>
        <div class="memo__tools">
          <label class="memo__file">${l.file}<input type="file" accept=".md,.txt,text/markdown,text/plain" hidden /></label>
          <button type="button" data-act="import-run">${l.importRun}</button>
          <button type="button" data-act="import-cancel">${l.cancel}</button>
        </div>
      </div>
      <div class="memo__list" hidden></div>
    </div>
    <span class="memo__resize" aria-hidden="true"></span>`;
  field = $<HTMLTextAreaElement>('.memo__field');
  previewBox = $('.memo__preview');
  label = $('.memo__id');
  count = $('.memo__count');
  listBox = $('.memo__list');
  for (const ev of ['input', 'change', 'compositionend']) field.addEventListener(ev, save);
  // PageDown/PageUp in the field move one slide (src/lib/checkpoints.ts); the field then shows that slide's memo
  field.addEventListener('keydown', (e) => {
    if ((e.key === 'PageDown' || e.key === 'PageUp') && !e.isComposing && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      save();
      paging = true;
    }
  });
  field.addEventListener('input', () => (paging = false));
  field.addEventListener('blur', () => {
    paging = false;
    follow();
  });
  const src = $<HTMLTextAreaElement>('.memo__src');
  $<HTMLInputElement>('.memo__file input').addEventListener('change', async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) src.value = await f.text();
    (e.target as HTMLInputElement).value = '';
  });
  bindFileDrop(panel, (text) => {
    src.value = text;
    drawer('import', true);
    src.focus();
  });
  panel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'close') set(false);
    else if (act === 'pop') openWin(true, viewerPref());
    else if (act === 'view-win') openWin(false, true);
    else if (act === 'prev' || act === 'next') step(act === 'next' ? 1 : -1);
    else if (act === 'preview') setPreview(!previewing);
    else if (act === 'list' || act === 'more') drawer(act);
    else if (act === 'import') drawer('import');
    else if (act === 'copy') copy(b, exportMarkdown());
    else if (act === 'copy-page') copy(b, exportMarkdown(page()));
    else if (act === 'download') downloadMarkdown(exportMarkdown());
    else if (act === 'import-cancel') {
      src.value = '';
      drawer(null);
    } else if (act === 'import-run') {
      const r = importMarkdown(src.value, { page: page(), title: title() });
      if (!r) return;
      adopt();
      migrate();
      src.value = '';
      drawer('list');
      show(list()[curIndex()]);
      refresh();
      sendState();
      flash($<HTMLButtonElement>('[data-act="list"]'), fill(l.imported, { n: r.n }));
    } else if (act === 'clear') {
      const n = total();
      if (!n || !confirm(fill(l.confirm, { n }))) return;
      write({});
      show(list()[currentIndex()]);
      refresh();
      sendState();
    }
  });
  if (!canPopOut()) panel.querySelectorAll<HTMLElement>('.memo__win').forEach((b) => b.remove());
  document.body.append(panel);
  draggable($('.memo__bar'));
  resizable($('.memo__resize'));
}

// ---- quote: selected page text → "> …" in the memo of its slide ---------------------------------------------------
let quoteBtn: HTMLButtonElement | null = null;
let quoteRange: Range | null = null;

/** Plain text of a range: KaTeX as `$tex$`, one line per block, badges / tooltips / hidden copies left out. */
function textOfRange(r: Range): string {
  const frag = r.cloneContents();
  frag.querySelectorAll('.katex').forEach((k) => {
    const tex = k.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim();
    if (tex) k.replaceWith(`$${tex}$`);
  });
  frag
    .querySelectorAll('.katex-mathml, .slide-badge, .term__tip, .visually-hidden, .step__kind, .fig__num, script, style, svg, dialog')
    .forEach((x) => x.remove());
  frag.querySelectorAll('p, li, h1, h2, h3, h4, figcaption, blockquote, dt, dd, tr, .step__card').forEach((el) => el.append('\n'));
  frag.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
  return (frag.textContent ?? '')
    .split('\n')
    .map((x) => x.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function slideOf(node: Node): Slide | undefined {
  const el = node instanceof Element ? node : node.parentElement;
  if (!el) return undefined;
  return list().find((s) => s.els.some((x) => x.contains(el)));
}

function placeQuote() {
  if (!quoteBtn || !quoteRange || quoteBtn.hidden) return;
  const r = quoteRange.getBoundingClientRect();
  const below = r.top < 90;
  quoteBtn.style.left = `${Math.min(Math.max(8, r.left + r.width / 2), innerWidth - 8)}px`;
  quoteBtn.style.top = `${below ? r.bottom + 8 : r.top - 8}px`;
  quoteBtn.classList.toggle('is-below', below);
}

function onSelection() {
  if (!quoteBtn) return;
  const sel = getSelection();
  const r = sel && sel.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0) : null;
  const ok = on && r && !panel?.contains(r.commonAncestorContainer) && r.toString().trim();
  quoteRange = ok ? r!.cloneRange() : null;
  quoteBtn.hidden = !ok;
  placeQuote();
}

function quote() {
  if (!quoteRange || !field) return;
  const text = textOfRange(quoteRange);
  if (!text) return;
  const s = slideOf(quoteRange.startContainer) ?? list()[currentIndex()];
  if (!s) return;
  const q = text
    .split('\n')
    .map((x) => `> ${x}`)
    .join('\n');
  const join = (was: string) => {
    const old = was.replace(/\s+$/, '');
    return `${old ? `${old}\n\n` : ''}${q}\n\n`;
  };
  if (winEditor) {
    // the editor is in the memo window: write the store here; the window shows that slide with its new text
    const key = keyOf(s);
    saveMemo(page(), title(), key, s.id, join(read()[page()]?.memos[key] ?? ''));
    post({ t: 'quote', host: hostId, key, num: s.id });
    getSelection()?.removeAllRanges();
    refresh();
    return;
  }
  show(s);
  field.value = join(field.value);
  save();
  getSelection()?.removeAllRanges();
  if (previewing) setPreview(false);
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
  field.scrollTop = field.scrollHeight;
}

function initQuote() {
  quoteBtn = document.createElement('button');
  quoteBtn.type = 'button';
  quoteBtn.className = 'memo-quote';
  quoteBtn.hidden = true;
  quoteBtn.textContent = L().quote;
  quoteBtn.addEventListener('pointerdown', (e) => e.preventDefault()); // keep the selection
  quoteBtn.addEventListener('click', quote);
  document.body.append(quoteBtn);
  let t = 0;
  document.addEventListener('selectionchange', () => {
    clearTimeout(t);
    t = window.setTimeout(onSelection, 120);
  });
  addEventListener('scroll', () => requestAnimationFrame(placeQuote), { passive: true });
}

// ---- memo window: the editor and / or all memos in a window of their own (src/lib/memo-window.ts) -----------------
/** This tab's id (kept across pages of the tab), so a window follows its own tab only. */
let hostId = '';
let channel: BroadcastChannel | null = null;
/** The memo window holds the editor (the panel here is hidden). */
let winEditor = false;
let winSeen = 0;
let winRef: Window | null = null;
let byeTimer = 0;
const KEY_HOST = 'physics.memo.host'; // sessionStorage
const KEY_WIN = 'physics.memo.win'; // sessionStorage: '1' while the window holds the editor (no flash on the next page)
/** Without a beat for this long a window we cannot see (opened from an earlier page of the tab) counts as closed;
 *  a minimised window's timers may run only once a minute. */
const WIN_TIMEOUT = 75_000;

const post = (m: LinkMsg) => channel?.postMessage(m);
function sendState() {
  if (!on || !channel) return;
  const s = list()[currentIndex()];
  const at: Record<string, number> = {};
  for (const [k, i] of placed()) at[k] = i;
  post({
    t: 'state', host: hostId, page: page(), title: title(), key: s ? keyOf(s) : '', num: s?.id ?? '', idx: currentIndex(), at,
    lang: document.documentElement.lang,
  });
}
const viewerPref = () => {
  try {
    return (JSON.parse(localStorage.getItem(KEY_VIEW) ?? '{}') as { pane?: boolean }).pane === true;
  } catch {
    return false;
  }
};

function setWinEditor(v: boolean) {
  if (v === winEditor) return;
  winEditor = v;
  try {
    if (v) sessionStorage.setItem(KEY_WIN, '1');
    else sessionStorage.removeItem(KEY_WIN);
  } catch {
    /* storage unavailable */
  }
  if (!v && field) show(list()[currentIndex()]);
  apply();
}

/** Open (or switch) this tab's memo window: mode 2 = editor (+ viewer pane), mode 3 = viewer only. */
function openWin(editor: boolean, viewer: boolean) {
  if (!channel) return;
  const name = winName(hostId);
  const url = winUrl(hostId, editor, viewer, document.documentElement.lang);
  // a window that answered lately is switched in place; otherwise open (or reload) it by name
  if (winRef ? !winRef.closed : Date.now() - winSeen < 6000) {
    post({ t: 'mode', host: hostId, editor, viewer });
    winRef?.focus();
  } else {
    const w = window.open(url, name, `popup,width=${viewer ? 960 : 480},height=${Math.min(760, screen.availHeight - 80)}`);
    if (!w) {
      alert(L().blocked);
      return;
    }
    winRef = w;
    w.focus();
  }
  winSeen = Date.now();
  setWinEditor(editor);
}

function winAlive() {
  if (winRef) return !winRef.closed;
  return Date.now() - winSeen < WIN_TIMEOUT;
}

function onLink(m: LinkMsg) {
  if (m.host !== hostId || !on) return;
  if (m.t === 'beat') {
    winSeen = Date.now();
    clearTimeout(byeTimer);
    setWinEditor(m.editor);
  } else if (m.t === 'ask') sendState();
  else if (m.t === 'key') pageStep(m.dir);
  else if (m.t === 'go') goTo(m.key);
  else if (m.t === 'open') {
    const u = new URL(m.href, location.href);
    if (u.origin === location.origin && u.pathname.startsWith(import.meta.env.BASE_URL)) location.assign(u.href);
  } else if (m.t === 'bye' && m.from === 'win') {
    // closed, or reloading (then a beat follows at once)
    clearTimeout(byeTimer);
    byeTimer = window.setTimeout(() => {
      winRef = null;
      winSeen = 0;
      setWinEditor(false);
    }, 900);
  }
}

function initLink() {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    hostId = sessionStorage.getItem(KEY_HOST) ?? '';
    if (!hostId) sessionStorage.setItem(KEY_HOST, (hostId = Math.random().toString(36).slice(2, 10)));
    // the window held the editor on the previous page of this tab: keep the panel hidden until it answers
    if (sessionStorage.getItem(KEY_WIN) === '1') {
      winEditor = true;
      winSeen = Date.now() - WIN_TIMEOUT + 3000;
    }
  } catch {
    hostId ||= Math.random().toString(36).slice(2, 10);
  }
  channel = new BroadcastChannel(CHANNEL);
  channel.addEventListener('message', (e: MessageEvent<LinkMsg>) => onLink(e.data));
  setInterval(() => {
    if (winEditor && !winAlive()) {
      winRef = null;
      setWinEditor(false);
    }
  }, 1000);
  addEventListener('pagehide', () => post({ t: 'bye', host: hostId, from: 'host' }));
  addEventListener('pageshow', (e) => e.persisted && sendState()); // back from the bfcache
}

// ---- on / off -----------------------------------------------------------------------------------------------------
function apply() {
  if (on && !panel) build();
  if (panel) panel.hidden = !on || winEditor;
  if (on) {
    sendState();
    adopt();
    place();
    show(list()[currentIndex()]);
    // ask the browser not to evict this origin's storage under pressure (no prompt in most browsers)
    void navigator.storage?.persist?.().catch(() => {});
  }
  onSelection();
  refresh();
}
function set(v: boolean) {
  on = v;
  if (!on) {
    winRef = null; // the window closes itself when the memo is switched off
    setWinEditor(false);
  }
  try {
    localStorage.setItem(KEY_ON, on ? '1' : '0');
  } catch {
    /* storage unavailable */
  }
  apply();
}

let started = false;
export function initMemo() {
  if (started) return;
  started = true;
  initLink();
  initQuote();
  const p = new URLSearchParams(location.search).get('memo');
  if (p === '1' || p === '0') set(p === '1');
  else {
    try {
      on = localStorage.getItem(KEY_ON) === '1';
    } catch {
      on = false;
    }
    apply();
  }
  let typed = 0;
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target instanceof HTMLElement ? e.target : null;
    if (t && (t.closest('input, select, textarea, [contenteditable], dialog') || t.isContentEditable)) return;
    typed = e.code === SEQ[typed] ? typed + 1 : e.code === SEQ[0] ? 1 : 0;
    if (typed === SEQ.length) {
      typed = 0;
      set(!on);
    }
  });
  document.addEventListener('checkpoint:change', follow);
  document.addEventListener('slides:change', () => {
    syncNums();
    follow();
  });
  // the numbering settles once lazy figures have mounted: then old number memos move to their anchors
  const settle = () =>
    setTimeout(() => {
      settled = true;
      migrate();
      syncNums();
      if (on) follow();
    }, 2500);
  if (document.readyState === 'complete') settle();
  else addEventListener('load', settle, { once: true });
  document.addEventListener('slides:numbers', refresh); // badges were rebuilt
  // backup save when the page goes away or to the background (input already saved each keystroke)
  const flush = () => on && document.activeElement === field && save();
  addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  // another tab changed the memos, the position or switched the panel
  addEventListener('storage', (e) => {
    if (e.key === KEY_POS) {
      loadPos(e.newValue);
      place();
    } else if (e.key === KEY_SIZE) {
      loadSize(e.newValue);
      place();
    } else if (e.key === KEY_ON) {
      on = e.newValue === '1';
      apply();
    } else if ((e.key === KEY_DATA || e.key === null) && on) {
      adopt();
      migrate();
      if (document.activeElement !== field) show(list()[curIndex()], cur.key || undefined);
      refresh();
      sendState(); // the memo window's ‹ › and "not found" marks
    }
  });
}
