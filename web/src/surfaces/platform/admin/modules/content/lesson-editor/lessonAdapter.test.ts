import { describe, expect, it } from 'vitest';
import type { LessonBlock } from './lessonBlocks';
import {
  blockEditorJsonToLessonBody,
  blockEditorToLessonBlocks,
  editorDataToLessonBlocks,
  editorDataToLessonBodyString,
  lessonBlocksToBlockEditor,
  lessonBlocksToEditorData,
  lessonBodyStringToEditorData,
  lessonBodyToBlockEditorJson,
  normalizeLessonBodyPayload,
  parseLessonBlocks,
  type EditorData,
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

describe('lessonBlocks <-> editor data round-trip', () => {
  it('preserves every block kind losslessly', () => {
    const editorData = lessonBlocksToEditorData(sample);
    expect(editorDataToLessonBlocks(editorData)).toEqual(sample);
  });

  it('maps kinds to the expected Editor.js block types', () => {
    const types = lessonBlocksToEditorData(sample).blocks.map((b) => b.type);
    expect(types).toEqual([
      'header',
      'paragraph',
      'callout',
      'code',
      'list',
      'steps',
      'keyPoints',
      'problemRef',
      'delimiter',
      'image',
      'media',
      'table',
      'embed',
    ]);
  });
});

describe('official plugin mappings', () => {
  it('maps quote → callout (note) and checklist → list', () => {
    const data: EditorData = {
      blocks: [
        {
          type: 'quote',
          data: { text: 'Stay curious.', caption: 'Ada', alignment: 'left' },
        },
        {
          type: 'checklist',
          data: {
            items: [
              { text: 'Done item', checked: true },
              { text: '<b>Todo</b>', checked: false },
            ],
          },
        },
        { type: 'delimiter', data: {} },
      ],
    };
    expect(editorDataToLessonBlocks(data)).toEqual([
      { kind: 'callout', tone: 'note', title: 'Ada', text: 'Stay curious.' },
      { kind: 'list', ordered: false, items: ['[x] Done item', '[ ] **Todo**'] },
      { kind: 'divider' },
    ]);
  });

  it('maps image / table / embed / raw with safety gates', () => {
    const data: EditorData = {
      blocks: [
        {
          type: 'image',
          data: {
            url: 'https://cdn.example.com/a.png',
            caption: 'Fig',
            withBorder: true,
            withBackground: false,
            stretched: false,
          },
        },
        { type: 'image', data: { url: 'http://insecure.example/a.png', caption: 'nope' } },
        {
          type: 'table',
          data: {
            withHeadings: true,
            content: [
              ['A', 'B'],
              ['1', '<b>2</b>'],
            ],
          },
        },
        {
          type: 'embed',
          data: {
            service: 'youtube',
            source: 'https://www.youtube.com/watch?v=xyz',
            embed: 'https://www.youtube.com/embed/xyz',
            caption: 'Demo',
            width: 560,
            height: 315,
          },
        },
        {
          type: 'embed',
          data: {
            service: 'youtube',
            source: 'https://www.youtube.com/watch?v=evil',
            embed: 'https://evil.com/embed/xyz',
          },
        },
        { type: 'raw', data: { html: '<p onclick="x()">Hi<script>alert(1)</script></p>' } },
      ],
    };
    const blocks = editorDataToLessonBlocks(data);
    expect(blocks.map((b) => b.kind)).toEqual(['image', 'table', 'embed', 'html']);
    expect(blocks[0]).toEqual({
      kind: 'image',
      src: 'https://cdn.example.com/a.png',
      alt: 'Fig',
      caption: 'Fig',
      withBorder: true,
    });
    expect(blocks[1]).toEqual({
      kind: 'table',
      withHeadings: true,
      rows: [
        ['A', 'B'],
        ['1', '**2**'],
      ],
    });
    expect(blocks[2]).toEqual({
      kind: 'embed',
      provider: 'youtube',
      source: 'https://www.youtube.com/watch?v=xyz',
      embedUrl: 'https://www.youtube.com/embed/xyz',
      caption: 'Demo',
      width: 560,
      height: 315,
    });
    const htmlBlock = blocks[3];
    expect(htmlBlock?.kind).toBe('html');
    if (htmlBlock?.kind === 'html') {
      expect(htmlBlock.html).toMatch(/Hi/);
      expect(htmlBlock.html).not.toMatch(/script|onclick/i);
    }
  });

  it('keeps an uploaded image URL through editor save and normalization', () => {
    const src = `/api/learn/scene-images/${'a'.repeat(64)}.webp`;
    const blocks = editorDataToLessonBlocks({
      blocks: [{ type: 'image', data: { url: src, caption: 'Diagram' } }],
    });
    expect(blocks).toEqual([{ kind: 'image', src, alt: 'Diagram', caption: 'Diagram' }]);
    expect(normalizeLessonBodyPayload({ blocks })).toEqual({ blocks });
    expect(
      editorDataToLessonBlocks({
        blocks: [{ type: 'image', data: { url: '/api/learn/scene-images/../secret' } }],
      }),
    ).toEqual([]);
  });
});

describe('editorDataToLessonBlocks hardening', () => {
  it('drops empty blocks and requires a problemRef id', () => {
    const data: EditorData = {
      blocks: [
        { type: 'paragraph', data: { text: '' } },
        { type: 'header', data: { text: '   ', level: 2 } },
        { type: 'problemRef', data: { itemId: '', note: 'orphan' } },
        { type: 'keyPoints', data: { points: ['', '  '] } },
      ],
    };
    expect(editorDataToLessonBlocks(data)).toEqual([]);
  });

  it('clamps heading levels and defaults callout tone', () => {
    const data: EditorData = {
      blocks: [
        { type: 'header', data: { text: 'H', level: 5 } },
        { type: 'callout', data: { tone: 'bogus', text: 'hi' } },
      ],
    };
    expect(editorDataToLessonBlocks(data)).toEqual([
      { kind: 'heading', level: 2, text: 'H' },
      { kind: 'callout', tone: 'note', text: 'hi' },
    ]);
  });

  it('tolerates nested @editorjs/list v2 item objects', () => {
    const data: EditorData = {
      blocks: [
        { type: 'list', data: { style: 'unordered', items: [{ content: '<b>x</b>', items: [] }] } },
      ],
    };
    expect(editorDataToLessonBlocks(data)).toEqual([
      { kind: 'list', ordered: false, items: ['**x**'] },
    ]);
  });

  it('ignores unknown block types and non-https images', () => {
    const data: EditorData = {
      blocks: [
        { type: 'mystery', data: { url: 'x' } },
        { type: 'image', data: { url: 'not-a-url' } },
      ],
    };
    expect(editorDataToLessonBlocks(data)).toEqual([]);
  });
});

describe('parseLessonBlocks', () => {
  it('accepts { blocks } and bare arrays, skipping unknown kinds', () => {
    expect(parseLessonBlocks({ blocks: [{ kind: 'prose', text: 'a' }] })).toHaveLength(1);
    expect(parseLessonBlocks([{ kind: 'prose', text: 'a' }])).toHaveLength(1);
    expect(parseLessonBlocks({ blocks: [{ kind: 'video', url: 'x' }] })).toEqual([]);
    expect(parseLessonBlocks(null)).toEqual([]);
    expect(parseLessonBlocks('nope')).toEqual([]);
  });

  it('drops malformed list/steps/keyPoints instead of crashing', () => {
    expect(
      parseLessonBlocks({
        blocks: [
          { kind: 'list' },
          { kind: 'steps' },
          { kind: 'keyPoints' },
          { kind: 'prose', text: 'ok' },
        ],
      }),
    ).toEqual([{ kind: 'prose', text: 'ok' }]);
  });
});

describe('lesson_body string bridge', () => {
  it('round-trips through the stored JSON string', () => {
    const json = JSON.stringify({ blocks: sample });
    const editorData = lessonBodyStringToEditorData(json);
    const backToString = editorDataToLessonBodyString(editorData);
    expect(JSON.parse(backToString)).toEqual({ blocks: sample });
  });

  it('returns empty string when the editor has no usable content', () => {
    const empty: EditorData = { blocks: [{ type: 'paragraph', data: { text: '' } }] };
    expect(editorDataToLessonBodyString(empty)).toBe('');
  });

  it('treats blank / invalid JSON as an empty document', () => {
    expect(lessonBodyStringToEditorData('')).toEqual({ blocks: [] });
    expect(lessonBodyStringToEditorData('not json')).toEqual({ blocks: [] });
  });
});

describe('normalizeLessonBodyPayload', () => {
  it('scrubs unsafe media/html while keeping valid blocks', () => {
    const out = normalizeLessonBodyPayload({
      blocks: [
        { kind: 'prose', text: 'ok' },
        { kind: 'image', src: 'http://bad.example/x.png' },
        { kind: 'html', html: '<p>Hi<script>x</script></p>' },
      ],
    });
    expect(out?.blocks.map((b) => b.kind)).toEqual(['prose', 'html']);
    const html = out?.blocks.find((b) => b.kind === 'html');
    expect(html && html.kind === 'html' ? html.html : '').not.toMatch(/script/i);
  });

  it('keeps a code block runnable challenge through a save', () => {
    // Every save (even a title-only edit) routes through this function; dropping
    // `id`/`run` here flips the course to missing_core_practice.
    const code = {
      kind: 'code',
      id: 'bfs-warmup',
      lang: 'python',
      code: 'print(1)',
      run: { stdin: '3\n', expectedStdout: '1', challenge: 'Return 2 instead.' },
    };
    expect(normalizeLessonBodyPayload({ blocks: [code] })).toEqual({ blocks: [code] });
  });

  it('keeps angle brackets in plain fields through a save', () => {
    // Every save normalizes the body; the plain fields used to go through the
    // HTML stripper, so a generic in a heading or caption lost its `<...>`.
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

  it('seeds contenteditable plain fields as escaped markup', () => {
    const [header] = lessonBlocksToEditorData([
      { kind: 'heading', level: 2, text: 'Map<K, V>' },
    ]).blocks;
    expect(header?.data.text).toBe('Map&lt;K, V&gt;');
    // What the browser hands back for that field decodes to the same text.
    expect(
      editorDataToLessonBlocks({ blocks: [{ type: 'header', data: { text: 'Map&lt;K, V&gt;' } }] }),
    ).toEqual([{ kind: 'heading', level: 2, text: 'Map<K, V>' }]);
  });

  it('keeps prose-only payloads and returns null when nothing survives', () => {
    expect(normalizeLessonBodyPayload({ blocks: [{ kind: 'prose', text: 'hello' }] })).toEqual({
      blocks: [{ kind: 'prose', text: 'hello' }],
    });
    expect(
      normalizeLessonBodyPayload({
        blocks: [{ kind: 'list' }, { kind: 'image', src: 'http://x' }],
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
    expect(roundTripped[0]).toEqual({ kind: 'heading', level: 2, text: 'Two Pointers' });
    expect(roundTripped[1]).toEqual({
      kind: 'prose',
      text: 'Move **left** and `right` pointers inward.',
    });
    expect(roundTripped[2]).toEqual({
      kind: 'list',
      ordered: false,
      items: ['Sorted array', 'O(1) extra space'],
    });
    expect(roundTripped[3]).toEqual({
      kind: 'callout',
      tone: 'remember',
      title: 'Invariant',
      text: 'Keep left < right',
    });
    expect(roundTripped[4]).toEqual({
      kind: 'code',
      lang: 'python',
      code: 'while l < r:\n    l += 1',
    });
    expect(roundTripped[5]).toEqual({ kind: 'divider' });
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
