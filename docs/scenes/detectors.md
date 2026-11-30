# Detectors — scene and widget spec (content track → scene builders)

Source text: `src/content/topics/detectors/en.mdx`. State names below are the ones used in `<Step state>` and must be the `states` array of each scene module, in this order.
Constants: `src/data/detectors.ts` (`DET.*`). Accent: cyan `#5fe1ff` / white. Topic hero scene is `det.hook` (registry `heroScene`; the storyboard's `det.event-burst` is this scene).
Rules (PLAN §1.3, DIRECTION Figures): every mark is a quantity (position, momentum, energy, time, light intensity). Light emission (Cherenkov cone, scintillation flash, calorimeter light) may use additive blending; nothing else glows. Lines 1–1.5 px, particles 1.5–3 px dots. Continuous quantities (energy, deposited charge) use `interpolateViridis`/`interpolateInferno` only. Schematic plots go inside `<Figure kind="schematic">`: no data points, no error bars. Reduced motion: draw the final frame of each state, no loops.
Labels via `ctx.label(key)` in `src/i18n/en/scenes-detectors.json` (`scene.det.<name>.<key>`).

Pattern key: P1 pinned scrub, P2 sticky steps, P5 widget, P8 schematic plot reveal, P9 walkthrough, P6 gallery.

Reused shared scenes (no new work): `shared.tpc` (`drift`, `readout`), `shared.magnetic-track` (`tracks`, `fit`) — cyan theme.

---

## Scenes

### Wave 3 changes (2026-11-29, feedback D1/D3/D6)
- Layers are now `hook` · `history` · `interactions` · `measurement` · **`stack`** (new, T3) · `design`.
- `det.hook`: same states, new text (observing = interacting; pointer to the `observation` page). Wave 4 redrew the states to match: `dark` a lamp, a cup and an eye (photons lamp → cup → eye, absorbed in the eye = the record), `burst` the tracks drawn as hits with a line through them (legend: hit / track), `detector` as before.
- `measurement` ends after `BetheBloch mode="pid"`. `det.onion`, `det.signatures`, `ParticleSignatures` and `det.walkthrough-muon`
  moved to `stack`, after the new **`det.planar-stack`**. `det.onion` is now used only with `assembled`, `vertex`, `magnet`
  (other states stay in the module, unused).
- `design`: order is momentum resolution → trade-offs → trigger → simulation → **`det.sim-compare`** (new) → frontier → gallery.
  `det.trigger` is used only with `rate` (levels/streaming moved to the `signal-to-data` page). `det.simulation` is used only
  with `transport`, `digitize` (`generate` and `compare` unused: the side-by-side event displays read as a 1:1 match, feedback D6).

### `det.planar-stack` — P2, steps (built in wave 4: `src/scenes/detectors/planar-stack.ts`, labels `scenes-det-3.json`)
States: `one-block`, `tracker`, `magnet`, `ecal`, `hcal`, `identity`, `hermetic`.
Side view, beam axis horizontal: particles enter from the **left**, all moving to the right, depth increases to the right.
Six particles on six horizontal lanes (fixed order top→bottom, labelled at the left edge): electron e⁻, photon γ, muon μ⁻,
charged pion π⁺, neutron n, neutrino ν. Each enters with the same energy (~20 GeV, schematic). Charged particles: solid accent line.
Neutral particles: thin dashed `fg` line at 30 % alpha, drawn where they go even when nothing sees them (label "not seen" where
nothing records them). Hits = 2.5 px dots; energy deposits = cells coloured by deposited energy (`interpolateInferno`, avoid the near-white
end on light ground). Every element is added by sliding in (0.6 s) with a sentence-case label above it; existing elements stay.
On the right, a small text table **"what we know"**: rows = the six lanes, columns = direction · momentum and charge · energy · identity;
cells fill with ✓ (text) as each element adds the quantity. Ruler along the bottom: "not to scale".
- `one-block`: one thick grey block filling most of the depth, read out as **one channel**. e, γ, π⁺, n end in showers inside it
  (all cells the same flat colour: the block cannot tell them apart); μ exits the back with a few MIP dots; ν crosses untouched.
  A single readout "E total = …" under the block. Table: only "energy (total)" filled, for the block as a whole, not per lane.
- `tracker`: the block fades to a dashed outline labelled "later". Five thin vertical planes appear at the left ("thin tracking planes").
  Charged lanes get one hit per plane and a straight fitted line through the hits; γ, n, ν lanes leave no hits. Table: direction ✓ for e, μ, π.
- `magnet`: a faint field region over the planes with ⊙ symbols ("B out of the page"). Charged tracks become arcs: e⁻ and μ⁻ bend one
  way, π⁺ the other (charge sign); give the three different momenta so that radii differ visibly (R = p / (0.3 B), schematic scale);
  sagitta marker on one track. Table: momentum and charge ✓ for e, μ, π.
- `ecal`: a dense segmented block after the tracker ("electromagnetic calorimeter, ~25 X₀"). e and γ: compact showers that stop inside
  (cells coloured by energy). π⁺: a shower starts in it (≈ 2/3 of the time over ~1 λ_I; draw it starting) but leaks out of the back.
  μ: a few MIP dots, continues. n: mostly passes (dashed). ν: passes. Table: energy ✓ for e, γ.
- `hcal`: a thicker block ("hadron calorimeter, several λ_I", sampling look: absorber plates with thin active gaps). π⁺ and n: wide,
  irregular showers that stop inside; n's lane changes from "not seen" to a shower. μ: MIP dots, continues. Table: energy ✓ for π, n.
- `identity`: (a) the calorimeters shift right to open a gap after the tracker; a thin "speed (Cherenkov or time of flight)" layer slides in;
  each charged track gets a small cone or a time stamp mark; label "speed + momentum → mass". (b) at the far right, an "iron absorber"
  slab and two "muon chambers"; only μ reaches them, leaving hits. Table: identity ✓ for μ (muon chambers), π (speed), e and γ (track or no
  track + ECAL), n (no track + HCAL); ν row still empty.
- `hermetic`: the ν lane highlights with "?". Then the whole stack **bends around a point at the left edge** (polar morph over ~1.2 s:
  depth → radius, lane height → angle) into an end view of nested rings (tracker, speed layer, ECAL, HCAL, muon chambers), the particles
  now radiating from the centre in different directions. Arrows for the visible transverse momenta; a dashed accent2 arrow for the missing
  transverse momentum, opposite their sum, labelled "missing momentum". Table: ν row "inferred from imbalance". Reduced motion: final
  frame (end view) directly.
Labels: `e`, `gamma`, `mu`, `pi`, `n`, `nu`, `notSeen`, `block`, `eTotal`, `later`, `tracker`, `field`, `ecal`, `hcal`, `speed`, `speedMass`,
`absorber`, `muonChambers`, `missing`, `notToScale`, table headers `know`, `direction`, `momentum`, `energy`, `identity`, `inferred`.

### `det.sim-compare` — P8 inside `<Figure kind="simulated">` (built in wave 4: `src/scenes/detectors/sim-compare.ts`, labels `scenes-det-4.json`)
States: `reconstruct`, `distribution`, `tune`, `signal`.
**Pseudo-data**: the points are drawn once, with a fixed seed (`mulberry32`), by Poisson sampling of the *background-only* model; error
bars ±√N. This is the only figure on the page with points and error bars; the `<Figure kind="simulated">` badge and caption say so
("pseudo-data drawn from a model, not a measurement"). Use `plot()`; linear y axes; no legend box, label stacks directly.
- `reconstruct`: two inputs on the left, "simulated events" (a stack of small event icons, tinted accent2) and "recorded events" (tinted fg),
  both flow as dots into **one** box "same reconstruction" and out to the right into two empty histograms that begin to fill. No pairing lines
  between individual events.
- `distribution`: left panel "control sample": x = reconstructed mass of a particle pair, 70–110 GeV, 40 bins; y = events per bin.
  Simulated expectation as a stacked filled histogram (two processes: the known resonance peak at 91 GeV, Breit–Wigner Γ = 2.5 GeV convolved
  with a Gaussian resolution of 2 GeV, accent at 35 % alpha; a small smooth falling background, fg at 20 %). Pseudo-data points with error bars
  on top. In this state the simulation is **deliberately off**: energy scale −1.5 % (peak drawn at ≈ 89.6 GeV), so points and stack visibly
  disagree. Below the panel, a thin ratio strip "data / simulation" with a line at 1.
- `tune`: a horizontal parameter bar under the panel, "energy scale" from −3 % to +3 % with a marker; the marker moves from −1.5 % to 0 over
  ~1.5 s and the stacked expectation shifts with it until the peak sits on the points; the ratio strip flattens to 1 within errors. Then a
  light band around the stack ("systematic uncertainty", fg 15 %). Scrub-free: plain transition with `approach()`.
- `signal`: a second panel appears to the right, "search region": x = 150–450 GeV, 30 bins, smoothly falling background stack (same two
  colours as before, no peak). A shaded window 280–320 GeV labelled "where the effect would appear". At first the window's points are
  hidden behind a grey mask labelled "hidden until tuning is done"; the mask lifts and the pseudo-data appear (drawn from background only).
  A dashed accent2 outline shows "with the effect" (background + a Gaussian bump at 300 GeV, σ = 8 GeV, large enough to stand ~4σ above
  the background in the window). Label near the window: "data follow 'without the effect'".
All numbers are illustrative; no experiment names on the figure.
Labels: `simEvents`, `recEvents`, `sameReco`, `control`, `search`, `mass`, `events`, `ratio`, `knownPeak`, `background`, `energyScale`,
`syst`, `window`, `hidden`, `withEffect`, `withoutEffect`, `pseudoData`.

### `det.hook` — P1, mode `scrub` (topic hero)
States: `dark`, `burst`, `detector`. Text (wave 3): `dark` = what observing means (light from a cup absorbed in the eye: two things
interact, the interaction leaves a record); `burst` = a particle is seen only where it interacts, each line is drawn through those points;
`detector` = what we build depends on what we want to know. Visuals unchanged.
- `dark`: black field, a single faint dot (vertex) at the centre.
- `burst`: tracks leave the vertex. Order 10^2 curved tracks (helices in a field), track length ∝ progress; colour = momentum (viridis, stiffer = brighter); a few arcs curve opposite ways (charge sign).
- `detector`: camera pulls out; concentric detector silhouette (barrel cross-section, 5–6 rings of the onion) appears around the tracks; scale bar "~20 m". No labels beyond the scale bar.

### `det.history` — P2
States: `scintillation-screen`, `cloud-chamber`, `emulsion`, `bubble-chamber`, `wire-chamber`, `electronic`. One panel per era with a year stamp and an instrument name, same track pattern drawn in each era's style (not photographs):
- `scintillation-screen`: dark screen, isolated flashes (additive, decaying 0.5 s), counter tally.
- `cloud-chamber`: thin white fog lines, one curved (field on), fading.
- `emulsion`: a track as a chain of dark grains on a pale plate, a pion stopping and a muon leaving (kink).
- `bubble-chamber`: dense bubble tracks, spiral low-energy electrons, an interaction vertex with several tracks.
- `wire-chamber`: a grid of wires; hit wires light; reconstructed track overlaid; pulse trace in the corner.
- `electronic`: composite: pixel hits, calorimeter towers (viridis heights), muon hits, all along one track.
Quantity: the era stamp; the trace density, not a numeric claim.

### `det.cloud-chamber` — P2
States: `vapour`, `track`, `muons`. Side view of a box: cold plate at the bottom, vapour density gradient (supersaturated layer highlighted).
- `vapour`: vapour dots, cooling gradient, supersaturated layer labelled.
- `track`: one particle crosses; ions along its path; droplets nucleate and grow; the line fades over ~1 s (loop).
- `muons`: occasional straight tracks at random angles (rate ~1 per minute per hand area, accelerated and labelled "sped up") and a short thick alpha track.

### `det.matter-block` — P2
Side view of a slab of matter with one incoming particle. Scale bar in cm; for brems/shower states the slab is drawn in units of X₀ with a ruler.
States in order: `ionization`, `brems`, `photon-pe`, `photon-compton`, `photon-pair`, `em-shower`, `had-shower`, `neutral`, `cherenkov`, `scintillation`.
- `ionization`: charged track (accent) leaves ion–electron pairs along the path; spacing ∝ dE/dx at the current β (use the `BetheBloch` function); one rare large-energy delta electron.
- `brems`: an electron deflected near a nucleus emits a photon (wavy line); ruler in X₀ with markers for lead, silicon and water (`DET.X0_*`); energy fraction left after k X₀ is e^{-k}.
- `photon-pe`: low-energy photon absorbed by an atom; electron leaves; energy label E_γ − binding.
- `photon-compton`: photon scatters, loses energy (wavy line shorter in wavelength, drawn lighter), electron recoils; angle and energy relationship follow the Compton formula.
- `photon-pair`: photon of E > 1.022 MeV converts near a nucleus into e⁺e⁻ with opposite curvature in a weak field; threshold labelled.
- `em-shower`: Heitler tree; generation k has 2^k particles with energy E₀/2^k; generations stop at E_c; ruler in X₀; colour = energy per particle (inferno). Longitudinal profile bar chart underneath, shape from a gamma distribution (schematic). progress = depth.
- `had-shower`: slab in units of λ_I (λ_I ≈ 10 X₀ in iron, `DET.LAMBDA_I_IRON_CM`); an incoming hadron collides, produces charged hadrons (accent), neutral pions that decay to photon pairs (EM sub-showers in white), and a few invisible neutrons (dashed, no deposit). Irregular profile.
- `neutral`: three particles in parallel panels or sequential: neutron (nuclear collision, charged fragments), neutrino (passes through; no interaction drawn), photon already shown. Keep to neutron and neutrino.
- `cherenkov`: particle with β = 0.99 in water: wavefront circles from points along the path and their envelope = cone with half-angle θ_c = arccos(1/(nβ)); drag-free; slow particle (β < 1/n) shown dimmer with no cone. Photon sensor ring on the right with a projected ring. Light additive.
- `scintillation`: particle crosses a block; flash of photons ∝ deposited energy (of order 10⁴/MeV, `DET.SCINT_PHOTONS_PER_MEV`); photons go to a PMT/SiPM symbol and a pulse appears. Dot counts scaled, labelled "not to scale (×1/100)".

### `det.photon-regions` — P8 schematic (inside `<Figure kind="schematic">`)
State: `regions`. Plane: x = photon energy (log, 10 keV–100 GeV), y = Z (1–100). Three regions: photoelectric (lower left), Compton (middle band), pair production (right). Boundaries from the textbook crossover curves (qualitative: Compton/pair at ~5 MeV for lead, ~30 MeV for silicon; photoelectric/Compton at ~0.5 MeV in lead). Label curves directly. Mark 1.022 MeV on the x axis. Banner "approximate boundaries".

### `det.signal-chain` — P2
States: `charge`, `scintillation`, `cherenkov`, `timing`.
- `charge`: ionization electrons drift in a field to a wire; avalanche near the wire (gas); in a silicon wafer, e–h pairs drift opposite ways. Charge bar ∝ number of pairs (3.6 eV/pair; 80 pairs/µm).
- `scintillation`: flash in a crystal → light guide → PMT (photocathode, dynode chain with growing electron counts 1, 3, 9, ...; gain ~1e6) and a SiPM cell grid next to it (single cell fires).
- `cherenkov`: cone of light hits a photon-sensor plane as a ring; ring radius readout.
- `timing`: two timing layers with a particle crossing; stopwatch Δt ~ 30 ps ↔ ~ 1 cm light-travel distance scale (3 mm per 10 ps, `DET.LIGHT_CM_PER_NS`).

### `det.pmt` — P9-style 3D (inside a photomultiplier; wave 11, `src/scenes/detectors/pmt.ts`, model `_pmt-model.ts`, labels `scenes-det-pmt.json`)
Placed right after the `scintillation`/`cherenkov` `det.signal-chain` block. A 2-inch head-on tube to scale (Ø 51 mm, 110 mm glass + 10 mm pins),
flat window with the bialkali cathode (Ø 46 mm) on its inner face, funnel focusing electrode + aperture plate, 10 linear-focused dynodes
(cylindrical-section sheets, two staggered rows facing each other), anode plate, two support plates, 14 pins with leads. Rotatable everywhere.
States: `cathode`, `first`, `cascade`, `gain`.
- `cathode`: whole tube, dimension lines; photon (wavy line) → photoelectron with QE 25 % (New photon samples it; tally photons / photoelectrons).
- `first`: fan of photoelectrons from 10 cathode points converging through the aperture onto D1, one dashed path lost on the aperture plate; CE 90 % (New photon samples it; tally).
- `cascade`: near-2D side view of the chain; the bunch hops D1 → … → D10 → anode at 0.45 s per stage, ≤ 60 electrons drawn per bunch, true counts per dynode in the HUD (δ = 4 → 4¹⁰ ≈ 1.0 × 10⁶). New photon: stage-by-stage Poisson (seeded), count vs average, spread √(1/(δ−1)) ≈ 58 %.
- `gain`: oblique view, all bunches frozen half-way; HV slider 700–1400 V, equal division over 11 gaps, δ = 4 (V/1000 V)^0.75, G = δ¹⁰ ∝ V^7.5 (+10 % HV ≈ ×2); 2D inset log G vs HV.
Reduced motion: every hop drawn as a path with its bunch half-way; no animation.

### `det.walkthrough-calorimeter` — P9 (crystal ECAL; cyan)
Cross-section of one crystal (long axis horizontal, 25 X₀ ruler, `DET.X0_PBWO4_CM`) next to a 3×3 crystal front view.
States: `goal`, `shower`, `light`, `photosensor`, `sum`, `containment`.
- `goal`: incoming electron, crystal outline, "stop it completely".
- `shower`: shower tree inside the crystal; energy-per-particle colouring; depth ruler to 25 X₀.
- `light`: scintillation photons from the charged particles (additive), density ∝ local energy deposit.
- `photosensor`: sensor at the rear; photon → pulse; Moliere radius circle (2 cm) on the front view with 90 % containment.
- `sum`: nine towers coloured by deposited energy (viridis); sum label E; centroid marker.
- `containment`: two showers, 10 GeV and 100 GeV: relative width of the Poisson fluctuation ∝ 1/√N shown as a narrower distribution for 100 GeV.

### `det.energy-resolution` — P8 schematic (inside `<Figure kind="schematic">`)
States: `stochastic`, `noise`, `constant`, `sum`. Axes: x = E (log, 0.1–1000 GeV), y = σ/E (log). Curves: a/√E (slope −1/2), c/E (slope −1), constant b (flat), and their quadrature sum (accent). Each state reveals one curve. Parameters qualitative: a = 3 %, b = 0.5 %, c = 0.2 GeV (labelled "illustrative"). No numbers on the y axis other than "0.1 %", "1 %", "10 %".

### `det.walkthrough-rich` — P9 (LHCb RICH; cyan)
Side view: track along z through a radiator, a spherical mirror, a photon-detector plane tilted aside.
States: `goal`, `cone`, `ring`, `radius`, `focus`.
- `goal`: two tracks, same momentum, labelled π and K, indistinguishable in the tracker.
- `cone`: radiator with n (aerogel / gas; label n − 1 ~ 1e-3 for gas) and the Cherenkov cone for β values; rays at θ_c.
- `ring`: mirror focuses the cone onto a ring on the detector plane; emission-point independence shown by emitting from three points (all rays land on the same circle).
- `radius`: ring radii for π and K at the same p (K smaller); formula cos θ_c = 1/(nβ) with the plot θ_c(p) for π, K, p (schematic, from the formula, saturating at arccos(1/n)).
- `focus`: two radiators with different n on the same momentum axis; thresholds (β > 1/n) as vertical marks.

### `det.onion` — P1 pinned, steps (state change + exploded/assembled morph)
States: `assembled`, `vertex`, `tracker`, `ecal`, `hcal`, `magnet`, `muon`. Wave 3: the MDX uses only `assembled`, `vertex`, `magnet`,
right after `det.planar-stack` `hermetic`; `assembled` should look like the end frame of that morph (same ring order) so the hand-off reads as
"the flat stack, wrapped".
End view and side view of a barrel detector with concentric layers: beam pipe, vertex detector, tracker, electromagnetic calorimeter, hadron calorimeter, magnet, muon system.
- `assembled`: all layers drawn together, scale bar "~20 m".
- each later state highlights one layer (the scene explodes progressively as steps advance): layer pulls out radially, name and role appear (role keywords: "where it started", "charge and momentum", "energy of e and γ", "energy of hadrons", "bend", "muons only"). Highlight uses accent, others fade to 20 %.
Quantity: relative radii (schematic, not drawn to scale; ruler marked "not to scale").

### `det.signatures` — P2 (and used by the `ParticleSignatures` widget for per-particle drawing)
States: `photon`, `electron`, `muon`, `charged-hadron`, `neutral-hadron`, `neutrino`.
End view of the onion (from `det.onion`, dimmed). Per state one particle leaves a signature:
- `photon`: no track; ECAL shower (energy colour).
- `electron`: curved track, ECAL shower with deposit ∝ momentum.
- `muon`: curved track; small deposits (MIP) in ECAL and HCAL; hits in the muon system; the track continues beyond.
- `charged-hadron`: curved track; small deposit in ECAL; larger shower in HCAL.
- `neutral-hadron`: no track; HCAL shower (an ECAL start is optional).
- `neutrino`: nothing; a small arrow of missing transverse momentum drawn from the vertex opposite the visible momentum.
Each state shows the layers lit as a small table of ✓ per layer (text, not colour only).

### `det.walkthrough-muon` — P9 (ATLAS muon spectrometer; cyan)
Cross-section of a tube chamber, with a toroidal field arrow.
States: `goal`, `drift-tube`, `circles`, `fit`, `muon-trick`.
- `goal`: muon arrow entering from the left through absorber rectangles (the calorimeters) into the outer chambers.
- `drift-tube`: one tube close-up; ionization electrons drift to the central wire; arrival time stamp.
- `circles`: circles around each wire with radius = v_d × t (v_d from `DET.DRIFT_VELOCITY_GAS_CM_US`); the track tangent to all circles.
- `fit`: tangent line + curvature across three chamber stations (sagitta shown).
- `muon-trick`: other particles (e, γ, hadron) drawn stopping in the absorber; only the muon reaches the chambers.

### `det.trigger` — P2
States: `rate`, `levels`, `streaming`. Wave 3: the MDX uses only `rate` (the rest of the trigger story lives on `signal-to-data`).
- `rate`: time axis with 40 MHz bunch crossings as ticks (density-scaled; labelled), counter "40 MHz → ~kHz" (`DET.LHC_BUNCH_CROSSING_HZ`, `DET.STORED_EVENTS_HZ`).
- `levels`: funnel: 40 MHz → Level 1 (~100 kHz, `DET.L1_ACCEPT_HZ`, "microseconds") → software (~kHz); events as dots filtering; rejected dots fall away.
- `streaming`: no funnel; all hits time-stamped flow to a buffer and are sorted by time into collisions.

### `det.momentum-resolution` — P8 schematic (inside `<Figure kind="schematic">`)
States: `terms`, `lever-arm`. Axes: x = p_T (log, 0.1–1000 GeV/c), y = σ(p_T)/p_T (log). Curves: multiple-scattering term (flat), curvature term (∝ p_T), quadrature sum with a minimum. `lever-arm`: second curve set with a tracker twice as large (the curvature term lower by 4×) as a faint overlay. Labelled "illustrative".

### `det.tradeoffs` — P2
States: `material`, `readout`, `radiation`.
- `material`: a silicon layer drawn at several thicknesses, signal bar (∝ thickness) vs scattering cone (∝ √thickness).
- `readout`: triangle of power, speed and material (cooling): three sliders not required; static diagram with arrows.
- `radiation`: dose map (radius²) with the detector layers placed; damage markers on the innermost.

### `det.simulation` — P2
States: `generate`, `transport`, `digitize`, `compare`.
- `generate`: vertex with particle arrows from a generator.
- `transport`: random walk of each particle through the detector geometry, interactions drawn as in `det.matter-block`.
- `digitize`: energy deposits → signal pulses with noise → threshold line.
- `compare`: two event displays side by side (labelled "simulated" and "recorded"), no real data: both drawn from the same random generator with different seeds; labelled "illustration". **Unused since wave 3** (replaced by `det.sim-compare`).
Wave 3: the MDX uses `transport` and `digitize` only; `transport` must show physical helices (W3-det-fix).

### `det.frontier` — P2
States: `timing4d`, `ml`, `next`.
- `timing4d`: two vertices overlapped in space but separated in time; a timing layer separates them (point cloud with a colour = arrival time).
- `ml`: tracks drawn as hits; a network arrow selects the true tracks from combinatorial hits.
- `next`: timeline "now · 2030 · later" with words "as of 2025" (no exact dates beyond what the text states).

Gallery (P6): text-only, five items (tracker, calorimeter, particle identification, muon system, trigger and data acquisition).

---

## Widgets (P5) — `src/components/widgets/<Name>.svelte`, props `lang` plus those listed

### `BetheBloch` (exists)
Used as `<Widget name="BetheBloch" />` (general mode) in `interactions` and `<Widget name="BetheBloch" mode="pid" />` in `measurement`. Nothing new to build.

### `TrackCurvature` (new)
- Input: slider B (0.5–4 T), slider p_T (0.1–1000 GeV/c, log), particle charge sign toggle (±1).
- Model: R = p_T / (0.3 B) (m); helix in the transverse plane inside a circular tracker of radius 1.2 m (a track exits if 2R is less than its path); sagitta over the tracker radius s = L²/(8R) with L = 1 m; relative resolution readout σ(p)/p ∝ p (schematic constant: 1e-4 per GeV at B = 4 T, scaled ∝ 1/B), displayed as "≈".
- Output: top view with the track, its circle (dashed), sagitta marker; readouts R, sagitta, bend direction ("positive charge turns clockwise with B out of the page" as stated by the sign convention shown in the figure), and a warning line "nearly straight: hard to measure" when s < 1 mm.

### `ParticleSignatures` (new, with quiz mode)
- Input: select a particle (photon, electron, muon, charged hadron, neutral hadron, neutrino) and an energy slider (1–100 GeV, log).
- Model: per-layer deposit table from qualitative rules (see `det.signatures`): track present Y/N, ECAL deposit fraction (e, γ: 1.0; μ: MIP; charged hadron: ~0.3 + noise; neutral hadron: ~0.3 + noise), HCAL fraction (hadrons ~0.7, others 0), muon system hit Y/N, missing momentum arrow. Random fluctuation ~ 1/√E. Not quantitative: label "qualitative".
- Output: onion end view with the signature drawn (reuse `det.signatures` drawing code in `src/scenes/detectors/_onion.ts`), plus a text table of layers lit.
- Quiz mode (`mode="quiz"` or a toggle): a signature is shown with the particle hidden; four-choice answer; feedback names the distinguishing layer; score only for the session. Neutral hadron versus neutrino and electron versus photon are the standard pairs to confuse (track or no track).

---

## Primer (new in this track)

`scintillation` — `src/content/primers/scintillation/en.mdx`, no figure (optional later: `det.signal-chain` state `scintillation`). Origin `detectors#interactions` per connections.yaml (the page text covers it in `measurement`; the registry's origin is a layer anchor only).
