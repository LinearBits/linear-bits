/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatComposer, ChatMessageLog, ReactionPicker } from './chat';

const messages = [
  { id: '1', fromId: 'a', name: 'Hana', text: 'Ready?' },
  { id: '2', fromId: 'b', name: 'Omar', text: 'Go!' },
];

describe('chat components', () => {
  afterEach(cleanup);

  it('sends with Enter, but not while an input method is still composing', () => {
    const onSubmit = vi.fn();
    render(<ChatComposer value="مرحبا" onChange={vi.fn()} onSubmit={onSubmit} />);
    const input = screen.getByRole('textbox', { name: 'Message…' });

    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(input.getAttribute('autocomplete')).toBe('off');
  });

  it('keeps Send disabled for a blank message', () => {
    render(<ChatComposer value="   " onChange={vi.fn()} onSubmit={vi.fn()} />);

    expect((screen.getByRole('button', { name: 'Send' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('shows the empty line, then each message with its author', () => {
    const { rerender } = render(<ChatMessageLog messages={[]} emptyMessage="Say hi" />);
    expect(screen.getByText('Say hi')).toBeTruthy();

    rerender(<ChatMessageLog messages={messages} selfId="a" variant="bubble" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('Hana')).toBeNull();
    expect(screen.getByText('Omar')).toBeTruthy();
  });

  it('sends the picked reaction and closes the picker', () => {
    const onPick = vi.fn();
    render(<ReactionPicker label="React" onPick={onPick} reactions={['👍', '🎉']} />);

    fireEvent.click(screen.getByRole('button', { name: 'React' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'React: 🎉' }));

    expect(onPick).toHaveBeenCalledWith('🎉');
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
