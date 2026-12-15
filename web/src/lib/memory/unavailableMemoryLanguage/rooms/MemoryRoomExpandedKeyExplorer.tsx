import type { MemoryRoomKeySpec } from '@/lib/memory/memoryRoomHost';

/**
 * Fallback when the sibling `../../linear-memory-language-oss` checkout is not present
 * (standalone Learn builds and typechecks): the Memory Language UI renders nothing.
 */
export function MemoryRoomExpandedKeyExplorer(_props: { spec: MemoryRoomKeySpec }) {
  return null;
}
