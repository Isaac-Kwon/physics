/**
 * Representative numbers for the Dark Matter page (PLAN §4.5, §6.3).
 * Order-of-magnitude values only — not measurements. Shared by all three languages and by scenes/widgets.
 * `value` is a number, or [low, high] for a range.
 */
export interface DmConst {
  value: number | readonly [number, number];
  unit: string;
  note: string;
  /** Textbook / review the order of magnitude can be checked against. */
  source: string;
}

const PLANCK = 'Planck Collaboration, Astron. Astrophys. 641 (2020) A6';
const PDG = 'Particle Data Group, Review of Particle Physics (Dark Matter; Astrophysical constants)';
const BERTONE = 'Bertone & Hooper, Rev. Mod. Phys. 90 (2018) 045002';
const XNT = 'XENON Collaboration, The XENONnT dark matter experiment, Eur. Phys. J. C 84 (2024) 784, arXiv:2402.10446';
const ADMX = 'ADMX Collaboration, Axion Dark Matter eXperiment: run 1A/1B detailed design and operations, Rev. Sci. Instrum. 92 (2021) 124502, arXiv:2010.00169';
/** DarkSide (wave 11 explainer `darkside`, 3D figure dm.darkside). The current DS-20k design differs from the 2018 TDR
 *  (which had a liquid-scintillator sphere in a water tank); the 2024-25 sources describe the design used here. */
const DS20K_TDR = 'DarkSide-20k Collaboration, Eur. Phys. J. Plus 133 (2018) 131, arXiv:1707.08145';
const DS20K = 'DarkSide-20k overview, arXiv:2402.07566 (2024); A. Zani, "The DarkSide 20k experiment construction at LNGS", VCI 2025 (Feb 2025)';
const DS50_DET = 'DarkSide Collaboration, Phys. Lett. B 743 (2015) 456, arXiv:1410.0653 (first result, atmospheric argon)';
const DS50_UAR = 'DarkSide Collaboration, Phys. Rev. D 93 (2016) 081101, arXiv:1510.00702 (first underground-argon result)';
const DS50_532 = 'DarkSide Collaboration, Phys. Rev. D 98 (2018) 102006, arXiv:1802.07198 (532 live days)';
const DS50_LM = 'DarkSide Collaboration, Phys. Rev. D 107 (2023) 063001, arXiv:2207.11966 (low mass, S2 only; first S2-only result: Phys. Rev. Lett. 121 (2018) 081307)';
const DS50_VETO = 'DarkSide Collaboration, The veto system of the DarkSide-50 experiment, JINST 11 (2016) P03016, arXiv:1512.07896';
const DEAP_PSD = 'DEAP-3600 Collaboration, Phys. Rev. D 100 (2019) 022004, arXiv:1902.04048';

export const DM = {
  /** Cosmic composition (fractions of the total energy density) */
  OMEGA_BARYON: { value: 0.05, unit: '', note: 'Ordinary matter, ~5 % of the energy budget.', source: PLANCK },
  OMEGA_DM: { value: 0.27, unit: '', note: 'Dark matter, ~27 %.', source: PLANCK },
  OMEGA_LAMBDA: { value: 0.68, unit: '', note: 'Dark energy, ~68 %.', source: PLANCK },
  DM_FRACTION_OF_MATTER: { value: 0.85, unit: '', note: '0.27 / (0.27 + 0.05), about 0.85; the hook number.', source: PLANCK },

  /** Halo and local environment */
  RHO_LOCAL_GEV_CM3: { value: 0.3, unit: 'GeV/cm^3', note: 'Local dark-matter density (0.3 to 0.4 depending on the analysis).', source: PDG },
  V_SUN_KM_S: { value: 230, unit: 'km/s', note: 'Speed of the Sun around the galaxy (200 to 250 depending on the study).', source: PDG },
  V_REF_KM_S: { value: 220, unit: 'km/s', note: 'Standard reference speed used in the recoil estimate (Deeper).', source: PDG },
  V_REF_C: { value: 7.3e-4, unit: 'c', note: '220 km/s in units of c.', source: 'Unit conversion' },
  WIMP_FLUX_PER_CM2_S: { value: 7e4, unit: 'cm^-2 s^-1', note: 'n v for a 100 GeV particle: (0.3/100 cm^-3) x 2.3e7 cm/s.', source: 'Derived from the entries above' },
  GALAXY_RADIUS_KPC: { value: 15, unit: 'kpc', note: 'Visible disc radius of a Milky-Way-like galaxy; the halo extends several times further.', source: 'Astrophysics textbook (Ryden)' },
  V_FLAT_KM_S: { value: 220, unit: 'km/s', note: 'Typical flat rotation speed of a large spiral galaxy (100 to 300).', source: 'Rubin, Ford & Thonnard, ApJ 238, 471 (1980)' },

  /** Candidates (mass scale) */
  M_FUZZY_EV: { value: 1e-22, unit: 'eV', note: 'Lower end of the mass axis (fuzzy dark matter).', source: BERTONE },
  M_AXION_EV: { value: [1e-6, 1e-3], unit: 'eV', note: 'Mass range targeted by axion haloscopes (order of magnitude).', source: PDG },
  M_WIMP_GEV: { value: [1, 1e4], unit: 'GeV', note: 'Classic WIMP window, 1 GeV to 10 TeV.', source: PDG },
  M_STERILE_KEV: { value: [1, 50], unit: 'keV', note: 'Sterile-neutrino dark-matter scale.', source: PDG },
  M_PBH_G: { value: [1e17, 1e22], unit: 'g', note: 'Asteroid-mass window for primordial black holes that is not excluded (order of magnitude).', source: PDG },
  MASS_AXIS_DECADES: { value: 90, unit: 'decades', note: 'Roughly 90 powers of ten from fuzzy dark matter to solar-mass black holes.', source: BERTONE },
  SIGMAV_THERMAL_CM3_S: { value: 3e-26, unit: 'cm^3/s', note: 'Annihilation rate that gives the observed relic density ("WIMP miracle").', source: PDG },

  /** Direct detection */
  M_XENON_NUCLEUS_GEV: { value: 122, unit: 'GeV', note: 'Mass of a xenon-131 nucleus (131 x 0.931 GeV).', source: 'Atomic mass tables' },
  M_WIMP_REF_GEV: { value: 100, unit: 'GeV', note: 'Reference WIMP mass for the recoil estimate.', source: 'Convention' },
  E_RECOIL_TYPICAL_KEV: { value: 10, unit: 'keV', note: 'Typical nuclear-recoil energy for a 100 GeV WIMP on xenon; the maximum is about 25 keV.', source: 'Derived: E_R = mu^2 v^2 (1 - cos theta) / m_N' },
  E_RECOIL_MAX_KEV: { value: 25, unit: 'keV', note: 'Head-on maximum for the same case.', source: 'Derived' },
  XENON_DETECTOR_MASS_T: { value: [3, 10], unit: 't', note: 'Active liquid-xenon mass of current experiments (XENONnT, LZ, PandaX-4T); next generation 60 to 100 t.', source: 'Experiment public pages' },
  S1_PHOTONS_DETECTED: { value: 20, unit: 'photons', note: 'Order of the detected S1 photons for a few-keV nuclear recoil (tens, not thousands).', source: 'Aprile et al., Rev. Mod. Phys. 82 (2010) 2053 (qualitative)' },
  DRIFT_TIME_MAX_MS: { value: 1, unit: 'ms', note: 'Longest electron drift time in a metre-scale xenon TPC.', source: 'Same, order of magnitude' },
  DRIFT_FIELD_V_CM: { value: 200, unit: 'V/cm', note: 'Order of the drift field.', source: 'Same' },
  XENON_UV_NM: { value: 175, unit: 'nm', note: 'Scintillation wavelength of liquid xenon (vacuum ultraviolet).', source: 'Same' },
  POSITION_RESOLUTION_CM: { value: 1, unit: 'cm', note: 'Order of the 3D position resolution.', source: 'Same' },

  /** Underground labs and backgrounds */
  MUON_FLUX_SURFACE_CM2_MIN: { value: 1, unit: 'cm^-2 min^-1', note: 'Cosmic-ray muons at sea level, about 1 per cm^2 per minute.', source: PDG },
  LAB_DEPTH_KM_ROCK: { value: [1, 2], unit: 'km', note: 'Typical rock overburden of dark-matter laboratories.', source: 'Laboratory public pages' },
  MUON_REDUCTION_FACTOR: { value: 1e6, unit: '', note: 'Reduction at 1 to 2 km of rock (more with depth).', source: PDG },
  LNGS_ROCK_KM: { value: 1.4, unit: 'km', note: 'Gran Sasso overburden (about 3400 m.w.e.).', source: 'LNGS public pages' },
  YEMILAB_ROCK_KM: { value: 1.0, unit: 'km', note: 'Yemilab overburden (Jeongseon, Korea; opened 2022). Check the m.w.e. value before quoting.', source: 'IBS public pages' },

  /** Axion haloscope */
  AXION_FREQ_MHZ_PER_UEV: { value: 242, unit: 'MHz per ueV', note: 'f = m c^2 / h: 1 ueV corresponds to about 242 MHz.', source: 'Unit conversion' },
  AXION_SIGNAL_POWER_W: { value: 1e-23, unit: 'W', note: 'Order of the expected cavity signal power for benchmark couplings.', source: 'Haloscope reviews, order of magnitude' },

  /** XENONnT TPC (wave 7 3D figure dm.xenon-tpc) */
  XNT_TPC_DIAMETER_M: { value: 1.327, unit: 'm', note: 'Inner diameter of the PTFE TPC at -98 C.', source: XNT },
  XNT_DRIFT_LENGTH_M: { value: 1.486, unit: 'm', note: 'Gate to cathode.', source: XNT },
  XNT_ACTIVE_MASS_T: { value: 5.9, unit: 't', note: 'Active liquid xenon (8.5 t in the cryostat).', source: XNT },
  XNT_FIDUCIAL_MASS_T: { value: 4, unit: 't', note: 'Central fiducial mass (SR0: 4.18 t).', source: XNT },
  XNT_PMT_TOP: { value: 253, unit: '', note: 'Hamamatsu R11410-21, 3 inch, top array (hexagonal).', source: XNT },
  XNT_PMT_BOTTOM: { value: 241, unit: '', note: 'Same type, bottom array.', source: XNT },
  XNT_GATE_ANODE_MM: { value: 8, unit: 'mm', note: 'Nominal gate-anode distance.', source: XNT },
  XNT_LIQUID_ABOVE_GATE_MM: { value: 5.1, unit: 'mm', note: 'Liquid level above the gate.', source: XNT },
  XNT_GUARD_RINGS: { value: 64, unit: '', note: 'Outer field-cage guard rings (plus 71 inner wire field electrodes).', source: XNT },
  XNT_DRIFT_FIELD_V_CM: { value: 23, unit: 'V/cm', note: 'SR0 drift field (design was 191 V/cm; the cathode could not hold the design voltage).', source: XNT },
  XNT_DRIFT_V_MM_US: { value: 0.675, unit: 'mm/us', note: 'Electron drift speed at 23 V/cm.', source: XNT },
  XNT_DRIFT_TIME_MAX_MS: { value: 2.2, unit: 'ms', note: 'Longest drift (cathode to gate) at 23 V/cm.', source: XNT },
  XNT_G2_PE_PER_E: { value: 16.5, unit: 'PE per electron', note: 'S2 detected photoelectrons per extracted electron (SR0).', source: XNT },
  XNT_CRYO_INNER_M: { value: [1.46, 2.666], unit: 'm', note: 'Inner cryostat vessel: diameter, height.', source: XNT },
  XNT_CRYO_OUTER_M: { value: [1.62, 3.001], unit: 'm', note: 'Outer cryostat vessel: diameter, height.', source: XNT },
  XNT_WATER_TANK_M: { value: [9.6, 10.2], unit: 'm', note: 'Water tank: diameter, height (~700 t of water).', source: XNT },
  XNT_MUON_VETO_PMTS: { value: 84, unit: '', note: '8-inch PMTs on the water-tank walls (Cherenkov muon veto).', source: XNT },
  XNT_NEUTRON_VETO_PMTS: { value: 120, unit: '', note: '8-inch PMTs of the neutron veto around the cryostat (~33 m^3 optically separated region).', source: XNT },

  /** ADMX haloscope (wave 7 3D figure dm.axion-cavity) */
  ADMX_B_T: { value: 7.6, unit: 'T', note: 'Solenoid field in Run 1B (6.8 T in Run 1A).', source: ADMX },
  ADMX_INSERT_DIAMETER_M: { value: 0.59, unit: 'm', note: 'Diameter of the insert that slides into the magnet bore (3 m tall).', source: ADMX },
  ADMX_CAVITY_M: { value: [0.4, 1.0], unit: 'm', note: 'Copper-plated stainless-steel cavity: diameter, length (136 L).', source: ADMX },
  ADMX_ROD_DIAMETER_M: { value: 0.05, unit: 'm', note: 'Two copper tuning rods, moved from the wall toward the axis to raise the TM010 frequency.', source: ADMX },
  ADMX_TUNE_MHZ: { value: [580, 890], unit: 'MHz', note: 'Tuning range of the TM010-like mode (Runs 1A + 1B scanned 645-790 MHz).', source: ADMX },
  ADMX_Q_LOADED: { value: [40000, 80000], unit: '', note: 'Loaded quality factor.', source: ADMX },
  ADMX_CAVITY_T_MK: { value: 130, unit: 'mK', note: 'Cavity temperature (Run 1B).', source: ADMX },
  ADMX_T_SYS_K: { value: [0.35, 0.5], unit: 'K', note: 'System noise temperature with the JPA first stage (Run 1B).', source: ADMX },

  /** DarkSide-20k (wave 11 3D figure dm.darkside), under construction in LNGS Hall C */
  DS20K_TPC_M: { value: [3.5, 3.48], unit: 'm', note: 'Octagonal TPC: inscribed diameter, drift height (sources say 350 cm x 350 cm or 348 cm tall).', source: DS20K },
  DS20K_UAR_ACTIVE_T: { value: 49.7, unit: 't', note: 'Active underground argon in the TPC (reviews round it to ~50 or 51 t).', source: DS20K },
  DS20K_UAR_FIDUCIAL_T: { value: 20.2, unit: 't', note: 'Fiducial mass (the 2018 TDR had 23 t active, 20 t fiducial).', source: DS20K },
  DS20K_UAR_VETO_T: { value: 32, unit: 't', note: 'Active underground argon of the inner (neutron) veto around the TPC.', source: DS20K },
  DS20K_UAR_TOTAL_T: { value: 100, unit: 't', note: 'Underground argon to be produced in all (plus a spare).', source: DS20K },
  DS20K_AAR_T: { value: [600, 650], unit: 't', note: 'Atmospheric argon of the outer veto in the membrane cryostat (~600 m^3 inside; sources give ~600 or ~650 t).', source: DS20K },
  DS20K_CRYO_VOLUME_M3: { value: 600, unit: 'm^3', note: 'ProtoDUNE-like membrane cryostat, 1.2 mm corrugated steel membrane, ~80 cm foam. Drawn as an 8.4 m cube (side not found in the sources).', source: DS20K },
  DS20K_GD_PMMA_CM: { value: 15, unit: 'cm', note: 'Gd-loaded acrylic (PMMA) TPC walls: they moderate neutrons and capture them on gadolinium.', source: DS20K },
  DS20K_PLASTIC_SHIELD_CM: { value: 7, unit: 'cm', note: 'Plastic shield around the stainless-steel vessel (neutrons from the cryostat and the hall).', source: DS20K },
  DS20K_DRIFT_FIELD_V_CM: { value: 200, unit: 'V/cm', note: 'Drift field (cathode at -73.4 kV); extraction field > 2.8 kV/cm.', source: DS20K },
  DS20K_GAS_POCKET_MM: { value: 7, unit: 'mm', note: 'Gas pocket under the anode (7.0 +- 0.5 mm).', source: DS20K },
  DS20K_PDU_PER_PLANE: { value: 264, unit: '', note: 'Photon detector units per optical plane (top and bottom: 528); each ~10 m^2.', source: DS20K },
  DS20K_PDU_CM: { value: 20, unit: 'cm', note: 'PDU: 20 x 20 cm, 16 tiles of 24 SiPMs (8 x 12 mm each), 4 readout channels of 10 x 10 cm.', source: DS20K },
  DS20K_VPDU_INNER: { value: 120, unit: '', note: 'Veto PDUs on the TPC barrel, looking into the inner veto.', source: DS20K },
  DS20K_VPDU_OUTER: { value: 32, unit: '', note: 'Veto PDUs on the outside of the plastic shield (outer veto). One 2026 preprint gives 160 veto PDUs in all instead of 152.', source: DS20K },
  DS20K_SIPM_COUNT: { value: 260000, unit: '', note: 'More than 260,000 SiPMs; ~26 m^2 of SiPMs produced (TPC + vetoes).', source: DS20K },
  DS20K_EXPOSURE_TY: { value: 200, unit: 't yr', note: 'Nominal exposure (about 10 years x 20 t).', source: DS20K },
  DS20K_SIGMA_90_CM2: { value: 6.3e-48, unit: 'cm^2', note: '90 % C.L. exclusion reach at 1 TeV/c^2 for 200 t yr (TDR: 7.4e-48).', source: DS20K },
  DS20K_SIGMA_5SIG_CM2: { value: 2.1e-47, unit: 'cm^2', note: '5 sigma discovery reach at 1 TeV/c^2 for 200 t yr.', source: DS20K },
  DS20K_START: { value: [2026, 2028], unit: 'year', note: 'Filling and commissioning: "late 2026" (2024 overview), data from 2027 (ICRC 2025), "early 2028" with the filling of both argons (VCI, Feb 2025). Sources differ.', source: DS20K },
  ARGO_FIDUCIAL_T: { value: 300, unit: 't', note: 'ARGO, the planned successor at SNOLAB (Global Argon Dark Matter Collaboration); ~400 t of argon in reviews. Design not final.', source: DS20K },
  UAR_DEPLETION: { value: 1400, unit: '', note: '39Ar in underground argon from the Colorado CO2 wells: (1.4 +- 0.2) x 10^3 times less than in air argon (measured by DS-50).', source: DS50_UAR },
  AR39_AAR_BQ_KG: { value: 1, unit: 'Bq/kg', note: '39Ar in atmospheric argon (half-life 269 y, beta endpoint 565 keV).', source: DS20K },
  AR39_UAR_MBQ_KG: { value: 0.73, unit: 'mBq/kg', note: '39Ar measured in the DS-50 underground argon (0.73 +- 0.11 mBq/kg).', source: DS50_532 },
  URANIA_KG_DAY: { value: 250, unit: 'kg/day', note: 'Urania plant (Cortez, Colorado) extracts argon from CO2 well gas, 99.99 % pure; ~420 days for the target.', source: DS20K },
  ARIA_COLUMN_M: { value: 350, unit: 'm', note: 'Aria (Seruci mine shaft, Sardinia): cryogenic distillation column, purifies to 99.999 %.', source: DS20K },
  LAR_TAU_SINGLET_NS: { value: [6, 7], unit: 'ns', note: 'Fast (singlet) scintillation decay time of liquid argon.', source: DS20K },
  LAR_TAU_TRIPLET_NS: { value: [1500, 1600], unit: 'ns', note: 'Slow (triplet) decay time (~1.6 us in pure argon).', source: DS20K },
  F90_WINDOW_NS: { value: 90, unit: 'ns', note: 'f90 = fraction of the S1 light in the first 90 ns. Nuclear recoils ~0.7, electron recoils ~0.3.', source: DS50_532 },
  PSD_REJECTION_DS50: { value: 1.5e7, unit: '', note: 'Electron-recoil rejection shown with the atmospheric-argon fill of DS-50.', source: DS50_DET },
  PSD_LEAKAGE_DEAP: { value: 4.1e-9, unit: '', note: 'DEAP-3600: average ER leakage into the NR region at 90 % NR acceptance (15.6-32.9 keVee).', source: DEAP_PSD },
  LAR_DRIFT_V_MM_US: { value: 0.93, unit: 'mm/us', note: 'Electron drift speed in liquid argon at 200 V/cm (DS-50); max drift 376 us over ~35 cm.', source: DS50_DET },

  /** DarkSide-50 (ran at LNGS Hall C, 2013-2019) */
  DS50_TPC_M: { value: [0.356, 0.356], unit: 'm', note: 'Cylindrical PTFE TPC: diameter, drift height (liquid 36.1 cm + 1 cm gas).', source: DS50_DET },
  DS50_ACTIVE_KG: { value: 46.4, unit: 'kg', note: 'Active argon mass (+- 0.7 kg); fiducial 31.3 kg in the 532-day analysis.', source: DS50_532 },
  DS50_PMTS: { value: 38, unit: '', note: '3-inch Hamamatsu R11065 PMTs, 19 on top and 19 at the bottom.', source: DS50_532 },
  DS50_LSV: { value: [4, 30], unit: 'm, t', note: 'Liquid-scintillator neutron veto: 4 m steel sphere, 30 t of borated scintillator, 110 8-inch PMTs (one source: 100).', source: DS50_VETO },
  DS50_WCV: { value: [11, 10], unit: 'm', note: 'Water Cherenkov muon veto: 11 m wide, 10 m tall, 1 kt of water, 80 PMTs.', source: DS50_VETO },
  DS50_UAR_EXPOSURE_KG_D: { value: 16660, unit: 'kg d', note: '532.4 live days (Aug 2015 - Oct 2017): zero events in the search box.', source: DS50_532 },
  DS50_LIMIT_100GEV_CM2: { value: 1.14e-44, unit: 'cm^2', note: '90 % C.L. limit at 100 GeV/c^2 (532 days).', source: DS50_532 },
  DS50_LM_EXPOSURE_KG_D: { value: 12306, unit: 'kg d', note: 'S2-only low-mass search (653 live days, Dec 2015 - Feb 2018), threshold 4 electrons.', source: DS50_LM },
  DS50_G2_PE_PER_E: { value: 23, unit: 'PE per electron', note: 'S2 photoelectrons per extracted electron (centre).', source: DS50_LM },
  DS50_LM_RANGE_GEV: { value: [1.2, 3.6], unit: 'GeV/c^2', note: 'Mass range where the 2023 S2-only search set the leading limit; with the Migdal effect down to 0.04 GeV/c^2 (PRL 130 (2023) 101001).', source: DS50_LM },
  DS20K_TDR_FIDUCIAL_T: { value: 20, unit: 't', note: 'For comparison: the 2018 TDR design (23 t active, 20 t fiducial, 100 t yr in 5 years).', source: DS20K_TDR },
} as const satisfies Record<string, DmConst>;
