/**
 * Representative numbers for the Neutrinos page (PLAN §4.5, §6.3).
 * Order-of-magnitude values only — not measurements shown as data. Shared by all languages, scenes and widgets.
 * `value` is a number, or [low, high] for a range.
 */
export interface NuConst {
  value: number | readonly [number, number];
  unit: string;
  note: string;
  /** Textbook / review the order of magnitude can be checked against. */
  source: string;
}

const PDG = 'Particle Data Group, Review of Particle Physics';
const GK = 'Giunti & Kim, Fundamentals of Neutrino Physics and Astrophysics (2007)';
const ZUBER = 'Zuber, Neutrino Physics (2nd ed., 2011)';

export const NU = {
  /** Fluxes and cross-sections */
  SOLAR_FLUX_CM2_S: {
    value: 6e10,
    unit: 'cm^-2 s^-1',
    note: 'Total solar neutrino flux at Earth (dominated by pp neutrinos). Hook number: through a thumbnail every second.',
    source: 'Standard solar model, summarised in ' + PDG,
  },
  XSEC_GEV_CM2: {
    value: 1e-38,
    unit: 'cm^2 per nucleon',
    note: 'Charged-current cross-section at about 1 GeV; grows roughly linearly with energy in this range.',
    source: PDG + ', neutrino cross-section review',
  },
  XSEC_IBD_CM2: {
    value: 1e-43,
    unit: 'cm^2',
    note: 'Inverse beta decay at a few MeV (reactor antineutrinos).',
    source: GK,
  },

  /** Oscillation parameters (rounded, for the widget and schematic plots) */
  DM2_ATM_EV2: {
    value: 2.5e-3,
    unit: 'eV^2',
    note: 'Atmospheric squared-mass splitting, |Δm²31|, rounded.',
    source: PDG,
  },
  DM2_SOL_EV2: {
    value: 7.5e-5,
    unit: 'eV^2',
    note: 'Solar squared-mass splitting, Δm²21, rounded.',
    source: PDG,
  },
  SIN2_2THETA_ATM: {
    value: 1.0,
    unit: '',
    note: 'Nearly maximal atmospheric mixing, sin²2θ23 (about 0.98–1), rounded.',
    source: PDG,
  },
  SIN2_2THETA_SOL: {
    value: 0.85,
    unit: '',
    note: 'Solar mixing, sin²2θ12 ≈ 0.85 (sin²θ12 ≈ 0.31).',
    source: PDG,
  },
  SIN2_2THETA_13: {
    value: 0.085,
    unit: '',
    note: 'Reactor mixing angle, sin²2θ13 ≈ 0.085, rounded.',
    source: PDG,
  },
  OSC_COEFF: {
    value: 1.27,
    unit: 'GeV / (eV^2 km)',
    note: 'Constant in sin²(1.27 Δm² L/E) with Δm² in eV², L in km, E in GeV (= c³/(4ħ) in these units).',
    source: GK,
  },
  L_OVER_E_FIRST_MAX_ATM_KM_GEV: {
    value: 500,
    unit: 'km/GeV',
    note: 'First oscillation maximum for the atmospheric splitting: L/E = π/(2·1.27·Δm²) ≈ 495.',
    source: 'Computed from the formula with ' + PDG + ' values',
  },

  /** Masses */
  M_NU_KATRIN_EV: {
    value: 0.45,
    unit: 'eV',
    note: 'Upper limit (90% CL) on the electron-neutrino mass, KATRIN, as of 2025.',
    source: 'KATRIN Collaboration, Science (2025)',
  },
  M_SUM_MIN_EV: {
    value: [0.06, 0.1],
    unit: 'eV',
    note: 'Lowest sum of masses allowed by oscillations: about 0.06 (normal) to 0.1 (inverted).',
    source: PDG,
  },

  /** Detector sizes */
  SUPERK_MASS_KT: {
    value: 50,
    unit: 'kt',
    note: 'Super-Kamiokande total water mass (about 22.5 kt fiducial).',
    source: 'Super-Kamiokande Collaboration public pages',
  },
  SUPERK_PMT_COUNT: {
    value: 1.1e4,
    unit: '',
    note: 'Large photomultiplier tubes in the inner detector, order of magnitude.',
    source: 'Super-Kamiokande Collaboration public pages',
  },
  SUPERK_DEPTH_KM: {
    value: 1,
    unit: 'km',
    note: 'Rock overburden above Super-Kamiokande.',
    source: 'Super-Kamiokande Collaboration public pages',
  },
  JUNO_MASS_KT: {
    value: 20,
    unit: 'kt',
    note: 'JUNO liquid scintillator mass. Data taking began in 2025.',
    source: 'JUNO Collaboration public pages',
  },
  JUNO_BASELINE_KM: {
    value: 50,
    unit: 'km',
    note: 'Approximate distance to the reactor complexes.',
    source: 'JUNO Collaboration public pages',
  },
  HOMESTAKE_MASS_T: {
    value: 600,
    unit: 't',
    note: 'Perchloroethylene in the Davis tank (about 615 t).',
    source: ZUBER,
  },
  HOMESTAKE_DEPTH_KM: {
    value: 1.5,
    unit: 'km',
    note: 'Depth of the Davis experiment (4850 ft level).',
    source: ZUBER,
  },
  HOMESTAKE_AR_PER_EXTRACTION: {
    value: [10, 50],
    unit: 'atoms',
    note: 'Argon-37 atoms collected per extraction run (a few tens); the capture rate is about one atom every couple of days.',
    source: ZUBER,
  },
  AR37_HALF_LIFE_D: {
    value: 35,
    unit: 'd',
    note: 'Half-life of argon-37 (electron capture).',
    source: 'Nuclear data tables',
  },
  DUNE_BASELINE_KM: {
    value: 1300,
    unit: 'km',
    note: 'Fermilab to the Sanford Underground Research Facility.',
    source: 'DUNE Collaboration public pages',
  },
  DUNE_DEPTH_KM: {
    value: 1.5,
    unit: 'km',
    note: 'Depth of the DUNE far detector.',
    source: 'DUNE Collaboration public pages',
  },
  LAR_PURITY_PPB: {
    value: 1,
    unit: 'ppb',
    note: 'Impurity (oxygen equivalent) must be well below one part per billion for multi-metre drift.',
    source: 'DUNE Collaboration public pages',
  },
  ICECUBE_VOLUME_KM3: {
    value: 1,
    unit: 'km^3',
    note: 'Instrumented ice volume.',
    source: 'IceCube Collaboration public pages',
  },
  ICECUBE_STRINGS: {
    value: 86,
    unit: '',
    note: 'Cables (strings), each with 60 optical sensors (5160 in total).',
    source: 'IceCube Collaboration public pages',
  },
  ICECUBE_DEPTH_KM: {
    value: [1.45, 2.45],
    unit: 'km',
    note: 'Depth range of the sensors.',
    source: 'IceCube Collaboration public pages',
  },
  COHERENT_BASELINE_M: {
    value: 20,
    unit: 'm',
    note: 'Distance from the Spallation Neutron Source to the first CsI detector (about 19 m).',
    source: 'COHERENT Collaboration, Science 357 (2017) 1123',
  },
  CEVNS_RECOIL_KEV: {
    value: [1, 10],
    unit: 'keV',
    note: 'Typical nuclear recoil energy in CEvNS at tens of MeV neutrino energy.',
    source: 'COHERENT Collaboration, Science 357 (2017) 1123',
  },
  COHERENT_CSI_MASS_KG: {
    value: 14.6,
    unit: 'kg',
    note: 'Mass of the CsI[Na] crystal of the first COHERENT detection (14.57 kg).',
    source: 'COHERENT Collaboration, Science 357 (2017) 1123',
  },
  SNS_PULSE_US: {
    value: 0.7,
    unit: 'µs',
    note: 'Width used for the proton pulse (the prompt neutrinos follow it); the real pulse is a few hundred ns FWHM.',
    source: 'COHERENT Collaboration, Science 357 (2017) 1123 (schematic width)',
  },
  SNS_MU_DECAY_US: {
    value: 2.2,
    unit: 'µs',
    note: 'Muon lifetime: the delayed anti-muon-neutrinos and electron neutrinos follow it.',
    source: PDG,
  },
  SNS_RATE_HZ: {
    value: 60,
    unit: 'Hz',
    note: 'Pulse repetition rate of the Spallation Neutron Source.',
    source: 'COHERENT Collaboration, Science 357 (2017) 1123',
  },
  XENONNT_TPC_M: {
    value: [1.3, 1.5],
    unit: 'm',
    note: 'XENONnT time projection chamber: diameter and height (5.9 t of liquid xenon in the target, 494 PMTs in two arrays).',
    source: 'XENONnT Collaboration, Phys. Rev. Lett. 131 (2023) 041003',
  },

  /** Optics / timing */
  CHERENKOV_ANGLE_WATER_DEG: {
    value: 41,
    unit: 'deg',
    note: 'arccos(1/n) with n ≈ 1.33 for β → 1.',
    source: 'Any particle-detector text',
  },
  WATER_INDEX: {
    value: 1.33,
    unit: '',
    note: 'Refractive index of water.',
    source: 'Any optics text',
  },
  IBD_THRESHOLD_MEV: {
    value: 1.8,
    unit: 'MeV',
    note: 'Minimum antineutrino energy for inverse beta decay on a free proton.',
    source: GK,
  },
  IBD_DELAY_US: {
    value: [10, 200],
    unit: 'µs',
    note: 'Neutron capture delay in liquid scintillator (about 200 µs on hydrogen; shorter with gadolinium).',
    source: 'Daya Bay / JUNO public pages',
  },
  N_CAPTURE_GAMMA_MEV: {
    value: 2.2,
    unit: 'MeV',
    note: 'Gamma-ray energy released on neutron capture by hydrogen.',
    source: 'Nuclear data tables',
  },

  /** Sources and astrophysics */
  SN1987A_EVENTS: {
    value: 20,
    unit: 'events',
    note: 'Neutrino events recorded (Kamiokande-II, IMB, Baksan: about 25 combined) in about 10 s.',
    source: ZUBER,
  },
  REACTOR_NU_PER_GW_S: {
    value: 2e20,
    unit: 's^-1 per GW thermal',
    note: 'Electron antineutrinos emitted per second per gigawatt of thermal power, order of magnitude.',
    source: GK,
  },
  CNB_DENSITY_CM3: {
    value: 56,
    unit: 'cm^-3 per species (neutrino + antineutrino: 112)',
    note: 'Relic neutrino number density; not yet detected.',
    source: GK,
  },
  KM3_EVENT_PEV: {
    value: 220,
    unit: 'PeV',
    note: 'Estimated energy of KM3-230213A (wide uncertainty), as of 2025.',
    source: 'KM3NeT Collaboration, Nature 638 (2025) 376',
  },
  DBD_HALF_LIFE_LIMIT_YR: {
    value: 1e26,
    unit: 'yr',
    note: 'Order of the current 0νββ half-life limits for Ge-76 and Xe-136, as of 2025.',
    source: 'GERDA/LEGEND-200, KamLAND-Zen publications',
  },
  /** Q-values of double-beta isotopes used in the schematic spectrum */
  DBD_Q_GE76_MEV: { value: 2.039, unit: 'MeV', note: 'Q-value of Ge-76 double-beta decay.', source: 'Nuclear data tables' },
  LEGEND200_MASS_KG: {
    value: 200,
    unit: 'kg',
    note: 'Enriched germanium mass of LEGEND-200, in about 100 inverted-coaxial detectors of about 2 kg each.',
    source: 'LEGEND Collaboration, LEGEND-200 design (arXiv:2107.11462)',
  },
  LEGEND_LAR_M3: {
    value: 64,
    unit: 'm^3',
    note: 'Liquid argon of the cryostat reused from GERDA, in a water tank of about 10 m diameter.',
    source: 'GERDA Collaboration, Eur. Phys. J. C 73 (2013) 2330',
  },
  DBD_Q_TE130_MEV: { value: 2.527, unit: 'MeV', note: 'Q-value of Te-130 double-beta decay.', source: 'Nuclear data tables' },
  DBD_Q_XE136_MEV: { value: 2.458, unit: 'MeV', note: 'Q-value of Xe-136 double-beta decay.', source: 'Nuclear data tables' },

  /** W7-nu-a: geometry of the three 3D walkthroughs (Homestake, JUNO, DUNE) */
  HOMESTAKE_DEPTH_M: { value: 1478, unit: 'm', note: '4,850 ft level of the Homestake mine (about 4,200 m water equivalent).', source: 'Cleveland et al., ApJ 496 (1998) 505' },
  HOMESTAKE_TANK_D_M: { value: 6.1, unit: 'm', note: 'Diameter of the horizontal steel tank.', source: 'Cleveland et al., ApJ 496 (1998) 505' },
  HOMESTAKE_TANK_L_M: { value: 14.6, unit: 'm', note: 'Length of the tank (380 m³, 615 t of C₂Cl₄).', source: 'Cleveland et al., ApJ 496 (1998) 505' },
  HOMESTAKE_CAVERN_M: { value: [9.1, 18.3], unit: 'm', note: 'Davis cavern, about 30 ft wide and 60 ft long (32 ft high); approximate.', source: 'BNL / Sanford Lab history pages' },
  HOMESTAKE_CAPTURE_PER_DAY: { value: 0.5, unit: 'd^-1', note: 'Measured 37Ar production rate in the whole tank (0.48 ± 0.04 per day).', source: 'Cleveland et al., ApJ 496 (1998) 505' },
  HOMESTAKE_SNU: { value: [2.56, 7.6], unit: 'SNU', note: 'Measured rate (1970–1994, 108 runs) and the standard solar model prediction (Bahcall).', source: 'Cleveland et al. 1998; Bahcall & Pinsonneault 1998' },
  HOMESTAKE_EXTRACT_EFF: { value: 0.95, unit: '', note: 'Fraction of the argon swept out by one helium purge (checked with a 36Ar / 38Ar carrier).', source: 'Cleveland et al., ApJ 496 (1998) 505' },
  JUNO_SPHERE_R_M: { value: 17.7, unit: 'm', note: 'Inner radius of the acrylic sphere (35.4 m diameter, 12 cm thick).', source: 'JUNO, Prog. Part. Nucl. Phys. 123 (2022) 103927' },
  JUNO_PMT_R_M: { value: 19.4, unit: 'm', note: 'Approximate radius of the PMT photocathodes on the stainless-steel truss (truss about 40 m across).', source: 'JUNO, Prog. Part. Nucl. Phys. 123 (2022) 103927' },
  JUNO_PMT20: { value: 17612, unit: '', note: '20-inch PMTs of the central detector.', source: 'JUNO, Prog. Part. Nucl. Phys. 123 (2022) 103927' },
  JUNO_PMT3: { value: 25600, unit: '', note: '3-inch PMTs in the gaps between the large ones.', source: 'JUNO, Prog. Part. Nucl. Phys. 123 (2022) 103927' },
  JUNO_POOL_M: { value: [43.5, 44], unit: 'm', note: 'Water pool (Cherenkov veto): diameter and height.', source: 'JUNO, Prog. Part. Nucl. Phys. 123 (2022) 103927' },
  JUNO_REACTOR_KM: { value: 52.5, unit: 'km', note: 'Distance to the Yangjiang and Taishan reactor cores (26.6 GW thermal in all).', source: 'JUNO, Prog. Part. Nucl. Phys. 123 (2022) 103927' },
  JUNO_OVERBURDEN_M: { value: 700, unit: 'm', note: 'Rock above the detector (about 1,800 m water equivalent). Abstract of the JUNO physics and detector paper: "located 700 m underground".', source: 'JUNO, Prog. Part. Nucl. Phys. 123 (2022) 103927, arXiv:2104.02565 abstract' },
  JUNO_POOL_PMT: { value: 2400, unit: '', note: '20-inch PMTs of the water-pool Cherenkov muon veto (not drawn in nu.ibd).', source: 'Wikipedia (Jiangmen Underground Neutrino Observatory), cross-check against the JUNO paper not done' },
  JUNO_NLS: { value: 1.48, unit: '', note: 'Approximate refractive index of the liquid scintillator (LAB-based) for photon time of flight; schematic.', source: 'LAB scintillator, JUNO CDR arXiv:1508.07166 (approximate value)' },
  JUNO_PE_PER_MEV: { value: 1665, unit: 'p.e./MeV', note: 'Photoelectrons per MeV deposited, both PMT systems (gives about 3 % resolution at 1 MeV).', source: 'JUNO, Prog. Part. Nucl. Phys. 123 (2022) 103927' },
  JUNO_IBD_PER_DAY: { value: 60, unit: 'd^-1', note: 'Reactor IBD pairs per day in the fiducial volume, order of magnitude.', source: 'JUNO Yellow Book, J. Phys. G 43 (2016) 030401' },
  JUNO_SINGLES_HZ: { value: [2, 7.5], unit: 'Hz', note: 'Single flashes in the delayed (1.9–2.5 MeV) and prompt windows; chosen so the Yellow Book cuts (1 ms, 1.5 m, R < 17 m) give its 0.9 accidental pairs per day.', source: 'JUNO Yellow Book, J. Phys. G 43 (2016) 030401 (accidental rate)' },
  JUNO_CAPTURE_US: { value: 200, unit: 'µs', note: 'Mean neutron capture time on hydrogen in the scintillator.', source: 'JUNO Yellow Book, J. Phys. G 43 (2016) 030401' },
  DUNE_FD_M: { value: [62, 15.1], unit: 'm', note: 'Inner length and width of one horizontal-drift far-detector cryostat (14.0 m high).', source: 'DUNE Far Detector TDR Vol. IV, JINST 15 (2020) T08010' },
  DUNE_FD_LAR_KT: { value: 17.5, unit: 'kt', note: 'Liquid argon in one far-detector module (about 10 kt fiducial).', source: 'DUNE Far Detector TDR Vol. IV, JINST 15 (2020) T08010' },
  DUNE_DRIFT_M: { value: 3.5, unit: 'm', note: 'Drift length, cathode plane to anode plane (four drift volumes across the width).', source: 'DUNE Far Detector TDR Vol. IV, JINST 15 (2020) T08010' },
  DUNE_VDRIFT_MM_US: { value: 1.6, unit: 'mm/µs', note: 'Electron drift speed at 500 V/cm (cathode at −180 kV); 2.2 ms for the full drift.', source: 'DUNE Far Detector TDR Vol. IV, JINST 15 (2020) T08010' },
  DUNE_APA: { value: 150, unit: '', note: 'Anode plane assemblies per module, each 6 m × 2.3 m, 2,560 channels; induction wires U, V at ±35.7°, collection X vertical, pitch about 4.7 mm.', source: 'DUNE Far Detector TDR Vol. IV, JINST 15 (2020) T08010' },
  DUNE_LIFETIME_MS: { value: 3, unit: 'ms', note: 'Required electron lifetime (≈ 0.1 ppb O2-equivalent; lifetime ≈ 0.3 ms / ppb).', source: 'DUNE Far Detector TDR Vol. IV, JINST 15 (2020) T08010' },
  /** W8-dune: nu.lartpc 3D (DUNE far detector) */
  DUNE_FD_H_M: { value: 14.0, unit: 'm', note: 'Inner height of one far-detector cryostat (inner 62.0 m × 15.1 m × 14.0 m; outer steel structure 65.8 m × 18.9 m wide × 17.8 m high).', source: 'DUNE FD TDR Vol. III (arXiv:2002.03008) and Vol. IV (arXiv:2002.03010)' },
  DUNE_TPC_M: { value: [58.2, 12.0], unit: 'm', note: 'Horizontal-drift TPC: length and height of each of the five walls (three anode, two cathode), 3.5 m apart; active 58.2 × 14.0 × 12.0 m.', source: 'DUNE FD TDR Vol. IV, arXiv:2002.03010' },
  DUNE_APA_M: { value: [2.3, 6.0], unit: 'm', note: 'One anode plane assembly, width × height; 25 along the wall and two high, 50 per wall, 150 per module.', source: 'DUNE FD TDR Vol. IV, arXiv:2002.03010' },
  DUNE_WIRE_DEG: { value: 35.7, unit: '°', note: 'Induction wires U and V at ±35.7° to the vertical collection wires X; pitch about 4.7 mm (U, V) and 4.8 mm (X).', source: 'DUNE FD TDR Vol. IV, arXiv:2002.03010' },
  DUNE_FIELD_V_CM: { value: 500, unit: 'V/cm', note: 'Drift field of the horizontal-drift module, cathode at −180 kV.', source: 'DUNE FD TDR Vol. IV, arXiv:2002.03010' },
  DUNE_PDS_PER_APA: { value: 10, unit: '', note: 'X-ARAPUCA photon-detector bars in each APA frame (209 cm × 12 cm), 1,500 per module; they see the 128 nm argon scintillation within nanoseconds and give the event start time t0.', source: 'DUNE FD TDR Vol. IV, arXiv:2002.03010' },
  DUNE_VD_DRIFT_M: { value: 6.5, unit: 'm', note: 'Vertical-drift module (FD2): a horizontal cathode at mid-height (−294 kV, 450 V/cm) and two 6.5 m drift volumes read by perforated PCB strip planes top and bottom (views at −30°, +30°, 90°; pitch about 7.5 mm and 5 mm); active 60.0 × 13.5 × 13.0 m.', source: 'DUNE FD2 Vertical Drift TDR, arXiv:2312.03130' },
  DUNE_CAVERN_M: { value: [152, 20], unit: 'm', note: 'Each of the two detector caverns on the 4,850 ft level (about 500 ft long, 65 ft wide, 90 ft high), two modules per cavern; a central utility cavern (about 191 × 20 × 11 m) between them.', source: 'Fermilab news, 2022-08 "Excavation of huge caverns for DUNE particle detector is underway"' },
  DUNE_LEVEL_M: { value: 1478, unit: 'm', note: 'Depth of the 4,850 ft level of the Sanford Underground Research Facility (same level as the Homestake experiment).', source: 'Sanford Lab; DUNE FD TDR Vol. I, arXiv:2002.02967' },
} as const satisfies Record<string, NuConst>;

export type NuKey = keyof typeof NU;

/** Experiment list for galleries / maps (name, site, principle, rough size). Names and orders of magnitude only. */
export const NU_EXPERIMENTS = [
  { id: 'homestake', name: 'Homestake', site: 'South Dakota, USA', principle: 'radiochemical', size: '600 t C2Cl4' },
  { id: 'gallex', name: 'GALLEX/GNO', site: 'Gran Sasso, Italy', principle: 'radiochemical', size: '30 t gallium (as chloride solution)' },
  { id: 'super-k', name: 'Super-Kamiokande', site: 'Kamioka, Japan', principle: 'water Cherenkov', size: '50 kt water' },
  { id: 'hyper-k', name: 'Hyper-Kamiokande', site: 'Kamioka, Japan', principle: 'water Cherenkov', size: '~250 kt water (under construction)' },
  { id: 'juno', name: 'JUNO', site: 'Guangdong, China', principle: 'liquid scintillator', size: '20 kt' },
  { id: 'reno', name: 'RENO', site: 'Hanbit, Korea', principle: 'liquid scintillator', size: 'tens of tonnes' },
  { id: 'dune', name: 'DUNE', site: 'South Dakota, USA', principle: 'liquid-argon TPC', size: '4 x ~17 kt (planned)' },
  { id: 'icecube', name: 'IceCube', site: 'South Pole', principle: 'ice Cherenkov telescope', size: '1 km3' },
  { id: 'km3net', name: 'KM3NeT', site: 'Mediterranean Sea', principle: 'water Cherenkov telescope', size: 'up to ~1 km3 (under construction)' },
  { id: 'coherent', name: 'COHERENT', site: 'Oak Ridge, USA', principle: 'CEvNS', size: 'kg-scale' },
  { id: 'katrin', name: 'KATRIN', site: 'Karlsruhe, Germany', principle: 'tritium beta spectrometer', size: '70 m beamline' },
  { id: 'legend', name: 'LEGEND', site: 'Gran Sasso, Italy', principle: '0νββ, germanium', size: '200 kg, then 1 t' },
  { id: 'cuore', name: 'CUORE', site: 'Gran Sasso, Italy', principle: '0νββ, TeO2 bolometers', size: '~1 t' },
  { id: 'amore', name: 'AMoRE', site: 'Yemilab, Korea', principle: '0νββ, Mo bolometers', size: 'kg to 100 kg scale' },
  { id: 'kamland-zen', name: 'KamLAND-Zen', site: 'Kamioka, Japan', principle: '0νββ, xenon in scintillator', size: '~750 kg Xe' },
] as const;
