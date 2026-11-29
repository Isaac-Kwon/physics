# Neutrinos — scene and widget spec (Track G → scene builders; wave 3 additions at the end)

Source text: `src/content/topics/neutrinos/en.mdx`. State names below are the ones used in `<Step state>` and must be the `states` array of each scene module, in this order.
Constants: `src/data/neutrinos.ts` (`NU.*`, `NU_EXPERIMENTS`). Accent: Cherenkov blue `#3d7bff` / `#9fc0ff` (`ctx.theme.accent`, `accent2`).
Rules (PLAN §1.3, DIRECTION Figures): every mark is a quantity (position, energy, time, probability). No ambient drift. Light emission (Cherenkov, scintillation) may use additive blending; nothing else glows. Schematic plots are labelled by `<Figure kind="schematic">` — no measured points or error bars. Reduced motion: draw the final frame of each state, no loops. Neutrinos themselves are drawn as thin dashed lines (they leave no trace); only what they cause is bright.

Pattern key: P1 pinned scrub, P2 sticky steps, P5 widget, P8 schematic plot reveal, P9 walkthrough.

Colour conventions: neutrino path = `fg` dashed at 50% alpha; charged lepton / track = accent; light = accent2 (additive); electrons (ionization) = `fg` dots; flavour colours (electron / muon / tau) = three viridis samples (0.15, 0.5, 0.85), always also labelled with text.

---

## Scenes

### `nu.hook` — P1, mode `scrub` (registered as topic hero `heroScene`)
States: `dark`, `sun`, `through-earth`, `thumbnail`.
- `dark`: black; very faint dashed lines cross the frame, density ∝ the real flux ratio is impossible, so draw ~200 thin lines (document "not to scale").
- `sun`: a small disc at left (Sun) with lines fanning out toward the right edge; label "Sun, 8 light-minutes" (1.5×10¹¹ m).
- `through-earth`: a disc (Earth) in the middle; the lines pass through it unchanged; label "12,700 km of rock".
- `thumbnail`: zoom to a 1 cm² square (a thumbnail outline); lines cross it. Counter ticking ≈ 6×10¹⁰ s⁻¹ (`NU.SOLAR_FLUX_CM2_S`). progress = zoom.

### `nu.beta-decay` — P2
States: `missing-energy`, `neutrino`.
- `missing-energy`: a nucleus emits an electron (dot); beside it a spectrum sketch: a continuous electron energy distribution up to the endpoint, with a sharp line (what two-body decay would give) shown dashed for contrast. Label "energy seems to vanish".
- `neutrino`: a dashed line is added leaving with the electron; the energy bars of the electron and neutrino sum to the endpoint. Label "second particle carries the rest".

### `nu.flavours` — P2
States: `three`, `neutral`.
- `three`: three pairs: (νₑ, e), (ν_μ, μ), (ν_τ, τ), with relative charged-lepton masses to a log scale (0.511 MeV, 106 MeV, 1777 MeV).
- `neutral`: a neutrino dashed line passes through a drawn atom (nucleus + electron cloud) with the label "no charge, no colour: only the weak force"; log mass bar: neutrino below 1 eV vs electron 511 000 eV (label "less than a millionth", `NU.M_NU_KATRIN_EV`).

### `nu.oscillation` — P2 (+ Figure for `probability-plot`; widget `Oscillation` is separate)
States: `produce`, `fly`, `detect`, `probability-plot`, `solar-deficit`.
- `produce`: source at left emits a wave packet drawn as a colour bar of three flavour fractions (100% νₑ).
- `fly`: the same bar travels right; fractions evolve with P = sin²2θ sin²(1.27 Δm² L/E) using round values (θ, Δm² from `NU.DM2_ATM_EV2`, `NU.SIN2_2THETA_ATM`); progress/time loops with a distance axis in km/GeV.
- `detect`: detector at right; the bar freezes at a chosen L/E; bar lengths = probabilities.
- `probability-plot` (schematic): survival probability P(ν_μ→ν_μ) vs L/E (km/GeV, 0–1500, linear), curve 1 − sin²2θ sin²(1.27 Δm² L/E). Mark the first minimum at ≈ 500 km/GeV. Axis ticks 0, 1.
- `solar-deficit`: a bar "expected 1.0" and a bar "Homestake ≈ 0.33"; then a second bar pair "SNO: all flavours = expected". Qualitative fractions only, label them "about a third".

### `nu.sources` — P2 (+ Figure for `overview`)
States: `cosmic-background`, `geo-reactor`, `sun`, `supernova`, `atmosphere`, `accelerator`, `astro`, `overview`.
Layout: horizontal logarithmic energy axis from 10⁻⁴ eV to 10²¹ eV (ticks at meV, eV, keV, MeV, GeV, TeV, PeV, EeV). Each state highlights one source's band and dims the rest; `overview` shows all, positions approximate, no vertical meaning.
- `cosmic-background`: band near 10⁻⁴ eV, label "relic, undetected".
- `geo-reactor`: bands 0.1–10 MeV for geo and reactor (two labelled bands).
- `sun`: pp (< 0.42 MeV) and ⁸B (up to ~15 MeV) bands.
- `supernova`: band ~10–50 MeV, with "SN 1987A".
- `atmosphere`: band 0.1 GeV – 10 TeV (declining).
- `accelerator`: band ~0.1 – 30 GeV.
- `astro`: band 10 TeV – >100 PeV, with a marker at 220 PeV "KM3-230213A" (`NU.KM3_EVENT_PEV`).

### `nu.interactions` — P2
States: `cc`, `nc`, `targets`, `cross-section`.
- `cc`: ν_μ + nucleus → μ + hadrons; ν_e → e. A W line is drawn between; charged lepton bright.
- `nc`: ν → ν with a Z line; a nucleus recoils; outgoing ν dashed.
- `targets`: three small panels: ν–e elastic, ν̄ + p → e⁺ + n, ν–nucleus coherent recoil. Each labelled with its detector's name from the page (no more).
- `cross-section`: a bar of "mean free path" in lead: ~1 light-year (label "about a light-year of lead", order of magnitude), against the Sun's radius (7×10⁸ m) for comparison. Quantities: `NU.XSEC_GEV_CM2`.

### `nu.site` — P2
States: `surface-background`.
- a cross-section of rock with depth axis (0–2 km); a rate bar of cosmic muons falling with depth (schematic, log). Label "muon rate drops by a factor ~10⁶ at 1 km" — keep as "about a million" only if a real source is attached; otherwise show unlabelled decline.

### `nu.radiochem` — P9
States: `tank`, `capture`, `extract`, `count`, `rate`, `needle`.
- `tank`: cutaway of a rock layer with a tank (600 t, `NU.HOMESTAKE_MASS_T`), depth label 1.5 km.
- `capture`: inside, one Cl-37 nucleus changing into Ar-37 (a coloured atom); a neutrino dashed line arriving. Counter "≈ 1 atom per couple of days".
- `extract`: helium bubbles carry argon atoms (coloured dots) to a trap; atoms in the trap count up.
- `count`: a small counter with Ar-37 decays as clicks (event strip) over time; half-life 35 d label.
- `rate`: a tally "N atoms" vs a "prediction" bar; the measured is about a third (qualitative).
- `needle`: a grid of ~10³⁰ chlorine atoms (grey dots, hugely subsampled) with ~30 coloured argon atoms highlighted; label "30 among 10³⁰".

### `nu.water-cherenkov` — P9 (widget `RingClassifier` mounted after the walkthrough)
States: `tank`, `interaction`, `cone`, `ring`, `reconstruct`, `ring-sharpness`.
- `tank`: cylinder cutaway (Super-K, 50 kt, depth 1 km) with PMT dots on the wall.
- `interaction`: neutrino dashed line, a vertex, a charged lepton line leaving (labelled μ or e).
- `cone`: the particle path with a light cone, half-angle 42° (`NU.CHERENKOV_ANGLE_WATER_DEG`); label "light slower than the particle".
- `ring`: unrolled wall (a rectangle with a barrel unwrapped) with a ring of lit PMT dots. progress: ring grows with time.
- `reconstruct`: ring centre → direction arrow, brightness → energy bar, edge → identity tag.
- `ring-sharpness`: two rings side by side: μ-like sharp (narrow band), e-like fuzzy (broad band built from several overlapping cones from shower particles).

### `nu.ibd` — P9 (widget `IbdCoincidence` mounted after the walkthrough)
States: `reactor`, `inverse-beta`, `prompt`, `delayed`, `energy`, `coincidence`.
- `reactor`: reactor on the left, the 20 kt sphere on the right (50 km, `NU.JUNO_BASELINE_KM`), then cutaway to the sphere with PMT dots.
- `inverse-beta`: ν̄ₑ + p → e⁺ + n; two outgoing tracks from a vertex.
- `prompt`: positron stops and annihilates; flash 1 at the vertex; a timeline strip at the bottom shows pulse 1 at t = 0.
- `delayed`: neutron wanders (random walk of ≤ a few tens of cm), captured; flash 2; pulse 2 on the timeline at ≈ 200 µs (`NU.IBD_DELAY_US`). Label 2.2 MeV γ.
- `energy`: pulse-height histogram of prompt flashes (schematic, reactor-like shape with a falling tail above 1.8 MeV); inset arrow "E_ν ≈ E_prompt + 0.8 MeV".
- `coincidence`: timeline with many random single flashes (grey) and one correlated pair (accent) within a window box; the window box is highlighted.

### `nu.lartpc` — P9 (shares drawing helpers with `shared.tpc`; liquid-argon variant, blue theme)
States: `argon`, `ionize`, `drift`, `wires`, `event`, `purity`.
- `argon`: map-style line from Fermilab to South Dakota (1300 km, `NU.DUNE_BASELINE_KM`), then a cutaway of the tank.
- `ionize`: neutrino vertex in the argon; muon (long straight track), proton (short, thick), pion; ionization electrons as dots along each track, dot area ∝ charge (denser along the proton).
- `drift`: electrons drift sideways toward the wire plane at constant speed (drift field arrow); x = x_plane − v_d·t.
- `wires`: two wire planes at ±60° plus a collection plane; each plane records a 2D (wire, time) image; three small panels.
- `event`: reconstructed 3D picture with tracks coloured by dE/dx (inferno) and labelled μ, p, π.
- `purity`: a drifting electron lost to an impurity (a dot "O₂" captures it); a plot of surviving charge vs drift distance with two purities (exponential, label "cleaner argon, longer drift", `NU.LAR_PURITY_PPB`).

### `nu.neutrino-telescope` — P9
States: `lattice`, `muon`, `timing`, `direction`, `earth-shield`.
- `lattice`: side view of the ice: 86 strings (draw ≈ 15 for clarity, label "86 strings × 60 sensors"), depth axis 1.45–2.45 km (`NU.ICECUBE_DEPTH_KM`).
- `muon`: an upward muon line crossing the lattice, Cherenkov cone along it (42° in ice, ≈ 41°), sensors lit as the cone passes.
- `timing`: sensors coloured by arrival time (viridis, early → late); progress sweeps time.
- `direction`: a straight line fit through the earliest-to-latest sequence; the arrow gives the direction; sensor size ∝ light → energy bar.
- `earth-shield`: globe-free diagram: the detector below the surface with muons from above (grey, stopped by nothing) vs muons from below (accent) that have traversed the Earth; "Earth shields from the other side" label.

### `nu.cevns` — P9
States: `goal`, `target`, `coherent`, `recoil`, `rate`, `fog`.
- `goal`: timeline 1974 (prediction) → 2017 (observation) with the SNS building.
- `target`: pulsed source (a short pulse strip, microsecond scale) at 20 m from a small crystal (`NU.COHERENT_BASELINE_M`).
- `coherent`: a nucleus drawn as a ball of neutrons and protons; a neutrino wave with wavelength larger than the ball; all neutrons shown pushing in phase; text "∝ N²".
- `recoil`: the nucleus moves a tiny distance; energy bar "a few keV" (`NU.CEVNS_RECOIL_KEV`) next to a MeV bar (ratio visible), the crystal emits a handful of photons (dots).
- `rate`: histogram of recoil energies with a steeply falling spectrum above a threshold line (schematic).
- `fog`: a recoil-energy axis with a dark-matter-like recoil band and the solar-neutrino recoil band overlapping; label "the neutrino fog" (schematic, no numbers).

### `nu.frontier` — P2
States: `mass-ordering`, `cp`, `absolute-mass`, `majorana`, `cosmic`, `snews`.
- `mass-ordering`: two stacks of three mass levels: normal (ν₁ < ν₂ < ν₃, gap ν₃ large) and inverted (ν₃ lowest); flavour compositions shown as stacked colour bars per level (qualitative). Label "which is it?".
- `cp`: ν and ν̄ probability curves vs L/E, slightly different; label "difference = CP violation?" (schematic).
- `absolute-mass`: a log eV axis: oscillation-implied minimum 0.06 eV, KATRIN limit at 0.45 eV (`NU.M_NU_KATRIN_EV`), electron mass off-scale; the allowed window shaded.
- `majorana`: a neutrino and an antineutrino drawn as one particle with two helicities vs two separate particles (two panels); labels "Dirac" and "Majorana".
- `cosmic`: sky map outline (Mollweide ellipse) with a few labelled markers (TXS 0506+056, NGC 1068, Galactic plane band, KM3-230213A as "position not shown"); schematic, positions approximate.
- `snews`: timeline: neutrinos at t = 0, light hours later (log or broken axis); alert icon at ~minutes.

### `nu.dbd-spectrum` — P9 (reduced version) and used by widget `DbdSpectrum`
States: `decay`, `source-detector`, `sum-energy`, `spectrum`, `resolution`.
- `decay`: two panels: ordinary decay (nucleus → daughter + 2e⁻ + 2ν̄), neutrinoless (nucleus → daughter + 2e⁻). Majorana line labelled on the second.
- `source-detector`: a germanium crystal cutaway; the decaying atom inside; electrons stopping in the crystal (short tracks, charge cloud).
- `sum-energy`: bars: electron₁ + electron₂ energies; ordinary decay splits remaining energy with neutrinos (varies), neutrinoless always sums to Q (`NU.DBD_Q_GE76_MEV`).
- `spectrum`: histogram of the sum energy: continuous bump ending at Q; a narrow peak at Q for neutrinoless. Both shapes from textbook-style formulas (ordinary ∝ x⁵-like phase space, schematic); label "schematic" via Figure/widget.
- `resolution`: same, with the peak broadened (Gaussian) at three resolutions and the bump overlapping; progress sweeps resolution from sharp to blurred.

---

## Wave 3 additions (reader feedback N1, N4, N5 — `docs/FEEDBACK.md`)

Text changes (no new states needed): `nu.frontier` steps `mass-ordering`, `cp`, `absolute-mass` were shortened to the
question only. The experiments moved to `nu.setups`. `absolute-mass` now also quotes the cosmological limit (DESI + CMB
2025, Σm < ~0.07 eV). The figure can stay as is, but in wave 4 add a third marker "cosmology, Σm ≲ 0.07 eV (model-dependent)"
on its eV axis. The Super-K (`nu.water-cherenkov` `tank`) and IceCube (`nu.neutrino-telescope` `lattice`) steps now say
"Drag the figure to turn…". That depends on W3-nu-3d making them rotatable (`src/scenes/shared/orbit.ts`).

N5 (sterile neutrinos) is text only: a `<Deeper>` "A fourth, sterile neutrino?" after `nu.setups`. The dotted
"sterile?" diagonal in `nu.setups` `l-over-e` is the only figure hook.

Both new scenes are new modules for wave 4. Until then they render as labelled placeholders. Both must export
`lightReady: true` and follow the light/dark contract in `docs/BUILD.md`. Labels go in a new
`src/i18n/en/scenes-nu-3.json` (`scene.nu.setups.*`, `scene.nu.bolometer-3d.*`). Isotopes and symbols in labels
(¹⁰⁰Mo, Q_ββ, ν̄ₑ, Δm²₃₁, L/E) use `mathLabel` from `src/scenes/shared/math-label.ts` or real Unicode sub/superscripts,
never ASCII like "Q_bb" or "dm2".

### `nu.setups` — P2, 2D Canvas, `lightReady`
States, in order: `reactor`, `beam`, `atmospheric`, `l-over-e`, `telescope`, `cevns`, `tritium`, `double-beta`.

The point: every experiment is the answer to one question, and the question fixes **source → distance → detector**.
One common schematic is redrawn for each setup, so the reader compares like with like. One state is one slide. No
sub-steps.

**Common layout (all states except `l-over-e`)**
- *Setup strip* (upper ~55% of the panel): source glyph at the left, detector glyph at the right, the neutrino path
  between them as a dashed `fg` line at 50% alpha. The strip's drawn length is fixed. The real distance is shown
  underneath, on a **logarithmic distance axis** from 1 m to 10²⁶ m. Ticks: 1 m, 1 km, 1000 km, "Earth" 1.27×10⁷ m,
  "Sun" 1.5×10¹¹ m, "1 light-year" 9.5×10¹⁵ m, "1 billion light-years" 9.5×10²⁴ m. A marker (accent) sits at the
  experiment's baseline and slides between states with `approach()` (0.8 s).
- On state entry one neutrino dash runs once from source to detector (0.8 s). It encodes the direction of travel.
  No loop.
- *Target-mass bar* at the right edge: a vertical log axis from 1 kg to 1 Gt. The bar's height is the detector's target mass.
  Values: COHERENT CsI 14.6 kg · CUPID ≈ 450 kg of crystals · JUNO 20 kt · Super-K 50 kt (22.5 kt fiducial, drawn as an
  inner tick) · DUNE far detector ≈ 70 kt total liquid argon (4 × 17 kt) · IceCube ≈ 1 Gt (1 km³ of ice). The bar is hidden
  for KATRIN (no neutrino target).
- *Measurement inset* (lower ~40%): one small schematic plot of **what this setup actually measures**. Use `plot()` axes.
  Curves come from the formulas given below, with round parameters from `NU.*`. No data points.
- Colour: source glyph `fg`. Detector glyph and baseline marker `accent`. Inset curves `accent` (signal) and `accent2` or
  `fg` dashed (comparison). Background components `fg` at 35% alpha.

**Per state**
- `reactor` (JUNO). Source: a reactor building (dome) labelled "two nuclear power plants". Detector: a sphere with PMT dots,
  "20 kt liquid scintillator". Baseline 52.5 km (`NU.JUNO_BASELINE_KM`). Signal tag "ν̄ₑ + p → e⁺ + n (IBD)".
  Inset: survival probability P(ν̄ₑ→ν̄ₑ) against E_ν from 1.8 to 8 MeV at L = 52.5 km, with the three-flavour vacuum
  formula P = 1 − cos⁴θ₁₃ sin²2θ₁₂ sin²Δ₂₁ − sin²2θ₁₃ (cos²θ₁₂ sin²Δ₃₁ + sin²θ₁₂ sin²Δ₃₂), Δᵢⱼ = 1.267 Δm²ᵢⱼ L/E.
  Draw two curves: normal ordering (accent, solid) and inverted (accent2, dashed), with the same |Δm²| of the larger
  splitting. Labels "slow dip: solar Δm²₂₁", "fast ripples: Δm²₃₁ (shift with the ordering)". Optionally multiply by a
  schematic reactor-flux × cross-section shape, peaking near 4 MeV, so the inset reads as an expected spectrum.
- `beam` (T2K / NOvA / DUNE). Source: proton accelerator → target → decay pipe (three linked boxes), "ν_μ beam, ~1 GeV".
  Detector: a **near detector** (small box at ~300 m, its own marker on the distance axis in `fg`) and a **far detector**.
  The far-detector marker cycles through 295 km (T2K), 810 km (NOvA), 1300 km (DUNE): three ticks with names, the active
  marker at 1300 km. Signal tag "ν_μ → νₑ appearance; ν and ν̄ compared". Inset: P(ν_μ→νₑ) and P(ν̄_μ→ν̄ₑ) against E
  (0.5–5 GeV) at L = 1300 km. Use the standard first-order formula with matter effects (Cervera et al. 2000 / Freund 2001,
  constant density 2.8 g/cm³). Curves: ν (accent) and ν̄ (accent2) for δ_CP = −90°, and both for δ_CP = 0 thin in `fg` 40%.
  Label "the gap = CP violation (plus matter)".
- `atmospheric` (Super-Kamiokande). Source: an arc of Earth's surface with the atmosphere as a thin shell. Cosmic-ray
  arrows hit it from above and from the far side. Detector: a cylinder, "50 kt water". **Two** markers on the distance axis:
  15 km ("from above") and 12,700 km ("from below"), joined by a bracket "every distance at once". Inset: number of
  μ-like events against cos(zenith) from −1 (up-going) to +1 (down-going). Draw "no oscillation" as a dashed flat-ish line
  and "with oscillation" (accent) dropping to about half for cos θ < 0: average of 1 − sin²2θ₂₃ sin²(1.27 Δm²₃₁ L/E) over
  1–10 GeV, with L(θ) from the Earth's chord plus 15 km. Footnote "Super-K 1998: about half of the up-going ν_μ missing".
- `l-over-e` (summary; the strip and mass bar fade out, the inset grows to the full panel). Log–log plot: x = neutrino
  energy (1 MeV – 1 TeV), y = baseline (10 m – 2×10⁴ km). Three diagonal bands, each the first oscillation maximum
  L/E = π / (2·1.267·Δm²):
  Δm²₃₁ = 2.5×10⁻³ eV² → ≈ 500 km/GeV (solid band, accent, label "large Δm²");
  Δm²₂₁ = 7.5×10⁻⁵ eV² → ≈ 16,500 km/GeV (solid band, accent2, label "small Δm²");
  Δm² ≈ 1 eV² → ≈ 1.2 km/GeV (dotted, `fg`, label "a sterile neutrino?").
  Experiments are small labelled boxes spanning their energy range: Daya Bay / RENO (1.5 km, 2–8 MeV), JUNO (52.5 km,
  2–8 MeV), T2K (295 km, 0.3–1.2 GeV), NOvA (810 km, 1–3 GeV), DUNE (1300 km, 0.5–5 GeV), atmospheric (a large box
  15–12,700 km × 0.1–100 GeV), IceCube DeepCore (12,700 km, 10–100 GeV), LSND (30 m, 20–53 MeV), MiniBooNE (540 m,
  0.2–1.2 GeV), COHERENT (20 m, 10–50 MeV, `fg`: it tests scattering, not oscillation). Boxes on a band brighten in turn
  (0.3 s stagger). This replaces any legend.
- `telescope` (IceCube). Source: a distant galaxy with a jet (blazar), "TXS 0506+056, ~4 billion light-years". Detector:
  a cube lattice in ice, "1 km³". Baseline marker at ~4×10²⁵ m. Inset: a small sky circle with a source marker and a
  reconstructed-direction circle of 1° radius (to scale with the circle drawn at, e.g., 20° field of view). Below it a log
  energy axis 1 TeV – 10 PeV with the event energy (~290 TeV for IceCube-170922A). Label "measured: direction, energy".
- `cevns` (COHERENT). Source: Spallation Neutron Source (linac box + mercury target), "pulsed, 60 Hz". Detector: a small
  shielded crystal, "14.6 kg CsI". Baseline 19.3 m (`NU.COHERENT_BASELINE_M`). Inset: time strip 0–12 µs after the proton
  pulse. Prompt ν_μ arrive within the ~1 µs pulse; delayed νₑ and ν̄_μ follow the muon decay, an exponential with
  τ = 2.2 µs. Draw the expected arrival-time density as a filled curve (accent). Beside it, a grey "beam-off" window of the
  same length, where only background lives. Label "between pulses: measure the background".
- `tritium` (KATRIN). Source: a horizontal tube "tritium gas", with one decay drawn: an electron (accent) leaves along
  the beamline, and a neutrino (dashed `fg`) leaves *sideways and off the strip* with the label "not detected". Detector: the
  spectrometer drawn as the elongated vessel (10 m × 23 m, proportions kept), then a small "electron counter". The distance
  axis shows the 70 m beamline. Inset: the electron spectrum's last 40 eV below E₀ = 18.6 keV, with the shape
  ∝ (E₀ − E)·√((E₀ − E)² − m²) for m = 0 (fg dashed) and m = 1 eV (accent, labelled "exaggerated: m = 1 eV"). A vertical
  line qU marks the filter threshold, with a shaded "counted" region above it.
- `double-beta` (0νββ). Source and detector glyphs slide together and merge into one crystal. The distance marker moves
  off the left end of the axis to a label "0: inside the detector". Inset: a common energy axis 1.5–3.5 MeV with Q-value
  ticks of the isotopes on the page: ⁷⁶Ge 2039 keV, ¹³⁶Xe 2458 keV, ¹³⁰Te 2527 keV, ¹⁰⁰Mo 3034 keV. Add a grey vertical
  line at 2615 keV, "²⁰⁸Tl γ, strongest natural line". Each Q tick carries its experiment's name (LEGEND, KamLAND-Zen,
  CUORE, CUPID / AMoRE). This prepares `nu.bolometer-3d` `spectrum`.

Reduced motion: final frame of each state. No dash run, no marker slide.

### `nu.bolometer-3d` — P9, three.js (`createThreeView`) + `orbit.ts`, `lightReady`
States, in order: `tower`, `crystal`, `event`, `spectrum`, `light-heat`.

Rotatable by drag, like the IceCube and Super-K figures. Use `createOrbit` from `src/scenes/shared/orbit.ts`. Each state
calls `orbit.goTo(pose)`. The one gentle auto-rotate allowed by `orbit.ts` stops on the first drag. Text anchored to 3D
points uses `createHud`. 2D plots (`spectrum`, `light-heat`) are drawn on a Canvas2D overlay with `plot()`. When a plot is
on, the 3D view dims to 30% and stays rotatable behind it. Geometry follows **CUPID's baseline**, which is published in
detail. One HUD line says so: "Geometry: CUPID baseline. AMoRE-II uses similar towers, about 100 kg of ¹⁰⁰Mo."

- `tower`. The cryostat drawn as six nested, thin, semi-transparent cylinders (`fg`, 10–20% alpha, back faces culled),
  each labelled with its temperature on the HUD: 300 K, 40 K, 4 K, 600 mK, 50 mK, 10 mK (the CUORE cryostat's stages).
  Inside the coldest stage: **57 towers × 14 floors × 2 crystals = 1,596 cubes** (an `InstancedMesh`; 45 mm cubes at true
  relative spacing). The towers stand on a hexagon-like grid. Crystals are `accent` at low alpha with 1 px edges. One tower
  is highlighted (full alpha). A grey annulus between the 600 mK and 50 mK stages is the inner lead shield, labelled "lead
  shield". The camera starts at ~30° elevation. HUD numbers: "1,596 Li₂¹⁰⁰MoO₄ crystals", "≈ 240 kg ¹⁰⁰Mo", "10 mK".
- `crystal`. The camera flies to one floor of the highlighted tower. Show two 45 mm cubes in a copper frame (copper colour
  derived from `fg`/`grid`, not orange decoration; PTFE clamps as small white blocks). Each cube has, on one face, a
  **thin Ge light-detector wafer** (~0.3 mm thick, crystal-sized, drawn slightly separated) and a **sensor chip**
  (3×3×1 mm, dark) with two gold wire bonds. A small HUD inset (2D) shows the AMoRE variant: gold film on the crystal → MMC
  chip → SQUID, labelled "AMoRE: metallic magnetic calorimeter". The main label is "CUPID: NTD-Ge thermistor". Mono
  numbers: "45 mm", "≈ 280 g", "> 95% ¹⁰⁰Mo". HUD text "C ∝ T³: almost no heat capacity at 10 mK".
- `event`. Inside one crystal, a ¹⁰⁰Mo atom (dot) emits two electron tracks (accent, 1.5 px). Tracks are a few mm long and
  slightly kinked (multiple scattering), with directions random but fixed by the seed. Energies are labelled on the HUD
  (e.g. "e₁ 1.71 MeV", "e₂ 1.32 MeV", "sum 3.03 MeV = Q"). The crystal tint rises with the deposited heat: one fill
  colour whose alpha follows the heat pulse, so it is a quantity, not a glow. A sparse burst of ~30 scintillation photons
  (accent2 dots; additive only in dark mode) flies to the light-detector wafer, which tints briefly. A 2D HUD strip at the
  bottom shows two traces on a common time axis 0–500 ms (mono ticks): **heat** A(e^(−t/τ_d) − e^(−t/τ_r)) with τ_r ≈ 10 ms,
  τ_d ≈ 100 ms (accent), and **light** with τ_r ≈ 1 ms, τ_d ≈ 10 ms (accent2), scaled ~1000× (label "×1000"). The event
  plays once on state entry (1.2 s for the 3D part). The traces draw progressively and then stay. Reduced motion: final
  frame. HUD caption: "hypothetical neutrinoless event".
- `spectrum`. The overlay plot, with the same colour roles as `nu.dbd-spectrum` (continuum `fg`, 0νββ peak `accent`,
  background `fg` at low alpha). x = summed energy, 0–4000 keV (mono ticks at 1000, 2000, 2615, 3034). y = counts, log,
  no tick values (schematic). Components:
  2νββ continuum of ¹⁰⁰Mo with the same Primakoff–Rosen form as `nu.dbd-spectrum` (T₀ = 3034 keV / 511 keV);
  a γ background falling with energy, with lines at 1461 keV (⁴⁰K) and 2615 keV (²⁰⁸Tl) and nothing above 2615 keV;
  a flat, low α continuum from degraded surface alphas (dashed, `fg`);
  a Gaussian at 3034 keV, FWHM 5 keV, labelled "0νββ (if it exists)".
  A shaded region of interest of ±1 FWHM around Q. A thin tick at 2039 keV, "⁷⁶Ge Q, inside the γ background".
  Label "Schematic, not real data".
- `light-heat`. Overlay scatter, labelled "Simulated example". x = heat energy 0–6000 keV. y = light signal in keV of
  light, ~0–6 keV. Dots are simulated events (≈ 2,000 × `ctx.quality`, seeded `mulberry32`):
  the β/γ band, light = 0.8 keV/MeV × E with Gaussian spread (accent2), most below 2.6 MeV;
  the α band, light ≈ 0.2 × the β/γ value (`fg`), with a cluster at 5.3 MeV (²¹⁰Po) and 4–6 MeV (U/Th chains) plus a
  degraded tail reaching down through 3 MeV.
  A vertical ROI strip at 3034 keV. α-band dots inside the strip are drawn as crosses, "rejected". The band labels sit at
  the band ends. The 3D view behind tilts to show the wafer for a β event (bright) next to an α event (dim). Text: "light ÷
  heat separates α from β/γ: > 99.9% of α rejected (CUPID-Mo)".

Performance: one rAF loop, created via `createLoop`, which stops when nothing moves. Instanced crystals (one draw call).
The cryostat has ≤ 64 segments per cylinder.

Coordination with `nu.dbd-spectrum`: that walkthrough (germanium, LEGEND) comes first on the page and carries the generic
idea (sum energy → peak at Q, resolution). This scene must not repeat it. Its `spectrum` state is about *where Q sits relative
to the natural background*, and its `light-heat` state is about *particle identification*. Use the same continuum function
and colour roles, so the two plots read as one family.


---

## Widgets (P5) — `src/components/widgets/<Name>.svelte`, props `lang` plus those listed

### `Oscillation`
- Inputs: slider L (km, log 1 to 20 000, ticks at 1, 295 (T2K), 1300 (DUNE), 12 700 (Earth)), slider E (GeV, log 0.001 to 1000, ticks at 0.003 reactor, 1, 100), selector "two flavours / three flavours (simplified)". Optional presets: Atmospheric, Reactor (KamLAND/JUNO), Accelerator (T2K).
- Model: two-flavour P = sin²2θ sin²(1.27 Δm² L/E) with θ and Δm² from the preset (`NU.*`); the three-flavour option only superposes two terms (atmospheric + solar) as an explicit simplification, no CP or matter effects.
- Output: left, bar triple (νₑ, ν_μ, ν_τ fractions) at the chosen (L, E) starting from the selected initial flavour; right, probability curves vs L at fixed E (and a marker at the chosen L). Readouts: L/E in km/GeV, P. Footer: "Two-flavour approximation; round-number parameters".

### `RingClassifier`
- Task: an unrolled tank wall with a simulated Cherenkov ring. User chooses "muon-like (sharp)" or "electron-like (fuzzy)", gets feedback and a running score.
- Model: ring radius from 42° and the vertex depth; sharp ring = thin band with Gaussian smearing σ_s; fuzzy = sum of 3–6 rings with random small offsets and amplitudes. Simulated (label "Simulated example, not real data"). Optional "difficulty" slider increases PMT noise or reduces brightness.

### `IbdCoincidence`
- Inputs: time-window slider Δt (1 µs to 1 ms, log, default 1 ms), optional "energy cut" toggle (prompt 1–8 MeV, delayed 2.2 ± 0.3 MeV).
- Model: an oscilloscope-style strip with random single flashes (Poisson, rate ~ kHz scale) and a few true pairs with delays drawn from an exponential (mean ≈ 200 µs, `NU.IBD_DELAY_US`). Counts the pairs accepted inside Δt and the accidentals; with a narrower window, signal is mostly kept and accidental coincidences drop roughly linearly. Readouts: "true pairs kept", "accidental pairs". Simulated; label as such.
- Teaching point: tighten the window and the background vanishes while the signal stays.

### `DbdSpectrum`
- Inputs: energy resolution slider (σ/Q from 0.1% to 10%), a toggle "expected signal: none / small / large".
- Model: continuous two-neutrino spectrum (schematic shape ∝ (Q−x)⁵·x-type) normalised; a Gaussian peak at Q of width σ and area set by the toggle; background flat. Plot with `plot()` style axes (sum energy in units of Q).
- Teaching point: with poor resolution the peak spreads into and under the tail of the continuum and disappears. Label "Schematic". No real half-lives drawn.
