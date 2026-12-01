/**
 * Representative numbers for the Detectors page (PLAN §4.5, §6.3).
 * Order-of-magnitude values only, not measurements. Shared by all three languages and by scenes/widgets.
 * `value` is a number, or [low, high] for a range.
 */
export interface DetConst {
  value: number | readonly [number, number];
  unit: string;
  note: string;
  /** Textbook / review the order of magnitude can be checked against. */
  source: string;
}

const PDG = 'Particle Data Group, Review of Particle Physics: "Passage of particles through matter" and the atomic and nuclear properties tables';
const GS = 'Grupen & Shwartz, Particle Detectors (2nd ed., 2008)';
const KW = 'Kolanoski & Wermes, Particle Detectors: Fundamentals and Applications (2020)';
const LHC = 'ATLAS and CMS detector and trigger papers (JINST 3 S08003, S08004; Run 3 trigger papers)';
// W7-det-a (det.walkthrough-calorimeter, det.walkthrough-rich)
const CMS_ECAL = 'CMS ECAL TDR (CERN/LHCC 97-33) and The CMS experiment at the CERN LHC, JINST 3 S08004 (2008), ch. 4';
const LHCB_RICH = 'LHCb RICH TDR (CERN/LHCC 2000-037); The LHCb detector at the LHC, JINST 3 S08005 (2008), sec. 6.1; LHCb RICH performance, EPJ C 73 (2013) 2431';
// W12-belle2 (det.belle2, explainer belle2). Cross-check against docs/research/w12-belle2.md.
const B2_BOOK = 'E. Kou et al., The Belle II Physics Book, PTEP 2019 123C01, arXiv:1808.10567';
const B2_TDR = 'T. Abe et al., Belle II Technical Design Report, KEK Report 2010-1, arXiv:1011.0352';
const B2_KEK26 = 'KEK press release "Belle II accumulates the world\'s largest Y(4S) dataset", 5 June 2026, https://www.kek.jp/en/press/202606051400';
const B2_EPPSU = 'Belle II collaboration, The Belle II Experiment at SuperKEKB, input to the European Strategy for Particle Physics 2025, arXiv:2503.24155';
const B2_OKADA = 'H. Okada, "SuperKEKB Highlights of 2026ab and Plans for 2027ab", 54th Belle II General Meeting, 6 July 2026, https://www-linac.kek.jp/linac-com/report/b2gm/highlight-plan-okada-260706.pdf; belle2.org front page (fetched 2026-12-01)';
const B2_TOP24 = 'Torassa, TOP detector for particle identification at Belle II, arXiv:2406.02935, §2.1';
const B2_ARICH25 = 'Aerogel RICH Counter at the Belle II Detector, arXiv:2512.19146, §2-5';

export const DET = {
  /** Energy loss and ionization */
  MIP_DEDX_MEV_CM2_G: {
    value: [1.5, 2],
    unit: 'MeV cm²/g',
    note: 'Minimum-ionizing energy loss, nearly material independent (about 1.6 for silicon, 2 for water, 1.1 to 1.4 for heavy metals).',
    source: PDG,
  },
  BETA_GAMMA_MIN: {
    value: 3.5,
    unit: '',
    note: 'Position of the Bethe–Bloch minimum in beta times gamma (momentum over mass), typical materials. Used as the MIP point in the widget.',
    source: PDG,
  },
  W_SILICON_EV: { value: 3.6, unit: 'eV per pair', note: 'Mean energy to create one electron–hole pair in silicon.', source: KW },
  PAIRS_PER_UM_SILICON: {
    value: 80,
    unit: 'pairs/µm',
    note: 'Order of magnitude for a MIP in silicon (most probable value; the mean is higher because of the Landau tail). Same number as the silicon-sensor primer.',
    source: PDG,
  },
  W_ARGON_EV: { value: 26, unit: 'eV per pair', note: 'Mean energy per electron–ion pair in argon gas.', source: GS },
  PAIRS_PER_CM_GAS: {
    value: 100,
    unit: 'pairs/cm',
    note: 'Total electron–ion pairs per centimetre for a MIP in argon at atmospheric pressure, order of magnitude.',
    source: GS,
  },

  /** Electromagnetic interactions */
  PAIR_THRESHOLD_MEV: {
    value: 1.022,
    unit: 'MeV',
    note: 'Twice the electron mass: threshold for photon pair production in the field of a nucleus.',
    source: PDG,
  },
  X0_LEAD_CM: { value: 0.56, unit: 'cm', note: 'Radiation length of lead (the storyboard rounds this to about 0.5 cm).', source: PDG },
  X0_PBWO4_CM: { value: 0.89, unit: 'cm', note: 'Radiation length of lead tungstate scintillating crystal.', source: PDG },
  X0_IRON_CM: { value: 1.76, unit: 'cm', note: 'Radiation length of iron.', source: PDG },
  X0_SILICON_CM: { value: 9.4, unit: 'cm', note: 'Radiation length of silicon (about 10 cm).', source: PDG },
  X0_WATER_CM: { value: 36, unit: 'cm', note: 'Radiation length of water.', source: PDG },
  E_CRIT_LEAD_MEV: {
    value: 7.4,
    unit: 'MeV',
    note: 'Critical energy of lead: below it, ionization loss beats radiation loss for electrons. Roughly 600 MeV divided by Z.',
    source: PDG,
  },
  LAMBDA_I_IRON_CM: { value: 17, unit: 'cm', note: 'Nuclear interaction length of iron, about ten times its radiation length.', source: PDG },
  LAMBDA_I_LEAD_CM: { value: 18, unit: 'cm', note: 'Nuclear interaction length of lead.', source: PDG },
  MOLIERE_RADIUS_PBWO4_CM: {
    value: 2.0,
    unit: 'cm',
    note: 'Moliere radius: about 90% of an EM shower lies inside this transverse radius.',
    source: PDG,
  },
  MUON_BREMS_SUPPRESSION: {
    value: 4e4,
    unit: '',
    note: 'Bremsstrahlung scales as the inverse square of the mass: (m_mu / m_e)^2 is about 40,000, so muons radiate far less than electrons.',
    source: PDG,
  },

  /** Light */
  WATER_INDEX: { value: 1.33, unit: '', note: 'Refractive index of water.', source: PDG },
  CHERENKOV_ANGLE_WATER_DEG: { value: 41, unit: 'deg', note: 'Cherenkov angle for beta = 1 in water: arccos(1/1.33).', source: PDG },
  CHERENKOV_THRESHOLD_WATER: { value: 0.75, unit: 'beta', note: 'Speed threshold in water: 1/n.', source: PDG },
  CHERENKOV_PHOTONS_PER_CM_WATER: {
    value: [200, 400],
    unit: 'photons/cm',
    note: 'Visible-range photons from a beta = 1 singly charged particle in water. Order of magnitude.',
    source: PDG,
  },
  SCINT_PHOTONS_PER_MEV: {
    value: [1e4, 5e4],
    unit: 'photons/MeV',
    note: 'Plastic scintillator near the low end (about 10,000), NaI(Tl) and liquid noble gases near the high end.',
    source: GS,
  },
  PMT_GAIN: { value: 1e6, unit: '', note: 'Typical photomultiplier gain.', source: GS },

  /** Measurement */
  CURVATURE_CONSTANT: {
    value: 0.3,
    unit: 'GeV/c per (T m)',
    note: 'p [GeV/c] = 0.3 B [T] R [m] for a singly charged particle, momentum transverse to the field. Exact constant 0.299792458.',
    source: PDG,
  },
  B_SOLENOID_T: { value: [2, 4], unit: 'T', note: 'Solenoid fields of the large LHC general-purpose detectors.', source: LHC },
  ECAL_STOCHASTIC: { value: [0.02, 0.03], unit: 'fraction x sqrt(GeV)', note: 'Stochastic term a of a crystal EM calorimeter (2 to 3 %).', source: KW },
  SAMPLING_ECAL_STOCHASTIC: { value: 0.1, unit: 'fraction x sqrt(GeV)', note: 'Stochastic term a of a sampling EM calorimeter (about 10 %).', source: KW },
  HCAL_STOCHASTIC: { value: 0.5, unit: 'fraction x sqrt(GeV)', note: 'Stochastic term a of a hadron calorimeter (about 50 %).', source: KW },
  TOF_RESOLUTION_PS: { value: [30, 100], unit: 'ps', note: 'Time-of-flight and timing-layer resolution: tens of picoseconds.', source: KW },
  LIGHT_CM_PER_NS: { value: 30, unit: 'cm/ns', note: 'Light travels 30 cm in a nanosecond, 3 mm in 10 ps (for the clock analogy).', source: PDG },
  DRIFT_VELOCITY_GAS_CM_US: { value: 5, unit: 'cm/µs', note: 'Electron drift speed in typical drift-chamber gases: a few cm per microsecond.', source: GS },
  DRIFT_VELOCITY_MDT_CM_US: { value: 2, unit: 'cm/µs', note: 'ATLAS-type MDT tubes (Ar/CO2, 3 bar): ~700 ns maximum drift over 14.6 mm.', source: 'ATLAS Muon Spectrometer TDR (1997)' },
  SPATIAL_RES_SILICON_UM: { value: [5, 15], unit: 'µm', note: 'Position resolution of silicon pixel and strip detectors.', source: KW },
  SPATIAL_RES_DRIFT_TUBE_UM: { value: 100, unit: 'µm', note: 'Single-tube resolution of drift tubes, order of 100 µm.', source: GS },

  /** Rates and design */
  LHC_BUNCH_CROSSING_HZ: { value: 4e7, unit: 'Hz', note: 'Bunch crossings at the LHC: 40 MHz.', source: 'LHC design report, CERN-2004-003' },
  L1_ACCEPT_HZ: { value: 1e5, unit: 'Hz', note: 'First-level trigger output of the large LHC general-purpose experiments in Run 3, order 100 kHz.', source: LHC },
  STORED_EVENTS_HZ: { value: [1e3, 3e3], unit: 'Hz', note: 'Events written to permanent storage after the full selection, order kHz.', source: LHC },
  READOUT_CHANNELS_LHC: {
    value: 1e8,
    unit: 'channels',
    note: 'Order of magnitude of readout channels in a large LHC general-purpose detector, dominated by pixels and strips.',
    source: LHC,
  },
  DETECTOR_SIZE_M: { value: [15, 45], unit: 'm', note: 'Linear size of the large general-purpose detectors (CMS about 21 m long, ATLAS 44 m long).', source: LHC },
  /** ATLAS muon spectrometer (W7-det-b) */
  ATLAS_TOROID_LENGTH_M: { value: 25.3, unit: 'm', note: 'Length of the ATLAS barrel toroid (8 air-core coils).', source: 'ATLAS Magnet System TDR (CERN/LHCC 97-18); JINST 3 S08003' },
  ATLAS_TOROID_DIAMETER_M: { value: [9.4, 20.1], unit: 'm', note: 'Inner and outer diameter of the ATLAS barrel toroid.', source: 'JINST 3 S08003 (2008)' },
  ATLAS_MDT_INNER_OUTER_RADIUS_M: { value: [5, 10], unit: 'm', note: 'Radii of the inner and outer barrel MDT stations (rounded; the middle station is at 7.5 m).', source: 'JINST 3 S08003 (2008); ATLAS Muon Spectrometer TDR (1997)' },
  MDT_TUBE_DIAMETER_MM: { value: 30, unit: 'mm', note: 'Outer diameter of an ATLAS MDT aluminium drift tube (wire: 50 µm tungsten-rhenium, along the axis).', source: 'ATLAS Muon Spectrometer TDR (1997)' },
  ATLAS_ECAL_RADIUS_M: { value: [1.5, 2.0], unit: 'm', note: 'Radial extent of the barrel EM calorimeter, rounded.', source: 'JINST 3 S08003 (2008)' },
  ATLAS_HCAL_RADIUS_M: { value: [2.3, 4.3], unit: 'm', note: 'Radial extent of the barrel hadron (tile) calorimeter, rounded.', source: 'JINST 3 S08003 (2008)' },
  GEANT4_FIRST_RELEASE: { value: 1998, unit: 'year', note: 'First public Geant4 release.', source: 'Agostinelli et al., NIM A 506 (2003) 250' },

  /** CMS electromagnetic calorimeter (W7-det-a) */
  CMS_EB_CRYSTALS: { value: 61200, unit: 'crystals', note: 'Barrel: 360 in phi x 170 in eta, |eta| < 1.479.', source: CMS_ECAL },
  CMS_EB_SUPERMODULES: { value: 36, unit: '', note: 'Barrel supermodules of 1700 crystals (20 in phi x 85 in eta), 18 per half.', source: CMS_ECAL },
  CMS_EB_R_IN_M: { value: 1.29, unit: 'm', note: 'Inner radius of the barrel (crystal front faces).', source: CMS_ECAL },
  CMS_EB_ETA_MAX: { value: 1.479, unit: '', note: 'Pseudorapidity coverage of the barrel; crystal size 0.0174 x 0.0174 in eta x phi (1 degree).', source: CMS_ECAL },
  CMS_EB_FRONT_MM: { value: 22, unit: 'mm', note: 'Barrel crystal front face 22 x 22 mm, rear 26 x 26 mm (tapered, quasi-projective, 3 degrees off-pointing).', source: CMS_ECAL },
  CMS_EB_REAR_MM: { value: 26, unit: 'mm', note: 'Barrel crystal rear face.', source: CMS_ECAL },
  CMS_EB_LENGTH_MM: { value: 230, unit: 'mm', note: 'Barrel crystal length, 25.8 radiation lengths of PbWO4.', source: CMS_ECAL },
  CMS_EE_CRYSTALS: { value: 14648, unit: 'crystals', note: 'Both end caps (7324 each), 28.6 x 28.6 mm front, 220 mm long, front faces at |z| = 3.154 m, 1.479 < |eta| < 3.0.', source: CMS_ECAL },
  CMS_EE_Z_M: { value: 3.154, unit: 'm', note: 'Distance of the end-cap crystal front faces from the interaction point.', source: CMS_ECAL },
  CMS_EB_APD: { value: 2, unit: 'APDs per crystal', note: 'Two avalanche photodiodes of 5 x 5 mm glued to the rear face of each barrel crystal (end caps: vacuum phototriodes).', source: CMS_ECAL },
  CMS_ECAL_PE_PER_MEV: { value: 4.5, unit: 'photoelectrons/MeV', note: 'Light seen by the two APDs of a barrel crystal (at 18 degrees C); 80 % of the light is emitted within 25 ns.', source: CMS_ECAL },
  CMS_ECAL_RES_A: { value: 0.028, unit: 'fraction x sqrt(GeV)', note: 'Stochastic term measured in the test beam (3 x 3 crystals); noise 0.12 GeV, constant 0.3 %.', source: CMS_ECAL },

  /** LHCb RICH1 as built for Runs 1 and 2 (W7-det-a) */
  RICH1_N_GAS: { value: 1.0014, unit: '', note: 'C4F10 gas radiator (about 85 cm along the beam); Cherenkov angle at beta = 1 about 53 mrad.', source: LHCB_RICH },
  RICH1_N_AEROGEL: { value: 1.03, unit: '', note: 'Silica aerogel tiles, 5 cm thick, at the entrance of RICH1 (removed for Run 3); about 240 mrad at beta = 1.', source: LHCB_RICH },
  RICH1_MIRROR_R_M: { value: 2.71, unit: 'm', note: 'Radius of curvature of the tilted spherical mirrors (focal length 1.36 m); flat secondary mirrors fold the image out of the acceptance.', source: LHCB_RICH },
  RICH1_HPDS: { value: 196, unit: 'HPDs', note: 'Hybrid photon detectors in two planes above and below the beam; 1024 pixels each, 2.5 x 2.5 mm at the photocathode.', source: LHCB_RICH },
  RICH1_PE_GAS: { value: 20, unit: 'photoelectrons', note: 'Detected photons per saturated track in C4F10 (Run 1 data; aerogel about 5).', source: LHCB_RICH },
  RICH1_SIGMA_GAS_MRAD: { value: 1.6, unit: 'mrad', note: 'Cherenkov-angle resolution per photon, C4F10 (Run 1 data; aerogel about 5.6 mrad).', source: LHCB_RICH },

  /** Belle II at SuperKEKB (W12-belle2). Values found by W12-belle2 in the primary sources; to be cross-checked against docs/research/w12-belle2.md. */
  BELLE2_BEAM_E_GEV: { value: [7, 4], unit: 'GeV', note: 'Electrons (high-energy ring, 7.007 GeV design) on positrons (low-energy ring, 4.000 GeV). Chosen instead of KEKB\'s 8 on 3.5 GeV to reduce Touschek losses in the low-energy ring.', source: `${B2_BOOK}, §2.6 and Table 1` },
  BELLE2_ECM_GEV: { value: 10.58, unit: 'GeV', note: 'Centre-of-mass energy, the Y(4S) resonance, which decays into a B meson and its antiparticle.', source: B2_KEK26 },
  BELLE2_BOOST_BG: { value: 0.28, unit: '', note: 'Lorentz boost beta-gamma of the centre-of-mass system (0.284; KEKB about 0.425).', source: `${B2_BOOK}, §5.3.1; ${B2_EPPSU}, §2` },
  KEKB_BEAM_E_GEV: { value: [8, 3.5], unit: 'GeV', note: 'KEKB / Belle beam energies, electrons on positrons (1999-2010).', source: `${B2_BOOK}, §2.6` },
  KEKB_BOOST_BG: { value: 0.425, unit: '', note: 'Average boost beta-gamma of B mesons at KEKB.', source: `${B2_BOOK}, §5.3.1` },
  BELLE2_MEAN_DZ_UM: { value: 130, unit: 'µm', note: 'Average distance between the two B decay vertices along the boost at SuperKEKB ("about 130 µm, 35% [less] compared to 200 µm at KEKB"); a main motivation for the pixel detector.', source: `${B2_BOOK}, §6.2.3` },
  KEKB_MEAN_DZ_UM: { value: 200, unit: 'µm', note: 'Same at KEKB.', source: `${B2_BOOK}, §6.2.3` },
  BELLE2_CROSSING_MRAD: { value: 83, unit: 'mrad', note: 'Full crossing angle of the two beams at the IP in the nano-beam scheme (KEKB 22 mrad); beam size at the IP about 50 nm.', source: `${B2_BOOK}, §2.6; ${B2_TDR}` },
  BELLE2_B_FIELD_T: { value: 1.5, unit: 'T', note: 'Superconducting solenoid, 3.4 m diameter and 4.4 m long (reused from Belle).', source: `${B2_BOOK}, §4.6; ${B2_TDR}, ch. 11` },
  BELLE2_BEAMPIPE_R_MM: { value: 10, unit: 'mm', note: 'Inner radius of the beryllium beam pipe at the IP.', source: `${B2_BOOK}, §3.2 and Table 17` },
  BELLE2_PXD_R_MM: { value: [14, 22], unit: 'mm', note: 'Two layers of DEPFET pixel sensors (thinned to 75 µm). The outer layer was completed in the 2022-23 shutdown (Run 1 had only 2 of its 12 ladders).', source: `${B2_BOOK}, §3.2; ${B2_TDR}, ch. 4; PXD2 status talks (2023-24)` },
  BELLE2_SVD_R_MM: { value: [39, 135], unit: 'mm', note: 'Four layers of double-sided silicon strip sensors at 39, 80, 105 and 135 mm (7, 10, 12, 16 ladders), 172 sensors (the TDR / Physics Book design radii were 38, 80, 115, 140 mm).', source: 'K. Adamczyk et al., The design, construction, operation and performance of the Belle II silicon vertex detector, JINST 17 (2022) P11042, arXiv:2201.09824, §2' },
  BELLE2_CDC_WIRES: { value: 14336, unit: 'sense wires', note: 'In 56 layers, axial and stereo; He-C2H6 50:50 gas, drift velocity 3.3 cm/µs, maximum drift time about 350 ns.', source: `${B2_BOOK}, §3.3` },
  BELLE2_CDC_LAYERS: { value: 56, unit: 'layers', note: 'Sense-wire layers of the central drift chamber.', source: `${B2_BOOK}, §3.3` },
  BELLE2_CDC_R_MM: { value: [160, 1130], unit: 'mm', note: 'Inner and outer radius of the drift chamber (Belle: outer 880 mm).', source: `${B2_BOOK}, §3.3 and Table 17` },
  BELLE2_TOP_BARS: { value: 16, unit: 'modules', note: 'Time-of-propagation counter: 16 quartz modules (each two bars glued end to end, see BELLE2_TOP_BAR_CM) around the drift chamber at r about 1.2 m, read out at one end by MCP-PMTs with about 100 ps single-photon timing.', source: `${B2_BOOK}, §3.4` },
  BELLE2_TOP_BAR_CM: { value: [270, 45], unit: 'cm', note: 'One TOP module is about 2.7 m long: two fused-silica bars of 125 x 45 x 2 cm glued end to end (2.5 m of radiator), a 10 cm focusing mirror at the forward end and a 10 cm prism at the backward (read-out) end. (Physics Book §3.4 text says 2.6 m; Table 17 says 275 cm.)', source: `${B2_TOP24}; ${B2_BOOK}, Table 17` },
  BELLE2_ARICH_N: { value: [1.045, 1.055], unit: '', note: 'Refractive indices of the two 2 cm aerogel layers of the forward ARICH (upstream, downstream; 248 tiles): the two rings overlap (focusing configuration) after a gap of about 20 cm. Photon sensors as built: 420 HAPDs in 7 rings, 73 x 73 mm, 144 channels each (TDR design: 540 in 9 rings).', source: `${B2_BOOK}, §3.4; ${B2_ARICH25}` },
  BELLE2_ARICH_KPI_GEV: { value: [0.4, 4], unit: 'GeV/c', note: 'Design momentum range for pion-kaon separation in the ARICH.', source: `${B2_BOOK}, §3.4` },
  BELLE2_ECL_CRYSTALS: { value: 8736, unit: 'crystals', note: 'CsI(Tl): 6624 in the barrel (inner radius 1.25 m), 1152 forward, 960 backward; reused from Belle; about 90% of the solid angle.', source: `${B2_BOOK}, §3.5 and Table 17; ${B2_TDR}, ch. 9` },
  BELLE2_ECL_LENGTH_CM: { value: 30, unit: 'cm', note: 'Crystal length, 16.1 radiation lengths; average cross-section about 6 x 6 cm.', source: `${B2_TDR}, ch. 9` },
  BELLE2_KLM_IRON_CM: { value: 4.7, unit: 'cm', note: 'Iron plates of the KLM, which also return the solenoid flux; 3.9 or more interaction lengths beyond the 0.8 of the calorimeter.', source: `${B2_BOOK}, §3.6; ${B2_TDR}, ch. 10` },
  BELLE2_KLM_LAYERS: { value: [15, 14], unit: 'layers', note: 'NOT PRINTED (sources disagree): TDR §10.1 gives 15 detector layers in the octagonal barrel and 14 in each end cap (14 iron plates each); TDR Table 1.3 and Physics Book Table 17 give 14 barrel (2 scintillator + 12 RPC) and 12 end-cap layers. RPCs in the outer barrel; scintillator strips with SiPMs in the end caps and the two innermost barrel layers.', source: `${B2_TDR}, §10.1 and Table 1.3; ${B2_BOOK}, §3.6 and Table 17` },
  BELLE2_PEAK_LUMI: { value: 5.32e34, unit: 'cm⁻² s⁻¹', note: 'World-record peak luminosity at the end of June 2026 (29 June in the B2GM talk, 30 June on belle2.org; accelerator measurement). Earlier records: 5.1e34 (27 Dec 2024), 5.2e34 (19 Mar 2026). Design target 6e35 in the 2025 papers (8e35 in the 2010 TDR).', source: `${B2_OKADA}; ${B2_KEK26}; ${B2_EPPSU}, §2` },
  BELLE2_Y4S_FB: { value: [757, 711], unit: 'fb⁻¹', note: 'Integrated luminosity at the Y(4S): Belle II 757 on 4 June 2026, having passed Belle’s 711 (1999-2010, 772 million B pairs) on 17 May 2026.', source: B2_KEK26 },
  BELLE2_TOTAL_FB: { value: 914, unit: 'fb⁻¹', note: 'Total recorded by Belle II at all energies since 2019, as of 6 July 2026 (314 of them in the 2026ab run, 26 Jan - 30 Jun 2026). The 1 ab⁻¹ milestone was postponed to the 2027a run.', source: B2_OKADA },
  BELLE2_STATUS: { value: [2019, 2032], unit: 'year', note: 'Physics data since March 2019 (Run 1 to June 2022; long shutdown 1 from summer 2022 for about 1.5 years, full pixel detector installed; Run 2 since early 2024). 2025: long beam outage, short run from November. 2026ab run 26 Jan - 30 Jun 2026. Next run 2027a. An accelerator and detector upgrade is planned around 2032 (LS2). Status after July 2026 not found.', source: `${B2_KEK26}; ${B2_OKADA}; ${B2_EPPSU}; Run 1 luminosity paper arXiv:2407.00965` },
} as const satisfies Record<string, DetConst>;
