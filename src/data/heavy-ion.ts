/**
 * Representative numbers for the Heavy-Ion page (PLAN §4.5, §6.3).
 * Order-of-magnitude values only — not measurements. Shared by all three languages and by scenes/widgets.
 * `value` is a number, or [low, high] for a range.
 */
export interface HiConst {
  value: number | readonly [number, number];
  unit: string;
  note: string;
  /** Textbook / review the order of magnitude can be checked against. */
  source: string;
}

const BUSZA = 'Busza, Rajagopal & van der Schee, Ann. Rev. Nucl. Part. Sci. 68 (2018)';
const BZDAK = 'Bzdak et al., Phys. Rep. 853 (2020)';
const PDG = 'Particle Data Group, Review of Particle Physics';

export const HI = {
  /** Temperatures and energy scales */
  T_QGP_K: {
    value: 1e12,
    unit: 'K',
    note: 'Headline temperature of the plasma, order of magnitude (initial values are a few times higher).',
    source: BUSZA,
  },
  T_SUN_CORE_K: {
    value: 1.5e7,
    unit: 'K',
    note: 'Centre of the Sun; the hook compares ~1e12 K with this (ratio ~1e5).',
    source: 'Standard solar model, any astrophysics text',
  },
  T_C_MEV: {
    value: [155, 160],
    unit: 'MeV',
    note: 'Crossover temperature at μ_B = 0 from lattice QCD: HotQCD 156.5 ± 1.5 MeV, Wuppertal–Budapest 158.0 ± 0.6 MeV (chiral observables; the value depends on the observable used). The figures draw T_0 = 158 MeV.',
    source: 'HotQCD, Phys. Lett. B 795 (2019) 15; Borsányi et al., Phys. Rev. Lett. 125 (2020) 052001',
  },
  TC_CURVATURE: {
    value: 0.0153,
    unit: '',
    note: 'κ2 in T_c(μ_B) = T_0[1 − κ2 (μ_B/T_0)² − κ4 (μ_B/T_0)⁴]: κ2 = 0.0153(18), κ4 = 0.00032(67) (HotQCD: κ2 = 0.012(4)). Reliable up to μ_B ≈ 300 MeV. The figures use κ4 = 0.0006 (inside the error) so the extrapolated line meets the model critical-point region.',
    source: 'Borsányi et al., Phys. Rev. Lett. 125 (2020) 052001; HotQCD, Phys. Lett. B 795 (2019) 15',
  },
  CP_MODEL_REGION: {
    value: [450, 670],
    unit: 'MeV (μ_B)',
    note: 'Where a critical point is placed by recent calculations, drawn as a dashed region at μ_B ≈ 450–670 MeV, T ≈ 100–125 MeV: functional QCD ≈ (T, μ_B) = (107, 635) MeV and (117, 600) MeV; holographic Bayesian fit T ≈ 101–108 MeV, μ_B ≈ 550–630 MeV. Lattice QCD (entropy contours) excludes a critical point below μ_B ≈ 450 MeV at 2σ (method disputed, Lacey 2026). Not a measurement.',
    source: 'Fu, Pawlowski & Rennecke, Phys. Rev. D 101 (2020) 054032; Gunkel & Fischer, Phys. Rev. D 104 (2021) 054022; Hippert et al., arXiv:2309.00579; Borsányi et al., Phys. Rev. D 112 (2025) L111505 (arXiv:2502.10267)',
  },
  FREEZEOUT_PARAM: {
    value: [158.4, 1307.5],
    unit: 'MeV',
    note: 'Smooth fit to statistical-hadronization freeze-out points: T_ch = 158.4 MeV / (1 + exp(2.60 − ln(√s_NN/GeV)/0.45)), μ_B = 1307.5 MeV / (1 + 0.288 √s_NN/GeV). Gives (μ_B, T) ≈ (1, 158) at 5 TeV, (22, 158) at 200 GeV, (406, 138) at 7.7 GeV, (701, 73) at 3 GeV. Replaces the older Cleymans et al. (2006) fit, whose T → 166 MeV at μ_B = 0.',
    source: 'Andronic, Braun-Munzinger, Redlich & Stachel, Nature 561 (2018) 321 (arXiv:1710.09425), Fig. 3',
  },
  MU_B_NUCLEAR_MEV: {
    value: 923,
    unit: 'MeV',
    note: 'Baryon chemical potential of cold nuclear matter at saturation: nucleon mass minus the 16 MeV binding energy per nucleon.',
    source: 'Nuclear physics textbook (semi-empirical mass formula); ' + BZDAK,
  },
  T_C_K: {
    value: 1.8e12,
    unit: 'K',
    note: '155–160 MeV converted with 1 MeV ≈ 1.16e10 K.',
    source: 'Unit conversion',
  },
  T_CHEM_LHC_MEV: {
    value: 156,
    unit: 'MeV',
    note: 'Chemical freeze-out temperature from statistical-hadronization fits at the LHC: 156.5 ± 1.5 MeV, μ_B = 0.7 ± 3.8 MeV (central Pb–Pb, 2.76 TeV).',
    source: 'Andronic et al., Nature 561 (2018) 321',
  },
  T_LIQUID_GAS_CRIT_MEV: {
    value: 17.9,
    unit: 'MeV',
    note: 'Critical temperature of the nuclear liquid–gas transition for symmetric nuclear matter, 17.9 ± 0.4 MeV (critical density 0.06 fm^-3); finite-nucleus studies give 17–20 MeV. Its μ_B (≈ 910 MeV) is drawn approximately.',
    source: 'Elliott, Lake, Moretto & Phair, Phys. Rev. C 87 (2013) 054622 (arXiv:1203.5132)',
  },
  EPSILON_NUCLEAR_GEV_FM3: {
    value: 0.15,
    unit: 'GeV/fm^3',
    note: 'Energy density of ordinary nuclear matter (0.16 fm^-3 × 0.94 GeV).',
    source: 'Nuclear physics textbook',
  },

  /** Lengths and times */
  R_PB_FM: {
    value: 7,
    unit: 'fm',
    note: 'Radius of a lead nucleus (diameter ~14 fm).',
    source: 'Nuclear physics textbook (R ≈ 1.2 A^(1/3) fm)',
  },
  D_PB_FM: { value: 14, unit: 'fm', note: 'Diameter of a lead nucleus.', source: 'Nuclear physics textbook' },
  FM_C_S: {
    value: 3.34e-24,
    unit: 's',
    note: '1 fm/c, the time light needs to cross one femtometre.',
    source: 'Unit conversion (1e-15 m / 2.998e8 m/s)',
  },
  QGP_LIFETIME_FM_C: {
    value: 10,
    unit: 'fm/c',
    note: 'Order of magnitude of the time spent in the plasma phase at top RHIC and LHC energies (~1e-23 s).',
    source: BUSZA,
  },
  FREEZEOUT_FM_C: {
    value: [10, 20],
    unit: 'fm/c',
    note: 'Approximate time window from hadronization to kinetic freeze-out.',
    source: BUSZA,
  },
  DETECTOR_ARRIVAL_FM_C: {
    value: 1e16,
    unit: 'fm/c',
    note: 'A particle at c reaching a detector 10 m away: 10 m / c ≈ 33 ns ≈ 1e16 fm/c.',
    source: 'Unit conversion',
  },
  T_UNIVERSE_QGP_END_S: {
    value: 1e-5,
    unit: 's',
    note: 'The quark–gluon plasma epoch ends about ten microseconds after the Big Bang.',
    source: 'Cosmology textbook (e.g. Kolb & Turner, The Early Universe)',
  },
  PROPER_TIME_TAU0_FM_C: {
    value: 1,
    unit: 'fm/c',
    note: 'Typical proper time used in Bjorken energy-density estimates.',
    source: 'Bjorken, Phys. Rev. D 27 (1983) 140',
  },

  /** Collision energies, per nucleon pair */
  SQRT_SNN_LHC_PBPB_GEV: {
    value: [2760, 5360],
    unit: 'GeV',
    note: 'Pb–Pb at the LHC: 2.76 TeV (Run 1), 5.02 TeV (Run 2), 5.36 TeV (Run 3).',
    source: 'CERN / ALICE public pages',
  },
  SQRT_SNN_LHC_REF_GEV: {
    value: 5020,
    unit: 'GeV',
    note: 'Reference LHC Pb–Pb energy used for the Lorentz factor in the text.',
    source: 'CERN / ALICE public pages',
  },
  SQRT_SNN_RHIC_MAX_GEV: {
    value: 200,
    unit: 'GeV',
    note: 'Top RHIC energy for Au–Au.',
    source: BZDAK,
  },
  SQRT_SNN_RHIC_BES_GEV: {
    value: [3, 200],
    unit: 'GeV',
    note: 'RHIC beam energy scan: collider mode 7.7–200 GeV, fixed-target mode from 3.0 GeV.',
    source: BZDAK,
  },
  SQRT_SNN_SPS_GEV: {
    value: [6.3, 17.3],
    unit: 'GeV',
    note: 'CERN SPS fixed-target Pb+Pb, NA49 at 20A–158A GeV (√s_NN = 6.3–17.3 GeV); NA61/SHINE continues the scan (13A–150A GeV/c, √s_NN ≈ 5.1–16.8 GeV, several nuclei).',
    source: BZDAK,
  },
  SQRT_SNN_FAIR_GEV: {
    value: [2.7, 4.9],
    unit: 'GeV',
    note: 'Au+Au at SIS100 (CBM), 2A–11A GeV kinetic beam energy: √s_NN ≈ 2.7–4.9 GeV.',
    source: 'CBM Collaboration, Eur. Phys. J. A 53 (2017) 60',
  },
  SQRT_SNN_NICA_GEV: {
    value: [4, 11],
    unit: 'GeV',
    note: 'Approximate design range of NICA for heavy ions.',
    source: 'JINR NICA project pages',
  },
  M_NUCLEON_GEV: { value: 0.938, unit: 'GeV/c^2', note: 'Nucleon mass.', source: PDG },
  GAMMA_LHC: {
    value: 2700,
    unit: '',
    note: 'γ = √s_NN / (2 m_N) for √s_NN = 5.02 TeV. Contracted lead thickness 14 fm / 2700 ≈ 0.005 fm.',
    source: 'Special relativity; derived from the energies above',
  },
  GAMMA_RHIC: {
    value: 100,
    unit: '',
    note: 'γ = √s_NN / (2 m_N) for √s_NN = 200 GeV (≈107).',
    source: 'Derived',
  },
  LORENTZ_THICKNESS_LHC_FM: {
    value: 0.005,
    unit: 'fm',
    note: 'Lead nucleus thickness along the beam in the collider frame at the LHC.',
    source: 'Derived: D_PB_FM / GAMMA_LHC',
  },

  /** Baryon chemical potential at chemical freeze-out */
  MU_B_LHC_MEV: { value: 1, unit: 'MeV', note: 'Essentially zero: 0.7 ± 3.8 MeV in central Pb–Pb at 2.76 TeV.', source: 'Andronic et al., Nature 561 (2018) 321' },
  MU_B_RHIC_200_MEV: { value: 22, unit: 'MeV', note: 'Au–Au at 200 GeV, from the freeze-out parametrisation (HI.FREEZEOUT_PARAM); STAR fits give 20–30 MeV.', source: 'Andronic et al., Nature 561 (2018) 321; STAR, Phys. Rev. C 96 (2017) 044904' },
  MU_B_RHIC_7_7_MEV: { value: 406, unit: 'MeV', note: 'Au–Au at 7.7 GeV, from the parametrisation; STAR grand-canonical fit 398 ± 16 MeV.', source: 'Andronic et al., Nature 561 (2018) 321; STAR, Phys. Rev. C 96 (2017) 044904' },
  MU_B_FIXED_TARGET_MAX_MEV: {
    value: 701,
    unit: 'MeV',
    note: 'Au–Au at √s_NN = 3 GeV (lowest RHIC fixed-target energy), from the parametrisation (T ≈ 73 MeV). Order of magnitude; the STAR fit at this energy was not checked.',
    source: 'Andronic et al., Nature 561 (2018) 321 (parametrisation)',
  },
  SQRT_SNN_HADES_GEV: {
    value: [2.42, 2.55],
    unit: 'GeV',
    note: 'HADES heavy-ion runs at SIS18: Au+Au at 1.23A GeV (√s_NN = 2.42 GeV) and Ag+Ag at 1.58A GeV (2.55 GeV); √s_NN from s = 2m_N² + 2m_N E_lab.',
    source: 'HADES collaboration pages; derived from the beam energies',
  },
  N0_FM3: {
    value: 0.16,
    unit: 'fm^-3',
    note: 'Nucleon density of ordinary nuclear matter (saturation density).',
    source: 'Nuclear physics textbook',
  },

  /** Event content and rates */
  NCH_CENTRAL_HIGH_E: {
    value: 1e4,
    unit: 'tracks',
    note: 'Charged particles in a central LHC Pb–Pb event, order of magnitude (several thousand to ~1e4).',
    source: 'ALICE, Eur. Phys. J. C 84 (2024) 813',
  },
  NCH_CENTRAL_LOW_E: {
    value: 300,
    unit: 'tracks',
    note: 'Charged particles in a central Au+Au collision at a few GeV, order of magnitude (hundreds).',
    source: 'CBM Collaboration, Eur. Phys. J. A 53 (2017) 60',
  },
  CBM_RATE_HZ: {
    value: 1e7,
    unit: 'Hz',
    note: 'Maximum CBM interaction rate (up to 10 MHz), read out without a hardware trigger.',
    source: 'CBM Collaboration, Eur. Phys. J. A 53 (2017) 60',
  },
  B_FIELD_BARREL_T: {
    value: 0.5,
    unit: 'T',
    note: 'Typical solenoid field in the barrel experiments used in the schematic.',
    source: 'ALICE and STAR public pages',
  },

  /** ALICE central barrel (wave-7 3D walkthrough hi.walkthrough-collider) */
  ALICE_DNCH_DETA_CENTRAL: {
    value: 1943,
    unit: '',
    note: 'Charged-particle density dNch/deta at midrapidity, 0–5 % central Pb–Pb at 5.02 TeV (≈3500 charged tracks in |eta| < 0.9).',
    source: 'ALICE, Phys. Rev. Lett. 116 (2016) 222302',
  },
  ALICE_ITS2_RADII_MM: {
    value: [22.4, 391.8],
    unit: 'mm',
    note: 'ITS2: 7 layers of ALPIDE staves at r = 22.4, 30.1, 37.8, 194.4, 243.9, 342.3, 391.8 mm; 12/16/20/24/30/42/48 staves; stave length 271 mm (inner), 843 mm (middle), 1475 mm (outer).',
    source: 'ALICE ITS upgrade TDR, J. Phys. G 41 (2014) 087002',
  },
  ALICE_TPC_R_M: {
    value: [0.85, 2.5],
    unit: 'm',
    note: 'TPC field cages; 5 m long with the central HV electrode at z = 0; 18 trapezoidal readout sectors per end plate (inner 84.8–132 cm, outer 134.6–246.6 cm), 159 pad rows.',
    source: 'ALICE, JINST 3 (2008) S08002; ALICE upgrades, JINST 19 (2024) P05062',
  },
  ALICE_TPC_VDRIFT_CM_US: {
    value: 2.7,
    unit: 'cm/µs',
    note: 'Electron drift velocity used in the figure (Ne–CO2–N2 at 400 V/cm gives about 2.6–2.7 cm/µs): ≈ 92 µs over 2.5 m.',
    source: 'ALICE, JINST 3 (2008) S08002',
  },
  ALICE_TRD_R_M: { value: [2.9, 3.68], unit: 'm', note: 'TRD: 18 supermodules, 6 layers.', source: 'ALICE, JINST 3 (2008) S08002' },
  ALICE_TOF_R_M: {
    value: [3.7, 3.99],
    unit: 'm',
    note: 'TOF: 18 supermodules of MRPC strips, 7.4 m long; time resolution of order 60–80 ps.',
    source: 'ALICE, JINST 3 (2008) S08002',
  },
  ALICE_L3: {
    value: [5.75, 12.1],
    unit: 'm',
    note: 'L3 solenoid: octagonal, internal radius 5.75 m and internal length 12.1 m; B = 0.5 T along the beam.',
    source: 'ALICE, JINST 3 (2008) S08002, ch. 2',
  },
  ALICE_DEDX_RES: { value: 0.065, unit: '', note: 'TPC dE/dx resolution in central Pb–Pb (≈ 5 % in pp).', source: 'ALICE, Int. J. Mod. Phys. A 29 (2014) 1430044' },

  /** CBM at SIS100 (wave-7 3D walkthrough hi.walkthrough-fixed-target); positions downstream of the target */
  CBM_MVD_Z_CM: { value: [5, 20], unit: 'cm', note: 'MVD: 4 MAPS stations at z = 5, 10, 15, 20 cm.', source: 'CBM MVD TDR (2022)' },
  CBM_STS_Z_CM: {
    value: [30, 100],
    unit: 'cm',
    note: 'STS: 8 stations of double-sided silicon strip sensors (58 µm pitch) at z = 30–100 cm, in the dipole field.',
    source: 'CBM STS TDR (2013)',
  },
  CBM_DIPOLE_T: { value: 1, unit: 'T', note: 'Superconducting dipole, field integral ≈ 1 T m, vertical field: tracks bend in the horizontal plane.', source: 'CBM magnet TDR (2013)' },
  CBM_ACCEPTANCE_DEG: { value: [2.5, 25], unit: '°', note: 'Polar-angle acceptance.', source: 'CBM Collaboration, Eur. Phys. J. A 53 (2017) 60' },
  CBM_TOF_Z_M: { value: 7, unit: 'm', note: 'MRPC time-of-flight wall about 7 m downstream, about 100–120 m².', source: 'CBM status, arXiv:2004.11762; CBM TOF TDR (2014)' },
  CBM_PSD_Z_M: { value: 10, unit: 'm', note: 'Projectile spectator detector (hadron calorimeter) about 10 m downstream.', source: 'CBM status, arXiv:2004.11762' },

  /** Plasma properties */
  ETA_OVER_S_BOUND: {
    value: 1 / (4 * Math.PI),
    unit: 'ħ/k_B',
    note: 'Conjectured lower bound 1/(4π) ≈ 0.08 from a holographic (strongly coupled) calculation; the plasma is within a small factor of it.',
    source: 'Kovtun, Son & Starinets, PRL 94 (2005) 111601; ' + BUSZA,
  },
  /** Strangeness enhancement (wave 8, B7) */
  STRANGENESS_PROPOSAL: {
    value: 1982,
    unit: 'year',
    note: 'Rafelski and Müller: in a plasma, gluon fusion gg → ss̄ makes strange quarks fast enough to approach equilibrium within the plasma lifetime; a hadron gas is much slower, so abundant strange (especially multi-strange anti-)baryons signal the plasma.',
    source: 'J. Rafelski & B. Müller, Phys. Rev. Lett. 48 (1982) 1066',
  },
  STRANGENESS_SPS_OMEGA: {
    value: 20,
    unit: '×',
    note: 'Hyperon yields per participant in Pb–Pb at 158A GeV/c relative to p–Be: the enhancement grows with centrality and with strangeness content (Λ < Ξ < Ω), reaching about 20 for the Ω in central Pb–Pb. WA97 (1999) first, NA57 final.',
    source: 'WA97, Phys. Lett. B 449 (1999) 401; NA57, J. Phys. G 32 (2006) 427 (arXiv:nucl-ex/0601021)',
  },
  STRANGENESS_ALICE_PP: {
    value: 2017,
    unit: 'year',
    note: 'Strange and multi-strange hadron yields relative to pions rise smoothly with charged-particle multiplicity in pp at 7 TeV, agree with p–Pb at the same multiplicity and approach Pb–Pb values in the highest-multiplicity events; the rise is larger for higher strangeness content.',
    source: 'ALICE, Nature Physics 13 (2017) 535 (arXiv:1606.07424)',
  },
  DNCH_DETA_RANGES: {
    value: [2.5, 1950],
    unit: '',
    note: 'Approximate dNch/dη ranges drawn under the strangeness plot: pp ≈ 2.5–25 (multiplicity classes, 7–13 TeV), p–Pb ≈ 4–45, Pb–Pb ≈ 20–1950 (peripheral to 0–5 % at 5.02 TeV). Order of magnitude only.',
    source: 'ALICE, Nature Physics 13 (2017) 535; ALICE, Phys. Rev. Lett. 116 (2016) 222302',
  },
  CANONICAL_SUPPRESSION: {
    value: 1,
    unit: '',
    note: 'Schematic curve: a hadron with strangeness s in a small, strangeness-neutral volume is suppressed by F_s = I_s(x)/I_0(x) (modified Bessel functions; x grows with the volume). The figure takes x = dNch/dη. The shape, not the scale, is the point.',
    source: 'Hamieh, Redlich & Tounsi, Phys. Lett. B 486 (2000) 61; Vovchenko, Dönigus & Stöcker, Phys. Rev. C 100 (2019) 054906',
  },
  /** NA49 "horn" (wave 8, B8) */
  NA49_HORN_SQRTS_GEV: {
    value: 7.6,
    unit: 'GeV',
    note: 'The K⁺/π⁺ ratio in central Pb+Pb has a sharp maximum near 30A GeV beam energy (√s_NN ≈ 7.6 GeV) that p+p does not show; the inverse slope of the kaon m_T spectra stops rising there ("step"). NA49 interpreted this as the onset of deconfinement (Gaździcki–Gorenstein statistical model of the early stage). Debated: a statistical-hadronization model with a more complete hadron spectrum describes the horn without a phase transition (Andronic et al. 2009). RHIC BES (STAR) and NA61/SHINE confirm the structure in Au+Au/Pb+Pb.',
    source: 'NA49, Phys. Rev. C 77 (2008) 024903 (arXiv:0710.0118); M. Gaździcki & M. Gorenstein, Acta Phys. Pol. B 30 (1999) 2705; Andronic, Braun-Munzinger & Stachel, Phys. Lett. B 673 (2009) 142; STAR, Phys. Rev. C 96 (2017) 044904',
  },
  STRING_TENSION_GEV_FM: {
    value: 1,
    unit: 'GeV/fm',
    note: 'QCD string tension κ ≈ (0.44 GeV)^2 ≈ 0.19 GeV^2 ≈ 1 GeV/fm.',
    source: 'Thomson, Modern Particle Physics, QCD chapter; lattice QCD',
  },
} as const satisfies Record<string, HiConst>;

export type HiKey = keyof typeof HI;

// ---- KoBRA at RAON (wave 12, W12-kobra; index-only explainer `kobra`, scene hi.kobra) ----------------------------------
// Values read by the track in the primary sources below; Haiku cross-checks them against docs/research/w12-kobra.md.
const KOBRA_NIMB = 'K. Tshoo et al., Nucl. Instrum. Meth. B 541 (2023) 56–60, doi:10.1016/j.nimb.2023.05.005';
const KOBRA_INPC = 'D. G. Kim et al., J. Phys. Conf. Ser. 2586 (2023) 012146 (INPC 2022)';
const RAON_2025 = 'Kyungil Kim (IRIS, IBS), "Status of the RAON Facility", NUSYM2025, RIKEN (2025), slides';
const RAON_ANPHA = '"Status of RAON", ANPhA meeting, 16 Nov 2024, slides (indico.itp.ac.cn/event/256/contributions/1374)';
export const KOBRA = {
  KOBRA_BRHO_TM: { value: [0.25, 3.0], unit: 'T m', note: 'Magnetic-rigidity range of the spectrometer.', source: `${KOBRA_NIMB}, Table 1` },
  KOBRA_ACCEPT_MRAD: { value: [40, 100], unit: 'mrad', note: 'Angular acceptance ±40 mrad horizontal, ±100 mrad vertical.', source: `${KOBRA_NIMB}, Table 1` },
  KOBRA_DP_ACCEPT_PCT: { value: 4, unit: '%', note: 'Momentum acceptance ±4 %.', source: `${KOBRA_NIMB}, Table 1` },
  KOBRA_DISP_F1_M: { value: 4.1, unit: 'm', note: 'Horizontal momentum dispersion at the dispersive focus F1: design 4.10 m (41 mm per % of momentum); measured with an 241Am alpha source 4.08 ± 0.03 m (40.8 ± 0.3 mm/%).', source: `${KOBRA_NIMB}, Table 2 and §6; ${KOBRA_INPC}` },
  KOBRA_RESOLVING_P: { value: 2100, unit: '', note: 'Momentum resolving power p/Δp at F1: 2092 (NIM B Table 1); 2100 for a 2 mm beam spot (INPC 2022).', source: `${KOBRA_NIMB}, Table 1; ${KOBRA_INPC}, Table 1` },
  KOBRA_RESOLVING_M: { value: 790, unit: '', note: 'Mass resolving power m/Δm at F3 with the Wien filter on, for 66Se19+ at 1 MeV/nucleon (depends on energy and A/Q). INPC 2022 table: 750 maximum at 2 mm.', source: `${KOBRA_NIMB}, Table 1` },
  KOBRA_SWINGER_DEG: { value: 12, unit: '°', note: 'The beam swinger (two dipoles before the target) tilts the primary beam on the target by up to ±12° (at 3 T m).', source: `${KOBRA_NIMB}, Table 1` },
  KOBRA_DIPOLE: { value: [45, 2.0], unit: '°, m', note: 'Two curved-edge bending magnets D1, D2: 45° each, bending radius 2 m, up to 1.5 T, about 50 t each; curved pole edges cancel aberrations up to fourth order (with two hexapoles).', source: `${KOBRA_NIMB}, §2–4, Table 3` },
  KOBRA_QUADS: { value: 15, unit: '', note: 'Fifteen quadrupoles (seven large-bore, eight small-bore; bores 205 and 105 mm) and two hexapoles.', source: `${KOBRA_NIMB}, §1, §3; ${KOBRA_INPC}, §1` },
  KOBRA_WIEN: { value: [2.5, 150], unit: 'm, kV', note: 'Wien (velocity) filter between F2 and F3: effective length 2.5 m, electrodes ±150 kV across a 150 mm gap (2 kV/mm), magnet up to 0.2 T. Meant for beams below a few MeV/nucleon. Being built in 2023 ("completed by 2024"); first commissioning ran without it.', source: `${KOBRA_NIMB}, §1, §3, §7; ${KOBRA_INPC}, §1` },
  KOBRA_ENERGY_MEVU: { value: [1, 40], unit: 'MeV/nucleon', note: 'Energy range of the stable or rare-isotope beams KoBRA is designed for.', source: KOBRA_INPC },
  KOBRA_FIRST_BEAM: { value: 16.5, unit: 'MeV/nucleon', note: 'First beam commissioning of KoBRA, 31 May – 2 June 2023: 40Ar9+ at 16.5 MeV/nucleon on a 0.1 mm graphite target; identification by energy loss (silicon) and time of flight (PPACs at F2 and F3). At 16.5 MeV/nucleon β ≈ 0.19 (computed).', source: `${RAON_2025}, slide "First Beam Commissioning"` },
  KOBRA_ISOL_NA25: { value: 16.4, unit: 'MeV/nucleon', note: '25Na (half-life 59 s) from the ISOL system (protons on a target), charge-bred to 25Na5+, accelerated by SCL3 (19–21 Aug 2024, about 16.4–16.5 MeV/nucleon) and delivered to KoBRA. 25Na, 40Ar and 15N were identified; 25Na was purified with an energy degrader at KoBRA, and its beta-decay curve measured. (40Ar8+ and 15N3+ have the same A/Q = 5 as 25Na5+: computed, which is why a linac passes them together.)', source: `${RAON_2025}; ${RAON_ANPHA}; half-life of 25Na (59.1 s): NNDC NuDat 3` },
  KOBRA_2024: { value: 16.1, unit: 'MeV/nucleon', note: '2024 KoBRA commissioning with 40Ar8+ at 16.1 MeV/nucleon extended production to heavier isotopes (secondary beams up to Z = 17 by projectile fragmentation, identified by Bρ–ΔE–ToF); three user experiments at KoBRA in 2024 (ANPhA 2024 summary slide).', source: `${RAON_ANPHA}; D. G. Kim et al., EMIS XX, Whistler, 24 Oct 2025 (abstract, indico.triumf.ca/event/523/contributions/7116)` },
  KOBRA_PID_RES: { value: [0.8, 0.1], unit: 'mm, ns (FWHM)', note: 'Detector resolutions (FWHM): PPAC position 0.8 mm (20 × 20 cm² prototype, 3 MeV/nucleon 12C and 16O beams), plastic scintillator timing 0.1 ns, silicon energy 1.6 % (alpha source). Large PPAC 40 × 20 cm² at F1, small PPACs 10 × 10 cm² at F2 and F3, 16-strip silicon 5 × 5 cm².', source: `${KOBRA_NIMB}, §5` },
  KOBRA_STATUS: { value: [2021, 2026], unit: 'year', note: 'Installed June 2021 without the Wien filter (a beam pipe in its place). RAON is run by the Institute for Rare Isotope Science (IRIS) of the Institute for Basic Science (IBS) in Daejeon, established July 2022. Low-energy linac SCL3 commissioned 23 May 2023. KoBRA first beam 31 May – 2 June 2023 (40Ar9+, 16.5 MeV/nucleon); 2024 40Ar8+ and the ISOL 25Na beam. First user experiments 2024 ("five experiments done: KoBRA, CLaSsy"); second call for proposals Jan 2025, PAC May 2025; SCL3 beam time for users planned in 2025 (>300 h) and 2026 (500 h); international users from 2028 (plan). Wien filter: "being manufactured" (2023); whether installed by 2025/2026 not found. Stage 2 (F3 → F5) is a 2015 concept; the 2023 paper only plans to design an extension.', source: `${RAON_2025}; ${RAON_ANPHA}; ${KOBRA_NIMB}, §1, §7; C.-B. Moon, arXiv:1601.07271, Fig. 3` },
} as const satisfies Record<string, HiConst>;

// ------------------------------------------------------------------------------------------------ LAMPS (RAON), w12
// Sourced constants from docs/research/w12-lamps.md (fact sheet). Slide numbers are the deck footers.
// LampsConst widens HiConst's value so that 3- and 4-element arrays fit (the HiConst value type allows a pair only).
type LampsConst = Omit<HiConst, 'value'> & { value: number | readonly number[] };
const LAMPS_H25_SRC = 'B. Hong, "Status of LAMPS at RAON", HALO-40, Beijing, 12–18 Oct 2025, slides';
const LAMPS_H24_SRC = 'B. Hong, "Status of LAMPS for Nuclear Symmetry Energy at RAON", NuSYM2024, GANIL, Sep 2024, slides';
const LAMPS_K26A_SRC = 'Y. J. Kim (IRIS), "TPC for LAMPS Detector System at RAON", Particle Detector Workshop 2026, 7 Feb 2026, slides';
const LAMPS_K26B_SRC = 'Y. J. Kim (IRIS), RAON experimental systems talk, Korean Nuclear Physics 10-Year Plan Town Hall, 13 Mar 2026, slides';
const LAMPS_T26_SRC = 'IBS accelerator construction group, "Development status and schedule of the high-energy acceleration section", Town Hall, 13 Mar 2026, slides';
const LAMPS_S25_SRC = 'T. Shin (IRIS), "Status and Overview of RAON", EMIS 2025, slides';
const LAMPS_CL26_SRC = 'IBS RISP project page, centers.ibs.re.kr/html/risp_kr/project/project_0202.html';
const LAMPS_L18_SRC = 'Lee Jong-won, "LAMPS at RAON", ATHIC 2018, Hefei, slides';
const LAMPS_L19_SRC = 'Lee Jong-won, "Summary of research activities and achievements at LAMPS", Future particle accelerator workshop, 9 Jul 2019, slides';
const LAMPS_C23_SRC = 'C. S. Lee, H. S. Lee, Y. J. Kim, "Design and Fabrication of LAMPS TPC", TPC workshop 2023 (TAMU), slides';
const LAMPS_B24_SRC = 'H. Kim et al., "Performance of the prototype beam drift chamber for LAMPS at RAON with proton and Carbon-12 beams", arXiv:2412.08662';
const LAMPS_NIMA_SRC = 'H. Shim et al., Nucl. Instrum. Meth. A 927 (2019) 280';
const LAMPS_R26_SRC = 'RIKEN Close-up, 19 Aug 2026, riken.jp/pr/closeup/2026/20260819_1/';
const LAMPS_U26_SRC = 'T. Uesaka (RIKEN), "Knockout reaction studies of few-nucleon correlations in nuclei", 2nd IBS Conference on Exotic Nuclei, 22–24 Jul 2026, slides';
export const LAMPS = {
  LAMPS_STATUS: {
    value: [2021, 2035],
    unit: 'year',
    note: 'Built and installed in RAON\'s high-energy experimental hall (magnet installed 2021), but it has never had beam from RAON: its only data are cosmic muons (TPC without magnetic field) and component tests at other facilities. It needs the high-energy linac SCL2, which is not built: SCL2 is in preliminary R&D to 2027, the construction project is a proposal "(안)" for 2029–2034, and operation of the 200 MeV/u stage is targeted for 2035. The spokesperson\'s slides (2024, 2025) say "~2030 or later". The neutron detector array was moved to RIKEN in 2025 and used in a joint SAMURAI experiment that started in May 2026.',
    source: `${LAMPS_H25_SRC}, slide 9 (magnet 2021) and slide 27; ${LAMPS_H24_SRC}, slide 25; ${LAMPS_T26_SRC}, pp. 19–20; ${LAMPS_R26_SRC}; ${LAMPS_U26_SRC}`,
  },
  LAMPS_SOLENOID_T: { value: 1, unit: 'T', note: 'Maximum field of the superconducting solenoid, along the beam axis.', source: `${LAMPS_H25_SRC}, slide 9` },
  LAMPS_SOLENOID_BORE_M: { value: 1.61, unit: 'm', note: 'Bore diameter (the 2018 requirement slide reads "inner radius 1600 mm", most likely a diameter).', source: `${LAMPS_H25_SRC}, slide 9; ${LAMPS_L18_SRC}, slide 13` },
  LAMPS_SOLENOID_DIM_M: { value: [3.0, 2.2, 2.25], unit: 'm', note: 'Outer size of the cryostat, length × width × height (a rectangular box, not a cylinder).', source: `${LAMPS_H25_SRC}, slide 9` },
  LAMPS_TPC_R_M: { value: [0.105, 0.5035], unit: 'm', note: 'Active radii of the TPC, inner to outer (final design: inner 100 mm, outer 535 mm).', source: `${LAMPS_K26A_SRC}, final-design slide` },
  LAMPS_TPC_DRIFT_M: { value: 1.2, unit: 'm', note: 'Maximum drift length; readout is only at the upstream end.', source: `${LAMPS_K26A_SRC}, final-design slide; ${LAMPS_C23_SRC}, slide 2` },
  LAMPS_TPC_PADS: { value: 21584, unit: '', note: 'Readout channels: 8 sectors × 2,698 pads.', source: `${LAMPS_K26A_SRC}; ${LAMPS_H25_SRC}, slide 11` },
  LAMPS_TPC_PAD_MM: { value: [3, 10], unit: 'mm', note: 'Pad size, about 3 × 10 mm².', source: `${LAMPS_K26A_SRC}; ${LAMPS_H25_SRC}, slide 11` },
  LAMPS_TPC_SECTORS: { value: 8, unit: '', note: 'Readout sectors on the upstream end.', source: `${LAMPS_K26A_SRC}; ${LAMPS_H25_SRC}, slide 11` },
  LAMPS_TPC_VDRIFT_CM_US: { value: 6, unit: 'cm/µs', note: '> 6 cm/µs, P-20 gas.', source: `${LAMPS_K26A_SRC}` },
  LAMPS_TPC_GEMS: { value: 4, unit: '', note: 'Quadruple GEM amplification (four foils).', source: `${LAMPS_C23_SRC}, GEM slide; ${LAMPS_H25_SRC}, slide 11` },
  LAMPS_NDA_BARS: { value: [160, 20], unit: '', note: '160 neutron bars and 20 veto bars (2018); 60 more veto bars were added in 2022.', source: `${LAMPS_L18_SRC}, slide 14; ${LAMPS_K26B_SRC}` },
  LAMPS_NDA_BAR_CM: { value: [10, 10, 200], unit: 'cm', note: 'Neutron bars (BC408), 100 × 100 × 2,000 mm³.', source: `${LAMPS_H24_SRC}, slide 15; ${LAMPS_L18_SRC}, slide 14` },
  LAMPS_NDA_DEPTH_CM: { value: 80, unit: 'cm', note: 'Total depth of the neutron array (four stages of 20 cm).', source: `${LAMPS_L18_SRC}, slide 14; ${LAMPS_R26_SRC}` },
  LAMPS_NDA_DIST_M: { value: 15, unit: 'm', note: 'Flight path from the target to the NDA (design slides 2018–2019). Other snippets give 10 m and 8–15 m; not resolved.', source: `${LAMPS_L18_SRC}, slides 9 and 14; ${LAMPS_L19_SRC}, slide 8` },
  LAMPS_NDA_TIME_RES_PS: { value: 309, unit: 'ps (FWHM)', note: 'Time resolution of the NDA prototype, cosmic-muon test.', source: `${LAMPS_H25_SRC}, slide 16; ${LAMPS_NIMA_SRC}` },
  LAMPS_BEAM_MAX_MEV_U: { value: 250, unit: 'MeV/u', note: 'Design maximum energy for ¹³²Sn; intensity up to 10⁸ pps (the TPC takes only about 10⁴–10⁵ pps).', source: `${LAMPS_H25_SRC}, slide 8; ${LAMPS_H24_SRC}, slide 8` },
  RAON_SCL2_MEV_U: { value: 200, unit: 'MeV/u', note: 'SCL2 output energy for uranium (design; input 18.5 MeV/u). SCL2 is not built.', source: `${LAMPS_S25_SRC}, SCL2 slide; ${LAMPS_CL26_SRC}` },
  LAMPS_SYSTEMS_NZ: { value: [1.18, 1.24, 1.48, 1.56], unit: '', note: 'N/Z of the example systems ¹⁰⁶Sn+¹¹²Sn, ¹¹²Sn+¹¹²Sn, ¹²⁴Sn+¹²⁴Sn and ¹³²Sn+¹²⁴Sn.', source: `${LAMPS_K26B_SRC}` },
  LAMPS_DENSITY_RHO0: { value: 2, unit: '× ρ0', note: 'Up to about twice normal nuclear density (ρ0 = 0.16 fm⁻³), expected with ¹³²Sn beams up to 250 MeV/u.', source: `${LAMPS_B24_SRC}, sec. 1` },
} as const satisfies Record<string, LampsConst>;
