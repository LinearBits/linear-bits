type MissionStageId = 'picture' | 'rebuild' | 'keep' | 'prove';

export interface MissionStageMeta {
  id: MissionStageId;
  numeral: '01' | '02' | '03' | '04';
  verb: 'Picture it' | 'Rebuild it' | 'Keep it' | 'Prove & land it';
  shortBadge: '01 Picture' | '02 Rebuild' | '03 Keep' | '04 Prove';
  title: string;
  summary: string;
  modules: readonly string[];
}

export interface MissionPoint {
  numeral: string;
  title: string;
  body: string;
}

const STAGE_PICTURE: MissionStageMeta = {
  id: 'picture',
  numeral: '01',
  verb: 'Picture it',
  shortBadge: '01 Picture',
  title: 'Spatial & visual encoding',
  summary:
    'Turn abstract algorithmic invariants into illustrated Memory Rooms, BigO City districts, Mind Maps, and causal stories you can picture on command.',
  modules: [
    'Memory Rooms',
    '3D Rooms Studio',
    'BigO City',
    'Memory Alphabet',
    'Mind Maps',
    'Scene Book',
  ],
};

const STAGE_REBUILD: MissionStageMeta = {
  id: 'rebuild',
  numeral: '02',
  verb: 'Rebuild it',
  shortBadge: '02 Rebuild',
  title: 'Active recall & code reconstruction',
  summary:
    'Reconstruct the pattern from a blank editor in Java (Pro adds Go and Python) with step-by-step execution trace visualization and Recall Dojos.',
  modules: ['Problem Library', 'Coding Studio', 'Practice Plans', 'Recall Dojos', 'My Scratch'],
};

const STAGE_KEEP: MissionStageMeta = {
  id: 'keep',
  numeral: '03',
  verb: 'Keep it',
  shortBadge: '03 Keep',
  title: 'FSRS-6 spaced retention & calibration',
  summary:
    'Schedule reviews before memory decays using FSRS-6 intervals, mobile swipe recall cards, and confidence-vs-outcome calibration analytics.',
  modules: ['My Learning', 'Spaced Review Queue', 'Swipe Mode', 'Calibration Analytics'],
};

const STAGE_PROVE: MissionStageMeta = {
  id: 'prove',
  numeral: '04',
  verb: 'Prove & land it',
  shortBadge: '04 Prove',
  title: 'Verified credentials, live interviews & career tools',
  summary:
    'Convert durable recall into verifiable public certificates, real-time collaborative interview rooms, and ATS-tailored engineering resumes.',
  modules: ['Certifications', 'Live Interview Rooms', 'Resume Studio'],
};

export const MISSION_STAGES: readonly MissionStageMeta[] = [
  STAGE_PICTURE,
  STAGE_REBUILD,
  STAGE_KEEP,
  STAGE_PROVE,
] as const;

/**
 * Canonical 10-point Purpose & Mission summary for LinearBits.
 */
export const MISSION_TEN_LINES: readonly MissionPoint[] = [
  {
    numeral: '01',
    title: 'Core Purpose',
    body: 'LinearBits is a cognitive developer-learning and interview-mastery platform engineered so software engineers can still reconstruct algorithmic patterns from a blank editor on interview day—weeks after studying them.',
  },
  {
    numeral: '02',
    title: 'The Problem We Solve',
    body: 'Traditional interview prep rewards short-term recognition; engineers grind hundreds of problems only to blank under pressure because they memorized syntax instead of encoding the underlying invariant.',
  },
  {
    numeral: '03',
    title: 'Stage 01 — Picture It (Spatial & Visual Encoding)',
    body: 'We translate abstract algorithms into memorable spatial architectures—illustrated Memory Rooms, the BigO City districts, the 0–9/A–Z Memory Alphabet, interactive Mind Maps, and causal stories—anchored by Visual Paradox → Constraint Question → Invariant Rule → Code Mapping.',
  },
  {
    numeral: '04',
    title: 'Stage 02 — Rebuild It (Deliberate Reconstruction)',
    body: 'Learners move immediately from visual intuition into a browser studio with reference solutions in every language, curated Practice Plans, and Recall Dojos that train active reconstruction; Pro adds hosted runs, verified submissions, and step-by-step debug traces.',
  },
  {
    numeral: '05',
    title: 'Stage 03 — Keep It (Science-Backed Retention)',
    body: 'Every solve feeds an FSRS-6 spaced-repetition scheduler, mobile swipe recall deck, and confidence-calibration engine that resurfaces patterns right before memory decays. Review history is saved in this browser; Pro saves it to your account on every device.',
  },
  {
    numeral: '06',
    title: 'Stage 04 — Prove & Land It (Career Readiness)',
    body: 'Engineers convert durable mastery into verifiable public Certifications, rehearse under realistic pressure in real-time collaborative Live Interview Rooms, and tailor ATS-ready resumes in Resume Studio.',
  },
  {
    numeral: '07',
    title: 'Pedagogical North Star',
    body: 'Recall over recognition, clarity over noise, and evidence without hype—measuring success by whether an engineer can retrieve and apply an invariant weeks later without notes.',
  },
  {
    numeral: '08',
    title: 'Accessible Core Philosophy',
    body: 'The whole authored library—every problem, lesson, reference solution, room, and scene—is open without a paywall, with learning saved in this browser; Pro saves it to your account on every device and adds hosted runs, AI coaching, and more live collaboration.',
  },
  {
    numeral: '09',
    title: 'Unified Full-Stack Craft',
    body: 'A single cohesive ecosystem uniting an offline-capable React + Three.js learning workspace, deterministic polyglot code execution, and an end-to-end authoring and publishing pipeline.',
  },
  {
    numeral: '10',
    title: 'The Mission in One Line',
    body: 'Replace brute-force algorithm grinding with spatial memory, active reconstruction, and spaced retention—turning fleeting study sessions into permanent engineering intuition.',
  },
] as const;

export interface ActiveMissionStage {
  stage: MissionStageMeta;
  moduleLabel: string;
}

const STAGE_BY_ID: Record<MissionStageId, MissionStageMeta> = {
  picture: STAGE_PICTURE,
  rebuild: STAGE_REBUILD,
  keep: STAGE_KEEP,
  prove: STAGE_PROVE,
};

const ROUTE_STAGE_MAP: Record<string, { stageId: MissionStageId; moduleLabel: string }> = {
  'memory-rooms': { stageId: 'picture', moduleLabel: 'Memory Rooms' },
  'rooms-studio': { stageId: 'picture', moduleLabel: '3D Rooms Studio' },
  'memory-language': { stageId: 'picture', moduleLabel: 'BigO City' },
  'memory-alphabet': { stageId: 'picture', moduleLabel: 'Memory Alphabet' },
  'mind-maps': { stageId: 'picture', moduleLabel: 'Mind Maps' },
  scenes: { stageId: 'picture', moduleLabel: 'Scene Book' },
  problems: { stageId: 'picture', moduleLabel: 'Memory Gallery' },
  course: { stageId: 'picture', moduleLabel: 'Guided Courses' },
  'pattern-verse': { stageId: 'picture', moduleLabel: 'Pattern Verse' },
  articles: { stageId: 'picture', moduleLabel: 'Pattern Articles' },
  tech: { stageId: 'picture', moduleLabel: 'Tech Encyclopedia' },
  'animation-hub': { stageId: 'picture', moduleLabel: 'Animation Hub' },
  onboarding: { stageId: 'rebuild', moduleLabel: 'First-Run Coding Studio' },
  workspace: { stageId: 'rebuild', moduleLabel: 'Coding Studio' },
  plans: { stageId: 'rebuild', moduleLabel: 'Practice Plans' },
  dojo: { stageId: 'rebuild', moduleLabel: 'Recall Dojos' },
  scratch: { stageId: 'rebuild', moduleLabel: 'My Scratch' },
  experiments: { stageId: 'rebuild', moduleLabel: 'Experiments Lab' },
  learn: { stageId: 'keep', moduleLabel: 'My Learning & Spaced Review' },
  mobile: { stageId: 'keep', moduleLabel: 'Swipe Mode' },
  analytics: { stageId: 'keep', moduleLabel: 'Calibration Analytics' },
  certifications: { stageId: 'prove', moduleLabel: 'Certifications' },
  interviews: { stageId: 'prove', moduleLabel: 'Live Interview Rooms' },
  interview: { stageId: 'prove', moduleLabel: 'Live Interview Canvas' },
  jobs: { stageId: 'prove', moduleLabel: 'Jobs' },
  calendly: { stageId: 'prove', moduleLabel: 'Prep Coaching' },
};

export function missionStageForRoute(
  route: string | undefined,
  hubPage?: string | undefined,
): ActiveMissionStage | null {
  if (!route) return null;
  const entry = ROUTE_STAGE_MAP[route];
  if (!entry) return null;
  const moduleLabel =
    route === 'plans' && hubPage === 'browse' ? 'Problem Library' : entry.moduleLabel;
  return {
    stage: STAGE_BY_ID[entry.stageId],
    moduleLabel,
  };
}
