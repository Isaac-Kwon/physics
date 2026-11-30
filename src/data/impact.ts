/**
 * Cases for the page "science-to-technology" (PLAN §10 B15): a physics question → the tool built to answer it →
 * where the tool ended up outside physics → how long it took. Every year below was checked against the source
 * listed with the case (fetched 2026-11-30). Where a date is a decade or a range, `approx` is set and the figure
 * says "about".
 *
 * Tags (the user's purpose note, PLAN B15):
 *   'goal'      ㉮ frontier science as the goal that pulls engineering past optimisation: a measurement nobody could
 *               make set an extreme specification, and meeting it produced a tool others then used.
 *   'discovery' ㉯ discovery first, application later: a fact about nature, found for its own sake, later used.
 *
 * Labels are scene strings (src/i18n/en/scenes-imp.json: scene.imp.timeline.<case>.m<i>), so this file stays
 * language-independent. `lag` = years from the physics question/discovery to the first use outside physics.
 */

export type ImpactTag = 'goal' | 'discovery';
export type ImpactGroup = 'body' | 'matter' | 'information';
/** question: the physics question or discovery · tool: the instrument built for physics · outside: a use outside physics. */
export type MilestoneKind = 'question' | 'tool' | 'outside';

export interface Milestone {
  year: number;
  kind: MilestoneKind;
  /** The date is a decade or a range: drawn as "about". */
  approx?: boolean;
  /** Source of this date (index into the case's `sources`). */
  src: number;
}

export interface ImpactSource {
  title: string;
  author: string;
  url?: string;
}

export interface ImpactCase {
  id: string;
  tag: ImpactTag;
  group: ImpactGroup;
  milestones: Milestone[];
  /** Years used for the lag: from (question/discovery) → to (first use outside physics). to = null: not yet routine. */
  lagFrom: number;
  lagTo: number | null;
  /** Where the site explains the physics behind the case (topic#layer), or null. */
  link: { topic: string; layer: string } | null;
  sources: ImpactSource[];
}

export const IMPACT_CASES: ImpactCase[] = [
  {
    id: 'pet',
    tag: 'discovery',
    group: 'body',
    milestones: [
      { year: 1929, kind: 'tool', src: 1 }, // Bothe: coincidence method (Nobel 1954 "for the coincidence method")
      { year: 1932, kind: 'question', src: 0 }, // Anderson sees the positron in a cloud chamber (Phys. Rev. 43, 491, 1933)
      { year: 1953, kind: 'outside', src: 2 }, // Brownell & Sweet, MGH: positron emitters + coincidence to localise brain tumours
      { year: 1975, kind: 'outside', src: 3 }, // Ter-Pogossian, Phelps, Hoffman, Mullani: PETT, Radiology 114, 89
      { year: 2001, kind: 'outside', src: 2 }, // first commercial PET/CT (GE Discovery, Siemens Biograph)
      { year: 2013, kind: 'outside', src: 2 }, // first PET/CT with silicon photomultipliers (Philips Vereos, dSiPM)
    ],
    lagFrom: 1932,
    lagTo: 1953,
    link: { topic: 'semiconductor-detectors', layer: 'zoo' },
    sources: [
      { title: 'The positive electron', author: 'C. D. Anderson, Phys. Rev. 43, 491 (1933)', url: 'https://doi.org/10.1103/PhysRev.43.491' },
      { title: 'The Nobel Prize in Physics 1954 (Walther Bothe, "for the coincidence method")', author: 'Nobel Foundation', url: 'https://www.nobelprize.org/prizes/physics/1954/summary/' },
      { title: 'History and future technical innovation in positron emission tomography', author: 'T. Jones, D. Townsend, J. Med. Imaging 4, 011013 (2017)', url: 'https://doi.org/10.1117/1.JMI.4.1.011013' },
      { title: 'A positron-emission transaxial tomograph for nuclear imaging (PETT)', author: 'M. M. Ter-Pogossian, M. E. Phelps, E. J. Hoffman, N. A. Mullani, Radiology 114, 89 (1975)', url: 'https://doi.org/10.1148/114.1.89' },
    ],
  },
  {
    id: 'pixel',
    tag: 'goal',
    group: 'body',
    milestones: [
      { year: 1995, kind: 'tool', src: 0 }, // first large-area hybrid pixel detectors in a physics experiment: WA97 (CERN SPS, heavy ions)
      { year: 1997, kind: 'tool', approx: true, src: 0 }, // Medipix1, "in the 1990s", informal collaboration of four institutes
      { year: 2006, kind: 'tool', src: 0 }, // Timepix (Medipix2 variant that also measures time or amplitude)
      { year: 2012, kind: 'outside', src: 1 }, // 16 Oct 2012: five Timepix radiation monitors (NASA REM) to the ISS
      { year: 2018, kind: 'outside', src: 2 }, // MARS Bioimaging: first 3D colour (spectral) X-ray CT of a human, Medipix3
    ],
    lagFrom: 1995,
    lagTo: 2012,
    link: { topic: 'semiconductor-detectors', layer: 'zoo' },
    sources: [
      { title: 'Our story', author: 'Medipix Collaborations, CERN', url: 'https://medipix.web.cern.ch/our-story/' },
      { title: 'Medipix in space on-board the ISS', author: 'L. S. Pinsky et al., J. Radiat. Res. 55, Suppl. 1, i62 (2014)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3941488/' },
      { title: 'First human 3D X-ray in colour', author: 'CERN Courier, 31 August 2018', url: 'https://cerncourier.com/a/first-human-3d-x-ray-in-colour/' },
    ],
  },
  {
    id: 'therapy',
    tag: 'discovery',
    group: 'body',
    milestones: [
      { year: 1904, kind: 'question', src: 0 }, // Bragg & Kleeman: ionisation of alpha particles rises sharply near the end of their range
      { year: 1931, kind: 'tool', src: 1 }, // Lawrence's cyclotron, built for nuclear physics
      { year: 1946, kind: 'outside', src: 2 }, // R. R. Wilson, "Radiological use of fast protons"
      { year: 1954, kind: 'outside', src: 3 }, // first patient treated with protons, Berkeley 184-inch synchrocyclotron
      { year: 1990, kind: 'outside', src: 4 }, // Loma Linda: first hospital-based proton centre; synchrotron designed and built at Fermilab
      { year: 2011, kind: 'outside', src: 5 }, // CNAO (Pavia) first patient, design from CERN's PIMMS study (1996–2000)
    ],
    lagFrom: 1904,
    lagTo: 1954,
    link: { topic: 'detectors', layer: 'interactions' },
    sources: [
      { title: 'On the ionization curves of radium', author: 'W. H. Bragg, R. Kleeman, Phil. Mag. 8, 726 (1904)', url: 'https://doi.org/10.1080/14786440409463246' },
      { title: 'The Nobel Prize in Physics 1939 (Ernest Lawrence, "for the invention and development of the cyclotron")', author: 'Nobel Foundation', url: 'https://www.nobelprize.org/prizes/physics/1939/summary/' },
      { title: 'Radiological use of fast protons', author: 'R. R. Wilson, Radiology 47, 487 (1946)', url: 'https://doi.org/10.1148/47.5.487' },
      { title: 'Ion beam therapy at Berkeley Lab', author: 'Lawrence Berkeley National Laboratory (2010)', url: 'https://newscenter.lbl.gov/2010/10/18/ion-beam-therapy/' },
      { title: "LLU Cancer Center celebrates 30 years of proton treatment (world's first hospital-based centre, 1990; planned with Fermilab from 1986)", author: 'Loma Linda University Health', url: 'https://news.llu.edu/patient-care/llu-cancer-center-celebrates-30-years-of-proton-treatment' },
      { title: 'CNAO: status of operation (first patient September 2011)', author: 'CNAO, IPAC 2012 proceedings, paper THXA02', url: 'https://proceedings.jacow.org/IPAC2012/papers/thxa02.pdf' },
      { title: 'CERN takes next step for hadron therapy (PIMMS, 1996)', author: 'CERN Courier, 15 December 2020', url: 'https://cerncourier.com/a/cern-takes-next-step-for-hadron-therapy/' },
      { title: 'MedAustron: first patient 2016', author: 'IPAC 2022, THPOMS002', url: 'https://proceedings.jacow.org/ipac2022/papers/THPOMS002.pdf' },
    ],
  },
  {
    id: 'magnet',
    tag: 'goal',
    group: 'body',
    milestones: [
      { year: 1973, kind: 'question', src: 0 }, // Fermilab Energy Doubler / Tevatron project: double the energy in the same tunnel
      { year: 1983, kind: 'tool', src: 1 }, // 3 July 1983: 512 GeV, first beam of the first superconducting synchrotron
      { year: 1985, kind: 'outside', approx: true, src: 2 }, // "MRI production ramped up as the Tevatron demand declined" (1980s)
    ],
    lagFrom: 1973,
    lagTo: 1985,
    link: null,
    sources: [
      { title: 'IEEE Milestone: Superconducting magnet system for the Fermilab Tevatron accelerator/collider, 1973–1985 (dedicated 13 November 2017)', author: 'IEEE / Engineering and Technology History Wiki', url: 'https://ethw.org/Milestones:Superconducting_Magnet_System_for_the_Fermilab_Tevatron_Accelerator/Collider%2C_1973-1985' },
      { title: 'Tevatron interactive timeline', author: 'Fermilab', url: 'https://fnal.gov/pub/tevatron/milestones/interactive-timeline.html' },
      { title: 'Superconductors and particle physics entwined', author: 'B. Strauss, S. St Lorant, CERN Courier, 11 August 2017', url: 'https://cerncourier.com/a/superconductors-and-particle-physics-entwined/' },
    ],
  },
  {
    id: 'light',
    tag: 'discovery',
    group: 'matter',
    milestones: [
      { year: 1947, kind: 'question', src: 0 }, // 24 April 1947: light first seen from the GE 70 MeV electron synchrotron
      { year: 1961, kind: 'tool', src: 0 }, // NBS: first experimental programme using the light, parasitic on a machine built for physics
      { year: 1976, kind: 'outside', src: 1 }, // first protein crystallography with synchrotron light (SSRL, parasitic on SPEAR)
      { year: 1981, kind: 'outside', src: 0 }, // SRS Daresbury: first dedicated X-ray source (second generation)
      { year: 1994, kind: 'outside', src: 0 }, // ESRF Grenoble: first third-generation hard X-ray source
    ],
    lagFrom: 1947,
    lagTo: 1976,
    link: { topic: 'detectors', layer: 'interactions' },
    sources: [
      { title: 'History of synchrotron radiation', author: 'A. L. Robinson, X-Ray Data Booklet §2.2, LBNL', url: 'https://xdb.lbl.gov/Section2/Sec_2-2.html' },
      { title: 'Applications of synchrotron radiation to protein crystallography: preliminary results', author: 'J. C. Phillips, A. Wlodawer, M. M. Yevitz, K. O. Hodgson, PNAS 73, 128 (1976)', url: 'https://doi.org/10.1073/pnas.73.1.128' },
    ],
  },
  {
    id: 'muon',
    tag: 'discovery',
    group: 'matter',
    milestones: [
      { year: 1937, kind: 'question', src: 0 }, // Neddermeyer & Anderson: a new penetrating particle in cosmic rays (the muon)
      { year: 1970, kind: 'outside', src: 1 }, // Alvarez et al.: spark chambers in Khafre's pyramid, no hidden chamber
      { year: 2003, kind: 'outside', src: 2 }, // Los Alamos: muon scattering to image dense objects in vehicles and containers
      { year: 2007, kind: 'outside', src: 3 }, // emulsion muography of the crater floor of Mt Asama
      { year: 2017, kind: 'outside', src: 4 }, // ScanPyramids: a void of at least 30 m in Khufu's pyramid, three detector types
    ],
    lagFrom: 1937,
    lagTo: 1970,
    link: { topic: 'dark-matter', layer: 'frontier' },
    sources: [
      { title: 'Note on the nature of cosmic-ray particles', author: 'S. H. Neddermeyer, C. D. Anderson, Phys. Rev. 51, 884 (1937)', url: 'https://doi.org/10.1103/PhysRev.51.884' },
      { title: 'Search for hidden chambers in the pyramids', author: 'L. W. Alvarez et al., Science 167, 832 (1970)', url: 'https://doi.org/10.1126/science.167.3919.832' },
      { title: 'Radiographic imaging with cosmic-ray muons', author: 'K. N. Borozdin et al., Nature 422, 277 (2003)', url: 'https://doi.org/10.1038/422277a' },
      { title: 'High resolution imaging in the inhomogeneous crust with cosmic-ray muon radiography: Mt. Asama', author: 'H. K. M. Tanaka et al., Earth Planet. Sci. Lett. 263, 104 (2007)', url: 'https://doi.org/10.1016/j.epsl.2007.09.001' },
      { title: "Discovery of a big void in Khufu's Great Pyramid by observation of cosmic-ray muons", author: 'K. Morishima et al., Nature 552, 386 (2017)', url: 'https://arxiv.org/abs/1711.01576' },
    ],
  },
  {
    id: 'reactor',
    tag: 'discovery',
    group: 'matter',
    milestones: [
      { year: 1956, kind: 'question', src: 0 }, // Cowan, Reines et al.: reactor antineutrinos detected at Savannah River
      { year: 1978, kind: 'outside', src: 1 }, // Mikaelyan (Neutrino '77 proceedings, 1978): a neutrino laboratory at a power plant
      { year: 1985, kind: 'outside', approx: true, src: 1 }, // Rovno, 1980s: antineutrino rate follows reactor power and fuel burn-up
      { year: 2008, kind: 'outside', src: 2 }, // SONGS1 at San Onofre: shutdown seen within 5 h, power to 3 % in a week
      { year: 2020, kind: 'outside', src: 1 }, // review: near-field monitoring now feasible; not a routine safeguard
    ],
    lagFrom: 1956,
    lagTo: null,
    link: { topic: 'neutrinos', layer: 'detection' },
    sources: [
      { title: 'Detection of the free neutrino: a confirmation', author: 'C. L. Cowan, F. Reines et al., Science 124, 103 (1956)', url: 'https://doi.org/10.1126/science.124.3212.103' },
      { title: 'Colloquium: Neutrino detectors as tools for nuclear security', author: 'A. Bernstein et al., Rev. Mod. Phys. 92, 011003 (2020)', url: 'https://arxiv.org/abs/1908.07113' },
      { title: 'Monitoring the thermal power of nuclear reactors with a prototype cubic meter antineutrino detector', author: 'A. Bernstein et al., J. Appl. Phys. (2008)', url: 'https://arxiv.org/abs/0804.4723' },
    ],
  },
  {
    id: 'web',
    tag: 'goal',
    group: 'information',
    milestones: [
      { year: 1989, kind: 'question', src: 0 }, // "Information Management: A Proposal" (March 1989): information lost in a large, changing lab
      { year: 1990, kind: 'tool', src: 1 }, // November 1990: first web server at CERN; browser–editor on a NeXT
      { year: 1993, kind: 'outside', src: 1 }, // 30 April 1993: CERN declares the WWW software freely usable by anyone
    ],
    lagFrom: 1989,
    lagTo: 1993,
    link: { topic: 'signal-to-data', layer: 'storage' },
    sources: [
      { title: 'Information Management: A Proposal', author: 'T. Berners-Lee, CERN (March 1989, May 1990)', url: 'https://www.w3.org/History/1989/proposal.html' },
      { title: 'A little history of the World Wide Web', author: 'W3C', url: 'https://www.w3.org/History.html' },
    ],
  },
  {
    id: 'tes',
    tag: 'goal',
    group: 'information',
    milestones: [
      { year: 1985, kind: 'question', src: 0 }, // Goodman & Witten: dark-matter particles could be seen by the nuclei they hit
      { year: 1995, kind: 'tool', src: 1 }, // Irwin (Stanford, Cabrera's dark-matter group): stable TES with electrothermal feedback
      { year: 2008, kind: 'outside', src: 2 }, // NIST: TES counts single infrared photons with 95 % efficiency (quantum optics)
      { year: 2020, kind: 'outside', src: 3 }, // natural radioactivity limits superconducting qubits; shielding helps
      { year: 2021, kind: 'outside', src: 4 }, // qubits tested deep underground at Gran Sasso, the dark-matter laboratory
    ],
    lagFrom: 1985,
    lagTo: 2008,
    link: { topic: 'dark-matter', layer: 'direct-detection' },
    sources: [
      { title: 'Detectability of certain dark-matter candidates', author: 'M. W. Goodman, E. Witten, Phys. Rev. D 31, 3059 (1985)', url: 'https://doi.org/10.1103/PhysRevD.31.3059' },
      { title: 'An application of electrothermal feedback for high resolution cryogenic particle detection', author: 'K. D. Irwin, Appl. Phys. Lett. 66, 1998 (1995)', url: 'https://doi.org/10.1063/1.113674' },
      { title: 'Counting near-infrared single-photons with 95% efficiency', author: 'A. E. Lita, A. J. Miller, S. W. Nam, Opt. Express 16, 3032 (2008)', url: 'https://doi.org/10.1364/OE.16.003032' },
      { title: 'Impact of ionizing radiation on superconducting qubit coherence', author: 'A. P. Vepsäläinen et al., Nature 584, 551 (2020)', url: 'https://arxiv.org/abs/2001.09190' },
      { title: 'Reducing the impact of radioactivity on quantum circuits in a deep-underground facility', author: 'L. Cardani et al., Nat. Commun. 12, 2733 (2021)', url: 'https://doi.org/10.1038/s41467-021-23032-z' },
    ],
  },
];

export const IMPACT_IDS = IMPACT_CASES.map((c) => c.id);

/** Lag in years, or (for an open case) the years so far up to `now`. */
export function lagYears(c: ImpactCase, now = 2025): number {
  return (c.lagTo ?? now) - c.lagFrom;
}

/** Time axis of the timeline figure. */
export const YEAR_MIN = 1900;
export const YEAR_MAX = 2025;

/**
 * Bragg-peak figure (schematic, water). Range of a proton: CSDA range ≈ 0.0022 E^1.77 cm (E in MeV, Bragg–Kleeman
 * rule fitted to water; Bortfeld, Med. Phys. 24, 2024 (1997)). 150 MeV → about 15.7 cm. Range straggling ≈ 1.2 % of R.
 * Megavoltage X-rays (schematic): D ∝ (1 − e^(−z/b)) e^(−μz), b = 0.4 cm → maximum near 1.5 cm, then a fall of a few
 * per cent per cm (μ = 0.045 /cm).
 */
export const BRAGG = {
  ALPHA_CM: 0.0022,
  P: 1.77,
  STRAGGLE_FRAC: 0.012,
  XRAY_MU_PER_CM: 0.045,
  XRAY_BUILDUP_CM: 0.4,
};

/** PET: annihilation photons are back to back, 511 keV each; a timing difference Δt places the point to Δx = cΔt/2. */
export const PET = {
  GAMMA_KEV: 511,
  C_CM_PER_PS: 0.03, // speed of light, 0.03 cm per picosecond
  TOF_PS: 400, // a few hundred ps in current scanners (Jones & Townsend 2017: ~500 ps with photomultipliers)
};
