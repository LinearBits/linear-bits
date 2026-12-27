import { parseTemplate, type TemplateCondition, type TemplateNode } from './parse';
import { renderTemplateSegments } from './render';
import type { TemplateSegment, TemplateValues, TemplateVariable } from './types';

const conditionsIn = (nodes: readonly TemplateNode[]): readonly TemplateCondition[] =>
  nodes.flatMap((node) =>
    node.kind === 'if'
      ? [node.condition, ...conditionsIn(node.then), ...conditionsIn(node.otherwise)]
      : [],
  );

/**
 * Answers a person would most likely give, so a preview shows whole paragraphs:
 * the default, else the first choice the text writes about, else any answer.
 */
function likelyAnswers(
  nodes: readonly TemplateNode[],
  variables: readonly TemplateVariable[],
): TemplateValues {
  const conditions = conditionsIn(nodes);
  const choices = conditions.filter((item) => item.equals !== undefined && !item.negate);
  return {
    ...Object.fromEntries(conditions.map(({ key }) => [key, 'set'])),
    ...Object.fromEntries(choices.map(({ key, equals = '' }) => [key, equals]).reverse()),
    ...Object.fromEntries(
      variables
        .filter((item) => item.defaultValue || item.type === 'toggle')
        .map((item) => [item.key, item.defaultValue ?? '']),
    ),
  };
}

/** The opening words of a template on one line, its variables as gaps, without markup. */
export function templateExcerpt(
  source: string,
  length: number,
  variables: readonly TemplateVariable[] = [],
): TemplateSegment[] {
  const segments = renderTemplateSegments(
    source,
    {},
    { variables, conditions: likelyAnswers(parseTemplate(source).nodes, variables) },
  );
  const excerpt: TemplateSegment[] = [];
  let left = length;
  for (const segment of segments) {
    if (left <= 0) break;
    const text =
      segment.kind === 'text'
        ? segment.text
            .replace(/^(?:#{1,6}|>)\s+/gm, '')
            .replace(/\*\*/g, '')
            .replace(/\n[^\S\n]*[-*]\s+(?:\[[ x]\]\s+)?/g, ' • ')
            .replace(/\s+/g, ' ')
        : segment.text.replace(/^\[\[|\]\]$/g, '').replace(/\s+/g, ' ');
    excerpt.push({ ...segment, text });
    left -= text.length;
  }
  return excerpt;
}
