import { INVARIANT_MAX, TAKEAWAY_MAX } from './journalClient';

/** `{{item}}` takes the entry's ID. `[[…]]` is a blank the learner writes over. */
export interface EntryTemplate {
  readonly id: string;
  readonly title: string;
  readonly when: string;
  readonly takeaway: string;
  readonly invariantNote: string;
}

export interface EntryText {
  readonly takeaway: string;
  readonly invariantNote: string;
}

export const ENTRY_TEMPLATES: readonly EntryTemplate[] = [
  {
    id: 'key-idea',
    title: 'Key idea',
    when: 'You solved it and want to keep one sentence',
    takeaway:
      'The idea behind {{item}}: [[the one fact that makes it work]].\nI will reach for this when I see [[the clue in the question]].',
    invariantNote: '[[What stays true on every step]]',
  },
  {
    id: 'mistake',
    title: 'Mistake I made',
    when: 'A wrong answer taught you something',
    takeaway:
      'In {{item}} I [[what I did wrong]].\nIt failed on [[the input that broke it]].\nNext time I will [[the check to make first]].',
    invariantNote: '[[The rule my code broke]]',
  },
  {
    id: 'pattern-match',
    title: 'Pattern to spot',
    when: 'Link this one to others like it',
    takeaway:
      'Pattern: [[name of the pattern]].\nClues: [[words or limits in the question]].\nSame idea as [[another problem]], but here [[what is different]].',
    invariantNote: '[[What the pattern keeps true]]',
  },
  {
    id: 'two-approaches',
    title: 'Two ways to solve it',
    when: 'You compared a slow and a fast solution',
    takeaway:
      'First way: [[idea]], [[time and space]].\nBetter way: [[idea]], [[time and space]].\nThe better way wins because [[the repeated work it removes]].',
    invariantNote: '[[What the faster way keeps true]]',
  },
  {
    id: 'loop-check',
    title: 'Prove the loop',
    when: 'You want to be sure it is correct',
    takeaway:
      'Before the loop: [[what is already true]].\nAfter each step: [[what is still true]].\nWhen it stops: [[why that gives the answer]].',
    invariantNote: '[[The same fact in symbols, such as target stays in lo..hi]]',
  },
  {
    id: 'edge-cases',
    title: 'Edge cases',
    when: 'Small inputs kept catching you',
    takeaway:
      'Check these for {{item}}:\n- Empty: [[expected result]]\n- One element: [[expected result]]\n- Repeats: [[expected result]]\n- Largest input: [[what could be too slow or too big]]',
    invariantNote: '',
  },
  {
    id: 'lesson-notes',
    title: 'Lesson notes',
    when: 'You finished a lesson, not a problem',
    takeaway:
      'In my own words: [[the main idea]].\nAn example I made up: [[small example]].\nStill unclear: [[one question to come back to]].',
    invariantNote: '',
  },
  {
    id: 'say-it-out-loud',
    title: 'Interview explanation',
    when: 'Practice how you would explain it',
    takeaway:
      'I would start by asking [[a question about the input]].\nMy plan is [[the approach in one sentence]].\nIt takes [[time]] time and [[space]] space, because [[reason]].',
    invariantNote: '[[The sentence that convinces the interviewer it is correct]]',
  },
];

const BLANK = /\[\[[^[\]\n]+\]\]/g;
const blanksIn = (texts: readonly string[]) =>
  new Set(texts.flatMap((text) => text.match(BLANK) ?? []));
const TEMPLATE_BLANKS = blanksIn(
  ENTRY_TEMPLATES.flatMap(({ takeaway, invariantNote }) => [takeaway, invariantNote]),
);
const INVARIANT_BLANKS = blanksIn(ENTRY_TEMPLATES.map((template) => template.invariantNote));

/** Only blanks a template left. A learner's own `[[1, 2], [3]]` or `grid[[0]]` is their text. */
const openBlanks = (text: string) =>
  [...text.matchAll(BLANK)].filter((match) => TEMPLATE_BLANKS.has(match[0]));

export function countBlanks(text: string): number {
  return openBlanks(text).length;
}

/** The first blank at or after `from`. */
export function nextBlank(text: string, from = 0): { start: number; end: number } | null {
  const hit = openBlanks(text).find((match) => match.index >= from);
  return hit ? { start: hit.index, end: hit.index + hit[0].length } : null;
}

/** The first blank as it is written, brackets included. */
export function firstBlank(text: string): string | undefined {
  return openBlanks(text)[0]?.[0];
}

/** The note without the lines a template added and nobody wrote on: the note is optional. */
export function withoutUntouchedInvariant(note: string): string {
  if (!note.split('\n').some((line) => INVARIANT_BLANKS.has(line.trim()))) return note;
  return note
    .split('\n')
    .filter((line) => !INVARIANT_BLANKS.has(line.trim()))
    .join('\n')
    .trim();
}

const below = (typed: string, added: string) =>
  typed.trim() && added ? `${typed.trimEnd()}\n\n${added}` : typed.trim() ? typed : added;

/**
 * The template under whatever is already written, or null when the result would not
 * fit in an entry.
 */
export function addEntryTemplate(
  template: EntryTemplate,
  current: EntryText,
  itemId: string,
): EntryText | null {
  const name = itemId.trim();
  // A function replacement, so `$&` in an ID is never read as a pattern.
  const text = template.takeaway.replaceAll('{{item}}', () => name || 'this one');
  const takeaway = below(current.takeaway, text);
  const invariantNote = below(current.invariantNote, template.invariantNote);
  return takeaway.length > TAKEAWAY_MAX || invariantNote.length > INVARIANT_MAX
    ? null
    : { takeaway, invariantNote };
}
