/**
 * An article body is a block-editor document: the same `{ id, type, content, props }`
 * blocks the Studio's block editor edits, with three article blocks of its own —
 * the memory room (`article-scene`), the house callout (`article-callout`) and
 * the citation list (`article-sources`).
 *
 * This module is the one place that knows the format. It is pure and imports
 * only `articleDocInline.ts` (and types), so the Markdown importer (plain Node,
 * which strips the types) and the app share it: the bundle, the Studio and the
 * reader cannot disagree about what a block means.
 */
import {
  escapeHtml,
  htmlLines,
  htmlToPlainText,
  htmlToSpans,
  slugifyArticleSlug,
  slugifyArticleText,
  spansToHtml,
} from './articleDocInline.ts';
import type { ArticleBlock, ArticleDoc, ArticleDocBlock, InlineSpan } from './types';

export type { ArticleDoc, ArticleDocBlock };
export {
  escapeHtml,
  htmlToPlainText,
  htmlToSpans,
  slugifyArticleSlug,
  slugifyArticleText,
  spansToHtml,
};

const ARTICLE_DOC_FORMAT = 'linear-blocks';
const ARTICLE_DOC_VERSION = 1;

/** The block types an article may hold; ids match the block editor's own. */
export const ARTICLE_BLOCK = {
  PARAGRAPH: 'paragraph',
  HEADING_1: 'heading-1',
  HEADING_2: 'heading-2',
  HEADING_3: 'heading-3',
  BULLET_LIST: 'bullet-list',
  NUMBERED_LIST: 'numbered-list',
  CHECK_LIST: 'check-list',
  QUOTE: 'quote',
  DIVIDER: 'divider',
  IMAGE: 'image',
  CODE: 'code',
  TOGGLE: 'toggle',
  CALLOUT: 'callout',
  SCENE: 'article-scene',
  HOUSE_CALLOUT: 'article-callout',
  SIMULATOR: 'article-simulator',
  SOURCES: 'article-sources',
} as const;

export type ArticleSceneBlock = Extract<ArticleBlock, { kind: 'scene' }>;
export type ArticleSimulatorBlock = Extract<ArticleBlock, { kind: 'simulator' }>;
export type ArticleCalloutBlock = Extract<ArticleBlock, { kind: 'callout' }>;
export type ArticleCalloutTone = ArticleCalloutBlock['tone'];
type ArticleSceneProps = Omit<ArticleSceneBlock, 'kind'>;

export const DEFAULT_CALLOUT_TITLES: Readonly<Record<ArticleCalloutTone, string>> = {
  key: 'The core idea',
  summary: 'What to remember',
  try: 'Try this today',
  myth: 'Common trap',
  evidence: 'From the research',
  note: 'Working note',
};
export const CALLOUT_TONES = Object.keys(DEFAULT_CALLOUT_TITLES) as readonly ArticleCalloutTone[];

/** The generic editor callout's colours, read as house tones when a writer used one. */
const EDITOR_CALLOUT_TO_TONE: Readonly<Record<string, ArticleCalloutTone>> = {
  info: 'key',
  success: 'summary',
  tip: 'try',
  warning: 'myth',
  error: 'evidence',
  note: 'note',
};

// ---------------------------------------------------------------------------
// Documents
// ---------------------------------------------------------------------------

export function articleDoc(blocks: readonly ArticleDocBlock[]): ArticleDoc {
  return { format: ARTICLE_DOC_FORMAT, version: ARTICLE_DOC_VERSION, blocks };
}

export function isArticleDoc(value: unknown): value is ArticleDoc {
  if (!value || typeof value !== 'object') return false;
  const doc = value as { format?: unknown; blocks?: unknown };
  return (
    doc.format === ARTICLE_DOC_FORMAT &&
    Array.isArray(doc.blocks) &&
    doc.blocks.every(
      (block) =>
        Boolean(block) &&
        typeof block === 'object' &&
        typeof (block as { type?: unknown }).type === 'string',
    )
  );
}

/** Fills the fields a hand-edited or older block may lack, so every reader sees the same shape. */
export function normalizeDocBlocks(raw: readonly unknown[]): ArticleDocBlock[] {
  const seen = new Set<string>();
  return raw.flatMap((value, index) => {
    if (!value || typeof value !== 'object') return [];
    const block = value as { id?: unknown; type?: unknown; content?: unknown; props?: unknown };
    if (typeof block.type !== 'string' || !block.type) return [];
    let id = typeof block.id === 'string' && block.id ? block.id : `blk-${index + 1}`;
    while (seen.has(id)) id = `${id}-${index + 1}`;
    seen.add(id);
    const props =
      block.props && typeof block.props === 'object' && !Array.isArray(block.props)
        ? (block.props as Record<string, unknown>)
        : undefined;
    return [
      {
        id,
        type: block.type,
        content: typeof block.content === 'string' ? block.content : '',
        ...(props ? { props } : {}),
      },
    ];
  });
}

function blockId(index: number): string {
  return `blk-${String(index + 1).padStart(3, '0')}`;
}

function sceneProps(scene: ArticleSceneBlock): ArticleSceneProps {
  const { kind: _kind, ...props } = scene;
  return props;
}

/**
 * The typed body the Markdown importer produces, as a block document. Lossless:
 * `docToArticleBlocks` gives the same blocks and sources back.
 */
export function articleBlocksToDoc(
  blocks: readonly ArticleBlock[],
  sources: readonly (string | readonly InlineSpan[])[] = [],
): ArticleDoc {
  const out: ArticleDocBlock[] = [];
  const add = (type: string, content: string, props?: Record<string, unknown>) => {
    out.push({ id: blockId(out.length), type, content, ...(props ? { props } : {}) });
  };
  for (const block of blocks) {
    switch (block.kind) {
      case 'heading':
        add(
          block.level === 2 ? ARTICLE_BLOCK.HEADING_2 : ARTICLE_BLOCK.HEADING_3,
          escapeHtml(block.text),
          {
            anchorId: block.id,
          },
        );
        break;
      case 'scene':
        add(ARTICLE_BLOCK.SCENE, '', { ...sceneProps(block) });
        break;
      case 'paragraph':
        if (
          block.spans.length === 1 &&
          block.spans[0]?.kind === 'code' &&
          block.spans[0].text.includes('\n')
        ) {
          add(ARTICLE_BLOCK.CODE, escapeHtml(block.spans[0].text), { language: 'python' });
        } else {
          add(ARTICLE_BLOCK.PARAGRAPH, spansToHtml(block.spans));
        }
        break;
      case 'simulator':
        add(ARTICLE_BLOCK.SIMULATOR, block.caption ?? '', {
          simulatorId: block.simulatorId,
          ...(block.title ? { title: block.title } : {}),
          ...(block.caption ? { caption: block.caption } : {}),
        });
        break;
      case 'quote':
        add(ARTICLE_BLOCK.QUOTE, spansToHtml(block.spans));
        break;
      case 'divider':
        add(ARTICLE_BLOCK.DIVIDER, '');
        break;
      case 'figure':
        add(ARTICLE_BLOCK.IMAGE, block.caption ?? '', {
          url: block.src,
          alt: block.alt,
          width: 100,
          ...(block.width ? { intrinsicWidth: block.width } : {}),
          ...(block.height ? { intrinsicHeight: block.height } : {}),
        });
        break;
      case 'list':
        for (const item of block.items) {
          add(
            block.ordered ? ARTICLE_BLOCK.NUMBERED_LIST : ARTICLE_BLOCK.BULLET_LIST,
            spansToHtml(item),
          );
        }
        // Two lists in a row would read back as one; a list ends where its kind changes.
        break;
      case 'callout':
        add(ARTICLE_BLOCK.HOUSE_CALLOUT, block.paragraphs.map(spansToHtml).join('<br>'), {
          tone: block.tone,
          title: block.title,
          anchorId: block.id,
          items: block.items.map(spansToHtml),
        });
        break;
    }
  }
  if (sources.length) {
    add(ARTICLE_BLOCK.SOURCES, '', {
      items: sources.map((source) =>
        typeof source === 'string' ? escapeHtml(source) : spansToHtml(source),
      ),
    });
  }
  return articleDoc(out);
}

function stringProp(block: ArticleDocBlock, key: string): string {
  const value = block.props?.[key];
  return typeof value === 'string' ? value : '';
}

function stringListProp(block: ArticleDocBlock, key: string): string[] {
  const value = block.props?.[key];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function numberProp(block: ArticleDocBlock, key: string): number | undefined {
  const value = block.props?.[key];
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

const SETTINGS = new Set(['hall', 'study', 'workshop', 'archive', 'observatory', 'gallery']);
const CAST = new Set(['tya', 'leo', 'ness', 'link', 'bruno']);

/** A scene block's props, with every field a reader needs present and typed. */
function sceneFromDocBlock(block: ArticleDocBlock, fallbackStop = 1): ArticleSceneBlock {
  const setting = stringProp(block, 'setting');
  const cast = stringProp(block, 'cast');
  const supportCast = stringProp(block, 'supportCast');
  const interaction = stringProp(block, 'interaction');
  const stop = numberProp(block, 'stop') ?? fallbackStop;
  return {
    kind: 'scene',
    sectionId: stringProp(block, 'sectionId'),
    stop,
    locus: stringProp(block, 'locus') || `stop-${String(stop).padStart(2, '0')}`,
    room: stringProp(block, 'room'),
    setting: (SETTINGS.has(setting) ? setting : 'hall') as ArticleSceneBlock['setting'],
    cast: (CAST.has(cast) ? cast : 'tya') as ArticleSceneBlock['cast'],
    ...(CAST.has(supportCast)
      ? { supportCast: supportCast as NonNullable<ArticleSceneBlock['supportCast']> }
      : {}),
    ...(interaction ? { interaction } : {}),
    art: stringProp(block, 'art'),
    action: stringProp(block, 'action'),
    meaning: stringProp(block, 'meaning'),
    probe: stringProp(block, 'probe'),
    beat: stringProp(block, 'beat'),
    connection: stringProp(block, 'connection'),
  };
}

export function calloutTone(block: ArticleDocBlock): ArticleCalloutTone {
  const tone = stringProp(block, 'tone') || stringProp(block, 'articleTone');
  if ((CALLOUT_TONES as readonly string[]).includes(tone)) return tone as ArticleCalloutTone;
  return EDITOR_CALLOUT_TO_TONE[stringProp(block, 'type')] ?? 'note';
}

/** Splits a callout body into paragraphs and the `•`/`-` lines a writer typed as bullets. */
function calloutBody(block: ArticleDocBlock): { paragraphs: string[]; items: string[] } {
  const paragraphs: string[] = [];
  const items = [...stringListProp(block, 'items')];
  for (const line of htmlLines(block.content)) {
    const plain = htmlToPlainText(line);
    if (/^(?:•|-|\*)\s+/.test(plain))
      items.push(line.replace(/^((?:<[^>]+>)*)\s*(?:•|-|\*)\s+/, '$1'));
    else paragraphs.push(line);
  }
  return { paragraphs, items };
}

export function calloutFromDocBlock(block: ArticleDocBlock, index = 0): ArticleCalloutBlock {
  const tone = calloutTone(block);
  const { paragraphs, items } = calloutBody(block);
  const title = htmlToPlainText(stringProp(block, 'title') || stringProp(block, 'calloutTitle'));
  const anchorId =
    stringProp(block, 'anchorId') ||
    stringProp(block, 'calloutId') ||
    (tone === 'summary' ? 'what-to-remember' : `callout-${tone}-${index + 1}`);
  return {
    kind: 'callout',
    tone,
    title: title || DEFAULT_CALLOUT_TITLES[tone],
    id: anchorId,
    paragraphs: paragraphs.map(htmlToSpans).filter((spans) => spans.length > 0),
    items: items.map(htmlToSpans).filter((spans) => spans.length > 0),
  };
}

const LIST_TYPES = new Set<string>([
  ARTICLE_BLOCK.BULLET_LIST,
  ARTICLE_BLOCK.NUMBERED_LIST,
  ARTICLE_BLOCK.CHECK_LIST,
]);

/**
 * A heading's anchor. A published section keeps its stored id when the writer
 * rewords it, so shared `#section` links survive an edit; a new heading takes
 * one from its text.
 */
function headingAnchor(block: ArticleDocBlock): string {
  const stored = stringProp(block, 'anchorId').trim();
  if (stored) return stored;
  const text = htmlToPlainText(block.content);
  return text ? slugifyArticleText(text) : 'section';
}

/**
 * The document read back as the typed body the house checks, the outline and
 * the reading-time estimate understand. Blocks without a typed twin (code,
 * toggles) are read as paragraphs so their words still count.
 */
export type CompiledArticleDoc = {
  blocks: ArticleBlock[];
  sources: (readonly InlineSpan[])[];
  /** Doc block id → its anchor, for headings and callouts, so the page and the outline agree. */
  anchors: Map<string, string>;
  /** Doc block id → the room it compiles to, numbered and tied to its section. */
  scenes: Map<string, ArticleSceneBlock>;
};

export function docToArticleBlocks(doc: ArticleDoc): CompiledArticleDoc {
  const blocks: ArticleBlock[] = [];
  const sources: (readonly InlineSpan[])[] = [];
  const anchors = new Map<string, string>();
  const scenes = new Map<string, ArticleSceneBlock>();
  const used = new Set<string>();
  const unique = (base: string) => {
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return id;
  };
  let currentSection = '';
  let stop = 0;
  const list = doc.blocks;
  // Authored stops are claimed up front, so a room without one (a copy, a new
  // room above an older one) never takes the number of a room further down.
  const takenStops = new Set<number>();
  for (const block of list) {
    const authored = block.type === ARTICLE_BLOCK.SCENE ? numberProp(block, 'stop') : undefined;
    if (authored !== undefined) takenStops.add(authored);
  }
  for (let i = 0; i < list.length; i++) {
    const block = list[i]!;
    const type = block.type;
    if (
      type === ARTICLE_BLOCK.HEADING_1 ||
      type === ARTICLE_BLOCK.HEADING_2 ||
      type === ARTICLE_BLOCK.HEADING_3
    ) {
      const text = htmlToPlainText(block.content) || 'Section';
      const id = unique(headingAnchor(block));
      anchors.set(block.id, id);
      const level = type === ARTICLE_BLOCK.HEADING_3 ? 3 : 2;
      if (level === 2) currentSection = id;
      blocks.push({ kind: 'heading', level, text, id });
    } else if (type === ARTICLE_BLOCK.SCENE) {
      // Stop numbers are memory addresses: an authored one is kept, a new room
      // takes the next number no other room holds.
      const authored = numberProp(block, 'stop');
      if (authored !== undefined) {
        stop = authored;
      } else {
        stop += 1;
        while (takenStops.has(stop)) stop += 1;
        takenStops.add(stop);
      }
      const scene = sceneFromDocBlock(block, stop);
      const placed: ArticleSceneBlock = {
        ...scene,
        sectionId: currentSection || scene.sectionId,
        stop,
      };
      scenes.set(block.id, placed);
      blocks.push(placed);
    } else if (LIST_TYPES.has(type)) {
      const ordered = type === ARTICLE_BLOCK.NUMBERED_LIST;
      const items: InlineSpan[][] = [];
      while (i < list.length && list[i]!.type === type) {
        const spans = htmlToSpans(list[i]!.content);
        if (spans.length) items.push(spans);
        i++;
      }
      i--;
      if (items.length) blocks.push({ kind: 'list', ordered, items });
    } else if (type === ARTICLE_BLOCK.QUOTE) {
      const spans = htmlToSpans(block.content);
      if (spans.length) blocks.push({ kind: 'quote', spans });
    } else if (type === ARTICLE_BLOCK.DIVIDER) {
      blocks.push({ kind: 'divider' });
    } else if (type === ARTICLE_BLOCK.IMAGE) {
      const src = stringProp(block, 'url').trim();
      if (!src) continue;
      const caption = htmlToPlainText(block.content);
      const width = numberProp(block, 'intrinsicWidth');
      const height = numberProp(block, 'intrinsicHeight');
      blocks.push({
        kind: 'figure',
        src,
        alt: stringProp(block, 'alt').trim() || caption || 'Article illustration',
        ...(caption ? { caption } : {}),
        ...(width ? { width } : {}),
        ...(height ? { height } : {}),
      });
    } else if (type === ARTICLE_BLOCK.SIMULATOR) {
      const simulatorId = stringProp(block, 'simulatorId').trim() || 'z-score-univariate';
      const title = stringProp(block, 'title').trim();
      const caption = stringProp(block, 'caption').trim() || htmlToPlainText(block.content);
      blocks.push({
        kind: 'simulator',
        simulatorId,
        ...(title ? { title } : {}),
        ...(caption ? { caption } : {}),
      });
    } else if (type === ARTICLE_BLOCK.HOUSE_CALLOUT || type === ARTICLE_BLOCK.CALLOUT) {
      const callout = calloutFromDocBlock(block, i);
      const id = unique(callout.id);
      anchors.set(block.id, id);
      blocks.push({ ...callout, id });
    } else if (type === ARTICLE_BLOCK.SOURCES) {
      for (const item of stringListProp(block, 'items')) {
        const spans = htmlToSpans(item);
        if (spans.length) sources.push(spans);
      }
    } else if (type === ARTICLE_BLOCK.CODE) {
      const text = htmlToPlainText(block.content);
      if (text) blocks.push({ kind: 'paragraph', spans: [{ kind: 'code', text }] });
    } else {
      const spans = htmlToSpans(block.content);
      if (spans.length) blocks.push({ kind: 'paragraph', spans });
    }
  }
  return { blocks, sources, anchors, scenes };
}

/** Reading time: 230 words a minute, plus a little for every picture to look at. */
export function docReadingMinutes(doc: ArticleDoc): number {
  let words = 0;
  let pictures = 0;
  const count = (text: string) => {
    words += text.split(/\s+/).filter(Boolean).length;
  };
  for (const block of doc.blocks) {
    if (block.type === ARTICLE_BLOCK.SCENE) {
      pictures++;
      for (const key of ['action', 'meaning', 'probe', 'connection']) count(stringProp(block, key));
    } else if (block.type === ARTICLE_BLOCK.IMAGE) {
      pictures++;
      count(block.content);
    } else if (block.type === ARTICLE_BLOCK.SIMULATOR) {
      pictures++;
      count(stringProp(block, 'title'));
      count(stringProp(block, 'caption') || block.content);
    } else if (block.type === ARTICLE_BLOCK.SOURCES) {
      continue;
    } else {
      count(htmlToPlainText(block.content));
      if (block.type === ARTICLE_BLOCK.HOUSE_CALLOUT) {
        count(stringProp(block, 'title'));
        for (const item of stringListProp(block, 'items')) count(htmlToPlainText(item));
      }
    }
  }
  return Math.max(1, Math.round((words + pictures * 45) / 230));
}

export type DocOutlineEntry = Readonly<{
  id: string;
  text: string;
  level: 2 | 3;
  kind: 'heading' | 'summary';
}>;

/** The contents list: every `##` section, plus the closing summary a returning reader jumps to. */
export function docOutline(doc: ArticleDoc): DocOutlineEntry[] {
  return docToArticleBlocks(doc).blocks.flatMap((block): DocOutlineEntry[] => {
    if (block.kind === 'heading' && block.level === 2) {
      return [{ id: block.id, text: block.text, level: 2, kind: 'heading' }];
    }
    if (block.kind === 'callout' && block.tone === 'summary') {
      return [{ id: block.id, text: block.title, level: 2, kind: 'summary' }];
    }
    return [];
  });
}

export function docScenes(doc: ArticleDoc): ArticleSceneBlock[] {
  return docToArticleBlocks(doc).blocks.filter((b): b is ArticleSceneBlock => b.kind === 'scene');
}

export function docSimulators(doc: ArticleDoc): ArticleSimulatorBlock[] {
  return docToArticleBlocks(doc).blocks.filter(
    (b): b is ArticleSimulatorBlock => b.kind === 'simulator',
  );
}
