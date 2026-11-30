/**
 * Memo (hidden): a small panel (bottom left) with one memo field per slide of src/lib/checkpoints.ts.
 *
 *  - The field follows the current slide (it stays on its slide while you type). Every keystroke is saved in
 *    localStorage, per page, so closing the tab or the browser at any moment loses nothing (saved again on IME end,
 *    change and pagehide; a failed write is shown). Other open tabs pick up changes (storage event).
 *  - ‹ › jump to the previous / next slide with a memo on this page; "List" shows the memos of this page (click =
 *    go to that slide) and of the other pages (links). Slides with a memo get a dot on their slide-number badge and
 *    on their Depth Gauge tick.
 *  - Quote: select text on the page and a "Quote in memo" button appears; it adds `> the text` to the memo of the
 *    slide the text belongs to (KaTeX becomes `$tex$`).
 *  - ⋯: copy all / copy this page as Markdown, download a .md file, import (paste or pick an exported file; memos of
 *    the same slide are overwritten, others kept), clear all.
 *  - The panel is dragged by its bar (position remembered, kept inside the window); a double click on the bar resets it.
 *
 * Export format: `exported time: …`, then per page `# <page title>` and per memo `[3.4]` + a fenced block. Pages are
 * matched by title on import; a page not seen in this browser yet is kept under its title and joined to the page on
 * its first visit.
 *
 * Not linked anywhere. Switched on and off by typing m e m o (physical keys, so the Korean IME does not matter)
 * outside a form field, or with `?memo=1` / `?memo=0`; the state is remembered.
 */
import { list, currentIndex, go, type Slide } from './checkpoints';

const KEY_ON = 'physics.memo.on';
const KEY_DATA = 'physics.memo';
const KEY_POS = 'physics.memo.pos';
const SEQ = ['KeyM', 'KeyE', 'KeyM', 'KeyO'];
const BY_TITLE = 'title:';

const LABELS = {
  en: {
    name: 'Memo', field: 'Memo for this slide', total: 'Memos on all pages', hide: 'Hide memo',
    prev: 'Previous memo', next: 'Next memo', list: 'List', more: 'More',
    copy: 'Copy all', copyPage: 'Copy this page', copied: 'Copied', download: 'Download .md', import: 'Import', clear: 'Clear all',
    importHint: 'Paste exported Markdown here, or pick a file', file: 'File…', importRun: 'Import', cancel: 'Cancel',
    importNone: 'No memos found in this text.', importConfirm: 'Import {n} memos? {m} memos on the same slides will be replaced.', importConfirmNew: 'Import {n} memos?', imported: '{n} imported',
    thisPage: 'This page', notVisited: 'not opened in this browser yet', empty: 'No memos yet.',
    quote: 'Quote in memo', unsaved: 'not saved (storage full)', confirm: 'Delete all {n} memos on all pages?',
  },
  ko: {
    name: '메모', field: '이 슬라이드 메모', total: '모든 페이지의 메모 수', hide: '메모 숨기기',
    prev: '이전 메모', next: '다음 메모', list: '목록', more: '더 보기',
    copy: '전체 복사', copyPage: '이 페이지 복사', copied: '복사됨', download: '.md 받기', import: '가져오기', clear: '모두 지우기',
    importHint: '내보낸 Markdown을 붙여넣거나 파일을 고르세요', file: '파일…', importRun: '가져오기', cancel: '취소',
    importNone: '이 글에서 메모를 찾지 못했습니다.', importConfirm: '메모 {n}개를 가져올까요? 같은 슬라이드의 메모 {m}개는 덮어씁니다.', importConfirmNew: '메모 {n}개를 가져올까요?', imported: '{n}개 가져옴',
    thisPage: '이 페이지', notVisited: '이 브라우저에서 아직 안 연 페이지', empty: '메모가 없습니다.',
    quote: '메모에 인용', unsaved: '저장 안 됨 (저장 공간 부족)', confirm: '모든 페이지의 메모 {n}개를 지울까요?',
  },
  it: {
    name: 'Appunti', field: 'Appunto per questa slide', total: 'Appunti su tutte le pagine', hide: 'Nascondi appunti',
    prev: 'Appunto precedente', next: 'Appunto successivo', list: 'Elenco', more: 'Altro',
    copy: 'Copia tutto', copyPage: 'Copia questa pagina', copied: 'Copiato', download: 'Scarica .md', import: 'Importa', clear: 'Cancella tutto',
    importHint: 'Incolla qui il Markdown esportato o scegli un file', file: 'File…', importRun: 'Importa', cancel: 'Annulla',
    importNone: 'Nessun appunto trovato in questo testo.', importConfirm: 'Importare {n} appunti? {m} appunti sulle stesse slide saranno sostituiti.', importConfirmNew: 'Importare {n} appunti?', imported: '{n} importati',
    thisPage: 'Questa pagina', notVisited: 'non ancora aperta in questo browser', empty: 'Ancora nessun appunto.',
    quote: 'Cita negli appunti', unsaved: 'non salvato (memoria piena)', confirm: 'Eliminare tutti i {n} appunti di tutte le pagine?',
  },
};
type Labels = (typeof LABELS)['en'];
const L = (): Labels => LABELS[document.documentElement.lang.slice(0, 2) as keyof typeof LABELS] ?? LABELS.en;
const fill = (s: string, v: Record<string, number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

// ---- store --------------------------------------------------------------------------------------------------------
/** Key: page path (no trailing slash), or `title:<page title>` for an imported page not opened here yet. */
type Store = Record<string, { title: string; memos: Record<string, string> }>;

const read = (): Store => {
  try {
    return JSON.parse(localStorage.getItem(KEY_DATA) ?? '{}') as Store;
  } catch {
    return {};
  }
};
const write = (s: Store) => {
  try {
    localStorage.setItem(KEY_DATA, JSON.stringify(s));
    return true;
  } catch {
    return false; // storage full or blocked
  }
};

const page = () => location.pathname.replace(/\/+$/, '') || '/';
const title = () => (document.querySelector('.hero h1')?.textContent ?? document.title).replace(/\s+/g, ' ').trim();
const byId = (a: string, b: string) => {
  const [a1 = 0, a2 = 0] = a.split('.').map(Number);
  const [b1 = 0, b2 = 0] = b.split('.').map(Number);
  return a1 - b1 || a2 - b2; // the title slide's id is "0"
};
const idsOf = (memos: Record<string, string> = {}) => Object.keys(memos).filter((id) => memos[id].trim()).sort(byId);
const pageIds = () => idsOf(read()[page()]?.memos);
/** Titles are matched loosely on import (case and spacing). */
const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();

/** An imported page kept under its title becomes this page on its first visit (fills only slides without a memo). */
function adopt() {
  const s = read();
  const t = title();
  const keys = Object.keys(s).filter((k) => k.startsWith(BY_TITLE) && same(s[k].title, t));
  if (!keys.length) return;
  const p = (s[page()] ??= { title: t, memos: {} });
  for (const k of keys) {
    for (const [id, v] of Object.entries(s[k].memos)) if (!p.memos[id]?.trim()) p.memos[id] = v;
    delete s[k];
  }
  write(s);
}

// ---- Markdown -----------------------------------------------------------------------------------------------------
/** `2026-12-01 18:00:07 +0100` in local time. */
function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const a = Math.abs(off);
  return (
    `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ` +
    `${off >= 0 ? '+' : '-'}${p(Math.floor(a / 60))}${p(a % 60)}`
  );
}

export function exportMarkdown(only?: string): string {
  const out = [`exported time: ${stamp()}`];
  for (const [key, { title: t, memos }] of Object.entries(read())) {
    if (only && key !== only) continue;
    const ids = idsOf(memos);
    if (!ids.length) continue;
    out.push(`# ${t}`);
    for (const id of ids) {
      const text = memos[id].replace(/\s+$/, '');
      // a fence longer than any backtick run inside the memo
      const runs = text.match(/`{3,}/g) ?? [];
      const fence = '`'.repeat(Math.max(3, ...runs.map((r) => r.length + 1)));
      out.push(`[${id}]`, fence, text, fence);
    }
  }
  return out.join('\n') + '\n';
}

/** Inverse of exportMarkdown: pages (by title) with their memos. */
export function parseMarkdown(md: string): { title: string; memos: Record<string, string> }[] {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out: { title: string; memos: Record<string, string> }[] = [];
  let cur: (typeof out)[number] | null = null;
  for (let i = 0; i < lines.length; i++) {
    const h = /^# (.+)$/.exec(lines[i]);
    if (h) {
      cur = { title: h[1].replace(/\s+/g, ' ').trim(), memos: {} };
      out.push(cur);
      continue;
    }
    const m = /^\[(\d+(?:\.\d+)?)\]\s*$/.exec(lines[i]);
    const f = m && /^(`{3,})\s*$/.exec(lines[i + 1] ?? '');
    if (!cur || !m || !f) continue;
    let j = i + 2;
    const body: string[] = [];
    while (j < lines.length && lines[j].trimEnd() !== f[1]) body.push(lines[j++]);
    if (j >= lines.length) break; // unclosed fence
    if (body.join('').trim()) cur.memos[m[1]] = body.join('\n');
    i = j;
  }
  return out.filter((p) => Object.keys(p.memos).length);
}

/** Merge parsed pages into the store; returns counts (or null when cancelled). */
function importMarkdown(md: string): { n: number; m: number } | null {
  const pages = parseMarkdown(md);
  const s = read();
  const keyOf = (t: string) =>
    Object.keys(s).find((k) => !k.startsWith(BY_TITLE) && same(s[k].title, t)) ??
    (same(t, title()) ? page() : (Object.keys(s).find((k) => k.startsWith(BY_TITLE) && same(s[k].title, t)) ?? BY_TITLE + t));
  let n = 0;
  let m = 0;
  for (const p of pages)
    for (const [id, v] of Object.entries(p.memos)) {
      const old = s[keyOf(p.title)]?.memos[id];
      if (old === v) continue;
      n++;
      if (old?.trim()) m++;
    }
  if (!n) {
    alert(L().importNone);
    return null;
  }
  if (!confirm(fill(m ? L().importConfirm : L().importConfirmNew, { n, m }))) return null;
  for (const p of pages) {
    const k = keyOf(p.title);
    const e = (s[k] ??= { title: p.title, memos: {} });
    Object.assign(e.memos, p.memos);
  }
  write(s);
  return { n, m };
}

// ---- panel --------------------------------------------------------------------------------------------------------
let on = false;
let panel: HTMLElement | null = null;
let field: HTMLTextAreaElement | null = null;
let label: HTMLElement | null = null;
let count: HTMLElement | null = null;
let listBox: HTMLElement | null = null;
let slideId = '';

const $ = <T extends HTMLElement>(sel: string) => panel!.querySelector<T>(sel)!;

function total() {
  let n = 0;
  for (const p of Object.values(read())) n += idsOf(p.memos).length;
  return n;
}

function show(s: Slide | undefined) {
  if (!field || !label) return;
  slideId = s?.id ?? '';
  label.textContent = slideId ? `${L().name} ${slideId}` : L().name;
  field.disabled = !slideId;
  field.value = slideId ? (read()[page()]?.memos[slideId] ?? '') : '';
}

/** Count, ‹ › state, the list and the dots on badges / gauge ticks. */
function refresh() {
  document.documentElement.classList.toggle('memo-on', on);
  if (!panel) return;
  const ids = pageIds();
  const set = new Set(ids);
  document.querySelectorAll<HTMLElement>('.slide-badge[data-slide], .gauge__sub[data-slide]').forEach((el) => {
    el.classList.toggle('has-memo', on && set.has(el.dataset.slide!));
  });
  if (count) count.textContent = String(total());
  const cur = slideId || list()[currentIndex()]?.id || '0';
  $<HTMLButtonElement>('[data-act="prev"]').disabled = !ids.some((id) => byId(id, cur) < 0);
  $<HTMLButtonElement>('[data-act="next"]').disabled = !ids.some((id) => byId(id, cur) > 0);
  if (listBox && !listBox.hidden) renderList();
}

/** PageDown/PageUp pressed in the field: it follows the slide while focused, until the next keystroke that types. */
let paging = false;

function follow() {
  if (!on || (document.activeElement === field && !paging)) return;
  show(list()[currentIndex()]);
  refresh();
}

function save() {
  if (!field || !slideId) return;
  const s = read();
  const p = (s[page()] ??= { title: title(), memos: {} });
  p.title = title();
  if (field.value.trim()) p.memos[slideId] = field.value;
  else delete p.memos[slideId];
  if (!Object.keys(p.memos).length) delete s[page()];
  const ok = write(s);
  panel?.classList.toggle('is-unsaved', !ok);
  if (label) label.textContent = ok ? `${L().name} ${slideId}` : `⚠ ${L().name} ${slideId} · ${L().unsaved}`;
  refresh();
}

function goTo(id: string) {
  const i = list().findIndex((s) => s.id === id);
  if (i < 0) return;
  show(list()[i]);
  go(i);
  refresh();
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
  const row = (el: HTMLElement, id: string, text: string) => {
    el.className = 'memo__row';
    const a = document.createElement('span');
    a.className = 'memo__rid';
    a.textContent = id;
    const b = document.createElement('span');
    b.textContent = firstLine(text);
    el.append(a, b);
    listBox!.append(el);
    return el;
  };
  const here = s[page()];
  head(l.thisPage);
  const ids = idsOf(here?.memos);
  if (!ids.length) {
    const p = document.createElement('p');
    p.className = 'memo__empty';
    p.textContent = l.empty;
    listBox.append(p);
  }
  for (const id of ids) {
    const b = row(document.createElement('button'), id, here!.memos[id]) as HTMLButtonElement;
    b.type = 'button';
    if (id === slideId) b.setAttribute('aria-current', 'true');
    b.addEventListener('click', () => goTo(id));
  }
  for (const [key, p] of Object.entries(s)) {
    if (key === page()) continue;
    const pids = idsOf(p.memos);
    if (!pids.length) continue;
    const away = key.startsWith(BY_TITLE);
    head(p.title, away ? l.notVisited : '');
    for (const id of pids) {
      if (away) {
        row(document.createElement('span'), id, p.memos[id]);
        continue;
      }
      const a = row(document.createElement('a'), id, p.memos[id]) as HTMLAnchorElement;
      a.href = `${key}/${id.includes('.') ? `#s-${id.replace('.', '-')}` : ''}`;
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

function download(md: string) {
  const d = stamp().slice(0, 19).replace(/[-:]/g, '').replace(' ', '-');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown;charset=utf-8' }));
  a.download = `memo-${d}.md`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** Open one of the drawers under the field (list / more / import); the same one again closes it. */
function drawer(name: 'list' | 'more' | 'import' | null) {
  for (const d of ['list', 'more', 'import'] as const) {
    const el = $(`.memo__${d}`);
    el.hidden = d !== name || !el.hidden;
    panel!.querySelector(`[data-act="${d}"]`)?.setAttribute('aria-expanded', String(!el.hidden));
  }
  if (!listBox!.hidden) renderList();
  requestAnimationFrame(place);
}

// ---- position: dragged by the bar, remembered, kept inside the window ---------------------------------------------
let pos: { x: number; y: number } | null = null;
function place() {
  if (!panel) return;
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
function savePos() {
  try {
    if (pos) localStorage.setItem(KEY_POS, JSON.stringify(pos));
    else localStorage.removeItem(KEY_POS);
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
    savePos();
    place();
  });
  addEventListener('resize', place, { passive: true });
}

function build() {
  const l = L();
  panel = document.createElement('section');
  panel.className = 'memo';
  panel.setAttribute('aria-label', l.name);
  panel.setAttribute('data-lenis-prevent', '');
  panel.innerHTML = `
    <div class="memo__bar">
      <span class="memo__id"></span>
      <span class="memo__count" title="${l.total}"></span>
      <button type="button" data-act="prev" aria-label="${l.prev}" title="${l.prev}">‹</button>
      <button type="button" data-act="next" aria-label="${l.next}" title="${l.next}">›</button>
      <button type="button" data-act="list" aria-expanded="false">${l.list}</button>
      <button type="button" data-act="more" aria-expanded="false" aria-label="${l.more}" title="${l.more}">⋯</button>
      <button type="button" data-act="close" aria-label="${l.hide}" title="${l.hide}">×</button>
    </div>
    <textarea class="memo__field" rows="4" aria-label="${l.field}" data-page-keys></textarea>
    <div class="memo__more memo__tools" hidden>
      <button type="button" data-act="copy">${l.copy}</button>
      <button type="button" data-act="copy-page">${l.copyPage}</button>
      <button type="button" data-act="download">${l.download}</button>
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
    <div class="memo__list" hidden></div>`;
  field = $<HTMLTextAreaElement>('.memo__field');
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
  panel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
    if (!b) return;
    const act = b.dataset.act;
    if (act === 'close') set(false);
    else if (act === 'prev' || act === 'next') {
      const cur = slideId || list()[currentIndex()]?.id || '0';
      const ids = pageIds();
      const id = act === 'next' ? ids.find((x) => byId(x, cur) > 0) : ids.reverse().find((x) => byId(x, cur) < 0);
      if (id) goTo(id);
    } else if (act === 'list' || act === 'more') drawer(act);
    else if (act === 'import') drawer('import');
    else if (act === 'copy') copy(b, exportMarkdown());
    else if (act === 'copy-page') copy(b, exportMarkdown(page()));
    else if (act === 'download') download(exportMarkdown());
    else if (act === 'import-cancel') {
      src.value = '';
      drawer(null);
    } else if (act === 'import-run') {
      const r = importMarkdown(src.value);
      if (!r) return;
      adopt();
      src.value = '';
      drawer('list');
      show(list().find((s) => s.id === slideId));
      refresh();
      flash($<HTMLButtonElement>('[data-act="list"]'), fill(l.imported, { n: r.n }));
    } else if (act === 'clear') {
      const n = total();
      if (!n || !confirm(fill(l.confirm, { n }))) return;
      write({});
      show(list()[currentIndex()]);
      refresh();
    }
  });
  document.body.append(panel);
  draggable($('.memo__bar'));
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
  show(s);
  const q = text
    .split('\n')
    .map((x) => `> ${x}`)
    .join('\n');
  const old = field.value.replace(/\s+$/, '');
  field.value = `${old ? `${old}\n\n` : ''}${q}\n\n`;
  save();
  getSelection()?.removeAllRanges();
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

// ---- on / off -----------------------------------------------------------------------------------------------------
function apply() {
  if (on && !panel) build();
  if (panel) panel.hidden = !on;
  if (on) {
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
  document.addEventListener('slides:change', follow);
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
    } else if (e.key === KEY_ON) {
      on = e.newValue === '1';
      apply();
    } else if ((e.key === KEY_DATA || e.key === null) && on) {
      if (document.activeElement !== field) show(list().find((s) => s.id === slideId) ?? list()[currentIndex()]);
      refresh();
    }
  });
}
