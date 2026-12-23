/**
 * @vitest-environment happy-dom
 */
import type { ComponentType } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { RubricCriterion } from '@/platform/api/interviewApi';
import { resetConsoleConfig } from '../consoleConfig';
import { RUBRIC_TEMPLATES } from '../logic/rubricTemplates';
import { RubricBody } from './RubricPanel';

const mocks = vi.hoisted(() => ({
  patch: vi.fn(),
  rubric: [] as unknown[],
  hydrated: true,
  loadError: false,
}));

vi.mock('../StudioSessionProvider', () => {
  const session = () => ({
    sessionId: null,
    hydrated: mocks.hydrated,
    loadError: mocks.loadError,
    rubric: mocks.rubric,
    recommendation: '',
    saveStatus: 'idle',
    patch: mocks.patch,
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
  SessionLoadBanner: () => null,
  hostPanel: (_title: string, Body: ComponentType) => Body,
}));

let runtime: AppRuntime;
const wrap = (ui: React.ReactElement) => <RuntimeProvider runtime={runtime}>{ui}</RuntimeProvider>;

beforeEach(() => {
  runtime = createTestRuntime();
  localStorage.clear();
  resetConsoleConfig(runtime);
  mocks.patch.mockReset();
  mocks.rubric = [];
  mocks.hydrated = true;
  mocks.loadError = false;
});

/** Open the template picture dropdown and choose a template by id. */
function pickTemplate(id: string) {
  const label = RUBRIC_TEMPLATES.find((template) => template.id === id)!.label;
  fireEvent.click(screen.getByRole('combobox', { name: 'Scorecard template' }));
  fireEvent.click(screen.getByRole('option', { name: new RegExp(`^${label}`) }));
}

describe('RubricBody', () => {
  it('derives the criteria preview from the currently selected template (G24)', () => {
    render(wrap(<RubricBody />));
    // Default 'balanced' template.
    expect(screen.getByText('Role Fit')).toBeTruthy();

    pickTemplate('system-design');

    // Preview follows the select without clicking Load.
    expect(screen.getByText('Requirements Clarification')).toBeTruthy();
    expect(screen.queryByText('Role Fit')).toBeNull();
    // Preview only — nothing saved until Load or a score edit.
    expect(mocks.patch).not.toHaveBeenCalled();
  });

  it('counts scored criteria against the criteria, not the stars', () => {
    mocks.rubric = [
      { id: 'c1', label: 'Coding', score: 4, comment: '' },
      { id: 'c2', label: 'Design', score: 0, comment: '' },
    ];
    render(<RubricBody />);
    expect(screen.getByText(/1\/2 scored/)).toBeTruthy();
  });

  it('keeps showing the saved rubric when one exists', () => {
    mocks.rubric = [{ id: 'c1', label: 'Custom Signal', score: 3, comment: '' }];
    render(<RubricBody />);
    pickTemplate('behavioral');
    expect(screen.getByText('Custom Signal')).toBeTruthy();
    expect(screen.queryByText('Ownership')).toBeNull();
  });

  it('shows no starrable criteria until the session has hydrated', () => {
    mocks.hydrated = false;
    render(<RubricBody />);
    // The template preview would otherwise invite a score that then persists
    // over the real, still-loading scorecard.
    expect(screen.queryByText('Role Fit')).toBeNull();
    expect(screen.queryAllByRole('button', { name: /: 1 of 5$/ })).toHaveLength(0);
    expect(screen.getByText('Loading scorecard…')).toBeTruthy();
  });

  it('names the failed read instead of pretending the scorecard is loading', () => {
    mocks.hydrated = false;
    mocks.loadError = true;
    render(<RubricBody />);
    expect(screen.getByText('Scorecard did not load — retry to edit.')).toBeTruthy();
  });

  it('loads the selected template into the saved rubric', () => {
    render(wrap(<RubricBody />));
    pickTemplate('behavioral');
    fireEvent.click(screen.getByRole('button', { name: /Load — replace criteria/ }));

    expect(mocks.patch).toHaveBeenCalledTimes(1);
    const [partial] = mocks.patch.mock.calls[0] as [{ rubric: RubricCriterion[] }];
    expect(partial.rubric.map((c) => c.label)).toContain('Ownership');
  });

  it('asks before Load replaces a scored rubric, and keeps it on cancel', async () => {
    mocks.rubric = [{ id: 'c1', label: 'Custom Signal', score: 3, comment: '' }];
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    render(<RubricBody />);
    fireEvent.click(screen.getByRole('button', { name: /Load — replace criteria/ }));
    await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
    expect(mocks.patch).not.toHaveBeenCalled();

    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: /Load — replace criteria/ }));
    await waitFor(() => expect(mocks.patch).toHaveBeenCalledTimes(1));
    vi.unstubAllGlobals();
  });

  it('loads over an unscored rubric without asking', () => {
    mocks.rubric = [{ id: 'c1', label: 'Custom Signal', score: 0, comment: '' }];
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    render(<RubricBody />);
    fireEvent.click(screen.getByRole('button', { name: /Load — replace criteria/ }));
    expect(confirm).not.toHaveBeenCalled();
    expect(mocks.patch).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });
});
