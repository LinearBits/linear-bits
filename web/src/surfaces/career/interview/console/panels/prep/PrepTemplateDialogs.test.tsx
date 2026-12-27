/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { ToastContext } from '@linearbits/shared/ui/toast';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
import {
  __resetPrepStoreForTests,
  getPrepConfig,
  getPrepDraft,
  isAgendaDetached,
  updatePrepDraft,
} from '@/store/interview/prepDraftStore';
import { AgendaSection } from './PrepAgendaPanel';
import { PrepBriefBody } from './PrepBriefPanel';

const push = vi.fn();
const show = (ui: ReactNode) =>
  render(<ToastContext.Provider value={{ push }}>{ui}</ToastContext.Provider>);
const undo = () => act(() => push.mock.calls.at(-1)![2].onClick());

afterEach(() => {
  act(() => __resetPrepStoreForTests());
  localStorage.clear();
  resetTemplateLibrariesForTests();
  push.mockReset();
});

describe('objective templates', () => {
  it('fills from the brief, asks for the rest, and gives a written objective back', async () => {
    updatePrepDraft('candidate', 'Priya Shah');
    updatePrepDraft('role', 'Data engineer');
    updatePrepDraft('objective', 'My own words');
    show(<PrepBriefBody />);
    fireEvent.click(screen.getByRole('button', { name: 'Templates' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Settle one skill' }));

    // The skill is still a gap: using it now points at the field instead.
    fireEvent.click(screen.getByRole('button', { name: 'Use objective' }));
    expect(getPrepDraft().objective).toBe('My own words');
    fireEvent.change(screen.getByLabelText('Skill in question'), {
      target: { value: 'leading without authority' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Use objective' }));
    expect(getPrepDraft().objective).toBe(
      'Find out if Priya Shah is strong enough at leading without authority for the Data engineer role. Leave the other areas to the rounds that already covered them.',
    );
    undo();
    expect(getPrepDraft().objective).toBe('My own words');
  });

  it('turns the candidate’s name into a variable when the objective is saved', async () => {
    updatePrepDraft('candidate', 'Priya Shah');
    updatePrepDraft('objective', 'Decide if Priya Shah can run the on-call rota.');
    show(<PrepBriefBody />);
    fireEvent.click(screen.getByRole('button', { name: 'Save as template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Save as template' });
    fireEvent.change(within(dialog).getByRole('textbox', { name: /^Name/ }), {
      target: { value: 'On-call ready' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: /^Turn Priya Shah into/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: /^Save/ }));
    await act(async () => undefined);
    const [saved] = templateLibrary('learn', 'interview-objectives').getState().items;
    expect(saved).toMatchObject({
      title: 'On-call ready',
      payload: { objective: 'Decide if {{candidate}} can run the on-call rota.' },
    });
  });
});

describe('run-of-show templates', () => {
  it('opens with a saved plan whose section has no name', async () => {
    templateLibrary('learn', 'interview-agendas').save({
      title: 'From a file',
      payload: { items: [{ minutes: 5 }, { label: 'Wrap up', minutes: 5, detail: '' }] },
    });
    show(<AgendaSection />);
    fireEvent.click(screen.getByRole('button', { name: 'Templates' }));
    const card = await screen.findByRole('button', { name: 'From a file' });
    expect(within(card).getByText('Wrap up')).toBeTruthy();
  });

  it('sets the sections, and Undo goes back to the automatic ones', async () => {
    show(<AgendaSection />);
    const automatic = getPrepConfig().brief.agenda.map((item) => item.label);
    fireEvent.click(screen.getByRole('button', { name: 'Templates' }));
    fireEvent.click(await screen.findByRole('button', { name: 'One problem, done well' }));
    expect(isAgendaDetached()).toBe(true);
    expect(getPrepConfig().brief.agenda.map((item) => [item.label, item.minutes])).toEqual([
      ['Hello and plan', 4],
      ['Understand the problem', 7],
      ['Write the solution', 22],
      ['Test and improve', 7],
      ['Their questions', 5],
    ]);
    expect(getPrepConfig().brief.durationMinutes).toBe(45);
    expect(screen.getByText('They restate it and ask for limits and edge cases')).toBeTruthy();
    undo();
    expect(isAgendaDetached()).toBe(false);
    expect(getPrepConfig().brief.agenda.map((item) => item.label)).toEqual(automatic);
  });
});
