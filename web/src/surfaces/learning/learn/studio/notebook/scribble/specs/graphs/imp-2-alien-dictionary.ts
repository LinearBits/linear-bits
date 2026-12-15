import type { GraphScene, ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

/*
 * Example: words ["wrt", "wrf", "er", "ett", "rftt"] → "wertf".
 * Clues (traced): t→f, w→e, r→t, e→r. In-degrees w0 e1 r1 t1 f1, so the
 * queue only ever holds one letter and the order is unique.
 */

const e = '';

const page: SpecCell[][] = [
  ['w', 'r', 't', e],
  ['w', 'r', 'f', e],
  ['e', 'r', e, e],
  ['e', 't', 't', e],
  ['r', 'f', 't', 't'],
];

const clues: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'w', x: 6, y: 50 },
    { id: 'e', x: 28, y: 14 },
    { id: 'r', x: 50, y: 86 },
    { id: 't', x: 72, y: 14 },
    { id: 'f', x: 94, y: 50 },
  ],
  edges: [
    { from: 't', to: 'f' },
    { from: 'w', to: 'e' },
    { from: 'r', to: 't' },
    { from: 'e', to: 'r' },
  ],
};

const spec: ScribbleSpec = {
  itemId: 'imp-2-alien-dictionary',
  title: 'How Alien Dictionary works',
  kicker: 'A torn page from an alien dictionary, and an alphabet to rebuild',
  steps: [
    {
      id: 'story',
      label: 'The page',
      title: 'What is the alien alphabet?',
      tone: 'teal',
      body: [
        'You find a page from an [[teal|alien dictionary]]. The words use our letters, but they are sorted in the aliens’ own alphabet order.',
        'The page says: **wrt, wrf, er, ett, rftt**. Work out an order of the letters that makes this list sorted.',
      ],
      note: 'If no order works (the page contradicts itself), the answer is an empty string "".',
      scene: {
        kind: 'story',
        headline: 'The words are sorted — but how?',
        props: [
          { icon: 'book', label: 'Dictionary page', sub: 'five sorted words', tone: 'teal' },
          { icon: 'letters', label: 'Five letters', sub: 'w r t f e', tone: 'orange' },
          { icon: 'magnifier', label: 'Their order?', sub: 'rebuild it', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Any order that fits the page is accepted.',
      },
    },
    {
      id: 'guess',
      label: 'Guess orders?',
      title: 'Try every alphabet?',
      tone: 'pink',
      body: [
        'You could try every possible order of the letters and check if the page is sorted. Five letters already have 120 orders.',
        'All 26 letters have about [[red|4 × 10²⁶]] orders. Instead, let the page **tell** us the rules.',
      ],
      note: 'n letters can be arranged in n × (n − 1) × … × 1 ways — that grows insanely fast.',
      scene: {
        kind: 'growth',
        headline: 'Possible alphabets',
        icon: 'letters',
        rows: [
          { left: '5 letters', right: '120 orders' },
          { left: '10 letters', right: '3,628,800 orders' },
          { left: '26 letters', right: '~4 × 10²⁶' },
        ],
        mood: 'dizzy',
        footer: 'Guessing is hopeless. Read clues instead.',
      },
    },
    {
      id: 'clues',
      label: 'Read the clues',
      title: 'Neighbouring words leave clues',
      tone: 'orange',
      body: [
        'Compare each word with the next one, letter by letter. At the [[orange|first letter that differs]], the upper word’s letter must come earlier in the alphabet.',
        'Letters after that first difference tell us **nothing** — just like “cat” comes before “dog” no matter what follows.',
      ],
      note: 'Four pairs of neighbours → at most four clues.',
      scene: {
        kind: 'grid',
        headline: 'First difference between neighbours',
        rowLabels: ['1', '2', '3', '4', '5'],
        cells: page,
        frames: [
          {
            hint: 'wrt vs wrf: w and r match, then t vs f. So t comes before f.',
            marks: [
              { r: 0, c: 0, r2: 1, c2: 1, tone: 'faint', style: 'fill' },
              { r: 0, c: 2, tone: 'orange', style: 'ring' },
              { r: 1, c: 2, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [0, 2], to: [1, 2], tone: 'orange' }],
            board: [{ label: 'clue 1', value: 't → f', tone: 'orange' }],
          },
          {
            hint: 'wrf vs er: they differ right away. So w comes before e.',
            marks: [
              { r: 1, c: 0, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [1, 0], to: [2, 0], tone: 'orange' }],
            board: [
              { label: 'clue 1', value: 't → f', tone: 'orange' },
              { label: 'clue 2', value: 'w → e', tone: 'orange' },
            ],
          },
          {
            hint: 'er vs ett: e matches, then r vs t. So r comes before t.',
            marks: [
              { r: 2, c: 0, r2: 3, tone: 'faint', style: 'fill' },
              { r: 2, c: 1, tone: 'orange', style: 'ring' },
              { r: 3, c: 1, tone: 'orange', style: 'ring' },
            ],
            arrows: [{ from: [2, 1], to: [3, 1], tone: 'orange' }],
            board: [
              { label: 'clue 1', value: 't → f', tone: 'orange' },
              { label: 'clue 2', value: 'w → e', tone: 'orange' },
              { label: 'clue 3', value: 'r → t', tone: 'orange' },
            ],
          },
          {
            hint: 'ett vs rftt: e vs r at once. So e comes before r. The rest is ignored.',
            marks: [
              { r: 3, c: 0, tone: 'orange', style: 'ring' },
              { r: 4, c: 0, tone: 'orange', style: 'ring' },
              { r: 3, c: 1, c2: 2, tone: 'faint', style: 'cross' },
              { r: 4, c: 1, c2: 3, tone: 'faint', style: 'cross' },
            ],
            arrows: [{ from: [3, 0], to: [4, 0], tone: 'orange' }],
            board: [
              { label: 'clue 1', value: 't → f', tone: 'orange' },
              { label: 'clue 2', value: 'w → e', tone: 'orange' },
              { label: 'clue 3', value: 'r → t', tone: 'orange' },
              { label: 'clue 4', value: 'e → r', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'arrows',
      label: 'Clues as arrows',
      title: 'Draw each clue as an arrow',
      tone: 'blue',
      body: [
        'Each letter is a **node**; each clue “a before b” is an arrow a → b.',
        'Count the arrows pointing **into** each letter — its [[blue|in-degree]]. A letter with in-degree 0 has nobody that must come before it.',
      ],
      note: 'Only w has in-degree 0, so w must be the first letter.',
      scene: {
        ...clues,
        headline: 'Arrows = “comes before”',
        frames: [
          {
            hint: 'Four clues, four arrows. Tags show how many arrows point in.',
            tags: { w: 'in 0', e: 'in 1', r: 'in 1', t: 'in 1', f: 'in 1' },
            nodes: { w: 'frontier' },
            say: { text: 'in 0 = nothing has to come before me', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'kahn',
      label: 'Peel off letters',
      title: 'Write down free letters first',
      tone: 'green',
      body: [
        'Put every letter with in-degree 0 in a [[yellow|queue]]. Take the front letter, write it in the answer, and remove its arrows.',
        'A letter whose in-degree drops to 0 is now free — add it to the queue. This is called a **topological sort**.',
      ],
      note: 'Removing a letter’s arrows means: “that rule is done, it’s been written down”.',
      scene: {
        ...clues,
        headline: 'Free letters go into the queue',
        frames: [
          {
            hint: 'Start: only w has in-degree 0. Queue it.',
            nodes: { w: 'frontier' },
            tags: { w: 'in 0', e: 'in 1', r: 'in 1', t: 'in 1', f: 'in 1' },
            strip: { label: 'queue', items: ['w'] },
            board: [{ label: 'answer', value: '""', tone: 'pink' }],
          },
          {
            hint: 'Take w, write it. Remove w → e: e drops to 0, so e joins the queue.',
            nodes: { w: 'current', e: 'frontier' },
            tags: { w: 'in 0', e: 'in 0', r: 'in 1', t: 'in 1', f: 'in 1' },
            edges: [{ from: 'w', to: 'e', tone: 'green', style: 'dashed' }],
            strip: { label: 'queue', items: ['e'] },
            board: [{ label: 'answer', value: 'w', tone: 'pink' }],
          },
          {
            hint: 'Take e, write it. Remove e → r: r is free.',
            nodes: { w: 'done', e: 'current', r: 'frontier' },
            tags: { w: 'in 0', e: 'in 0', r: 'in 0', t: 'in 1', f: 'in 1' },
            edges: [{ from: 'e', to: 'r', tone: 'green', style: 'dashed' }],
            strip: { label: 'queue', items: ['r'] },
            board: [{ label: 'answer', value: 'we', tone: 'pink' }],
          },
          {
            hint: 'Take r, write it. Remove r → t: t is free.',
            nodes: { w: 'done', e: 'done', r: 'current', t: 'frontier' },
            tags: { w: 'in 0', e: 'in 0', r: 'in 0', t: 'in 0', f: 'in 1' },
            edges: [{ from: 'r', to: 't', tone: 'green', style: 'dashed' }],
            strip: { label: 'queue', items: ['t'] },
            board: [{ label: 'answer', value: 'wer', tone: 'pink' }],
          },
          {
            hint: 'Take t, write it. Remove t → f: f is free.',
            nodes: { w: 'done', e: 'done', r: 'done', t: 'current', f: 'frontier' },
            tags: { w: 'in 0', e: 'in 0', r: 'in 0', t: 'in 0', f: 'in 0' },
            edges: [{ from: 't', to: 'f', tone: 'green', style: 'dashed' }],
            strip: { label: 'queue', items: ['f'] },
            board: [{ label: 'answer', value: 'wert', tone: 'pink' }],
          },
          {
            hint: 'Take f, write it. No arrows left, the queue is empty. All 5 letters used!',
            nodes: { w: 'done', e: 'done', r: 'done', t: 'done', f: 'current' },
            tags: { w: 'in 0', e: 'in 0', r: 'in 0', t: 'in 0', f: 'in 0' },
            strip: { label: 'queue', items: [] },
            board: [{ label: 'answer', value: 'wertf', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'The alien alphabet is [[pink|w, e, r, t, f]]. Check it: wrt < wrf (t before f), wrf < er (w before e), er < ett (r before t), ett < rftt (e before r). Sorted!',
      ],
      note: 'Answer: "wertf"',
      scene: {
        ...clues,
        headline: 'w → e → r → t → f',
        frames: [
          {
            hint: 'Following the arrows spells the alphabet: w, e, r, t, f.',
            nodes: { w: 'done', e: 'done', r: 'done', t: 'done', f: 'done' },
            tones: { w: 'pink', e: 'pink', r: 'pink', t: 'pink', f: 'pink' },
            edges: [
              { from: 'w', to: 'e', tone: 'pink' },
              { from: 'e', to: 'r', tone: 'pink' },
              { from: 'r', to: 't', tone: 'pink' },
              { from: 't', to: 'f', tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '"wertf"', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'traps',
      label: 'Two traps',
      title: 'When the page is impossible',
      tone: 'red',
      body: [
        'Trap 1: “abc” listed **before** “ab”. A word can’t come before its own start, so no alphabet works.',
        'Trap 2: clues in a loop, like a → b and b → a. Nobody ever reaches in-degree 0, letters are left over, and the answer is [[red|""]].',
      ],
      note: 'The code spots trap 2 by counting: fewer letters written than letters seen means a loop.',
      scene: {
        kind: 'cards',
        headline: 'Both traps return ""',
        cards: [
          {
            title: 'Prefix trap',
            lines: ['“abc” then “ab”', 'longer word first', 'with the same start'],
            value: '""',
            tone: 'red',
            icon: 'book',
          },
          {
            title: 'Loop trap',
            lines: ['a → b and b → a', 'no one gets to 0', 'letters left over'],
            value: '""',
            tone: 'red',
            icon: 'lock',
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
        'adj holds the arrows, inDeg the tags. The first loop reads clues from neighbouring words; the second is the queue you just played.',
      ],
      note: 'Go maps have no fixed order, so when several letters are free at once, any of them may go first — every result is valid.',
      scene: {
        kind: 'code',
        code: 'func alienOrder(words []string) string {\n\tadj := map[byte]map[byte]bool{}\n\tinDeg := map[byte]int{}\n\tfor _, w := range words {\n\t\tfor i := 0; i < len(w); i++ {\n\t\t\tif adj[w[i]] == nil {\n\t\t\t\tadj[w[i]] = map[byte]bool{}\n\t\t\t}\n\t\t\tinDeg[w[i]] += 0\n\t\t}\n\t}\n\tfor i := 0; i < len(words)-1; i++ {\n\t\tw1, w2 := words[i], words[i+1]\n\t\tif len(w1) > len(w2) && w1[:len(w2)] == w2 {\n\t\t\treturn ""\n\t\t}\n\t\tfor j := 0; j < len(w1) && j < len(w2); j++ {\n\t\t\tif w1[j] != w2[j] {\n\t\t\t\tif !adj[w1[j]][w2[j]] {\n\t\t\t\t\tadj[w1[j]][w2[j]] = true\n\t\t\t\t\tinDeg[w2[j]]++\n\t\t\t\t}\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t}\n\tvar q []byte\n\tfor ch := range inDeg {\n\t\tif inDeg[ch] == 0 {\n\t\t\tq = append(q, ch)\n\t\t}\n\t}\n\tvar res []byte\n\tfor len(q) > 0 {\n\t\tch := q[0]\n\t\tq = q[1:]\n\t\tres = append(res, ch)\n\t\tfor nb := range adj[ch] {\n\t\t\tinDeg[nb]--\n\t\t\tif inDeg[nb] == 0 {\n\t\t\t\tq = append(q, nb)\n\t\t\t}\n\t\t}\n\t}\n\tif len(res) != len(inDeg) {\n\t\treturn ""\n\t}\n\treturn string(res)\n}\n',
        notes: [
          {
            match: 'adj := map[byte]map[byte]bool{}',
            note: 'arrows: letter → later letters',
            tone: 'blue',
            role: 'setup',
            why: 'A set per letter, so the same clue found twice adds only one arrow.',
          },
          {
            match: 'inDeg := map[byte]int{}',
            note: 'in-degree tag per letter',
            tone: 'blue',
            role: 'setup',
            why: 'A letter is free to write once no arrow points into it.',
          },
          {
            match: 'for _, w := range words {',
            note: 'every word on the page',
            tone: 'blue',
            role: 'loop',
            why: 'Every letter used anywhere must end up in the alphabet, even with no clues.',
          },
          {
            match: 'for i := 0; i < len(w); i++ {',
            note: 'every letter in it',
            tone: 'blue',
            role: 'loop',
            why: 'Meets w, r, t, f and e.',
          },
          {
            match: 'if adj[w[i]] == nil {',
            note: 'no arrow set yet?',
            tone: 'blue',
            role: 'guard',
            why: 'Writing into a nil Go map would crash, so each letter gets an empty set first.',
          },
          {
            match: 'adj[w[i]] = map[byte]bool{}',
            note: 'an empty arrow set',
            tone: 'blue',
            role: 'setup',
            why: 'Ready for clues later.',
          },
          {
            match: 'inDeg[w[i]] += 0',
            note: 'every letter starts with in-degree 0',
            tone: 'blue',
            role: 'store',
            why: 'Adding 0 just makes sure the letter is a key, so it gets counted and written out.',
          },
          {
            match: 'for i := 0; i < len(words)-1; i++ {',
            note: 'each pair of neighbouring words',
            tone: 'orange',
            role: 'loop',
            why: 'Only neighbours on a sorted page give direct clues.',
          },
          {
            match: 'w1, w2 := words[i], words[i+1]',
            note: 'upper and lower word',
            tone: 'orange',
            role: 'setup',
            why: 'w1 comes first on the page, so it is smaller in the alien order.',
          },
          {
            match: 'if len(w1) > len(w2) && w1[:len(w2)] == w2 {',
            note: 'prefix trap: impossible',
            tone: 'red',
            role: 'guard',
            why: '“abc” before “ab” can never be sorted, whatever the alphabet.',
          },
          {
            match: 'return ""',
            note: 'no alphabet works',
            tone: 'red',
            role: 'result',
            why: 'An empty string means the page is impossible.',
          },
          {
            match: 'for j := 0; j < len(w1) && j < len(w2); j++ {',
            note: 'walk both words side by side',
            tone: 'orange',
            role: 'loop',
            why: 'Stops at the shorter word’s end; that’s as far as a clue can be.',
          },
          {
            match: 'if w1[j] != w2[j] {',
            note: 'first different letter = a clue',
            tone: 'orange',
            role: 'compare',
            why: 'wrt vs wrf first differ at t and f: t comes before f.',
          },
          {
            match: 'if !adj[w1[j]][w2[j]] {',
            note: 'a new clue?',
            tone: 'orange',
            role: 'lookup',
            why: 'Counting the same arrow twice would leave a letter stuck above 0.',
          },
          {
            match: 'adj[w1[j]][w2[j]] = true',
            note: 'arrow: upper letter → lower letter',
            tone: 'orange',
            role: 'store',
            why: 'Records t → f, w → e, r → t, e → r.',
          },
          {
            match: 'inDeg[w2[j]]++',
            note: 'one more letter must come before it',
            tone: 'blue',
            role: 'update',
            why: 'f gets 1 because t must come first.',
          },
          {
            match: 'break',
            note: 'later letters tell us nothing',
            tone: 'purple',
            role: 'guard',
            why: 'Like cat before dog, letters after the first difference don’t affect the order.',
          },
          {
            match: 'var q []byte',
            note: 'the queue of free letters',
            tone: 'yellow',
            role: 'setup',
            why: 'Free letters wait here and are written out in queue order.',
          },
          {
            match: 'for ch := range inDeg {',
            note: 'check every letter',
            tone: 'yellow',
            role: 'loop',
            why: 'Finds the letters nobody must come before.',
          },
          {
            match: 'if inDeg[ch] == 0 {',
            note: 'free letters start the queue',
            tone: 'yellow',
            role: 'compare',
            why: 'Only w has in-degree 0 here.',
          },
          {
            match: 'q = append(q, ch)',
            note: 'join the queue',
            tone: 'yellow',
            role: 'push',
            why: 'w is first in line.',
          },
          {
            match: 'var res []byte',
            note: 'the alphabet so far',
            tone: 'pink',
            role: 'setup',
            why: 'Letters are added in the order they become free.',
          },
          {
            match: 'for len(q) > 0 {',
            note: 'while a letter is free',
            tone: 'yellow',
            role: 'loop',
            why: 'When the queue empties, every reachable letter is written.',
          },
          {
            match: 'ch := q[0]',
            note: 'take the front letter',
            tone: 'yellow',
            role: 'pop',
            why: 'First in, first out.',
          },
          {
            match: 'q = q[1:]',
            note: 'remove it from the queue',
            tone: 'yellow',
            role: 'pop',
            why: 'Each letter is written once.',
          },
          {
            match: 'res = append(res, ch)',
            note: 'write it in the alphabet',
            tone: 'pink',
            role: 'push',
            why: 'Builds w, e, r, t, f.',
          },
          {
            match: 'for nb := range adj[ch] {',
            note: 'each letter it must come before',
            tone: 'green',
            role: 'loop',
            why: 'Writing ch satisfies all its arrows.',
          },
          {
            match: 'inDeg[nb]--',
            note: 'remove its arrow',
            tone: 'green',
            role: 'update',
            why: 'After w, e drops from 1 to 0.',
          },
          {
            match: 'if inDeg[nb] == 0 {',
            note: 'nothing left before it?',
            tone: 'green',
            role: 'compare',
            why: 'That letter is now free.',
          },
          {
            match: 'q = append(q, nb)',
            note: 'now free: join the queue',
            tone: 'yellow',
            role: 'push',
            why: 'Here the queue only ever holds one letter, so the order is unique.',
          },
          {
            match: 'if len(res) != len(inDeg) {',
            note: 'letters left over → loop trap',
            tone: 'red',
            role: 'guard',
            why: 'A clue loop leaves letters that never reach 0, so they never get written.',
          },
          {
            match: 'return ""',
            note: 'the clues contradict',
            tone: 'red',
            role: 'result',
            why: 'No alphabet satisfies a loop like a → b → a.',
          },
          {
            match: 'return string(res)',
            note: 'the alien alphabet',
            tone: 'pink',
            role: 'result',
            why: 'Every letter was written only after all letters with arrows into it, so the page reads sorted: "wertf".',
          },
        ],
        cost: {
          time: 'every letter of every word read once → O(C)',
          space: 'at most 26 letters and 26 × 26 arrows → O(1)',
        },
      },
    },
  ],
};

export default spec;
