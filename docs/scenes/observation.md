# Observation — scene spec

Source text: `src/content/topics/observation/en.mdx`. State names are exactly the `<Step state>` names, in order.
All scenes are Canvas2D, `lightReady: true` (checked on light and dark panels), colours from `ctx.theme` via
`src/scenes/observation/_obs-common.ts` (`kit()`: additive light only in dark mode, viridis clipped per ground, slightly
stronger alphas on light). Math in labels through `src/scenes/shared/math-label.ts` (`K.math`, or `$…$` in a label string).
Labels: `src/i18n/{en,ko,it}/scenes-obs.json` (`scene.obs.<name>.<key>`). Reduced motion: final frame of each state, no loops.
Accent = subject of the figure (ball/electron, charged tracks, muons, histogram, the kaon); accent2 = light/photons, freed
electrons, secondary vertices, missing momentum.

---

### `obs.hook` — P1 scrub (T0)
States: `lamp`, `object`, `particle`. Progress u ∈ [0, 3].
- Marks: dots = individual photons at their positions (+ 7 px direction tail); lamp = point source with a shade arc and a soft
  glow (light emission); eye = circle with lens arc facing the ball and retina arc opposite; ball = accent disc.
- `lamp` (0–1): a steady stream (260 photons/s, display speed of light, labelled "slowed down") in a ±0.13 rad cone aimed at
  where the ball will be. Nothing reaches the eye.
- `object` (1–2): the ball slides into the beam. Photons that hit it scatter by a 2D Lambert law about the surface normal
  (deterministic hash per photon). Those whose new path enters the eye through the lens side are absorbed and mark the retina at
  the diametrically opposite point (inverted image), fading over 1.2 s.
- `particle` (2–3): ball shrinks to an electron dot, stream fades, eye becomes a detector bar. Progress = time of ONE
  scattering: photon flies lamp → electron (0.3–0.62), scatters to the detector (0.62–0.95) and "clicks"; the electron recoils
  along Δp = p_in − p_out (outgoing photon keeps 85 % of the momentum magnitude), arrow labelled Δp.
- Motion: stream is a continuous loop while u < 2.5; transitions by progress.

### `obs.probe` — P2 (T1)
States: `kick`, `charged`, `neutral`, `neutrino`.
- `kick`: close-up. Atom = nucleus dot + electron-cloud ring; a positive particle moves at constant speed along a line at
  impact distance b (dimension line). The electron's displacement and the Δp arrow (perpendicular to the path) grow as
  f(x) = ½(1 + x/√(x²+b²)) — the integrated transverse Coulomb impulse; longitudinal part cancels. Note text after the pass.
- `charged`…`neutrino`: a shaded slab of matter with 4 lanes revealed in turn (each new lane's particle crosses in 1.6 s):
  1 charged particle (accent line) with freed electrons (accent2 dots, constant mean spacing 7 px = steady dE/dx);
  2 photon (dashed = unseen) converting at 46 % into e⁺e⁻ (two diverging accent lines, each ionizing);
  3 neutron (dashed) hitting a nucleus at 36 %: short, densely ionizing recoil proton; neutron continues dashed, deflected;
  4 neutrino (dashed) all the way, "nothing happens". Right-hand lane labels name the force. Legend: dots / dashed.

### `obs.lifetimes` — P8 in `<Figure kind="schematic">` (T2)
States: `ruler`, `reach`, `short`.
- Log axis of cτ from 10⁻¹⁷ to 10¹² m (ticks every 3 decades, KaTeX) plus a "stable" column. Dots on the axis = particles,
  labels stacked in rows above (KaTeX: Z, W, t, H, π⁰, τ, D⁰, B⁰, K⁰_S, Λ, K±, π±, K⁰_L, μ, n | e, p, γ, ν).
  Values: PDG, rounded (see module header). Reference marks below: a proton (1 fm), an atom (0.1 nm), a detector band
  (1 cm–20 m, accent), Earth–Sun (1.5 × 10¹¹ m).
- `ruler`: all in fg. `reach`: final-state group (cτ ≳ 1 m or stable) in accent with bracket "reach the detector: final state",
  others dimmed, detector band stronger. `short`: τ, D, B, K⁰_S, Λ in accent2, bracket "a visible decay point"; Z, W, t, H, π⁰
  bracket "seen only by what they decay into"; final-state group dimmed. Cross-fades 0.45 s.

### `obs.event` — P2 (T2 and T4; used in two `<Scene>` blocks)
States: `event`, `vertex`, `pair`, `missing`, `displaced`, `invisible`.
- Transverse view of a CMS-like barrel, B = 3.8 T. Tracker (r ≤ 1.1 m) to scale with faint layer rings and a beam pipe; outside
  it the radii are schematic (ECAL, HCAL, two muon stations) — labelled. Tracks = arcs R = p_T/(0.3B) (q > 0 clockwise);
  curling tracks stop inside. Calorimeter wedges at the exit angle: length ∝ log(1 + E), colour = E (viridis); muons get a line
  to the muon stations with two hit ticks. Toy events, deterministic seed.
- `event`: Z → μ⁺μ⁻ event (μ p_T 44/41 GeV, Δφ = 2.95, η 0.40/−0.385) + 14 soft tracks + a K⁰_S decaying 10 cm out;
  tracks grow from the vertex (0.9 s); layer names.
- `vertex`: zoom ×7 on the inner tracker; primary vertex ring (accent), secondary vertex ring (accent2) with the two π tracks
  extrapolated back (dashed) to it; dotted unseen K⁰ flight path; 10 cm scale bar.
- `pair`: muons in accent, everything else dimmed; side diagram: p_T vectors of μ⁺, μ⁻ and their sum (accent2);
  m_μμ computed from the four-vectors (= 91 GeV).
- `missing`: W → eν event (electron p_T 38 GeV, ECAL deposit). Side diagram from one origin: electron p_T (accent), sum of all other
  visible p_T (fg), and p_T^miss = −Σ visible (dashed accent2, computed); the same dashed arrow drawn from the collision point in the
  display.
- `displaced` (T4): soft tracks from the primary vertex + three tracks starting at r = 0.55 m (accent2), no inner hits, back-
  extrapolations (dashed) miss the primary vertex; "displaced vertex", "tracks point back to nothing".
- `invisible` (T4): mono-jet: 9 tracks in a narrow cone + two large neutral deposits; side diagram and in-display dashed arrow of
  p_T^miss (computed, ≈ 3 × 10² GeV), "something invisible".

### `obs.mass-peak` — P8 in `<Figure kind="simulated">` (T2)
States: `one`, `many`, `peak`, `higgs`.
- Histogram (1 GeV bins, filled at low alpha + step outline, accent), `plot()` axes with KaTeX labels, round y ticks.
  Z sample: 8000 toy events, 88 % Breit–Wigner (91.19, Γ 2.495) ⊗ Gaussian σ 1.6 GeV, 12 % exp(−(m−60)/18), range 60–120.
  Higgs sample: 40 000 events, 1.6 % Gaussian (125, σ 1.7) on exp(−(m−100)/22), range 100–160. Seeds fixed.
- `one`: single mark at 91.6 GeV with its value. `many`: events fill in over 2.4 s (counter). `peak`: dashed line at m_Z and a
  double arrow at half maximum (FWHM measured from the histogram), "width", Γ = ħ/τ, "pairs not from a Z".
  `higgs`: cross-fade to m_γγ; dashed background expectation curve; arrow "m_H ≈ 125 GeV", H → γγ.
- No error bars; the caption says the Higgs signal is enlarged.

### `obs.quantities` — P2 (T3)
States: `position`, `momentum`, `disturb`, `time`, `identity`, `energy`.
- Side view: 6 silicon layers (tracker), two timing layers 1 m apart, a calorimeter block. One K⁺, p = 1 GeV/c (β = 0.897).
  Track = integrated path; hits = I-bars (height = position uncertainty, enlarged).
- `position`: no field, straight track; "one hit, σ ≈ 10 μm, uncertainty enlarged".
- `momentum`: B = 2 T region (⊙ marks), track bends (display radius exaggerated, ~0.24 rad over the tracker); chord + sagitta
  arrow s; p = 0.3 B R with R = 1.67 m.
- `disturb`: random Gaussian kicks at each layer, θ₀ from the Highland formula for 300 μm Si at this p, β (≈ 0.7 mrad), drawn
  ×150; undisturbed path dashed.
- `time`: hits on the timing layers, t₁ = 0, t₂ = L/(βc) = 3.72 ns; L = 1 m dimension; β = L/(cΔt); "a pion would take 3.37 ns".
- `identity`: inset β–p plot (π, K, p curves β = p/√(p²+m²)), measured point on the K curve; m = p√(1/β²−1) = 0.49 GeV → K⁺.
- `energy`: track ends inside the calorimeter in a branching shower (colour = energy share, viridis); E = √(p²+m²) = 1.12 GeV;
  "particle absorbed".
