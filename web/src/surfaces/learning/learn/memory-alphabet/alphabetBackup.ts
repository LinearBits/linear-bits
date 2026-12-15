import {
  normalizeMemoryAlphabetDocument,
  type MemoryAlphabetDocument,
} from '@/store/user-prefs/memoryAlphabetPrefs';
import { isRecord } from '@/lib/utils/isRecord';
import { pegById, pegOption } from './pegs';

export const MEMORY_ALPHABET_BACKUP_MAX_BYTES = 65_536;

export function serializeMemoryAlphabetBackup(document: MemoryAlphabetDocument): string | null {
  const json = JSON.stringify(document);
  return new TextEncoder().encode(json).length <= MEMORY_ALPHABET_BACKUP_MAX_BYTES ? json : null;
}

export interface MemoryAlphabetBackupImport {
  document: MemoryAlphabetDocument;
  /**
   * Saved entries left out because this version no longer has their symbol or
   * picture: a choice (with its hook), a story whose cast names one, a room item.
   */
  skipped: number;
}

function resolves(pegId: unknown, optionId: unknown): boolean {
  if (typeof pegId !== 'string' || typeof optionId !== 'string') return false;
  const peg = pegById(pegId);
  return Boolean(peg && pegOption(peg, optionId));
}

/**
 * The backup without the entries this build cannot resolve. One outdated id used
 * to reject the whole file; the rest still imports and the caller says how many
 * were left out. Anything malformed is left for the strict normalizer to refuse.
 */
function withoutOutdatedEntries(value: Record<string, unknown>): {
  value: Record<string, unknown>;
  skipped: number;
} {
  let skipped = 0;
  const next: Record<string, unknown> = { ...value };
  if (isRecord(value.choices)) {
    const choices: Record<string, unknown> = {};
    const dropped = new Set<string>();
    for (const [pegId, optionId] of Object.entries(value.choices)) {
      if (resolves(pegId, optionId)) {
        choices[pegId] = optionId;
      } else {
        skipped += 1;
        dropped.add(pegId);
      }
    }
    next.choices = choices;
    // A hook belongs to its picture and goes with a skipped one.
    if (dropped.size && isRecord(value.hooks)) {
      next.hooks = Object.fromEntries(
        Object.entries(value.hooks).filter(([pegId]) => !dropped.has(pegId)),
      );
    }
  }
  if (Array.isArray(value.stories)) {
    next.stories = value.stories.filter((story: unknown) => {
      if (!isRecord(story) || !isRecord(story.cast)) return true;
      const current = Object.entries(story.cast).every(([pegId, optionId]) =>
        resolves(pegId, optionId),
      );
      if (!current) skipped += 1;
      return current;
    });
  }
  if (isRecord(value.room) && Array.isArray(value.room.items)) {
    next.room = {
      ...value.room,
      items: value.room.items.filter((item: unknown) => {
        if (!isRecord(item)) return true;
        const current = resolves(item.pegId, item.optionId);
        if (!current) skipped += 1;
        return current;
      }),
    };
  }
  return { value: next, skipped };
}

function isEmptyDocument(document: MemoryAlphabetDocument): boolean {
  return (
    Object.keys(document.choices).length === 0 &&
    (document.stories?.length ?? 0) === 0 &&
    (document.room?.items.length ?? 0) === 0
  );
}

export function readMemoryAlphabetBackup(value: unknown): MemoryAlphabetBackupImport | null {
  try {
    if (new TextEncoder().encode(JSON.stringify(value)).length > MEMORY_ALPHABET_BACKUP_MAX_BYTES)
      return null;
    if (!isRecord(value)) return null;
    if (
      Object.keys(value).some(
        (key) => !['version', 'choices', 'hooks', 'stories', 'room'].includes(key),
      )
    )
      return null;
    const rawHooks = (value as { hooks?: Record<string, Record<string, unknown>> }).hooks;
    if (
      Object.values(rawHooks ?? {}).some(
        (hook) =>
          !isRecord(hook) || Object.keys(hook).some((key) => !['text', 'scene'].includes(key)),
      )
    )
      return null;
    const { value: current, skipped } = withoutOutdatedEntries(value);
    const document = normalizeMemoryAlphabetDocument(current, true);
    if (!document) return null;
    // Nothing this version can use: importing would only clear the alphabet.
    if (skipped > 0 && isEmptyDocument(document)) return null;
    for (const [pegId, optionId] of Object.entries(document.choices)) {
      if (!resolves(pegId, optionId)) return null;
    }
    for (const story of document.stories ?? []) {
      for (const [pegId, optionId] of Object.entries(story.cast)) {
        if (!resolves(pegId, optionId)) return null;
      }
    }
    for (const item of document.room?.items ?? []) {
      if (!resolves(item.pegId, item.optionId)) return null;
    }
    return { document, skipped };
  } catch {
    return null;
  }
}

export function parseMemoryAlphabetBackup(value: unknown): MemoryAlphabetDocument | null {
  return readMemoryAlphabetBackup(value)?.document ?? null;
}
