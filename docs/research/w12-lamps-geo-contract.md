# LAMPS geometry contract (`src/scenes/heavy-ion/_hi12l-geo.ts`)

Owner of this contract and of `lamps.ts` / `_hi12l-phys.ts`: track W12-lamps (Opus). Owner of `_hi12l-geo.ts`
(+ `_hi12l-geo-*.ts`): the geometry agent (Sonnet). The stub in the tree already has every export below with placeholder
shapes, so the scene runs now; the geometry agent replaces the bodies, **not the signatures**. Anything that has to change
in the API: ask the lead.

Fact sheet for dimensions: `docs/research/w12-lamps.md`. Where the sheet gives no value, keep the placeholder and say so in
the file header ("drawn, not sourced").

## Frame and units
- Metres. Beam along **+z**, **y up**, x = beam-left seen from upstream (right-handed). **Target centre at the origin.**
- Solenoid field along +z (tracks curl in x–y). The scene draws tracks in this frame, so TPC, ToF, NDA must sit where the
  `G` numbers say (the scene reads `G`, never its own copies).
- Hall floor at `y = G.floorY` (only for a faint floor grid, optional).

## Exports
```ts
import type * as THREE_NS from 'three';
export type V3 = [number, number, number];

/** Every dimension the scene/physics needs. Plain numbers, no THREE (phys imports it without three). */
export const G: {
  magnet: { len: number; w: number; h: number; boreR: number; zc: number };   // outer box, bore radius, centre z
  tpc: { rIn: number; rOut: number; rOct: number; z0: number; z1: number;       // active radii; octagon (outer barrel, circumradius or apothem: say which); z0 = pad plane (upstream), z1 = cathode
         sectors: number; padW: number; padL: number; pads: number;            // 8, 0.003, 0.010, 21584 (pad 3 mm wide in φ, 10 mm long in r)
         vDrift: number };                                                       // m/µs (placeholder 0.06 = 6 cm/µs)
  tof: { r: number; len: number; zc: number; nBarrel: number; fz: number; fRIn: number; fROut: number; nFwd: number }; // barrel bars (r of bar centres) + forward disc at z = fz
  beamline: { zSC: number; zBDC: [number, number]; pipeR: number; zStart: number };  // start counter, two BDCs (upstream, z < 0), pipe radius, where the drawn pipe starts
  nda: { dist: number; angle: number; w: number; h: number; layers: number; perLayer: number; bar: number; vetoGap: number; nVeto: number };
     // dist = target → front face centre (m); angle = rotation of the array's axis about +y from the beam axis (rad, + = toward +x);
     // w × h front face; layers × perLayer bars, bar = bar thickness (0.10); veto wall in front at vetoGap
  floorY: number;
};

export interface IndexedBars {
  mesh: THREE_NS.InstancedMesh;     // one instance per bar / pad; instanceColor allocated; material transparent
  count: number;
  /** Instance index of the element containing world point p (metres), or -1. Must be fast (called ~10⁴ times per event). */
  index(p: V3): number;
  /** World centre of instance i. */
  centre(i: number): V3;
  /** Paint every instance with c (rest colour). */
  reset(c: THREE_NS.Color): void;
}

export interface LampsGeo {
  /** Root group (metres, frame above). The scene adds it to its THREE.Scene. */
  group: THREE_NS.Group;
  /** Sub-groups the scene fades separately (opacity via a fader over all materials below each group). */
  parts: {
    magnetFar: THREE_NS.Group;   // the half of the solenoid yoke/cryostat with x < 0 (always drawn)
    magnetNear: THREE_NS.Group;  // the half with x > 0 (faded out to open the magnet: "cutaway")
    tpc: THREE_NS.Group;         // field cage: octagonal outer barrel, circular inner barrel, field strips (a few lines), cathode at z1
    padPlane: THREE_NS.Group;    // readout end at z0: sector outlines + the pad instanced mesh (`pads.mesh` lives here)
    tof: THREE_NS.Group;         // barrel ToF bars + forward ToF disc
    beamline: THREE_NS.Group;    // beam pipe upstream, start counter, 2 BDCs, target foil holder
    target: THREE_NS.Object3D;   // the target foil only (small; the scene may scale/flash it)
    nda: THREE_NS.Group;         // neutron detector array (bars + frame) and the veto wall
  };
  pads: IndexedBars;    // pad plane: index(p) uses p[0], p[1] only (x, y at the pad plane); LOD below
  tofBars: IndexedBars; // barrel + forward bars together
  ndaBars: IndexedBars; // layers × perLayer neutron bars
  veto: IndexedBars;    // veto bars
  dispose(): void;
}

/** c = Stage3D colours (bg, fg, accent, accent2, mix(k) = bg→fg). quality = ctx.quality (0.25 … 1). */
export function buildLamps(T: typeof THREE_NS, c: { bg: THREE_NS.Color; fg: THREE_NS.Color; accent: THREE_NS.Color; accent2: THREE_NS.Color; mix(k: number): THREE_NS.Color }, dark: boolean, quality: number): LampsGeo;
```

## Drawing rules (O12 light/dark, "the standard")
- `MeshBasicMaterial` / `LineBasicMaterial` only (the stage has no lights), every material `transparent: true` with its
  own base opacity (the scene multiplies it with fader alpha). `depthWrite: false` on see-through shells.
- Colours only from `c`: structure = `c.mix(k)` (k ≈ 0.25–0.6), outlines `c.fg` at low opacity, **nothing in accent /
  accent2** (the scene uses those for hits and tracks). Solenoid = translucent shell + edges, so tracks inside stay visible.
- Pads, ToF, NDA, veto bars: rest colour `c.mix(0.22)` (light) / `c.mix(0.3)` (dark); the scene recolours instances.
- Real geometry from the fact sheet: octagonal outer TPC barrel, circular inner barrel, 8 pad-plane sectors, pads
  3 × 10 mm (21,584 at full LOD), ToF barrel bars around the TPC + forward disc, NDA = 8 layers × 20 horizontal bars
  10 × 10 × 200 cm (if the sheet confirms), veto wall bars in front. Anything thinned out → header comment.
- LOD: `quality ≥ 0.75` all 21,584 pads; below that merge pads 2 × 2 (or 4 × 1) — `pads.index()` must then return the
  merged index. Field-strip lines: draw every 10th strip or fewer (they are 2.5 mm apart: a solid look is fine).
  Everything over a few hundred pieces is an `InstancedMesh`. Dispose every geometry/material/texture in `dispose()`.
- Module size: `_hi12l-geo.ts` ≲ 25 kB.

## What each state shows (the scene does the fading; listed so the geometry is built for it)
| state | camera / scale | magnetNear | magnetFar | tpc | padPlane | tof | beamline | nda |
|---|---|---|---|---|---|---|---|---|
| `goal` | whole setup, magnet → NDA (~8 m), from the side above | 1 | 1 | 0.3 | 0.3 | 0.3 | 1 | 1 |
| `collision` | zoom from setup into the target (micro view of the nuclei, fm, own group in `lamps.ts`) | 0 | 0.3 | 0.15 | 0 | 0 | 0.6 | 0.2 |
| `tpc` | inside the opened magnet: TPC, tracks, drift to the pad plane, pads light | 0 | 0.5 | 1 | 1 | 0.6 | 0.6 | 0 |
| `pid` | same, closer; tracks coloured by particle type | 0 | 0.4 | 0.8 | 1 | 0.4 | 0.4 | 0 |
| `neutrons` | magnet → NDA, neutron paths (dashed), bars light by time | 0.4 | 1 | 0.3 | 0.2 | 0.6 | 0.6 | 1 |
| `ratios` | whole setup, slightly closer | 0.6 | 1 | 0.6 | 0.6 | 0.6 | 1 | 1 |
| `status` | whole setup, magnet closed; a cosmic muon crosses the TPC (no field) | 1 → 0.3 | 1 | 1 | 1 | 1 | 1 | 1 |

## Constants for `src/data/heavy-ion.ts` (Haiku, own block `LAMPS` after `HI`, from the fact sheet)
Printed on the page (text / HUD) — need a source each:
- `LAMPS_STATUS` (value [2021, 2035], note = exact status sentence; years of: magnet installed, SCL2 target)
- `LAMPS_SOLENOID_T` (max field, 1 T), `LAMPS_SOLENOID_BORE_M` (1.61 m bore diameter), `LAMPS_SOLENOID_DIM_M` ([3.0, 2.2, 2.25] L × W × H)
- `LAMPS_TPC_R_M` ([0.105, 0.5035] active radii), `LAMPS_TPC_DRIFT_M` (1.2), `LAMPS_TPC_PADS` (21584), `LAMPS_TPC_PAD_MM` ([3, 10]),
  `LAMPS_TPC_SECTORS` (8), `LAMPS_TPC_VDRIFT_CM_US` (> 6, P-20), `LAMPS_TPC_GEMS` (4, quadruple GEM)
- `LAMPS_NDA_BARS` ([160, 20] neutron bars, veto bars as built 2018; +60 veto 2022), `LAMPS_NDA_BAR_CM` ([10, 10, 200]), `LAMPS_NDA_DEPTH_CM` (80)
- `LAMPS_NDA_TIME_RES_PS` (309 FWHM, cosmic test)
- `LAMPS_BEAM_MAX_MEV_U` (250 for ¹³²Sn, design), `RAON_SCL2_MEV_U` (200, uranium)
- `LAMPS_SYSTEMS_NZ` (N/Z: ¹⁰⁶Sn+¹¹²Sn 1.18, ¹¹²Sn+¹¹²Sn 1.24, ¹²⁴Sn+¹²⁴Sn 1.48, ¹³²Sn+¹²⁴Sn 1.56)
Shape only (not printed unless sourced): `LAMPS_NDA_DIST_M`, `LAMPS_NDA_ANGLE_DEG`, `LAMPS_TARGET_Z_M` (target position
relative to the TPC), ToF radii.
Until Haiku lands them, `lamps.ts` reads placeholders from its own local table and prints nothing that is not in it.
