import { requireStackQueueProblem } from '../problems/sceneStackQueueProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

const VALIDATE_PARENTHESES_MOTIFS = [
  'pending-openers',
  'top-only-reach',
  'empty-stack-guard',
] as const satisfies readonly SceneMotifId[];

const DECODE_STRING_MOTIFS = [
  'pending-openers',
  'banked-prefix',
  'top-only-reach',
] as const satisfies readonly SceneMotifId[];

const SIMPLIFY_PATH_MOTIFS = [
  'top-only-reach',
  'empty-stack-guard',
  'drain-at-end',
] as const satisfies readonly SceneMotifId[];

const BASIC_CALCULATOR_MOTIFS = [
  'carried-sign',
  'banked-prefix',
  'pending-openers',
] as const satisfies readonly SceneMotifId[];

const CALCULATE_INFIX_MOTIFS = [
  'monotonic-stack',
  'top-only-reach',
  'empty-stack-guard',
] as const satisfies readonly SceneMotifId[];

const CALCULATE_POSTFIX_MOTIFS = [
  'top-only-reach',
  'pop-order',
  'empty-stack-guard',
] as const satisfies readonly SceneMotifId[];

const INFIX_TO_POSTFIX_MOTIFS = [
  'monotonic-stack',
  'top-only-reach',
  'drain-at-end',
] as const satisfies readonly SceneMotifId[];

export const STACK_QUEUE_SCENE_ENTRIES_PART_1 = [
  {
    problem: requireStackQueueProblem('validate-parentheses-core'),
    eyebrow: 'Nesting must match',
    method: 'Opener stack · only the top may close',
    accent: 'amber',
    requiredMotifIds: VALIDATE_PARENTHESES_MOTIFS,
    samples: [
      {
        id: 'validate-parentheses-innermost-on-top',
        title: 'Innermost On Top',
        trigger: 'Closer legal only against the top',
        story:
          'Two openers still wait unclosed with the innermost on top, and only that top opener is reachable, so the guard confirms the stack is not empty and the square closer pops it, closing that pair.',
        art: drawn({
          archetype: 'rail',
          caption: 'the top decides the closer',
          // "([{}])" at i = 4: "{" and "}" have already resolved, so the stack is "(" then "[".
          values: [1, 2, 3, 4, 5, 6],
          labels: ['(', '[', '{', '}', ']', ')'],
          marks: [1, 4],
          hollowMarks: [2, 3],
          cursors: [{ at: 4, label: 'closer ]', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'still unclosed' },
          note: 'top is [',
        }),
        motifIds: VALIDATE_PARENTHESES_MOTIFS,
      },
      {
        id: 'validate-parentheses-wrong-closer',
        title: 'Wrong Closer',
        trigger: 'Balanced count, illegal pairing',
        story:
          'A counter calls "([)]" balanced — two openers, two closers, never below zero — but when the round closer arrives the guard looks before popping and finds a square opener on top, the innermost and only reachable one, so the string fails.',
        art: drawn({
          archetype: 'rail',
          caption: 'type, not count',
          // "([)]" at i = 2: the stack is "(" then "[", and ")" meets "[".
          values: [1, 2, 3, 4],
          labels: ['(', '[', ')', ']'],
          marks: [1, 2],
          cursors: [{ at: 2, label: 'closer )', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'unclosed openers' },
          note: 'mismatch',
        }),
        motifIds: VALIDATE_PARENTHESES_MOTIFS,
      },
      {
        id: 'validate-parentheses-left-standing',
        title: 'Left Standing',
        trigger: 'Scan ends with openers standing',
        story:
          'Nothing ever mismatched, yet three openers still stand unclosed when the scan ends, each reachable only in turn from the top, so the closing emptiness check rejects the string.',
        art: drawn({
          archetype: 'rail',
          caption: 'scan ends, stack full',
          // "(((": three openers still standing when the scan ends.
          values: [1, 2, 3],
          labels: ['(', '(', '('],
          marks: [2],
          cursors: [{ at: 2, label: 'end of scan', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'unclosed' },
          note: 'empty check fails',
        }),
        motifIds: VALIDATE_PARENTHESES_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-decode-string'),
    eyebrow: 'Nested repeats',
    method: 'Count stack + prefix stack · expand on ]',
    accent: 'ice',
    requiredMotifIds: DECODE_STRING_MOTIFS,
    samples: [
      {
        id: 'decode-string-bank-then-reset',
        title: 'Bank Then Reset',
        trigger: 'Open bracket banks count and prefix',
        story:
          'Meeting the second bracket, the yard banks count two with the prefix a and starts a fresh empty segment, because the openers stack innermost-on-top and that banked prefix waits until its bracket closes.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'bank the count and prefix',
          // "3[a2[c]]" at the inner "[": counts 3 then 2 banked, prefixes "" then "a".
          values: [1, 2, 3, 4, 5, 6, 7, 8],
          labels: ['3', '[', 'a', '2', '[', 'c', ']', ']'],
          secondary: [2],
          secondaryLabels: ['count banked'],
          marks: [4],
          focus: 4,
          band: { label: 'banked: (3, "") then (2, "a")' },
          note: 'segment resets',
        }),
        motifIds: DECODE_STRING_MOTIFS,
      },
      {
        id: 'decode-string-repeat-then-attach',
        title: 'Repeat Then Attach',
        trigger: 'Closing bracket pops count and prefix',
        story:
          'The innermost opener closes first: count two comes off the top with its banked prefix a, the current segment c doubles to cc, and a plus cc reattaches as acc.',
        art: drawn({
          archetype: 'rail',
          caption: 'pop, repeat, reattach',
          // "3[a2[c]]" after the inner close: count 2 has just popped, count 3 is still stacked.
          values: [3, 2],
          labels: ['3', '2'],
          marks: [1],
          cursors: [{ at: 1, label: 'popped 2', tone: 'pivot' }],
          band: { from: 0, to: 0, label: 'counts left' },
          note: 'segment is acc',
        }),
        motifIds: DECODE_STRING_MOTIFS,
      },
      {
        id: 'decode-string-outer-count-last',
        title: 'Outer Count Last',
        trigger: 'Inner finishes before the outer count',
        story:
          'Only when the inner segment is whole does the outer opener reach the top, handing back count three with its banked prefix, so the segment acc becomes accaccacc.',
        art: drawn({
          archetype: 'rail',
          caption: 'the outer count applies last',
          values: [1, 2, 3, 4, 5, 6, 7, 8, 9],
          labels: ['a', 'c', 'c', 'a', 'c', 'c', 'a', 'c', 'c'],
          marks: [0, 1, 2],
          band: { from: 0, to: 8, label: 'acc × 3' },
          note: 'output is 9 long',
        }),
        motifIds: DECODE_STRING_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-simplify-path'),
    eyebrow: 'Canonical absolute path',
    method: 'Name stack · dots pop, empties vanish',
    accent: 'amber',
    requiredMotifIds: SIMPLIFY_PATH_MOTIFS,
    samples: [
      {
        id: 'simplify-path-names-from-root',
        title: 'Names From Root',
        trigger: 'Join the stack for the answer',
        story:
          'Empty parts and single dots are discarded, so the name stack holds home then foo with only foo reachable on top; nothing has popped yet, and whatever is still stacked when the input ends is joined into the answer.',
        art: drawn({
          archetype: 'rail',
          caption: 'names from root down',
          // "/home//foo/../bar/" split on "/": two empties and a trailing empty.
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['·', 'home', '·', 'foo', '..', 'bar', '·'],
          marks: [1, 3],
          hollowMarks: [0, 2, 6],
          cursors: [{ at: 4, label: 'next: ..', tone: 'read' }],
          band: { from: 1, to: 3, label: 'pushed so far' },
          note: 'empties are noise',
        }),
        motifIds: SIMPLIFY_PATH_MOTIFS,
      },
      {
        id: 'simplify-path-two-dots-pop',
        title: 'Two Dots Pop',
        trigger: 'Double dot removes one name',
        story:
          'Reaching the double dot, the guard confirms the name stack is not empty and pops foo, the only name reachable on top; foo went in once and comes out once, so home is all that is left to join with bar when the input ends.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'two dots pop one name',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['·', 'home', '·', 'foo', '..', 'bar', '·'],
          secondary: [1],
          secondaryLabels: ['names stacked'],
          marks: [3],
          focus: 3,
          band: { label: '.. pops foo; root is the floor' },
          note: 'home survives',
        }),
        motifIds: [...SIMPLIFY_PATH_MOTIFS, 'amortized-once'],
      },
      {
        id: 'simplify-path-root-holds',
        title: 'Root Holds',
        trigger: 'Double dot at root pops nothing',
        story:
          'At root the name stack is already empty, so the guard refuses the pop and the double dot removes nothing; with no top to reach, the end-of-input join produces the one answer that carries no name at all.',
        art: drawn({
          archetype: 'rail',
          caption: 'root is the floor',
          // "/../" split on "/": empty, "..", empty.
          values: [1, 2, 3],
          labels: ['·', '..', '·'],
          marks: [1],
          hollowMarks: [0, 2],
          cursors: [{ at: 1, label: '.. at root', tone: 'pivot' }],
          band: { from: 1, to: 1, label: 'stack stays empty' },
          note: 'answer is /',
        }),
        motifIds: SIMPLIFY_PATH_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-basic-calculator'),
    eyebrow: 'Plus, minus, parentheses',
    method: 'Carry a sign · bank res at every (',
    accent: 'ice',
    requiredMotifIds: BASIC_CALCULATOR_MOTIFS,
    samples: [
      {
        id: 'basic-calculator-sign-rides-ahead',
        title: 'Sign Rides Ahead',
        trigger: 'Operators only set the carried sign',
        story:
          'Minus never subtracts alone; it becomes a sign carried to the next number, and the opener joins the unclosed brackets with that sign and the running result banked aside until its closer returns them.',
        art: drawn({
          archetype: 'rail',
          caption: 'the sign rides ahead',
          // "1-(2+3)" at "(": res = 1 and sign = −1 are pushed, then res restarts at 0.
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['1', '−', '(', '2', '+', '3', ')'],
          marks: [1, 2],
          cursors: [{ at: 2, label: 'push 1, −', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'res 1 · sign −' },
          note: 'res restarts at 0',
        }),
        motifIds: BASIC_CALCULATOR_MOTIFS,
      },
      {
        id: 'basic-calculator-fresh-level',
        title: 'Fresh Level',
        trigger: 'Inside the bracket, res restarts',
        story:
          'Behind the innermost unclosed opener the carried sign resets to plus and the running result restarts at zero, reaching five, while one and its minus stay banked until that bracket closes.',
        art: drawn({
          archetype: 'rail',
          caption: 'the inner level restarts',
          // Outer level res = 1, inner level res = 2 + 3 = 5.
          values: [1, 5],
          labels: ['1', '5'],
          marks: [1],
          cursors: [{ at: 1, label: 'res 5', tone: 'left' }],
          band: { from: 0, to: 0, label: 'banked res' },
          note: 'sign −1 banked',
        }),
        motifIds: BASIC_CALCULATOR_MOTIFS,
      },
      {
        id: 'basic-calculator-fold-the-level',
        title: 'Fold The Level',
        trigger: 'Close: outer + saved sign × inner',
        story:
          'Closing the innermost opener hands back the banked one and its carried sign, folding five in as one minus five, so that sign spends itself on the whole bracket, not on its first term.',
        art: drawn({
          archetype: 'skyline',
          caption: 'one minus five',
          values: [1, 5],
          labels: ['outer 1', 'inner 5'],
          marks: [1],
          bandFit: 'enclose',
          band: { from: 0, to: 1, label: 'sign applies to all of it' },
          note: 'answer −4',
        }),
        motifIds: BASIC_CALCULATOR_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-calculate-infix'),
    eyebrow: 'Precedence in one pass',
    method: 'Two stacks · flush on equal or stronger',
    accent: 'amber',
    requiredMotifIds: CALCULATE_INFIX_MOTIFS,
    samples: [
      {
        id: 'calculate-infix-weaker-waits',
        title: 'Weaker Waits',
        trigger: 'Star outranks minus, so minus waits',
        story:
          'When the star arrives, the guard reads only the top of the operator stack: minus binds more loosely, so nothing pops and the star is filed above it; three then joins ten and two below while the ranks rise upward.',
        art: drawn({
          archetype: 'rail',
          caption: 'a weaker operator waits',
          // "10-2*3+4" just after 3 is read: numbers 10, 2, 3; operators − then × wait above.
          values: [1, 2, 3, 4, 5],
          labels: ['10', '−', '2', '×', '3'],
          marks: [3, 4],
          cursors: [{ at: 4, label: '3 files', tone: 'left' }],
          band: { from: 1, to: 3, label: '− waits under ×' },
          note: 'rank rises upward',
        }),
        motifIds: CALCULATE_INFIX_MOTIFS,
      },
      {
        id: 'calculate-infix-plus-flushes-two',
        title: 'Plus Flushes Two',
        trigger: 'Equal or stronger settles first',
        story:
          'Plus arrives weakest, so the stack unwinds from the top while the guard still finds an operator there: the star pops its right operand then its left to make six, then minus pops ten minus six, leaving four before plus is filed and the ranks rise again.',
        art: drawn({
          archetype: 'rail',
          caption: 'flush before filing',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['10', '−', '2', '×', '3', '+', '4'],
          marks: [1, 3],
          cursors: [{ at: 5, label: '+ waits', tone: 'pivot' }],
          band: { from: 1, to: 4, label: 'both settle first' },
          note: 'numbers: 4',
        }),
        motifIds: [...CALCULATE_INFIX_MOTIFS, 'pop-order'],
      },
      {
        id: 'calculate-infix-ties-go-left',
        title: 'Ties Go Left',
        trigger: 'Equal precedence reduces on ≥',
        story:
          'Two minuses tie, so the waiting minus is read off the top and reduced before the new one is filed — right operand popped first, then left — the ranks never hold an equal pair, and ten minus two minus three settles to five.',
        art: drawn({
          archetype: 'rail',
          caption: 'ties reduce left to right',
          values: [1, 2, 3, 4, 5],
          labels: ['10', '−', '2', '−', '3'],
          marks: [1],
          cursors: [{ at: 3, label: 'second −', tone: 'pivot' }],
          band: { from: 0, to: 2, label: '10 − 2 settles first' },
          note: '5, not 11',
        }),
        motifIds: [...CALCULATE_INFIX_MOTIFS, 'pop-order'],
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-calculate-postfix'),
    eyebrow: 'Operands already ordered',
    method: 'One stack · second pop is the left',
    accent: 'ice',
    requiredMotifIds: CALCULATE_POSTFIX_MOTIFS,
    samples: [
      {
        id: 'calculate-postfix-operator-takes-two',
        title: 'Operator Takes Two',
        trigger: 'Operator pops exactly two values',
        story:
          'Only the top of the stack is reachable, and in a well-formed expression the top two values are exactly the operands of the arriving star: four pops first as the right, three second as the left, and twelve goes back on.',
        art: drawn({
          archetype: 'rail',
          caption: 'the operator takes the top two',
          // "2 3 4 * +": the stack holds 2, 3, 4 when "*" arrives.
          values: [2, 3, 4, 1],
          labels: ['2', '3', '4', '×'],
          marks: [1, 2],
          cursors: [{ at: 3, label: '× arrives', tone: 'pivot' }],
          band: { from: 1, to: 2, label: 'operands' },
          note: 'push 12 back',
        }),
        motifIds: CALCULATE_POSTFIX_MOTIFS,
      },
      {
        id: 'calculate-postfix-second-pop-left',
        title: 'Second Pop Left',
        trigger: 'Pop right first, then left',
        story:
          'Thirteen and five wait with five on top, the only slot reachable: the slash pops five first as the right operand and thirteen second as the left, so it is thirteen over five, never five over thirteen.',
        art: drawn({
          archetype: 'rail',
          caption: 'the right operand pops first',
          values: [1, 2, 3],
          labels: ['13', '5', '/'],
          marks: [0, 1],
          cursors: [{ at: 2, label: 'a op b', tone: 'pivot' }],
          band: { from: 0, to: 1, label: '13 ÷ 5, never 5 ÷ 13' },
          note: 'answer 2',
        }),
        motifIds: CALCULATE_POSTFIX_MOTIFS,
      },
      {
        id: 'calculate-postfix-one-value-remains',
        title: 'One Value Remains',
        trigger: 'Tokens gone, one value standing',
        story:
          'The last plus takes twelve off the top as its right operand and two as its left, giving fourteen, and one value standing alone is what a well-formed postfix expression must leave — a second operator would find too little to pop.',
        art: drawn({
          archetype: 'rail',
          caption: 'one value left standing',
          values: [14],
          labels: ['14'],
          marks: [0],
          band: { from: 0, to: 0, label: 'answer' },
          note: 'two left = malformed',
        }),
        motifIds: CALCULATE_POSTFIX_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-infix-to-postfix'),
    eyebrow: 'Rewrite, never evaluate',
    method: 'Operand out · operator waits by rank',
    accent: 'amber',
    requiredMotifIds: INFIX_TO_POSTFIX_MOTIFS,
    samples: [
      {
        id: 'infix-to-postfix-operands-run-straight',
        title: 'Operands Run Straight',
        trigger: 'Operands never wait anywhere',
        story:
          'Operands go straight to the output the moment they are read, while plus and star wait in rising rank with only the top one ever compared, so nothing has drained yet.',
        art: drawn({
          archetype: 'rail',
          caption: 'operands go straight out',
          // "1+2*3-4" at "3": output "123", operator stack + then *.
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['1', '+', '2', '*', '3', '-', '4'],
          marks: [0, 2, 4],
          cursors: [{ at: 4, label: 'out: 123', tone: 'write' }],
          band: { from: 1, to: 3, label: 'stack: + then *' },
          note: 'rank rises upward',
        }),
        motifIds: INFIX_TO_POSTFIX_MOTIFS,
      },
      {
        id: 'infix-to-postfix-minus-empties-both',
        title: 'Minus Empties Both',
        trigger: 'Weaker operator pops the taller rank',
        story:
          'Minus binds loosest, so the stack unwinds from the top into the output, star before plus, and the ranks are empty again before minus takes its place on top.',
        art: drawn({
          archetype: 'rail',
          caption: 'the weakest empties the stack',
          // "1+2*3-4": + and * are stacked when - arrives and drains them.
          values: [1, 2, 3],
          labels: ['+', '*', '-'],
          marks: [2],
          cursors: [{ at: 2, label: '- arrives', tone: 'pivot' }],
          band: { from: 0, to: 1, label: 'pop * then +' },
          note: 'the pops yield 123*+',
        }),
        motifIds: INFIX_TO_POSTFIX_MOTIFS,
      },
      {
        id: 'infix-to-postfix-final-drain',
        title: 'Final Drain',
        trigger: 'Scan ends · flush what remains',
        story:
          'The scan ends with minus still stacked, so the end-of-input drain takes it off the top and onto the output, and skipping that flush would silently lose the final operator.',
        art: drawn({
          archetype: 'rail',
          caption: 'flush what is left',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['1', '2', '3', '*', '+', '4', '-'],
          marks: [6],
          cursors: [{ at: 6, label: 'last pop', tone: 'write' }],
          band: { from: 0, to: 5, label: 'output before the flush' },
          note: '123*+4-',
        }),
        motifIds: INFIX_TO_POSTFIX_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
