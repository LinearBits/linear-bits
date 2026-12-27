/**
 * Pure inline HTML <-> span and slug helpers shared by `articleDocFormat.ts`
 * (and plain Node via `--experimental-strip-types`). Imports types only.
 */
import type { InlineSpan } from './types';

// Kept local because this module runs in plain Node (--experimental-strip-types) without path aliases.
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const NAMED_ENTITIES = new Map(
  Object.entries({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }),
);

/** One pass, so `&amp;lt;` is the text `&lt;` rather than `<`. */
function decodeHtmlEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, body: string) => {
    if (body.startsWith('#')) {
      const code = /^#x/i.test(body) ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      return Number.isInteger(code) && code > 0 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : entity;
    }
    return NAMED_ENTITIES.get(body.toLowerCase()) ?? entity;
  });
}

export function htmlToPlainText(html: string): string {
  return decodeHtmlEntities(
    (html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div)>/gi, '\n')
      .replace(/<[^>]*>/g, ''),
  )
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function spansToHtml(spans: readonly InlineSpan[]): string {
  return spans
    .map((span) => {
      const text = escapeHtml(span.text);
      if (span.kind === 'strong') return `<strong>${text}</strong>`;
      if (span.kind === 'em') return `<em>${text}</em>`;
      if (span.kind === 'code') return `<code>${text}</code>`;
      if (span.kind === 'link') return `<a href="${escapeHtml(span.href)}">${text}</a>`;
      return text;
    })
    .join('');
}

type Mark = 'strong' | 'em' | 'code';

/** Allows only http(s), mailto, or same-origin relative/hash links in article spans. */
function safeInlineHref(raw: string): string | null {
  const href = raw.trim();
  // eslint-disable-next-line no-control-regex
  if (!href || /[\u0000-\u001f\u007f]/.test(href)) return null;
  if (href.startsWith('#') || (href.startsWith('/') && !/^\/[/\\]/.test(href))) return href;
  if (/^mailto:/i.test(href)) return href.length > 7 ? href : null;
  try {
    const { protocol } = new URL(href);
    return protocol === 'http:' || protocol === 'https:' ? href : null;
  } catch {
    return null;
  }
}

/**
 * Inline HTML from a contenteditable, read as the four span kinds the reader
 * renders. Nested marks keep the innermost one; any other tag is dropped and
 * its text kept, so nothing a browser pastes can reach the page as markup.
 */
export function htmlToSpans(html: string): InlineSpan[] {
  const source = (html || '').replace(/<br\s*\/?>/gi, '\n');
  const spans: InlineSpan[] = [];
  const marks: Mark[] = [];
  let href: string | null = null;
  const push = (raw: string) => {
    const text = decodeHtmlEntities(raw);
    if (!text) return;
    const mark = marks[marks.length - 1];
    const next: InlineSpan = href
      ? { kind: 'link', text, href }
      : mark
        ? { kind: mark, text }
        : { kind: 'text', text };
    const last = spans[spans.length - 1];
    if (
      last &&
      last.kind === next.kind &&
      (last.kind !== 'link' || (next.kind === 'link' && last.href === next.href))
    ) {
      spans[spans.length - 1] = { ...last, text: last.text + text } as InlineSpan;
    } else {
      spans.push(next);
    }
  };
  const tagRe = /<\/?([a-z0-9]+)([^>]*)>/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = tagRe.exec(source)) !== null) {
    push(source.slice(lastIndex, match.index));
    lastIndex = match.index + match[0].length;
    const closing = match[0].startsWith('</');
    const tag = (match[1] ?? '').toLowerCase();
    const mark: Mark | null =
      tag === 'strong' || tag === 'b'
        ? 'strong'
        : tag === 'em' || tag === 'i'
          ? 'em'
          : tag === 'code'
            ? 'code'
            : null;
    if (mark) {
      if (closing) {
        const at = marks.lastIndexOf(mark);
        if (at >= 0) marks.splice(at, 1);
      } else marks.push(mark);
    } else if (tag === 'a') {
      if (closing) href = null;
      else {
        const found = /href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(match[2] ?? '');
        const value = decodeHtmlEntities(found?.[1] ?? found?.[2] ?? '').trim();
        href = safeInlineHref(value);
      }
    } else if ((tag === 'p' || tag === 'div') && closing) {
      push('\n');
    }
  }
  push(source.slice(lastIndex));
  // Trim the run's outer whitespace without merging spans of different kinds.
  while (spans.length && !spans[0]!.text.trim()) spans.shift();
  while (spans.length && !spans[spans.length - 1]!.text.trim()) spans.pop();
  if (spans.length) {
    const first = spans[0]!;
    spans[0] = { ...first, text: first.text.replace(/^\s+/, '') } as InlineSpan;
    const lastIndexSpan = spans.length - 1;
    const last = spans[lastIndexSpan]!;
    spans[lastIndexSpan] = { ...last, text: last.text.replace(/\s+$/, '') } as InlineSpan;
  }
  return spans;
}

/** Callout and sources lines: one paragraph per `<br>`-separated line, blank lines dropped. */
export function htmlLines(html: string): string[] {
  return (html || '')
    .replace(/<\/(p|div)>\s*<(p|div)[^>]*>/gi, '<br>')
    .replace(/<\/?(p|div)[^>]*>/gi, '')
    .split(/<br\s*\/?>/i)
    .map((line) => line.trim())
    .filter((line) => htmlToPlainText(line).length > 0);
}

export function slugifyArticleText(value: string): string {
  const slug = htmlToPlainText(value)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'section';
}

/**
 * An article's slug. Unlike a heading anchor it keeps letters and digits of any
 * script, so titles written in another script (or accented) no longer all fall
 * back to one shared slug; text with no letters at all takes `fallback`.
 */
export function slugifyArticleSlug(value: string, fallback = 'untitled-article'): string {
  const slug = htmlToPlainText(value)
    .normalize('NFC')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}
