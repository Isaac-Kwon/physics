# Wave 7 — real experiments as interactive 3D figures

Goal (reader, 2026-11-29): every experiment that really exists — built, running, under construction, or with published
results — shows its **observation process** as a 3D figure the reader can operate. Already done this way: Super-Kamiokande
(`nu.water-cherenkov`), IceCube (`nu.neutrino-telescope`), AMoRE/CUPID (`nu.bolometer-3d`). They are the reference.

## Status (2026-11-30)
Every figure in the inventory below is 3D (wave 7, finished in wave 8). Nothing is left to build; what is open is review.
Only obs, sc-b and det-b got a lead review (screenshots); the rest are **unreviewed**. Human-look list: `docs/review-wave8.md`.
Finished work is collected under **Done** at the end of this file.

## Open
| Track | Still to do |
|---|---|
| obs (`obs.event`) | review fixes sent, maybe partly applied: in `displaced` fade the tracker wireframe and put "tracks point back to nothing" on the dashed lines with the miss distance; light theme: edges instead of grey filled shells, hit chambers in accent in `pair`; muon chambers at real size (~2.5 m); confirm `ui.dispose()` |
| sc-b (its3-heavyflavour, testbeam) | review fixes maybe partly applied: `vertex` teal wash (camera inside layers), raw TeX "hits ($\sigma \approx 3$ µm)" in testbeam HUD, σ(d₀) ITS2/ITS3 ratio 1.4 vs "about two" in the Deeper text (check model vs ITS3 TDR, else fix text), phone layout, walk the page |
| sc-c (its3, cbm-silicon) | review |
| sc-a (hybrid, maps, lgad) | review maps |
| det-a (calorimeter, rich) | review; radii consistent with det.hook CMS barrel |
| det-b (muon, cloud-chamber) | muon-trick: e/γ/hadron stops render as a blob, draw labelled tracks; cloud chamber: trails nearly invisible, need dense white droplet trails on a dark plate, fewer vapour dots, camera looking down, inset curve labels (fix may be partly applied) |
| dm (xenon-tpc, axion-cavity) | review |
| hi (collider, fixed-target) | review |
| nu-b (cevns, dbd-spectrum, retrofit) | review; was adding constants to `src/data/neutrinos.ts` when stopped |

For everything: walk each page with `?slides=1` on desktop + Pixel 7; remove unused en keys reported by tracks (ko/it
stale keys were removed in `2b0e268`, `78d9bb9`; e.g. old 2D `sc.walkthrough-lgad` keys in `scenes-sc-2.json`, see
`docs/review-wave8.md`).

## The standard (every converted figure)
1. **3D stage**: `createStage3D` from `src/scenes/shared/orbit.ts` (shared renderer, drag / arrow-key orbit, HUD labels, a loop
   that stops when idle). `lightReady: true` and the Wave 3 light/dark contract (`docs/BUILD.md`).
2. **Real geometry**: dimensions, sensor counts and layout of *that* experiment, from its design report or a review; the
   numbers go in `src/data/<topic>.ts` with a source comment. Anything exaggerated or thinned out (e.g. one PMT in 10 drawn) is
   stated in the header comment and in the caption or a HUD note.
3. **The observation process in 3D, step by step**: the same scene id and the same `<Step state>` names, so the MDX keeps
   working. For each state the figure shows what the step text says *at that moment*: the particle arrives → the signal forms
   (light, charge, heat, drift) → which sensors fire → what is read out → what is reconstructed. Timed builds, each phase
   ≥ ~1 s, final frame held, no ghosting between states.
4. **Scale changes are camera moves** (`orbit.goTo` with a new target/radius), not cuts to a different drawing: from the whole
   detector down to one module/cell/tube, with a scale bar or size label in the HUD. Micro views (µm pixel cell, 30 mm tube)
   may be a separate 3D group shown in place of the detector, entered by a zoom.
5. **The reader operates it**: drag to rotate everywhere, and on the readout/trick states at least one control from
   `src/scenes/shared/figure-controls.ts`: **New event** (reseed, replay), and where the step is about a knob, that knob
   (particle type, energy, angle, field, time window, purity …). The control must change what the detector *sees*, not
   only the camera. The companion widget stays where it is. Call `ui.resize(w, h)` from the scene's resize and
   `ui.dispose()` from its dispose (`stage.dispose()` does not remove the bar).
6. **Plots stay 2D**: spectra, pulses, rates, residual histograms go in a small 2D inset canvas over the stage
   (`shared/plot.ts`, `fillTextMath` for `$…$`), never as text pretending to be a plot.
7. **Phone**: Pixel 7 panel, no HUD label overlaps, controls reachable (bar moves top-left on narrow panels), vertical swipe
   scrolls the page. Reduced motion: no auto-rotate, jump to final frames.
8. **Performance**: `InstancedMesh` for anything over a few hundred pieces, `ctx.quality` scales counts, dispose everything.
   Scene module chunk ≲ 60 kB.


## Done
- All tracks built their figures in 3D. Wave 7 was stopped mid-way and what existed was committed as is (build passes,
  check-content 0 errors), one commit per track (the nine "… (wave 7 …)" commits after `804e78e`).
- Wave 8 (2026-11-30) built the three missing figures: `sc.walkthrough-lgad` ATLAS HGTD (`9e43d29`), `nu.ibd` JUNO
  (`aa499ac`), `nu.lartpc` DUNE (`363b1ca`). With that, sc-a (hybrid, maps, lgad) and nu-a (radiochem, ibd, lartpc) are
  all 3D.
- ko/it labels for all wave 7/8 `scene.*` keys (KPS glossary): `2b0e268` (ko), `78d9bb9` (it).
- MDX fix in en/ko/it for testbeam step 2 ("The cluster size tells about charge sharing": the simulation has no charge
  sharing): `af500c1`.
- FEEDBACK.md item resolved (2026-11-30), now in `docs/RESOLVED.md`.
- Session `-52` built `det.walkthrough-dual-readout` and `det.walkthrough-bic` (`56005ca`).
- Later figures in the same standard: KATRIN (wave 9, `1517f80`), DarkSide-20k/-50 and KNO (wave 11, `0c2fabd`, `186c50a`).
- Start condition (met): began after session `-2c`'s wave 6 (phone labels + detailed big structures) was committed.

### Inventory (all 3D)
| Topic | Scene | Experiment | Now | Wave 7 |
|---|---|---|---|---|
| nu | `nu.water-cherenkov` | Super-Kamiokande | 3D | add controls: μ / e, new event |
| nu | `nu.neutrino-telescope` | IceCube | 3D | add controls: new event / direction |
| nu | `nu.bolometer-3d` | AMoRE, CUPID | 3D | add control: new event |
| nu | `nu.radiochem` | Homestake | 2D | **3D**: 1.5 km rock, 380 m³ tank, capture, He purge, counting |
| nu | `nu.ibd` | JUNO | 2D | **3D**: acrylic sphere R 17.7 m, PMT shell, prompt + delayed flash; control: time window, new event |
| nu | `nu.lartpc` | DUNE | 2D (pseudo-3D) | **3D**: far-detector module, drift, wire planes → 3D event; control: purity, new event |
| nu | `nu.cevns` | COHERENT | 2D | **3D**: SNS target, 20 m, CsI[Na] crystal in shielding; control: new pulse |
| nu | `nu.dbd-spectrum` | LEGEND | 2D | **3D**: Ge detector strings in LAr; event in one detector → spectrum inset; control: resolution |
| nu | `nu.katrin` (new, wave 9) | KATRIN | — | **3D** (wave 9, B14): 70 m beamline (WGTS → DPS/CPS chicanes → pre- and main spectrometer → FPD), electrons spiralling along the flux tube, MAC-E filter; insets: tritium flow, B along the beam, integral spectrum, endpoint vs m_ν, eV-sterile kink and exclusion plane, keV sterile with TRISTAN, relic-ν line; controls: barrier, new scan, m_ν, m₄ and mixing |
| nu | `nu.kno` (new, wave 11) | KNO — **proposal, not built** (as of 2025/2026) | — | **3D** (wave 11): map with coasts, candidate mountains and the beam's off-axis contours → 295 km and ~1,100 km paths through the Earth to scale → P(ν_μ→ν_e) vs E, first vs second maximum with δCP bands and flux shapes (inset) → ν/ν̄ ellipses for both orderings (inset) → mountain, 1,000 m rock, tunnel, Hyper-K-sized tank, Super-K for scale → ring event → cosmic-muon rates at 650 m vs 1,000 m (bars inset); controls: site, δCP, ν/ν̄, ordering, view, μ/e + new event, rock |
| det | `det.walkthrough-calorimeter` | CMS ECAL | 2D | **3D**: PbWO₄ crystal barrel → one 5×5 array, shower, light, APDs; control: energy |
| det | `det.walkthrough-rich` | LHCb RICH | 2D | **3D**: radiator, mirrors, photodetector planes, ring; control: particle (π/K/p), momentum |
| det | `det.walkthrough-dual-readout` (new) | DREAM / RD52 → IDEA dual-readout calorimeter | — | **3D**, built by session `-52` (own files, `scenes-det-5.json`) |
| det | `det.walkthrough-bic` (new) | ePIC barrel imaging calorimeter | — | **3D**, built by session `-52` |
| det | `det.walkthrough-muon` | ATLAS muon spectrometer | 2D | **3D**: toroid coils, three MDT stations, drift circles, sagitta; control: momentum |
| sc | `sc.walkthrough-hybrid` | ATLAS pixel | 2D | **3D**: barrel layers → module → pixel cell with bump; control: angle |
| sc | `sc.walkthrough-maps` | ALICE ITS2 (ALPIDE) | 2D | **3D**: 7 layers of staves → chip → epi layer collection |
| sc | `sc.walkthrough-lgad` | ATLAS HGTD | 2D | **3D**: end-cap discs → LGAD pad, gain layer, timing; control: new event |
| sc | `sc.walkthrough-its3-heavyflavour` | ALICE ITS3 | 2D | **3D**: three bent half-layers around the beam pipe, D⁰ decay, displaced vertex; control: new event |
| sc | `sc.testbeam` | DESY test beam telescope | 2D | **3D** (tier 2): 6 planes + DUT, tracks, residual inset |
| dm | `dm.xenon-tpc` | XENONnT | 2D | **3D**: TPC, PMT arrays top/bottom, S1, drift, S2, 3D position; control: ER / NR, new event |
| dm | `dm.axion-cavity` | ADMX | 2D | **3D** (tier 2): magnet, cavity, tuning rod, scan |
| dm | `dm.darkside` (new, wave 11) | DarkSide-20k (under construction, LNGS) + DarkSide-50 | — | **3D** (wave 11): membrane cryostat → steel vessel / inner veto → octagonal argon TPC with two SiPM planes (264 PDUs each); ³⁹Ar decays per drift window (air vs underground argon), S1 / drift / S2, f90 pulse-shape inset + f90 vs S1 bands, neutron capture on Gd and muon in the vetoes, DS-50 at the same scale with S2-only inset, timeline; controls: argon, new window, ER / NR, new event, neutron / muon |
| det | `det.belle2` (new, wave 12, index-only) | Belle II at SuperKEKB (KEK) — running since 2019, upgrade around 2032 | — | **3D** (wave 12): whole detector to scale with a cutaway (PXD, SVD, CDC, 16 TOP bars, ARICH, 8,736 ECL crystals, solenoid, octagonal KLM) → IP view at µm scale: beams, B flights, Δz (control: equal / KEKB / SuperKEKB beam energies; Δt inset by tag flavour) → VXD hits then zoom to the two vertices (scale bar) → CDC hits with drift circles, fitted circle → p_T → one TOP bar with photon zigzag, x–t inset with π/K patterns, ARICH rings (control: π / K) → ECL crystals by energy, KLM hits of μ and K_L → whole event with M_bc–ΔE inset (control: J/ψ K_S, K*γ, τν); New event everywhere after the first step. Geometry `_d12b-geo.ts` (Sonnet, contract `docs/research/w12-belle2-geo-contract.md`), events `_d12b-phys.ts` |
| hi | `hi.walkthrough-collider` | ALICE | 2D | **3D**: ITS / TPC / TOF barrel, Pb–Pb event, drift, TOF; control: new event, p_T cut |
| hi | `hi.walkthrough-fixed-target` | CBM | 2D | **3D**: target, MVD, STS in the dipole, forward cone, time stamps |
| hi | `hi.lamps` (new, wave 12, index-only) | LAMPS at RAON (IRIS/IBS) — built and installed, cosmic muons only, no beam (needs SCL2, not built; institute target 2035); NDA at RIKEN since 2025 | — | **3D** (wave 12): beam line → 1 T solenoid (3.0 × 2.2 × 2.25 m) with the octagonal TPC, ToF bars, NDA 15 m downstream (2 × 2 m, 8 × 20 bars, veto wall); inset E_sym vs density (soft / stiff shapes) → zoom into the target: Sn + Sn collision in fm (approach, compression, expansion) → helices in the field, electrons drift to the upstream pad plane, pads light by arrival time → tracks by species, inset dE/dx vs p/Z fills → dashed neutron paths, bars light by time of flight, veto for charged, inset speed histogram → system (¹³²Sn+¹²⁴Sn / ¹⁰⁶Sn+¹¹²Sn) and soft / stiff illustrative model change the emitted n and π⁻/π⁺, bar inset → magnet closed, cosmic muon through the TPC without field; controls: model, system, new event, new cosmic muon. Geometry `_hi12l-geo.ts` (Sonnet, contract `docs/research/w12-lamps-geo-contract.md`), events `_hi12l-phys.ts` |
| hi | `hi.kobra` (new, wave 12, index-only) | KoBRA at RAON (IRIS/IBS) — beam since 2023, user experiments since 2024; Wien filter installation not documented | — | **3D** (wave 12): F0 → D1 → F1 → D2 → F2 → Wien filter → F3 (~37 m, geometry `_hi12k-geo.ts`); 40Ar on graphite, swinger + dump, products on a nuclide chart (inset) → Bρ selection with the F1 slit (inset: products vs Bρ) → PID at F3 from Bρ, ToF, ΔE (inset Z vs A/Q fills) → 2024 ISOL ²⁵Na with same-A/Q argon and nitrogen, degrader at F1 + F2 slit → Wien-filter velocity selection of capture recoils (design) → status timeline, planned stage 2 dashed; controls: new event, Bρ, degrader, Wien filter |
| obs | `obs.event` | CMS (event display) | 2D end view | **3D** (tier 3): CMS barrel + end caps to scale, Z→μμ / missing E_T / displaced / invisible events; control: new event, show layers |
| det | `det.cloud-chamber` | Wilson / diffusion cloud chamber | 2D side view | **3D** (tier 3): chamber box, supersaturated band, tracks of α, β, μ; control: source, new track |
| sc | `sc.its3` | ALICE ITS2 → ITS3 | 2D | **3D** (tier 3): ITS2 staves vs ITS3 bent wafers around the beam pipe; control: layer peel |
| sc | `sc.cbm-silicon` | CBM MVD + STS | 2D side view | **3D** (tier 3): stations in the dipole, Λ decay, time-stamped hits from overlapping collisions; control: rate, new event |

Not in scope: results plots (exclusion curves, phase diagram, mass peak), concept figures, timelines, overview galleries.

### Tracks (wave 7, finished; Sonnet, parallel; write ONLY inside your paths)
| Track | Scenes | Also may edit |
|---|---|---|
| W7-obs | obs.event | `src/scenes/observation/event.ts` (+ new `_obs7-*.ts`), `src/i18n/en/scenes-obs.json` (own keys) |
| W7-det-a | calorimeter, rich | those two files (+ new `_d7a-*.ts`), `scenes-det-*.json` (en, own keys), `src/data/detectors.ts` |
| W7-det-b | muon, cloud-chamber | those two files (+ new `_d7b-*.ts`), `scenes-det-*.json` (en, own keys), `src/data/detectors.ts` |
| W7-sc-c | its3, cbm-silicon | those two files (+ new `_sc7c-*.ts`), `scenes-sc-*.json` (en, own keys) |
| W7-sc-a | hybrid, maps, lgad | `src/scenes/semiconductor-detectors/walkthrough-{hybrid,maps,lgad}.ts` (+ new `_sc7a-*.ts`), `scenes-sc-*.json` (en, own keys) |
| W7-sc-b | its3-heavyflavour, testbeam | those two files (+ new `_sc7b-*.ts`), `scenes-sc-*.json` (en, own keys) |
| W7-nu-a | radiochem, ibd, lartpc | those three files (+ new `_n7a-*.ts`), `scenes-nu-*.json` (en, own keys) |
| W7-nu-b | cevns, dbd-spectrum, controls for the three existing 3D scenes | those files (+ new `_n7b-*.ts`), `scenes-nu-*.json` (en, own keys) |
| W7-dm | xenon-tpc, axion-cavity | those files (+ `_dm7-*.ts`), `scenes-dm-*.json` (en) |
| W7-hi | walkthrough-collider, walkthrough-fixed-target | those files (+ `_hi7-*.ts`), `scenes-hi-*.json` (en) |
`src/data/<topic>.ts` and the json files are shared between the two tracks of a topic: small targeted Edits, re-read on
"file modified". Nobody edits `orbit.ts`, `figure-controls.ts` (ask the lead), MDX, ko/it files, widgets.
Step text that no longer matches the figure: report it (lead fixes the MDX in en, then ko/it in the translation pass).

Check: `node scripts/build.mjs .build-<track>`, `node scripts/check-content.mjs`, serve with
`node scripts/serve-static.mjs .build-<track> <port>` on your port (det-a 4601 · sc-a 4602 · sc-b 4603 · nu-a 4604 · nu-b 4605 ·
dm 4606 · hi 4607 · obs 4608 · det-b 4609 · sc-c 4610), shoot the isolated scene page (`en/lab/scenes/<id>/`) and the topic
page with `scripts/dev/shoot.mjs` light, `--dark`, `--mobile`, walking the page with ArrowDown (`?slides=1`). No git commits;
the lead reviews and commits each track. Kill only your own server; delete your build dir when done.

After the tracks: ko/it labels for the new keys (KPS glossary, `docs/i18n/kps-physics-terms-en-ko.tsv`).
