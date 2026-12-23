/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { setPendingRecordingRisk } from '@/lib/navigation/pendingRecordingGuard';
import {
  serviceWorkerUpdateReady,
  shouldDeferServiceWorkerReload,
} from './shouldDeferServiceWorkerReload';

describe('shouldDeferServiceWorkerReload', () => {
  it('applies a deploy immediately on marketing and pricing', () => {
    for (const path of ['/', '/home', '/pricing', '/about', '/pages/privacy', '/learn']) {
      expect(shouldDeferServiceWorkerReload(path)).toBe(false);
    }
  });

  it('waits on every surface that was missing from the old protect-list', () => {
    for (const path of [
      '/learn/scratch',
      '/book/tok-1',
      '/manage/tok-1',
      '/calendly',
      '/help/refund',
      '/profile',
      '/resume',
      '/blindspot-test',
      '/code-to-pattern',
      '/learn/rooms-studio',
      '/learn/mind-maps',
      '/reset-password',
    ]) {
      expect(shouldDeferServiceWorkerReload(path)).toBe(true);
    }
  });

  it('waits on surfaces where a reload would drop in-progress work', () => {
    for (const path of [
      '/learn/studio',
      '/learn/studio?item=n-queens',
      '/learn/plans',
      '/plans',
      '/workspace',
      '/interview',
      '/admin',
    ]) {
      expect(shouldDeferServiceWorkerReload(path)).toBe(true);
    }
  });

  // Item 3: these five reloaded immediately and dropped an in-progress run,
  // walk position, quiz answer, or certification attempt on a ship.
  it('waits on dojo, memory rooms, memory alphabet, the memory-language quiz, and certifications', () => {
    for (const path of [
      '/learn/dojo',
      '/learn/dojo/n-queens',
      '/dojo',
      '/learn/memory-rooms',
      '/learn/memory-rooms/1',
      '/learn/memory-alphabet',
      '/learn/memory-language',
      '/learn/memory-language/search-and-order',
      '/learn/certifications',
      '/learn/certifications/attempt-1',
      '/learn/mobile',
      '/learn/mobile/deck',
      '/start',
      '/start?billing=success',
      '/onboarding',
      '/subscribed',
      '/subscribed?billing=success',
    ]) {
      expect(shouldDeferServiceWorkerReload(path)).toBe(true);
    }
  });
});

describe('serviceWorkerUpdateReady', () => {
  const doc = ({
    checkoutOpen = false,
    focused = 'BODY',
    hidden = false,
  }: {
    checkoutOpen?: boolean;
    focused?: string;
    hidden?: boolean;
  } = {}) =>
    ({
      querySelector: (selector: string) =>
        checkoutOpen && selector === '.embedded-checkout' ? {} : null,
      activeElement: { tagName: focused },
      visibilityState: hidden ? 'hidden' : 'visible',
    }) as unknown as Document;

  it('takes an arriving worker at once only on a read-only page or a hidden tab', () => {
    expect(serviceWorkerUpdateReady('update', doc(), '/pricing')).toBe(true);
    expect(serviceWorkerUpdateReady('update', doc(), '/learn/scratch')).toBe(false);
    expect(serviceWorkerUpdateReady('update', doc({ hidden: true }), '/learn/scratch')).toBe(true);
  });

  it('waits for the active recording even when the browser tab becomes hidden or idle', () => {
    setPendingRecordingRisk('interview-fixture', true);
    try {
      for (const trigger of ['update', 'idle', 'hidden'] as const) {
        expect(serviceWorkerUpdateReady(trigger, doc({ hidden: true }), '/learn/studio')).toBe(
          false,
        );
      }
    } finally {
      setPendingRecordingRisk('interview-fixture', false);
    }
    expect(serviceWorkerUpdateReady('hidden', doc({ hidden: true }), '/learn/studio')).toBe(true);
  });

  it('applies once the idle wait ends or the tab hides', () => {
    expect(serviceWorkerUpdateReady('idle', doc(), '/learn/scratch')).toBe(true);
    expect(serviceWorkerUpdateReady('hidden', doc({ hidden: true }), '/learn/scratch')).toBe(true);
  });

  it('never auto-reloads a live POS terminal', () => {
    for (const trigger of ['update', 'idle', 'hidden'] as const) {
      expect(serviceWorkerUpdateReady(trigger, doc(), '/erp/pos/terminal')).toBe(false);
      expect(serviceWorkerUpdateReady(trigger, doc({ hidden: true }), '/erp/pos/terminal')).toBe(
        false,
      );
      expect(serviceWorkerUpdateReady(trigger, doc(), '/erp/pos/terminal/')).toBe(false);
    }
  });

  it('never applies under an open checkout or with focus in an embedded frame', () => {
    for (const trigger of ['update', 'idle', 'hidden'] as const) {
      expect(serviceWorkerUpdateReady(trigger, doc({ checkoutOpen: true }), '/pricing')).toBe(
        false,
      );
      expect(
        serviceWorkerUpdateReady(trigger, doc({ focused: 'IFRAME', hidden: true }), '/pricing'),
      ).toBe(false);
    }
  });
});
