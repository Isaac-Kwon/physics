# Wave 12 — what needs a human look (2026-12-01)

Index-only explainers (PLAN §10 B21): reached from the index `/<lang>/contents/` (last group, "Outside the topic
pages") and their own pages; not in any topic page. Build passes, `check-content` 0 errors, pages and lab scenes load
without console errors (desktop, dark, Pixel 7 where listed). No screenshots were read. Pages: `/en/contents/kobra/`,
`/en/contents/lamps/`, `/en/contents/belle2/` (ko/it the same paths); scenes `/en/lab/scenes/<id>/`.
Fact sheets with sources: `docs/research/w12-*.md`.

## Index — `/ko/contents/`
- [ ] The last group "토픽 페이지 밖의 설명" with the three entries: placement and wording.
- [ ] Old addresses still forward: `/ko/explanations/`, `/ko/heavy-ion/alice/`.

## KoBRA (3f979b3) — `hi.kobra`
- [ ] The ~38 m beam line framed in `rare`, `isol` and `status`; F3 focal-plane detectors readable in `identify`.
- [ ] `production`: primary beam meets the drawn dump; many short product stubs at the first quadrupoles (intended).
- [ ] Insets legible: nuclide chart, Bρ histogram, Z vs A/Q, timeline; on Pixel 7 the inset takes the lower part.
- [ ] Wien filter drawn faint with "design; installation not documented"; stage 2 dashed only in `status`.
- [ ] Positions between the sourced elements are scaled from the paper's drawings (±10–15 %); dipole yokes, chambers,
      swinger and shielding are drawn, not sourced.
- [ ] Korean terms: 디그레이더(degrader), 빔 스윙어(beam swinger), 빈 필터(Wien filter), 자기 강성(magnetic rigidity).

## LAMPS (72f6ce3) — `hi.lamps`
- [ ] `goal` / `neutrons` span ~19 m (target to the array 15 m downstream): is the 2 m array or the TPC too small?
- [ ] `collision`: zoom from metres to the femtometre view, cross-fade, nucleons stay in frame.
- [ ] `tpc`: 21,584 pads of 3 × 10 mm — are the lit pads visible from the camera distance?
- [ ] Pixel 7: top lines, note and inset overlap, especially in `ratios` (the counts line has math).
- [ ] `ratios` inset says "illustrative model, not data": clear enough?
- [ ] No beam / SCL2-schedule statements on the page (user decision 2026-12-01): the page says only that LAMPS is built
      and installed at RAON, tested with cosmic muons, and designed for SCL2 beams; the badge says the events are
      simulated. The sourced status stays in docs/research/w12-lamps.md and LAMPS_STATUS (not printed).
      NDA angle, ToF radii, target holder are drawn, not sourced.
- [ ] Korean terms: 단단한(stiff) / 무른(soft), 수송 모형(transport model), veto 벽.

## Belle II (09d7985) — `det.belle2`
- [ ] Camera path: `collide` (~15 m) → µm IP view (`boost`) → vertex zoom from ~0.6 m to mm (starts ~3 s into `vertex`) →
      `tracking` → `pid` (aimed at the chosen TOP bar) → `calo` → `event`. Near-plane clipping at the IP; scale bar.
- [ ] `event`: the rebuilt-B lines should appear ~2.6 s after entering the step (not checkable headless).
- [ ] Cutaway shows the inside; ECL crystals not too faint or too strong; TOP photon zigzag and ARICH rays read as light;
      the dashed fitted circle in `tracking` can leave the detector for stiff tracks.
- [ ] Pixel 7: the 4-button beam switch wraps at the top left; long HUD lines in `pid` and `event` above the inset.
- [ ] Dark mode: additive photon colours and crystal colours on both grounds.
- [ ] Drawn, not sourced: CDC layer pitch inside superlayers, ARICH ring split and z position, KLM plate sizes (layer
      count disputed: 15/14 vs 14/12, not printed).
- [ ] Korean: 표류 상자(drift chamber) follows the KPS glossary; other pages use 드리프트 관/창 for other devices.
