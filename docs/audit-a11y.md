# Accessibility audit — WCAG 2.2 AA (wave 9, track W9-a11y, 2026-11-30)

Method: Playwright (Chromium) against a fresh build — keyboard walk, `locator.ariaSnapshot()`, DOM scans for names, landmarks,
headings, target sizes and computed text contrast (light and dark, 9 pages, en/ko/it), reduced-motion and 320 px / 720 px
(200 % zoom) reflow checks, contrast ratios computed from `tokens.css`. No screenshots read. **No screen reader (NVDA,
VoiceOver, TalkBack) was run** — see "Needs a human" at the end.

Status: **fixed** = changed in this track; **open** = not fixed, owner named.

## 1. Keyboard

| # | Issue | Where | WCAG | Sev. | Status |
|---|---|---|---|---|---|
| K1 | The Depth Gauge exposed every slide tick as a Tab stop: about 100 stops (neutrinos) before the first piece of text. | `ui/DepthGauge.astro` | 2.4.1, 2.4.3, 2.1.1 | high | **fixed** — roving tabindex (one stop, the current slide); ↑/↓/←/→ move between ticks, Home/End jump. |
| K2 | Arrow keys on a focused 3D canvas rotated the view **and** paged the slides (the page handler ignored `defaultPrevented`). Measured: scrollY 41329 → 41735 on one ArrowDown. | `scrolly/Scene.astro` (orbit in `scenes/shared/orbit.ts`) | 2.1.1, 3.2.2 | high | **fixed** — the scene panel stops arrow/Page key bubbling from a focused canvas. Verified: scrollY unchanged. |
| K3 | The skip link scrolled to `#main` but `<main>` was not focusable, so focus stayed on `<body>` in some browsers. | `layouts/BaseLayout.astro`, `styles/global.css` | 2.4.1 | med | **fixed** — `tabindex="-1"`, no ring for the programmatic focus. |
| K4 | A 3D canvas is keyboard-operable (arrows), but nothing said so (label was only "Drag to rotate"). | `scenes/shared/runtime.ts` | 2.1.1, 3.3.2 | med | **fixed** — `aria-describedby` → hidden "Arrow keys rotate the view." (en/ko/it). |
| K5 | Definition tooltips (`Term`) could not be dismissed without moving focus and vanished when the pointer moved onto them. | `ui/Term.astro` | 1.4.13 | med | **fixed** — Esc hides, the tip is hoverable (gap bridged). |
| K6 | Focus indicator: 2 px accent outline everywhere (header, gauge, stepnav, figure controls, Term, gallery). Checked on the tab path: visible, not clipped. Accent vs. background ≥ 4.0:1 in all topics, both themes. | global | 2.4.7, 2.4.11, 1.4.11 | — | pass (no change); `forced-colors` ring added. |
| K7 | Tab order is logical (skip link → header → gauge → stepnav → content); no traps found: dialogs use native `showModal()` (focus trap, Esc, focus return). Header menu closes on Esc and returns focus to its summary. Gallery track is a focusable labelled scroller. | — | 2.1.2, 2.4.3 | — | pass |
| K8 | A figure's own buttons/choice/sliders are native `button`/`input[type=range]`, labelled, and ignored by the ↑/↓ slide handler (it skips inputs). | `figure-controls.ts` | 4.1.2 | — | pass; the bar is now a **named group** ("Figure controls") and the duplicate visible label inside a choice group is hidden from AT. |
| K9 | After pressing ▼ on the last slide the StepNav button turns `visibility:hidden`, so focus drops to `<body>`. | `scrolly/StepNav.astro` | 2.4.3 | low | open — acceptable; next Tab restarts from the top. |

## 2. Screen reader / semantics

| # | Issue | Where | WCAG | Sev. | Status |
|---|---|---|---|---|---|
| S1 | Every figure was `role="img"` with the label **"Interactive figure: nu.lartpc"** (the internal scene id). `role="img"` also makes children presentational, so a figure's buttons/sliders/canvas were wrongly nested in an image (axe `nested-interactive`). | `scrolly/Scene.astro` | 1.1.1, 4.1.2 | high | **fixed** — `role="group"`; label = explicit caption if given, else "Interactive figure: <nearest heading>" in the page language (en/ko/it). Controls and canvas are exposed (checked with `ariaSnapshot`). |
| S2 | The figure itself is a canvas/WebGL drawing: apart from its in-figure text labels there is **no text equivalent of what it shows**; the step cards beside it are the alternative. The group label now names the topic, but not the picture. | all `src/scenes/**` | 1.1.1 | high | **open** — scene owners / lead: a one-sentence description per scene state (e.g. a `describe(state)` string in the scene i18n) would let the group carry `aria-description`. Needs a content decision. |
| S3 | No announcement when the current step/slide changes via keyboard or ▲▼. | `layouts/TopicLayout.astro` | 4.1.3 | med | **fixed** — polite `role="status"` live region, debounced 0.9 s: "<layer>, step 3.4: <slide name>" (en/ko/it; first slide not announced). |
| S4 | Language links were read as "EN", "KO", "IT". | `ui/SiteHeader.astro` | 2.4.4, 3.1.2 | med | **fixed** — hidden full name appended ("KO 한국어"; visible text stays inside the name, 2.5.3); links keep `lang`/`hreflang`. |
| S5 | Header and footer both had `nav` labelled "Menu". | `ui/SiteFooter.astro` | 1.3.1 | low | **fixed** — footer nav is "Footer" (new key `nav.footer`). |
| S6 | `BigNumber` row had `aria-label` on a plain div with all children `aria-hidden` (label ignored → number unreadable). | `scrolly/BigNumber.astro` | 1.1.1 | med | **fixed** — `role="img"`. |
| S7 | Portal "Continue ↓": the arrow glyph was read. | `scrolly/Scene.astro` | 1.1.1 | low | **fixed** — `aria-hidden`. |
| S8 | Scene load error text was not announced. | `scenes/shared/runtime.ts` | 4.1.3 | low | **fixed** — `role="status"`. |
| S9 | `<output>` of a figure slider is a live region by default → chatty while dragging (the range already has `aria-valuetext`). | `figure-controls.ts` | 4.1.3 | low | **fixed** — `aria-live="off"`. |
| S10 | `Term` is a `span tabindex=0 role=button` that does nothing on Enter. It is described by its tooltip, so it is usable, but the role is a misnomer. | `ui/Term.astro` | 4.1.2 | low | open — no good role exists for "has a definition"; revisit with a real SR. |
| S11 | Page `lang` correct in en/ko/it; one `h1` per page; heading order h1→h2→h3 with no skips on the pages scanned; landmarks: banner, nav×3 (Menu, Depth, Footer), main, footer; no duplicate ids; no unnamed buttons/links; no `img` without alt. Math: KaTeX MathML present (49/49 formulas on neutrinos). The install dialog holds an `h2` before the page `h1` in DOM order, but the closed dialog is not in the accessibility tree. | — | 1.3.1, 3.1.1, 2.4.6 | — | pass |
| S12 | `Walkthrough.astro` (W9-read) was not audited. | — | — | — | open — W9-read; check its kind labels and figure labels with the new scene label. |

## 3. Colour contrast (from `tokens.css`, WCAG 1.4.3 / 1.4.11)

| Token | Light (on #fff / raised) | Dark (on bg / raised) | Result |
|---|---|---|---|
| `--fg` | 18.6 / 17.3 | 16.7 / 15.9 | pass |
| `--fg-muted` | 7.5 / 7.0 | 7.7 / 7.4 | pass |
| `--fg-faint` (**before**) | 3.2 / 3.0 | 3.3 / 3.2 | **fail** (used as text in footer, captions, references, glossary, gauge numbers, Bridge, hub) |
| `--fg-faint` (**after**, `#6b7180` / `#7c8392`) | 4.9 / 4.55 | 5.3 / 5.1 | pass — **fixed** |
| topic accents as text (light) | default 4.6, detectors 4.6, a2 6.5, a3 5.6, **a4 teal 4.3 (4.0 on raised)**, a5 5.1, a7 5.7 | 5.3 – 13.6 | a4 failed; **fixed** by `--accent-text` (accent 80 % + fg) → ≥ 5.4:1 everywhere; used for links, gauge, header, Deeper, install guide, slide-badge |
| `--accent-2` dark, topic a2 `#4b3fd1` | — | **2.8** | **open** — only matters if a component draws text with `--accent-2`; no use found outside scenes. Owner: lead (`src/data/topics.ts`). |
| inactive step text (opacity .4) | 2.6 | 3.4 | **fail** → opacity .7 (6.7 / 8.0); the muted "kind" label fades from full `--fg` |
| `--line`, `--grid-strong` borders | 1.3 | 1.5 | not required for text-labelled buttons; sliders/inputs in widgets rely on `accent-color` — not checked |

DOM scan (computed colours incl. opacity and nested backgrounds, 9 pages × light/dark): before the fixes many hits; after,
**dark: 0**, **light: 2** — "More in Detectors" (`connections/Bridge.astro`, accent 4.29:1) and links inside an *inactive*
step card (3.2:1 because the whole card is faded).

Open:
- `src/components/connections/{Bridge,RelatedTopics}.astro` use `color: var(--accent)` for text → switch to `var(--accent-text)` (lead / connections owner). One-line each.
- Links in an inactive (faded) step card stay ~3.2:1 until the card is current; fully fixing needs a different "inactive" cue than opacity (design decision).
- **In-figure labels (scene files, not mine):** about 108 spots in `src/scenes/**` draw labels or marks with alpha ≤ 0.45
  (e.g. `dark-matter/lab-depth.ts:99` row text at 0.35, `common/magnetic-track.ts:58` field symbols at 0.13,
  `dark-matter/technique-cards.ts`, `heavy-ion/confinement.ts`, `neutrinos/sources.ts`, `semiconductor-detectors/hook.ts`).
  Decorative marks are fine; **text** at alpha < ~0.6 on the panel colour is a 1.4.3 risk. A scan of rendered canvas pixels
  was out of scope. Owner: scene authors; start with the list above. Also check that colour is never the only cue (1.4.1)
  in multi-series plots — not audited.

## 4. Reduced motion

Emulated `prefers-reduced-motion: reduce` on neutrinos: Lenis is not created (`window.__lenis` false) vs created normally;
`--dur*` = 0; native `scroll-snap-type: y proximity` replaces JS snapping; galleries are not pinned; portal scenes become
static; no infinite CSS animation running; scenes receive `ctx.reducedMotion` from `prefersReducedMotion()` (orbit.ts turns
auto-rotation off with it). **Added:** a global `@media (prefers-reduced-motion: reduce)` rule in `global.css` that zeroes
CSS animation/transition durations, so hard-coded transitions (StepNav fade, tooltips) obey too. **Open:** whether each
individual scene's *own* timed sequences (`ctx.reducedMotion` use) end in an informative final frame — 100+ scene files,
not audited here (owner: scene authors; the wave 7/8 rule "final frame held" already applies).

## 5. Zoom, reflow, target size, orientation

- 320 px and 720 px wide (≈ 200 % zoom of 1440): no horizontal page scroll on hub, topic, glossary, about, app. Full-bleed
  figures are `overflow-x: clip` by design. (1.4.10 pass.)
- Orientation: no lock in the page; `manifest.webmanifest` has no `orientation` member. (1.3.4 pass.)
- Target size (2.5.8, 24 × 24): **fixed** header language links (12–18 px wide → 28 px), footer links (23 → 29 px tall),
  footer credit links now underlined (1.4.1). Passing: header buttons 32 px, StepNav 56×44 (touch 42×35), figure-control
  buttons ≥ 28 px.
  **Open / accepted:** Depth Gauge slide ticks are 16 × 6 px. 2.5.8 allows this because the same function (go to a slide)
  is offered by the StepNav ▲▼ buttons and by ↑/↓ on the keyboard; they remain a pointer-precision aid. Reference-list links
  (`connections/References.astro`, 16 px high) and the `slide-badge` pills — owner: connections / lead.
- 2.5.7 Dragging movements: the 3D orbit view rotates by drag; keyboard has arrow keys, but touch/mouse users who cannot
  drag have **no single-pointer alternative** (e.g. ◀ ▶ rotate buttons). **Open** — `scenes/shared/orbit.ts` (lead).

## 6. Files changed

`src/styles/tokens.css`, `src/styles/global.css`, `src/layouts/BaseLayout.astro`, `src/layouts/TopicLayout.astro`,
`src/components/scrolly/{Scene,BigNumber}.astro`, `src/components/ui/{DepthGauge,SiteHeader,SiteFooter,Term,Deeper,InstallGuide}.astro`,
`src/scenes/shared/{runtime,figure-controls}.ts` (attributes only), `src/i18n/{en,ko,it}/{core,scrolly}.json`
(new: `nav.footer`, `scrolly.scene.labelNear`, `scrolly.orbit.keys`, `scrolly.controls.label`, `scrolly.live.slide`,
changed: `scrolly.scene.label` no longer takes `{id}`).

## 7. Needs a human

1. NVDA + Firefox/Chrome (Windows) and VoiceOver + Safari (macOS/iOS), TalkBack: read a topic from top to bottom; confirm the
   figure group label, the live announcement (not too chatty in browse mode — raise the 0.9 s debounce or announce only
   after keyboard/StepNav input if it is), the language-link names, and the Korean/Italian strings.
2. Decide the alternative-text approach for figures (S2) — the largest remaining gap for blind readers.
3. Eyeball: footer/header spacing after the wider language links; slightly less dim inactive step cards (.4 → .7);
   `--fg-faint` is now closer to `--fg-muted` (captions, footer, glossary meta).
4. Windows High Contrast / forced colours and 400 % zoom on a phone.
