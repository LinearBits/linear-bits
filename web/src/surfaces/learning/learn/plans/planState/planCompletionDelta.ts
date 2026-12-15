export interface PlanCompletionDelta {
  completedAdd: string[];
  completedRemove: string[];
}

/**
 * What a save has to tell the server: the visible items whose desired state
 * differs from the plan as this tab last received it.
 *
 * Sending the whole completed set instead made every save a replace built from
 * that (possibly hours-old) copy, so progress recorded on another device since
 * was erased. Items the learner did not touch are left out, and the server
 * applies the rest to whatever it has stored now.
 *
 * `unsettled` names items sent in an earlier save whose response this tab never
 * adopted (superseded by a newer save, or failed after the request left). The
 * baseline says nothing reliable about those, so their desired state is stated
 * outright — otherwise checking then unchecking an item across two overlapping
 * saves would compute "no change" and leave it checked on the server.
 */
export function planCompletionDelta(
  baseline: readonly { itemId: string; completed: boolean }[],
  visibleIds: ReadonlySet<string>,
  desired: ReadonlySet<string>,
  unsettled?: ReadonlySet<string>,
): PlanCompletionDelta {
  const completedAdd: string[] = [];
  const completedRemove: string[] = [];
  for (const item of baseline) {
    if (!visibleIds.has(item.itemId)) continue;
    const want = desired.has(item.itemId);
    if (want === item.completed && !unsettled?.has(item.itemId)) continue;
    (want ? completedAdd : completedRemove).push(item.itemId);
  }
  return { completedAdd, completedRemove };
}
