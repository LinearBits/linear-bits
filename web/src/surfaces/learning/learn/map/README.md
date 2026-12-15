# Course Map

`web/src/surfaces/learning/learn/map/` is the course map (`/learn/map/<courseId>`); its URL state is
in `web/src/lib/navigation/learnMapRoute.ts`.

At `/learn/map`, the featured lesson follows the learner’s next step or due review.
The topic path opens individual syllabi. Each course card opens the overview, and its
lesson button opens the item directly. Search includes topic names, section titles and
the next step shown on the card.

Course-map previews open on a still and play video on request. Escape closes the preview before it
can navigate the map. A change to reduced motion stops playback, and a failed preview can be retried
in place.

Course Map entries opened from the Atlas record their distance from it in browser history.
The Course Map back button uses that entry after Forward, reload, or reopening a course. A
well-formed course link waits for the live catalog before reporting a missing course. Review
badges refresh against the shared minute clock while the map stays open.
