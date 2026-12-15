import { describe, expect, it } from 'vitest';
import type { RunResult } from '@/lib/run';
import { RUN_PLAN_PENDING, RUN_PLAN_UNCONFIRMED } from './runMeter';
import type { RunHistoryEntry } from './lessonRunnerModel';
import {
  activeRunView,
  expectedOutputMatch,
  pickDefaultTraceable,
  runDisabledReason,
  runHistoryEntryOf,
  runnerStatus,
  type RunAvailabilityInput,
} from './lessonRunnerDialogModel';

const ready: RunAvailabilityInput = {
  runnerAvailable: true,
  languageDisabledReason: 'Language not supported',
  chargesSandbox: true,
  planUnconfirmed: false,
  planPending: false,
  walletPending: false,
  emptyDraft: false,
};

function result(overrides: Partial<RunResult> = {}): RunResult {
  return {
    ok: true,
    stdout: '3\n',
    stderr: '',
    exitCode: 0,
    timeMs: 42,
    engine: 'piston',
    ...overrides,
  };
}

const replayEntry: RunHistoryEntry = {
  id: 'run-1',
  outcome: 'fail',
  timeMs: 7,
  engine: 'browser',
  exitCode: 0,
  at: 1_700_000_000_000,
  code: 'print(2)',
  stdin: '',
  stdout: '2\n',
  stderr: '',
};

describe('runDisabledReason', () => {
  it('allows a ready run', () => {
    expect(runDisabledReason(ready)).toBeNull();
  });

  it('puts an unavailable language above everything else', () => {
    expect(
      runDisabledReason({
        ...ready,
        runnerAvailable: false,
        planUnconfirmed: true,
        emptyDraft: true,
      }),
    ).toBe('Language not supported');
  });

  it('holds sandbox runs on the plan and wallet, in that order', () => {
    expect(runDisabledReason({ ...ready, planUnconfirmed: true, planPending: true })).toBe(
      RUN_PLAN_UNCONFIRMED,
    );
    expect(runDisabledReason({ ...ready, planPending: true, walletPending: true })).toBe(
      RUN_PLAN_PENDING,
    );
    expect(runDisabledReason({ ...ready, walletPending: true })).toBe('Checking your tokens…');
  });

  it('never holds a browser run on the wallet', () => {
    expect(
      runDisabledReason({
        ...ready,
        chargesSandbox: false,
        planUnconfirmed: true,
        planPending: true,
        walletPending: true,
      }),
    ).toBeNull();
  });

  it('asks for code when the draft is empty', () => {
    expect(runDisabledReason({ ...ready, emptyDraft: true })).toBe(
      'Add code before running this snippet.',
    );
  });
});

describe('pickDefaultTraceable', () => {
  it('repeats the last traced function while it still exists', () => {
    expect(pickDefaultTraceable(['a', 'b'], 'b')).toBe('b');
    expect(pickDefaultTraceable(['a', 'b'], 'gone')).toBe('a');
    expect(pickDefaultTraceable([], null)).toBeNull();
  });
});

describe('activeRunView', () => {
  it('shows a replayed entry over the live result', () => {
    const view = activeRunView(replayEntry, result());
    expect(view).toMatchObject({ stdout: '2\n', ok: true, timeMs: 7, engine: 'browser' });
  });

  it('treats a crashed replay as not ok', () => {
    expect(activeRunView({ ...replayEntry, outcome: 'crash' }, null).ok).toBe(false);
  });

  it('is empty before any run', () => {
    expect(activeRunView(null, null)).toEqual({
      stdout: '',
      stderr: '',
      error: undefined,
      ok: false,
      timeMs: 0,
      engine: undefined,
      exitCode: null,
    });
  });
});

describe('expectedOutputMatch', () => {
  it('compares only settled, successful runs with an expectation', () => {
    expect(expectedOutputMatch('3', true, undefined, '3\n')).toBe(true);
    expect(expectedOutputMatch('4', true, undefined, '3\n')).toBe(false);
    expect(expectedOutputMatch(undefined, true, undefined, '3\n')).toBeNull();
    expect(expectedOutputMatch('3', false, undefined, '3\n')).toBeNull();
    expect(expectedOutputMatch('3', true, 'Runner down', '3\n')).toBeNull();
  });
});

describe('runnerStatus', () => {
  it('lets running and tracing outrank the verdict', () => {
    const base = { outcome: 'fail' as const, hasExpectation: true };
    expect(runnerStatus({ ...base, running: true, debugging: true }).label).toBe('Running');
    expect(runnerStatus({ ...base, running: false, debugging: true })).toEqual({
      label: 'Step trace',
      tone: 'neutral',
    });
    expect(runnerStatus({ ...base, running: false, debugging: false }).tone).toBe('bad');
    expect(
      runnerStatus({ running: false, debugging: false, outcome: null, hasExpectation: false }),
    ).toEqual({ label: 'Ready', tone: 'neutral' });
  });
});

describe('runHistoryEntryOf', () => {
  const context = { id: 'run-9', at: 5, code: 'print(3)', stdin: '1' };

  it('records a passing run against the expectation', () => {
    expect(runHistoryEntryOf(result(), { ...context, expectedStdout: '3' })).toEqual({
      ...context,
      outcome: 'pass',
      timeMs: 42,
      engine: 'piston',
      exitCode: 0,
      stdout: '3\n',
      stderr: '',
      // Kept on the entry so a replay judges the run against the same output.
      expectedStdout: '3',
      checked: true,
    });
  });

  it('records a mismatch as a fail and keeps a runner error', () => {
    expect(runHistoryEntryOf(result(), { ...context, expectedStdout: '4' }).outcome).toBe('fail');
    const errored = runHistoryEntryOf(result({ ok: false, error: 'Runner down' }), context);
    expect(errored.error).toBe('Runner down');
    // A run with nothing to check against says so, so its label never borrows
    // the expectation of whichever case is selected later.
    expect(errored.checked).toBe(false);
    expect(errored.outcome).toBe('error');
  });
});
