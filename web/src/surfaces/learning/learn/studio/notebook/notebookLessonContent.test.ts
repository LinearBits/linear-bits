import { describe, expect, it } from 'vitest';
import { NOTEBOOK_LESSON_AUTHORING_CONTENT } from './notebookLessonAuthoringContent.testSupport';
import {
  notebookComicFromLessonBody,
  notebookContentFromLessonBody,
} from './notebookLessonContent';

const comic = {
  title: 'A two-step lesson',
  panels: [
    { speaker: 'a', mood: 'smug', code: 'print(1)', output: '1', bubble: 'This looks easy.' },
    {
      speaker: 'b',
      mood: 'worried',
      code: 'print(2)',
      output: '2',
      bubble: 'Check the second step.',
    },
  ],
};

describe('notebookComicFromLessonBody', () => {
  it('reads a complete character exchange from a delivered lesson body', () => {
    expect(notebookComicFromLessonBody({ blocks: [], notebookComic: comic })).toEqual(comic);
  });

  it('rejects malformed dialogue rather than rendering partial speech', () => {
    expect(notebookComicFromLessonBody(null)).toBeUndefined();
    expect(
      notebookComicFromLessonBody({ notebookComic: { ...comic, panels: [] } }),
    ).toBeUndefined();
    expect(
      notebookComicFromLessonBody({
        notebookComic: { ...comic, panels: [comic.panels[0], comic.panels[0]] },
      }),
    ).toBeUndefined();
    expect(
      notebookComicFromLessonBody({
        notebookComic: {
          ...comic,
          panels: [comic.panels[0], { ...comic.panels[1], output: ' ' }],
        },
      }),
    ).toBeUndefined();
  });
});

describe('notebookContentFromLessonBody', () => {
  it('accepts every authored figure and quiz when delivered by a lesson body', () => {
    for (const [id, authored] of Object.entries(NOTEBOOK_LESSON_AUTHORING_CONTENT)) {
      const extras = Object.fromEntries(
        Object.entries(authored).filter(([key]) => key !== 'comic'),
      );
      if (Object.keys(extras).length === 0) continue;
      expect(notebookContentFromLessonBody({ notebookContent: extras }), id).toEqual(extras);
    }
  });

  it('does not render malformed or absent quiz content', () => {
    expect(notebookContentFromLessonBody({})).toBeUndefined();
    expect(
      notebookContentFromLessonBody({
        notebookContent: {
          quiz: {
            questions: [
              { prompt: 'Pick one', choices: ['A', 'B'], answerIndex: 2, explanation: '' },
            ],
          },
        },
      }),
    ).toBeUndefined();
  });
});
