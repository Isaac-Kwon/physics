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
import { micromark } from 'micromark';
import { gfm, gfmHtml } from 'micromark-extension-gfm';
import { math, mathHtml } from 'micromark-extension-math';
import {
  BY_TITLE, CHANNEL, KEY_DATA, KEY_ON, KEY_VIEW, L, byId, exportMarkdown, hrefOf, idsOf, memoBlock, read, saveMemo,
  total, type LinkMsg, type Store,
} from './memo-store';

const BEAT_MS = 2000;
const WIDE = 760; // px: editor and all memos side by side from this width

const q = new URLSearchParams(location.search);
const hostId = q.get('host') ?? '';
let editor = q.get('editor') !== '0';
let pref: { fmt: 'preview' | 'md'; pane: boolean } = { fmt: 'preview', pane: false };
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
let host: { page: string; title: string; slide: string } | null = null;
/** The memo in the editor: page key, page title and slide id (it may stay behind the host while you type). */
let ed = { page: '', title: '', slide: '' };
let paging = false;

const root = document.getElementById('mw')!;
const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
let field: HTMLTextAreaElement;
let out: HTMLElement;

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
          <span class="mw__ro">${l.readOnly}</span>
          <button type="button" data-act="copy">${l.copy}</button>
        </div>
        <div class="mw__out"></div>
      </section>
    </div>`;
  field = $<HTMLTextAreaElement>('.mw__field');
  out = $('.mw__out');
  for (const ev of ['input', 'change', 'compositionend']) field.addEventListener(ev, save);
  field.addEventListener('input', () => (paging = false));
}

function layout() {
  const showViewer = !editor || viewer;
  root.classList.toggle('has-editor', editor);
  root.classList.toggle('has-viewer', showViewer);
  root.querySelectorAll<HTMLElement>('[data-ed]').forEach((el) => (el.hidden = !editor));
  root.querySelectorAll<HTMLElement>('[data-view]').forEach((el) => (el.hidden = editor));
  $('[data-act="pane"]').setAttribute('aria-pressed', String(viewer));
  root.querySelectorAll<HTMLButtonElement>('[data-fmt]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fmt === pref.fmt)));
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
  $('.mw__id').textContent = editor ? (ed.slide ? `${l.name} ${ed.slide}` : l.name) : l.winTitle;
  $('.mw__count').textContent = String(total());
  $('.mw__page').textContent = editor ? ed.title : '';
  const ids = idsOf(read()[ed.page]?.memos);
  const here = !!host && host.page === ed.page;
  const cur = ed.slide || host?.slide || '0';
  $<HTMLButtonElement>('[data-act="prev"]').disabled = !here || !ids.some((id) => byId(id, cur) < 0);
  $<HTMLButtonElement>('[data-act="next"]').disabled = !here || !ids.some((id) => byId(id, cur) > 0);
}

function load() {
  field.value = ed.slide ? (read()[ed.page]?.memos[ed.slide] ?? '') : '';
  field.disabled = !ed.slide;
}

/** Show the host's slide in the editor (unless you are typing in it). */
function follow(force = false) {
  if (!editor || !host || (!force && typing())) return label();
  if (ed.page !== host.page || ed.slide !== host.slide || force) {
    ed = { page: host.page, title: host.title, slide: host.slide };
    load();
  }
  label();
}

function save() {
  if (!ed.slide) return;
  const ok = saveMemo(ed.page, ed.title, ed.slide, field.value);
  root.classList.toggle('is-unsaved', !ok);
  label();
  if (!ok) $('.mw__id').textContent = `⚠ ${L().name} ${ed.slide} · ${L().unsaved}`;
  soon();
}

// ---- all memos (read only) ------------------------------------------------------------------------------------
const cache = new Map<string, string>();
function toHtml(md: string) {
  let h = cache.get(md);
  if (h === undefined) {
    try {
      // raw HTML in a memo is shown as text (micromark's default), so an imported file cannot run anything
      h = micromark(md, { extensions: [gfm(), math()], htmlExtensions: [gfmHtml(), mathHtml({ throwOnError: false })] });
    } catch {
      h = '';
    }
    if (cache.size > 500) cache.clear();
    cache.set(md, h);
  }
  return h;
}

/** Pages with memos, the host's page first. */
function pages(s: Store) {
  const keys = Object.keys(s).filter((k) => idsOf(s[k].memos).length);
  return host && keys.includes(host.page) ? [host.page, ...keys.filter((k) => k !== host!.page)] : keys;
}

function idButton(key: string, id: string, text: string) {
  const linkable = !key.startsWith(BY_TITLE);
  const b = document.createElement(linkable ? 'button' : 'span');
  b.className = 'mv__id';
  b.textContent = text;
  if (linkable) {
    (b as HTMLButtonElement).type = 'button';
    b.dataset.go = key;
    b.dataset.id = id;
    b.title = host?.page === key ? L().goSlide : L().openPage;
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
    for (const id of idsOf(pg.memos)) {
      const art = document.createElement('article');
      art.className = 'mv__memo';
      art.dataset.key = key;
      art.dataset.id = id;
      if (pref.fmt === 'md') {
        const [head, ...rest] = memoBlock(id, pg.memos[id]);
        const pre = document.createElement('pre');
        pre.textContent = rest.join('\n');
        art.append(idButton(key, id, head), pre);
      } else {
        const body = document.createElement('div');
        body.className = 'mv__body';
        body.innerHTML = toHtml(pg.memos[id]);
        body.querySelectorAll('a[href]').forEach((a) => {
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener noreferrer');
        });
        art.append(idButton(key, id, id), body);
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
  const want = host ? `${host.page}|${host.slide}` : '';
  out.querySelectorAll('.mv__memo.is-current').forEach((el) => el.classList.remove('is-current'));
  const el = host ? out.querySelector<HTMLElement>(`.mv__memo[data-key="${CSS.escape(host.page)}"][data-id="${CSS.escape(host.slide)}"]`) : null;
  el?.classList.add('is-current');
  if (scroll && el && want !== marked) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  marked = want;
}

let renderTimer = 0;
const soon = () => {
  clearTimeout(renderTimer);
  if (!editor || viewer) renderTimer = window.setTimeout(render, 250);
};

function copyAll(b: HTMLButtonElement) {
  const md = exportMarkdown();
  const was = b.textContent;
  navigator.clipboard?.writeText(md).then(
    () => {
      b.textContent = L().copied;
      setTimeout(() => (b.textContent = was), 1400);
    },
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
    host = { page: m.page, title: m.title, slide: m.slide };
    if (relabel) {
      document.documentElement.lang = m.lang;
      build();
      load();
    }
    beat();
    if (relabel || moved) layout();
    else $('.mw__note').hidden = true;
    follow();
    mark();
  } else if (m.t === 'quote') {
    if (!host || !editor) return;
    ed = { page: host.page, title: host.title, slide: m.slide };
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
  const fmt = t.closest<HTMLButtonElement>('[data-fmt]');
  if (fmt) {
    pref.fmt = fmt.dataset.fmt as typeof pref.fmt;
    savePref();
    layout();
    return;
  }
  const go = t.closest<HTMLButtonElement>('[data-go]');
  if (go) {
    const key = go.dataset.go!;
    const id = go.dataset.id!;
    if (host?.page === key) post({ t: 'go', host: hostId, id });
    else if (host) post({ t: 'open', host: hostId, href: hrefOf(key, id)! });
    else window.open(hrefOf(key, id)!, '_blank', 'noopener');
    return;
  }
  const b = t.closest<HTMLButtonElement>('button[data-act]');
  const act = b?.dataset.act;
  if (!b || !act) return;
  if (act === 'pane') setMode(true, !viewer);
  else if (act === 'dock') setMode(false, viewer);
  else if (act === 'edit') setMode(true, pref.pane || innerWidth >= WIDE);
  else if (act === 'copy') copyAll(b);
  else if (act === 'prev' || act === 'next') {
    const cur = ed.slide || host?.slide || '0';
    const ids = idsOf(read()[ed.page]?.memos);
    const id = act === 'next' ? ids.find((x) => byId(x, cur) > 0) : ids.reverse().find((x) => byId(x, cur) < 0);
    if (id && host?.page === ed.page) {
      ed.slide = id;
      load();
      label();
      post({ t: 'go', host: hostId, id });
    }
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
