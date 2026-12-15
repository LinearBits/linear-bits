import type { QuizQuestion } from '@linear-anim/runtime';
import { quizChoices } from '../quizChoices.ts';

type QuestionSpec = readonly [
  prompt: string,
  answer: string,
  distractors: readonly [string, string, string],
  explanation: string,
];

const questions = {
  'imp-32-generate-binary-strings': [
    [
      'How many binary strings of length 3 are generated?',
      '8',
      ['3', '6', '9'],
      'Each of three positions has two choices, so 2³ = 8.',
    ],
    [
      'What are the two recursive branches at each position?',
      'Append 0 or append 1',
      [
        'Append 0 or stop immediately',
        'Append 1 or reverse the prefix',
        'Choose a digit from 0 through 9',
      ],
      'Both binary choices are explored before returning to the previous position.',
    ],
    [
      'When should a completed string be emitted?',
      'When the prefix length reaches n',
      [
        'After the first bit is chosen',
        'Only when the last bit is 1',
        'Whenever two adjacent bits match',
      ],
      'The output requires exactly n characters.',
    ],
    [
      'How many strings are generated for n=2?',
      '4',
      ['2', '3', '8'],
      'The complete set is 00, 01, 10, and 11.',
    ],
  ],
  'imp-33-strobogrammatic-number-ii': [
    [
      'How many two-digit strobogrammatic numbers are generated?',
      '4',
      ['3', '5', '6'],
      'The outer pairs 11, 69, 88, and 96 are valid; 00 would have a leading zero.',
    ],
    [
      'Which digit pairs can mirror each other under rotation?',
      '00, 11, 88, 69, and 96',
      ['00, 11, 22, 33, and 44', '12, 21, 34, and 43', 'Every pair of equal digits'],
      'The right digit must be the 180-degree rotation of the left digit.',
    ],
    [
      'What may occupy the center of an odd-length result?',
      '0, 1, or 8',
      ['6 or 9 only', 'Any digit 0 through 9', 'Only 0'],
      'The center digit must rotate to itself.',
    ],
    [
      'Why is 00 excluded as the outermost pair when n>1?',
      'It would create a leading zero',
      ['Zeros cannot rotate', 'It would make the length odd', 'It duplicates 11'],
      'The pair 00 can still be used inside a longer valid number.',
    ],
  ],
  'imp-34-generate-parentheses': [
    [
      'How many well-formed strings use three pairs of parentheses?',
      '5',
      ['3', '6', '8'],
      'The third Catalan count is five.',
    ],
    [
      'When may an opening parenthesis be appended?',
      'While fewer than n openings have been used',
      [
        'Only after a closing parenthesis',
        'Only when openings equal closings',
        'Without any limit',
      ],
      'A result must contain exactly n opening parentheses.',
    ],
    [
      'When may a closing parenthesis be appended?',
      'Only while closings used are fewer than openings used',
      [
        'Whenever fewer than n closings have been used, even if none opened',
        'Only after all n openings are used',
        'Only at the very end',
      ],
      'No prefix of a valid string can contain more closings than openings.',
    ],
    [
      'How many well-formed strings use two pairs?',
      '2',
      ['1', '3', '4'],
      'They are (()) and ()().',
    ],
  ],
  'imp-36-letter-combinations-of-a-phone-number': [
    [
      'For digits "23", how many keypad combinations are produced?',
      '9',
      ['3', '6', '12'],
      'Digit 2 has three letters and digit 3 has three, giving 3×3=9.',
    ],
    [
      'What recursive choice is made for each input digit?',
      'Choose one mapped letter, append it, and recurse to the next digit',
      [
        'Choose only the first mapped letter',
        'Sort the digits before generating letters',
        'Use the digit character itself as a letter',
      ],
      'The Cartesian product of the per-digit letter sets forms the results.',
    ],
    [
      'When is a built combination added to the output?',
      'After one letter has been chosen for every input digit',
      [
        'After the first digit only',
        'Whenever two letters match',
        'Only when the letters are alphabetical',
      ],
      'Each output has the same length as the digit string.',
    ],
    [
      'For the single digit "2", how many combinations are produced?',
      '3',
      ['1', '2', '9'],
      'The mapping for 2 contributes a, b, and c.',
    ],
  ],
  'imp-37-maximum-length-of-a-concatenated-string-with-uni': [
    [
      'For ["un","iq","ue"], what maximum unique-character concatenation length is returned?',
      '4',
      ['2', '5', '6'],
      'un+iq uses four distinct letters; combining un and ue repeats u.',
    ],
    [
      'When can a candidate string be included in the current concatenation?',
      'Its character mask has no overlap with the current mask',
      [
        'Only when it has the same length as the previous string',
        'Whenever its first letter is new',
        'Only when it comes first alphabetically',
      ],
      'Any repeated character would violate the all-unique requirement.',
    ],
    [
      'Why skip a string that contains a repeated character internally?',
      'It cannot appear in any valid all-unique concatenation',
      [
        'It always gives the maximum length',
        'It must be split into two strings',
        'Its duplicates disappear when joined to another string',
      ],
      'A repeated character inside one chosen string already breaks the rule.',
    ],
    [
      'What are the two DFS choices for each usable string?',
      'Include it if compatible, or skip it',
      [
        'Include it twice, or reverse it',
        'Sort it, or delete it globally',
        'Choose its first or last letter only',
      ],
      'Backtracking explores subsets of candidate strings.',
    ],
  ],
  'imp-38-nested-list-weight-sum': [
    [
      'For [[1,1],2,[1,1]], what depth-weighted sum is returned?',
      '10',
      ['6', '8', '12'],
      'The four nested 1s contribute 4×2=8 and the top-level 2 contributes 2.',
    ],
    [
      'How much does an integer with value v at depth d contribute?',
      'v × d',
      ['v + d', 'v / d', 'Only v regardless of depth'],
      'The weight equals nesting depth.',
    ],
    [
      'What depth is passed when DFS enters a nested list?',
      'Current depth + 1',
      ['Always depth 1', 'Current depth − 1', 'The length of the nested list'],
      'Each list level adds one to its contained integers’ depth.',
    ],
    [
      'For [1,[4,[6]]], what is the sum?',
      '27',
      ['11', '21', '32'],
      'The contributions are 1×1 + 4×2 + 6×3 = 27.',
    ],
  ],
  'imp-40-restore-ip-addresses': [
    [
      'How many valid IP addresses can be made from "25525511135"?',
      '2',
      ['1', '3', '4'],
      'The valid partitions are 255.255.11.135 and 255.255.111.35.',
    ],
    [
      'How many decimal characters may an IP octet consume?',
      'One to three',
      ['Exactly four', 'Zero to three', 'Any number if its value is small'],
      'Every address has four nonempty octets with values 0 through 255.',
    ],
    [
      'Which three-character segment is invalid because its value is too large?',
      '256',
      ['255', '100', '200'],
      'An octet cannot exceed 255; a separate rule also forbids leading zeros such as 001.',
    ],
    [
      'What is the only address from "0000"?',
      '0.0.0.0',
      ['00.0.0.0', '0.00.0.0', 'No valid address'],
      'Each zero must be its own one-character octet.',
    ],
  ],
  'imp-41-permutations': [
    [
      'How many permutations are generated from [1,2,3]?',
      '6',
      ['3', '4', '9'],
      'Three distinct elements have 3! = 6 orderings.',
    ],
    [
      'What does swap backtracking place at recursion position i?',
      'Each remaining candidate, one at a time',
      [
        'Only the smallest remaining value',
        'Every candidate in sorted order without swapping back',
        'The original value at i permanently',
      ],
      'Swapping a candidate into i chooses that prefix before exploring the suffix.',
    ],
    [
      'Why swap the two elements back after each recursive branch?',
      'To restore the array for the next candidate at the same position',
      [
        'To reverse the completed output',
        'To remove duplicate values from the input',
        'To sort the array after every branch',
      ],
      'Without restoration, later branches start from the wrong state.',
    ],
    [
      'When should a copy of the current array be emitted?',
      'Once every position has been fixed',
      [
        'After fixing only the first position',
        'Before any swap',
        'Only if the array is already sorted',
      ],
      'A complete permutation has a choice at every position.',
    ],
  ],
  'imp-43-permutations': [
    [
      'How many permutations are generated for string "abc"?',
      '6',
      ['3', '4', '9'],
      'The three distinct characters have 3! = 6 orderings.',
    ],
    [
      'What does the recursive swap move into the current string position?',
      'Each available character in turn',
      [
        'Only the first character repeatedly',
        'A character from an unrelated string',
        'The last character permanently',
      ],
      'Each branch fixes one prefix character and explores the remaining suffix.',
    ],
    [
      'Why undo a swap after returning from a child call?',
      'The next branch must see the original arrangement at that depth',
      [
        'The completed result must be erased',
        'The string must be converted to lowercase',
        'It changes the number of characters',
      ],
      'Backtracking restores mutable state before trying another candidate.',
    ],
    [
      'For string "ab", what two outputs are possible?',
      'ab and ba',
      ['aa and bb', 'ab only', 'ba only'],
      'Both orderings of two distinct characters are generated.',
    ],
  ],
  'imp-44-word-search': [
    [
      'Does the sample board contain the path spelling "ABCCED"?',
      'True',
      ['False', 'Only if diagonal moves are allowed', 'Only if a cell may be reused'],
      'A four-directional path spells ABCCED without revisiting a cell.',
    ],
    [
      'What should DFS do when a board cell does not equal the next word character?',
      'Prune that branch immediately',
      [
        'Continue with the following word character',
        'Change the board cell to the needed letter',
        'Search diagonally instead',
      ],
      'A path must match every character in order.',
    ],
    [
      'Why mark a cell during the active DFS path and restore it afterward?',
      'To block reuse in the current path while freeing the cell on backtrack',
      [
        'To delete the cell for all later searches',
        'To sort the board',
        'To count all matching letters regardless of adjacency',
      ],
      'Backtracking restores the board after exploring a branch.',
    ],
    [
      'Does the same board contain "ABCB" without reusing a cell?',
      'False',
      ['True', 'Only if letters are sorted first', 'Only when diagonals are allowed'],
      'The second B would require revisiting the starting B cell, which is not allowed.',
    ],
  ],
  'imp-45-word-search-ii': [
    [
      'For the sample board and words [oath,pea,eat,rain], how many words are found?',
      '2',
      ['1', '3', '4'],
      'The board contains oath and eat, while pea and rain have no valid path.',
    ],
    [
      'How does the trie reduce unnecessary DFS branches?',
      'Stop following a board path when its letter sequence is no word prefix',
      [
        'Sort the board rows before searching',
        'Search each word in every direction without sharing prefixes',
        'Allow diagonal moves when a prefix fails',
      ],
      'Trie edges encode only prefixes of the candidate words.',
    ],
    [
      'If the same word is reached by two different board paths, how often is it returned?',
      'Once',
      ['Twice', 'Once per starting cell', 'Never'],
      'The result set deduplicates found words.',
    ],
    [
      'Which movement and reuse rule applies to one searched word?',
      'Move horizontally or vertically without reusing a cell on that path',
      [
        'Move diagonally only',
        'Reuse any cell any number of times',
        'Jump to any matching letter on the board',
      ],
      'The DFS follows adjacent cells and marks each active path cell.',
    ],
  ],
} satisfies Record<string, readonly QuestionSpec[]>;

const difficulties = ['Easy', 'Easy', 'Medium', 'Hard'] as const;

export function backtrackingPracticeQuiz(id: keyof typeof questions): QuizQuestion[] {
  return questions[id].map(([prompt, answer, distractors, explain], index) => ({
    id: `backtracking-${index + 1}`,
    difficulty: difficulties[index] ?? 'Hard',
    prompt,
    choices: quizChoices(id, index, answer, distractors),
    explain,
  }));
}
