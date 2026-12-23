import { requireStringProblemA } from '../problems/sceneStringProblemsA';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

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

export const STRING_SCENE_ENTRIES_COUNTING2_PART_1 = [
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
] as const satisfies readonly SceneBookEntry[];
