import { describe, expect, it } from 'vitest';
import {
  MOCK_DURATION_MINUTES,
  MOCK_PROBLEM_COUNT,
  buildMockReport,
  mockExpired,
  mockProblemVerdict,
  mockRemainingMs,
  moveToMockProblem,
  selectMockProblems,
  startMockAssessment,
  submitMockAssessment,
  type MockCandidate,
} from './mockAssessment';

const T0 = 1_700_000_000_000;
const MINUTE = 60_000;

function candidate(id: string, extra: Partial<MockCandidate> = {}): MockCandidate {
  return { itemId: id, title: id.toUpperCase(), runnerCaseCount: 3, ...extra };
}

function session(problems = [candidate('a'), candidate('b')]) {
  return startMockAssessment({ id: 'plan-1:w1', title: 'Week 1 mock', problems, now: T0 })!;
}

describe('selectMockProblems', () => {
  it('drops problems with no canonical suite — nothing could grade them', () => {
    const picked = selectMockProblems([
      candidate('a'),
      candidate('ungradable', { runnerCaseCount: 0 }),
      candidate('b'),
    ]);

    expect(picked.map((p) => p.itemId)).toEqual(['a', 'b']);
  });

  it('stops at the requested count and never repeats a problem', () => {
    const picked = selectMockProblems(
      [
        candidate('a'),
        candidate('a'),
        candidate('b'),
        candidate('c'),
        candidate('d'),
        candidate('e'),
      ],
      MOCK_PROBLEM_COUNT,
    );

    expect(picked.map((p) => p.itemId)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('returns fewer than asked rather than padding with ungradable problems', () => {
    expect(selectMockProblems([candidate('a')], 4)).toHaveLength(1);
  });
});

describe('startMockAssessment', () => {
  it('opens on the first problem with the full budget on the clock', () => {
    const s = session();

    expect(s.index).toBe(0);
    expect(s.itemIds).toEqual(['a', 'b']);
    expect(s.durationMs).toBe(MOCK_DURATION_MINUTES * MINUTE);
    expect(mockRemainingMs(s, T0)).toBe(MOCK_DURATION_MINUTES * MINUTE);
  });

  it('refuses to start with nothing gradable to solve', () => {
    expect(startMockAssessment({ id: 'x', title: 'x', problems: [] })).toBeNull();
  });

  it('falls back to the advertised duration on a nonsense budget', () => {
    const s = startMockAssessment({
      id: 'x',
      title: 'x',
      problems: [candidate('a')],
      durationMinutes: 0,
      now: T0,
    })!;

    expect(s.durationMs).toBe(MOCK_DURATION_MINUTES * MINUTE);
  });
});

describe('the one global clock', () => {
  it('keeps counting down across problem switches', () => {
    const s = moveToMockProblem(session(), 1, T0 + 10 * MINUTE);

    expect(mockRemainingMs(s, T0 + 10 * MINUTE)).toBe((MOCK_DURATION_MINUTES - 10) * MINUTE);
    expect(s.startedAt).toBe(T0);
  });

  it('never goes negative and reports expiry once the budget is gone', () => {
    const s = session();
    const after = T0 + (MOCK_DURATION_MINUTES + 5) * MINUTE;

    expect(mockRemainingMs(s, after)).toBe(0);
    expect(mockExpired(s, after)).toBe(true);
    expect(mockExpired(s, T0 + MINUTE)).toBe(false);
  });

  it('freezes once submitted', () => {
    const s = submitMockAssessment(session(), { now: T0 + 20 * MINUTE });

    expect(mockRemainingMs(s, T0 + 60 * MINUTE)).toBe((MOCK_DURATION_MINUTES - 20) * MINUTE);
    expect(mockExpired(s, T0 + 60 * MINUTE)).toBe(false);
  });
});

describe('moveToMockProblem', () => {
  it('bills the time to the problem being left, not the one arrived at', () => {
    const s = moveToMockProblem(session(), 1, T0 + 12 * MINUTE);

    expect(s.timeByItem).toEqual({ a: 12 * MINUTE });
    expect(s.index).toBe(1);
  });

  it('accumulates across a there-and-back', () => {
    let s = moveToMockProblem(session(), 1, T0 + 10 * MINUTE);
    s = moveToMockProblem(s, 0, T0 + 15 * MINUTE);
    s = moveToMockProblem(s, 1, T0 + 18 * MINUTE);

    expect(s.timeByItem).toEqual({ a: 13 * MINUTE, b: 5 * MINUTE });
  });

  it('clamps out-of-range moves instead of stranding the runner', () => {
    expect(moveToMockProblem(session(), 9, T0 + MINUTE).index).toBe(1);
    expect(moveToMockProblem(session(), -3, T0 + MINUTE).index).toBe(0);
  });

  it('is inert after submit', () => {
    const submitted = submitMockAssessment(session(), { now: T0 + MINUTE });

    expect(moveToMockProblem(submitted, 1, T0 + 2 * MINUTE)).toBe(submitted);
  });

  it('blocks navigation once the deadline is reached', () => {
    const live = session();
    const afterDeadline = T0 + MOCK_DURATION_MINUTES * MINUTE + 250;

    expect(moveToMockProblem(live, 1, afterDeadline)).toBe(live);

    const submitted = submitMockAssessment(live, { now: afterDeadline, auto: true });
    expect(submitted.index).toBe(0);
    expect(submitted.timeByItem).toEqual({ a: MOCK_DURATION_MINUTES * MINUTE });
  });
});

describe('submitMockAssessment', () => {
  it('bills the final problem on the way out', () => {
    const s = submitMockAssessment(session(), { now: T0 + 30 * MINUTE });

    expect(s.timeByItem).toEqual({ a: 30 * MINUTE });
    expect(s.submittedAt).toBe(T0 + 30 * MINUTE);
    expect(s.autoSubmitted).toBe(false);
  });

  it('auto-submits at the deadline, not whenever the tab woke up', () => {
    // A laptop closed at minute 40 and reopened next morning must not bill the
    // learner 14 hours, nor let them keep working past the buzzer.
    const s = submitMockAssessment(session(), {
      now: T0 + 20 * 60 * MINUTE,
      auto: true,
    });

    expect(s.submittedAt).toBe(T0 + MOCK_DURATION_MINUTES * MINUTE);
    expect(s.autoSubmitted).toBe(true);
    expect(s.timeByItem.a).toBe(MOCK_DURATION_MINUTES * MINUTE);
  });

  it('caps a manual submit that lands between the deadline and the expiry tick', () => {
    const s = submitMockAssessment(session(), {
      now: T0 + MOCK_DURATION_MINUTES * MINUTE + 250,
    });

    expect(s.submittedAt).toBe(T0 + MOCK_DURATION_MINUTES * MINUTE);
    expect(s.timeByItem.a).toBe(MOCK_DURATION_MINUTES * MINUTE);
    expect(s.autoSubmitted).toBe(true);
  });

  it('never re-submits', () => {
    const first = submitMockAssessment(session(), { now: T0 + MINUTE });

    expect(submitMockAssessment(first, { now: T0 + 2 * MINUTE })).toBe(first);
  });
});

describe('mockProblemVerdict', () => {
  const s = submitMockAssessment(session(), { now: T0 + 30 * MINUTE });

  it('passes on a canonical run latched inside the window', () => {
    expect(mockProblemVerdict({ runPassedAt: T0 + 5 * MINUTE }, s)).toBe('passed');
  });

  it('ignores a pass from a previous sitting', () => {
    // The single biggest way a mock lies: the learner solved it last week.
    expect(mockProblemVerdict({ runPassedAt: T0 - MINUTE }, s)).toBe('untouched');
  });

  it('ignores work done after the buzzer', () => {
    expect(mockProblemVerdict({ runPassedAt: T0 + 45 * MINUTE }, s)).toBe('untouched');
  });

  it('reports an in-window attempt that never cleared the suite', () => {
    expect(mockProblemVerdict({ lastAttemptAt: T0 + 8 * MINUTE }, s)).toBe('attempted');
  });

  it('reports a problem that was never opened', () => {
    expect(mockProblemVerdict(undefined, s)).toBe('untouched');
  });
});

describe('buildMockReport', () => {
  const problems = [
    candidate('a', { topic: 'Two pointers' }),
    candidate('b', { topic: 'Hash maps' }),
    candidate('c', { topic: 'Hash maps' }),
    candidate('d', { topic: 'Sliding window' }),
  ];

  function fourProblemRun() {
    let s = startMockAssessment({ id: 'plan-1:w1', title: 'Week 1 mock', problems, now: T0 })!;
    s = moveToMockProblem(s, 1, T0 + 15 * MINUTE);
    s = moveToMockProblem(s, 2, T0 + 30 * MINUTE);
    s = moveToMockProblem(s, 3, T0 + 45 * MINUTE);
    return submitMockAssessment(s, { now: T0 + 60 * MINUTE });
  }

  it('scores solved problems and lists what to review', () => {
    const report = buildMockReport(fourProblemRun(), problems, {
      a: { runPassedAt: T0 + 10 * MINUTE },
      b: { lastAttemptAt: T0 + 20 * MINUTE },
      c: { runPassedAt: T0 + 40 * MINUTE },
    });

    expect(report.solved).toBe(2);
    expect(report.total).toBe(4);
    expect(report.scorePct).toBe(50);
    expect(report.passed).toBe(false);
    expect(report.results.map((r) => r.verdict)).toEqual([
      'passed',
      'attempted',
      'passed',
      'untouched',
    ]);
    // 'Hash maps' covers both b and c, but only b is unsolved.
    expect(report.review).toEqual(['Hash maps', 'Sliding window']);
  });

  it('reports the per-problem time split and the wall time used', () => {
    const report = buildMockReport(fourProblemRun(), problems, {});

    expect(report.results.map((r) => r.timeSpentMs)).toEqual([
      15 * MINUTE,
      15 * MINUTE,
      15 * MINUTE,
      15 * MINUTE,
    ]);
    expect(report.elapsedMs).toBe(60 * MINUTE);
  });

  it('passes at three of four', () => {
    const report = buildMockReport(fourProblemRun(), problems, {
      a: { runPassedAt: T0 + MINUTE },
      b: { runPassedAt: T0 + 20 * MINUTE },
      c: { runPassedAt: T0 + 35 * MINUTE },
    });

    expect(report.scorePct).toBe(75);
    expect(report.passed).toBe(true);
  });

  it('falls back to the problem title when a topic is missing', () => {
    const report = buildMockReport(session([candidate('a')]), [candidate('a')], {});

    expect(report.review).toEqual(['A']);
  });
});
