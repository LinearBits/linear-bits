import type { PracticeBundle } from '@linear-anim/runtime';

export const bundle: PracticeBundle = {
  quiz: [
    {
      id: 'easy-pattern',
      difficulty: 'Easy',
      prompt:
        'Bread needs yeast and flour. Sandwich needs bread and meat. Supplies are yeast, flour, and meat. What can be made?',
      choices: [
        {
          label: '[bread, sandwich]. Bread is made first and then supplies the sandwich',
          correct: true,
        },
        { label: '[bread]. A recipe cannot be an ingredient' },
        { label: '[sandwich, bread]. The sandwich is listed second, so it is made first' },
        { label: 'Nothing. Meat is a supply, but bread is not' },
      ],
      explain: 'Yeast and flour finish bread. Meat and the new bread finish the sandwich.',
    },
    {
      id: 'easy-goal',
      difficulty: 'Easy',
      prompt: 'Bread still needs 1 ingredient, and flour is released. What happens next?',
      choices: [
        {
          label: 'Make bread and queue it; meat drops sandwich to 1, and bread finishes it',
          correct: true,
        },
        { label: 'Make the sandwich now. Flour was its last ingredient' },
        { label: 'Make bread but do not queue it. A finished recipe is not an ingredient' },
        { label: 'Wait for meat before bread because supplies must be processed sorted' },
      ],
      explain:
        'Flour is the last missing ingredient of bread. Bread then joins the supplies and finishes the sandwich after meat.',
    },
    {
      id: 'medium-core',
      difficulty: 'Medium',
      prompt: 'Yeast has been released and flour has not. What counts are left?',
      choices: [
        {
          label: 'Bread still needs 1. Sandwich still needs 2. Nothing has been made',
          correct: true,
        },
        { label: 'Bread is already made. One supply is enough' },
        { label: 'Sandwich needs 1. Yeast is one of its ingredients' },
        { label: 'The queue is empty. Flour and meat were discarded with yeast' },
      ],
      explain:
        'Yeast is only an ingredient of bread. Flour is the other one, and it has not been released.',
    },
    {
      id: 'hard-pitfall',
      difficulty: 'Hard',
      prompt:
        'Burger is listed before bread. Cake needs pie and sugar, and pie needs cake and flour. What is left out?',
      choices: [
        {
          label: 'Cake and pie stay at count 1. Bread, sandwich, and burger are made',
          correct: true,
        },
        { label: 'Nothing. Sugar and flour are supplies, so the cycle is broken' },
        { label: 'Burger. It is listed before the recipes it needs, so it is skipped' },
        { label: 'Nothing else. Cake and pie each have one supply, and that is enough' },
      ],
      explain:
        'Bread unlocks sandwich, and sandwich unlocks burger. Cake and pie each still wait on the other.',
    },
    {
      id: 'hard-complexity',
      difficulty: 'Hard',
      prompt: 'Each ingredient is released once, and every dependency is stored. What is the cost?',
      choices: [
        { label: 'O(V+E) time and O(V+E) space', correct: true },
        { label: 'O(recipes²) time and O(recipes) space — retry the list until fixed point' },
        { label: 'O(V+E) time and O(1) space — only the supplies are stored' },
        { label: 'O(V) time and O(V) space — inspect each recipe once without graph edges' },
      ],
      explain: 'Every ingredient leaves the queue once, and the stored edges are the dependencies.',
    },
  ],
};
