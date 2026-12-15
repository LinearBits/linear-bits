import { accountScopedMap } from '@/lib/session/accountScopedMap';
import type { StudioMemorySceneDraft } from './studioMemorySceneState';

/** A scene the learner edited and has not saved, with its undo and redo stacks. */
export interface UnsavedMemorySceneDraft {
  scene: StudioMemorySceneDraft;
  history: readonly StudioMemorySceneDraft[];
  future: readonly StudioMemorySceneDraft[];
}

/** Drafts made before signing in; the first account to open the problem claims them. */
export const GUEST_DRAFT_SCOPE = 'guest';

/**
 * Unsaved scene drafts, by account and problem. The docked creator unmounts
 * whenever its panel does (switching to the cue panel, leaving the problem), so
 * the draft has to outlive the editor to be there when it reopens. It lasts the
 * tab, never a reload, never crosses from one account to another, and is
 * dropped when a signed-in account leaves.
 */
const drafts = accountScopedMap<string, UnsavedMemorySceneDraft>();

const keyOf = (scope: string, problemId: string) => `${scope}\u0000${problemId}`;

export function readUnsavedMemorySceneDraft(
  scope: string,
  problemId: string,
): UnsavedMemorySceneDraft | undefined {
  const own = drafts.get(keyOf(scope, problemId));
  if (own || scope === GUEST_DRAFT_SCOPE) return own;
  // A guest who built a scene and then signed in to save it keeps it.
  const guest = drafts.get(keyOf(GUEST_DRAFT_SCOPE, problemId));
  if (!guest) return undefined;
  drafts.delete(keyOf(GUEST_DRAFT_SCOPE, problemId));
  drafts.set(keyOf(scope, problemId), guest);
  return guest;
}

export function keepUnsavedMemorySceneDraft(
  scope: string,
  problemId: string,
  draft: UnsavedMemorySceneDraft,
): void {
  drafts.set(keyOf(scope, problemId), draft);
}

export function dropUnsavedMemorySceneDraft(scope: string, problemId: string): void {
  drafts.delete(keyOf(scope, problemId));
}

export function resetUnsavedMemorySceneDraftsForTests(): void {
  drafts.clear();
}
