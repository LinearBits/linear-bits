/**
 * Problems allowed to have NO entry in `GENERATED_SIMILAR_PROBLEMS`.
 *
 * `scripts/build-similar-problems.mts` emits a key only when a problem keeps at
 * least one neighbour, so an uncovered problem is silent: the panel falls back
 * to `catalog.adjacent()` and shows the previous/next problem in the global
 * order labelled "Nearby in the path", which reads like a real match but is
 * just the pager. The generator rejects every uncovered id not listed here, and
 * `similarProblems.test.ts` re-asserts the same set against the emitted
 * artifact, so a problem cannot fall out of the graph unnoticed again.
 *
 * WHY THESE ARE UNCOVERED. `tagsById` drops every tag in `CATEGORY_ONLY_TAGS`
 * (the course slugs and their singular/plural twins), because "both are filed
 * under `array`" is not evidence of shared technique. Each problem below is
 * tagged ONLY with such slugs, so its kept-tag vector is empty, its pattern
 * cards are empty, and the two heaviest technique terms — `7 * cosine(mechanic
 * cards)` and `5 * cosine(tags)` — are structurally zero. What is left of the
 * score differs per entry and each `reason` records the measurement: for most
 * of them nothing reaches the `transferable >= 1.5` gate at all, so every
 * candidate scores 0; for others the residual technique terms and named echoes
 * do clear the gate and still land under `MIN_SCORE` —
 * `prep-streams-io-file-line-iterator` peaks at 4.52. Curriculum can never
 * be what carries one of these over the gate: `curriculumBackstop` contributes
 * only once `parts.curriculum >= MIN_SCORE`, and a candidate scoring that much
 * on one part is already above `MIN_SCORE` in total, so it would be covered. For
 * most entries this is a content gap, not a threshold to tune. The stream
 * iterator remains stranded alone in `streams-io-foundation`.
 *
 * HOW AN ENTRY LEAVES THIS LIST. Add an honest technique tag to the problem in
 * packages/anim-animations (curated `src/<id>/index.tsx` meta, `src/imported/manifest.ts`
 * or `src/imported/prepManifest.ts`), rebuild that package's manifest, then rerun
 * `npm run build-plugin-meta` and `npm run build-similar-problems`; the
 * generator will then fail on the now-stale entry and tell you to delete it.
 * `candidateTags` records which tags were MEASURED to lift the problem over the
 * gate — a menu, not a recommendation. Nearly any technique tag clears it, and
 * a single tag makes the mechanic-card cosine 1.0 against every other holder of
 * that card, producing a generic list; the tag also renders as a pattern card,
 * a cheat sheet and a hint, so it must be true of the reference implementation.
 * Pick 2+ true tags and read the produced list before accepting it.
 */
export interface SimilarProblemsCoverageExemption {
  /** Why this problem earns no computed neighbour, specifically. */
  readonly reason: string;
  /**
   * Technique tags measured to give this problem at least one neighbour when
   * added on their own. Empty for structural exemptions, where the
   * corpus holds no true kin to be lifted towards — a tag there would invent a
   * neighbour rather than reveal one, so the fix is content or curriculum.
   */
  readonly candidateTags: readonly string[];
}

/** Measured with `MIN_SCORE = 5` and the `transferable >= 1.5` gate on 2026-09-17. */
export const SIMILAR_PROBLEMS_COVERAGE_ALLOWLIST: Readonly<
  Record<string, SimilarProblemsCoverageExemption>
> = {
  'heap-sort': {
    reason:
      'Missing a technique tag: tagged only ["array","sorting","heap"], all three category ' +
      'slugs, and it carries no `pattern` string either, so no candidate in the corpus reaches ' +
      'the transferable gate — every pair scores 0, not merely below MIN_SCORE.',
    candidateTags: [
      'two-pointers',
      'recursion',
      'divide-and-conquer',
      'bfs',
      'dfs',
      'simulation',
      'bit-manipulation',
      'grid',
      'queue',
      'deque',
      'priority-queue',
      'union-find',
      'topological-sort',
    ],
  },
  'imp-19-maximum-score-of-a-node-sequence': {
    reason:
      'Missing a technique tag: tagged only ["graph","greedy"], both category slugs, and its ' +
      'primary keeps top-three neighbour lists rather than an adjacency map, so no honest ' +
      'technique tag is on offer. Every candidate scores 0; the curriculum backstop that paired ' +
      'it with imp-17 fell under MIN_SCORE once imp-0-02 (clone graph) was retagged from greedy ' +
      'to hash-table in the 2026-09 content review.',
    candidateTags: [
      'two-pointers',
      'recursion',
      'divide-and-conquer',
      'bfs',
      'dfs',
      'simulation',
      'bit-manipulation',
      'grid',
      'queue',
      'deque',
      'priority-queue',
      'union-find',
      'topological-sort',
      'hash-table',
    ],
  },
  'imp-84-student-attendance-record-ii': {
    reason:
      'Missing a technique tag: its only tag is "dynamic-programming", a category slug, so the ' +
      'kept-tag vector is empty despite sharing topic `dynamic-programming-reference` with 26 ' +
      'other problems — a same-topic bonus alone never reaches the transferable gate.',
    candidateTags: [
      'two-pointers',
      'recursion',
      'divide-and-conquer',
      'bfs',
      'dfs',
      'simulation',
      'bit-manipulation',
      'grid',
      'queue',
      'deque',
      'priority-queue',
      'union-find',
      'topological-sort',
    ],
  },
  'prep-arrays-jump-game': {
    reason:
      'Missing a technique tag: tagged only ["array","greedy"], both category slugs, so both ' +
      'are dropped before the pattern cards are resolved. Its `greedy reach` pattern string is ' +
      'unique in the corpus, so the pattern signal has no sharer either and every candidate ' +
      'scores 0.',
    candidateTags: [
      'two-pointers',
      'recursion',
      'divide-and-conquer',
      'bfs',
      'dfs',
      'simulation',
      'bit-manipulation',
      'grid',
      'queue',
      'deque',
      'priority-queue',
      'union-find',
      'topological-sort',
    ],
  },
  'prep-arrays-find-majority-element': {
    reason:
      'Structural, not a tagging gap: its only tag is "array" and its Boyer-Moore voting ' +
      'pattern has no matching problem. Its former two neighbours were curriculum-only; ' +
      'after the two-pointer array tags were corrected, 0 candidates reach MIN_SCORE 5.',
    candidateTags: [],
  },
  'prep-arrays-max-product-of-subarray': {
    reason:
      'Structural, not a tagging gap: its only tag is "array" and its min/max product ' +
      'recurrence is unique here. Its former three neighbours were curriculum-only; ' +
      'after the two-pointer array tags were corrected, 0 candidates reach MIN_SCORE 5.',
    candidateTags: [],
  },
  'prep-arrays-max-profit-selling-stocks': {
    reason:
      'Structural, not a tagging gap: its only tag is "array" and its running minimum ' +
      'price method has no true peer here. Its former one neighbour was curriculum-only; ' +
      'after the two-pointer array tags were corrected, 0 candidates reach MIN_SCORE 5.',
    candidateTags: [],
  },
  'prep-arrays-self-exclude-product': {
    reason:
      'Structural, not a tagging gap: its only tag is "array" and its prefix/suffix product ' +
      'passes have no true peer here. Its former four neighbours were curriculum-only; ' +
      'after the two-pointer array tags were corrected, 0 candidates reach MIN_SCORE 5.',
    candidateTags: [],
  },
  'prep-math-base-26-encoding': {
    reason:
      'Missing a technique tag: its only tag is "math", a category slug. Its `bijective base ' +
      '26 encoding` pattern string is unique in the corpus, so the pattern signal has no ' +
      'sharer either and every candidate scores 0.',
    candidateTags: [
      'two-pointers',
      'recursion',
      'divide-and-conquer',
      'bfs',
      'dfs',
      'simulation',
      'bit-manipulation',
      'grid',
      'queue',
      'deque',
      'monotonic-stack',
      'priority-queue',
      'union-find',
      'topological-sort',
    ],
  },
  'prep-sliding-window-minimum-window-substring': {
    reason:
      'Missing a technique tag: tagged only ["sliding-window","array"], both category slugs. It ' +
      'is also the sole member of topic `sliding-window-foundation`, so no curriculum bonus is ' +
      'available, and no candidate clears the transferable gate (every pair scores 0).',
    candidateTags: [
      'two-pointers',
      'recursion',
      'divide-and-conquer',
      'bfs',
      'dfs',
      'simulation',
      'bit-manipulation',
      'grid',
      'queue',
      'deque',
      'priority-queue',
      'union-find',
      'topological-sort',
    ],
  },
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': {
    reason:
      'Missing a technique tag: tagged only ["sorting","greedy"], both category slugs, so ' +
      'nothing survives into the kept-tag vector and every candidate scores 0.',
    candidateTags: [
      'two-pointers',
      'recursion',
      'divide-and-conquer',
      'bfs',
      'dfs',
      'simulation',
      'bit-manipulation',
      'grid',
      'queue',
      'deque',
      'priority-queue',
      'union-find',
      'topological-sort',
    ],
  },
  'prep-streams-io-file-line-iterator': {
    reason:
      'Structural, not a tagging gap: it is alone in topic `streams-io-foundation` while its 11 ' +
      'streams-io siblings live in `prep-streams-io-all`, and `placeById` is first-wins, so it ' +
      'can never earn a curriculum bonus from them. Its only tag, "design", is a category slug. ' +
      'Its best candidate (prep-streams-io-count-words-in-file) reaches 4.52 against MIN_SCORE ' +
      '5. The fix is a curriculum decision — move it into `prep-streams-io-all` — not a tag.',
    candidateTags: [],
  },
  'prep-strings-find-anagram-substring-indices': {
    reason:
      'Missing a technique tag: tagged only ["string"], a category slug, and its pattern string ' +
      '(`Sliding window freq`) matches no other problem. In `prep-strings-all` the curriculum ' +
      'term carried it; rehomed into `prep-sliding-window-all` on 2026-11-04, nothing clears ' +
      'the gate. Measured: adding `two-pointers` alone lifts it, but only to the generic ' +
      'two-pointer trio (Two Sum II, Linked List Cycle, Squares of a Sorted Array).',
    candidateTags: ['two-pointers'],
  },
  'prep-strings-word-wrap': {
    reason:
      'Missing a technique tag: tagged only ["string","dynamic-programming"], both category ' +
      'slugs, so its kept-tag vector is empty and every candidate scores 0 despite the ' +
      '`dynamic programming over line breaks` pattern string.',
    candidateTags: [
      'two-pointers',
      'recursion',
      'divide-and-conquer',
      'bfs',
      'dfs',
      'simulation',
      'bit-manipulation',
      'grid',
      'queue',
      'deque',
      'priority-queue',
      'union-find',
      'topological-sort',
    ],
  },
  'imp-49-kth-largest-element-in-an-array': {
    reason:
      'Structural, not a tagging gap: same-titled twin of prep-hash-maps-find-kth-largest (both LC 215, pending merge): its ' +
      'only tag, "quickselect", is shared with nothing but that twin, and the generator ' +
      'discards a same-titled candidate, so its one real neighbour never shows. Leaves this ' +
      'list when the duplicate merge lands.',
    candidateTags: [],
  },
  'prep-hash-maps-find-kth-largest': {
    reason:
      'Structural, not a tagging gap: same-titled twin of imp-49-kth-largest-element-in-an-array (both LC 215, pending merge): ' +
      'its only tag, "quickselect", is shared with nothing but that twin, and the generator ' +
      'discards a same-titled candidate, so its one real neighbour never shows. Leaves this ' +
      'list when the duplicate merge lands.',
    candidateTags: [],
  },
};
