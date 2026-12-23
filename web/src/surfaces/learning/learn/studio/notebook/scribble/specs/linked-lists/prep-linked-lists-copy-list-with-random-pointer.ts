import type { ScribbleSpec } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-linked-lists-copy-list-with-random-pointer/stepsPart2';
import {
  cut,
  drawn,
  next,
  origNext,
  origRandoms,
  rand,
  woven,
} from './_parts/prep-linked-lists-copy-list-with-random-pointer/stepsShared';

/*
 * Example: values 7 → 13 → 11 → 10, random = [2, 0, ∅, 1]
 *   (7 → 11, 13 → 7, 11 → nil, 10 → 13).
 * Instrumented catalog solution:
 *   weave:    7 → 7' → 13 · 13 → 13' → 11 · 11 → 11' → 10 · 10 → 10' → nil
 *             chain 7 7' 13 13' 11 11' 10 10'
 *   randoms:  7'.random = 7.random.next = 11' · 13'.random = 7' · 11 has nil → skip
 *             · 10'.random = 13'
 *   unweave:  tail 7', 7 → 13 · tail 13', 13 → 11 · tail 11', 11 → 10 · tail 10', 10 → nil
 *             (each copy's next is fixed one turn later, when tail.Next = cur.Next)
 *   result:   originals 7 13 11 10 with randoms 11 7 nil 13 (unchanged);
 *             copies 7' → 13' → 11' → 10', randoms 11' 7' nil 13'.
 *
 * Layout: originals zig-zag on top, copies zig-zag below, so no arrow passes
 * through a node. Solid arrows are next, dashed ones are random. Every arrow
 * is hidden and drawn per frame (the `drawn` helper declares a scene's arrows).
 */

const copies = ["7'", "13'", "11'", "10'"];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-copy-list-with-random-pointer',
  title: 'How Copy List with Random Pointer works',
  kicker: 'Copy notes with secret arrows by tucking each copy behind its original',
  steps: [
    {
      id: 'story',
      label: 'The secret arrows',
      title: 'Copy notes that carry two arrows',
      tone: 'teal',
      body: [
        'Four notes form a chain: 7 → 13 → 11 → 10. Each note also has a **secret arrow** to any note (or to nothing). 7’s secret arrow points at 11, 13’s at 7, 10’s at 13; 11 has none.',
        'Make a [[teal|brand-new set]] of four notes with the same numbers, the same chain and the same secret arrows — and no arrow may point at an old note.',
      ],
      note: 'The chain arrow is next. The secret arrow is random. A copy that shares no old node is a **deep copy**.',
      scene: {
        kind: 'story',
        headline: 'Copy the chain and every secret arrow',
        props: [
          { icon: 'scroll', label: 'Old notes', sub: '7 13 11 10', tone: 'teal', badge: '4' },
          { icon: 'chain', label: 'Chain arrows', sub: 'note → next note', tone: 'blue' },
          { icon: 'key', label: 'Secret arrows', sub: 'note → any note', tone: 'purple' },
          { icon: 'scroll', label: 'New notes', sub: 'same arrows', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint' },
          { from: 0, to: 2, tone: 'faint' },
          { from: 2, to: 3, label: 'copy', tone: 'pink', dashed: true },
        ],
        footer: 'New notes may only point at new notes.',
      },
    },
    {
      id: 'two-ways',
      label: 'Map or weave?',
      title: 'Where is the copy of note 11?',
      tone: 'blue',
      body: [
        'Copying 7 is easy, but its secret arrow points at 11 — and we need the **copy** of 11. How do we find it?',
        'One way: an address book from each old note to its copy. That book has one line per note. The trick here needs [[green|no book]]: put each copy right **behind** its original, so the copy of X is always X.next.',
      ],
      note: 'The address book is a hash map: O(n) extra memory. Weaving uses only a few fingers.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find a note’s copy',
        cards: [
          {
            title: 'Address book',
            lines: ['old note → its copy', 'look up the copy of 11', 'one line per note'],
            value: '4 lines',
            tone: 'orange',
            icon: 'book',
          },
          {
            title: 'Weave copies in',
            lines: ['7 → 7′ → 13 → 13′ …', 'copy of X is X.next', 'no book at all'],
            value: '0 lines',
            tone: 'green',
            icon: 'chain',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'The woven chain',
      title: 'Each copy sits right behind its original',
      tone: 'orange',
      body: [
        'Picture the chain with copies woven in: 7, 7′, 13, 13′, 11, 11′, 10, 10′.',
        'Now 7’s secret arrow leads to 11, and one step **next** from 11 is 11′. So the copy’s secret arrow is [[pink|7.random.next]] — found without any book.',
      ],
      note: 'Three passes: weave the copies in, set their secret arrows, then pull the two chains apart.',
      scene: drawn('Old notes on top, copies below', [
        {
          hint: 'From 7, follow the secret arrow to 11, then one next step to 11′.',
          nodes: { '7': 'current', '11': 'visited', "11'": 'frontier' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          edges: [
            ...woven.filter((e) => !(e.from === '11' && e.to === "11'")),
            next('11', "11'", 'orange'),
            rand('7', '11', 'purple'),
            rand('13', '7', 'faint'),
            rand('10', '13', 'faint'),
            rand("7'", "11'", 'pink'),
          ],
          board: [{ label: '7′.random', value: '7.random.next = 11′', tone: 'pink' }],
        },
      ]),
    },
    {
      id: 'weave',
      label: 'Pass 1: weave',
      title: 'Tuck a copy behind every note',
      tone: 'green',
      body: [
        'Walk the old chain. For each note, make its copy pointing at the note’s old next, then point the note at its copy. Jump to the copy’s next and repeat.',
      ],
      note: 'The secret arrows of the old notes (dashed) are not touched in this pass.',
      scene: drawn('Weave each copy in behind its original', [
        {
          hint: 'Start: the old chain 7 → 13 → 11 → 10. cur is on 7.',
          hide: copies,
          nodes: { '7': 'current' },
          tags: { '7': 'cur' },
          edges: [...origNext, ...origRandoms],
        },
        {
          hint: 'Copy 7 as 7′ → 13, then point 7 at 7′. cur jumps to 13.',
          hide: ["13'", "11'", "10'"],
          nodes: { '13': 'current' },
          tones: { "7'": 'pink' },
          tags: { '13': 'cur' },
          edges: [
            cut('7', '13'),
            next('7', "7'", 'pink'),
            next("7'", '13', 'pink'),
            ...origNext.slice(1),
            ...origRandoms,
          ],
        },
        {
          hint: 'Copy 13 as 13′ → 11, then point 13 at 13′. cur jumps to 11.',
          hide: ["11'", "10'"],
          nodes: { '11': 'current' },
          tones: { "7'": 'pink', "13'": 'pink' },
          tags: { '11': 'cur' },
          edges: [
            ...woven.slice(0, 2),
            cut('13', '11'),
            next('13', "13'", 'pink'),
            next("13'", '11', 'pink'),
            origNext[2]!,
            ...origRandoms,
          ],
        },
        {
          hint: 'Copy 11 as 11′ → 10, then point 11 at 11′. cur jumps to 10.',
          hide: ["10'"],
          nodes: { '10': 'current' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink' },
          tags: { '10': 'cur' },
          edges: [
            ...woven.slice(0, 4),
            cut('11', '10'),
            next('11', "11'", 'pink'),
            next("11'", '10', 'pink'),
            ...origRandoms,
          ],
        },
        {
          hint: 'Copy 10 as 10′ → nil, then point 10 at 10′. cur jumps to nil: woven!',
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { "10'": 'end' },
          edges: [...woven.slice(0, 6), next('10', "10'", 'pink'), ...origRandoms],
          say: { text: 'chain: 7 7′ 13 13′ 11 11′ 10 10′', tone: 'green' },
        },
      ]),
    },
    {
      id: 'randoms',
      label: 'Pass 2: secret arrows',
      title: 'copy.random = cur.random.next',
      tone: 'purple',
      body: [
        'Walk the old notes again, two steps at a time (each copy sits in between). If the note has a secret arrow, follow it, take **one next step** to that note’s copy, and point the copy’s secret arrow there.',
      ],
      note: 'A note with no secret arrow (11) leaves its copy’s secret arrow empty.',
      scene: drawn('Dashed arrows are secret (random) arrows', [
        {
          hint: 'Start: the woven chain. No copy has a secret arrow yet. cur is on 7.',
          nodes: { '7': 'current' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '7': 'cur' },
          edges: [...woven, ...origRandoms],
        },
        {
          hint: '7’s secret arrow → 11, and 11.next is 11′. So 7′’s secret arrow → 11′.',
          nodes: { '7': 'current', '11': 'visited', "11'": 'frontier' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '7': 'cur' },
          edges: [
            ...woven.filter((e) => e.from !== '11'),
            next('11', "11'", 'orange'),
            rand('7', '11', 'orange'),
            rand('13', '7'),
            rand('10', '13'),
            rand("7'", "11'", 'pink'),
          ],
          board: [{ label: '7′.random', value: '11′', tone: 'pink' }],
        },
        {
          hint: 'cur jumps to 13. Its secret arrow → 7, and 7.next is 7′. So 13′ → 7′.',
          nodes: { '13': 'current', '7': 'visited', "7'": 'frontier' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '13': 'cur' },
          edges: [
            ...woven.filter((e) => e.from !== '7'),
            next('7', "7'", 'orange'),
            rand('7', '11'),
            rand('13', '7', 'orange'),
            rand('10', '13'),
            rand("7'", "11'"),
            rand("13'", "7'", 'pink'),
          ],
          board: [{ label: '13′.random', value: '7′', tone: 'pink' }],
        },
        {
          hint: 'cur jumps to 11. It has no secret arrow, so 11′ gets none. Skip.',
          nodes: { '11': 'current' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '11': 'cur' },
          edges: [...woven, ...origRandoms, rand("7'", "11'"), rand("13'", "7'")],
          board: [{ label: '11′.random', value: 'nil' }],
        },
        {
          hint: 'cur jumps to 10. Its secret arrow → 13, and 13.next is 13′. So 10′ → 13′.',
          nodes: { '10': 'current', '13': 'visited', "13'": 'frontier' },
          tones: { "7'": 'pink', "13'": 'pink', "11'": 'pink', "10'": 'pink' },
          tags: { '10': 'cur' },
          edges: [
            ...woven.filter((e) => e.from !== '13'),
            next('13', "13'", 'orange'),
            rand('7', '11'),
            rand('13', '7'),
            rand('10', '13', 'orange'),
            rand("7'", "11'"),
            rand("13'", "7'"),
            rand("10'", "13'", 'pink'),
          ],
          board: [{ label: '10′.random', value: '13′', tone: 'pink' }],
          say: { text: 'cur jumps past 10′ to nil → pass 2 done', tone: 'purple' },
        },
      ]),
    },
    ...stepsPart2,
  ],
};

export default spec;
