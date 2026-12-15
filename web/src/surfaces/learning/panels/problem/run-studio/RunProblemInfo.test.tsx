/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PracticeAccessContext } from '@/surfaces/learning/learn/premium/practiceAccess';
import { CodeStudioContentContext } from '@/surfaces/learning/learn/studio/hooks/codeStudioContextStore';
import { setStudioSpineApi } from '@/store/study/studioSpineStore';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { RunProblemInfo, runProblemAsk } from './RunProblemInfo';

const openPatternLesson = vi.fn();
const onSelect = vi.fn();
const writeStorageJson = vi.hoisted(() => vi.fn());

const mockAssessmentState = vi.hoisted(() => ({
  session: null as { submittedAt: number | null } | null,
}));

vi.mock('@/store/persistence/storage', () => ({
  readStorageJson: (_key: string, fallback: unknown) => fallback,
  writeStorageJson,
}));

vi.mock('@/store/interview/mockAssessmentStore', () => ({
  mockAssessmentAudienceForAuth: () => 'test-audience',
  useMockAssessment: () => ({ session: mockAssessmentState.session }),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => null,
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    catalog: [],
    loading: false,
    can: () => false,
    minPlan: () => 'pro' as const,
    ensureCatalog: vi.fn(),
  }),
}));
vi.mock('@/surfaces/commerce/billing/checkout/sessionIntegrity', () => ({
  useSessionIntegrity: () => ({ sessionExpired: false }),
}));
vi.mock('@/lib/navigation/scrollToBillingAnchor', () => ({ scrollToBillingAnchor: vi.fn() }));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog: vi.fn() }));
vi.mock('@/platform/config/siteConfigContext', () => ({
  useSiteConfig: () => ({ config: {} }),
}));

vi.mock('@/surfaces/collaboration/canvas', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/surfaces/collaboration/canvas')>();
  return {
    ...actual,
    useCanvasStatic: () => ({
      item: {
        id: 'two-sum',
        title: 'Two Sum',
        tags: ['hash-map'],
        difficulty: 'Easy',
        gist: 'Return the indices of the two numbers that add up to target.',
      },
      plugin: {
        inputs: [],
        meta: {
          id: 'two-sum',
          title: 'Two Sum',
          timeComplexity: 'O(n)',
          spaceComplexity: 'O(n)',
        },
      },
      selectedPatternLessonId: null,
    }),
    useCanvasActions: () => ({ openPatternLesson }),
  };
});

vi.mock('@/content/problemBriefs', () => ({
  briefFor: () => ({
    statements: ['Find two indices whose values sum to the target.'],
    points: [
      {
        kind: 'description',
        label: 'Ask',
        text: 'Find two indices whose values sum to the target.',
      },
    ],
    pattern: 'Hash map',
    equation: 'complement = target - value',
    constraints: ['2 ≤ n ≤ 10⁴'],
    cases: [
      {
        label: 'Example 1',
        input: { nums: [2, 7, 11, 15], target: 9 },
        output: [0, 1],
        note: 'The reference method stores earlier values in a map.',
      },
    ],
    runnerCases: [],
  }),
}));

describe('RunProblemInfo', () => {
  afterEach(() => {
    cleanup();
    openPatternLesson.mockReset();
    onSelect.mockReset();
    writeStorageJson.mockReset();
    setStudioSpineApi(null);
    mockAssessmentState.session = null;
  });

  it('renders a first-column brief: identity, ask, bounds, and an example', async () => {
    render(<RunProblemInfo />);

    expect(screen.getByRole('complementary', { name: 'Problem' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Two Sum' })).toBeTruthy();
    expect(await screen.findByRole('region', { name: 'Constraints' })).toBeTruthy();
    expect(screen.getByText('Ask')).toBeTruthy();
    expect(
      screen.getByText('Return the indices of the two numbers that add up to target.'),
    ).toBeTruthy();
    expect(screen.getByLabelText('Problem learning summary')).toBeTruthy();
    expect(screen.getByLabelText('Difficulty Easy')).toBeTruthy();
    expect(screen.getByLabelText('Time O(n)')).toBeTruthy();
    expect(screen.getByText('2 ≤ n ≤ 10⁴')).toBeTruthy();
    fireEvent.mouseEnter(screen.getByText('2 ≤ n ≤ 10⁴').closest('li')!);
    expect(screen.getByRole('dialog', { name: 'Integer limits for 2 ≤ n ≤ 10⁴' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Examples' })).toBeTruthy();
    expect(screen.getByText('Example 1')).toBeTruthy();
    expect(screen.getByText(/"nums":\[2,7,11,15\]/)).toBeTruthy();
    expect(screen.getByText('The reference method stores earlier values in a map.')).toBeTruthy();
    expect(screen.queryByText('Reference walkthrough:')).toBeNull();
  });

  it('labels example notes as reference guidance when an alternative is selected', async () => {
    const variants = [
      { lang: 'go', file: 'solution.go', text: 'func solve() {}' },
      { lang: 'go', file: 'variants/sort.go', text: 'func solve() {}' },
    ];
    render(
      <CodeStudioContentContext.Provider
        value={{
          variants,
          active: 1,
          setActive: vi.fn(),
          code: variants[1],
          reference: variants[0]!.text,
          sourceState: 'ready',
          retrySource: vi.fn(),
          hasReassemble: false,
          timeLabel: undefined,
          spaceLabel: undefined,
          streak: 0,
          theme: 'light',
        }}
      >
        <RunProblemInfo />
      </CodeStudioContentContext.Provider>,
    );

    const label = await screen.findByText('Reference walkthrough:');
    expect(label.closest('p')?.textContent).toBe(
      'Reference walkthrough: The reference method stores earlier values in a map.',
    );
  });

  it('prefers an imperative ask over a method recap', () => {
    expect(
      runProblemAsk({
        description: 'Two pointers from both ends of a sorted array.',
        objective: 'Find a target pair in one converging pass over sorted values.',
        fallback: 'Scan the sequence.',
      }),
    ).toBe('Find a target pair in one converging pass over sorted values.');
  });

  it('collapses to a rail and persists the choice', () => {
    render(<RunProblemInfo />);
    fireEvent.click(screen.getByRole('button', { name: 'Hide problem column' }));
    expect(writeStorageJson).toHaveBeenCalledWith(STORAGE_KEYS.RUN_PROBLEM_COLUMN, false);
    expect(screen.queryByText('Ask')).toBeNull();
    expect(screen.getByRole('button', { name: 'Show problem column' })).toBeTruthy();
  });

  it('yields to the assessment bar while a timed mock is live', () => {
    mockAssessmentState.session = { submittedAt: null };
    const { container } = render(<RunProblemInfo />);
    expect(container.innerHTML).toBe('');
  });

  it('returns after the assessment is submitted', () => {
    mockAssessmentState.session = { submittedAt: Date.now() };
    render(<RunProblemInfo />);
    expect(screen.getByRole('complementary', { name: 'Problem' })).toBeTruthy();
  });

  it('shows plugin Big-O when practice is locked', () => {
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'plan', read: true }}>
        <RunProblemInfo />
      </PracticeAccessContext.Provider>,
    );
    expect(screen.getByRole('button', { name: 'Time O(n)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Space O(n)' })).toBeTruthy();
  });

  it('title opens the problem statement stage', () => {
    setStudioSpineApi({
      presentNodeIds: new Set(['overview', 'run', 'quiz']),
      activeNodeId: 'run',
      completedNodeIds: new Set(),
      onSelect,
    });

    render(<RunProblemInfo />);
    fireEvent.click(screen.getByRole('button', { name: 'Open problem statement: Two Sum' }));
    expect(onSelect).toHaveBeenCalledWith('overview');
  });
});
