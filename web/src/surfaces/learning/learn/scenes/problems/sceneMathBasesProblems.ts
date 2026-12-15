import { ROMAN_NUMERAL_SUBTRACTIVE_PITFALL_SCENE } from '@/content/romanNumeralPitfall';
import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical records for the bases, carries and symbol-table half of the math
 * volume.
 *
 * The catalog ships these ten items as one-line recipes ("sum=a+b+carry;
 * bit=sum%2", "converts integer to English words") with no invariant, no edge
 * cases and no named trap, and two of them ("Multiply string numbers" and
 * "Multiply Strings") arrive as the same recipe twice. A scene hung on that
 * would be a memorable picture wrapped around unmemorable prose, so the facts
 * below are authored by hand from the worked examples: the first multiply page
 * owns the slot arithmetic, the second owns the buffer envelope, and the two
 * never restate one another.
 *
 * Ids are the catalog item ids, which are also the plugin ids "Open problem"
 * resolves, so no record here needs a `studioItemId`.
 */
const MATH_BASES_SCENE_PROBLEMS = [
  {
    id: 'prep-math-add-binary',
    family: 'carry-line',
    title: 'Add binary',
    invariant:
      'After k columns the bits already emitted are exactly the low k bits of a + b, and the carry — never more than 1, because 1 + 1 + 1 is 3 — holds the entire remainder those columns owe to the left.',
    steps: [
      'Anchor one index on the last character of a and one on the last of b, and walk them left independently; an index that has fallen off contributes 0 rather than ending the loop.',
      'Sum the two bits and the carry into 0..3, emit sum % 2, and hand carry = sum / 2 to the next column to the left.',
      'Keep looping while either index is alive or the carry is still 1, then reverse the emitted bits — they came out least significant first.',
    ],
    mnemonic: 'Two bits and a pebble: emit the remainder, carry the rest.',
    pitfall:
      'Ending the walk at the last character instead of at the last debt — "11" + "1" emits 0 for the ones column and 0 for the twos column, then leaves the loop with the carry still 1 and returns "00" instead of "100". The condition has to be `i >= 0 || j >= 0 || carry == 1`.',
    edgeCases: [
      '"11" + "1": b runs out after one column, so the missing columns must read 0 and the walk continues — the answer is "100", one bit longer than a.',
      '"0" + "0" answers "0": the loop body has to run at least once so a single emitted zero survives the reverse instead of returning the empty string.',
      '"1111" + "1" answers "10000" — the carry survives all four columns and then one more, so the buffer must be sized max(len) + 1, not max(len).',
      '"1010" + "1011" answers "10101": equal lengths still overflow, so matching lengths never license skipping the final carry flush.',
    ],
    timeComplexity: 'O(max(m, n)) — one pass over the longer string plus at most one flush column',
    spaceComplexity: 'O(max(m, n)) for the emitted buffer; O(1) beyond the answer itself',
  },
  {
    id: 'prep-math-add-two-big-string-numbers',
    family: 'carry-line',
    title: 'Add two big string numbers',
    invariant:
      'After k columns the buffer holds the low k digits of a + b, and the carry — all those columns still owe — is 0 or 1, because even 9 + 9 + 1 = 19 is below 20: emit sum % 10, carry sum / 10.',
    steps: [
      'Right-align by walking i from a.length − 1 and j from b.length − 1; when one index falls off, feed its column a 0 instead of stopping the loop.',
      'Read each character as a digit with a[i] − ’0’, never as its byte, then split sum into sum % 10 to emit and sum / 10 to carry.',
      'Keep looping while the carry is still 1, then reverse; the ripple never invents a leading zero, so nothing needs stripping.',
    ],
    mnemonic: 'Nine plus nine plus one is nineteen — one pebble, never two.',
    pitfall:
      'Adding the characters instead of the digits: on bytes ’6’ + ’7’ is 54 + 55 = 109, so the ones column emits 9 and carries ten, and "456" + "77" comes back "6389" instead of "533". Every read needs the ’0’ subtraction.',
    edgeCases: [
      '"999" + "1" ripples through every column and answers "1000", one digit longer than either operand, so the buffer is max(len) + 1.',
      '"456" + "77": b runs out after two columns, and the missing hundreds column must read 0 to give "533" rather than a truncated "33".',
      '"0" + "0" answers "0" — a single emitted zero, so any leading-zero strip must stop before it eats the last surviving digit.',
      'Operands past 2^53 ("12345678901234567890" + "1") are exactly why the strings are never parsed: the digit walk answers "12345678901234567891" with no rounding anywhere.',
    ],
    timeComplexity: 'O(max(m, n)) — one column per character of the longer operand',
    spaceComplexity: 'O(max(m, n)) for the emitted buffer',
  },
  {
    id: 'prep-math-multiply-string-numbers',
    family: 'carry-line',
    title: 'Multiply string numbers',
    invariant:
      'Digit i of a is worth 10^(m−1−i) and digit j of b is worth 10^(n−1−j), so their product is worth 10^(m+n−2−i−j) — which is slot i + j + 1 of an m + n buffer. No product ever needs to know where another product landed.',
    steps: [
      'Allocate m + n zeroed slots numbered most significant first, so the pair (i, j) names the same two slots for the whole run: i + j + 1 for the product itself, i + j for whatever it later overflows into.',
      'For each pair (i, j), from the right, add a[i] × b[j] to the value in slot i + j + 1, keep the sum’s last digit there and add its tens to slot i + j, which may pass 9 until its own pair splits it.',
      'Skip the leading zeros but always keep the last slot, then read the slots as the answer.',
    ],
    mnemonic: 'i + j + 1 is the low slot; i + j takes the pebble.',
    pitfall:
      'Landing the product at slot i + j and carrying to i + j − 1 — that slides the whole lattice one place left, leaves the last of the four slots for "12" × "34" untouched, and reads "4080" instead of "408" (in Go or Java the carry of pair (0, 0) hits index −1 and crashes first). The pair is always (i + j, i + j + 1).',
    edgeCases: [
      '"12" × "34" ends as 0, 4, 0, 8: when 1×4 meets the 6 already in slot 2 the sum is 10, so slot 2 keeps 0 and slot 1 takes the carry.',
      '"99" × "99" answers "9801" and uses all m + n slots; on the way, slot 1 briefly holds 17 until pair (0, 0) splits it.',
      '"123" × "45" answers "5535": the operands may have different lengths, and swapping them changes the loop bounds but not one slot index.',
      'Either operand being "0" makes every slot 0, so the strip has to stop at the final digit and return "0" rather than the empty string.',
    ],
    timeComplexity: 'O(m × n) — one add-and-carry per digit pair, plus O(m + n) to strip and read',
    spaceComplexity: 'O(m + n) for the slot buffer',
  },
  {
    id: 'prep-math-multiply-strings',
    family: 'carry-line',
    title: 'Multiply Strings',
    invariant:
      'An m-digit number times an n-digit number has at least m + n − 1 and at most m + n digits, so one m + n buffer is always exactly enough and at most one leading slot can end up unused.',
    steps: [
      'Answer "0" immediately when either operand is "0" — that is the one input whose buffer stays zero end to end, and the one an unguarded leading-zero strip eats down to the empty string.',
      'Run the digit-pair loop into the m + n buffer, carrying as you go — slot i + j may pass 9 for a while (99 × 99 holds 17 there) until its own pair splits it — so the finished buffer is already readable one slot per character.',
      'Skip the leading zero, if any, and join the rest; this one buffer replaces the n shifted row strings that the partial-product alternative builds and adds.',
    ],
    mnemonic: 'm + n slots, at most one wasted.',
    pitfall:
      'Returning the buffer verbatim: "123" × "45" fills five slots as 0, 5, 5, 3, 5 and prints "05535". Stripping every leading zero unguarded then swings the other way and turns "0" × "12345" into the empty string, so answer "0" up front, as this code does, or make the strip keep the last digit.',
    edgeCases: [
      '"0" × "12345" answers "0" through the early return; its six-slot buffer would be all zeros, and this strip would erase every one.',
      '"12" × "34" fills 4 slots but answers 3 digits — exactly one leading zero to skip, never two, because m + n − 1 is a floor.',
      '"99" × "99" = "9801" uses all four slots, so the skip must be conditional rather than a fixed offset of one.',
      '"123" × "45" answers "5535" in five slots with one wasted; the wasted slot is always the leading one, never the trailing one.',
    ],
    timeComplexity: 'O(m × n) — the digit-pair loop dominates the O(m + n) read',
    spaceComplexity: 'O(m + n) for the buffer and the answer it becomes',
  },
  {
    id: 'prep-math-convert-decimal-to-base-n',
    family: 'base-change',
    title: 'Convert decimal to base N',
    invariant:
      'After k divisions the remainders collected so far are exactly the k least significant digits of n in that base, and the quotient still in hand is precisely the part of n those digits have not yet accounted for.',
    steps: [
      'Peel the last digit with n % base and map it through a symbol table, so a remainder of 13 becomes D rather than the two characters "13".',
      'Replace n with n / base and repeat while n > 0 — the quotient, not a digit count, decides when the walk ends.',
      'Reverse the collected symbols: they fell out least significant first, so the arrival order is the answer backwards.',
    ],
    mnemonic: 'Remainders fall out backwards; divide until nothing is left.',
    pitfall:
      'Printing the remainders in the order they arrive — 45 in base 16 peels 13 then 2, so the unreversed string reads "D2" instead of "2D", and 13 in base 2 peels 1, 0, 1, 1 and reads "1011", which is a perfectly plausible-looking eleven.',
    edgeCases: [
      'n = 0 answers "0": the while loop never runs, so that digit has to be emitted outside it rather than trusted to the loop body.',
      'n = 45 in base 16 answers "2D" — remainders past 9 need the symbol table, or String(remainder) turns it into "213".',
      'n = 13 in base 2 answers "1101" and n = 16 answers "10000": the length is floor(log_base n) + 1, small but not constant.',
      'A negative n needs the sign peeled off first — in Go and C, −45 % 16 is −13 and indexes the symbol table out of bounds.',
    ],
    timeComplexity: 'O(log_base n) — one division per emitted digit',
    spaceComplexity: 'O(log_base n) for the collected digits',
  },
  {
    id: 'prep-math-base-26-encoding',
    family: 'base-change',
    title: 'Base 26 encoding',
    invariant:
      'Excel columns are base 26 with no zero digit: the legal digits are 1..26, not 0..25, so every column of the number has to be shifted down by one before the mod can name a letter — and that decrement is the only difference from an ordinary base conversion.',
    steps: [
      'Decrement n by one inside the loop, before the remainder is taken, so the range 1..26 lands on the indexes 0..25 that ’A’ + r understands.',
      'Emit ’A’ + n % 26, then divide by 26 with the decrement already applied — that is what makes 26 leave 0 behind instead of 1.',
      'Reverse the letters; the loop runs while n > 0, and n is never 0 on entry because column numbers start at 1.',
    ],
    mnemonic: 'No zero column: subtract one before every mod.',
    pitfall:
      'Skipping the decrement and treating it as plain base 26 — 701 then peels 25, 0 and 1 and spells "BAZ" across three columns instead of "ZY", and 26 spells "BA" instead of "Z". The letter Z is the digit 26, which a zero-based mod can never produce.',
    edgeCases: [
      'n = 26 answers "Z": after the decrement 25 % 26 = 25 and 25 / 26 = 0, so the loop ends on that letter with nothing carried.',
      'n = 27 answers "AA" and n = 28 answers "AB" — two letters start at 27, one step later than plain base 26, which already needs two digits for 26.',
      'n = 701 answers "ZY", n = 702 answers "ZZ", and n = 703 answers "AAA", the first three-letter column.',
      'n = 1 answers "A": the loop still has to run once even though 1 − 1 = 0, so the decrement belongs inside the body, not on the guard.',
    ],
    timeComplexity: 'O(log₂₆ n) — one letter per column, at most 7 for a 32-bit column number',
    spaceComplexity: 'O(log₂₆ n) for the letters before the reverse',
  },
  {
    id: 'prep-math-convert-string-to-integer',
    family: 'parse-guard',
    title: 'Convert string to integer',
    invariant:
      'The accumulator always holds the exact value of the digits consumed so far, because the guard runs before the multiply: once result exceeds (2147483647 − digit) / 10, the next step would wrap, so the answer is clamped there and the overflowing value is never computed.',
    steps: [
      'Skip leading spaces only, then take at most one ’+’ or ’-’; after that the sign phase is over and the next character must already be a digit or the answer is 0.',
      'Before every result = result × 10 + digit, test whether result already exceeds (2147483647 − digit) / 10 and return the clamp for the stored sign if it does.',
      'Stop at the first non-digit — a trailing "with words" is the end of the number, not an error.',
    ],
    mnemonic: 'Check before you multiply; the first non-digit is the end.',
    pitfall:
      'Detecting overflow after the fact with `if (result < 0) return INT_MAX` — "91283472332" wraps in 32 bits to the positive 1089159116, so the test never fires and the function answers 1089159116 instead of 2147483647. The guard has to sit in front of the multiply.',
    edgeCases: [
      '"   -042" answers −42: one run of spaces, one sign, then leading zeros that change nothing because 0 × 10 + 4 is still 4.',
      '"91283472332" answers 2147483647 and "-91283472332" answers −2147483648 — the two clamps are not symmetric, so the sign must be known before the guard fires.',
      '"words and 987" answers 0: the first character after the space phase is neither a sign nor a digit, so nothing at all is consumed.',
      '"4193 with words" answers 4193 — the space ends the number cleanly, and no lookahead past it is needed.',
    ],
    timeComplexity: 'O(n) — one pass, and it usually stops long before the end',
    spaceComplexity: 'O(1) — a sign, an accumulator and an index',
  },
  {
    id: 'prep-math-basic-calculator-ii',
    family: 'parse-guard',
    title: 'Basic Calculator II',
    invariant:
      'Only the top of the stack is still reachable — a ’*’ or ’/’ can pop and fold it, but nothing beneath the top will ever change again — and because ’-’ is stored as a negative term rather than performed, the drain at the end is a plain sum in any order.',
    steps: [
      'Carry the pending operator, the one seen before the current number, and act only when the number is complete: at the next operator or at the end of the string.',
      'Push on ’+’, push the negation on ’-’, and on ’*’ or ’/’ pop the top and push the combined value — multiplication and division never wait.',
      'Accumulate multi-digit numbers with num = num × 10 + digit and skip spaces everywhere, then drain the stack by summing it.',
    ],
    mnemonic: 'Push for plus, negate for minus, fold the top for times and divide.',
    pitfall:
      'Evaluating strictly left to right with no stack — "3+2*2" then folds 3 + 2 into 5 and 5 × 2 into 10 instead of 7. Precedence is not a second pass over the operators; it is the decision to fold ’*’ and ’/’ into the top immediately and to defer ’+’ and ’-’ by pushing.',
    edgeCases: [
      '" 3/2 " answers 1: integer division truncates toward zero, and spaces are skipped everywhere rather than trimmed only at the ends.',
      '"3+5 / 2" answers 5 — the division binds to the 5 alone, so the 3 is still sitting untouched in the stack when the fold happens.',
      '"1-1+1" answers 1, not −1: minus pushes a negative, so the stack is 1, −1, 1 and summing it is order-free.',
      '"42*2" answers 84 only when the number is accumulated first; treating each character as its own number pushes 4 and 2, folds 2 × 2 into 4, and answers 8.',
    ],
    timeComplexity: 'O(n) — one pass over the characters, each pushed and popped at most once',
    spaceComplexity:
      'O(n) for the stack of deferred terms, O(1) if you keep only a running last term',
  },
  {
    id: 'prep-math-convert-integer-to-roman-numeral',
    family: 'greedy-symbols',
    title: 'Convert Integer to Roman Numeral',
    invariant:
      'The table is descending and already contains the six subtractive pairs 900, 400, 90, 40, 9 and 4, which is exactly what makes greedy exact: the largest entry that still fits is the only entry that can begin a valid numeral for what is left.',
    steps: [
      'Lay out thirteen (value, symbol) pairs in descending order, with CM, CD, XC, XL, IX and IV sitting between the plain symbols rather than patched in later.',
      'Walk the table once; while num ≥ value append the symbol and subtract the value, then move down — never back up.',
      'Stop when num reaches 0; the table is fixed and the numeral is at most fifteen symbols, so the whole walk is constant work.',
    ],
    mnemonic: 'Thirteen coins, biggest first, subtractive pairs already in the purse.',
    pitfall: ROMAN_NUMERAL_SUBTRACTIVE_PITFALL_SCENE,
    edgeCases: [
      '1994 answers "MCMXCIV": CM, XC and IV all fire, each as one table entry rather than a post-hoc repair.',
      '58 answers "LVIII" — no subtractive pair fires at all, and the same loop handles it without a branch.',
      '4 answers "IV" and 9 answers "IX": they are the smallest inputs a plain-symbol table gets wrong, spelling IIII and VIIII.',
      '3999 answers "MMMCMXCIX", the largest representable value; 4000 has no numeral, so the range is a precondition rather than something the loop discovers.',
    ],
    timeComplexity: 'O(1) — thirteen table entries and at most fifteen emitted symbols',
    spaceComplexity: 'O(1) — the fixed table plus a numeral of bounded length',
  },
  {
    id: 'prep-math-integer-to-english-words',
    family: 'greedy-symbols',
    title: 'Integer to English Words',
    invariant:
      'English names numbers in three-digit blocks, and a block’s own name never depends on the blocks around it — only the scale word appended after it does — so one routine that names 0..999 plus the list Thousand, Million, Billion covers every input.',
    steps: [
      'Peel three digits at a time with num % 1000 and num / 1000, remembering which scale slot each block came from.',
      'Name a block as hundreds, then tens-or-teens, then unit — 10 through 19 need their own lookup row, because Fifteen is not Ten Five.',
      'Emit nothing at all for a zero block, scale word included, and join the surviving pieces with single spaces.',
    ],
    mnemonic: 'Three digits, one name, one scale word — and an empty block says nothing.',
    pitfall:
      'Appending the scale word before checking whether the block is empty — 1000010 has a zero thousands block, so the walk prints "One Million Thousand Ten" instead of "One Million Ten". The scale word belongs to the block, and an empty block emits neither.',
    edgeCases: [
      '0 answers "Zero" — the only case where an empty block still prints, so it is handled before the loop rather than inside it.',
      '1000010 answers "One Million Ten": the thousands block is 000 and must contribute no words and no scale word.',
      '15 answers "Fifteen", never "Ten Five": 10 through 19 come from their own lookup row, not from a tens word plus a unit word.',
      '1000000 answers "One Million" with no trailing space: the two empty blocks are skipped entirely, and only the surviving pieces are joined with single spaces.',
    ],
    timeComplexity: 'O(1) — at most four blocks for a 32-bit input, each named from fixed tables',
    spaceComplexity: 'O(1) — the word tables plus a sentence of bounded length',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  MATH_BASES_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireMathBasesProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book math-bases problem is missing: ${id}`);
  return problem;
}
