import { describe, expect, it } from 'vitest';
import type { LessonBlock } from './lessonBlocks';
import {
  lessonBlocksToTiptapDoc,
  lessonBodyStringToTiptapDoc,
  tiptapDocToLessonBlocks,
  tiptapDocToLessonBodyString,
} from './tiptapLessonSchema';

const SAMPLE: LessonBlock[] = [
  { kind: 'heading', level: 2, text: 'Overview of Map<K, V>' },
  {
    kind: 'prose',
    text: 'Learn **BFS**, _DFS_, ==hot==, and `queues` — see [docs](https://x.dev).',
  },
  { kind: 'callout', tone: 'warn', title: 'Map<K, V>', text: 'Watch the _bounds_ & `size`.' },
  {
    kind: 'code',
    id: 'bfs-warmup',
    lang: 'cpp',
    code: 'vector<int> a = {1, 2};',
    caption: 'STL Map<K, V>',
    run: { stdin: '3\n', expectedStdout: '1', challenge: 'Return 2.' },
  },
  { kind: 'list', ordered: true, items: ['first', 'second **item**'] },
  {
    kind: 'steps',
    steps: [{ title: 'Init<T>', caption: 'Set `i = 0`' }, { caption: 'Loop ==now==' }],
  },
  { kind: 'keyPoints', points: ['O(n) time', 'O(1) ==extra== space'] },
  { kind: 'problemRef', itemId: 'two-sum', note: 'Warm up <Array>' },
  { kind: 'divider' },
  {
    kind: 'image',
    src: 'https://cdn.example.com/diagram.png',
    alt: 'BFS layers',
    caption: 'BFS layers',
    withBorder: true,
  },
  {
    kind: 'media',
    mediaType: 'video',
    src: '/uploads/public/11111111-1111-4111-8111-111111111111.mp4',
    caption: 'Walkthrough',
  },
  {
    kind: 'table',
    withHeadings: true,
    rows: [
      ['Op', 'Cost'],
      ['enqueue', 'O(1)'],
      ['dequeue', '**O(1)**'],
    ],
  },
  {
    kind: 'embed',
    provider: 'youtube',
    source: 'https://www.youtube.com/watch?v=abc123',
    embedUrl: 'https://www.youtube.com/embed/abc123',
    caption: 'Walkthrough',
    width: 560,
    height: 315,
  },
  {
    kind: 'html',
    html: '<p>Safe summary</p>',
  },
];

describe('tiptapLessonSchema round-trip', () => {
  it('round-trips every lesson block kind losslessly including generic angle brackets', () => {
    const doc = lessonBlocksToTiptapDoc(SAMPLE);
    expect(tiptapDocToLessonBlocks(doc)).toEqual(SAMPLE);
  });

  it('keeps an empty paragraph placeholder when body string is empty', () => {
    const doc = lessonBodyStringToTiptapDoc('');
    expect(doc).toEqual({ type: 'doc', content: [{ type: 'paragraph' }] });
    expect(tiptapDocToLessonBodyString(doc)).toBe('');
  });

  it('strips insecure image/media/embed/raw blocks on save', () => {
    const blocks = tiptapDocToLessonBlocks({
      type: 'doc',
      content: [
        { type: 'lessonImage', attrs: { url: 'http://insecure.dev/a.png', caption: 'bad' } },
        { type: 'lessonMedia', attrs: { mediaType: 'video', src: 'http://bad.dev/v.mp4' } },
        {
          type: 'lessonEmbed',
          attrs: {
            provider: 'youtube',
            source: 'https://youtube.com/watch?v=1',
            embedUrl: 'https://evil.dev/embed/1',
          },
        },
        {
          type: 'lessonRaw',
          attrs: { html: '<p onclick="x()">Safe<script>alert(1)</script></p>' },
        },
      ],
    });
    expect(blocks.map((b) => b.kind)).toEqual(['html']);
    expect(blocks[0]).toEqual({ kind: 'html', html: '<p>Safe</p>' });
  });
});
