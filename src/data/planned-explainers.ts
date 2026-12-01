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
  {
    slug: 'belle2',
    title: { ko: 'Belle II', en: 'Belle II', it: 'Belle II' },
    summary: {
      ko: '일본 KEK의 SuperKEKB 전자–양전자 충돌에서 B 중간자의 드문 붕괴를 찾는 실험',
      en: 'Electron–positron collisions at SuperKEKB (KEK, Japan), searching for rare decays of B mesons',
      it: 'Collisioni elettrone–positrone a SuperKEKB (KEK, Giappone), alla ricerca di decadimenti rari dei mesoni B',
    },
  },
  {
    slug: 'kobra',
    title: { ko: 'KoBRA', en: 'KoBRA', it: 'KoBRA' },
    summary: {
      ko: '기초과학연구원 중이온가속기연구소 라온(RAON)의 반동 분광기: 저에너지 빔 반응에서 생긴 희귀 동위원소를 골라내 연구',
      en: 'Recoil spectrometer at RAON, the heavy-ion accelerator of IBS in Korea: picks out rare isotopes made in low-energy beam reactions',
      it: "Spettrometro di rinculo a RAON, l'acceleratore di ioni pesanti dell'IBS in Corea: seleziona gli isotopi rari prodotti in reazioni a bassa energia",
    },
  },
  {
    slug: 'lamps',
    title: { ko: 'LAMPS', en: 'LAMPS', it: 'LAMPS' },
    summary: {
      ko: '라온(RAON)의 대수용각 다목적 분광기: 중이온 충돌로 고밀도 핵물질의 성질(대칭 에너지)을 연구',
      en: 'Large-acceptance multipurpose spectrometer at RAON: heavy-ion collisions to study dense nuclear matter (the symmetry energy)',
      it: "Spettrometro multiuso a grande accettanza a RAON: collisioni di ioni pesanti per studiare la materia nucleare densa (l'energia di simmetria)",
    },
  },
];
