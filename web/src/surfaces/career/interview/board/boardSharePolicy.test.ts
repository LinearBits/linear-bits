/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import type { SessionMeta } from '@/lib/session/types';
import { writeSignedInHint } from '@/store/auth/signedInHint';
import { resetBoardLocalOwnerForTests, syncBoardLocalOwner } from './boardLocalOwner';
import type { IdeaBoardSnapshot, IdeaNote } from './ideaBoardDocument';
import {
  GUEST_ACCESS_OPTIONS,
  audienceSnapshot,
  boardSharePolicyOf,
  boardShareWithMode,
  commentPasteNotice,
  hiddenBoardTools,
  hostBoardShareOf,
  mergeBoardShareUpdate,
  readShareDefaults,
  refusedPasteCount,
  sameBoardShare,
  writeShareDefaults,
  type BoardSharePolicy,
} from './boardSharePolicy';

const ACCESS: BoardSharePolicy = {
  guestAccess: 'comment',
  presence: false,
  hideInterviewCards: true,
  hiddenTools: ['timer'],
};

beforeEach(() => localStorage.clear());

describe('board share mode', () => {
  it('announces a mode without dropping the access choices already on the wire', () => {
    const next = boardShareWithMode(ACCESS, 'workshop');
    expect(next).toMatchObject({ ...ACCESS, mode: 'workshop' });
    expect(sameBoardShare(next, next)).toBe(true);
    expect(sameBoardShare(undefined, next)).toBe(false);
  });

  it('keeps a published mode when a share-panel update does not mention one', () => {
    const published = boardShareWithMode(ACCESS, 'retro');
    const updated = mergeBoardShareUpdate(published, { ...ACCESS, guestAccess: 'edit' });
    expect(updated.guestAccess).toBe('edit');
    expect(updated.mode).toBe('retro');
  });

  it('never publishes or saves View: it goes out as Comment', () => {
    const published = boardShareWithMode(ACCESS, 'retro');
    expect(mergeBoardShareUpdate(published, { ...ACCESS, guestAccess: 'view' }).guestAccess).toBe(
      'comment',
    );
    expect(boardShareWithMode({ ...ACCESS, guestAccess: 'view' }, 'retro').guestAccess).toBe(
      'comment',
    );
    writeShareDefaults({ ...ACCESS, guestAccess: 'view' });
    expect(JSON.parse(localStorage.getItem('linear-pad:board-share-defaults')!).guestAccess).toBe(
      'comment',
    );
  });

  it('does not store the canvas mode as the default for the next room', () => {
    writeShareDefaults({ ...ACCESS, mode: 'study' });
    expect(readShareDefaults().mode).toBeUndefined();
    expect(readShareDefaults().guestAccess).toBe('comment');
  });

  it("keeps each account's defaults to itself on a shared browser", () => {
    const signIn = (account: string | null) => {
      writeSignedInHint(!!account, account ?? undefined);
      syncBoardLocalOwner();
    };
    try {
      signIn('alice');
      writeShareDefaults({ ...ACCESS, guestAccess: 'comment', presence: false });
      signIn('bob');
      expect(readShareDefaults().guestAccess).toBe('edit');
      expect(readShareDefaults().presence).toBe(true);
      signIn('alice');
      expect(readShareDefaults().guestAccess).toBe('comment');
      expect(readShareDefaults().presence).toBe(false);
    } finally {
      signIn(null);
      resetBoardLocalOwnerForTests();
    }
  });
});

describe('guest access', () => {
  const room = (
    kind: SessionMeta['kind'],
    patch: { locked?: boolean; share?: unknown } = {},
  ): SessionMeta =>
    ({
      kind,
      interviewRuntime: { locked: !!patch.locked, boardShare: patch.share ?? ACCESS },
    }) as unknown as SessionMeta;

  it('offers hosts Edit and Comment, and no View', () => {
    expect(GUEST_ACCESS_OPTIONS.map((option) => option.id)).toEqual(['edit', 'comment']);
  });

  it('is View while the board is locked, without rewriting the host’s choice', () => {
    expect(boardSharePolicyOf(room('interview', { locked: true })).guestAccess).toBe('view');
    expect(hostBoardShareOf(room('interview', { locked: true })).guestAccess).toBe('comment');
  });

  it('locks a collab room the same way', () => {
    expect(boardSharePolicyOf(room('collab', { locked: true })).guestAccess).toBe('view');
    expect(boardSharePolicyOf(room('collab')).guestAccess).toBe('comment');
  });

  it('is View for a spectator seat, whatever the host chose for guests', () => {
    const editing = room('collab', { share: { ...ACCESS, guestAccess: 'edit' } });
    expect(boardSharePolicyOf(editing, 'spectator').guestAccess).toBe('view');
    expect(boardSharePolicyOf(room('collab'), 'spectator').guestAccess).toBe('view');
    expect(boardSharePolicyOf(editing, 'player').guestAccess).toBe('edit');
  });

  it('reads a room published with View as Comment', () => {
    const viewing = { ...ACCESS, guestAccess: 'view' };
    expect(hostBoardShareOf(room('collab', { share: viewing })).guestAccess).toBe('comment');
    expect(boardSharePolicyOf(room('interview', { share: viewing })).guestAccess).toBe('comment');
  });

  it('reads saved defaults that say View as Comment', () => {
    localStorage.setItem(
      'linear-pad:board-share-defaults',
      JSON.stringify({ ...ACCESS, guestAccess: 'view' }),
    );
    expect(readShareDefaults().guestAccess).toBe('comment');
  });
});

describe('hidden tools in what a guest sees', () => {
  it('hides the card by the tool it renders, so an old card with no tool id does not show Polls', () => {
    const card = (id: string, meta: Record<string, string> = {}) =>
      ({ id, kind: 'tool', meta }) as unknown as IdeaNote;
    const shared = {
      notes: [card('legacy'), card('timer', { tool: 'timer' }), card('notes', { tool: 'notes' })],
      sections: [],
      links: [{ id: 'l1', source: 'legacy', target: 'notes' }],
    } as unknown as IdeaBoardSnapshot;
    const seen = audienceSnapshot(shared, { ...ACCESS, hiddenTools: ['polls', 'timer'] });
    expect(seen.notes.map((note) => note.id)).toEqual(['notes']);
    expect(seen.links).toEqual([]);
    expect([...hiddenBoardTools(null)]).toEqual([]);
  });
});

describe('pasting under comment access', () => {
  it('refuses only shared cards comment access may not add, and says how many landed', () => {
    const notes = [
      { kind: 'idea' as const, visibility: undefined },
      { kind: 'code' as const, visibility: undefined },
      { kind: 'tool' as const, visibility: 'private' as const },
    ];
    expect(refusedPasteCount('edit', notes)).toBe(0);
    expect(refusedPasteCount('comment', notes)).toBe(1);
    expect(commentPasteNotice(1, 3)).toBe(
      'Pasted 1 of 3 cards: comment access adds ideas, questions and decisions only',
    );
    expect(commentPasteNotice(0, 2)).toBe(
      'Comment access pastes ideas, questions and decisions only',
    );
  });
});
