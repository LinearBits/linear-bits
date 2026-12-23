/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  collab: { session: { sessionId: 'sess-1' as string | null } },
  end: vi.fn(),
  setOverlay: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => mocks.collab,
}));
vi.mock('./endInterviewFlow', () => ({ endInterviewToDebrief: mocks.end }));
vi.mock('./studioStore', () => ({
  useStudioField: (key: string) => (key === 'overlay' ? 'end' : undefined),
  setStudioOverlay: mocks.setOverlay,
}));
vi.mock('./StudioSessionProvider', () => ({
  useStudioSession: () => ({ questions: [], rubric: [], notes: '' }),
}));
vi.mock('./sessionTimeline', () => ({ useTimelineEventCount: () => 0 }));
vi.mock('./recording/audioRecorder', () => ({
  useRecorderStatus: () => 'idle',
  useRecorderTake: () => null,
}));
vi.mock('@/lib/analytics/engagement', () => ({ recordEngagement: vi.fn() }));
vi.mock('./overlays', () => ({
  ConsoleDialog: ({
    open,
    children,
    footer,
  }: {
    open: boolean;
    children: ReactNode;
    footer: ReactNode;
  }) =>
    open ? (
      <div role="dialog">
        {children}
        {footer}
      </div>
    ) : null,
}));

import { EndInterviewDialog } from './EndInterviewDialog';

beforeEach(() => {
  mocks.collab.session.sessionId = 'sess-1';
  mocks.end.mockReset();
  mocks.setOverlay.mockReset();
});
afterEach(cleanup);

describe('EndInterviewDialog', () => {
  it('recovers from a throw in the end flow instead of sticking on "Ending…"', async () => {
    mocks.end.mockRejectedValue(new Error('recorder blew up'));
    render(<EndInterviewDialog />);
    fireEvent.click(screen.getByTestId('studio-end-confirm'));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(screen.getByTestId('studio-end-confirm').textContent).toContain('End & debrief');
    fireEvent.click(screen.getByText('Keep going'));
    expect(mocks.setOverlay).toHaveBeenCalledWith(null, expect.anything());
  });

  it('warns that an unsaved interview lives only in this tab', () => {
    mocks.collab.session.sessionId = null;
    render(<EndInterviewDialog />);
    expect(screen.getByRole('note').textContent).toMatch(/isn’t saved/);
    expect(screen.queryByText(/Past interviews list/)).toBeNull();
  });
});
