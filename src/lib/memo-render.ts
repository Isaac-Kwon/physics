/**
 * Rendered Markdown preview for memos (GFM, `$…$` / `$$…$$` math with KaTeX, raw HTML shown as text).
 * Shared by the memo window (src/lib/memo-window.ts) and, loaded lazily on first preview, the panel (src/lib/memo.ts).
 */
import { micromark } from 'micromark';
import { gfm, gfmHtml } from 'micromark-extension-gfm';
import { math, mathHtml } from 'micromark-extension-math';

const cache = new Map<string, string>();

export function renderMemoHtml(md: string): string {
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

export function fillMemoBody(el: HTMLElement, md: string) {
  el.innerHTML = renderMemoHtml(md);
  el.querySelectorAll('a[href]').forEach((a) => {
    a.setAttribute('target', '_blank');
    a.setAttribute('rel', 'noopener noreferrer');
  });
}
