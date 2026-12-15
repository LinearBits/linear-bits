import { describe, expect, it } from 'vitest';
import { DOJO_GAMES } from '@/content/dojo/dojoRegistry';
import { AUTHORED_PROBLEM_DOJO_PLUGIN_IDS } from '@/content/dojo/problem/_generated/problemDojoPluginIds';
import { PROBLEM_ARCADE_ENGINES } from './_generated/problemArcadeIndex';
import {
  PROBLEM_ARCADE_ENGINE_KINDS,
  PROBLEM_ARCADE_ENGINE_RULES,
  PROBLEM_ARCADE_UNMATCHED_DESIGN_IDS,
  problemArcadeEngineFor,
  problemArcadeEngineForFamily,
} from './problemArcadeEngines';
import { hasProblemArcadeGame, problemArcadeEngineForPlugin } from './problemArcadeCatalog';
import { problemArcadeGameIdForPlugin } from './problemArcadeId';
import { problemHandsOnGame } from '@/store/dojo/problemHandsOnGame';

/** What a problem's hands-on control opens: its own arcade game, or nothing. */
function handsOnDojoIdFor(pluginId: string): string | null {
  return hasProblemArcadeGame(pluginId) ? problemArcadeGameIdForPlugin(pluginId) : null;
}

describe('per-problem dojo routing', () => {
  it('gives every arcade problem a hands-on Dojo that no other problem shares', () => {
    const ids = AUTHORED_PROBLEM_DOJO_PLUGIN_IDS.map(handsOnDojoIdFor).filter(
      (id): id is string => id !== null,
    );
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);

    // And never one of the shared pattern games, whose name would repeat across
    // every problem of that pattern.
    const patternGameIds = new Set(DOJO_GAMES.map((game) => game.id));
    for (const id of ids) expect(patternGameIds.has(id)).toBe(false);
  });

  it('maps a problem to a keyboard game only through its own training family', () => {
    for (const [pluginId, kind] of Object.entries(PROBLEM_ARCADE_ENGINES)) {
      expect(PROBLEM_ARCADE_ENGINE_KINDS, pluginId).toContain(kind);
      expect(problemArcadeEngineForPlugin(pluginId), pluginId).toBe(kind);
      expect(AUTHORED_PROBLEM_DOJO_PLUGIN_IDS, pluginId).toContain(pluginId);
    }
    // A family without an exact keyboard game stays unmapped.
    expect(problemArcadeEngineForFamily('sql')).toBeUndefined();
    expect(
      problemArcadeEngineFor(
        { id: 'prep-database-latest-order-per-customer', pattern: 'ROW_NUMBER per customer' },
        'sql',
      ),
    ).toBeUndefined();
    expect(problemArcadeEngineForFamily('design')).toBeUndefined();
    expect(problemArcadeEngineForFamily('two-pointers')).toBeUndefined();
    expect(problemArcadeEngineForFamily('binary-search')).toBeUndefined();
    expect(problemArcadeEngineForFamily('graph-traversal')).toBeUndefined();
    expect(problemArcadeEngineForFamily('unweighted-shortest-path')).toBeUndefined();
    expect(problemArcadeEngineForFamily('tree')).toBe('canopy');
    expect(problemArcadeEngineForPlugin('not-an-authored-problem')).toBeUndefined();
    expect(hasProblemArcadeGame('')).toBe(false);
  });

  it('lets a named technique beat the family default', () => {
    // Every kind of dynamic programming is one family, so the family alone
    // would send all of these to Coin Forge's 1-D coin table.
    const dp = 'dynamic-programming' as const;
    expect(problemArcadeEngineFor({ pattern: 'Two-dimensional edit-distance DP' }, dp)).toBe(
      'weave',
    );
    expect(problemArcadeEngineFor({ pattern: 'Interval dynamic programming' }, dp)).toBe('span');
    expect(problemArcadeEngineFor({ pattern: 'DP with 6 states' }, dp)).toBe('turnstile');
    // …and a DP problem no rule recognises still gets the family default.
    expect(problemArcadeEngineFor({ pattern: 'Coin change bottom-up' }, dp)).toBe('forge');
    expect(PROBLEM_ARCADE_ENGINES['imp-56-squares-of-a-sorted-array']).toBeUndefined();
  });

  it('uses a keyboard game only when its moves are the problem moves', () => {
    expect(
      Object.entries(PROBLEM_ARCADE_ENGINES)
        .filter(([, kind]) => kind === 'pincer')
        .map(([id]) => id),
    ).toEqual(['two-sum-sorted']);
    expect(Object.values(PROBLEM_ARCADE_ENGINES)).not.toContain('flood');
    expect(
      Object.entries(PROBLEM_ARCADE_ENGINES)
        .filter(([, kind]) => kind === 'bisect')
        .map(([id]) => id),
    ).toEqual(['binary-search', 'binary-search-recursive']);
    expect(problemHandsOnGame({ pluginId: 'two-sum-sorted', title: 'Two Sum II' })?.kind).toBe(
      'arcade',
    );

    for (const id of [
      'prep-linked-lists-find-intersection-of-two-lists',
      'prep-sorting-3sum',
      'imp-22-find-degree-of-vertex',
      'imp-80-race-car',
      'imp-12-shortest-path-in-binary-matrix',
      'imp-46-search-in-rotated-sorted-array',
      'imp-53-find-first-and-last-position-of-element-in-sorte',
      'imp-54-find-peak-element',
      'imp-66-longest-increasing-subsequence',
      'prep-math-square-root',
    ]) {
      expect(handsOnDojoIdFor(id), id).toBeNull();
      expect(problemHandsOnGame({ pluginId: id, title: id }), id).toBeNull();
    }
  });

  it('keeps Backtracking games only where their controls teach the problem algorithm', () => {
    const matched = {
      'n-queens': 'queens',
      'imp-26-subsets': 'choose',
      'imp-27-combinations': 'choose',
      'imp-28-combination-of-subset-strings': 'odometer',
      'imp-29-combination-sum-ii': 'choose',
      'imp-32-generate-binary-strings': 'odometer',
      'imp-36-letter-combinations-of-a-phone-number': 'odometer',
      'imp-37-maximum-length-of-a-concatenated-string-with-uni': 'mask',
      'imp-42-cartesian-product-of-multiple-arrays': 'odometer',
      'imp-44-word-search': 'trail',
    } as const;
    for (const [id, kind] of Object.entries(matched)) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBe(kind);
    }
    for (const id of [
      'imp-30-decode-numbers',
      'imp-31-expression-add-operators',
      'imp-33-strobogrammatic-number-ii',
      'imp-34-generate-parentheses',
      'imp-38-nested-list-weight-sum',
      'imp-39-different-ways-to-add-parentheses',
      'imp-40-restore-ip-addresses',
      'imp-41-permutations',
      'imp-43-permutations',
      'imp-45-word-search-ii',
    ]) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBeUndefined();
      expect(handsOnDojoIdFor(id), id).toBeNull();
    }
  });

  it('gives every Array algorithm a game whose moves are its own', () => {
    const matched = {
      'prep-arrays-find-duplicate-number': 'chain',
      'prep-arrays-find-intersection-of-two-sorted': 'merge',
      'prep-arrays-jump-game': 'carry',
      'prep-arrays-max-product-of-subarray': 'carry',
      'prep-arrays-max-profit-selling-stocks': 'carry',
      'prep-arrays-move-all-zeros-to-end': 'compact',
      'prep-arrays-next-permutation': 'permute',
      'prep-arrays-remove-duplicates-in-place': 'compact',
      'prep-arrays-self-exclude-product': 'sides',
      'prep-arrays-task-scheduler': 'frames',
    } as const;
    for (const [id, kind] of Object.entries(matched)) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBe(kind);
      expect(handsOnDojoIdFor(id), id).toBe(problemArcadeGameIdForPlugin(id));
    }
    // The whole Arrays dojo is hands-on: no Arrays problem falls back to a drill.
    const arrays = AUTHORED_PROBLEM_DOJO_PLUGIN_IDS.filter((id) => id.startsWith('prep-arrays-'));
    expect(arrays.length).toBeGreaterThanOrEqual(20);
    for (const id of arrays) expect(hasProblemArcadeGame(id), id).toBe(true);
  });

  it('keeps Matrix games on their actual traversal or search technique', () => {
    const matched = {
      'prep-matrices-diagonal-traverse': 'patrol',
      'prep-matrices-find-path-between-cells': 'delve',
      'prep-matrices-longest-increasing-path': 'vault',
      'prep-matrices-longest-increasing-path-in-a-matrix': 'vault',
      'prep-matrices-print-matrix-in-spiral-order': 'patrol',
      'prep-matrices-search-a-2d-matrix-ii': 'stair',
      'prep-matrices-search-in-sorted-matrix': 'stair',
      'prep-matrices-spiral-matrix': 'patrol',
      'prep-matrices-word-search-on-board': 'trail',
    } as const;
    for (const [id, kind] of Object.entries(matched))
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBe(kind);
    for (const id of [
      'prep-matrices-battleships-in-a-board',
      'prep-matrices-check-if-word-can-be-placed-in-crossword',
      'prep-matrices-fill-rows-and-columns-with-1s',
      'prep-matrices-longest-line-of-consecutive-one-in-matrix',
      'prep-matrices-max-region',
      'prep-matrices-min-distance-of-meeting-point',
      'prep-matrices-nearest-bikes',
      'prep-matrices-remove-all-ones-with-row-and-column-flips',
      'prep-matrices-rotate-matrix-by-90-degrees',
      'imp-12-shortest-path-in-binary-matrix',
    ]) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBeUndefined();
      expect(handsOnDojoIdFor(id), id).toBeNull();
    }
  });

  it('routes Sorting algorithms to their matching controls or their own Flow Forge drill', () => {
    expect(PROBLEM_ARCADE_ENGINES['prep-sorting-3sum']).toBeUndefined();
    expect(PROBLEM_ARCADE_ENGINES['prep-sorting-max-chunks-to-make-sorted-ii']).toBe('valley');
    expect(PROBLEM_ARCADE_ENGINES['prep-sorting-top-k-frequent-elements']).toBe('tally');
    for (const id of [
      'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations',
      'prep-sorting-minimum-deletions-to-make-character-frequencies-unique',
      'prep-sorting-sort-integers-by-the-power-value',
      'prep-sorting-the-number-of-weak-characters-in-the-game',
    ]) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBeUndefined();
      expect(handsOnDojoIdFor(id), id).toBeNull();
    }
  });

  it('routes Hash Maps algorithms to matching controls or their own Flow Forge drill', () => {
    const matched = {
      'prep-hash-maps-find-kth-largest': 'pivot',
      'prep-hash-maps-find-most-popular-cost-books': 'tally',
      'prep-hash-maps-find-top-k-frequent-elements': 'tally',
      'prep-hash-maps-find-x-to-make-array-sum-to-k': 'threshold',
      'prep-hash-maps-find-year-with-most-population': 'horizon',
      'prep-hash-maps-get-all-element-counts': 'buckets',
      'prep-hash-maps-object-as-key': 'buckets',
      'prep-hash-maps-remove-duplicate-contacts': 'bridge',
    } as const;
    for (const [id, kind] of Object.entries(matched))
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBe(kind);
    for (const id of [
      'prep-hash-maps-find-k-closest-to-center',
      'prep-hash-maps-find-top-k-tweet-words-in-last',
      'prep-hash-maps-sort-pairs',
    ]) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBeUndefined();
      expect(handsOnDojoIdFor(id), id).toBeNull();
    }
  });

  it('routes Prefix Sum problems to the exact boundary or map drill', () => {
    expect(PROBLEM_ARCADE_ENGINES['prep-prefix-sum-array-manipulation']).toBe('horizon');
    for (const id of [
      'prep-prefix-sum-continuous-subarray-sum',
      'prep-prefix-sum-subarray-sum-equals-k',
    ]) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBeUndefined();
      expect(handsOnDojoIdFor(id), id).toBeNull();
    }
  });

  it('routes Tries problems to the exact trie or suffix drill', () => {
    expect(PROBLEM_ARCADE_ENGINES['prep-tries-implement-trie-methods']).toBe('grove');
    for (const id of [
      'prep-tries-find-distinct-palindromic-sub',
      'prep-tries-longest-repeated-substring',
    ]) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBeUndefined();
      expect(handsOnDojoIdFor(id), id).toBeNull();
    }
  });

  it('routes Interval problems to controls that perform their actual algorithm', () => {
    const matched = {
      'prep-intervals-count-intervals-range': 'fuse',
      'prep-intervals-insert-interval': 'fuse',
      'prep-intervals-meeting-rooms-ii': 'horizon',
      'prep-intervals-merge-intervals': 'fuse',
    } as const;
    for (const [id, kind] of Object.entries(matched)) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBe(kind);
    }
    for (const id of [
      'prep-intervals-distance-of-nearest-stores',
      'prep-intervals-draw-skyline',
      'prep-intervals-is-overlapped',
      'prep-intervals-is-square',
      'prep-intervals-schedule-meetings',
      'prep-intervals-weighted-job-scheduler',
    ]) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBeUndefined();
      expect(handsOnDojoIdFor(id), id).toBeNull();
    }
  });

  it('routes Streams I/O problems to controls that perform their actual algorithm', () => {
    expect(PROBLEM_ARCADE_ENGINES['prep-streams-io-find-median-in-stream']).toBe('seesaw');
    expect(PROBLEM_ARCADE_ENGINES['prep-streams-io-reverse-content-of-file-in-place']).toBe('flip');
    for (const id of [
      'prep-streams-io-add-spaces-around-parentheses-in',
      'prep-streams-io-binary-tree-in-order-iterator',
      'prep-streams-io-check-palindrome-in-stream',
      'prep-streams-io-clean-directories-recursively',
      'prep-streams-io-count-words-in-file',
      'prep-streams-io-file-line-iterator',
      'prep-streams-io-find-files-size-larger-than-5m',
      'prep-streams-io-find-kth-largest-in-stream',
      'prep-streams-io-merge-k-sorted-streams-in-one',
      'prep-streams-io-rate-limiter-iterator',
    ]) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBeUndefined();
      expect(handsOnDojoIdFor(id), id).toBeNull();
    }
  });

  it('routes Stacks & Queues problems to controls that perform their actual algorithm', () => {
    const matched = {
      'prep-stacks-queues-buildings-with-an-ocean-view': 'skyline',
      'prep-stacks-queues-calculate-postfix': 'postfix',
      'prep-stacks-queues-find-max-in-sliding-window': 'glide',
      'prep-stacks-queues-prefix-to-postfix': 'postfix',
      'prep-stacks-queues-trapping-rain-water': 'walls',
      'prep-stacks-queues-validate-parentheses': 'brackets',
    } as const;
    for (const [id, kind] of Object.entries(matched)) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBe(kind);
    }
    for (const id of [
      'prep-stacks-queues-basic-calculator',
      'prep-stacks-queues-calculate-infix',
      'prep-stacks-queues-decode-string',
      'prep-stacks-queues-find-moving-average-in-sliding',
      'prep-stacks-queues-implement-queue-with-max',
      'prep-stacks-queues-implement-stack-with-min',
      'prep-stacks-queues-infix-to-postfix',
      'prep-stacks-queues-simplify-path',
    ]) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBeUndefined();
      expect(handsOnDojoIdFor(id), id).toBeNull();
    }
  });

  it('reads the recipe and the title, not only the pattern', () => {
    expect(problemArcadeEngineFor({ recipe: 'Quickselect / partition' }, 'sorting')).toBe('pivot');
    expect(problemArcadeEngineFor({ title: "Tarjan's bridges" }, 'graph-traversal')).toBe(
      'faultline',
    );
    expect(problemArcadeEngineFor({ pattern: 'Chunk by 1000 + Lookup' }, undefined)).toBe('digits');
    expect(problemArcadeEngineFor({ pattern: 'Split + Reverse' }, undefined)).toBe('press');
  });

  it('keeps every needle narrow enough to miss the algorithms it does not drill', () => {
    // A rate limiter's `tokens+elapsed*rate; burst` once matched a bare `burst`
    // needle meant for interval DP — short needles are the trap here.
    expect(
      problemArcadeEngineFor(
        { pattern: 'Token bucket rate limiter', recipe: 'tokens=min(burst, tokens+elapsed*rate)' },
        'design',
      ),
    ).toBeUndefined();
    // Regex DP reads dp[i][j-2]; a 2-D prefix sum is inclusion-exclusion. Both
    // fill a 2-D table, and neither is the three-neighbour choice Loom Works is.
    expect(
      problemArcadeEngineFor(
        { pattern: 'Memoized string-and-pattern state search' },
        'dynamic-programming',
      ),
    ).not.toBe('weave');
    expect(
      problemArcadeEngineFor({ pattern: 'Two-dimensional prefix sums' }, 'dynamic-programming'),
    ).not.toBe('weave');
    // A base-3 state counts occupants per slot; none of Mask Vault's set
    // identities hold on it.
    expect(
      problemArcadeEngineFor({ pattern: 'Bitmask DP (base-3 state)' }, 'dynamic-programming'),
    ).not.toBe('mask');
    // The plain bitmask case still routes.
    expect(problemArcadeEngineFor({ pattern: 'Bitmask subset DP' }, 'dynamic-programming')).toBe(
      'mask',
    );
  });

  it('offers an operation-matched game for every Design problem', () => {
    const exactGames = {
      'prep-design-lru-cache': 'splice',
      'prep-design-design-an-expression-tree-with-evaluate-function': 'postfix',
      'prep-design-find-median-from-data-stream': 'seesaw',
      'prep-design-random-pick-with-weight': 'verge',
      'prep-design-sequentially-ordinal-rank-tracker': 'seesaw',
      'prep-design-snapshot-array': 'verge',
    };
    for (const [id, engine] of Object.entries(exactGames)) {
      expect(PROBLEM_ARCADE_ENGINES[id], id).toBe(engine);
      expect(hasProblemArcadeGame(id), id).toBe(true);
    }
    expect(PROBLEM_ARCADE_UNMATCHED_DESIGN_IDS).toEqual([]);
    const designIds = AUTHORED_PROBLEM_DOJO_PLUGIN_IDS.filter((id) =>
      id.startsWith('prep-design-'),
    );
    expect(designIds).toHaveLength(30);
    for (const id of designIds) expect(hasProblemArcadeGame(id), id).toBe(true);
    expect(
      problemArcadeEngineFor(
        { id: 'prep-design-version-control-snapshot', pattern: 'Copy-on-write version snapshots' },
        'design',
      ),
    ).toBe('design-lab');
  });

  it('names a real engine kind in every rule', () => {
    for (const rule of PROBLEM_ARCADE_ENGINE_RULES) {
      expect(PROBLEM_ARCADE_ENGINE_KINDS, rule.kind).toContain(rule.kind);
      // A global regex carries lastIndex between calls and would match every
      // other problem; these are tested against many strings in a row.
      expect(rule.test.global, String(rule.test)).toBe(false);
    }
  });
});
