import type { Plugin } from 'vite';

interface AstNode {
  type: string;
  start: number;
  end: number;
  [key: string]: unknown;
}

const ANSWER_KEYS = new Set(['rootCause', 'mitigation']);
/** Matches freeIncidentPlaybooks in the techskills API. */
const FREE_INCIDENTS = 1;

const isNode = (value: unknown): value is AstNode =>
  typeof value === 'object' && value !== null && typeof (value as AstNode).type === 'string';

function propertyName(property: AstNode): string {
  const key = property.key as { name?: string; value?: unknown } | undefined;
  return key?.name ?? String(key?.value ?? '');
}

/** Blanks the authored answers of every incident list past its free entries. */
export function redactPaidIncidents(
  code: string,
  ast: unknown,
): { code: string; redacted: number } {
  const ranges: { start: number; end: number }[] = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!isNode(value)) return;
    if (value.type === 'ArrayExpression') {
      const incidents = (value.elements as unknown[]).filter(
        (element): element is AstNode =>
          isNode(element) &&
          element.type === 'ObjectExpression' &&
          Array.from(ANSWER_KEYS).every((key) =>
            (element.properties as AstNode[]).some((property) => propertyName(property) === key),
          ),
      );
      for (const incident of incidents.slice(FREE_INCIDENTS)) {
        for (const property of incident.properties as AstNode[]) {
          if (ANSWER_KEYS.has(propertyName(property))) ranges.push(property.value as AstNode);
        }
      }
    }
    for (const [key, child] of Object.entries(value)) if (key !== 'parent') visit(child);
  };
  visit(ast);
  let out = code;
  for (const { start, end } of ranges.sort((a, b) => b.start - a.start)) {
    out = `${out.slice(0, start)}''${out.slice(end)}`;
  }
  return { code: out, redacted: ranges.length };
}

/**
 * The encyclopedia package carries every incident answer, and the app shows the
 * later ones to Pro only, from the API. This keeps them out of shipped chunks.
 */
export function paidIncidentsPlugin(): Plugin {
  return {
    name: 'linearbits-paid-incidents',
    apply: 'build',
    transform(code, id) {
      const file = id.split('?')[0]!.replaceAll('\\', '/');
      if (!/encyclopedia\/(?:dist|src)\//.test(file)) return null;
      if (/\/(?:catalog|skill-extras|mobile)\.json$/.test(file)) {
        this.error(`${file} carries paid incident answers; read them from /api/tech-skills`);
      }
      if (!/\/operational\.[jt]s$/.test(file)) return null;
      const result = redactPaidIncidents(code, this.parse(code));
      if (result.redacted === 0) this.error(`${file}: found no paid incident answers to remove`);
      return { code: result.code, map: { mappings: '' } };
    },
  };
}
