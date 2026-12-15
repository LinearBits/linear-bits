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

The dashboard follows the application theme. The search visualization and
game previews keep a dark background in both themes. The Game Dojo dialog
opens over the page. Accounts that save get the command center below the games,
and everyone else gets a save strip.

## Tech Encyclopedia

`tech/` is the Full-Stack Tech Prep Hub and definition reference at `/learn/tech` and
`/learn/tech/:skillId`. Its overview presents a ruled-paper Notebook Command Grid with domain
presets, Grouped/A–Z/Starred/Active views, reorderable category folders, per-skill mastery rings,
stars, and a cross-topic Study Pack print cart (`TechStudyPackDrawer`, authorized via
`printable-packs`). Each skill entry retains the Excalifont ruled-paper notebook skin and provides
four folder tabs (`Guide`, `Theory Q&A` with 30s TL;DR vs. Deep Dive and Pro timed rubric drills,
`Quiz & Cards` with keyboard-first `1–4`/`D`/`Enter` MCQs carrying instant built-in explanations
and the 800-card flashcard deck, and `Code & Incidents` with 1-click Run-in-Scratch snippets and
interactive incident triage drills). Pro learners sync state through `/api/learning/tech-prep/*`
(`tech_prep_profiles`, `tech_prep_skill_state`, `tech_prep_quiz_attempts`). Interview questions
offer temporary local practice notes and collapsed answer guidance; changing topics clears those
notes.
The authored catalog in `src/content/techSkills/` includes one production scenario
per topic in `interview/`, existing fundamentals, and an experience question grounded
in the learner's actual work. Keep these focused on explanation, trade-offs, and
failure modes rather than turning entries into full courses.
An entry lists the course lessons the package's `LESSON_LINKS` table names, titled
by the live catalog, and each of those lessons shows the entries as chips in its
guide; the chips load the table and the entry names after the lesson paints.
`npm run export-tech-skills` updates the backend bootstrap catalog. Existing database
catalogs require a canonical migration that preserves editor-authored content;
changing the bootstrap alone does not update them. The same API catalog supplies
résumé explanations and skill interview preparation, so question order matters:
the first question supplies the preparation flow's concept prompt and guidance.

## Memory room vs Memory rooms

`learn/memory-room` is one problem's plate: decoder, study rail, Spatial dialog (`MemoryRoomDialog`), and the catalog of entitled rooms (`problemMemoryRooms`). `learn/memory-rooms` is the house — foyer, walk, and workspace over many doors. The house imports `@/shell/learn/memory-room/house` (plate alignment, scene explorer, study hooks, payload, and comparable solutions) and does not import the `decoder/` or `study/` barrels. `house` re-exports `memoryRoomPlateAlignment` from `decoder/plateClaim` as part of that façade. Problem-plate `.w800.webp` URLs are rewritten in `lib/memory/memoryRoomPlate` so Learn serves the derivative instead of a missing CDN file. The City Decoder quiz is registered from routing so this slice never imports `learn/memory-language`. `learn/problems` is company-tag chrome only.

## Pager scope

Every "next problem" control resolves through `studio/chrome/pagerItems.ts` (`pagerItemsForItem`): the studio pager, ←/→, the sidebar list, the replay dialog, and the memory-room dialog. A running plan's steps come first; then the list the learner opened from, held in one session slot (`studio/browser/galleryPagerSession.ts`, `source: 'library' | 'practice'`); then browse, course, and category order. Practice surfaces open problems through `plans/practicePagerScope.ts` so a plan never pages into the catalog, and the Library only replaces a Practice set when a row is opened. During a run those controls call `stepPlanRunTo` (`plans/planState/planRunSignal.ts`) so the runner moves instead of a problem opening beside it. The Memory House walks the same Practice set while the open room belongs to it.

## Depending on another feature

A feature may depend only on features it already depends on. `SHELL_SLICE_EDGES`
in `scripts/lib/layers.mjs` freezes the graph at today's pairs and
`check:boundaries` fails on a new one, so reaching into a feature that nothing
here reached before is a deliberate manifest edit — the moment to ask whether the
shared thing belongs in a lower layer instead.

Depth is not what is enforced. An `index.ts` barrel is the right public face for
a feature with one, but 43 of the 60 slices have none, and the `@/shell/canvas`
barrel once pulled Yjs and xyflow onto the Library route — so importing a
specific module out of another feature is the bundle-safe default here, not a
smell. `SHELL_BARREL_ONLY_ZONES` names the few features whose barrel is worth
defending.

## Registering a new Learn surface

The layer graph is not enough. A new page also needs the route checklist in
[docs/EXTENDING.md](../../../../../docs/EXTENDING.md#checklist-for-a-learner-facing-page):
one `<id>.route.ts` declaration next to the page, which generates its
`ROUTE_DEFS` record, `ROUTES` entry, nav gate, SEO rows and warm-up path. A hub that belongs inside Learn Studio reuses `learn` /
`plans` / `workspace` instead of a new top-level page.
