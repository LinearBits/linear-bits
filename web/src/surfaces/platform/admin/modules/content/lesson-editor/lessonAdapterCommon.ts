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
import { htmlToMarkdown, markdownToHtml, plainFieldText } from './inlineMarkdown';

/** A structural subset of Editor.js OutputData — enough to map without importing it. */
export type EditorBlock = { type: string; data: Record<string, unknown> };
export type EditorData = { blocks: EditorBlock[] };

export function str(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value == null) return '';
  return String(value);
}

export function bool(value: unknown): boolean {
  return value === true;
}

export function positiveInt(value: unknown): number | undefined {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return Math.round(n);
}

/**
 * `run` is authored outside this console and carried opaquely: anything that is a
 * plain object survives verbatim, so new runner fields cannot be silently dropped.
 */
export function codeRun(value: unknown): LessonCodeRun | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const run = value as LessonCodeRun;
  return Object.keys(run).length ? run : undefined;
}

export function tableRowsFromEditor(content: unknown): string[][] {
  if (!Array.isArray(content)) return [];
  return content
    .map((row) => {
      if (!Array.isArray(row)) return [];
      return row.map((cell) => htmlToMarkdown(str(cell)));
    })
    .filter((row) => row.some((cell) => cell.length > 0));
}

export function tableContentToEditor(rows: string[][]): string[][] {
  return rows.map((row) => row.map((cell) => markdownToHtml(cell)));
}

// ---------------------------------------------------------------------------
// LessonBlock[] -> Editor.js data (for seeding the editor)
// ---------------------------------------------------------------------------

export function listItemsToStrings(items: unknown): string[] {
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

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(str).filter((s) => s.trim().length > 0);
}

const BLOCK_KIND_SET = new Set<string>(LESSON_BLOCK_KINDS);

/**
 * Coerce a loosely-typed JSON block into a well-formed LessonBlock, or null.
 * Used by parseLessonBlocks so malformed payloads never crash the visual editor.
 */
export function coerceLessonBlock(raw: unknown): LessonBlock | null {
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
