import {
  type ArticleCastMember,
  createDefaultSceneStop,
  docToEditorJson,
  slugifyArticleSlug,
} from './articleDrafts';
import type { ArticleSceneBlock } from './articleDocFormat';
import { LIBRARY_SEGMENT } from './shared';
import type { Article, ArticleDoc } from './types';

/** Everything the composer edits, as the writer typed it. */
export type ComposerFields = Readonly<{
  title: string;
  slug: string;
  seriesId: string;
  part: number;
  category: string;
  date: string;
  tagsInput: string;
  dek: string;
  question: string;
  bigIdea: string;
  video: string;
  coverSrc: string;
  coverAlt: string;
  coverRoom: string;
  coverProbe: string;
  coverLead: ArticleCastMember;
  coverSupport: readonly ArticleCastMember[];
  coverGlimpses: readonly number[];
  editorJson: string;
}>;

/** The fields a stored article opens with. */
export function fieldsFromArticle(article: Article): ComposerFields {
  return {
    title: article.title,
    slug: article.slug,
    seriesId: article.seriesId,
    part: article.part,
    category: article.category,
    date: article.date,
    tagsInput: article.tags.join(', '),
    dek: article.dek,
    question: article.question,
    bigIdea: article.bigIdea,
    video: article.video ?? '',
    coverSrc: article.cover.src,
    coverAlt: article.cover.alt,
    coverRoom: article.cover.room,
    coverProbe: article.cover.probe,
    coverLead: article.cover.lead,
    coverSupport: [...article.cover.support],
    coverGlimpses: [...article.cover.glimpses],
    editorJson: docToEditorJson(article.doc),
  };
}

/** One string per state of the fields, so "unsaved" is a comparison with the last save. */
export function composerSnapshot(fields: ComposerFields): string {
  return JSON.stringify([
    fields.title,
    fields.slug,
    fields.seriesId,
    fields.part,
    fields.category,
    fields.date,
    fields.tagsInput,
    fields.dek,
    fields.question,
    fields.bigIdea,
    fields.video,
    fields.coverSrc,
    fields.coverAlt,
    fields.coverRoom,
    fields.coverProbe,
    fields.coverLead,
    fields.coverSupport,
    fields.coverGlimpses,
    fields.editorJson,
  ]);
}

const DEFAULT_COVER = '/articles/covers/why-you-remember-the-road.webp';

/**
 * The article the fields describe, with house filler for anything left empty,
 * so the preview, the contract checks and a save all see a complete article.
 */
export function compileComposerArticle(
  fields: ComposerFields,
  body: Readonly<{
    doc: ArticleDoc;
    scenes: readonly ArticleSceneBlock[];
    readingMinutes: number;
    fallbackSlug: string;
    today: string;
  }>,
): Article {
  const { doc, scenes, readingMinutes, fallbackSlug, today } = body;
  const leadScene = scenes[0] ?? createDefaultSceneStop(1, fields.title || 'Main Room');
  const tags = fields.tagsInput
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
  const typedSlug = slugifyArticleSlug(fields.slug || fields.title, fallbackSlug);
  // `/learn/articles/library` is the library page; an article there could never be opened.
  const slug = typedSlug === LIBRARY_SEGMENT ? `${typedSlug}-article` : typedSlug;
  const support = fields.coverSupport.filter((actor) => actor !== fields.coverLead);
  const glimpses = fields.coverGlimpses.filter((n) => n >= 1 && n <= scenes.length);
  const coverSrc = fields.coverSrc.trim() || DEFAULT_COVER;
  return {
    slug,
    seriesId: fields.seriesId,
    part: Math.max(1, Number(fields.part) || 1),
    title: fields.title.trim() || 'Untitled Studio Article',
    dek: fields.dek.trim() || 'Working draft in Articles Studio.',
    question: fields.question.trim() || 'What is the core question this article answers?',
    bigIdea: fields.bigIdea.trim() || 'State the durable takeaway in one clear sentence.',
    cover: {
      src: coverSrc,
      alt:
        fields.coverAlt.trim() ||
        `${fields.coverRoom || leadScene.room}: ${fields.coverLead} in the memory room.`,
      room: fields.coverRoom.trim() || leadScene.room,
      probe: fields.coverProbe.trim() || leadScene.probe,
      lead: fields.coverLead,
      support: support.length > 0 ? support : ['leo'],
      glimpses: glimpses.length > 0 ? glimpses : scenes.slice(0, 2).map((scene) => scene.stop),
    },
    highlight: {
      src: leadScene.art,
      alt: `${leadScene.room}: ${leadScene.cast} ${leadScene.action}`,
      room: leadScene.room,
    },
    readingMinutes,
    sceneCount: scenes.length,
    category: fields.category.trim() || 'Memory science',
    date: fields.date.trim() || today,
    tags: tags.length > 0 ? tags : ['memory'],
    hero: {
      src: coverSrc,
      alt: fields.coverAlt.trim() || `${fields.title || 'Article'} hero illustration`,
    },
    video: fields.video.trim() ? fields.video.trim() : null,
    doc,
  };
}

/** A save the server refused because its copy changed after this one was based on it. */
export interface SaveConflict {
  slug: string;
  /** The server revision the writer is choosing against; null when it held none. */
  serverUpdatedAt: string | null;
}

/**
 * articleStudioApi's StudioArticleConflictError, matched by name so the
 * composer does not bundle the studio client.
 */
export function saveConflictOf(error: unknown): SaveConflict | null {
  if (!(error instanceof Error) || error.name !== 'StudioArticleConflictError') return null;
  const { slug, serverUpdatedAt } = error as Error & {
    slug?: unknown;
    serverUpdatedAt?: unknown;
  };
  if (typeof slug !== 'string' || !slug) return null;
  return {
    slug,
    serverUpdatedAt:
      typeof serverUpdatedAt === 'string' && serverUpdatedAt ? serverUpdatedAt : null,
  };
}
