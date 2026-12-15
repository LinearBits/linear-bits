import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "abcd", indices = [2, 0, 1], sources = ["cd", "a", "x"],
 *          targets = ["ffff", "eee", "zz"] → "eeebffff".
 * Trace of the Go variant:
 *   op 0: s[2:4] = "cd" ✓ → keep at 2 (cd → ffff)
 *   op 1: s[0:1] = "a"  ✓ → keep at 0 (a → eee)
 *   op 2: s[1:2] = "b" ≠ "x" → dropped
 *   sorted by spot, biggest first: [2, 0]
 *   at 2: "ab" + "ffff" + "" = "abffff"
 *   at 0: "" + "eee" + "bffff" = "eeebffff"
 *   (Left first would make "eeebcd", where spots 2–3 read "eb", not "cd".)
 */

const word = ['a', 'b', 'c', 'd'];
const noNotes = ['', '', '', ''];
const kept = ['eee', '', 'ffff', ''];
const board0 = ['a', 'b', 'c', 'd', '', '', '', ''];
const board1 = ['a', 'b', 'f', 'f', 'f', 'f', '', ''];
const board2 = ['e', 'e', 'e', 'b', 'f', 'f', 'f', 'f'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-find-and-replace-in-string',
  solution: {
    approachId: 'right-to-left-replacements',
    label: 'Right-to-left replacements',
    file: 'variants/right-to-left-replacements.go',
  },
  title: 'Find and Replace from the right end',
  kicker: 'Edit the whiteboard itself, rightmost note first, so nothing slides away',
  steps: [
    {
      id: 'story',
      label: 'The sticky notes',
      title: 'Three edit notes on one word',
      tone: 'teal',
      body: [
        'The word **abcd** is on a whiteboard. Three sticky notes ask for edits: “at 2, swap cd for ffff”, “at 0, swap a for eee”, “at 1, swap x for zz”.',
        'A note only counts if its letters really sit at that spot in the [[pink|original]] word. All the good notes happen at the same time.',
      ],
      note: 'The notes come in any order, and the good ones never overlap each other.',
      scene: {
        kind: 'story',
        headline: 'Apply every note that fits, all at once',
        props: [
          { icon: 'letters', label: 'Whiteboard', sub: 'abcd', tone: 'orange' },
          {
            icon: 'scroll',
            label: 'Sticky notes',
            sub: '2: cd → ffff …',
            tone: 'purple',
            badge: '3',
          },
          { icon: 'flag', label: 'Final board', sub: 'the edited word', tone: 'green' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'check', tone: 'faint', dashed: true },
          { from: 0, to: 2, label: 'edits', tone: 'faint', dashed: true },
        ],
        footer: 'This time: edit the board itself, starting from the right.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A clean copy, or edit the board?',
      tone: 'pink',
      body: [
        'The main way never touches the board: it pins the good notes to their spots and writes a clean copy in one pass, left to right.',
        'This way **does** edit the board, one note at a time, starting with the note [[green|furthest right]]. Each edit rebuilds the whole word, so many notes make it slower, but no waiting note is ever spoiled.',
      ],
      note: 'Same notes, same answer: eeebffff. Only the order of work changes.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to apply the notes',
        cards: [
          {
            title: 'Check, then copy',
            lines: ['check notes on abcd', 'pin good ones to spots', 'copy once, left to right'],
            value: 'one copy',
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Right to left',
            lines: ['check notes on abcd', 'sort: biggest spot first', 'edit the board itself'],
            value: 'k rebuilds',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Here we follow the right-to-left edits.',
      },
    },
    {
      id: 'right-first',
      label: 'Why the right end',
      title: 'An edit only pushes what is after it',
      tone: 'orange',
      body: [
        'Swapping a for eee makes the word longer, so every letter **after** spot 0 slides right. Letters **before** an edit never move.',
        'So do the note with the biggest spot first. Every note still waiting sits further left, on letters that have [[green|not moved]] since the start.',
      ],
      note: 'Left first goes wrong: after a → eee, spots 2–3 read e b, and the cd note no longer lines up.',
      scene: {
        kind: 'cards',
        headline: 'Which note should go first?',
        cards: [
          {
            title: 'Left first',
            lines: ['a → eee: eeebcd', 'spot 2 now holds an e', 'cd is not at spot 2 now'],
            value: 'wrong',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Right first',
            lines: ['cd → ffff: abffff', 'spots 0 and 1 never moved', 'the a note still fits'],
            value: 'eeebffff',
            tone: 'green',
            icon: 'letters',
            wins: true,
          },
        ],
        footer: 'Good notes never overlap, so no edit eats another.',
      },
    },
    {
      id: 'check',
      label: 'Check each note',
      title: 'Does the note’s text sit there?',
      tone: 'purple',
      body: [
        'Before any edit, hold each note up to the [[pink|original]] word at its spot. If those exact letters are there, [[green|keep]] the note under its spot.',
        'If not, the note is [[red|thrown away]]. Nothing on the board changes yet.',
      ],
      note: 'Every check uses the untouched word abcd, so the edits later can never spoil a check.',
      scene: {
        kind: 'array',
        headline: 'Hold every note up to abcd',
        rows: [
          { label: 'word', values: word },
          { label: 'kept', values: noNotes, showIndex: false },
        ],
        frames: [
          {
            hint: 'The original word abcd. No notes kept yet.',
          },
          {
            hint: 'Note 0: at 2, cd → ffff. Spots 2–3 read c d. It fits: keep it at spot 2.',
            values: [word, ['', '', 'ffff', '']],
            pointers: [{ row: 0, at: 2, label: 'at 2', tone: 'green' }],
            marks: [{ row: 0, from: 2, to: 3, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'note 0', value: 'cd → ffff' },
              { label: 'fits?', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Note 1: at 0, a → eee. Spot 0 reads a. It fits: keep it at spot 0.',
            values: [word, kept],
            pointers: [{ row: 0, at: 0, label: 'at 0', tone: 'green' }],
            marks: [{ row: 0, from: 0, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'note 1', value: 'a → eee' },
              { label: 'fits?', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Note 2: at 1, x → zz. Spot 1 reads b, not x. Throw the note away.',
            pointers: [{ row: 0, at: 1, label: 'at 1', tone: 'red' }],
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'note 2', value: 'x → zz' },
              { label: 'fits?', value: 'no: it is b', tone: 'red' },
            ],
            say: { text: 'two notes kept, one thrown away', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'edit',
      label: 'Edit, right to left',
      title: 'Biggest spot first, then the next',
      tone: 'green',
      body: [
        'Line the kept notes up by spot, [[orange|biggest first]]: spot 2, then spot 0.',
        'Each edit cuts the board in three: the part before the note, the old text, the part after. Keep the outer parts and glue the new text in the middle.',
      ],
      note: 'The cut uses the note’s original spot. That is safe because nothing left of it has moved.',
      scene: {
        kind: 'array',
        headline: 'before + new text + after',
        rows: [{ label: 'board', values: board0 }],
        frames: [
          {
            hint: 'Kept notes, biggest spot first: spot 2, then spot 0. The board still reads abcd.',
            marks: [{ from: 2, to: 3, tone: 'orange', style: 'bracket' }],
            strip: { label: 'to do', items: ['cd@2', 'a@0'] },
            board: [{ label: 'next', value: 'at 2: cd → ffff', tone: 'orange' }],
          },
          {
            hint: 'Spot 2 first: cut out cd, glue in ffff. The board becomes ab + ffff = abffff.',
            values: [board1],
            pointers: [{ at: 2, label: 'at 2', tone: 'green' }],
            marks: [{ from: 2, to: 5, tone: 'green', style: 'fill' }],
            strip: { label: 'to do', items: ['a@0'] },
            board: [
              { label: 'edit', value: 'cd → ffff', tone: 'green' },
              { label: 'board', value: 'abffff' },
            ],
          },
          {
            hint: 'Spots 0 and 1 did not move: spot 0 still holds a, just like in abcd.',
            marks: [
              { from: 0, to: 1, tone: 'teal', style: 'ring' },
              { from: 2, to: 5, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'to do', items: ['a@0'] },
            board: [
              { label: 'next', value: 'at 0: a → eee', tone: 'orange' },
              { label: 'board', value: 'abffff' },
            ],
            say: { text: 'the a note still fits', tone: 'teal' },
          },
          {
            hint: 'Spot 0 next: cut out a, glue in eee. eee + bffff = eeebffff.',
            values: [board2],
            fresh: true,
            pointers: [{ at: 0, label: 'at 0', tone: 'green' }],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill' },
              { from: 3, to: 7, tone: 'purple', style: 'bracket' },
            ],
            board: [
              { label: 'edit', value: 'a → eee', tone: 'green' },
              { label: 'board', value: 'eeebffff', tone: 'green' },
            ],
            say: { text: 'b f f f f slid 2 spots right, and no note was left', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The edited word',
      tone: 'pink',
      body: [
        'The board reads [[green|eeebffff]]: eee from the note at 0, the untouched b, and ffff from the note at 2.',
        'The x note never fit, so spot 1 stayed a plain b.',
      ],
      note: 'Answer: "eeebffff".',
      scene: {
        kind: 'array',
        headline: 'eee + b + ffff',
        rows: [{ label: 'board', values: board2 }],
        frames: [
          {
            hint: 'Spots 0–2 came from note a → eee, spot 3 is b, spots 4–7 from note cd → ffff.',
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'faint', style: 'ring' },
              { from: 4, to: 7, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'answer', value: 'eeebffff', tone: 'green' }],
            say: { text: 'right first: both good notes applied ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'byIndex keeps the good notes by spot. sort.Slice lines them up biggest spot first, and the last loop does each edit as before + new text + after.',
      ],
      note: 'A Go string never changes: each edit builds a brand-new result, which is why many notes cost more.',
      scene: {
        kind: 'code',
        code: 'import "sort"\n\nfunc findReplaceString(s string, indices []int, sources []string, targets []string) string {\n\ttype operation struct {\n\t\tindex  int\n\t\tsource string\n\t\ttarget string\n\t}\n\tbyIndex := map[int]operation{}\n\tfor index, position := range indices {\n\t\tend := position + len(sources[index])\n\t\tif position >= 0 && end <= len(s) && s[position:end] == sources[index] {\n\t\t\tbyIndex[position] = operation{position, sources[index], targets[index]}\n\t\t}\n\t}\n\toperations := make([]operation, 0, len(byIndex))\n\tfor _, operation := range byIndex {\n\t\toperations = append(operations, operation)\n\t}\n\tsort.Slice(operations, func(left, right int) bool {\n\t\treturn operations[left].index > operations[right].index\n\t})\n\tresult := s\n\tfor _, operation := range operations {\n\t\tend := operation.index + len(operation.source)\n\t\tresult = result[:operation.index] + operation.target + result[end:]\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'byIndex := map[int]operation{}',
            note: 'kept notes, by start spot',
            tone: 'purple',
            role: 'setup',
            why: 'Only the notes whose text really sits in s are kept, filed by where they start.',
          },
          {
            match: 'for index, position := range indices',
            note: 'check each sticky note',
            tone: 'orange',
            role: 'loop',
            why: 'All checks happen against the [[blue|original]] word, before anything is replaced: op 0, op 1, op 2.',
          },
          {
            match: 'end := position + len(sources[index])',
            note: 'where the note’s text would end',
            tone: 'orange',
            role: 'setup',
            why: 'Start spot plus the source’s length gives the slice to compare: cd at 2 ends at 4.',
          },
          {
            match: 'if position >= 0 && end <= len(s) && s[position:end] == sources[index]',
            note: 'does the note’s text sit there in s?',
            tone: 'orange',
            role: 'compare',
            why: 'Bounds first, so the slice is safe. op 2 asks for x at spot 1, finds b, and is dropped.',
          },
          {
            match: 'byIndex[position] = operation{position, sources[index], targets[index]}',
            note: 'it fits: keep it',
            tone: 'green',
            role: 'store',
            why: 'Keeps the spot, the old text and the new text together, so the replace step needs nothing else.',
          },
          {
            match: 'operations := make([]operation, 0, len(byIndex))',
            note: 'a list to put in order',
            tone: 'purple',
            role: 'setup',
            why: 'Maps have no order in Go, so the kept notes are copied into a slice that can be sorted.',
          },
          {
            match: 'for _, operation := range byIndex',
            note: 'each kept note',
            tone: 'purple',
            role: 'loop',
            why: 'Walks the kept notes in any order; the sort fixes the order next.',
          },
          {
            match: 'operations = append(operations, operation)',
            note: 'into the list',
            tone: 'purple',
            role: 'push',
            why: 'After this the list holds the notes at 2 and 0.',
          },
          {
            match: 'sort.Slice(operations',
            note: 'line the notes up by spot',
            tone: 'orange',
            role: 'sort',
            why: 'Sorting costs O(m log m) for m notes, but lets each edit happen right on the result string.',
          },
          {
            match: 'return operations[left].index > operations[right].index',
            note: 'biggest spot first',
            tone: 'orange',
            role: 'compare',
            why: 'Editing from the right never shifts the spots to its left, so spot 0 is still right after cd → ffff.',
          },
          {
            match: 'result := s',
            note: 'start from the untouched word',
            tone: 'blue',
            role: 'setup',
            why: 'The replacements are applied one by one to this copy: abcd.',
          },
          {
            match: 'for _, operation := range operations',
            note: 'apply notes right to left',
            tone: 'green',
            role: 'loop',
            why: 'In sorted order: spot 2 first, then spot 0.',
          },
          {
            match: 'end := operation.index + len(operation.source)',
            note: 'where the old text ends',
            tone: 'blue',
            role: 'setup',
            why: 'The old text is cut from its start to here; the new text can be any length.',
          },
          {
            match: 'result = result[:operation.index] + operation.target + result[end:]',
            note: 'before + new text + after',
            tone: 'green',
            role: 'update',
            why: 'Glues a whole new string each time: ab + ffff, then eee + bffff. Simple, but each glue copies the string.',
          },
          {
            match: 'return result',
            note: 'eeebffff',
            tone: 'green',
            role: 'result',
            why: 'Both kept notes applied, the dropped one ignored.',
          },
        ],
        cost: {
          time: 'every edit rebuilds the word → O(kN + L + k log k)',
          space: 'the word, the kept notes and their text → O(N + k + L)',
        },
      },
    },
  ],
};

export default spec;
