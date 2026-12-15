/**
 * Fallback when the sibling `../../linear-memory-language` checkout is not present
 * (standalone Learn builds and typechecks): the Memory Language UI renders nothing.
 */
export function ProblemMemoryRoomButton(_props: { itemId: string; label: string }) {
  return null;
}
