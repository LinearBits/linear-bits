import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: startWords = ["ant", "act", "tack"], targetWords = ["tack", "act", "acti"] → 2.
 * Trace from the catalog solution (masks shown as their letters):
 *   bag = {ant, act, ackt}; act = bits 0, 2, 19 = 524293.
 *   tack: off t → ack ✗, off a → ckt ✗, off c → akt ✗, off k → act ✓ → cnt 1.
 *   act:  off a → ct ✗, off c → at ✗, off t → ac ✗ → cnt stays 1.
 *   acti: off a → cit ✗, off c → ait ✗, off t → aci ✗, off i → act ✓ → cnt 2.
 */

const cols = ['a', 'c', 'i', 'k', 'n', 't'];
const ant = [1, 0, 0, 0, 1, 1];
const act = [1, 1, 0, 0, 0, 1];
const tack = [1, 1, 0, 1, 0, 1];
const acti = [1, 1, 1, 0, 0, 1];
const off = (mask: number[], col: number) => mask.map((bit, c) => (c === col ? 0 : bit));

const spec: ScribbleSpec = {
  itemId: 'prep-strings-count-words-obtained-after-adding-a-letter',
  title: 'How Words After Adding a Letter works',
  kicker: 'Letter tiles, one bonus tile, and a row of light switches',
  steps: [
    {
      id: 'story',
      label: 'The tile game',
      title: 'Add one tile, then shuffle',
      tone: 'teal',
      body: [
        'In a tile game you own three words: **ant**, **act** and **tack**. A move is: pick one word, add [[pink|one new tile]] it does not have yet, then shuffle the tiles any way you like.',
        'Three target words are on the board: tack, act, acti. How many of them can you make with **one** move?',
      ],
      note: 'No word ever uses the same letter twice. That little rule makes the whole trick work.',
      scene: {
        kind: 'story',
        headline: 'Which targets are one move away?',
        props: [
          { icon: 'cards', label: 'Your words', sub: 'ant act tack', tone: 'blue' },
          { icon: 'gift', label: 'One new tile', sub: 'then shuffle', tone: 'pink' },
          { icon: 'letters', label: 'Target words', sub: 'tack act acti', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'Count the targets you can reach in exactly one move.',
      },
    },
    {
      id: 'two-ways',
      label: 'Two ways to check',
      title: 'Compare every pair?',
      tone: 'pink',
      body: [
        'The obvious way: for every target, try every one of your words and check if they differ by exactly one tile. Here that is 3 × 3 = 9 checks.',
        'With 1,000 words on each side it is **1,000,000** checks. Turn it around instead: take a target, [[green|remove]] one of its tiles, and ask “do I own this?”',
      ],
      note: 'A target has at most 26 tiles, so it needs at most 26 quick questions.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to match targets',
        cards: [
          {
            title: 'Every pair',
            lines: ['each target × each word', '1,000 × 1,000 words', '= 1,000,000 checks'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Remove a tile',
            lines: [
              'take one tile off the target',
              'is the rest a word I own?',
              'at most 26 tries each',
            ],
            value: 'fast',
            tone: 'green',
            icon: 'puzzle',
            wins: true,
          },
        ],
        footer: 'Asking “do I own this?” is instant with a bag (a set).',
      },
    },
    {
      id: 'switches',
      label: 'Words as switches',
      title: 'A word is a row of light switches',
      tone: 'orange',
      body: [
        'Shuffling is free, so the order of tiles never matters. And no word repeats a letter. So a word is just: [[orange|which letters are switched on]].',
        'Give every letter a switch, a to z. Read the switches as a binary number, and each word becomes one number. Put your three numbers in a [[blue|bag]].',
      ],
      note: 'Only the switches a, c, i, k, n, t are drawn. The other 20 stay off in every word here.',
      scene: {
        kind: 'grid',
        headline: 'Your words as switches (1 = on)',
        rowLabels: ['ant', 'act', 'tack'],
        colLabels: cols,
        cells: [ant, act, tack],
        frames: [
          {
            hint: 'ant switches on a, n, t. act: a, c, t. tack: a, c, k, t.',
          },
          {
            hint: 'Switch a is bit 0, c is bit 2, t is bit 19. So act = 1 + 4 + 524288.',
            marks: [{ r: 1, c: 0, c2: 5, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'act bits', value: '0, 2, 19', tone: 'orange' },
              { label: 'number', value: '524293', tone: 'orange' },
            ],
          },
          {
            hint: 'All three numbers go in the bag. Asking “is this in the bag?” is instant.',
            marks: [{ r: 0, c: 0, r2: 2, c2: 5, tone: 'blue', style: 'fill' }],
            strip: { label: 'bag', items: ['ant', 'act', 'tack'] },
            board: [{ label: 'in the bag', value: '3 numbers', tone: 'blue' }],
          },
        ],
      },
    },
    {
      id: 'tack',
      label: 'Target tack',
      title: 'Switch one tile off at a time',
      tone: 'green',
      body: [
        'Take target **tack**. Flip one of its switches off, then look in the bag. If the rest is there, you own that word, and adding the missing tile makes tack.',
        'Try its letters in order: t, a, c, k. Stop at the first hit.',
      ],
      note: 'tack is also in your bag, but that does not count: a move must add a tile. The code never looks up the full target.',
      scene: {
        kind: 'grid',
        headline: 'Bag on top, target and try below',
        rowLabels: ['ant', 'act', 'tack', 'word', 'try'],
        colLabels: cols,
        cells: [ant, act, tack, tack, tack],
        gaps: { rows: [2] },
        frames: [
          {
            hint: 'Target tack: switches a, c, k, t are on.',
            marks: [{ r: 3, c: 0, c2: 5, tone: 'orange', style: 'fill' }],
            board: [{ label: 'target', value: 'tack', tone: 'orange' }],
          },
          {
            hint: 'Switch t off: a c k. No word in the bag looks like that.',
            values: [ant, act, tack, tack, off(tack, 5)],
            fresh: true,
            marks: [{ r: 4, c: 5, tone: 'red', style: 'ring' }],
            board: [
              { label: 'off', value: 't', tone: 'red' },
              { label: 'left', value: 'a c k' },
              { label: 'in bag?', value: 'no' },
            ],
          },
          {
            hint: 'Switch a off instead: c k t. Not in the bag.',
            values: [ant, act, tack, tack, off(tack, 0)],
            fresh: true,
            marks: [{ r: 4, c: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'off', value: 'a', tone: 'red' },
              { label: 'left', value: 'c k t' },
              { label: 'in bag?', value: 'no' },
            ],
          },
          {
            hint: 'Switch c off: a k t. Not in the bag.',
            values: [ant, act, tack, tack, off(tack, 1)],
            fresh: true,
            marks: [{ r: 4, c: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'off', value: 'c', tone: 'red' },
              { label: 'left', value: 'a k t' },
              { label: 'in bag?', value: 'no' },
            ],
          },
          {
            hint: 'Switch k off: a c t. That is act, in the bag! act + k = tack. Count 1.',
            values: [ant, act, tack, tack, off(tack, 3)],
            fresh: true,
            marks: [
              { r: 4, c: 3, tone: 'red', style: 'ring' },
              { r: 4, c: 0, c2: 5, tone: 'green', style: 'fill' },
              { r: 1, c: 0, c2: 5, tone: 'green', style: 'fill' },
            ],
            arrows: [{ from: [4, 0], to: [1, 0], tone: 'green', label: 'same!' }],
            board: [
              { label: 'off', value: 'k', tone: 'red' },
              { label: 'left', value: 'a c t', tone: 'green' },
              { label: 'count', value: '1', tone: 'green' },
            ],
            say: { text: 'found one: stop trying tack', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'act-acti',
      label: 'Targets act, acti',
      title: 'One miss, one hit',
      tone: 'purple',
      body: [
        'Target **act** has three switches on. Flip any one off and only two are left, but every word in your bag has at least three. No hit.',
        'Target **acti** has four. Switching off a, c or t misses, but switching off [[green|i]] leaves a c t again: act + i = acti.',
      ],
      note: 'act is in your bag, but you cannot make act from it: you would have to add a tile.',
      scene: {
        kind: 'grid',
        headline: 'Same bag, two more targets',
        rowLabels: ['ant', 'act', 'tack', 'word', 'try'],
        colLabels: cols,
        cells: [ant, act, tack, act, act],
        gaps: { rows: [2] },
        frames: [
          {
            hint: 'Target act: switches a, c, t.',
            marks: [{ r: 3, c: 0, c2: 5, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'target', value: 'act', tone: 'orange' },
              { label: 'count', value: '1' },
            ],
          },
          {
            hint: 'Switch a off: c t. Not in the bag.',
            values: [ant, act, tack, act, off(act, 0)],
            fresh: true,
            marks: [{ r: 4, c: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'off', value: 'a', tone: 'red' },
              { label: 'left', value: 'c t' },
              { label: 'in bag?', value: 'no' },
            ],
          },
          {
            hint: 'Switch c off: a t. Not in the bag.',
            values: [ant, act, tack, act, off(act, 1)],
            fresh: true,
            marks: [{ r: 4, c: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'off', value: 'c', tone: 'red' },
              { label: 'left', value: 'a t' },
              { label: 'in bag?', value: 'no' },
            ],
          },
          {
            hint: 'Switch t off: a c. Not in the bag. act cannot be made. Count stays 1.',
            values: [ant, act, tack, act, off(act, 5)],
            fresh: true,
            marks: [
              { r: 4, c: 5, tone: 'red', style: 'ring' },
              { r: 3, c: 0, c2: 5, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'off', value: 't', tone: 'red' },
              { label: 'left', value: 'a c' },
              { label: 'count', value: '1' },
            ],
            say: { text: 'act: no hit', tone: 'faint' },
          },
          {
            hint: 'Target acti: switches a, c, i, t.',
            values: [ant, act, tack, acti, acti],
            fresh: true,
            marks: [{ r: 3, c: 0, c2: 5, tone: 'orange', style: 'fill' }],
            board: [
              { label: 'target', value: 'acti', tone: 'orange' },
              { label: 'count', value: '1' },
            ],
          },
          {
            hint: 'Switch a off: c i t. Not in the bag.',
            values: [ant, act, tack, acti, off(acti, 0)],
            fresh: true,
            marks: [{ r: 4, c: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'off', value: 'a', tone: 'red' },
              { label: 'left', value: 'c i t' },
              { label: 'in bag?', value: 'no' },
            ],
          },
          {
            hint: 'Switch c off: a i t. Not in the bag.',
            values: [ant, act, tack, acti, off(acti, 1)],
            fresh: true,
            marks: [{ r: 4, c: 1, tone: 'red', style: 'ring' }],
            board: [
              { label: 'off', value: 'c', tone: 'red' },
              { label: 'left', value: 'a i t' },
              { label: 'in bag?', value: 'no' },
            ],
          },
          {
            hint: 'Switch t off: a c i. Not in the bag.',
            values: [ant, act, tack, acti, off(acti, 5)],
            fresh: true,
            marks: [{ r: 4, c: 5, tone: 'red', style: 'ring' }],
            board: [
              { label: 'off', value: 't', tone: 'red' },
              { label: 'left', value: 'a c i' },
              { label: 'in bag?', value: 'no' },
            ],
          },
          {
            hint: 'Switch i off: a c t. That is act, in the bag! act + i = acti. Count 2.',
            values: [ant, act, tack, acti, off(acti, 2)],
            fresh: true,
            marks: [
              { r: 4, c: 2, tone: 'red', style: 'ring' },
              { r: 4, c: 0, c2: 5, tone: 'green', style: 'fill' },
              { r: 1, c: 0, c2: 5, tone: 'green', style: 'fill' },
            ],
            arrows: [{ from: [4, 0], to: [1, 0], tone: 'green', label: 'same!' }],
            board: [
              { label: 'off', value: 'i', tone: 'red' },
              { label: 'left', value: 'a c t', tone: 'green' },
              { label: 'count', value: '2', tone: 'green' },
            ],
            say: { text: 'found the second one', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Two targets are one move away',
      tone: 'pink',
      body: [
        '**tack** comes from act plus a k. **acti** comes from act plus an i. **act** cannot be made: every word you own already has at least three tiles.',
        'So the answer is [[green|2]].',
      ],
      note: 'Answer: 2.',
      scene: {
        kind: 'array',
        headline: 'Which word, plus which tile?',
        showIndex: false,
        rows: [
          { label: 'target', values: ['tack', 'act', 'acti'] },
          { label: 'from', values: ['act', '—', 'act'] },
          { label: 'add', values: ['+k', '—', '+i'] },
        ],
        frames: [
          {
            hint: 'tack = act + k. acti = act + i. act has no word one tile smaller.',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 1, tone: 'faint', style: 'cross' },
              { row: 0, from: 2, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'answer', value: '2', tone: 'green' }],
            say: { text: 'one move each: add a tile, shuffle ✓', tone: 'green' },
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
        'toBitmask turns a word into its row of switches. set is the bag. The inner loop flips one switch off at a time with ^ and looks in the bag.',
      ],
      note: 'mask ^ (1 << x) flips switch x. The letter is in the word, so its switch was on: the flip turns it off.',
      scene: {
        kind: 'code',
        code: "func wordCount(startWords []string, targetWords []string) int {\n\ttoBitmask := func(w string) int {\n\t\tmask := 0\n\t\tfor _, c := range w {\n\t\t\tmask |= 1 << (c - 'a')\n\t\t}\n\t\treturn mask\n\t}\n\tset := map[int]bool{}\n\tfor _, w := range startWords {\n\t\tset[toBitmask(w)] = true\n\t}\n\tcnt := 0\n\tfor _, w := range targetWords {\n\t\tmask := toBitmask(w)\n\t\tfor _, c := range w {\n\t\t\tif set[mask^(1<<(c-'a'))] {\n\t\t\t\tcnt++\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t}\n\treturn cnt\n}\n",
        notes: [
          {
            match: 'toBitmask := func(w string) int {',
            note: 'turn a word into a row of switches',
            tone: 'orange',
            role: 'setup',
            why: 'Tile order never matters and no letter repeats, so one number of [[orange|on/off switches]] holds everything a word is.',
          },
          {
            match: 'mask := 0',
            note: 'all 26 switches start off',
            tone: 'orange',
            role: 'setup',
            why: 'An empty row of switches is the number 0; each letter of the word will flip one switch on.',
          },
          {
            match: 'for _, c := range w {',
            note: 'visit each tile of the word',
            tone: 'orange',
            role: 'loop',
            why: 'Every tile the word has must light its own switch, so we touch each letter once.',
          },
          {
            match: "mask |= 1 << (c - 'a')",
            note: 'switch this letter on',
            tone: 'orange',
            role: 'update',
            why: "1 << (c - 'a') is the switch for letter c (a is switch 0); |= turns it on and leaves the others alone.",
          },
          {
            match: 'return mask',
            note: 'the word as one number',
            tone: 'orange',
            role: 'result',
            why: 'act becomes switches a, c, t: the number 524293. Two words with the same tiles get the same number.',
          },
          {
            match: 'set := map[int]bool{}',
            note: 'the bag of your words’ numbers',
            tone: 'blue',
            role: 'setup',
            why: 'A map answers "do I own this word?" in one step, instead of comparing against every word you own.',
          },
          {
            match: 'for _, w := range startWords {',
            note: 'go through the words you own',
            tone: 'blue',
            role: 'loop',
            why: 'Each of ant, act, tack must be in the [[blue|bag]] before any target asks about it.',
          },
          {
            match: 'set[toBitmask(w)] = true',
            note: 'drop each word’s number in the bag',
            tone: 'blue',
            role: 'store',
            why: 'We store the switch number, not the spelling, so a shuffled word still finds its match.',
          },
          {
            match: 'cnt := 0',
            note: 'no targets made yet',
            tone: 'pink',
            role: 'setup',
            why: 'cnt counts targets that one move can build; it ends at 2 for tack and acti.',
          },
          {
            match: 'for _, w := range targetWords {',
            note: 'try each target: tack, act, acti',
            tone: 'green',
            role: 'loop',
            why: 'Each target is checked on its own; the answer is how many of them pass.',
          },
          {
            match: 'mask := toBitmask(w)',
            note: 'the target’s switches',
            tone: 'orange',
            role: 'setup',
            why: 'We flip switches on this number to undo the one tile a move would have added.',
          },
          {
            match: 'for _, c := range w {',
            note: 'try each tile as the added one',
            tone: 'green',
            role: 'loop',
            why: 'The added tile could be any letter of the target, so we try removing each in turn: at most 26 tries.',
          },
          {
            match: "if set[mask^(1<<(c-'a'))] {",
            note: 'switch it off: is the rest in the bag?',
            tone: 'green',
            role: 'lookup',
            why: "^ flips c's switch off (it was on). If the rest is a word you own, adding c builds this target, like act + k = tack.",
          },
          {
            match: 'cnt++',
            note: 'one more target you can make',
            tone: 'pink',
            role: 'update',
            why: 'A hit means this target is one move away, so it counts toward the [[pink|answer]].',
          },
          {
            match: 'break',
            note: 'one hit is enough for this target',
            tone: 'pink',
            role: 'guard',
            why: 'tack counts once even if two different tiles worked, so we stop at the first hit.',
          },
          {
            match: 'return cnt',
            note: 'targets made: 2',
            tone: 'pink',
            role: 'result',
            why: 'tack (act + k) and acti (act + i) passed; act did not, so 2 comes back.',
          },
        ],
        cost: {
          time: 'each tile is looked at a few times → O(total letters)',
          space: 'one number per start word in the bag → O(start words)',
        },
      },
    },
  ],
};

export default spec;
