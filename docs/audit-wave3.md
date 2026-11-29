# Audit wave 3 (read-only)

Scope: src/scenes/{common,dark-matter,detectors,heavy-ion,neutrinos,semiconductor-detectors} (shared, demo, registry skipped). No project files edited.

## Method and caveats

- Part A timings come from source constants, not from running the scenes. Sources: createStage `anim` (per-state seconds, `_n1-common.ts`), fadeStage `anim`/`tau` (`_sc3-common.ts`), `smooth(a,b,ts)` / `clamp(ts/d)` ranges, `approach(..., tau)`, loop periods (`t % P`).
- Mount check: no sequence starts before the scene is visible. createStage and fadeStage start ts at 0, but the first paint with dt=0 sets it to 1e3 (`_n1-common.ts:68`, `_sc3-common.ts:61`), and canvas2d only runs its loop while active (`shared/canvas2d.ts:93-97`). The only timer is `heavy-ion/pid.ts:129` (setTimeout 1.8 s, stops the transition loop; harmless).
- Loop-too-fast check: nothing loops faster than ~1.1 s. Tightest: `detectors/cloud-chamber.ts:160` (bubble spawn every 1.1 s), `semiconductor-detectors/zoo-more.ts:93` (2 s cycle), `neutrinos/beta-decay.ts:28` (one event per 2.8 s).
- Systemic cause, applies to many scenes: the default `approach` time constants settle most changes in about 1 s. `shared/canvas2d.ts:116` default tau 0.35; `_n1-common.ts` createStage default 0.45; `_sc3-common.ts:58` fadeStage default 0.3 (95% in about 0.9 s); `heavy-ion/collision.ts:163` tau 0.14 for the time variable.
- Lines 1-18 of the list below were checked by reading the code; the rest by grep of constants. Scenes not listed (for example walkthrough-calorimeter, walkthrough-rich, walkthrough-collider, dark-matter/evidence, walkthrough-lgad, walkthrough-maps) have phases of 1.2 s or more, or loops of 3 s or more, and were not flagged.

## Part A: too-fast sequences

Columns: file | scene id | state | what animates | est. duration | why flagged | lines | suggested change

| # | file | scene id | state | what animates | est. duration | why flagged | lines | suggested |
|---|---|---|---|---|---|---|---|---|
| 1 | neutrinos/ibd.ts | nu.ibd | inverse-beta | antineutrino flight (`nuHead = clamp(tIn/0.8)`), then e+ and neutron appear (`showAfter = clamp((tIn-0.8)/0.5)`) | about 1.3 s of motion inside a 3 s state | phases < 0.8 s, reader complaint. Other track is fixing it; listed only | 89, 155, 158 | anim inverse-beta 3 to 5 (L89); L158 `tIn/0.8` to `tIn/1.6`; L155 `(tIn-0.8)/0.5` to `(tIn-1.6)/1.0` |
| 1b | neutrinos/ibd.ts | nu.ibd | prompt | flash 1 `smooth(0,0.5,tPh)`; gamma `smooth(0.3,1.1,tPh)`; timeline bar `smooth(0.4,0.7,ts)` | flash rise 0.5 s; bar 0.3 s; whole state 3 s (anim L89) | phases < 0.8 s, 3 s total | 89, 192, 198, 253 | L192 `smooth(0,1.2,tPh)`; L198 `smooth(0.6,2.0,tPh)`; L253 `smooth(0.8,1.6,ts)`; anim prompt 3 to 5 |
| 1c | neutrinos/ibd.ts | nu.ibd | delayed | 200 us clock runs over 3 s (L169, L179 area); flash 2 `smooth(2.9,3.6)` | clock 3 s, flash 0.7 s | flash rise 0.7 s, fine otherwise | 209, 257 | optional: `smooth(2.9,4.2)` at 209 and 257 |
| 2 | neutrinos/lartpc.ts | nu.lartpc | ionize | track growth `smooth(0,0.7,ts)` (L171); hit reveal `smooth(0.3,1.4,ts)` (L180) | whole state 1.5 s (anim L95) | whole sequence < 2 s, first phase 0.7 s | 95, 171, 180 | anim ionize 1.5 to 4.0; L171 `smooth(0,2.0,ts)`; L180 `smooth(0.6,3.0,ts)` |
| 3 | neutrinos/radiochem.ts | nu.radiochem | capture | neutrino arrives at `T_ARR = 1.3` s (L104); electron drops over `/0.7` (L126) | about 2 s | whole sequence < 2 s, electron drop 0.7 s | 51, 104, 126 | `T_ARR` 1.3 to 2.5; L126 `/0.7` to `/1.6`; anim capture 4 to 6 |
| 3b | neutrinos/radiochem.ts | nu.radiochem | rate | bars grow `smooth(0,1.2)` (L248); label fade `smooth(0.8,1.2)` (L268) | bar growth 1.2 s, label fade 0.4 s | label fade 0.4 s; grow 1.2 s | 248, 268 | L248 `smooth(0,2.5)`; L268 `smooth(1.5,2.5)` |
| 3c | neutrinos/radiochem.ts | nu.radiochem | needle | 1e30 dot grid reveal `smooth(0.4,1.4)` (L284) | 1.0 s | reveal 1.0 s | 284 | `smooth(0.8,3.0)` |
| 4 | neutrinos/cevns.ts | nu.cevns | goal | axis growth `smooth(0,1.5)` (L104); step at 1974 `k1` (L110, about 0.6 s); `k2 = smooth(1.1,1.5)` (L111) | anim goal 2 s (L90) | `k2` ramp 0.4 s; whole state 2 s | 90, 104, 110, 111 | anim goal 2 to 4; L111 `smooth(1.1,2.5,ts)`; L110 `ts/1.5` to `ts/3` |
| 5 | neutrinos/interactions.ts | nu.interactions | cc, nc, targets, cross-section | all eases use `rv = min(1, ts/1.8)` | 1.8 s per state; anim 2.2 s | whole state < 2 s | 37, 40 | anim 2.2 to 4.0; L40 `ts/1.8` to `ts/3.6` |
| 6 | neutrinos/site.ts | nu.site | surface-background | `rv = smooth(0,1,clamp(ts/2.0))` | 2 s (anim 2.4 s) | < 2.5 s | 31, 34 | `ts/2.0` to `ts/4.0` |
| 7 | neutrinos/water-cherenkov.ts | nu.water-cherenkov | ring, reconstruct | event time sweep `ts/2.2` (L192) | 2.2 s (anim 3 s) | sweep < 2.5 s, low priority | 179, 192 | `ts/2.2` to `ts/4.4` |
| 8 | semiconductor-detectors/mip-charge.ts | sc.mip-charge | crossing, pairs | particle moves `run = 1.6` s (L40) | 1.6 s (anim 1.8 s, L128) | whole sequence < 2 s | 40, 128 | `run` 1.6 to 4.0; anim 1.8 to 4.4 |
| 9 | semiconductor-detectors/charge-ladder.ts | sc.charge-ladder | kick | jump `smooth(0.9,1.7)` (L63, 0.8 s); relaxation `smooth(1.7,3.0)` (L64); particle `clamp(ts/0.9)` (L65) | jump 0.8 s, particle 0.9 s; anim 3.2 s (L137) | phases < 0.8 s, whole 3.2 s | 63, 64, 65, 137 | L63 `smooth(1.0,3.0)`; L64 `smooth(3.0,5.5)`; L65 `ts/2.0`; anim kick 3.2 to 6 |
| 10 | semiconductor-detectors/strip.ts | sc.strip | stereo | hit flash `smooth(0,0.5,ts)` (L110); second hit `smooth(1.4,2.3,ts)` (L65) | flash 0.5 s; second hit 0.9 s; anim 3.2 s (L30) | phases < 0.8 s, whole 3.2 s | 30, 65, 110 | L110 `smooth(0,1.2)`; L65 `smooth(2.2,4.0)`; anim stereo 3.2 to 5.5 |
| 11 | semiconductor-detectors/drift.ts | sc.drift | mip-crossing | `cross = clamp(ts/1.4)` (L71) | 1.4 s (anim 1.6 s, L190) | whole < 2 s | 71, 190 | `/1.4` to `/3.0`; anim 1.6 to 3.4 |
| 12 | semiconductor-detectors/camera-vs-particle.ts | sc.camera-vs-particle | particle | track drawn `clamp(ts/0.8)` (L104), while the particle run is 3 s (T_PART, L23, L58) | 0.8 s track draw | track draw ends before the 3 s motion | 23, 58, 104 | L104 `ts/0.8` to `ts/3.0` (match run) |
| 13 | semiconductor-detectors/_sc3-common.ts (all fadeStage scenes) | sc.its3 and other fadeStage scenes | every state | crossfade `approach(..., tau 0.3)` (L58) | about 0.9 s to 95% | systemic: every state change is a 1 s fade | _sc3-common.ts:58; its3.ts:294-297 (anim 0.6 has no effect, since settling is decided by approach) | default tau 0.3 to 0.7 in `_sc3-common.ts:58`; affects cbm-silicon:212, future:253, its3-bending:46, iv-curve:96, its3:294, testbeam:308 |
| 14 | heavy-ion/jet.ts | hi.jet | dijet, quenched, raa-plot | jet head `ts * SPEED` (L71); `SPEED = 1.5` R/s (L14) | anim 2.6 s (L174) | animation stops at 2.6 s, so the jet may freeze mid-travel (head about 3.9 R); tau 0.7 | 14, 71, 174 | anim 2.6 to 6.0; verify the frame at ts=2.6 shows the full jet, else SPEED 1.5 to 0.8 |
| 15 | heavy-ion/confinement.ts | hi.confinement | string | auto-play phase `DUR[0] = 1` s (L19, L106) | 1 s (whole auto-play 8.8 s) | first phase about 1 s | 19, 106 | DUR `[1, 2.4, 2.2, 3.2]` to `[2.5, 2.4, 2.2, 3.2]` |
| 16 | heavy-ion/collision.ts | hi.collision | all progress-driven states | time variable `approach(t,tT,dt,0.14)` (L163); squeeze 0.5 (L164), parts 0.4 (L165), dims 0.3 (L166) | about 0.4 s to settle after each step | phases < 0.8 s | 163, 164, 165, 166 | tau 0.14 to 0.5; 0.5 to 0.9; 0.4 to 0.8; 0.3 to 0.7 (keep scrubbing responsive) |
| 17 | detectors/walkthrough-muon.ts | det.walkthrough-muon | drift-tube | time sweep `clk.t * 250` ns/s (L260) | about 2.5x faster than the comment | comment at L257 says 100 ns per second; code runs 250 | 257, 260 | `clk.t * 250` to `clk.t * 100` |
| 18 | common/tpc.ts | none (no scene imports it) | particle crossing | `T_TRACK = 0.9` s (L16); `trk = clamp(tc/T_TRACK)` (L46) | 0.9 s | < 1 s, but unused | 16, 46 | if used: `T_TRACK` to 2.0 |

Notes on Part A:
- Sequences that were checked and not flagged: neutrinos/dbd-spectrum (1.6 s and 4.5 s ramps), dark-matter/xenon-tpc (`DUR` 2.4 to 3.2 s), dark-matter/evidence (ramps 1.2 to 3.4 s, anim 5 to 6 s), heavy-ion/quarkonium (screening 7 s, melt 9 s), heavy-ion/bes-signals (ramps 2.2 to 7 s), semiconductor-detectors/radiation-damage (anim 6 s), lab-pipeline (anim 5 s), signal-induction (anim 5 and 4.5 s), testbeam (anim 5 s).

## Part B: light-theme readiness

All scene files are Canvas2D. No scene file uses WebGL or THREE (`demo/helix.ts` and `shared/three-view.ts` are the only ones; both skipped).

"Literal" counts fixed colour literals (`'#hex'`, `rgba(N,...)`, `'white'`, `'#fff'`) outside comments. "Additive" counts `'lighter'` or AdditiveBlending. "Theme refs" counts `ctx.theme` / `theme.` uses in the file itself; 0 means the file relies on a helper's colour state or literal.

### common
| file | render | literal | additive | theme refs |
|---|---|---|---|---|
| common/_draw.ts | 2D | 0 | 0 | 0 |
| common/magnetic-track.ts | 2D | 0 | 0 | 1 |
| common/tpc.ts | 2D | 0 | 0 | 1 |

### dark-matter
| file | render | literal | additive | theme refs |
|---|---|---|---|---|
| _dm1-common.ts | 2D | 2 | 0 | 0 |
| _dm1-rotation.ts | 2D | 0 | 0 | 0 |
| _dm2-common.ts | 2D | 0 | 1 (L12) | 0 |
| axion-cavity.ts | 2D | 0 | 0 | 1 |
| backgrounds.ts | 2D | 0 | 0 | 1 |
| candidates.ts | 2D | 0 | 0 | 4 |
| channels.ts | 2D | 0 | 0 | 1 |
| evidence.ts | 2D | 0 | 0 | 1 |
| exclusion.ts | 2D | 0 | 0 | 1 |
| hook.ts | 2D | 0 | 0 | 2 |
| indirect.ts | 2D | 2 (`#ffffff` L254, L302) | 0 | 2 |
| rotation.ts | 2D | 0 | 0 | 1 |
| technique-cards.ts | 2D | 0 | 0 | 1 |
| xenon-tpc.ts | 2D | 1 + dark backdrop `rgba(8,8,24,0.65)` (L312) | 3 (L226, L347, L398) | 1 |

### detectors
| file | render | literal | additive | theme refs |
|---|---|---|---|---|
| _d1-common.ts | 2D | 1 (`#ffffff` default L15) | 1 (L249) | 1 |
| _d1-matter-a.ts | 2D | 0 | 0 | 1 |
| _d1-matter-b.ts | 2D | 0 | 2 (L333, L518) | 1 |
| _d2-common.ts | 2D | 0 | 0 | 0 |
| _d2-onion.ts | 2D | 0 | 0 | 0 |
| _d2-shower.ts | 2D | 0 | 0 | 0 |
| cloud-chamber.ts | 2D | 0 | 0 | 1 |
| energy-resolution.ts | 2D | 0 | 0 | 1 |
| frontier.ts | 2D | 0 | 0 | 1 |
| history.ts | 2D | 0 | 0 | 1 |
| hook.ts | 2D | 0 | 0 | 1 |
| matter-block.ts | 2D | 0 | 0 | 0 (uses helper colours) |
| momentum-resolution.ts | 2D | 0 | 0 | 1 |
| onion.ts | 2D | 0 | 0 | 1 |
| photon-regions.ts | 2D | 0 | 0 | 1 |
| signal-chain.ts | 2D | 0 | 2 (L102, L243) | 1 |
| signatures.ts | 2D | 0 | 0 | 1 |
| simulation.ts | 2D | 0 | 0 | 1 |
| tradeoffs.ts | 2D | 0 | 0 | 1 |
| trigger.ts | 2D | 0 | 0 | 1 |
| walkthrough-calorimeter.ts | 2D | 1 (`#111` L249) | 2 (L176, L257) | 1 |
| walkthrough-muon.ts | 2D | 0 | 0 | 1 |
| walkthrough-rich.ts | 2D | 0 | 2 (L160, L233) | 1 |

### heavy-ion
| file | render | literal | additive | theme refs |
|---|---|---|---|---|
| _s1-common.ts | 2D | 1 (QCOL palette L6) | 0 | 0 |
| _s2-draw.ts | 2D | 2 (CHARGE_POS/NEG L49-50) | 0 | 0 |
| _s2-nuclei.ts | 2D | 1 | 0 | 0 |
| _s2-tracks.ts | 2D | 0 | 0 | 0 |
| _s3-common.ts | 2D | 3 (`FG='#ffffff'` L243, default L12) | 0 | 1 |
| bes-signals.ts | 2D | 0 | 0 | 1 |
| collision.ts | 2D | 3 (`rgba(0,0,0,0)` L376, `rgba(12,10,14,.9)` L392, `rgba(255,255,255,.9)` L421) | 0 | 1 |
| confinement.ts | 2D | 2 (`rgba(255,181,71,..)` L214-215) | 0 | 11 |
| cosmic-timeline.ts | 2D | 1 (`rgba(255,243,220,0.55)` L183) | 1 (L182) | 11 |
| event-replay.ts | 2D | 0 | 0 | 1 |
| flow.ts | 2D | 0 | 0 | 1 |
| frontier.ts | 2D | 0 | 0 | 1 |
| geometry.ts | 2D | 0 | 0 | 1 |
| hook.ts | 2D | 0 | 1 (L81) | 2 |
| jet.ts | 2D | 0 | 0 | 1 |
| phase-diagram.ts | 2D | 7 (`#b3402f`, `#d96a3a`, `#e4684f` L188-283) | 0 | 9 |
| pid.ts | 2D | 0 | 0 | 1 |
| quarkonium.ts | 2D | 0 | 0 | 1 |
| stopping.ts | 2D | 1 (`BARYON '#6fa8ff'` L20) | 0 | 1 |
| thermometers.ts | 2D | 0 | 0 | 1 |
| walkthrough-collider.ts | 2D | 0 | 0 | 1 |
| walkthrough-fixed-target.ts | 2D | 0 | 0 | 1 |

### neutrinos
| file | render | literal | additive | theme refs |
|---|---|---|---|---|
| _n1-common.ts | 2D | 1 (`#ffffff` L15) | 0 | 1 |
| _n2-common.ts | 2D | 1 (`rgba(0,0,0,0)` L84) | 2 (L80, L96) | 0 |
| beta-decay.ts | 2D | 0 | 0 | 1 |
| cevns.ts | 2D | 0 | 0 | 1 |
| dbd-spectrum.ts | 2D | 0 | 0 | 1 |
| flavours.ts | 2D | 0 | 0 | 1 |
| frontier.ts | 2D | 0 | 0 | 1 |
| hook.ts | 2D | 0 | 0 | 2 |
| ibd.ts | 2D | 0 | 0 | 1 |
| interactions.ts | 2D | 0 | 0 | 1 |
| lartpc.ts | 2D | 0 | 0 | 1 |
| neutrino-telescope.ts | 2D | 0 | 0 | 1 |
| oscillation.ts | 2D | 1 (`#0b0e14`, `#ffffff` L197) | 0 | 1 |
| radiochem.ts | 2D | 0 | 0 | 1 |
| site.ts | 2D | 0 | 0 | 1 |
| sources.ts | 2D | 1 (`rgba(61,123,255,0.12)` L98) | 0 | 1 |
| water-cherenkov.ts | 2D | 0 | 0 | 1 |

### semiconductor-detectors
| file | render | literal | additive | theme refs |
|---|---|---|---|---|
| _sc1-common.ts | 2D | 3 (`#ffffff` L18, `rgba` helper L337) | 0 | 1 |
| _sc1-induction.ts | 2D | 0 | 0 | 0 |
| _sc2-common.ts | 2D | 0 | 0 | 1 |
| _sc3-common.ts | 2D | 1 (`#ffffff` L39) | 0 | 1 |
| _sc3-sheet.ts | 2D | 0 | 0 | 0 |
| band-gap.ts | 2D | 0 | 0 | 1 |
| camera-vs-particle.ts | 2D | 0 | 0 | 1 |
| cbm-silicon.ts | 2D | 0 | 0 | 1 |
| charge-ladder.ts | 2D | 0 | 0 | 1 |
| charge-sharing.ts | 2D | 1 (`#11...` label L131) | 0 | 1 |
| drift.ts | 2D | 0 | 0 | 1 |
| future.ts | 2D | 0 | 0 | 1 |
| hook.ts | 2D | 6 (`#000` L332, L373, L405; white gradient L205-207) | 0 | 1 |
| its3-bending.ts | 2D | 0 | 0 | 1 |
| its3.ts | 2D | 0 | 0 | 1 |
| iv-curve.ts | 2D | 0 | 0 | 1 |
| junction.ts | 2D | 0 | 0 | 1 |
| lab-pipeline.ts | 2D | 3 (`#ff8a8a` L231, L238, L239) | 1 (L230) | 1 |
| mip-charge.ts | 2D | 0 | 0 | 1 |
| radiation-damage.ts | 2D | 0 | 0 | 1 |
| signal-induction.ts | 2D | 4 (`#ffffff` L147, L207, L226) | 0 | 1 |
| strip.ts | 2D | 0 | 0 | 1 |
| testbeam.ts | 2D | 0 | 0 | 1 |
| walkthrough-hybrid.ts | 2D | 0 | 0 | 1 |
| walkthrough-its3-heavyflavour.ts | 2D | 0 | 0 | 1 |
| walkthrough-lgad.ts | 2D | 1 (L322) | 0 | 1 |
| walkthrough-maps.ts | 2D | 0 | 0 | 1 |
| zoo-more.ts | 2D | 0 | 0 | 1 |

### Helper files that most scenes depend on (convert first)

Importers counted by grep of relative imports. Earlier count for `common/_draw.ts` is across topics.

| helper | importers | literal | additive | why it matters |
|---|---|---|---|---|
| common/_draw.ts | 23 | 0 | 0 | already clean; the model to copy |
| semiconductor-detectors/_sc3-common.ts | 10 | 1 | 0 | fadeStage, `fgColor` default `#ffffff` |
| detectors/_d2-common.ts | 10 | 0 | 0 | no literals, but check for helper callers |
| semiconductor-detectors/_sc1-common.ts | 9 | 3 | 0 | `fgColor` `#ffffff`; rgba helper |
| detectors/_d1-common.ts | 9 | 1 | 1 (L249, glow) | glow uses `lighter` |
| neutrinos/_n2-common.ts | 8 | 1 | 2 (L80, L96) | no theme refs at all; whole helper unthemed |
| neutrinos/_n1-common.ts | 7 | 1 | 0 | `fgColor` `#ffffff` L15 |
| heavy-ion/_s3-common.ts | 7 | 3 | 0 | exported `FG='#ffffff'` (L243) used by scenes |
| semiconductor-detectors/_sc2-common.ts | 6 | 0 | 0 | theme ok |
| dark-matter/_dm1-common.ts | 6 | 2 | 0 | `rgba` string builder; `#` parsing |
| heavy-ion/_s1-common.ts | 4 | 1 | 0 | QCOL fixed palette |
| detectors/_d2-onion.ts | 4 | 0 | 0 | theme-free |
| dark-matter/_dm2-common.ts | 4 | 0 | 1 (L12) | glow with `lighter` |
| dark-matter/_dm1-rotation.ts | 4 | 0 | 0 | theme-free |

Priority to convert first: `neutrinos/_n2-common.ts` (8 importers, zero theme refs, two `lighter`), `detectors/_d1-common.ts` (9 importers, glow), `semiconductor-detectors/_sc1-common.ts` and `_sc3-common.ts` (19 importers together, `#ffffff` default), `heavy-ion/_s3-common.ts` (7 importers, `FG`), `dark-matter/_dm2-common.ts` (glow, `lighter`).

## Five-line summary of worst offenders

1. `dark-matter/xenon-tpc.ts`: hard dark backdrop `rgba(8,8,24,0.65)` (L312), white `PALE` strokes (L321, L337), 3 additive `lighter` passes (L226, L347, L398).
2. `semiconductor-detectors/signal-induction.ts`: `#ffffff` strokes and labels at L147, L207, L226, which vanish on a light background.
3. `semiconductor-detectors/hook.ts`: black `#000` fills at L332, L373, L405, plus a white gradient at L205-207.
4. `neutrinos/_n2-common.ts` (8 importers): two `lighter` passes (L80, L96), no theme refs; fixing it unblocks many scenes.
5. `heavy-ion/phase-diagram.ts`: 7 hard-coded hex colours (L188-283) with fixed accents; plus `heavy-ion/_s3-common.ts` `FG='#ffffff'` (L243) used across heavy-ion.

Timing summary for Part A: the worst are `neutrinos/ibd.ts` (other track), `semiconductor-detectors/mip-charge.ts` (whole crossing 1.6 s), `semiconductor-detectors/charge-ladder.ts` (0.8 s jump), `neutrinos/lartpc.ts` (1.5 s ionize), and `neutrinos/radiochem.ts` (electron drop 0.7 s). Systemic: `fadeStage` default tau 0.3 (`_sc3-common.ts:58`) and canvas default tau 0.35 make most transitions finish in about 1 s.
