/**
 * Memo window (src/pages/memo.astro), opened from the memo panel of a topic page (src/lib/memo.ts), which is its host.
 *
 *   ?editor=1  the memo editor lives here (the host hides its panel); a pane with all memos can be switched on.
 *   ?editor=0  all memos only (the host keeps its panel).
 *
 * The editor follows the host's current slide, except while you type in it (it then stays on its slide until the
 * window loses focus or you press PageDown / PageUp). PageDown / PageUp anywhere in this window turn the host page.
 * All memos: read only, as Markdown (the export format) or as a rendered preview (GFM, `$…$` / `$$…$$` math with
 * KaTeX, single line breaks kept). Clicking a slide number moves the host there. Messages: src/lib/memo-store.ts.
 */
import { fillMemoBody } from './memo-render';
import {
  BY_TITLE, CHANNEL, KEY_DATA, KEY_ON, KEY_VIEW, L, bindFileDrop, downloadMarkdown, exportMarkdown, fill, hrefOf,
  importMarkdown, keysOf, memoBlock, numOf, read, saveMemo, total, type LinkMsg, type Store,
} from './memo-store';

const BEAT_MS = 2000;
const WIDE = 760; // px: editor and all memos side by side from this width

const q = new URLSearchParams(location.search);
const hostId = q.get('host') ?? '';
let editor = q.get('editor') !== '0';
let pref: { fmt: 'preview' | 'md'; scope: 'page' | 'all'; pane: boolean } = { fmt: 'preview', scope: 'all', pane: false };
try {
  pref = { ...pref, ...(JSON.parse(localStorage.getItem(KEY_VIEW) ?? '{}') as Partial<typeof pref>) };
} catch {
  /* defaults */
}
let viewer = q.has('viewer') ? q.get('viewer') === '1' : pref.pane;

const channel = new BroadcastChannel(CHANNEL);
const post = (m: LinkMsg) => channel.postMessage(m);
const beat = () => post({ t: 'beat', host: hostId, editor });

// ---- state ----------------------------------------------------------------------------------------------------
/** Last state from the host (null: not heard yet, or the host page went away). */
let host: { page: string; title: string; key: string; num: string; idx: number; at: Record<string, number> } | null = null;
/** The memo in the editor: page, page title, memo key and slide number (it may stay behind the host while you type). */
let ed = { page: '', title: '', key: '', num: '' };
let paging = false;

const root = document.getElementById('mw')!;
const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
let field: HTMLTextAreaElement;
let out: HTMLElement;
let importBox: HTMLElement;
let src: HTMLTextAreaElement;

const typing = () => document.hasFocus() && document.activeElement === field && !paging;

// ---- layout ---------------------------------------------------------------------------------------------------
function build() {
  const l = L();
  root.innerHTML = `
    <header class="mw__bar">
      <span class="mw__id"></span>
      <span class="mw__count" title="${l.total}"></span>
      <span class="mw__page"></span>
      <button type="button" data-act="prev" data-ed aria-label="${l.prev}" title="${l.prev}">‹</button>
      <button type="button" data-act="next" data-ed aria-label="${l.next}" title="${l.next}">›</button>
      <button type="button" data-act="pane" data-ed aria-pressed="false" title="${l.viewerHint}">${l.viewer}</button>
      <button type="button" data-act="dock" data-ed title="${l.dockHint}">${l.dock}</button>
      <button type="button" data-act="edit" data-view>${l.editHere}</button>
    </header>
    <p class="mw__note" hidden>${l.noHost}</p>
    <div class="mw__import" hidden>
      <textarea class="mw__src" rows="5" placeholder="${l.importHint}" aria-label="${l.importHint}"></textarea>
      <div class="mw__itools">
        <label class="mw__file">${l.file}<input type="file" accept=".md,.txt,text/markdown,text/plain" hidden /></label>
        <button type="button" data-act="import-run">${l.importRun}</button>
        <button type="button" data-act="import-cancel">${l.cancel}</button>
      </div>
    </div>
    <div class="mw__main">
      <section class="mw__editor" aria-label="${l.name}">
        <textarea class="mw__field" aria-label="${l.field}" data-page-keys></textarea>
        <p class="mw__keys">${l.keys}</p>
      </section>
      <section class="mw__viewer" aria-label="${l.viewer}">
        <div class="mw__vbar">
          <span class="mw__seg" role="group">
            <button type="button" data-fmt="preview">${l.preview}</button>
            <button type="button" data-fmt="md">${l.markdown}</button>
          </span>
          <span class="mw__seg" role="group">
            <button type="button" data-scope="page">${l.thisPage}</button>
            <button type="button" data-scope="all">${l.allPages}</button>
          </span>
          <span class="mw__ro">${l.readOnly}</span>
          <button type="button" data-act="copy">${l.copy}</button>
          <button type="button" data-act="download">${l.download}</button>
          <button type="button" data-act="import" aria-expanded="false">${l.import}</button>
        </div>
        <div class="mw__out"></div>
      </section>
    </div>`;
  field = $<HTMLTextAreaElement>('.mw__field');
  out = $('.mw__out');
  importBox = $('.mw__import');
  src = $<HTMLTextAreaElement>('.mw__src');
  for (const ev of ['input', 'change', 'compositionend']) field.addEventListener(ev, save);
  field.addEventListener('input', () => (paging = false));
  $<HTMLInputElement>('.mw__file input').addEventListener('change', async (e) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (f) src.value = await f.text();
    (e.target as HTMLInputElement).value = '';
  });
}

function layout() {
  const showViewer = !editor || viewer;
  root.classList.toggle('has-editor', editor);
  root.classList.toggle('has-viewer', showViewer);
  root.querySelectorAll<HTMLElement>('[data-ed]').forEach((el) => (el.hidden = !editor));
  root.querySelectorAll<HTMLElement>('[data-view]').forEach((el) => (el.hidden = editor));
  $('[data-act="pane"]').setAttribute('aria-pressed', String(viewer));
  root.querySelectorAll<HTMLButtonElement>('[data-fmt]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fmt === pref.fmt)));
  root.querySelectorAll<HTMLButtonElement>('[data-scope]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.scope === pref.scope)));
  $('[data-act="copy"]').textContent = pref.scope === 'page' ? L().copyPage : L().copy;
  $('.mw__note').hidden = !!host;
  const u = new URL(location.href);
  u.searchParams.set('editor', editor ? '1' : '0');
  u.searchParams.set('viewer', viewer ? '1' : '0');
  history.replaceState(null, '', u);
  document.title = `${L().winTitle}${host?.title ? ` — ${host.title}` : ''}`;
  if (showViewer) render();
  label();
}

function savePref() {
  try {
    localStorage.setItem(KEY_VIEW, JSON.stringify(pref));
  } catch {
    /* storage unavailable */
  }
}

function setMode(e: boolean, v: boolean) {
  const widen = e && v && !(editor && viewer) && innerWidth < WIDE;
  editor = e;
  viewer = v;
  if (e) {
    pref.pane = v;
    savePref();
  }
  if (!editor && !viewer) {
    beat();
    window.close();
    return;
  }
  beat();
  layout();
  if (editor) follow(true);
  if (widen) {
    try {
      resizeTo(Math.min(screen.availWidth, 960), outerHeight);
    } catch {
      /* not allowed here */
    }
  }
}

// ---- editor ---------------------------------------------------------------------------------------------------
function label() {
  const l = L();
  $('.mw__id').textContent = editor ? (ed.key ? `${l.name} ${ed.num}` : l.name) : l.winTitle;
  $('.mw__count').textContent = String(total());
  $('.mw__page').textContent = editor ? ed.title : '';
  const here = !!host && host.page === ed.page;
  const ci = cursor();
  const at = placed();
  $<HTMLButtonElement>('[data-act="prev"]').disabled = !here || !at.some(([, i]) => i < ci);
  $<HTMLButtonElement>('[data-act="next"]').disabled = !here || !at.some(([, i]) => i > ci);
}

/** Memos of the host's page found on it, in slide order (from the host's last state). */
const placed = () =>
  host
    ? keysOf(read()[host.page])
        .filter((k) => k in host!.at)
        .map((k) => [k, host!.at[k]] as const)
        .sort((a, b) => a[1] - b[1])
    : [];
/** Slide index of the editor's memo on the host page (the host's current slide when not known). */
const cursor = () => (host ? (host.at[ed.key] ?? host.idx) : -1);

function load() {
  field.value = ed.key ? (read()[ed.page]?.memos[ed.key] ?? '') : '';
  field.disabled = !ed.key;
}

/** Show the host's slide in the editor (unless you are typing in it). */
function follow(force = false) {
  if (!editor || !host || (!force && typing())) return label();
  if (ed.page !== host.page || ed.key !== host.key || force) {
    ed = { page: host.page, title: host.title, key: host.key, num: host.num };
    load();
  }
  label();
}

function save() {
  if (!ed.key) return;
  const ok = saveMemo(ed.page, ed.title, ed.key, ed.num, field.value);
  root.classList.toggle('is-unsaved', !ok);
  label();
  if (!ok) $('.mw__id').textContent = `⚠ ${L().name} ${ed.num} · ${L().unsaved}`;
  soon();
}

// ---- all memos (read only) ------------------------------------------------------------------------------------
/** The page window's page; kept when that window closes, so "This page" still shows it. */
let lastPage = '';
/** Pages with memos: the page window's page only ("This page"), or all with that page first ("All pages"). */
function pages(s: Store) {
  const keys = Object.keys(s).filter((k) => keysOf(s[k]).length);
  if (pref.scope === 'page') return keys.includes(lastPage) ? [lastPage] : [];
  return keys.includes(lastPage) ? [lastPage, ...keys.filter((k) => k !== lastPage)] : keys;
}

/** The memo's number (or its Markdown head line); a button that turns the page window there. */
function idButton(pageKey: string, key: string, num: string, text: string) {
  const linkable = !pageKey.startsWith(BY_TITLE);
  const b = document.createElement(linkable ? 'button' : 'span');
  b.className = 'mv__id';
  b.textContent = text;
  if (linkable) {
    (b as HTMLButtonElement).type = 'button';
    b.dataset.go = pageKey;
    b.dataset.key = key;
    b.dataset.num = num;
    b.title = host?.page === pageKey ? L().goSlide : L().openPage;
  }
  return b;
}

function render() {
  if (!out) return;
  const l = L();
  const s = read();
  const top = out.scrollTop;
  out.replaceChildren();
  out.className = `mw__out is-${pref.fmt}`;
  const keys = pages(s);
  if (!keys.length) {
    const p = document.createElement('p');
    p.className = 'mv__empty';
    p.textContent = l.empty;
    out.append(p);
  }
  for (const key of keys) {
    const pg = s[key];
    const sec = document.createElement('section');
    sec.className = 'mv__page';
    const h = document.createElement(pref.fmt === 'md' ? 'p' : 'h2');
    h.className = 'mv__title';
    h.textContent = pref.fmt === 'md' ? `# ${pg.title}` : pg.title;
    const sub = key === host?.page ? l.thisPage : key.startsWith(BY_TITLE) ? l.notVisited : '';
    if (sub) {
      const em = document.createElement('span');
      em.textContent = ` · ${sub}`;
      h.append(em);
    }
    sec.append(h);
    const here = key === host?.page;
    for (const k of keysOf(pg)) {
      // on the host's page a memo whose block is gone (not placed by the host) is marked
      const lost = here && !(k in host!.at) && k !== host!.key;
      const num = numOf(pg, k);
      const art = document.createElement('article');
      art.className = `mv__memo${lost ? ' is-lost' : ''}`;
      art.dataset.page = key;
      art.dataset.key = k;
      if (pref.fmt === 'md') {
        const [head, ...rest] = memoBlock(num, k, pg.memos[k]);
        const pre = document.createElement('pre');
        pre.textContent = rest.join('\n');
        art.append(idButton(key, k, num, head), pre);
      } else {
        const body = document.createElement('div');
        body.className = 'mv__body memo-md';
        fillMemoBody(body, pg.memos[k]);
        art.append(idButton(key, k, num, num), body);
      }
      if (lost) {
        const tag = document.createElement('span');
        tag.className = 'mv__lost';
        tag.textContent = ` · ${l.notFound}`;
        art.firstElementChild!.after(tag);
      }
      sec.append(art);
    }
    out.append(sec);
  }
  out.scrollTop = top;
  mark(false);
}

/** Highlight the memo of the host's current slide (and bring it into view when it changed). */
let marked = '';
function mark(scroll = true) {
  if (!out) return;
  const want = host ? `${host.page}|${host.key}` : '';
  out.querySelectorAll('.mv__memo.is-current').forEach((el) => el.classList.remove('is-current'));
  const el = host ? out.querySelector<HTMLElement>(`.mv__memo[data-page="${CSS.escape(host.page)}"][data-key="${CSS.escape(host.key)}"]`) : null;
  el?.classList.add('is-current');
  if (scroll && el && want !== marked) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  marked = want;
}

let renderTimer = 0;
const soon = () => {
  clearTimeout(renderTimer);
  if (!editor || viewer) renderTimer = window.setTimeout(render, 250);
};

function flash(b: HTMLButtonElement, text: string) {
  const was = b.textContent;
  b.textContent = text;
  setTimeout(() => (b.textContent = was), 1400);
}

const scopedMarkdown = () => (pref.scope === 'page' ? exportMarkdown(lastPage || '-') : exportMarkdown());

function toggleImport(open?: boolean) {
  const show = open ?? importBox.hidden;
  importBox.hidden = !show;
  root.querySelector('[data-act="import"]')?.setAttribute('aria-expanded', String(show));
  if (show) src.focus();
}

function copyAll(b: HTMLButtonElement) {
  const md = scopedMarkdown();
  navigator.clipboard?.writeText(md).then(
    () => flash(b, L().copied),
    () => window.prompt(L().name, md),
  );
}

// ---- host messages --------------------------------------------------------------------------------------------
function onLink(m: LinkMsg) {
  if (m.host !== hostId) return;
  if (m.t === 'state') {
    const lang = m.lang.slice(0, 2);
    const relabel = lang && lang !== document.documentElement.lang.slice(0, 2);
    const moved = host?.page !== m.page;
    host = { page: m.page, title: m.title, key: m.key, num: m.num, idx: m.idx, at: m.at };
    lastPage = m.page;
    if (relabel) {
      document.documentElement.lang = m.lang;
      build();
      load();
    }
    beat();
    if (relabel || moved) layout();
    else $('.mw__note').hidden = true;
    follow();
    soon(); // numbers and "not found" marks follow the page
    mark();
  } else if (m.t === 'quote') {
    if (!host || !editor) return;
    ed = { page: host.page, title: host.title, key: m.key, num: m.num };
    load();
    label();
    soon();
    focus();
    field.focus();
    field.setSelectionRange(field.value.length, field.value.length);
    field.scrollTop = field.scrollHeight;
  } else if (m.t === 'mode') {
    setMode(m.editor, m.viewer);
    focus();
  } else if (m.t === 'bye' && m.from === 'host') {
    host = null;
    $('.mw__note').hidden = false;
    label();
  }
}

function onKey(e: KeyboardEvent) {
  if (document.activeElement === src) return;
  if (e.key !== 'PageDown' && e.key !== 'PageUp') return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.isComposing) return;
  e.preventDefault();
  if (document.activeElement === field) {
    save();
    paging = true;
  }
  post({ t: 'key', host: hostId, dir: e.key === 'PageDown' ? 1 : -1 });
}

function onClick(e: MouseEvent) {
  const t = e.target as HTMLElement;
  const scope = t.closest<HTMLButtonElement>('[data-scope]');
  if (scope) {
    pref.scope = scope.dataset.scope as typeof pref.scope;
    out.scrollTop = 0;
    savePref();
    layout();
    return;
  }
  const fmt = t.closest<HTMLButtonElement>('[data-fmt]');
  if (fmt) {
    pref.fmt = fmt.dataset.fmt as typeof pref.fmt;
    savePref();
    layout();
    return;
  }
  const go = t.closest<HTMLButtonElement>('[data-go]');
  if (go) {
    const pageKey = go.dataset.go!;
    const href = hrefOf(pageKey, go.dataset.num!)!;
    if (host?.page === pageKey) post({ t: 'go', host: hostId, key: go.dataset.key! });
    else if (host) post({ t: 'open', host: hostId, href });
    else window.open(href, '_blank', 'noopener');
    return;
  }
  const b = t.closest<HTMLButtonElement>('button[data-act]');
  const act = b?.dataset.act;
  if (!b || !act) return;
  if (act === 'pane') setMode(true, !viewer);
  else if (act === 'dock') setMode(false, viewer);
  else if (act === 'edit') setMode(true, pref.pane || innerWidth >= WIDE);
  else if (act === 'copy') copyAll(b);
  else if (act === 'download') downloadMarkdown(scopedMarkdown());
  else if (act === 'import') toggleImport();
  else if (act === 'import-cancel') {
    src.value = '';
    toggleImport(false);
  } else if (act === 'import-run') {
    const r = importMarkdown(src.value, host ? { page: host.page, title: host.title } : undefined);
    if (!r) return;
    src.value = '';
    toggleImport(false);
    load();
    label();
    if (!editor || viewer) render();
    flash($<HTMLButtonElement>(!editor || viewer ? '[data-act="import"]' : '[data-act="pane"]'), fill(L().imported, { n: r.n }));
  } else if (act === 'prev' || act === 'next') {
    if (!host || host.page !== ed.page) return;
    const ci = cursor();
    const at = placed();
    const hit = act === 'next' ? at.find(([, i]) => i > ci) : at.reverse().find(([, i]) => i < ci);
    if (!hit) return;
    ed = { ...ed, key: hit[0], num: numOf(read()[ed.page], hit[0]) };
    load();
    label();
    post({ t: 'go', host: hostId, key: hit[0] });
  }
}

function applyTheme() {
  try {
    const dark = localStorage.getItem('physics.theme') === 'dark';
    if (dark) document.documentElement.dataset.theme = 'dark';
    else delete document.documentElement.dataset.theme;
  } catch {
    /* default light */
  }
}

export function initMemoWindow() {
  const lang = q.get('lang');
  if (lang) document.documentElement.lang = lang;
  applyTheme();
  build();
  layout();
  channel.addEventListener('message', (e: MessageEvent<LinkMsg>) => onLink(e.data));
  addEventListener('keydown', onKey);
  root.addEventListener('click', onClick);
  bindFileDrop(root, (text) => {
    src.value = text;
    toggleImport(true);
  });
  // typing stops counting when you go back to the page window: the editor catches up with its slide
  addEventListener('blur', () => {
    paging = false;
    follow();
  });
  addEventListener('storage', (e) => {
    if (e.key === KEY_ON && e.newValue !== '1') window.close();
    else if (e.key === 'physics.theme') applyTheme();
    else if (e.key === KEY_DATA || e.key === null) {
      if (!typing()) load();
      label();
      soon();
    }
  });
  addEventListener('pagehide', () => {
    if (document.activeElement === field) save();
    post({ t: 'bye', host: hostId, from: 'win' });
  });
  beat();
  post({ t: 'ask', host: hostId });
  setInterval(beat, BEAT_MS);
}
