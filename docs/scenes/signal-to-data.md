# Signal to Data — scene spec

Source text: `src/content/topics/signal-to-data/en.mdx`. State names below are the `<Step state>` names and each module's `states`, in order.
Scenes: `src/scenes/signal-to-data/<name>.ts` → `sig.<name>` (dir → prefix mapping in `src/scenes/registry.ts` and `scripts/lib/registry.mjs`).
Private helpers: `_common.ts` (numbers `SIG`, theme-safe colour helpers, clock, text wrap), `_event.ts` (toy collider event, helix model).
Labels: `src/i18n/{en,ko,it}/scenes-sig.json` (`scene.sig.<name>.<key>`; also `topic.signal-to-data.title/tagline` for header/hub).
All six scenes are Canvas2D, `lightReady: true`; every colour comes from `ctx.theme` (fg, accent, accent2, grid) or from `cmap()`
(viridis restricted to 0.22–1 on dark and 0.08–0.82 on light). No additive blending is used (nothing here emits light).
Reduced motion: each state draws its final frame (clocks report finished; continuous animations are frozen at a fixed time).
Representative numbers (`SIG` in `_common.ts`): 25 ns bunch spacing, 40 MHz clock, L1 100 kHz, stored 1–3 kHz, 1 MB/event,
128-cell pipeline (CMS 3.2 µs), MIP in 300 µm Si = 22 000 e⁻ = 3.5 fC, ENC 1000 e⁻, Cf = 0.1 pF, ~30 000 HLT cores.

---

### `sig.hook` — topic hero, P2
States: `hits`, `pileup`, `stream`, `keep`.
- Geometry: transverse view of a barrel detector (`_event.ts`): 10 tracker layers (4 pixel + 6 strip, 3 cm … 1.0 m, B = 3.8 T),
  ECAL and HCAL rings, dashed muon rings. Radii compressed (schematic).
- `hits`: one hard collision (two jets, an electron, a muon, 22 soft tracks). Marks: dots = tracker hits (accent), the crossings of
  each helix with each layer (soft tracks with 2R < r never reach outer layers); radial bars = tower energies in 72 φ sectors, length and
  colour ∝ log(1+E) (cmap); 3 dots in the muon rings = muon chamber hits. Hit count label.
- `pileup`: adds ~40 soft collisions (× quality) of 12–24 tracks each; hits fade in; *all* hits turn the same fg colour (detector
  cannot tell which collision a hit belongs to). Towers include pile-up energy.
- `stream`: display slides left (wide) / up (tall); right: time line of crossings, one column per crossing every 25 ns scrolling left
  (slowed ≈ 1.6·10⁷×); each dot in a column = one collision (Poisson, mean 40); the newest column accent; "25 ns" bracket.
- `keep`: display fades; 100 × 100 grid = 10 000 crossings = 250 µs fills in raster order (1.4 s), then dims except one kept
  crossing (accent dot + ring). Ratio label 1 : 13 000–40 000 (40 MHz / 1–3 kHz).
- Motion: levels approach targets with τ = 0.45 s.

### `sig.pulse` — P2
States: `current`, `preamp`, `shaper`, `noise`, `threshold`.
Top: block diagram (sensor, charge amplifier with Cf feedback, CR–RC² shaper, discriminator → "hit"); the active block in accent.
Bottom: waveform vs time 0–150 ns (plot()).
- `current`: induced current, uniform ionization, constant drift, uniform weighting field: i_e(t) = (Q/t_e)(1 − t/t_e) for t_e = 7 ns,
  i_h with t_h = 20 ns; each carrier carries Q/2. Shaded area = Q = 3.5 fC ≈ 22 000 e⁻. Axis µA.
- `preamp`: V(t) = ∫i dt / Cf with Rf·Cf = 2 µs decay: step to 35 mV. Axis mV.
- `shaper`: output = Σ dV(t′)·g(t − t′) with the CR–RC² step response g = (t/τ)² e^{−t/τ}, τ = 12.5 ns; preamp output dashed;
  vertical guide at the peak; "height ∝ charge".
- `noise`: shaped pulse + Gaussian noise smoothed over ~τ/3 and scaled to σ = peak × 1000/22 000; ±σ band; S/N ≈ 22.
- `threshold`: dashed threshold at 5σ (accent2); a noise-only trace (fg) stays below; logic trace below the plot = 1 while the noisy
  pulse is above threshold.
- Motion: curves drawn progressively over 1.1 s.

### `sig.digitize` — P2
States: `sample`, `amplitude`, `time`, `pedestal`, `zero-suppression`, `calibration`.
Single channel (first three): CR–RC² pulse, τ = 25 ns (peak 50 ns after start), amplitude 2500 counts on a 200-count pedestal,
ADC axis 0–4095 (12 bits); clock ticks every 25 ns on top.
- `sample`: 11 samples appear one per tick (stem + dot + integer value, small deterministic noise).
- `amplitude`: the 5 samples around the peak in accent, others dimmed; the pulse template fitted through them (dashed); bracket A from
  pedestal to peak; E = A × 40 MeV/count = 100 GeV (illustrative calibration constant).
- `time`: a 2500- and a 600-count pulse with the same start; TDC threshold at pedestal + 300; crossing dots; time-walk bracket
  (~12 ns here); dashed vertical through both peaks (CR–RC peak time does not depend on amplitude).
Strip readout (last three): 48 channels, one crossing; per-channel pedestals 185–235, gains 1 ± 15 %, noise 6 counts, two clusters.
- `pedestal`: bars = raw ADC values (fg), ticks = pedestals (accent2).
- `zero-suppression`: bars = raw − pedestal; dashed threshold at 5 × noise; bars below fade; kept list "channel:value" and
  "48 values → 7 values with addresses".
- `calibration`: bars = response to the same test charge, morphing from 500 × gain_i to 500 (after per-channel constants; accent when
  done). Inset: Z → e⁺e⁻ line shape (Breit–Wigner Γ = 2.5 GeV smeared by a Gaussian) before (88.4 GeV, σ 3.2) and after (91.19 GeV,
  σ 1.6) the energy-scale calibration. Shapes only.

### `sig.trigger` — P2
States: `pipeline`, `level1`, `building`, `farm`, `funnel`, `streaming`.
- `pipeline`: 128 cells (1, 2 or 4 rows, snake order), moving 16 cells/s; cell fill alpha = data volume of that crossing (hash);
  level-1 processor box with arrows from the entry and to the end ("decision here"). Crossings with m mod 131 = 37 are accepted
  (labelled: drawn ~3× more often than 1 in 400): outlined in accent near the end, then stacked in the readout-buffer row.
- `level1`: 28 (along the beam) × 36 (around the beam) towers, colour/alpha = log energy (cmap): pile-up floor (exponential, mean
  ~0.7 GeV), an electron (44 GeV in a 2 × 2 window) and a jet (3 × 3). A 2 × 2 window scans (1.6 s) to the electron; accent box;
  jet outlined in fg; decision panel: candidate E vs 30 GeV threshold → accept; 40 MHz → 100 kHz · 1 : 400.
- `building`: 12 readout boards → switch → 8 builder nodes. Every 0.8 s a crossing's 12 fragments (colour = crossing number via cmap)
  leave with small random delays, pass the switch and converge on node n mod 8; node fill = fragments arrived; accent outline + "#n"
  when complete.
- `farm`: 40 × 15 (narrow: 30 × 20) squares, 1 square = 50 cores (~30 000). Fill = progress of the current event (period 1.8–4.2 s
  displayed, i.e. ~10× slower than ~0.3 s); ~1 in 60 finished events is kept: square outline + dot flying to the storage box.
- `funnel`: two log axes, bars growing in sequence: events/s 4·10⁷, 10⁵, 10³–3·10³ (range shaded); bytes/s ×1 MB: 4·10¹³, 10¹¹,
  10⁹–3·10⁹. Stored rows in accent. Ticks every factor 100.
- `streaming`: three collisions at 16, 47, 81 ns, 18 hits each (σ 1.4 ns) with channel delays 0–32 ns. Top lane: arrival order (fg,
  mixed); after 0.9 s every hit moves to its time stamp = arrival − delay on the bottom lane and takes its collision's colour;
  collision brackets and labels; "sort" arrow. Note: no level 1, everything to software.

### `sig.reconstruction` — P2, inside `<Figure kind="simulated">`
States: `hits`, `clusters`, `seeds`, `tracks`, `vertices`, `objects`.
Toy event (`_event.ts`, B = 3.8 T, R = pT/0.3B): electron 35 GeV/c, muon 28 GeV/c, 6 jet tracks 3–15 GeV/c, 6 soft tracks
0.45–1.35 GeV/c, a photon (18 GeV) and a neutral hadron (9 GeV) with no track; 14 noise hits.
- `hits`: as sig.hook (fg dots) + towers; note "alignment and calibration applied".
- `clusters`: hits drawn as small crosses (cluster points); calorimeter clusters outlined (accent2). Inset: 6 × 6 patch of 50 µm
  pixels, 3 fired, fill = charge (cmap); dashed true path, true crossing point (dot) and the charge-weighted centre (accent cross).
- `seeds`: view zooms ×6 onto the innermost layers (clipped to the panel circle); triplets on layers 1–3 of true tracks (accent,
  with a dotted line back to the beam) and 14 random wrong triplets (dashed, fade out after 1.3 s).
- `tracks`: zoom returns to ×1; each track's helix grows outward to the current radius over 2.2 s; small ring = search window on the next
  layer; the muon continues to the muon chambers; pT labels on two tracks.
- `vertices`: side view (z horizontal ±15 cm, r upward 0–12 cm, pixel layers at 3, 7, 11 cm): beam line, hard-collision vertex
  (accent, 12 straight tracks in r–z) and 12 pile-up vertices with σz = 4.5 cm (fg, ≤ 5 tracks each). Inset (scale bar 1 mm): primary
  vertex, a secondary vertex 3 mm away with 3 tracks (accent2) whose backward extensions (dashed) miss the primary.
- `objects`: labels with particle-flow identities: electron (track + ECAL cluster), muon (track to muon rings), photon (dashed line to an
  ECAL cluster, no track), neutral hadron (dashed to HCAL), jet (two bounding lines), missing transverse momentum arrow = −Σ visible pT
  (length ∝ magnitude, GeV label).

### `sig.data-flow` — P2, inside `<Figure kind="schematic">`
States: `tiers`, `grid`, `analysis`.
- `tiers`: horizontal bars on a log axis 1 kB–10 MB: raw 1 MB (fg), physics objects 300 kB, compact 40 kB, smallest 1.5 kB (accent);
  right column = ×10¹⁰ events per year (10 PB … 15 TB). Bars grow in sequence.
- `grid`: rings, not geography: Tier-0 (CERN) centre, 13 Tier-1 dots on an inner ring (two labelled KISTI Daejeon, CNAF Bologna), 160
  Tier-2 dots on the outer band linked to the nearest Tier-1; moving dots on Tier-0 → Tier-1 lines = raw-data copies. Legend column.
- `analysis`: expected di-photon mass spectrum, 100–160 GeV, 1 GeV bins: background 1000·e^{−(m−100)/22} + Gaussian signal at
  125 GeV (σ 1.7, height 70; S/B exaggerated for visibility, labelled schematic). Step histogram of expectations (no fluctuations, no
  error bars) with a light fill; background-only prediction (accent2, dashed) and signal + background (accent).
