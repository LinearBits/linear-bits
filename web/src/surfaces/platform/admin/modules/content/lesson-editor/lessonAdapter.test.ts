import { describe, expect, it } from 'vitest';
import type { LessonBlock } from './lessonBlocks';
import {
  blockEditorJsonToLessonBody,
  blockEditorToLessonBlocks,
  lessonBlocksToBlockEditor,
  lessonBodyToBlockEditorJson,
  normalizeLessonBodyPayload,
  parseLessonBlocks,
} from './lessonAdapter';

const sample: LessonBlock[] = [
  { kind: 'heading', level: 2, text: 'Overview' },
  { kind: 'prose', text: 'Learn **BFS** and `queues` — see [docs](https://x.dev).' },
  { kind: 'callout', tone: 'warn', title: 'Careful', text: 'Watch the _bounds_.' },
  {
    kind: 'code',
    id: 'bfs-warmup',
    lang: 'python',
    code: 'def f():\n    return 1',
    caption: 'A function',
    run: { stdin: '3\n', expectedStdout: '1', challenge: 'Return 2 instead.' },
  },
  { kind: 'list', ordered: true, items: ['first', 'second **item**'] },
  { kind: 'steps', steps: [{ title: 'Init', caption: 'Set `i = 0`' }, { caption: 'Loop' }] },
  { kind: 'keyPoints', points: ['O(n) time', 'O(1) space'] },
  { kind: 'problemRef', itemId: 'two-sum', note: 'Warm up' },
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
      ['dequeue', 'O(1)'],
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
];

describe('parseLessonBlocks', () => {
  it('accepts { blocks } and bare arrays, skipping unknown kinds', () => {
    expect(parseLessonBlocks({ blocks: [{ kind: 'prose', text: 'a' }] })).toHaveLength(1);
    expect(parseLessonBlocks([{ kind: 'prose', text: 'a' }])).toHaveLength(1);
    expect(parseLessonBlocks({ blocks: [{ kind: 'video', url: 'x' }] })).toEqual([]);
    expect(parseLessonBlocks(null)).toEqual([]);
    expect(parseLessonBlocks('nope')).toEqual([]);
  });

  it('drops malformed blocks and enforces defaults/safety bounds', () => {
    expect(
      parseLessonBlocks({
        blocks: [
          { kind: 'prose', text: '' },
          { kind: 'heading', level: 5, text: '  H  ' },
          { kind: 'callout', tone: 'bogus', text: 'hi' },
          { kind: 'problemRef', itemId: '', note: 'orphan' },
          { kind: 'keyPoints', points: ['', '  '] },
          { kind: 'image', src: 'not-a-url' },
          { kind: 'list' },
          { kind: 'steps' },
          { kind: 'keyPoints' },
        ],
      }),
    ).toEqual([
      { kind: 'heading', level: 2, text: 'H' },
      { kind: 'callout', tone: 'note', text: 'hi' },
    ]);
  });

  it('keeps an uploaded image API URL and rejects traversal paths', () => {
    const src = `/api/learn/scene-images/${'a'.repeat(64)}.webp`;
    expect(parseLessonBlocks({ blocks: [{ kind: 'image', src, caption: 'Diagram' }] })).toEqual([
      { kind: 'image', src, alt: 'Diagram', caption: 'Diagram' },
    ]);
    expect(
      parseLessonBlocks({ blocks: [{ kind: 'image', src: '/api/learn/scene-images/../secret' }] }),
    ).toEqual([]);
  });
});

describe('normalizeLessonBodyPayload', () => {
  it('scrubs unsafe media/embed/html while preserving valid blocks', () => {
    const out = normalizeLessonBodyPayload({
      blocks: [
        { kind: 'prose', text: 'See [bad](javascript:alert(1)) and [ok](https://x.dev)' },
        { kind: 'image', src: 'http://bad.example/x.png' },
        {
          kind: 'embed',
          provider: 'youtube',
          source: 'https://www.youtube.com/watch?v=evil',
          embedUrl: 'https://evil.com/embed/xyz',
        },
        {
          kind: 'table',
          withHeadings: true,
          rows: [
            ['', ''],
            ['A', '**B**'],
          ],
        },
        { kind: 'html', html: '<p onclick="x()">Hi<script>alert(1)</script></p>' },
      ],
    });
    expect(out?.blocks.map((b) => b.kind)).toEqual(['prose', 'table', 'html']);
    expect(out?.blocks[0]).toEqual({
      kind: 'prose',
      text: 'See [bad](javascript:alert(1)) and [ok](https://x.dev)',
    });
    expect(out?.blocks[1]).toEqual({
      kind: 'table',
      withHeadings: true,
      rows: [['A', '**B**']],
    });
    const html = out?.blocks.find((b) => b.kind === 'html');
    expect(html && html.kind === 'html' ? html.html : '').not.toMatch(/script|onclick/i);
  });

  it('preserves full sample blocks including runnable challenge metadata', () => {
    expect(normalizeLessonBodyPayload({ blocks: sample })).toEqual({ blocks: sample });
  });

  it('keeps angle brackets in plain fields through normalization', () => {
    const blocks: LessonBlock[] = [
      { kind: 'heading', level: 2, text: 'Map<K, V> basics' },
      { kind: 'prose', text: 'Use `List<Integer>` when 1 < 2.' },
      { kind: 'callout', tone: 'note', title: 'Vec<T> & you', text: 'ok' },
      { kind: 'code', lang: 'java', code: 'List<Integer> xs;', caption: 'A List<Integer>' },
      { kind: 'steps', steps: [{ title: 'Build Map<K, V>', caption: 'go' }] },
      { kind: 'problemRef', itemId: 'two-sum', note: 'Uses HashMap<K, V>' },
      {
        kind: 'image',
        src: 'https://cdn.example.com/a.png',
        alt: 'Tree<T> layout',
        caption: 'Tree<T> layout',
      },
      {
        kind: 'embed',
        provider: 'youtube',
        source: 'https://www.youtube.com/watch?v=abc123',
        embedUrl: 'https://www.youtube.com/embed/abc123',
        caption: 'Option<T> walkthrough',
      },
    ];
    expect(normalizeLessonBodyPayload({ blocks })).toEqual({ blocks });
  });

  it('returns null when nothing usable survives', () => {
    expect(
      normalizeLessonBodyPayload({
        blocks: [
          { kind: 'list' },
          { kind: 'image', src: 'http://x' },
          { kind: 'table', rows: [['', '  ']] },
        ],
      }),
    ).toBeNull();
  });
});

describe('BlockEditor <-> LessonBlock bridge', () => {
  it('converts reading lesson blocks into first-party BlockEditor blocks and back', () => {
    const lessonBlocks: LessonBlock[] = [
      { kind: 'heading', level: 2, text: 'Two Pointers' },
      { kind: 'prose', text: 'Move **left** and `right` pointers inward.' },
      { kind: 'list', ordered: false, items: ['Sorted array', 'O(1) extra space'] },
      { kind: 'callout', tone: 'remember', title: 'Invariant', text: 'Keep left < right' },
      { kind: 'code', lang: 'python', code: 'while l < r:\n    l += 1' },
      { kind: 'divider' },
    ];
    const editorBlocks = lessonBlocksToBlockEditor(lessonBlocks);
    expect(editorBlocks.length).toBeGreaterThanOrEqual(6);

    const roundTripped = blockEditorToLessonBlocks(editorBlocks);
    expect(roundTripped).toEqual(lessonBlocks);
  });

  it('round-trips lessonBody JSON string through BlockEditor JSON', () => {
    const rawBody = JSON.stringify({
      blocks: [
        { kind: 'heading', level: 2, text: 'Core Concept' },
        { kind: 'prose', text: 'Every recursive call pushes a frame.' },
      ],
    });
    const editorJson = lessonBodyToBlockEditorJson(rawBody);
    const nextBody = blockEditorJsonToLessonBody(editorJson);
    expect(JSON.parse(nextBody)).toEqual({
      blocks: [
        { kind: 'heading', level: 2, text: 'Core Concept' },
        { kind: 'prose', text: 'Every recursive call pushes a frame.' },
      ],
    });
  });
});
