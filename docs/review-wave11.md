# Wave 11 — what needs a human look (2026-11-30)

Build passes, `check-content` 0 errors, pages load without console errors (desktop, Pixel 7, dark, reduced motion where
listed). No screenshots were read. Pages: `/en/detectors/dual-readout/`, `/en/dark-matter/darkside/`, `/en/neutrinos/kno/`
(and their places in the topic pages; ko/it the same paths).

## Dual-readout fibre layout (bff7dfa) — `det.walkthrough-dual-readout`
- [ ] Close-up (`fibres` state): one fibre per brass capillary, rows alternating S / C. Confirm against Fig. 2 of
      arXiv:2503.15616 that the prototype alternates **by row** (not a checkerboard); if checkerboard, the lattice and the
      model's fibre cells change.
- [ ] Label anchors for S and C, the 2 mm scale bar, the cut-away, and whether the hand-placed tracks cross the intended rows.
- [ ] Module envelope is still DREAM-sized (19 hexagonal towers, 2 m, copper X0/λ); only the fibre layout follows the
      capillary design. Keep, or rework to HiDRa (≈65 × 65 cm², 2.5 m, brass X0 22.7 mm)?
- [ ] ko uses 놋쇠 (KPS) for brass; 황동 is the more common word among detector people.

## DarkSide-20k / DarkSide-50 (0c2fabd) — `dm.darkside`
- [ ] `status` timeline inset on Pixel 7 (8 rows of ~14 px).
- [ ] Octagon cut-away and SiPM planes in light and dark themes.
- [ ] ³⁹Ar flash swarm (`why-argon` / `underground-argon`) and the f90 histogram (`psd`): legible?
- [ ] `ds50` camera framing shows both detectors; neutron random walk in the 15 cm acrylic visible at that zoom (`vetoes`).
- [ ] Not from a source (drawn to hold the right argon masses): steel vessel 4.6 × 4.6 m, cryostat as an 8.4 m cube; PDU
      layout approximate. Data start: sources say late 2026, 2027 or early 2028 — the text says so.

## KNO (186c50a) — `nu.kno`, proposal, not built
- [ ] Coastlines are hand-placed: recognisable? Map on phones (country names and contour labels hidden there).
- [ ] `beam`: "beam axis…" label vs "23 km deep".
- [ ] `detector`: mountain vs tank scale, zoom timing. `event`: ring on the far wall readable.
- [ ] Pixel 7 insets: maxima bands with flux curves; ellipse legend (hidden on narrow panels). Muon-rain density in `beyond`.
- [ ] Facts to confirm with the KNO group if possible: current detector size (study: ~260 kt Hyper-K copy; 2022 talk:
      500 kt), site list (a Nov 2025 workshop talk reportedly adds Dumusan and assumes a start ~2032 — seen only in a search
      summary, kept out of the page), whether water-based liquid scintillator is now part of the plan (not mentioned).
- [ ] Beam-axis tilt (3.65° down) is our fit to the published off-axis angles, not a quoted value.
- [ ] `beam`: the shaded 3° cone around the one Kamioka-set axis (added after the user's note that the beam is not sent to Korea on purpose: Korea gets the wide off-axis edge of the Kamioka beam) — visible but not distracting?
