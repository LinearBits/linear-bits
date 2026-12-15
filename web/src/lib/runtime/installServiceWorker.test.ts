import { afterEach, expect, it, vi } from 'vitest';
import type { RegisterSWOptions } from 'virtual:pwa-register';
import { installServiceWorker } from './installServiceWorker';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([
  { pathname: '/studio', deferred: true },
  { pathname: '/learn', deferred: false },
])('flushes once before updating $pathname', ({ pathname, deferred }) => {
  vi.useFakeTimers();
  const doc = Object.assign(new EventTarget(), {
    visibilityState: 'visible',
    querySelector: () => null,
  });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('location', { pathname });
  const events: string[] = [];
  const registerSW = vi.fn((_options: RegisterSWOptions) => async () => {
    events.push('update');
  });
  installServiceWorker({ registerSW }, () => events.push('flush'));
  const refresh = registerSW.mock.calls[0]?.[0].onNeedRefresh;
  expect(refresh).toBeTypeOf('function');
  refresh?.();
  expect(events).toEqual(deferred ? [] : ['flush', 'update']);
  doc.visibilityState = 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
  vi.runAllTimers();
  expect(events).toEqual(['flush', 'update']);
});
