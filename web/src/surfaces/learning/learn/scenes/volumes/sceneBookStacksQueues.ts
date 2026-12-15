import { requireStackQueueProblem } from '../problems/sceneStackQueueProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The loading yard: a stack of plates where only the top is reachable, a queue
 * lane where the front is served and the back receives, and a deque open at
 * both ends. Every scene here is a moment the algorithm genuinely reaches, on
 * one small worked example per problem.
 *
 * The volume now speaks in its own vocabulary: the unclosed openers with the
 * innermost on top, the top-only reach, the look-before-you-pop guard, the
 * prefix banked until a bracket closes, the right-to-left walk, and the
 * once-in-once-out accounting behind the deque. Tokens from other volumes
 * appear only where the picture is genuinely theirs — a stack that really is
 * monotonic, a maximum that really is the best wall seen so far.
 */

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

const PREFIX_TO_POSTFIX_MOTIFS = [
  'reverse-scan',
  'top-only-reach',
  'pop-order',
] as const satisfies readonly SceneMotifId[];

const OCEAN_VIEW_MOTIFS = [
  'reverse-scan',
  'monotonic-stack',
  'trusted-max',
] as const satisfies readonly SceneMotifId[];

const SLIDING_WINDOW_MAX_MOTIFS = [
  'fixed-window',
  'index-not-value',
  'amortized-once',
] as const satisfies readonly SceneMotifId[];

const RAIN_YARD_MOTIFS = [
  'trusted-max',
  'limiting-wall',
  'basin-fill',
  'inward-squeeze',
] as const satisfies readonly SceneMotifId[];

const QUEUE_WITH_MAX_MOTIFS = [
  'queue-lane',
  'shadow-structure',
  'dominated-drop',
] as const satisfies readonly SceneMotifId[];

const STACK_WITH_MIN_MOTIFS = [
  'carried-minimum',
  'top-only-reach',
  'empty-stack-guard',
] as const satisfies readonly SceneMotifId[];

/** Stacks & queues: the plate stack, the served lane, and the deque open at both ends. */
export const STACK_QUEUE_SCENE_ENTRIES = [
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
  {
    problem: requireStackQueueProblem('prep-stacks-queues-prefix-to-postfix'),
    eyebrow: 'Same stack, backwards',
    method: 'Right-to-left scan · pop left first',
    accent: 'ice',
    requiredMotifIds: PREFIX_TO_POSTFIX_MOTIFS,
    samples: [
      {
        id: 'prefix-to-postfix-read-it-backwards',
        title: 'Read It Backwards',
        trigger: 'Start at the last token',
        story:
          'The right-to-left walk starts at D, so C lands on top of D, and the first operator it meets, minus, finds exactly its own two operands on top, the left one uppermost.',
        art: drawn({
          archetype: 'rail',
          caption: 'the right-to-left token sweep',
          // "*+AB-CD" scanned right to left: D and C are filed before "-" is read.
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['*', '+', 'A', 'B', '-', 'C', 'D'],
          marks: [5, 6],
          cursors: [{ at: 4, label: 'scan', tone: 'right' }],
          band: { from: 5, to: 6, label: 'C and D already filed' },
          note: 'read right to left',
        }),
        motifIds: PREFIX_TO_POSTFIX_MOTIFS,
      },
      {
        id: 'prefix-to-postfix-first-pop-left',
        title: 'First Pop Left',
        trigger: 'Reverse scan flips the pop order',
        story:
          'Meeting minus, the right-to-left walk takes C off the top first and D second, giving CD minus: postfix evaluation’s rule that the second pop is the left operand comes out mirrored here, where the first pop is.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'first pop is the left operand',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['*', '+', 'A', 'B', '-', 'C', 'D'],
          secondary: [2],
          secondaryLabels: ['operands popped'],
          marks: [5, 6],
          focus: 4,
          band: { label: 'C first, then D, giving CD-' },
          note: 'a then b',
        }),
        motifIds: PREFIX_TO_POSTFIX_MOTIFS,
      },
      {
        id: 'prefix-to-postfix-one-string-left',
        title: 'One String Left',
        trigger: 'Scan ends with a single string',
        story:
          'The right-to-left walk finishes on the star, which takes the two remaining strings off the top — left one first — into AB plus CD minus star, the one string a well-formed prefix expression can leave.',
        art: drawn({
          archetype: 'rail',
          caption: 'one string at the end',
          values: [1, 2, 3, 4, 5, 6, 7],
          labels: ['A', 'B', '+', 'C', 'D', '-', '*'],
          marks: [2, 5, 6],
          band: { from: 0, to: 6, label: 'AB+CD-*' },
          note: 'the only string left',
        }),
        motifIds: PREFIX_TO_POSTFIX_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-buildings-with-an-ocean-view'),
    eyebrow: 'Who sees the water',
    method: 'Walk back from the ocean · keep records',
    accent: 'amber',
    requiredMotifIds: OCEAN_VIEW_MOTIFS,
    samples: [
      {
        id: 'ocean-view-back-from-water',
        title: 'Back From Water',
        trigger: 'Start at the ocean, walk inland',
        story:
          'The right-to-left walk starts at the last building, which always sees water, and the trusted maximum behind it — the tallest seen so far — rises to one, a decreasing stack of survivors collapsed into one number.',
        art: drawn({
          archetype: 'skyline',
          caption: 'walk back from the ocean',
          // heights [4,3,2,3,1], ocean on the right; index 4 is recorded first.
          values: [4, 3, 2, 3, 1],
          marks: [4],
          cursors: [{ at: 4, label: 'maxRight 1', tone: 'right' }],
          note: 'the last always sees',
        }),
        motifIds: OCEAN_VIEW_MOTIFS,
      },
      {
        id: 'ocean-view-equal-blocks-view',
        title: 'Equal Blocks View',
        trigger: 'Equal height already blocks it',
        story:
          'Building 1 only ties the trusted maximum 3 that building 3 set, and the right-to-left walk needs strictly taller, so building 1 is blocked; the survivor stack agrees, popping building 1 when building 3 arrives because 3 ≤ 3.',
        art: drawn({
          archetype: 'skyline',
          caption: 'equal height blocks the view',
          values: [4, 3, 2, 3, 1],
          marks: [1, 3],
          cursors: [{ at: 1, label: '3 vs 3', tone: 'right' }],
          bandFit: 'enclose',
          band: { from: 1, to: 3, label: 'not strictly taller' },
          note: 'use >, never ≥',
        }),
        motifIds: OCEAN_VIEW_MOTIFS,
      },
      {
        id: 'ocean-view-records-reversed',
        title: 'Records, Reversed',
        trigger: 'Collected right to left · reverse',
        story:
          'Only record heights survive, so the right-to-left walk collects four, three and zero as the trusted maximum climbs; that one running best stands in for the whole decreasing stack, and reversing gives zero, three, four.',
        art: drawn({
          archetype: 'rail',
          caption: 'reverse the collected indices',
          values: [4, 3, 2, 3, 1],
          labels: ['4', '3', '2', '3', '1'],
          marks: [0, 3, 4],
          hollowMarks: [1, 2],
          cursors: [{ at: 0, label: 'last recorded', tone: 'right' }],
          band: { from: 0, to: 4, label: 'answer 0 · 3 · 4' },
          note: 'reverse at the end',
        }),
        motifIds: [...OCEAN_VIEW_MOTIFS, 'running-best'],
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-find-max-in-sliding-window'),
    eyebrow: 'Every window’s maximum',
    method: 'Deque of indices · back drops, front expires',
    accent: 'ice',
    requiredMotifIds: SLIDING_WINDOW_MAX_MOTIFS,
    samples: [
      {
        id: 'sliding-window-max-back-drops-losers',
        title: 'Back Drops Losers',
        trigger: 'Smaller and older? Never again',
        story:
          'Five arrives and the back of the deque drops every smaller index behind it, because an earlier smaller height can never win a later window of k; the deque stores index tickets, and each enters once and leaves at most once.',
        art: drawn({
          archetype: 'window',
          caption: 'the back drops the dominated',
          // nums [1,3,2,5,4,6], k = 3, at i = 3: 2 and 3 pop, the deque becomes [3].
          values: [1, 3, 2, 5, 4, 6],
          motion: 'slide',
          marks: [3],
          cursors: [
            { at: 3, label: '5 enters', tone: 'left' },
            { at: 2, label: '2 out', tone: 'pivot' },
          ],
          band: { from: 1, to: 3, label: 'window at i = 3' },
          note: 'deque: [3]',
        }),
        motifIds: [...SLIDING_WINDOW_MAX_MOTIFS, 'dominated-drop'],
      },
      {
        id: 'sliding-window-max-front-falls-out',
        title: 'Front Falls Out',
        trigger: 'Front index left the window',
        story:
          'The downhill run drops nobody, so the deque fills with k index tickets, and the front leaves not because it lost but because its index slid out of the window of k; every ticket still enters once and leaves at most once.',
        art: drawn({
          archetype: 'rail',
          caption: 'the front expires by index',
          // nums [6,5,4,3,2], k = 3, at i = 3: index 0 is exactly i − k, so it expires.
          values: [6, 5, 4, 3, 2],
          marks: [1, 2, 3],
          hollowMarks: [0],
          cursors: [
            { at: 3, label: 'i = 3', tone: 'left' },
            { at: 0, label: 'expired', tone: 'pivot' },
          ],
          band: { from: 1, to: 3, label: 'window 1 … 3' },
          note: 'answer 5',
        }),
        motifIds: [...SLIDING_WINDOW_MAX_MOTIFS, 'front-expiry'],
      },
      {
        id: 'sliding-window-max-indices-not-heights',
        title: 'Indices, Not Heights',
        trigger: 'Store the index, read the value',
        story:
          'The deque files index tickets rather than heights, so the front can be tested against the k-window’s left edge and dropped the moment it slides out; each ticket still enters and leaves once.',
        art: drawn({
          archetype: 'window',
          caption: 'index tickets, not heights',
          values: [1, 3, 2, 5, 4, 6],
          labels: ['i0', 'i1', 'i2', 'i3', 'i4', 'i5'],
          motion: 'slide',
          marks: [5],
          cursors: [{ at: 5, label: 'front i5', tone: 'left' }],
          band: { from: 3, to: 5, label: 'window at i = 5' },
          note: 'answers 3 5 5 6',
        }),
        motifIds: [...SLIDING_WINDOW_MAX_MOTIFS, 'front-expiry'],
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-trapping-rain-water'),
    eyebrow: 'Water above the lower side',
    method: 'Two ends · settle the lower wall',
    accent: 'amber',
    requiredMotifIds: RAIN_YARD_MOTIFS,
    samples: [
      {
        id: 'trapping-rain-water-lower-side-settles',
        title: 'Lower Side Settles',
        trigger: 'Advance the shorter wall inward',
        story:
          'Three on the left is the shorter wall, so its own trusted levee alone settles the water: the inward arrows step that side in and one basin fills three deep above the empty slot.',
        art: drawn({
          archetype: 'skyline',
          caption: 'the lower side settles',
          // heights [3,0,2,0,4]: maxL = 3 < maxR = 4, so the left side settles first.
          values: [3, 0, 2, 0, 4],
          marks: [0, 4],
          cursors: [
            { at: 1, label: 'left', tone: 'left' },
            { at: 4, label: 'right', tone: 'right', step: 0 },
          ],
          water: { from: 1, to: 1, level: 3 },
          note: 'add 3 here',
        }),
        motifIds: RAIN_YARD_MOTIFS,
      },
      {
        id: 'trapping-rain-water-raise-then-add',
        title: 'Raise Then Add',
        trigger: 'Update the max before adding',
        story:
          'On the first bar the left pointer meets three, at least maxL = 0, so the trusted levee rises to three and nothing is added; subtracting first would book 0 − 3 = −3 and end at 4 instead of 7.',
        art: drawn({
          archetype: 'skyline',
          caption: 'raise the max, then add',
          values: [3, 0, 2, 0, 4],
          marks: [0],
          cursors: [{ at: 0, label: 'maxL → 3', tone: 'left' }],
          note: 'adds 0, never −3',
        }),
        motifIds: RAIN_YARD_MOTIFS,
      },
      {
        id: 'trapping-rain-water-neither-is-shorter',
        title: 'Neither Is Shorter',
        trigger: 'Equal walls? Pick one side',
        story:
          'Both walls stand two tall, so no shorter wall exists; take the tie one way, and the trusted levee still settles every basin as the inward arrows close, five in all.',
        art: drawn({
          archetype: 'skyline',
          caption: 'equal walls, pick a side',
          // heights [2,0,1,0,2]: min(2,2) fills indices 1, 2 and 3 for 2 + 1 + 2 = 5.
          values: [2, 0, 1, 0, 2],
          marks: [0, 4],
          cursors: [
            { at: 0, label: 'left', tone: 'left' },
            { at: 4, label: 'right', tone: 'right' },
          ],
          water: { from: 1, to: 3, level: 2 },
          note: 'trapped 5',
        }),
        motifIds: RAIN_YARD_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-implement-queue-with-max'),
    eyebrow: 'Max in constant time',
    method: 'Queue lane · non-increasing shadow deque',
    accent: 'ice',
    requiredMotifIds: QUEUE_WITH_MAX_MOTIFS,
    samples: [
      {
        id: 'queue-with-max-shadow-of-survivors',
        title: 'Shadow Of Survivors',
        trigger: 'Enqueue pops every smaller back',
        story:
          'Four’s arrival dropped one and three from the back of the shadow lane, since neither can ever win again, so that second structure holds four then the later two while the real lane still serves its front; each value joins the shadow once and leaves it at most once.',
        art: drawn({
          archetype: 'queue',
          caption: 'the shadow keeps survivors',
          // enqueue 3, 1, 4, 2: the shadow deque is 4 then 2.
          values: [3, 1, 4, 2],
          labels: ['3', '1', '4', '2'],
          marks: [2],
          focus: 3,
          cursors: [{ at: 2, label: 'max 4', tone: 'left', step: 0 }],
          band: { from: 2, to: 3, label: 'shadow: 4, 2' },
          note: 'max = 4',
        }),
        motifIds: [...QUEUE_WITH_MAX_MOTIFS, 'amortized-once'],
      },
      {
        id: 'queue-with-max-front-stays-put',
        title: 'Front Stays Put',
        trigger: 'Dequeue pops the shadow only if equal',
        story:
          'Only the front of the lane leaves, and three was already dropped from the shadow’s back as a value that could never win, so the shadow’s own front is four, a different element: it stays, and the maximum still reads four.',
        art: drawn({
          archetype: 'queue',
          caption: 'the real front leaves alone',
          // After dequeue(): the lane is 1, 4, 2 and the shadow deque is untouched.
          values: [1, 4, 2],
          labels: ['1', '4', '2'],
          marks: [1],
          focus: 0,
          cursors: [{ at: 0, label: '3 has left', tone: 'pivot' }],
          band: { from: 1, to: 2, label: 'shadow untouched' },
          note: 'max still 4',
        }),
        motifIds: QUEUE_WITH_MAX_MOTIFS,
      },
      {
        id: 'queue-with-max-twin-maxima',
        title: 'Twin Maxima',
        trigger: 'Duplicates each keep an entry',
        story:
          'Dropping the back only on strict less-than leaves both fives in the shadow lane, so when the front of the real lane serves the first five away, the shadow still holds its twin and answers five.',
        art: drawn({
          archetype: 'queue',
          caption: 'both twins keep a slot',
          // enqueue 5, 2, 5: 2 is dominated, but neither five pops the other.
          values: [5, 2, 5],
          labels: ['5', '2', '5'],
          marks: [0, 2],
          focus: 2,
          cursors: [{ at: 2, label: 'strict <', tone: 'left' }],
          band: { from: 0, to: 2, label: 'neither five drops the other' },
          note: 'max survives one exit',
        }),
        motifIds: QUEUE_WITH_MAX_MOTIFS,
      },
    ],
  },
  {
    problem: requireStackQueueProblem('prep-stacks-queues-implement-stack-with-min'),
    eyebrow: 'Min in constant time',
    method: 'Paired entries · min travels with the value',
    accent: 'amber',
    requiredMotifIds: STACK_WITH_MIN_MOTIFS,
    samples: [
      {
        id: 'stack-with-min-each-plate-remembers',
        title: 'Each Plate Remembers',
        trigger: 'Push stores min(v, top min)',
        story:
          'Seven lands on a top that carries three, so it stores min(7, 3) = 3 beside itself — only a push onto an empty stack skips that read — and the top alone answers the minimum without looking any lower.',
        art: drawn({
          archetype: 'rail',
          caption: 'each plate carries a minimum',
          // push 5, 3, 7, 2 → pairs (5,5), (3,3), (7,3), (2,2).
          values: [5, 3, 7, 2],
          labels: ['5·5', '3·3', '7·3', '2·2'],
          marks: [2],
          cursors: [{ at: 2, label: '7 carries 3', tone: 'left' }],
          band: { from: 0, to: 3, label: 'value · min beneath' },
          note: 'the top answers min',
        }),
        motifIds: STACK_WITH_MIN_MOTIFS,
      },
      {
        id: 'stack-with-min-pop-restores-it',
        title: 'Pop Restores It',
        trigger: 'Popping brings back the old min',
        story:
          'Removing the two takes the minimum it carried with it, so the new top — the only entry reachable — already answers three, while a single tracking variable would have had nothing to restore it from.',
        art: drawn({
          archetype: 'rail',
          caption: 'the previous minimum returns',
          values: [5, 3, 7],
          labels: ['5·5', '3·3', '7·3'],
          marks: [2],
          cursors: [{ at: 2, label: 'min 3', tone: 'left' }],
          band: { from: 0, to: 2, label: 'value · min beneath' },
          note: '2 popped, min 3',
        }),
        motifIds: STACK_WITH_MIN_MOTIFS,
      },
      {
        id: 'stack-with-min-twin-floors',
        title: 'Twin Floors',
        trigger: 'Duplicate minima each keep a slot',
        story:
          'Two twos each carry their own two, because every push records the minimum at or beneath it, so popping the top two leaves the five below still carrying two, and the new top still answers two.',
        art: drawn({
          archetype: 'rail',
          caption: 'value · min beneath',
          // push 2, 5, 2 → pairs (2,2), (5,2), (2,2); popping the top keeps min = 2.
          values: [2, 5, 2],
          labels: ['2·2', '5·2', '2·2'],
          marks: [0, 2],
          cursors: [{ at: 2, label: 'pop me', tone: 'pivot' }],
          band: { from: 0, to: 2, label: 'min survives the pop' },
          note: 'min stays 2',
        }),
        motifIds: STACK_WITH_MIN_MOTIFS,
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
