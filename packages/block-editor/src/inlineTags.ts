/**
 * Inline markup a text block keeps, for every reader of block content (the
 * editable, a board card's read view). `b`/`i`/`u`/`s`/`strike`/`del`/`ins` are
 * what the toolbar's bold/italic/underline/strikethrough/redline commands write
 * (Chrome's strikeThrough writes `<strike>`); a reader without them drops the mark.
 */
export const INLINE_TAGS: readonly string[] = [
  'strong',
  'em',
  'b',
  'i',
  'u',
  's',
  'strike',
  'del',
  'ins',
  'code',
  'br',
  'p',
  'span',
  'a',
  'sup',
  'sub',
];
