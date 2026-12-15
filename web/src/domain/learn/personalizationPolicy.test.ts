import { describe, expect, it } from 'vitest';
import { STATISTICAL_PERSONALIZATION_POLICY } from '@linearbits/shared';
import { assessStatisticalReadiness, type StatisticalEvidence } from './personalizationPolicy';

const thresholdEvidence: StatisticalEvidence = {
  scoredEventsPerSkill: 500,
  learnersPerSkill: 100,
  attemptsPerItem: 200,
  learnersPerItem: 50,
  recommendationImpressions: 10_000,
  recommendationExperimentHasAdequatePower: true,
  privacyClearedTeacherReviewedExamples: 5_000,
};

describe('statistical personalization policy', () => {
  it('keeps every statistical feature off below its evidence threshold', () => {
    expect(
      assessStatisticalReadiness({
        scoredEventsPerSkill: 499,
        learnersPerSkill: 99,
        attemptsPerItem: 199,
        learnersPerItem: 49,
        recommendationImpressions: 9_999,
        recommendationExperimentHasAdequatePower: false,
        privacyClearedTeacherReviewedExamples: 4_999,
      }),
    ).toEqual({
      skillMastery: false,
      itemCalibration: false,
      contextualRecommendations: false,
      fineTuning: false,
    });
  });

  it('activates each feature at the approved threshold', () => {
    expect(assessStatisticalReadiness(thresholdEvidence)).toEqual({
      skillMastery: true,
      itemCalibration: true,
      contextualRecommendations: true,
      fineTuning: true,
    });
  });

  it('requires powered experiments and evaluates learning quality, not session length', () => {
    expect(
      assessStatisticalReadiness({
        ...thresholdEvidence,
        recommendationExperimentHasAdequatePower: false,
      }).contextualRecommendations,
    ).toBe(false);
    expect(STATISTICAL_PERSONALIZATION_POLICY.evaluationMetrics).toEqual([
      'delayed_recall',
      'checkpoint_lift',
      'time_to_mastery',
      'review_completion',
      'calibration',
      'accessibility_group_parity',
      'latency',
      'cost',
      'grounding',
      'solution_leakage',
    ]);
    expect(STATISTICAL_PERSONALIZATION_POLICY.prohibitedOptimizationMetrics).toEqual([
      'session_length',
    ]);
  });
});
