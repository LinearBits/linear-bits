import { describe, expect, it } from 'vitest';
import { BLOCK_TYPES, createBlock } from '@/hooks/blockEditor';
import { createDefaultSceneStop, editorJsonToDoc, importArticleMarkdown } from './articleDrafts';
import { ARTICLE_BLOCK } from './articleDocFormat';
import {
  appendEditorBlocks,
  calloutBlock,
  markdownImportPatch,
  sectionWithRoomBlocks,
  simulatorBlock,
  withSourcesBlock,
} from './composerBlocks';
import { DEFAULT_SIMULATOR_ID, getSimulatorSpec } from './simulatorStack';

const typesOf = (json: string) => editorJsonToDoc(json).blocks.map((block) => block.type);

describe('composer block edits', () => {
  it('replaces an empty starter paragraph and keeps sources last', () => {
    const empty = JSON.stringify([createBlock(BLOCK_TYPES.PARAGRAPH, '')]);
    const added = appendEditorBlocks(empty, [createBlock(BLOCK_TYPES.HEADING_2, 'One')]);
    expect(typesOf(added)).toEqual([BLOCK_TYPES.HEADING_2]);

    const withSources = withSourcesBlock(added);
    expect(typesOf(withSources)).toEqual([BLOCK_TYPES.HEADING_2, ARTICLE_BLOCK.SOURCES]);
    const more = appendEditorBlocks(withSources, [createBlock(BLOCK_TYPES.PARAGRAPH, 'Two')]);
    expect(typesOf(more)).toEqual([
      BLOCK_TYPES.HEADING_2,
      BLOCK_TYPES.PARAGRAPH,
      ARTICLE_BLOCK.SOURCES,
    ]);
  });

  it('numbers a new section room after the highest stop in use', () => {
    const blocks = sectionWithRoomBlocks([createDefaultSceneStop(1), createDefaultSceneStop(4)]);
    expect(blocks.map((block) => block.type)).toEqual([
      BLOCK_TYPES.HEADING_2,
      ARTICLE_BLOCK.SCENE,
      BLOCK_TYPES.PARAGRAPH,
    ]);
    expect(blocks[0]!.content).toBe('Section 5');
    expect(blocks[1]!.props).toMatchObject({ stop: 5, beat: 'Section 5' });
    expect(blocks[1]!.props).not.toHaveProperty('kind');
  });

  it('builds callout and simulator blocks from their presets', () => {
    expect(
      calloutBlock({ tone: 'summary', label: 'Summary', defaultTitle: 'What to remember' }).props,
    ).toMatchObject({ tone: 'summary', title: 'What to remember', anchorId: 'what-to-remember' });
    expect(
      calloutBlock({ tone: 'key', label: 'Key', defaultTitle: 'The short answer' }).props,
    ).not.toHaveProperty('anchorId');
    const spec = getSimulatorSpec(DEFAULT_SIMULATOR_ID);
    expect(simulatorBlock(DEFAULT_SIMULATOR_ID)).toMatchObject({
      type: ARTICLE_BLOCK.SIMULATOR,
      content: spec.subtitle,
      props: { simulatorId: spec.id, title: spec.title, caption: spec.subtitle },
    });
  });
});

describe('Markdown import into the composer', () => {
  const markdown = `---
series: spatial-mind
part: 2
title: 'Imported title'
slug: imported-slug
---

## First idea

Some prose.
`;
  const room = createBlock(ARTICLE_BLOCK.SCENE, '', { stop: 1, room: 'Kept room' });
  const current = {
    slug: 'kept-slug',
    slugTouched: true,
    fallbackSlug: 'article-abc123',
    editorJson: JSON.stringify([room]),
  };

  it('takes the file slug for a new draft and keeps the authored rooms', () => {
    const result = markdownImportPatch(importArticleMarkdown(markdown), {
      ...current,
      editing: false,
    });
    expect(result.slugFromFile).toBe(true);
    expect(result.keptSlug).toBe(false);
    expect(result.patch).toMatchObject({ title: 'Imported title', slug: 'imported-slug', part: 2 });
    expect(typesOf(result.patch.editorJson!)).toContain(ARTICLE_BLOCK.SCENE);
  });

  it('keeps the slug of an article being edited', () => {
    const result = markdownImportPatch(importArticleMarkdown(markdown), {
      ...current,
      editing: true,
    });
    expect(result.slugFromFile).toBe(false);
    expect(result.keptSlug).toBe(true);
    expect(result.patch.slug).toBeUndefined();
  });

  it('slugs the imported title when the writer never typed a slug', () => {
    const result = markdownImportPatch(importArticleMarkdown(markdown), {
      ...current,
      editing: true,
      slugTouched: false,
    });
    expect(result.patch.slug).toBe('imported-title');
  });
});
