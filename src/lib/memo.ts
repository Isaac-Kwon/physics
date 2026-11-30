/**
 * Memo (hidden): a small panel (bottom left) with one memo field per slide of src/lib/checkpoints.ts. The field follows
 * the current slide (it stays on its slide while you type) and every keystroke is saved in localStorage, per page.
 * "Copy" puts the memos of all pages on the clipboard as Markdown, "Clear" deletes them all.
 *
 * Not linked anywhere. Switched on and off by typing m e m o (physical keys, so the Korean IME does not matter)
 * outside a form field, or with `?memo=1` / `?memo=0`; the state is remembered.
 */
import { list, currentIndex, type Slide } from './checkpoints';

const KEY_ON = 'physics.memo.on';
const KEY_DATA = 'physics.memo';
const SEQ = ['KeyM', 'KeyE', 'KeyM', 'KeyO'];

const LABELS = {
  en: { name: 'Memo', field: 'Memo for this slide', total: 'Memos on all pages', copy: 'Copy', copied: 'Copied', clear: 'Clear', hide: 'Hide memo', confirm: 'Delete all {n} memos on all pages?' },
  ko: { name: '메모', field: '이 슬라이드 메모', total: '모든 페이지의 메모 수', copy: '복사', copied: '복사됨', clear: '지우기', hide: '메모 숨기기', confirm: '모든 페이지의 메모 {n}개를 지울까요?' },
  it: { name: 'Appunti', field: 'Appunto per questa slide', total: 'Appunti su tutte le pagine', copy: 'Copia', copied: 'Copiato', clear: 'Cancella', hide: 'Nascondi appunti', confirm: 'Eliminare tutti i {n} appunti di tutte le pagine?' },
};
const L = () => LABELS[(document.documentElement.lang.slice(0, 2) as keyof typeof LABELS) || 'en'] ?? LABELS.en;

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
  } catch {
    /* storage unavailable */
  }
};

const page = () => location.pathname.replace(/\/+$/, '') || '/';
const title = () => (document.querySelector('.hero h1')?.textContent ?? document.title).replace(/\s+/g, ' ').trim();
const byId = (a: string, b: string) => {
  const [a1 = 0, a2 = 0] = a.split('.').map(Number);
  const [b1 = 0, b2 = 0] = b.split('.').map(Number);
  return a1 - b1 || a2 - b2; // the title slide's id is "0"
};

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

export function exportMarkdown(): string {
  const out = [`exported time: ${stamp()}`];
  for (const { title: t, memos } of Object.values(read())) {
    const ids = Object.keys(memos).filter((id) => memos[id].trim()).sort(byId);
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

let on = false;
let panel: HTMLElement | null = null;
let field: HTMLTextAreaElement | null = null;
let label: HTMLElement | null = null;
let count: HTMLElement | null = null;
let slideId = '';

function total() {
  let n = 0;
  for (const p of Object.values(read())) n += Object.values(p.memos).filter((v) => v.trim()).length;
  return n;
}

function show(s: Slide | undefined) {
  if (!field || !label) return;
  slideId = s?.id ?? '';
  label.textContent = slideId ? `${L().name} ${slideId}` : L().name;
  field.disabled = !slideId;
  field.value = slideId ? (read()[page()]?.memos[slideId] ?? '') : '';
}

function refresh() {
  if (count) count.textContent = String(total());
}

function follow() {
  if (!on || document.activeElement === field) return;
  show(list()[currentIndex()]);
}

function save() {
  if (!field || !slideId) return;
  const s = read();
  const p = (s[page()] ??= { title: title(), memos: {} });
  p.title = title();
  if (field.value.trim()) p.memos[slideId] = field.value;
  else delete p.memos[slideId];
  if (!Object.keys(p.memos).length) delete s[page()];
  write(s);
  refresh();
}

function flash(b: HTMLButtonElement, text: string) {
  const was = b.textContent;
  b.textContent = text;
  setTimeout(() => (b.textContent = was), 1200);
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
      <button type="button" data-act="copy">${l.copy}</button>
      <button type="button" data-act="clear">${l.clear}</button>
      <button type="button" data-act="close" aria-label="${l.hide}" title="${l.hide}">×</button>
    </div>
    <textarea rows="4" aria-label="${l.field}"></textarea>`;
  field = panel.querySelector('textarea');
  label = panel.querySelector('.memo__id');
  count = panel.querySelector('.memo__count');
  field!.addEventListener('input', save);
  field!.addEventListener('blur', follow);
  panel.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
    if (!b) return;
    if (b.dataset.act === 'close') set(false);
    else if (b.dataset.act === 'copy') {
      const md = exportMarkdown();
      navigator.clipboard?.writeText(md).then(
        () => flash(b, l.copied),
        () => window.prompt(l.name, md),
      );
    } else if (b.dataset.act === 'clear') {
      const n = total();
      if (!n || !confirm(l.confirm.replace('{n}', String(n)))) return;
      write({});
      show(list()[currentIndex()]);
      refresh();
    }
  });
  document.body.append(panel);
}

function apply() {
  if (on && !panel) build();
  if (panel) panel.hidden = !on;
  if (on) {
    show(list()[currentIndex()]);
    refresh();
  }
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
  let pos = 0;
  addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target instanceof HTMLElement ? e.target : null;
    if (t && (t.closest('input, select, textarea, [contenteditable], dialog') || t.isContentEditable)) return;
    pos = e.code === SEQ[pos] ? pos + 1 : e.code === SEQ[0] ? 1 : 0;
    if (pos === SEQ.length) {
      pos = 0;
      set(!on);
    }
  });
  document.addEventListener('checkpoint:change', follow);
  document.addEventListener('slides:change', follow);
}
