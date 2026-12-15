/**
 * @vitest-environment happy-dom
 */
import { renderHook } from '@testing-library/react';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { useInterviewInviteUrl } from './useInterviewInviteUrl';
import { shareStateFromSearchParams } from '@/store/navigation/shareState';

const mocks = vi.hoisted(() => ({
  room: 'ABCD' as string | null,
  session: {
    kind: 'interview' as 'interview' | 'collab' | 'solo',
    guestToken: undefined as string | undefined,
  },
}));

vi.mock('@/surfaces/collaboration/collab/CanvasCollabProvider', () => ({
  useCanvasCollab: () => ({ room: mocks.room, session: mocks.session }),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({ activeItemId: 'item-1' }),
}));

function urlToShare(url: string) {
  const query = url.includes('?') ? (url.slice(url.indexOf('?')).split('#')[0] ?? '') : '';
  return shareStateFromSearchParams(query);
}

describe('useInterviewInviteUrl', () => {
  const original = globalThis.location;
  beforeEach(() => {
    // @ts-expect-error mocking location
    globalThis.location = { origin: 'https://test.app', pathname: '/', hash: '', search: '' };
    mocks.room = 'ABCD';
    mocks.session = { kind: 'interview', guestToken: undefined };
  });
  afterAll(() => {
    globalThis.location = original;
  });

  it('embeds durable interview markers when a guest token exists', () => {
    mocks.session = { kind: 'interview', guestToken: 'tok123' };
    const { result } = renderHook(() => useInterviewInviteUrl());
    const share = urlToShare(result.current);
    expect(share?.sessionKind).toBe('interview');
    expect(result.current).toContain('#guestToken=tok123');
    expect(result.current).not.toMatch(/[?&](?:theme|palette|themePreset|dir)=/);
  });

  it('omits the interview session-kind marker without a guest token (degraded backend)', () => {
    mocks.session = { kind: 'interview', guestToken: undefined };
    const { result } = renderHook(() => useInterviewInviteUrl());
    const share = urlToShare(result.current);
    // No durable-interview marker: a guest opening this link auto-joins by
    // plain room code instead of hitting useInterviewGuestGate's hard
    // guestToken requirement and being told the session is "closed".
    expect(share?.sessionKind).not.toBe('interview');
    expect(result.current).not.toContain('guestToken');
    expect(share?.room).toBe('ABCD');
  });

  it('invites to a collab room by plain room code, on the board page', () => {
    mocks.session = { kind: 'collab', guestToken: undefined };
    const { result } = renderHook(() => useInterviewInviteUrl());
    const share = urlToShare(result.current);
    expect(share?.room).toBe('ABCD');
    expect(share?.sessionKind).toBe('collab');
    expect(result.current).not.toContain('guestToken');
  });

  it('has no link for a solo board', () => {
    mocks.session = { kind: 'solo', guestToken: undefined };
    const { result } = renderHook(() => useInterviewInviteUrl());
    expect(result.current).toBe('');
  });
});
