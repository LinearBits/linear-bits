// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { INTERVIEW_PANEL_BODIES } from './interviewPanelBodies';
import {
  BriefBody,
  InterviewBriefPanelBody,
  InterviewEvaluationPanelBody,
  InterviewRoomPanelBody,
  InterviewSessionPanelBody,
  InterviewTimelinePanelBody,
  InterviewScorecardPanelBody,
} from './interviewWidgets';

const { collabMock } = vi.hoisted(() => ({
  collabMock: {
    isCollaborating: false,
    isHost: false,
    session: { kind: 'solo' as const },
    players: [],
  },
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => collabMock,
  useCanvasCollabOptional: () => collabMock,
}));

vi.mock('@/store/workspace', () => {
  const workspace = {
    canvasInterview: { start: vi.fn() },
    mode: 'visualize',
    theme: 'dark',
    palette: 'default',
    themePreset: 'mint-saas',
    dir: 'LR',
  };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
    useWorkspaceCanvasInterview: () => workspace.canvasInterview,
  };
});

vi.mock('./useSendToBoard', () => ({
  useSendToBoard: () => ({
    canSend: false,
    sendQuestion: () => false,
    pushQuestion: () => ({
      added: 0,
      message: 'Only the host can add questions to the shared board',
    }),
  }),
}));

describe('interview host-op canvas panels', () => {
  it('routes new panel kinds to their bodies', () => {
    expect(INTERVIEW_PANEL_BODIES['interview-session']).toBe(InterviewSessionPanelBody);
    expect(INTERVIEW_PANEL_BODIES['interview-evaluation']).toBe(InterviewEvaluationPanelBody);
    expect(INTERVIEW_PANEL_BODIES['interview-room']).toBe(InterviewRoomPanelBody);
    expect(INTERVIEW_PANEL_BODIES['interview-brief']).toBe(InterviewBriefPanelBody);
    expect(INTERVIEW_PANEL_BODIES['interview-timeline']).toBe(InterviewTimelinePanelBody);
    expect(INTERVIEW_PANEL_BODIES['interview-scorecard']).toBe(InterviewScorecardPanelBody);
  });

  it('renders grouped session tabs before a live hosted session starts', () => {
    const html = renderToStaticMarkup(<InterviewSessionPanelBody />);
    expect(html).toContain('Room');
    expect(html).toContain('Brief');
    expect(html).toContain('Agenda');
    expect(html).toContain('Questions');
    expect(html).toContain('Notes');
    expect(html).toContain('Export');
    expect(html).toContain('Handoff');
    expect(html).toContain('Timeline');
    expect(html).not.toContain('Résumé');
    expect(html).toContain('0 events');
    expect(html).toContain('Room controls');
    expect(html).toContain('this tool unlocks for the host once the room is connected.');
  });

  it('renders grouped evaluation tabs', () => {
    const html = renderToStaticMarkup(<InterviewEvaluationPanelBody />);
    expect(html).toContain('Scorecard');
    expect(html).toContain('5 criteria');
    expect(html).toContain('Recap');
    expect(html).toContain('Draft');
    expect(html).toContain('this tool unlocks for the host once the room is connected.');
  });

  it('renders the interview brief and agenda body', () => {
    const html = renderToStaticMarkup(<BriefBody />);
    expect(html).toContain('Candidate not named');
    expect(html).toContain('Decision objective');
    expect(html).toContain('Run of show');
  });

  it('switches the live session panel to the brief body', () => {
    Object.assign(collabMock, {
      isCollaborating: true,
      isHost: true,
      session: { kind: 'interview' as const },
    });
    try {
      render(<InterviewSessionPanelBody />);
      fireEvent.click(screen.getByRole('tab', { name: 'Brief Agenda' }));
      expect(screen.getByText('Decision objective')).toBeTruthy();
      expect(screen.getByText('Run of show')).toBeTruthy();
    } finally {
      Object.assign(collabMock, {
        isCollaborating: false,
        isHost: false,
        session: { kind: 'solo' as const },
      });
    }
  });

  it('keeps timeline available as a canvas node without a hosted session', () => {
    const html = renderToStaticMarkup(<InterviewTimelinePanelBody />);
    expect(html).toContain('Timeline moments appear here');
  });
});
