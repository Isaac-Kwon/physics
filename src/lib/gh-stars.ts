// Star count for the footer's GitHub button (SiteFooter), from the public GitHub API (no key).
// Kept for an hour per browser; on any failure the last known count is shown, or none.
// Called from SiteHeader's script so it ships in that shared bundle, not inlined into every page.
const REPO_API = 'https://api.github.com/repos/Isaac-Kwon/physics';
const KEY = 'physics.ghStars';
const KEEP_MS = 3600e3;
type Cached = { n: number; t: number };

export function initStars(): void {
  const out = document.querySelector<HTMLElement>('[data-gh-stars]');
  if (!out) return;
  const show = (n: number) => {
    out.textContent = n.toLocaleString(document.documentElement.lang || undefined);
    out.hidden = false;
  };
  let cached: Cached | null = null;
  try {
    cached = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Cached | null;
  } catch {
    /* storage unavailable */
  }
  if (cached && Date.now() - cached.t < KEEP_MS) return show(cached.n);
  fetch(REPO_API)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d: { stargazers_count?: unknown }) => {
      if (typeof d.stargazers_count !== 'number') throw new Error('no count');
      show(d.stargazers_count);
      try {
        localStorage.setItem(KEY, JSON.stringify({ n: d.stargazers_count, t: Date.now() }));
      } catch {
        /* storage unavailable */
      }
    })
    .catch(() => cached && show(cached.n));
}
