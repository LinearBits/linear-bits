/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { Item } from '@/content';
import type { ProblemFollowUp } from '@/content/followUps';
import { suiteCaseMarker } from '@/lib/run/runnerHarness';
import { HostedLabContext, type HostedLab } from './hostedLab';

const mocks = vi.hoisted(() => ({
  followUps: [] as ProblemFollowUp[],
  runPassed: false,
  aiAvailable: false,
  runCode: vi.fn(),
  questions: false,
}));

vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureGate: () => () => mocks.questions,
}));

vi.mock('@/content/followUps', () => ({
  loadProblemFollowUps: () => Promise.resolve(mocks.followUps),
}));
vi.mock('@/store/persistence/progress', () => ({
  useProblemStat: () => ({ runPassed: mocks.runPassed }),
}));
vi.mock('@/surfaces/learning/learn/ai/useAiCoachAvailable', () => ({
  useAiCoachAvailable: () => mocks.aiAvailable,
}));
vi.mock('@/surfaces/learning/learn/premium/useRunQuota', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/useRunQuota')>()),
  useRunQuota: () => ({ loading: false, errored: false, aiAllowed: false, refresh: vi.fn() }),
}));
vi.mock('@/surfaces/learning/learn/review', () => ({
  SolutionReviewSection: () => <p>Rule-based checklist</p>,
}));
vi.mock('@/lib/run', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/run')>()),
  buildRunnableSuiteProgram: () => ({
    ok: true,
    program: { source: 'program', stdin: '', harness: '', entrypoint: 'twoSum' },
  }),
  runCode: mocks.runCode,
}));

import { PostSolveBar, PostSolveProvider } from './PostSolveTools';

const item = { id: 'prep-arrays-two-sum', title: 'Two Sum' } as unknown as Item;

const countPairs: ProblemFollowUp = {
  id: 'count-pairs',
  question: 'What if you must count every pair that sums to target?',
  nudge: 'Count complements as you go.',
  answer: {
    idea: 'Keep a frequency map of values seen so far.',
    steps: ['Scan left to right.', 'Add the count of target - x.'],
    time: 'O(n)',
    space: 'O(n)',
  },
  check: {
    contract: 'Return the number of pairs that sum to target.',
    cases: [
      {
        id: 'one',
        label: 'One pair',
        input: { nums: [1, 2], target: 3 },
        comparator: { kind: 'exact', expected: 1 },
      },
      {
        id: 'dups',
        label: 'Duplicates',
        input: { nums: [1, 1, 1], target: 2 },
        comparator: { kind: 'exact', expected: 3 },
      },
    ],
  },
};

function suiteStdout(outputs: string[]): string {
  return outputs
    .map(
      (out, index) =>
        `${suiteCaseMarker(index, 'BEGIN')}\n${out}\n${suiteCaseMarker(index, 'END')}`,
    )
    .join('\n');
}

type ProviderProps = Parameters<typeof PostSolveProvider>[0];

const JAVA_SOLVE = 'class Solution { /* solved */ }';

function labFor(lab: Partial<HostedLab> = {}): HostedLab {
  return {
    slug: item.id,
    lang: 'java',
    readDraft: () => JAVA_SOLVE,
    allowRun: vi.fn(() => true),
    noteCharged: vi.fn(),
    handleDenial: vi.fn(),
    ...lab,
  };
}

function tree(value: HostedLab, overrides: Partial<ProviderProps> = {}) {
  return (
    <HostedLabContext.Provider value={value}>
      <PostSolveProvider
        item={item}
        language="java"
        accepted
        verified={false}
        suiteSource={JAVA_SOLVE}
        readDraft={value.readDraft}
        exampleInput={{ nums: [2, 7, 11, 15], target: 9 }}
        referenceTime="O(n)"
        solutionReview={{ itemId: item.id }}
        {...overrides}
      >
        <PostSolveBar />
      </PostSolveProvider>
    </HostedLabContext.Provider>
  );
}

function renderTools(overrides: Partial<ProviderProps> = {}, lab: Partial<HostedLab> = {}) {
  const value = labFor(lab);
  const view = render(tree(value, overrides));
  return Object.assign(value, {
    rerender: (next: Partial<ProviderProps>) => view.rerender(tree(value, next)),
  });
}

async function openFollowUps() {
  const button = await screen.findByRole('button', { name: /interviewer follow-ups/i });
  fireEvent.click(button);
  return screen.getByRole('dialog', { name: 'Go further' });
}

describe('PostSolveTools', () => {
  beforeEach(() => {
    mocks.followUps = [countPairs];
    mocks.runPassed = false;
    mocks.aiAvailable = false;
    mocks.questions = false;
    mocks.runCode.mockReset();
  });

  it('offers questions on demand and suggests just one after a fresh solve', async () => {
    mocks.questions = true;
    const tools = renderTools({ accepted: false, suiteSource: null });
    const bar = within(await screen.findByTestId('post-solve-bar'));
    expect(await bar.findByRole('button', { name: /Interview Questions/ })).toBeTruthy();
    expect(bar.queryByText(/hidden O/)).toBeNull();
    tools.rerender({ verified: true, freshSolve: true });
    expect(bar.getByRole('button', { name: /hidden O/ })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(bar.getByRole('button', { name: /Interview Questions/ }));
    const sheet = within(screen.getByRole('dialog', { name: 'Go further' }));
    expect(await sheet.findByText(countPairs.question)).toBeTruthy();
    expect(sheet.getByRole('button', { name: /Reveal answer/ })).toBeTruthy();
    tools.rerender({ verified: true, freshSolve: false });
    expect(bar.queryByText(/hidden O/)).toBeNull();
    tools.rerender({ verified: true, freshSolve: true, assessmentLive: true });
    expect(bar.queryByText(/hidden O/)).toBeNull();
  });

  it('renders nothing before anything is solved', async () => {
    renderTools({ accepted: false, suiteSource: null });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByTestId('post-solve-bar')).toBeNull();
  });

  it('keeps the extras in a sheet behind one compact bar', async () => {
    renderTools();
    const bar = await screen.findByTestId('post-solve-bar');
    expect(
      await within(bar).findByRole('button', { name: /interviewer follow-ups\s*1/i }),
    ).toBeTruthy();
    expect(within(bar).getByRole('button', { name: /measure growth/i })).toBeTruthy();
    expect(within(bar).getByRole('button', { name: /review my solution/i })).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(within(bar).getByRole('button', { name: /review my solution/i }));
    const sheet = screen.getByRole('dialog', { name: 'Go further' });
    expect(
      within(sheet)
        .getByRole('tab', { name: /review my solution/i })
        .getAttribute('aria-selected'),
    ).toBe('true');
    expect(within(sheet).getByText('Rule-based checklist')).toBeTruthy();
  });

  it('offers follow-ups to a learner who solved it before, even mid-twist', async () => {
    mocks.runPassed = true;
    renderTools({ accepted: false, suiteSource: null });
    const sheet = await openFollowUps();
    expect(within(sheet).getByText(countPairs.question)).toBeTruthy();
  });

  it('keeps the answer public behind a reveal', async () => {
    renderTools();
    const sheet = await openFollowUps();
    expect(within(sheet).queryByText(countPairs.answer.idea)).toBeNull();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Show answer' }));
    expect(within(sheet).getByText(countPairs.answer.idea)).toBeTruthy();
  });

  it('grades the edited solution on the twist and keeps the result after closing', async () => {
    mocks.runCode.mockResolvedValue({
      ok: true,
      stdout: suiteStdout(['1', '1']),
      stderr: '',
      exitCode: 0,
      timeMs: 10,
      engine: 'piston',
    });
    const lab = renderTools();
    const sheet = await openFollowUps();
    fireEvent.click(within(sheet).getByRole('button', { name: /check my twist/i }));
    await waitFor(() => expect(within(sheet).getByText('1 of 2 twist cases pass.')).toBeTruthy());
    expect(lab.allowRun).toHaveBeenCalled();
    expect(mocks.runCode).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'program', lang: 'java', meterProblemId: item.id }),
    );
    expect(within(sheet).getByText('expected 3 · got 1')).toBeTruthy();

    fireEvent.keyDown(sheet, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: /interviewer follow-ups/i }));
    expect(screen.getByText('1 of 2 twist cases pass.')).toBeTruthy();
  });

  it('does not run a twist the meter refuses', async () => {
    renderTools({}, { allowRun: vi.fn(() => false) });
    const sheet = await openFollowUps();
    fireEvent.click(within(sheet).getByRole('button', { name: /check my twist/i }));
    expect(mocks.runCode).not.toHaveBeenCalled();
  });

  it('opens after a trusted Submit, which never sets a suite source', async () => {
    renderTools({ accepted: false, suiteSource: null, verified: true });
    const bar = await screen.findByTestId('post-solve-bar');
    expect(within(bar).getByRole('button', { name: /measure growth/i })).toBeTruthy();
  });

  it('keeps the tools while the learner edits toward a twist', async () => {
    const tools = renderTools();
    await screen.findByTestId('post-solve-bar');
    // An edit retires the suite; the solve stays.
    tools.rerender({ accepted: false, suiteSource: null });
    expect(
      within(screen.getByTestId('post-solve-bar')).getByRole('button', { name: /measure growth/i }),
    ).toBeTruthy();
  });

  it("never files the old language's code under the new one", async () => {
    const tools = renderTools();
    await screen.findByTestId('post-solve-bar');
    // A language switch leaves the passing Java suite in place for one commit.
    tools.rerender({ language: 'python' });
    tools.rerender({ language: 'python', accepted: false, suiteSource: null });
    expect(screen.queryByRole('button', { name: /measure growth/i })).toBeNull();
    // Back in Java, the Java solve is still there.
    tools.rerender({ language: 'java', accepted: false, suiteSource: null });
    expect(screen.getByRole('button', { name: /measure growth/i })).toBeTruthy();
  });

  it("takes a later suite's example when the Submit that solved it had none", async () => {
    const tools = renderTools({
      accepted: false,
      suiteSource: null,
      verified: true,
      exampleInput: undefined,
    });
    await screen.findByTestId('post-solve-bar');
    expect(screen.queryByRole('button', { name: /measure growth/i })).toBeNull();
    tools.rerender({ accepted: true, suiteSource: JAVA_SOLVE, verified: true });
    expect(screen.getByRole('button', { name: /measure growth/i })).toBeTruthy();
  });
});
