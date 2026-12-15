import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: [1, 1, 2, 3, 3, 3, 5, 5] → returns 4, row starts 1 2 3 5.
 * Read every card; a notebook (the seen set) remembers each number kept:
 *   1 new → slot 0, write 1 · 1 seen, skip · 2 new → slot 1, write 2
 *   3 new → slot 2, write 3 · 3 seen · 3 seen · 5 new → slot 3, write 4 · 5 seen
 *   → return 4, row [1, 2, 3, 5, 3, 3, 5, 5], notebook {1, 2, 3, 5}.
 */

const cards = [1, 1, 2, 3, 3, 3, 5, 5];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-remove-duplicates-in-place',
  solution: {
    approachId: 'seen-set-compaction',
    label: 'Seen-set compaction',
    file: 'variants/seen-set-compaction.go',
  },
  title: 'Remove Duplicates with a notebook',
  kicker: 'A notebook remembers every card you kept, so a double is spotted at once',
  steps: [
    {
      id: 'story',
      label: 'The card binder',
      title: 'One of each, please',
      tone: 'teal',
      body: [
        'You collect numbered trading cards. They are sorted in your binder, but you have doubles: [[teal|1 1 2 3 3 3 5 5]].',
        'Move **one of each** number to the front of the same row, and say how many different numbers there are. Here: [[pink|4]] (1, 2, 3 and 5).',
      ],
      note: 'Return k = 4. The first k slots must read 1 2 3 5; the rest can be anything.',
      scene: {
        kind: 'story',
        headline: 'Keep one of each, then count them',
        props: [
          { icon: 'cards', label: 'Sorted cards', sub: '1 1 2 3 3 3 5 5', tone: 'teal' },
          { icon: 'book', label: 'Front of binder', sub: 'one of each', tone: 'orange' },
          { icon: 'magnifier', label: 'How many?', sub: 'k = 4 kinds', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: a notebook remembers every number you kept.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Look back, or keep a notebook?',
      tone: 'pink',
      body: [
        'The main way uses the sorting: doubles sit side by side, so one look at the card **just before** is enough.',
        'This way ignores the sorting. It writes every number it keeps in a [[green|notebook]] and asks the notebook about each new card. Both read each card once, but the notebook needs room for up to n numbers.',
      ],
      note: 'Same cards, same answer — the notebook just costs more room.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to spot a double',
        cards: [
          {
            title: 'Look one back',
            lines: ['sorted → doubles touch', 'compare with the card before', 'extra room: none'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'cards',
          },
          {
            title: 'Seen notebook',
            lines: [
              'write down each new number',
              'skip any already written',
              'extra room: a note each',
            ],
            value: 'O(n) room',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the notebook. Both take O(n) time.',
      },
    },
    {
      id: 'idea',
      label: 'First time only',
      title: 'Keep a card the first time you meet it',
      tone: 'orange',
      body: [
        'The notebook answers one question: **have I kept this number before?** The first 1 is new, so it is kept. The second 1 is already in the notebook, so it is a double.',
        'So the keepers are simply the [[green|first card of each number]], in the order you meet them.',
      ],
      note: 'The notebook never looks at the order, so it would work on an unsorted row too.',
      scene: {
        kind: 'array',
        headline: 'First meetings are keepers',
        rows: [{ values: cards }],
        frames: [
          {
            hint: 'The first 1, 2, 3 and 5 are keepers. Every later copy is already in the notebook.',
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'green', style: 'fill' },
              { from: 6, tone: 'green', style: 'fill' },
              { from: 1, tone: 'red', style: 'cross' },
              { from: 4, to: 5, tone: 'red', style: 'cross' },
              { from: 7, tone: 'red', style: 'cross' },
            ],
            strip: { label: 'seen', items: ['1', '2', '3', '5'] },
            say: { text: 'in the notebook already? then it is a double', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Read, ask, keep',
      title: 'Read every card, keep the new ones',
      tone: 'green',
      body: [
        'Finger [[orange|read]] meets every card in turn. Finger [[blue|write]] marks where the next keeper goes.',
        'New number? Write it in the notebook, copy the card to write, and move write on. Already in the notebook? Skip it.',
      ],
      note: 'write never gets ahead of read, so a copy never spoils a card still to be read.',
      scene: {
        kind: 'array',
        headline: 'Ask the notebook about every card',
        rows: [{ values: cards }],
        frames: [
          {
            hint: 'Start: the notebook is empty and write = 0, the very first slot.',
            pointers: [{ at: 0, label: 'write', tone: 'blue' }],
            strip: { label: 'seen', items: [] },
            board: [{ label: 'write', value: '0', tone: 'blue' }],
          },
          {
            hint: 'Card 1 is not in the notebook: note it, copy it to slot 0 (already there), write → 1.',
            pointers: [
              { at: 0, label: 'read', tone: 'orange' },
              { at: 1, label: 'write', tone: 'blue' },
            ],
            marks: [{ from: 0, tone: 'green', style: 'done' }],
            strip: { label: 'seen', items: ['1'] },
            board: [
              { label: 'card', value: '1', tone: 'orange' },
              { label: 'seen?', value: 'no → keep', tone: 'green' },
              { label: 'write', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'Card 1 again: the notebook already has 1. A double — skip it.',
            pointers: [
              { at: 1, label: 'read', tone: 'orange' },
              { at: 1, label: 'write', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'seen', items: ['1'] },
            board: [
              { label: 'card', value: '1', tone: 'orange' },
              { label: 'seen?', value: 'yes → skip', tone: 'red' },
              { label: 'write', value: '1', tone: 'blue' },
            ],
          },
          {
            hint: 'Card 2 is new: note it, copy it to slot 1, write → 2.',
            values: [[1, 2, 2, 3, 3, 3, 5, 5]],
            pointers: [
              { at: 2, label: 'read', tone: 'orange' },
              { at: 2, label: 'write', tone: 'blue' },
            ],
            hops: [{ from: 2, to: 1, tone: 'teal', label: 'copy' }],
            marks: [{ from: 0, to: 1, tone: 'green', style: 'done' }],
            strip: { label: 'seen', items: ['1', '2'] },
            board: [
              { label: 'card', value: '2', tone: 'orange' },
              { label: 'seen?', value: 'no → keep', tone: 'green' },
              { label: 'write', value: '2', tone: 'blue' },
            ],
          },
          {
            hint: 'Card 3 is new: note it, copy it to slot 2, write → 3.',
            values: [[1, 2, 3, 3, 3, 3, 5, 5]],
            pointers: [
              { at: 3, label: 'read', tone: 'orange' },
              { at: 3, label: 'write', tone: 'blue' },
            ],
            hops: [{ from: 3, to: 2, tone: 'teal', label: 'copy' }],
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            strip: { label: 'seen', items: ['1', '2', '3'] },
            board: [
              { label: 'card', value: '3', tone: 'orange' },
              { label: 'seen?', value: 'no → keep', tone: 'green' },
              { label: 'write', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'Card 3 again: already in the notebook. Skip.',
            pointers: [
              { at: 4, label: 'read', tone: 'orange' },
              { at: 3, label: 'write', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'seen', items: ['1', '2', '3'] },
            board: [
              { label: 'card', value: '3', tone: 'orange' },
              { label: 'seen?', value: 'yes → skip', tone: 'red' },
              { label: 'write', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'Card 3 a third time: still in the notebook. Skip.',
            pointers: [
              { at: 5, label: 'read', tone: 'orange' },
              { at: 3, label: 'write', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 2, tone: 'green', style: 'done' },
              { from: 5, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'seen', items: ['1', '2', '3'] },
            board: [
              { label: 'card', value: '3', tone: 'orange' },
              { label: 'seen?', value: 'yes → skip', tone: 'red' },
              { label: 'write', value: '3', tone: 'blue' },
            ],
          },
          {
            hint: 'Card 5 is new: note it, copy it to slot 3, write → 4.',
            values: [[1, 2, 3, 5, 3, 3, 5, 5]],
            pointers: [
              { at: 6, label: 'read', tone: 'orange' },
              { at: 4, label: 'write', tone: 'blue' },
            ],
            hops: [{ from: 6, to: 3, tone: 'teal', label: 'copy' }],
            marks: [{ from: 0, to: 3, tone: 'green', style: 'done' }],
            strip: { label: 'seen', items: ['1', '2', '3', '5'] },
            board: [
              { label: 'card', value: '5', tone: 'orange' },
              { label: 'seen?', value: 'no → keep', tone: 'green' },
              { label: 'write', value: '4', tone: 'blue' },
            ],
          },
          {
            hint: 'Card 5 again: in the notebook. Skip. Every card is read, and write = 4.',
            pointers: [
              { at: 7, label: 'read', tone: 'orange' },
              { at: 4, label: 'write', tone: 'blue' },
            ],
            marks: [
              { from: 0, to: 3, tone: 'green', style: 'done' },
              { from: 7, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'seen', items: ['1', '2', '3', '5'] },
            board: [
              { label: 'card', value: '5', tone: 'orange' },
              { label: 'seen?', value: 'yes → skip', tone: 'red' },
              { label: 'write', value: '4', tone: 'blue' },
            ],
            say: { text: 'return write = 4', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'notebook-cost',
      label: 'The notebook’s size',
      title: 'The notebook needs room',
      tone: 'purple',
      body: [
        'The notebook holds one note per different number. If every card is different, that is a note for **every** card.',
        'The Go code even books room for all n cards up front, when it makes the notebook.',
      ],
      note: 'Looking one back needs no notebook at all — that is what the sorting buys.',
      scene: {
        kind: 'growth',
        headline: 'Notes the notebook may need',
        rows: [
          { left: '8 cards', right: 'up to 8 notes' },
          { left: '1,000 cards', right: 'up to 1,000 notes' },
          { left: '1 million', right: 'up to 1 million notes' },
        ],
        mood: 'worried',
        footer: 'Look one back: no notes at all, whatever the size.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The function returns [[pink|write = 4]]: four different cards, sitting in slots 0–3 as 1 2 3 5. The notebook holds exactly those four numbers.',
        'Slots 4–7 still hold 3 3 5 5 — leftovers. Anything after slot k doesn’t matter.',
      ],
      note: 'Answer: k = 4, and the row starts 1 2 3 5 — the same as the main way.',
      scene: {
        kind: 'array',
        headline: 'The first k slots are the answer',
        rows: [{ values: [1, 2, 3, 5, 3, 3, 5, 5] }],
        frames: [
          {
            hint: 'k = 4: slots 0–3 read 1 2 3 5. Slots 4–7 are leftovers nobody checks.',
            marks: [
              { from: 0, to: 3, tone: 'pink', style: 'fill' },
              { from: 0, to: 3, tone: 'pink', style: 'ring' },
              { from: 4, to: 7, tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'seen', items: ['1', '2', '3', '5'] },
            board: [
              { label: 'k', value: '4', tone: 'pink' },
              { label: 'first k', value: '1 2 3 5', tone: 'pink' },
            ],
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
        'The notebook is a Go map used as a set: only its keys matter. One loop asks it about every card.',
      ],
      note: 'struct{}{} is an empty value: the map only remembers which keys exist.',
      scene: {
        kind: 'code',
        code: 'func removeDuplicatesInPlace(nums []int) int {\n\tseen := make(map[int]struct{}, len(nums))\n\twrite := 0\n\tfor _, value := range nums {\n\t\tif _, found := seen[value]; found {\n\t\t\tcontinue\n\t\t}\n\t\tseen[value] = struct{}{}\n\t\tnums[write] = value\n\t\twrite++\n\t}\n\treturn write\n}\n',
        notes: [
          {
            match: 'seen := make(map[int]struct{}, len(nums))',
            note: 'the notebook, with room for every card',
            tone: 'purple',
            role: 'setup',
            why: 'The notebook ignores the sorting, so it works on any order — but it costs room for up to n numbers.',
          },
          {
            match: 'write := 0',
            note: 'the next keeper goes in slot 0',
            tone: 'blue',
            role: 'setup',
            why: 'Keepers are packed at the front, so the first one goes to slot 0.',
          },
          {
            match: 'for _, value := range nums',
            note: 'read every card, first to last',
            tone: 'orange',
            role: 'loop',
            why: 'Each card is read once, so the first card of each number is the one that gets kept.',
          },
          {
            match: 'if _, found := seen[value]; found',
            note: 'already in the notebook?',
            tone: 'red',
            role: 'lookup',
            why: 'Instead of looking at the card just before, this way asks the notebook — one look per card.',
          },
          {
            match: 'continue',
            note: 'then it is a double: skip it',
            tone: 'red',
            role: 'guard',
            why: 'A number already kept must not be written again, so the card is left behind.',
          },
          {
            match: 'seen[value] = struct{}{}',
            note: 'new number: write it down',
            tone: 'green',
            role: 'store',
            why: 'Writing it down now makes every later copy of this number a double.',
          },
          {
            match: 'nums[write] = value',
            note: 'copy the keeper to slot write',
            tone: 'teal',
            role: 'store',
            why: 'write never passes the reading finger, so this never overwrites a card not yet read.',
          },
          {
            match: 'write++',
            note: 'the next keeper spot',
            tone: 'blue',
            role: 'move',
            why: 'One more keeper is placed, so write also counts how many different numbers there are.',
          },
          {
            match: 'return write',
            note: 'write = how many kinds',
            tone: 'pink',
            role: 'result',
            why: 'write ends at 4: slots 0–3 hold 1 2 3 5, and the leftovers after them do not matter.',
          },
        ],
        cost: {
          time: 'one notebook check per card → O(n)',
          space: 'a notebook with up to n numbers → O(n)',
        },
      },
    },
  ],
};

export default spec;
