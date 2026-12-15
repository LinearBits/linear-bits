// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ChatComposer } from './ChatComposer';

afterEach(cleanup);

function renderComposer(value = 'konnichiwa') {
  const onSubmit = vi.fn();
  render(<ChatComposer value={value} onChange={() => {}} onSubmit={onSubmit} />);
  return { input: screen.getByPlaceholderText('Message…'), onSubmit };
}

describe('ChatComposer', () => {
  it('sends on Enter', () => {
    const { input, onSubmit } = renderComposer();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('does not send when Enter confirms an IME candidate', () => {
    // The Enter that commits a composition belongs to the composition: sending on
    // it posted the half-written message to everyone in the room.
    const { input, onSubmit } = renderComposer('こんにち');
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not send on the committing Enter Safari reports after compositionend', () => {
    const { input, onSubmit } = renderComposer('こんにち');
    fireEvent.keyDown(input, { key: 'Enter', keyCode: 229, isComposing: false });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends the committed text on the next Enter', () => {
    const { input, onSubmit } = renderComposer('こんにちは');
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(input, { key: 'Enter', isComposing: false });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('does not send a blank message on Enter', () => {
    const { input, onSubmit } = renderComposer('   ');
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('ignores other keys', () => {
    const { input, onSubmit } = renderComposer();
    fireEvent.keyDown(input, { key: 'a' });
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows character counter when input reaches 75% of maxLength', () => {
    render(
      <ChatComposer
        value={'a'.repeat(18)}
        onChange={() => {}}
        onSubmit={() => {}}
        maxLength={20}
      />,
    );
    expect(screen.getByText('18/20')).toBeTruthy();
  });
});
