import {
  MEMORY_ROOM_SPEC_ID_ALIASES,
  MEMORY_ROOM_SPEC_IDS,
} from '@/content/_generated/memoryRoomSpecIdentities';
import { hasOwn } from '@/lib/runtime/hasOwn';

const IDS = new Set(MEMORY_ROOM_SPEC_IDS);

function canonicalIdentity(id: string | null | undefined): string | null {
  const key = id?.trim();
  if (!key) return null;
  if (IDS.has(key)) return key;
  if (hasOwn(MEMORY_ROOM_SPEC_ID_ALIASES, key)) {
    return MEMORY_ROOM_SPEC_ID_ALIASES[key] ?? null;
  }
  return null;
}

export function hasMemoryRoomSpecIdentity(
  id: string | null | undefined,
  pluginId?: string | null,
): boolean {
  return canonicalIdentity(id) !== null || canonicalIdentity(pluginId) !== null;
}
