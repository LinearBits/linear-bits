import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "abcd", indices = [2, 0, 1], sources = ["cd", "a", "x"],
 *          targets = ["ffff", "eee", "zz"] → "eeebffff".
 * Trace from the catalog solution:
 *   op 0: s[2:] starts with "cd" ✓ → m[2] = cd→ffff
 *   op 1: s[0:] starts with "a"  ✓ → m[0] = a→eee
 *   op 2: s[1:] starts with "x"  ✗ (it is b) → dropped
 *   rebuild: i=0 note → "eee", i += 1; i=1 copy b → "eeeb"; i=2 note → "eeebffff", i += 2 → 4, done.
 *   Editing in place left to right instead: "eeebcd", and "eeebcd"[2:] no longer starts with "cd".
 */

const word = ['a', 'b', 'c', 'd'];
const noPins = ['', '', '', ''];
const pins = ['eee', '', 'ffff', ''];
const blank = ['', '', '', '', '', '', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-find-and-replace-in-string',
  title: 'How Find and Replace in String works',
  kicker: 'A word on a whiteboard, three sticky notes, and a careful copy',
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
          { icon: 'book', label: 'Clean copy', sub: 'the edited word', tone: 'green' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'check', tone: 'faint', dashed: true },
          { from: 0, to: 2, label: 'copy', tone: 'faint', dashed: true },
        ],
        footer: 'Notes are checked against the word as it was at the start.',
      },
    },
    {
      id: 'trap',
      label: 'Editing in place',
      title: 'Why not edit the board as you go?',
      tone: 'red',
      body: [
        'Try editing the board directly, left to right: “at 0, a → eee” makes **eeebcd**. Now every later letter has slid two spots right.',
        'Spot 2 now holds an e, not the c of cd. The good note “at 2, cd → ffff” no longer fits, and the edit is lost.',
      ],
      note: 'So check every note against the untouched word first, and only then write a new copy.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to apply the notes',
        cards: [
          {
            title: 'Edit in place',
            lines: ['a → eee first: eeebcd', 'spot 2 is now an e', 'cd note lost: eeebcd'],
            value: 'wrong',
            tone: 'red',
            icon: 'bomb',
          },
          {
            title: 'Check, then copy',
            lines: ['check notes on abcd', 'pin good ones to spots', 'copy left to right'],
            value: 'eeebffff',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'check',
      label: 'Check each note',
      title: 'Does the note’s text sit there?',
      tone: 'orange',
      body: [
        'Hold each note up to the word at its spot. If the word starts with the note’s letters right there, [[green|pin]] the note to that spot.',
        'If not, the note is [[red|thrown away]]. Nothing changes yet: we only pin.',
      ],
      note: 'Pinning by start spot means the copy step can ask “is a note pinned here?” in one quick look.',
      scene: {
        kind: 'array',
        headline: 'Hold every note up to abcd',
        rows: [
          { label: 'word', values: word },
          { label: 'pinned', values: noPins, showIndex: false },
        ],
        frames: [
          {
            hint: 'The original word abcd. No notes pinned yet.',
          },
          {
            hint: 'Note 0: at 2, cd → ffff. Spots 2–3 read c d. It fits: pin ffff at 2.',
            values: [word, ['', '', 'ffff', '']],
            pointers: [{ row: 0, at: 2, label: 'at 2', tone: 'green' }],
            marks: [{ row: 0, from: 2, to: 3, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'note 0', value: 'cd → ffff' },
              { label: 'fits?', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Note 1: at 0, a → eee. Spot 0 reads a. It fits: pin eee at 0.',
            values: [word, pins],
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
            say: { text: 'two notes pinned, one thrown away', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'copy',
      label: 'Copy left to right',
      title: 'Make the clean copy',
      tone: 'green',
      body: [
        'Finger [[blue|i]] walks along the original word. At each spot, ask: is a note pinned here?',
        'Yes: write the note’s new text, then jump i past the old letters it replaces. No: copy the letter as it is and step one.',
      ],
      note: 'The jump is the length of the old text: a is 1 letter, cd is 2.',
      scene: {
        kind: 'array',
        headline: 'Pinned note? write it. Otherwise copy.',
        rows: [
          { label: 'word', values: word },
          { label: 'pinned', values: pins, showIndex: false },
          { label: 'copy', values: blank },
        ],
        frames: [
          {
            hint: 'i starts at spot 0. The copy is empty.',
            pointers: [{ row: 0, at: 0, label: 'i', tone: 'blue' }],
          },
          {
            hint: 'Spot 0 has a pinned note: write eee. Old text a is 1 letter, so i jumps to 1.',
            values: [word, pins, ['e', 'e', 'e', '', '', '', '', '']],
            pointers: [{ row: 0, at: 1, label: 'i', tone: 'blue' }],
            links: [{ from: [1, 0], to: [2, 0], tone: 'green', label: 'eee' }],
            marks: [{ row: 0, from: 0, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'note', value: 'a → eee', tone: 'green' },
              { label: 'i', value: '0 + 1 = 1', tone: 'blue' },
            ],
          },
          {
            hint: 'Spot 1: no note. Copy b and step to 2.',
            values: [word, pins, ['e', 'e', 'e', 'b', '', '', '', '']],
            pointers: [{ row: 0, at: 2, label: 'i', tone: 'blue' }],
            links: [{ from: [0, 1], to: [2, 3], tone: 'blue', label: 'copy' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'note', value: 'none' },
              { label: 'i', value: '1 + 1 = 2', tone: 'blue' },
            ],
          },
          {
            hint: 'Spot 2 has a note: write ffff. Old text cd is 2 letters, so i jumps to 4.',
            values: [word, pins, ['e', 'e', 'e', 'b', 'f', 'f', 'f', 'f']],
            pointers: [{ row: 0, at: 4, label: 'i', tone: 'blue' }],
            links: [{ from: [1, 2], to: [2, 4], tone: 'green', label: 'ffff' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, to: 3, tone: 'faint', style: 'cross' },
              { row: 2, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 2, from: 4, to: 7, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'note', value: 'cd → ffff', tone: 'green' },
              { label: 'i', value: '2 + 2 = 4', tone: 'blue' },
            ],
            say: { text: 'i = 4 is past the end: the copy is done', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'why-safe',
      label: 'Why the jump is safe',
      title: 'Skipping never lands inside a note',
      tone: 'purple',
      body: [
        'After writing ffff, i jumps over both c and d. It never stops on d, so d is not copied twice.',
        'The good notes never overlap, so a jump can never skip past the start of [[purple|another]] good note.',
      ],
      note: 'This is why the problem promises that the replacements that apply never overlap.',
      scene: {
        kind: 'array',
        headline: 'Where finger i actually stopped',
        rows: [
          { label: 'word', values: word },
          { label: 'pinned', values: pins, showIndex: false },
        ],
        frames: [
          {
            hint: 'i stopped at spots 0, 1 and 2. Spot 3 was jumped over, inside the cd note.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'blue', style: 'ring' },
              { row: 0, from: 3, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, to: 3, tone: 'purple', style: 'bracket' },
            ],
            hops: [
              { row: 0, from: 0, to: 1, tone: 'blue', label: '+1' },
              { row: 0, from: 1, to: 2, tone: 'blue', label: '+1' },
            ],
            board: [
              { label: 'stops', value: '0, 1, 2', tone: 'blue' },
              { label: 'skipped', value: '3 (inside cd)', tone: 'purple' },
            ],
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
        'The copy reads [[green|eeebffff]]: eee from the note at 0, the untouched b, and ffff from the note at 2.',
        'The x note never fit, so spot 1 stayed a plain b.',
      ],
      note: 'Answer: "eeebffff".',
      scene: {
        kind: 'array',
        headline: 'eee + b + ffff',
        rows: [{ label: 'copy', values: ['e', 'e', 'e', 'b', 'f', 'f', 'f', 'f'] }],
        frames: [
          {
            hint: 'Spots 0–2 came from note a → eee, spot 3 is b, spots 4–7 from note cd → ffff.',
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'faint', style: 'ring' },
              { from: 4, to: 7, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'answer', value: 'eeebffff', tone: 'green' }],
            say: { text: 'both good notes applied, nothing lost ✓', tone: 'green' },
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
        'm is the row of pinned notes, keyed by start spot. The second loop is finger i making the clean copy in a strings.Builder.',
      ],
      note: 'strings.HasPrefix(s[idx:], …) checks the original s, so one note can never spoil another.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc findReplaceString(s string, indices []int, sources []string, targets []string) string {\n\ttype op struct{ src, tgt string }\n\tm := map[int]op{}\n\tfor i, idx := range indices {\n\t\tif strings.HasPrefix(s[idx:], sources[i]) {\n\t\t\tm[idx] = op{sources[i], targets[i]}\n\t\t}\n\t}\n\tvar sb strings.Builder\n\ti := 0\n\tfor i < len(s) {\n\t\tif o, ok := m[i]; ok {\n\t\t\tsb.WriteString(o.tgt)\n\t\t\ti += len(o.src)\n\t\t} else {\n\t\t\tsb.WriteByte(s[i])\n\t\t\ti++\n\t\t}\n\t}\n\treturn sb.String()\n}\n',
        notes: [
          {
            match: 'm := map[int]op{}',
            note: 'pinned notes, by start spot',
            tone: 'purple',
            role: 'setup',
            why: 'Keying notes by start spot lets the copy ask "is a note pinned here?" in one look.',
          },
          {
            match: 'for i, idx := range indices {',
            note: 'hold up each sticky note',
            tone: 'orange',
            role: 'loop',
            why: 'Every note is checked against the untouched word before anything is written.',
          },
          {
            match: 'if strings.HasPrefix(s[idx:], sources[i]) {',
            note: 'does the note’s text sit there?',
            tone: 'orange',
            role: 'compare',
            why: 'Checking the original s means an earlier edit can never shift letters under a later note.',
          },
          {
            match: 'm[idx] = op{sources[i], targets[i]}',
            note: 'it fits: pin it',
            tone: 'green',
            role: 'store',
            why: 'cd at 2 and a at 0 get pinned; x at 1 does not fit (it is b) and is dropped.',
          },
          {
            match: 'var sb strings.Builder',
            note: 'the clean copy starts blank',
            tone: 'green',
            role: 'setup',
            why: 'We build a new word instead of editing the board, so the original stays safe to read.',
          },
          {
            match: 'i := 0',
            note: 'finger i starts at the first letter',
            tone: 'blue',
            role: 'setup',
            why: 'Finger [[blue|i]] walks the original word left to right.',
          },
          {
            match: 'for i < len(s) {',
            note: 'walk until the word runs out',
            tone: 'blue',
            role: 'loop',
            why: "i moves by different amounts (1 or a note's length), so a plain condition loop fits.",
          },
          {
            match: 'if o, ok := m[i]; ok {',
            note: 'is a note pinned at spot i?',
            tone: 'blue',
            role: 'lookup',
            why: 'At 0 and 2 a note is pinned; at 1 there is none, so b is copied.',
          },
          {
            match: 'sb.WriteString(o.tgt)',
            note: 'write the new text',
            tone: 'green',
            role: 'push',
            why: 'eee goes in for a, and ffff for cd.',
          },
          {
            match: 'i += len(o.src)',
            note: 'jump past the old letters',
            tone: 'blue',
            role: 'move',
            why: 'Skipping the old text (1 for a, 2 for cd) stops its letters being copied too.',
          },
          {
            match: 'sb.WriteByte(s[i])',
            note: 'no note: copy the letter',
            tone: 'blue',
            role: 'push',
            why: 'The b at spot 1 had no good note, so it is copied as it is.',
          },
          {
            match: 'i++',
            note: 'step to the next letter',
            tone: 'blue',
            role: 'move',
            why: 'A plain letter takes up one spot, so the finger moves one.',
          },
          {
            match: 'return sb.String()',
            note: 'the edited word: eeebffff',
            tone: 'pink',
            role: 'result',
            why: 'The builder holds eee + b + ffff = **eeebffff**.',
          },
        ],
        cost: {
          time: 'check each note, then one copy pass → O(n + total note text)',
          space: 'the pinned notes and the copy → O(n + k)',
        },
      },
    },
  ],
};

export default spec;
