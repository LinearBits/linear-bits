import { beforeEach, describe, expect, it, vi } from 'vitest';
import { lessonFromBody } from '@/content/lessonBody';
import * as engine from '@linearbits/typealong/typeAlongEngine';
import { itemHasTypeAlongContent } from './typeAlongGate';

vi.mock('@linearbits/typealong/typeAlongEngine', async (importOriginal) => {
  const real = await importOriginal<typeof import('@linearbits/typealong/typeAlongEngine')>();
  return { ...real, meaningfulLength: vi.fn(real.meaningfulLength) };
});

function reading(body: unknown) {
  return {
    kind: 'reading' as const,
    id: 'lesson-a',
    title: 'Lesson A',
    ...(body === undefined ? {} : { lessonBody: body }),
  };
}

const CODE_BODY = { blocks: [{ kind: 'code', lang: 'go', code: 'x := 1' }] };

/** The answer the full lesson parse would give — the raw scan must agree. */
function viaParse(body: unknown): boolean {
  const lesson = lessonFromBody('lesson-a', 'Lesson A', undefined, undefined, body);
  return (
    lesson !== null &&
    lesson.blocks.some(
      (block) => block.kind === 'code' && engine.meaningfulLength(block.code, block.lang) > 0,
    )
  );
}

describe('itemHasTypeAlongContent', () => {
  beforeEach(() => {
    vi.mocked(engine.meaningfulLength).mockClear();
  });

  it('scans a reading body once per item object', () => {
    const item = reading(CODE_BODY);
    expect(itemHasTypeAlongContent(item)).toBe(true);
    expect(itemHasTypeAlongContent(item)).toBe(true);
    expect(engine.meaningfulLength).toHaveBeenCalledTimes(1);
  });

  it('keys on the item object, not its id, so a swapped catalog item is re-read', () => {
    expect(itemHasTypeAlongContent(reading(undefined))).toBe(false);
    // Same id, new object with a body: the thin→live catalog swap.
    expect(itemHasTypeAlongContent(reading(CODE_BODY))).toBe(true);
  });

  it('never scans non-readings', () => {
    expect(itemHasTypeAlongContent({ ...reading(CODE_BODY), kind: 'problem' })).toBe(false);
    expect(itemHasTypeAlongContent({ ...reading(CODE_BODY), kind: 'quiz' })).toBe(false);
    expect(engine.meaningfulLength).not.toHaveBeenCalled();
  });

  it.each([
    ['array body', [{ kind: 'code', lang: 'go', code: 'x := 1' }]],
    ['blocks body', CODE_BODY],
    ['blank code', { blocks: [{ kind: 'code', lang: 'go', code: '   \n' }] }],
    ['comment-only code', { blocks: [{ kind: 'code', lang: 'go', code: '// only a note' }] }],
    [
      'no code block',
      {
        blocks: [
          { kind: 'prose', text: 'hi' },
          { kind: 'html', html: '<b>x</b>' },
        ],
      },
    ],
    ['missing lang', { blocks: [{ kind: 'code', code: 'print(1)' }] }],
    ['non-string code', { blocks: [{ kind: 'code', lang: 'py', code: 42 }] }],
    ['empty blocks', { blocks: [] }],
    ['malformed body', 'not a body'],
    ['null entries', [null, 3, { kind: 'code', lang: 'go', code: 'y := 2' }]],
  ])('matches the full lesson parse for %s', (_label, body) => {
    expect(itemHasTypeAlongContent(reading(body))).toBe(viaParse(body));
  });
});
