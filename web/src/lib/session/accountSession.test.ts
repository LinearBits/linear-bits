import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  currentAccountSession,
  publishAccountSession,
  resetAccountSessionForTests,
  subscribeAccountSession,
} from './accountSession';

const guest = (id: string) => ({ id, anonymous: true });
const user = (id: string) => ({ id, anonymous: false });
const nobody = { id: null, anonymous: true };

describe('accountSession', () => {
  beforeEach(() => {
    resetAccountSessionForTests();
  });

  it('starts as a signed-out visitor with a live signal', () => {
    const session = currentAccountSession();
    expect(session).toMatchObject({
      identity: 'anon',
      accountId: null,
      identityEpoch: 0,
      departureCount: 0,
    });
    expect(session.signal.aborted).toBe(false);
  });

  it('adopts a first sign-in without counting a departure', () => {
    publishAccountSession(user('a'));
    expect(currentAccountSession()).toMatchObject({
      identity: 'user:a',
      accountId: 'a',
      identityEpoch: 1,
      departureCount: 0,
    });
  });

  it('keeps guest work across guest -> account: the identity moves, nobody departed', () => {
    publishAccountSession(guest('g'));
    expect(currentAccountSession()).toMatchObject({
      identity: 'guest:g',
      accountId: null,
      identityEpoch: 1,
      departureCount: 0,
    });
    publishAccountSession(user('a'));
    expect(currentAccountSession()).toMatchObject({
      identity: 'user:a',
      accountId: 'a',
      identityEpoch: 2,
      departureCount: 0,
    });
  });

  it('ignores a re-read of the same account', () => {
    publishAccountSession(user('a'));
    const before = currentAccountSession();
    const listener = vi.fn();
    subscribeAccountSession(listener);

    publishAccountSession(user('a'));
    publishAccountSession(user('a'));

    expect(currentAccountSession()).toBe(before);
    expect(before.signal.aborted).toBe(false);
    expect(listener).not.toHaveBeenCalled();
  });

  it('ignores a re-read of the same guest and of nobody', () => {
    const initial = currentAccountSession();
    publishAccountSession(nobody);
    publishAccountSession({ id: '', anonymous: false });
    expect(currentAccountSession()).toBe(initial);

    publishAccountSession(guest('g'));
    const asGuest = currentAccountSession();
    publishAccountSession(guest('g'));
    expect(currentAccountSession()).toBe(asGuest);
  });

  it('counts a departure when another account replaces the signed-in one', () => {
    publishAccountSession(user('a'));
    publishAccountSession(user('b'));
    expect(currentAccountSession()).toMatchObject({
      identity: 'user:b',
      accountId: 'b',
      identityEpoch: 2,
      departureCount: 1,
    });
  });

  it('counts a departure on sign-out', () => {
    publishAccountSession(user('a'));
    publishAccountSession(nobody);
    expect(currentAccountSession()).toMatchObject({
      identity: 'anon',
      accountId: null,
      identityEpoch: 2,
      departureCount: 1,
    });
  });

  it('counts a departure when a guest replaces the signed-in account', () => {
    publishAccountSession(user('a'));
    publishAccountSession(guest('g'));
    expect(currentAccountSession()).toMatchObject({
      identity: 'guest:g',
      accountId: null,
      departureCount: 1,
    });
  });

  it('counts a departure when the same profile id turns anonymous', () => {
    publishAccountSession(user('a'));
    publishAccountSession(guest('a'));
    expect(currentAccountSession()).toMatchObject({ accountId: null, departureCount: 1 });
  });

  it('does not count one guest replacing another', () => {
    publishAccountSession(guest('g1'));
    publishAccountSession(guest('g2'));
    expect(currentAccountSession()).toMatchObject({
      identity: 'guest:g2',
      identityEpoch: 2,
      departureCount: 0,
    });
  });

  it('counts each leave once across B -> guest -> B', () => {
    publishAccountSession(user('b'));
    publishAccountSession(guest('g'));
    expect(currentAccountSession().departureCount).toBe(1);
    publishAccountSession(user('b'));
    expect(currentAccountSession()).toMatchObject({
      accountId: 'b',
      identityEpoch: 3,
      departureCount: 1,
    });
    publishAccountSession(nobody);
    expect(currentAccountSession().departureCount).toBe(2);
  });

  it('keeps both counters monotonic through rapid changes', () => {
    const steps = [
      user('a'),
      user('a'),
      user('b'),
      nobody,
      guest('g'),
      user('a'),
      user('c'),
      nobody,
    ];
    const seen: Array<[number, number]> = [];
    for (const step of steps) {
      publishAccountSession(step);
      const { identityEpoch, departureCount } = currentAccountSession();
      seen.push([identityEpoch, departureCount]);
    }
    expect(seen).toEqual([
      [1, 0],
      [1, 0],
      [2, 1],
      [3, 2],
      [4, 2],
      [5, 2],
      [6, 3],
      [7, 4],
    ]);
  });

  describe('signal', () => {
    it('aborts the replaced identity and hands the next one a live signal', () => {
      const anon = currentAccountSession().signal;
      publishAccountSession(user('a'));
      const forA = currentAccountSession().signal;
      expect(anon.aborted).toBe(true);
      expect(forA.aborted).toBe(false);

      publishAccountSession(user('b'));
      expect(forA.aborted).toBe(true);
      expect(currentAccountSession().signal.aborted).toBe(false);
    });

    it('aborts a guest signal on sign-in even though nobody departed', () => {
      publishAccountSession(guest('g'));
      const forGuest = currentAccountSession().signal;
      publishAccountSession(user('a'));
      expect(forGuest.aborted).toBe(true);
      expect(currentAccountSession().departureCount).toBe(0);
    });

    it('shows the new session to an abort listener', () => {
      publishAccountSession(user('a'));
      const seen: string[] = [];
      currentAccountSession().signal.addEventListener('abort', () => {
        seen.push(currentAccountSession().identity);
      });
      publishAccountSession(user('b'));
      expect(seen).toEqual(['user:b']);
    });

    it('never aborts a signal only because later identities changed', () => {
      publishAccountSession(user('a'));
      publishAccountSession(user('b'));
      const forB = currentAccountSession().signal;
      publishAccountSession(user('b'));
      expect(forB.aborted).toBe(false);
    });
  });

  describe('subscribers', () => {
    it('notifies once per identity change, after the session is replaced', () => {
      const seen: string[] = [];
      subscribeAccountSession(() => seen.push(currentAccountSession().identity));
      publishAccountSession(guest('g'));
      publishAccountSession(guest('g'));
      publishAccountSession(user('a'));
      publishAccountSession(nobody);
      expect(seen).toEqual(['guest:g', 'user:a', 'anon']);
    });

    it('stops notifying after unsubscribe', () => {
      const listener = vi.fn();
      const unsubscribe = subscribeAccountSession(listener);
      publishAccountSession(user('a'));
      unsubscribe();
      publishAccountSession(user('b'));
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('lets a subscriber unsubscribe another during a notification', () => {
      const second = vi.fn();
      let dropSecond = () => {};
      subscribeAccountSession(() => dropSecond());
      dropSecond = subscribeAccountSession(second);
      publishAccountSession(user('a'));
      publishAccountSession(user('b'));
      expect(second).toHaveBeenCalledTimes(1);
    });

    it('finishes the adoption and reaches later subscribers when one throws', async () => {
      const failure = new Error('subscriber failed');
      const rethrown: unknown[] = [];
      const queued = vi.spyOn(globalThis, 'queueMicrotask').mockImplementation((task) => {
        try {
          task();
        } catch (error) {
          rethrown.push(error);
        }
      });
      const later = vi.fn();
      subscribeAccountSession(() => {
        throw failure;
      });
      subscribeAccountSession(later);

      expect(() => publishAccountSession(user('a'))).not.toThrow();

      queued.mockRestore();
      expect(currentAccountSession().accountId).toBe('a');
      expect(later).toHaveBeenCalledTimes(1);
      expect(rethrown).toEqual([failure]);
    });
  });
});
