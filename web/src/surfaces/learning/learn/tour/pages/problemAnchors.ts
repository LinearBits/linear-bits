/**
 * `data-tour` anchors for the Problem page page tour. Keys carry the page prefix so
 * the spread into `TOUR_ANCHORS` cannot collide; values are `problem.<part>`.
 */
export const PROBLEM_TOUR_ANCHORS = {
  /** Problem book masthead — the title row (notebook and standard skins). */
  problemTitle: 'problem.title',
  /** Problem book masthead — Animate, Memory Room, and Games. */
  problemStudy: 'problem.study',
  /** ProblemPanelBody — the left page: Brief and Test Cases. */
  problemBrief: 'problem.brief',
  /** ProblemPanelBody — the right page: Scene Book and Solution code widgets. */
  problemAside: 'problem.aside',
  /** ProblemBookCrumbBar — Scratch, Canvas, Guide, and book appearance. */
  problemDesk: 'problem.desk',
} as const;
