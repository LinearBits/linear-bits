import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: s = "loveleetcode" → 2 (the v).
 * Trace of the Go variant (a "look" = one comparison with another spot):
 *   index 0 (l): other 0 skipped, 1 o, 2 v, 3 e, 4 l → twin, break. 4 looks.
 *   index 1 (o): other 0 l, 1 skipped, 2..8 no o, 9 o → twin, break. 9 looks (13 so far).
 *   index 2 (v): others 0, 1, 3..11, no v → unique, return 2. 11 looks (24 in all).
 */

const shirts = ['l', 'o', 'v', 'e', 'l', 'e', 'e', 't', 'c', 'o', 'd', 'e'];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-find-first-unique-character',
  solution: {
    approachId: 'nested-byte-scan',
    label: 'Nested byte scan',
    file: 'variants/nested-scan.go',
  },
  title: 'First Unique Character by asking around',
  kicker: 'Each kid in turn asks the whole line: is anyone else wearing my letter?',
  steps: [
    {
      id: 'story',
      label: 'The letter shirts',
      title: 'Who wears a letter nobody else has?',
      tone: 'teal',
      body: [
        'Twelve kids stand in a line, each in a shirt with one letter: **l o v e l e e t c o d e**.',
        'Find the [[pink|first kid]] in line whose letter nobody else is wearing. Say their spot, counting from 0. If every letter is shared, say −1.',
      ],
      note: 'Spots count from 0, so the third kid in line is at spot 2.',
      scene: {
        kind: 'story',
        headline: 'First one-of-a-kind shirt?',
        props: [
          { icon: 'person', label: 'Line of kids', sub: 'loveleetcode', tone: 'blue', badge: '12' },
          { icon: 'magnifier', label: 'Ask the line', sub: 'same letter as me?', tone: 'orange' },
          { icon: 'flag', label: 'First unique', sub: 'its spot, or −1', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'each kid', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'no twin', tone: 'faint', dashed: true },
        ],
        footer: 'This time: no tally sheet. Each kid asks the whole line.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Keep a tally, or just ask around?',
      tone: 'pink',
      body: [
        'The main way walks the line twice: once to fill a tally sheet, once to find the first letter whose count is 1.',
        'This way needs [[green|no sheet at all]]. Each kid in turn asks every other kid, “same letter as me?”. The first kid nobody matches is the answer. Simple, but on a long line the asking takes far longer.',
      ],
      note: 'Here it asks 24 times in all, because v stands near the front. A long line can need about n × n asks.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the unique shirt',
        cards: [
          {
            title: 'Tally, then walk',
            lines: ['count every letter once', 'walk again: count 1?', 'needs a tally sheet'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Ask the line',
            lines: ['each kid asks everyone', 'a twin? not unique', 'no tally sheet at all'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Here we follow the asking-around way.',
      },
    },
    {
      id: 'kid-0',
      label: 'Kid 0 asks',
      title: 'One kid asks the whole line',
      tone: 'orange',
      body: [
        'Kid 0 holds up their **l**. A second finger, [[blue|other]], walks the line from the very front, skips kid 0’s own spot, and asks each kid: same letter?',
        'The first “yes” settles it: kid 0 is [[red|not unique]], and nobody further down needs to be asked.',
      ],
      note: 'unique starts as true and only turns false when a twin shows up.',
      scene: {
        kind: 'array',
        headline: 'Kid 0 wears l: anyone else?',
        rows: [{ label: 'shirts', values: shirts }],
        frames: [
          {
            hint: 'Kid 0 wears l. other starts at spot 0, but that is kid 0 itself: skip.',
            pointers: [
              { at: 0, label: 'i', tone: 'pink' },
              { at: 0, label: 'other', tone: 'blue' },
            ],
            marks: [{ from: 0, tone: 'pink', style: 'ring' }],
            board: [{ label: 'looks', value: '0' }],
          },
          {
            hint: 'Spots 1, 2 and 3 wear o, v and e. None is an l. Keep asking.',
            pointers: [
              { at: 0, label: 'i', tone: 'pink' },
              { at: 3, label: 'other', tone: 'blue' },
            ],
            marks: [
              { from: 0, tone: 'pink', style: 'ring' },
              { from: 1, to: 3, tone: 'teal', style: 'bracket' },
            ],
            board: [{ label: 'looks', value: '3' }],
          },
          {
            hint: 'Spot 4 wears l: a twin! Kid 0 is not unique. Stop asking.',
            pointers: [
              { at: 0, label: 'i', tone: 'pink' },
              { at: 4, label: 'other', tone: 'red' },
            ],
            marks: [
              { from: 0, tone: 'red', style: 'ring' },
              { from: 4, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 0, to: 4, tone: 'red', label: 'twin' }],
            board: [
              { label: 'looks', value: '4' },
              { label: 'unique', value: 'false', tone: 'red' },
            ],
            say: { text: 'one twin is enough to stop', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'kid-1',
      label: 'Kid 1 asks',
      title: 'A twin can stand anywhere',
      tone: 'blue',
      body: [
        'Next, kid 1 with an **o**. The asking starts at spot 0 again, not just after kid 1: a twin could stand behind you or ahead of you.',
        'The twin turns up at spot 9, near the end of the line. That took [[orange|9 looks]].',
      ],
      note: 'Starting at spot 0 matters: in a line like a a b, the second a only finds its twin behind it.',
      scene: {
        kind: 'array',
        headline: 'Kid 1 wears o: anyone else?',
        rows: [{ label: 'shirts', values: shirts }],
        frames: [
          {
            hint: 'Kid 1 wears o. other goes back to spot 0: an l. Not an o.',
            pointers: [
              { at: 1, label: 'i', tone: 'pink' },
              { at: 0, label: 'other', tone: 'blue' },
            ],
            marks: [{ from: 1, tone: 'pink', style: 'ring' }],
            board: [
              { label: 'looks', value: '1' },
              { label: 'so far', value: '5' },
            ],
          },
          {
            hint: 'Spot 1 is kid 1 itself: skip. Spots 2 to 8 wear v e l e e t c: no o.',
            pointers: [
              { at: 1, label: 'i', tone: 'pink' },
              { at: 8, label: 'other', tone: 'blue' },
            ],
            marks: [
              { from: 1, tone: 'pink', style: 'ring' },
              { from: 2, to: 8, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'looks', value: '8' },
              { label: 'so far', value: '12' },
            ],
          },
          {
            hint: 'Spot 9 wears o: a twin! Kid 1 is not unique either.',
            pointers: [
              { at: 1, label: 'i', tone: 'pink' },
              { at: 9, label: 'other', tone: 'red' },
            ],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { from: 9, tone: 'red', style: 'ring' },
            ],
            hops: [{ from: 1, to: 9, tone: 'red', label: 'twin' }],
            board: [
              { label: 'looks', value: '9' },
              { label: 'so far', value: '13' },
              { label: 'unique', value: 'false', tone: 'red' },
            ],
          },
        ],
      },
    },
    {
      id: 'kid-2',
      label: 'Kid 2 asks',
      title: 'Nobody else wears v',
      tone: 'green',
      body: [
        'Kid 2 wears **v**. other asks spots 0 and 1, skips spot 2, then asks every kid from 3 to the end of the line.',
        'Not one of them wears a v, so unique is still true: kid 2 is the [[green|first unique]] kid, and the search stops.',
      ],
      note: 'To prove “nobody else”, kid 2 had to ask all 11 other kids. A twin ends the asking early; being unique never does.',
      scene: {
        kind: 'array',
        headline: 'Kid 2 wears v: anyone else?',
        rows: [{ label: 'shirts', values: shirts }],
        frames: [
          {
            hint: 'Kid 2 wears v. Spots 0 and 1 wear l and o: no v.',
            pointers: [
              { at: 2, label: 'i', tone: 'pink' },
              { at: 1, label: 'other', tone: 'blue' },
            ],
            marks: [
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'looks', value: '2' },
              { label: 'so far', value: '15' },
            ],
          },
          {
            hint: 'Spot 2 is kid 2 itself: skip. Spots 3 to 11 wear e l e e t c o d e: no v.',
            pointers: [
              { at: 2, label: 'i', tone: 'pink' },
              { at: 11, label: 'other', tone: 'blue' },
            ],
            marks: [
              { from: 2, tone: 'pink', style: 'ring' },
              { from: 0, to: 1, tone: 'teal', style: 'bracket' },
              { from: 3, to: 11, tone: 'teal', style: 'bracket' },
            ],
            board: [
              { label: 'looks', value: '11' },
              { label: 'so far', value: '24' },
            ],
          },
          {
            hint: 'Nobody matched, so unique stayed true. Return 2!',
            pointers: [{ at: 2, label: 'i', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'faint', style: 'cross' },
              { from: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'unique', value: 'true', tone: 'green' },
              { label: 'return', value: '2', tone: 'green' },
            ],
            say: { text: 'kids 3 to 11 never get their own turn', tone: 'faint' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The kid at spot 2',
      tone: 'pink',
      body: [
        'Kid 0 found a twin at spot 4, kid 1 found one at spot 9, and kid 2 found nobody. The answer is **2**.',
        'If every kid had found a twin, the outer loop would run off the end of the line and the answer would be −1.',
      ],
      note: 'Answer: 2, after 4 + 9 + 11 = 24 looks.',
      scene: {
        kind: 'array',
        headline: 'loveleetcode: v is the first unique',
        rows: [{ label: 'shirts', values: shirts }],
        frames: [
          {
            hint: 'Kids 0 and 1 each had a twin further down. Kid 2’s v is one of a kind.',
            pointers: [{ at: 2, label: 'first', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'red', style: 'cross' },
              { from: 2, tone: 'green', style: 'fill' },
            ],
            hops: [
              { from: 0, to: 4, tone: 'red' },
              { from: 1, to: 9, tone: 'red' },
            ],
            board: [
              { label: 'answer', value: '2', tone: 'green' },
              { label: 'looks', value: '4 + 9 + 11 = 24' },
            ],
            say: { text: 'first kid with no twin ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How many looks',
      title: 'Asking around gets slow',
      tone: 'purple',
      body: [
        'Each kid may ask up to n − 1 others, and there are n kids. When the unique kid stands far down the line, or there is none, that is about **n × n** looks.',
        'Here v stood third in line, so 24 looks were enough. The two walks of the main way never need more than 24 for 12 kids.',
      ],
      note: 'The upside: no tally sheet. Just two spot numbers, i and other.',
      scene: {
        kind: 'growth',
        headline: 'At most n × (n − 1) looks',
        rows: [
          { left: '12 kids', right: 'up to 12 × 11 = 132' },
          { left: '1,000 kids', right: 'about a million looks' },
          { left: '1 million', right: 'a trillion looks' },
        ],
        mood: 'worried',
        footer: 'Tally, then walk: at most 2 × n looks.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The outer loop gives each kid a turn in line order. The inner loop is the finger other, asking the whole line from the front and stopping at the first twin.',
      ],
      note: 'index != other is the “skip yourself” rule: without it, every kid would be their own twin.',
      scene: {
        kind: 'code',
        code: 'func findFirstUniqueCharacter(s string) int {\n\tfor index := 0; index < len(s); index++ {\n\t\tunique := true\n\t\tfor other := 0; other < len(s); other++ {\n\t\t\tif index != other && s[index] == s[other] {\n\t\t\t\tunique = false\n\t\t\t\tbreak\n\t\t\t}\n\t\t}\n\t\tif unique {\n\t\t\treturn index\n\t\t}\n\t}\n\treturn -1\n}\n',
        notes: [
          {
            match: 'for index := 0; index < len(s); index++',
            note: 'each kid gets a turn, in line order',
            tone: 'pink',
            role: 'loop',
            why: 'Going front to back means the first unique kid found is the answer, so the search can stop there.',
          },
          {
            match: 'unique := true',
            note: 'unique until a twin shows up',
            tone: 'green',
            role: 'setup',
            why: 'Each kid starts innocent; one twin anywhere in the line is enough to flip it.',
          },
          {
            match: 'for other := 0; other < len(s); other++',
            note: 'ask the whole line, from the front',
            tone: 'blue',
            role: 'loop',
            why: 'Twins can stand before or after, so every other spot is asked. No count table, but up to n² looks.',
          },
          {
            match: 'if index != other && s[index] == s[other]',
            note: 'not me, same letter: a twin',
            tone: 'red',
            role: 'compare',
            why: 'Skipping your own spot matters: every letter matches itself.',
          },
          {
            match: 'unique = false',
            note: 'this kid has a twin',
            tone: 'red',
            role: 'update',
            why: 'l at spot 0 meets the l at spot 4, so it is not the answer.',
          },
          {
            match: 'break',
            note: 'one twin is enough: stop asking',
            tone: 'red',
            role: 'guard',
            why: 'Saves looks: l stops after 4 looks instead of asking all 11.',
          },
          {
            match: 'if unique',
            note: 'nobody matched?',
            tone: 'green',
            role: 'branch',
            why: 'Only a kid who asked the whole line and found no twin can be the answer.',
          },
          {
            match: 'return index',
            note: 'nobody matched: the first unique kid',
            tone: 'green',
            role: 'result',
            why: 'v at spot 2 is the first with no twin, after 24 looks in all.',
          },
          {
            match: 'return -1',
            note: 'every kid had a twin',
            tone: 'purple',
            role: 'result',
            why: 'If every turn found a twin, there is no unique letter, and -1 says so.',
          },
        ],
        cost: {
          time: 'each kid may ask all the others → O(n²)',
          space: 'just two spot numbers, i and other → O(1)',
        },
      },
    },
  ],
};

export default spec;
