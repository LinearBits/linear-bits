/** @vitest-environment happy-dom */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({ isCollaborating: false }),
}));
vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ goHome: vi.fn() }),
}));
vi.mock('./consoleConfig', () => ({
  useFeatureEnabled: () => true,
  useConsoleConfig: () => ({ rubricTemplateId: '' }),
}));
vi.mock('./StudioSessionProvider', () => ({
  useStudioSessionActions: () => ({ sessionId: 's1', patch: vi.fn() }),
  useStudioSessionData: () => ({ rubric: [], questions: [], recommendation: '' }),
}));
vi.mock('./studioStore', () => ({
  useStudioField: () => true,
  exitPractice: vi.fn(),
}));
vi.mock('./SaveDebriefToJobDialog', () => ({
  SaveDebriefToJobDialog: () => null,
}));

import { DebriefSummaryBar } from './DebriefSummaryBar';

afterEach(cleanup);

describe('DebriefSummaryBar', () => {
  it('labels an unset recommendation as Undecided without fabricating a verdict', () => {
    render(<DebriefSummaryBar />);
    const select = screen.getByLabelText('Final recommendation') as HTMLSelectElement;
    expect(select.value).toBe('');
    expect(select.options[0]?.textContent).toBe('Undecided');
  });
});
