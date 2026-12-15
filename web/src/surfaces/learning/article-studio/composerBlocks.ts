import { BLOCK_TYPES, createBlock, type Block } from '@/hooks/blockEditor';
import {
  createDefaultSceneStop,
  docToEditorJson,
  editorJsonToDoc,
  keepRoomsInDoc,
  slugifyArticleSlug,
} from './articleDrafts';
import { ARTICLE_BLOCK, type ArticleSceneBlock } from './articleDocFormat';
import type { ImportedArticleMarkdown } from './articleSerialization';
import type { ComposerFields } from './composerModel';
import type { CalloutPreset } from './ComposerParts';
import { getSimulatorSpec } from './simulatorStack';

/** A room as an editor block: the scene's fields become the block's props. */
function sceneEditorBlock(scene: ArticleSceneBlock): Block {
  const { kind: _kind, ...props } = scene;
  return createBlock(ARTICLE_BLOCK.SCENE, '', props);
}

/**
 * The editor document with `blocks` added at the end. An empty starter
 * paragraph is replaced rather than left above them, and sources stay last.
 */
export function appendEditorBlocks(editorJson: string, blocks: readonly Block[]): string {
  const current = editorJsonToDoc(editorJson).blocks;
  const keep =
    current.length === 1 && current[0]!.type === BLOCK_TYPES.PARAGRAPH && !current[0]!.content
      ? []
      : current;
  const sourcesAt = keep.findIndex((block) => block.type === ARTICLE_BLOCK.SOURCES);
  const next =
    sourcesAt >= 0
      ? [...keep.slice(0, sourcesAt), ...blocks, ...keep.slice(sourcesAt)]
      : [...keep, ...blocks];
  return JSON.stringify(next);
}

/** A new `##` section with its memory room, numbered after the highest stop in use. */
export function sectionWithRoomBlocks(scenes: readonly ArticleSceneBlock[]): Block[] {
  // After a room is deleted the count is no longer the highest stop.
  const stopNumber = scenes.reduce((highest, scene) => Math.max(highest, scene.stop), 0) + 1;
  const headingTitle = `Section ${stopNumber}`;
  return [
    createBlock(BLOCK_TYPES.HEADING_2, headingTitle),
    sceneEditorBlock(createDefaultSceneStop(stopNumber, headingTitle)),
    createBlock(BLOCK_TYPES.PARAGRAPH, 'Develop the section argument and connect it to the room.'),
  ];
}

export function calloutBlock(preset: CalloutPreset): Block {
  return createBlock(ARTICLE_BLOCK.HOUSE_CALLOUT, `Write the ${preset.tone} takeaway here.`, {
    tone: preset.tone,
    title: preset.defaultTitle,
    items: [],
    ...(preset.tone === 'summary' ? { anchorId: 'what-to-remember' } : {}),
  });
}

/** The editor document with an empty sources list at the very end. */
export function withSourcesBlock(editorJson: string): string {
  const current = editorJsonToDoc(editorJson).blocks;
  return JSON.stringify([...current, createBlock(ARTICLE_BLOCK.SOURCES, '', { items: [''] })]);
}

export function simulatorBlock(simulatorId: string): Block {
  const spec = getSimulatorSpec(simulatorId);
  return createBlock(ARTICLE_BLOCK.SIMULATOR, spec.subtitle, {
    simulatorId: spec.id,
    title: spec.title,
    caption: spec.subtitle,
  });
}

type FieldsPatch = { -readonly [K in keyof ComposerFields]?: ComposerFields[K] };

/**
 * What an imported Markdown file changes in the composer. Markdown carries
 * prose, callouts and sources; the rooms already authored here are kept. An
 * article being edited keeps its slug: saving under the file's slug would
 * write over whichever article holds it and leave this one as it was.
 */
export function markdownImportPatch(
  imported: ImportedArticleMarkdown,
  current: Readonly<{
    editing: boolean;
    slug: string;
    slugTouched: boolean;
    fallbackSlug: string;
    editorJson: string;
  }>,
): { patch: FieldsPatch; slugFromFile: boolean; keptSlug: boolean } {
  const patch: FieldsPatch = {};
  if (imported.title) patch.title = imported.title;
  if (imported.slug && !current.editing) patch.slug = imported.slug;
  else if (imported.title && !current.slugTouched) {
    patch.slug = slugifyArticleSlug(imported.title, current.fallbackSlug);
  }
  if (imported.seriesId) patch.seriesId = imported.seriesId;
  if (imported.part !== undefined) patch.part = imported.part;
  if (imported.category) patch.category = imported.category;
  if (imported.date) patch.date = imported.date;
  if (imported.dek) patch.dek = imported.dek;
  if (imported.tags) patch.tagsInput = imported.tags.join(', ');
  if (imported.heroSrc) patch.coverSrc = imported.heroSrc;
  if (imported.heroAlt) patch.coverAlt = imported.heroAlt;
  if (imported.video !== undefined) patch.video = imported.video ?? '';
  const rooms = editorJsonToDoc(current.editorJson).blocks.filter(
    (block) => block.type === ARTICLE_BLOCK.SCENE,
  );
  patch.editorJson = docToEditorJson(keepRoomsInDoc(imported.doc, rooms));
  return {
    patch,
    slugFromFile: Boolean(imported.slug && !current.editing),
    keptSlug: Boolean(current.editing && imported.slug && imported.slug !== current.slug),
  };
}
