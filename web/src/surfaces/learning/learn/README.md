# Learn feature structure

Each Learn capability owns a feature folder. Keep route-level composition at the feature root and place reusable implementation details in focused subfolders:

- `components/` for feature UI shared by more than one local surface.
- `hooks/` for stateful React behavior.
- `quiz/`, `runner/`, and similar named folders when a cohesive capability has its own components, state, and tests.
- Pure data, routing, and transformation modules beside the feature that owns them.

Keep tests beside the component or module they verify, and move CSS with the narrowest feature that owns it.

## My Learning

`/learn` opens with an interactive binary search example and topic shortcuts
built from the live catalog. The lesson covers both successful and unsuccessful
searches. Its Practice button selects the corresponding worked problem below.
Guided practice pairs each problem with sample input, expected output, and
step-by-step reasoning. The six examples in `dashboard/arcade/arcadeContent.ts`
work without a live problem record. The studio and game actions depend on a
matching catalog item and use the existing access checks.

The dashboard follows the application theme. Accounts that save open directly
on the Learning Command Center with the interactive warm-up lab tucked in a
disclosure drawer below; everyone else opens on the interactive binary search
lab with a save strip.

The dashboard's **Ready now** filter shows unfinished, unlocked steps with an action.
The time estimate totals their known durations. A plus sign means some durations are missing.
Signed-in and local dashboards also surface an interview countdown & sprint pacer banner,
unified cross-surface reviews, unified mistakes + weak-pattern triage, quick interview launch
controls, and a problem-confidence triage strip (`solid`, `shaky`, `revisit`, `tricky-edge`).

## Courses and certifications

The syllabus keeps the course and selected section visible while scrolling. In a focused Studio lesson, checkpoint, or problem, use the course or section link above the workspace to return to its syllabus.

Course topics can be filtered by format and sorted by remaining study time. Start the first
matching topic from the search results. In a syllabus, choose required work or due reviews
and expand long chapters together.

Certifications search matches track titles, descriptions and requirements. Sort by progress
or ladder order. The standalone page keeps the selected status in `?trackStatus=` so links
open with that filter. Embedded views keep the selection local.

## Checkpoints

Use the question selector to jump to any question. **Flag and continue** keeps the current answer
and marks the question for review. **Clear answer** removes the selection and returns focus to the
question. Answer every question before submitting.

## Study lists

Use **List** on a problem to search your study lists by name or description. **In list** shows
only the lists containing the current problem. The picker waits for each change to finish before
accepting another.

In Practice, search custom lists by name or description, sort by progress and show unfinished
lists only. These filters apply to the shelf and leave each list's problem order intact.

## Interview setup and code insights

Use the arrow keys to choose daily practice minutes, and pick an interview level target (`L3`, `L4`, or `L5`) alongside the date. The date field shows the countdown and flags
invalid dates before saving. If a reminder fails to save, retry or continue without reminders.

In Studio, toggle **Interview Mode** for a 4-phase 45-minute timer, clarifying-question checklist, edge-case defense checklist, and 4-axis hiring self-rubric with Markdown debrief export. Mark problem confidence with a 1-line gotcha cue, press `?` for the shortcut HUD, or use the Library's **Paste & Test** and blind-mock presets.

In **Analyze code**, expand the function or method list to see the full outline, review the Interview Bottleneck Check, refresh after editing, and use **Copy analysis** to copy the report without the source.

## Solution review

After a passing run, compare both estimated time and auxiliary space complexity against the published target, copy the aloud Complexity Defense talk-track, flag suboptimal solutions to revisit in one click, diff submissions against the previous accepted attempt, and jump to post-solve **Related Twists** follow-ups. Re-read the current editor buffer to review edits, or choose **Review accepted code** to return to the source that passed the suite.

## Mobile Swipe

The library filters courses by completion and difficulty. Select an individual row to
practice while filters are active. Search shows the number of swipe-ready items in each
topic. Use **Swipe ready** to restrict results to accessible deck items and **Show more results**
to see the next 20. A topic with no playable items opens its first problem page.

## Course map and lesson shortcuts

Search course steps by title or topic and filter by completion or review status. **Jump to next
step** clears the filters and reveals the next available step. In a lesson, use **Jump to section**
to navigate the outline, **Code lab** to cycle through examples and **Top** to return to the start.

## Shared interview questions

Practice links at `/learn/questions` show written progress and let you jump to the first unanswered
prompt. Use **Unanswered only** to hide completed answers while keeping the draft in this tab.
Take-home links count written or recorded answers, show the character limit and let you return to
missed questions before submission. Only the final Submit action sends answers to the interviewer.

## Code to Pattern

Press Ctrl+Enter or Cmd+Enter in the editor to focus the analysis. **Compare with next snippet**
keeps the pattern, complexity estimates and room from the current result visible when you change
the code. **Copy analysis** copies the explanation and recommendation without the source snippet.

## Tech Encyclopedia

`tech/` is the encyclopedia at `/learn/tech` and `/learn/tech/:skillId`: study guides, interview
practice and reference data for each topic.

- **Home** lists due reviews, the study guides, then every topic by category. The mode bar opens
  Interview prep, the question bank, comparisons, stacks, roadmaps, the Back-of-the-Envelope
  Capacity Estimator (`?mode=capacity`), the 45-Minute System Design Blueprint Worksheet (`?mode=blueprint`), and the ADR generator.
  The topic grid respects index filters and can narrow the results to topics with due reviews,
  guides or questions that have never been practiced.
- **A topic** has four tabs. `Learn` shows the guide concept by concept, with its recall questions
  beside the text, or the reference guide when no study guide exists. `Interview` lists every
  question alongside a collapsible **60-Second Interview Cheat Card**, `Practice` holds the quiz, flashcards, snippets and incidents, and `Reference` holds the
  rest of the entry. `?concept=<id>` opens a guide at one concept.
- **Interview prep** (`?mode=prep`) builds a session for a role, a resume or chosen topics, or runs
  the questions that are due. `?run=` holds the running session, so a reload keeps it.
  Pause a session, use **Answer later** to move a draft to the end, or practice missed questions
  from the results. In the question bank, combine search terms, practice out loud with the built-in
  2-minute spoken timer + 3-point Senior self-check, and move through results with the
  arrow keys, Home and End. **Clear filters** restores the full list.
- **Flashcards** support type filters, numeric grading shortcuts and a review of missed cards.
  **Comparisons** let you filter dimensions, copy the visible rows and swap the two technologies.
  **Stacks** track each checklist independently. Show remaining checks or reset the current stack.

Every graded question is scheduled with FSRS, like problem reviews. `prep/useTopicReviews.ts` grades
on the device first. For accounts that save, it then sends the grade to
`POST /api/learning/tech-prep/reviews/grade`, where the server computes the card that is kept in
`tech_prep_question_reviews`, and drops the device copy. Guests keep the device copy and send it when
they sign in. A grade also counts toward the streak, and the dashboard shows what is due. Question
IDs identify saved cards, so never rename a published one.

Other saved state uses `/api/learning/tech-prep/*` (`tech_prep_profiles`, `tech_prep_skill_state`,
`tech_prep_quiz_attempts`). Study Pack printing is authorized through `printable-packs`.

The entries are authored in the sibling
[linear-encyclopedia](https://github.com/LinearBits/linear-encyclopedia) repository and reach Learn as
`@linearbits/encyclopedia` (`web/src/content/techSkills.data.ts`). Study guides come from its `/guides`
export, which downloads one guide at a time. Keep entries focused on explanation, trade-offs, and failure
modes rather than turning them into full courses.
An entry lists the course lessons the package's `LESSON_LINKS` table names, titled
by the live catalog, and each of those lessons shows the entries as chips in its
guide; the chips load the table and the entry names after the lesson paints.
`npm --prefix web run export-tech-skills` updates the backend bootstrap catalog. Existing database
catalogs require a canonical migration that preserves editor-authored content;
changing the bootstrap alone does not update them. The same API catalog supplies
résumé explanations and skill interview preparation, so question order matters:
the first question supplies the preparation flow's concept prompt and guidance.

## Memory room vs Memory rooms

The Memory Worlds picker searches names and descriptions across 2D and 3D worlds. Palace progress filters apply to the 2D list. Resume opens the last visited palace when it matches the current filters.

`memory-room/` here is one problem's room: the plate, its preview and dialog shell (`MemoryRoomDialogShell`), and the
catalog of rooms the viewer may open (`problemMemoryRooms`). `memory-rooms/` holds the house's index and walk order. The
house screens and the memory course are in the sibling [linear-memory-language](https://github.com/LinearBits/linear-memory-language) repository, which
mounts into Learn at build time. Problem-plate `.w800.webp` URLs are rewritten in `web/src/lib/memory/memoryRoomPlate.ts`,
so Learn serves the smaller image instead of a missing CDN file.

## Pager scope

`plans/` paths in this section are relative to this folder. Every "next problem" control resolves through `web/src/store/study/pagerItems.ts` (`pagerItemsForItem`): the studio pager, ←/→, the sidebar list, the replay dialog, and the memory-room dialog. A running plan's steps come first; then the list the learner opened from, held in one session slot (`web/src/store/study/galleryPagerSession.ts`, `source: 'library' | 'practice'`); then browse, course, and category order. Practice surfaces open problems through `plans/practicePagerScope.ts` so a plan never pages into the catalog, and the Library only replaces a Practice set when a row is opened. During a run those controls call `stepPlanRunTo` (`web/src/store/study/planRunSignal.ts`) so the runner moves instead of a problem opening beside it. The Memory House walks the same Practice set while the open room belongs to it.

## Depending on another feature

A feature may depend only on features it already depends on. `SHELL_SLICE_EDGES`
in `scripts/lib/layers.mjs` freezes the graph at today's pairs and
`check:boundaries` fails on a new one, so reaching into a feature that nothing
here reached before is a deliberate manifest edit — the moment to ask whether the
shared thing belongs in a lower layer instead.

Depth is not what is enforced. An `index.ts` barrel is the right public face for
a feature with one, but many slices have none, and a barrel can pull a large
library onto a route that does not need it. Importing a specific module out of
another feature is the bundle-safe default here, not a smell. `SHELL_BARREL_ONLY_ZONES` names the few features whose barrel is worth
defending.

## Registering a new Learn surface

The layer graph is not enough. A new page also needs the route checklist in
[docs/EXTENDING.md](../../../../../docs/EXTENDING.md#checklist-for-a-learner-facing-page):
one `<id>.route.ts` declaration next to the page, which generates its
`ROUTE_DEFS` record, `ROUTES` entry, nav gate, SEO rows and warm-up path. A hub that belongs inside Learn Studio reuses `learn` /
`plans` / `workspace` instead of a new top-level page.
