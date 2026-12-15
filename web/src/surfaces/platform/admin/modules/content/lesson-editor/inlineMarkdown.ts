/**
 * Bridges Editor.js contenteditable HTML and the lesson prose "safe subset"
 * (**bold**, _em_, `code`, ==highlight==, [label](url)) that LessonSurface renders.
 *
 * The grammar itself is NOT redefined here. Both directions read
 * @linearbits/shared/lessons/inlineMarkdown — the same tokenizer and the same
 * link-href predicate the lesson page renders with — because the three
 * implementations of this grammar used to disagree about links, and an author who
 * pasted a plain-http URL got a working anchor in the editor and literal
 * square-bracket text on the lesson page.
 *
 * Still regex-based on the HTML side (no DOM) so it produces identical output in the
 * browser editor and in Node unit tests, and so the pure adapter stays dependency-free.
 */

import {
  isLessonLinkHref,
  tokenizeInlineMarkdown,
} from '@linearbits/shared/lessons/inlineMarkdown';

// Private-use sentinels used to shield code / highlight from reformatting on the
// HTML -> markdown side. They will never appear in authored lesson content.
const CODE_OPEN = 'c';
const CODE_CLOSE = 'c';
const MARK_OPEN = 'm';
const MARK_CLOSE = 'm';

function decodeEntities(input: string): string {
  return input
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function encodeEntities(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Editor.js HTML (paragraph / list / inline tools) -> lesson markdown subset. */
export function htmlToMarkdown(html: string): string {
  if (!html) return '';
  let s = html;

  // Block/line breaks collapse to spaces: prose and list items are single-line strings.
  s = s.replace(/<br\s*\/?>/gi, ' ').replace(/<\/(p|div)>/gi, ' ');

  // Shield code spans: their contents are literal and must not be reformatted.
  const codes: string[] = [];
  s = s.replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, (_m, inner: string) => {
    codes.push(decodeEntities(inner.replace(/<[^>]+>/g, '')));
    return `${CODE_OPEN}${codes.length - 1}${CODE_CLOSE}`;
  });

  // Shield highlights (Marker tool → ==text==).
  const marks: string[] = [];
  s = s.replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, (_m, inner: string) => {
    marks.push(inner);
    return `${MARK_OPEN}${marks.length - 1}${MARK_CLOSE}`;
  });

  // Links -> [label](url), but only for hrefs the renderer will follow. An anchor
  // we would not render as a link must not be written back as link syntax, or the
  // learner reads the raw brackets; drop the href and keep the label.
  s = s.replace(
    /<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_m, href: string, label: string) => {
      const text = label.replace(/<[^>]+>/g, '');
      return isLessonLinkHref(decodeEntities(href)) ? `[${text}](${href})` : text;
    },
  );

  // Bold / italic (both HTML spellings).
  s = s.replace(/<(?:strong|b)(?:\s[^>]*)?>([\s\S]*?)<\/(?:strong|b)>/gi, '**$1**');
  s = s.replace(/<(?:em|i)(?:\s[^>]*)?>([\s\S]*?)<\/(?:em|i)>/gi, '_$1_');

  // Drop any remaining markup, then decode once: the shielded code and
  // highlights below are already decoded, and a second pass turned a literal
  // `&lt;` inside them into `<`.
  s = decodeEntities(s.replace(/<[^>]+>/g, ''));

  // Restore shielded highlights, then code spans. Code was shielded first, so a
  // highlight's own code span is still a placeholder; it goes back in as markup,
  // or the recursive pass (with no codes of its own) emptied it to ``.
  const codeSentinel = new RegExp(`${CODE_OPEN}(\\d+)${CODE_CLOSE}`, 'g');
  s = s.replace(new RegExp(`${MARK_OPEN}(\\d+)${MARK_CLOSE}`, 'g'), (_m, i: string) => {
    const inner = htmlToMarkdown(
      (marks[Number(i)] ?? '').replace(
        codeSentinel,
        (_c, j: string) => `<code>${encodeEntities(codes[Number(j)] ?? '')}</code>`,
      ),
    );
    return inner ? `==${inner}==` : '';
  });
  s = s.replace(codeSentinel, (_m, i: string) => '`' + (codes[Number(i)] ?? '') + '`');

  return s
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

/**
 * Lesson markdown subset -> HTML for an Editor.js contenteditable field.
 *
 * Walks the SHARED tokenizer rather than a private stack of regex passes, so the
 * editor shows exactly what LessonSurface will render: same precedence (a code span
 * wins over the underscores inside it), same link policy, same nesting.
 */
export function markdownToHtml(md: string): string {
  if (!md) return '';
  return tokenizeInlineMarkdown(md)
    .map((token) => {
      switch (token.kind) {
        case 'bold':
          return `<b>${markdownToHtml(token.text)}</b>`;
        case 'em':
          return `<i>${markdownToHtml(token.text)}</i>`;
        case 'code':
          return `<code>${encodeEntities(token.text)}</code>`;
        case 'mark':
          return `<mark class="cdx-marker">${markdownToHtml(token.text)}</mark>`;
        case 'link':
          return `<a href="${encodeEntities(token.href ?? '')}">${encodeEntities(token.text)}</a>`;
        default:
          return encodeEntities(token.text);
      }
    })
    .join('');
}

/** Strip all inline formatting to plain text (headings and titles render raw). */
export function toPlainText(input: string): string {
  return plainFromMarkdown(htmlToMarkdown(input)).trim();
}

/**
 * `toPlainText` for a value that was never HTML: a stored block's plain field,
 * or an `<input>`'s value. Running those through the HTML side read `Map<K, V>`
 * as a tag and saved "Map".
 */
export function plainFieldText(input: string): string {
  return plainFromMarkdown(input.replace(/\u00a0/g, ' ').replace(/[ \t]+/g, ' ')).trim();
}

/** A plain-text value as markup for a contenteditable field (the header, a caption). */
export function plainTextToHtml(input: string): string {
  return encodeEntities(input);
}

function plainFromMarkdown(md: string): string {
  const tokens = tokenizeInlineMarkdown(md);
  return tokens
    .map((token, i) => {
      if (token.kind === 'text' || token.kind === 'code' || token.kind === 'link') {
        return token.text;
      }
      // An underscore pair inside a word (`snake_case_name`, `__init__`) is an
      // identifier, not emphasis: stripping it saved the heading as `snakecasename`.
      if (
        token.kind === 'em' &&
        (/\w$/.test(tokens[i - 1]?.raw ?? '') || /^\w/.test(tokens[i + 1]?.raw ?? ''))
      ) {
        return token.raw;
      }
      return plainFromMarkdown(token.text);
    })
    .join('');
}
