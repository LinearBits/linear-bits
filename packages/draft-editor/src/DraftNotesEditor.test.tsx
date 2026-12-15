/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { DraftNotesEditor, draftRawFromPlain, plainTextFromDraftRaw } from './index';

const undoButton = () => screen.getByRole('button', { name: '↺' });
const redoButton = () => screen.getByRole('button', { name: '↻' });

describe('DraftNotesEditor sync', () => {
  it('shows a note that is not a raw document as its text instead of an empty editor', () => {
    render(<DraftNotesEditor value="legacy plain note" onChange={() => {}} />);
    expect(screen.getByText('legacy plain note')).toBeTruthy();
  });

  it("keeps the undo history when a teammate's update arrives", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <DraftNotesEditor value={draftRawFromPlain('first draft')} onChange={onChange} />,
    );
    const remote = draftRawFromPlain('from teammate');
    rerender(<DraftNotesEditor value={remote} onChange={onChange} />);
    await screen.findByText('from teammate');
    // The toolbar reads the editor's state as of its last render.
    rerender(<DraftNotesEditor value={remote} onChange={(raw) => onChange(raw)} />);

    await waitFor(() => expect((undoButton() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(undoButton());
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(plainTextFromDraftRaw(onChange.mock.lastCall![0] as string)).toBe('first draft');
  });

  it('ignores a late echo of an earlier save of its own', async () => {
    const saves: string[] = [];
    const onChange = (raw: string) => saves.push(raw);
    const { rerender } = render(
      <DraftNotesEditor value={draftRawFromPlain('first draft')} onChange={onChange} />,
    );
    const remote = draftRawFromPlain('from teammate');
    rerender(<DraftNotesEditor value={remote} onChange={onChange} />);
    await screen.findByText('from teammate');
    rerender(<DraftNotesEditor value={remote} onChange={(raw) => onChange(raw)} />);

    await waitFor(() => expect((undoButton() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(undoButton());
    await waitFor(() => expect(saves).toHaveLength(1));
    rerender(<DraftNotesEditor value={remote} onChange={(raw) => onChange(raw)} />);
    await waitFor(() => expect((redoButton() as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(redoButton());
    await waitFor(() => expect(saves).toHaveLength(2));
    expect(plainTextFromDraftRaw(saves[1]!)).toBe('from teammate');

    // The host catches up late: the older save lands after the newer one.
    rerender(<DraftNotesEditor value={saves[0]!} onChange={onChange} />);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByText('from teammate')).toBeTruthy();
    expect(screen.queryByText('first draft')).toBeNull();
  });
});
