/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import {
  draftRawToTiptapDoc,
  tiptapDocToDraftRaw,
  tiptapDocToPlainText,
} from './tiptapDraftCompat';
import { TiptapBlockEditor } from './TiptapBlockEditor';
import { TiptapRichNotesEditor } from './TiptapRichNotesEditor';

describe('tiptapDraftCompat', () => {
  it('round-trips Tiptap blocks, inline styles, lists, and safe links into DraftRaw JSON', () => {
    const raw = tiptapDocToDraftRaw({
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Roadmap 🚀' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Ship ', marks: [{ type: 'bold' }] },
            {
              type: 'text',
              text: 'docs',
              marks: [{ type: 'link', attrs: { href: 'https://linearbits.com' } }],
            },
          ],
        },
        {
          type: 'bulletList',
          content: [
            {
              type: 'listItem',
              content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Item A' }] }],
            },
          ],
        },
      ],
    });
    const roundTripped = draftRawToTiptapDoc(raw);
    expect(roundTripped.content?.map((n) => n.type)).toEqual([
      'heading',
      'paragraph',
      'bulletList',
    ]);
    expect(tiptapDocToPlainText(roundTripped)).toBe('Roadmap 🚀\nShip docs\nItem A');
    const parsed = JSON.parse(raw) as {
      blocks: Array<{
        type: string;
        inlineStyleRanges: Array<{ style: string }>;
        entityRanges: Array<{ offset: number; length: number }>;
      }>;
      entityMap: Record<string, { type: string; data: { url: string } }>;
    };
    expect(parsed.blocks[0]?.type).toBe('header-two');
    expect(parsed.blocks[1]?.inlineStyleRanges[0]?.style).toBe('BOLD');
    expect(parsed.blocks[1]?.entityRanges[0]).toEqual({ offset: 5, length: 4, key: '0' });
    expect(parsed.entityMap['0']?.data.url).toBe('https://linearbits.com');
  });

  it('calls onExit on Escape inside TiptapRichNotesEditor and portals toolbar when host is provided', () => {
    const onExit = vi.fn();
    const host = document.createElement('div');
    document.body.appendChild(host);
    render(
      <TiptapRichNotesEditor
        value=""
        variant="inline"
        formatBarHost={host}
        onChange={vi.fn()}
        onExit={onExit}
      />,
    );
    expect(host.querySelector('[role="toolbar"]')).toBeTruthy();
    const box = screen.getByRole('textbox', { name: 'Inline card note editor' });
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(onExit).toHaveBeenCalledTimes(1);
    host.remove();
  });

  it('converts Draft.js blocks, grouped lists, inline marks, and safe links', () => {
    const raw = JSON.stringify({
      blocks: [
        { type: 'header-one', text: 'Title', inlineStyleRanges: [], entityRanges: [] },
        {
          type: 'unstyled',
          text: 'Bold and link and unsafe',
          inlineStyleRanges: [{ offset: 0, length: 4, style: 'BOLD' }],
          entityRanges: [
            { offset: 9, length: 4, key: 0 },
            { offset: 18, length: 6, key: 1 },
          ],
        },
        { type: 'unordered-list-item', text: 'First', inlineStyleRanges: [], entityRanges: [] },
        { type: 'unordered-list-item', text: 'Second', inlineStyleRanges: [], entityRanges: [] },
        { type: 'code-block', text: 'const x = 1;', inlineStyleRanges: [], entityRanges: [] },
      ],
      entityMap: {
        '0': { type: 'LINK', mutability: 'MUTABLE', data: { url: 'https://linearbits.com' } },
        '1': { type: 'LINK', mutability: 'MUTABLE', data: { url: 'javascript:alert(1)' } },
      },
    });

    const doc = draftRawToTiptapDoc(raw);
    expect(doc.type).toBe('doc');
    expect(doc.content?.map((n) => n.type)).toEqual([
      'heading',
      'paragraph',
      'bulletList',
      'codeBlock',
    ]);
    const paragraphNodes = doc.content?.[1]?.content ?? [];
    expect(paragraphNodes[0]?.marks).toEqual([{ type: 'bold' }]);
    expect(paragraphNodes.find((n) => n.text === 'link')?.marks).toEqual([
      { type: 'link', attrs: { href: 'https://linearbits.com' } },
    ]);
    expect(paragraphNodes.find((n) => n.text === 'unsafe')?.marks).toBeUndefined();
    expect(tiptapDocToPlainText(doc)).toBe(
      'Title\nBold and link and unsafe\nFirst\nSecond\nconst x = 1;',
    );
  });

  it('falls back to paragraphs for plain text input', () => {
    const doc = draftRawToTiptapDoc('Line one\nLine two');
    expect(doc.content?.length).toBe(2);
    expect(tiptapDocToPlainText(doc)).toBe('Line one\nLine two');
  });
});

describe('TiptapBlockEditor', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders toolbar and toggles heading block via toolbar button', () => {
    const onChange = vi.fn();
    render(
      <TiptapBlockEditor
        initialContent="Hello blocks"
        ariaLabel="Test block editor"
        onChange={onChange}
      />,
    );

    expect(screen.getByRole('textbox', { name: 'Test block editor' })).toBeTruthy();
    expect(screen.getByRole('toolbar', { name: 'Block formatting' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Heading 1' }));
    expect(onChange).toHaveBeenCalled();
    const lastDoc = onChange.mock.calls.at(-1)?.[0] as {
      content?: Array<{ type: string; attrs?: { level: number } }>;
    };
    expect(lastDoc.content?.[0]?.type).toBe('heading');
    expect(lastDoc.content?.[0]?.attrs?.level).toBe(1);
  });

  it('hides formatting toolbar in readOnly mode', () => {
    render(
      <TiptapBlockEditor initialContent="Read only note" readOnly ariaLabel="Readonly editor" />,
    );
    expect(screen.queryByRole('toolbar', { name: 'Block formatting' })).toBeNull();
    expect(
      screen.getByRole('textbox', { name: 'Readonly editor' }).getAttribute('contenteditable'),
    ).toBe('false');
  });
});
