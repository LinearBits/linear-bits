/**
 * @vitest-environment happy-dom
 *
 * `patch` mirrors each edit into the studio launch config, which flows straight
 * back into the provider as a new object. The re-seed effect used to take that
 * echo for a fresh launch and reset `recommendation` after every rubric save —
 * and the next score edit then PATCHed the '' to the server.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildInterviewLaunchConfig,
  defaultInterviewPrepDraft,
} from '@/lib/interview/interviewLaunch';
import { StudioSessionProvider, useStudioSession } from './StudioSessionProvider';
import { setStudioLaunchConfig } from './studioStore';

vi.mock('@/platform/api/interviewApi', () => ({
  getInterviewSession: vi.fn(),
  saveInterviewSessionPatch: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({ room: null, isHost: false, isCollaborating: false, session: {} }),
}));

vi.mock('./sessionTimeline', () => ({
  hydrateTimeline: vi.fn(),
  serializeTimeline: () => [],
  subscribeTimeline: () => () => undefined,
}));

vi.mock('@/store/interview/debriefSession', () => ({
  retainDebriefSession: vi.fn(),
  useDebriefSessionId: () => null,
}));

function Harness() {
  const { patch, recommendation, notes, rubric } = useStudioSession();
  return (
    <button
      tabIndex={0}
      type="button"
      data-rec={recommendation}
      data-notes={notes}
      onClick={() => patch({ rubric, recommendation: 'hire' })}
    >
      score
    </button>
  );
}

const button = () => screen.getByRole('button', { name: 'score' });

describe('StudioSessionProvider launch config', () => {
  const config = buildInterviewLaunchConfig(defaultInterviewPrepDraft());

  beforeEach(() => {
    setStudioLaunchConfig(config);
  });

  afterEach(() => {
    setStudioLaunchConfig(null);
  });

  it('keeps a rubric recommendation through the echo of its own save', () => {
    render(
      <StudioSessionProvider>
        <Harness />
      </StudioSessionProvider>,
    );

    fireEvent.click(button());

    expect(button().dataset.rec).toBe('hire');
  });

  it('still re-seeds from a launch config set from outside', () => {
    render(
      <StudioSessionProvider>
        <Harness />
      </StudioSessionProvider>,
    );
    fireEvent.click(button());

    act(() => {
      setStudioLaunchConfig({ ...config, notes: 'fresh launch notes' });
    });

    expect(button().dataset.rec).toBe('');
    expect(button().dataset.notes).toBe('fresh launch notes');
  });
});
