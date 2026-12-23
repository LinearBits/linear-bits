/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { SrsCard } from '@/store/persistence/srs';

const mocks = vi.hoisted(() => ({
  advancePractice: vi.fn(),
  adoptTemporaryReflection: vi.fn(),
  loadStudioJourney: vi.fn(),
  saveStudioReflection: vi.fn(),
  saveStudioReflectionDraft: vi.fn(),
  scheduleReflectionReview: vi.fn(),
  recordLearningEvent: vi.fn(),
  reviewProps: vi.fn(),
  reviewCard: undefined as SrsCard | undefined,
}));
const personalization = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: true,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  accountId: 'learner-one' as string | null,
  accountScope: 'learner-one:1',
  accountBlocked: false,
  requireAccount: vi.fn(),
}));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => personalization,
}));
// The save-to-account hint reads the same access verdict.
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => personalization,
}));

function asFreeAccount() {
  personalization.canMark = false;
  personalization.canSave = true;
  personalization.savesToAccount = false;
}

const codeStudioState = vi.hoisted(() => ({
  reference: 'func solve() {}',
  code: { lang: 'go', file: 'solution.go', text: 'func solve() {}', role: 'primary' as const },
  active: 0,
  variants: [] as {
    lang: string;
    file: string;
    text: string;
    role?: 'primary' | 'alternative';
  }[],
}));

const canvasState = vi.hoisted(() => ({
  plugin: undefined as
    | undefined
    | {
        code?: { lang: string; file: string; text: string };
        extraCode?: {
          lang: string;
          file: string;
          text: string;
          role?: 'primary' | 'alternative';
        }[];
        meta?: { timeComplexity?: string };
      },
}));

vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasStatic: () => ({
    item: {
      id: 'two-sum',
      title: 'Two Sum',
      skillIds: ['hash-map'],
      contentVersion: 'v2',
    },
    plugin: canvasState.plugin,
  }),
  useCanvasActions: () => ({ advancePractice: mocks.advancePractice }),
  Btn: ({
    children,
    ...props
  }: ButtonHTMLAttributes<HTMLButtonElement> & { children: ReactNode }) => (
    <button tabIndex={0} {...props}>
      {children}
    </button>
  ),
}));

vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContentOptional: () => codeStudioState,
}));

vi.mock('@/surfaces/learning/learn/review', () => ({
  SolutionReviewSection: (props: unknown) => {
    mocks.reviewProps(props);
    return null;
  },
}));

vi.mock('@/store/persistence', () => ({
  scheduleReflectionReview: mocks.scheduleReflectionReview,
}));

vi.mock('@/store/persistence/srs', () => ({
  isReviewDue: () => mocks.reviewCard != null && mocks.reviewCard.due <= Date.now(),
  useSrsCard: (itemId?: string) => (itemId ? mocks.reviewCard : undefined),
}));

vi.mock('@/store/persistence/learningEventQueue', () => ({
  recordLearningEvent: mocks.recordLearningEvent,
}));

vi.mock('@/surfaces/learning/learn/studio/studioJourney', () => ({
  adoptTemporaryReflection: mocks.adoptTemporaryReflection,
  loadStudioJourney: mocks.loadStudioJourney,
  reflectionRecommendation: () => 'Review soon.',
  saveStudioReflection: mocks.saveStudioReflection,
  saveStudioReflectionDraft: mocks.saveStudioReflectionDraft,
}));

import { ReflectPanelBody } from './ReflectPanelBody';

describe('ReflectPanelBody', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    personalization.canMark = true;
    personalization.canSave = true;
    personalization.savesToAccount = true;
    personalization.needsSignIn = false;
    personalization.pending = false;
    personalization.planUnresolved = false;
    personalization.accountId = 'learner-one';
    personalization.accountScope = 'learner-one:1';
    personalization.accountBlocked = false;
    canvasState.plugin = undefined;
    codeStudioState.reference = 'func solve() {}';
    codeStudioState.code = {
      lang: 'go',
      file: 'solution.go',
      text: 'func solve() {}',
      role: 'primary',
    };
    codeStudioState.active = 0;
    codeStudioState.variants = [codeStudioState.code];
    mocks.loadStudioJourney.mockReturnValue({ completed: [] });
    mocks.reviewCard = undefined;
    mocks.scheduleReflectionReview.mockReturnValue({ due: new Date('2026-07-24T12:00:00Z') });
  });

  afterEach(() => vi.useRealTimers());

  it('schedules one review when the learning session closes', () => {
    render(<ReflectPanelBody />);

    fireEvent.change(screen.getByPlaceholderText('The key invariant is…'), {
      target: { value: 'Use the complement as the lookup invariant.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));

    expect(mocks.scheduleReflectionReview).toHaveBeenCalledOnce();
    expect(mocks.saveStudioReflection).toHaveBeenCalledOnce();
    expect(mocks.recordLearningEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: 'two-sum',
        source: 'reflect',
        confidence: 3,
      }),
    );
    expect(mocks.advancePractice).toHaveBeenCalledWith('reflect');
    expect(
      (screen.getByRole('button', { name: 'Reflection saved' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('replaces a mounted reflection and review state when switching between Pro accounts', () => {
    mocks.loadStudioJourney.mockReturnValue({
      completed: ['reflect'],
      reflection: { takeaway: 'First learner note', friction: '', confidence: 5, reviewDue: 1000 },
    });
    const view = render(<ReflectPanelBody />);
    expect(screen.getByDisplayValue('First learner note')).toBeTruthy();
    expect(screen.getByText(/Review scheduled/)).toBeTruthy();

    personalization.accountId = 'learner-two';
    personalization.accountScope = 'learner-two:2';
    mocks.loadStudioJourney.mockReturnValue({ completed: [] });
    view.rerender(<ReflectPanelBody />);

    expect(screen.queryByDisplayValue('First learner note')).toBeNull();
    expect(screen.queryByText(/Review scheduled/)).toBeNull();
    fireEvent.change(screen.getByPlaceholderText('The key invariant is…'), {
      target: { value: 'Second learner note' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));
    expect(mocks.scheduleReflectionReview).toHaveBeenCalledOnce();
    expect(mocks.saveStudioReflection).toHaveBeenCalledWith(
      'two-sum',
      expect.objectContaining({ takeaway: 'Second learner note', confidence: 3 }),
      true,
      'learner-two',
      expect.anything(),
    );
  });

  it('hides the previous reflection while the session is being checked', () => {
    mocks.loadStudioJourney.mockReturnValue({
      completed: [],
      reflectionDraft: { takeaway: 'Private draft', friction: '', confidence: 3 },
    });
    const view = render(<ReflectPanelBody />);
    expect(screen.getByDisplayValue('Private draft')).toBeTruthy();

    personalization.accountBlocked = true;
    view.rerender(<ReflectPanelBody />);

    expect(screen.queryByDisplayValue('Private draft')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Finish session' })).toBeNull();
    expect(mocks.scheduleReflectionReview).not.toHaveBeenCalled();
  });

  it('adopts the visit-only reflection only when the session can save', () => {
    personalization.canMark = false;
    personalization.canSave = false;
    personalization.savesToAccount = false;
    const { unmount } = render(<ReflectPanelBody />);
    expect(mocks.adoptTemporaryReflection).not.toHaveBeenCalled();
    unmount();

    // A Free account saves in this browser, so it adopts the visit's draft too.
    asFreeAccount();
    render(<ReflectPanelBody />);
    expect(mocks.adoptTemporaryReflection).toHaveBeenCalledWith(
      'two-sum',
      'learner-one',
      expect.anything(),
    );
    expect(mocks.adoptTemporaryReflection.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.loadStudioJourney.mock.invocationCallOrder.at(-1)!,
    );
  });

  it('keeps a Free reflection and its review in this browser without recording to the account', () => {
    asFreeAccount();
    render(<ReflectPanelBody />);
    expect(mocks.loadStudioJourney).toHaveBeenCalledWith(
      'two-sum',
      true,
      'learner-one',
      expect.anything(),
    );
    fireEvent.change(screen.getByPlaceholderText('The key invariant is…'), {
      target: { value: 'Keep the invariant' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));

    // The review deck is local for everyone; only account sync is Pro.
    expect(mocks.scheduleReflectionReview).toHaveBeenCalledExactlyOnceWith('two-sum', 3);
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    expect(mocks.saveStudioReflection).toHaveBeenCalledWith(
      'two-sum',
      expect.objectContaining({
        takeaway: 'Keep the invariant',
        reviewDue: new Date('2026-07-24T12:00:00Z'),
      }),
      true,
      'learner-one',
      expect.anything(),
    );
    expect(screen.getByRole('button', { name: 'Reflection saved' })).toBeTruthy();
    expect(screen.getByText('Saved in this browser, not in your account.')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Get Pro to save your reflection to your account' }),
    );
    expect(personalization.requireAccount).toHaveBeenCalledOnce();
  });

  it('keeps a guest reflection in the guest scope and offers sign-in', () => {
    asFreeAccount();
    personalization.needsSignIn = true;
    personalization.accountId = null;
    personalization.accountScope = '[null,null]';
    render(<ReflectPanelBody />);
    expect(mocks.adoptTemporaryReflection).toHaveBeenCalledWith('two-sum', null, expect.anything());
    fireEvent.change(screen.getByPlaceholderText('The key invariant is…'), {
      target: { value: 'Guest takeaway' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));

    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    expect(mocks.saveStudioReflection).toHaveBeenCalledWith(
      'two-sum',
      expect.objectContaining({ takeaway: 'Guest takeaway' }),
      true,
      null,
      expect.anything(),
    );
    expect(screen.getByText('Sign in & go Pro to keep it')).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: 'Sign in and get Pro to save your reflection to your account',
      }),
    ).toBeTruthy();
  });

  it('shows no upsell while the plan is still being read', () => {
    asFreeAccount();
    personalization.pending = true;
    personalization.planUnresolved = true;
    render(<ReflectPanelBody />);
    expect(screen.queryByRole('note')).toBeNull();
    expect(screen.queryByRole('button', { name: /Pro/ })).toBeNull();
  });

  it('tells a Pro learner who keeps learning on this device where to change it', () => {
    personalization.savesToAccount = false;
    render(<ReflectPanelBody />);
    expect(screen.getByText('Kept on this device, as you chose.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Get Pro/ })).toBeNull();
  });

  it('grades at most once when confidence toggles re-enable Finish', () => {
    render(<ReflectPanelBody />);

    fireEvent.change(screen.getByPlaceholderText('The key invariant is…'), {
      target: { value: 'Use the complement as the lookup invariant.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));
    fireEvent.click(screen.getByRole('button', { name: /Solid/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));
    fireEvent.click(screen.getByRole('button', { name: /Developing/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));

    expect(mocks.scheduleReflectionReview).toHaveBeenCalledOnce();
    expect(mocks.recordLearningEvent).toHaveBeenCalledOnce();
    expect(mocks.saveStudioReflection).toHaveBeenCalledTimes(3);
    expect(mocks.saveStudioReflection).toHaveBeenLastCalledWith(
      'two-sum',
      expect.objectContaining({ confidence: 3, reviewDue: new Date('2026-07-24T12:00:00Z') }),
      true,
      'learner-one',
      expect.anything(),
    );
  });

  it('reuses the existing review when a completed reflection is edited', () => {
    const reviewDue = new Date('2026-07-25T12:00:00Z');
    mocks.loadStudioJourney.mockReturnValue({
      completed: ['reflect'],
      reflection: {
        takeaway: 'Old takeaway',
        friction: '',
        confidence: 3,
        reviewDue,
      },
    });
    render(<ReflectPanelBody />);

    fireEvent.change(screen.getByPlaceholderText('The key invariant is…'), {
      target: { value: 'A clearer takeaway' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));

    expect(mocks.scheduleReflectionReview).not.toHaveBeenCalled();
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    expect(mocks.saveStudioReflection).toHaveBeenCalledWith(
      'two-sum',
      expect.objectContaining({ reviewDue }),
      true,
      'learner-one',
      expect.anything(),
    );
  });

  it('reopens a completed reflection if its overdue review arrives after the panel mounts', () => {
    const completed = { takeaway: 'Use the invariant', friction: '', confidence: 3 };
    mocks.loadStudioJourney.mockReturnValue({ completed: ['reflect'], reflection: completed });
    const view = render(<ReflectPanelBody />);
    expect(screen.getByRole('button', { name: 'Reflection saved' })).toBeTruthy();

    const overdue = { problemId: 'two-sum', due: Date.now() - 500, reps: 2, intervalDays: 1 };
    mocks.reviewCard = overdue;
    view.rerender(<ReflectPanelBody />);
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));
    expect(mocks.scheduleReflectionReview).toHaveBeenCalledExactlyOnceWith('two-sum', 3);

    fireEvent.change(screen.getByPlaceholderText('The key invariant is…'), {
      target: { value: 'Clarify the invariant' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));
    expect(mocks.scheduleReflectionReview).toHaveBeenCalledOnce();
  });

  it('reopens a completed reflection when its next review comes due while open', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-07-24T12:00:00Z'));
    mocks.loadStudioJourney.mockReturnValue({
      completed: ['reflect'],
      reflection: { takeaway: 'Remember the invariant', friction: '', confidence: 3 },
    });
    mocks.reviewCard = { problemId: 'two-sum', due: Date.now() + 5_000, reps: 2, intervalDays: 1 };
    render(<ReflectPanelBody />);

    act(() => vi.advanceTimersByTime(4_999));
    expect(screen.getByRole('button', { name: 'Reflection saved' })).toBeTruthy();
    act(() => vi.advanceTimersByTime(1));
    const finish = screen.getByRole('button', { name: 'Finish session' }) as HTMLButtonElement;
    expect(finish.disabled).toBe(false);
    fireEvent.click(finish);
    expect(mocks.scheduleReflectionReview).toHaveBeenCalledOnce();
  });

  it('uses the deck’s updated date when another surface already graded the review', () => {
    const reviewDue = new Date('2026-07-25T12:00:00Z').getTime();
    const nextDue = new Date('2099-07-30T12:00:00Z').getTime();
    mocks.loadStudioJourney.mockReturnValue({
      completed: ['reflect'],
      reflection: { takeaway: 'Remember the invariant', friction: '', confidence: 3, reviewDue },
    });
    mocks.reviewCard = { problemId: 'two-sum', due: Date.now() - 500, reps: 2, intervalDays: 1 };
    const view = render(<ReflectPanelBody />);
    expect(screen.getByRole('button', { name: 'Finish session' })).toBeTruthy();

    mocks.reviewCard = { ...mocks.reviewCard, due: nextDue, reps: 3 };
    view.rerender(<ReflectPanelBody />);
    expect(screen.getByRole('button', { name: 'Reflection saved' })).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText('The key invariant is…'), {
      target: { value: 'A clearer takeaway' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));
    expect(mocks.scheduleReflectionReview).not.toHaveBeenCalled();
    expect(mocks.saveStudioReflection).toHaveBeenCalledWith(
      'two-sum',
      expect.objectContaining({ reviewDue: nextDue }),
      true,
      'learner-one',
      expect.anything(),
    );
  });

  it('keeps a future review already scheduled by Run when saving a first reflection', () => {
    const due = Date.now() + 86_400_000;
    mocks.reviewCard = { problemId: 'two-sum', due, reps: 1, intervalDays: 1 };
    render(<ReflectPanelBody />);
    fireEvent.change(screen.getByPlaceholderText('The key invariant is…'), {
      target: { value: 'Use the invariant from the run' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));

    expect(mocks.scheduleReflectionReview).not.toHaveBeenCalled();
    expect(mocks.recordLearningEvent).not.toHaveBeenCalled();
    expect(mocks.saveStudioReflection).toHaveBeenCalledWith(
      'two-sum',
      expect.objectContaining({ reviewDue: due }),
      true,
      'learner-one',
      expect.anything(),
    );
  });

  it('keeps the scheduled review when finishing from a draft over a graded reflection', () => {
    const reviewDue = new Date('2026-07-25T12:00:00Z');
    mocks.loadStudioJourney.mockReturnValue({
      completed: [],
      reflection: {
        takeaway: 'Old takeaway',
        friction: '',
        confidence: 3,
        reviewDue,
      },
      reflectionDraft: {
        takeaway: 'Edited takeaway',
        friction: '',
        confidence: 4,
      },
    });
    render(<ReflectPanelBody />);

    expect(screen.getByText(/Review scheduled/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Finish session' }));

    expect(mocks.scheduleReflectionReview).not.toHaveBeenCalled();
    expect(mocks.saveStudioReflection).toHaveBeenCalledWith(
      'two-sum',
      expect.objectContaining({ takeaway: 'Edited takeaway', reviewDue }),
      true,
      'learner-one',
      expect.anything(),
    );
  });

  describe('server-filtered review alternates', () => {
    const port = {
      lang: 'python',
      file: 'solution.py',
      text: 'def solve(): pass',
      role: 'primary' as const,
    };
    const alternate = {
      lang: 'go',
      file: 'variants/brute-force.go',
      text: 'func brute() {}',
      role: 'alternative' as const,
    };

    it('passes every alternate reference to entitled viewers', () => {
      codeStudioState.variants = [codeStudioState.code, port, alternate];
      render(<ReflectPanelBody />);

      expect(mocks.reviewProps).toHaveBeenCalledWith(
        expect.objectContaining({ alternateReferences: [port, alternate] }),
      );
    });

    it('uses the server-filtered primary chain for locked viewers', () => {
      codeStudioState.variants = [codeStudioState.code, port];
      render(<ReflectPanelBody />);

      expect(mocks.reviewProps).toHaveBeenCalledWith(
        expect.objectContaining({ alternateReferences: [port] }),
      );
    });

    it('ignores bundled plugin alternates when server content is unavailable', () => {
      canvasState.plugin = {
        code: { lang: 'go', file: 'bundled.go', text: 'bundled answer' },
        extraCode: [alternate],
      };
      codeStudioState.reference = '';
      codeStudioState.variants = [];
      render(<ReflectPanelBody />);

      expect(mocks.reviewProps).toHaveBeenCalledWith(
        expect.objectContaining({ reference: '', alternateReferences: [] }),
      );
    });
  });
});
