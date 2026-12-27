# Problem Catalog — by Category

Counts are problems per wing (course) in the authored catalog. The per-category pages below list the 2026-10-27 placement and titles; run `npm --prefix web run catalog:export-csv` for the current ids, titles, wings, and difficulties.

Catalog contains **391 problems**; 391 listings across 22 categories.

| Category                                      | Problems |
| --------------------------------------------- | -------- |
| [Arrays](arrays.md)                           | 21       |
| [Strings](strings.md)                         | 33       |
| [Hash Maps](hash-maps.md)                     | 11       |
| [Linked Lists](linked-lists.md)               | 19       |
| [Stacks & Queues](stacks-queues.md)           | 13       |
| [Trees](trees.md)                             | 47       |
| [Tries](tries.md)                             | 5        |
| [Heaps](heaps.md)                             | 5        |
| [Matrices](matrices.md)                       | 18       |
| [Database](database.md)                       | 11       |
| [Backtracking](backtracking.md)               | 20       |
| [Graphs](graphs.md)                           | 33       |
| [Binary Search](binary-search.md)             | 13       |
| [Dynamic Programming](dynamic-programming.md) | 29       |
| [Greedy](greedy.md)                           | 5        |
| [Sliding Window](sliding-window.md)           | 6        |
| [Sorting](sorting.md)                         | 12       |
| [Intervals](intervals.md)                     | 10       |
| [Prefix Sum](prefix-sum.md)                   | 5        |
| [Math](math.md)                               | 39       |
| [Streams & I/O](streams-i-o.md)               | 12       |
| [System Design](system-design.md)             | 24       |

## Catalog rules

- **One title per problem.** The problem's own content title in `packages/anim-animations` (curated `src/<id>/index.tsx`, `src/imported/manifest.ts`, `src/imported/prepManifest.ts`) is the only title. Catalog items do not override it; page titles, the content API, and memory rooms read it.
- **Title Case.** AP Title Case: every word capitalized except `a, an, the, and, or, nor, but, if, of, in, on, at, to, by, for, as, via, vs, per` inside the title. Known LeetCode problems use their public problem name cased by this rule (LeetCode itself capitalizes `with`, `from`, and `into` in some titles and not others), and a clause is set off with a hyphen as LeetCode does (`Two Sum II - Input Array Is Sorted`), never a dash. Never use `·` or `|` in a title — those separate page titles.
- **Difficulty.** Problems with a public reference equivalent carry its difficulty (`web/src/content/problemReference.ts`); corrections go in `web/scripts/data/reviewed-difficulty.json`. Only exact equivalents are mapped — a variant with a different return shape or constraints is left out — and one LeetCode number maps to one problem unless the pair is a documented duplicate.
- **Wings.** Every wing holds at least five problems. Prep reference problems whose reference solution teaches another wing's technique are placed there by `web/src/content/prepReferenceRehoming.ts`, with a migration that moves the live rows. A move must leave the problem's memory-room art unchanged (room art resolves partly by wing, so Kth Largest in Stream and Find Median in Stream stay in Streams & I/O) and give it a reviewed card in the new wing's memory hub: a manifest entry for a data-structure hub (`dataStructureMemoryCardManifest.ts`) or a district classifier match for an algorithm hub (`memoryHubRegistry.ts`). A move can shift a derived difficulty, so a moved problem without a public reference gets a `reviewed-difficulty.json` entry. Curated topics stay in the wing whose checkpoint tests them (Sorting › Sorting algorithms, Trees › Prefix trees); moving one moves its checkpoint questions with it. The sorting algorithms (Bubble, Selection, Insertion, Merge, Quick, and Heap Sort) left Arrays for Sorting in 2026-11 (`SORTING_ALGORITHMS_TOPIC` in `web/src/content/foundationCourses.ts`, migration 374), and the Arrays checkpoint now tests only two pointers and sliding windows.
- **Ids are permanent.** Learner progress, reviews, marks, notes, and memory-room records are keyed by item id, so a duplicate is merged, never deleted: the secondary twin becomes a retired alias of its primary (`SAME_PROBLEM_TWINS` in `web/src/lib/content/catalogTwins.ts`, server table `item_aliases`, migration 375 for the first 18 pairs). The migration moves the learner rows to the primary; Learn folds the twin through `LEGACY_ITEM_ALIASES`, leaves it out of learner catalogs, and 301s its URL to the primary; the API canonicalises it at every edge (`backend/internal/platform/itemalias`). A new pair needs a forward migration that adds it to `item_aliases` and repeats 375's merge. A truncated or misleading id keeps its id and gets a public URL slug in `web/src/content/publicProblemSlugs.ts`: `/learn/problems/<slug>` resolves to the id, every link, sitemap row, shell, and canonical uses the slug, and the old `/learn/problems/<id>` answers 301 (`public/seo-redirects.json`, written by `build-seo-assets`). A published slug never changes.

`npm --prefix web exec vitest run src/content/catalogLint.test.ts` enforces these rules; `npm --prefix web run catalog:check-difficulty` prints the difficulty comparison.
