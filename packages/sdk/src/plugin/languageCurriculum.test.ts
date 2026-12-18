import { describe, expect, it } from 'vitest';
import { buildLanguageCurriculum, type LanguageCurriculumOptions } from './index.js';

const questions = [
  { id: 'q', prompt: 'Why?', choices: [{ label: 'A', correct: true }, { label: 'B' }] },
];

const options: LanguageCurriculumOptions = {
  packId: 'demo',
  version: '1.0.0',
  language: 'go',
  migrations: [],
  practice: [],
  practiceReferences: {},
  lessonStudy: { reading: { game: 'heap' } },
  source: {
    course: {
      id: 'demo',
      title: 'Demo',
      topics: [
        {
          id: 'chapter',
          title: 'Chapter',
          items: [
            { id: 'reading', kind: 'reading', contentVersion: '1.0.0' },
            { id: 'final', kind: 'quiz' },
          ],
        },
      ],
    },
    lessons: [
      {
        id: 'reading',
        title: 'Read',
        blocks: [{ kind: 'code', lang: 'python', code: 'print(1)', run: { expectedStdout: '1' } }],
      },
    ],
    checkpoint: {
      id: 'final',
      courseId: 'demo',
      title: 'Final',
      passPct: 100,
      contentVersion: '1.0.0',
      questions,
    },
    notebooks: {
      reading: {
        definition: { keyword: 'Output', examples: ['print(1)'] },
        anatomy: {
          caption: 'Print twice',
          lines: [
            { code: 'print(1)', note: 'First' },
            { code: 'print(2)', note: 'Second' },
          ],
        },
        comic: {
          panels: [
            { speaker: 'a', mood: 'worried', code: 'x', output: 'err', bubble: 'Wait' },
            { speaker: 'b', mood: 'happy', code: 'y', output: 'ok', bubble: 'Fixed' },
          ],
        },
      },
    },
  },
  chapterCheckpoints: [
    {
      topicId: 'chapter',
      id: 'quiz',
      title: 'Quiz',
      contentVersion: '1.0.0',
      learningObjectives: ['Read'],
      questions,
    },
  ],
};

describe('buildLanguageCurriculum', () => {
  it.each(['go', 'python', 'java'] as const)(
    'keeps %s checkpoint timing, migrations and lesson study',
    (language) => {
      const pack = buildLanguageCurriculum({
        ...options,
        language,
        ...(language === 'java'
          ? { chapterOptions: { language, useQuestionCountAsMinutes: true } }
          : {}),
      });
      const topic = pack.courses[0]?.topics[0];
      expect(pack.migrations).toBe(options.migrations);
      expect(topic?.lessons?.[0]?.book?.game).toBe('heap');
      const checkpoint = topic?.checkpoints?.find((item) => item.id === 'quiz');
      expect(checkpoint).toMatchObject({
        estimatedMinutes: language === 'java' ? questions.length : 5,
        prereqs: ['reading'],
        skillIds: [
          'chapter',
          'demo',
          ...(language === 'java' ? [language] : []),
          'chapter-checkpoint',
        ],
      });
    },
  );
});
