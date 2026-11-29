/**
 * Installable site (PWA): service worker registration and the reader-driven offline copy.
 *
 * Nothing updates by itself. The reader, from the footer panel (components/ui/OfflinePanel.astro):
 *   1. checks   → fetchLatest() reads offline-manifest.json (written at build time by scripts/offline-manifest.mjs);
 *   2. updates  → download() stores every listed file in a cache named after that build version, verifying hashes,
 *                 reusing unchanged files from the copy already saved, and reporting progress in bytes;
 *   3. reloads  → applyPending() makes the downloaded version the one public/sw.js serves, then the page reloads.
 * The first download (no copy yet) becomes active right away: there is no older copy to replace.
 * Cache names and keys must match public/sw.js.
 */

export type FileEntry = [path: string, hash: string, size: number];
export interface OfflineManifest {
  version: string;
  built: string;
  bytes: number;
  files: FileEntry[];
}
export interface OfflineState {
  /** The copy the service worker serves. */
  active: OfflineManifest | null;
  /** Downloaded, waiting for the reader to reload. */
  pending: OfflineManifest | null;
}
export interface DownloadPlan {
  /** Files to fetch from the network, and their total size. */
  fetch: FileEntry[];
  bytes: number;
}
export type OfflineErrorKind = 'offline' | 'mismatch' | 'quota' | 'failed';
export class OfflineError extends Error {
  kind: OfflineErrorKind;
  constructor(kind: OfflineErrorKind, message: string = kind) {
    super(message);
    this.kind = kind;
  }
}

const BASE = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
const PREFIX = `${BASE}:`;
const META = `${PREFIX}meta`;
const STATE_KEY = `${BASE}__offline/state`;
const BYPASS = '__offline-fetch';
const MANIFEST_URL = `${BASE}offline-manifest.json`;
const PARALLEL = 6;

const cacheName = (version: string) => `${PREFIX}v:${version}`;
const keyOf = (path: string) => `${BASE}${path}`;
const bypass = (url: string) => `${url}?${BYPASS}=${Date.now().toString(36)}`;

export function offlineSupported(): boolean {
  return typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator && 'caches' in window;
}

export function registerServiceWorker(): void {
  if (import.meta.env.DEV || !offlineSupported()) return;
  navigator.serviceWorker.register(`${BASE}sw.js`, { scope: BASE, updateViaCache: 'none' }).catch(() => {});
}

// "Install app" button: Chromium browsers offer the install prompt through `beforeinstallprompt`.
// (Safari has no such event; readers there use Share → Add to Home Screen.)
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
}
let installEvent: InstallPromptEvent | null = null;
const installListeners = new Set<() => void>();
const installChanged = () => installListeners.forEach((f) => f());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e as InstallPromptEvent;
    installChanged();
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    installChanged();
  });
}
export const canInstall = () => installEvent !== null;
export function onInstallChange(f: () => void): void {
  installListeners.add(f);
  f();
}
export async function promptInstall(): Promise<void> {
  const e = installEvent;
  if (!e) return;
  installEvent = null; // a prompt can be shown only once
  installChanged();
  await e.prompt().catch(() => {});
}

export async function readState(): Promise<OfflineState> {
  try {
    const res = await (await caches.open(META)).match(STATE_KEY);
    if (res) return (await res.json()) as OfflineState;
  } catch {
    /* no state yet */
  }
  return { active: null, pending: null };
}

async function writeState(state: OfflineState): Promise<void> {
  const body = JSON.stringify(state);
  await (await caches.open(META)).put(STATE_KEY, new Response(body, { headers: { 'content-type': 'application/json' } }));
  navigator.serviceWorker?.controller?.postMessage({ type: 'offline-state-changed' });
}

/** Deletes this site's version caches except the ones named. */
async function pruneCaches(keep: (string | undefined)[]): Promise<void> {
  const names = new Set(keep.filter(Boolean).map((v) => cacheName(v!)));
  for (const name of await caches.keys()) {
    if (name.startsWith(`${PREFIX}v:`) && !names.has(name)) await caches.delete(name);
  }
}

/** The newest build on the server. Throws OfflineError('offline') when it cannot be reached. */
export async function fetchLatest(): Promise<OfflineManifest> {
  let res: Response;
  try {
    res = await fetch(bypass(MANIFEST_URL), { cache: 'no-store' });
  } catch {
    throw new OfflineError('offline');
  }
  if (!res.ok) throw new OfflineError('failed', `offline-manifest.json: HTTP ${res.status}`);
  return (await res.json()) as OfflineManifest;
}

/** Copies of files that already exist on the device (same path, same hash), newest copy first. */
function reusableFrom(state: OfflineState, latest: OfflineManifest): Map<string, string> {
  const want = new Map(latest.files.map(([p, h]) => [p, h]));
  const from = new Map<string, string>(); // path → cache name
  for (const m of [state.pending, state.active]) {
    if (!m || m.version === latest.version) continue;
    for (const [p, h] of m.files) if (!from.has(p) && want.get(p) === h) from.set(p, cacheName(m.version));
  }
  return from;
}

export async function planDownload(state: OfflineState, latest: OfflineManifest): Promise<DownloadPlan> {
  const target = await caches.open(cacheName(latest.version));
  const have = new Set((await target.keys()).map((r) => new URL(r.url).pathname));
  const reuse = reusableFrom(state, latest);
  const fetchList = latest.files.filter(([p]) => !have.has(keyOf(p)) && !reuse.has(p));
  return { fetch: fetchList, bytes: fetchList.reduce((s, f) => s + f[2], 0) };
}

async function sha16(buf: ArrayBuffer): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  let s = '';
  for (let i = 0; i < 8; i++) s += d[i].toString(16).padStart(2, '0');
  return s;
}

/** Fetches one file, counting bytes as they arrive; returns the body after checking its hash. */
async function fetchVerified(entry: FileEntry, onBytes: (n: number) => void): Promise<{ body: ArrayBuffer; type: string }> {
  const [path, hash] = entry;
  for (const mode of ['no-cache', 'reload'] as RequestCache[]) {
    let got = 0;
    let res: Response;
    try {
      res = await fetch(bypass(keyOf(path)), { cache: mode });
    } catch {
      throw new OfflineError('offline');
    }
    if (!res.ok) {
      // A listed file that is missing: the server is between two deployments.
      if (res.status === 404) throw new OfflineError('mismatch', `${path}: HTTP 404`);
      throw new OfflineError('failed', `${path}: HTTP ${res.status}`);
    }
    const chunks: Uint8Array[] = [];
    try {
      const reader = res.body!.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        got += value.length;
        onBytes(value.length);
      }
    } catch {
      onBytes(-got);
      throw new OfflineError('offline');
    }
    const body = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) {
      body.set(c, o);
      o += c.length;
    }
    if ((await sha16(body.buffer)) === hash) return { body: body.buffer, type: res.headers.get('content-type') ?? '' };
    onBytes(-got); // stale copy (HTTP cache or CDN): try once more, bypassing every cache
  }
  throw new OfflineError('mismatch', `${path}: hash differs`);
}

/**
 * Downloads `latest` into its own cache. Files already saved (same hash) are copied, not fetched.
 * `onProgress(done, total)` is in bytes of the files fetched from the network.
 * Resumable: files stored by an interrupted attempt are kept and skipped.
 */
export async function download(latest: OfflineManifest, onProgress: (done: number, total: number) => void): Promise<OfflineState> {
  const state = await readState();
  await pruneCaches([state.active?.version, state.pending?.version, latest.version]);
  const plan = await planDownload(state, latest);
  const target = await caches.open(cacheName(latest.version));

  try {
    // 1. Reuse unchanged files from the copy already on the device.
    const reuse = reusableFrom(state, latest);
    const have = new Set((await target.keys()).map((r) => new URL(r.url).pathname));
    for (const entry of latest.files) {
      const from = reuse.get(entry[0]);
      if (!from || have.has(keyOf(entry[0]))) continue;
      const res = await (await caches.open(from)).match(keyOf(entry[0]));
      if (res) {
        await target.put(keyOf(entry[0]), res);
      } else {
        plan.fetch.push(entry); // the old copy lost it (storage cleared): fetch it instead
        plan.bytes += entry[2];
      }
    }

    // 2. Fetch the rest, a few at a time.
    let done = 0;
    onProgress(0, plan.bytes);
    const queue = [...plan.fetch];
    const worker = async () => {
      for (let entry = queue.shift(); entry; entry = queue.shift()) {
        const { body, type } = await fetchVerified(entry, (n) => {
          done += n;
          onProgress(Math.min(done, plan.bytes), plan.bytes);
        });
        await target.put(keyOf(entry[0]), new Response(body, { headers: type ? { 'content-type': type } : {} }));
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, worker));
    onProgress(plan.bytes, plan.bytes);
  } catch (e) {
    if (e instanceof OfflineError) throw e;
    if (e instanceof DOMException && e.name === 'QuotaExceededError') throw new OfflineError('quota');
    throw new OfflineError('failed', String(e));
  }

  // 3. Record it. The very first copy is used right away; a newer one waits for the reader to reload.
  const next: OfflineState = state.active ? { active: state.active, pending: latest } : { active: latest, pending: null };
  await writeState(next);
  await pruneCaches([next.active?.version, next.pending?.version]);
  navigator.storage?.persist?.().catch(() => {});
  return next;
}

/** Makes the downloaded version the one served. The caller reloads the page afterwards. */
export async function applyPending(): Promise<void> {
  const state = await readState();
  if (!state.pending) return;
  const next: OfflineState = { active: state.pending, pending: null };
  await writeState(next);
  await pruneCaches([next.active!.version]);
}
