import { Mark, mergeAttributes, type JSONContent } from '@tiptap/core';
import {
  type InlineMarkdownToken,
  isLessonLinkHref,
  tokenizeInlineMarkdown,
} from '@linearbits/shared/lessons/inlineMarkdown';
import { sanitizeLessonHtml } from '@linearbits/shared/lessons/media';
import {
  type CalloutTone,
  type LessonBlock,
  type LessonCodeRun,
  isCalloutTone,
} from './lessonBlocks';
import { htmlToMarkdown, markdownToHtml, plainFieldText, toPlainText } from './inlineMarkdown';
import { parseLessonBlocks } from './lessonAdapterCommon';
import { normalizeLessonBodyPayload } from './lessonAdapter';

type InlineToken = InlineMarkdownToken;
type TiptapMark = NonNullable<JSONContent['marks']>[number];

export const LessonHighlight = Mark.create({
  name: 'highlight',
  parseHTML() {
    return [{ tag: 'mark' }];
  },
  renderHTML({ HTMLAttributes }) {
    return ['mark', mergeAttributes({ class: 'cdx-marker' }, HTMLAttributes), 0];
  },
});

function appendTokens(tokens: InlineToken[], activeMarks: TiptapMark[], out: JSONContent[]): void {
  for (const token of tokens) {
    switch (token.kind) {
      case 'bold':
        appendTokens(tokenizeInlineMarkdown(token.text), [...activeMarks, { type: 'bold' }], out);
        break;
      case 'em':
        appendTokens(tokenizeInlineMarkdown(token.text), [...activeMarks, { type: 'italic' }], out);
        break;
      case 'mark':
        appendTokens(
          tokenizeInlineMarkdown(token.text),
          [...activeMarks, { type: 'highlight' }],
          out,
        );
        break;
      case 'code':
        if (token.text) {
          out.push({ type: 'text', text: token.text, marks: [{ type: 'code' }] });
        }
        break;
      case 'link': {
        const href = token.href ?? '';
        const marks = isLessonLinkHref(href)
          ? [...activeMarks, { type: 'link', attrs: { href } }]
          : activeMarks;
        if (token.text) {
          out.push(
            marks.length
              ? { type: 'text', text: token.text, marks }
              : { type: 'text', text: token.text },
          );
        }
        break;
      }
      default:
        if (token.text) {
          out.push(
            activeMarks.length
              ? { type: 'text', text: token.text, marks: activeMarks }
              : { type: 'text', text: token.text },
          );
        }
        break;
    }
  }
}

function inlineMarkdownToTiptapNodes(md: string): JSONContent[] {
  if (!md) return [];
  const out: JSONContent[] = [];
  appendTokens(tokenizeInlineMarkdown(md), [], out);
  return out;
}

function encodeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapMarkHtml(html: string, mark: TiptapMark): string {
  switch (mark.type) {
    case 'code':
      return `<code>${html}</code>`;
    case 'italic':
      return `<i>${html}</i>`;
    case 'bold':
      return `<b>${html}</b>`;
    case 'highlight':
      return `<mark class="cdx-marker">${html}</mark>`;
    case 'link': {
      const href = typeof mark.attrs?.href === 'string' ? mark.attrs.href : '';
      return isLessonLinkHref(href) ? `<a href="${encodeHtml(href)}">${html}</a>` : html;
    }
    default:
      return html;
  }
}

function tiptapInlineNodesToHtml(nodes?: readonly JSONContent[]): string {
  if (!nodes?.length) return '';
  return nodes
    .map((node) => {
      if (node.type === 'hardBreak') return '<br>';
      if (node.type !== 'text' || !node.text) return '';
      let chunk = encodeHtml(node.text);
      for (const mark of node.marks ?? []) {
        chunk = wrapMarkHtml(chunk, mark);
      }
      return chunk;
    })
    .join('');
}

function tiptapInlineToMarkdown(nodes?: readonly JSONContent[]): string {
  return htmlToMarkdown(tiptapInlineNodesToHtml(nodes));
}

function tiptapInlineToPlainText(nodes?: readonly JSONContent[]): string {
  return toPlainText(tiptapInlineNodesToHtml(nodes));
}

function textParagraph(md: string): JSONContent {
  const content = inlineMarkdownToTiptapNodes(md);
  return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
}

function listItemText(node: JSONContent): string {
  if (!node.content?.length) return '';
  return node.content
    .map((child) => {
      if (child.type === 'paragraph' || child.type === 'heading') {
        return tiptapInlineToMarkdown(child.content);
      }
      return tiptapInlineToMarkdown(child.content);
    })
    .filter(Boolean)
    .join(' ');
}

export function lessonBlocksToTiptapDoc(blocks: readonly LessonBlock[]): JSONContent {
  const content: JSONContent[] = [];
  for (const block of blocks) {
    switch (block.kind) {
      case 'heading':
        content.push({
          type: 'heading',
          attrs: { level: block.level === 3 ? 3 : 2 },
          ...(block.text ? { content: [{ type: 'text', text: block.text }] } : {}),
        });
        break;
      case 'prose':
        content.push(textParagraph(block.text));
        break;
      case 'callout':
        content.push({
          type: 'lessonCallout',
          attrs: {
            tone: block.tone,
            title: block.title ?? '',
            textHtml: markdownToHtml(block.text),
          },
        });
        break;
      case 'code':
        content.push({
          type: 'lessonCode',
          attrs: {
            lang: block.lang ?? '',
            code: block.code ?? '',
            caption: block.caption ?? '',
            ...(block.id ? { id: block.id } : { id: '' }),
            ...(block.run ? { run: block.run } : { run: null }),
          },
        });
        break;
      case 'list':
        if (block.items.length) {
          content.push({
            type: block.ordered ? 'orderedList' : 'bulletList',
            content: block.items.map((item) => ({
              type: 'listItem',
              content: [textParagraph(item)],
            })),
          });
        }
        break;
      case 'steps':
        content.push({
          type: 'lessonSteps',
          attrs: {
            steps: block.steps.map((s) => ({
              title: s.title ?? '',
              caption: markdownToHtml(s.caption),
            })),
          },
        });
        break;
      case 'keyPoints':
        content.push({
          type: 'lessonKeyPoints',
          attrs: { points: block.points.map(markdownToHtml) },
        });
        break;
      case 'problemRef':
        content.push({
          type: 'lessonProblemRef',
          attrs: { itemId: block.itemId, note: block.note ?? '' },
        });
        break;
      case 'divider':
        content.push({ type: 'horizontalRule' });
        break;
      case 'image':
        content.push({
          type: 'lessonImage',
          attrs: {
            url: block.src,
            caption: block.caption ?? block.alt ?? '',
            alt: block.alt ?? '',
            withBorder: Boolean(block.withBorder),
            withBackground: Boolean(block.withBackground),
            stretched: Boolean(block.stretched),
            width: block.width ?? null,
            height: block.height ?? null,
          },
        });
        break;
      case 'media':
        content.push({
          type: 'lessonMedia',
          attrs: {
            mediaType: block.mediaType,
            src: block.src,
            caption: block.caption ?? '',
          },
        });
        break;
      case 'table':
        content.push({
          type: 'lessonTable',
          attrs: {
            withHeadings: Boolean(block.withHeadings),
            rows: block.rows.map((row) => row.map(markdownToHtml)),
          },
        });
        break;
      case 'embed':
        content.push({
          type: 'lessonEmbed',
          attrs: {
            provider: block.provider,
            source: block.source,
            embedUrl: block.embedUrl,
            caption: block.caption ?? '',
            width: block.width ?? null,
            height: block.height ?? null,
          },
        });
        break;
      case 'html':
        content.push({
          type: 'lessonRaw',
          attrs: { html: block.html },
        });
        break;
    }
  }
  if (!content.length) content.push({ type: 'paragraph' });
  return { type: 'doc', content };
}

function attrsObj(node: JSONContent): Record<string, unknown> {
  return (node.attrs ?? {}) as Record<string, unknown>;
}

function asStr(value: unknown): string {
  return typeof value === 'string' ? value : value == null ? '' : String(value);
}

function asRun(value: unknown): LessonCodeRun | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const run = value as LessonCodeRun;
  return Object.keys(run).length ? run : undefined;
}

export function tiptapDocToLessonBlocks(doc: JSONContent): LessonBlock[] {
  const candidates: LessonBlock[] = [];
  for (const node of doc.content ?? []) {
    const a = attrsObj(node);
    switch (node.type) {
      case 'heading': {
        const text = tiptapInlineToPlainText(node.content);
        if (text) {
          candidates.push({
            kind: 'heading',
            level: Number(a.level) === 3 ? 3 : 2,
            text,
          });
        }
        break;
      }
      case 'paragraph': {
        const text = tiptapInlineToMarkdown(node.content);
        if (text) candidates.push({ kind: 'prose', text });
        break;
      }
      case 'blockquote': {
        const parts = (node.content ?? []).map((child) =>
          child.type === 'paragraph' ? tiptapInlineToMarkdown(child.content) : '',
        );
        const text = parts.filter(Boolean).join(' ').trim();
        if (text) candidates.push({ kind: 'callout', tone: 'note', text });
        break;
      }
      case 'bulletList':
      case 'orderedList': {
        const items = (node.content ?? [])
          .filter((item) => item.type === 'listItem')
          .map(listItemText)
          .filter(Boolean);
        if (items.length) {
          candidates.push({
            kind: 'list',
            ordered: node.type === 'orderedList',
            items,
          });
        }
        break;
      }
      case 'horizontalRule':
        candidates.push({ kind: 'divider' });
        break;
      case 'lessonCallout': {
        const tone: CalloutTone = isCalloutTone(a.tone) ? a.tone : 'note';
        const title = plainFieldText(asStr(a.title));
        const text = htmlToMarkdown(asStr(a.textHtml));
        if (text || title) {
          candidates.push({
            kind: 'callout',
            tone,
            ...(title ? { title } : {}),
            text: text || title,
          });
        }
        break;
      }
      case 'lessonCode': {
        const code = asStr(a.code);
        if (!code.trim()) break;
        const caption = plainFieldText(asStr(a.caption));
        const id = asStr(a.id).trim();
        const run = asRun(a.run);
        candidates.push({
          kind: 'code',
          ...(id ? { id } : {}),
          lang: asStr(a.lang).trim(),
          code,
          ...(caption ? { caption } : {}),
          ...(run ? { run } : {}),
        });
        break;
      }
      case 'lessonSteps': {
        const raw = Array.isArray(a.steps) ? a.steps : [];
        const steps = raw
          .map((entry) => {
            const o = (entry ?? {}) as Record<string, unknown>;
            const caption = htmlToMarkdown(asStr(o.caption));
            if (!caption) return null;
            const title = plainFieldText(asStr(o.title));
            return title ? { title, caption } : { caption };
          })
          .filter((s): s is { title?: string; caption: string } => s !== null);
        if (steps.length) candidates.push({ kind: 'steps', steps });
        break;
      }
      case 'lessonKeyPoints': {
        const raw = Array.isArray(a.points) ? a.points : [];
        const points = raw.map((p) => htmlToMarkdown(asStr(p))).filter(Boolean);
        if (points.length) candidates.push({ kind: 'keyPoints', points });
        break;
      }
      case 'lessonProblemRef': {
        const itemId = asStr(a.itemId).trim();
        if (!itemId) break;
        const note = plainFieldText(asStr(a.note));
        candidates.push({ kind: 'problemRef', itemId, ...(note ? { note } : {}) });
        break;
      }
      case 'lessonImage': {
        const src = asStr(a.url).trim();
        const caption = plainFieldText(asStr(a.caption));
        const alt = plainFieldText(asStr(a.alt)) || caption;
        candidates.push({
          kind: 'image',
          src,
          ...(alt ? { alt } : {}),
          ...(caption ? { caption } : {}),
          ...(a.withBorder === true ? { withBorder: true } : {}),
          ...(a.withBackground === true ? { withBackground: true } : {}),
          ...(a.stretched === true ? { stretched: true } : {}),
          ...(typeof a.width === 'number' ? { width: a.width } : {}),
          ...(typeof a.height === 'number' ? { height: a.height } : {}),
        });
        break;
      }
      case 'lessonMedia':
        candidates.push({
          kind: 'media',
          mediaType: a.mediaType === 'audio' ? 'audio' : 'video',
          src: asStr(a.src).trim(),
          ...(plainFieldText(asStr(a.caption))
            ? { caption: plainFieldText(asStr(a.caption)) }
            : {}),
        });
        break;
      case 'lessonTable': {
        const rawRows = Array.isArray(a.rows) ? a.rows : [];
        const rows = rawRows
          .filter((row): row is unknown[] => Array.isArray(row))
          .map((row) => row.map((cell) => htmlToMarkdown(asStr(cell))))
          .filter((row) => row.some((cell) => cell.length > 0));
        if (rows.length) {
          candidates.push({
            kind: 'table',
            rows,
            ...(a.withHeadings === true ? { withHeadings: true } : {}),
          });
        }
        break;
      }
      case 'lessonEmbed':
        candidates.push({
          kind: 'embed',
          provider: asStr(a.provider).trim().toLowerCase(),
          source: asStr(a.source).trim(),
          embedUrl: asStr(a.embedUrl).trim(),
          ...(plainFieldText(asStr(a.caption))
            ? { caption: plainFieldText(asStr(a.caption)) }
            : {}),
          ...(typeof a.width === 'number' ? { width: a.width } : {}),
          ...(typeof a.height === 'number' ? { height: a.height } : {}),
        });
        break;
      case 'lessonRaw': {
        const html = sanitizeLessonHtml(asStr(a.html));
        if (html) candidates.push({ kind: 'html', html });
        break;
      }
      default:
        break;
    }
  }
  const normalized = normalizeLessonBodyPayload({ blocks: candidates });
  return normalized ? normalized.blocks : [];
}

export function lessonBodyStringToTiptapDoc(value: string): JSONContent {
  const trimmed = value.trim();
  if (!trimmed) return lessonBlocksToTiptapDoc([]);
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    return lessonBlocksToTiptapDoc(parseLessonBlocks(parsed));
  } catch {
    return lessonBlocksToTiptapDoc([]);
  }
}

export function tiptapDocToLessonBodyString(doc: JSONContent): string {
  const blocks = tiptapDocToLessonBlocks(doc);
  if (!blocks.length) return '';
  return JSON.stringify({ blocks }, null, 2);
}
