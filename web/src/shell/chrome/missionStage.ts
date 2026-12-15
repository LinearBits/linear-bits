type MissionStageId = 'picture' | 'rebuild' | 'keep' | 'prove';

export interface MissionStageMeta {
  id: MissionStageId;
  numeral: '01' | '02' | '03' | '04';
  verb: 'Picture it' | 'Rebuild it' | 'Keep it' | 'Apply it';
  shortBadge: '01 Picture' | '02 Rebuild' | '03 Keep' | '04 Apply';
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
  title: 'Visual examples',
  summary: 'Explore algorithms through Memory Rooms, BigO City, and Mind Maps.',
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
  title: 'Coding practice',
  summary: 'Write a solution from memory, then trace the code to check your reasoning.',
  modules: ['Problem Library', 'Code Studio', 'Practice Plans', 'Game Dojos', 'My Scratch'],
};

const STAGE_KEEP: MissionStageMeta = {
  id: 'keep',
  numeral: '03',
  verb: 'Keep it',
  shortBadge: '03 Keep',
  title: 'Spaced review',
  summary: 'Review earlier problems and compare your confidence with your results.',
  modules: ['My Learning', 'Spaced Review Queue', 'Swipe Mode', 'Calibration Analytics'],
};

const STAGE_PROVE: MissionStageMeta = {
  id: 'prove',
  numeral: '04',
  verb: 'Apply it',
  shortBadge: '04 Apply',
  title: 'Interview practice and job search',
  summary: 'Earn certificates, practice in interview rooms, and tailor your résumé in Linear Jobs.',
  modules: ['Certifications', 'Live Interview Rooms', 'Résumés'],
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
    title: 'Our goal',
    body: 'Help engineers recognize a coding pattern, explain why it works, and use it in an interview.',
  },
  {
    numeral: '02',
    title: 'The challenge',
    body: 'It’s easy to follow a solution with the code in front of you. A blank editor asks you to decide where to start.',
  },
  {
    numeral: '03',
    title: 'Visual examples',
    body: 'Memory Rooms show algorithms in action. In Two Sum, a cabinet represents the hash map that stores numbers you’ve already seen.',
  },
  {
    numeral: '04',
    title: 'Coding practice',
    body: 'In Code Studio, start with a blank editor. Write a solution, trace its steps, and compare it with the reference code.',
  },
  {
    numeral: '05',
    title: 'Spaced review',
    body: 'Spaced review is free. Your review history stays in this browser. Pro syncs it across devices.',
  },
  {
    numeral: '06',
    title: 'Interview practice',
    body: 'Work through a problem with a partner and explain your decisions out loud. Use Linear Jobs to track interviews and follow-ups.',
  },
  {
    numeral: '07',
    title: 'Transferable skills',
    body: 'Try changing the input or a constraint. Decide which parts of the solution still work and which need to change.',
  },
  {
    numeral: '08',
    title: 'Free access',
    body: 'Start with Easy problems, lessons, reference solutions, and Memory Rooms. Your progress stays in this browser.',
  },
  {
    numeral: '09',
    title: 'Feedback',
    body: 'Compare your prediction with the result of a test. Trace the first step where the values differ.',
  },
  {
    numeral: '10',
    title: 'Interview readiness',
    body: 'Before the next interview, try solving a new problem without notes. Explain your reasoning and the time and space your solution uses.',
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
  tech: { stageId: 'picture', moduleLabel: 'Full-Stack Hub' },
  'animation-hub': { stageId: 'picture', moduleLabel: 'Animation Hub' },
  onboarding: { stageId: 'rebuild', moduleLabel: 'First-Run Code Studio' },
  workspace: { stageId: 'rebuild', moduleLabel: 'Code Studio' },
  plans: { stageId: 'rebuild', moduleLabel: 'Practice Plans' },
  dojo: { stageId: 'rebuild', moduleLabel: 'Game Dojos' },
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
