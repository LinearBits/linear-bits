/**
 * The key that turned a selected card into an editor (type-to-edit). It
 * reaches the card before the editor exists, so the board parks it here; the
 * field that takes the editor's first focus reads it as it mounts.
 */
const typedStarts = new Map<string, string>();

export function queueTypedStart(noteId: string, text: string): void {
  typedStarts.set(noteId, (typedStarts.get(noteId) ?? '') + text);
}

/** The text parked for `noteId`, or ''. Read only: the editing session ends it. */
export function typedStartFor(noteId: string): string {
  return typedStarts.get(noteId) ?? '';
}

/** Whether a typed first key is still waiting for `noteId`'s editor. */
export function hasTypedStart(noteId: string): boolean {
  return typedStarts.has(noteId);
}

export function dropTypedStart(noteId: string): void {
  typedStarts.delete(noteId);
}
