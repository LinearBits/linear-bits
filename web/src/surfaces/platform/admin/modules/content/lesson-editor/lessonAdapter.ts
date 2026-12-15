/**
 * The heart of the "Editor.js as UI, LessonBlock[] as storage" contract from the plan.
 *
 * Editor.js emits its own `{ type, data }` blocks; we never persist those. Instead we
 * map to/from the existing LessonBlock union so `items.lesson_body` and the learning
 * renderer (LessonSurface) stay byte-compatible with hand-authored lessons.
 */
import {
  isHttpsUrl,
  isLessonImageUrl,
  isLessonMediaUrl,
  isLessonEmbedProvider,
  isSafeEmbedUrl,
  sanitizeLessonHtml,
} from '@linearbits/shared/lessons/media';
import {
  type CalloutTone,
  type LessonBlock,
  type LessonCodeRun,
  type LessonStep,
  LESSON_BLOCK_KINDS,
  isCalloutTone,
} from './lessonBlocks';
import {
  htmlToMarkdown,
  markdownToHtml,
  plainFieldText,
  plainTextToHtml,
  toPlainText,
} from './inlineMarkdown';
import { BLOCK_TYPES } from '@linearbits/block-editor/constants';
import { blocksFromJson } from '@linearbits/block-editor/serialize';
import type { Block } from '@linearbits/block-editor/types';
import { createBlock } from '@linearbits/block-editor/utils';

/** A structural subset of Editor.js OutputData — enough to map without importing it. */
type EditorBlock = { type: string; data: Record<string, unknown> };
export type EditorData = { blocks: EditorBlock[] };

function str(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value == null) return '';
  return String(value);
}

function bool(value: unknown): boolean {
  return value === true;
}

function positiveInt(value: unknown): number | undefined {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.round(n);
}

/**
 * `run` is authored outside this console and carried opaquely: anything that is a
 * plain object survives verbatim, so new runner fields cannot be silently dropped.
 */
function codeRun(value: unknown): LessonCodeRun | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const run = value as LessonCodeRun;
  return Object.keys(run).length ? run : undefined;
}

function tableRowsFromEditor(content: unknown): string[][] {
  if (!Array.isArray(content)) return [];
  return content
    .map((row) => {
      if (!Array.isArray(row)) return [];
      return row.map((cell) => htmlToMarkdown(str(cell)));
    })
    .filter((row) => row.some((cell) => cell.length > 0));
}

function tableContentToEditor(rows: string[][]): string[][] {
  return rows.map((row) => row.map((cell) => markdownToHtml(cell)));
}

// ---------------------------------------------------------------------------
// LessonBlock[] -> Editor.js data (for seeding the editor)
// ---------------------------------------------------------------------------

export function lessonBlocksToEditorData(blocks: LessonBlock[]): EditorData {
  const out: EditorBlock[] = [];
  for (const block of blocks) {
    switch (block.kind) {
      case 'heading':
        out.push({
          type: 'header',
          data: { text: plainTextToHtml(block.text), level: block.level === 3 ? 3 : 2 },
        });
        break;
      case 'prose':
        out.push({ type: 'paragraph', data: { text: markdownToHtml(block.text) } });
        break;
      case 'callout':
        out.push({
          type: 'callout',
          data: { tone: block.tone, title: block.title ?? '', text: markdownToHtml(block.text) },
        });
        break;
      case 'code':
        out.push({
          type: 'code',
          data: {
            lang: block.lang ?? '',
            code: block.code ?? '',
            caption: block.caption ?? '',
            ...(block.id ? { id: block.id } : {}),
            ...(block.run ? { run: block.run } : {}),
          },
        });
        break;
      case 'list': {
        const items = Array.isArray(block.items) ? block.items : [];
        if (!items.length) break;
        out.push({
          type: 'list',
          data: {
            style: block.ordered ? 'ordered' : 'unordered',
            items: items.map(markdownToHtml),
          },
        });
        break;
      }
      case 'steps': {
        const steps = Array.isArray(block.steps) ? block.steps : [];
        if (!steps.length) break;
        out.push({
          type: 'steps',
          data: {
            steps: steps.map((s) => ({
              title: s.title ?? '',
              caption: markdownToHtml(s.caption),
            })),
          },
        });
        break;
      }
      case 'keyPoints': {
        const points = Array.isArray(block.points) ? block.points : [];
        if (!points.length) break;
        out.push({ type: 'keyPoints', data: { points: points.map(markdownToHtml) } });
        break;
      }
      case 'problemRef':
        out.push({ type: 'problemRef', data: { itemId: block.itemId, note: block.note ?? '' } });
        break;
      case 'divider':
        out.push({ type: 'delimiter', data: {} });
        break;
      case 'image':
        out.push({
          type: 'image',
          data: {
            url: block.src,
            caption: plainTextToHtml(block.caption ?? block.alt ?? ''),
            ...(block.alt && block.alt !== block.caption ? { alt: block.alt } : {}),
            withBorder: Boolean(block.withBorder),
            withBackground: Boolean(block.withBackground),
            stretched: Boolean(block.stretched),
            ...(block.width != null ? { width: block.width } : {}),
            ...(block.height != null ? { height: block.height } : {}),
          },
        });
        break;
      case 'media':
        out.push({
          type: 'media',
          data: { mediaType: block.mediaType, src: block.src, caption: block.caption ?? '' },
        });
        break;
      case 'table':
        out.push({
          type: 'table',
          data: {
            withHeadings: Boolean(block.withHeadings),
            content: tableContentToEditor(block.rows),
          },
        });
        break;
      case 'embed':
        out.push({
          type: 'embed',
          data: {
            service: block.provider,
            source: block.source,
            embed: block.embedUrl,
            caption: plainTextToHtml(block.caption ?? ''),
            ...(block.width != null ? { width: block.width } : {}),
            ...(block.height != null ? { height: block.height } : {}),
          },
        });
        break;
      case 'html':
        out.push({ type: 'raw', data: { html: block.html } });
        break;
    }
  }
  return { blocks: out };
}

// ---------------------------------------------------------------------------
// Editor.js data -> LessonBlock[] (for saving)
// ---------------------------------------------------------------------------

function listItemsToStrings(items: unknown): string[] {
  if (!Array.isArray(items)) return [];
  return items
    .map((item) => {
      if (typeof item === 'string') return htmlToMarkdown(item);
      // Defensive: @editorjs/list v2 nests items as { content, items }.
      if (item && typeof item === 'object' && 'content' in item) {
        return htmlToMarkdown(str((item as { content: unknown }).content));
      }
      return '';
    })
    .filter((text) => text.length > 0);
}

export function editorDataToLessonBlocks(data: EditorData): LessonBlock[] {
  const out: LessonBlock[] = [];
  for (const block of data.blocks ?? []) {
    const d = block.data ?? {};
    switch (block.type) {
      case 'header': {
        const text = toPlainText(str(d.text));
        if (!text) break;
        out.push({ kind: 'heading', level: Number(d.level) === 3 ? 3 : 2, text });
        break;
      }
      case 'paragraph': {
        const text = htmlToMarkdown(str(d.text));
        if (text) out.push({ kind: 'prose', text });
        break;
      }
      case 'callout': {
        const text = htmlToMarkdown(str(d.text));
        const title = plainFieldText(str(d.title));
        if (!text && !title) break;
        const tone: CalloutTone = isCalloutTone(d.tone) ? d.tone : 'note';
        out.push({ kind: 'callout', tone, ...(title ? { title } : {}), text });
        break;
      }
      case 'code': {
        const code = str(d.code);
        if (!code.trim()) break;
        const caption = plainFieldText(str(d.caption));
        const id = str(d.id).trim();
        const run = codeRun(d.run);
        out.push({
          kind: 'code',
          ...(id ? { id } : {}),
          lang: str(d.lang),
          code,
          ...(caption ? { caption } : {}),
          ...(run ? { run } : {}),
        });
        break;
      }
      case 'list': {
        const items = listItemsToStrings(d.items);
        if (!items.length) break;
        out.push({ kind: 'list', ordered: str(d.style) === 'ordered', items });
        break;
      }
      case 'checklist': {
        // Preserve checked state as markdown task markers (LessonBlock has no checklist kind).
        const items = (
          Array.isArray(d.items)
            ? d.items.map((item) => {
                if (item && typeof item === 'object') {
                  const o = item as { text?: unknown; checked?: unknown };
                  const text = htmlToMarkdown(str(o.text));
                  if (!text) return '';
                  return `${o.checked === true ? '[x]' : '[ ]'} ${text}`;
                }
                return htmlToMarkdown(str(item));
              })
            : []
        ).filter((text) => text.length > 0);
        if (items.length) out.push({ kind: 'list', ordered: false, items });
        break;
      }
      case 'quote': {
        // LessonBlock has no quote kind — keep as a callout titled "Quote" (or caption).
        const text = htmlToMarkdown(str(d.text));
        const caption = toPlainText(str(d.caption));
        if (!text && !caption) break;
        out.push({
          kind: 'callout',
          tone: 'note',
          title: caption || 'Quote',
          text: text || caption,
        });
        break;
      }
      case 'delimiter': {
        out.push({ kind: 'divider' });
        break;
      }
      case 'steps': {
        const raw = Array.isArray(d.steps) ? d.steps : [];
        const steps: LessonStep[] = [];
        for (const entry of raw) {
          const o = (entry ?? {}) as Record<string, unknown>;
          const caption = htmlToMarkdown(str(o.caption));
          if (!caption) continue;
          const title = plainFieldText(str(o.title));
          steps.push(title ? { title, caption } : { caption });
        }
        if (steps.length) out.push({ kind: 'steps', steps });
        break;
      }
      case 'keyPoints': {
        const raw = Array.isArray(d.points) ? d.points : [];
        const points = raw.map((p) => htmlToMarkdown(str(p))).filter((p) => p.length > 0);
        if (points.length) out.push({ kind: 'keyPoints', points });
        break;
      }
      case 'problemRef': {
        const itemId = str(d.itemId).trim();
        if (!itemId) break;
        const note = plainFieldText(str(d.note));
        out.push({ kind: 'problemRef', itemId, ...(note ? { note } : {}) });
        break;
      }
      case 'image': {
        const src = str(d.url).trim();
        if (!isLessonImageUrl(src)) break;
        const caption = toPlainText(str(d.caption));
        const alt = plainFieldText(str(d.alt)) || caption;
        const width = positiveInt(d.width);
        const height = positiveInt(d.height);
        out.push({
          kind: 'image',
          src,
          ...(alt ? { alt } : {}),
          ...(caption ? { caption } : {}),
          ...(bool(d.withBorder) ? { withBorder: true } : {}),
          ...(bool(d.withBackground) ? { withBackground: true } : {}),
          ...(bool(d.stretched) ? { stretched: true } : {}),
          ...(width != null ? { width } : {}),
          ...(height != null ? { height } : {}),
        });
        break;
      }
      case 'media': {
        const src = str(d.src).trim();
        if (!isLessonMediaUrl(src)) break;
        if (d.mediaType !== 'video' && d.mediaType !== 'audio') break;
        const caption = plainFieldText(str(d.caption));
        out.push({ kind: 'media', mediaType: d.mediaType, src, ...(caption ? { caption } : {}) });
        break;
      }
      case 'table': {
        const rows = tableRowsFromEditor(d.content);
        if (!rows.length) break;
        out.push({
          kind: 'table',
          rows,
          ...(bool(d.withHeadings) ? { withHeadings: true } : {}),
        });
        break;
      }
      case 'embed': {
        const provider = str(d.service).trim().toLowerCase();
        const source = str(d.source).trim();
        const embedUrl = str(d.embed).trim();
        if (!isLessonEmbedProvider(provider)) break;
        if (!isHttpsUrl(source) || !isSafeEmbedUrl(embedUrl, provider)) break;
        const caption = toPlainText(str(d.caption));
        const width = positiveInt(d.width);
        const height = positiveInt(d.height);
        out.push({
          kind: 'embed',
          provider,
          source,
          embedUrl,
          ...(caption ? { caption } : {}),
          ...(width != null ? { width } : {}),
          ...(height != null ? { height } : {}),
        });
        break;
      }
      case 'raw': {
        const html = sanitizeLessonHtml(str(d.html));
        if (!html) break;
        out.push({ kind: 'html', html });
        break;
      }
      default: {
        // Unknown Editor.js tools: keep readable prose rather than silently dropping.
        const fallback = htmlToMarkdown(str(d.text ?? d.content ?? d.code ?? ''));
        if (fallback) {
          out.push({
            kind: 'prose',
            text: `*[Unsupported block: ${block.type}]*\n\n${fallback}`,
          });
        }
        break;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// lesson_body string <-> Editor.js data (what ContentModule stores in itemDraft)
// ---------------------------------------------------------------------------

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(str).filter((s) => s.trim().length > 0);
}

const BLOCK_KIND_SET = new Set<string>(LESSON_BLOCK_KINDS);

/**
 * Coerce a loosely-typed JSON block into a well-formed LessonBlock, or null.
 * Used by parseLessonBlocks so malformed payloads never crash the visual editor.
 */
function coerceLessonBlock(raw: unknown): LessonBlock | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  const kind = b.kind;
  if (typeof kind !== 'string' || !BLOCK_KIND_SET.has(kind)) return null;

  switch (kind) {
    case 'heading': {
      const text = plainFieldText(str(b.text));
      if (!text) return null;
      return { kind: 'heading', level: Number(b.level) === 3 ? 3 : 2, text };
    }
    case 'prose': {
      const text = str(b.text).trim();
      return text ? { kind: 'prose', text } : null;
    }
    case 'callout': {
      const text = str(b.text);
      const title = plainFieldText(str(b.title));
      if (!text.trim() && !title) return null;
      const tone: CalloutTone = isCalloutTone(b.tone) ? b.tone : 'note';
      return { kind: 'callout', tone, ...(title ? { title } : {}), text };
    }
    case 'code': {
      const code = str(b.code);
      if (!code.trim()) return null;
      const caption = plainFieldText(str(b.caption));
      const id = str(b.id).trim();
      const run = codeRun(b.run);
      return {
        kind: 'code',
        ...(id ? { id } : {}),
        lang: str(b.lang),
        code,
        ...(caption ? { caption } : {}),
        ...(run ? { run } : {}),
      };
    }
    case 'list': {
      const items = asStringList(b.items);
      return items.length ? { kind: 'list', ordered: b.ordered === true, items } : null;
    }
    case 'steps': {
      if (!Array.isArray(b.steps)) return null;
      const steps: LessonStep[] = [];
      for (const entry of b.steps) {
        if (!entry || typeof entry !== 'object') continue;
        const o = entry as Record<string, unknown>;
        const caption = str(o.caption).trim();
        if (!caption) continue;
        const title = plainFieldText(str(o.title));
        steps.push(title ? { title, caption } : { caption });
      }
      return steps.length ? { kind: 'steps', steps } : null;
    }
    case 'keyPoints': {
      const points = asStringList(b.points);
      return points.length ? { kind: 'keyPoints', points } : null;
    }
    case 'problemRef': {
      const itemId = str(b.itemId).trim();
      if (!itemId) return null;
      const note = plainFieldText(str(b.note));
      return { kind: 'problemRef', itemId, ...(note ? { note } : {}) };
    }
    case 'divider':
      return { kind: 'divider' };
    case 'image': {
      const src = str(b.src).trim();
      if (!isLessonImageUrl(src)) return null;
      const caption = plainFieldText(str(b.caption));
      const alt = plainFieldText(str(b.alt)) || caption;
      const width = positiveInt(b.width);
      const height = positiveInt(b.height);
      return {
        kind: 'image',
        src,
        ...(alt ? { alt } : {}),
        ...(caption ? { caption } : {}),
        ...(b.withBorder === true ? { withBorder: true } : {}),
        ...(b.withBackground === true ? { withBackground: true } : {}),
        ...(b.stretched === true ? { stretched: true } : {}),
        ...(width != null ? { width } : {}),
        ...(height != null ? { height } : {}),
      };
    }
    case 'media': {
      const src = str(b.src).trim();
      if (!isLessonMediaUrl(src)) return null;
      if (b.mediaType !== 'video' && b.mediaType !== 'audio') return null;
      const caption = plainFieldText(str(b.caption));
      return { kind: 'media', mediaType: b.mediaType, src, ...(caption ? { caption } : {}) };
    }
    case 'table': {
      if (!Array.isArray(b.rows)) return null;
      const rows = b.rows
        .filter((row): row is unknown[] => Array.isArray(row))
        .map((row) => row.map((cell) => str(cell)));
      if (!rows.length) return null;
      return {
        kind: 'table',
        rows,
        ...(b.withHeadings === true ? { withHeadings: true } : {}),
      };
    }
    case 'embed': {
      const provider = str(b.provider).trim().toLowerCase();
      const source = str(b.source).trim();
      const embedUrl = str(b.embedUrl).trim();
      if (!isLessonEmbedProvider(provider)) return null;
      if (!isHttpsUrl(source) || !isSafeEmbedUrl(embedUrl, provider)) return null;
      const caption = plainFieldText(str(b.caption));
      const width = positiveInt(b.width);
      const height = positiveInt(b.height);
      return {
        kind: 'embed',
        provider,
        source,
        embedUrl,
        ...(caption ? { caption } : {}),
        ...(width != null ? { width } : {}),
        ...(height != null ? { height } : {}),
      };
    }
    case 'html': {
      const html = sanitizeLessonHtml(str(b.html));
      return html ? { kind: 'html', html } : null;
    }
    default:
      return null;
  }
}

/** Lenient parse mirroring linear-learn's lessonFromBody: `{ blocks: [...] }` or a bare array. */
export function parseLessonBlocks(body: unknown): LessonBlock[] {
  let raw: unknown;
  if (Array.isArray(body)) raw = body;
  else if (body && typeof body === 'object' && 'blocks' in body)
    raw = (body as { blocks: unknown }).blocks;
  else return [];
  if (!Array.isArray(raw)) return [];

  const blocks: LessonBlock[] = [];
  for (const b of raw) {
    const coerced = coerceLessonBlock(b);
    if (coerced) blocks.push(coerced);
  }
  return blocks;
}

export function lessonBodyStringToEditorData(value: string): EditorData {
  const trimmed = value.trim();
  if (!trimmed) return { blocks: [] };
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { blocks: [] };
  }
  return lessonBlocksToEditorData(parseLessonBlocks(parsed));
}

/** Serialize back to the `{ blocks: [...] }` string ContentModule already persists. */
export function editorDataToLessonBodyString(data: EditorData): string {
  const blocks = editorDataToLessonBlocks(data);
  if (!blocks.length) return '';
  return JSON.stringify({ blocks }, null, 2);
}

/**
 * Normalize a lesson_body JSON payload through the same safety gates as the visual
 * editor (https images, allowlisted embeds, sanitized HTML). Used on save so JSON
 * mode cannot bypass the adapter.
 */
export function normalizeLessonBodyPayload(parsed: unknown): { blocks: LessonBlock[] } | null {
  try {
    const rough = parseLessonBlocks(parsed);
    if (!rough.length) return null;
    const blocks = editorDataToLessonBlocks(lessonBlocksToEditorData(rough));
    if (!blocks.length) return null;
    return { blocks };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// LessonBlock[] <-> First-party BlockEditor (Block[])
// ---------------------------------------------------------------------------

/**
 * The editor blocks `blockEditorToLessonBlocks` saves and reloads as themselves.
 * The lesson block editors offer only these: anything else is dropped or
 * changes type on save.
 */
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
