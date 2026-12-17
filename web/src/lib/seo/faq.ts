/**
 * Site-level questions and answers.
 *
 * This is the content asset that "AI SEO" actually turns on. An answer engine
 * asked "what is LinearBits?" or "is LinearBits free?" will either find a
 * short, self-contained, attributable answer here — or paraphrase the landing
 * page's marketing copy and get it wrong.
 *
 * Rules for entries:
 *  - Answer in full sentences that stand alone when quoted without the page.
 *  - State only what is verifiable in the product. A hallucinated feature that
 *    an engine repeats is worse than no answer.
 *  - No currency prices. Those live in the pricing page's own FAQ, next to the
 *    live billing catalog, so there is exactly one place for them to change.
 */
import type { FaqEntry } from './structuredData';
import { LEARNING_ACCESS_CLAIM } from './site';

/**
 * Course titles as a reader would name them. Kept as data (rather than prose)
 * because `faq.topicsMatchCatalog.test.ts` asserts every entry still resolves to
 * a real course — the answer above is quoted verbatim by answer engines, so a
 * course that gets renamed or dropped has to fail a test, not go unnoticed.
 *
 * `lib` cannot import `content`, so the check lives in the test rather than here.
 */
export const COVERED_TOPICS: readonly string[] = [
  'arrays',
  'strings',
  'hash maps',
  'sliding window',
  'prefix sum',
  'binary search',
  'sorting',
  'intervals',
  'stacks & queues',
  'linked lists',
  'trees',
  'tries',
  'heaps',
  'graphs',
  'matrices',
  'backtracking',
  'greedy',
  'dynamic programming',
  'math',
  'streams & I/O',
  'system design',
  'database',
];

export const FREE_TIER_FAQ_QUESTION = 'What can I use for free?';

export const HOME_FAQ: readonly FaqEntry[] = [
  {
    question: 'What is LinearBits?',
    answer:
      'LinearBits is a memory-first technical interview studio for software engineers. With LinearBits Learn, you explore coding patterns in visual Memory Rooms, step through algorithm animations, study structured courses, and reconstruct working solutions from memory in Code Studio.',
  },
  {
    question: 'Why do I forget problems I already solved?',
    answer:
      'Reading a solution can make it look familiar even when you can’t write it on your own. Close the solution, describe the next step, then try coding it from memory.',
  },
  {
    question: 'How do Memory Rooms help with coding practice?',
    answer:
      'A Memory Room turns a coding pattern into a scene. The objects and their movements give you clues to the steps of the algorithm. Use those clues to explain your solution before you write the code.',
  },
  {
    question: 'How does LinearBits Learn use spaced repetition?',
    answer:
      'LinearBits Learn schedules reviews of problems you’ve already solved. At each review, try to explain the approach and write the solution before checking your notes.',
  },
  {
    question: 'Is Anki enough for algorithm interview prep?',
    answer:
      'Flashcards can help you remember definitions and recognize patterns. For a coding interview, also practice choosing an approach, writing working code, and explaining its time and space complexity.',
  },
  {
    question: 'What is the difference between recognizing a pattern and recalling it?',
    answer:
      'Recognition means a solution looks familiar when you see it. Recall means you can describe the approach and write the code without seeing the solution.',
  },
  {
    question: 'Should I memorize complete solutions?',
    answer:
      'Focus on when a pattern applies, what must stay true at each step, and how much time and space it uses. Then try applying it to a new problem.',
  },
  {
    question: FREE_TIER_FAQ_QUESTION,
    answer: LEARNING_ACCESS_CLAIM,
  },
  {
    question: 'What does Pro add?',
    answer:
      'Pro saves your progress, notes, drafts, plans, and review history across devices. ' +
      'Pro also includes hosted code runs with verified submissions and debug traces, AI coaching, and more live Canvas boards and guest seats. ' +
      'On Free, learning is saved in this browser, and a free account keeps your bookmarks and tags.',
  },
  {
    question: 'Which topics does LinearBits Learn cover?',
    answer: `LinearBits Learn covers ${COVERED_TOPICS.join(', ')}. You can also practice individual programming languages.`,
  },
  {
    question: 'Do I need to install anything?',
    answer:
      'No. LinearBits Learn runs in your browser, including the code editor. ' +
      'You can also install it as a progressive web app for a focused desktop experience.',
  },
  {
    question: 'Which languages can I study in LinearBits Learn?',
    answer:
      'LinearBits Learn includes worked examples in Go and practice tracks for Java and Python. You can apply the same algorithmic patterns across languages.',
  },
];
