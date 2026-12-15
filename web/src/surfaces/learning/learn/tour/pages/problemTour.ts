import { TOUR_ANCHORS } from '../tourAnchors';
import type { PageTour } from '../tourScript';

export const PROBLEM_TOUR: PageTour = {
  surface: 'problem',
  name: 'Problem page',
  steps: [
    {
      id: 'problem-title',
      route: 'problem',
      anchor: TOUR_ANCHORS.problemTitle,
      side: 'bottom',
      kicker: 'Problem page',
      title: 'A problem opens as a book',
      body: [
        'The left page is the problem: a short brief and its test cases. The right page is for remembering it: the Scene Book picture and the solution code.',
        'Save and tag it from the masthead; the Library’s Saved filter finds it again.',
      ],
    },
    {
      id: 'problem-study',
      route: 'problem',
      anchor: TOUR_ANCHORS.problemStudy,
      side: 'bottom',
      kicker: 'See it work',
      title: 'Watch it before you write it',
      body: [
        'Animate plays the solution step by step beside its code. Memory Room opens this problem’s memory room, and Games opens its Game Dojo levels when it has them.',
      ],
    },
    {
      id: 'problem-brief',
      route: 'problem',
      anchor: TOUR_ANCHORS.problemBrief,
      side: 'right',
      kicker: 'The left page',
      title: 'Brief, then test cases',
      body: [
        'The brief restates the task in a few plain points. Test Cases lists the worked examples, each with its input and the output it should give.',
      ],
    },
    {
      id: 'problem-aside',
      route: 'problem',
      anchor: TOUR_ANCHORS.problemAside,
      side: 'left',
      kicker: 'The right page',
      title: 'A picture and the answer',
      body: [
        'The Scene Book draws this problem as a scene to remember it by. Solution code holds the reference answer to type along with.',
        'Edit & Run sends the code to a scratch pad or the Run page to write and test your own.',
      ],
    },
    {
      id: 'problem-desk',
      route: 'problem',
      anchor: TOUR_ANCHORS.problemDesk,
      side: 'bottom',
      kicker: 'On the desk',
      title: 'Tools for working it out',
      body: [
        'Scratch opens a pad tied to this problem, Canvas your study canvas for it, and Guide lets you circle the words in the brief that matter.',
        '← and → turn to the previous or next problem; ↓ at the end of the page moves on to Run.',
      ],
      primaryLabel: 'Done',
    },
  ],
};
