# Course Map

`web/src/surfaces/learning/learn/map/` owns the unified Courses route (`/learn/map` and `/learn/map/<courseId>`); its URL state is in `web/src/lib/navigation/learnMapRoute.ts`.

At `/learn/map`, `CourseAtlas` merges the course catalog and interactive curriculum maps into a single master-detail workspace:

- The left rail lists every course section (`Interview prep`, `Programming languages`, `CS & Math Foundations`, `More courses`, and dev-only `Labs`), folding `DSA Skill Map` and `Pattern Flowchart` directly into the catalog alongside search (`/`) and progress filters (shown once a learner has progress).
- The right stage opens with a slim contextual header (`Resume` / `Start` + `Full syllabus`) and renders the interactive prerequisite graph (`SkillRoadmapView`) for DSA tracks, a connected chapter progression path (`CourseChapterMap`) for structured courses, or the interactive `PatternFlowchartView`. Deep links with `?view=roadmap` and `?view=flowchart` pre-select those entries.
- Selecting a topic or chapter node opens a slide-over inspector drawer (`RoadmapTopicDrawer` / `CourseChapterDrawer`) for quick practice or jumping into the full syllabus (`/learn/map/<courseId>`).

Drill-down pages (`CourseTopicsPage` and `CourseSyllabus`) share the same neutral Studio palette, defaulting syllabi to a structured list layout with an optional Cards view.

Course Map entries opened from the Atlas record their distance from it in browser history. The Course Map back button uses that entry after Forward, reload, or reopening a course. A well-formed course link waits for the live catalog before reporting a missing course. Review badges refresh against the shared minute clock while the map stays open.
