# 단독 설명 페이지 구조 변경 + 색인 전용 실험(Belle II, KoBRA, LAMPS) — 계획

기록: 2026-12-01. PLAN §10.1 **B21**. 상태: **완료 2026-12-01** (A = I0, B = 웨이브 12, 검토 목록 `docs/review-wave12.md`).
결정 1 = 색인도 `/{lang}/contents/` 로, 결정 5 = 색인 1부 맨 끝의 별도 그룹 (둘 다 사용자, 2026-12-01). 결정 2–4 는 아직.

## 요청과 결정
- 외부 요청: Belle II, KoBRA, LAMPS 실험을 사이트에 넣어 달라. (KoBRA·LAMPS 는 한국 중이온가속기 RAON 의 실험)
- 사용자 결정(2026-12-01):
  1. 어디에 넣을지는 아직 모른다. **설명 색인과 단독 설명 페이지에만 넣고, 토픽 페이지(메인 시나리오)에는 넣지 않는다.**
  2. **단독 설명 페이지를 모두 `/{lang}/contents/{slug}/` 아래로 옮긴다.** 지금은 `/{lang}/{topic}/{slug}/` 라서 주소가
     토픽에 묶여 있다. 토픽 페이지에 없는 설명에도 토픽 경로가 붙는 것은 맞지 않다.

## 지금 구조
- 원본: `src/content/explainers/<slug>/<lang>.mdx` (33개, slug 는 이미 사이트 전체에서 하나뿐 → `contents/<slug>` 로 충돌 없음).
- 단독 페이지: `src/pages/[lang]/[topic]/[explainer].astro` → `/{lang}/{topic}/{slug}/`.
- 토픽 페이지: `<Explainer id>` 가 블록을 그 자리에 그리고, "따로 열기" 링크로 단독 페이지에 연결.
- 색인: `src/pages/[lang]/explanations/index.astro` (1부 = 단독 페이지 목록, 2부 = 토픽별 층 목록).
- 모든 설명은 frontmatter `layer` 가 필수 = 반드시 토픽 페이지 안에 자리가 있음.

## A. 구조 변경 (트랙 I0 — 실험 내용보다 먼저, 하나의 코드 트랙)

### A1. 경로 이동 `/{lang}/{topic}/{slug}/` → `/{lang}/contents/{slug}/`
| 곳 | 바꿀 것 |
|---|---|
| `src/pages/[lang]/[topic]/[explainer].astro` | `src/pages/[lang]/contents/[slug].astro` 로 옮김. `params` 에서 `topic` 제거 |
| `src/lib/explainers.ts` `explainerHref` | `/contents/${slug}/` |
| `src/lib/explainers.ts` `pageKind` | `/contents/<slug>` → `kind: 'explainer'` (토픽은 entry 에서 찾음). `/<topic>/` 은 그대로 `'topic'` |
| `src/components/scrolly/Walkthrough.astro` | `pageKind` 결과만 쓰므로 위 수정으로 동작. 확인만 |
| `src/components/reading/Explainer.astro` | `explainerHref` 만 씀 — 확인만 |
| `src/layouts/TopicLayout.astro`, `SiteHeader.astro` | 단독 페이지는 여전히 토픽 액센트 색·헤더의 토픽 표시를 씀 → `topic` 을 URL 이 아니라 prop 으로 받는지 확인 |
| `src/i18n/*/chrome.json` | 경로를 말하는 문장이 있으면 고침 (`chrome.index.ownIntro` 등) |
| `tests/smoke.spec.ts` | 단독 페이지 URL 을 새 경로로, 옛 경로 → 새 경로 이동 테스트 하나 |

### A2. 옛 주소 살리기
사이트는 이미 공개되어 있고 링크가 공유되었을 수 있다. 정적 사이트라 서버 리디렉트 대신
**옛 경로마다 작은 이동 페이지**를 만든다: `src/pages/[lang]/[topic]/[explainer].astro` 를 이동 전용으로 남겨
`<meta http-equiv="refresh">` + `<link rel="canonical">` + `noindex` + 새 주소 링크 한 줄.
- 사이트맵에서 옛 경로 제외 (`astro.config.mjs` sitemap `filter`).
- 오프라인 매니페스트: 이동 페이지 33×3개를 넣을지 뺄지 (빼면 오프라인에서 옛 링크가 안 열림. 넣는 쪽 권장, 크기는 작음).
- 기간: 계속 둔다 (지울 이유가 크기뿐이고 작다).

### A3. 메모 옮기기
메모는 페이지 경로(`location.pathname`, `src/lib/memo.ts:37`)를 키로 `localStorage` 에 저장된다. 경로가 바뀌면
단독 페이지에 쓴 메모가 안 보이게 된다.
- `src/lib/memo-store.ts` 에 한 번만 도는 이전 단계: 키가 `/{lang}/{topic}/{slug}` 이고 `slug` 가 설명이면
  `/{lang}/contents/{slug}` 로 옮김 (새 키에 이미 메모가 있으면 합치고 지우지 않음). 설명 slug 목록은 빌드 때 넣는다.
- 백업 파일 복원(`5cfa99a`) 때도 같은 변환을 거친다.

### A4. 색인 전용 설명 (토픽 페이지에 자리가 없는 설명)
| 곳 | 지금 | 바꿀 것 |
|---|---|---|
| `src/content.config.ts` `explainers` | `layer` 필수 | 선택. 없으면 색인 전용 |
| `scripts/check-content.mjs` (§ explainers) | 토픽에 그 층이 있는지 검사 | `layer` 없으면 통과. 대신 토픽 본문에서 `<Explainer id>` 로 쓰이면 오류 |
| `src/lib/explainers.ts` `explainersFor` | 영어 토픽 본문 속 위치로 정렬 (없으면 −1 → 맨 앞) | 색인 전용은 같은 토픽 그룹의 맨 뒤 |
| `src/lib/explainers.ts` `placeHref` / `placeId` | 항상 토픽 페이지 앵커 | 색인 전용이면 `null` |
| `contents/[slug].astro` | 경로 표시 `토픽 › 층`, "토픽 페이지 안에서 보기", `linksFrom(topic, layer)` | 경로 표시는 토픽만, 그 링크 숨김, 관련 항목은 `relatedTopics(topic)` 만, tier 기본 T2 |
| `explanations/index.astro` 1부 | 항목마다 "토픽 페이지 안에서" 링크 | 그 링크 대신 짧은 표시(`chrome.index.*` 새 키, ko/en/it) |

frontmatter `topic` 은 남긴다. 이제는 주소가 아니라 **색인에서의 묶음 + 액센트 색 + 관련 토픽**일 뿐이라 나중에 바꿔도 된다.
나중에 시나리오에 넣을 때는 `layer` 를 더하고 토픽 본문에 `<Explainer id>` 한 줄을 넣으면 끝이고, 주소는 그대로다.

### A5. 검사
`npm run check`, `npm run build`, `npm run check:dist` (참조 파일·중복 id·매니페스트 일치), e2e. 육안 검토 목록에
"단독 페이지 한두 개 열어 보기, 옛 주소로 들어가 보기"만.

### A 에서 실제로 한 것 (계획과 다른 점)
- 옛 주소 이동 페이지는 **layer 가 있는 설명만** 만든다 (색인 전용은 옛 주소가 존재한 적이 없음).
- 단독 페이지를 **모든 언어로** 만든다: 그 언어의 .mdx 가 없으면 영어 본문을 그 언어의 틀 안에 `lang="en"` 으로 넣는다.
  전에는 색인·토픽 페이지가 영어로 대체해 링크하는데 페이지는 없어서 링크가 깨질 수 있었다(번역 전 I1–I3 에서 바로 터짐).
- `Walkthrough.astro` 가 토픽 페이지에서 자기 설명을 찾을 때 `layer` 있는 것만 본다 (같은 장면을 쓰는 색인 전용 설명과 헷갈리지 않게).
- 색인 1부 맨 끝에 별도 그룹 "토픽 페이지 밖의 설명"(`chrome.index.outsideTitle`): 색인 전용 설명 + 아직 없는 예고 항목
  (`src/data/planned-explainers.ts`, 링크 없이 "준비 중"). Belle II · KoBRA · LAMPS 가 지금 여기 예고로 올라가 있다.
  설명 폴더(같은 slug)가 생기면 예고는 저절로 숨고 링크 항목이 된다 → 그때 예고 목록에서 지운다. 예고 요약에는 숫자를 넣지 않는다.
- 새 설명 MDX 는 `node scripts/memo-ids.mjs --write` 로 메모 표식을 넣어야 check-content 를 통과한다 (78cdc25). 표식 줄을 복사하지 말 것.
- I1 때 `chrome.index.ownIntro`(3개 언어)의 "주제 페이지와 같은 3D 그림" 문장을 색인 전용 항목도 맞게 고칠 것.

## B. 세 실험 (트랙 I1–I3, A 가 끝난 뒤 병렬)
모두 기존 설명과 같은 형식: `src/content/explainers/<slug>/{en,ko,it}.mdx` 의 `<Walkthrough>` + 3D 장면 하나,
`docs/plan-3d-experiments.md` "The standard" 를 따른다. 수치는 설계 보고서·리뷰에서 가져와 `src/data/<topic>.ts` 에
출처 주석과 함께 둔다. 기억에 의존한 값은 그림 모양에만 쓰고 본문에 찍지 않는다. `layer` 없음(색인 전용).

| slug (안) | 실험 | 묶음 토픽 (제안) | 그림 방향 (안) |
|---|---|---|---|
| `belle2` | Belle II (KEK, SuperKEKB 비대칭 e⁺e⁻ 충돌) | `detectors` (다른 후보: `semiconductor-detectors`) | 충돌점 → 픽셀(PXD, DEPFET)·스트립(SVD) 꼭짓점 검출 → 표류 챔버 궤적 → 입자 식별(TOP, ARICH) → CsI(Tl) 열량계 → K_L·뮤온 검출(KLM). 비대칭 빔이라 B 쌍이 앞으로 날아가 두 붕괴점이 벌어지는 것(시간 의존 CP 측정의 핵심)을 조작 가능하게 |
| `lamps` | LAMPS (RAON, 대수용각 다목적 분광기) | `heavy-ion` (CBM 옆) | 표적 → 솔레노이드 속 TPC 궤적 → 중성자 검출기 벽 → 중성자/양성자·π⁻/π⁺ 비. 목표는 고밀도 핵물질의 대칭 에너지. **가동 현황 확인 필수** — KNO 처럼 단계(건설·시운전·가동)를 제목·요약에 명시 |
| `kobra` | KoBRA (RAON, 반동 분광기) | `heavy-ion` | 저에너지 희귀동위원소 빔 → 표적 반응 → 자기·전기 광학으로 원하는 반동 핵만 골라 냄 → 초점면 검출(입자 식별). 주제가 QGP 가 아니라 핵구조·핵천체물리임을 요약 첫 줄에 |

소유 파일(트랙마다): 새 장면(`src/scenes/<topic>/<slug>.ts` + `_xx-*.ts`), 새 `src/i18n/en/scenes-<topic>-<n>.json`,
`src/data/<topic>.ts`(작은 Edit), `src/content/explainers/<slug>/`, `docs/plan-3d-experiments.md` 인벤토리 한 줄.
I2·I3 은 둘 다 `src/data/heavy-ion.ts` 를 건드리니 부분 스테이징으로 따로 커밋.
순서: 출처 정리 → 영어 MDX + 장면 → 검토 → ko/it 번역. 육안 검토 목록은 `docs/review-wave<N>.md`.

### 출처 (먼저 모을 것)
- Belle II: Technical Design Report (arXiv:1011.0352), *The Belle II Physics Book* (arXiv:1808.10567), 하위 검출기 논문.
- LAMPS, KoBRA: 설계 논문(NIM·EPJ·JKPS 등)과 IBS 희귀핵과학연구단(RAON) 공식 자료. 2026년 기준 가동 현황은 공식 자료로만.
- 한국어 용어는 KPS 용어집(`docs/` xlsx — 커밋 금지).

## 결정이 필요한 것
1. **색인 주소**: 색인을 지금처럼 `/{lang}/explanations/` 에 둘지, `/{lang}/contents/` 로 옮겨 `contents/{slug}` 와
   한 디렉터리로 맞출지. **권장: `/contents/` 로 옮기고** `/explanations/` 는 A2 와 같은 이동 페이지로.
   (헤더·푸터·허브의 링크 3곳: `SiteHeader.astro`, `SiteFooter.astro`, `[lang]/index.astro`)
2. **묶음 토픽**: Belle II → `detectors`, LAMPS·KoBRA → `heavy-ion` 으로 할지. 이제 주소와 무관해서 나중에 바꿔도 된다.
3. **한국어 이름 표기**: "한국 중이온가속기 라온(RAON)", 운영 기관 이름(IBS 희귀핵과학연구단 등) — 요청한 쪽이 원하는 표기.
4. **깊이**: 다른 설명처럼 6단계 안팎 Walkthrough 로 충분한지, Belle II 는 하위 검출기가 많아 더 길어도 되는지.
5. 색인 1부에서 색인 전용 항목을 토픽 그룹 안 맨 뒤에 둘지, 별도 소제목("토픽 페이지 밖의 설명")으로 묶을지.
