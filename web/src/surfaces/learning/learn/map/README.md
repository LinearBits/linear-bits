# Course Map

`web/src/surfaces/learning/learn/map/` owns the unified Courses route (`/learn/map` and `/learn/map/<courseId>`); its URL state is in `web/src/lib/navigation/learnMapRoute.ts`.

At `/learn/map`, `CourseAtlas` keeps one full-height React Flow canvas mounted as the learner moves between the catalog and course maps. The catalog connects each current shelf to its course, guide, and enabled lab entries. Use the switcher above the map or search (`/`) to find a course. The zoom, fit, and overview controls navigate the active graph.

- The `topic` query opens a course graph directly. Existing `graph=1`, `?view=roadmap`, and `?view=flowchart` links continue to work, and an inline **Atlas Mode Switcher** toggles directly between Catalog, DSA Roadmap, and Pattern Flowchart. All courses returns to the catalog on the same canvas.
- Course details contains progress, the description, topic previews, references, Start or Resume, Explore path, and Full syllabus. Required steps retain search, filters, and prerequisite conditions.
- Study and review opens the catalog’s recommendations, due reviews, plan information, Tech Encyclopedia, and timed mock interview. A recall link opens this panel with the last answer. Reviewing a problem still opens Run.
- DSA topics use the authored prerequisite graph, sheet filters, mastery, and topic inspector. Structured courses connect their chapters and topics using curriculum prerequisites or authored order and open the chapter inspector. The Pattern Flowchart connects authored questions to their choices and includes a **Constraint-to-Complexity Calculator**, **Python / TypeScript / Go / Java** starter template switcher, an interactive **Pattern Flash-Test**, sample problems, and DSA topic jumps.

Drill-down pages (`CourseTopicsPage` and `CourseSyllabus`) share the same neutral Studio palette, defaulting syllabi to a structured list layout with an optional Cards view plus an **Interview Essentials** quick filter and confidence triage summary bar.

Course Map entries opened from the Atlas record their distance from it in browser history. The Course Map back button uses that entry after Forward, reload, or reopening a course. A well-formed course link waits for the live catalog before reporting a missing course. Review badges refresh against the shared minute clock while the map stays open.
