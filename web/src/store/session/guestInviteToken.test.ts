/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  bindGuestInviteRoom,
  clearGuestInviteToken,
  getGuestInviteToken,
  inviteTokenForLink,
  latchGuestInviteToken,
} from './guestInviteToken';

afterEach(() => {
  clearGuestInviteToken();
  vi.restoreAllMocks();
});

describe('guest invite token', () => {
  it('survives a page reload in the same tab, because the module state does not', async () => {
    latchGuestInviteToken('invite-abc');
    expect(window.sessionStorage.getItem(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_TOKEN)).toBe(
      'invite-abc',
    );

    // A reload reruns the module with empty memory but the same tab storage.
    vi.resetModules();
    const reloaded = await import('./guestInviteToken');
    expect(reloaded.getGuestInviteToken()).toBe('invite-abc');
  });

  it('is forgotten from memory and storage when the guest leaves', async () => {
    latchGuestInviteToken('invite-abc');
    clearGuestInviteToken();
    expect(getGuestInviteToken()).toBeNull();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_TOKEN)).toBeNull();

    vi.resetModules();
    const reloaded = await import('./guestInviteToken');
    expect(reloaded.getGuestInviteToken()).toBeNull();
  });

  it('keeps working in memory when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    latchGuestInviteToken('invite-abc');
    expect(getGuestInviteToken()).toBe('invite-abc');
    clearGuestInviteToken();
    expect(getGuestInviteToken()).toBeNull();
  });

  it('keeps a latched invite off a collab room link, but not off its own', () => {
    latchGuestInviteToken('invite-abc');
    expect(inviteTokenForLink({ sessionKind: 'collab' })).toBeNull();
    expect(inviteTokenForLink({ sessionKind: 'collab', guestToken: 'own' })).toBe('own');
    expect(inviteTokenForLink({ sessionKind: 'interview' })).toBe('invite-abc');
    expect(inviteTokenForLink(null)).toBe('invite-abc');
  });

  // A token-less invite and a copied board URL are plain room links: the invite
  // this tab held before must not probe or seat them as the old interview.
  it('keeps a latched invite to the room it opened on a plain room link', () => {
    latchGuestInviteToken('invite-abc');
    expect(inviteTokenForLink({ room: 'ABCD' })).toBeNull();
    bindGuestInviteRoom('abcd');
    expect(inviteTokenForLink({ room: 'ABCD' })).toBe('invite-abc');
    expect(inviteTokenForLink({ room: 'WXYZ' })).toBeNull();
    expect(inviteTokenForLink({ room: 'WXYZ' }, 'ABCD')).toBe('invite-abc');
    // An interview link keeps it whatever room it names: the server's room wins.
    expect(inviteTokenForLink({ room: 'WXYZ', sessionKind: 'interview' })).toBe('invite-abc');
    expect(window.sessionStorage.getItem(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_ROOM)).toBe('ABCD');
  });

  it('forgets the bound room with the token, and when another invite is latched', () => {
    latchGuestInviteToken('invite-abc');
    bindGuestInviteRoom('ABCD');
    latchGuestInviteToken('invite-new');
    expect(inviteTokenForLink({ room: 'ABCD' })).toBeNull();
    bindGuestInviteRoom('ABCD');
    clearGuestInviteToken();
    expect(window.sessionStorage.getItem(STORAGE_KEYS.INTERVIEW_GUEST_INVITE_ROOM)).toBeNull();
  });
});
