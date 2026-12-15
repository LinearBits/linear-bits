/** Sidebar/gallery/map re-picks — reopen the memory room when route state is unchanged. */
export const REOPEN_DATA_STRUCTURE_TOPIC_INTRO_EVENT = 'linear-pad:reopen-ds-topic-intro';

export function requestDataStructureTopicIntro(courseId: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(REOPEN_DATA_STRUCTURE_TOPIC_INTRO_EVENT, { detail: { courseId } }),
  );
}

/**
 * When a picker selects a topic/course that is already active, React and
 * optimistic nav no-op — so the auto-open effect never runs. Call this after
 * those picks so an explicit re-select still shows the memory room.
 */
export function reopenDataStructureTopicIntroIfUnchanged(
  alreadyActive: boolean,
  courseId: string,
): void {
  if (!alreadyActive) return;
  requestDataStructureTopicIntro(courseId);
}
