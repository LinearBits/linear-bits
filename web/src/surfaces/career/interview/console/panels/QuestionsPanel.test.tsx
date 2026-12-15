/**
 * @vitest-environment happy-dom
 */
import type { ComponentType } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resetConsoleConfig, setFeatureEnabled } from '../consoleConfig';
import { serializeNotes } from '../logic/noteEntries';
import { QuestionsBody } from './QuestionsPanel';

const mocks = vi.hoisted(() => ({
  questions: [] as { id: string; text: string; category: string; asked: boolean }[],
  notes: '',
  getAnalysisProvider: vi.fn(() => ({ suggestFollowUps: () => [] })),
}));

vi.mock('../../useSendToBoard', () => ({
  useSendToBoard: () => ({
    sendQuestion: () => true,
    pushQuestion: () => ({ added: 1, message: 'Added 1 card' }),
    canSend: true,
  }),
}));

vi.mock('../StudioSessionProvider', () => {
  const session = () => ({
    questions: mocks.questions,
    notes: mocks.notes,
    saveStatus: 'idle',
    patch: vi.fn(),
  });
  return {
    useStudioSession: session,
    useStudioSessionMeta: session,
    useStudioSessionData: session,
    useStudioSessionActions: session,
    useStudioSaveStatus: () => 'idle',
  };
});

vi.mock('../hostPanel', () => ({
  SaveStatusChip: () => null,
  hostPanel: (_title: string, Body: ComponentType) => Body,
}));

vi.mock('../analysis/analysisProvider', () => ({
  getAnalysisProvider: mocks.getAnalysisProvider,
  DEFAULT_ANALYSIS_PROVIDER_ID: 'deterministic',
}));

beforeEach(() => {
  resetConsoleConfig();
  mocks.getAnalysisProvider.mockClear();
  mocks.questions = [{ id: 'q1', text: 'Explain recursion', category: 'technical', asked: false }];
  mocks.notes = serializeNotes(
    [{ id: 'n1', at: 65, questionId: 'q1', tag: 'strength', text: 'Nailed it' }],
    '',
  );
});

describe('QuestionsBody note threads', () => {
  it('badges a question with its linked note count and expands the thread', () => {
    render(<QuestionsBody />);
    const badge = screen.getByRole('button', { name: '1 linked note' });
    expect(badge).toBeTruthy();
    expect(screen.queryByText('Nailed it')).toBeNull();

    fireEvent.click(badge);
    expect(screen.getByText('Nailed it')).toBeTruthy();
    expect(screen.getByText(/1:05/)).toBeTruthy();
  });

  it('shows no note badge when noteThreads is off', () => {
    setFeatureEnabled('noteThreads', false);
    render(<QuestionsBody />);
    expect(screen.queryByRole('button', { name: '1 linked note' })).toBeNull();
  });

  it('passes the configured analysis engine id to follow-up suggestions (G29)', () => {
    render(<QuestionsBody />);
    fireEvent.click(screen.getByRole('button', { name: 'Follow-up ideas' }));
    expect(mocks.getAnalysisProvider).toHaveBeenCalledWith('deterministic');
  });
});

describe('QuestionsBody category selects', () => {
  it('names the library filter and the composer distinctly', () => {
    render(<QuestionsBody />);
    expect(screen.getByRole('combobox', { name: 'Category for new question' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Question library/ }));
    expect(
      screen.getByRole('combobox', { name: 'Filter question library by category' }),
    ).toBeTruthy();
  });
});
