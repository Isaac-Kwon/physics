# Open review: dual-readout and BIC calorimeter figures (2026-11-30)

Two "design follows purpose" walkthroughs were added to the Detectors page, layer `design`, right after `det.tradeoffs`:

- `det.walkthrough-dual-readout`: DREAM / RD52 dual-readout fibre calorimeter (HiDRa, IDEA). Files: `src/scenes/detectors/walkthrough-dual-readout.ts`, `_d7c-dr-model.ts`, `_d7c-dr-plots.ts`, labels `src/i18n/*/scenes-det-5.json`.
- `det.walkthrough-bic`: ePIC barrel imaging calorimeter. Files: `src/scenes/detectors/walkthrough-bic.ts`, `_d7c-bic-event.ts`, labels `src/i18n/*/scenes-det-6.json`.
- Numbers for both: `src/data/detectors-calo.ts`.

Review was kept light on purpose: one light, one dark and one Pixel 7 pass per state on the isolated lab page, plus lint, type check, content check and a full build. The items below were not checked or not polished.

## Physics and sources
- [ ] DREAM rod numbers added from memory, to verify against NIM A 537 (2005) 537: hole 2.5 mm, fibre 0.8 mm, tower apex 80 mm, X0 20.1 mm, λ_I 200 mm. Wigmans f_em parameters E0 = 0.7 GeV, k = 0.82 (Gabriel et al., NIM A 338).
- [ ] Dual readout, `correct` state: the toy's "S alone" width (about 3.8 % at 50 GeV) is much narrower than DREAM's measured 49 %/√E + 7 %, which is dominated by side leakage in a small module. The before/after contrast is right in direction, but the printed σ/E values invite comparison with real numbers. Either widen the toy (leakage, larger f_em spread) or drop the printed σ/E.
- [ ] Dual readout: the corrected pion peak sits about 2 % low (side leakage, electron calibration). The figure note says so; the step text does not.
- [ ] Dual readout: the 6 %/√E sampling term on S is an assumption.
- [ ] BIC: inner radius 81.5 cm (2025 overview) vs 82.5 cm (arXiv:2604.22647, 2026 beam test). The step text says "82 cm", which covers both.
- [ ] BIC: 1.43 X0 per layer from PoS(VERTEX2025)033 was found via search; the PDF could not be opened. Outer radius (about 1.10 m drawn), λ_I 34 cm and Molière radius 3.3 cm are derived approximations. Placement of the 4 (+2) AstroPix planes among the first five Pb/ScFi layers is uncertain (the 2025 slides hint plane 1 is in front of layer 1).
- [ ] BIC: fibre attenuation 307 cm is the GlueX BCAL value (arXiv:1801.03088), not an ePIC measurement.

## Visual / interaction
- [ ] Animation timing not watched frame by frame in either figure (screenshots were final frames). Pion sequence switching (BIC), light fronts, scatter filling, histogram filling.
- [ ] Reduced motion not tested in the dual-readout figure.
- [ ] Controls not exercised in a browser for BIC (New event, momentum slider up to 18 GeV on a phone, particle choice, +100); for dual readout the electron event and the slider extremes (10, 200 GeV) were checked only numerically.
- [ ] Neither figure checked inside the real MDX step layout on a phone (42svh stage), only on the lab page's 4:3 stage. BIC `image` state: scatter plot cramped on phones; BIC `pion` state: three rows of controls cover part of the view.
- [ ] Colours: the topic's `accent2` is grey/slate, so the scintillation light (dual readout) and the silicon planes (BIC) stand out less than intended, and S light can be confused with grey hadron tracks.
- [ ] Dual readout `readout` state: PMT lighting weak, mostly only the central tower; in dark mode a lit S PMT is hard to tell from an unlit one. The "π⁰ → γγ" label sits on the dense EM cluster.
- [ ] BIC `readout` state: faint barrel still visible behind the sector. `layers` state labels are close together at some rotations.
- [ ] ko/it figure labels were machine-translated (Haiku) and only spot-checked; long ko strings (`signalsNote`, `readoutSipm`) may overflow on phones. Italian decimal comma not checked in the figures.

## Done
- [x] Dual readout, wave 11 (W11-dr): fibre layout corrected to ONE fibre per hole, S and C in alternating rows (capillary design of RD52/IDEA/HiDRa: 2.0 mm brass tubes, 1.1 mm hole, 1.0 mm fibre, hexagonally staggered rows; arXiv:2503.15616, 2501.00479). Close-up is now 9 x 9 capillaries (was 7 x 7 DREAM rods with 7 fibres each), the three hand-placed tracks were re-routed, camera radius 8.2 -> 5.6. Needs a human look: close-up framing and label anchors (S/C fibre labels, 2 mm scale bar), tracks crossing the intended rows, cut-away box. The module envelope (19 hex towers, 80 mm, 2 m, DREAM X0) is still DREAM-sized and schematic; the rod count was removed from the goal HUD. — Done in `bff7dfa`; the human-look part of this item is tracked in `docs/review-wave11.md` (dual-readout fibre layout).
