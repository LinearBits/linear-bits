/**
 * Reading the authored Memory Room specs.
 *
 * Two tiers, deliberately: {@link memoryRoomSpecSummary} is synchronous and
 * covers everything a list, filter or comparison needs, while the full room
 * sentence arrives from a lazy shard via {@link loadMemoryRoomSpec}. A gallery
 * of 381 rooms must not pay 200 KB gzip to draw its cards.
 *
 * Lives in `content` rather than `lib` because it reads the generated modules;
 * everything here is pure, so `lib/memory/roomSpec.ts` keeps the types and the
 * derivations that both layers need.
 */
import {
  MEMORY_ROOM_LEXICON,
  type MemoryRoomLexiconBeacon,
  type MemoryRoomLexiconProp,
} from '@/content/_generated/memoryRoomLexicon';
import {
  MEMORY_ROOM_SPEC_ALIASES,
  MEMORY_ROOM_SPEC_INDEX,
} from '@/content/_generated/memoryRoomSpecIndex';
import { loadMemoryRoomSpecShard } from '@/content/_generated/memoryRoomSpecs';
import type { MemoryRoomSpec, MemoryRoomSpecSummary } from '@/lib/memory/roomSpec';
import { hasOwn } from '@/lib/runtime/hasOwn';

export type { MemoryRoomSpec, MemoryRoomSpecSummary };

/**
 * Resolve either name a problem goes by to the id the specs are keyed on.
 *
 * `hasOwnProperty` rather than a bare index read: an id arriving from a URL is
 * attacker-controlled, and `__proto__` would otherwise resolve to an object.
 */
function canonicalId(id: string | null | undefined): string | null {
  const key = id?.trim();
  if (!key) return null;
  if (hasOwn(MEMORY_ROOM_SPEC_INDEX, key)) return key;
  if (hasOwn(MEMORY_ROOM_SPEC_ALIASES, key)) {
    return MEMORY_ROOM_SPEC_ALIASES[key] ?? null;
  }
  return null;
}

/** Synchronous summary for a problem, by item id or plugin id. */
export function memoryRoomSpecSummary(
  id: string | null | undefined,
  pluginId?: string | null,
): MemoryRoomSpecSummary | undefined {
  const itemKey = canonicalId(id);
  const pluginKey = canonicalId(pluginId);
  return (
    (itemKey ? MEMORY_ROOM_SPEC_INDEX[itemKey] : undefined) ??
    (pluginKey ? MEMORY_ROOM_SPEC_INDEX[pluginKey] : undefined)
  );
}

/** The full room sentence, from its lazy shard. Resolves undefined when unauthored. */
export async function loadMemoryRoomSpec(
  id: string | null | undefined,
  pluginId?: string | null,
): Promise<MemoryRoomSpec | undefined> {
  const summary = memoryRoomSpecSummary(id, pluginId);
  if (!summary) return undefined;
  const shard = await loadMemoryRoomSpecShard(summary.shard);
  return shard.get(summary.id);
}

// ---------------------------------------------------------------------------
// Lexicon
// ---------------------------------------------------------------------------

const BEACONS = new Map(MEMORY_ROOM_LEXICON.beacons.map((entry) => [entry.id, entry]));
const PROPS = new Map(MEMORY_ROOM_LEXICON.props.map((entry) => [entry.id, entry]));

export function memoryRoomBeacon(id: string | null): MemoryRoomLexiconBeacon | undefined {
  return id ? BEACONS.get(id) : undefined;
}
export function memoryRoomProp(id: string): MemoryRoomLexiconProp | undefined {
  return PROPS.get(id);
}
