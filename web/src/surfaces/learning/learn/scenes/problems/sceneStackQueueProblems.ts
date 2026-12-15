import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical stacks & queues memory records.
 *
 * Arrays and DP each own a memory palace (`memorizeArrayData.ts`,
 * `memorizeDpData.ts`) that the Scene Book adapts; graphs are authored directly
 * in Scene Book shape (`sceneGraphProblems.ts`). Stacks & queues had neither —
 * the only text in the app was whatever `buildDataStructureMemoryHub.ts`
 * synthesized from `problemBriefs.ts`, and generated invariants ("During
 * <Pattern>, preserve this rule: …") are not recallable under pressure. These
 * records are hand-authored and are the canonical source: the memory hub, the
 * Scene Book, and any future `memorize-stack` palace should read from here
 * rather than restate an invariant, because two copies of an invariant is one
 * copy too many.
 *
 * Ids are catalog item ids; `studioItemId` carries the plugin id that the
 * "Open problem" link resolves when it differs (only the foundation-course
 * `validate-parentheses-core` does).
 *
 * Families group by mechanism, not by topic label, so facing pages compare:
 * `matching-stack` (pairing and nesting), `expression-yard` (precedence and
 * evaluation), `monotonic-lane` (a stack or deque that keeps an order),
 * `augmented-container` (a second structure carrying the extra fact).
 */
const STACK_QUEUE_SCENE_PROBLEMS = [
  {
    id: 'validate-parentheses-core',
    family: 'matching-stack',
    title: 'Validate parentheses',
    invariant:
      'The stack holds exactly the openers that are still unclosed, innermost on top, so the next closing bracket is legal only if it matches that top.',
    steps: [
      'Push every opening bracket as it appears.',
      'On a closing bracket, fail when the stack is empty or its top opener is the wrong type; otherwise pop that opener.',
      'Accept only when the scan finishes with the stack empty.',
    ],
    mnemonic: 'Only the top of the stack is allowed to close next.',
    pitfall:
      'Treating balance as a count rather than a type match — any counter-based version accepts "([)]", because only the top of the stack knows which closer is legal here.',
    edgeCases: [
      'The empty string is valid: the stack starts empty and ends empty.',
      'A string of only openers ("(((") is invalid even though no mismatch ever occurred — the end-of-scan emptiness check is what catches it.',
      'A leading closer must hit the empty-stack guard before the pop, not after.',
      'Odd length can never balance, but the stack already rejects it; no separate parity check is needed.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
    studioItemId: 'prep-stacks-queues-validate-parentheses',
  },
  {
    id: 'prep-stacks-queues-decode-string',
    family: 'matching-stack',
    title: 'Decode String',
    invariant:
      'The string being built is always the text of the innermost open bracket; every enclosing prefix and its repeat count wait, paired, on the stacks below.',
    steps: [
      'Accumulate digits into count as count * 10 + digit, and append plain characters to the current string.',
      'On "[", push the count and the current string, then reset count to 0 and the current string to empty.',
      'On "]", pop the saved count and prefix and set current = prefix + current.repeat(count).',
    ],
    mnemonic: 'Open a bracket: bank the prefix and the count. Close it: repeat, then re-attach.',
    pitfall:
      'Pushing the current string at "[" but not clearing it — the outer prefix then rides inside the inner segment and gets repeated with it, so "3[a2[c]]" multiplies the "a" too.',
    edgeCases: [
      'Multi-digit counts: "12[ab]" must read twelve, not one then two.',
      'Nested brackets: the inner expansion has to complete before the outer count applies.',
      'Text after a closing bracket ("2[abc]ef" → "abcabcef") appends to the already-expanded string rather than starting a new segment.',
      'Characters outside any bracket pass straight through.',
    ],
    timeComplexity: 'O(n · |out|): each step may copy up to the decoded length |out|',
    spaceComplexity: 'O(|out| + nesting depth)',
  },
  {
    id: 'prep-stacks-queues-simplify-path',
    family: 'matching-stack',
    title: 'Simplify Path',
    invariant:
      'The stack holds the resolved directory names from root downward, so joining it at any moment is the canonical absolute path of everything consumed so far.',
    steps: [
      'Split on "/" and walk the parts, discarding empty parts and ".".',
      '".." pops one name, or does nothing when the stack is already at root.',
      'Push anything else as a real name, then join with "/" behind a leading "/".',
    ],
    mnemonic: 'One dot stays, two dots pop, empty is noise.',
    pitfall:
      'Popping on ".." without an empty-stack guard — "/../" then walks above root and either throws or silently eats the next real segment.',
    edgeCases: [
      '"/" and "/../" both simplify to "/", the only answer with no name in it.',
      'Repeated slashes ("/home//foo") produce empty parts that must be skipped, not stored as names.',
      '"..." and "..hidden" are ordinary directory names — compare the whole part, never a prefix.',
      'A trailing slash never survives into the answer.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-stacks-queues-basic-calculator',
    family: 'expression-yard',
    title: 'Basic Calculator',
    invariant:
      'res is the value of everything already resolved at the current parenthesis depth, and sign is the ± that the next number will carry into it.',
    steps: [
      'Read a full number and add sign × number to res; "+" and "−" only set sign, and spaces are skipped.',
      'On "(", push res and sign, then restart the level with res = 0 and sign = +1.',
      'On ")", pop the saved sign and result: res = savedRes + savedSign × res.',
    ],
    mnemonic: 'Carry a sign, not an operator; a parenthesis just banks the outer sum.',
    pitfall:
      'Distributing an outer minus onto only the first term inside the parentheses instead of pushing the sign — "1-(2+3)" then evaluates as 1 − 2 + 3 = 2 instead of −4.',
    edgeCases: [
      'A leading unary minus ("-2+3" → 1) needs no special case: res starts at 0 and "−" sets sign to −1 before 2 is read.',
      'Spaces may sit anywhere, including between a sign and its number.',
      'Nested parentheses need the stack; one saved pair of (res, sign) is not enough.',
      'Read a multi-digit number whole before touching res: "12-(3)" is 9, but adding digit by digit gives 1 + 2 − 3 = 0.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(nesting depth)',
  },
  {
    id: 'prep-stacks-queues-calculate-infix',
    family: 'expression-yard',
    title: 'Calculate infix',
    invariant:
      'The operator stack is strictly increasing in precedence from bottom to top, so every pending operator that binds at least as tightly as the incoming one has already been applied to the number stack.',
    steps: [
      'Read a full multi-digit number and push it on the number stack.',
      'Before pushing an operator, while the top operator binds at least as tightly, pop it, pop two numbers, and push the result.',
      'Drain the operator stack the same way at end of input; the one remaining number is the answer.',
    ],
    mnemonic: 'A weaker operator waits; an equal-or-stronger one settles first.',
    pitfall:
      'Treating the first popped number as the left operand — the first pop is the right operand, so "10-2" would give 2 − 10 = −8: every "-" and "/" is applied backwards.',
    edgeCases: [
      'Equal precedence must reduce left to right, so the flush condition is ≥, not >: "10-2-3" is 5.',
      'Multi-digit numbers: "10+2" has to read ten, not one then zero.',
      'Division is integer division: "7/2" is 3. With no unary minus, both operands of "/" are non-negative, so truncating and flooring agree.',
      'A bare number with no operator is a valid expression and must still drain cleanly.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-stacks-queues-calculate-postfix',
    family: 'expression-yard',
    title: 'Calculate postfix',
    invariant:
      'The stack holds the values of the complete subexpressions seen so far in left-to-right order, so the top two entries are exactly the operands of the next operator token.',
    steps: [
      'Push every numeric token.',
      'On an operator, pop b then a and push apply(a, op, b) — the first pop is the right operand.',
      'The single value left when the tokens run out is the answer.',
    ],
    mnemonic: 'Second pop is the left operand.',
    pitfall:
      'Swapping a and b: pop order is right-then-left, so "13 5 /" computes 5 / 13 (or divides by zero) instead of 2.',
    edgeCases: [
      'A negative literal like "-4" is an operand, not the subtraction operator — classify by token, not by first character.',
      'Division truncates toward zero: "7 -3 /" is −2, not −3 as a floor division (Python //) would give.',
      'A single token ("42") is already a complete postfix expression.',
      'Well-formed input ends with exactly one value on the stack; more than one means the token list was malformed.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-stacks-queues-infix-to-postfix',
    family: 'expression-yard',
    title: 'Infix to postfix',
    invariant:
      'The output is already a valid postfix rendering of every operator that has been resolved, and the operator stack holds only operators still waiting for a right operand, increasing in precedence toward the top.',
    steps: [
      'Send every operand straight to the output.',
      'Before pushing an operator, pop to the output every stacked operator that binds at least as tightly.',
      'Flush whatever is left on the stack to the output when the scan ends.',
    ],
    mnemonic: 'Operands run; operators queue by precedence, tightest nearest the top.',
    pitfall:
      'Flushing on > instead of ≥ — equal-precedence operators then come out right to left, so "8-3-2" becomes "832--", which computes 8 − (3 − 2) = 7 instead of "83-2-" = 3.',
    edgeCases: [
      'Same-precedence chains must stay left-associative; a right-associative "^" is the one case that genuinely wants strict >.',
      'Skipping the end-of-input flush silently drops the last operators.',
      'Operands are single digits, so each digit is copied to the output as one token, and spaces in the input are skipped.',
      'With parentheses in scope, "(" is pushed but is never removed by precedence — only its matching ")" pops it, and it is not emitted.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-stacks-queues-prefix-to-postfix',
    family: 'expression-yard',
    title: 'Prefix to postfix',
    invariant:
      'Every entry on the stack is itself a complete postfix string, and because the scan runs right to left, the two operands belonging to the operator just read are the top two entries.',
    steps: [
      'Scan the prefix expression from right to left.',
      'Push each operand as a one-token postfix string.',
      'On an operator, pop a then b and push a + b + op.',
    ],
    mnemonic: 'Read backwards, and the top of the stack is the left operand.',
    pitfall:
      'Reusing the postfix-evaluation pop order — the reverse scan flips it, so the first pop is the LEFT operand here, and swapping them turns "-DE" into "ED-".',
    edgeCases: [
      'A single operand is already valid postfix and needs no operator at all.',
      'Operands are single characters, so each one is pushed as a one-character string, and spaces are skipped.',
      'A well-formed prefix expression ends with exactly one string on the stack.',
      'The mirrored task, postfix to prefix, scans left to right, where the first pop is the right operand: pop b, then a, and push op + a + b.',
    ],
    timeComplexity:
      'O(n²) worst case — one step per character, but each operator copies both operand strings, so "+++ABCD" builds strings of 3, 5 and 7 characters',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-stacks-queues-buildings-with-an-ocean-view',
    family: 'monotonic-lane',
    title: 'Buildings With an Ocean View',
    invariant:
      'maxRight is the tallest height strictly to the right of the current index, so index i sees the ocean exactly when heights[i] > maxRight.',
    steps: [
      'Walk from the last index leftward with maxRight starting below every height.',
      'Record i when heights[i] > maxRight, then raise maxRight to heights[i].',
      'Reverse the collected indices so the answer is in increasing order.',
    ],
    mnemonic:
      'Walk back from the ocean; only a record height sees water — the monotonic stack collapsed to one number.',
    pitfall:
      'Using ≥ instead of > — an equal-height building to the right already blocks the view, so [2,2] must answer [1] and not [0,1].',
    edgeCases: [
      'The rightmost building always qualifies, whatever its height.',
      'Strictly decreasing heights give every index a view; strictly increasing gives only the last.',
      'An equally tall building to the right blocks the view, which is why the comparison is strict: [2, 2] answers [1].',
      'The scan produces indices in descending order, so the reverse at the end is part of the answer, not a formality.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1) beyond the output',
  },
  {
    id: 'prep-stacks-queues-find-max-in-sliding-window',
    family: 'monotonic-lane',
    title: 'Find max in sliding window',
    invariant:
      'The deque holds indices inside the current window in decreasing value order, so its front is that window’s maximum and everything behind the front is the ranked succession for after it expires.',
    steps: [
      'Before pushing i, pop from the back while nums[back] ≤ nums[i] — a smaller earlier value can never be the max again.',
      'Pop the front once it falls out of the window (front ≤ i − k).',
      'From i = k − 1 onward, record nums[front] as that window’s answer.',
    ],
    mnemonic:
      'Store indices, not values: the back drops the dominated, the front drops the expired.',
    pitfall:
      'Storing values instead of indices — you then cannot tell when the front has slid out of the window, so an expired maximum keeps being reported, or a live duplicate is dropped: [4,4,2,1] with k = 2 gives [4,2,2], not [4,4,2].',
    edgeCases: [
      'k = 1 makes every element its own maximum; k = n produces a single answer.',
      'Duplicates: popping on ≤ keeps one copy and is correct; popping only on < is also correct but then both copies must expire by index.',
      'A strictly decreasing input never pops from the back, so the deque grows to k — that is the space bound, not a bug.',
      'The first k − 1 indices emit nothing.',
    ],
    timeComplexity: 'O(n) — every index enters the deque once and leaves at most once',
    spaceComplexity: 'O(k)',
  },
  {
    id: 'prep-stacks-queues-trapping-rain-water',
    family: 'monotonic-lane',
    title: 'Trapping Rain Water',
    invariant:
      'Water above whichever pointer sits on the lower side is already final: its own side’s running maximum bounds it, and the taller opposite wall guarantees a wall at least that high exists on the other side.',
    steps: [
      'Start l = 0, r = n − 1 and maxL = maxR = 0, and repeat while l < r.',
      'If height[l] < height[r], settle l: raise maxL when height[l] ≥ maxL, otherwise add maxL − height[l]; then move l right.',
      'Otherwise settle r the same way with maxR and move r left; when the pointers meet, the total is the answer.',
    ],
    mnemonic: 'Always advance the shorter wall; its own maximum fixes the water above it.',
    pitfall:
      'Adding maxL − height before raising maxL — a new tallest bar then adds a negative amount: on [4,2,0,3,2,5] the first bar adds 0 − 4, and the total comes out 5 instead of 9.',
    edgeCases: [
      'Fewer than three bars trap nothing.',
      'Monotonic heights, increasing or decreasing, trap nothing.',
      'Zero-height bars are ordinary interior positions, not gaps to skip.',
      'When the two walls are equal, either branch is correct — pick one consistently rather than special-casing the tie.',
    ],
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  {
    id: 'prep-stacks-queues-implement-queue-with-max',
    family: 'augmented-container',
    title: 'Implement queue with max',
    invariant:
      'The shadow deque holds a non-increasing subsequence of the queue’s current contents ending at its newest element, so its front is the maximum and every queued value missing from it is smaller than a later value still queued.',
    steps: [
      'enqueue(v): append v to the real queue, pop the deque’s back while it is smaller than v, then push v.',
      'dequeue(): remove the queue’s front, and pop the deque’s front only when the two are the same element.',
      'max(): read the deque’s front and mutate nothing.',
    ],
    mnemonic:
      'A shadow line of survivors: the front is the max, and it leaves only when the real front leaves.',
    pitfall:
      'Popping the deque on every dequeue instead of only when the dequeued element is the deque’s front — the true maximum is thrown away while it is still inside the queue.',
    edgeCases: [
      'Duplicate maxima: pop the back on strict < so each copy keeps its own entry, or the max disappears when the first copy leaves.',
      'Here max() and dequeue() on an empty queue return 0, so check that the deque and the queue are non-empty before reading a front.',
      'Strictly increasing enqueues flatten the deque to one element each time; strictly decreasing ones keep every element.',
      'Cost is amortized, not worst-case: one enqueue can pop many entries, but each value is pushed and popped at most once.',
    ],
    timeComplexity: 'O(1) amortized per enqueue; O(1) per dequeue and max',
    spaceComplexity: 'O(n)',
  },
  {
    id: 'prep-stacks-queues-implement-stack-with-min',
    family: 'augmented-container',
    title: 'Implement stack with min',
    invariant:
      'Every entry carries the minimum of itself and everything beneath it, so the minimum of the whole stack is always readable from the top entry alone.',
    steps: [
      'push(v): store the pair (v, min(v, currentTopMin)) — or push that same min onto a parallel stack.',
      'pop(): remove the pair, which restores the previous minimum for free.',
      'min(): read the top entry’s stored minimum; never rescan.',
    ],
    mnemonic: 'Each value remembers the minimum it was born under.',
    pitfall:
      'Tracking the minimum in a single variable — when the pop removes that minimum there is nothing left to recover the previous one from, so min() silently goes stale.',
    edgeCases: [
      'Duplicate minima: pair every entry (or push on ≤) so the min survives after one copy pops.',
      'Popping the last element must leave the structure genuinely empty, not holding a stale minimum.',
      'Here pop() and min() on an empty stack return 0, so check for an empty stack before reading the top.',
      'Seed the first push with its own value, not 0: a 0 seed makes push 5 then min() answer 0.',
    ],
    timeComplexity: 'O(1) per push, pop, and min',
    spaceComplexity: 'O(n)',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  STACK_QUEUE_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireStackQueueProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book stacks & queues problem is missing: ${id}`);
  return problem;
}
