/**
 * Lesson block adapters: payload normalization and the first-party BlockEditor bridge.
 */
import { isLessonImageUrl } from '@linearbits/shared/lessons/media';
import { type CalloutTone, type LessonBlock, type LessonStep, isCalloutTone } from './lessonBlocks';
import {
  htmlToMarkdown,
  markdownToHtml,
  plainFieldText,
  plainTextToHtml,
  toPlainText,
} from './inlineMarkdown';
import { BLOCK_TYPES } from '@/components/shared/tiptapBlockCompat';
import { blocksFromJson } from '@/components/shared/tiptapBlockCompat';
import type { Block } from '@/components/shared/tiptapBlockCompat';
import { createBlock } from '@/components/shared/tiptapBlockCompat';
import { bool, codeRun, coerceLessonBlock, parseLessonBlocks, str } from './lessonAdapterCommon';

export { parseLessonBlocks };

function normalizeInlineMarkdownField(text: string): string {
  return htmlToMarkdown(markdownToHtml(text));
}

function normalizeLessonBlock(block: LessonBlock): LessonBlock | null {
  switch (block.kind) {
    case 'prose': {
      const text = normalizeInlineMarkdownField(block.text);
      return text ? { kind: 'prose', text } : null;
    }
    case 'callout': {
      const text = normalizeInlineMarkdownField(block.text);
      const title = block.title ? plainFieldText(block.title) : '';
      if (!text && !title) return null;
      return { kind: 'callout', tone: block.tone, ...(title ? { title } : {}), text };
    }
    case 'list': {
      const items = block.items.map(normalizeInlineMarkdownField).filter((item) => item.length > 0);
      return items.length ? { kind: 'list', ordered: block.ordered === true, items } : null;
    }
    case 'steps': {
      const steps = block.steps
        .map((step): LessonStep | null => {
          const caption = normalizeInlineMarkdownField(step.caption);
          if (!caption) return null;
          const title = step.title ? plainFieldText(step.title) : '';
          return title ? { title, caption } : { caption };
        })
        .filter((step): step is LessonStep => step !== null);
      return steps.length ? { kind: 'steps', steps } : null;
    }
    case 'keyPoints': {
      const points = block.points
        .map(normalizeInlineMarkdownField)
        .filter((point) => point.length > 0);
      return points.length ? { kind: 'keyPoints', points } : null;
    }
    case 'table': {
      const rows = block.rows
        .map((row) => row.map(normalizeInlineMarkdownField))
        .filter((row) => row.some((cell) => cell.length > 0));
      return rows.length
        ? { kind: 'table', rows, ...(block.withHeadings ? { withHeadings: true } : {}) }
        : null;
    }
    default:
      return block;
  }
}

/**
 * Normalize a lesson_body JSON payload through the same safety gates as the visual
 * editor (https images, allowlisted embeds, sanitized HTML, canonical inline markdown).
 * Used on save so JSON mode cannot bypass adapter sanitization.
 */
export function normalizeLessonBodyPayload(parsed: unknown): { blocks: LessonBlock[] } | null {
  try {
    const rough = parseLessonBlocks(parsed);
    if (!rough.length) return null;
    const blocks = rough
      .map(normalizeLessonBlock)
      .filter((block): block is LessonBlock => block !== null);
    if (!blocks.length) return null;
    return { blocks };
  } catch {
    return null;
  }
}

export const LESSON_BLOCK_EDITOR_TYPES: readonly string[] = [
  BLOCK_TYPES.PARAGRAPH,
  BLOCK_TYPES.HEADING_2,
  BLOCK_TYPES.HEADING_3,
  BLOCK_TYPES.BULLET_LIST,
  BLOCK_TYPES.NUMBERED_LIST,
  BLOCK_TYPES.CHECK_LIST,
  BLOCK_TYPES.CALLOUT,
  BLOCK_TYPES.CODE,
  BLOCK_TYPES.DIVIDER,
  BLOCK_TYPES.IMAGE,
];

export function lessonBlocksToBlockEditor(blocks: readonly LessonBlock[]): Block[] {
  const out: Block[] = [];
  for (const block of blocks) {
    switch (block.kind) {
      case 'heading':
        out.push(
          createBlock(
            block.level === 3 ? BLOCK_TYPES.HEADING_3 : BLOCK_TYPES.HEADING_2,
            plainTextToHtml(block.text),
          ),
        );
        break;
      case 'prose':
        out.push(createBlock(BLOCK_TYPES.PARAGRAPH, markdownToHtml(block.text)));
        break;
      case 'callout':
        out.push(
          createBlock(BLOCK_TYPES.CALLOUT, markdownToHtml(block.text), {
            type: block.tone === 'warn' ? 'warning' : block.tone === 'remember' ? 'info' : 'note',
            lessonTone: block.tone,
            calloutTitle: block.title ?? '',
          }),
        );
        break;
      case 'code':
        out.push(
          createBlock(BLOCK_TYPES.CODE, plainTextToHtml(block.code), {
            language: block.lang || 'javascript',
            caption: block.caption ?? '',
            ...(block.id ? { lessonId: block.id } : {}),
            ...(block.run ? { lessonRun: block.run } : {}),
          }),
        );
        break;
      case 'list': {
        const listType = block.ordered ? BLOCK_TYPES.NUMBERED_LIST : BLOCK_TYPES.BULLET_LIST;
        for (const item of block.items) {
          out.push(createBlock(listType, markdownToHtml(item)));
        }
        break;
      }
      case 'keyPoints':
        for (const point of block.points) {
          out.push(
            createBlock(BLOCK_TYPES.CHECK_LIST, markdownToHtml(point), {
              lessonKind: 'keyPoints',
            }),
          );
        }
        break;
      case 'divider':
        out.push(createBlock(BLOCK_TYPES.DIVIDER, ''));
        break;
      case 'image':
        out.push(
          createBlock(BLOCK_TYPES.IMAGE, plainTextToHtml(block.caption ?? block.alt ?? ''), {
            url: block.src,
            withBorder: block.withBorder,
            withBackground: block.withBackground,
            stretched: block.stretched,
          }),
        );
        break;
      default:
        out.push(
          createBlock(BLOCK_TYPES.CALLOUT, plainTextToHtml(`[${block.kind} block]`), {
            type: 'note',
            preservedLessonBlock: block,
          }),
        );
        break;
    }
  }
  return out.length > 0 ? out : [createBlock(BLOCK_TYPES.PARAGRAPH, '')];
}

export function blockEditorToLessonBlocks(editorBlocks: readonly Block[]): LessonBlock[] {
  const out: LessonBlock[] = [];
  for (let i = 0; i < editorBlocks.length; i++) {
    const block = editorBlocks[i]!;
    if (block.props?.preservedLessonBlock) {
      const coerced = coerceLessonBlock(block.props.preservedLessonBlock);
      if (coerced) {
        out.push(coerced);
        continue;
      }
    }
    const type = block.type;
    if (type === BLOCK_TYPES.HEADING_1 || type === BLOCK_TYPES.HEADING_2) {
      const text = toPlainText(str(block.content));
      if (text) out.push({ kind: 'heading', level: 2, text });
      continue;
    }
    if (type === BLOCK_TYPES.HEADING_3) {
      const text = toPlainText(str(block.content));
      if (text) out.push({ kind: 'heading', level: 3, text });
      continue;
    }
    if (type === BLOCK_TYPES.BULLET_LIST || type === BLOCK_TYPES.NUMBERED_LIST) {
      const ordered = type === BLOCK_TYPES.NUMBERED_LIST;
      const items: string[] = [];
      while (i < editorBlocks.length && editorBlocks[i]!.type === type) {
        const text = htmlToMarkdown(str(editorBlocks[i]!.content));
        if (text) items.push(text);
        i++;
      }
      i--;
      if (items.length > 0) out.push({ kind: 'list', ordered, items });
      continue;
    }
    if (type === BLOCK_TYPES.CHECK_LIST) {
      const points: string[] = [];
      while (i < editorBlocks.length && editorBlocks[i]!.type === BLOCK_TYPES.CHECK_LIST) {
        const text = htmlToMarkdown(str(editorBlocks[i]!.content));
        if (text) points.push(text);
        i++;
      }
      i--;
      if (points.length > 0) out.push({ kind: 'keyPoints', points });
      continue;
    }
    if (type === BLOCK_TYPES.CALLOUT || type === BLOCK_TYPES.QUOTE) {
      const text = htmlToMarkdown(str(block.content));
      const title = plainFieldText(
        str(block.props?.calloutTitle ?? (type === BLOCK_TYPES.QUOTE ? 'Quote' : '')),
      );
      if (!text && !title) continue;
      const rawTone = block.props?.lessonTone;
      const calloutType = str(block.props?.type);
      const tone: CalloutTone = isCalloutTone(rawTone)
        ? rawTone
        : calloutType === 'warning' || calloutType === 'error'
          ? 'warn'
          : calloutType === 'info' || calloutType === 'success'
            ? 'remember'
            : 'note';
      out.push({
        kind: 'callout',
        tone,
        ...(title ? { title } : {}),
        text: text || title,
      });
      continue;
    }
    if (type === BLOCK_TYPES.CODE) {
      const code = str(block.content)
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/g, ' ')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&');
      if (!code.trim()) continue;
      const caption = plainFieldText(str(block.props?.caption));
      const id = str(block.props?.lessonId).trim();
      const run = codeRun(block.props?.lessonRun);
      out.push({
        kind: 'code',
        ...(id ? { id } : {}),
        lang: str(block.props?.language || 'javascript'),
        code,
        ...(caption ? { caption } : {}),
        ...(run ? { run } : {}),
      });
      continue;
    }
    if (type === BLOCK_TYPES.DIVIDER) {
      out.push({ kind: 'divider' });
      continue;
    }
    if (type === BLOCK_TYPES.IMAGE) {
      const src = str(block.props?.url).trim();
      if (!isLessonImageUrl(src)) continue;
      const caption = toPlainText(str(block.content));
      out.push({
        kind: 'image',
        src,
        ...(caption ? { alt: caption, caption } : {}),
        ...(bool(block.props?.withBorder) ? { withBorder: true } : {}),
        ...(bool(block.props?.withBackground) ? { withBackground: true } : {}),
        ...(bool(block.props?.stretched) ? { stretched: true } : {}),
      });
      continue;
    }
    const prose = htmlToMarkdown(str(block.content));
    if (prose) {
      out.push({ kind: 'prose', text: prose });
    }
  }
  return out;
}

export function lessonBodyToBlockEditorJson(lessonBody: string): string {
  const trimmed = lessonBody.trim();
  if (!trimmed) return JSON.stringify(lessonBlocksToBlockEditor([]));
  try {
    const parsed = JSON.parse(trimmed) as unknown;
    return JSON.stringify(lessonBlocksToBlockEditor(parseLessonBlocks(parsed)));
  } catch {
    return JSON.stringify(lessonBlocksToBlockEditor([]));
  }
}

export function blockEditorJsonToLessonBody(editorJson: string): string {
  const blocks = blockEditorToLessonBlocks(blocksFromJson(editorJson));
  if (blocks.length === 0) return '';
  return JSON.stringify({ blocks }, null, 2);
}
