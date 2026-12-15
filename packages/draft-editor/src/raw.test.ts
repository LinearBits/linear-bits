import { describe, expect, it } from 'vitest';
import {
  draftRawFromPlainText,
  draftRawPlainText,
  isDraftRaw,
  isDraftRawEmpty,
  parseDraftRaw,
  replaceDraftBlockText,
} from './raw';

const RAW = JSON.stringify({
  blocks: [
    {
      key: 'a1',
      type: 'header-two',
      text: 'Plan',
      depth: 0,
      inlineStyleRanges: [{ offset: 0, length: 4, style: 'BOLD' }],
      entityRanges: [],
      data: {},
    },
    {
      key: 'b2',
      type: 'unordered-list-item',
      text: 'ship it',
      depth: 1,
      inlineStyleRanges: [],
      entityRanges: [{ offset: 0, length: 4, key: 0 }],
    },
  ],
  entityMap: { 0: { type: 'LINK', mutability: 'MUTABLE', data: { url: 'https://x.y' } } },
});

describe('draft raw helpers', () => {
  it('parses a raw document and reads its plain text', () => {
    const raw = parseDraftRaw(RAW);
    expect(raw?.blocks.map((block) => block.type)).toEqual(['header-two', 'unordered-list-item']);
    expect(raw?.blocks[1]?.depth).toBe(1);
    expect(raw?.entityMap['0']?.data?.url).toBe('https://x.y');
    expect(draftRawPlainText(RAW)).toBe('Plan\nship it');
    expect(isDraftRaw(RAW)).toBe(true);
    expect(isDraftRawEmpty(RAW)).toBe(false);
  });

  it('rejects anything that is not a raw document', () => {
    expect(parseDraftRaw('')).toBeNull();
    expect(parseDraftRaw('not json')).toBeNull();
    expect(parseDraftRaw('[{"id":"x","type":"paragraph","content":"block editor"}]')).toBeNull();
    expect(isDraftRaw('{"entityMap":{}}')).toBe(false);
    expect(draftRawPlainText('{"blocks":"nope"}')).toBe('');
  });

  it('drops malformed ranges and fills in missing keys', () => {
    const raw = parseDraftRaw(
      JSON.stringify({
        blocks: [{ text: 'x', inlineStyleRanges: [{ offset: 0, length: 0, style: 'BOLD' }, null] }],
      }),
    );
    expect(raw?.blocks[0]).toMatchObject({ key: 'b0', type: 'unstyled', inlineStyleRanges: [] });
  });

  it('keeps each entity range with its own key when a malformed entry is dropped', () => {
    const json = JSON.stringify({
      blocks: [
        { text: 'see docs', entityRanges: [null, { offset: 4, length: 4, key: 5 }] },
        { text: 'go there', entityRanges: ['x', { offset: 3, length: 5, key: 7 }] },
      ],
    });
    const raw = parseDraftRaw(json);
    expect(raw?.blocks[0]?.entityRanges).toEqual([{ offset: 4, length: 4, key: 5 }]);
    expect(raw?.blocks[1]?.entityRanges).toEqual([{ offset: 3, length: 5, key: 7 }]);
    expect(draftRawPlainText(json)).toBe('see docs\ngo there');
  });

  it('builds a document from plain lines and rewrites one block', () => {
    const built = draftRawFromPlainText('one\ntwo');
    expect(draftRawPlainText(built)).toBe('one\ntwo');
    expect(isDraftRawEmpty(draftRawFromPlainText(''))).toBe(true);
    const key = parseDraftRaw(RAW)!.blocks[0]!.key;
    const next = replaceDraftBlockText(RAW, key, 'Go');
    const block = parseDraftRaw(next)!.blocks[0]!;
    expect(block.text).toBe('Go');
    // The 4-char bold range no longer fits a 2-char block.
    expect(block.inlineStyleRanges).toEqual([]);
  });

  it('preserves astral emoji pairs when slicing by code points and replacing text', () => {
    const emoji = '🚀';
    const raw = draftRawFromPlainText(`${emoji} one`);
    const key = parseDraftRaw(raw)!.blocks[0]!.key;
    const updated = parseDraftRaw(replaceDraftBlockText(raw, key, `${emoji}🔥 ok`))!;
    expect(updated.blocks[0]?.text).toBe(`${emoji}🔥 ok`);
  });
});
