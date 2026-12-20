/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { LandingViewerState } from '@/shell/landing/useLandingViewerState';
import { InterviewPrepShowcase } from './InterviewPrepShowcase';

function viewerWith(overrides: Partial<LandingViewerState> = {}): LandingViewerState {
  return {
    canOpenPlans: true,
    canOpenInterviews: true,
    canOpenTech: true,
    canOpenDojo: true,
    canOpenCerts: false,
    canOpenJobs: false,
    ...overrides,
  } as LandingViewerState;
}

describe('InterviewPrepShowcase', () => {
  afterEach(cleanup);

  it('links only the interview tools the viewer can open', () => {
    render(<InterviewPrepShowcase viewer={viewerWith()} />);
    const tools = within(screen.getByRole('list', { name: 'Interview prep tools' }));
    expect(tools.getByRole('link', { name: /Company prep plans/ }).getAttribute('href')).toBe(
      '/learn/plans',
    );
    expect(tools.getByRole('link', { name: /Live mock interviews/ }).getAttribute('href')).toBe(
      '/interviews',
    );
    expect(tools.queryByRole('link', { name: /Verified credentials/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Start a mock interview/ }).getAttribute('href')).toBe(
      '/interviews',
    );
  });

  it('falls back to the plan CTA when mock interviews are unavailable', () => {
    render(<InterviewPrepShowcase viewer={viewerWith({ canOpenInterviews: false })} />);
    expect(
      screen.getByRole('link', { name: /Plan your interview loop/ }).getAttribute('href'),
    ).toBe('/learn/plans');
  });

  it('switches rounds with arrow keys and shows the finished scorecard while paused', () => {
    render(<InterviewPrepShowcase viewer={viewerWith()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pause mock interview demo' }));
    const coding = screen.getByRole('tab', { name: 'Coding, 45 minutes' });
    fireEvent.keyDown(coding, { key: 'ArrowRight' });
    const design = screen.getByRole('tab', { name: 'System design, 60 minutes' });
    expect(design.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(design);
    const panel = screen.getByRole('tabpanel');
    expect(panel.textContent).toContain('rate limiter');
    expect(panel.textContent).toContain('Signal · Strong hire');
  });
});
