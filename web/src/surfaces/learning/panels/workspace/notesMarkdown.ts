/**
 * Tiny markdown-ish preview for Notes. Escapes HTML first, then applies a
 * small set of inline/block transforms — no external markdown dependency.
 */

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Emphasis follows CommonMark's flanking rules: the opening marker is not followed
// by whitespace and the closing one is not preceded by it, so `n * m * k` stays
// text. `_` is also kept off the inside of a word, where `left_ptr` and
// `snake_case` live: it may open only after a non-word character and close only
// before one, while a word-internal `_` is still allowed *inside* emphasis. Every
// content class excludes the marker it closes on (bar those word-internal `_`),
// so a marker that never closes costs one short scan, not a rescan of the rest.
const WORD = String.raw`\p{L}\p{N}`;
const INNER_UNDERSCORE = String.raw`(?<=[${WORD}])_(?=[${WORD}])`;
const STRONG_STAR = /\*\*(?!\s)([^*]+?)(?<!\s)\*\*/g;
const STRONG_UNDERSCORE = new RegExp(
  String.raw`(?<![${WORD}_])__(?![\s_])((?:[^_]|${INNER_UNDERSCORE})+?)(?<![\s_])__(?![${WORD}_])`,
  'gu',
);
const EM_STAR = /(?<!\*)\*(?![\s*])([^*]+?)(?<![\s*])\*(?!\*)/g;
const EM_UNDERSCORE = new RegExp(
  String.raw`(?<![${WORD}_])_(?![\s_])((?:[^_]|${INNER_UNDERSCORE})+?)(?<![\s_])_(?![${WORD}_])`,
  'gu',
);

// A stashed code span is written as FENCE_OPEN, its index, FENCE_CLOSE. These
// private-use code points are dropped from the input first, so typed text can
// never forge a placeholder.
const FENCE_OPEN = '\uE000';
const FENCE_CLOSE = '\uE001';
const FENCE_CHARS = /[\uE000\uE001]/g;
const STASHED_SPAN = /\uE000(\d+)\uE001/g;

function inlineMarkdown(escaped: string): string {
  // Code spans first, then set aside: nothing below may reach inside one
  // (`__init__` and `a*b*c` in backticks are code, not emphasis), and the
  // placeholder holds no marker for the later passes to match. Emphasis can still
  // wrap a span, because the placeholder sits in the text between its markers.
  const spans: string[] = [];
  const stashed = escaped.replace(FENCE_CHARS, '').replace(/`([^`]+)`/g, (_match, code: string) => {
    spans.push(`<code>${code}</code>`);
    return `${FENCE_OPEN}${spans.length - 1}${FENCE_CLOSE}`;
  });
  // Bold before italic so **x** is not eaten as nested emphasis.
  return stashed
    .replace(STRONG_STAR, '<strong>$1</strong>')
    .replace(STRONG_UNDERSCORE, '<strong>$1</strong>')
    .replace(EM_STAR, '<em>$1</em>')
    .replace(EM_UNDERSCORE, '<em>$1</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>')
    .replace(STASHED_SPAN, (_match, index: string) => spans[Number(index)] ?? '');
}

/** Render note text to safe HTML for the preview pane. */
export function renderNotesMarkdown(text: string): string {
  const trimmed = text.replace(/\r\n/g, '\n').trimEnd();
  if (!trimmed.trim()) return '';

  const lines = trimmed.split('\n');
  const parts: string[] = [];
  let listBuf: string[] = [];
  let paraBuf: string[] = [];

  const flushList = () => {
    if (listBuf.length === 0) return;
    parts.push(`<ul>${listBuf.map((item) => `<li>${inlineMarkdown(item)}</li>`).join('')}</ul>`);
    listBuf = [];
  };
  const flushPara = () => {
    if (paraBuf.length === 0) return;
    parts.push(`<p>${inlineMarkdown(paraBuf.join('<br/>'))}</p>`);
    paraBuf = [];
  };

  for (const line of lines) {
    const escaped = escapeHtml(line);
    const heading = escaped.match(/^(#{1,3})\s+(.+)$/);
    const bullet = escaped.match(/^[-*]\s+(.+)$/);
    if (heading) {
      flushList();
      flushPara();
      const marker = heading[1];
      const content = heading[2];
      if (!marker || !content) continue;
      const level = marker.length;
      parts.push(`<h${level}>${inlineMarkdown(content)}</h${level}>`);
      continue;
    }
    if (bullet) {
      flushPara();
      const content = bullet[1];
      if (!content) continue;
      listBuf.push(content);
      continue;
    }
    if (!escaped.trim()) {
      flushList();
      flushPara();
      continue;
    }
    flushList();
    paraBuf.push(escaped);
  }
  flushList();
  flushPara();
  return parts.join('');
}
