/**
 * @vitest-environment happy-dom
 *
 * Reads the results pane end to end in each state a run can leave it in. Three
 * waves of work each added a section here without anyone reading the whole pane,
 * so these tests are about what the pane *says*, not about whether it renders.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { RunResult } from '@/lib/run';
import type { Item } from '@/content';
import type { RunnerJsonValue } from '@/core/types';

const mocks = vi.hoisted(() => ({
  codeDraftsSnapshot: vi.fn(),
  useProgress: vi.fn(),
}));

vi.mock('@/surfaces/learning/learn/ai/AiCoachPanel', () => ({
  AiCoachPanel: () => null,
}));

vi.mock('@/store/persistence/codeDrafts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/persistence/codeDrafts')>()),
  codeDraftsSnapshot: mocks.codeDraftsSnapshot,
}));

vi.mock('@/store/persistence/progress', async () => {
  const actual = await vi.importActual<typeof import('@/store/persistence/progress')>(
    '@/store/persistence/progress',
  );
  return { ...actual, useProgress: mocks.useProgress };
});

// A hand-rolled stub rather than vi.fn, for the reason useRuntimePercentile.test
// documents: a vi.fn resolving to a rejected promise is reported as unhandled.
let respond: () => Promise<null> = async () => null;
vi.mock('@/platform/api/runtimePercentile', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createRuntimePercentileApi: () => ({ read: () => respond() }),
}));

// The accepted-run model line is covered by RunSolutionInsight.test; here only
// where it mounts and what it is handed.
vi.mock('./RunSolutionInsight', () => ({
  RunSolutionInsight: (props: { code?: string | null; lang: string; referenceTime?: string }) => (
    <div
      data-testid="solution-insight"
      data-code={props.code ?? ''}
      data-lang={props.lang}
      data-reference-time={props.referenceTime ?? ''}
    />
  ),
}));

import { RunResultsPane } from './RunResultsPane';
import type { RunTestCase, SuiteCaseResult, SuiteReport } from './runStudioShared';

const ITEM = { id: 'two-sum', title: 'Two Sum' } as Item;

const LEARNER_CODE = `func twoSum(nums []int, target int) []int {
	for i := 0; i < len(nums); i++ {
		for j := i + 1; j < len(nums); j++ {
			if nums[i]+nums[j] == target {
				return []int{i, j}
			}
		}
	}
	return nil
}`;

const REFERENCE = `func twoSum(nums []int, target int) []int {
	seen := make(map[int]int)
	for i, v := range nums {
		if j, ok := seen[target-v]; ok {
			return []int{j, i}
		}
		seen[v] = i
	}
	return nil
}`;

function runResult(overrides: Partial<RunResult> = {}): RunResult {
  return {
    ok: true,
    stdout: '',
    stderr: '',
    exitCode: 0,
    timeMs: 5,
    engine: 'piston',
    ...overrides,
  } as RunResult;
}

function gradedCase(id: string, expected: RunnerJsonValue): RunTestCase {
  return {
    id,
    label: `Example ${id}`,
    detail: 'n = 2',
    input: { nums: [2, 7], target: 9 },
    expected,
    runnerCase: { id, inputId: id, comparator: { kind: 'exact', expected } },
  };
}

function shapeOnlyCase(id: string): RunTestCase {
  return {
    id,
    label: `Example ${id}`,
    detail: 'many valid answers',
    input: { nums: [2, 7] },
    runnerCase: { id, inputId: id, comparator: { kind: 'predicate', predicate: 'non-empty' } },
  };
}

function suiteCase(testCase: RunTestCase, passed: boolean): SuiteCaseResult {
  return {
    testCase,
    result: runResult({ stdout: passed ? '[0,1]\n' : '[1,0]\n' }),
    passed,
    verdict: passed ? 'accepted' : 'wrong-answer',
  };
}

function report(cases: SuiteCaseResult[], total = cases.length): SuiteReport {
  return { cases, total, durationMs: 120, measurement: 'suite-total' };
}

function renderPane(overrides: Partial<Parameters<typeof RunResultsPane>[0]> = {}) {
  return render(
    <RunResultsPane
      warning={null}
      parseError={null}
      suiteRunning={false}
      suiteReport={null}
      canonicalCaseCount={2}
      running={false}
      runUnavailableReason={null}
      entrypoint="solution.go"
      result={null}
      verdict={null}
      outputMatches={null}
      actualOutput=""
      selectedCase={null}
      compileLineOffset={0}
      onJumpToLine={() => {}}
      item={ITEM}
      language="go"
      solutionReview={{ itemId: 'two-sum', reference: REFERENCE, language: 'go' }}
      // The coach moved out of the results pane into its own console tab.
      {...overrides}
    />,
  );
}

describe('RunResultsPane', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    respond = async () => null;
    mocks.useProgress.mockReturnValue({ stats: {}, mistakes: [] });
    mocks.codeDraftsSnapshot.mockReturnValue({ drafts: {} });
  });

  describe('trusted verification', () => {
    it.each([
      ['verifying', 'Local tests passed. Verifying this solve securely…'],
      ['unavailable', 'Secure verification is unavailable. This pass stays local-only.'],
      ['rejected', 'Secure verification rejected this run. My Learning was not updated.'],
      ['verified', 'Solve verified and added to My Learning.'],
    ] as const)('announces the %s state honestly', (status, message) => {
      renderPane({
        verificationState:
          status === 'verified' ? { status, message, replayed: false } : { status, message },
      });

      const statusMessage = screen.getByRole('status');
      expect(statusMessage.getAttribute('data-verification-state')).toBe(status);
      expect(statusMessage.textContent).toContain(message);
    });
  });

  describe('after an accepted run', () => {
    const accepted = report([
      suiteCase(gradedCase('a', [0, 1]), true),
      suiteCase(gradedCase('b', [0, 1]), true),
    ]);

    it('says the suite passed and shows the count it passed', async () => {
      renderPane({ suiteReport: accepted });

      expect(screen.getByText('Suite passed')).toBeTruthy();
      expect(screen.getByLabelText('Test suite results').textContent).toContain('2/2');
      await waitFor(() => expect(screen.queryByText(/Comparing this runtime/)).toBeNull());
    });

    it('reviews nothing when the buffer is still the untouched reference', async () => {
      mocks.codeDraftsSnapshot.mockReturnValue({
        drafts: { 'two-sum': { 'run:go:brute': { code: LEARNER_CODE, updatedAt: 4 } } },
      });
      renderPane({
        suiteReport: accepted,
        solutionReview: {
          itemId: 'two-sum',
          reference: REFERENCE,
          language: 'go',
          verifiedCode: REFERENCE,
        },
      });

      expect(screen.queryByText('Solution review')).toBeNull();
      await waitFor(() => expect(screen.queryByText(/Comparing this runtime/)).toBeNull());
    });

    it('names the quantity it ranked instead of pointing at the note above it', async () => {
      respond = async () =>
        ({ status: 'ranked', percentile: 71, sampleSize: 240 }) as unknown as null;
      renderPane({ suiteReport: accepted });

      await waitFor(() => expect(screen.getByText(/At least as fast as 71%/)).toBeTruthy());
      expect(screen.getByText(/learner-reported accepted submissions/)).toBeTruthy();
      expect(screen.getByText(/whole suite's end-to-end wall time/)).toBeTruthy();
      expect(screen.queryByText(/the same end-to-end wall time above/)).toBeNull();
    });

    it('hands the exact graded source to the solution estimate line', async () => {
      renderPane({
        suiteReport: accepted,
        solutionReview: {
          itemId: 'two-sum',
          reference: REFERENCE,
          language: 'go',
          verifiedCode: LEARNER_CODE,
        },
        referenceTime: 'O(n)',
      });

      const line = screen.getByTestId('solution-insight');
      expect(line.getAttribute('data-code')).toBe(LEARNER_CODE);
      expect(line.getAttribute('data-lang')).toBe('go');
      expect(line.getAttribute('data-reference-time')).toBe('O(n)');
      await waitFor(() => expect(screen.queryByText(/Comparing this runtime/)).toBeNull());
    });

    it('states each case outcome in text, not only as a tick and a colour', () => {
      renderPane({ suiteReport: accepted });

      expect(screen.getAllByText(/Passed:/).length).toBe(2);
    });
  });

  describe('after a wrong answer', () => {
    it('reads no solution estimate off a suite that did not pass', () => {
      renderPane({
        suiteReport: report([
          suiteCase(gradedCase('a', [0, 1]), true),
          suiteCase(gradedCase('b', [0, 1]), false),
        ]),
        solutionReview: { itemId: 'two-sum', verifiedCode: LEARNER_CODE },
      });
      expect(screen.queryByTestId('solution-insight')).toBeNull();
    });

    it('does not call a suite with a failing case a pass', () => {
      renderPane({
        suiteReport: report([
          suiteCase(gradedCase('a', [0, 1]), true),
          suiteCase(gradedCase('b', [0, 1]), false),
        ]),
      });

      expect(screen.getByText('Suite needs attention')).toBeTruthy();
      expect(screen.queryByText('Suite passed')).toBeNull();
      expect(screen.getByText(/Failed:/)).toBeTruthy();
      expect(screen.queryByText('Solution review')).toBeNull();
    });

    it('names the verdict for a single run that printed the wrong output', () => {
      const wrongCase = gradedCase('a', [0, 1]);
      renderPane({
        result: runResult({ stdout: '[1,0]\n' }),
        verdict: 'wrong-answer',
        outputMatches: false,
        actualOutput: '[1,0]\n',
        selectedCase: wrongCase,
      });

      expect(screen.getByText('Wrong answer')).toBeTruthy();
      expect(screen.getByText(/output did not match/)).toBeTruthy();
    });
  });

  describe('shape-only checks', () => {
    it('describes a single valid return as ungraded, without an expected result', () => {
      renderPane({
        result: runResult({ stdout: '[0,1]\n' }),
        selectedCase: shapeOnlyCase('shape'),
        outputMatches: null,
        actualOutput: '[0,1]\n',
      });

      expect(screen.getByText('Run completed')).toBeTruthy();
      expect(screen.getByText(/checks output shape only/)).toBeTruthy();
      expect(screen.queryByText('Case passed')).toBeNull();
      expect(screen.queryByRole('region', { name: 'Expected result' })).toBeNull();
      expect(screen.getByRole('region', { name: 'Your output' }).dataset.tone).toBe('neutral');
    });

    it('reports predicate-only suite returns without claiming passes', () => {
      renderPane({
        suiteReport: report([
          suiteCase(shapeOnlyCase('a'), true),
          suiteCase(shapeOnlyCase('b'), true),
        ]),
      });

      const results = screen.getByRole('group', { name: 'Test suite results' });
      expect(within(results).getByText('Suite ran')).toBeTruthy();
      expect(results.textContent).toContain('2/2 returned');
      expect(within(results).getByRole('group', { name: 'Suite score' }).textContent).toContain(
        '2 returned',
      );
      expect(within(results).getAllByText(/Returned:/)).toHaveLength(2);
      expect(within(results).queryByText(/Passed:/)).toBeNull();
      expect(within(results).getByText(/cannot verify a correct answer/)).toBeTruthy();
    });
  });

  describe('after a compile error', () => {
    it('labels stderr with the verdict and does not repeat it as a headline', () => {
      renderPane({
        result: runResult({
          ok: false,
          exitCode: 2,
          stderr: './main.go:12:2: undefined: foo',
        }),
        verdict: 'compile-error',
      });

      expect(screen.getAllByText('Compile error').length).toBe(1);
      expect(screen.getByText(/undefined: foo/)).toBeTruthy();
    });

    it('copies the stack trace and clears that feedback if the pane closes', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
        writable: true,
      });
      const view = renderPane({
        result: runResult({
          ok: false,
          exitCode: 2,
          stderr: './main.go:12:2: undefined: foo',
        }),
        verdict: 'compile-error',
      });

      fireEvent.click(screen.getByRole('button', { name: /copy trace/i }));
      expect(await screen.findByText('Copied')).toBeTruthy();
      expect(writeText).toHaveBeenCalledWith('./main.go:12:2: undefined: foo');
      view.unmount();
    });
  });

  describe('after a time-limit kill', () => {
    it('names the kill even when the program printed something first', () => {
      renderPane({
        result: runResult({ ok: false, exitCode: null, stdout: 'partial\n' }),
        verdict: 'time-limit-exceeded',
      });

      expect(screen.getByText('Time limit exceeded')).toBeTruthy();
      expect(screen.getByText(/stopped your program for running too long/)).toBeTruthy();
      expect(screen.getByText('partial')).toBeTruthy();
    });
  });

  describe('while rate-limited', () => {
    it('leads with the pause and still shows the runner own message', () => {
      renderPane({
        warning:
          'Too many runs in a row — the code runner paused you. Runs resume in a few seconds.',
        result: runResult({ ok: false, exitCode: null, error: 'Run service error (HTTP 429)' }),
        verdict: 'internal-error',
      });

      expect(screen.getByText(/the code runner paused you/)).toBeTruthy();
      expect(screen.getByText('Runner error')).toBeTruthy();
      expect(screen.getByText('Run service error (HTTP 429)')).toBeTruthy();
    });
  });

  describe('when the suite never finished', () => {
    it('refuses to call a suite that stopped early a pass', () => {
      renderPane({ suiteReport: report([suiteCase(gradedCase('a', [0, 1]), true)], 4) });

      expect(screen.queryByText('Suite passed')).toBeNull();
      expect(screen.getByText('Suite stopped early')).toBeTruthy();
      expect(screen.getByText(/1 of 4 cases ran before the suite stopped/)).toBeTruthy();
      expect(screen.queryByText('Solution review')).toBeNull();
    });

    it('never counts a case past the total while the suite is still running', () => {
      renderPane({
        suiteRunning: true,
        suiteReport: report([
          suiteCase(gradedCase('a', [0, 1]), true),
          suiteCase(gradedCase('b', [0, 1]), true),
        ]),
        canonicalCaseCount: 2,
      });

      expect(screen.getByText(/Running case 2 of 2/)).toBeTruthy();
    });
  });

  describe('when every check only asserts the shape of the answer', () => {
    it('does not spend the word "passed" on checks that verify nothing', () => {
      renderPane({
        suiteReport: report([suiteCase(shapeOnlyCase('a'), true)]),
      });

      expect(screen.queryByText('Suite passed')).toBeNull();
      expect(screen.getByText('Suite ran')).toBeTruthy();
      expect(
        screen.getByText(/cannot verify a correct answer or mark the problem solved/),
      ).toBeTruthy();
      expect(screen.queryByText('Solution review')).toBeNull();
    });
  });

  describe('examples, checks and held-out cases', () => {
    const SECRET_INPUT = { nums: [913, 4417], target: 5330 };
    const SECRET_EXPECTED = [7777, 8888];
    const hiddenCase: RunTestCase = {
      id: 'hidden-1',
      label: 'Hidden 1',
      detail: 'Large input',
      input: SECRET_INPUT,
      visibility: 'hidden',
      runnerCase: {
        id: 'hidden-1',
        inputId: 'hidden-1',
        comparator: { kind: 'exact', expected: SECRET_EXPECTED },
      },
    };

    it('labels graded and held-out suite rows and never prints a hidden case', () => {
      const failed: SuiteCaseResult = {
        testCase: hiddenCase,
        result: runResult({ stdout: '[1]\n' }),
        passed: false,
        verdict: 'wrong-answer',
      };
      const { container } = renderPane({
        suiteReport: report([suiteCase(gradedCase('a', [0, 1]), true), failed]),
      });

      const results = screen.getByLabelText('Test suite results');
      expect(within(results).getByText('Check')).toBeTruthy();
      expect(within(results).getByText('Held out')).toBeTruthy();
      expect(results.textContent).toContain('the input and the expected output stay hidden');
      expect(container.textContent).not.toContain('913');
      expect(container.textContent).not.toContain('7777');
      expect(within(results).getByRole('group', { name: 'Suite score' }).textContent).toContain(
        '1 failed',
      );
    });

    it('selects a visible case from its suite row, but not a hidden one', () => {
      const onSelectCase = vi.fn();
      const failed: SuiteCaseResult = {
        testCase: hiddenCase,
        result: runResult({ stdout: '[1]\n' }),
        passed: false,
        verdict: 'wrong-answer',
      };
      renderPane({
        onSelectCase,
        suiteReport: report([suiteCase(gradedCase('a', [0, 1]), true), failed]),
      });

      fireEvent.click(screen.getByRole('button', { name: /Example a/ }));
      expect(onSelectCase).toHaveBeenCalledWith('a');
      expect(screen.queryByRole('button', { name: /Hidden 1/ })).toBeNull();
    });

    it('reads a selected worked example as input, outcome and your output', () => {
      const example: RunTestCase = {
        id: 'e1',
        label: 'Example 1',
        detail: 'small',
        input: { nums: [2, 7], target: 9 },
        workedOutcome: [0, 1],
      };
      renderPane({
        selectedCase: example,
        selectedInputText: '{"nums":[2,7],"target":9}',
        result: runResult({ stdout: '[0,1]\n' }),
        verdict: 'accepted',
        outputMatches: null,
      });

      const trio = screen.getByRole('group', { name: 'Example 1 at a glance' });
      expect(within(trio).getByRole('region', { name: 'Input' }).textContent).toContain(
        '"target":9',
      );
      expect(
        within(trio).getByRole('region', { name: 'Worked-example outcome' }).textContent,
      ).toMatch(/\[\s*0,\s*1\s*\]/);
      expect(within(trio).getByRole('region', { name: 'Your output' }).dataset.tone).toBe(
        'neutral',
      );
      // A run nothing graded never takes the success colour.
      expect(screen.getByText('Ran — not graded')).toBeTruthy();
      expect(document.querySelector('[data-state="passed"]')).toBeNull();
    });

    it('explains a withheld example instead of repeating its expectation', () => {
      const withheld: RunTestCase = {
        id: 'w1',
        label: 'Example 2',
        detail: 'withheld',
        input: { nums: [3, 3], target: 6 },
        visibility: 'withheld',
      };
      renderPane({ selectedCase: withheld, selectedInputText: '{"nums":[3,3],"target":6}' });

      const heldOut = screen.getByRole('region', { name: 'Held-out expectation' });
      expect(heldOut.textContent).toMatch(/does not repeat it/);
      expect(heldOut.querySelector('pre')).toBeNull();
    });

    it('marks the learner’s own input as never graded', () => {
      renderPane({ selectedCase: null, selectedInputText: '{"nums":[1]}' });
      expect(screen.getByRole('region', { name: 'Your input' }).textContent).toContain('[1]');
      expect(screen.getByText(/never graded/)).toBeTruthy();
    });
  });
});
