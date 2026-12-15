import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: dict = ["abcd", "acbd", "aacd"] → true (abcd and aacd differ only at index 1).
 * Trace from the catalog solution (seen is a fresh set for each column i):
 *   i=0: abcd → *bcd (new), acbd → *cbd (new), aacd → *acd (new).
 *   i=1: abcd → a*cd (new), acbd → a*bd (new), aacd → a*cd already seen → return true.
 * Also run: ["abcd", "acbd"] → false (same letters, but 2 spots differ);
 *           ["abcd", "aacd"] → true. 10,000 words make 49,995,000 pairs.
 */

const w0 = ['a', 'b', 'c', 'd'];
const w1 = ['a', 'c', 'b', 'd'];
const w2 = ['a', 'a', 'c', 'd'];
const cover = (word: string[], i: number) => word.map((ch, k) => (k === i ? '*' : ch));

const spec: ScribbleSpec = {
  itemId: 'prep-strings-strings-differ-by-one-character',
  title: 'How Differ by One Character works',
  kicker: 'Three name tags, one sticker, and a hunt for near-twins',
  steps: [
    {
      id: 'story',
      label: 'The name tags',
      title: 'Are two tags almost the same?',
      tone: 'teal',
      body: [
        'Three name tags lie on a table: **abcd**, **acbd** and **aacd**. Every tag has the same number of letters.',
        'Is there a pair that differs in [[pink|exactly one spot]], with every other letter in the same place? Answer true or false.',
      ],
      note: '“Spot” means the same position in both tags: letter 1 against letter 1, letter 2 against letter 2…',
      scene: {
        kind: 'story',
        headline: 'Two tags, only one letter apart?',
        props: [
          { icon: 'ticket', label: 'abcd', sub: 'tag 0', tone: 'blue' },
          { icon: 'ticket', label: 'acbd', sub: 'tag 1', tone: 'orange' },
          { icon: 'ticket', label: 'aacd', sub: 'tag 2', tone: 'purple' },
          { icon: 'magnifier', label: 'true or false', sub: 'one spot apart?', tone: 'pink' },
        ],
        footer: 'All the tags are different, and all are 4 letters long.',
      },
    },
    {
      id: 'trap',
      label: 'Same letters ≠ close',
      title: 'Swapped letters are two spots apart',
      tone: 'red',
      body: [
        'abcd and acbd use the very same letters. Close? No! Spot 1 is b against c, and spot 2 is c against b: **two** spots differ.',
        'abcd and aacd differ only at spot 1, b against a. That pair is the [[green|near-twin]] we want.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Compare spot by spot',
        cards: [
          {
            title: 'abcd vs acbd',
            lines: ['spot 1: b vs c', 'spot 2: c vs b', 'two spots differ'],
            value: 'false',
            tone: 'red',
          },
          {
            title: 'abcd vs aacd',
            lines: ['spot 1: b vs a', 'all others match', 'one spot differs'],
            value: 'true',
            tone: 'green',
            wins: true,
          },
        ],
        footer: 'Each pair was run through the solution on its own.',
      },
    },
    {
      id: 'every-pair',
      label: 'Check every pair?',
      title: 'Checking every pair gets slow',
      tone: 'pink',
      body: [
        'The obvious way: take every pair of tags and compare them spot by spot. Three tags make only 3 pairs.',
        'But 10,000 tags make **49,995,000** pairs! We want each tag to be looked at a few times, not once for every other tag.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Two ways to hunt for near-twins',
        cards: [
          {
            title: 'Every pair',
            lines: ['10,000 tags', '≈ 50 million pairs', 'each compared fully'],
            value: 'slow',
            tone: 'red',
            icon: 'ticket',
          },
          {
            title: 'Cover a spot',
            lines: ['hide one spot with *', 'look for a repeat', 'one pass per spot'],
            value: 'fast',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'A repeat is easy to spot with a set of seen words.',
      },
    },
    {
      id: 'sticker',
      label: 'The sticker trick',
      title: 'Cover one spot, and twins match',
      tone: 'purple',
      body: [
        'Put a sticker [[purple|*]] over the same spot on two tags. If they differ **only** there, the sticker hides the difference and the two tags now read the same.',
        'So: cover spot i on every tag, and look for two covered tags that are equal.',
      ],
      note: 'Every tag is different, so two equal covered tags must differ exactly at the covered spot.',
      scene: {
        kind: 'array',
        headline: 'abcd and aacd under a sticker',
        rows: [
          { label: 'tag 0', values: w0 },
          { label: 'tag 2', values: w2 },
        ],
        frames: [
          {
            hint: 'Before: the tags differ only at spot 1, b against a.',
            marks: [
              { row: 0, from: 1, tone: 'red', style: 'ring' },
              { row: 1, from: 1, tone: 'red', style: 'ring' },
            ],
          },
          {
            hint: 'Sticker on spot 1: both tags now read a*cd. Same!',
            values: [cover(w0, 1), cover(w2, 1)],
            fresh: true,
            marks: [
              { row: 0, from: 1, tone: 'purple', style: 'fill' },
              { row: 1, from: 1, tone: 'purple', style: 'fill' },
            ],
            board: [{ label: 'both read', value: 'a*cd', tone: 'purple' }],
            say: { text: 'the sticker hides the only difference', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Sticker each spot',
      title: 'Spot by spot, tag by tag',
      tone: 'blue',
      body: [
        'For each spot i, start a fresh [[blue|seen]] list. Cover spot i on each tag in turn. Already seen that covered tag? Found a near-twin: **true**. Otherwise add it to seen.',
      ],
      note: 'The sticker moves one spot right each round, and seen starts empty again.',
      scene: {
        kind: 'array',
        headline: 'Three tags, one sticker',
        rows: [
          { label: 'tag 0', values: w0 },
          { label: 'tag 1', values: w1 },
          { label: 'tag 2', values: w2 },
        ],
        frames: [
          {
            hint: 'Start: three tags, no sticker yet. seen is empty.',
            board: [{ label: 'seen', value: 'empty' }],
          },
          {
            hint: 'i = 0. Cover spot 0 on tag 0: *bcd. Not seen yet, so add it.',
            values: [cover(w0, 0), w1, w2],
            fresh: true,
            pointers: [{ row: 2, at: 0, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 0, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'covered', value: '*bcd', tone: 'purple' },
              { label: 'seen', value: '*bcd' },
            ],
          },
          {
            hint: 'Tag 1 becomes *cbd. New, so add it.',
            values: [cover(w0, 0), cover(w1, 0), w2],
            fresh: true,
            pointers: [{ row: 2, at: 0, label: 'i', tone: 'blue' }],
            marks: [
              { row: 0, from: 0, tone: 'faint', style: 'fill' },
              { row: 1, from: 0, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'covered', value: '*cbd', tone: 'purple' },
              { label: 'seen', value: '*bcd *cbd' },
            ],
          },
          {
            hint: 'Tag 2 becomes *acd. New too. Spot 0 found no repeat.',
            values: [cover(w0, 0), cover(w1, 0), cover(w2, 0)],
            fresh: true,
            pointers: [{ row: 2, at: 0, label: 'i', tone: 'blue' }],
            marks: [
              { row: 0, from: 0, to: 0, tone: 'faint', style: 'fill' },
              { row: 1, from: 0, tone: 'faint', style: 'fill' },
              { row: 2, from: 0, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'covered', value: '*acd', tone: 'purple' },
              { label: 'seen', value: '*bcd *cbd *acd' },
            ],
            say: { text: 'three different covered tags: no twins at spot 0' },
          },
          {
            hint: 'i = 1. Fresh seen list. Tag 0 becomes a*cd. New, so add it.',
            values: [cover(w0, 1), w1, w2],
            fresh: true,
            pointers: [{ row: 2, at: 1, label: 'i', tone: 'blue' }],
            marks: [{ row: 0, from: 1, tone: 'purple', style: 'fill' }],
            board: [
              { label: 'covered', value: 'a*cd', tone: 'purple' },
              { label: 'seen', value: 'a*cd' },
            ],
          },
          {
            hint: 'Tag 1 becomes a*bd. New, so add it.',
            values: [cover(w0, 1), cover(w1, 1), w2],
            fresh: true,
            pointers: [{ row: 2, at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { row: 0, from: 1, tone: 'faint', style: 'fill' },
              { row: 1, from: 1, tone: 'purple', style: 'fill' },
            ],
            board: [
              { label: 'covered', value: 'a*bd', tone: 'purple' },
              { label: 'seen', value: 'a*cd a*bd' },
            ],
          },
          {
            hint: 'Tag 2 becomes a*cd: already in seen! Tags 0 and 2 differ only at spot 1.',
            values: [cover(w0, 1), cover(w1, 1), cover(w2, 1)],
            fresh: true,
            pointers: [{ row: 2, at: 1, label: 'i', tone: 'blue' }],
            marks: [
              { row: 0, from: 0, to: 3, tone: 'green', style: 'ring' },
              { row: 2, from: 0, to: 3, tone: 'green', style: 'ring' },
              { row: 1, from: 0, to: 3, tone: 'faint', style: 'fill' },
            ],
            board: [
              { label: 'covered', value: 'a*cd', tone: 'green' },
              { label: 'seen', value: 'a*cd a*bd' },
              { label: 'answer', value: 'true', tone: 'green' },
            ],
            say: { text: 'stop right away: spots 2 and 3 are never covered', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'abcd and aacd are near-twins',
      tone: 'pink',
      body: [
        'The sticker on spot 1 made abcd and aacd read the same, a*cd. Peel it off and the only difference is **b against a**.',
      ],
      note: 'Answer: true.',
      scene: {
        kind: 'array',
        headline: 'One spot apart',
        rows: [
          { label: 'tag 0', values: w0 },
          { label: 'tag 2', values: w2 },
        ],
        frames: [
          {
            hint: 'Spots 0, 2 and 3 match. Only spot 1 is different.',
            marks: [
              { row: 0, from: 1, tone: 'pink', style: 'ring' },
              { row: 1, from: 1, tone: 'pink', style: 'ring' },
              { row: 0, from: 0, tone: 'green', style: 'done' },
              { row: 0, from: 2, to: 3, tone: 'green', style: 'done' },
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'done' },
            ],
            links: [{ from: [0, 1], to: [1, 1], tone: 'pink', label: 'b vs a' }],
            board: [{ label: 'answer', value: 'true', tone: 'green' }],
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
        'i is the spot under the sticker. p is a covered tag: the part before i, a *, and the part after i. seen is the list that starts fresh for every spot.',
      ],
      scene: {
        kind: 'code',
        code: 'func differByOne(dict []string) bool {\n\tif len(dict) == 0 {\n\t\treturn false\n\t}\n\tL := len(dict[0])\n\tfor i := 0; i < L; i++ {\n\t\tseen := map[string]bool{}\n\t\tfor _, w := range dict {\n\t\t\tp := w[:i] + "*" + w[i+1:]\n\t\t\tif seen[p] {\n\t\t\t\treturn true\n\t\t\t}\n\t\t\tseen[p] = true\n\t\t}\n\t}\n\treturn false\n}\n',
        notes: [
          {
            match: 'if len(dict) == 0 {',
            note: 'no tags: no twins',
            tone: 'teal',
            role: 'guard',
            why: 'dict[0] below would crash on an empty list, and no tags means no pair.',
          },
          {
            match: 'return false',
            note: 'nothing to compare: false',
            tone: 'teal',
            role: 'result',
            why: 'With no tags there can be no near-twins.',
          },
          {
            match: 'L := len(dict[0])',
            note: 'every tag has 4 letters',
            tone: 'blue',
            role: 'setup',
            why: 'All tags share one length, so there are L spots to try the sticker on.',
          },
          {
            match: 'for i := 0; i < L; i++ {',
            note: 'move the sticker to spot i',
            tone: 'blue',
            role: 'loop',
            why: 'A near-twin pair differs at one spot, so trying each spot in turn will find it.',
          },
          {
            match: 'seen := map[string]bool{}',
            note: 'a fresh seen list for this spot',
            tone: 'blue',
            role: 'setup',
            why: 'Covered tags from different spots must not match each other, so seen starts empty each round.',
          },
          {
            match: 'for _, w := range dict {',
            note: 'cover each tag in turn',
            tone: 'blue',
            role: 'loop',
            why: 'Each tag is looked at once per spot, not once per other tag.',
          },
          {
            match: 'p := w[:i] + "*" + w[i+1:]',
            note: 'cover spot i with a *',
            tone: 'purple',
            role: 'setup',
            why: 'The [[purple|*]] hides spot i: abcd and aacd both become a*cd at spot 1.',
          },
          {
            match: 'if seen[p] {',
            note: 'same covered tag seen before?',
            tone: 'green',
            role: 'lookup',
            why: 'Tags are all different, so two equal covered tags differ exactly at spot i.',
          },
          {
            match: 'return true',
            note: 'near-twins found: stop',
            tone: 'green',
            role: 'result',
            why: "aacd's a*cd matches abcd's at spot 1.",
          },
          {
            match: 'seen[p] = true',
            note: 'remember this covered tag',
            tone: 'blue',
            role: 'store',
            why: 'Later tags can now match it in one lookup.',
          },
          {
            match: 'return false',
            note: 'no spot made two tags match',
            tone: 'red',
            role: 'result',
            why: 'abcd and acbd alone would end here: they differ in two spots.',
          },
        ],
        cost: {
          time: 'L spots × n tags × L letters per copy → O(n·L²)',
          space: 'one seen list of n covered tags → O(n·L)',
        },
      },
    },
  ],
};

export default spec;
