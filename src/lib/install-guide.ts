/**
 * "Install" buttons (`<button data-install hidden>`, header and App page) and the install guide dialog.
 * A button shows when this browser can install the site (offline.ts → installMethod). Clicking it:
 *   - Chromium: the browser's own install dialog (must be called inside the click);
 *   - otherwise: the step-by-step guide (components/ui/InstallGuide.astro).
 * The guide is rendered only on the App page. Elsewhere it is fetched from the App page on the first click
 * (the button's `data-guide` holds that page's address), so every page does not carry its markup. If the fetch fails,
 * the click goes to the App page instead, where the guide is.
 */
import { installMethod, onInstallChange, promptInstall } from './offline';
import { installModals } from './modal';

let loading: Promise<HTMLDialogElement | null> | null = null;

function prepare(dlg: HTMLDialogElement): HTMLDialogElement {
  if (dlg.dataset.ready === 'true') return dlg;
  dlg.dataset.ready = 'true';
  const tpl = dlg.querySelector<HTMLTemplateElement>('[data-share-template]');
  if (tpl) for (const li of dlg.querySelectorAll('[data-share-steps]')) li.append(tpl.content.cloneNode(true));
  return dlg;
}

async function fetchGuide(src: string): Promise<HTMLDialogElement | null> {
  const res = await fetch(src);
  if (!res.ok) return null;
  const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
  const dlg = doc.querySelector<HTMLDialogElement>('[data-install-guide]');
  if (!dlg) return null;
  document.body.append(document.adoptNode(dlg));
  return dlg;
}

function guide(src: string | undefined): Promise<HTMLDialogElement | null> {
  const here = document.querySelector<HTMLDialogElement>('[data-install-guide]');
  if (here) return Promise.resolve(prepare(here));
  if (!src) return Promise.resolve(null);
  loading ??= fetchGuide(src)
    .then((d) => (d ? prepare(d) : null))
    .catch(() => null)
    .finally(() => (loading = null));
  return loading;
}

function open(dlg: HTMLDialogElement, method: string): void {
  for (const ol of dlg.querySelectorAll<HTMLElement>('[data-variant]')) ol.hidden = ol.dataset.variant !== method;
  const dock = method === 'mac';
  for (const s of dlg.querySelectorAll<HTMLElement>('[data-for]')) s.hidden = (s.dataset.for === 'dock') !== dock;
  dlg.showModal();
  document.documentElement.classList.add('has-modal');
}

let started = false;
export function initInstall(): void {
  if (started) return;
  started = true;
  installModals(); // Esc, backdrop click and [data-modal-close]; scroll lock released on close

  onInstallChange(() => {
    const can = installMethod() !== null;
    for (const b of document.querySelectorAll<HTMLButtonElement>('[data-install]')) b.hidden = !can;
  });

  document.addEventListener('click', async (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLElement>('[data-install]') : null;
    if (!b) return;
    const method = installMethod();
    if (method === 'prompt') return void promptInstall(); // must run inside the click
    if (!method) return;
    const dlg = await guide(b.dataset.guide);
    if (dlg) open(dlg, method);
    else if (b.dataset.guide) location.href = b.dataset.guide;
  });
}
