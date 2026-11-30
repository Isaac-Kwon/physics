# Wave 8 — needs a human look (2026-11-30)

No figure in wave 8 was reviewed visually (user rule: token budget; a human reviews last). Build, check-content and
console-error checks passed. Per track, what to look at and what could not be verified:

## sc.walkthrough-lgad (ATLAS HGTD, 3D) — 9e43d29
- Cut-open pad states (drift, gain-layer, fast-edge, timestamp): layers read cleanly side-on? On phones the top-edge labels, avalanche label and width note are hidden (controls bar).
- Phone: pulse inset covers part of the slab; goal camera radius scaling on narrow panels; goal-state disc label moved below the disc.
- Reduced-motion final frames; drift held mid-drift at 0.3 ns by design.
- Optional MDX addition (fast-edge step): "Most of the pulse comes from the holes of the avalanche drifting back through the bulk."
- Old 2D keys in scenes-sc-2.json now unused (clean up in wrap-up).
## Dark matter / detectors phone layouts — W8-dmdet
- dm.exclusion (short 239 px instance): fog step re-check; generation-5 "next (projected)" label dropped on phones (no room) — decide.
- dm.candidates "Primordial black holes" subtitle very close to the right edge.
- Detectors fixes (signatures, simulation, trigger, photon-regions, cloud-chamber) made from code only: check on a phone; cloud-chamber phone camera (radius ×1.0, target [0,12,0]).
- ko/it pages of hook, rotation, candidates, indirect, signatures, simulation, trigger, photon-regions, cloud-chamber not checked on phones; --dark mostly unchecked.
- ko strings for dm.exclusion g5 / fogAtm / fogSolar may be long.
## nu.ibd (JUNO, 3D) + nu phone fixes — W8-juno
- Phone: HUD title vs control bar; energy and coincidence panels never seen on mobile. Dark mode unchecked.
- Reactor views (3), zoom-out timing in prompt/delayed, coincidence flash sprites (bug fixed after last look); rock-view ruler ticks; quality<0.6 path.
- Camera tweens looked ~3× slow in headless Chrome — check on a real device.
- setups / interactions / water-cherenkov phone fixes blind; "궤도선" in interactions interpreted as lines into nucleus/recoil circles — confirm.
- MDX: delayed step "a few tens of centimetres" (figure ≈ 20–30 cm, fine); reactor step "about 50 km" vs 52.5 km.
- Unverified numbers reused from data file: pool 43.5×44 m, truss ~40 m, 1,665 p.e./MeV, 20 kt, rates. JUNO_POOL_PMT from Wikipedia only.
- det.matter-block phone label moves (all steps) made from code only; ko/it unchecked.
## nu.lartpc (DUNE, 3D) + B13 — W8-dune
- Camera framing in every state (changed after the last visual check); lit-wire pattern in `wires` maybe too busy; 3D cavern labels overlap?
- Phone: insets, notes, control bar (bottom note hidden on phones in wires/event/purity). Dark theme overall.
- B13: slide 4.34 is layout-dependent — desktop = `event` (fixed: charge-per-cm colouring + labels), Pixel 7 = `wires` (now 3 labelled 2D insets). Confirm the message reads.
- Schematic: cavern layout/which cavern holds FD1/FD2; beam drawn horizontal; event generator textbook-simplified.
## Heavy ion B4–B8 + phone fixes — W8-hi
- hi.collision initial/preeq/qgp: new space–time inset (phones especially).
- hi.phase-diagram `horn` and `critical-point` on phones; hi.frontier `bes-next`; EnergyScan widget (not on a scene page, never looked at).
- hi.thermometers two new strangeness steps: curve/bar label spacing. Canonical-suppression curve is schematic (Ω ×11 vs measured ×20).
- B5 "oscillation" not reproduced; fix is the best explanation (opaque dots, 1.3 fm spacing).
- Physics to confirm: κ4 = 0.0006 choice (inside lattice error); critical point drawn at (560, 112) MeV; pp/p–Pb/Pb–Pb multiplicity ranges from memory; Vovchenko 2019 citation from memory.
- Phone overlap fixes (event replay, fixed target, cosmic timeline, phase diagram, collider PID) computed, not seen.
## ALICE 3 (B17) + semiconductor phone fixes — W8-sc (af500c1)
- sc.future `alice3`: final label wording, ramp phase line, landscape layout in the lab gallery. Petals drawn straight-sided (open envelope ≈ 42 mm vs ≈ 35 mm curved petals in SQM drawing).
- Middle-layer radii 7/10.5/15/20 cm read off a plot; Scoping Document itself not fetched (CDS bot wall).
- All semiconductor phone fixes unseen after change (radiation damage, testbeam, MAPS collect HUD, HPGe, ITS3 bending, 4.8 hybrid amplify).
- Slide 4.8: text says ≈12,000 e, HUD shows the simulated event's own charge (e.g. 15,500 e) — fluctuation; maybe say "this event".
