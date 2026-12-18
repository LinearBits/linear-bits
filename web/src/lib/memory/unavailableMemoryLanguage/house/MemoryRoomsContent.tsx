/**
 * Fallback when the sibling `../../linear-memory-language` checkout is not present
 * (standalone Learn builds and typechecks): the Memory Language UI renders nothing.
 */
export interface MemoryRoomsContentProps {
  readonly embedded?: boolean | undefined;
  readonly requestedRoomSlug?: string | undefined;
  readonly onGoFoyer?: (() => void) | undefined;
}

export function MemoryRoomsContent(_props: MemoryRoomsContentProps = {}) {
  return null;
}
