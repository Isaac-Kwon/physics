# Parallel build — contracts & ownership (wave 1)

Read this together with [PLAN.md](PLAN.md) and the storyboards in [storyboards/](storyboards/).
Decisions taken for PLAN §8 (recommended defaults): **D1 en fallback · D2 en master · D3 Svelte islands · D4 Heavy-Ion first · D5 no zoom intro**.

## Stack as installed (do not add or upgrade packages — ask the lead instead)
Astro **7** (static, `base: '/physics'`, `trailingSlash: 'always'`) · MDX · Svelte 5 · TypeScript strict · GSAP 3.15 (ScrollTrigger is in `gsap/ScrollTrigger`) ·
Lenis · Three r187 · D3 7 · KaTeX via remark-math/rehype-katex (`@astrojs/markdown-remark` processor) · yaml · Playwright · Prettier · ESLint 10 flat config.
Fonts are npm packages already imported in `BaseLayout.astro` (Pretendard dynamic subset, Inter Variable, JetBrains Mono Variable).

Commands: `npm run build` (content check + Windows-safe build wrapper `scripts/build.mjs`; `node scripts/build.mjs .build-x` for a private outDir) · `npx astro build` (must pass before you report done) · `npx astro check` · `npx astro dev`.
Windows: freshly written files get briefly locked (antivirus); plain `astro build` can fail with EBUSY — use `scripts/build.mjs`, which retries.

## Foundation (lead-owned — read, don't edit; ask if a change is needed)
| File | What |
|---|---|
| `astro.config.mjs`, `tsconfig.json`, `package.json`, `svelte.config.js` | config |
| `src/data/topics.ts` | topic registry: ids, accents, scale, layers (id + tier), `released`, primer ids |
| `src/content.config.ts` | collections `topics`, `primers`, `glossary` + frontmatter schemas |
| `src/content/connections.yaml` + `src/lib/connections.ts` | connection map, typed helpers (`getLink`, `linksFrom`, `topicEdges`, `relatedTopics`, `primerUsage`) |
| `src/i18n/index.ts` | `useT(lang)`, `localizePath`, `withBase`, `getLangFromUrl`, `stripLang`, `LANG_LABEL` … |
| `src/i18n/en/core.json` | site-wide strings |
| `src/lib/format.ts` | `formatNumber`, `formatSci`, `superscript` |
| `src/styles/tokens.css`, `global.css` | design tokens. `--accent` / `--accent-2` are set per page on `<html>` |
| `src/layouts/BaseLayout.astro` | `<head>`, hreflang, fonts, header/footer |
| `src/scenes/shared/types.ts` | **scene contract** (`SceneModule`, `SceneInstance`, `SceneContext`) |

**Links**: always build internal URLs with `localizePath(lang, '/heavy-ion/#collision')` or `withBase()` — never hard-code `/physics`.

**UI strings**: each track owns its own file `src/i18n/en/<area>.json` (English). Add keys there freely; `useT` merges all files.
Do not create ko/it string files — translations are a separate track. Key prefix = area (e.g. `chrome.*`, `scrolly.*`).

## Ownership (wave 1)
Write only inside your track's paths. Need something from another track? Code against the contract below and leave a `// TODO(track-X)` note.

| Track | Owner | Paths |
|---|---|---|
| **A — Scroll engine** | Sonnet | `src/components/scrolly/**`, `src/components/ui/DepthGauge.*`, `src/components/ui/Deeper.astro`, `src/scenes/shared/**` (except `types.ts`), `src/scenes/registry.ts`, `src/scenes/demo/**`, `src/lib/scroll.ts`, `src/lib/device.ts`, `src/layouts/TopicLayout.astro`, `src/pages/[lang]/[topic]/**`, `src/pages/[lang]/lab/**`, `src/i18n/en/scrolly.json` |
| **B — Site chrome + hub** | Sonnet | `src/components/ui/**` (except A's and C's files), `src/components/hub/**`, `src/scenes/hub/**`, `src/pages/index.astro`, `src/pages/[lang]/index.astro`, `src/pages/[lang]/glossary/**`, `src/pages/[lang]/about/**`, `src/pages/404.astro`, `src/i18n/en/chrome.json` |
| **C — Connections + validation** | Sonnet | `src/components/connections/**`, `src/components/ui/Term.astro`, `scripts/check-content.mjs`, `scripts/lib/**`, `src/i18n/en/connections.json` |
| **D — Glossary + translations** | Haiku | `src/content/glossary/*.yaml`, `src/i18n/ko/core.json`, `src/i18n/it/core.json` |
| **E — Tooling + CI** | Haiku | `.github/workflows/**`, `.prettierrc*`, `.prettierignore`, `eslint.config.js`, `playwright.config.ts`, `tests/**`, `.editorconfig` |
| **F — Heavy-Ion content (en)** | Sonnet | `src/content/topics/heavy-ion/en.mdx`, `src/content/primers/*/en.mdx`, `src/data/heavy-ion.ts`, `docs/scenes/heavy-ion.md` |

## MDX component API (contract between A, C and F)
Topic and primer MDX files **do not import components** — the topic route passes them via `components={…}`
(`src/components/scrolly/mdx-components.ts`, owned by A, which imports C's components from the fixed paths below).
Text inside components is normal Markdown; `$…$` / `$$…$$` is KaTeX.

| Component | Owner / file | Props | Pattern |
|---|---|---|---|
| `<Layer id>` | A `scrolly/Layer.astro` | `id` must exist in `TOPICS[topic].layers`; title from frontmatter, tier from registry. Renders `<section id={id}>` | — |
| `<BigNumber value unit approx caption>` | A `scrolly/BigNumber.astro` | `value: number` (e.g. `{1e12}`), `unit?: string`, `approx?: boolean` (prefix "~"), `caption?: string`; counts up on enter | P4 |
| `<Scene id mode>` … `<Step state>` … | A `scrolly/Scene.astro`, `scrolly/Step.astro` | `id` = registered scene id; `mode="steps"` (default, P2 sticky graphic + text steps) or `"scrub"` (P1 pinned; scroll drives `setProgress` within each step). `<Step state>` = one state name from the scene's `states`. Unregistered scene → labelled placeholder box (never a build error) | P1, P2 |
| `<Walkthrough scene experiment also>` + `<Step state kind>` | A `scrolly/Walkthrough.astro` | Detection Walkthrough (PLAN §3.5). `experiment` = the one representative experiment, `also` = "same principle: …" one-liner. `kind` ∈ `goal · signal · readout · trick` | P9 |
| `<Portal scene to>` | A `scrolly/Portal.astro` | zoom-into-a-point transition between layers; `to` = next layer id | P3 |
| `<Gallery>` + `<GalleryItem title>` | A `scrolly/Gallery.astro` | horizontal gallery | P6 |
| `<Figure kind caption>` | A `scrolly/Figure.astro` | `kind="schematic"` → "Schematic — not real data" badge; `"simulated"` → "Simulated example". Wraps a scene or image | P8 |
| `<Widget name …props>` | A `scrolly/Widget.astro` | P5 explorable. Mounts `src/components/widgets/<name>.svelte` lazily on the client (Svelte `mount()` via `import.meta.glob`), passing `lang` + props. Missing widget → placeholder box | P5 |
| `<Deeper title>` | A `ui/Deeper.astro` | collapsible undergraduate box, closed by default (`<details>`) | — |
| `<Primer id open>` | C `connections/Primer.astro` | embeds `src/content/primers/<id>/<lang>.mdx` (falls back to en, marks `lang`); "From <origin topic>" link from connections.yaml; collapsed unless `open` | — |
| `<Bridge id>` | C `connections/Bridge.astro` | `id` from `connections.yaml` links; margin card on desktop, inline card on mobile; "coming soon" if destination unreleased | — |
| `<Term id>text</Term>` | C `ui/Term.astro` | glossary tooltip from `src/content/glossary/<id>.yaml` | — |

Rendered automatically by `TopicLayout` (not written in MDX): hero/title, Depth Gauge, `<RelatedTopics topic>` (C, `connections/RelatedTopics.astro`), `<References>` from frontmatter `references` (C, `connections/References.astro`).

### Topic MDX skeleton
```mdx
---
topic: heavy-ion
lang: en
title: Heavy-Ion Physics
subtitle: Recreating the first microsecond of the universe
description: …
tagline: …
layers:
  - { id: hook, title: The hottest matter ever made }
  - { id: why, title: Why smash nuclei? }
references:
  - { title: "…", author: "…", url: "…" }
draft: true
---

<Layer id="hook">
  <BigNumber value={1e12} unit="K" approx caption="Hotter than anything else humans have made." />
</Layer>

<Layer id="why">
  <Scene id="hi.confinement">
    <Step state="string">Quarks can never be pulled out alone…</Step>
    <Step state="pair">…</Step>
  </Scene>
  <Deeper title="The QCD potential">$$V(r) \approx -\frac{4}{3}\frac{\alpha_s \hbar c}{r} + \kappa r$$</Deeper>
  <Primer id="quarks-gluons" />
  <Bridge id="hi-universe-to-dm-evidence" />
</Layer>
```

## Scene contract summary (`src/scenes/shared/types.ts`)
Scene module = `export default { states: [...], mount(ctx) → { setState, setProgress?, resize, setActive, dispose } }`,
registered in `src/scenes/registry.ts` as `'hi.collision': () => import('./heavy-ion/collision')`.
One shared WebGL renderer per page via `ctx.getRenderer()`; 2D scenes use Canvas2D/SVG in `ctx.container`.
Reduced motion → `setState(…, { immediate: true })` and no continuous loops.

---

# Wave 2 — Heavy-Ion scenes, widgets, translations

Read first: [design/DIRECTION.md](design/DIRECTION.md) (especially **Figures**), [scenes/heavy-ion.md](scenes/heavy-ion.md) (scene/widget spec),
`src/content/topics/heavy-ion/en.mdx` (how each scene is used — the `<Step state>` names there are the contract).

## Scene authoring
- One file per scene: `src/scenes/heavy-ion/<name>.ts` → id `hi.<name>` (auto-registered; `_*.ts` = private helper, not registered).
  Cross-topic scenes go in `src/scenes/common/<name>.ts` → id `shared.<name>`.
- `export default { states: [...], mount(ctx) {...} } satisfies SceneModule`. `states` must contain **every** state used by any
  `<Step state>` / `state=` for that scene in the MDX (check with grep). Don't touch window/document at module top level
  (the gallery page imports scene modules at build time to read `states`).
- 2D: `createCanvas2D` + `approach`/`mulberry32`/`smooth` from `src/scenes/shared/canvas2d.ts`; plots: `plot()` from
  `src/scenes/shared/plot.ts`. 3D: `createThreeView` from `src/scenes/shared/three-view.ts` (shared renderer). Prefer 2D unless
  depth is the point.
- Labels: `ctx.label('key')` → `scene.<id>.<key>` in your own strings file `src/i18n/en/scenes-<bundle>.json` (English only).
- `setProgress(p)` (scrub scenes) maps p∈[0,1] to physical time within the current state. `setState(s, {immediate})`.
- Reduced motion (`ctx.reducedMotion`): no loops, draw the end frame of each state.
- Performance: ≤ 1 rAF loop per scene, paused by `setActive(false)`; particle counts × `ctx.quality`.

## Check your work (required)
1. `node scripts/build.mjs .build-<you>` (must pass; rerun on a transient EBUSY).
2. `node scripts/serve-static.mjs .build-<you> <your-port> &` — never `astro preview --force`, never port 4321.
3. Every scene: `node scripts/dev/shoot.mjs http://localhost:<port>/physics <outDir> en/lab/scenes/<id>/ --full`
   (gallery of all states; exits 1 on console errors). Also check it in context: `en/heavy-ion/` with `--scroll=0.x`.
   Read the PNGs and iterate. Check `--dark` and `--mobile` once.
4. `node scripts/check-content.mjs` must report 0 errors.
5. Kill your server (only the node process whose command line has your port). Delete `.build-<you>`. Don't git commit.

---

# Wave 3 — reader feedback of 2026-11-27 (`docs/FEEDBACK.md`)

Feedback ids used in briefs: **O1–O13** = "Overall" bullets in order, **D1–D6** = 검출기, **N1–N4** = 중성미자, **DM1** = 암흑물질.
Lead-made contract changes (already in the tree): `SceneTheme.mode` and `SceneModule.lightReady` in `src/scenes/shared/types.ts`.

## Light/dark figures (O12) — contract for every scene author
- Figure panels follow the page theme. A scene that exports `lightReady: true` gets a light panel on the light page and
  `ctx.theme.mode === 'light'`; scenes without it keep the old always-dark panel (so nothing breaks while we convert).
- In a `lightReady` scene: every colour comes from `ctx.theme` (or is derived from it, e.g. `d3.color(theme.fg).copy({opacity})`);
  additive light ('lighter' / `THREE.AdditiveBlending`) only when `mode === 'dark'`, otherwise 'source-over' with the same hue
  and stronger alpha; continuous maps (inferno/viridis) must avoid the near-white end on light ground and near-black end on dark;
  WebGL clear colour = `theme.bg`. The runtime remounts the scene in its current state when the reader toggles the theme.
- Check both: `shoot.mjs … --full` (light) and `--dark`.

## Wave 3 ownership (parallel; write ONLY inside your paths)
| Track | Model | Paths |
|---|---|---|
| **W3-engine** | Opus | `src/components/scrolly/**`, `src/components/ui/**`, `src/lib/**`, `src/layouts/**`, `src/styles/**`, `src/scenes/shared/**` (except `types.ts`, `orbit.ts`), `src/pages/[lang]/[topic]/**`, `src/i18n/en/{scrolly,chrome}.json` |
| **W3-det-text** | Opus | `src/content/topics/detectors/en.mdx`, `docs/scenes/detectors.md`, `docs/storyboards/detectors.md`, `TOPICS.detectors` entry in `src/data/topics.ts` |
| **W3-observe** | Opus | new topic `observation`: `src/content/topics/observation/**`, `docs/scenes/observation.md`, `docs/storyboards/observation.md`, `src/scenes/observation/**`, `src/i18n/en/scenes-obs.json`, its entry in `topics.ts` |
| **W3-signal** | Opus | new topic `signal-to-data`: `src/content/topics/signal-to-data/**`, `docs/scenes/signal-to-data.md`, `docs/storyboards/signal-to-data.md`, `src/scenes/signal-to-data/**`, `src/i18n/en/scenes-sig.json`, its entry in `topics.ts` |
| **W3-nu-text** | Opus | `src/content/topics/neutrinos/en.mdx`, `docs/scenes/neutrinos.md`, `docs/storyboards/neutrinos.md` |
| **W3-det-fix** | Sonnet | `src/scenes/detectors/{signatures,simulation,_d2-common,_d2-onion}.ts` + `src/i18n/en/scenes-det-2.json` |
| **W3-nu-3d** | Sonnet | `src/scenes/neutrinos/{neutrino-telescope,water-cherenkov,ibd,_n2-common}.ts`, `src/scenes/shared/orbit.ts` (new), `src/i18n/en/scenes-nu-2.json` |
| **W3-audit** | Haiku | read-only; writes only its report |

Shared files: `src/data/topics.ts` is edited by three tracks — make small targeted Edits to your own entry only and re-read on a
"file modified" error. `connections.yaml`, hub, glossary, ko/it files: not in this wave (wave 4 = scene implementation from the new
specs, light/mobile conversion per topic, ko/it translation).

New or reworked figures in the text tracks get **new scene ids** (old modules stay valid until removed from the MDX). An
unregistered id renders a labelled placeholder, which is fine until wave 4. Spec each new scene in `docs/scenes/<topic>.md`:
id, states (exactly the `<Step state>` names), what every mark encodes, motion, what changes between states.

Check your work: `node scripts/build.mjs .build-<track>`, `node scripts/check-content.mjs` (0 errors), serve with
`node scripts/serve-static.mjs .build-<track> <port>` and look with `scripts/dev/shoot.mjs` (desktop, `--dark`, `--mobile`).
Ports: engine 4401 · det-text 4402 · observe 4403 · signal 4404 · nu-text 4405 · det-fix 4406 · nu-3d 4407.
Never `astro preview --force`, never port 4321, never git commit/stash/checkout. Kill only your own server; delete your build dir.
Other tracks edit the tree at the same time: a build failure in a file you don't own is not yours to fix — report it.

## Korean terminology (all ko text: MDX, scene/widget strings, glossary, primers)
- Reference: Korean Physical Society glossary, `docs/i18n/kps-physics-terms-en-ko.tsv` (English⇥Korean, 12.8k rows, converted
  from the xlsx files in `docs/`). Look up ambiguous terms: `grep -i "^kaon	" docs/i18n/kps-physics-terms-en-ko.tsv`.
  When it lists several Korean forms, pick the one physicists actually say (often the second, Sino-Korean form).
- Fixed by the reader: 카온→**케이온**, 가미오칸데→**카미오칸데**, 플라스마→**플라즈마**, 데바이→**디바이**.
- If a Korean term is your own rendering (not in the glossary, or not established usage), add the English at first use
  on the page: "비활성 중성미자(sterile neutrino)".
- Math in figures (√s_NN, E_T, p_T, χ², ¹⁰⁰Mo …): never as plain ASCII like "sqrt(s_NN)". Use `drawMath(g, tex, x, y, opts)` from
  `src/scenes/shared/math-label.ts` (Canvas2D TeX subset in KaTeX fonts, being added in wave 3).

## Feedback added later (2026-11-29 re-read) — ids
O14 terms above · O15 English for coined terms · O16 math labels · O17 arrow-key scroll slower than wheel · O18 previous
animation ghosting into the next · O19 big things over-simplified · N5 sterile neutrinos · DM2 Feynman-diagram time axis ·
DM3 "detect with a thermometer" not obvious · SC1 sensor-making step text ≠ figure (check everywhere) · SC2 (bias/depletion,
comment unfinished) · HI1 transparency/stopping should start from the collision · HI2 LHC in TeV · HI3 BES ranges per
experiment indistinguishable.

---

# Wave 4 — per-topic figure work (after wave 3 landed, 2026-11-29)

## Engine facts you need (wave 3, `a895506`)
- Slide model (`src/lib/checkpoints.ts`): one ▼ / ArrowDown = one slide. A step card is one slide; a figure + caption is one
  slide; prose is grouped per heading while it fits. Review scripts can read `window.__slides` / `window.__slide`, press
  ArrowDown to walk the page, and `?slides=1` shows slide numbers (`3.4` = layer 3, slide 4) — quote them in reports.
- Scrub scenes no longer follow the scroll position: each state plays as a timed build (default 1.8 s, `<Scene build={s}>`)
  when its card becomes current, i.e. `setProgress` is driven 0→1 by time.
- Stages: `.scene__pin` wrapper; stage follows the page theme only for `lightReady` modules.
- Text in figures: `fillTextMath` / `drawRichLabel` from `src/scenes/shared/math-label.ts` for anything with `$…$`.
- Audit of too-fast animations and light-readiness: `docs/audit-wave3.md` (line numbers are estimates — verify).

## Wave 4 ownership (Sonnet tracks, parallel)
| Track | Paths |
|---|---|
| **W4-det** | `src/scenes/detectors/**`, `src/i18n/en/scenes-det-*.json`, widgets `ParticleSignatures`, `TrackCurvature`, `BetheBloch`, `src/content/topics/detectors/en.mdx`, `docs/scenes/detectors.md` |
| **W4-nu-new** | new `src/scenes/neutrinos/{setups,bolometer-3d}.ts` (+ private `_n3-*.ts`), `src/i18n/en/scenes-nu-3.json`, `src/scenes/shared/orbit.ts` |
| **W4-nu** | all other `src/scenes/neutrinos/**`, `src/i18n/en/scenes-nu-{1,2}.json`, widgets `DbdSpectrum`, `IbdCoincidence`, `Oscillation`, `RingClassifier`, `src/content/topics/neutrinos/en.mdx`, `docs/scenes/neutrinos.md` |
| **W4-hi** | `src/scenes/heavy-ion/**`, `src/i18n/en/scenes-hi-*.json`, widgets `CollisionEnergy`, `EnergyScan`, `FlowDemo`, `ImpactParameter`, `src/content/topics/heavy-ion/en.mdx`, `docs/scenes/heavy-ion.md` |
| **W4-dm** | `src/scenes/dark-matter/**`, `src/i18n/en/scenes-dm-*.json`, widgets `ErNrClassifier`, `RotationCurve`, `src/content/topics/dark-matter/en.mdx`, `docs/scenes/dark-matter.md` |
| **W4-sc** | `src/scenes/semiconductor-detectors/**`, `src/i18n/en/scenes-sc-*.json`, widgets `BiasDepletion`, `ChargeSharing`, `MipCharge`, `TestbeamResiduals`, `src/content/topics/semiconductor-detectors/en.mdx`, `docs/scenes/semiconductor-detectors.md` |
| **W4-hub** | `src/components/hub/**`, `src/components/connections/**`, `src/content/connections.yaml`, `src/lib/connections.ts`, `src/i18n/en/{connections,chrome}.json` |
Widget strings live in shared `src/i18n/en/widgets*.json`: edit only your widgets' keys with small Edits; re-read on "file modified".
Nobody edits ko/it files in wave 4 (translation is wave 5, after en settles — new en keys fall back to English meanwhile),
`src/scenes/shared/**` (except orbit.ts by W4-nu-new), `src/scenes/common/**`, engine components, `topics.ts` (ask the lead).

## Checklist for every topic track
1. **Light (O12)**: make every scene of your topic `lightReady` — shared `_*.ts` helpers first. Verify each scene on light and `--dark`.
2. **Timing (N2, "other pages too")**: fix your topic's rows in `docs/audit-wave3.md`; check your helpers for the `ts = 1e3` /
   dt=0 jump bug fixed in `neutrinos/_n2-common.ts` (`7bc7703`). A timed sequence starts only when its state is entered *and*
   the scene is active, each phase ≥ ~1 s, final frame held.
3. **Ghosting (O18)**: entering a state never leaves marks of the previous state on top — cross-fade (see `xfade` in
   `src/scenes/observation/_obs-common.ts`) or clear.
4. **Text ↔ figure (SC1, "check everywhere")**: walk your page in context with ArrowDown (`?slides=1`) on desktop and Pixel 7;
   for every step the figure must show what the text says at that moment. Fix the scene or the step text.
5. **Mobile (O11)**: no label overlaps inside figures at Pixel 7 size.
6. **Math (O16)**: no plain-text formulas left in your scenes, strings or widgets (widgets are HTML/SVG — use KaTeX
   `katex.renderToString` there, it is installed).
7. **Walkthrough prefixes**: remove the leading "Goal:", "Signal:", "Readout:", "Trick:" from walkthrough step text in your
   en.mdx — the step already shows its kind label.
8. **O19 ("big things over-simplified")**: pick the one or two figures of your topic where a big experiment/detector is a bare
   box and give it its real structure and scale. Say which in your report.
Verify with `node scripts/build.mjs .build-<track>`, `node scripts/check-content.mjs` (ko/it lag errors are expected),
serve on your port (det 4501 · nu-new 4502 · nu 4503 · hi 4504 · dm 4505 · sc 4506 · hub 4507), `scripts/dev/shoot.mjs`.
No git commits — the lead commits each track after review.

---

# Wave 8 — backlog fixes and the remaining wave 7 figures (2026-11-30)

Source of each item: `docs/PLAN.md` §10 (B-ids), `docs/plan-3d-experiments.md` (Status table, "Inventory", "The standard"),
`docs/FEEDBACK.md` 「해결되지 않음 › 모바일 대응」 (the listed overlaps). Review-only items (unreviewed wave 7 tracks,
`docs/review-d7c-calorimeters.md`) are **not** in this wave.

| Track | Model | Items | Paths (write ONLY here) | Port |
|---|---|---|---|---|
| W8-hi | Opus | B4, B5, B6, B7, B8 + heavy-ion phone overlaps | `src/scenes/heavy-ion/**`, `src/i18n/en/scenes-hi-*.json`, heavy-ion widgets, `src/content/topics/heavy-ion/en.mdx`, `src/data/heavy-ion.ts`, `docs/scenes/heavy-ion.md` | 4611 |
| W8-sc | Opus | B17 (ALICE 3 opening) + testbeam step-2 sentence + semiconductor phone overlaps | `src/scenes/semiconductor-detectors/**` except `walkthrough-lgad.ts`/`_sc8l-*`, `src/i18n/en/scenes-sc-*.json` (own keys), `src/content/topics/semiconductor-detectors/en.mdx`, `src/data/semiconductor.ts`, `docs/scenes/semiconductor-detectors.md` | 4612 |
| W8-lgad | Sonnet | `sc.walkthrough-lgad` (ATLAS HGTD) → 3D (wave 7 standard) | `src/scenes/semiconductor-detectors/walkthrough-lgad.ts` (+ new `_sc8l-*.ts`), `scenes-sc-*.json` (own keys), `src/data/semiconductor.ts` (small Edits) | 4613 |
| W8-dune | Opus | B10 = `nu.lartpc` (DUNE far detector) → 3D, and B13 (slide 4.34) | `src/scenes/neutrinos/lartpc.ts` (+ new `_n8d-*.ts`), whatever scene B13 turns out to be, `scenes-nu-*.json` (own keys), `src/data/neutrinos.ts` (small Edits), neutrinos `en.mdx` (only the steps of your scenes) | 4614 |
| W8-juno | Sonnet | `nu.ibd` (JUNO) → 3D + neutrino phone overlaps (setups, interactions, water-cherenkov) | `src/scenes/neutrinos/{ibd,setups,interactions,water-cherenkov}.ts` (+ new `_n8j-*.ts`), `scenes-nu-*.json` (own keys), `src/data/neutrinos.ts` (small Edits), neutrinos `en.mdx` (only the steps of your scenes) | 4615 |
| W8-dmdet | Sonnet | dark-matter + detectors phone overlaps, incl. the figures listed as not yet checked on phones | `src/scenes/dark-matter/**`, `src/scenes/detectors/**` except `walkthrough-{dual-readout,bic}.ts` and `_d7c-*`, their `scenes-dm-*`/`scenes-det-*` en keys | 4616 |
| W8-pwa | Sonnet | B3 (update notice late, check interval invisible) | `src/lib/offline.ts`, `src/components/ui/{SiteHeader,OfflinePanel}.astro`, `src/pages/[lang]/app/**`, `scripts/offline-manifest.mjs`, `public/sw*.js` if any, `src/i18n/en/{offline,chrome}.json` (own keys) | 4617 |

Rules (all tracks):
- Shared json/data/MDX files: small targeted Edits only; on "file modified", re-read and retry. Never rewrite a whole shared file.
- en only. Nobody edits ko/it (the lead runs a Haiku translation pass after the tracks, KPS glossary rules above).
- Nobody edits `src/scenes/shared/**` (orbit.ts, figure-controls.ts, canvas2d.ts …) — ask the lead.
- Numbers, dates and design facts: check against a primary source (TDR, collaboration paper, official page) and put the value
  with its source in `src/data/<topic>.ts`. If a source can't be reached, say so in the report instead of guessing.
- Check your work as in "Check your work (required)" above, with `.build-<track>` and your port, **but do not open or read
  screenshots** (user rule 2026-11-30, token budget: a human reviews the figures last). Verify by build passing, shoot.mjs
  exiting 0 (no console errors) and `node scripts/check-content.mjs` reporting 0 errors; list what needs a human look. Never `astro preview --force`, never port 4321.
- No git commits. Report: files changed, what you verified (with screenshot paths), what you could not verify, and any
  step text in the MDX that no longer matches a figure.

---

# Wave 9 — standalone reading, two neutrino 3D explainers, accessibility (2026-11-30)

Starts after the wave 8 ko/it pass is committed. Same rules as wave 8 (en only, no screenshot reading, small Edits to
shared files, no commits, build + check-content 0 errors + shoot.mjs exit 0, own build dir and port).

| Track | Model | Items | Paths (write ONLY here) | Port |
|---|---|---|---|---|
| W9-read | Opus | **B1** standalone page per 3D experiment/detector explanation + **B2** index of what the site explains (PLAN §1.1 "two reading modes", §10 B1/B2) | new page routes under `src/pages/[lang]/`, new components, `src/content.config.ts`, a new content folder if needed, topic MDX in **en/ko/it** only to move or wrap existing walkthrough blocks (no prose changes), `src/components/scrolly/Walkthrough.astro` (+ others only if unavoidable — say which), hub/footer links, `scripts/offline-manifest.mjs`, sitemap config, `src/i18n/*/chrome.json` (own keys, all 3 languages for page chrome) | 4621 |
| W9-lbl | Opus | **B11** long-baseline oscillation 3D (Fermilab beamline → 1,300 km chord → DUNE) | new `src/scenes/neutrinos/long-baseline.ts` (+ `_n9l-*.ts`), new `src/i18n/en/scenes-nu-9l.json`, `src/data/neutrinos.ts` (small Edits), neutrinos `en.mdx` (only your new steps) | 4622 |
| W9-katrin | Opus | **B14** KATRIN 3D + integral spectrum + what it tells (sterile ν eV/keV, TRISTAN, CνB) | new `src/scenes/neutrinos/katrin.ts` (+ `_n9k-*.ts`), new `src/i18n/en/scenes-nu-9k.json`, `src/data/neutrinos.ts` (small Edits), neutrinos `en.mdx` (only your new steps / the existing KATRIN paragraph and sterile Deeper), `docs/plan-3d-experiments.md` (add KATRIN row) | 4623 |
| W9-a11y | Sonnet | **B16** accessibility audit and fixes (WCAG 2.2 AA) | `src/components/ui/**`, `src/components/scrolly/**` except `Walkthrough.astro`, `src/layouts/**`, `src/styles/**`, `src/scenes/shared/runtime.ts` / `figure-controls.ts` (a11y attributes only), `src/i18n/*/{core,scrolly}.json` (own keys, all 3 languages); writes the audit to `docs/audit-a11y.md` | 4624 |

W9-read and W9-a11y both touch `src/components/scrolly/`: W9-read owns `Walkthrough.astro`, W9-a11y the rest; if W9-read
needs a change elsewhere in scrolly, it asks the lead. W9-lbl and W9-katrin both add steps to neutrinos `en.mdx`:
small Edits, re-read on "file modified". The new 3D scenes follow docs/plan-3d-experiments.md "The standard".

---

# Wave 10 — two new pages: building a detector (B12), frontier science → engineering (B15) (2026-11-30)

Same rules as waves 8–9 (en only, no screenshot reading, small Edits to shared files, no commits, build + check-content
0 errors except the expected ko/it lag of your new page + shoot.mjs exit 0, own build dir and port). Pages are topic-like
like `signal-to-data`: `src/data/topics.ts` entry (kind 'tool', released: true), `src/content/topics/<id>/en.mdx`,
scenes in `src/scenes/<id>/` (ids `<prefix>.<name>`), strings in new `src/i18n/en/scenes-<prefix>.json`, connections in
`src/content/connections.yaml` (with en reasons). The two pages are a pair (physics ⇄ engineering): link them both ways.

| Track | Model | Page id (prefix) | Paths (write ONLY here) | Port |
|---|---|---|---|---|
| W10-build | Opus | `building-a-detector` (`bld`) — PLAN §10 **B12** | its topics.ts entry, its content folder, `src/scenes/building-a-detector/**`, `scenes-bld.json`, `src/data/building.ts` (new; may import `src/data/semiconductor.ts` read-only), its connections.yaml entries, Bridge stubs in other topics' en.mdx only where PLAN B12 says (small Edits) | 4631 |
| W10-impact | Opus | `science-to-technology` (`imp`) — PLAN §10 **B15** incl. the user's purpose note (첨단과학 as the goal that pulls engineering past optimisation; discovery-first cases like PET; no overclaiming) | its topics.ts entry, its content folder, `src/scenes/science-to-technology/**`, `scenes-imp.json`, `src/data/impact.ts` (new), its connections.yaml entries, Bridge stubs in other topics' en.mdx where PLAN B15 says (small Edits) | 4632 |

---

# Wave 11 — KNO, DarkSide, dual-readout fibre layout (2026-11-30, user request)

User request: add **KNO** (Korea Neutrino Observatory — proposed, *not built*), add **DarkSide-20k** (DarkSide-50 too if
useful), and fix the dual-readout calorimeter: **one fibre per hole, the two fibre kinds alternate from hole to hole** (not
several fibres in one hole). Same rules as waves 8–10 (en only, no screenshot reading, small Edits to shared files, no
commits, build + check-content 0 errors except the expected ko/it lag of new explainers + shoot.mjs exit 0, own build dir
and port). New 3D figures follow docs/plan-3d-experiments.md "The standard"; new explainers follow the existing ones
(`src/content/explainers/<id>/en.mdx` + `<Explainer id>` in the topic page).

| Track | Model | Items | Paths (write ONLY here) | Port |
|---|---|---|---|---|
| W11-dr | Sonnet | dual-readout: one fibre per hole, S and C alternating (RD52 / IDEA capillary style) in the 3D close-up, the model's fibre lattice, the HUD strings and the step text | `src/scenes/detectors/walkthrough-dual-readout.ts`, `src/scenes/detectors/_d7c-dr-*.ts`, `src/data/detectors-calo.ts` (dual-readout constants only), `src/i18n/en/scenes-det-5.json` (dual-readout keys), `src/content/explainers/dual-readout/en.mdx`, dual-readout lines in `docs/review-d7c-calorimeters.md` | 4641 |
| W11-kno | Opus | new explainer `kno` + operable 3D figure `nu.kno` (proposal: site, detector concept, J-PARC beam at the second oscillation maximum, physics reach), mention in neutrinos page table/setups | new `src/scenes/neutrinos/kno.ts` (+ `_n11k-*.ts`), new `src/i18n/en/scenes-nu-11k.json`, new `src/content/explainers/kno/en.mdx`, `src/data/neutrinos.ts` (small Edits), neutrinos `en.mdx` (one `<Explainer>` line + KNO in table/setups text), `src/content/connections.yaml` (own entries), `docs/plan-3d-experiments.md` (one row) | 4642 |
| W11-ds | Opus | new explainer `darkside` + operable 3D figure `dm.darkside` (DS-20k under construction at LNGS: argon TPC, SiPM planes, underground argon, pulse-shape discrimination, neutron veto; DarkSide-50 results), the `argon-psd` step updated | new `src/scenes/dark-matter/darkside.ts` (+ `_dm11-*.ts`), new `src/i18n/en/scenes-dm-11.json`, new `src/content/explainers/darkside/en.mdx`, `src/data/dark-matter.ts` (small Edits; create if missing), dark-matter `en.mdx` (one `<Explainer>` line + the argon-psd step), `src/content/connections.yaml` (own entries), `docs/plan-3d-experiments.md` (one row) | 4643 |

W11-kno and W11-ds both may add to `connections.yaml` and `docs/plan-3d-experiments.md`: small Edits, re-read on "file
modified". Then a Haiku ko/it pass per track (KPS glossary rules above), lead review, one commit per track, push.

---

# Wave 12 — index-only explainers: Belle II, KoBRA, LAMPS (2026-12-01, user request, PLAN §10 B21)

External request, user decision: these three go **only into the index and their own pages** (`/<lang>/contents/<slug>/`),
**not into any topic page**. So the explainer frontmatter has **no `layer`** (index-only, see `src/content.config.ts`) and
nobody adds an `<Explainer>` to a topic MDX. `topic` only groups the page and gives its accent colour. Plan and scope:
`docs/plan-index-only-experiments.md` §B. Same rules as waves 8–11 (en only, no screenshot reading, small Edits to shared
files, no commits, build + check-content 0 errors except the expected ko/it lag of your new explainer + shoot.mjs exit 0,
own build dir and port). New 3D figures follow `docs/plan-3d-experiments.md` "The standard".

| Track | Model | Explainer (topic) · scene id | Paths (write ONLY here) | Port |
|---|---|---|---|---|
| W12-belle2 | Opus | `belle2` (`detectors`) · `det.belle2` | new `src/scenes/detectors/belle2.ts` (+ `_d12b-*.ts`), new `src/i18n/en/scenes-det-12b.json`, new `src/content/explainers/belle2/en.mdx`, `src/data/detectors.ts` (small Edits, own block), `docs/plan-3d-experiments.md` (one row) | 4651 |
| W12-kobra | Opus | `kobra` (`heavy-ion`) · `hi.kobra` | new `src/scenes/heavy-ion/kobra.ts` (+ `_hi12k-*.ts`), new `src/i18n/en/scenes-hi-12k.json`, new `src/content/explainers/kobra/en.mdx`, `src/data/heavy-ion.ts` (small Edits, own block), `docs/plan-3d-experiments.md` (one row) | 4652 |
| W12-lamps | Opus | `lamps` (`heavy-ion`) · `hi.lamps` | new `src/scenes/heavy-ion/lamps.ts` (+ `_hi12l-*.ts`), new `src/i18n/en/scenes-hi-12l.json`, new `src/content/explainers/lamps/en.mdx`, `src/data/heavy-ion.ts` (small Edits, own block), `docs/plan-3d-experiments.md` (one row) | 4653 |

Extra rules for this wave:
- New MDX needs memo anchors: after writing `en.mdx`, run `node scripts/memo-ids.mjs --write` (adds `{/* @m:… */}` lines
  to files that miss them). Never copy a marker line from another file: ids must be unique site-wide.
- Status must be explicit where it matters (as KNO does): what is running, what is commissioning, what is planned, as of
  2025/2026, from an official source. Do not present a planned capability as a result.
- Numbers on the page only with a source in `src/data/<topic>.ts`; numbers you could not source shape the figure only and
  are not printed in text, HUD or captions.
- Do not edit `src/data/planned-explainers.ts` (the lead removes the "in preparation" entry when the track lands).
- KoBRA and LAMPS both edit `src/data/heavy-ion.ts` and `docs/plan-3d-experiments.md`: small Edits in your own block,
  re-read on "file modified".

### Wave 12 — division of labour (user request 2026-12-01: Opus / Sonnet / Haiku by workload, 3D modelling included)

Per experiment `<slug>` ∈ {belle2, kobra, lamps}; `<pfx>` = `_d12b` / `_hi12k` / `_hi12l` (directory as in the table above).

| Role | Model | Owns | Output |
|---|---|---|---|
| research | Sonnet | `docs/research/w12-<slug>.md` (new) | sourced fact sheet: status as of 2025/2026, physics goals, every number (with URL / paper + page/table), and a **geometry table** for modelling (component, shape, dimensions, positions, counts, materials, units) |
| design + scene | Opus (W12-<slug> above) | main scene file `<slug>.ts`, `<pfx>-phys.ts` / event generation, camera states, controls, `scenes-*.json`, `en.mdx`; writes the **geometry contract** `docs/research/w12-<slug>-geo-contract.md` (exports, signatures, group / mesh names, units, LOD via `ctx.quality`, what each state needs to show or hide) and a stub `<pfx>-geo.ts` with those exports | the figure and the text |
| geometry | Sonnet (started by the lead once the contract exists) | `<pfx>-geo.ts` (+ `<pfx>-geo-*.ts`) only | detector meshes built to the contract and the fact sheet (InstancedMesh for repeated parts, dispose everything, light/dark materials per O12) |
| data + checks + translation | Haiku | constant block in `src/data/<topic>.ts` from the fact sheet; later `ko.mdx`, `it.mdx` and ko/it scene strings | sourced constants; translations per "Korean terminology" |

Hand-offs go through the lead: Opus tells the lead (SendMessage to `main`) when the contract and stub are written; the lead
starts the geometry agent. Opus imports from `<pfx>-geo.ts` and does not edit it after hand-off (ask the lead).
Until the fact sheet lands, Opus may use rough placeholder dimensions; numbers printed on the page come from the fact
sheet only.
