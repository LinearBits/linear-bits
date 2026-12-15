import { STATISTICAL_PERSONALIZATION_POLICY } from '@linearbits/shared/api/learningContracts';

export interface StatisticalEvidence {
  scoredEventsPerSkill: number;
  learnersPerSkill: number;
  attemptsPerItem: number;
  learnersPerItem: number;
  recommendationImpressions: number;
  recommendationExperimentHasAdequatePower: boolean;
  privacyClearedTeacherReviewedExamples: number;
}

export interface StatisticalReadiness {
  skillMastery: boolean;
  itemCalibration: boolean;
  contextualRecommendations: boolean;
  fineTuning: boolean;
}

export function assessStatisticalReadiness(evidence: StatisticalEvidence): StatisticalReadiness {
  const policy = STATISTICAL_PERSONALIZATION_POLICY;
  return {
    skillMastery:
      evidence.scoredEventsPerSkill >= policy.skillMastery.minScoredEventsPerSkill &&
      evidence.learnersPerSkill >= policy.skillMastery.minLearnersPerSkill,
    itemCalibration:
      evidence.attemptsPerItem >= policy.itemCalibration.minAttemptsPerItem &&
      evidence.learnersPerItem >= policy.itemCalibration.minLearnersPerItem,
    contextualRecommendations:
      evidence.recommendationImpressions >= policy.contextualRecommendations.minImpressions &&
      (!policy.contextualRecommendations.requireAdequatePower ||
        evidence.recommendationExperimentHasAdequatePower),
    fineTuning:
      evidence.privacyClearedTeacherReviewedExamples >=
      policy.fineTuning.minPrivacyClearedTeacherReviewedExamples,
  };
}
