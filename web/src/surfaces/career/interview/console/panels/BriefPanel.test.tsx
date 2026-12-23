// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { BriefBody } from './BriefPanel';
import { __resetSoloTimerForTests, configureSoloTimer, startSoloTimer } from '../soloTimerStore';

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => {
  const collab = { isCollaborating: false, isHost: false, session: { kind: 'solo' }, players: [] };
  return { useCanvasCollab: () => collab, useCanvasCollabOptional: () => collab };
});

vi.mock('@/store/workspace', () => {
  const workspace = { canvasInterview: { start: vi.fn() }, mode: 'visualize', theme: 'dark' };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
    useWorkspaceCanvasInterview: () => workspace.canvasInterview,
  };
});

const session = vi.hoisted(() => ({ hydrated: true, patch: vi.fn() }));
vi.mock('../StudioSessionProvider', () => ({
  useStudioSessionData: () => ({ brief: null }),
  useStudioSessionMeta: () => session,
}));

let runtime: AppRuntime;
beforeEach(() => {
  runtime = createTestRuntime();
});

afterEach(() => {
  cleanup();
  __resetSoloTimerForTests(runtime);
  session.hydrated = true;
  session.patch.mockClear();
});

describe('BriefBody practice pacing', () => {
  it('reads the solo clock for the run of show when there is no room', () => {
    // Default agenda is 45 minutes; the solo clock is 44 minutes in.
    configureSoloTimer(45 * 60_000, runtime);
    startSoloTimer(Date.now() - 44 * 60_000, runtime);
    render(
      <RuntimeProvider runtime={runtime}>
        <BriefBody />
      </RuntimeProvider>,
    );
    expect(screen.getByText(/left in|Over by/)).toBeTruthy();
  });
});

describe('BriefBody layout', () => {
  it('keeps the run-of-show progress track from collapsing in the scrolling brief', () => {
    const { container } = render(<BriefBody />);
    const scroller = container.querySelector('.interview-brief');
    const fill = scroller?.querySelector<HTMLElement>('[style*="width"]');
    const track = fill?.parentElement;

    expect(scroller?.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['flex', 'min-h-0', 'flex-col', 'overflow-auto']),
    );
    expect(track?.className.split(/\s+/)).toEqual(
      expect.arrayContaining(['h-1', 'shrink-0', 'overflow-hidden']),
    );
  });
});

// Before the read lands the panel shows the default brief; an edit then sent
// every default key over the session's real brief.
describe('BriefBody before hydration', () => {
  it('holds the objective editor until the session is read back', () => {
    session.hydrated = false;
    render(<BriefBody />);
    const objective = screen.getByRole('textbox');
    expect(objective).toHaveProperty('disabled', true);
    fireEvent.change(objective, { target: { value: 'typed' } });
    expect(session.patch).not.toHaveBeenCalled();
  });

  it('edits the objective once hydrated', () => {
    render(<BriefBody />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'typed' } });
    expect(session.patch).toHaveBeenCalledWith({
      brief: expect.objectContaining({ objective: 'typed' }),
    });
  });

  it('saves only the edited field when the session has no brief yet', () => {
    render(<BriefBody />);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'typed' } });
    // The default agenda, focus and duration only fill the view.
    expect(session.patch).toHaveBeenCalledWith({ brief: { objective: 'typed' } });
  });
});
