/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Block } from '@/components/shared/tiptapBlockCompat';
import { LessonBlockBodyEditor, legacyOnlyLessonBlockKinds } from './LessonBlockBodyEditor';
import {
  blockEditorToLessonBlocks,
  LESSON_BLOCK_EDITOR_TYPES,
  lessonBlocksToBlockEditor,
} from './lesson-editor/lessonAdapter';

const BODY = JSON.stringify({
  blocks: [
    { kind: 'prose', text: 'Intro' },
    { kind: 'prose', text: 'Second' },
  ],
});

function Harness({ initial }: { initial: string }) {
  const [body, setBody] = useState(initial);
  return (
    <>
      <LessonBlockBodyEditor value={body} onChange={setBody} />
      <output data-testid="lesson-body">{body}</output>
      <button
        tabIndex={0}
        type="button"
        onClick={() => setBody(JSON.stringify({ blocks: [{ kind: 'prose', text: 'From JSON' }] }))}
      >
        Replace body
      </button>
    </>
  );
}

function editorBox(): HTMLElement {
  return screen
    .getByRole('group', { name: 'Block editor' })
    .querySelector<HTMLElement>('[contenteditable="true"]')!;
}

describe('LessonBlockBodyEditor', () => {
  afterEach(() => cleanup());

  it('keeps the block being written (and its id) across a save', () => {
    render(<Harness initial={BODY} />);
    const box = editorBox();
    expect(box.textContent).toContain('Intro');

    const p = box.querySelector('p');
    if (p) p.textContent = 'Intro edited';
    fireEvent.input(box);

    expect(editorBox()).toBe(box);
  });

  it('keeps an empty paragraph the lesson body cannot hold', () => {
    render(<Harness initial={BODY} />);
    const box = editorBox();
    const paragraphs = box.querySelectorAll('p');
    expect(paragraphs.length).toBeGreaterThanOrEqual(2);
    expect(editorBox()).toBe(box);
  });

  it('shows a body changed from elsewhere', async () => {
    render(<Harness initial={BODY} />);
    fireEvent.click(screen.getByRole('button', { name: 'Replace body' }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(editorBox().textContent).toContain('From JSON');
  });

  it('offers only block types the lesson body saves and reloads as themselves', () => {
    const blocks: Block[] = LESSON_BLOCK_EDITOR_TYPES.map((type, i) => ({
      id: `b${i}`,
      type,
      content: type === 'divider' ? '' : `item ${i}`,
      props: type === 'image' ? { url: 'https://cdn.example.com/a.png' } : {},
    }));
    const reloaded = lessonBlocksToBlockEditor(blockEditorToLessonBlocks(blocks));
    expect(reloaded.map((block) => block.type)).toEqual([...LESSON_BLOCK_EDITOR_TYPES]);
    for (const lost of ['heading-1', 'quote', 'table', 'toggle', 'video']) {
      expect(LESSON_BLOCK_EDITOR_TYPES).not.toContain(lost);
    }
  });

  it('reports valid block kinds preserved for the legacy visual editor', () => {
    const body = JSON.stringify({
      blocks: [
        { kind: 'prose', text: 'Intro' },
        { kind: 'table', withHeadings: true, rows: [['A'], ['1']] },
        { kind: 'steps', steps: [{ caption: 'One' }] },
        { kind: 'table', withHeadings: false, rows: [['B']] },
      ],
    });
    expect(legacyOnlyLessonBlockKinds(body)).toEqual(['table', 'steps']);
    expect(legacyOnlyLessonBlockKinds('')).toEqual([]);
    expect(legacyOnlyLessonBlockKinds('{broken')).toEqual([]);
  });
});
