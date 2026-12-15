import { describe, expect, it } from 'vitest';
import type { LessonBlock } from '@/content/lessons/types';
import { lessonBookExtrasFromBody } from './lessonBookExtras';

const references: LessonBlock[] = [
  { kind: 'problemRef', itemId: 'lru-cache-core' },
  { kind: 'prose', text: 'Compare how the next exercise manages eviction.' },
  { kind: 'problemRef', itemId: 'lfu-cache' },
  { kind: 'problemRef', itemId: 'lru-cache-core' },
];

describe('lesson study relationships', () => {
  it('uses the lesson’s authored problem references in the Similar row', () => {
    expect(lessonBookExtrasFromBody({}, references)).toEqual({
      similar: ['lru-cache-core', 'lfu-cache'],
    });
  });

  it('keeps the course pack’s explicit study order', () => {
    expect(
      lessonBookExtrasFromBody(
        {
          lessonBook: { similar: ['another-lesson', 'lfu-cache', 'another-lesson'], game: 'dojo' },
        },
        references,
      ),
    ).toEqual({ game: 'dojo', similar: ['another-lesson', 'lfu-cache'] });
  });
});
