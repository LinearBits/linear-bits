/**
 * @vitest-environment happy-dom
 */
import { createElement, useState } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BlockNode } from '@linearbits/shared/blocks/types';
import {
  BlockDataForm,
  blockEditorJsonToPageNodes,
  flattenBlockTree,
  insertAfterBlock,
  moveBlockInRoot,
  PageBlockComposer,
  pageNodesToBlockEditorJson,
  patchBlockInRoot,
  removeBlockFromRoot,
} from './blockEditorForms';

const root: BlockNode[] = [
  { id: 'a', pluginId: 'text', data: { body: 'A' } },
  {
    id: 'container',
    pluginId: 'container',
    data: { padding: 'normal' },
    children: [
      { id: 'b', pluginId: 'text', data: { body: 'B' } },
      { id: 'c', pluginId: 'text', data: { body: 'C' } },
    ],
  },
];

describe('blockEditorForms tree helpers', () => {
  afterEach(() => cleanup());

  // The outline reads each row's move bounds from here; it used to rescan the
  // tree from the root per row.
  it('flattenBlockTree reports depth and sibling position in outline order', () => {
    expect(
      flattenBlockTree(root).map(({ node, depth, index, siblingCount }) => [
        node.id,
        depth,
        index,
        siblingCount,
      ]),
    ).toEqual([
      ['a', 0, 0, 2],
      ['container', 0, 1, 2],
      ['b', 1, 0, 2],
      ['c', 1, 1, 2],
    ]);
  });

  it('removeBlockFromRoot removes nested blocks', () => {
    const next = removeBlockFromRoot(root, 'b');
    expect(next[1]?.children?.map((n) => n.id)).toEqual(['c']);
  });

  it('moveBlockInRoot reorders within a container', () => {
    const next = moveBlockInRoot(root, 'c', -1);
    expect(next[1]?.children?.map((n) => n.id)).toEqual(['c', 'b']);
  });

  it('moveBlockInRoot reorders root blocks', () => {
    const flat: BlockNode[] = [
      { id: 'x', pluginId: 'text', data: {} },
      { id: 'y', pluginId: 'text', data: {} },
    ];
    const next = moveBlockInRoot(flat, 'y', -1);
    expect(next.map((n) => n.id)).toEqual(['y', 'x']);
  });

  it('insertAfterBlock splices after a root block', () => {
    const next = insertAfterBlock(root, 'a', { id: 'new', pluginId: 'text', data: {} });
    expect(next.map((n) => n.id)).toEqual(['a', 'new', 'container']);
    expect(root.map((n) => n.id)).toEqual(['a', 'container']);
  });

  it('insertAfterBlock splices after a nested block without leaving the container', () => {
    const next = insertAfterBlock(root, 'b', { id: 'new', pluginId: 'text', data: {} });
    expect(next[1]?.children?.map((n) => n.id)).toEqual(['b', 'new', 'c']);
    expect(next.map((n) => n.id)).toEqual(['a', 'container']);
  });

  it('insertAfterBlock leaves the tree untouched when the anchor is missing', () => {
    const next = insertAfterBlock(root, 'nope', { id: 'new', pluginId: 'text', data: {} });
    expect(next.map((n) => n.id)).toEqual(['a', 'container']);
    expect(next[1]?.children?.map((n) => n.id)).toEqual(['b', 'c']);
  });

  it('remove + insertAfterBlock lifts a child out of its container', () => {
    const child = root[1]!.children![0]!;
    const next = insertAfterBlock(removeBlockFromRoot(root, child.id), 'container', child);
    expect(next.map((n) => n.id)).toEqual(['a', 'container', 'b']);
    expect(next[1]?.children?.map((n) => n.id)).toEqual(['c']);
  });

  it('replaces raw block data so removed keys stay removed', () => {
    const raw: BlockNode[] = [{ id: 'raw', pluginId: 'custom', data: { keep: 1, remove: 2 } }];
    const next = patchBlockInRoot(raw, 'raw', { keep: 3 }, true);
    expect(next[0]?.data).toEqual({ keep: 3 });
  });

  it('rejects invalid raw JSON and emits valid objects as replacements', () => {
    const onChange = vi.fn();
    const onValidityChange = vi.fn();
    render(
      createElement(BlockDataForm, {
        node: { id: 'raw', pluginId: 'custom', data: { keep: 1, remove: 2 } },
        onChange,
        onValidityChange,
      }),
    );
    onChange.mockClear();
    onValidityChange.mockClear();

    const editor = screen.getByLabelText('JSON data');
    fireEvent.change(editor, { target: { value: '{' } });
    expect(onChange).not.toHaveBeenCalled();
    expect(onValidityChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByText('Invalid JSON — fix before leaving this field')).toBeTruthy();

    fireEvent.change(editor, { target: { value: '{"keep":3}' } });
    expect(onChange).toHaveBeenLastCalledWith({ keep: 3 }, 'replace');
    expect(onValidityChange).toHaveBeenLastCalledWith(true);
  });

  it('names repeated row removal actions with their item position', () => {
    const { rerender } = render(
      createElement(BlockDataForm, {
        node: {
          id: 'faq',
          pluginId: 'faq',
          data: { items: [{ question: 'One?', answer: 'Yes' }] },
        },
        onChange: vi.fn(),
      }),
    );
    expect(screen.getByRole('button', { name: 'Remove question 1' })).toBeTruthy();

    rerender(
      createElement(BlockDataForm, {
        node: {
          id: 'features',
          pluginId: 'featureGrid',
          data: { columns: 2, items: [{ title: 'Fast', body: 'Very fast' }] },
        },
        onChange: vi.fn(),
      }),
    );
    expect(screen.getByRole('button', { name: 'Remove feature 1' })).toBeTruthy();
  });

  it('switches a text block between Plain text and Block Editor and converts page nodes to/from BlockEditor JSON', () => {
    const onChange = vi.fn();
    render(
      createElement(BlockDataForm, {
        node: {
          id: 'txt-1',
          pluginId: 'text',
          data: { body: 'Hello pages' },
        },
        onChange,
      }),
    );

    expect(screen.getByLabelText('Body')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Block Editor' }));
    expect(screen.getByLabelText('Rich block editor')).toBeTruthy();

    const json = pageNodesToBlockEditorJson([
      { id: 'txt-1', pluginId: 'text', data: { body: 'First paragraph' } },
      { id: 'code-1', pluginId: 'codeSnippet', data: { language: 'ts', code: 'const x = 1;' } },
    ]);
    const nodes = blockEditorJsonToPageNodes(json, (pluginId) => `${pluginId}-fixed`);
    expect(nodes.map((n) => n.pluginId)).toEqual(['text', 'codeSnippet']);
    expect(nodes[0]?.data.body).toContain('First paragraph');
    expect(nodes[1]?.data.code).toBe('const x = 1;');
  });

  it('losslessly round-trips hero, cta, faq, featureGrid, container, and custom page blocks', () => {
    const complexRoot: BlockNode[] = [
      {
        id: 'hero-1',
        pluginId: 'hero',
        data: {
          title: 'Master Algorithms',
          subtitle: 'Interactive visual memory rooms',
          ctaLabel: 'Start Learning',
          ctaHref: '/learn',
        },
      },
      {
        id: 'txt-1',
        pluginId: 'text',
        data: { body: 'Body paragraph' },
      },
      {
        id: 'cta-1',
        pluginId: 'cta',
        data: {
          heading: 'Ready to begin?',
          body: 'Join thousands of engineers',
          label: 'Get Pro',
          href: '/pricing',
        },
      },
      {
        id: 'faq-1',
        pluginId: 'faq',
        data: {
          items: [{ question: 'How does it work?', answer: 'Through visual memory rooms.' }],
        },
      },
      {
        id: 'grid-1',
        pluginId: 'featureGrid',
        data: {
          columns: 3,
          items: [{ title: 'Tactile', body: '1:12 miniature dioramas' }],
        },
      },
      {
        id: 'container-1',
        pluginId: 'container',
        data: { padding: 'spacious' },
        children: [{ id: 'child-1', pluginId: 'text', data: { body: 'Nested child' } }],
      },
    ];

    const json = pageNodesToBlockEditorJson(complexRoot);
    const roundTripped = blockEditorJsonToPageNodes(json, (pluginId) => `${pluginId}-gen`);

    expect(roundTripped.map((n) => n.pluginId)).toEqual([
      'hero',
      'text',
      'cta',
      'faq',
      'featureGrid',
      'container',
    ]);
    expect(roundTripped[0]).toEqual({
      id: 'hero-1',
      pluginId: 'hero',
      data: {
        title: 'Master Algorithms',
        subtitle: 'Interactive visual memory rooms',
        ctaLabel: 'Start Learning',
        ctaHref: '/learn',
      },
    });
    expect(roundTripped[2]).toEqual(complexRoot[2]);
    expect(roundTripped[3]).toEqual(complexRoot[3]);
    expect(roundTripped[4]).toEqual(complexRoot[4]);
    expect(roundTripped[5]).toEqual(complexRoot[5]);
  });

  // Block content is innerHTML: raw page text loaded as markup lost `<...>`, and
  // entities typed in the editor were saved back as `&lt;` / `&amp;`.
  it('round-trips page text with markup characters through the block editor', () => {
    const textRoot: BlockNode[] = [
      { id: 'hero-1', pluginId: 'hero', data: { title: 'R&D <labs>', subtitle: 's' } },
      { id: 'txt-1', pluginId: 'text', data: { body: 'if a < b && c > d\nsecond line' } },
      {
        id: 'code-1',
        pluginId: 'codeSnippet',
        data: { language: 'java', code: 'Map<Integer, List<String>> m = a < b && c;' },
      },
      { id: 'img-1', pluginId: 'image', data: { src: 'https://a.b/c.png', alt: 'x < y & z' } },
      { id: 'cta-1', pluginId: 'cta', data: { heading: 'Q&A <live>', label: 'Go' } },
    ];
    const json = pageNodesToBlockEditorJson(textRoot);
    const blocks = JSON.parse(json) as { type: string; content: string }[];
    expect(blocks.find((b) => b.type === 'code')?.content).toBe(
      'Map&lt;Integer, List&lt;String&gt;&gt; m = a &lt; b &amp;&amp; c;',
    );

    const back = blockEditorJsonToPageNodes(json, (pluginId) => `${pluginId}-gen`);
    expect(back[0]?.data.title).toBe('R&D <labs>');
    expect(back[1]?.data.body).toBe('if a < b && c > d\nsecond line');
    expect(back[2]?.data.code).toBe('Map<Integer, List<String>> m = a < b && c;');
    expect(back[3]?.data.alt).toBe('x < y & z');
    expect(back[4]?.data.heading).toBe('Q&A <live>');
  });

  it('keeps every node id across edits instead of minting new ones each change', () => {
    const root: BlockNode[] = [
      { id: 'txt-1', pluginId: 'text', data: { body: 'Intro' } },
      { id: 'code-1', pluginId: 'codeSnippet', data: { language: 'java', code: 'x' } },
      { id: 'img-1', pluginId: 'image', data: { src: 'https://a.b/c.png', alt: 'c' } },
    ];
    let seq = 0;
    const makeId = (pluginId: string) => `${pluginId}-minted-${++seq}`;
    const blocks = JSON.parse(pageNodesToBlockEditorJson(root)) as {
      id: string;
      type: string;
      content: string;
      props?: Record<string, unknown>;
    }[];
    const first = blockEditorJsonToPageNodes(JSON.stringify(blocks), makeId);
    expect(first.map((n) => n.id)).toEqual(['txt-1', 'code-1', 'img-1']);
    expect(String(first[0]!.data.blocksJson)).not.toContain('pageNodeId');

    // A code block added in the editor keeps one id from change to change.
    const added = [...blocks, { id: 'new-block', type: 'code', content: 'y', props: {} }];
    const a = blockEditorJsonToPageNodes(JSON.stringify(added), makeId);
    const b = blockEditorJsonToPageNodes(JSON.stringify(added), makeId);
    expect(a.map((n) => n.id)).toEqual(b.map((n) => n.id));
    expect(a[3]!.id).toBe('codeSnippet-new-block');
    expect(seq).toBe(0);
  });

  it('saves what was typed in a code block as text, not entities', () => {
    const json = JSON.stringify([
      { id: 'b1', type: 'code', content: 'a &lt; b &amp;&amp; c<br>next', props: {} },
    ]);
    const [code] = blockEditorJsonToPageNodes(json, (pluginId) => `${pluginId}-gen`);
    expect(code?.data.code).toBe('a < b && c\nnext');
  });

  it('gives a duplicated hero, preserved block or container its own node ids', () => {
    const pageRoot: BlockNode[] = [
      { id: 'hero-1', pluginId: 'hero', data: { title: 'Hi' } },
      { id: 'faq-1', pluginId: 'faq', data: { items: [] } },
      {
        id: 'box-1',
        pluginId: 'container',
        data: {},
        children: [{ id: 'child-1', pluginId: 'text', data: { body: 'Nested' } }],
      },
    ];
    // The editor's Duplicate clones the block's props, node ids included.
    const blocks = JSON.parse(pageNodesToBlockEditorJson(pageRoot)) as { id: string }[];
    const doubled = blocks.flatMap((block) => [
      block,
      { ...structuredClone(block), id: `${block.id}-copy` },
    ]);
    let seq = 0;
    const nodes = blockEditorJsonToPageNodes(
      JSON.stringify(doubled),
      (pluginId) => `${pluginId}-${++seq}`,
    );

    expect(nodes.map((n) => n.pluginId)).toEqual([
      'hero',
      'hero',
      'faq',
      'faq',
      'container',
      'container',
    ]);
    expect([nodes[0]?.id, nodes[2]?.id, nodes[4]?.id]).toEqual(['hero-1', 'faq-1', 'box-1']);
    expect(nodes[4]?.children?.[0]?.id).toBe('child-1');
    const ids = flattenBlockTree(nodes).map(({ node }) => node.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('asks before a rich text block is edited as plain text', async () => {
    const onChange = vi.fn();
    render(
      createElement(BlockDataForm, {
        node: {
          id: 'txt-1',
          pluginId: 'text',
          data: {
            body: 'Title\nconst x = 1;',
            blocksJson: JSON.stringify([
              { id: 'h', type: 'heading-2', content: 'Title', props: {} },
              { id: 'c', type: 'code', content: 'const x = 1;', props: { language: 'ts' } },
            ]),
          },
        },
        onChange,
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Plain text' }));
    expect(
      await screen.findByRole('dialog', { name: 'Edit this block as plain text?' }),
    ).toBeTruthy();
    expect(screen.queryByLabelText('Body')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByLabelText('Rich block editor')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Plain text' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit as plain text' }));
    expect(await screen.findByLabelText('Body')).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('switches a plain-paragraph text block to plain text without asking', () => {
    render(
      createElement(BlockDataForm, {
        node: {
          id: 'txt-1',
          pluginId: 'text',
          data: {
            body: 'One',
            blocksJson: JSON.stringify([{ id: 'p', type: 'paragraph', content: 'One' }]),
          },
        },
        onChange: vi.fn(),
      }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Plain text' }));
    expect(screen.getByLabelText('Body')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the composer block being typed in mounted across a save', async () => {
    const saved: BlockNode[][] = [];
    let seq = 0;
    function Harness() {
      const [pageRoot, setPageRoot] = useState<BlockNode[]>([
        { id: 'hero-1', pluginId: 'hero', data: { title: 'Old title' } },
        { id: 'code-1', pluginId: 'codeSnippet', data: { language: 'ts', code: 'x' } },
      ]);
      return createElement(PageBlockComposer, {
        root: pageRoot,
        readOnly: false,
        makeId: (pluginId: string) => `${pluginId}-${++seq}`,
        onChange: (next: BlockNode[]) => {
          saved.push(next);
          setPageRoot(next);
        },
      });
    }
    render(createElement(Harness));
    const editables = () =>
      Array.from(
        screen
          .getByRole('group', { name: 'Block editor' })
          .querySelectorAll<HTMLElement>('[contenteditable="true"]'),
      );
    // The code block's renderer loads lazily.
    await waitFor(() => expect(editables()).toHaveLength(2));
    const [hero, code] = editables();
    const heroId = hero!.id;
    const codeId = code!.id;

    hero!.innerHTML = 'New title';
    fireEvent.input(hero!);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 200));
    });

    expect(saved.at(-1)?.[0]?.data.title).toBe('New title');
    // A document rebuilt from the saved page had new ids and remounted both.
    expect(document.getElementById(heroId)).toBe(hero);
    expect(document.getElementById(codeId)).toBe(code);
  });
});
