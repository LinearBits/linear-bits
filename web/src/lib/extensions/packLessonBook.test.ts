import type { PackLesson } from '@linearbits/sdk/plugin';
import curriculum from '@linearbits/course-math/curriculum';
import { describe, expect, it } from 'vitest';
import {
  checkPackLessonBooks,
  lessonBookProblems,
} from '../../../scripts/lib/packLessonBookChecks.mts';

const base: PackLesson = {
  id: 'ext-demo-limits',
  title: 'Limits',
  contentVersion: '1.0.0',
  blocks: [
    { kind: 'prose', text: 'A limit is where f(x) heads.' },
    { kind: 'heading', level: 2, text: 'Practice: squeeze' },
    { kind: 'code', lang: 'python', code: 'print(2)\n', run: { expectedStdout: '2\n' } },
  ],
};

describe('lesson book standard for pack lessons', () => {
  it('accepts the Mathematics pack, the reference implementation', () => {
    expect(() =>
      checkPackLessonBooks({ id: curriculum.packId, courses: curriculum.courses }),
    ).not.toThrow();
  });

  it('needs a text page and a code page', () => {
    expect(
      lessonBookProblems(
        { ...base, blocks: [{ kind: 'heading', level: 2, text: 'Only' }] },
        new Set(),
      ),
    ).toEqual(['needs a prose block for its text page', 'needs a code block for its code page']);
    expect(lessonBookProblems(base, new Set())).toEqual([]);
  });

  it('keeps lists and paragraphs out of a single prose block', () => {
    expect(
      lessonBookProblems(
        {
          ...base,
          blocks: [{ kind: 'prose', text: 'Rules:\n\n* Power\n* Chain' }, ...base.blocks.slice(1)],
        },
        new Set(),
      ),
    ).toEqual([
      'block 1: move its bullet lines into a list block',
      'block 1: split its paragraphs into separate prose blocks',
    ]);
  });

  it('checks the book extras', () => {
    const problems = lessonBookProblems(
      {
        ...base,
        book: {
          quiz: [{ prompt: 'a', choices: ['x'], answerIndex: 3, explanation: '' }],
          comic: {
            title: 'Oops',
            panels: [
              { speaker: 'b', mood: 'happy', code: '1', output: '1', bubble: 'hi' },
              { speaker: 'a', mood: 'happy', code: '1', output: '1', bubble: 'yo' },
            ],
          },
          animation: {
            id: 'animate',
            label: 'Animate',
            title: 'One frame only',
            tone: 'blue',
            body: ['Not enough frames.'],
            scene: {
              kind: 'plot',
              x: { min: 0, max: 2 },
              y: { min: 0, max: 3 },
              curves: [
                {
                  points: [
                    [0, 1],
                    [2, 3],
                  ],
                  tone: 'blue',
                },
              ],
              frames: [{ hint: 'Only frame', points: [{ x: 5, y: 1, tone: 'pink' }] }],
            },
          },
          game: 'no-such-game',
          similar: [
            'ext-demo-limits',
            'ext-demo-missing',
            'trees-four-traversals',
            'trees-four-traversals',
          ],
          definition: { keyword: 'Limit', examples: [' '] },
        },
      },
      new Set(['ext-demo-limits']),
    );
    expect(problems).toEqual(
      expect.arrayContaining([
        'quiz: 1 questions (3–6)',
        'quiz question 1: needs 2–4 non-empty choices',
        'quiz question 1: answerIndex 3 is not a choice',
        'comic: the lesson has no warn callout to draw it over',
        'comic panel 1: speaker order is a, b',
        'animation: needs an array, grid, graph or plot scene with 2+ frames',
        'step 1 (animate) frame 1 point 0: (5, 1) is off the plot',
        'game: "no-such-game" is not a Dojo game',
        'similar: lists the lesson itself',
        'similar: "ext-demo-missing" is not an item in this pack or the catalog',
        'similar: lists an id twice',
        'definition: an example is blank',
      ]),
    );
    // Any catalog item counts, not only the free offline snapshot.
    expect(problems.filter((problem) => problem.includes('"trees-four-traversals"'))).toEqual([]);
  });
});
