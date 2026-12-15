/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  collab: { isCollaborating: false, isHost: false, session: { kind: 'solo' } },
  fields: { debriefMode: true, practiceMode: false } as Record<string, boolean>,
  sessionId: null as string | null,
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => state.collab,
}));
vi.mock('./studioStore', () => ({ useStudioField: (key: string) => state.fields[key] }));
vi.mock('./StudioSessionProvider', () => ({
  useStudioSessionActions: () => ({ sessionId: state.sessionId }),
  useStudioSessionMeta: () => ({ loadError: false, hydrated: true, loading: false }),
}));

import { hostPanel } from './hostPanel';

const Panel = hostPanel('Scorecard', () => <p>panel body</p>);

beforeEach(() => {
  state.fields = { debriefMode: true, practiceMode: false };
  state.sessionId = null;
});
afterEach(cleanup);

describe('hostPanel gate', () => {
  it('keeps evaluation tools open in the debrief of an interview that never saved', () => {
    render(<Panel />);
    expect(screen.getByText('panel body')).toBeTruthy();
  });

  it('stays closed outside a room when there is no debrief', () => {
    state.fields = { debriefMode: false, practiceMode: false };
    render(<Panel />);
    expect(screen.queryByText('panel body')).toBeNull();
  });
});
