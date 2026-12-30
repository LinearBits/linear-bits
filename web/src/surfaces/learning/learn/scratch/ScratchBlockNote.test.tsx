/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { setGuestScratchNote } from '@/store/persistence/multiScratchStore';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { ScratchBlockNote } from './ScratchBlockNote';

afterEach(cleanup);

async function editTiptapParagraph(textbox: HTMLElement, nextText: string) {
  await act(async () => {
    textbox.focus();
    const paragraph = textbox.querySelector('p') ?? textbox;
    paragraph.textContent = nextText;
    fireEvent.input(textbox);
    // Allow ProseMirror's MutationObserver microtask to emit `onUpdate`, still well before the 150ms debounce.
    await new Promise((resolve) => setTimeout(resolve, 10));
  });
}

describe('ScratchBlockNote', () => {
  it.each(['beforeunload', 'pagehide'])('persists the pending guest edit on %s', async (event) => {
    const onChange = vi.fn((json: string) => setGuestScratchNote('default-scratch-note', json));
    const key = STORAGE_KEYS.MULTI_SCRATCH_SCOPED('guest', 'store');
    const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'Before', props: {} }]);
    render(<ScratchBlockNote value={value} onChange={onChange} label="Scratch note" />);
    const textbox = await screen.findByRole('textbox', { name: 'Block notes editor textbox' });

    const edit = `Pending edit before ${event}`;
    await editTiptapParagraph(textbox, edit);
    expect(onChange).not.toHaveBeenCalled();
    expect(localStorage.getItem(key) ?? '').not.toContain(edit);
    fireEvent(window, new Event(event));

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(key)).toContain(edit);
  });

  it('saves the last keystrokes before the host reconciles a skipped pull on focus leave', async () => {
    const onChange = vi.fn();
    const onFocusLeave = vi.fn();
    const value = JSON.stringify([{ id: 'p1', type: 'paragraph', content: 'Before', props: {} }]);
    render(
      <>
        <ScratchBlockNote
          value={value}
          onChange={onChange}
          onFocusLeave={onFocusLeave}
          label="Scratch note"
        />
        <button tabIndex={0} type="button">
          Elsewhere
        </button>
      </>,
    );
    const textbox = await screen.findByRole('textbox', { name: 'Block notes editor textbox' });

    await editTiptapParagraph(textbox, 'Before, then mine');
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(textbox, { relatedTarget: screen.getByRole('button', { name: 'Elsewhere' }) });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(JSON.parse(onChange.mock.calls[0]![0])[0].content).toBe('Before, then mine');
    expect(onFocusLeave).toHaveBeenCalledTimes(1);
    expect(onChange.mock.invocationCallOrder[0]!).toBeLessThan(
      onFocusLeave.mock.invocationCallOrder[0]!,
    );
  });
});
