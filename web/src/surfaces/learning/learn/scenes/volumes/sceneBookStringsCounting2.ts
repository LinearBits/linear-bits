import { requireStringProblemA } from '../problems/sceneStringProblemsA';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The typesetter's workshop, second bench: the counter vault where letters are
 * tallied and spent, and the window carriage that stretches over a run of them.
 *
 * Letters live in `labels` throughout — `values` are only ever counts, widths or
 * magnitudes. Each problem is traced on one small worked example, and every spec
 * depicts a state the loop genuinely reaches: the shelf of words waiting on the
 * letter they need, the vault slot falling to nothing mid-note, the blanked
 * column that makes two words collide, the frame pinned at |p|, and the
 * accordion carriage that grows while it must and squeezes while it may.
 */

const MATCHING_SUBSEQUENCES_MOTIFS = [
  'letter-shelf',
  'detach-then-refile',
  'matched-run',
] as const satisfies readonly SceneMotifId[];

const RANSOM_NOTE_MOTIFS = [
  'frequency-ledger',
  'spent-copy',
  'amortized-once',
] as const satisfies readonly SceneMotifId[];

const DIFFER_BY_ONE_MOTIFS = [
  'blank-wildcard',
  'seen-set',
  'check-before-store',
] as const satisfies readonly SceneMotifId[];

const ANAGRAM_INDICES_MOTIFS = [
  'fixed-window',
  'frequency-ledger',
  'enter-exit-meter',
] as const satisfies readonly SceneMotifId[];

const REPEATED_SUBSTRINGS_MOTIFS = [
  'fixed-window',
  'frequency-ledger',
  'first-repeat-only',
] as const satisfies readonly SceneMotifId[];

const LONGEST_UNIQUE_MOTIFS = [
  'elastic-window',
  'window-jump',
  'duplicate-alarm',
] as const satisfies readonly SceneMotifId[];

const MIN_WINDOW_MOTIFS = [
  'elastic-window',
  'frequency-ledger',
  'coverage-counter',
  'running-best',
] as const satisfies readonly SceneMotifId[];

const SHORTEST_SUBARRAY_MOTIFS = [
  'elastic-window',
  'running-best',
  'monotone-measure',
] as const satisfies readonly SceneMotifId[];

/** Strings, part two: the counter vault of tallies and the window carriage. */
export const STRING_SCENE_ENTRIES_COUNTING2 = [
  {
    problem: requireStringProblemA('prep-strings-number-of-matching-subsequences'),
    eyebrow: 'Words wait by letter',
    method: 'Letter shelves · one sweep of s',
    accent: 'ice',
    requiredMotifIds: MATCHING_SUBSEQUENCES_MOTIFS,
    samples: [
      {
        id: 'prep-strings-number-of-matching-subsequences-waiting-shelves',
        title: 'Waiting Shelves',
        trigger: 'Words park on the letter they need',
        story:
          'Each word parks on the shelf of the letter it is waiting for, and with no matching leading letters yet all three a-words wait on the a shelf; nothing re-files until a shelf is detached and emptied.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'one shelf per letter',
          // s = "abcde", words = [a, bb, acd, ace]: a, acd and ace all wait on "a".
          values: [3, 1, 0, 0, 0],
          labels: ['a · 3', 'b · 1', 'c · 0', 'd · 0', 'e · 0'],
          secondary: [3],
          secondaryLabels: ['on shelf a'],
          marks: [0, 1],
          focus: 0,
          band: { label: 'a: a, acd, ace · b: bb' },
          note: 'sweep not started',
        }),
        motifIds: MATCHING_SUBSEQUENCES_MOTIFS,
      },
      {
        id: 'prep-strings-number-of-matching-subsequences-shelf-called-up',
        title: 'Shelf Called Up',
        trigger: 'One sweep calls the whole shelf up',
        story:
          'Reading a, the sweep detaches the whole a shelf and empties it before advancing anyone, so the finished word a counts and the other two, their matching leading run now one letter longer, re-file on the letter they wait for next.',
        art: drawn({
          archetype: 'rail',
          caption: 'the sweep calls a shelf',
          // At i = 0 the "a" shelf empties: "a" finishes, "acd" and "ace" move to "c".
          values: [1, 2, 3, 4, 5],
          labels: ['a', 'b', 'c', 'd', 'e'],
          marks: [0],
          cursors: [{ at: 0, label: 'sweep a', tone: 'read' }],
          band: { from: 2, to: 2, label: 'acd and ace re-file on c' },
          note: 'word a counted',
        }),
        motifIds: MATCHING_SUBSEQUENCES_MOTIFS,
      },
      {
        id: 'prep-strings-number-of-matching-subsequences-never-called-again',
        title: 'Never Called Again',
        trigger: 'A re-filed word can wait forever',
        story:
          'Detaching and emptying the b shelf first lets bb advance only once, so its matching leading run stops at a single b and it re-files on the very shelf whose letter never comes again.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one b, two needed',
          values: [1, 2, 3, 4, 5],
          labels: ['a', 'b', 'c', 'd', 'e'],
          secondary: [1, 2],
          secondaryLabels: ['b', 'b'],
          marks: [1],
          secondaryMarks: [0],
          cursors: [
            { at: 1, label: 'only b in s', tone: 'read' },
            { at: 1, label: 'still waiting', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 2, to: 4 },
          note: 'bb never counts',
        }),
        motifIds: MATCHING_SUBSEQUENCES_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-ransom-note'),
    eyebrow: 'Letters are spent',
    method: 'Magazine tally · spend one per note letter',
    accent: 'amber',
    requiredMotifIds: RANSOM_NOTE_MOTIFS,
    samples: [
      {
        id: 'prep-strings-ransom-note-vault-filled',
        title: 'Vault Filled',
        trigger: 'Count the magazine before spending',
        story:
          'One pass fills the tally board, and from then on each slot reads what is left rather than the total, because every magazine letter is filed once and spent at most once.',
        art: drawn({
          archetype: 'tally',
          caption: 'the vault before spending',
          // magazine = "aabbc": two a, two b, one c, none of them spent yet.
          values: [2, 2, 1],
          labels: ['a', 'b', 'c'],
          marks: [0],
          band: { from: 0, to: 2 },
          note: '5 letters filed',
        }),
        motifIds: RANSOM_NOTE_MOTIFS,
      },
      {
        id: 'prep-strings-ransom-note-two-copies-spent',
        title: 'Two Copies Spent',
        trigger: 'Each cut-out drops a count',
        story:
          'Both a cut-outs come out of the tally board, so that slot now reads zero left rather than the two originally counted, and neither copy can ever be spent again.',
        art: drawn({
          archetype: 'rail',
          caption: 'the note spends letters',
          // note = "aab" against "aabbc": both a copies spent, b about to be.
          values: [1, 2, 3],
          labels: ['a', 'a', 'b'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'spend b', tone: 'read' }],
          band: { from: 0, to: 1, label: 'both a copies spent' },
          note: 'a slot at 0',
        }),
        motifIds: RANSOM_NOTE_MOTIFS,
      },
      {
        id: 'prep-strings-ransom-note-vault-runs-dry',
        title: 'Vault Runs Dry',
        trigger: 'The count reaches zero mid-note',
        story:
          'The tally board files a single a, the note spends it once and for all, and the slot drops to nothing left, so the second a fails where a guest list would pass.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'one a, two demanded',
          // note = "aab" against magazine "ab": the second a finds a count of 0.
          values: [1, 2, 3],
          labels: ['a', 'a', 'b'],
          secondary: [1, 2],
          secondaryLabels: ['a', 'b'],
          marks: [0],
          secondaryMarks: [0],
          cursors: [
            { at: 1, label: 'a again', tone: 'pivot' },
            { at: 0, label: 'a spent', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'answer false',
        }),
        motifIds: [...RANSOM_NOTE_MOTIFS, 'seen-set'],
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-strings-differ-by-one-character'),
    eyebrow: 'One column blanked',
    method: 'Wildcard set · look up before filing',
    accent: 'ice',
    requiredMotifIds: DIFFER_BY_ONE_MOTIFS,
    samples: [
      {
        id: 'prep-strings-strings-differ-by-one-character-blank-one-column',
        title: 'Blank One Column',
        trigger: 'Replace one position with a blank',
        story:
          'Blanking each column of abcd in turn gives four patterns, one per column, and each is looked up on that column’s stamped list before it is filed there, never after.',
        art: drawn({
          archetype: 'rail',
          caption: 'blank one column',
          // "abcd" with position 3 blanked; the other three patterns blank 0, 1 and 2.
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'c', '*'],
          marks: [3],
          hollowMarks: [3],
          cursors: [{ at: 3, label: 'blank column 3', tone: 'write' }],
          band: { from: 0, to: 3, label: 'abc* is one of four' },
          note: 'four per word',
        }),
        motifIds: DIFFER_BY_ONE_MOTIFS,
      },
      {
        id: 'prep-strings-strings-differ-by-one-character-two-blanks-agree',
        title: 'Two Blanks Agree',
        trigger: 'Two patterns collide',
        story:
          'Looking up abc* before filing it finds the very pattern abcd stamped there earlier, so that one blanked column is the only place the two words disagree.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'agree but for one column',
          // abcd was filed earlier; abce produces the same pattern abc*.
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'c', 'd'],
          secondary: [1, 2, 3, 4],
          secondaryLabels: ['a', 'b', 'c', 'e'],
          marks: [0, 1, 2],
          secondaryMarks: [0, 1, 2],
          cursors: [
            { at: 3, label: 'd', tone: 'pivot' },
            { at: 3, label: 'e', tone: 'pivot', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'answer true',
        }),
        motifIds: DIFFER_BY_ONE_MOTIFS,
      },
      {
        id: 'prep-strings-strings-differ-by-one-character-filed-after-testing',
        title: 'Filed After Testing',
        trigger: 'Look up first, file afterwards',
        story:
          'In column 1 the list holds only abcd’s a*cd, so acbd’s a*bd is looked up first and misses, and only then is it stamped beside it; filing first would let every pattern find itself.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'column 1 holds earlier words',
          // Column 1 of ["abcd", "acbd", "aacd"]: a*bd is tested against a*cd, then filed.
          values: [1, 1],
          labels: ['a*cd', 'a*bd'],
          secondary: [1],
          secondaryLabels: ['column'],
          marks: [1],
          focus: 1,
          band: { label: 'a*bd misses a*cd, then files' },
          note: 'no hit yet',
        }),
        motifIds: DIFFER_BY_ONE_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-find-anagram-substring-indices'),
    eyebrow: 'Same letters, any order',
    method: 'Fixed |p| window · compare two tallies',
    accent: 'amber',
    requiredMotifIds: ANAGRAM_INDICES_MOTIFS,
    samples: [
      {
        id: 'prep-strings-find-anagram-substring-indices-width-pinned',
        title: 'Width Pinned',
        trigger: 'One letter in, one letter out',
        story:
          'The carriage is pinned three wide, so adding e also evicts c, and the tally board moves by exactly one increment and one decrement rather than being recounted.',
        art: drawn({
          archetype: 'window',
          caption: 'one in, one out',
          // s = "cbaebabacd", p = "abc"; at r = 3 the window is bae, indices 1 … 3.
          values: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
          labels: ['c', 'b', 'a', 'e', 'b', 'a', 'b', 'a', 'c', 'd'],
          motion: 'slide',
          marks: [1, 2, 3],
          cursors: [
            { at: 3, label: 'e in', tone: 'left' },
            { at: 0, label: 'c out', tone: 'pivot' },
          ],
          band: { from: 1, to: 3, label: 'pinned three wide' },
          note: 'bae, no match',
        }),
        motifIds: ANAGRAM_INDICES_MOTIFS,
      },
      {
        id: 'prep-strings-find-anagram-substring-indices-censuses-agree',
        title: 'Censuses Agree',
        trigger: 'Window census equals p census',
        story:
          'When the frame first fills to three letters wide, holding c, b and a, the window’s tally board reads exactly p’s, so index zero is recorded.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'two censuses, one verdict',
          // Window cba at indices 0 … 2 against p = "abc": both censuses are a1 b1 c1.
          values: [1, 1, 1],
          labels: ['a · 1', 'b · 1', 'c · 1'],
          secondary: [1, 1, 1],
          secondaryLabels: ['a · 1', 'b · 1', 'c · 1'],
          marks: [0, 1, 2],
          secondaryMarks: [0, 1, 2],
          cursors: [
            { at: 1, label: 'window', tone: 'read' },
            { at: 1, label: 'pattern p', tone: 'left', lane: 'bottom' },
          ],
          band: { from: 0, to: 2 },
          note: 'record 0',
        }),
        motifIds: ANAGRAM_INDICES_MOTIFS,
      },
      {
        id: 'prep-strings-find-anagram-substring-indices-late-second-match',
        title: 'Late Second Match',
        trigger: 'Matches can arrive far apart',
        story:
          'Six steps later the three-wide frame holds bac; every step added one letter and dropped one, so the tally board describes exactly that window, matches p again, and six joins the answer.',
        art: drawn({
          archetype: 'rail',
          caption: 'the second match',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          labels: ['c', 'b', 'a', 'e', 'b', 'a', 'b', 'a', 'c', 'd'],
          marks: [0, 1, 2, 6, 7, 8],
          cursors: [{ at: 9, label: 'acd fails', tone: 'pivot' }],
          band: { from: 6, to: 8, label: 'bac matches at 6' },
          note: 'answer 0, 6',
        }),
        motifIds: ANAGRAM_INDICES_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-find-repeated-substrings-size-k'),
    eyebrow: 'Repeats of width k',
    method: 'k-wide windows · count, emit on two',
    accent: 'ice',
    requiredMotifIds: REPEATED_SUBSTRINGS_MOTIFS,
    samples: [
      {
        id: 'prep-strings-find-repeated-substrings-size-k-overlapping-windows',
        title: 'Overlapping Windows',
        trigger: 'Windows overlap by two letters',
        story:
          'The three-wide frame steps one letter at a time, so ana at start one overlaps nan, and each substring it lifts is counted on the tally board, to be reported only on the step its count turns two.',
        art: drawn({
          archetype: 'window',
          caption: 'windows overlap',
          // s = "banana", k = 3: starts 0 ban, 1 ana, 2 nan, 3 ana.
          values: [1, 1, 1, 1, 1, 1],
          labels: ['b', 'a', 'n', 'a', 'n', 'a'],
          motion: 'slide',
          marks: [1, 2, 3],
          cursors: [{ at: 3, label: 'ana at 1', tone: 'left' }],
          band: { from: 1, to: 3, label: 'k = 3 at start 1' },
          note: '4 windows total',
        }),
        motifIds: REPEATED_SUBSTRINGS_MOTIFS,
      },
      {
        id: 'prep-strings-find-repeated-substrings-size-k-two-of-ana',
        title: 'Two Of Ana',
        trigger: 'A count crosses from one to two',
        story:
          'Four three-wide windows leave the tally board holding ban once, nan once and ana twice, and ana is emitted on the one step where its count turned two, never on any later step.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'the substring vault',
          values: [1, 2, 1],
          labels: ['ban · 1', 'ana · 2', 'nan · 1'],
          secondary: [2],
          secondaryLabels: ['ana count'],
          marks: [1],
          focus: 1,
          band: { label: 'ana rises from one to two' },
          note: 'emit ana',
        }),
        motifIds: [...REPEATED_SUBSTRINGS_MOTIFS, 'check-before-store'],
      },
      {
        id: 'prep-strings-find-repeated-substrings-size-k-emitted-once',
        title: 'Emitted Once',
        trigger: 'A third copy adds nothing',
        story:
          'In abababa the three-wide window lifts aba at starts zero, two and four; aba is listed at start two, where its count turns two, and the third copy at start four only raises the count to three.',
        art: drawn({
          archetype: 'rail',
          caption: 'the third copy is not listed',
          // s = "abababa", k = 3: aba starts at 0, 2 and 4; bab at 1 and 3.
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['a', 'b', 'a', 'b', 'a', 'b', 'a'],
          marks: [4, 5, 6],
          hollowMarks: [0, 2],
          cursors: [{ at: 4, label: 'count 3: skip', tone: 'write' }],
          band: { from: 4, to: 6, label: 'third aba' },
          note: 'aba listed once',
        }),
        motifIds: [...REPEATED_SUBSTRINGS_MOTIFS, 'check-before-store'],
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-longest-substring-with-unique'),
    eyebrow: 'No letter twice',
    method: 'Accordion window · left wall jumps past',
    accent: 'amber',
    requiredMotifIds: LONGEST_UNIQUE_MOTIFS,
    samples: [
      {
        id: 'prep-strings-longest-substring-with-unique-stretch-while-unique',
        title: 'Stretch While Unique',
        trigger: 'No repeat yet, so widen',
        story:
          'No repeated badge has appeared yet, so the accordion window stretches to hold ab and the left wall has no reason to leap anywhere; the best length reads two.',
        art: drawn({
          archetype: 'window',
          caption: 'stretch while unique',
          // "abba" at r = 1: l = 0, window "ab", best 2.
          values: [1, 1, 1, 1],
          labels: ['a', 'b', 'b', 'a'],
          motion: 'slide',
          marks: [0, 1],
          cursors: [
            { at: 0, label: 'l = 0', tone: 'read' },
            { at: 1, label: 'r = 1', tone: 'left' },
          ],
          band: { from: 0, to: 1, label: 'ab, all unique' },
          note: 'best 2',
        }),
        motifIds: [...LONGEST_UNIQUE_MOTIFS, 'running-best'],
      },
      {
        id: 'prep-strings-longest-substring-with-unique-wall-leaps-past',
        title: 'Wall Leaps Past',
        trigger: 'The repeat sits inside the window',
        story:
          'The second b raises the repeated badge inside the accordion window, so the left wall leaps to just past the earlier b at index one, collapsing the window to a single letter.',
        art: drawn({
          archetype: 'rail',
          caption: 'the left wall leaps',
          // "abba" at r = 2: last[b] = 1 ≥ l, so l jumps to 2.
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'b', 'a'],
          marks: [2],
          hollowMarks: [0, 1],
          cursors: [
            { at: 2, label: 'l jumps to 2', tone: 'left' },
            { at: 2, label: 'r = 2', tone: 'pivot' },
          ],
          band: { from: 2, to: 2, label: 'window collapses to b' },
          note: 'repeat was at 1',
        }),
        motifIds: LONGEST_UNIQUE_MOTIFS,
      },
      {
        id: 'prep-strings-longest-substring-with-unique-stale-repeat-ignored',
        title: 'Stale Repeat Ignored',
        trigger: 'The repeat is left of the window',
        story:
          'The a last seen at index zero sits outside the accordion window, so it raises no repeated badge and the left wall refuses to leap backwards; ba keeps the best at two.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'a stale last index',
          // "abba" at r = 3: last[a] = 0 is left of l = 2, so no jump happens.
          values: [1, 2, 3, 4],
          labels: ['a', 'b', 'b', 'a'],
          secondary: [0, 2],
          secondaryLabels: ['a last 0', 'b last 2'],
          marks: [3],
          secondaryMarks: [0],
          cursors: [
            { at: 2, label: 'l = 2', tone: 'read' },
            { at: 3, label: 'r = 3', tone: 'left' },
          ],
          band: { from: 2, to: 3 },
          note: 'answer 2',
        }),
        motifIds: [...LONGEST_UNIQUE_MOTIFS, 'running-best'],
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-min-window-substring'),
    eyebrow: 'Smallest covering run',
    method: 'Accordion window · grow covered, shrink tight',
    accent: 'ice',
    requiredMotifIds: MIN_WINDOW_MOTIFS,
    samples: [
      {
        id: 'prep-strings-min-window-substring-grown-until-covered',
        title: 'Grown Until Covered',
        trigger: 'Extend until every letter is in',
        story:
          'The accordion window stretches right until the counter of requirements met in full reaches three, one for each letter of ABC, and only then does a first candidate — six letters wide — become the best so far.',
        art: drawn({
          archetype: 'window',
          caption: 'grow until covered',
          // s = "ADOBECODEBANC", t = "ABC": the first covering window is 0 … 5.
          values: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
          labels: ['A', 'D', 'O', 'B', 'E', 'C', 'O', 'D', 'E', 'B', 'A', 'N', 'C'],
          motion: 'slide',
          marks: [0, 3, 5],
          cursors: [{ at: 5, label: 'C completes', tone: 'left' }],
          band: { from: 0, to: 5, label: 'first covering window' },
          note: 'length 6',
        }),
        motifIds: [...MIN_WINDOW_MOTIFS, 'enter-exit-meter'],
      },
      {
        id: 'prep-strings-min-window-substring-record-then-drop',
        title: 'Record Then Drop',
        trigger: 'Record before the shrink continues',
        story:
          'With all three requirements still counted as met in full, the six-wide accordion window is banked as the best so far before its leading A is dropped and that counter falls to two.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'have meets need',
          values: [1, 1, 1],
          labels: ['A 1 of 1', 'B 1 of 1', 'C 1 of 1'],
          secondary: [3],
          secondaryLabels: ['letters formed'],
          marks: [0, 1, 2],
          focus: 0,
          band: { label: 'dropping A would break coverage' },
          note: 'record 6 first',
        }),
        motifIds: MIN_WINDOW_MOTIFS,
      },
      {
        id: 'prep-strings-min-window-substring-tightest-wins',
        title: 'Tightest Wins',
        trigger: 'A later window beats the first',
        story:
          'Later the accordion window closes on BANC, where all three requirements are met with nothing to spare, so four replaces the five-wide EBANC banked one step earlier and is returned.',
        art: drawn({
          archetype: 'rail',
          caption: 'the tightest window',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13],
          labels: ['A', 'D', 'O', 'B', 'E', 'C', 'O', 'D', 'E', 'B', 'A', 'N', 'C'],
          marks: [9, 10, 11, 12],
          hollowMarks: [0, 1, 2, 3, 4, 5, 6, 7, 8],
          cursors: [{ at: 9, label: 'l = 9', tone: 'read' }],
          band: { from: 9, to: 12, label: 'BANC, length 4' },
          note: 'answer BANC',
        }),
        motifIds: MIN_WINDOW_MOTIFS,
      },
    ],
  },
  {
    problem: requireStringProblemA('prep-strings-shortest-subarray-contains-all'),
    eyebrow: 'Shortest qualifying run',
    method: 'Accordion window · squeeze while sum holds',
    accent: 'amber',
    requiredMotifIds: SHORTEST_SUBARRAY_MOTIFS,
    samples: [
      {
        id: 'prep-strings-shortest-subarray-contains-all-widen-to-qualify',
        title: 'Widen To Qualify',
        trigger: 'Add on the right until it qualifies',
        story:
          'Every non-negative addition only raises the running total, so the accordion window widens to four elements before the sum first reaches seven, and four becomes the best length so far.',
        art: drawn({
          archetype: 'skyline',
          caption: 'widen until it qualifies',
          // nums = [2,3,1,2,4,3], target 7: at r = 3 the sum is 8.
          values: [2, 3, 1, 2, 4, 3],
          marks: [0, 1, 2, 3],
          cursors: [{ at: 3, label: 'r = 3', tone: 'left' }],
          bandFit: 'enclose',
          band: { from: 0, to: 3, label: 'sum 8 ≥ 7' },
          note: 'best 4',
        }),
        motifIds: SHORTEST_SUBARRAY_MOTIFS,
      },
      {
        id: 'prep-strings-shortest-subarray-contains-all-squeeze-while-qualified',
        title: 'Squeeze While Qualified',
        trigger: 'Squeeze while the sum still holds',
        story:
          'Because no element can lower the total, the accordion window keeps shrinking from the left while seven still holds, and the three-wide window becomes the new best length.',
        art: drawn({
          archetype: 'window',
          caption: 'squeeze from the left',
          // After dropping 2 and 3 the window is 2 … 4 with sum 1 + 2 + 4 = 7.
          values: [2, 3, 1, 2, 4, 3],
          motion: 'slide',
          marks: [2, 3, 4],
          cursors: [
            { at: 2, label: 'l = 2', tone: 'read' },
            { at: 4, label: 'r = 4', tone: 'left' },
          ],
          band: { from: 2, to: 4, label: 'sum 7, length 3' },
          note: 'best 3',
        }),
        motifIds: [...SHORTEST_SUBARRAY_MOTIFS, 'inward-squeeze'],
      },
      {
        id: 'prep-strings-shortest-subarray-contains-all-two-is-enough',
        title: 'Two Is Enough',
        trigger: 'The tightest qualifying window',
        story:
          'The accordion window ends on four and three, exactly seven with nothing spare, and since no single value reaches seven, two is the shortest length the best-so-far lantern will ever hold.',
        art: drawn({
          archetype: 'rail',
          caption: 'the shortest qualifying run',
          values: [2, 3, 1, 2, 4, 3],
          marks: [4, 5],
          hollowMarks: [0, 1, 2, 3],
          cursors: [{ at: 4, label: 'l = 4', tone: 'read' }],
          band: { from: 4, to: 5, label: '4 + 3 = 7' },
          note: 'answer 2',
        }),
        motifIds: SHORTEST_SUBARRAY_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
