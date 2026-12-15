import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: base = 2, exp = 13 → 8192. Edge cases: exp = 0 → 1 (0^0 too), exp = −1 → 0.
 * Instrumented trace of the catalog solution (state after each loop turn):
 *   turn 1  bit 1 → result = 1 × 2 = 2      base = 4      exp = 6
 *   turn 2  bit 0 → skip, result = 2        base = 16     exp = 3
 *   turn 3  bit 1 → result = 2 × 16 = 32    base = 256    exp = 1
 *   turn 4  bit 1 → result = 32 × 256 = 8192 base = 65536 exp = 0 → stop
 * 7 multiplications (3 into result, 4 squarings) instead of 13.
 */

const bits = [1, 1, 0, 1];

const spec: ScribbleSpec = {
  itemId: 'prep-math-power-x-of-y',
  title: 'How Power X of Y works',
  kicker: 'Fold a paper 13 times, and count the layers with only seven multiplications',
  steps: [
    {
      id: 'story',
      label: 'Fold the paper',
      title: 'How many layers after 13 folds?',
      tone: 'teal',
      body: [
        'Fold a sheet of paper in half and the layers **double**. Fold it 13 times: how many layers? That is [[orange|2]] to the power [[blue|13]].',
        'Write a function that takes any base and exp and returns base to the power exp.',
      ],
      note: 'exp = 0 gives 1 (even 0 to the 0). A negative exp gives 0.',
      scene: {
        kind: 'story',
        headline: 'What is 2 to the power 13?',
        props: [
          { icon: 'scroll', label: 'One sheet', sub: 'base = 2', tone: 'orange' },
          { icon: 'stairs', label: '13 folds', sub: 'exp = 13', tone: 'blue' },
          { icon: 'book', label: 'Layers', sub: '2 to the 13?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'fold', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'The answer is a 64-bit number.',
      },
    },
    {
      id: 'slow',
      label: 'One fold at a time',
      title: 'Multiplying one fold at a time is slow',
      tone: 'pink',
      body: [
        'The obvious way: start at 1 and multiply by 2 once per fold. 13 folds, **13 multiplications**.',
        'Fine for 13, but an exp of a billion means a billion multiplications. We want to take [[green|giant steps]].',
      ],
      note: 'The trick needs only about one step per binary digit of exp.',
      scene: {
        kind: 'growth',
        headline: 'Multiplications, one per fold',
        rows: [
          { left: 'exp 13', right: '13 multiplications' },
          { left: 'exp 1000', right: '1000 multiplications' },
          { left: 'exp 1 billion', right: '1 billion of them' },
        ],
        mood: 'dizzy',
        footer: 'Squaring jumps much faster than doubling.',
      },
    },
    {
      id: 'ladder',
      label: 'Square to climb',
      title: 'Squaring climbs a fast ladder',
      tone: 'orange',
      body: [
        'Multiply the base by **itself** and the power doubles: 2 × 2 = 4 is 2 to the 2, 4 × 4 = 16 is 2 to the 4, 16 × 16 = 256 is 2 to the 8.',
        'Each squaring is one multiplication, but the power jumps 1 → 2 → 4 → 8.',
      ],
      note: 'Written 2^8 here: 2 to the power 8.',
      scene: {
        kind: 'array',
        headline: 'Keep squaring the base',
        showIndex: false,
        rows: [
          { label: 'base', values: [2, 4, 16, 256] },
          { label: 'power', values: ['2^1', '2^2', '2^4', '2^8'] },
        ],
        frames: [
          {
            hint: 'Each box is the one before it, times itself.',
            hops: [
              { from: 0, to: 1, tone: 'orange', label: '× itself' },
              { from: 1, to: 2, tone: 'orange', label: '× itself' },
              { from: 2, to: 3, tone: 'orange', label: '× itself' },
            ],
            say: { text: 'three squarings reach 2^8', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'bits',
      label: '13 in binary',
      title: 'Split 13 into ladder rungs',
      tone: 'purple',
      body: [
        '13 = 8 + 4 + 1, which is [[purple|1101]] in binary. So 2 to the 13 = 2^8 × 2^4 × 2^1.',
        'A **1** bit says: multiply this rung into the answer. A 0 bit says: skip it.',
      ],
      note: 'Powers add when you multiply: 2^8 × 2^4 × 2^1 = 2^(8 + 4 + 1).',
      scene: {
        kind: 'array',
        headline: '13 = 8 + 4 + 1',
        showIndex: false,
        rows: [
          { label: 'bits of 13', values: bits },
          { label: 'worth', values: [8, 4, 2, 1] },
          { label: 'rung', values: [256, 16, 4, 2] },
        ],
        frames: [
          {
            hint: 'The 1 bits are worth 8, 4 and 1. They add up to 13.',
            marks: [
              { row: 0, from: 0, to: 1, tone: 'purple', style: 'ring' },
              { row: 0, from: 3, tone: 'purple', style: 'ring' },
              { row: 0, from: 2, tone: 'faint', style: 'cross' },
            ],
          },
          {
            hint: 'Multiply only the rungs under a 1: 256 × 16 × 2.',
            marks: [
              { row: 2, from: 0, to: 1, tone: 'green', style: 'fill' },
              { row: 2, from: 3, tone: 'green', style: 'fill' },
              { row: 2, from: 2, tone: 'faint', style: 'cross' },
            ],
            say: { text: '256 × 16 × 2 = 8192', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Bit by bit',
      title: 'Read the bits from the right',
      tone: 'green',
      body: [
        'The loop reads exp one bit at a time, **lowest bit first**. If the bit is 1, it multiplies the current base into [[green|result]].',
        'Then it always squares the base (the next rung) and shifts exp right, dropping the bit it just read.',
      ],
      note: 'The rung row writes the base each bit sees, before it is squared. exp >>= 1 then drops that bit: 13 → 6 → 3 → 1 → 0.',
      scene: {
        kind: 'array',
        headline: '2 to the 13, one bit per turn',
        rows: [
          { label: 'bits', values: bits },
          { label: 'rung', values: ['', '', '', ''] },
        ],
        frames: [
          {
            hint: 'Start: result = 1, base = 2, exp = 13 (1101).',
            board: [
              { label: 'result', value: '1' },
              { label: 'base', value: '2' },
              { label: 'exp', value: '13' },
            ],
          },
          {
            hint: 'Lowest bit is 1: result = 1 × 2 = 2. Square the base to 4; exp becomes 6.',
            values: [bits, ['', '', '', 2]],
            pointers: [{ at: 3, label: 'bit', tone: 'green' }],
            marks: [{ row: 1, from: 3, tone: 'green', style: 'fill' }],
            board: [
              { label: 'result', value: '1 × 2 = 2', tone: 'green' },
              { label: 'base', value: '2 × 2 = 4' },
              { label: 'exp', value: '13 → 6' },
            ],
          },
          {
            hint: 'Next bit is 0: skip. result stays 2. Square the base to 16; exp becomes 3.',
            values: [bits, ['', '', 4, 2]],
            pointers: [{ at: 2, label: 'bit', tone: 'green' }],
            marks: [
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'result', value: '2' },
              { label: 'base', value: '4 × 4 = 16' },
              { label: 'exp', value: '6 → 3' },
            ],
          },
          {
            hint: 'Bit is 1: result = 2 × 16 = 32. Square the base to 256; exp becomes 1.',
            values: [bits, ['', 16, 4, 2]],
            pointers: [{ at: 1, label: 'bit', tone: 'green' }],
            marks: [
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'result', value: '2 × 16 = 32', tone: 'green' },
              { label: 'base', value: '16 × 16 = 256' },
              { label: 'exp', value: '3 → 1' },
            ],
          },
          {
            hint: 'Bit is 1: result = 32 × 256 = 8192. Base squares to 65536; exp is 0: stop.',
            values: [bits, [256, 16, 4, 2]],
            pointers: [{ at: 0, label: 'bit', tone: 'green' }],
            marks: [
              { row: 1, from: 3, tone: 'green', style: 'fill' },
              { row: 1, from: 2, tone: 'faint', style: 'cross' },
              { row: 1, from: 0, to: 1, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'result', value: '32 × 256 = 8192', tone: 'green' },
              { label: 'base', value: '65536 (unused)' },
              { label: 'exp', value: '1 → 0' },
            ],
          },
        ],
      },
    },
    {
      id: 'edges',
      label: 'Zero and below',
      title: 'Zero and negative powers',
      tone: 'orange',
      body: [
        'If exp is **0**, the loop never runs and result stays 1. That covers 0 to the 0 as well, which this problem says is 1.',
        'If exp is **negative**, the true answer is a fraction like 1/2. This function returns [[orange|0]] right away instead.',
      ],
      note: 'The early return comes before the loop, so a negative exp never reaches it.',
      scene: {
        kind: 'cards',
        headline: 'Before the loop even starts',
        cards: [
          {
            title: 'exp = 0',
            lines: ['loop never runs', 'result stays 1', '0 to the 0 → 1'],
            value: '1',
            tone: 'green',
          },
          {
            title: 'exp < 0',
            lines: ['would be a fraction', 'return early', '2 to the −1 → 0'],
            value: '0',
            tone: 'orange',
          },
        ],
        footer: 'Everything else goes through the bit loop.',
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: '8192 layers',
      tone: 'pink',
      body: [
        '13 folds make [[pink|8192]] layers. The loop used 3 multiplications into result and 4 squarings: **7** instead of 13.',
        'The last squaring (65536) is never used. It runs just before exp hits 0.',
      ],
      note: 'Answer: 8192.',
      scene: {
        kind: 'array',
        headline: '2 to the 13 = 2^8 × 2^4 × 2^1',
        showIndex: false,
        rows: [
          { label: 'rungs used', values: [256, 16, 2] },
          { label: 'result', values: [8192] },
        ],
        frames: [
          {
            hint: '256 × 16 × 2 = 8192.',
            marks: [
              { row: 0, from: 0, to: 2, tone: 'green', style: 'fill' },
              { row: 1, from: 0, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'answer', value: '8192', tone: 'pink' },
              { label: 'multiplies', value: '7, not 13' },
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
        'exp&1 reads the lowest bit. result *= base takes a rung, base *= base climbs the ladder, and exp >>= 1 drops the bit just read.',
      ],
      note: 'Go’s int is 64 bits: a power too big for it wraps around to a wrong number.',
      scene: {
        kind: 'code',
        code: 'func powerXOfY(base int, exp int) int {\n\tif exp < 0 {\n\t\treturn 0\n\t}\n\tresult := 1\n\tfor exp > 0 {\n\t\tif exp&1 == 1 {\n\t\t\tresult *= base\n\t\t}\n\t\tbase *= base\n\t\texp >>= 1\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'if exp < 0',
            note: 'negative power: answer 0',
            tone: 'orange',
            role: 'guard',
            why: 'A negative power is a fraction like 1/2, which an int cannot hold, so the problem asks for 0 instead.',
          },
          {
            match: 'return 0',
            note: 'no whole-number answer',
            tone: 'orange',
            role: 'result',
            why: 'Answering early also keeps the loop from ever seeing a negative exp.',
          },
          {
            match: 'result := 1',
            note: 'start at 1 (exp 0 stays 1)',
            tone: 'teal',
            role: 'setup',
            why: 'Multiplying by 1 changes nothing, and with exp = 0 the loop never runs, so 1 is the right answer then too.',
          },
          {
            match: 'for exp > 0',
            note: 'one turn per bit of exp',
            tone: 'purple',
            role: 'loop',
            why: '13 is 1101 in binary, so the loop runs just 4 times instead of 13.',
          },
          {
            match: 'if exp&1 == 1',
            note: 'lowest bit 1? take this rung',
            tone: 'green',
            role: 'branch',
            why: 'A 1 bit means this rung (2¹, 2⁴, 2⁸ for 13) is part of 13 = 8 + 4 + 1.',
          },
          {
            match: 'result *= base',
            note: 'multiply the rung into result',
            tone: 'green',
            role: 'update',
            why: 'Powers add when rungs multiply: 2 → 2 × 16 = 32 → 32 × 256 = 8192.',
          },
          {
            match: 'base *= base',
            note: 'square: climb to the next rung',
            tone: 'orange',
            role: 'update',
            why: 'Squaring doubles the power, so base is ready for the next bit: 2 → 4 → 16 → 256.',
          },
          {
            match: 'exp >>= 1',
            note: 'drop the bit just read',
            tone: 'purple',
            role: 'update',
            why: 'Shifting right makes the next bit the lowest one: 13 → 6 → 3 → 1 → 0.',
          },
          {
            match: 'return result',
            note: '8192 layers',
            tone: 'pink',
            role: 'result',
            why: 'All the kept rungs multiplied together give 2¹³ = [[pink|8192]].',
          },
        ],
        cost: {
          time: 'one turn per bit of exp → O(log exp)',
          space: 'two numbers → O(1)',
        },
      },
    },
  ],
};

export default spec;
