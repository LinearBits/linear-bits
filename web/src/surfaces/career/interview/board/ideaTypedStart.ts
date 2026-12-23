import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * The key that turned a selected card into an editor (type-to-edit). It
 * reaches the card before the editor exists, so the board parks it here; the
 * field that takes the editor's first focus reads it as it mounts.
 */
const TYPED_STARTS_TOKEN = createRuntimeToken<Map<string, string>>('career/idea-typed-starts');

const typedStartsOf = (runtime: AppRuntime | undefined) =>
  runtime?.get(TYPED_STARTS_TOKEN, () => new Map());

export function queueTypedStart(
  noteId: string,
  text: string,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const typedStarts = typedStartsOf(runtime);
  if (!typedStarts) return;
  typedStarts.set(noteId, (typedStarts.get(noteId) ?? '') + text);
}

/** The text parked for `noteId`, or ''. Read only: the editing session ends it. */
export function typedStartFor(noteId: string, runtime: AppRuntime = currentAppRuntime()): string {
  return typedStartsOf(runtime)?.get(noteId) ?? '';
}

/** Whether a typed first key is still waiting for `noteId`'s editor. */
export function hasTypedStart(noteId: string, runtime: AppRuntime = currentAppRuntime()): boolean {
  return typedStartsOf(runtime)?.has(noteId) ?? false;
}

export function dropTypedStart(noteId: string, runtime: AppRuntime = currentAppRuntime()): void {
  typedStartsOf(runtime)?.delete(noteId);
}
