import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Every `createServerSync` engine must be registered before hydrate runs, and
 * either ride guest-import or name why it cannot. A store that only merge-pushes
 * after hydrate loses guest rows when that first PUT fails; guest-import is the
 * atomic path. This scans source the way keepaliveThreading.test.ts does —
 * the hole is in wiring, not in any one store's unit tests.
 */
const PERSISTENCE_DIR = join(import.meta.dirname, '..');
const LEARN_SYNC_DIR = join(import.meta.dirname, '../../../surfaces/learning/sync');
const LEARN_SYNC_HOOK = readFileSync(join(LEARN_SYNC_DIR, 'useLearningSync.ts'), 'utf8');
const LEARN_SYNC_STORES = readFileSync(join(LEARN_SYNC_DIR, 'learningSyncStores.ts'), 'utf8');
/** The hook's own source plus the store list it eager-imports. */
const LEARN_SYNC = LEARN_SYNC_HOOK + LEARN_SYNC_STORES;
const GUEST_IMPORT = readFileSync(join(PERSISTENCE_DIR, 'guestImportLearning.ts'), 'utf8');

/** Payload key written by `buildGuestImportPayload`, keyed by the store file. */
const GUEST_IMPORT_SECTION: Record<string, string> = {
  'progress.ts': 'progress',
  'memoryLanguageQuizProgress.ts': 'memoryLanguage',
  'srs.ts': 'reviews',
  'reading.ts': 'reads',
  'assessments.ts': 'assessments',
  'activity.ts': 'activity',
  'notes.ts': 'notes',
  'bookmarks.ts': 'bookmarks',
  'problemTags.ts': 'problemTags',
  'enrollments.ts': 'enrollments',
  'typeAlongProgress.ts': 'typeAlong',
  'problemMemoryCards.ts': 'memoryCards',
  'memoryRoomChoices.ts': 'memoryRoomChoices',
};

/**
 * Stores that cannot ride the guest-import snapshot, each with the mechanism that
 * carries the guest's work instead.
 *
 * `requires`/`forbids` exist because a prose reason rots silently: the exemption
 * for code drafts was true about the 2MiB ceiling and wrong about the fallback,
 * which shared that ceiling and therefore 413'd the whole corpus away. An
 * exemption now has to keep proving the alternative route is still wired.
 */
interface Exemption {
  reason: string;
  /** Patterns the store's own source must still contain. */
  requires: RegExp[];
  /** Patterns whose presence would contradict the reason. */
  forbids?: RegExp[];
}

const GUEST_IMPORT_EXEMPT: Record<string, Exemption> = {
  'codeDrafts.ts': {
    reason:
      'A full draft set exceeds the 2MiB request ceiling the import shares, so the ' +
      'guest corpus rides hydrate merge + a CHUNKED converge push instead.',
    // Chunking is the exemption: one PUT per body-sized batch. Without it the
    // fallback path is a non-retryable 413 and the drafts never leave the device.
    requires: [
      /sync\/requestBudget/,
      /pushRowsInChunks/,
      /pushDraftChunks\(/,
      /codeDraftsToRowsForPush/,
    ],
  },
  'learnProfile.ts': {
    reason: 'User-settings blob, not a learning table — it converges through the settings patch.',
    requires: [/getUserSettings/, /mergeUserSettings/],
  },
  'dailyChallenge.ts': {
    reason:
      'Completions are a POST the server stamps with its own UTC day and checks run ' +
      'evidence for; the guest day is replayed from the hydrate pull.',
    requires: [/pushDailyChallengeCompletion/, /reportUnacknowledgedDay\(merged, remote\.date\)/],
  },
  'xp.ts': {
    reason: 'Server-derived; the client never uploads XP.',
    requires: [/push: async \(\) => SYNC_OK/],
    // "Never uploads" has to mean the module cannot reach the network at all.
    forbids: [/from '@\/platform/, /from '@\/lib\/api\//],
  },
  'typeAlongPrefs.ts': {
    reason:
      'Type-along preferences live in the user-settings blob, not a learning table — they ' +
      'converge through the settings merge-patch.',
    requires: [/getUserSettings/, /mergeUserSettingsResult/],
  },
  'syncedRecords.ts': {
    reason:
      'Scratch pads, run history and type-along records are many localStorage keys, not ' +
      'one store the import snapshot reads. A record the account never held is local-only ' +
      'to the per-account baseline, so the hydrate merges it up with a chunked push.',
    requires: [
      /pushRowsInChunksOrPending/,
      /pushSyncedRecords/,
      /readBaseline/,
      /deletedElsewhere/,
    ],
  },
  'scenePreferences.ts': {
    reason:
      'Pinned scenes sync via /api/memory-scene-preferences. A non-empty reaction on that ' +
      'push is copied once into content_reactions; later votes use that table.',
    requires: [/pullMemoryScenePreferences/, /pushMemoryScenePreferences/, /mergeScenePreferences/],
  },
};

/**
 * Collections whose row cap multiplied by their per-row cap overshoots the 2 MiB
 * ceiling every pad route shares. A row-count cap does not bound bytes, and both
 * 413 and 400 are non-retryable — so an unchunked push here is not a slow sync,
 * it is a collection that never leaves the browser again. Extend this with the
 * arithmetic when a new whole-collection PUT appears.
 */
const MUST_CHUNK_PUSH: Record<string, string> = {
  'notes.ts': '2000 rows × 50 KB bodies = 100 MB',
  'codeDrafts.ts': '2000 rows × 64 KiB code = 128 MB',
  'problemMemoryCards.ts': '500 cards × 64 KiB scenes = 32 MB',
  'syncedRecords.ts': '4000 records × 512 KiB = 2 GB per collection',
};

const files = readdirSync(PERSISTENCE_DIR)
  .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
  .map((name) => ({ name, source: readFileSync(join(PERSISTENCE_DIR, name), 'utf8') }))
  .filter(({ source }) => source.includes('createServerSync'));

describe('sync engine coverage', () => {
  it('finds the synced stores', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('eager-imports the store list from useLearningSync', () => {
    expect(LEARN_SYNC_HOOK).toMatch(/^import '\.\/learningSyncStores';$/m);
  });

  it.each(files.map(({ name }) => name))('%s is eager-imported from useLearningSync', (name) => {
    const stem = name.replace(/\.ts$/, '');
    expect(
      LEARN_SYNC.includes(`@/store/persistence/${stem}`),
      `${name} is not imported from useLearningSync — hydrate can run with an empty allSyncs()`,
    ).toBe(true);
  });

  it.each(files.map(({ name }) => name))('%s is in guest-import or has an exemption', (name) => {
    const section = GUEST_IMPORT_SECTION[name];
    const exemption = GUEST_IMPORT_EXEMPT[name];
    if (exemption) {
      expect(section, `${name} is both imported and exempt — pick one`).toBeUndefined();
      return;
    }
    expect(section, `${name} has no guest-import section and no exemption`).toBeTruthy();
    expect(
      GUEST_IMPORT.includes(`payload.${section}`),
      `${name} is not written onto the guest-import payload as ${section}`,
    ).toBe(true);
  });

  it.each(Object.keys(GUEST_IMPORT_EXEMPT))(
    '%s still has the route its guest-import exemption claims',
    (name) => {
      const { reason, requires, forbids } = GUEST_IMPORT_EXEMPT[name]!;
      const source = files.find((file) => file.name === name)?.source;
      expect(source, `${name} is exempt but was not found`).toBeTruthy();
      for (const pattern of requires) {
        expect(
          pattern.test(source!),
          `${name} no longer matches ${String(pattern)}, so its exemption ("${reason}") is stale`,
        ).toBe(true);
      }
      for (const pattern of forbids ?? []) {
        expect(
          pattern.test(source!),
          `${name} matches ${String(pattern)}, which contradicts its exemption ("${reason}")`,
        ).toBe(false);
      }
    },
  );

  it.each(Object.keys(MUST_CHUNK_PUSH))('%s chunks its push under the route ceiling', (name) => {
    const source = files.find((file) => file.name === name)?.source;
    expect(source, `${name} is no longer a createServerSync store`).toBeTruthy();
    expect(
      source!.includes('pushRowsInChunks'),
      `${name} pushes a whole collection in one body (${MUST_CHUNK_PUSH[name]!}); ` +
        'over 2 MiB that is a non-retryable 413 and the collection is stranded for good',
    ).toBe(true);
  });

  it('does not leave stale guest-import exemptions', () => {
    for (const name of Object.keys(GUEST_IMPORT_EXEMPT)) {
      expect(
        files.some((file) => file.name === name),
        `${name} is exempt but is no longer a createServerSync store`,
      ).toBe(true);
    }
    for (const name of Object.keys(GUEST_IMPORT_SECTION)) {
      expect(
        files.some((file) => file.name === name),
        `${name} is mapped to guest-import but is no longer a createServerSync store`,
      ).toBe(true);
    }
  });

  it('registers memory-language quiz sync before guest import', () => {
    expect(LEARN_SYNC).toMatch(/import\('@\/store\/persistence\/memoryLanguageQuizProgress'\)/);
    expect(GUEST_IMPORT).toContain('memoryLanguageGuestProgressSnapshot');
    expect(GUEST_IMPORT).toContain('payload.memoryLanguage');
  });
});
