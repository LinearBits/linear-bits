import type { PackLessonBlock } from '@linearbits/sdk/plugin';
import { describe, expect, it } from 'vitest';
import { lessonFromBody } from '@/content/lessonBody';

const EVERY_KIND: Record<PackLessonBlock['kind'], PackLessonBlock> = {
  heading: { kind: 'heading', level: 2, text: 'Limits' },
  prose: { kind: 'prose', text: 'A limit asks what **f(x)** approaches.' },
  callout: { kind: 'callout', tone: 'note', title: 'Core question', text: 'Approach, not arrive.' },
  code: {
    kind: 'code',
    lang: 'python',
    code: 'print(1.001 + 1)\n',
    run: { expectedStdout: '2.001\n' },
  },
  list: { kind: 'list', ordered: true, items: ['Factor', 'Cancel'] },
  steps: { kind: 'steps', steps: [{ title: 'Substitute', caption: 'Try x = 1.' }] },
  keyPoints: { kind: 'keyPoints', points: ['Both sides must agree.'] },
  divider: { kind: 'divider' },
  image: {
    kind: 'image',
    src: 'https://example.com/limit.png',
    alt: 'Curve',
    width: 640,
    height: 360,
  },
  table: {
    kind: 'table',
    withHeadings: true,
    rows: [
      ['x', 'f(x)'],
      ['0.999', '1.999'],
    ],
  },
};

describe('pack lessons', () => {
  it('render every block kind a pack can ship', () => {
    const blocks = Object.values(EVERY_KIND);
    const lesson = lessonFromBody('ext-math-limits', 'Limits', undefined, 12, { blocks });
    expect(lesson?.blocks).toEqual(blocks);
  });
});
