import { readStorageText, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

function parseAssembleBestSeconds(value: string | null): number | null {
  if (value === null) return null;
  const n = Number(value.trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

function isBetterAssembleTime(seconds: number, best: number | null): boolean {
  return Number.isFinite(seconds) && seconds > 0 && (best === null || seconds < best);
}

function normalizeKeyPart(value: string | number): string | null {
  const key = String(value).trim();
  return key ? key : null;
}

function rushScope(ownerId: string, itemId: string, variant: string | number): string | null {
  const normalizedOwnerId = normalizeKeyPart(ownerId);
  const normalizedItemId = normalizeKeyPart(itemId);
  const normalizedVariant = normalizeKeyPart(variant);
  return normalizedOwnerId && normalizedItemId && normalizedVariant
    ? `${normalizedOwnerId}:${normalizedItemId}:${normalizedVariant}`
    : null;
}

export function readRushBestSeconds(
  ownerId: string,
  itemId: string,
  variant: string | number,
): number | null {
  const scope = rushScope(ownerId, itemId, variant);
  if (!scope) return null;
  const primary = readStorageText(STORAGE_KEYS.ASSEMBLE_GAME_BEST('rush', scope), null);
  return parseAssembleBestSeconds(primary);
}

function writeRushBestSeconds(
  ownerId: string,
  itemId: string,
  variant: string | number,
  seconds: number,
): void {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  const scope = rushScope(ownerId, itemId, variant);
  if (scope) writeStorageText(STORAGE_KEYS.ASSEMBLE_GAME_BEST('rush', scope), String(seconds));
}

export function maybeWriteRushBest(
  ownerId: string,
  itemId: string,
  variant: string | number,
  seconds: number,
): boolean {
  if (!isBetterAssembleTime(seconds, readRushBestSeconds(ownerId, itemId, variant))) return false;
  writeRushBestSeconds(ownerId, itemId, variant, seconds);
  return true;
}
