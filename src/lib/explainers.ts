/**
 * Explainers = the 3D experiment/detector blocks that also have a standalone page (PLAN §1.1, §10 B1, B21).
 * Source: src/content/explainers/<slug>/<lang>.mdx (collection `explainers`, src/content.config.ts).
 *   topic page:      <Explainer id="slug" /> renders the block in place (src/components/reading/Explainer.astro)
 *   standalone page: /<lang>/contents/<slug>/ (src/pages/[lang]/contents/[slug].astro)
 *   index:           /<lang>/contents/ (src/pages/[lang]/contents/index.astro)
 *   old addresses:   /<lang>/<topic>/<slug>/ and /<lang>/explanations/ forward to the new ones (src/components/ui/Moved.astro)
 * An explainer without `layer` is index-only: own page and index, no place in a topic page (placeHref → null).
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import { TOPIC_IDS, TOPIC_ORDER, type Lang, type TopicId } from '../data/topics';
import { localizePath, stripLang } from '../i18n';

export type Explainer = CollectionEntry<'explainers'>;

/**
 * All explainers in one language (en entry where a translation is missing), in hub topic order, then page order;
 * index-only explainers last in their topic, by title.
 */
export async function explainersFor(lang: Lang): Promise<Explainer[]> {
  const all = await getCollection('explainers');
  const bySlug = new Map<string, Explainer>();
  for (const e of all) if (e.data.lang === 'en') bySlug.set(e.data.explainer, e);
  for (const e of all) if (e.data.lang === lang) bySlug.set(e.data.explainer, e);
  // position of <Explainer id="slug"> in the English topic page
  const bodies = new Map((await getCollection('topics', (t) => t.data.lang === 'en')).map((t) => [t.data.topic, t.body ?? '']));
  const pos = (e: Explainer) => (e.data.layer ? (bodies.get(e.data.topic) ?? '').indexOf(`<Explainer id="${e.data.explainer}"`) : Infinity);
  return [...bySlug.values()].sort(
    (a, b) =>
      TOPIC_ORDER.indexOf(a.data.topic) - TOPIC_ORDER.indexOf(b.data.topic) ||
      (pos(a) === pos(b) ? a.data.title.localeCompare(b.data.title, lang) : pos(a) < pos(b) ? -1 : 1),
  );
}

/** Standalone page of an explainer. */
export const explainerHref = (lang: Lang, e: Explainer) => localizePath(lang, `/contents/${e.data.explainer}/`);

/** Anchor id of the explainer's place in the topic page (the layer itself when the block opens the layer). */
export const placeId = (e: Explainer) => (e.data.leading ? e.data.layer : e.data.explainer);

/** The explainer's exact place in its topic page; null for an index-only explainer. */
export const placeHref = (lang: Lang, e: Explainer) => (e.data.layer ? localizePath(lang, `/${e.data.topic}/#${placeId(e)}`) : null);

/** The block is a <Walkthrough> (its head carries the anchor and the link) rather than a bare <Scene>. */
export const isWalkthrough = (e: Explainer) => /^\s*<Walkthrough\b/.test(stripAnchors(e.body ?? ''));
/** MDX source without its memo anchors `{/* @m:… *\/}` (src/lib/remark-memo-anchors.mjs). */
export const stripAnchors = (body: string) => body.replace(/\{\/\*\s*@m:[a-z0-9]+\s*\*\/\}/g, '');

/** Where a component is rendered: a topic page (/topic/), an explainer page (/contents/slug/), or elsewhere. */
export function pageKind(url: URL): { kind: 'topic' | 'explainer' | 'other'; topic?: TopicId; slug?: string } {
  const parts = stripLang(url).split('/').filter(Boolean);
  if (parts[0] === 'contents' && parts.length === 2) return { kind: 'explainer', slug: parts[1] };
  const topic = (TOPIC_IDS as readonly string[]).includes(parts[0] ?? '') ? (parts[0] as TopicId) : undefined;
  if (!topic) return { kind: 'other' };
  if (parts.length === 1) return { kind: 'topic', topic };
  return { kind: 'other' };
}

/**
 * Anchor slug for an index entry that has no id in the HTML (Deeper boxes, widgets): the same function runs in the
 * browser (src/components/reading/PlaceAnchors.astro), on the rendered title / widget name.
 */
export function unitSlug(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
