import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): s = "([]{})" → true; counter-example "([)]" → false.
 * Instrumented Go trace of variants/iterative-pair-elimination.go
 * (each pass wipes every "()", then every "[]", then every "{}"):
 *   "([]{})": brackets only "([]{})"
 *     pass 1: () → "([]{})"  [] → "({})"  {} → "()"   changed
 *     pass 2: () → ""        [] → ""      {} → ""     changed
 *     pass 3: nothing to wipe, no change → return "" == "" → true
 *   "([)]": pass 1 wipes nothing, no change → return false ("([)]" is not empty).
 * Nested runs: "((()))" 4 passes; 100 nested brackets 51 passes; 10,000 nested 5,001 passes.
 */

const _ = '';

const spec: ScribbleSpec = {
  itemId: 'validate-parentheses-core',
  solution: {
    approachId: 'iterative-pair-elimination',
    label: 'Iterative pair elimination',
    file: 'variants/iterative-pair-elimination.go',
  },
  title: 'Validate Parentheses by wiping pairs',
  kicker: 'Wipe out every empty box, again and again, until nothing changes',
  steps: [
    {
      id: 'story',
      label: 'Boxes in boxes',
      title: 'Every box must be closed in order',
      tone: 'teal',
      body: [
        'Think of each opening bracket as opening a box: ( is a round box, [ a square box, { a curly box. A closing bracket shuts a box.',
        'The rule: you may only shut the box you opened **most recently**, and it must be the same kind. At the end, every box must be shut. Is **([]{})** neat?',
      ],
      note: 'The answer is just true or false.',
      scene: {
        kind: 'story',
        headline: 'Is ([]{}) closed in the right order?',
        props: [
          { icon: 'gift', label: 'Brackets', sub: '( [ ] { } )', tone: 'teal' },
          { icon: 'box', label: 'Open boxes', sub: 'newest on top', tone: 'purple' },
          { icon: 'trophy', label: 'All closed?', sub: 'true or false', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'open', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'shut', tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep wiping out pairs that sit side by side.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A stack, or wipe and repeat?',
      tone: 'pink',
      body: [
        'The main way reads the string once and keeps a stack of open boxes; each closer must match the top.',
        'This way needs no stack at all. It [[orange|wipes out]] every () [] {} whose two halves touch, and does it again and again. If the string shrinks to [[green|nothing]], it was neat.',
      ],
      note: 'Simpler to write, but slower: deep nesting needs many passes over the string.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check ([]{})',
        cards: [
          {
            title: 'Stack of openers',
            lines: ['newest opener on top', 'a closer must match it', 'one pass, the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Wipe pairs',
            lines: ['wipe touching () [] {}', 'repeat until no change', 'empty at the end? valid'],
            value: 'O(n²)',
            tone: 'green',
            icon: 'bomb',
            wins: true,
          },
        ],
        footer: 'Here we follow the wiping. It is the slower of the two.',
      },
    },
    {
      id: 'touching',
      label: 'Touching pairs',
      title: 'A touching pair is an empty box',
      tone: 'orange',
      body: [
        'Look for an opener with its own closer **right next to it**, like [ ]. Nothing is inside, so it is a box opened and shut at once: always fine. Wipe it out.',
        'Wiping it changes nothing else — but now its neighbours may touch, and they can be wiped too. The ( and ) on the outside are not touching yet.',
      ],
      note: 'The string is first copied with only its brackets; here every character is a bracket already.',
      scene: {
        kind: 'array',
        headline: 'Which pairs touch in ([]{})?',
        rows: [{ label: 's', values: ['(', '[', ']', '{', '}', ')'] }],
        frames: [
          {
            hint: '[ ] at 1–2 touch, and so do { } at 3–4: two empty boxes.',
            marks: [
              { from: 1, to: 2, tone: 'orange', style: 'ring' },
              { from: 3, to: 4, tone: 'orange', style: 'ring' },
            ],
            board: [{ label: 'touching', value: '[ ] and { }', tone: 'orange' }],
          },
          {
            hint: '( at 0 and ) at 5 are partners too, but the other boxes sit between them.',
            marks: [
              { from: 1, to: 4, tone: 'faint', style: 'fill' },
              { from: 0, tone: 'purple', style: 'ring' },
              { from: 5, tone: 'purple', style: 'ring' },
            ],
            hops: [{ from: 0, to: 5, tone: 'purple', label: 'not yet' }],
            say: { text: 'wipe the inside first; then they will touch', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'passes',
      label: 'Wipe and repeat',
      title: 'Wipe, close up, and go again',
      tone: 'green',
      body: [
        'One **pass** wipes every touching (), then every [], then every {}. The string closes up after each wipe.',
        'If a pass changed the string, do another. When a pass changes nothing, stop: an empty string means [[green|true]].',
      ],
      note: 'Blank boxes are where wiped brackets used to be: the string got shorter.',
      scene: {
        kind: 'array',
        headline: 'Shrinking ([]{})',
        rows: [{ label: 's', values: ['(', '[', ']', '{', '}', ')'] }],
        frames: [
          {
            hint: 'Pass 1. Wipe every touching (): there is none. The string stays "([]{})".',
            board: [
              { label: 'pass', value: '1', tone: 'purple' },
              { label: 'wipe', value: '()', tone: 'orange' },
              { label: 'found', value: 'none' },
            ],
          },
          {
            hint: 'Now wipe every touching []: the [ ] at 1–2 go.',
            marks: [{ from: 1, to: 2, tone: 'red', style: 'cross' }],
            board: [
              { label: 'pass', value: '1', tone: 'purple' },
              { label: 'wipe', value: '[]', tone: 'orange' },
              { label: 'found', value: '1 pair', tone: 'red' },
            ],
          },
          {
            hint: 'The string closes up: "({})". Now wipe every touching {}.',
            fresh: true,
            values: [['(', '{', '}', ')', _, _]],
            marks: [{ from: 1, to: 2, tone: 'red', style: 'cross' }],
            board: [
              { label: 'pass', value: '1', tone: 'purple' },
              { label: 'wipe', value: '{}', tone: 'orange' },
              { label: 'found', value: '1 pair', tone: 'red' },
            ],
          },
          {
            hint: 'End of pass 1: "()". It changed, so do another pass.',
            fresh: true,
            values: [['(', ')', _, _, _, _]],
            marks: [{ from: 0, to: 1, tone: 'orange', style: 'ring' }],
            board: [
              { label: 'pass', value: '1 done', tone: 'purple' },
              { label: 'string', value: '"()"', tone: 'blue' },
              { label: 'changed', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Pass 2. Wipe every touching (): the last ( ) go.',
            marks: [{ from: 0, to: 1, tone: 'red', style: 'cross' }],
            board: [
              { label: 'pass', value: '2', tone: 'purple' },
              { label: 'wipe', value: '()', tone: 'orange' },
              { label: 'found', value: '1 pair', tone: 'red' },
            ],
          },
          {
            hint: 'The string is empty. [] and {} find nothing. It changed, so one more pass.',
            fresh: true,
            values: [[_, _, _, _, _, _]],
            board: [
              { label: 'pass', value: '2 done', tone: 'purple' },
              { label: 'string', value: '"" (empty)', tone: 'blue' },
              { label: 'changed', value: 'yes', tone: 'green' },
            ],
          },
          {
            hint: 'Pass 3: nothing to wipe, no change. Stop. The string is empty → true.',
            board: [
              { label: 'pass', value: '3', tone: 'purple' },
              { label: 'changed', value: 'no', tone: 'red' },
              { label: 'gives', value: 'true', tone: 'green' },
            ],
            say: { text: 'no change and nothing left: valid', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Nothing left: valid',
      tone: 'pink',
      body: [
        'Three pairs were wiped: [ ] and { } in pass 1, then ( ) in pass 2. Pass 3 found nothing to do, and the string was [[green|empty]].',
        'So "([]{})" is valid: the answer is [[pink|true]].',
      ],
      note: 'Answer: true. The third pass only checks that nothing changes.',
      scene: {
        kind: 'array',
        headline: 'Three pairs wiped, nothing left',
        rows: [{ label: 's', values: ['(', '[', ']', '{', '}', ')'] }],
        frames: [
          {
            hint: 'Every bracket was wiped as part of a pair: the boxes were neat.',
            marks: [{ from: 0, to: 5, tone: 'green', style: 'done' }],
            hops: [
              { from: 2, to: 1, tone: 'green' },
              { from: 4, to: 3, tone: 'green' },
              { from: 5, to: 0, tone: 'green' },
            ],
            board: [
              { label: 'passes', value: '3', tone: 'purple' },
              { label: 'answer', value: 'true', tone: 'pink' },
            ],
            say: { text: 'next == "" → true ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'stuck',
      label: 'Watch ([)] get stuck',
      title: 'When nothing touches',
      tone: 'red',
      body: [
        'Now try **([)]**. Look for a touching pair: ( [ no, [ ) no, ) ] no. Not one () [] or {} sits side by side.',
        'So the very first pass changes nothing, and the code stops. The string is not empty, so the answer is [[red|false]].',
      ],
      note: '"(()" and "())" end the same way: a lone bracket that can never be wiped.',
      scene: {
        kind: 'array',
        headline: 'No pair touches in ([)]',
        rows: [{ label: 's', values: ['(', '[', ')', ']'] }],
        frames: [
          {
            hint: 'Pass 1: no "()", no "[]", no "{}" anywhere. Each neighbour pair is the wrong kind.',
            marks: [{ from: 1, to: 2, tone: 'red', style: 'ring' }],
            board: [
              { label: 'pass', value: '1', tone: 'purple' },
              { label: 'found', value: 'none', tone: 'red' },
            ],
          },
          {
            hint: 'No change, so stop. Four brackets are left over → return false.',
            marks: [{ from: 0, to: 3, tone: 'red', style: 'cross' }],
            board: [
              { label: 'changed', value: 'no', tone: 'red' },
              { label: 'left over', value: '"([)]"', tone: 'red' },
              { label: 'gives', value: 'false', tone: 'red' },
            ],
            say: { text: 'stuck with brackets left: false', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Deep boxes',
      title: 'Deep boxes need many passes',
      tone: 'purple',
      body: [
        'In ((( ))) only the innermost pair touches, so each pass wipes just **one** layer. n brackets nested this deep need n ÷ 2 passes, plus one to see that nothing changed.',
        'Every pass reads the whole string that is left, so the work grows like n × n.',
      ],
      note: 'The stack reads each bracket once: 6, 100 or 10,000 looks.',
      scene: {
        kind: 'growth',
        headline: 'Passes for brackets nested like ((( )))',
        rows: [
          { left: '6 nested', right: '4 passes' },
          { left: '100 nested', right: '51 passes' },
          { left: '10,000 nested', right: '5,001 passes' },
        ],
        mood: 'worried',
        footer: 'Those 5,001 passes start on 25 million characters in all.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The first loop copies just the brackets. Then each turn of the endless for loop is one pass: three ReplaceAll calls wipe the touching pairs. When a pass changes nothing, the string is checked for emptiness.',
      ],
      note: 'ReplaceAll wipes every touching pair it finds in one sweep, left to right.',
      scene: {
        kind: 'code',
        code: 'import "strings"\n\nfunc validateParentheses(str string) bool {\n\tvar brackets strings.Builder\n\tfor _, character := range str {\n\t\tif character == \'(\' || character == \')\' ||\n\t\t\tcharacter == \'[\' || character == \']\' ||\n\t\t\tcharacter == \'{\' || character == \'}\' {\n\t\t\tbrackets.WriteRune(character)\n\t\t}\n\t}\n\tremaining := brackets.String()\n\tfor {\n\t\tnext := strings.ReplaceAll(remaining, "()", "")\n\t\tnext = strings.ReplaceAll(next, "[]", "")\n\t\tnext = strings.ReplaceAll(next, "{}", "")\n\t\tif next == remaining {\n\t\t\treturn next == ""\n\t\t}\n\t\tremaining = next\n\t}\n}\n',
        notes: [
          {
            match: 'var brackets strings.Builder',
            note: 'a copy with only the brackets',
            tone: 'blue',
            role: 'setup',
            why: 'Other characters would stop "()" from touching, so we strip them first.',
          },
          {
            match: 'for _, character := range str',
            note: 'look at every character',
            tone: 'blue',
            role: 'loop',
            why: 'One pass over the input builds the bracket-only copy.',
          },
          {
            match: "if character == '(' ||",
            note: 'a bracket?',
            tone: 'blue',
            role: 'compare',
            why: 'Only the six bracket characters are kept.',
          },
          {
            match: "character == '[' ||",
            note: 'square ones…',
            tone: 'blue',
            role: 'compare',
            why: 'The test runs over three lines, one pair of brackets per line.',
          },
          {
            match: "character == '{' ||",
            note: '…and curly ones',
            tone: 'blue',
            role: 'compare',
            why: 'Curly brackets complete the set of six.',
          },
          {
            match: 'brackets.WriteRune(character)',
            note: 'keep brackets, drop anything else',
            tone: 'blue',
            role: 'push',
            why: 'Our example is all brackets, so the copy is "([]{})" unchanged.',
          },
          {
            match: 'remaining := brackets.String()',
            note: 'the string we keep shrinking',
            tone: 'purple',
            role: 'setup',
            why: 'Each pass works on what the previous pass left.',
          },
          {
            match: 'for {',
            note: 'one pass per turn',
            tone: 'purple',
            role: 'loop',
            why: 'The loop has no fixed end: it stops only when a pass wipes nothing.',
          },
          {
            match: 'next := strings.ReplaceAll(remaining, "()"',
            note: 'wipe every touching ()',
            tone: 'orange',
            role: 'update',
            why: 'A touching pair is always valid, so removing it never changes the answer.',
          },
          {
            match: 'next = strings.ReplaceAll(next, "[]"',
            note: 'then every []',
            tone: 'orange',
            role: 'update',
            why: 'Pass 1 turns "([]{})" into "({})" here.',
          },
          {
            match: 'next = strings.ReplaceAll(next, "{}"',
            note: 'then every {}',
            tone: 'orange',
            role: 'update',
            why: 'Then "({})" becomes "()", ready for pass 2.',
          },
          {
            match: 'if next == remaining',
            note: 'nothing wiped this pass? stop',
            tone: 'red',
            role: 'compare',
            why: 'No change means no touching pairs are left, so more passes would do nothing.',
          },
          {
            match: 'return next == ""',
            note: 'empty → true, leftovers → false',
            tone: 'pink',
            role: 'result',
            why: '"([]{})" ends empty, so true; "([)]" never shrinks, so false.',
          },
          {
            match: 'remaining = next',
            note: 'it shrank: go again',
            tone: 'green',
            role: 'update',
            why: 'Wiping inner pairs makes outer ones touch. Cost: deep nesting needs many passes, O(n²) in all.',
          },
        ],
        cost: {
          time: 'up to n ÷ 2 + 1 passes, each reads the string → O(n²)',
          space: 'the bracket copy and each shorter string → O(n)',
        },
      },
    },
  ],
};

export default spec;
