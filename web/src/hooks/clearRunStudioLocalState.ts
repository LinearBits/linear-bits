import { eachStorageKey } from '@/lib/persistence/safeStorage';
import { removeStorageValue } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

/**
 * Derive a per-item keyspace prefix from its key builder: the builder joins its
 * parts with ':', so building from empty parts leaves only the prefix and the
 * trailing separators.
 */
function keyspacePrefix(build: (itemId: string, variant: string) => string): string {
  return build('', '').replace(/:+$/, ':');
}

const RUN_STUDIO_PREFIXES: readonly string[] = [
  STORAGE_KEYS.RUN_DRAFT,
  STORAGE_KEYS.RUN_RECALL_DRAFT,
  STORAGE_KEYS.RUN_RECALL_ATTEMPT,
  STORAGE_KEYS.RUN_DRAFT_INDEPENDENT,
  STORAGE_KEYS.RUN_STDIN,
  STORAGE_KEYS.LESSON_RUN_STDIN,
  STORAGE_KEYS.LESSON_RUN_HISTORY,
  STORAGE_KEYS.LESSON_RUN_SNAPSHOTS,
  STORAGE_KEYS.CODE_PHASE,
  STORAGE_KEYS.REASSEMBLE_PROGRESS,
]
  .map(keyspacePrefix)
  .concat(
    STORAGE_KEYS.RUN_CASES(''),
    STORAGE_KEYS.RUN_HISTORY('', '', '').replace(/:+$/, ':'),
    STORAGE_KEYS.ASSEMBLE_GAME_BEST('rush', '').replace(/:+$/, ':'),
  );

/**
 * Drop every Run/Lesson Studio draft, stdin buffer, checkpoint and run-history
 * entry on this device.
 *
 * These are keyed per problem + language variant and have no sync engine, so the
 * sign-out sweep skipped them entirely: one account's solution code stayed
 * readable — and re-openable — by whoever signs in next on a shared browser.
 * Run-editor preferences are deliberately kept: they belong to the device.
 *
 * Lives beside the sign-out hook rather than in the run-studio module so the
 * sign-out path does not have to pull that surface's bundle in to clean up.
 */
export function clearRunStudioLocalState(): void {
  eachStorageKey(RUN_STUDIO_PREFIXES, removeStorageValue);
}
