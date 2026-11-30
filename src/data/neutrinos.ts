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
    note: 'Upper limit (90% CL) on the electron-neutrino mass, KATRIN, as of 2025 (first five campaigns, 259 days, 36 million electrons; best fit m² = −0.14 +0.13 −0.15 eV²).',
    source: 'KATRIN Collaboration, Science 388 (2025) 180, arXiv:2406.13516',
  },
  /** W9-katrin: nu.katrin (beamline, MAC-E filter, spectrum and what else it tells) */
  KATRIN_BEAMLINE_M: { value: 70, unit: 'm', note: 'Length of the beamline from the rear section to the focal-plane detector ("the 70-m KATRIN experimental beamline"); positions of the parts in nu.katrin are approximate.', source: 'Amsbaugh et al., Focal-plane detector system for the KATRIN experiment, arXiv:1404.2925; KATRIN, JINST 16 (2021) T08015' },
  KATRIN_WGTS_M: { value: [10, 0.09], unit: 'm', note: 'Windowless gaseous tritium source: beam tube length and diameter; 30 K (later 79 K), column density up to about 4×10¹⁷ cm⁻² (3.77×10²¹ m⁻² in KNM5).', source: 'KATRIN, Nature 648 (2025) 70 (Methods), arXiv:2503.18667; Drexlin & Weinheimer, arXiv:2601.00248; diameter: KATRIN Design Report FZKA 7090 (2005)' },
  KATRIN_ACTIVITY_BQ: { value: 1e11, unit: 'Bq', note: 'Tritium decays per second in the source (up to 100 GBq).', source: 'KATRIN, Nature 648 (2025) 70 (Methods); Drexlin & Weinheimer, arXiv:2601.00248' },
  KATRIN_T2_REDUCTION: { value: 1e14, unit: '', note: 'Reduction of the tritium flow toward the spectrometers: the source\'s own turbo pumps (≈10²), the differential pumping section (≈10⁵), the cryogenic pumping section with argon frost at about 3 K (≈10⁷); about 10¹⁴ in all ("more than 12 orders of magnitude" in the 2025 paper).', source: 'Drexlin & Weinheimer, arXiv:2601.00248; KATRIN, Nature 648 (2025) 70' },
  KATRIN_PS_M: { value: [3.4, 1.7], unit: 'm', note: 'Pre-spectrometer: length and diameter (3.38 m × 1.68 m in other sources), 8.5 m³; a smaller MAC-E filter that can reject low-energy electrons early.', source: 'KATRIN overview, arXiv:0810.3281' },
  KATRIN_MS_M: { value: [23.3, 9.8], unit: 'm', note: 'Main spectrometer: length and inner diameter (23.2–23.4 m and 9.8–10 m quoted), 1,240 m³, 690 m² inner surface, 200 t, below 10⁻¹¹ mbar; drawn as a 10 m cylinder with two 6.65 m cones. Surrounded by about 14 air coils of 12.6 m diameter (approximate).', source: 'KATRIN overview, arXiv:0810.3281; Drexlin & Weinheimer, arXiv:2601.00248; air coils: Glück et al., arXiv:1304.6569' },
  KATRIN_B_A_T: { value: 6.3e-4, unit: 'T', note: 'Magnetic field at the analysing plane as operated (≲ 6.3×10⁻⁴ T; design 3×10⁻⁴ T).', source: 'KATRIN, Nature 648 (2025) 70 (Methods)' },
  KATRIN_B_T: { value: [2.5, 4.2], unit: 'T', note: 'Magnetic field as operated in the neutrino-mass runs: source and maximum (pinch magnet). Design values were 3.6 T and 6 T. Acceptance angle asin√(B_S/B_max) ≈ 51°.', source: 'KATRIN, Nature 648 (2025) 70 (Methods); design: arXiv:1404.2925 and KATRIN Design Report FZKA 7090' },
  KATRIN_DE_EV: { value: 2.8, unit: 'eV', note: 'Filter width ΔE = E·B_A/B_max at 18.6 keV as operated (design 0.93 eV).', source: 'KATRIN, Nature 648 (2025) 70 ("below 2.8 eV")' },
  KATRIN_FLUX_TCM2: { value: 191, unit: 'T cm²', note: 'Magnetic flux tube transported to the detector (design); sets the drawn flux-tube radius r = √(Φ/πB).', source: 'KATRIN Design Report FZKA 7090 (2005)' },
  KATRIN_FPD_PIXELS: { value: 148, unit: '', note: 'Focal-plane detector: one silicon PIN diode wafer (125 mm, 503 µm thick), sensitive area 90 mm, 148 pixels of 44 mm² in 12 equal-area rings of 12 plus a 4-pixel bull\'s eye; 1.5 keV FWHM at 18.6 keV; post-acceleration up to 12 kV.', source: 'Amsbaugh et al., NIM A 778 (2015) 40, arXiv:1404.2925' },
  KATRIN_E0_EV: { value: 18574, unit: 'eV', note: 'Endpoint of the tritium beta spectrum (E₀ ≈ 18.57 keV; Q-value 18.59 keV).', source: 'KATRIN, Nature 648 (2025) 70' },
  KATRIN_LAST_EV_FRACTION: { value: 2e-13, unit: '', note: 'Fraction of all tritium decays with an electron in the last 1 eV below the endpoint (the bare spectrum gives 2.9×10⁻¹³, computed for this page; about 2×10⁻¹³ is the usual quoted value). Grows as the cube of the window: 1.9×10⁻⁸ in the last 40 eV.', source: 'KATRIN Design Report FZKA 7090 (2005); computed from the beta spectrum' },
  KATRIN_BKG_CPS: { value: 0.14, unit: 's⁻¹', note: 'Background rate in KNM5 (0.29 s⁻¹ in KNM1, 0.12 s⁻¹ with the shifted analysing plane; design 0.01 s⁻¹).', source: 'KATRIN, Nature 648 (2025) 70' },
  KATRIN_END: { value: [1000, 2025], unit: 'days, year', note: 'Neutrino-mass data taking finished in 2025 after about 1,000 measurement days (October 2025 per MPI-K); expected final sensitivity below 0.3 eV (90% CL).', source: 'Drexlin & Weinheimer, arXiv:2601.00248; MPI-K research report 2025' },
  KATRIN_STERILE_EV: { value: [1.25, 0.34], unit: 'eV², sin²2θ', note: 'eV-scale sterile search in the last 40 eV (m4 up to about 33 eV): no kink found; the gallium best fit (Δm²41 ≈ 1.25 eV², sin²2θ ≈ 0.34) is excluded at 96.6% CL, the Neutrino-4 claim (7.3 eV², 0.36) at 99.99% CL; KATRIN and reactor sensitivities cross near 3 eV², sin²2θ ≈ 0.1.', source: 'KATRIN, Sterile-neutrino search based on 259 days of KATRIN data, Nature 648 (2025) 70, arXiv:2503.18667' },
  REACTOR_ANOMALY_2011: { value: [1.5, 0.14], unit: 'eV², sin²2θ', note: 'Reactor antineutrino anomaly fit: Δm² above about 1.5 eV², sin²2θ = 0.14 ± 0.08 (drawn as an approximate band).', source: 'Mention et al., Phys. Rev. D 83 (2011) 073006' },
  KATRIN_STERILE_KEV: { value: 4e-4, unit: '|U|²', note: 'keV-scale sterile search with a short low-activity commissioning run: mixing limits of a few 10⁻⁴ for masses of 0.1–1 keV.', source: 'KATRIN, Eur. Phys. J. C 83 (2023) 763; summary in Drexlin & Weinheimer, arXiv:2601.00248' },
  TRISTAN: { value: [9, 166], unit: 'modules, pixels', note: 'TRISTAN detector for the keV-sterile phase: 9 silicon drift detector modules of 166 pixels (1,494), below 300 eV FWHM at 18.6 keV; measures the differential spectrum over the whole energy range; statistical reach |U|² of a few 10⁻⁷; operation planned 2026 to about 2028. Module layout in nu.katrin approximate.', source: 'Drexlin & Weinheimer, arXiv:2601.00248; MPI-K research report 2025' },
  KATRIN_CNUB_ETA: { value: 9.7e10, unit: '', note: 'Upper limit on the local overdensity of relic neutrinos, η < 9.7×10¹⁰/α (90% CL; α = 1 Majorana, 0.5 Dirac), from the capture line that would sit above the endpoint. Expected relic density about 336 cm⁻³ in all (56 cm⁻³ per neutrino or antineutrino kind).', source: 'KATRIN, Phys. Rev. Lett. 129 (2022) 011806, arXiv:2202.04587; relic density: ' + PDG + ', neutrinos in cosmology' },
  KATRIN_LIV: { value: 3.7e-6, unit: 'GeV', note: 'Lorentz-invariance violation: no sidereal oscillation of the endpoint; first limit |(a_of^(3))11| < 0.9–3.7 ×10⁻⁶ GeV (90% CL, depending on phase).', source: 'KATRIN, Phys. Rev. D 107 (2023) 082005, arXiv:2207.06326' },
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
  /** W9-lbl: nu.long-baseline 3D (LBNF beamline -> chord through the Earth -> DUNE), three-flavour oscillation with matter */
  NUFIT_SIN2_TH12: { value: 0.308, unit: '', note: 'sin²θ12, global-fit best value (normal ordering, with Super-K atmospheric data).', source: 'NuFIT 6.0, Esteban et al., JHEP 12 (2024) 216, arXiv:2410.05380, Table 1' },
  NUFIT_SIN2_TH23: { value: 0.470, unit: '', note: 'sin²θ23, best value for normal ordering (0.550 for inverted; the octant is still open). nu.long-baseline uses 0.470 for both orderings so that only the ordering changes.', source: 'NuFIT 6.0, arXiv:2410.05380, Table 1' },
  NUFIT_SIN2_TH13: { value: 0.02215, unit: '', note: 'sin²θ13, best value for normal ordering (0.02231 inverted).', source: 'NuFIT 6.0, arXiv:2410.05380, Table 1' },
  NUFIT_DM21_EV2: { value: 7.49e-5, unit: 'eV^2', note: 'Δm²21 (both orderings).', source: 'NuFIT 6.0, arXiv:2410.05380, Table 1' },
  NUFIT_DM3L_EV2: { value: [2.513e-3, -2.484e-3], unit: 'eV^2', note: 'Δm²31 for normal ordering (+2.513e-3) and Δm²32 for inverted ordering (−2.484e-3).', source: 'NuFIT 6.0, arXiv:2410.05380, Table 1' },
  NUFIT_DCP_DEG: { value: [212, 274], unit: '°', note: 'Best-fit δCP for normal / inverted ordering; poorly known (normal ordering is within 1σ of CP conservation). The figure lets the reader choose δCP and starts at −90° (= 270°).', source: 'NuFIT 6.0, arXiv:2410.05380, Table 1' },
  MATTER_A_EV2: { value: 7.63e-5, unit: 'eV^2 per (g/cm³ · GeV)', note: 'Matter potential term a = 2√2 G_F N_e E = 7.63e-5 eV² × ρ[g/cm³] × E[GeV] for Y_e = 1/2.', source: GK + '; ' + PDG },
  LBNF_PROTON_GEV: { value: [60, 120], unit: 'GeV', note: 'Main Injector proton energy for LBNF (120 GeV nominal).', source: 'LBNF/DUNE CDR Vol. 3, arXiv:1601.05823' },
  LBNF_POWER_MW: { value: [1.2, 2.4], unit: 'MW', note: 'Beam power on target: 1.2 MW at the start, upgradable to 2.4 MW.', source: 'LBNF/DUNE CDR Vol. 3, arXiv:1601.05823' },
  LBNF_PITCH_DEG: { value: 5.8, unit: '°', note: 'The proton beam is bent 5.8° downward (and 7.2° westward) toward the far detector; ≈ 101 mrad, which is the half-angle of a 1,285 km chord (asin(1285 / 2R) = 5.79°). The primary beam rises on a 15 % incline into an 18.3 m (60 ft) embankment and descends at 10 % (5.7°) to the target near grade.', source: 'LBNF/DUNE CDR Vol. 3, arXiv:1601.05823; Papadimitriou et al., Design of the LBNF beamline, arXiv:1704.04471' },
  LBNF_HILL_M: { value: 18.3, unit: 'm', note: 'Height of the embankment that carries the primary beamline (60 ft); beamline apex about 30 ft above grade.', source: 'LBNF/DUNE CDR Vol. 3, arXiv:1601.05823' },
  LBNF_DECAY_PIPE_M: { value: [194, 4], unit: 'm', note: 'Decay pipe length and diameter (helium filled, air cooled); target to the end of the pipe 221 m (27 m target chase + 194 m).', source: 'LBNF/DUNE CDR Vol. 3, arXiv:1601.05823' },
  LBNF_HORNS_M: { value: [2.2, 3.9], unit: 'm', note: 'Lengths of horns A and B of the optimized three-horn focusing system (horn C and all positions drawn schematically).', source: 'Papadimitriou, LBNF beamline, ICHEP 2016' },
  LBNF_ND_M: { value: 574, unit: 'm', note: 'Distance from the target to the near-detector hall (about 60 m below grade; ND-LAr, the muon spectrometer and SAND).', source: 'DUNE Near Detector CDR, arXiv:2103.13910' },
  DUNE_L_KM: { value: 1285, unit: 'km', note: 'Target to far detector (rounded to 1,300 km in the text). Straight line through the Earth (R = 6,371 km): deepest point about 32 km below the surface, half-angle 5.8°. Light takes 4.3 ms.', source: 'DUNE simulation configurations, arXiv:2103.04797; geometry computed' },
  EARTH_R_KM: { value: 6371, unit: 'km', note: 'Mean Earth radius; core–mantle boundary at 3,480 km and inner core at 1,221 km from the centre (PREM).', source: 'Dziewonski & Anderson, PREM, Phys. Earth Planet. Inter. 25 (1981) 297' },
  CRUST_KM: { value: 40, unit: 'km', note: 'Typical continental crust thickness under the central United States (varies, about 35–50 km); drawn as a dashed line.', source: 'CRUST1.0 global crustal model (approximate value)' },
  LBL_RHO_G_CM3: { value: [2.6, 2.848], unit: 'g/cm³', note: 'Average rock density used for the matter effect: T2K 2.6, NOvA 2.84, DUNE 2.848 (constant along each path).', source: 'T2K, NOvA oscillation papers; DUNE configurations arXiv:2103.04797' },
  T2K_L_KM: { value: 295, unit: 'km', note: 'J-PARC (Tokai) to Super-Kamiokande; beam 2.5° off-axis, peak energy about 0.6 GeV.', source: 'T2K Collaboration, Nucl. Instrum. Meth. A 659 (2011) 106' },
  NOVA_L_KM: { value: 810, unit: 'km', note: 'Fermilab to Ash River, Minnesota; detector 14.6 mrad (0.84°) off-axis, peak energy about 2 GeV.', source: 'NOvA Collaboration, Phys. Rev. D 106 (2022) 032004' },
  /** W11-kno: nu.kno (Korea Neutrino Observatory — a PROPOSAL, not built and not under construction as of 2025/2026) */
  KNO_STATUS: { value: [2016, 2026], unit: 'year', note: 'Status as of 2025/2026: proposed, not approved, not funded for construction, no site chosen. KNO interest group from 2016 (authors of the T2HKK study); organisation and working groups from 2018; detector R&D (PMTs, water purification, radon) and simulation. A December 2020 talk aimed to start construction in 2023 (did not happen) and quoted a cost of about $300M; a November 2025 Korean workshop talk reportedly assumes a start around 2032 (seen only in a search summary; the talk could not be fetched). Construction "may start later than Hyper-K".', source: 'Hyper-K proto-collaboration, PTEP 2018 063C01, arXiv:1611.06118; I. Yu, "Korea Neutrino Observatory (KNO)", KPS DPF meeting, 4 Dec 2020; I. Yu, "SK, HK, KNO", 17 Dec 2022 (indico.global event 13152)' },
  JPARC_LATLON: { value: [36.445, 140.6], unit: '° N, ° E', note: 'J-PARC neutrino target at Tokai (approximate to about 1 km; gives 294 km to Super-K and 1,086 km to Mt. Bisul against the published 295 and 1,088 km).', source: 'Approximate map position; checked against the baselines in arXiv:1611.06118' },
  SK_LATLON: { value: [36.4256, 137.3104], unit: '° N, ° E', note: 'Super-Kamiokande, Mozumi mine, Kamioka (approximate).', source: 'Super-Kamiokande public pages (approximate)' },
  HK_LATLON: { value: [36.3556, 137.3136], unit: '° N, ° E', note: 'Hyper-Kamiokande, Tochibora mine (N36°21′20″ E137°18′49″), 8 km south of Super-K, same 2.5° off-axis angle, 295 km from J-PARC.', source: 'arXiv:1611.06118, §2.2' },
  KNO_BISUL: { value: [1088, 1.3], unit: 'km, ° off-axis', note: 'Mt. Bisul (Dalseong, Daegu), 1,084 m high, N35°43′00″ E128°31′28″; about 1,000 m overburden through a slightly inclined access tunnel 2.8 km long; granite porphyry and andesitic breccia. The leading candidate of the 2016–18 study (the summary also says "1084 m overburden", the mountain height; the site section says 1,000 m).', source: 'arXiv:1611.06118, Table I, §2.4.1 and §8' },
  KNO_BISUL_LATLON: { value: [35.7167, 128.5244], unit: '° N, ° E', note: 'Mt. Bisul site coordinates.', source: 'arXiv:1611.06118, §2.4.1' },
  KNO_BOHYUN: { value: [1043, 2.3], unit: 'km, ° off-axis', note: 'Mt. Bohyun (Yeongcheon; Bohyunsan Optical Astronomy Observatory on top), 1,124 m high, N36°09′47″ E128°58′26″; about 1,000 m overburden, access tunnel 3.9 km. Baseline 1,043 km in the table, 1,040 km in the text.', source: 'arXiv:1611.06118, Table I, §2.4.1' },
  KNO_BOHYUN_LATLON: { value: [36.1631, 128.9739], unit: '° N, ° E', note: 'Mt. Bohyun site coordinates.', source: 'arXiv:1611.06118, §2.4.1' },
  KNO_SITE_RANGE: { value: [1000, 1300], unit: 'km', note: 'Baselines possible in South Korea, off-axis angles 1–3°. Six mountains over 1,000 m were listed (Bisul, Hwangmae, Sambong, Bohyun, Minjuji, Unjang; 1,043–1,190 km, 1.3–2.4°); Bisul and Bohyun were studied first. Later talks list further candidates; none has been chosen.', source: 'arXiv:1611.06118, Table I; KNO talks 2020–2025' },
  JPARC_BEAM_DIR_DEG: { value: [3.65, 269.7], unit: '° below horizon, ° azimuth', note: 'Direction of the J-PARC beam axis at Tokai, FITTED for nu.kno to the published off-axis angles (Super-K 2.5°, Bisul 1.3°, Bohyun 2.3°; fit residuals < 0.02°). The axis then leaves the ground in the sea about 811 km away, near 36.1° N 131.6° E ("emerges upwards out of the sea between Japan and Korea").', source: 'Computed for this page from arXiv:1611.06118, Table I and §2.4' },
  KNO_RHO_G_CM3: { value: 3.0, unit: 'g/cm³', note: 'Constant matter density assumed for the ~1,100 km path in the T2HKK sensitivity study (2.6 for 295 km).', source: 'arXiv:1611.06118, §3' },
  KNO_FLUX_RATIO: { value: 0.074, unit: '', note: 'Beam flux per unit area at about 1,088 km relative to 295 km, (295/1088)² ≈ 1/13; the 2020 KNO talk says "about 10 times smaller".', source: 'Computed (1/L²); I. Yu, KPS DPF meeting 2020' },
  T2HKK_EXPOSURE: { value: [1.3, 10], unit: 'MW, years', note: 'Assumed in the 2016–18 study: 1.3 MW beam for 10 × 10⁷ s (2.7 × 10²² protons on target), antineutrino : neutrino running 3 : 1 (the summary writes ν:ν̄ = 1:3), two tanks of 187 kt fiducial (one in Japan, one in Korea), 40% photocoverage.', source: 'arXiv:1611.06118, §3 and §8' },
  T2HKK_DCP_DEG: { value: [22, 14], unit: '°', note: 'Precision on δCP if it is maximally violated: 22° (one tank in Japan), 17° (two in Japan), at worst 14° with one in Japan and one in Korea. Fraction of δCP values where CP violation is found at 5σ: 47% (55%) → 60% if the mass ordering is already known, more otherwise. Simplified systematic model based on T2K.', source: 'arXiv:1611.06118, §8' },
  T2HKK_MO_SIGMA: { value: 5, unit: 'σ', note: 'Wrong mass ordering rejected at 5σ or more for every δCP with beam data alone at the more on-axis Korean sites (5.5σ quoted in the summary for Bisul; about 1σ or less with tanks only in Japan). Events at 1–2 GeV, near the first maximum at ~1,100 km where the matter effect is large, carry most of this.', source: 'arXiv:1611.06118, §4 and §8' },
  SUPERK_TANK_M: { value: [39.3, 41.4], unit: 'm', note: 'Super-Kamiokande tank: diameter and height (inner detector 33.8 m × 36.2 m); about 1,000 m of rock overhead (2,700 m water equivalent).', source: 'Super-Kamiokande Collaboration, Nucl. Instrum. Meth. A 501 (2003) 418' },
  HYPERK_TANK_M: { value: [68, 71], unit: 'm', note: 'Hyper-Kamiokande tank: diameter and height; 260 kt of water, 188 kt fiducial; 20,000 new 50 cm PMTs (about 20% coverage) plus multi-PMT modules; 650 m overburden (1,750 m w.e.). Under construction; data taking expected around 2027–2028. (The 2016–18 T2HKK study used an earlier 74 m × 60 m, 40% design.)', source: 'Hyper-K, ICRC2021 proceedings; Hyper-K Design Report arXiv:1805.04163; arXiv:1611.06118 §2.2' },
  KNO_MASS_KT: { value: [260, 500], unit: 'kt of water', note: 'NOT FINAL. The 2016–18 study assumed a copy of the Hyper-K tank (about 260 kt, 187 kt fiducial). A 2020 talk wrote ">0.26 Mt?"; a 2022 talk listed 500,000 t of water and about 30,000 20-inch PMTs. Enlarging the tank and adding gadolinium (to tag neutrons) are named as options.', source: 'arXiv:1611.06118; arXiv:1811.06682; I. Yu, talks of 4 Dec 2020 and 17 Dec 2022' },
  KNO_MUON_FLUX: { value: [1.59e-7, 7.55e-7], unit: 'cm⁻² s⁻¹', note: 'Cosmic-muon flux underground (MUSIC simulation, rock 2.70 g/cm³): Mt. Bisul at 1,000 m 1.59 × 10⁻⁷, Mt. Bohyun 1.50 × 10⁻⁷, Hyper-K at Tochibora (650 m) 7.55 × 10⁻⁷, Super-K 1.54 × 10⁻⁷; ±20%. Through the 68 m wide top of a Hyper-K-sized tank (3.6 × 10⁷ cm²) that is about 6 and 27 muons per second (computed for this page, top face only).', source: 'arXiv:1611.06118, Table IX' },
  KNO_SPALL: { value: [0.012, 0.039], unit: 'fraction', note: 'Spallation background left in the solar-neutrino sample at 80% signal efficiency: 1.2% at 1,000 m (2.3% at 820 m) against 3.9% at Tochibora.', source: 'arXiv:1611.06118, §6.1' },
  KNO_SRN_SIGMA: { value: [5.2, 4.2], unit: 'σ', note: 'Diffuse supernova (relic) neutrinos in 10 years, one tank: about 100 events and 5.2σ at a 1,000 m Korean site (90, 4.8σ at 820 m) against 70 events and 4.2σ at Tochibora (one flux model).', source: 'arXiv:1611.06118, §6.1' },
} as const satisfies Record<string, NuConst>;

export type NuKey = keyof typeof NU;

/** Experiment list for galleries / maps (name, site, principle, rough size). Names and orders of magnitude only. */
export const NU_EXPERIMENTS = [
  { id: 'homestake', name: 'Homestake', site: 'South Dakota, USA', principle: 'radiochemical', size: '600 t C2Cl4' },
  { id: 'gallex', name: 'GALLEX/GNO', site: 'Gran Sasso, Italy', principle: 'radiochemical', size: '30 t gallium (as chloride solution)' },
  { id: 'super-k', name: 'Super-Kamiokande', site: 'Kamioka, Japan', principle: 'water Cherenkov', size: '50 kt water' },
  { id: 'hyper-k', name: 'Hyper-Kamiokande', site: 'Kamioka, Japan', principle: 'water Cherenkov', size: '~250 kt water (under construction)' },
  { id: 'kno', name: 'KNO (proposed)', site: 'Korea (site not chosen)', principle: 'water Cherenkov', size: '~260–500 kt water (proposal, not built)' },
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
