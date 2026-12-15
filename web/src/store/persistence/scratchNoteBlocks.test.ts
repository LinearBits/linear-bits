import { describe, expect, it } from 'vitest';
import {
  blocksFromMarkdown,
  decodePadNote,
  encodePadNote,
  isBlocksJson,
  noteBlocksHaveContent,
  noteBlocksJson,
  plainTextFromNoteBlocks,
} from './scratchNoteBlocks';

const shape = (text: string) =>
  blocksFromMarkdown(text).map((block) => [block.type, block.content, block.props]);

describe('scratch note blocks', () => {
  it('migrates markdown-ish notes line for line into blocks', () => {
    expect(
      shape(
        [
          '# Title',
          '## Sub',
          'plain <b>text</b>',
          '- bullet',
          '1. first',
          '- [ ] open',
          '- [x] done',
          '> quote',
          '```py',
          'def f():',
          '    return 1',
          '```',
        ].join('\n'),
      ),
    ).toEqual([
      ['heading-1', 'Title', {}],
      ['heading-2', 'Sub', {}],
      ['paragraph', 'plain &lt;b&gt;text&lt;/b&gt;', {}],
      ['bullet-list', 'bullet', {}],
      ['numbered-list', 'first', {}],
      ['check-list', 'open', { checked: false }],
      ['check-list', 'done', { checked: true }],
      ['quote', 'quote', {}],
      ['code', 'def f():\n    return 1', { language: 'py' }],
    ]);
  });

  it('keeps an unclosed code fence rather than dropping its lines', () => {
    expect(shape('```\nconst a = 1')).toEqual([['code', 'const a = 1', { language: 'plaintext' }]]);
  });

  it('treats text that merely parses as JSON as text, not an empty document', () => {
    expect(isBlocksJson('[1, 2]')).toBe(false);
    expect(plainTextFromNoteBlocks(noteBlocksJson('[1, 2]'))).toBe('[1, 2]');
    expect(isBlocksJson(JSON.stringify([{ id: 'a', type: 'paragraph', content: 'x' }]))).toBe(true);
  });

  it('projects blocks to the plain text the notes system searches', () => {
    const json = JSON.stringify([
      { id: '1', type: 'heading-1', content: 'Plan', props: {} },
      { id: '2', type: 'paragraph', content: 'a &lt; b<br>next', props: {} },
      { id: '3', type: 'check-list', content: 'edge', props: { checked: false } },
      { id: '4', type: 'paragraph', content: '', props: {} },
    ]);
    expect(plainTextFromNoteBlocks(json)).toBe('Plan\na < b\nnext\n[ ] edge');
  });

  it('encodes the pad note as plain text first with the blocks after it', () => {
    const json = JSON.stringify([
      { id: '1', type: 'paragraph', content: '<b>BFS</b> --> DFS', props: {} },
    ]);
    const body = encodePadNote(json);
    expect(body.startsWith('BFS --> DFS\n\n<!--scratch-blocks\n')).toBe(true);
    // "-->" inside the document cannot end the comment early.
    const commentStart = body.indexOf('<!--scratch-blocks');
    expect(body.indexOf('-->', commentStart)).toBe(body.length - 3);
    const decoded = decodePadNote(body);
    expect(decoded.plain).toBe('BFS --> DFS');
    expect(JSON.parse(decoded.blocksJson)).toEqual(JSON.parse(json));
  });

  it('round-trips a note whose text holds a literal \\u003e escape', () => {
    const json = JSON.stringify([
      { id: '1', type: 'check-list', content: 'a \\u003e b, c \\> d', props: { checked: true } },
    ]);
    const decoded = decodePadNote(encodePadNote(json));
    expect(decoded.blocksJson).toBe(json);
  });

  it('encodes an empty document as an empty body, so the caller tombstones it', () => {
    expect(
      encodePadNote(JSON.stringify([{ id: '1', type: 'paragraph', content: '', props: {} }])),
    ).toBe('');
  });

  it('keeps a pad note that holds only an attachment instead of encoding it as empty', () => {
    const json = JSON.stringify([
      { id: '1', type: 'pdf', content: '', props: { url: 'data:application/pdf;base64,JVBERg==' } },
      { id: '2', type: 'paragraph', content: '', props: {} },
    ]);
    const body = encodePadNote(json);
    expect(body).not.toBe('');
    const decoded = decodePadNote(body);
    expect(decoded.plain).toBe('');
    expect(JSON.parse(decoded.blocksJson)).toEqual(JSON.parse(json));
  });

  it('counts text and attachments as content, and an empty upload placeholder as nothing', () => {
    const doc = (...blocks: object[]) => JSON.stringify(blocks);
    expect(
      noteBlocksHaveContent(doc({ id: '1', type: 'paragraph', content: 'hi', props: {} })),
    ).toBe(true);
    expect(
      noteBlocksHaveContent(
        doc({ id: '1', type: 'image', content: '', props: { url: 'data:image/png;base64,AA==' } }),
      ),
    ).toBe(true);
    expect(
      noteBlocksHaveContent(
        doc({
          id: '1',
          type: 'gallery',
          content: '',
          props: { images: ['data:image/png;base64,AA=='] },
        }),
      ),
    ).toBe(true);
    expect(noteBlocksHaveContent(doc({ id: '1', type: 'pdf', content: '', props: {} }))).toBe(
      false,
    );
    expect(
      noteBlocksHaveContent(doc({ id: '1', type: 'gallery', content: '', props: { images: [] } })),
    ).toBe(false);
  });

  it('decodes a pre-block pad note without losing any of it', () => {
    const decoded = decodePadNote('# Old note\n- [x] kept');
    expect(decoded.plain).toBe('# Old note\n- [x] kept');
    expect(plainTextFromNoteBlocks(decoded.blocksJson)).toBe('Old note\n[x] kept');
  });
});
