// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';

const reportCrash = vi.hoisted(() => vi.fn());
vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash }));

import {
  getLastStorageWriteFailure,
  installStorageWriteMonitor,
  onStorageWriteFailure,
  readStorageJson,
  readStorageText,
  removeStorageValue,
  resetStorageWriteFailuresForTests,
  writeStorageJson,
  writeStorageText,
} from './storage';

function mockStorage() {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    setItem: (k: string, v: string) => {
      store.set(k, v);
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
  } as Storage;
}

describe('storage', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', mockStorage());
    reportCrash.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads and writes text values', () => {
    writeStorageText('k', 'v');
    expect(readStorageText('k', 'fallback')).toBe('v');
  });

  it('falls back when storage key is missing', () => {
    expect(readStorageText('missing', 'fallback')).toBe('fallback');
  });

  it('reads and writes JSON values', () => {
    writeStorageJson('obj', { done: true });
    const parsed = readStorageJson<{ done: boolean }>(
      'obj',
      { done: false },
      (value): value is { done: boolean } => {
        return !!value && typeof value === 'object' && (value as { done?: unknown }).done === true;
      },
    );
    expect(parsed).toEqual({ done: true });
  });

  it('falls back when JSON is malformed', () => {
    const bad = {
      length: 0,
      key: () => null,
      getItem: () => '{bad',
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
    } as Storage;
    vi.stubGlobal('localStorage', bad);
    expect(
      readStorageJson('obj', { done: false }, (v): v is { done: boolean } => {
        return !!v && typeof v === 'object' && (v as { done?: unknown }).done === true;
      }),
    ).toEqual({ done: false });
  });

  it('removes stored values', () => {
    writeStorageText('remove-me', 'yes');
    expect(readStorageText('remove-me', null)).toBe('yes');
    removeStorageValue('remove-me');
    expect(readStorageText('remove-me', null)).toBeNull();
  });

  it('removes stored text when value is null or undefined', () => {
    writeStorageText('k', 'v');
    expect(readStorageText('k', null)).toBe('v');
    writeStorageText('k', null as unknown as string);
    expect(readStorageText('k', null)).toBeNull();
  });

  describe('write failures', () => {
    function quotaStorage() {
      const throwQuota = () => {
        throw new DOMException('quota exceeded', 'QuotaExceededError');
      };
      return {
        length: 0,
        key: () => null,
        getItem: () => null,
        setItem: throwQuota,
        removeItem: throwQuota,
        clear: () => {},
      } as Storage;
    }

    let runtime: AppRuntime;

    beforeEach(() => {
      runtime = createTestRuntime();
      resetStorageWriteFailuresForTests(runtime);
      installStorageWriteMonitor(runtime);
      vi.stubGlobal('localStorage', quotaStorage());
      vi.spyOn(console, 'warn').mockImplementation(() => {});
    });

    afterEach(() => {
      resetStorageWriteFailuresForTests(runtime, true);
    });

    it('does not throw and records the last failure', () => {
      expect(getLastStorageWriteFailure(runtime)).toBeNull();
      expect(() => writeStorageText('linear-pad:progress', 'v')).not.toThrow();
      expect(getLastStorageWriteFailure(runtime)).toEqual({
        key: 'linear-pad:progress',
        reason: 'quota',
      });
    });

    it('classifies non-quota errors as unknown', () => {
      const bad = {
        ...quotaStorage(),
        setItem: () => {
          throw new Error('boom');
        },
      } as Storage;
      vi.stubGlobal('localStorage', bad);
      writeStorageJson('linear-pad:notes:x', { a: 1 });
      expect(getLastStorageWriteFailure(runtime)).toEqual({
        key: 'linear-pad:notes:x',
        reason: 'unknown',
      });
    });

    it('reports storage that is unavailable before a write as a security failure', () => {
      const dispatchEvent = window.dispatchEvent.bind(window);
      vi.stubGlobal('window', { dispatchEvent });
      vi.stubGlobal('localStorage', undefined);

      writeStorageText('linear-pad:progress', 'v');

      expect(getLastStorageWriteFailure(runtime)).toEqual({
        key: 'linear-pad:progress',
        reason: 'security',
      });
      expect(reportCrash).not.toHaveBeenCalled();
    });

    it('still crash-reports an actionable quota failure once per key-space', () => {
      writeStorageText('linear-pad:progress', 'a');
      writeStorageText('linear-pad:progress', 'b');

      expect(reportCrash).toHaveBeenCalledTimes(1);
      expect(reportCrash).toHaveBeenCalledWith(
        expect.any(DOMException),
        expect.objectContaining({
          where: 'storage-write',
          extra: { keySpace: 'linear-pad:progress', reason: 'quota' },
        }),
      );
    });

    it('warns once per key-space, not per write', () => {
      writeStorageText('linear-pad:progress', 'a');
      writeStorageText('linear-pad:progress', 'b');
      writeStorageText('linear-pad:notes:item-1', 'c');
      writeStorageText('linear-pad:notes:item-2', 'd');
      expect(console.warn).toHaveBeenCalledTimes(2);
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('linear-pad:progress'),
        expect.any(DOMException),
      );
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringContaining('linear-pad:notes'),
        expect.any(DOMException),
      );
    });

    it('notifies subscribers and honors unsubscribe', () => {
      const listener = vi.fn();
      const unsubscribe = onStorageWriteFailure(listener, runtime);
      writeStorageText('linear-pad:srs', 'v');
      expect(listener).toHaveBeenCalledTimes(1);
      expect(listener).toHaveBeenCalledWith({ key: 'linear-pad:srs', reason: 'quota' });
      unsubscribe();
      writeStorageText('linear-pad:srs', 'v2');
      expect(listener).toHaveBeenCalledTimes(1);
    });

    it('keeps writes non-throwing when a listener throws', () => {
      onStorageWriteFailure(() => {
        throw new Error('listener boom');
      }, runtime);
      expect(() => writeStorageText('linear-pad:activity', 'v')).not.toThrow();
      expect(getLastStorageWriteFailure(runtime)).toEqual({
        key: 'linear-pad:activity',
        reason: 'quota',
      });
    });

    it('clears the last failure and notifies subscribers once a write succeeds', () => {
      const listener = vi.fn();
      onStorageWriteFailure(listener, runtime);
      writeStorageText('linear-pad:progress', 'v');
      expect(getLastStorageWriteFailure(runtime)).toEqual({
        key: 'linear-pad:progress',
        reason: 'quota',
      });
      vi.stubGlobal('localStorage', mockStorage());
      writeStorageText('linear-pad:progress', 'v2');
      expect(getLastStorageWriteFailure(runtime)).toBeNull();
      expect(listener).toHaveBeenLastCalledWith(null);
    });

    it('keeps a failed item visible after a sibling item succeeds', () => {
      const failureKey = 'linear-pad:progress:large';
      const siblingKey = 'linear-pad:progress:small';
      writeStorageText(failureKey, 'unsaved');
      vi.stubGlobal('localStorage', mockStorage());
      writeStorageText(siblingKey, 'saved');
      expect(getLastStorageWriteFailure(runtime)).toEqual({ key: failureKey, reason: 'quota' });
      writeStorageText(failureKey, 'recovered');
      expect(getLastStorageWriteFailure(runtime)).toBeNull();
    });

    it('keeps a key-space failing when a different key-space writes successfully', () => {
      const failing = quotaStorage();
      const healthy = mockStorage();
      // One oversized blob keeps hitting the quota while small writes elsewhere
      // succeed: clearing the failure globally told the learner everything was
      // saved while the blob was still being dropped on every write.
      vi.stubGlobal('localStorage', failing);
      writeStorageJson('linear-pad:learner-drafts', { drafts: {} });
      vi.stubGlobal('localStorage', healthy);
      writeStorageText('linear-pad:editor-prefs', 'v');

      expect(getLastStorageWriteFailure(runtime)).toEqual({
        key: 'linear-pad:learner-drafts',
        reason: 'quota',
      });
    });

    it('clears only the recovered key-space and keeps reporting the rest', () => {
      const listener = vi.fn();
      onStorageWriteFailure(listener, runtime);
      writeStorageText('linear-pad:learner-drafts', 'a');
      writeStorageText('linear-pad:progress', 'b');
      vi.stubGlobal('localStorage', mockStorage());

      writeStorageText('linear-pad:progress', 'b2');
      expect(getLastStorageWriteFailure(runtime)).toEqual({
        key: 'linear-pad:learner-drafts',
        reason: 'quota',
      });

      writeStorageText('linear-pad:learner-drafts', 'a2');
      expect(getLastStorageWriteFailure(runtime)).toBeNull();
      expect(listener).toHaveBeenLastCalledWith(null);
    });

    it('warns again when a key-space fails after recovering', () => {
      writeStorageText('linear-pad:progress', 'a');
      vi.stubGlobal('localStorage', mockStorage());
      writeStorageText('linear-pad:progress', 'b');
      vi.stubGlobal('localStorage', quotaStorage());
      writeStorageText('linear-pad:progress', 'c');
      expect(console.warn).toHaveBeenCalledTimes(2);
    });

    it('reports removal failures too', () => {
      removeStorageValue('linear-pad:drafts:one');
      expect(getLastStorageWriteFailure(runtime)).toEqual({
        key: 'linear-pad:drafts:one',
        reason: 'quota',
      });
    });

    it('redacts item ids from dot-delimited keys and isolates dojo game quota failures from dojo pref flags', () => {
      writeStorageText('linear-pad.public-recall.v1.two-sum', 'a');
      writeStorageText('linear-pad.public-recall.v1.lru-cache', 'b');
      expect(reportCrash).toHaveBeenCalledTimes(1);
      expect(reportCrash).toHaveBeenCalledWith(
        expect.any(DOMException),
        expect.objectContaining({
          where: 'storage-write',
          extra: { keySpace: 'linear-pad.public-recall', reason: 'quota' },
        }),
      );

      resetStorageWriteFailuresForTests(runtime);
      const failing = quotaStorage();
      const healthy = mockStorage();
      vi.stubGlobal('localStorage', failing);
      writeStorageText('linear-pad:dojo:game:tmux', 'huge-progress');
      vi.stubGlobal('localStorage', healthy);
      writeStorageText('linear-pad:dojo:muted', '1');

      expect(getLastStorageWriteFailure(runtime)).toEqual({
        key: 'linear-pad:dojo:game:tmux',
        reason: 'quota',
      });
    });
  });

  it('treats blank keys as safe no-ops', () => {
    writeStorageText('   ', 'ignored');
    writeStorageJson('', { ignored: true });
    removeStorageValue('   ');
    expect(localStorage.length).toBe(0);
    expect(readStorageText('   ', 'fallback')).toBe('fallback');
    expect(readStorageJson('', { ok: true })).toEqual({ ok: true });
  });
});
