/**
 * Element ids that are unique within one page and identical on every build.
 *
 * Why not Math.random: a random id changes the page's bytes on every build, so every installed copy (PWA, see
 * src/lib/offline.ts) re-downloads those pages on each update even when nothing on them changed.
 *
 * One counter per page render (Astro.locals is a fresh object for each page). Call it in the frontmatter before the
 * component's first `await`, so the numbering follows document order and does not depend on timing.
 * pageUid(Astro.locals, 'deeper') → 'deeper-1', 'deeper-2', … within that page.
 */
const counters = new WeakMap<object, Map<string, number>>();

export function pageUid(locals: object, key: string): string {
  let page = counters.get(locals);
  if (!page) counters.set(locals, (page = new Map()));
  const n = (page.get(key) ?? 0) + 1;
  page.set(key, n);
  return `${key}-${n}`;
}
