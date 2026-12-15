// @vitest-environment happy-dom

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChatMessageLog } from './ChatMessageLog';

describe('ChatMessageLog', () => {
  it('keeps your own messages on your side after a reconnect changes the connection id', () => {
    render(
      <ChatMessageLog
        variant="bubble"
        selfId="pid-me"
        messages={[
          { id: 'm1', fromId: 'c1', authorKey: 'pid-me', name: 'Me', text: 'before the blip' },
          { id: 'm2', fromId: 'c7', authorKey: 'pid-me', name: 'Me', text: 'after the blip' },
          { id: 'm3', fromId: 'c1', authorKey: 'pid-other', name: 'Sam', text: 'recycled id' },
        ]}
      />,
    );
    const own = (text: string) =>
      screen.getByText(text).closest('li')?.classList.contains('chat-message-log__item--self');
    expect(own('before the blip')).toBe(true);
    expect(own('after the blip')).toBe(true);
    expect(own('recycled id')).toBe(false);
  });

  it('falls back to the connection id for messages without an author key', () => {
    render(
      <ChatMessageLog
        variant="bubble"
        selfId="c1"
        messages={[{ id: 'm1', fromId: 'c1', name: 'Me', text: 'legacy' }]}
      />,
    );
    expect(
      screen.getByText('legacy').closest('li')?.classList.contains('chat-message-log__item--self'),
    ).toBe(true);
  });

  it('never marks a message as yours when there is no viewer id', () => {
    render(
      <ChatMessageLog
        variant="bubble"
        selfId={undefined}
        messages={[{ id: 'm1', fromId: 'c1', name: 'Sam', text: 'hello' }]}
      />,
    );
    expect(
      screen.getByText('hello').closest('li')?.classList.contains('chat-message-log__item--self'),
    ).toBe(false);
  });
});
