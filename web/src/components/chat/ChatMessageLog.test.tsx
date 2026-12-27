// @vitest-environment happy-dom

import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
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

  it('opens at the newest message, and leaves a reader who scrolled up where they are', () => {
    const size = (name: 'scrollHeight' | 'clientHeight', value: number) =>
      vi.spyOn(HTMLElement.prototype, name, 'get').mockReturnValue(value);
    size('clientHeight', 100);
    size('scrollHeight', 1000);
    const message = (id: string, authorKey = 'sam') => ({
      id,
      fromId: 'c1',
      authorKey,
      name: 'Sam',
      text: id,
    });
    const log = createRef<HTMLDivElement>();
    const view = render(
      <ChatMessageLog logRef={log} selfId="me" messages={[message('m1'), message('m2')]} />,
    );
    expect(log.current!.scrollTop).toBe(1000);

    // A capped history drops its oldest line, so the count does not change.
    log.current!.scrollTop = 0;
    view.rerender(
      <ChatMessageLog logRef={log} selfId="me" messages={[message('m2'), message('m3')]} />,
    );
    expect(log.current!.scrollTop).toBe(1000);

    log.current!.scrollTop = 200;
    fireEvent.scroll(log.current!);
    view.rerender(
      <ChatMessageLog logRef={log} selfId="me" messages={[message('m3'), message('m4')]} />,
    );
    expect(log.current!.scrollTop).toBe(200);

    view.rerender(
      <ChatMessageLog logRef={log} selfId="me" messages={[message('m4'), message('m5', 'me')]} />,
    );
    expect(log.current!.scrollTop).toBe(1000);
    vi.restoreAllMocks();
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
