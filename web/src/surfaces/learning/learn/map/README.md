# Course Map

`web/src/surfaces/learning/learn/map/` owns the unified Courses route (`/learn/map` and `/learn/map/<courseId>`); its URL state is in `web/src/lib/navigation/learnMapRoute.ts`.

At `/learn/map`, `CourseAtlas` opens the full catalog. Selecting a course previews its progress, reviews, next step and linked reference material. Topic previews list the required steps by section and show unmet prerequisites. Longer lists start with nine steps and can expand in place. The course path opens only after the learner chooses Explore path.

- With no course selected, Study next offers up to three accessible steps, prioritizing recent work. Due for review lists available items in queue order. Reviewing a problem opens Run and preserves the return to the map.
- The catalog grid becomes a left rail in a detailed path. Both list every course section (`Interview prep`, `Programming languages`, `CS & Math Foundations`, `More courses`, and dev-only `Labs`), with search (`/`) and progress filters.
- The `topic` query selects a preview. Adding `graph=1` opens its path. The onboarding link uses `recall` and `recallResult` to show the last recall answer without changing completion.
- The overview offers the Tech Encyclopedia and the timed mock interview when available. A signed-in learner with access and an active plan goes to that plan. Other learners continue through Practice after signing in.
- The right stage opens with a slim contextual header (`Resume` / `Start` + `Full syllabus`) and renders the interactive prerequisite graph (`SkillRoadmapView`) for DSA tracks, a connected chapter progression path (`CourseChapterMap`) for structured courses, or the interactive `PatternFlowchartView`. Deep links with `?view=roadmap` and `?view=flowchart` pre-select those entries.
- Selecting a topic or chapter node opens a slide-over inspector drawer (`RoadmapTopicDrawer` / `CourseChapterDrawer`) for quick practice or jumping into the full syllabus (`/learn/map/<courseId>`).

Drill-down pages (`CourseTopicsPage` and `CourseSyllabus`) share the same neutral Studio palette, defaulting syllabi to a structured list layout with an optional Cards view.

Course Map entries opened from the Atlas record their distance from it in browser history. The Course Map back button uses that entry after Forward, reload, or reopening a course. A well-formed course link waits for the live catalog before reporting a missing course. Review badges refresh against the shared minute clock while the map stays open.
