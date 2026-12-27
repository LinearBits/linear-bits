import {
  renderTemplate,
  renderTemplateSegments,
  templateStrings,
  templateVariables,
  type TemplateDefinition,
  type TemplateValues,
  type TemplateVariable,
} from '@linearbits/shared/templates';
import type { RecordTemplateField } from '@linearbits/shared/templates/ui';
import {
  ARTICLE_BLOCK,
  articleDoc,
  docToArticleBlocks,
  escapeHtml,
  htmlToPlainText,
  type ArticleSceneBlock,
} from '../articleDocFormat';
import { createStarterArticleDraft } from '../articleDraftTemplates';
import { fieldsFromArticle, type ComposerFields } from '../composerModel';
import { countOf } from '../format';
import type { Article, ArticleDoc, ArticleDocBlock } from '../types';
import { ARTICLE_VARIABLES } from './articleVariables';
import { guardCode, releaseCode } from './codeSpans';

type Cast = ArticleSceneBlock['cast'];

/** A block without its id: ids are given again each time a template is used. */
export type ArticleTemplateBlock = Omit<ArticleDocBlock, 'id'>;

export interface ArticleTemplatePayload {
  readonly title?: string | undefined;
  readonly dek?: string | undefined;
  readonly question?: string | undefined;
  readonly bigIdea?: string | undefined;
  readonly category?: string | undefined;
  readonly seriesId?: string | undefined;
  /** Comma-separated, as the composer edits them. */
  readonly tags?: string | undefined;
  readonly lead?: Cast | undefined;
  readonly support?: readonly Cast[] | undefined;
  readonly coverSrc?: string | undefined;
  readonly blocks?: readonly ArticleTemplateBlock[] | undefined;
}

export type ArticleTemplate = TemplateDefinition<ArticleTemplatePayload>;

/** Code keeps its braces and brackets: `rows[[0]]` is not a variable. */
const isFillable = (block: ArticleTemplateBlock) => block.type !== ARTICLE_BLOCK.CODE;

const blockItems = (block: ArticleTemplateBlock): readonly string[] => {
  const items = block.props?.['items'];
  return Array.isArray(items)
    ? items.filter((item): item is string => typeof item === 'string')
    : [];
};

function guardBlock(block: ArticleTemplateBlock): ArticleTemplateBlock {
  const items = blockItems(block);
  return {
    ...block,
    content: guardCode(block.content),
    ...(items.length ? { props: { ...block.props, items: items.map(guardCode) } } : {}),
  };
}

/** The template with only the text its variables may sit in. */
export function fillableArticleTemplate(template: ArticleTemplate): ArticleTemplate {
  const { payload } = template;
  return {
    ...template,
    payload: { ...payload, blocks: payload.blocks?.filter(isFillable).map(guardBlock) },
  };
}

/**
 * Optional answers the article prints as they are: left empty, each would leave
 * `[[Who it is for]]` in the text. A citation nobody gave leaves no line instead.
 */
export function neededArticleAnswers(
  template: ArticleTemplate,
  values: TemplateValues,
): ReadonlySet<string> {
  const fillable = fillableArticleTemplate(template);
  const variables = templateVariables(fillable);
  const texts = templateStrings({
    ...fillable.payload,
    blocks: fillable.payload.blocks?.filter((block) => block.type !== ARTICLE_BLOCK.SOURCES),
  });
  const leavesGap = (key: string) =>
    texts.some((text) =>
      renderTemplateSegments(text, { ...values, [key]: '' }, { variables }).some(
        (segment) => segment.kind === 'missing' && segment.key === key,
      ),
    );
  return new Set(
    variables.flatMap(({ key, optional }) => (optional && leavesGap(key) ? [key] : [])),
  );
}

interface Fill {
  /** For text a reader sees as rich text. */
  readonly html: (source: string) => string;
  readonly text: (source: string) => string;
  /** For citations: one nobody gave leaves no line, so the checks still ask for it. */
  readonly source: (source: string) => string;
}

function fillBlock(
  block: ArticleTemplateBlock,
  { html, text, source }: Fill,
): ArticleTemplateBlock | null {
  if (!isFillable(block)) return block;
  const content = html(block.content).trim();
  const props = block.props
    ? Object.fromEntries(
        Object.entries(block.props).map(([key, value]) => {
          if (typeof value === 'string') return [key, text(value)];
          if (key === 'items' && Array.isArray(value)) {
            const fill = block.type === ARTICLE_BLOCK.SOURCES ? source : html;
            return [
              key,
              blockItems(block)
                .map(fill)
                .filter((item) => htmlToPlainText(item)),
            ];
          }
          return [key, value];
        }),
      )
    : undefined;
  const items = props?.['items'];
  const holdsItems = Array.isArray(items) && items.length > 0;
  if (block.type === ARTICLE_BLOCK.SOURCES && !holdsItems) return null;
  const isText = !props || block.type === ARTICLE_BLOCK.CHECK_LIST;
  // A line that was only a condition leaves nothing behind when it does not hold.
  if (isText && block.content && !htmlToPlainText(content)) return null;
  return { type: block.type, content, ...(props ? { props } : {}) };
}

function fillDoc(blocks: readonly ArticleTemplateBlock[], fill: Fill): ArticleDoc {
  const filled = blocks.flatMap((block) => fillBlock(block, fill) ?? []);
  return articleDoc(
    filled.map((block, index) => ({ id: `blk-${String(index + 1).padStart(3, '0')}`, ...block })),
  );
}

/** The composer's fields for a new article written from `template`. */
export function articleFieldsFromTemplate(
  template: ArticleTemplate,
  values: TemplateValues,
): ComposerFields {
  const { payload } = template;
  const variables = templateVariables(fillableArticleTemplate(template));
  const text = (source: string) => renderTemplate(source, values, { variables });
  const escaped = { variables, escape: escapeHtml };
  const doc = payload.blocks?.length
    ? fillDoc(payload.blocks, {
        text,
        html: (source) => releaseCode(renderTemplate(guardCode(source), values, escaped)),
        source: (source) => renderTemplate(source, values, { ...escaped, missing: 'blank' }),
      })
    : undefined;
  const title = text(payload.title ?? '').trim();
  const draft = createStarterArticleDraft({
    ...(title ? { title } : {}),
    ...(doc ? { doc } : {}),
    ...(payload.category ? { category: payload.category } : {}),
    ...(payload.seriesId ? { seriesId: payload.seriesId } : {}),
  });
  const base = fieldsFromArticle(draft);
  const room = doc ? docToArticleBlocks(doc).blocks.find(isScene) : undefined;
  return {
    ...base,
    dek: text(payload.dek ?? '').trim(),
    question: text(payload.question ?? '').trim(),
    bigIdea: text(payload.bigIdea ?? '').trim(),
    tagsInput: text(payload.tags ?? '').trim(),
    ...(payload.lead ? { coverLead: payload.lead } : {}),
    ...(payload.support ? { coverSupport: [...payload.support] } : {}),
    ...(payload.coverSrc ? { coverSrc: payload.coverSrc } : {}),
    ...(room ? { coverAlt: '', coverRoom: room.room, coverProbe: room.probe } : {}),
  };
}

const isScene = (block: { kind: string }): block is ArticleSceneBlock => block.kind === 'scene';

interface ArticleOutlineStop {
  readonly heading: string;
  readonly room: string;
}

/** The route a template lays out, one entry per section, for its card. */
export function articleTemplateOutline(payload: ArticleTemplatePayload): ArticleOutlineStop[] {
  const stops: { heading: string; room: string }[] = [];
  for (const block of payload.blocks ?? []) {
    if (block.type === ARTICLE_BLOCK.HEADING_1 || block.type === ARTICLE_BLOCK.HEADING_2) {
      stops.push({ heading: htmlToPlainText(guardCode(block.content)), room: '' });
    } else if (block.type === ARTICLE_BLOCK.SCENE) {
      const room = typeof block.props?.['room'] === 'string' ? block.props['room'] : '';
      const last = stops[stops.length - 1];
      if (last && !last.room) last.room = room;
      else stops.push({ heading: '', room });
    }
  }
  return stops;
}

type ArticleTemplatePart =
  'outline' | 'body' | 'title' | 'arc' | 'shelf' | 'cast' | 'cover' | 'sources';

const OUTLINE_TYPES = new Set<string>([
  ARTICLE_BLOCK.HEADING_1,
  ARTICLE_BLOCK.HEADING_2,
  ARTICLE_BLOCK.HEADING_3,
  ARTICLE_BLOCK.SCENE,
]);

function partOf(block: ArticleTemplateBlock): ArticleTemplatePart {
  if (block.type === ARTICLE_BLOCK.SOURCES) return 'sources';
  return OUTLINE_TYPES.has(block.type) ? 'outline' : 'body';
}

/** Addresses belong to one article: the next one gets its own. */
const ADDRESS_PROPS = new Set(['anchorId', 'sectionId', 'stop', 'locus']);

function templateBlock(block: ArticleDocBlock): ArticleTemplateBlock {
  const keepsAnchor = block.type === ARTICLE_BLOCK.HOUSE_CALLOUT;
  const props = Object.entries(block.props ?? {}).filter(
    ([key]) => !ADDRESS_PROPS.has(key) || (keepsAnchor && key === 'anchorId'),
  );
  return {
    type: block.type,
    content: block.content,
    ...(props.length ? { props: Object.fromEntries(props) } : {}),
  };
}

/** The whole article as a template, before the writer picks what to keep. */
export function wholeArticlePayload(article: Article): ArticleTemplatePayload {
  return {
    title: article.title,
    dek: article.dek,
    question: article.question,
    bigIdea: article.bigIdea,
    category: article.category,
    seriesId: article.seriesId,
    tags: article.tags.join(', '),
    lead: article.cover.lead,
    support: article.cover.support,
    coverSrc: article.cover.src,
    blocks: article.doc.blocks.map(templateBlock),
  };
}

export function keepArticleParts(
  payload: ArticleTemplatePayload,
  parts: ReadonlySet<string>,
): ArticleTemplatePayload {
  const { title, dek, question, bigIdea, category, seriesId, tags, lead, support, coverSrc } =
    payload;
  const blocks = payload.blocks?.filter((block) => parts.has(partOf(block)));
  return {
    ...(parts.has('title') ? { title } : {}),
    ...(parts.has('arc') ? { dek, question, bigIdea } : {}),
    ...(parts.has('shelf') ? { category, seriesId, tags } : {}),
    ...(parts.has('cast') ? { lead, support } : {}),
    ...(parts.has('cover') ? { coverSrc } : {}),
    ...(blocks?.length ? { blocks } : {}),
  };
}

/** The library keeps 24,000 characters for a template, its name and its variables included. */
const PAYLOAD_LIMIT = 22_500;

export function articlePayloadFits(payload: ArticleTemplatePayload): boolean {
  return JSON.stringify(payload).length <= PAYLOAD_LIMIT;
}

const castName = (cast: Cast) => cast.charAt(0).toUpperCase() + cast.slice(1);

function wordCount(blocks: readonly ArticleTemplateBlock[]): number {
  const text = blocks.flatMap((block) => [
    htmlToPlainText(block.content),
    ...(Array.isArray(block.props?.['items']) ? block.props['items'].map(String) : []),
  ]);
  return text.join(' ').split(/\s+/).filter(Boolean).length;
}

/** What there is to keep, in the order a writer thinks about it. */
export function articleTemplateFields(payload: ArticleTemplatePayload): RecordTemplateField[] {
  const fields: RecordTemplateField[] = [];
  const add = (key: ArticleTemplatePart, label: string, display: string, keep: boolean) => {
    if (display.trim()) fields.push({ key, label, display, keep });
  };
  const blocks = payload.blocks ?? [];
  const of = (part: ArticleTemplatePart) => blocks.filter((block) => partOf(block) === part);
  const stops = articleTemplateOutline(payload);
  if (stops.length) {
    const rooms = stops.filter((stop) => stop.room).length;
    const sections = stops.filter((stop) => stop.heading).length;
    add(
      'outline',
      'Sections and rooms',
      `${countOf(sections, 'section')}, ${countOf(rooms, 'room')}`,
      true,
    );
  }
  const body = of('body');
  if (body.length) {
    const kept = keepArticleParts(payload, new Set(['outline', 'body', 'shelf', 'cast']));
    const fits = articlePayloadFits(kept);
    const words = countOf(wordCount(body), 'word');
    add('body', 'Body text', fits ? words : `${words}, too long to keep`, fits);
  }
  add(
    'shelf',
    'Series and category',
    [payload.category, payload.tags].filter(Boolean).join(' · '),
    true,
  );
  if (payload.lead) {
    const support = (payload.support ?? []).map(castName).join(' and ');
    add(
      'cast',
      'Cast',
      support ? `${castName(payload.lead)}, with ${support}` : castName(payload.lead),
      true,
    );
  }
  add('title', 'Title', payload.title ?? '', false);
  add(
    'arc',
    'Question and big idea',
    payload.question || payload.bigIdea || payload.dek || '',
    false,
  );
  add('cover', 'Cover picture', payload.coverSrc?.split('/').pop() ?? '', false);
  const sources = of('sources').flatMap((block) =>
    Array.isArray(block.props?.['items'])
      ? block.props['items'].filter((item) => htmlToPlainText(String(item)))
      : [],
  );
  if (sources.length) add('sources', 'Sources', countOf(sources.length, 'source'), false);
  return fields;
}

/**
 * The variables in the article: as the template it came from describes them, then by
 * the house labels, then from their names.
 */
export function articleTemplateVariables(
  payload: ArticleTemplatePayload,
  own: readonly TemplateVariable[] = [],
): TemplateVariable[] {
  const described = new Set(own.map((variable) => variable.key));
  const variables = [...own, ...ARTICLE_VARIABLES.filter(({ key }) => !described.has(key))];
  return templateVariables(fillableArticleTemplate({ id: '', title: '', payload, variables }));
}
