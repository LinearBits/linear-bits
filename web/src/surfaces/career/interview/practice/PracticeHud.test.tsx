/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { InterviewLaunchConfig } from '@/lib/interview/interviewLaunch';
import { PracticeHud } from './PracticeHud';
import { exitPractice, startPractice } from '../console/studioStore';
import { clearTimeline, getRecording, getTimelineEvents } from '../console/sessionTimeline';

vi.mock('@linearbits/design/components', () => ({
  Tooltip: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

function config(): InterviewLaunchConfig {
  return {
    title: 'Mock',
    durationMinutes: 1,
    questions: [
      { id: 'a', text: 'Tell me about a hard bug', category: 'general', asked: false },
      { id: 'b', text: 'Design a cache', category: 'general', asked: false },
    ],
    rubric: [],
    notes: '',
    brief: {
      candidate: '',
      role: 'Engineer',
      company: '',
      objective: '',
      durationMinutes: 1,
      focus: ['coding'],
      agenda: [],
    },
  } as unknown as InterviewLaunchConfig;
}

afterEach(() => {
  cleanup();
  act(() => exitPractice());
  clearTimeline();
  vi.useRealTimers();
});

describe('PracticeHud', () => {
  it('records practice beats on the timeline without a live room', () => {
    render(<PracticeHud />);
    act(() => startPractice(config()));

    expect(getRecording()).toBe(true);
    expect(getTimelineEvents().map((event) => event.label)).toContain('Practice started');

    fireEvent.click(screen.getByRole('button', { name: /Next prompt/i }));
    expect(getTimelineEvents().some((event) => event.label.startsWith('Practice cue:'))).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /End & score|End and score|Score/i }));
    expect(getTimelineEvents().map((event) => event.label)).toContain('Practice ended');
    expect(getRecording()).toBe(false);
  });

  it('announces when the practice clock runs out', () => {
    vi.useFakeTimers();
    render(<PracticeHud />);
    act(() => startPractice(config()));

    expect(screen.getByRole('timer')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('');
    act(() => {
      vi.advanceTimersByTime(61_000);
    });
    expect(screen.getByRole('status').textContent).toMatch(/Time is up/);
  });
});
