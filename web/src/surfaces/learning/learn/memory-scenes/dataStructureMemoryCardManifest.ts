import { ROOMLESS_SQL_PRACTICE_ITEM_IDS } from '@/content/allowlists/roomlessSqlPractice';
import type { DataStructureMemoryHubId } from '@/content/dataStructureMemoryHubSpecs';
import { MANIFEST_GROUPS, type ManifestGroup } from './dataStructureMemoryCardManifestGroups';
import {
  CARD_OVERRIDES,
  type DataStructureMemoryCardOverride,
} from './dataStructureMemoryCardManifestOverrides';

export type { DataStructureMemoryCardOverride };

export type DataStructureMemoryCardManifestEntry = {
  hubId: DataStructureMemoryHubId;
  familyId: string;
  visualToken: string;
  override?: DataStructureMemoryCardOverride;
};

function buildManifest(): Record<string, DataStructureMemoryCardManifestEntry> {
  const manifest: Record<string, DataStructureMemoryCardManifestEntry> = {};
  for (const [hubId, groups] of Object.entries(MANIFEST_GROUPS) as [
    DataStructureMemoryHubId,
    readonly ManifestGroup[],
  ][]) {
    for (const group of groups) {
      for (const cardId of group.cardIds) {
        if (manifest[cardId]) {
          throw new Error(`Duplicate data-structure memory manifest id: ${cardId}`);
        }
        manifest[cardId] = {
          hubId,
          familyId: group.familyId,
          visualToken: group.visualToken,
          ...(CARD_OVERRIDES[cardId] ? { override: CARD_OVERRIDES[cardId] } : {}),
        };
      }
    }
  }
  return manifest;
}

export const DATA_STRUCTURE_MEMORY_CARD_MANIFEST = buildManifest();

/**
 * SQL practice problems held out of every hub because no Database family fits
 * them yet. Without a manifest entry the builder would file one under whichever
 * family scores best and draw it with that family's scene. A new SQL problem
 * stays here until it has a manifest entry. Today every one has one.
 */
export const DATA_STRUCTURE_MEMORY_HELD_CARD_IDS: readonly string[] =
  ROOMLESS_SQL_PRACTICE_ITEM_IDS.filter((id) => !DATA_STRUCTURE_MEMORY_CARD_MANIFEST[id]);

export function dataStructureMemoryCardManifestEntry(
  itemId: string,
): DataStructureMemoryCardManifestEntry | undefined {
  return DATA_STRUCTURE_MEMORY_CARD_MANIFEST[itemId];
}
