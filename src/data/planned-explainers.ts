/**
 * Explainers announced in the index before they exist (PLAN §10 B21, docs/plan-index-only-experiments.md).
 * Listed at the end of /<lang>/contents/ under "Outside the topic pages", without a link and marked as in preparation.
 * An entry is hidden as soon as src/content/explainers/<slug>/ exists (same slug); delete it here when that explainer
 * lands. Summaries stay qualitative: no numbers until they are sourced.
 */
import type { Lang } from './topics';

export interface PlannedExplainer {
  /** Future src/content/explainers/<slug>/ folder. */
  slug: string;
  title: Record<Lang, string>;
  summary: Record<Lang, string>;
}

export const PLANNED_EXPLAINERS: PlannedExplainer[] = [
];
