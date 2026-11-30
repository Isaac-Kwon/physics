/**
 * iPadOS installed-app (standalone) WebKit bug: after system UI covers the app (screenshot editor → share sheet),
 * the page can come back narrower than the window. Resizing the window (Split View) restores the width, but taps on
 * the strip outside the old width are then lost until the app is relaunched (the header buttons sit there).
 * Not caused by our code (reproduces on the home page, which loads no scroll code).
 *
 * Workaround attempt: whenever the installed app returns to the foreground, re-apply the viewport <meta> so WebKit
 * recomputes the viewport itself (no window resize needed). It changes nothing when the viewport is already right.
 *
 * Diagnostics (off by default): ?debug=vp, or tap the footer's last line 5 times. Shows the viewport numbers and every
 * tap (position, target), and keeps a log across relaunches (localStorage) with a Copy button.
 */
import { isStandalone } from './offline';

const FLAG = 'physics.debug.vp';
const LOG = 'physics.debug.vp.log';
const LOG_MAX = 120;

const store = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string, v: string | null) => {
    try {
      if (v === null) localStorage.removeItem(k);
      else localStorage.setItem(k, v);
    } catch {
      /* storage unavailable */
    }
  },
};

const r = (n: number | undefined) => (n === undefined ? '-' : Math.round(n * 10) / 10);

function metrics(): string {
  const vv = window.visualViewport;
  const de = document.documentElement;
  return (
    `inner ${innerWidth}×${innerHeight} outer ${outerWidth}×${outerHeight} client ${de.clientWidth} ` +
    `screen ${screen.width}×${screen.height} vv ${r(vv?.width)}×${r(vv?.height)} ` +
    `off ${r(vv?.offsetLeft)},${r(vv?.offsetTop)} scale ${r(vv?.scale)} scroll ${r(scrollX)},${r(scrollY)}`
  );
}

function describe(el: Element | null): string {
  if (!el) return 'null';
  const cls = typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '';
  return el.tagName.toLowerCase() + cls;
}

let logLines: string[] = [];
let render: (() => void) | null = null;

function log(tag: string, extra = '') {
  if (!render) return; // only record while diagnostics are on
  const d = new Date();
  const ts = `${d.toTimeString().slice(0, 8)}.${String(d.getMilliseconds()).padStart(3, '0')}`;
  logLines.push(`${ts} ${tag} ${extra || metrics()}`);
  if (logLines.length > LOG_MAX) logLines = logLines.slice(-LOG_MAX);
  store.set(LOG, logLines.join('\n'));
  render();
}

/** Re-apply the viewport meta (a changed string makes WebKit re-parse it, then restore the original). */
function reapplyViewport(reason: string) {
  const m = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!m) return;
  const orig = m.dataset.orig ?? m.content;
  m.dataset.orig = orig;
  log(`reapply:${reason}:before`);
  m.content = `${orig}, viewport-fit=auto`;
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      m.content = orig;
      requestAnimationFrame(() => log(`reapply:${reason}:after`));
    }),
  );
}

function mountOverlay() {
  if (render) return;
  logLines = (store.get(LOG) ?? '').split('\n').filter(Boolean);
  const box = document.createElement('div');
  box.setAttribute('data-vp-debug', '');
  box.style.cssText =
    'position:fixed;left:8px;bottom:8px;z-index:9999;width:min(30rem,calc(100% - 16px));max-height:45vh;' +
    'display:flex;flex-direction:column;gap:4px;padding:6px 8px;font:11px/1.35 ui-monospace,monospace;' +
    'background:rgba(0,0,0,.94);color:#e8e8e8;border-radius:6px;';
  const now = document.createElement('div');
  const tap = document.createElement('div');
  tap.style.color = '#9fe3a0';
  const pre = document.createElement('pre');
  pre.style.cssText = 'margin:0;overflow:auto;white-space:pre-wrap;flex:1;min-height:3em;color:#bbb';
  const bar = document.createElement('div');
  bar.style.cssText = 'display:flex;gap:8px';
  const btn = (label: string, fn: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = 'font:inherit;padding:2px 8px;background:#333;color:#fff;border:1px solid #666;border-radius:4px';
    b.addEventListener('click', fn);
    bar.append(b);
  };
  btn('Copy log', () => {
    const text = `${navigator.userAgent}\nstandalone ${isStandalone()}\n${logLines.join('\n')}`;
    navigator.clipboard?.writeText(text).then(
      () => log('copied', `${logLines.length} lines`),
      () => log('copy-failed', ''),
    );
  });
  btn('Clear', () => {
    logLines = [];
    store.set(LOG, null);
    render?.();
  });
  btn('Off', () => {
    store.set(FLAG, null);
    box.remove();
    render = null;
  });
  box.append(now, tap, pre, bar);
  document.body.append(box);

  render = () => {
    now.textContent = metrics();
    pre.textContent = logLines.slice(-30).join('\n');
    pre.scrollTop = pre.scrollHeight;
  };
  render();

  // Every tap: where it landed and what WebKit hit there. A dead tap that logs nothing never reached the page.
  const onTap = (e: PointerEvent | TouchEvent) => {
    if (box.contains(e.target as Node)) return;
    const p = 'touches' in e ? e.touches[0] : e;
    if (!p) return;
    const line = `${e.type} @${r(p.clientX)},${r(p.clientY)} target ${describe(e.target as Element)} at-point ${describe(
      document.elementFromPoint(p.clientX, p.clientY),
    )}`;
    tap.textContent = line;
    log('tap', line);
  };
  addEventListener('pointerdown', onTap, { capture: true, passive: true });
  addEventListener('touchstart', onTap, { capture: true, passive: true });
  addEventListener('resize', () => log('resize'), { passive: true });
  window.visualViewport?.addEventListener('resize', () => log('vv-resize'), { passive: true });
  setInterval(() => render?.(), 1000);
  log('debug-on', `standalone ${isStandalone()} · ${metrics()}`);
}

export function initViewportGuard() {
  if (new URLSearchParams(location.search).get('debug') === 'vp') store.set(FLAG, '1');
  if (store.get(FLAG)) mountOverlay();

  // Hidden toggle that works inside the installed app (no address bar): 5 taps on the footer's last line within 3 s.
  const toggle = document.querySelector<HTMLElement>('[data-debug-toggle]');
  if (toggle) {
    let taps: number[] = [];
    toggle.addEventListener('click', () => {
      const t = Date.now();
      taps = [...taps.filter((x) => t - x < 3000), t];
      if (taps.length < 5) return;
      taps = [];
      if (render) {
        store.set(FLAG, null);
        document.querySelector('[data-vp-debug]')?.remove();
        render = null;
      } else {
        store.set(FLAG, '1');
        mountOverlay();
      }
    });
  }

  const standalone = isStandalone();
  document.addEventListener('visibilitychange', () => {
    log(`visibility:${document.visibilityState}`);
    if (standalone && document.visibilityState === 'visible') reapplyViewport('visible');
  });
  addEventListener('pageshow', (e) => {
    log(`pageshow${e.persisted ? ':bfcache' : ''}`);
    if (standalone && e.persisted) reapplyViewport('pageshow');
  });
  addEventListener('focus', () => log('focus'));
  addEventListener('blur', () => log('blur'));
}
