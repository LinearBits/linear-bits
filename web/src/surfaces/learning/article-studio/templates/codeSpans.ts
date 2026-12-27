const CODE_SPAN = /<code\b[^>]*>[\s\S]*?<\/code>/gi;
/** A joiner nobody sees, so `[[0]]` in a code span is not read as a gap. */
const JOINER = '\u2060';

export const guardCode = (html: string) =>
  html.replace(CODE_SPAN, (span) => span.replace(/\[(?=\[)/g, `[${JOINER}`));

export const releaseCode = (html: string) => html.replace(/\[\u2060(?=\[)/g, '[');
