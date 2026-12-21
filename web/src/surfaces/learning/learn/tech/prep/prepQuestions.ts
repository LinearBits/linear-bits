import type { TechGuide } from '@linearbits/encyclopedia/guides';
import { guideQuestionId } from '@linearbits/encyclopedia/guides';
import type { TechSkillDef } from '@/content/techSkills.data';
import {
  accountQuery,
  fetchAccountQuery,
  type AccountQuery,
} from '@/platform/api/query/accountQuery';
import { flattenInterviewQuestions } from '../techInterviewQuestions';
import { guideQuestionIds, topicGuideQuery, topicGuideSummary } from './topicGuides';
import { isTopicCardDue, type TopicReviewCard, type TopicReviewCards } from './topicReviewCards';

export type PrepLevel = 'core' | 'production' | 'staff';
export type PrepLevelFilter = 'all' | PrepLevel;

export const PREP_LEVELS: readonly PrepLevel[] = ['core', 'production', 'staff'];

export const PREP_LEVEL_LABELS: Readonly<Record<PrepLevel, string>> = {
  core: 'Core',
  production: 'Production',
  staff: 'Staff',
};

/** One question a learner can practice, whichever part of the topic it comes from. */
export interface PrepQuestion {
  readonly id: string;
  readonly skillId: string;
  readonly skillName: string;
  readonly level: PrepLevel;
  readonly question: string;
  /** What to say out loud. */
  readonly answer: string;
  /** A fuller answer, when it adds to the short one. */
  readonly detail?: string;
  /** The separate things a good answer mentions. */
  readonly points: readonly string[];
  readonly redFlags: readonly string[];
  readonly followUps: readonly string[];
  /** The guide section that teaches it. */
  readonly concept?: { readonly id: string; readonly title: string };
  readonly source: 'guide' | 'curated' | 'derived';
}

function questionsFromGuide(skill: TechSkillDef, guide: TechGuide): PrepQuestion[] {
  return guide.concepts.flatMap((concept) =>
    concept.checks.map((check) => ({
      id: guideQuestionId(skill.id, check.id),
      skillId: skill.id,
      skillName: skill.name,
      level: concept.level,
      question: check.question,
      answer: check.answer,
      points: check.points,
      redFlags: [],
      followUps: [],
      concept: { id: concept.id, title: concept.title },
      source: 'guide' as const,
    })),
  );
}

/** The topic's written interview questions. "Tell me about your project" ones have no answer to recall. */
export function interviewPrepQuestions(skill: TechSkillDef): PrepQuestion[] {
  return flattenInterviewQuestions([skill])
    .filter((question) => question.kind !== 'resume_verify')
    .map((question) => ({
      id: question.id,
      skillId: skill.id,
      skillName: skill.name,
      level: question.difficulty,
      question: question.question,
      answer: question.conciseAnswer,
      ...(question.deepAnswer !== question.conciseAnswer ? { detail: question.deepAnswer } : {}),
      points: question.keyPoints,
      redFlags: question.redFlags,
      followUps: question.followUps,
      source: question.source,
    }));
}

/** Questions assembled from a topic's reference data stand in only until someone writes real ones. */
function withoutPlaceholders(questions: readonly PrepQuestion[]): PrepQuestion[] {
  const written = questions.filter((question) => question.source !== 'derived');
  return written.length > 0 ? written : [...questions];
}

export function topicPrepQuestions(skill: TechSkillDef, guide: TechGuide | null): PrepQuestion[] {
  return withoutPlaceholders([
    ...(guide ? questionsFromGuide(skill, guide) : []),
    ...interviewPrepQuestions(skill),
  ]);
}

/** The IDs `topicPrepQuestions` would return, without downloading the guide. */
export function topicQuestionIds(skill: TechSkillDef): string[] {
  const fromGuide = guideQuestionIds(skill.id);
  const interview = interviewPrepQuestions(skill);
  const kept = fromGuide.length
    ? interview.filter((question) => question.source !== 'derived')
    : withoutPlaceholders(interview);
  return [...fromGuide, ...kept.map((question) => question.id)];
}

/** Every question the topics can still ask, including ones only a review would bring back. */
export interface PrepQuestionPool {
  readonly practice: readonly PrepQuestion[];
  readonly all: readonly PrepQuestion[];
}

export async function loadPrepQuestions(
  skills: readonly TechSkillDef[],
): Promise<PrepQuestionPool> {
  const topics = await Promise.all(
    skills.map(async (skill) => {
      const guide = topicGuideSummary(skill.id)
        ? await fetchAccountQuery(topicGuideQuery(skill.id))
        : null;
      const all = [
        ...(guide ? questionsFromGuide(skill, guide) : []),
        ...interviewPrepQuestions(skill),
      ];
      return { all, practice: withoutPlaceholders(all) };
    }),
  );
  return {
    practice: topics.flatMap((topic) => topic.practice),
    all: topics.flatMap((topic) => topic.all),
  };
}

export function prepQuestionsQuery(
  skills: readonly TechSkillDef[],
): AccountQuery<PrepQuestionPool> {
  return accountQuery(
    ['encyclopedia', 'prep-questions', skills.map((skill) => skill.id)],
    () => loadPrepQuestions(skills),
    { staleTime: Infinity },
  );
}

function byDue(cards: TopicReviewCards) {
  return (left: PrepQuestion, right: PrepQuestion) =>
    (cards[left.id]?.due ?? 0) - (cards[right.id]?.due ?? 0);
}

/** Alternates topics so a set mixes them, easiest questions first within each. */
function interleaveByTopic(questions: readonly PrepQuestion[]): PrepQuestion[] {
  const byTopic = new Map<string, PrepQuestion[]>();
  for (const question of questions) {
    const topic = byTopic.get(question.skillId);
    if (topic) topic.push(question);
    else byTopic.set(question.skillId, [question]);
  }
  const lanes = [...byTopic.values()].map((lane) =>
    [...lane].sort((a, b) => PREP_LEVELS.indexOf(a.level) - PREP_LEVELS.indexOf(b.level)),
  );
  const mixed: PrepQuestion[] = [];
  for (let row = 0; lanes.some((lane) => row < lane.length); row += 1) {
    for (const lane of lanes) {
      const question = lane[row];
      if (question) mixed.push(question);
    }
  }
  return mixed;
}

/** Due questions, longest overdue first. */
export function buildDueQueue(
  questions: readonly PrepQuestion[],
  cards: TopicReviewCards,
  limit: number,
  now: number = Date.now(),
): PrepQuestion[] {
  return questions
    .filter((question) => isTopicCardDue(cards[question.id], now))
    .sort(byDue(cards))
    .slice(0, limit);
}

/**
 * A practice set: what is due, then questions never tried, then the ones whose
 * review comes soonest, so someone who has seen everything can still rehearse.
 */
export function buildPracticeQueue(
  questions: readonly PrepQuestion[],
  cards: TopicReviewCards,
  limit: number,
  level: PrepLevelFilter = 'all',
  now: number = Date.now(),
): PrepQuestion[] {
  const pool = level === 'all' ? questions : questions.filter((item) => item.level === level);
  const due = buildDueQueue(pool, cards, limit, now);
  const fresh = interleaveByTopic(pool.filter((question) => !cards[question.id]));
  const later = pool
    .filter((question) => cards[question.id] && !isTopicCardDue(cards[question.id], now))
    .sort(byDue(cards));
  return [...due, ...fresh, ...later].slice(0, limit);
}

/** Due questions per topic, most first. Topics the catalog no longer has are left out. */
export function dueByTopic(
  cards: TopicReviewCards,
  skillById: ReadonlyMap<string, TechSkillDef>,
  now: number = Date.now(),
): { skill: TechSkillDef; due: number }[] {
  const counts = new Map<string, number>();
  for (const card of Object.values(cards) as TopicReviewCard[]) {
    if (isTopicCardDue(card, now)) counts.set(card.skillId, (counts.get(card.skillId) ?? 0) + 1);
  }
  return [...counts]
    .flatMap(([skillId, due]) => {
      const skill = skillById.get(skillId);
      return skill ? [{ skill, due }] : [];
    })
    .sort((a, b) => b.due - a.due || a.skill.name.localeCompare(b.skill.name));
}

export interface PrepTrack {
  readonly id: string;
  readonly label: string;
  readonly topicIds: readonly string[];
}

/** What interviews for each role ask about, most common first. */
export const PREP_TRACKS: readonly PrepTrack[] = [
  {
    id: 'frontend',
    label: 'Frontend',
    topicIds: [
      'javascript',
      'react',
      'typescript',
      'css',
      'http-networking',
      'web-performance',
      'web-security',
      'nextjs',
    ],
  },
  {
    id: 'backend',
    label: 'Backend',
    topicIds: [
      'sql',
      'rest',
      'http-networking',
      'concurrency',
      'caching',
      'postgresql',
      'auth-oauth',
      'redis',
      'kafka',
    ],
  },
  {
    id: 'full-stack',
    label: 'Full stack',
    topicIds: ['javascript', 'react', 'nodejs', 'rest', 'sql', 'http-networking', 'auth-oauth'],
  },
  {
    id: 'system-design',
    label: 'System design',
    topicIds: ['system-design', 'distributed-systems', 'caching', 'postgresql', 'kafka', 'redis'],
  },
  {
    id: 'platform',
    label: 'Platform',
    topicIds: ['docker', 'kubernetes', 'http-networking', 'distributed-systems', 'concurrency'],
  },
  {
    id: 'ai',
    label: 'AI engineer',
    topicIds: ['llms', 'python', 'sql', 'system-design', 'caching'],
  },
];
