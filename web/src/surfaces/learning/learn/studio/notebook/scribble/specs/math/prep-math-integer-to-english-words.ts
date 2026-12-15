import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: num = 12000345 → "Twelve Million Three Hundred Forty Five".
 * Trace from the catalog solution:
 *   num=12000345 idx=0 chunk=345 → helper(345):
 *       345 ≥ 100: below20[3] + " Hundred" = "Three Hundred", 345 % 100 = 45 > 0
 *       helper(45): 45 < 100: tens[4] = "Forty", 45 % 10 = 5 > 0 → "Forty Five"
 *       → "Three Hundred Forty Five"; thousands[0] = "" so no scale word
 *       parts = ["Three Hundred Forty Five"]
 *   num=12000 idx=1 chunk=0 → skipped (no "Thousand")
 *   num=12 idx=2 chunk=12 → helper(12): 12 < 20 → "Twelve"; + " Million"
 *       parts = ["Twelve Million", "Three Hundred Forty Five"]
 *   num=0 → loop ends; join with spaces.
 */

const digits = [1, 2, 0, 0, 0, 3, 4, 5];

const spec: ScribbleSpec = {
  itemId: 'prep-math-integer-to-english-words',
  title: 'How Integer to English Words works',
  kicker: 'A giant prize cheque, three-digit chunks, and about thirty small words',
  steps: [
    {
      id: 'story',
      label: 'The prize cheque',
      title: 'Write the prize in words',
      tone: 'teal',
      body: [
        'You won a quiz! The prize cheque says [[teal|12,000,345]] coins in numbers, but a cheque must also show the amount in **words**, so nobody can sneak in an extra 0.',
        'Write it out, each word with a capital letter: what does the cheque say?',
      ],
      note: 'The number can be anything from 0 up to 2,147,483,647.',
      scene: {
        kind: 'story',
        headline: '12,000,345 coins, in words?',
        props: [
          { icon: 'trophy', label: 'Quiz prize', sub: 'you won!', tone: 'yellow' },
          { icon: 'scroll', label: 'Cheque', sub: '12,000,345', tone: 'teal' },
          { icon: 'letters', label: 'In words', sub: 'capital letters', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'spell it', tone: 'faint', dashed: true },
        ],
        footer: '0 is the one special case: it is just "Zero".',
      },
    },
    {
      id: 'name-every-number',
      label: 'A name for each?',
      title: 'A name for every number?',
      tone: 'red',
      body: [
        'The obvious idea: a big book with the name of every number. Look up 12000345, copy the words, done.',
        'But the book would need a page for **every** number up to about 2.1 billion. Nobody can write that book. We need to build names from [[green|a few small words]].',
      ],
      note: 'English only needs about 30 words: One to Nineteen, Twenty to Ninety, Hundred, Thousand, Million, Billion.',
      scene: {
        kind: 'growth',
        headline: 'Pages in the book of number names',
        rows: [
          { left: '0 to 99', right: '100 pages' },
          { left: '0 to 999', right: '1,000 pages' },
          { left: '0 to 999,999', right: 'a million pages' },
          { left: 'up to 2^31', right: '2.1 billion pages' },
        ],
        mood: 'dizzy',
        footer: 'Too many pages: build each name from small words instead.',
      },
    },
    {
      id: 'chunks',
      label: 'Chunks of three',
      title: 'Cut the number into chunks of three',
      tone: 'purple',
      body: [
        'Starting from the right, cut the digits into groups of three, the same groups the commas make: [[blue|12]] , [[orange|000]] , [[green|345]].',
        'Each chunk is a number below 1000, and each has a **scale word**: no word for the last chunk, then Thousand, then Million, then Billion.',
      ],
      note: 'So we only ever have to spell numbers from 1 to 999.',
      scene: {
        kind: 'array',
        headline: '12000345 cut from the right',
        showIndex: false,
        rows: [{ label: 'num', values: digits }],
        frames: [
          {
            hint: 'The number 12000345. Cut it from the right, three digits at a time.',
          },
          {
            hint: 'Last three digits: 345. This chunk has no scale word.',
            marks: [{ from: 5, to: 7, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'chunk 0', value: '345', tone: 'green' },
              { label: 'scale', value: '(none)' },
            ],
          },
          {
            hint: 'Next three: 000. Its scale word would be Thousand, but the chunk is zero.',
            marks: [
              { from: 5, to: 7, tone: 'green', style: 'bracket' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'chunk 1', value: '000', tone: 'orange' },
              { label: 'scale', value: 'Thousand' },
            ],
          },
          {
            hint: 'What is left: 12. Its scale word is Million.',
            marks: [
              { from: 5, to: 7, tone: 'green', style: 'bracket' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'chunk 2', value: '12', tone: 'blue' },
              { label: 'scale', value: 'Million' },
            ],
            say: { text: '12 Million, 000 Thousand, 345', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'three-rules',
      label: 'Spelling a chunk',
      title: 'Three rules spell any chunk below 1000',
      tone: 'orange',
      body: [
        'Below 20, English has its own word for each number: just look it up in the [[orange|below20]] list.',
        'Below 100: a [[orange|tens]] word (Twenty…Ninety), then the ones digit if it is not 0. From 100 up: the hundreds digit + **Hundred**, then spell the rest with the same rules.',
      ],
      scene: {
        kind: 'cards',
        headline: 'Pick the rule by size',
        cards: [
          {
            title: 'Below 20',
            lines: ['one lookup', 'below20[12]', '12 → Twelve'],
            tone: 'blue',
            icon: 'book',
          },
          {
            title: 'Below 100',
            lines: ['tens word', '+ ones word', '45 → Forty Five'],
            tone: 'orange',
            icon: 'book',
          },
          {
            title: '100 to 999',
            lines: ['digit + Hundred', '+ spell the rest', '345 → 3 Hundred…'],
            tone: 'green',
            icon: 'stairs',
          },
        ],
        footer: 'The third rule calls the first two for the rest.',
      },
    },
    {
      id: 'helper',
      label: 'Spell 345',
      title: 'Spell the chunk 345',
      tone: 'green',
      body: [
        'helper(345): it is 100 or more, so take the hundreds digit [[green|3]] → "Three Hundred".',
        'The rest is 45, not 0, so spell it too: 45 is below 100 → tens word [[orange|Forty]] + ones word **Five**.',
      ],
      scene: {
        kind: 'array',
        headline: 'helper(345)',
        showIndex: false,
        rows: [{ label: 'chunk', values: [3, 4, 5] }],
        frames: [
          {
            hint: '345 is not below 20 and not below 100: use the Hundred rule.',
            board: [{ label: 'n', value: '345' }],
          },
          {
            hint: '345 / 100 = 3 → below20[3] + " Hundred" = "Three Hundred".',
            marks: [{ from: 0, tone: 'green', style: 'ring' }],
            board: [
              { label: 'n', value: '345' },
              { label: 'r', value: 'Three Hundred', tone: 'green' },
            ],
          },
          {
            hint: '345 % 100 = 45, not 0: spell the rest with helper(45).',
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, to: 2, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'n', value: '45' },
              { label: 'rest of', value: '345 % 100' },
            ],
          },
          {
            hint: '45 is below 100: 45 / 10 = 4 → tens[4] = "Forty".',
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'n', value: '45' },
              { label: 'r', value: 'Forty', tone: 'orange' },
            ],
          },
          {
            hint: '45 % 10 = 5, not 0 → add below20[5] = "Five". helper(45) = "Forty Five".',
            marks: [
              { from: 0, tone: 'green', style: 'done' },
              { from: 1, tone: 'orange', style: 'done' },
              { from: 2, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'n', value: '45' },
              { label: 'r', value: 'Forty Five', tone: 'orange' },
            ],
          },
          {
            hint: 'Glue it on: "Three Hundred" + " " + "Forty Five".',
            marks: [{ from: 0, to: 2, tone: 'green', style: 'done' }],
            board: [
              { label: 'n', value: '345' },
              { label: 'rules used', value: 'Hundred, then tens' },
            ],
            say: { text: 'Three Hundred Forty Five', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Chunk by chunk',
      title: 'Peel chunks off the right end',
      tone: 'blue',
      body: [
        'The loop looks at num % 1000, the last chunk. If it is not 0, spell it, add its scale word, and put it at the **front** of the answer pieces.',
        'Then num /= 1000 throws that chunk away, and idx moves to the next scale word. A [[orange|zero chunk]] is skipped, so no "Thousand" appears.',
      ],
      note: 'Pieces go in at the front because chunks are found right to left but read left to right.',
      scene: {
        kind: 'array',
        headline: 'num % 1000, then num / 1000',
        showIndex: false,
        rows: [{ label: 'num', values: digits }],
        frames: [
          {
            hint: 'Start: num = 12000345, idx = 0 (no scale word), no pieces yet.',
            board: [
              { label: 'num', value: '12000345' },
              { label: 'idx', value: '0' },
              { label: 'pieces', value: '0' },
            ],
          },
          {
            hint: 'num % 1000 = 345 → "Three Hundred Forty Five". thousands[0] is empty: no scale.',
            marks: [{ from: 5, to: 7, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'num', value: '12000345' },
              { label: 'idx', value: '0' },
              { label: 'pieces', value: '1' },
            ],
            say: { text: '[Three Hundred Forty Five]', tone: 'green' },
          },
          {
            hint: 'num /= 1000 → 12000, idx = 1. num % 1000 = 0: skip, no Thousand.',
            marks: [
              { from: 5, to: 7, tone: 'faint', style: 'cross' },
              { from: 2, to: 4, tone: 'orange', style: 'bracket' },
            ],
            board: [
              { label: 'num', value: '12000' },
              { label: 'idx', value: '1 (Thousand)' },
              { label: 'pieces', value: '1' },
            ],
            say: { text: 'zero chunk: nothing to say', tone: 'orange' },
          },
          {
            hint: 'num /= 1000 → 12, idx = 2. 12 → "Twelve" + " Million", put at the front.',
            marks: [
              { from: 2, to: 7, tone: 'faint', style: 'cross' },
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
            ],
            board: [
              { label: 'num', value: '12' },
              { label: 'idx', value: '2 (Million)' },
              { label: 'pieces', value: '2' },
            ],
            say: { text: '[Twelve Million] [Three Hundred Forty Five]', tone: 'blue' },
          },
          {
            hint: 'num /= 1000 → 0. Nothing left, so the loop stops.',
            marks: [{ from: 0, to: 7, tone: 'faint', style: 'cross' }],
            board: [
              { label: 'num', value: '0' },
              { label: 'idx', value: '3' },
              { label: 'pieces', value: '2' },
            ],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Join the pieces with spaces',
      tone: 'pink',
      body: [
        'Two pieces, joined with single spaces: [[blue|Twelve Million]] [[green|Three Hundred Forty Five]].',
        'The zero chunk left no trace. That is why the cheque does not say "Zero Thousand".',
      ],
      scene: {
        kind: 'array',
        headline: 'Twelve Million Three Hundred Forty Five',
        showIndex: false,
        rows: [{ label: 'num', values: digits }],
        frames: [
          {
            hint: '12 → Twelve Million. 000 → nothing. 345 → Three Hundred Forty Five.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'bracket' },
              { from: 2, to: 4, tone: 'faint', style: 'cross' },
              { from: 5, to: 7, tone: 'green', style: 'bracket' },
            ],
            board: [
              { label: 'pieces', value: '2', tone: 'pink' },
              { label: 'words', value: '6', tone: 'pink' },
            ],
            say: { text: 'Twelve Million Three Hundred Forty Five ✓', tone: 'green' },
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
        'The three word lists are the small dictionary. helper spells one chunk with the three rules. The loop peels chunks off the right and puts each piece at the front.',
      ],
      note: 'helper(n % 100) is the Hundred rule calling the other rules for the rest.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc numberToWords(num int) string {\n\tif num == 0 {\n\t\treturn "Zero"\n\t}\n\tbelow20 := []string{"", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"}\n\ttens := []string{"", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"}\n\tthousands := []string{"", "Thousand", "Million", "Billion"}\n\tvar helper func(n int) string\n\thelper = func(n int) string {\n\t\tif n == 0 {\n\t\t\treturn ""\n\t\t}\n\t\tif n < 20 {\n\t\t\treturn below20[n]\n\t\t}\n\t\tif n < 100 {\n\t\t\tr := tens[n/10]\n\t\t\tif n%10 > 0 {\n\t\t\t\tr += " " + below20[n%10]\n\t\t\t}\n\t\t\treturn r\n\t\t}\n\t\tr := below20[n/100] + " Hundred"\n\t\tif n%100 > 0 {\n\t\t\tr += " " + helper(n%100)\n\t\t}\n\t\treturn r\n\t}\n\tvar parts []string\n\tidx := 0\n\tfor num > 0 {\n\t\tif num%1000 != 0 {\n\t\t\ts := helper(num % 1000)\n\t\t\tif thousands[idx] != "" {\n\t\t\t\ts += " " + thousands[idx]\n\t\t\t}\n\t\t\tparts = append([]string{s}, parts...)\n\t\t}\n\t\tnum /= 1000\n\t\tidx++\n\t}\n\treturn strings.Join(parts, " ")\n}\n',
        notes: [
          {
            match: 'if num == 0',
            note: 'the one special case',
            tone: 'red',
            role: 'guard',
            why: 'The chunk loop never runs for 0 and would return an empty cheque, so 0 gets its own word.',
          },
          {
            match: 'return "Zero"',
            note: 'zero has its own word',
            tone: 'red',
            role: 'result',
            why: 'Zero is the only number whose name is not built from chunks.',
          },
          {
            match: 'below20 := []string{',
            note: 'own words for 1 to 19',
            tone: 'blue',
            role: 'setup',
            why: 'English has its own name for every number below 20, so these are looked up, not built.',
          },
          {
            match: 'tens := []string{',
            note: 'Twenty … Ninety',
            tone: 'orange',
            role: 'setup',
            why: 'Index by the tens digit: tens[4] is Forty. The two blanks fill places 0 and 1.',
          },
          {
            match: 'thousands := []string{',
            note: 'scale word per chunk',
            tone: 'purple',
            role: 'setup',
            why: 'Chunk 0 has no word, chunk 1 is Thousand, chunk 2 is Million: idx picks one per chunk.',
          },
          {
            match: 'var helper func(n int) string',
            note: 'a speller for one chunk',
            tone: 'green',
            role: 'setup',
            why: 'Declaring helper first lets it call itself to spell the rest after Hundred.',
          },
          {
            match: 'helper = func(n int) string',
            note: 'spell any chunk below 1000',
            tone: 'green',
            role: 'setup',
            why: 'Every chunk uses the same three rules, so one small speller serves them all.',
          },
          {
            match: 'if n == 0',
            note: 'nothing left to spell',
            tone: 'red',
            role: 'guard',
            why: 'A chunk rest of 0 adds no words, so helper hands back an empty string.',
          },
          {
            match: 'return ""',
            note: 'no words for 0 inside a chunk',
            tone: 'red',
            role: 'result',
            why: 'Inside a chunk, 0 is silent: 300 is "Three Hundred", not "Three Hundred Zero".',
          },
          {
            match: 'if n < 20',
            note: 'below 20?',
            tone: 'blue',
            role: 'branch',
            why: 'Twelve and Fifteen are single words, so rule 1 checks this range first.',
          },
          {
            match: 'return below20[n]',
            note: 'rule 1: below 20, one lookup',
            tone: 'blue',
            role: 'result',
            why: 'For 12 one lookup gives "Twelve" with no building at all.',
          },
          {
            match: 'if n < 100',
            note: 'below 100?',
            tone: 'orange',
            role: 'branch',
            why: 'Two-digit numbers from 20 up are a tens word plus maybe a ones word.',
          },
          {
            match: 'r := tens[n/10]',
            note: 'rule 2: tens word…',
            tone: 'orange',
            role: 'lookup',
            why: 'n / 10 is the tens digit: 45 / 10 = 4 picks Forty.',
          },
          {
            match: 'if n%10 > 0',
            note: 'is there a ones digit?',
            tone: 'orange',
            role: 'branch',
            why: '40 is just "Forty"; only a non-zero ones digit adds a word.',
          },
          {
            match: 'r += " " + below20[n%10]',
            note: '…plus the ones word',
            tone: 'orange',
            role: 'update',
            why: '45 % 10 = 5 adds "Five", giving "Forty Five".',
          },
          {
            match: 'return r',
            note: 'e.g. "Forty Five"',
            tone: 'orange',
            role: 'result',
            why: 'The two-digit chunk is fully spelled.',
          },
          {
            match: 'r := below20[n/100] + " Hundred"',
            note: 'rule 3: digit + Hundred',
            tone: 'green',
            role: 'lookup',
            why: 'n / 100 is the hundreds digit: 345 / 100 = 3 gives "Three Hundred".',
          },
          {
            match: 'if n%100 > 0',
            note: 'anything after the hundreds?',
            tone: 'green',
            role: 'branch',
            why: '300 stops at "Three Hundred"; 345 still has 45 to spell.',
          },
          {
            match: 'r += " " + helper(n%100)',
            note: 'spell the rest the same way',
            tone: 'green',
            role: 'recurse',
            why: 'The rest is below 100, so the same speller handles it with rules 1 and 2.',
          },
          {
            match: 'return r',
            note: '"Three Hundred Forty Five"',
            tone: 'green',
            role: 'result',
            why: 'The whole chunk 345 is now in words.',
          },
          {
            match: 'var parts []string',
            note: 'the cheque pieces',
            tone: 'blue',
            role: 'setup',
            why: 'Each non-zero chunk becomes one piece; joining them at the end gives the words.',
          },
          {
            match: 'idx := 0',
            note: 'which scale word comes next',
            tone: 'purple',
            role: 'setup',
            why: 'The first chunk peeled is the last one, which has no scale word.',
          },
          {
            match: 'for num > 0',
            note: 'chunks left to peel',
            tone: 'purple',
            role: 'loop',
            why: 'Each turn removes three digits, so 12,000,345 takes three turns.',
          },
          {
            match: 'if num%1000 != 0',
            note: 'zero chunks are skipped',
            tone: 'orange',
            role: 'branch',
            why: 'The middle chunk 000 must not write "Zero Thousand", so empty chunks add nothing.',
          },
          {
            match: 's := helper(num % 1000)',
            note: 'spell the last chunk',
            tone: 'green',
            role: 'recurse',
            why: 'num % 1000 is the last three digits: 345 first, then 12.',
          },
          {
            match: 'if thousands[idx] != ""',
            note: 'does this chunk have a scale?',
            tone: 'purple',
            role: 'branch',
            why: 'The rightmost chunk has no scale word, so no extra space is added for it.',
          },
          {
            match: 's += " " + thousands[idx]',
            note: '12 → "Twelve Million"',
            tone: 'purple',
            role: 'update',
            why: 'idx is 2 by the time 12 is peeled, so it gets Million.',
          },
          {
            match: 'parts = append([]string{s}, parts...)',
            note: 'new piece goes in front',
            tone: 'blue',
            role: 'push',
            why: 'Chunks are peeled right to left, so each new one belongs before the pieces already found.',
          },
          {
            match: 'num /= 1000',
            note: 'throw the last chunk away',
            tone: 'purple',
            role: 'update',
            why: '12000345 → 12000 → 12 → 0: each division drops one chunk.',
          },
          {
            match: 'idx++',
            note: 'next scale word',
            tone: 'purple',
            role: 'move',
            why: 'Each chunk to the left is a thousand times bigger, so the scale word steps up.',
          },
          {
            match: 'return strings.Join(parts, " ")',
            note: 'Twelve Million Three Hundred …',
            tone: 'pink',
            role: 'result',
            why: 'Single spaces between pieces give "Twelve Million Three Hundred Forty Five".',
          },
        ],
        cost: {
          time: 'at most 4 chunks of 3 digits → O(digits), tiny',
          space: 'at most 4 pieces and the word lists → O(1)',
        },
      },
    },
  ],
};

export default spec;
