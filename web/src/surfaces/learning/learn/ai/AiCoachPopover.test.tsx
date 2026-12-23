/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import type { Item } from '@/content/types';
import { AiCoachPopover } from './AiCoachPopover';

vi.mock('./AiCoachPanel', () => ({
  AiCoachPanel: function CoachStub({
    item,
    context,
    compact,
    inlineAnswer,
  }: {
    item: Item;
    context: string;
    compact?: boolean;
    inlineAnswer?: boolean;
  }) {
    const [note, setNote] = useState('');
    return (
      <div
        data-testid="coach"
        data-item-id={item.id}
        data-context={context}
        data-compact={compact}
        data-inline-answer={inlineAnswer}
      >
        <button tabIndex={0} type="button">
          Quiz me
        </button>
        <label>
          Note
          <input value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
        <details>
          <summary>More ways to learn</summary>
          <button tabIndex={0} type="button">
            Folded action
          </button>
        </details>
        <button tabIndex={0} type="button">
          Privacy
        </button>
      </div>
    );
  },
}));

const item = { id: 'two-pointers', title: 'Two pointers' } as Item;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function openPopover() {
  render(
    <div>
      <AiCoachPopover item={item} context="lesson" />
      <p>Lesson text</p>
    </div>,
  );
  const trigger = screen.getByRole('button', { name: 'Ask AI Coach' });
  fireEvent.click(trigger);
  return trigger;
}

describe('AiCoachPopover', () => {
  it('mounts the compact coach on first open, in a labelled dialog', () => {
    render(<AiCoachPopover item={item} context="lesson" />);
    const trigger = screen.getByRole('button', { name: 'Ask AI Coach' });
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('coach')).toBeNull();

    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'AI Coach' });
    const coach = screen.getByTestId('coach');
    expect(dialog.contains(coach)).toBe(true);
    expect(coach.dataset).toMatchObject({
      itemId: 'two-pointers',
      context: 'lesson',
      compact: 'true',
      inlineAnswer: 'true',
    });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(dialog);
    // Arrow keys inside the coach must not page the catalog behind it.
    expect(dialog.hasAttribute('data-pager-keys-off')).toBe(true);
  });

  it('keeps the coach and what the learner typed across close and reopen', () => {
    const trigger = openPopover();
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'my invariant' } });

    fireEvent.click(trigger);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByTestId('coach')).toBeTruthy();

    fireEvent.click(trigger);
    expect((screen.getByLabelText('Note') as HTMLInputElement).value).toBe('my invariant');
  });

  it('stays open for a press inside and closes on an outside press', () => {
    openPopover();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Quiz me' }));
    expect(screen.getByRole('dialog', { name: 'AI Coach' })).toBeTruthy();

    fireEvent.pointerDown(screen.getByText('Lesson text'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes with Escape and hands focus back to the trigger', () => {
    const trigger = openPopover();
    fireEvent.keyDown(screen.getByRole('button', { name: 'Quiz me' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('returns Tab past either edge to the trigger, skipping folded controls', () => {
    const trigger = openPopover();
    const last = screen.getByRole('button', { name: 'Privacy' });
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    const first = screen.getByRole('button', { name: 'Quiz me' });
    first.focus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    // A Tab between inner controls stays in the panel.
    fireEvent.click(trigger);
    const middle = screen.getByLabelText('Note');
    middle.focus();
    fireEvent.keyDown(middle, { key: 'Tab' });
    expect(screen.getByRole('dialog', { name: 'AI Coach' })).toBeTruthy();
  });

  it('closes when focus leaves for the page', () => {
    openPopover();
    const outside = document.createElement('button');
    document.body.append(outside);
    fireEvent.blur(screen.getByRole('button', { name: 'Quiz me' }), { relatedTarget: outside });
    expect(screen.queryByRole('dialog')).toBeNull();
    outside.remove();
  });

  it('closes once the trigger scrolls out of view', () => {
    let report: ((entries: Array<{ isIntersecting: boolean }>) => void) | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof report) {
          report = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    openPopover();
    act(() => report?.([{ isIntersecting: true }]));
    expect(screen.getByRole('dialog', { name: 'AI Coach' })).toBeTruthy();
    act(() => report?.([{ isIntersecting: false }]));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
