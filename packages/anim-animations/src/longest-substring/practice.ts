import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';
import { splitCodeIntoPieces } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: `What is the longest duplicate-free substring length in "abcabcbb"?`,
    choices: [
      {
        label: `3: "abc" is one longest unique span.`,
        correct: true,
      },
      {
        label: '2: stop at the first repeated character.',
      },
      {
        label: `4: include both occurrences of "a".`,
      },
      {
        label: '8: use the length of the whole string.',
      },
    ],
    explain: `The window grows through "abc" and then shrinks when "a" repeats. No duplicate-free window longer than three appears.`,
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: `For "bbbbb", what longest duplicate-free length should the window report?`,
    choices: [
      {
        label: '0: every character repeats somewhere.',
      },
      {
        label: '5: the full string contains five characters.',
      },
      {
        label: `1: any single "b" is unique within its window.`,
        correct: true,
      },
      {
        label: `2: keep one old and one new "b".`,
      },
    ],
    explain: `Each new "b" forces the left edge past the previous one, so every valid window has length one.`,
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: `In "abba", where should left move when the second "b" arrives at index 2?`,
    choices: [
      {
        label: '0: keep the original window.',
      },
      {
        label: '1: move left only one step.',
      },
      {
        label: `3: skip the new "b" as well.`,
      },
      {
        label: `2: move past the earlier "b" at index 1.`,
        correct: true,
      },
    ],
    explain: `The earlier "b" is at index 1. Setting left to 1+1 removes it, leaving the valid window containing the new "b".`,
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: `At the final "a" in "abba", its old index is 0 and left is 2. What happens?`,
    choices: [
      {
        label: `Move left back to 1 to include the old "a".`,
      },
      {
        label: `Keep left at 2; the old "a" is outside the window.`,
        correct: true,
      },
      {
        label: `Move left to 4 because the new "a" is a duplicate.`,
      },
      {
        label: 'Reset left to 0 and start the scan again.',
      },
    ],
    explain: `Only a duplicate still inside the current window can advance left. The old "a" at index 0 is behind left=2, so left must never move backward.`,
  },
];

export const goSolution = `func lengthOfLongestSubstring(s string) int {
	seen := make(map[byte]int)
	best, left := 0, 0
	for right := 0; right < len(s); right++ {
		c := s[right]
		if i, ok := seen[c]; ok && i >= left {
			left = i + 1
		}
		seen[c] = right
		if right-left+1 > best {
			best = right - left + 1
		}
	}
	return best
}
`;

export const codePieces: CodePiece[] = splitCodeIntoPieces(goSolution) ?? [];
