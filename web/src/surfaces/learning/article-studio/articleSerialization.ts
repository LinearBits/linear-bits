import { escapeRegExp } from '@linearbits/shared/escapeRegExp';
import { memoizeByObject, memoizePure } from '@/lib/utils/pureMemo';
import {
  ARTICLE_BLOCK,
  DEFAULT_CALLOUT_TITLES,
  type ArticleCalloutTone,
  type ArticleSceneBlock,
  articleBlocksToDoc,
  articleDoc,
  docReadingMinutes,
  docToArticleBlocks,
  escapeHtml,
  htmlToSpans,
  isArticleDoc,
  normalizeDocBlocks,
  slugifyArticleSlug,
  slugifyArticleText,
  spansToHtml,
} from './articleDocFormat';
import type { Article, ArticleBlock, ArticleDoc, ArticleDocBlock, InlineSpan } from './types';

export type { ArticleCalloutTone, ArticleSceneBlock };
export type ArticleCastMember = ArticleSceneBlock['cast'];

export { htmlToSpans, slugifyArticleSlug, slugifyArticleText, spansToHtml };

export function extractScenesFromBlocks(blocks: readonly ArticleBlock[]): ArticleSceneBlock[] {
  return blocks.filter((block): block is ArticleSceneBlock => block.kind === 'scene');
}

const bodyOf = memoizeByObject((doc: ArticleDoc) => docToArticleBlocks(doc));

/**
 * The article's document read as typed blocks and citations — what the house
 * checks, the outline and the Markdown export understand. Cached per document,
 * since a document never changes once made.
 */
export function articleBody(article: Pick<Article, 'doc'>): {
  blocks: readonly ArticleBlock[];
  sources: readonly (readonly InlineSpan[])[];
} {
  return bodyOf(article.doc);
}

export function articleScenes(article: Pick<Article, 'doc'>): ArticleSceneBlock[] {
  return extractScenesFromBlocks(articleBody(article).blocks);
}

export function estimateReadingMinutes(doc: ArticleDoc): number {
  return docReadingMinutes(doc);
}

/** The editor's JSON for a document: its blocks, as the block editor stores them. */
export function docToEditorJson(doc: ArticleDoc): string {
  return JSON.stringify(doc.blocks);
}

export function editorJsonToDoc(json: string): ArticleDoc {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    parsed = [];
  }
  return articleDoc(normalizeDocBlocks(Array.isArray(parsed) ? parsed : []));
}

/**
 * Any stored article — a block document, or the typed `blocks` + `sources`
 * body every article had before the block editor owned them — as a block
 * document article. Null for anything that is not an article.
 */
export function upgradeArticle(raw: unknown): Article | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<Article> & {
    blocks?: unknown;
    sources?: unknown;
    doc?: unknown;
  };
  if (typeof candidate.slug !== 'string' || !candidate.slug) return null;
  let doc: ArticleDoc | null = null;
  if (isArticleDoc(candidate.doc)) {
    doc = articleDoc(normalizeDocBlocks(candidate.doc.blocks));
  } else if (Array.isArray(candidate.blocks)) {
    const sources = Array.isArray(candidate.sources)
      ? (candidate.sources as (string | readonly InlineSpan[])[])
      : [];
    doc = articleBlocksToDoc(legacyBlocks(candidate.blocks), sources);
  }
  if (!doc) return null;
  const { blocks: _blocks, sources: _sources, ...rest } = candidate;
  const scenes = extractScenesFromBlocks(docToArticleBlocks(doc).blocks);
  return {
    ...(rest as Omit<Article, 'doc'>),
    // A row written by hand or an older studio may lack these; the shelf sorts and filters on them.
    date: typeof candidate.date === 'string' ? candidate.date : '',
    category: typeof candidate.category === 'string' ? candidate.category : '',
    tags: Array.isArray(candidate.tags) ? candidate.tags : [],
    doc,
    readingMinutes: docReadingMinutes(doc),
    sceneCount: scenes.length,
  };
}

const LEGACY_KINDS = new Set([
  'heading',
  'scene',
  'paragraph',
  'figure',
  'simulator',
  'list',
  'quote',
  'callout',
  'divider',
]);

/** A stored typed body, keeping what it can: an unknown block with text reads as a paragraph. */
function legacyBlocks(raw: readonly unknown[]): ArticleBlock[] {
  return raw.flatMap((value): ArticleBlock[] => {
    if (!value || typeof value !== 'object') return [];
    const block = value as { kind?: unknown; text?: unknown };
    if (typeof block.kind === 'string' && LEGACY_KINDS.has(block.kind))
      return [value as ArticleBlock];
    return typeof block.text === 'string' && block.text.trim()
      ? [{ kind: 'paragraph', spans: [{ kind: 'text', text: block.text }] }]
      : [];
  });
}

/** Text Markdown would read as syntax (`2 * 3 * 4`, `[1]`) keeps its characters. */
const escapeMarkdown = (text: string) => text.replace(/[\\`*_[\]]/g, '\\$&');
const unescapeMarkdown = (text: string) => text.replace(/\\([\\`*_[\]#>+.!:-])/g, '$1');

/** A line that would open a heading, list, quote, rule, image or callout stays a paragraph. */
function escapeLineStart(line: string): string {
  return line.replace(/^(#|>|-|\+|!\[|:::)/, '\\$1').replace(/^(\d+)\.(\s)/, '$1\\.$2');
}

export function spansToMarkdown(spans: readonly InlineSpan[]): string {
  return spans
    .map((span) => {
      const text = escapeMarkdown(span.text);
      if (span.kind === 'strong') return `**${text}**`;
      if (span.kind === 'em') return `*${text}*`;
      if (span.kind === 'code') return `\`${span.text}\``;
      if (span.kind === 'link') return `[${text}](${span.href})`;
      return text;
    })
    .join('');
}

function parseMarkdownSpans(text: string): InlineSpan[] {
  if (!text) return [];
  const spans: InlineSpan[] = [];
  const pushText = (raw: string) => {
    const value = unescapeMarkdown(raw);
    const last = spans[spans.length - 1];
    if (last?.kind === 'text') spans[spans.length - 1] = { kind: 'text', text: last.text + value };
    else spans.push({ kind: 'text', text: value });
  };
  const tokenRe =
    /(\\[\\`*_[\]#>+.!:-]|\[((?:\\.|[^\]\\])+)\]\(([^)]+)\)|\*\*((?:\\.|[^*\\])+)\*\*|\*((?:\\.|[^*\\])+)\*|`([^`]+)`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) pushText(text.slice(lastIndex, match.index));
    if (match[2] !== undefined && match[3] !== undefined) {
      spans.push({ kind: 'link', text: unescapeMarkdown(match[2]), href: match[3].trim() });
    } else if (match[4] !== undefined) {
      spans.push({ kind: 'strong', text: unescapeMarkdown(match[4]) });
    } else if (match[5] !== undefined) {
      spans.push({ kind: 'em', text: unescapeMarkdown(match[5]) });
    } else if (match[6] !== undefined) {
      spans.push({ kind: 'code', text: match[6] });
    } else {
      pushText(match[0]);
    }
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) pushText(text.slice(lastIndex));
  return spans.length > 0 ? spans : [{ kind: 'text', text }];
}

const markdownHtml = (text: string) => spansToHtml(parseMarkdownSpans(text));

/**
 * Directive attribute values escape `\` as well as `"`: escaping only the quote
 * let a value ending in a backslash (`title="C:\"`) swallow the next attribute.
 */
const escapeDirectiveAttr = (value: string) => value.replace(/[\\"]/g, '\\$&');

const directiveAttrPattern = memoizePure(
  (name: string) => new RegExp(`(?:^|\\s)${escapeRegExp(name)}="((?:\\\\.|[^"])*)"`),
  64,
);

/** One `name="…"` directive attribute, unescaped; undefined when absent. */
function directiveAttr(attrs: string, name: string): string | undefined {
  const raw = directiveAttrPattern(name).exec(attrs)?.[1];
  return raw?.replace(/\\(["\\])/g, '$1');
}

export function exportArticleMarkdown(article: Article): string {
  const { blocks, sources } = articleBody(article);
  const yamlQuote = (val: string) => `'${val.replace(/'/g, "''")}'`;
  const lines: string[] = [
    '---',
    `series: ${article.seriesId}`,
    `part: ${article.part}`,
    `title: ${yamlQuote(article.title)}`,
    `slug: ${article.slug}`,
    `dek: ${yamlQuote(article.dek)}`,
    `category: ${yamlQuote(article.category)}`,
    `date: '${article.date}'`,
    `tags:`,
    ...(article.tags.length > 0 ? article.tags.map((t) => `  - ${t}`) : ['  - memory']),
    `hero: ${article.hero.src}`,
    `heroAlt: ${yamlQuote(article.hero.alt)}`,
    `video: ${article.video ? yamlQuote(article.video) : 'null'}`,
    '---',
    '',
  ];

  for (const block of blocks) {
    if (block.kind === 'scene') continue;
    if (block.kind === 'heading') {
      lines.push(`${block.level === 2 ? '##' : '###'} ${block.text}`, '');
      continue;
    }
    if (block.kind === 'paragraph') {
      // A code block compiles to one code span: several lines go out fenced.
      const only = block.spans.length === 1 ? block.spans[0] : undefined;
      if (only?.kind === 'code' && only.text.includes('\n')) {
        lines.push('```', only.text, '```', '');
        continue;
      }
      lines.push(escapeLineStart(spansToMarkdown(block.spans)), '');
      continue;
    }
    if (block.kind === 'quote') {
      lines.push(`> ${spansToMarkdown(block.spans)}`, '');
      continue;
    }
    if (block.kind === 'divider') {
      lines.push('---', '');
      continue;
    }
    if (block.kind === 'figure') {
      const titleSuffix = block.caption ? ` "${block.caption.replace(/"/g, '\\"')}"` : '';
      lines.push(`![${block.alt}](${block.src}${titleSuffix})`, '');
      continue;
    }
    if (block.kind === 'simulator') {
      const attrs = [
        `id="${escapeDirectiveAttr(block.simulatorId)}"`,
        block.title ? `title="${escapeDirectiveAttr(block.title)}"` : '',
        block.caption ? `caption="${escapeDirectiveAttr(block.caption)}"` : '',
      ]
        .filter(Boolean)
        .join(' ');
      lines.push(`:::simulator{${attrs}}`, ':::', '');
      continue;
    }
    if (block.kind === 'list') {
      block.items.forEach((item, idx) => {
        const prefix = block.ordered ? `${idx + 1}. ` : '- ';
        lines.push(`${prefix}${escapeLineStart(spansToMarkdown(item))}`);
      });
      lines.push('');
      continue;
    }
    if (block.kind === 'callout') {
      lines.push(`:::callout{tone="${block.tone}" title="${escapeDirectiveAttr(block.title)}"}`);
      for (const p of block.paragraphs) {
        lines.push(escapeLineStart(spansToMarkdown(p)), '');
      }
      for (const item of block.items) {
        lines.push(`- ${spansToMarkdown(item)}`);
      }
      if (lines[lines.length - 1] === '') lines.pop();
      lines.push(':::', '');
    }
  }

  if (sources.length > 0) {
    lines.push('### Sources', '');
    for (const source of sources) lines.push(`- ${spansToMarkdown(source)}`);
    lines.push('');
  }

  return lines.join('\n');
}

export interface ImportedArticleMarkdown {
  seriesId?: string;
  part?: number;
  title?: string;
  slug?: string;
  dek?: string;
  category?: string;
  date?: string;
  tags?: string[];
  heroSrc?: string;
  heroAlt?: string;
  video?: string | null;
  /** The body as a block document: prose, callouts and a sources block. Rooms are added in the editor. */
  doc: ArticleDoc;
  sectionHeadings: string[];
}

export function importArticleMarkdown(markdown: string): ImportedArticleMarkdown {
  const trimmed = markdown.trim();
  const result: Partial<ImportedArticleMarkdown> = {};
  let body = trimmed;

  const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(trimmed);
  if (fmMatch) {
    const fm = fmMatch[1] ?? '';
    body = (fmMatch[2] ?? '').trim();
    const unquote = (raw: string) =>
      raw
        .trim()
        .replace(/^['"]|['"]$/g, '')
        .replace(/''/g, "'");
    const tags: string[] = [];
    let inTags = false;
    for (const rawLine of fm.split(/\r?\n/)) {
      if (/^\s*-\s+/.test(rawLine) && inTags) {
        tags.push(unquote(rawLine.replace(/^\s*-\s+/, '')));
        continue;
      }
      inTags = false;
      const kv = /^([a-zA-Z0-9_]+):\s*(.*)$/.exec(rawLine);
      if (!kv) continue;
      const key = kv[1]!;
      const val = kv[2] ?? '';
      if (key === 'tags') {
        inTags = true;
      } else if (key === 'series') {
        result.seriesId = unquote(val);
      } else if (key === 'part') {
        result.part = Math.max(1, Number(val) || 1);
      } else if (key === 'title') {
        result.title = unquote(val);
      } else if (key === 'slug') {
        result.slug = unquote(val);
      } else if (key === 'dek') {
        result.dek = unquote(val);
      } else if (key === 'category') {
        result.category = unquote(val);
      } else if (key === 'date') {
        result.date = unquote(val);
      } else if (key === 'hero') {
        result.heroSrc = unquote(val);
      } else if (key === 'heroAlt' || key === 'hero_alt') {
        result.heroAlt = unquote(val);
      } else if (key === 'video') {
        const cleaned = unquote(val);
        result.video = cleaned === 'null' || !cleaned ? null : cleaned;
      }
    }
    if (tags.length > 0) result.tags = tags;
  }

  const sources: string[] = [];
  const blocks: ArticleDocBlock[] = [];
  const add = (type: string, content: string, props?: Record<string, unknown>) => {
    blocks.push({
      id: `md-${String(blocks.length + 1).padStart(3, '0')}`,
      type,
      content,
      ...(props ? { props } : {}),
    });
  };
  const sectionHeadings: string[] = [];
  const lines = body.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!.trim();
    if (!line) continue;

    const codeFence = /^```\s*([\w+#.-]*)\s*$/.exec(line);
    if (codeFence) {
      const code: string[] = [];
      for (i++; i < lines.length && lines[i]!.trim() !== '```'; i++) code.push(lines[i]!);
      add(
        ARTICLE_BLOCK.CODE,
        escapeHtml(code.join('\n')),
        codeFence[1] ? { language: codeFence[1] } : undefined,
      );
      continue;
    }

    // Topic simulator blocks: `:::simulator{id="..." title="..." caption="..."}` or `> [!SIMULATOR] id | title`
    const simFence = /^:::simulator\{((?:\\.|"(?:\\.|[^"])*"|[^}"])*)\}(?::::)?\s*$/.exec(line);
    const quoteSim = /^>\s*\[!SIMULATOR\]\s*(.*)$/i.exec(line);
    if (simFence || quoteSim) {
      let simulatorId = 'z-score-univariate';
      let title = '';
      let caption = '';
      if (simFence) {
        const attrs = simFence[1] ?? '';
        simulatorId = (directiveAttr(attrs, 'id') ?? '').trim() || 'z-score-univariate';
        title = (directiveAttr(attrs, 'title') ?? '').trim();
        caption = (directiveAttr(attrs, 'caption') ?? '').trim();
        if (i + 1 < lines.length && lines[i + 1]!.trim() === ':::') i += 1;
      } else {
        const parts = (quoteSim![1] ?? '').split('|').map((s) => s.trim());
        simulatorId = parts[0] || 'z-score-univariate';
        title = parts[1] ?? '';
        caption = parts[2] ?? '';
      }
      add(ARTICLE_BLOCK.SIMULATOR, caption, {
        simulatorId,
        ...(title ? { title } : {}),
        ...(caption ? { caption } : {}),
      });
      continue;
    }

    // House callouts, in both spellings: `:::callout{tone title}` and `> [!KEY] Title`.
    const fence = /^:::callout\{((?:\\.|"(?:\\.|[^"])*"|[^}"])*)\}\s*$/.exec(line);
    const quoteCallout = /^>\s*\[!(KEY|SUMMARY|TRY|MYTH|EVIDENCE|NOTE)\]\s*(.*)$/i.exec(line);
    if (fence || quoteCallout) {
      let tone: ArticleCalloutTone;
      let title: string;
      if (fence) {
        const attrs = fence[1] ?? '';
        tone = (/tone="([^"]+)"/.exec(attrs)?.[1] ?? 'key') as ArticleCalloutTone;
        title = directiveAttr(attrs, 'title') ?? '';
      } else {
        tone = quoteCallout![1]!.toLowerCase() as ArticleCalloutTone;
        title = (quoteCallout![2] ?? '').trim();
      }
      const paragraphs: string[] = [];
      const items: string[] = [];
      const take = (inner: string) => {
        if (!inner) return;
        if (/^[-*]\s+/.test(inner)) items.push(markdownHtml(inner.replace(/^[-*]\s+/, '')));
        else paragraphs.push(markdownHtml(inner));
      };
      i++;
      if (fence) {
        for (; i < lines.length && lines[i]!.trim() !== ':::'; i++) take(lines[i]!.trim());
      } else {
        for (; i < lines.length && lines[i]!.trim().startsWith('>'); i++) {
          take(lines[i]!.trim().replace(/^>\s?/, '').trim());
        }
        i--;
      }
      add(ARTICLE_BLOCK.HOUSE_CALLOUT, paragraphs.join('<br>'), {
        tone,
        title: title || DEFAULT_CALLOUT_TITLES[tone] || 'The core idea',
        items,
      });
      continue;
    }

    if (line === '---') {
      add(ARTICLE_BLOCK.DIVIDER, '');
      continue;
    }

    const heading = /^(#{2,3})\s+(.*)$/.exec(line);
    if (heading) {
      const text = (heading[2] ?? '').trim();
      if (/^sources$/i.test(text)) {
        for (i++; i < lines.length; i++) {
          const nextLine = lines[i]!.trim();
          if (!nextLine) continue;
          if (/^#{2,3}\s+/.test(nextLine)) {
            i--;
            break;
          }
          const cleaned = nextLine.replace(/^(?:[-*]|\d+\.)\s+/, '').trim();
          if (cleaned) sources.push(markdownHtml(cleaned));
        }
        continue;
      }
      if (heading[1] === '##') sectionHeadings.push(text);
      add(
        heading[1] === '##' ? ARTICLE_BLOCK.HEADING_2 : ARTICLE_BLOCK.HEADING_3,
        escapeHtml(text),
        {
          anchorId: slugifyArticleText(text),
        },
      );
      continue;
    }

    const imgMatch = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"((?:\\"|[^"])*)")?\)$/.exec(line);
    if (imgMatch) {
      add(ARTICLE_BLOCK.IMAGE, (imgMatch[3] ?? '').replace(/\\"/g, '"'), {
        url: imgMatch[2] ?? '',
        alt: imgMatch[1] ?? 'Illustration',
        width: 100,
      });
      continue;
    }

    if (line.startsWith('> ')) {
      add(ARTICLE_BLOCK.QUOTE, markdownHtml(line.slice(2).trim()));
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      add(ARTICLE_BLOCK.BULLET_LIST, markdownHtml(line.replace(/^[-*]\s+/, '').trim()));
      continue;
    }

    if (/^\d+\.\s+/.test(line)) {
      add(ARTICLE_BLOCK.NUMBERED_LIST, markdownHtml(line.replace(/^\d+\.\s+/, '').trim()));
      continue;
    }

    add(ARTICLE_BLOCK.PARAGRAPH, markdownHtml(line));
  }

  if (sources.length) add(ARTICLE_BLOCK.SOURCES, '', { items: sources });
  if (blocks.length === 0) add(ARTICLE_BLOCK.PARAGRAPH, '');

  return { ...result, doc: articleDoc(blocks), sectionHeadings };
}

/**
 * Puts rooms back into a document that arrived without them (a Markdown import
 * replaces the prose; the rooms are authored in the Studio), one after each
 * `##` heading in route order. A document that already has rooms is returned as is.
 */
export function keepRoomsInDoc(doc: ArticleDoc, rooms: readonly ArticleDocBlock[]): ArticleDoc {
  if (rooms.length === 0 || doc.blocks.some((block) => block.type === ARTICLE_BLOCK.SCENE)) {
    return doc;
  }
  const out: ArticleDocBlock[] = [];
  let next = 0;
  for (const block of doc.blocks) {
    out.push(block);
    const isSection =
      block.type === ARTICLE_BLOCK.HEADING_2 || block.type === ARTICLE_BLOCK.HEADING_1;
    if (isSection && next < rooms.length) out.push(rooms[next++]!);
  }
  return articleDoc(out);
}

export function exportArticleCatalogJson(article: Article): string {
  const scenes = articleScenes(article);
  const bundle = {
    article,
    arcEntry: {
      [article.slug]: {
        question: article.question,
        bigIdea: article.bigIdea,
        beats: scenes.map((s) => s.beat),
        connections: scenes.map((s) => s.connection),
      },
    },
    visualsEntry: {
      [article.slug]: {
        cover: article.cover,
        scenes: scenes.map((s) => ({
          room: s.room,
          setting: s.setting,
          cast: s.cast,
          ...(s.supportCast ? { supportCast: s.supportCast } : {}),
          ...(s.interaction ? { interaction: s.interaction } : {}),
          art: s.art,
          probe: s.probe,
          action: s.action,
          meaning: s.meaning,
        })),
      },
    },
  };
  return JSON.stringify(bundle, null, 2);
}
