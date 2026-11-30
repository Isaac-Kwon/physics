/**
 * Numbers for the "Building a detector" page (PLAN §10 B12): the case of ALICE ITS2 and its ALPIDE chip.
 * Each value carries its source. Design targets come from the ITS Upgrade TDR; as-built values from the ITS2
 * construction / LS2 papers. Where a value is an estimate made for this page (not quoted in a source) the note says so.
 *
 * What could not be reached while writing (2026-11-30): the TDR PDF itself (CDS and the IOP PDF were not readable by the
 * fetch tools). TDR values below are therefore taken from sources that reproduce the TDR tables and cite them:
 *   - REIDT: F. Reidt for ALICE, "Upgrade of the ALICE Inner Tracking System", PoS (Vertex 2014) 007, arXiv:1411.1802
 *            (Table 1 = TDR "general pixel-chip requirements"; layout, rates, radiation).
 *   - POONSAWAT: W. Poonsawat et al., Int. J. Mod. Phys. E (2017), arXiv:1706.02110 (Table 5 = TDR outer-barrel stave
 *            material breakdown; Table 1 = ITS1 vs ITS2 layout).
 *   - GOMEZ: C. Gargiulo, M. Gómez Marzoa, "Thermal performance of lightweight cooling systems for the ALICE ITS upgrade",
 *            Forum on Tracking Detector Mechanics, DESY, 1 July 2014 (slides; quotes the TDR for the stave mass and X/X0).
 * As built:
 *   - LS2:     ALICE Collaboration, "ALICE upgrades during the LHC Long Shutdown 2", JINST 19 (2024) P05062,
 *              arXiv:2302.01238 (§2.3 ALPIDE, §3.2 ITS2, Tables 1, 3, 4, 5).
 *   - COLELLA: D. Colella for ALICE, "ALICE Inner Tracking System Upgrade: construction and commissioning",
 *              arXiv:1912.12188 (2019) (production numbers and yields).
 *   - SNOEYS:  W. Snoeys, "CMOS monolithic sensors" (DESY, 2017), slides: prototype sequence Explorer → ALPIDE.
 *   - PDG:     Particle Data Group, Review of Particle Physics (D⁰ lifetime, radiation lengths, multiple scattering).
 *   - ALPIDE:  ALPIDE Operations Manual v0.3 (draft, July 2016): pad types, pad coordinates, which pads may stay unbonded.
 */

export interface BldConst {
  value: number | readonly number[];
  unit: string;
  note: string;
  source: string;
}

const TDR = 'ALICE ITS Upgrade TDR, J. Phys. G 41 (2014) 087002 (CERN-LHCC-2013-024)';
const REIDT = `${TDR}, Table 1, as reproduced in F. Reidt, PoS(Vertex2014)007, arXiv:1411.1802`;
const POONSAWAT = `${TDR}, outer-barrel stave table, as reproduced in W. Poonsawat et al., arXiv:1706.02110, Table 5`;
const GOMEZ = 'C. Gargiulo, M. Gómez Marzoa, Forum on Tracking Detector Mechanics, DESY, 1 July 2014 (slides)';
const LS2 = 'ALICE, JINST 19 (2024) P05062, arXiv:2302.01238';
const COLELLA = 'D. Colella for ALICE, arXiv:1912.12188 (2019)';
const SNOEYS = 'W. Snoeys, CMOS monolithic sensors, DESY (2017), slides';
const PDG = 'Particle Data Group, Review of Particle Physics';
const ALPIDE = 'ALICE ITS ALPIDE development team, ALPIDE Operations Manual, version 0.3 (draft, 25 July 2016)';

/**
 * ALPIDE type-B pads (the ones the flex is bonded to), pad centres in µm, chip frame of the manual: x along the 30 mm edge,
 * y across the 15 mm (y = 0 at the periphery edge). One row along the periphery (B), five rows over the matrix (C–G).
 * `loose`: pads the manual marks as "can be left unconnected" (light grey in its Fig. 2.4). Source: ALPIDE manual v0.3, Table 2.7.
 */
export const ALPIDE_PAD_ROWS: readonly { row: string; y: number; x: readonly number[]; loose?: readonly number[] }[] = [
  {
    row: 'B',
    y: 525,
    x: [1057.62, 2157.62, 4357.62, 5457.62, 6557.62, 7657.62, 8757.62, 9857.62, 12057.62, 13157.62, 16897.62, 17997.62, 20197.62, 21297.62, 22397.62, 23497.62, 24597.62, 25697.62, 26797.62, 27897.62, 28997.62],
    loose: [0, 1, 4, 5, 18, 19, 20],
  },
  { row: 'C', y: 7890.88, x: [2105.16, 3947.28, 5789.4, 7631.52, 9473.64, 11315.76, 13157.88, 15000, 16842.12, 18684.24, 20526.36, 22368.48, 24210.6, 26052.72, 27894.84] },
  { row: 'D', y: 9906.88, x: [2105.16, 3947.28, 5789.4, 7631.52, 9473.64, 11315.76, 13157.88, 15000, 16842.12, 18684.24, 20526.36, 22368.48, 24210.6, 26052.72, 27894.84] },
  { row: 'E', y: 11465.92, x: [2105.16, 5789.4, 9473.64, 13157.88, 16842.12, 20526.36, 24210.6, 27894.84] },
  { row: 'F', y: 13723.84, x: [2105.16, 5789.4, 9473.64, 13157.88, 16842.12, 20526.36, 24210.6, 27894.84] },
  { row: 'G', y: 14395.84, x: [3947.28, 7631.52, 11315.76, 15000, 18684.24, 22368.48, 26052.72] },
];

export const BLD = {
  // ---- physics goal --------------------------------------------------------------------------------------------
  D0_CTAU_UM: { value: 123, unit: 'µm', note: 'cτ of the D⁰ meson (122.9 µm).', source: PDG },
  D0_IMPROVE_RPHI: { value: 3, unit: '×', note: 'Pointing resolution better than ITS1 by ×3 in rφ at pT = 0.5 GeV/c.', source: `${TDR}; ${LS2} §1.1` },
  D0_IMPROVE_Z: { value: 5, unit: '×', note: 'Pointing resolution better than ITS1 by ×5 in z at pT = 0.5 GeV/c (TDR; LS2 paper quotes ×6).', source: `${TDR}; ${LS2} §1.1` },
  RATE_PBPB_KHZ: { value: 50, unit: 'kHz', note: 'Pb–Pb interaction rate to be read out (all of it, no trigger selection).', source: REIDT },
  RATE_PP_KHZ: { value: 400, unit: 'kHz', note: 'pp interaction rate in the TDR.', source: REIDT },
  READOUT_DESIGN_KHZ: { value: 100, unit: 'kHz', note: 'Pb–Pb readout rate the chip is specified for.', source: `${LS2}, Table 1` },
  ITS1_RATE_KHZ: { value: 1, unit: 'kHz', note: 'Readout limit of the old ITS (ITS1).', source: `${LS2} §1.2` },
  HIT_DENSITY_CM2: { value: 19, unit: 'cm⁻²', note: 'Mean hits per cm² per minimum-bias Pb–Pb event in the innermost layer.', source: REIDT },

  // ---- requirements (TDR) vs ITS1 and as built ---------------------------------------------------------------------
  R0_ITS1_MM: { value: 39, unit: 'mm', note: 'Innermost layer radius of ITS1.', source: REIDT },
  R0_TDR_MM: { value: 22, unit: 'mm', note: 'Innermost layer radius in the TDR.', source: REIDT },
  R_LAYERS_MM: { value: [23, 31, 39, 196, 245, 344, 393], unit: 'mm', note: 'Mean radii of the seven ITS2 layers as built.', source: `${LS2}, Table 4` },
  BEAMPIPE_R_ITS1_MM: { value: 29.8, unit: 'mm', note: 'Beam-pipe outer radius before the upgrade.', source: REIDT },
  BEAMPIPE_R_MM: { value: 19.8, unit: 'mm', note: 'Beam-pipe outer radius after the upgrade (beryllium, 0.8 mm wall).', source: REIDT },
  BEAMPIPE_WALL_MM: { value: 0.8, unit: 'mm', note: 'Beryllium wall of the new beam pipe (inner radius 18.2 mm, outer 19.8 mm).', source: REIDT },
  X0_BE_CM: { value: 35.28, unit: 'cm', note: 'Radiation length of beryllium.', source: PDG },
  X0_SI_CM: { value: 9.37, unit: 'cm', note: 'Radiation length of silicon.', source: PDG },
  X0_ITS1_PCT: { value: 1.14, unit: '% X0', note: 'Material per inner layer of ITS1.', source: POONSAWAT.replace('Table 5', 'Table 1') },
  X0_IB_TDR_PCT: { value: 0.3, unit: '% X0', note: 'Inner-barrel target per layer.', source: REIDT },
  X0_OB_TDR_PCT: { value: 0.8, unit: '% X0', note: 'Outer-barrel target per layer (Reidt quotes "about 0.9 %").', source: `${TDR}; ${GOMEZ}` },
  X0_IB_BUILT_PCT: { value: 0.36, unit: '% X0', note: 'Inner barrel per layer, as built.', source: `${LS2}, Table 3` },
  X0_OB_BUILT_PCT: { value: 1.1, unit: '% X0', note: 'Outer barrel per layer, as built.', source: `${LS2}, Table 3` },
  PITCH_ITS1_UM: { value: [50, 425], unit: 'µm', note: 'Pixel size of the ITS1 pixel layers (50 × 425 µm²).', source: REIDT },
  PITCH_UM: { value: [26.88, 29.24], unit: 'µm', note: 'ALPIDE pixel, 26.88 × 29.24 µm².', source: `${LS2} §2.3.1` },
  RES_IB_UM: { value: 5, unit: 'µm', note: 'Required spatial resolution, inner barrel (achieved: better than 5 µm).', source: `${REIDT}; ${LS2} §2.3.6` },
  RES_OB_UM: { value: 10, unit: 'µm', note: 'Required spatial resolution, outer barrel (achieved: 5 µm, same chip).', source: `${REIDT}; ${LS2}, Table 1` },
  INTEG_REQ_US: { value: 30, unit: 'µs', note: 'Required integration time: below 30 µs.', source: REIDT },
  INTEG_BUILT_US: { value: 10, unit: 'µs', note: 'ALPIDE integration time, about 10 µs.', source: `${LS2}, Table 1` },
  EFF_PCT: { value: 99, unit: '%', note: 'Required detection efficiency: above 99 %.', source: REIDT },
  FAKE_REQ: { value: 1e-5, unit: 'per pixel per event', note: 'TDR fake-hit rate limit (later specified as 10⁻⁶).', source: `${REIDT}; ${LS2}, Table 1` },
  FAKE_BUILT: { value: 1e-8, unit: 'per pixel per event', note: 'Average fake-hit rate in operation after masking under 0.1 ‰ of the pixels.', source: `${LS2} §3.2.7` },
  TID_IB_KRAD: { value: 700, unit: 'krad', note: 'Total ionising dose the inner barrel must survive, safety factor 10 included.', source: REIDT },
  NIEL_IB: { value: 1e13, unit: '1 MeV neq/cm²', note: 'Non-ionising fluence for the inner barrel, safety factor 10 included.', source: REIDT },
  TID_OB_KRAD: { value: 10, unit: 'krad', note: 'Outer barrel.', source: REIDT },
  POWER_REQ_IB: { value: 300, unit: 'mW/cm²', note: 'TDR power-density limit, inner barrel.', source: REIDT },
  POWER_REQ_OB: { value: 100, unit: 'mW/cm²', note: 'TDR power-density limit, outer barrel.', source: REIDT },
  TEMP_RANGE_C: { value: [20, 30], unit: '°C', note: 'Operating temperature of the chips (room temperature).', source: REIDT },

  // ---- the chip --------------------------------------------------------------------------------------------------
  CMOS_NM: { value: 180, unit: 'nm', note: 'TowerJazz 180 nm CMOS imaging-sensor process, deep p-well, up to six metal layers.', source: `${REIDT} §2.3; ${LS2} §2.3.1` },
  CHIP_MM: { value: [15, 30], unit: 'mm', note: 'Chip 15 × 30 mm².', source: `${LS2} §2.3.1` },
  CHIP_PIXELS: { value: [512, 1024], unit: 'pixels', note: '512 rows × 1024 columns.', source: `${LS2} §2.3.1` },
  EPI_UM: { value: [18, 30], unit: 'µm', note: 'High-resistivity epitaxial layer, typically 18–30 µm.', source: `${LS2} §2.3.1` },
  PIXEL_NW: { value: 40, unit: 'nW', note: 'Front-end power per pixel.', source: `${LS2} §2.3.2` },
  ENC_E: { value: 3.9, unit: 'e', note: 'Equivalent noise charge.', source: `${LS2} §2.3.2` },
  THR_E: { value: 100, unit: 'e', note: 'Typical threshold, below about 100 electrons.', source: `${LS2} §2.3.2` },
  PEAK_US: { value: 2, unit: 'µs', note: 'Front-end peaking time; discriminated pulse 5–6 µs.', source: `${LS2} §2.3.2` },
  P_ANALOG_MW: { value: 24, unit: 'mW', note: 'Analogue power per chip (typical).', source: `${LS2} §2.3.5` },
  P_DIGITAL_MW: { value: 130, unit: 'mW', note: 'Digital power per chip, nominal ITS2 conditions.', source: `${LS2} §2.3.5` },
  P_LINK_MW: { value: 52, unit: 'mW', note: 'High-speed data transmission unit (on every IB chip; on 1 OB chip in 7).', source: `${LS2} §2.3.5` },
  PD_IB: { value: 47, unit: 'mW/cm²', note: 'Power density, inner barrel.', source: `${LS2} §2.3.5` },
  PD_OB: { value: 35, unit: 'mW/cm²', note: 'Power density, outer barrel.', source: `${LS2} §2.3.5` },
  THICK_IB_UM: { value: 50, unit: 'µm', note: 'Chip thickness, inner barrel.', source: `${LS2}, Table 1; ${COLELLA}` },
  THICK_OB_UM: { value: 100, unit: 'µm', note: 'Chip thickness, outer barrel.', source: `${LS2}, Table 1; ${COLELLA}` },
  LINK_IB_GBPS: { value: 1.2, unit: 'Gb/s', note: 'Each IB chip sends its own data at up to 1.2 Gb/s.', source: `${LS2} §2.3.4` },
  LINK_OB_MBPS: { value: 400, unit: 'Mb/s', note: 'OB: one master chip per group of seven sends at 400 Mb/s.', source: `${LS2} §2.3.4` },
  CABLE_M: { value: 8, unit: 'm', note: 'Copper data links from the chips to the readout electronics, up to 8 m.', source: `${LS2} §2.3.4` },

  // ---- the stave and its systems ------------------------------------------------------------------------------------
  IB_STAVE_MM: { value: [271, 15], unit: 'mm', note: 'Inner-barrel stave: 9 chips in a row, 271 mm long, 15 mm wide.', source: `${LS2}, Table 4; ${GOMEZ}` },
  IB_STAVE_G: { value: 1.4, unit: 'g', note: 'Mass of the inner-barrel stave structure (no chips, no flex).', source: `${GOMEZ} (quoting the TDR)` },
  IB_STAVE_X0_PCT: { value: 0.29, unit: '% X0', note: 'IB stave material with services, design estimate.', source: `${GOMEZ} (quoting the TDR)` },
  FPC_AL_UM: { value: 25, unit: 'µm', note: 'IB flexible printed circuit: aluminium conductors 25 µm thick, voltage drop < 50 mV over the stave.', source: `${LS2} §3.2.1` },
  FPC_DROP_MV: { value: 50, unit: 'mV', note: 'Voltage drop along the IB flex, below 50 mV.', source: `${LS2} §3.2.1` },
  PAD_B_UM: { value: 300, unit: 'µm', note: 'ALPIDE type-B pad ("large pad over logic", for the flex): metal 300 µm, passivation opening 290 µm.', source: `${ALPIDE} §2.6, Fig. 2.6` },
  PADS_BONDED: { value: 67, unit: 'pads', note: '74 type-B pads per chip, less the 7 the manual marks as "can be left unconnected" (B00, B01, B04, B05, B18, B19, B20).', source: `${ALPIDE}, Table 2.7, Fig. 2.4` },
  FPC_GAP_MM: { value: 1, unit: 'mm', note: 'Gap between the chips and the flex above them, about 1 mm.', source: 'ITS2 module assembly, information from the author, from memory (no published source checked)' },
  WIRES_PER_PAD: { value: 3, unit: 'wires', note: 'Wire bonds per pad, from the flex down through a hole in the flex onto the chip pad.', source: 'ITS2 module assembly, information from the author (no published source checked)' },
  SUPPLY_V: { value: 1.8, unit: 'V', note: 'Analogue and digital supply of the chips.', source: `${LS2} §3.2.3; ${COLELLA}` },
  COOL_DESIGN_W_CM2: { value: [0.1, 0.15], unit: 'W/cm²', note: 'Power the cooling was designed for (0.15 W/cm² with margin), before the final chip existed.', source: GOMEZ },
  COOL_DT_K: { value: 2.4, unit: 'K', note: 'Mean chip − mean water temperature on an IB stave at 0.15 W/cm², 3 L/h (measured on a prototype).', source: GOMEZ },
  COOL_DTW_K: { value: 1.4, unit: 'K', note: 'Water temperature rise from inlet to outlet of an IB stave at 0.15 W/cm², 3 L/h (prototype test).', source: GOMEZ },
  COOL_FLOW_LH: { value: 3, unit: 'L/h', note: 'Water flow per IB stave in that test.', source: GOMEZ },
  COOL_DP_BAR: { value: 0.3, unit: 'bar', note: 'Pressure drop across an IB stave in that test.', source: GOMEZ },
  COOL_LEAKLESS_BAR: { value: 0.5, unit: 'bar', note: 'Leak-less water system: the loop runs below atmospheric pressure (p < 0.5 bar), so a hole sucks air in instead of spraying water.', source: GOMEZ },
  DEW_POINT_C: { value: 12, unit: '°C', note: 'Coolant must stay above the dew point of the cavern air, about 12 °C.', source: GOMEZ },
  T_UNIFORM_K: { value: 5, unit: 'K', note: 'Maximum temperature non-uniformity over the pixels.', source: GOMEZ },
  T_PIXEL_MAX_C: { value: 30, unit: '°C', note: 'Pixel temperature limit.', source: GOMEZ },
  WATER_T_TEST_C: { value: 16, unit: '°C', note: 'Mean water temperature in the IB prototype test (16.2 °C).', source: GOMEZ },
  N_STAVES: { value: 192, unit: 'staves', note: '12 + 16 + 20 inner, 24 + 30 + 42 + 48 outer.', source: `${LS2}, Table 4` },
  N_CHIPS: { value: 24120, unit: 'chips', note: '108 + 144 + 180 + 2688 + 3360 + 8232 + 9408.', source: `${LS2}, Table 4` },
  N_PIXELS: { value: 12.5e9, unit: 'pixels', note: 'About 12.5 billion pixels.', source: `${LS2} §3.2` },
  AREA_M2: { value: 10, unit: 'm²', note: 'Silicon area, about 10 m².', source: `${LS2} §3.2` },
  N_READOUT_UNITS: { value: 192, unit: 'boards', note: 'FPGA readout units, one per stave.', source: `${LS2} §3.2.4; ${COLELLA}` },
  N_POWER_BOARDS: { value: 142, unit: 'boards', note: 'Power boards (1.8 V analogue and digital per module, plus substrate bias).', source: `${LS2} §3.2.3; ${COLELLA}` },
  UPLINK_GBPS: { value: 3.2, unit: 'Gb/s', note: 'Optical link speed; up to three upstream links per readout unit.', source: `${LS2} §3.2.4, Table 5` },
  SATURATION_KHZ: { value: 200, unit: 'kHz', note: 'The readout saturates only at about 200 kHz of Pb–Pb collisions.', source: `${LS2} §3.2.4` },

  // ---- material breakdown of an outer-barrel half-stave (TDR), in % X0 ------------------------------------------------
  OB_BREAKDOWN: {
    value: 0.813,
    unit: '% X0',
    note: 'Outer-barrel half-stave, total 0.813 % X0 (design). Parts below.',
    source: POONSAWAT,
  },

  // ---- production, assembly, commissioning ------------------------------------------------------------------------------
  CHIPS_TESTED: { value: 4e4, unit: 'chips', note: 'Almost 40 000 chips tested (Sept 2017 – May 2019), at CERN (50 µm) and in Korea (100 µm).', source: COLELLA },
  CHIP_YIELD_PCT: { value: 63.7, unit: '%', note: 'Detector-grade yield of the tested chips.', source: COLELLA },
  IB_STAVES_BUILT: { value: 95, unit: 'staves', note: 'IB staves assembled, enough for two copies of the inner barrel; yield 73 %.', source: COLELLA },
  IB_STAVE_YIELD_PCT: { value: 73, unit: '%', note: 'IB stave assembly yield.', source: COLELLA },
  OB_HICS: { value: 2500, unit: 'modules', note: 'OB modules (HICs, 14 chips each) built in 80 weeks at five sites; yield 84 %.', source: COLELLA },
  OB_HIC_WEEKS: { value: 80, unit: 'weeks', note: '', source: COLELLA },
  OB_HIC_YIELD_PCT: { value: 84, unit: '%', note: '', source: COLELLA },
  OB_STAVE_YIELD_PCT: { value: 90, unit: '%', note: 'OB stave assembly yield, close to 90 %.', source: COLELLA },
  SITES: { value: 13, unit: 'sites', note: 'Module and stave assembly sites in North America, Europe and Asia.', source: `${LS2} §3.2.1` },
  PLACE_UM: { value: 5, unit: 'µm', note: 'Chip placement accuracy of the automatic assembly machine, better than 5 µm; 150 µm gaps.', source: `${LS2} §3.2.1` },
  INSTALL_OB: { value: 2021, unit: '', note: 'Outer barrel installed from March 2021.', source: `${LS2} §3.2.6` },
  INSTALL_IB: { value: 2021, unit: '', note: 'Inner barrel installed May 2021, about 1 mm from the beam pipe.', source: `${LS2} §3.2.6` },
  IB_PIPE_GAP_MM: { value: 1, unit: 'mm', note: 'Clearance between inner barrel and beam pipe at insertion.', source: `${LS2} §3.2.6` },
  NOISY_FRAC: { value: 1e-4, unit: '', note: 'Masked noisy pixels: below 0.1 ‰ of all pixels.', source: `${LS2} §3.2.7` },

  // ---- design history --------------------------------------------------------------------------------------------------
  CDR_YEAR: { value: 2012, unit: '', note: 'Conceptual design report, CERN-LHCC-2012-005.', source: 'ALICE ITS CDR, CERN-LHCC-2012-005' },
  TDR_YEAR: { value: 2013, unit: '', note: 'Technical design report submitted (CERN-LHCC-2013-024), published 2014.', source: TDR },
  PROTOS: { value: [2012, 2016], unit: '', note: 'Explorer (2012), pALPIDEss (2013), pALPIDE-1 (2014), pALPIDE-2 and -3 (2015), ALPIDE (2016).', source: SNOEYS },
  PRODUCTION: { value: [2017, 2019], unit: '', note: 'Chip testing and module/stave production.', source: COLELLA },
  RUN3: { value: 2022, unit: '', note: 'LHC Run 3 starts (July 2022); ITS2 takes data.', source: LS2 },
} satisfies Record<string, BldConst>;

/** Parts of the outer-barrel half-stave material (TDR, via Poonsawat et al. Table 5), % X0. Sum = 0.813. */
export const OB_PARTS = [
  { key: 'chip', group: 'module', pct: 0.053, what: 'Silicon chip, 50 µm (TDR baseline; built 100 µm)' },
  { key: 'fpcAl', group: 'module', pct: 0.056, what: 'Flex circuit, aluminium 50 µm' },
  { key: 'fpcPi', group: 'module', pct: 0.035, what: 'Flex circuit, polyimide 100 µm' },
  { key: 'plate', group: 'module', pct: 0.046, what: 'Module carbon plate 120 µm' },
  { key: 'glue1', group: 'module', pct: 0.023, what: 'Glue' },
  { key: 'busAl', group: 'power', pct: 0.225, what: 'Power bus, aluminium 200 µm' },
  { key: 'busPi', group: 'power', pct: 0.07, what: 'Power bus, polyimide 200 µm' },
  { key: 'glue2', group: 'power', pct: 0.023, what: 'Glue' },
  { key: 'water', group: 'cooling', pct: 0.105, what: 'Cooling water' },
  { key: 'tube', group: 'cooling', pct: 0.013, what: 'Polyimide tube walls' },
  { key: 'cplate', group: 'cooling', pct: 0.046, what: 'Carbon plate 120 µm' },
  { key: 'fleece', group: 'cooling', pct: 0.015, what: 'Carbon fleece and paper' },
  { key: 'glue3', group: 'cooling', pct: 0.023, what: 'Glue' },
  { key: 'frame', group: 'support', pct: 0.08, what: 'Carbon-fibre space frame' },
] as const;

/**
 * Toy model of the inner-barrel layer for the stave figure's trade-off control (ESTIMATE made for this page, not a TDR
 * table): the as-built 0.36 % X0 per layer is split into a cooling part (cold plate, pipes, water; ~0.08 % X0, estimated
 * from the component thicknesses: two polyimide pipes of ~1 mm bore with 25 µm walls and a ~70 µm high-conductivity carbon
 * plate across a 15 mm stave) and everything else. The chip-to-water temperature difference scales with power density
 * and inversely with the amount of cooling material, calibrated to 2.4 K at 0.15 W/cm² (GOMEZ).
 */
export const TOY = {
  X_LAYER_PCT: 0.36,
  X_COOL_PCT: 0.08,
  R_TH_K_CM2_PER_W: 2.4 / 0.15, // 16 K cm²/W at nominal cooling
  T_WATER_C: 18, // inlet water, a few degrees above the ~12 °C dew point (illustrative)
  DT_WATER_K: 1.4, // inlet → outlet rise at 0.15 W/cm² (GOMEZ), scaled with power
  P_REF_W_CM2: 0.15,
  SIGMA_HIT_UM: 5,
  R_IB_MM: [23, 31, 39],
  R_PIPE_MM: 19,
  X_PIPE_PCT: (0.08 / 35.28) * 100, // 0.8 mm Be
};

/**
 * Impact-parameter resolution (rφ) of the toy inner barrel: straight-line fit through the three inner layers (σ_hit each)
 * extrapolated to r = 0, plus multiple scattering in the beam pipe and the first layer acting at r₁ (Highland formula, PDG).
 * Gives ≈ 40 µm at p = 0.5 GeV/c for 0.36 % X0, the order of the ITS2 design value (×3 better than ITS1).
 */
export function d0ResolutionUm(xLayerPct: number, pGeV: number, rs: readonly number[] = TOY.R_IB_MM, sigmaUm = TOY.SIGMA_HIT_UM) {
  const n = rs.length;
  const s1 = rs.reduce((a, r) => a + r, 0);
  const s2 = rs.reduce((a, r) => a + r * r, 0);
  const geo2 = (sigmaUm * sigmaUm * s2) / (n * s2 - s1 * s1);
  const x = (xLayerPct + TOY.X_PIPE_PCT) / 100;
  const m = 0.13957; // pion
  const beta = pGeV / Math.sqrt(pGeV * pGeV + m * m);
  const th0 = (0.0136 / (beta * pGeV)) * Math.sqrt(x) * (1 + 0.038 * Math.log(x));
  const ms = rs[0] * 1000 * th0; // µm
  return Math.sqrt(geo2 + ms * ms);
}
