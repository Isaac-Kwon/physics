# W12-belle2 — geometry contract for `src/scenes/detectors/_d12b-geo.ts`

Owner of this contract: W12-belle2 (Opus, scene + design). Owner of the geometry file after hand-off: the Sonnet geometry
agent. The main scene `src/scenes/detectors/belle2.ts` (scene id `det.belle2`) imports **only** what is listed here. The stub
in the tree already has every export with simple shapes and working lookups; replace the visuals, keep the signatures and
the behaviour of the lookup functions (the event generator and the hit overlays depend on them).

Files the geometry agent may write: `src/scenes/detectors/_d12b-geo.ts` and new `src/scenes/detectors/_d12b-geo-*.ts`.
Nothing else (no data file, no json, no shared/). Dimensions come from the fact sheet `docs/research/w12-belle2.md`
(geometry table); keep a short source note next to each number in `GEO`. Anything approximated or thinned out (e.g. "one
CDC wire in 8 drawn") goes in the file header comment.

## Frame and units
- **Metres**, right-handed. **z** = solenoid axis, **+z = forward** = direction of the 7 GeV electron beam (HER) and of the
  boost; the ARICH and the forward ECL end cap are at +z. **y up**, x horizontal. Origin = nominal interaction point (IP).
- φ = atan2(y, x), θ = polar angle from +z.
- The beams cross at 83 mrad in the x–z plane; the scene draws them (not the geometry file).

## Exports

```ts
import type * as THREE_NS from 'three';
import type { Stage3D, V3 } from '../shared/orbit';

export type PartId = 'beampipe' | 'pxd' | 'svd' | 'cdc' | 'top' | 'arich' | 'ecl' | 'solenoid' | 'klm';
export const PARTS: readonly PartId[];

/** Layout numbers (metres, radians) used by the event generator and the hit overlays. Real values from the fact sheet. */
export const GEO: {
  beampipeR: number;
  /** One entry per layer (PXD: 2, SVD: 4). r = mean radius of the sensitive layer; n = ladders; w = ladder width; z0..z1 = active length. */
  pxd: { r: number; n: number; w: number; z0: number; z1: number }[];
  svd: { r: number; n: number; w: number; z0: number; z1: number }[];
  /** 56 layers, inner to outer. n = drift cells (sense wires) in the layer (sum 14336); stereo = stereo angle in rad (0 = axial); phi0 = phi of cell 0. */
  cdc: { rIn: number; rOut: number; z0: number; z1: number; layers: { r: number; n: number; stereo: number; phi0: number }[] };
  /** n bars at inner radius r; w = width (across), t = thickness (radial), z0..z1 = quartz; readout (prism + MCP-PMTs) at the BACKWARD end, prism from zPrism to z0; mirror at z1. */
  top: { n: number; r: number; w: number; t: number; z0: number; z1: number; zPrism: number };
  /** Two aerogel layers (each tAero thick) starting at zAero, photon detector (HAPD) plane at zDet; annulus rIn..rOut; hapd = HAPD side length. */
  arich: { zAero: number; tAero: number; zDet: number; rIn: number; rOut: number; hapd: number };
  /** CsI(Tl) crystals. Barrel: front faces on the cylinder rIn, nTheta rings x nPhi; end caps: front faces on the planes z = fwd.z / bwd.z, rings with nPhi each. theta ranges in rad. depth = crystal length. */
  ecl: {
    depth: number;
    barrel: { rIn: number; th0: number; th1: number; nTheta: number; nPhi: number };
    fwd: { z: number; th0: number; th1: number; rings: number[] };
    bwd: { z: number; th0: number; th1: number; rings: number[] };
  };
  solenoid: { r: number; z0: number; z1: number };
  /** KLM. Barrel: octagon, apothems (m) of the active layers (15), z0..z1. End caps: z of the active layers (14 each, |z| increasing), annulus rIn..rOut. */
  klm: { barrel: { layers: number[]; z0: number; z1: number }; fwd: { layers: number[]; rIn: number; rOut: number }; bwd: { layers: number[]; rIn: number; rOut: number } };
  /** Cutaway: the azimuth range [phi0, phi1] (rad) removed from every part outside the CDC (and from the CDC wires) so the inside shows. */
  cut: { phi0: number; phi1: number };
};

export interface Belle2Geo {
  /** Add to the stage scene. Everything is under it. */
  root: THREE_NS.Group;
  part: Record<PartId, THREE_NS.Group>;
  /** Opacity multiplier for a part, 0..1 (0 = group.visible = false). Base opacities are the geometry agent's choice. */
  setAlpha(p: PartId, a: number): void;
  /** 0 = neutral colour, 1 = topic accent (lerp of the line / face colours). Used to point at "the part this step is about". */
  setAccent(p: PartId, k: number): void;
  /** ECL lookup, index space 0..eclCount-1 (order: fwd end cap rings, barrel rings, bwd end cap rings; ring-major, phi-minor). */
  eclCount: number;
  /** Crystal hit by a straight line from the IP with polar angle theta and azimuth phi; -1 in gaps / beam holes. */
  eclCell(theta: number, phi: number): number;
  /** Up to 8 neighbours (same ring +-1 in phi, nearest crystals in the adjacent rings). */
  eclNeighbours(i: number): number[];
  /** Transform taking a unit cube (-0.5..0.5) to crystal i (x = phi direction, y = theta direction, z = along the crystal, pointing away from the IP). */
  eclMatrix(i: number, out: THREE_NS.Matrix4): THREE_NS.Matrix4;
  /** TOP bar k (0..n-1): centre of the quartz bar, unit vectors u (across the width), v (radially out), w (+z). */
  topFrame(k: number): { c: V3; u: V3; v: V3; w: V3 };
  /** Good anchor points for HUD labels (outside the cut, not inside another part). */
  labelPos: Record<PartId, V3>;
  dispose(): void;
}

export function buildBelle2Geo(T: typeof THREE_NS, o: { c: Stage3D['c']; dark: boolean; quality: number }): Belle2Geo;
```

## Drawing rules
- Light/dark (BUILD.md O12): colours only from `o.c` (`c.mix(k)` = bg→fg, `c.accent`, `c.accent2`); no additive blending
  (the geometry is not light). Mostly hairline `LineSegments` outlines + very faint faces (`MeshBasicMaterial`, transparent,
  `depthWrite: false`, `DoubleSide`). The event (tracks, hits, light) is drawn on top by the scene and must stay the
  strongest thing in the picture: keep base opacities of the structure low (faces ≲ 0.08, lines ≲ 0.5).
- `InstancedMesh` for repeated parts (ECL crystals 8736, TOP bars, HAPDs, ladders, KLM modules). `frustumCulled = false`
  on big instanced meshes. Everything created must be disposable (the stage traverses the scene and disposes geometries and
  materials; `dispose()` for anything else).
- LOD by `o.quality` (0.25–1): ECL crystals always all drawn (one InstancedMesh); CDC: draw a sample of wires
  (e.g. every 8th cell of every 2nd layer at quality 1, fewer below) plus the end-plate outlines; HAPD/MCP-PMT detail only at
  quality ≥ 0.5. Scene chunk budget: geometry file(s) ≲ 25 kB together.
- Cutaway: remove `GEO.cut` from ECL, TOP, solenoid, KLM (barrel and end caps) and the CDC outer wall; keep the full
  VXD and beam pipe (they are small). Camera default looks from +x, +y, slightly backward (−z) into the cut.
- Real shape where it is cheap: KLM barrel is an **octagon** (iron plates + gaps), end caps square-ish/annular as in the
  fact sheet; TOP = 16 flat bars with the prism at the backward end; ECL barrel crystals point to the IP (projective);
  PXD/SVD ladders are flat planks in a windmill (tilted) arrangement.

## What each state shows (the scene calls setAlpha / setAccent; listed so the visuals read well at those levels)
| state | camera (target, radius) | visible parts (alpha) | accent |
|---|---|---|---|
| `collide` | IP, ~14 m, whole detector | all (1) | — |
| `boost` | IP, ~1 mm (µm scale) | none (the scene draws beams and B flights) | — |
| `vertex` | IP, ~0.35 m, then ~2 mm | beampipe 1, pxd 1, svd 1, cdc 0.25 | pxd, svd |
| `tracking` | IP, ~4 m end-on-ish | cdc 1, pxd/svd 0.5, top 0.3 | cdc |
| `pid` | (0, 0.9, 0.6), ~4.5 m | top 1, arich 1, cdc 0.3, ecl 0.25 | top, arich |
| `calo` | IP, ~11 m | ecl 1, solenoid 0.6, klm 1, top 0.3 | ecl, klm |
| `event` | IP, ~13 m | all 0.6 | — |
The camera near plane follows the radius (the scene does this), so parts must look fine from 2 mm to 15 m.

## Not the geometry file's job
Beams, B flights, tracks, all hits (VXD dots, CDC cells, TOP photons, ARICH rings, lit crystals, KLM hits), HUD labels,
insets, controls: the scene draws them using the lookups above.

## Constants for `src/data/detectors.ts` (Haiku, from the fact sheet) — printed numbers
Block `/** Belle II at SuperKEKB (W12-belle2) */` with `const BELLE2_*` source strings; names the scene and MDX use:
`BELLE2_BEAM_E_GEV` [7, 4] · `BELLE2_ECM_GEV` 10.58 · `BELLE2_BOOST_BG` 0.28 · `KEKB_BEAM_E_GEV` [8, 3.5] ·
`KEKB_BOOST_BG` 0.425 · `BELLE2_MEAN_DZ_UM` 130 · `KEKB_MEAN_DZ_UM` 200 · `BELLE2_CROSSING_MRAD` 83 ·
`BELLE2_B_FIELD_T` 1.5 · `BELLE2_BEAMPIPE_R_MM` 10 · `BELLE2_PXD_R_MM` [14, 22] · `BELLE2_SVD_R_MM` [39, 135] ·
`BELLE2_CDC_WIRES` 14336 · `BELLE2_CDC_LAYERS` 56 · `BELLE2_CDC_R_MM` [160, 1130] · `BELLE2_TOP_BARS` 16 ·
`BELLE2_TOP_BAR_CM` [260, 45] · `BELLE2_ARICH_N` [1.045, 1.055] · `BELLE2_ARICH_KPI_GEV` [0.4, 4] ·
`BELLE2_ECL_CRYSTALS` 8736 · `BELLE2_ECL_LENGTH_CM` 30 · `BELLE2_KLM_IRON_CM` 4.7 · `BELLE2_KLM_LAYERS` [15, 14] ·
`BELLE2_PEAK_LUMI` 5.2e34 · `BELLE2_Y4S_FB` [757, 711] · `BELLE2_STATUS` [2019, 2032].
W12-belle2 has already put this block in with the sources it found (Physics Book arXiv:1808.10567 §2.6, §3, Table 17;
TDR arXiv:1011.0352 ch. 10–11; SVD paper arXiv:2201.09824; KEK press release 2026-06-05; EPPSU input arXiv:2503.24155);
Haiku cross-checks each against the fact sheet and corrects values/sources, keeping the names.
