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

export const HOME_FAQ: readonly FaqEntry[] = [
  {
    question: 'What is LinearBits?',
    answer:
      'LinearBits is a memory system for data structures and algorithms, built for the gap ' +
      'between solving a problem and still being able to write it on interview day. Its ' +
      'patterns live in BigO City — a guide, a district, and memory rooms built so the pattern ' +
      'is something you can picture. A room is the cue: LinearBits takes the notes away and ' +
      'asks for the move, an in-browser code studio checks whether you can rebuild the solution ' +
      'from memory, and spaced repetition brings each room back around the point you would ' +
      'start to lose it.',
  },
  {
    question: 'Why do I forget problems I already solved?',
    answer:
      'Practice that only re-reads a solution trains recognition — the feeling that the move looks familiar while it is on screen. An interview takes the notes away and asks for recall. LinearBits walks a spatial cue, hides the notes, and brings the same pattern back later today, then in days, then in weeks, so the rebuild is scheduled instead of hoped for.',
  },
  {
    question: 'How is LinearBits different from ordinary coding-practice sites?',
    answer:
      'Practice sites optimize for finishing a list of problems. LinearBits optimizes for ' +
      'retrieval months later. Every pattern is placed somewhere you can picture, checked with ' +
      'the notes away rather than re-read from a solution, and scheduled to return as ' +
      'the forgetting curve starts to take it. The goal is not solving a problem today; it is ' +
      'recalling the approach when you meet it again.',
  },
  {
    question: 'How does LinearBits use spaced repetition for coding interviews?',
    answer:
      'LinearBits schedules a rebuild of the same pattern later today, then in days, then in weeks — on a memory room, not on a new problem list. The first return is the same day, while the walk is still warm. Later returns sit on the forgetting curve so a two-to-eight-week interview window reviews what you already solved.',
  },
  {
    question: 'Is Anki enough for algorithm interview prep?',
    answer:
      'A flashcard can name a pattern. An interview asks you to write the move with the notes away. LinearBits keeps a spacing schedule and puts the cue in a room you can walk, then hides the notes and asks for the rebuild. Cards stay useful for names and definitions; algorithm moves belong in a room.',
  },
  {
    question: 'What is the difference between recognizing a pattern and recalling it?',
    answer:
      'Recognition is the feeling that a solution looks familiar while it is on screen. Recall ' +
      'is producing it with nothing on screen, which is what an interview asks for. Re-reading ' +
      'familiar solutions mostly trains recognition. LinearBits takes the notes away and makes ' +
      'you answer from the room alone, then schedules the next attempt as the memory starts to ' +
      'fade.',
  },
  {
    question: 'Is memorizing algorithms a bad way to prepare?',
    answer:
      'LinearBits does not ask you to memorize solutions. It builds recall of the shape of each ' +
      'pattern — the signal that triggers it, the core move, the invariant that must hold, and ' +
      'the cost — so that deriving the rest is fast instead of starting from nothing. Strong ' +
      'engineers already carry these shapes; this makes the process deliberate rather than ' +
      'accidental.',
  },
  {
    question: 'What can I use LinearBits for free?',
    answer: LEARNING_ACCESS_CLAIM,
  },
  {
    question: 'What does Pro add?',
    answer:
      'Pro saves your progress, notes, drafts, plans, and review history to your account and syncs them on every device. ' +
      'It adds hosted code runs with verified submissions and debug traces; the Go further tools after a solve ' +
      '(interviewer follow-ups, Performance Lab, and AI solution review); the AI Coach; more live Canvas boards and guest seats; ' +
      'and managed AI Apply with other hosted Jobs tools. Without Pro, learning is saved in this browser, ' +
      'and a free account keeps your bookmarks and tags.',
  },
  {
    question: 'Which topics does LinearBits cover?',
    answer: `LinearBits covers ${COVERED_TOPICS.join(', ')} — plus language-specific practice tracks.`,
  },
  {
    question: 'Do I need to install anything?',
    answer:
      'No. LinearBits runs in the browser, including the code editor and the solution runner. ' +
      'You can also install it as a progressive web app for a focused desktop experience.',
  },
  {
    question: 'What programming languages does LinearBits support?',
    answer:
      'Solutions and visual replays are written in Go, with dedicated micro-coding tracks for ' +
      'Java and Python. The patterns themselves are language-independent, and the code studio ' +
      'runs your submission against the same test cases regardless of how you write it.',
  },
];
