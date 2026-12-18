import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'nums=[1,2]. The first call records the path before any include. What is stored first?',
      choices: [
        { label: '[1] — the first element is mandatory' },
        { label: '[] — the empty path counts', correct: true },
        { label: '[1,2] — only the full array is a subset' },
        { label: 'nothing — a call stores a path only at the leaves' },
      ],
      explain: 'Every call records a copy of the path first. The opening call has chosen nothing.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt:
        'nums=[1,2] continues. After [1] is recorded, the start index is 1. What is recorded next?',
      choices: [
        { label: '[1,1] — the loop restarts at the beginning' },
        { label: '[2] — 1 is skipped before it is extended' },
        { label: '[1,2] — include 2 and record that path', correct: true },
        { label: '[] — the empty path is recorded again' },
      ],
      explain:
        'Include nums[1] and recurse. That call records [1,2] before it runs out of later elements.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: '[1,2] has just been recorded. What has to happen before [2] alone is recorded?',
      choices: [
        { label: 'Undo 2, then undo 1, then include 2 from the empty path.', correct: true },
        { label: 'Keep 1 on the path and append another 2.' },
        { label: 'Stop. [1,2] already proves the other branches.' },
        { label: 'Sort the path so [2,1] is a different subset.' },
      ],
      explain: 'The undo of 2 returns to [1]. The undo of 1 returns to []. The next sibling is 2.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'The results list stores the live path array instead of a copy. After the undos, what do the stored rows show?',
      choices: [
        { label: 'The four subsets, unchanged.' },
        { label: 'Every row is [], because each pop rewrote the shared array.', correct: true },
        { label: 'Only the last path, [2], survives.' },
        { label: 'The rows reverse themselves.' },
      ],
      explain:
        'results.push(cur.slice()) freezes the path. Pushing cur lets later pops empty every stored row.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'How many subsets are built, and how much output space do the copies take?',
      choices: [
        { label: 'O(n) time and O(n) space — one pass' },
        { label: 'O(2^n) time and O(1) space — the paths are not stored' },
        { label: 'O(n * 2^n) time and O(n * 2^n) space — each subset is copied', correct: true },
        { label: 'O(n^2) time and O(n) space — pairs only' },
      ],
      explain: 'There are 2^n subsets, and copying a path of length up to n costs another n.',
    },
  ],
};
