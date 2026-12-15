import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: maxVal = 9, blocked = [2, 5, 5, 7, 12], seed = 2 → 3.
 * Instrumented run of variants/blacklist-remapping.go (the Python port agrees):
 *   blockedSet = {2, 5, 7} (12 is outside 0..9, the second 5 is a repeat), available = 7
 *   remap, nextFree from 7: 0 free, 1 free, 2 banned → 7 banned, nextFree 8 → remap 2 → 8,
 *   nextFree 9; 3 free, 4 free, 5 banned → 9 free → remap 5 → 9, nextFree 10; 6 free.
 *   remap = {2 → 8, 5 → 9}
 *   threshold = 2^64 % 7 = 2; seed 2 stirs once: state = 14170967488582549417 ≥ 2,
 *   state % 7 = 3 → not in remap → return 3.
 * Rolls that hit a ban (run): seed 1 → state % 7 = 5 → 9; seed 5 → state % 7 = 2 → 8.
 * Other seeds (run): seed 3 → 6, seed 4 → 4, seed 0 → 0.
 * This generator is not math/rand, so seed 2 gives 3 here where the main way gives 6.
 * Seeds 1..700 (run): 0:98 1:100 3:102 4:101 6:98 8:101 9:100.
 * Edge case run: maxVal = 2, blocked = [0, 1, 2] → available 0 → −1.
 */

const shelf = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const blockedMarks = [
  { from: 2, tone: 'red' as const, style: 'cross' as const },
  { from: 5, tone: 'red' as const, style: 'cross' as const },
  { from: 7, tone: 'red' as const, style: 'cross' as const },
];

const spec: ScribbleSpec = {
  itemId: 'prep-math-random-number-not-in-array',
  solution: {
    approachId: 'blacklist-remapping',
    label: 'Blacklist remapping',
    file: 'variants/blacklist-remapping.go',
  },
  title: 'Random number by remapping the bans',
  kicker: 'Give every banned ticket a stand-in, then one fair roll needs no walking',
  steps: [
    {
      id: 'story',
      label: 'The raffle',
      title: 'Pick a ticket nobody banned',
      tone: 'teal',
      body: [
        'A raffle has tickets numbered **0 to 9**. Some numbers are [[red|banned]]: 2, 5, 5, 7 and 12. (12 is not even a ticket, and 5 is banned twice.)',
        'Pick one of the allowed tickets at random, fairly: each must have the same chance. If every ticket is banned, say **−1**.',
      ],
      note: 'The dice are "seeded": seed 2 always rolls the same way, so we can draw one run. Other seeds give other picks.',
      scene: {
        kind: 'story',
        headline: 'A fair pick from the allowed tickets',
        props: [
          { icon: 'ticket', label: 'Tickets', sub: '0 … 9', tone: 'orange', badge: '10' },
          { icon: 'lock', label: 'Banned', sub: '2, 5, 5, 7, 12', tone: 'red' },
          { icon: 'dice', label: 'Fair pick', sub: 'seed = 2', tone: 'green' },
        ],
        arrows: [
          { from: 0, to: 2, label: 'pick one', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'never these', tone: 'red', dashed: true },
        ],
        footer: 'This time: give each banned ticket a stand-in, then roll.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Walk to a place, or remap the bans?',
      tone: 'pink',
      body: [
        'The main way rolls a place k among the allowed tickets, then walks the tickets counting k down.',
        'This way rolls a ticket number from 0 to 6 straight away. Banned tickets in that range get a [[green|stand-in]] from the top tickets, written in a small remap table, so a roll never needs a walk.',
      ],
      note: 'Building the table looks at every ticket below 7, and this code rebuilds it on every call, so one call is still O(M + B), like the main way.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to pick fairly',
        cards: [
          {
            title: 'Walk to place',
            lines: ['roll a place k: 0 … 6', 'walk, skipping bans', 'the main way'],
            value: 'O(M + B)',
            tone: 'blue',
            icon: 'ticket',
          },
          {
            title: 'Remap the bans',
            lines: ['roll a ticket 0 … 6', 'banned? use its stand-in', 'stand-ins from 7 … 9'],
            value: 'O(M + B)',
            tone: 'green',
            icon: 'map',
            wins: true,
          },
        ],
        footer: 'M = maxVal + 1 tickets, B = bans. Here we follow the remap.',
      },
    },
    {
      id: 'zones',
      label: 'Two zones',
      title: 'Split the tickets at 7',
      tone: 'purple',
      body: [
        'Only bans inside 0 to 9 count, and a repeat bans nothing new: the ban set is {2, 5, 7}, so **7** tickets are allowed. The roll will be a number from 0 to 6, the [[blue|low zone]].',
        'Two low tickets, 2 and 5, are banned. The high zone 7 to 9 has exactly [[green|two allowed tickets]], 8 and 9, that a roll can never reach. Pair them up!',
      ],
      note: 'Always the same count: as many bans in the low zone as allowed tickets in the high zone.',
      scene: {
        kind: 'array',
        headline: 'Low zone 0 … 6, high zone 7 … 9',
        rows: [{ label: 'tickets', values: shelf }],
        frames: [
          {
            hint: '10 tickets, 3 real bans: 7 allowed. The low zone is tickets 0 to 6.',
            marks: [
              { from: 0, to: 6, tone: 'blue', style: 'bracket' },
              { from: 7, to: 9, tone: 'faint', style: 'bracket' },
            ],
            board: [
              { label: 'ban set', value: '{2, 5, 7}', tone: 'red' },
              { label: 'available', value: '10 − 3 = 7', tone: 'green' },
            ],
          },
          {
            hint: 'Banned in the low zone: 2 and 5. Allowed in the high zone: 8 and 9.',
            marks: [
              { from: 0, to: 6, tone: 'blue', style: 'bracket' },
              ...blockedMarks,
              { from: 8, to: 9, tone: 'green', style: 'ring' },
            ],
            say: { text: 'two holes below, two spare tickets above', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'build',
      label: 'Build the table',
      title: 'Give each low ban a stand-in',
      tone: 'blue',
      body: [
        '**value** walks the low zone 0 to 6. **nextFree** starts at 7, the first high ticket, and points at the next stand-in to hand out.',
        'When value is banned, nextFree first steps over any banned high ticket, then becomes that ban’s stand-in and moves on by one.',
      ],
      note: 'The table only lists the banned low tickets. Allowed ones stand for themselves.',
      scene: {
        kind: 'array',
        headline: 'value walks 0 … 6, nextFree hands out 7 … 9',
        rows: [{ label: 'tickets', values: shelf }],
        frames: [
          {
            hint: 'nextFree starts at 7. value starts at 0. The table is empty.',
            pointers: [
              { at: 0, label: 'value', tone: 'blue' },
              { at: 7, label: 'next', tone: 'green' },
            ],
            marks: blockedMarks,
            board: [{ label: 'remap', value: '{ }' }],
          },
          {
            hint: 'Tickets 0 and 1 are allowed: nothing to remap.',
            pointers: [
              { at: 1, label: 'value', tone: 'blue' },
              { at: 7, label: 'next', tone: 'green' },
            ],
            marks: [...blockedMarks, { from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [{ label: 'remap', value: '{ }' }],
          },
          {
            hint: 'Ticket 2 is banned. nextFree 7 is banned too, so it steps on to 8.',
            pointers: [
              { at: 2, label: 'value', tone: 'red' },
              { at: 8, label: 'next', tone: 'green' },
            ],
            marks: [...blockedMarks, { from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [{ label: 'remap', value: '{ }' }],
          },
          {
            hint: 'Stand-in for 2: ticket 8. nextFree moves on to 9.',
            pointers: [
              { at: 2, label: 'value', tone: 'red' },
              { at: 9, label: 'next', tone: 'green' },
            ],
            hops: [{ from: 2, to: 8, tone: 'green' }],
            marks: [
              ...blockedMarks,
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 8, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'remap', value: '{2 → 8}', tone: 'green' }],
          },
          {
            hint: 'Tickets 3 and 4 are allowed: skip them.',
            pointers: [
              { at: 4, label: 'value', tone: 'blue' },
              { at: 9, label: 'next', tone: 'green' },
            ],
            marks: [
              ...blockedMarks,
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
            ],
            board: [{ label: 'remap', value: '{2 → 8}', tone: 'green' }],
          },
          {
            hint: 'Ticket 5 is banned. nextFree 9 is allowed: it is 5’s stand-in. nextFree → 10.',
            pointers: [
              { at: 5, label: 'value', tone: 'red' },
              { at: 10, label: 'next', tone: 'green' },
            ],
            hops: [{ from: 5, to: 9, tone: 'green' }],
            marks: [
              ...blockedMarks,
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 9, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'remap', value: '{2 → 8, 5 → 9}', tone: 'green' }],
          },
          {
            hint: 'Ticket 6 is allowed. The low zone is done: the table is 2 → 8 and 5 → 9.',
            pointers: [{ at: 6, label: 'value', tone: 'blue' }],
            hops: [
              { from: 2, to: 8, tone: 'green' },
              { from: 5, to: 9, tone: 'green' },
            ],
            marks: [
              ...blockedMarks,
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'blue', style: 'fill' },
              { from: 8, to: 9, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'remap', value: '{2 → 8, 5 → 9}', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'roll',
      label: 'Roll with seed 2',
      title: 'Roll a ticket from 0 to 6',
      tone: 'orange',
      body: [
        'The roll uses a home-made 64-bit recipe: the state starts as the seed, and each stir is state × a + c. States below 2^64 % 7 = [[red|2]] would be unfair, so they get stirred again.',
        'Seed 2 stirs once to 14170967488582549417. Its remainder by 7 is [[orange|3]], and 3 is not in the table: the answer is ticket 3.',
      ],
      note: 'This is not Go’s math/rand, so seed 2 lands on 3 here, while the main way’s seed 2 lands on 6.',
      scene: {
        kind: 'array',
        headline: 'pick = a fair roll from 0 to 6',
        rows: [{ label: 'tickets', values: shelf }],
        frames: [
          {
            hint: '7 allowed tickets, so roll from 0 to 6. States 0 and 1 would be re-stirred.',
            marks: [...blockedMarks, { from: 0, to: 6, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'span', value: '7' },
              { label: 'threshold', value: '2^64 % 7 = 2', tone: 'red' },
            ],
          },
          {
            hint: 'One stir from seed 2. The state is at least 2, so it is kept.',
            marks: [...blockedMarks, { from: 0, to: 6, tone: 'orange', style: 'bracket' }],
            board: [
              { label: 'seed', value: '2' },
              { label: 'state', value: '14170967488582549417' },
            ],
          },
          {
            hint: 'state % 7 = 3. Ticket 3 is not in the remap table, so it is the pick.',
            pointers: [{ at: 3, label: 'pick', tone: 'green' }],
            marks: [...blockedMarks, { from: 3, tone: 'green', style: 'done' }],
            board: [
              { label: 'pick', value: '3' },
              { label: 'in remap?', value: 'no', tone: 'green' },
              { label: 'answer', value: '3', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'stand-ins',
      label: 'Landing on a ban',
      title: 'When the roll lands on a ban',
      tone: 'green',
      body: [
        'Seed 2 was lucky: no ban. With [[orange|seed 1]] the roll is 5, which is banned, so the table hands out its stand-in **9**. With seed 5 the roll is 2, so ticket **8**.',
        'Every roll 0 to 6 leads to a different allowed ticket, so each allowed ticket keeps a fair 1-in-7 chance.',
      ],
      note: 'Real runs, seeds 1 to 700: tickets 0, 1, 3, 4, 6, 8, 9 came up 98, 100, 102, 101, 98, 101, 100 times.',
      scene: {
        kind: 'array',
        headline: 'Each roll and the ticket it gives',
        showIndex: false,
        rows: [
          { label: 'roll', values: [0, 1, 2, 3, 4, 5, 6] },
          { label: 'ticket', values: [0, 1, 8, 3, 4, 9, 6] },
        ],
        frames: [
          {
            hint: 'Seed 1 rolls 5. 5 is banned, so the table gives ticket 9 instead.',
            links: [{ from: [0, 5], to: [1, 5], tone: 'orange', label: 'seed 1' }],
            marks: [
              { row: 0, from: 5, tone: 'red', style: 'cross' },
              { row: 1, from: 5, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'seed 1', value: 'roll 5 → 9', tone: 'green' }],
          },
          {
            hint: 'Seed 5 rolls 2. 2 is banned, so the table gives ticket 8 instead.',
            links: [{ from: [0, 2], to: [1, 2], tone: 'orange', label: 'seed 5' }],
            marks: [
              { row: 0, from: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            board: [{ label: 'seed 5', value: 'roll 2 → 8', tone: 'green' }],
          },
          {
            hint: 'Seven rolls, seven different allowed tickets. No ticket is ever 2, 5 or 7.',
            marks: [
              { row: 1, from: 0, to: 6, tone: 'green', style: 'done' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
              { row: 0, from: 5, tone: 'faint', style: 'cross' },
            ],
            say: { text: 'each allowed ticket: 1 chance in 7', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Seed 2 picks ticket 3',
      tone: 'pink',
      body: [
        'With seed 2 the answer is [[pink|3]]. It is never 2, 5 or 7: banned low rolls are swapped for 8 and 9, and 7 is never handed out.',
        'Other seeds roll other tickets, each allowed one with chance 1 in 7.',
      ],
      note: 'Answer for seed 2: 3. (Seed 1 → 9, seed 3 → 6, seed 5 → 8, from real runs.)',
      scene: {
        kind: 'array',
        headline: 'Where different seeds land',
        rows: [{ label: 'tickets', values: shelf }],
        frames: [
          {
            hint: 'Seed 2: roll 3, ticket 3.',
            marks: [...blockedMarks, { from: 3, tone: 'pink', style: 'done' }],
            board: [{ label: 'seed 2', value: '3', tone: 'pink' }],
          },
          {
            hint: 'Other seeds, run: seed 1 lands on 9, seed 3 on 6, seed 5 on 8.',
            marks: [
              ...blockedMarks,
              { from: 9, tone: 'blue', style: 'ring' },
              { from: 6, tone: 'purple', style: 'ring' },
              { from: 8, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'seed 1', value: '9', tone: 'blue' },
              { label: 'seed 3', value: '6', tone: 'purple' },
              { label: 'seed 5', value: '8', tone: 'orange' },
            ],
            say: { text: 'never a banned ticket, whatever the seed', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Every ticket banned',
      title: 'Nothing left to pick',
      tone: 'yellow',
      body: [
        'If every ticket is banned, available is 0. There is nothing to roll, so the answer is [[yellow|−1]] before any table is built.',
        'A negative maxVal means there are no tickets at all: also −1, checked first of all.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Edge cases',
        cards: [
          {
            title: 'All banned',
            lines: ['maxVal 2, bans 0, 1, 2', 'available = 3 − 3 = 0', 'return before rolling'],
            value: '−1',
            tone: 'yellow',
            icon: 'lock',
          },
          {
            title: 'Odd bans',
            lines: ['12 or −3: not a ticket', 'repeat 5: counted once', 'they ban nothing more'],
            value: 'ignored',
            tone: 'teal',
            icon: 'ticket',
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
        'Build the real ban set and count the allowed tickets. Then build the remap table over the low zone, roll one fair number, and swap it for its stand-in if it is banned.',
      ],
      note: 'unbiasedBlacklistOffset is the same seeded recipe as in Random number.',
      scene: {
        kind: 'code',
        code: 'package main\n\nfunc randomNumberNotInArray(maxVal int, blocked []int, seed int64) int {\n\tif maxVal < 0 {\n\t\treturn -1\n\t}\n\tblockedSet := make(map[int]bool, len(blocked))\n\tfor _, value := range blocked {\n\t\tif value >= 0 && value <= maxVal {\n\t\t\tblockedSet[value] = true\n\t\t}\n\t}\n\tavailable := maxVal + 1 - len(blockedSet)\n\tif available <= 0 {\n\t\treturn -1\n\t}\n\tremap := make(map[int]int)\n\tnextFree := available\n\tfor value := 0; value < available; value++ {\n\t\tif !blockedSet[value] {\n\t\t\tcontinue\n\t\t}\n\t\tfor blockedSet[nextFree] {\n\t\t\tnextFree++\n\t\t}\n\t\tremap[value] = nextFree\n\t\tnextFree++\n\t}\n\tpick := int(unbiasedBlacklistOffset(seed, uint64(available)))\n\tif mapped, exists := remap[pick]; exists {\n\t\treturn mapped\n\t}\n\treturn pick\n}\n\nfunc unbiasedBlacklistOffset(seed int64, span uint64) uint64 {\n\tstate := uint64(seed)\n\tthreshold := (uint64(0) - span) % span\n\tfor {\n\t\tstate = state*6364136223846793005 + 1442695040888963407\n\t\tif state >= threshold {\n\t\t\treturn state % span\n\t\t}\n\t}\n}',
        notes: [
          {
            match: 'if maxVal < 0',
            note: 'no tickets at all: −1',
            tone: 'yellow',
            role: 'guard',
            why: 'Tickets run 0 to maxVal, so a negative maxVal leaves nothing to pick.',
          },
          {
            match: 'return -1',
            note: 'nothing to pick',
            tone: 'yellow',
            role: 'result',
            why: 'The problem’s answer when no ticket can be drawn.',
          },
          {
            match: 'blockedSet := make(map[int]bool, len(blocked))',
            note: 'the bans, each counted once',
            tone: 'purple',
            role: 'setup',
            why: 'A set drops the repeat 5, so the count of real bans is right: {2, 5, 7}.',
          },
          {
            match: 'for _, value := range blocked',
            note: 'look at every ban',
            tone: 'purple',
            role: 'loop',
            why: 'Every ban must be filed before tickets can be split.',
          },
          {
            match: 'if value >= 0 && value <= maxVal',
            note: 'only real tickets can be banned',
            tone: 'purple',
            role: 'guard',
            why: '12 is not a ticket in 0 … 9, so banning it changes nothing.',
          },
          {
            match: 'blockedSet[value] = true',
            note: 'file the ban',
            tone: 'purple',
            role: 'store',
            why: 'Later checks ask “is this ticket banned?” in one lookup.',
          },
          {
            match: 'available := maxVal + 1 - len(blockedSet)',
            note: '10 − 3 = 7 allowed',
            tone: 'green',
            role: 'setup',
            why: 'A fair roll from 0 to 6 needs to know how many tickets are allowed.',
          },
          {
            match: 'if available <= 0',
            note: 'all banned: −1',
            tone: 'yellow',
            role: 'guard',
            why: 'If every ticket is banned, nothing can be picked, and a roll over 0 would divide by zero.',
          },
          {
            match: 'return -1',
            note: 'every ticket is banned',
            tone: 'yellow',
            role: 'result',
            why: 'maxVal = 2 with bans [0, 1, 2] lands here.',
          },
          {
            match: 'remap := make(map[int]int)',
            note: 'stand-in table for low bans',
            tone: 'green',
            role: 'setup',
            why: 'Only banned low tickets get a line; allowed ones stand for themselves.',
          },
          {
            match: 'nextFree := available',
            note: 'stand-ins start at ticket 7',
            tone: 'teal',
            role: 'setup',
            why: 'Tickets 7 … 9 are outside the roll, so the allowed ones there can stand in.',
          },
          {
            match: 'for value := 0; value < available; value++',
            note: 'walk the low zone 0 … 6',
            tone: 'blue',
            role: 'loop',
            why: 'The roll lands on 0 … 6, so only bans there need a stand-in; this walk costs O(M) per call.',
          },
          {
            match: 'if !blockedSet[value]',
            note: 'allowed? it stands for itself',
            tone: 'blue',
            role: 'lookup',
            why: '0, 1, 3, 4, 6 need no line in the table.',
          },
          {
            match: 'continue',
            note: 'no stand-in needed',
            tone: 'blue',
            role: 'guard',
            why: 'Moves on to the next low ticket.',
          },
          {
            match: 'for blockedSet[nextFree]',
            note: 'step over banned high tickets',
            tone: 'red',
            role: 'loop',
            why: '7 is banned too, so 2’s stand-in is 8.',
          },
          {
            match: 'nextFree++',
            note: 'try the next high ticket',
            tone: 'red',
            role: 'move',
            why: 'Skips 7.',
          },
          {
            match: 'remap[value] = nextFree',
            note: 'banned low ticket → its stand-in',
            tone: 'green',
            role: 'store',
            why: '2 → 8 and 5 → 9: each low ban gets one allowed high ticket, so every allowed ticket has one way in.',
          },
          {
            match: 'nextFree++',
            note: 'that stand-in is taken',
            tone: 'teal',
            role: 'move',
            why: 'The next low ban needs a different stand-in.',
          },
          {
            match: 'pick := int(unbiasedBlacklistOffset(seed, uint64(available)))',
            note: 'one fair roll from 0 to 6',
            tone: 'orange',
            role: 'recurse',
            why: 'One roll is always enough, with no re-rolls for bans: seed 2 lands on 3.',
          },
          {
            match: 'if mapped, exists := remap[pick]; exists',
            note: 'landed on a ban? give the stand-in',
            tone: 'green',
            role: 'lookup',
            why: 'Seed 1 rolls 5, a ban, so the table answers 9.',
          },
          {
            match: 'return mapped',
            note: 'the stand-in ticket',
            tone: 'green',
            role: 'result',
            why: 'An allowed ticket from the high zone.',
          },
          {
            match: 'return pick',
            note: 'an allowed ticket: 3',
            tone: 'green',
            role: 'result',
            why: '3 is not banned, so it is the answer itself.',
          },
          {
            match: 'state := uint64(seed)',
            note: 'the dice start at the seed',
            tone: 'orange',
            role: 'setup',
            why: 'The same seed always gives the same roll, so runs can be checked.',
          },
          {
            match: 'threshold := (uint64(0) - span) % span',
            note: 'unfair low states get stirred again',
            tone: 'red',
            role: 'setup',
            why: '2^64 % 7 = 2: states 0 and 1 would make some tickets a little likelier, so they are thrown away.',
          },
          {
            match: 'for {',
            note: 'stir until the state is fair',
            tone: 'orange',
            role: 'loop',
            why: 'Almost always one stir; a second is needed only for the 2 unfair states out of 2^64.',
          },
          {
            match: 'state = state*6364136223846793005 + 1442695040888963407',
            note: 'one stir: × a + c, keep 64 bits',
            tone: 'orange',
            role: 'update',
            why: 'uint64 wraps by itself, and these a and c visit every 64-bit value before repeating.',
          },
          {
            match: 'if state >= threshold',
            note: 'a fair state? keep it',
            tone: 'green',
            role: 'compare',
            why: 'Above the threshold, every remainder 0 … 6 comes up equally often.',
          },
          {
            match: 'return state % span',
            note: 'its remainder is the roll',
            tone: 'green',
            role: 'result',
            why: 'state % 7 = 3 for seed 2.',
          },
        ],
        cost: {
          time: 'one pass over bans + the low zone → O(M + B) expected',
          space: 'the ban set and the remap table → O(B)',
        },
      },
    },
  ],
};

export default spec;
