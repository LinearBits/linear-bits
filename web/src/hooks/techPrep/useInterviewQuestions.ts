import { useMemo } from 'react';
import { flattenInterviewQuestions } from '@/content/techInterviewQuestions';
import { useLiveTechSkills } from '@/content/techSkillsLive';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { useFeatureGate } from '@/platform/config/useSiteConfigFeatures';

const relatedQuestions = new Map([
  ['arrays-dynamic-arrays-amortized', 'big-o-amortized-analysis-core'],
  ['prep-arrays-two-sum', 'big-o-hidden-quadratic-pitfall'],
]);

const bundledSkills = accountQuery(
  ['encyclopedia', 'interview-question-catalog'],
  () => import('@/content/techSkills.data').then(({ TECH_SKILLS }) => TECH_SKILLS),
  { staleTime: Infinity },
);

export function useInterviewQuestions(enabled: boolean) {
  const { skills } = useLiveTechSkills();
  const fallback = useAccountQuery(enabled && !skills.length ? bundledSkills : null);
  const catalog = skills.length ? skills : fallback.data;
  const questions = useMemo(() => {
    if (!enabled || !catalog) return [];
    return flattenInterviewQuestions(catalog);
  }, [catalog, enabled]);
  return {
    questions,
    skills: catalog,
    loading: enabled && !catalog && !fallback.isError,
    failed: enabled && !catalog && fallback.isError,
  };
}

export function useRelatedQuestion(itemId: string) {
  const gate = useFeatureGate();
  const questionId = relatedQuestions.get(itemId);
  const { questions } = useInterviewQuestions(Boolean(questionId) && gate(['tech']));
  return questions.find((question) => question.id === questionId);
}
