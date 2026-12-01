# KoBRA geometry contract (`hi.kobra`, wave 12)

Owner of this contract and of `kobra.ts`, `_hi12k-phys.ts`: W12-kobra (Opus). Geometry agent (Sonnet) owns
`src/scenes/heavy-ion/_hi12k-geo.ts` (+ `_hi12k-geo-*.ts` if it splits). The stub in `_hi12k-geo.ts` already has every
export with placeholder shapes and runs; **replace the shapes and the lattice numbers, keep the exports, names, frame
and signatures.** Facts: `docs/research/w12-kobra.md` (fact sheet + geometry table). Rules: `docs/BUILD.md` wave 8/12,
`docs/plan-3d-experiments.md` "The standard", O12 light/dark (no additive blending on light ground, colours only from `c`).
Do not import from `kobra.ts`; do not touch `src/scenes/shared/**`.

## Frame and units
- Metres. F0 (production target) at the origin. Primary beam arrives along +z. y up. Both 45° dipoles (D1, D2) bend
  toward +x (same sense, 90° total), so after D2 the reference orbit runs along +x.
- `s` = path length along the reference orbit (negative upstream of F0; beam swinger SW1/SW2 at s < 0).
- Optics coordinates at s: `x` along `n(s) = t × ŷ` (horizontal, pointing to the **outside** of the bends; higher magnetic
  rigidity → x > 0), `y` vertical. `toWorld(s, x, y)` converts.
- The physics (`_hi12k-phys.ts`) builds every trajectory as `toWorld(s, x(s), y(s))` and tests it against `LATTICE[i].ax/ay`.
  So the meshes must sit on `frameAt(s)` and the apertures in `LATTICE` must match the drawn bores / gaps / slits.

## Exports (keep exactly)
| Export | Type | Meaning |
|---|---|---|
| `P3` | `[number, number, number]` | |
| `Frame`, `frameAt(s)` | `{ p, t, n }` | reference orbit point, unit tangent, unit outside normal. Straight beyond both ends. |
| `toWorld(s, x, y)` | `P3` | |
| `BEND` | `{ rho, angle }` | D1/D2 reference radius (m) and bend angle (rad) |
| `S` | `{ SW1, SW2, F0, D1:[s0,s1], F1, D2:[s0,s1], F2, WF:[s0,s1], F3, END1, END2 }` | key positions along s. `END1` = end of the built stage 1 just after F3; `END2` = end of the planned stage 2 (dashed) |
| `D_F1` | number | horizontal momentum dispersion at F1 (m per unit δp/p) used by the physics for the slit cut |
| `ElemKind`, `Elem`, `LATTICE` | `Elem[]` | `{ id, kind, s0, s1, ax, ay }` for SW1, SW2, F0, LQ1–LQ7, D1, DUMP, H1, H2, D2, SQ1–SQ8, WF, F1, F2, F3 (ids may change; kinds must stay). `ax/ay` = half apertures (m) |
| `PartName` | union | see parts table |
| `ThemeColors` | `{ bg, fg, accent, accent2, mix(k) }` | = `Stage3D['c']` |
| `KobraGeo` | interface | `group`, `parts`, `anchors`, `setLevel(part, level)`, `setSlitF1(half)`, `setWien(on)`, `dispose()` |
| `buildKobra(T, c, { dark, quality })` | `KobraGeo` | builds everything once; `quality` = `ctx.quality` (0.4–1): scales arc / cylinder segments, instance counts |

`setLevel(part, level)`: 0 hidden, ~0.3 faint context, 1 normal, 2 emphasised (accent edges). Called on every state change
(and may be called every frame with the same value: make it cheap / no-op when unchanged).
`setSlitF1(half)`: move the two F1 momentum-slit jaws so the opening is ±`half` m in x (reader control; range 0.02–0.20 m).
`setWien(on)`: show the Wien filter's electrodes / field as active (accent2) or inactive.
`anchors[part]`: world point for a HUD label beside each part (above the part, clear of the beam).

## Parts (`PartName`) and what to model (dimensions from the fact sheet's geometry table; placeholders until then)
| Part | Model |
|---|---|
| `beamIn` | the primary beam line from SCL3 upstream of the swinger (a line / thin pipe, s ≈ −4.5 … 0) |
| `swinger` | two small rectangular dipoles SW1, SW2 (yoke + coils), which tilt the primary beam on the target (up to the fact-sheet angle) |
| `targetChamber`, `target` | production-target chamber at F0 (vacuum box) and the thin target foil (graphite), facing the beam |
| `dump` | primary-beam dump chamber just after D1 on the **inside** of the bend (x < 0): the unbent primary beam ends here |
| `D1`, `D2` | the curved-edge 45° bending magnets: C- or H-shaped yoke following the arc (pole, coils, return yoke), real radius and angle; the entrance / exit pole faces curved (that is what "curved-edge" means) |
| `quads` | 7 large-bore (LQ, F0 → D2) and 8 small-bore (SQ, D2 → F3) quadrupoles: cylinder / octagonal yoke with bore, real bore radius and effective length; InstancedMesh if many pieces |
| `hexapoles` | H1, H2 (large bore) near D1/D2 |
| `wien` | velocity (Wien) filter between F2 and F3: long box with two electrode plates (±x) and the magnet yoke; plates light up via `setWien(true)` |
| `chamberF1/F2/F3` | focal-plane vacuum chambers (F1 wide: the dispersive focus spans ±0.2 m in x) |
| `slitF1` | two movable jaws in x at F1 (driven by `setSlitF1`) |
| `slitF2`, `slitF3` | fixed slit jaws at F2, F3 |
| `ppacF1` | large PPAC at F1 (position → Bρ) |
| `ppacF2`, `ppacF3` | small PPACs at F2, F3 (position, angle, timing) |
| `plasticF2`, `plasticF3` | thin plastic scintillators with a PMT on each side (time of flight F2 → F3) |
| `siF3` | thin strip silicon detector at F3 (ΔE); strips may be drawn as lines |
| `beamPipe` | the reference orbit / beam pipe F0 → END1 (thin) |
| `shielding` | the concrete shielding around F0 → F2 as outlines (light), not a solid block that hides the beam |
| `stage2` | the **planned** stage 2 (F3 → F5, second Wien filter, F4, a dipole, F5) as dashed outlines only, clearly unbuilt |
| `secondaryTarget` | a thin foil at F3 where the selected beam can hit a reaction target |

Scale note: focal-plane detectors are ~5–40 cm; the whole line is ~25 m. They must still be visible when the camera zooms
onto F2–F3 (radius ~2–3 m). Don't exaggerate sizes; the scene zooms.

## What each state needs (the scene sets levels; geometry only has to make them look right)
| State | Camera | Parts emphasised (2) / normal (1) / faint (0.3) |
|---|---|---|
| `rare` | whole line from above-side | all 1, `stage2` 1, labels on D1, D2, F1, F2, F3, Wien filter, target |
| `production` | F0 close-up (r ≈ 3 m) | `target`, `swinger`, `beamIn`, `dump` 2; `targetChamber`, LQ quads 1; rest 0.3 |
| `rigidity` | top view of F0 → D2 | `D1`, `slitF1` 2; `chamberF1`, `dump`, `D2`, `quads` 1; rest 0.3 |
| `identify` | F2 → F3 close-up | `ppacF2`, `ppacF3`, `plasticF2`, `plasticF3`, `siF3` 2; chambers, slits 1; rest 0.3 |
| `isol` | whole line | all 1; `beamIn` 2 |
| `recoil` | F2 → F3 side-top | `wien` 2 (+ `setWien(true/false)` by the reader); `slitF3` 1; rest 0.3 |
| `status` | whole line incl. stage 2 | all 1; `stage2`, `secondaryTarget` 2 |

## Constants the data block needs (`src/data/heavy-ion.ts`, `KOBRA` block; Haiku fills from the fact sheet)
`KOBRA_BRHO_TM` [0.25, 3.0] · `KOBRA_ACCEPT_MRAD` [±40 h, ±100 v] · `KOBRA_DP_ACCEPT_PCT` 4 · `KOBRA_DISP_F1_M` 4.10
(measured 4.08 ± 0.03) · `KOBRA_RESOLVING_P` ~2100 at F1 · `KOBRA_RESOLVING_M` 790 at F3 (Wien filter on) ·
`KOBRA_SWINGER_DEG` 12 · `KOBRA_DIPOLE` (45°, ρ 2 m, 1.5 T, ~50 t) · `KOBRA_QUADS` 15 (7 large, 8 small) + 2 hexapoles ·
`KOBRA_WIEN` (2.5 m, ±150 kV, 150 mm gap, 0.2 T) · `KOBRA_ENERGY_MEVU` [1, 40] · `KOBRA_FIRST_BEAM` (40Ar, 16.5 MeV/u,
0.1 mm graphite, 31 May–2 June 2023) · `KOBRA_ISOL_NA25` (16.4 MeV/u, Aug 2024) · `KOBRA_PID_RES` (PPAC 0.8 mm,
plastic 0.1 ns, Si 1.6 % FWHM) · `KOBRA_STATUS` (installed June 2021 without Wien filter; commissioning 2023–24;
first user experiments 2024; beam time for users 2025–26; stage 2 planned).
Geometry-only numbers (positions along s, yoke sizes) live in `_hi12k-geo.ts` with a source comment; they are not printed.
