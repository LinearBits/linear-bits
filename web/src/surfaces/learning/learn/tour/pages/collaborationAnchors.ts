/**
 * `data-tour` anchors for the Collaboration page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `collaboration.<part>`.
 */
export const COLLABORATION_TOUR_ANCHORS = {
  /** CollabOverviewPanel — the new-board form, or its sign-in button when signed out. */
  collaborationCreate: 'collaboration.create',
  /** CollabOverviewPanel — launchpad tiles for board, interview room, and toolkit. */
  collaborationLaunch: 'collaboration.launch',
  /** CollabBoardsPanel — the Schedule and Practice buttons beside the room count. */
  collaborationSchedule: 'collaboration.schedule',
  /** InterviewRoomsToolbar — board-type, archive, search and status controls over the room list. */
  collaborationFilters: 'collaboration.filters',
} as const;
