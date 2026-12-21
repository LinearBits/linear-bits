import { accountSync } from './features/accountSync';
import { aiApply } from './features/aiApply';
import { aiCoach } from './features/aiCoach';
import { certificates } from './features/certificates';
import { companyLoops } from './features/companyLoops';
import { debugTrace } from './features/debugTrace';
import { depthRooms } from './features/depthRooms';
import { gameDojos } from './features/gameDojos';
import { goFurther } from './features/goFurther';
import { hostedRuns } from './features/hostedRuns';
import { languageSolutions } from './features/languageSolutions';
import { learningInsights } from './features/learningInsights';
import { liveBoards } from './features/liveBoards';
import { practicePlans } from './features/practicePlans';
import { prioritySupport } from './features/prioritySupport';
import { streakFreezes } from './features/streakFreezes';
import { studyPacks } from './features/studyPacks';
import { timedAssessments } from './features/timedAssessments';
import { unlimitedJobs } from './features/unlimitedJobs';
import type { ProFeature, ProFeatureGroup, ProFeatureGroupId } from './types';

export const PRO_FEATURE_GROUPS: readonly ProFeatureGroup[] = [
  {
    id: 'progress',
    label: 'Keep your progress',
    summary: 'Save what you learn and see what to work on next.',
  },
  {
    id: 'code',
    label: 'Run and improve your code',
    summary: 'Check solutions on the judge, debug them and get feedback.',
  },
  {
    id: 'practice',
    label: 'Prepare for interviews',
    summary: 'Practice in the order, format and time limit you will face.',
  },
  {
    id: 'career',
    label: 'Work with others and get hired',
    summary: 'Boards, certificates, applications and help from the team.',
  },
];

/** Every Pro feature, in the order each group lists it. */
const REGISTRY = [
  accountSync,
  learningInsights,
  streakFreezes,
  hostedRuns,
  debugTrace,
  aiCoach,
  goFurther,
  languageSolutions,
  practicePlans,
  timedAssessments,
  companyLoops,
  depthRooms,
  gameDojos,
  studyPacks,
  liveBoards,
  certificates,
  unlimitedJobs,
  aiApply,
  prioritySupport,
] as const;

export type ProFeatureId = (typeof REGISTRY)[number]['id'];

export const PRO_FEATURES: readonly ProFeature<ProFeatureId>[] = REGISTRY;

const BY_ID = new Map<string, ProFeature<ProFeatureId>>(
  PRO_FEATURES.map((feature) => [feature.id, feature]),
);

export function proFeature(id: ProFeatureId): ProFeature<ProFeatureId> {
  return BY_ID.get(id)!;
}

export function findProFeature(id: string): ProFeature<ProFeatureId> | null {
  return BY_ID.get(id) ?? null;
}

export function proFeaturesIn(group: ProFeatureGroupId): readonly ProFeature<ProFeatureId>[] {
  return PRO_FEATURES.filter((feature) => feature.group === group);
}

/** Catalog rows without a flag of their own, and the feature that explains them. */
const DERIVED_KEYS: Readonly<Record<string, ProFeatureId>> = {
  ai_coach: 'ai-coach',
  post_solve_tools: 'go-further',
  canvas: 'live-boards',
};

/**
 * The feature an upgrade prompt was opened for, read from its `source` label:
 * `pro:<feature id>` from the Pro pages, `feature:<plan key>` from a gate,
 * `tease-<plan key>` from a locked screen.
 */
export function proFeatureForSource(source: string): ProFeature<ProFeatureId> | null {
  const [, kind, key] = /^(pro:|feature:|tease-)(.+)$/.exec(source) ?? [];
  if (!kind || !key) return null;
  return kind === 'pro:' ? findProFeature(key) : proFeatureForKey(key);
}

/** The feature that explains a plan key or usage limit, such as `debug_trace` or `debug_traces`. */
export function proFeatureForKey(key: string): ProFeature<ProFeatureId> | null {
  const derived = DERIVED_KEYS[key];
  if (derived) return proFeature(derived);
  return (
    PRO_FEATURES.find(
      ({ entitlement }) => entitlement.kind === 'flag' && entitlement.key === key,
    ) ??
    PRO_FEATURES.find(
      ({ entitlement }) => entitlement.kind === 'allowance' && entitlement.meter === key,
    ) ??
    PRO_FEATURES.find(({ meters }) => meters?.some((meter) => meter === key)) ??
    null
  );
}
