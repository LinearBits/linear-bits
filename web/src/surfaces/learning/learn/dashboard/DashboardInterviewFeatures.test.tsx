// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import {
  interviewSetupRequest,
  resetInterviewSetupForTests,
} from '@/store/learn/interviewSetupStore';
import {
  clearProblemConfidence,
  setProblemConfidence,
} from '@/store/persistence/problemConfidence';
import { InterviewCountdownBanner } from './InterviewCountdownBanner';
import { QuickInterviewLaunchStrip } from './QuickInterviewLaunchStrip';
import { ConfidenceTriageWidget } from './ConfidenceTriageWidget';

vi.mock('@/content/catalogStore', () => ({
  useLiveCatalog: () => ({
    getItem: (id: string) =>
      id === 'two-sum' ? { id: 'two-sum', title: 'Two Sum', kind: 'problem' } : undefined,
  }),
}));

describe('Dashboard interview-prep enhancements', () => {
  let runtime = createTestRuntime();

  beforeEach(() => {
    localStorage.clear();
    runtime = createTestRuntime();
    resetInterviewSetupForTests(runtime);
    clearProblemConfidence('two-sum');
  });

  it('opens Interview Setup dialog on demand from InterviewCountdownBanner', () => {
    render(
      <RuntimeProvider runtime={runtime}>
        <InterviewCountdownBanner
          targetCompanyId="google"
          daysToInterview={14}
          dailyMinutes={60}
          readiness={64}
          weakAreaNames={['Dynamic Programming']}
          dueReviewsCount={5}
        />
      </RuntimeProvider>,
    );

    expect(screen.getByText(/Google loop/)).toBeTruthy();
    expect(screen.getByText(/Pattern Sprint/)).toBeTruthy();
    fireEvent.click(screen.getByTestId('edit-interview-target-btn'));
    expect(interviewSetupRequest(runtime)?.source).toBe('dashboard');
  });

  it('fires all 4 quick interview launch actions', () => {
    const onStartDuel = vi.fn();
    const onStartBlindMock = vi.fn();
    const onDrillWeakSpot = vi.fn();
    const onRetakeDiagnostic = vi.fn();

    render(
      <QuickInterviewLaunchStrip
        weakestTopicName="Graphs"
        onStartDuel={onStartDuel}
        onStartBlindMock={onStartBlindMock}
        onDrillWeakSpot={onDrillWeakSpot}
        onRetakeDiagnostic={onRetakeDiagnostic}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /45-Min Blind Mock/i }));
    fireEvent.click(screen.getByRole('button', { name: /30s Pattern Duel/i }));
    fireEvent.click(screen.getByRole('button', { name: /Fix Graphs/i }));
    fireEvent.click(screen.getByRole('button', { name: /Placement Check/i }));

    expect(onStartBlindMock).toHaveBeenCalledOnce();
    expect(onStartDuel).toHaveBeenCalledOnce();
    expect(onDrillWeakSpot).toHaveBeenCalledOnce();
    expect(onRetakeDiagnostic).toHaveBeenCalledOnce();
  });

  it('renders confidence triage counts and drills the highest-priority flagged problem', () => {
    setProblemConfidence('two-sum', 'tricky-edge', 'Check duplicate indices');
    const onOpenProblem = vi.fn();

    render(<ConfidenceTriageWidget onOpenProblem={onOpenProblem} />);

    expect(screen.getByTestId('confidence-triage-widget')).toBeTruthy();
    expect(screen.getByText('Two Sum')).toBeTruthy();
    expect(screen.getByText(/Check duplicate indices/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Drill now/i }));
    expect(onOpenProblem).toHaveBeenCalledWith('two-sum');
  });
});
