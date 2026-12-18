/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { blocksFromJson, blocksJsonFromPlain, plainTextFromBlocks } from './serialize';

describe('block notes serialization', () => {
  it('round-trips plain lines through block JSON', () => {
    const json = blocksJsonFromPlain('first line\nsecond line');
    expect(plainTextFromBlocks(json)).toBe('first line\nsecond line');
  });

  it('keeps a block’s line breaks, `<br>` or newline, as lines', () => {
    const json = JSON.stringify([
      { id: 'c1', type: 'code', content: 'if (x) {<br>  go()<br>}', props: {} },
      { id: 'p1', type: 'paragraph', content: 'one<br/>two', props: {} },
    ]);
    expect(plainTextFromBlocks(json)).toBe('if (x) {\n  go()\n}\none\ntwo');
  });

  it('gives back the characters the blocks show, not their HTML escapes', () => {
    const text = 'if (i < n && a[i] > 0) "ok"\nR&amp;D stays literal';
    const json = blocksJsonFromPlain(text);
    expect(plainTextFromBlocks(json)).toBe(text);
    // Switching engines back and forth must not escape the text again each time.
    expect(plainTextFromBlocks(blocksJsonFromPlain(plainTextFromBlocks(json)))).toBe(text);
    const typed = JSON.stringify([
      { id: 'p1', type: 'paragraph', content: 'a&nbsp; &lt;b&gt; &#39;c&#x27;', props: {} },
    ]);
    expect(plainTextFromBlocks(typed)).toBe("a  <b> 'c'");
  });

  it('returns an empty string for a blank document', () => {
    expect(plainTextFromBlocks('')).toBe('');
  });

  it('keeps a legacy plain-text note that happens to parse as JSON', () => {
    for (const text of ['42', 'true', '"hi"', 'null', '{"a":1}', '[1, 2]', '[null]']) {
      const blocks = blocksFromJson(text);
      expect(blocks).toHaveLength(1);
      expect(blocks[0]!.type).toBe('paragraph');
      expect(plainTextFromBlocks(text)).toBe(text);
    }
    expect(blocksFromJson('a < b')[0]!.content).toBe('a &lt; b');
  });

  it('loads a legacy multi-line note as one paragraph per line', () => {
    const blocks = blocksFromJson('first\r\nsecond\n\nfourth');
    expect(blocks.map((block) => [block.type, block.content])).toEqual([
      ['paragraph', 'first'],
      ['paragraph', 'second'],
      ['paragraph', ''],
      ['paragraph', 'fourth'],
    ]);
  });

  it('loads a block array as blocks and an empty array as one empty block', () => {
    const json = JSON.stringify([
      { id: 'h', type: 'heading1', content: 'Title', props: {} },
      { id: 'b', type: 'bulletListItem', content: 'Beat 1', props: {} },
      { id: 'c', type: 'checkboxListItem', content: 'Hook lands', props: { checked: true } },
    ]);
    expect(blocksFromJson(json)).toEqual([
      { id: 'h', type: 'heading-1', content: 'Title', props: {} },
      { id: 'b', type: 'bullet-list', content: 'Beat 1', props: {} },
      {
        id: 'c',
        type: 'check-list',
        content: 'Hook lands',
        checked: true,
        props: { checked: true },
      },
    ]);
    const empty = blocksFromJson('[]');
    expect(empty).toHaveLength(1);
    expect(empty[0]!.content).toBe('');
  });

  it('gives a legacy callout the `props.type` its renderer reads', () => {
    const json = JSON.stringify([
      { id: 'a', type: 'callout', content: 'Careful', props: { calloutColor: 'amber' } },
      { id: 'b', type: 'callout', content: 'Cut', calloutColor: 'red', props: {} },
      { id: 'c', type: 'callout', content: 'Saved', props: { calloutType: 'success' } },
      { id: 'd', type: 'callout', content: 'Set', props: { type: 'tip', calloutColor: 'red' } },
      { id: 'e', type: 'paragraph', content: 'Text', props: { calloutColor: 'red' } },
    ]);
    expect(blocksFromJson(json).map((block) => block.props?.type)).toEqual([
      'warning',
      'error',
      'success',
      'tip',
      undefined,
    ]);
  });

  it('gives a repeated block id a stable unique id, so edits and keys hit one block', () => {
    const json = JSON.stringify([
      { id: 'b1', type: 'paragraph', content: 'one', props: {} },
      { id: 'b1', type: 'paragraph', content: 'two', props: {} },
      { id: 'b1-2', type: 'paragraph', content: 'three', props: {} },
      { id: 'b1', type: 'paragraph', content: 'four', props: {} },
    ]);
    const ids = blocksFromJson(json).map((block) => block.id);
    expect(ids).toEqual(['b1', 'b1-2', 'b1-2-2', 'b1-3']);
    expect(new Set(ids).size).toBe(ids.length);
    expect(blocksFromJson(json).map((block) => block.id)).toEqual(ids);
  });

  it('reads non-string block content as text instead of throwing', () => {
    const json = JSON.stringify([
      { id: 'a', type: 'paragraph', content: 5, props: {} },
      { id: 'b', type: 'paragraph', content: { html: 'x' }, props: {} },
      { id: 'c', type: 'divider', props: {} },
    ]);
    expect(blocksFromJson(json).map((block) => block.content)).toEqual(['5', '', undefined]);
    expect(plainTextFromBlocks(json)).toBe('5');
  });

  it('keeps top-level checked and props.checked synchronized with props.checked taking precedence', () => {
    const json = JSON.stringify([
      { id: 'c1', type: 'check-list', content: 'Top only', checked: true, props: {} },
      {
        id: 'c2',
        type: 'check-list',
        content: 'Desynced',
        checked: false,
        props: { checked: true },
      },
    ]);
    expect(blocksFromJson(json)).toEqual([
      {
        id: 'c1',
        type: 'check-list',
        content: 'Top only',
        checked: true,
        props: { checked: true },
      },
      {
        id: 'c2',
        type: 'check-list',
        content: 'Desynced',
        checked: true,
        props: { checked: true },
      },
    ]);
  });
});
