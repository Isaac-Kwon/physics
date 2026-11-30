# Wave 9 — needs a human look (2026-11-30)

No figure or page in wave 9 was reviewed visually (user rule). Build, check-content, console-error and DOM checks passed.

## Accessibility (B16) — 33aad4e
- Screen reader pass (NVDA, VoiceOver/TalkBack) on a topic page: figure group label, live step announcement (too chatty? debounce 0.9 s), language link names, ko/it strings.
- Eyeball: wider header language links, inactive step cards less dimmed (.4 → .7), --fg-faint closer to --fg-muted.
- Windows High Contrast; 400% zoom on a phone.
- Open (lead/content): per-figure text alternatives (descriptions per scene/state); orbit single-pointer alternative (2.5.7); ~108 in-figure labels at alpha ≤ 0.45; accent-2 #4b3fd1 2.8:1 on dark.
## Standalone pages + index (B1, B2) — 785bb31
- "Open on its own page" line in walkthrough heads; the link below bare scenes (desktop + phone); standalone hero, end links, gauge with a single layer.
- Index page: length/readability of part 2.
- Titles/summaries in 3 languages; ko coinages: "ATLAS HGTD(고세분 시간 검출기)", "모놀리식 능동 픽셀 센서(MAPS)", "사건 영상".
- Existing ko gap: detectors ko page shows English `experiment=` names (CMS ECAL, LHCb RICH, ATLAS muon, dual-readout, ePIC BIC).
## KATRIN (B14)
- All ten states desktop/Pixel 7/dark; `source` (cryostat skins hide the tube?), `transport` zigzag visible?, `mac-e` spiral opening, `sterile-kev` camera near the detector face.
- 3 eV step text "about a percent" vs model ≈ 0.8 %.
- Approximate (labelled): sterile exclusion outline hand-drawn through quoted numbers, reactor band, rate scale, capture-line height, TRISTAN geometry, positions along the beam. Unconfirmed: 90 mm source tube, 191 T·cm², FPD NIM A 778 (2015) 40, EPJC 83 (2023) 763.
- Optional: Bridge nu-katrin-to-dm-candidates (neutrinos#frontier → dark-matter#candidates) in connections.yaml.
## Long baseline (B11)
- Every state light/dark/phone: whether the 32 km sliver reads; overlay-canvas text (top lines, notes, insets, ellipse name labels touching); chord zoom sequence ≈ 8 s; on phones insets sit at the bottom under the centred step card (same as nu.lartpc); step text vs figure at each moment.
- Unverified: horn C length and horn positions (schematic), target height, near-detector hall size, T2K/NOvA densities, NOvA 14.6 mrad, beam cone width (schematic).
