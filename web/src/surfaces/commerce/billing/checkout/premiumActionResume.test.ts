/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { storePendingPremiumAction } from './pendingPremiumAction';
import {
  premiumActionIntentDestination,
  queuePremiumActionIntent,
  registerPremiumActionIntentHandler,
  resetPremiumActionResumeForTests,
  resumePendingPremiumAction,
} from './premiumActionResume';

describe('premium action restoration', () => {
  let runtime: AppRuntime;

  beforeEach(() => {
    runtime = createTestRuntime();
    resetPremiumActionResumeForTests(runtime);
    window.history.replaceState(null, '', '/learn/studio?item=locked-one');
  });

  it('holds an in-page intent until a ready handler consumes it exactly once', () => {
    expect(
      queuePremiumActionIntent(
        { kind: 'start-debug-trace', itemId: 'locked-one' },
        '/learn/studio?item=locked-one',
        runtime,
      ),
    ).toBe(true);
    const waiting = vi.fn(() => false);
    const ready = vi.fn(() => true);
    const late = vi.fn(() => true);

    const stopWaiting = registerPremiumActionIntentHandler(waiting, runtime);
    const stopReady = registerPremiumActionIntentHandler(ready, runtime);
    registerPremiumActionIntentHandler(late, runtime);

    expect(waiting).toHaveBeenCalledTimes(2);
    expect(ready).toHaveBeenCalledOnce();
    expect(late).not.toHaveBeenCalled();
    stopWaiting();
    stopReady();
  });

  it('rejects an intent outside its retained route', () => {
    expect(
      queuePremiumActionIntent(
        { kind: 'start-debug-trace', itemId: 'locked-one' },
        '/learn/plans',
        runtime,
      ),
    ).toBe(false);
  });

  it('replays a locked-route action only after navigation reaches that route', () => {
    window.history.replaceState(null, '', '/subscribed?billing=success');
    storePendingPremiumAction('pro', '/learn/studio?item=locked-one', {
      kind: 'start-debug-trace',
      itemId: 'locked-one',
    });
    const restored = vi.fn(() => true);
    const unregister = registerPremiumActionIntentHandler(restored, runtime);
    const navigate = vi.fn((url: string) => {
      window.history.pushState(null, '', url);
    });

    expect(resumePendingPremiumAction(navigate, runtime)).toBe(true);
    expect(navigate).toHaveBeenCalledWith('/learn/studio?item=locked-one');
    expect(restored).toHaveBeenCalledWith({ kind: 'start-debug-trace', itemId: 'locked-one' });
    unregister();
  });

  it('turns content and room intents into canonical first-party destinations', () => {
    expect(premiumActionIntentDestination({ kind: 'open-problem', itemId: 'locked/one' })).toBe(
      '/learn/studio?item=locked%2Fone&focus=problem',
    );
    expect(premiumActionIntentDestination({ kind: 'open-memory-room', itemId: 'locked/one' })).toBe(
      '/learn/memory/rooms#p/locked%2Fone',
    );
    expect(
      premiumActionIntentDestination({
        kind: 'compare-memory-room',
        itemId: 'open-one',
        compareItemId: 'locked-one',
        view: 'code',
      }),
    ).toBe('/learn/memory/rooms#p/open-one/code/locked-one');
  });
});
