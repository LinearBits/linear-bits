import { describe, expect, it } from 'vitest';
import { lessonFromBody } from './lessonBody';
import { quizFromApi } from './quizFromApi';

describe('lessonFromBody', () => {
  it('keeps uploaded video and audio while rejecting unsafe media sources', () => {
    const src = '/uploads/public/11111111-1111-4111-8111-111111111111.mp4';
    const lesson = lessonFromBody('media', 'Media', undefined, undefined, {
      blocks: [
        { kind: 'media', mediaType: 'video', src, caption: 'Walkthrough' },
        { kind: 'media', mediaType: 'audio', src: 'https://cdn.example.com/explanation.mp3' },
        { kind: 'media', mediaType: 'video', src: 'javascript:alert(1)' },
        { kind: 'media', mediaType: 'other', src },
      ],
    });
    expect(lesson?.blocks).toEqual([
      { kind: 'media', mediaType: 'video', src, caption: 'Walkthrough' },
      { kind: 'media', mediaType: 'audio', src: 'https://cdn.example.com/explanation.mp3' },
    ]);
  });
  it('returns null for missing/invalid payloads', () => {
    expect(lessonFromBody('x', 'T', undefined, undefined, null)).toBeNull();
    expect(lessonFromBody('x', 'T', undefined, undefined, {})).toBeNull();
    expect(lessonFromBody('x', 'T', undefined, undefined, { blocks: [] })).toBeNull();
  });

  it('accepts { blocks } and bare arrays', () => {
    const blocks = [{ kind: 'prose', text: 'Hello' }];
    const a = lessonFromBody('x', 'Title', 'Sum', 5, { blocks });
    expect(a?.blocks).toHaveLength(1);
    expect(a?.title).toBe('Title');
    expect(a?.estimatedMinutes).toBe(5);
    const b = lessonFromBody('x', 'Title', undefined, undefined, blocks);
    expect(b?.blocks[0]).toEqual(blocks[0]);
  });

  it('skips unknown block kinds', () => {
    const lesson = lessonFromBody('x', 'T', undefined, undefined, {
      blocks: [
        { kind: 'video', url: 'x' },
        { kind: 'prose', text: 'ok' },
      ],
    });
    expect(lesson?.blocks).toHaveLength(1);
  });

  it('preserves validated runnable-code metadata and stable ids', () => {
    const lesson = lessonFromBody('x', 'T', undefined, undefined, {
      blocks: [
        {
          kind: 'code',
          id: '  variables-basic  ',
          lang: 'go',
          code: 'package main\nfunc main() {}',
          caption: 'A complete program',
          run: {
            stdin: 'Ada\n',
            expectedStdout: 'hello Ada\n',
            challenge: '  Change the name.  ',
            ignored: true,
          },
        },
        {
          kind: 'code',
          id: 42,
          lang: 'go',
          code: 'func helper() {}',
          run: true,
        },
      ],
    });

    expect(lesson?.blocks[0]).toEqual({
      kind: 'code',
      id: 'variables-basic',
      lang: 'go',
      code: 'package main\nfunc main() {}',
      caption: 'A complete program',
      run: {
        stdin: 'Ada\n',
        expectedStdout: 'hello Ada\n',
        challenge: 'Change the name.',
      },
    });
    expect(lesson?.blocks[1]).toEqual({
      kind: 'code',
      lang: 'go',
      code: 'func helper() {}',
    });
  });

  it('accepts media kinds and drops unsafe ones', () => {
    const uploaded = `/api/learn/scene-images/${'a'.repeat(64)}.webp`;
    const lesson = lessonFromBody('x', 'T', undefined, undefined, {
      blocks: [
        { kind: 'divider' },
        { kind: 'image', src: 'https://cdn.example.com/a.png', caption: 'A' },
        { kind: 'image', src: uploaded, caption: 'Uploaded' },
        { kind: 'image', src: 'http://insecure.example/a.png' },
        {
          kind: 'embed',
          provider: 'youtube',
          source: 'https://www.youtube.com/watch?v=1',
          embedUrl: 'https://www.youtube.com/embed/1',
        },
        {
          kind: 'embed',
          provider: 'youtube',
          source: 'https://www.youtube.com/watch?v=1',
          embedUrl: 'https://evil.com/embed/1',
        },
        { kind: 'html', html: '<p onclick="x()">Hi<script>alert(1)</script></p>' },
        { kind: 'table', withHeadings: true, rows: [['A'], ['1']] },
        { kind: 'list' },
        { kind: 'steps' },
      ],
    });
    expect(lesson?.blocks.map((b) => b.kind)).toEqual([
      'divider',
      'image',
      'image',
      'embed',
      'html',
      'table',
    ]);
    const html = lesson?.blocks.find((b) => b.kind === 'html');
    expect(lesson?.blocks.find((b) => b.kind === 'image' && b.src === uploaded)).toBeTruthy();
    expect(html && html.kind === 'html' ? html.html : '').not.toMatch(/script|onclick/i);
  });

  it('keeps a valid image width/height so the browser can reserve layout space, drops invalid ones', () => {
    const lesson = lessonFromBody('x', 'T', undefined, undefined, {
      blocks: [
        { kind: 'image', src: 'https://cdn.example.com/a.png', width: 800.6, height: 600 },
        { kind: 'image', src: 'https://cdn.example.com/b.png', width: -1, height: 0 },
        { kind: 'image', src: 'https://cdn.example.com/c.png' },
      ],
    });
    const [withDims, negative, withoutDims] = lesson?.blocks ?? [];
    expect(withDims).toMatchObject({ width: 801, height: 600 });
    expect(negative).not.toHaveProperty('width');
    expect(negative).not.toHaveProperty('height');
    expect(withoutDims).not.toHaveProperty('width');
    expect(withoutDims).not.toHaveProperty('height');
  });
});

describe('quizFromApi', () => {
  it('maps DB quiz into plugin QuizQuestion shape', () => {
    const mapped = quizFromApi([
      {
        id: 'q1',
        prompt: 'P?',
        explain: 'because',
        archived: false,
        choices: [
          { label: 'A', isCorrect: true },
          { label: 'B', isCorrect: false },
        ],
      },
      {
        id: 'q2',
        prompt: 'hidden',
        archived: true,
        choices: [
          { label: 'A', isCorrect: true },
          { label: 'B', isCorrect: false },
        ],
      },
    ]);
    expect(mapped).toHaveLength(1);
    expect(mapped[0]?.choices[0]?.correct).toBe(true);
    expect(mapped[0]?.explain).toBe('because');
  });
});
