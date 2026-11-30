/**
 * iPadOS installed-app (standalone) WebKit bug: after system UI covers the app (screenshot editor → share sheet),
 * the page can come back narrower than the window. Resizing the window (Split View) restores the width, but taps on
 * the strip outside the old width are then lost until the app is relaunched (the header buttons sit there).
 * Not caused by our code (reproduces on the home page, which loads no scroll code).
 *
 * Recorded on an iPad (iPadOS 18.7): the window went to 592 px (half of landscape) and back to 1194, and WebKit kept
 * the 592 px visual viewport as a zoom of 2 although nobody pinched. In that state pointer and touch events for the
 * same tap carry different coordinates and taps on the right part of the screen miss (the header buttons).
 *
 * Workaround: after a window resize or a return to the app, if the page is zoomed with no pinch in progress, clamp
 * the viewport <meta> to scale 1 for a moment (WebKit snaps the zoom back), then restore it so pinch-zoom still works.
 * This fixes the narrow page (confirmed on the iPad).
 *
 * Not fixable from the page: during the same flow the window is briefly portrait (834 px wide). Afterwards the touch
 * area stays 834 px wide; every tap to the right of it arrives clamped to x = 833 (logged with the recorder), so the
 * header buttons, which sit past 834 px in landscape, never get the tap. Only relaunching the app resets it.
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
/** Removes the overlay and its listeners (so turning it off and on again does not double every log line). */
let unmount: (() => void) | null = null;

function log(tag: string, extra = '') {
  if (!render) return; // only record while diagnostics are on
  const d = new Date();
  const ts = `${d.toTimeString().slice(0, 8)}.${String(d.getMilliseconds()).padStart(3, '0')}`;
  logLines.push(`${ts} ${tag} ${extra || metrics()}`);
  if (logLines.length > LOG_MAX) logLines = logLines.slice(-LOG_MAX);
  store.set(LOG, logLines.join('\n'));
  render();
}

/** Fingers on the screen now; ≥2 means the reader may be pinch-zooming, so their zoom is left alone. */
let fingers = 0;

/** Zoomed although nobody pinched: WebKit kept the visual viewport of a transient narrower window. */
function zoomStuck(): boolean {
  const vv = window.visualViewport;
  if (!vv || fingers >= 2) return false;
  return Math.abs(vv.scale - 1) > 0.02 || vv.width < document.documentElement.clientWidth - 2;
}

/** Force zoom back to 1: clamp the viewport meta to scale 1 for a moment, then restore it (pinch-zoom works again). */
function resetZoom(reason: string) {
  const m = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!m) return;
  const orig = m.dataset.orig ?? m.content;
  m.dataset.orig = orig;
  log(`reset:${reason}:before`);
  m.content = `${orig}, minimum-scale=1, maximum-scale=1`;
  setTimeout(() => {
    m.content = orig;
    log(`reset:${reason}:after`);
  }, 400);
}

let checkTimer = 0;
function checkSoon(reason: string, delay = 300) {
  clearTimeout(checkTimer);
  checkTimer = window.setTimeout(() => {
    if (zoomStuck()) resetZoom(reason);
  }, delay);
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
    unmount?.();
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
  const ac = new AbortController();
  const opts = { capture: true, passive: true, signal: ac.signal };
  addEventListener('pointerdown', onTap, opts);
  addEventListener('touchstart', onTap, opts);
  addEventListener('resize', () => log('resize'), opts);
  // Pinch animations fire this every frame: log only when it settles.
  let vvTimer = 0;
  window.visualViewport?.addEventListener(
    'resize',
    () => {
      clearTimeout(vvTimer);
      vvTimer = window.setTimeout(() => log('vv-settled'), 250);
    },
    opts,
  );
  const tick = setInterval(() => render?.(), 1000);
  unmount = () => {
    ac.abort();
    clearInterval(tick);
    box.remove();
    render = null;
    unmount = null;
  };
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
        unmount?.();
      } else {
        store.set(FLAG, '1');
        mountOverlay();
      }
    });
  }

  const track = (e: TouchEvent) => (fingers = e.touches.length);
  addEventListener('touchstart', track, { capture: true, passive: true });
  addEventListener('touchend', track, { capture: true, passive: true });
  addEventListener('touchcancel', track, { capture: true, passive: true });

  // The window size changed (Split View, screenshot/share sheet, rotation): if the zoom changed with it, undo that.
  if (isStandalone()) {
    addEventListener('resize', () => checkSoon('resize'), { passive: true });
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && checkSoon('visible'));
    addEventListener('pageshow', () => checkSoon('pageshow'));
  }
  document.addEventListener('visibilitychange', () => log(`visibility:${document.visibilityState}`));
  addEventListener('pageshow', (e) => log(`pageshow${e.persisted ? ':bfcache' : ''}`));
  addEventListener('focus', () => log('focus'));
  addEventListener('blur', () => log('blur'));
}
