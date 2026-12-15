import type { LessonBlock, LessonCodeRun, LessonDef } from './lessons/types';
import {
  isHttpsUrl,
  isLessonImageUrl,
  isLessonMediaUrl,
  isLessonEmbedProvider,
  isSafeEmbedUrl,
  sanitizeLessonHtml,
} from '@linearbits/shared/lessons/media';

const BLOCK_KINDS = new Set([
  'heading',
  'prose',
  'callout',
  'code',
  'list',
  'steps',
  'keyPoints',
  'problemRef',
  'divider',
  'image',
  'media',
  'table',
  'embed',
  'html',
]);

function str(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value == null) return '';
  return String(value);
}

function asStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map(str).filter((s) => s.trim().length > 0);
}

function coerceCodeRun(raw: unknown): LessonCodeRun | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const value = raw as Record<string, unknown>;
  return {
    ...(typeof value.stdin === 'string' ? { stdin: value.stdin } : {}),
    ...(typeof value.expectedStdout === 'string' ? { expectedStdout: value.expectedStdout } : {}),
    ...(typeof value.challenge === 'string' && value.challenge.trim()
      ? { challenge: value.challenge.trim() }
      : {}),
  };
}

function positiveDimension(value: unknown): number | undefined {
  // Finite only: `Infinity > 0` holds, and an infinite width breaks layout.
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(value);
  return rounded > 0 ? rounded : undefined;
}

function dimensions(b: Record<string, unknown>): { width?: number; height?: number } {
  const width = positiveDimension(b.width);
  const height = positiveDimension(b.height);
  return {
    ...(width !== undefined ? { width } : {}),
    ...(height !== undefined ? { height } : {}),
  };
}

/** Drop malformed or unsafe blocks so LessonSurface never crashes on `.map`. */
function coerceBlock(raw: unknown): LessonBlock | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Record<string, unknown>;
  const kind = b.kind;
  if (typeof kind !== 'string' || !BLOCK_KINDS.has(kind)) return null;

  switch (kind) {
    case 'heading': {
      const text = str(b.text).trim();
      if (!text) return null;
      return { kind: 'heading', level: Number(b.level) === 3 ? 3 : 2, text };
    }
    case 'prose': {
      const text = str(b.text).trim();
      return text ? { kind: 'prose', text } : null;
    }
    case 'callout': {
      const text = str(b.text);
      const title = str(b.title).trim();
      if (!text.trim() && !title) return null;
      const tone =
        b.tone === 'note' || b.tone === 'remember' || b.tone === 'warn' ? b.tone : 'note';
      return { kind: 'callout', tone, ...(title ? { title } : {}), text };
    }
    case 'code': {
      const code = str(b.code);
      if (!code.trim()) return null;
      const id = typeof b.id === 'string' ? b.id.trim() : '';
      const caption = str(b.caption).trim();
      const run = coerceCodeRun(b.run);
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
      const steps: Array<{ title?: string; caption: string }> = [];
      for (const entry of b.steps) {
        if (!entry || typeof entry !== 'object') continue;
        const o = entry as Record<string, unknown>;
        const caption = str(o.caption).trim();
        if (!caption) continue;
        const title = str(o.title).trim();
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
      const note = str(b.note).trim();
      return { kind: 'problemRef', itemId, ...(note ? { note } : {}) };
    }
    case 'divider':
      return { kind: 'divider' };
    case 'image': {
      const src = str(b.src).trim();
      if (!isLessonImageUrl(src)) return null;
      const caption = str(b.caption).trim();
      const alt = str(b.alt).trim() || caption;
      return {
        kind: 'image',
        src,
        ...(alt ? { alt } : {}),
        ...(caption ? { caption } : {}),
        ...(b.withBorder === true ? { withBorder: true } : {}),
        ...(b.withBackground === true ? { withBackground: true } : {}),
        ...(b.stretched === true ? { stretched: true } : {}),
        ...dimensions(b),
      };
    }
    case 'media': {
      const src = str(b.src).trim();
      if (!isLessonMediaUrl(src)) return null;
      if (b.mediaType !== 'video' && b.mediaType !== 'audio') return null;
      const caption = str(b.caption).trim();
      return { kind: 'media', mediaType: b.mediaType, src, ...(caption ? { caption } : {}) };
    }
    case 'table': {
      if (!Array.isArray(b.rows) || b.rows.length === 0) return null;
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
      const caption = str(b.caption).trim();
      return {
        kind: 'embed',
        provider,
        source,
        embedUrl,
        ...(caption ? { caption } : {}),
        ...dimensions(b),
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

/**
 * Parse `items.lesson_body` JSON into a LessonDef.
 * Accepts either `{ blocks: [...] }` or a bare blocks array.
 * Returns null when the payload is missing or malformed.
 */
export function lessonFromBody(
  id: string,
  title: string,
  summary: string | undefined,
  estimatedMinutes: number | undefined,
  body: unknown,
): LessonDef | null {
  if (body == null) return null;
  let blocksRaw: unknown;
  if (Array.isArray(body)) {
    blocksRaw = body;
  } else if (typeof body === 'object' && body !== null && 'blocks' in body) {
    blocksRaw = (body as { blocks: unknown }).blocks;
  } else {
    return null;
  }
  if (!Array.isArray(blocksRaw) || blocksRaw.length === 0) return null;
  const blocks: LessonBlock[] = [];
  for (const b of blocksRaw) {
    const coerced = coerceBlock(b);
    if (coerced) blocks.push(coerced);
  }
  if (!blocks.length) return null;
  const rawTags = Array.isArray(body) ? undefined : (body as { tags?: unknown }).tags;
  const tags = Array.isArray(rawTags)
    ? rawTags.filter((tag): tag is string => typeof tag === 'string' && tag.trim().length > 0)
    : [];
  return {
    id,
    title,
    ...(summary ? { summary } : {}),
    ...(estimatedMinutes != null ? { estimatedMinutes } : {}),
    ...(tags.length ? { tags } : {}),
    blocks,
  };
}
