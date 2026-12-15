export type BriefMathSegment = { text: string; expression: boolean };

const ATOM = String.raw`(?:[A-Za-z_]\w*(?:\[[^\]\n]+\])?(?:\([^()\n]*\))?|\d+(?:\.\d+)?(?:\^[A-Za-z0-9]+|[⁰¹²³⁴⁵⁶⁷⁸⁹]+)?|\([^()\n]+\))`;
const OPERATOR = String.raw`(?:<=|>=|==|!=|\.\.|[<>≤≥=+*/×÷−-])`;
const EXPRESSION = new RegExp(
  String.raw`${ATOM}(?:\s*${OPERATOR}\s*${ATOM})+|[A-Za-z_]\w*\[[^\]\n]+\]`,
  'g',
);

export function splitBriefMathExpressions(text: string): BriefMathSegment[] {
  const segments: BriefMathSegment[] = [];
  let cursor = 0;

  for (const match of text.matchAll(EXPRESSION)) {
    const start = match.index;
    const value = match[0];
    if (start == null || !value) continue;
    const before = text[start - 1];
    const after = text[start + value.length];
    if ((before && /[\w]/.test(before)) || (after && /[\w]/.test(after))) continue;
    if (/^[A-Za-z]+-[A-Za-z]+$/.test(value)) continue;
    if (start > cursor) segments.push({ text: text.slice(cursor, start), expression: false });
    segments.push({ text: value, expression: true });
    cursor = start + value.length;
  }

  if (cursor < text.length) segments.push({ text: text.slice(cursor), expression: false });
  return segments.length ? segments : [{ text, expression: false }];
}
