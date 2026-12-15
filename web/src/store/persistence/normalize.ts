import { canonicalItemId } from '@/lib/content/itemAliases';

/**
 * Record keys that would land on Object.prototype instead of the record. One
 * definition on purpose: this guard is what keeps a hostile server row or a
 * hand-edited blob from poisoning every `Record<string, …>` store.
 */
const RESERVED_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Trimmed, capped item id that is safe as an own record key; null otherwise. */
export function normalizeRecordItemId(value: unknown, maxLength: number): string | null {
  if (typeof value !== 'string' || value.includes('\0')) return null;
  const id = value.trim().slice(0, maxLength);
  return id && !RESERVED_RECORD_KEYS.has(id) ? id : null;
}

/**
 * {@link normalizeRecordItemId} for catalog item / problem ids: legacy duplicate
 * ids collapse to their curated twin, so rows stored under either key land on
 * the id the studio reads.
 */
export function normalizeCatalogItemId(value: unknown, maxLength: number): string | null {
  const id = normalizeRecordItemId(value, maxLength);
  return id ? canonicalItemId(id) : null;
}

/**
 * Wire timestamp clamped to "now". The server rejects anything more than five
 * minutes ahead, and a device with a fast clock would otherwise persist a future
 * stamp locally and 400 forever — fixing the clock does not help while the stored
 * value stays ahead of wall time.
 */
export function clampedIsoDate(ms: number): string {
  return new Date(Math.min(Math.max(1, ms), Date.now())).toISOString();
}

export function nonNegativeInt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
}
