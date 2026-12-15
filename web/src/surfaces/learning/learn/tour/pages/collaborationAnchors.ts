/**
 * `data-tour` anchors for the Collaboration page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `collaboration.<part>`.
 */
export const COLLABORATION_TOUR_ANCHORS = {
  /** StudyBoardHubHero — the new-board form, or its sign-in button when signed out. */
  collaborationCreate: 'collaboration.create',
  /** StudyBoardHubHero — open the board, its session tools, and the resume shortcuts. */
  collaborationLaunch: 'collaboration.launch',
  /** MyInterviewsPage — the Schedule and Practice buttons beside the room count. */
  collaborationSchedule: 'collaboration.schedule',
  /** MyInterviewsPage — board-type, archive, search and status controls over the room list. */
  collaborationFilters: 'collaboration.filters',
} as const;
