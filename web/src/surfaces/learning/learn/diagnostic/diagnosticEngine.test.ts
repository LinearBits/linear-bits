import { describe, expect, it } from 'vitest';
import {
  DIAGNOSTIC_QUESTIONS,
  DIAGNOSTIC_TRACK_ORDER,
  diagnosticRemediationForTrack,
} from '@/content/diagnosticBank';
import {
  advancedRoundUnlocked,
  EMPTY_PROGRESS,
  nextQuestion,
  plannedQuestionCount,
  recordAnswer,
  scoreDiagnostic,
  type DiagnosticProgress,
} from './diagnosticEngine';

const CORE = DIAGNOSTIC_QUESTIONS.filter((question) => question.tier === 'core');
const ADVANCED = DIAGNOSTIC_QUESTIONS.filter((question) => question.tier === 'advanced');

/** Answer every question of `tier`, getting the ones in `wrongTracks` wrong. */
function play(
  progress: DiagnosticProgress,
  questions: typeof DIAGNOSTIC_QUESTIONS,
  wrongTracks: readonly string[] = [],
): DiagnosticProgress {
  let next = progress;
  for (const question of questions) {
    const choice = wrongTracks.includes(question.track)
      ? (question.answer + 1) % question.choices.length
      : question.answer;
    next = recordAnswer(next, question.id, choice);
  }
  return next;
}

describe('diagnostic bank', () => {
  it('probes each track exactly once with a valid answer index', () => {
    const tracks = DIAGNOSTIC_QUESTIONS.map((question) => question.track);
    expect(new Set(tracks).size).toBe(tracks.length);
    for (const question of DIAGNOSTIC_QUESTIONS) {
      expect(DIAGNOSTIC_TRACK_ORDER).toContain(question.track);
      expect(question.choices.length).toBeGreaterThanOrEqual(3);
      expect(question.choices[question.answer]).toBeTruthy();
      expect(question.why.length).toBeGreaterThan(20);
      const tip = diagnosticRemediationForTrack(question.track);
      expect(tip?.focusRule.length, question.track).toBeGreaterThan(20);
      expect(tip?.commonTrap.length, question.track).toBeGreaterThan(20);
    }
  });
});

describe('diagnosticEngine', () => {
  it('asks the core round first and stops there when it goes badly', () => {
    expect(nextQuestion(EMPTY_PROGRESS)?.id).toBe(CORE[0]!.id);
    expect(plannedQuestionCount(EMPTY_PROGRESS)).toBe(CORE.length);

    const played = play(EMPTY_PROGRESS, CORE, ['arrays', 'trees']);
    expect(advancedRoundUnlocked(played)).toBe(false);
    expect(nextQuestion(played)).toBeNull();
  });

  it('unlocks the advanced round after a near-clean core round', () => {
    const played = play(EMPTY_PROGRESS, CORE, ['trees']);
    expect(advancedRoundUnlocked(played)).toBe(true);
    expect(plannedQuestionCount(played)).toBe(CORE.length + ADVANCED.length);
    expect(nextQuestion(played)?.id).toBe(ADVANCED[0]!.id);
  });

  it('resumes from the first unanswered question', () => {
    const partial = recordAnswer(EMPTY_PROGRESS, CORE[0]!.id, CORE[0]!.answer);
    expect(nextQuestion(partial)?.id).toBe(CORE[1]!.id);
    expect(partial.asked).toHaveLength(1);
  });

  it('ignores a second answer to the same question', () => {
    const once = recordAnswer(EMPTY_PROGRESS, CORE[0]!.id, CORE[0]!.answer);
    const twice = recordAnswer(once, CORE[0]!.id, 0);
    expect(twice).toBe(once);
  });

  it('recommends the earliest gap in curriculum order, not the last one', () => {
    const played = play(EMPTY_PROGRESS, CORE, ['hash-maps', 'trees']);
    const result = scoreDiagnostic(played);
    expect(result.recommendedTrack).toBe('hash-maps');
    expect(result.shakyTracks.map((track) => track.id)).toEqual(['hash-maps', 'trees']);
  });

  it('reads a weak core round as foundation level', () => {
    const played = play(EMPTY_PROGRESS, CORE, ['arrays', 'hash-maps', 'trees', 'binary-search']);
    expect(scoreDiagnostic(played).level).toBe('foundation');
  });

  it('reads a clean sweep as advanced and still names a place to start', () => {
    const played = play(play(EMPTY_PROGRESS, CORE), ADVANCED);
    const result = scoreDiagnostic(played);
    expect(result.level).toBe('advanced');
    expect(result.shakyTracks).toHaveLength(0);
    expect(result.recommendedTrack).toBe('dynamic-programming');
    expect(result.correct).toBe(DIAGNOSTIC_QUESTIONS.length);
  });

  it('scores a partial run without inventing answers for unasked questions', () => {
    const partial = recordAnswer(EMPTY_PROGRESS, CORE[0]!.id, CORE[0]!.answer);
    const result = scoreDiagnostic(partial);
    expect(result.answered).toBe(1);
    expect(result.solidTracks).toHaveLength(1);
    expect(result.shakyTracks).toHaveLength(0);
    expect(result.categoryBreakdowns).toHaveLength(DIAGNOSTIC_TRACK_ORDER.length);
    // Nothing ranks the learner against anyone else, so no percentile is stated.
    expect(result).not.toHaveProperty('percentileRank');
  });

  it('computes category breakdowns safely without division by zero', async () => {
    const { computeCategoryBreakdowns } = await import('./diagnosticEngine');
    const breakdowns = computeCategoryBreakdowns(EMPTY_PROGRESS);
    expect(breakdowns).toHaveLength(DIAGNOSTIC_TRACK_ORDER.length);
    for (const cat of breakdowns) {
      expect(cat.answered).toBe(0);
      expect(cat.accuracy).toBe(0);
    }
  });
});
