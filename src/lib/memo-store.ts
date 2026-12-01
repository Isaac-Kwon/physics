/**
 * Memo store, labels, Markdown export / import and the link between a page and its memo window.
 * Shared by the panel on topic pages (src/lib/memo.ts) and the memo window (src/lib/memo-window.ts,
 * src/pages/memo.astro).
 */
export const KEY_ON = 'physics.memo.on';
export const KEY_DATA = 'physics.memo';
export const KEY_POS = 'physics.memo.pos';
export const KEY_VIEW = 'physics.memo.view'; // memo window: 'preview' | 'md', and the viewer pane on / off
export const BY_TITLE = 'title:';
/** BroadcastChannel between a page (host) and its memo window; messages carry the host's id. */
export const CHANNEL = 'physics.memo.link';

const LABELS = {
  en: {
    name: 'Memo', field: 'Memo for this slide', total: 'Memos on all pages', hide: 'Hide memo',
    prev: 'Previous memo', next: 'Next memo', list: 'List', more: 'More',
    copy: 'Copy all', copyPage: 'Copy this page', copied: 'Copied', download: 'Download .md', import: 'Import', clear: 'Clear all',
    importHint: 'Paste exported Markdown here, or pick a file', file: 'File…', importRun: 'Import', cancel: 'Cancel',
    importNone: 'No memos found in this text.', importConfirm: 'Import {n} memos? {m} memos on the same slides will be replaced.', importConfirmNew: 'Import {n} memos?', imported: '{n} imported',
    thisPage: 'This page', notVisited: 'not opened in this browser yet', empty: 'No memos yet.',
    quote: 'Quote in memo', unsaved: 'not saved (storage full)', confirm: 'Delete all {n} memos on all pages?',
    popOut: 'Move the memo to its own window', viewWin: 'All memos in a window', blocked: 'The browser blocked the window.',
    winTitle: 'Memos', editHere: 'Edit here', dock: 'Back to page', dockHint: 'Move the memo back into the page window',
    viewer: 'All memos', viewerHint: 'Show all memos (read only)', preview: 'Preview', markdown: 'Markdown', readOnly: 'read only',
    noHost: 'The page window is closed or shows no slides.', goSlide: 'Go to this slide', openPage: 'Open this page in the page window',
    keys: 'PageUp / PageDown turn the page window',
  },
  ko: {
    name: '메모', field: '이 슬라이드 메모', total: '모든 페이지의 메모 수', hide: '메모 숨기기',
    prev: '이전 메모', next: '다음 메모', list: '목록', more: '더 보기',
    copy: '전체 복사', copyPage: '이 페이지 복사', copied: '복사됨', download: '.md 받기', import: '가져오기', clear: '모두 지우기',
    importHint: '내보낸 Markdown을 붙여넣거나 파일을 고르세요', file: '파일…', importRun: '가져오기', cancel: '취소',
    importNone: '이 글에서 메모를 찾지 못했습니다.', importConfirm: '메모 {n}개를 가져올까요? 같은 슬라이드의 메모 {m}개는 덮어씁니다.', importConfirmNew: '메모 {n}개를 가져올까요?', imported: '{n}개 가져옴',
    thisPage: '이 페이지', notVisited: '이 브라우저에서 아직 안 연 페이지', empty: '메모가 없습니다.',
    quote: '메모에 인용', unsaved: '저장 안 됨 (저장 공간 부족)', confirm: '모든 페이지의 메모 {n}개를 지울까요?',
    popOut: '메모를 새 창으로 분리', viewWin: '전체 메모를 새 창에서 보기', blocked: '브라우저가 새 창을 막았습니다.',
    winTitle: '메모', editHere: '여기서 편집', dock: '페이지로 되돌리기', dockHint: '메모를 원래 창으로 되돌립니다',
    viewer: '전체 메모', viewerHint: '전체 메모 보기 (읽기 전용)', preview: '미리보기', markdown: 'Markdown', readOnly: '읽기 전용',
    noHost: '원래 창이 닫혔거나 슬라이드가 없는 페이지입니다.', goSlide: '이 슬라이드로 이동', openPage: '원래 창에서 이 페이지 열기',
    keys: 'PageUp / PageDown: 원래 창 넘기기',
  },
  it: {
    name: 'Appunti', field: 'Appunto per questa slide', total: 'Appunti su tutte le pagine', hide: 'Nascondi appunti',
    prev: 'Appunto precedente', next: 'Appunto successivo', list: 'Elenco', more: 'Altro',
    copy: 'Copia tutto', copyPage: 'Copia questa pagina', copied: 'Copiato', download: 'Scarica .md', import: 'Importa', clear: 'Cancella tutto',
    importHint: 'Incolla qui il Markdown esportato o scegli un file', file: 'File…', importRun: 'Importa', cancel: 'Annulla',
    importNone: 'Nessun appunto trovato in questo testo.', importConfirm: 'Importare {n} appunti? {m} appunti sulle stesse slide saranno sostituiti.', importConfirmNew: 'Importare {n} appunti?', imported: '{n} importati',
    thisPage: 'Questa pagina', notVisited: 'non ancora aperta in questo browser', empty: 'Ancora nessun appunto.',
    quote: 'Cita negli appunti', unsaved: 'non salvato (memoria piena)', confirm: 'Eliminare tutti i {n} appunti di tutte le pagine?',
    popOut: 'Sposta gli appunti in una finestra', viewWin: 'Tutti gli appunti in una finestra', blocked: 'Il browser ha bloccato la finestra.',
    winTitle: 'Appunti', editHere: 'Modifica qui', dock: 'Torna alla pagina', dockHint: 'Riporta gli appunti nella finestra della pagina',
    viewer: 'Tutti gli appunti', viewerHint: 'Mostra tutti gli appunti (sola lettura)', preview: 'Anteprima', markdown: 'Markdown', readOnly: 'sola lettura',
    noHost: 'La finestra della pagina è chiusa o non mostra slide.', goSlide: 'Vai a questa slide', openPage: 'Apri questa pagina nella finestra della pagina',
    keys: 'PagSu / PagGiù sfogliano la finestra della pagina',
  },
};
export type Labels = (typeof LABELS)['en'];
export const L = (): Labels => LABELS[document.documentElement.lang.slice(0, 2) as keyof typeof LABELS] ?? LABELS.en;
export const fill = (s: string, v: Record<string, number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ''));

// ---- store --------------------------------------------------------------------------------------------------------
/** Key: page path (no trailing slash), or `title:<page title>` for an imported page not opened here yet. */
export type Store = Record<string, { title: string; memos: Record<string, string> }>;

export const read = (): Store => {
  try {
    return JSON.parse(localStorage.getItem(KEY_DATA) ?? '{}') as Store;
  } catch {
    return {};
  }
};
export const write = (s: Store) => {
  try {
    localStorage.setItem(KEY_DATA, JSON.stringify(s));
    return true;
  } catch {
    return false; // storage full or blocked
  }
};

/** Set (or, when blank, remove) one memo; returns false when the write failed. */
export function saveMemo(pageKey: string, pageTitle: string, id: string, text: string): boolean {
  const s = read();
  const p = (s[pageKey] ??= { title: pageTitle, memos: {} });
  p.title = pageTitle;
  if (text.trim()) p.memos[id] = text;
  else delete p.memos[id];
  if (!Object.keys(p.memos).length) delete s[pageKey];
  return write(s);
}

export const byId = (a: string, b: string) => {
  const [a1 = 0, a2 = 0] = a.split('.').map(Number);
  const [b1 = 0, b2 = 0] = b.split('.').map(Number);
  return a1 - b1 || a2 - b2; // the title slide's id is "0"
};
export const idsOf = (memos: Record<string, string> = {}) => Object.keys(memos).filter((id) => memos[id].trim()).sort(byId);
/** Titles are matched loosely on import (case and spacing). */
export const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();

export function total(s = read()) {
  let n = 0;
  for (const p of Object.values(s)) n += idsOf(p.memos).length;
  return n;
}

/** Link to a slide of a stored page (`/physics/en/x` + `#s-3-4`); null for a page kept only under its title. */
export const hrefOf = (key: string, id: string) =>
  key.startsWith(BY_TITLE) ? null : `${key}/${id.includes('.') ? `#s-${id.replace('.', '-')}` : ''}`;

// ---- Markdown -----------------------------------------------------------------------------------------------------
/** `2026-12-01 18:00:07 +0100` in local time. */
export function stamp(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const a = Math.abs(off);
  return (
    `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ` +
    `${off >= 0 ? '+' : '-'}${p(Math.floor(a / 60))}${p(a % 60)}`
  );
}

/** One memo as `[3.4]` + a fenced block longer than any backtick run inside it. */
export function memoBlock(id: string, text: string): string[] {
  const t = text.replace(/\s+$/, '');
  const runs = t.match(/`{3,}/g) ?? [];
  const fence = '`'.repeat(Math.max(3, ...runs.map((r) => r.length + 1)));
  return [`[${id}]`, fence, t, fence];
}

export function exportMarkdown(only?: string): string {
  const out = [`exported time: ${stamp()}`];
  for (const [key, { title: t, memos }] of Object.entries(read())) {
    if (only && key !== only) continue;
    const ids = idsOf(memos);
    if (!ids.length) continue;
    out.push(`# ${t}`);
    for (const id of ids) out.push(...memoBlock(id, memos[id]));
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

// ---- page ⇄ memo window -------------------------------------------------------------------------------------------
/**
 * host → window: `state` (page, title, current slide; on every slide change and when asked), `quote` (a quote was
 *   written into the memo of `slide`: show it), `mode` (switch the window to editor / viewer), `bye` (page left).
 * window → host: `beat` (alive, and whether it holds the editor), `ask` (send state), `key` (PageDown / PageUp),
 *   `go` (slide of the host's page), `open` (another page), `bye` (window closed or reloaded).
 */
export type LinkMsg =
  | { t: 'state'; host: string; page: string; title: string; slide: string; lang: string }
  | { t: 'quote'; host: string; slide: string }
  | { t: 'mode'; host: string; editor: boolean; viewer: boolean }
  | { t: 'beat'; host: string; editor: boolean }
  | { t: 'ask'; host: string }
  | { t: 'key'; host: string; dir: 1 | -1 }
  | { t: 'go'; host: string; id: string }
  | { t: 'open'; host: string; href: string }
  | { t: 'bye'; host: string; from: 'host' | 'win' };

/** Window name and URL of a host's memo window. */
export const winName = (host: string) => `physics-memo-${host}`;
export const winUrl = (host: string, editor: boolean, viewer: boolean, lang: string) =>
  `${import.meta.env.BASE_URL}memo/?${new URLSearchParams({ host, editor: editor ? '1' : '0', viewer: viewer ? '1' : '0', lang })}`;
/** A memo window only where a pointer and real windows exist (not on phones / tablets). */
export const canPopOut = () => typeof BroadcastChannel !== 'undefined' && matchMedia('(hover: hover) and (pointer: fine)').matches;
