/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';
import {
  abandonPersistedDraftWrites,
  flushPersistedDraftWritesForTests,
  readDraftJson,
  scheduleDraftJsonWrite,
  schedulePersistedDraftWrite,
} from './persistedDraftWriteQueue';

const isString = (v: unknown): v is string => typeof v === 'string';
const isNullableString = (v: unknown): v is string | null => v === null || typeof v === 'string';

describe('persistedDraftWriteQueue codecs', () => {
  afterEach(() => {
    abandonPersistedDraftWrites();
    localStorage.clear();
  });

  it('keeps the two draft namespaces disjoint', () => {
    // `readDraftJson` consults the same `pending` map the raw-text scheduler
    // writes into, so a key served by both codecs would have it parse raw source
    // as JSON. Nothing enforces that at the type level — this does.
    const recall = STORAGE_KEYS.DRAFT('two-sum', 'go');
    const runStudio = STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go');
    expect(recall).not.toBe(runStudio);
    expect(runStudio.startsWith(recall)).toBe(false);
    expect(recall.startsWith(runStudio)).toBe(false);
  });

  it('round-trips a JSON draft through the queue before it flushes', () => {
    const key = STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go');
    scheduleDraftJsonWrite(key, 'package main');
    // Still unwritten…
    expect(localStorage.getItem(key)).toBeNull();
    // …but the read path serves it rather than the fallback.
    expect(readDraftJson<string | null>(key, null, isNullableString)).toBe('package main');

    flushPersistedDraftWritesForTests();
    expect(localStorage.getItem(key)).toBe(JSON.stringify('package main'));
    expect(readDraftJson<string | null>(key, null, isNullableString)).toBe('package main');
  });

  it('stores a cleared buffer as an empty string rather than removing the key', () => {
    const key = STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go');
    scheduleDraftJsonWrite(key, '');
    flushPersistedDraftWritesForTests();
    // The raw-text queue treats '' as "remove"; JSON-encoding it must not, or a
    // deliberately cleared Run Studio buffer would fall back to the reference.
    expect(localStorage.getItem(key)).toBe('""');
    expect(readDraftJson<string | null>(key, null, isNullableString)).toBe('');
  });

  it('falls back to storage when a queued value does not satisfy the guard', () => {
    const key = STORAGE_KEYS.RUN_RECALL_DRAFT('two-sum', 'go');
    localStorage.setItem(key, JSON.stringify('from storage'));
    // A raw-text write on the same key would not parse as a JSON string.
    schedulePersistedDraftWrite(key, 'not json at all');
    expect(readDraftJson<string>(key, 'fallback', isString)).toBe('from storage');
  });
});
