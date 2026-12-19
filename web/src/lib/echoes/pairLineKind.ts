import type { SectionKind } from '@linearbits/typealong/typeAlongSections';

export const KIND_LABEL: Readonly<Record<SectionKind, string>> = {
  signature: 'Signature',
  guard: 'Edge-case guard',
  setup: 'Setup',
  build: 'Build',
  loop: 'Loop',
  traverse: 'Traversal',
  branch: 'Branch',
  return: 'Return',
  update: 'Update',
  block: 'Block',
};

/** Statements that read like `Word name(args)` but call, not declare. */
const STATEMENT_HEAD =
  /^(raise|throw|go|defer|await|yield|new|delete|del|assert|print|echo|else|case|import|using|package)\b/;

/**
 * A Java/C-style method head: `[modifiers] Type name(params) [throws X] {`.
 * Checked piecewise to avoid regex backtracking.
 */
function isMethodHead(t: string): boolean {
  if (!t.endsWith('{') || STATEMENT_HEAD.test(t)) return false;
  const paren = t.indexOf('(');
  if (paren < 0) return false;
  const head = t.slice(0, paren).trim();
  if (!/^[\w<>[\],.? ]+$/.test(head)) return false;
  const words = head.split(/\s+/);
  return words.length >= 2 && /^\w+$/.test(words[words.length - 1]!);
}

/**
 * What one line is, from its own head. Sections are too coarse for a short span,
 * so the section kind is only the fallback.
 */
export function lineKind(raw: string): SectionKind | undefined {
  const t = raw.trim();
  if (/^(for|while|do|loop)\b/.test(t)) return 'loop';
  if (/^(}\s*)?(if|else|elif|switch|case|default|match)\b/.test(t)) return 'branch';
  if (/^return\b/.test(t)) return 'return';
  if (/^(func|def|fn|fun)\b/.test(t)) return 'signature';
  return isMethodHead(t) ? 'signature' : undefined;
}

/** Which kinds name a part first: the algorithm before its scaffolding. */
const KIND_PRIORITY: readonly SectionKind[] = [
  'loop',
  'traverse',
  'branch',
  'build',
  'update',
  'guard',
  'setup',
  'return',
  'signature',
];

export function kindLabelForLines(
  lines: readonly { at: number; raw: string }[],
  sideKinds: readonly (SectionKind | undefined)[],
  span: { start: number; end: number },
): string {
  const heads = new Set<SectionKind>();
  let fallbackKinds: Set<SectionKind> | null = null;
  for (const line of lines) {
    if (line.at < span.start) continue;
    if (line.at > span.end) break;
    const head = lineKind(line.raw);
    if (head) {
      heads.add(head);
    } else if (heads.size === 0) {
      const kind = sideKinds[line.at];
      if (kind && kind !== 'block' && kind !== 'signature') {
        fallbackKinds ??= new Set();
        fallbackKinds.add(kind);
      }
    }
  }
  if (heads.has('signature') && heads.has('return')) return 'Whole function';
  const kinds = heads.size ? heads : fallbackKinds;
  if (!kinds || !kinds.size) return span.start === span.end ? 'Statement' : 'Block';
  let first: SectionKind | undefined;
  let second: SectionKind | undefined;
  for (const kind of KIND_PRIORITY) {
    if (!kinds.has(kind)) continue;
    if (!first) first = kind;
    else {
      second = kind;
      break;
    }
  }
  if (!first) return span.start === span.end ? 'Statement' : 'Block';
  const named = KIND_LABEL[first];
  return second ? `${named} + ${KIND_LABEL[second].toLowerCase()}` : named;
}
