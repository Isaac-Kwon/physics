/**
 * Numbers for the two "design follows purpose" calorimeters on the Detectors page:
 * the dual-readout fibre calorimeter (det.walkthrough-dual-readout) and the ePIC barrel imaging calorimeter (det.walkthrough-bic).
 * Kept apart from src/data/detectors.ts so wave 7 tracks editing that file never collide with these.
 * Same shape as DetConst: `value` is a number, or [low, high] for a range. Rounded design values, not measurements.
 */
import type { DetConst } from './detectors';

const RMP = 'Lee, Livan & Wigmans, "Dual-readout calorimetry", Rev. Mod. Phys. 90 (2018) 025002 (arXiv:1712.05494)';
const DREAM = 'Akchurin et al. (DREAM), NIM A 537 (2005) 537; summarised in ' + RMP;
const HIDRA = 'HiDRa collaboration, arXiv:2501.00479 (2025); Status of dual-readout calorimetry, arXiv:2311.10061';
const CAPILLARY = 'Energy response and resolution to positrons in a capillary-tube dual-readout calorimeter, arXiv:2503.15616 (2025); Dual readout with capillary tubes, arXiv:2501.00479; fibre diameters and rows from the same prototype papers (alternating S / C rows)';
const BIC = 'ePIC calorimetry overview, arXiv:2408.11075 (2024); ePIC BIC overview talks (BNL/FNAL, 2025)';

export const CALO = {
  /** Dual readout: DREAM (copper, 2003-) and RD52 */
  DREAM_LENGTH_M: { value: 2, unit: 'm', note: 'Length of the DREAM rods, about 10 nuclear interaction lengths of copper.', source: DREAM },
  DREAM_TOWERS: { value: 19, unit: 'towers', note: 'Readout towers of DREAM; each tower has one scintillation and one Cherenkov signal.', source: DREAM },
  H_OVER_E_S: { value: 0.77, unit: '', note: 'h/e of the scintillation signal in DREAM (copper): non-EM shower part gives 77 % of the signal per GeV of an EM shower.', source: RMP },
  H_OVER_E_C: { value: 0.21, unit: '', note: 'h/e of the Cherenkov signal in DREAM (copper): the non-EM part barely produces Cherenkov light.', source: RMP },
  CHI_COPPER: { value: 0.3, unit: '', note: 'chi = (1 - h/e_S) / (1 - h/e_C), about 0.3 for copper (0.45 for lead in RD52). E = (S - chi C) / (1 - chi).', source: RMP },
  RD52_CPE_PER_GEV: { value: 33, unit: 'p.e./GeV', note: 'Cherenkov photoelectrons per GeV of EM shower with clear plastic fibres (RD52); the Cherenkov light yield limits the corrected resolution.', source: RMP },
  DREAM_PION_S_STOCH: { value: 0.49, unit: '/sqrt(GeV)', note: 'Single-pion resolution of the DREAM scintillation signal alone, 49 %/sqrt(E) + 7 % (Cherenkov alone 86 %/sqrt(E) + 10 %).', source: DREAM },
  IDEA_JET_TARGET: { value: 0.3, unit: '/sqrt(GeV)', note: 'Hadronic (jet) resolution target of about 30 %/sqrt(E), enough to separate W and Z decays into two jets (masses 80.4 and 91.2 GeV).', source: HIDRA },
  HIDRA_SIZE_CM: { value: [65, 250], unit: 'cm', note: 'HiDRa hadronic prototype: about 65 x 65 cm² front face, 250 cm long; brass capillaries (outer 2 mm, inner 1.1 mm).', source: HIDRA },
  HIDRA_CAPILLARY_MM: { value: [1.1, 2], unit: 'mm', note: 'Inner and outer diameter of a HiDRa brass capillary (63 % Cu, 37 % Zn), one fibre each.', source: HIDRA },
  /** Capillary-tube dual-readout modules (IDEA / HiDRa prototypes): one fibre per hole, S and C in alternating rows. */
  CAP_OD_MM: { value: 2.0, unit: 'mm', note: 'Outer diameter of a brass capillary (63 % Cu, 37 % Zn); tubes touch, so this is also the pitch within a row.', source: CAPILLARY },
  CAP_ID_MM: { value: 1.1, unit: 'mm', note: 'Inner diameter (the hole) of a capillary; it holds exactly one fibre.', source: CAPILLARY },
  CAP_FIBRE_MM: { value: 1.0, unit: 'mm', note: 'Outer diameter of the optical fibres: scintillating (BCF-10) in one row, clear (SK-40) in the next.', source: CAPILLARY },
  CAP_PITCH_MM: { value: 2.0, unit: 'mm', note: 'Tube-to-tube distance within a row; rows are staggered by half a pitch (hexagonal packing, row spacing 1.73 mm). A 3.3 x 3.3 cm² module = 20 rows of 16 tubes = 320 tubes.', source: CAPILLARY },
  CAP_MODULE_TUBES: { value: 320, unit: 'tubes', note: 'Capillary tubes per 3.3 x 3.3 cm², 100 cm long module (20 rows of 16); the ~10 x 10 x 100 cm³ prototype is a stack of such modules. Brass 66 %, fibres 22 % of the volume; effective X0 22.7 mm, Moliere radius 23.8 mm.', source: CAPILLARY },
  DREAM_TOWER_APEX_MM: { value: 80, unit: 'mm', note: 'DREAM towers are hexagons 80 mm apex to apex: a central tower, a ring of 6 and a ring of 12.', source: DREAM },
  DREAM_X0_MM: { value: 20.1, unit: 'mm', note: 'Effective radiation length of DREAM (Moliere radius 20.4 mm).', source: DREAM },
  DREAM_LAMBDA_MM: { value: 200, unit: 'mm', note: 'Effective nuclear interaction length of DREAM: 2 m = 10 lambda_int.', source: DREAM },
  FEM_E0_GEV: { value: 0.7, unit: 'GeV', note: 'Average EM fraction of hadron showers: <f_em> = 1 - (E/E0)^(k-1), E0 about 0.7 GeV for copper.', source: 'Gabriel et al., NIM A 338 (1994) 336; ' + RMP },
  FEM_K: { value: 0.82, unit: '', note: 'Exponent k of the <f_em> formula, about 0.82 (k - 1 = -0.18).', source: 'Gabriel et al., NIM A 338 (1994) 336; ' + RMP },

  /** ePIC barrel imaging calorimeter (BIC) */
  BIC_SECTORS: { value: 48, unit: 'sectors', note: 'Azimuthal sectors of the BIC barrel.', source: BIC },
  BIC_LENGTH_CM: { value: 435, unit: 'cm', note: 'Active length of the barrel (about 4.5 m with services); covers pseudorapidity -1.7 to 1.3.', source: BIC },
  BIC_INNER_RADIUS_CM: { value: 81.5, unit: 'cm', note: 'Inner radius of the BIC.', source: BIC },
  BIC_PBSCIFI_LAYERS: { value: 12, unit: 'layers', note: 'Pb/ScFi layers per sector, each about 1.4 X0: scintillating fibres between corrugated lead, 17 fibre rows, 5 readout cells across, SiPMs at both ends.', source: BIC },
  BIC_READOUT_CELLS: { value: 5, unit: 'cells', note: 'Light guides divide each Pb/ScFi layer of a sector into 5 readout cells across.', source: BIC },
  BIC_IMAGING_LAYERS: { value: [4, 6], unit: 'planes', note: 'AstroPix silicon planes interleaved with the first five Pb/ScFi layers (4 baseline, 2 more optional).', source: BIC },
  BIC_DEPTH_X0: { value: 17.1, unit: 'X0', note: 'Total depth at pseudorapidity 0.', source: BIC },
  ASTROPIX_PIXEL_UM: { value: 500, unit: 'µm', note: 'AstroPix pixel pitch, 500 x 500 µm²; charge via time-over-threshold. Nine chips per module on one flex circuit.', source: BIC },
  BIC_SAMPLING_FRACTION: { value: 0.1, unit: '', note: 'Sampling fraction of the Pb/ScFi layers, about 10 %.', source: BIC },
  BIC_STOCHASTIC: { value: 0.05, unit: '/sqrt(GeV)', note: 'Expected energy resolution about 5 %/sqrt(E) + 1 %.', source: BIC },
  BIC_X0_EFF_CM: { value: 1.45, unit: 'cm', note: 'Effective radiation length of the BIC (Pb:ScFi:glue 37:43:20 by volume); the beam-test paper quotes inner radius 82.5 cm (the 2025 overview: 81.5 cm).', source: 'Beam test of a Pb/SciFi prototype for the BIC, arXiv:2604.22647 (2026)' },
  BIC_LAYER_X0: { value: 1.43, unit: 'X0', note: 'Pb/ScFi between two imaging layers, about 1.43 X0 (so one Pb/ScFi layer is about 1.43 x 1.45 cm = 2.1 cm thick: 17 fibre rows).', source: 'ePIC BIC, VERTEX 2025 proceedings, PoS(VERTEX2025)033' },
  BIC_PBSCIFI_DEPTH_CM: { value: 24.8, unit: 'cm', note: 'APPROXIMATE, derived: radial thickness of the Pb/ScFi = 17.1 X0 x 1.45 cm. Silicon trays and gaps come on top; no published outer radius found, so the outer radius drawn (~1.1 m) is approximate.', source: 'derived from BIC_DEPTH_X0 and BIC_X0_EFF_CM' },
  BIC_FIBRE_LIGHT_SPEED_CM_NS: { value: 15.4, unit: 'cm/ns', note: 'Effective speed of the light along the fibres (left-right time difference vs beam position); with 99-135 ps per module this gives about 1.5 cm position resolution along the fibres.', source: 'arXiv:2604.22647 (2026)' },
  BIC_FIBRE_ATTEN_CM: { value: 307, unit: 'cm', note: 'Effective attenuation length of the light in GlueX BCAL modules (Kuraray SCSF-78MJ, 1 mm fibres), used as the value for the GlueX-like BIC layers.', source: 'Beattie et al. (GlueX BCAL), NIM A 896 (2018) 24, arXiv:1801.03088' },
  BIC_PI0_MAX_GEV: { value: 10, unit: 'GeV', note: 'Requirement: separate photons from neutral-pion decays up to 10 GeV; electron-pion separation over 1-50 GeV.', source: 'EIC detector requirements, as quoted in arXiv:2604.22647' },
  BIC_LAMBDA_I_CM: { value: 34, unit: 'cm', note: 'APPROXIMATE, derived: nuclear interaction length of Pb:ScFi:glue 37:43:20 from the PDG values of lead and polystyrene (glue taken as epoxy). The Pb/ScFi depth is then about 0.7 interaction lengths.', source: 'derived from PDG atomic and nuclear properties' },
  BIC_MOLIERE_CM: { value: 3.3, unit: 'cm', note: 'APPROXIMATE, derived: Moliere radius of the same mixture (21.2 MeV x X0 / critical energy, mass-weighted).', source: 'derived from PDG atomic and nuclear properties' },
} as const satisfies Record<string, DetConst>;
