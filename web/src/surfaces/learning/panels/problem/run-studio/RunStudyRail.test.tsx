/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const notes = vi.hoisted(() => ({
  values: new Map<string, string>(),
  writes: vi.fn(),
}));
const noteAccess = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: true,
  pending: false,
  planUnresolved: false,
}));

vi.mock('@/store/persistence/notes', () => ({
  SCRATCH_PAD_ITEM_ID: 'my-scratch-pad',
  getItemNote: (itemId: string) => notes.values.get(itemId) ?? '',
  setItemNote: (itemId: string, body: string) => {
    notes.values.set(itemId, body);
    notes.writes(itemId, body);
  },
  subscribeItemNote: () => () => undefined,
  useNoteStaysOnDevice: () => false,
}));
vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({
    ...noteAccess,
    needsSignIn: false,
    requireAccount: () => true,
  }),
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({
    ...noteAccess,
    needsSignIn: false,
    requireAccount: () => true,
  }),
}));
vi.mock('@/surfaces/learning/learn/marks/ProblemSaveButton', () => ({
  ProblemSaveButton: () => null,
}));
vi.mock('@/surfaces/learning/learn/marks/ProblemTagsButton', () => ({
  ProblemTagsButton: () => null,
}));
vi.mock('@/surfaces/learning/learn/submissions/SubmissionHistoryPopover', () => ({
  SubmissionHistoryPopover: () => null,
}));
vi.mock('./OutlinePopover', () => ({ OutlinePopover: () => null }));
vi.mock('./RunHistoryPopover', () => ({ RunHistoryPopover: () => null }));

import { RunStudyRail } from './RunStudyRail';

function rail(itemId: string) {
  return (
    <RunStudyRail
      draft=""
      lang="go"
      onJump={() => undefined}
      history={[]}
      shapeOnlyCases={false}
      onClearHistory={() => undefined}
      itemId={itemId}
      onRestoreSubmission={() => undefined}
      showFocus={false}
      focusMode={false}
      onToggleFocusMode={() => undefined}
    />
  );
}

afterEach(() => {
  cleanup();
  notes.values.clear();
  notes.writes.mockReset();
  Object.assign(noteAccess, {
    canMark: true,
    canSave: true,
    savesToAccount: true,
    pending: false,
    planUnresolved: false,
  });
});

describe('RunStudyRail', () => {
  it('withholds a saved study note while the identity is unsettled', () => {
    notes.values.set('two-sum', 'Private study note');
    Object.assign(noteAccess, {
      canMark: false,
      canSave: false,
      savesToAccount: false,
      pending: true,
      planUnresolved: true,
    });
    render(rail('two-sum'));
    fireEvent.click(screen.getByRole('button', { name: 'Study notes' }));
    expect(screen.getByRole('status').textContent).toMatch(
      /until learning access can be verified/i,
    );
    expect(screen.queryByRole('textbox', { name: 'Study notes for this problem' })).toBeNull();
    expect(screen.queryByText('Private study note')).toBeNull();
  });

  it('closes study dialogs and loads the next problem’s note on navigation', () => {
    notes.values.set('two-sum', 'first note');
    notes.values.set('binary-search', 'second note');
    const view = render(rail('two-sum'));

    fireEvent.click(screen.getByRole('button', { name: 'Study notes' }));
    expect(
      (screen.getByRole('textbox', { name: 'Study notes for this problem' }) as HTMLTextAreaElement)
        .value,
    ).toBe('first note');

    view.rerender(rail('binary-search'));
    expect(screen.queryByRole('dialog', { name: 'Study notes' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Study notes' }));
    const area = screen.getByRole('textbox', {
      name: 'Study notes for this problem',
    }) as HTMLTextAreaElement;
    expect(area.value).toBe('second note');
    fireEvent.change(area, { target: { value: 'second note edited' } });
    expect(notes.writes).toHaveBeenCalledWith('binary-search', 'second note edited');
    expect(notes.values.get('two-sum')).toBe('first note');
  });

  it('renders the Scratchpad button and carries the shortcut label and expandable dock text', () => {
    render(rail('two-sum'));
    const scratchBtn = screen.getByRole('button', { name: /Open Scratchpad for two-sum/ });
    expect(scratchBtn).toBeTruthy();
    expect(scratchBtn.querySelector('.tal-run__dock-label')?.textContent).toBe('Scratchpad');
    const notesBtn = screen.getByRole('button', { name: 'Study notes' });
    expect(notesBtn.querySelector('.tal-run__dock-label')?.textContent).toBe('Notes');
  });
});
