import { describe, expect, it } from 'vitest';
import type { RunResult } from '@/lib/run';
import { isLearnerCausedRunError, verdictForRun } from '@/lib/run/runVerdict';

function result(overrides: Partial<RunResult>): RunResult {
  return {
    ok: false,
    stdout: '',
    stderr: '',
    exitCode: null,
    timeMs: 0,
    engine: 'piston',
    ...overrides,
  };
}

/**
 * `RunResult.error` is the infrastructure channel, and the suite path abandons
 * the whole run when it is set — telling the learner the runner is down and
 * holding Run back for a cooldown. Two conditions arrive on that channel and are
 * squarely the learner's own program, so they must not read as an outage.
 */
describe('isLearnerCausedRunError', () => {
  it('claims the JS worker deadline — the worker enforces the algorithm run limit itself', () => {
    expect(
      isLearnerCausedRunError(result({ engine: 'worker', error: 'Timed out after 5000ms' })),
    ).toBe(true);
  });

  it('claims the output cap, including the 502 the proxy re-raises it as', () => {
    expect(
      isLearnerCausedRunError(
        result({ error: 'Run service response exceeded the output limit', engine: 'piston' }),
      ),
    ).toBe(true);
    expect(
      isLearnerCausedRunError(
        result({
          error: 'Run service error (HTTP 502): Code runner response exceeded the output limit.',
        }),
      ),
    ).toBe(true);
  });

  it('leaves genuine transport failures to the outage path', () => {
    expect(isLearnerCausedRunError(result({ error: 'Failed to fetch' }))).toBe(false);
    expect(isLearnerCausedRunError(result({ error: 'Run service error (HTTP 429)' }))).toBe(false);
    // The Piston client's own 16s fetch deadline is infrastructure, unlike the
    // worker's 5s program deadline above.
    expect(isLearnerCausedRunError(result({ error: 'Timed out after 16000ms' }))).toBe(false);
  });
});

describe('verdictForRun', () => {
  it('gives a runaway JavaScript loop a time limit, not an internal error', () => {
    expect(verdictForRun(result({ engine: 'worker', error: 'Timed out after 5000ms' }), null)).toBe(
      'time-limit-exceeded',
    );
  });

  it('uses Piston termination signals even when diagnostics are present', () => {
    expect(
      verdictForRun(
        result({ terminationSignal: 'SIGXCPU', stderr: 'process killed by sandbox' }),
        null,
      ),
    ).toBe('time-limit-exceeded');
  });

  it('treats blowing the output cap as the program misbehaving', () => {
    expect(
      verdictForRun(result({ error: 'Run service response exceeded the output limit' }), null),
    ).toBe('runtime-error');
  });

  it('still reports a real transport failure as an internal error', () => {
    expect(verdictForRun(result({ error: 'Failed to fetch' }), null)).toBe('internal-error');
  });
});
