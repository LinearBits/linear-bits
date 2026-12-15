/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IDEA_BOARD_INBOX_KEY,
  addToIdeaBoard,
  registerIdeaBoardReceiver,
  sanitizeEntityRef,
  takeIdeaBoardInbox,
} from './ideaBoardInbox';

beforeEach(() => localStorage.clear());
afterEach(() => localStorage.clear());

describe('ideaBoardInbox', () => {
  it('hands the request to an open board in this tab before anything else', () => {
    const receiver = vi.fn(() => true);
    const unregister = registerIdeaBoardReceiver(receiver);
    const open = vi.spyOn(window, 'open');
    expect(addToIdeaBoard({ kind: 'app', type: 'article', id: 'loci-method' })).toBe('placed');
    expect(receiver).toHaveBeenCalledWith({
      kind: 'app',
      type: 'article',
      id: 'loci-method',
      title: undefined,
    });
    expect(open).not.toHaveBeenCalled();
    expect(localStorage.getItem(IDEA_BOARD_INBOX_KEY)).toBeNull();
    unregister();
  });

  it('queues the request and opens the board when none is open', () => {
    const opened = { opener: window } as unknown as Window;
    const open = vi.spyOn(window, 'open').mockReturnValue(opened);
    expect(addToIdeaBoard({ kind: 'problem', id: 'two-sum', title: 'Two Sum' })).toBe('opening');
    expect(open).toHaveBeenCalledWith(expect.stringMatching(/\/interview\?view=ideas$/), '_blank');
    expect(opened.opener).toBeNull();
    expect(takeIdeaBoardInbox()).toEqual([{ kind: 'problem', id: 'two-sum', title: 'Two Sum' }]);
    expect(takeIdeaBoardInbox()).toEqual([]);
  });

  it('a board that declines (read-only) leaves the request for the inbox', () => {
    const unregister = registerIdeaBoardReceiver(() => false);
    vi.spyOn(window, 'open').mockReturnValue({} as Window);
    expect(addToIdeaBoard({ kind: 'room', id: 'two-pointers', palaceId: 'house' })).toBe('opening');
    expect(takeIdeaBoardInbox()).toHaveLength(1);
    unregister();
  });

  it('drops stale, malformed and hostile entries read back from storage', () => {
    localStorage.setItem(
      IDEA_BOARD_INBOX_KEY,
      JSON.stringify([
        { ref: { kind: 'problem', id: 'fresh' }, at: Date.now() },
        { ref: { kind: 'problem', id: 'old' }, at: Date.now() - 2 * 24 * 60 * 60 * 1000 },
        { ref: { kind: 'app', type: 'Bad Type', id: 'x' }, at: Date.now() },
        { ref: { kind: 'problem', id: '"><img>' }, at: Date.now() },
        'garbage',
      ]),
    );
    expect(takeIdeaBoardInbox()).toEqual([{ kind: 'problem', id: 'fresh', title: undefined }]);
  });

  it('keeps animation refs with a safe variant id and drops an unsafe one', () => {
    expect(
      sanitizeEntityRef({ kind: 'animation', id: 'two-sum', animationId: 'two-sum-sorted' }),
    ).toEqual({
      kind: 'animation',
      id: 'two-sum',
      animationId: 'two-sum-sorted',
      title: undefined,
    });
    expect(sanitizeEntityRef({ kind: 'animation', id: 'two-sum', animationId: 'bad id' })).toEqual({
      kind: 'animation',
      id: 'two-sum',
      animationId: undefined,
      title: undefined,
    });
  });

  it('sanitizes refs: titles are trimmed and capped, unknown kinds refused', () => {
    expect(
      sanitizeEntityRef({ kind: 'problem', id: 'a', title: `  ${'x'.repeat(300)}` })?.title,
    ).toHaveLength(100);
    expect(sanitizeEntityRef({ kind: 'video', id: 'a' })).toBeNull();
    expect(sanitizeEntityRef(null)).toBeNull();
  });
});
