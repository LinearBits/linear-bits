import {
  applyTemplateFilters,
  isBrokenMovingValue,
  isTemplateFilter,
  parseIsoDay,
  resolveDynamicValue,
  type TemplateFormatOptions,
} from './format';
import {
  parseTemplate,
  type TemplateCondition,
  type TemplateFilterCall,
  type TemplateNode,
  type TemplateProblem,
} from './parse';
import type { TemplateSegment, TemplateValues, TemplateVariable } from './types';

export interface RenderTemplateOptions extends TemplateFormatOptions {
  readonly variables?: readonly TemplateVariable[] | undefined;
  /**
   * What stands in for a value nobody gave:
   * - `label` (the default): `[[Start date]]`, which every save check still blocks
   * - `blank`: nothing
   * - `keep`: the tag as written, to fill in later
   */
  readonly missing?: 'label' | 'blank' | 'keep' | undefined;
  /** What to judge conditions by, where that is not the values that print. */
  readonly conditions?: TemplateValues | undefined;
  /** Applied to values and to the names of gaps, never to the template's own words. */
  readonly escape?: ((value: string) => string) | undefined;
}

const OFF_VALUES = new Set(['', 'false', 'no', 'off', '0']);

const parsed = new Map<string, ReturnType<typeof parseTemplate>>();
const PARSE_CACHE_LIMIT = 400;

function parseCached(source: string): ReturnType<typeof parseTemplate> {
  const hit = parsed.get(source);
  if (hit) return hit;
  const result = parseTemplate(source);
  if (parsed.size >= PARSE_CACHE_LIMIT) parsed.clear();
  parsed.set(source, result);
  return result;
}

function lookup(values: TemplateValues, key: string): string {
  return (Object.hasOwn(values, key) ? values[key] : undefined)?.trim() ? (values[key] ?? '') : '';
}

function holds(
  condition: TemplateCondition,
  values: TemplateValues,
  variables: ReadonlyMap<string, TemplateVariable>,
): boolean {
  const value = lookup(values, condition.key).trim();
  let result: boolean;
  if (condition.equals !== undefined) {
    result = value.toLowerCase() === condition.equals.trim().toLowerCase();
  } else if (variables.get(condition.key)?.type === 'toggle') {
    result = !OFF_VALUES.has(value.toLowerCase());
  } else {
    result = value !== '';
  }
  return result !== condition.negate;
}

function breaksAtEnd(text: string): number {
  let count = 0;
  while (text[text.length - 1 - count] === '\n') count += 1;
  return count;
}

/**
 * The words after a paragraph a condition left out, without the blank lines
 * that stood around it: the wider of the two gaps stays, or none at the start.
 * `taken` counts the line break that a closing tag alone on its line took.
 */
function closeGap(
  before: TemplateSegment | undefined,
  after: TemplateSegment,
  taken: number,
): TemplateSegment {
  const lead = /^\n*/.exec(after.text)?.[0].length ?? 0;
  if (!before) return { kind: 'text', text: after.text.slice(lead) };
  const tail = breaksAtEnd(before.text);
  return { kind: 'text', text: after.text.slice(Math.min(lead, Math.max(0, tail - taken))) };
}

/** The words of `default: "…"`; undefined when there are none, or they are a code for no date. */
function writtenFallback(filters: readonly TemplateFilterCall[]): string | undefined {
  const words = filters.find((filter) => filter.name === 'default')?.args[0];
  return words !== undefined && isBrokenMovingValue(words) ? undefined : words;
}

/** The fallback as it prints: a moving value is worked out, and shaped like a value given for it. */
function fallbackText(
  filters: readonly TemplateFilterCall[],
  options: TemplateFormatOptions,
  variable: TemplateVariable | undefined,
): string | undefined {
  const words = writtenFallback(filters);
  if (words === undefined) return undefined;
  const value = resolveDynamicValue(words.trim(), options);
  if (value === words.trim()) return words;
  const day = parseIsoDay(value) !== null;
  return applyTemplateFilters(
    value,
    filters,
    options,
    day ? { key: '', label: '', ...variable, type: 'date' } : variable,
  );
}

/** The text cut into plain words, filled values and gaps, for a live preview. */
export function renderTemplateSegments(
  source: string,
  values: TemplateValues,
  options: RenderTemplateOptions = {},
): TemplateSegment[] {
  const variables = new Map((options.variables ?? []).map((item) => [item.key, item]));
  const segments: TemplateSegment[] = [];
  // Set while the last thing met was a condition that printed nothing.
  let leftOut = false;
  let taken = 0;
  const undecided = new Set<string>();
  const push = (next: TemplateSegment) => {
    if (!next.text) return;
    const last = segments[segments.length - 1];
    const segment = leftOut && next.kind === 'text' ? closeGap(last, next, taken) : next;
    leftOut = false;
    if (!segment.text) return;
    if (segment.kind === 'text' && last?.kind === 'text') {
      segments[segments.length - 1] = { kind: 'text', text: last.text + segment.text };
    } else {
      segments.push(segment);
    }
  };
  const pushGap = (key: string, label: string) =>
    push({
      kind: 'missing',
      key,
      text: `[[${options.escape ? options.escape(label) : label}]]`,
    });
  /** The required choice this condition waits for. Leaving its words out would hide the question. */
  const openChoice = (key: string): TemplateVariable | undefined => {
    const variable = variables.get(key);
    return variable?.type === 'choice' &&
      variable.optional === false &&
      (options.missing ?? 'label') === 'label' &&
      !options.conditions &&
      !lookup(values, key)
      ? variable
      : undefined;
  };
  const walk = (nodes: readonly TemplateNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'text') {
        push(node);
      } else if (node.kind === 'if') {
        const before = segments.length;
        const text = segments[before - 1]?.text;
        const known = options.conditions ?? values;
        const open = openChoice(node.condition.key);
        if (!open) {
          walk(holds(node.condition, known, variables) ? node.then : node.otherwise);
        } else if (!undecided.has(open.key)) {
          undecided.add(open.key);
          pushGap(open.key, open.label);
        }
        if (segments.length === before && segments[before - 1]?.text === text) {
          leftOut = true;
          taken = node.ownLine ? 1 : 0;
        }
      } else {
        const variable = variables.get(node.key);
        const given = lookup(values, node.key);
        const fallback = given ? undefined : fallbackText(node.filters, options, variable);
        if (given) {
          const text = applyTemplateFilters(given, node.filters, options, variable);
          push({
            kind: 'value',
            key: node.key,
            text: options.escape ? options.escape(text) : text,
          });
        } else if (fallback !== undefined) {
          push({
            kind: 'value',
            key: node.key,
            text: options.escape ? options.escape(fallback) : fallback,
          });
        } else if (options.missing === 'keep') {
          push({ kind: 'missing', key: node.key, text: node.raw });
        } else if (options.missing !== 'blank') {
          pushGap(node.key, variable?.label ?? node.label);
        }
      }
    }
  };
  walk(parseCached(source).nodes);
  const end = segments[segments.length - 1];
  // A line break the source does not end with was there for a tag on its own line.
  if (end?.kind === 'text' && (leftOut || !source.endsWith('\n'))) {
    const text = end.text.slice(0, end.text.length - breaksAtEnd(end.text));
    if (text) segments[segments.length - 1] = { kind: 'text', text };
    else segments.pop();
  }
  return segments;
}

export function renderTemplate(
  source: string,
  values: TemplateValues,
  options: RenderTemplateOptions = {},
): string {
  return renderTemplateSegments(source, values, options)
    .map((segment) => segment.text)
    .join('');
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function mapStrings(value: unknown, change: (text: string) => string): unknown {
  if (typeof value === 'string') return change(value);
  if (Array.isArray(value)) return value.map((item) => mapStrings(item, change));
  if (isRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, mapStrings(item, change)]),
    );
  }
  return value;
}

/** Fill every string inside a record, so a form preset can hold variables too. */
export function renderTemplatePayload<TPayload>(
  payload: TPayload,
  values: TemplateValues,
  options: RenderTemplateOptions = {},
): TPayload {
  return mapStrings(payload, (text) => renderTemplate(text, values, options)) as TPayload;
}

function collectStrings(payload: unknown, into: string[]): void {
  mapStrings(payload, (text) => {
    into.push(text);
    return text;
  });
}

export function templateStrings(payload: unknown): string[] {
  const strings: string[] = [];
  collectStrings(payload, strings);
  return strings;
}

export interface TemplateReference {
  readonly key: string;
  readonly label: string;
  /** Used only to decide what to show, never printed. */
  readonly conditionOnly: boolean;
  /** Every place it is printed has its own fallback. */
  readonly hasFallback: boolean;
  /** The answers its conditions ask about: `warm` in `{{#if tone is "warm"}}`. */
  readonly comparedWith?: readonly string[] | undefined;
}

/** The variables a template uses, in reading order. */
export function templateReferences(payload: unknown): TemplateReference[] {
  const found = new Map<
    string,
    { label: string; printed: number; fallbacks: number; compared: Map<string, string> }
  >();
  const note = (key: string, label: string, printed: boolean, fallback: boolean) => {
    const entry = found.get(key) ?? { label, printed: 0, fallbacks: 0, compared: new Map() };
    if (printed) {
      if (entry.printed === 0) entry.label = label;
      entry.printed += 1;
      if (fallback) entry.fallbacks += 1;
    }
    found.set(key, entry);
    return entry;
  };
  const walk = (nodes: readonly TemplateNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'variable') {
        note(node.key, node.label, true, writtenFallback(node.filters) !== undefined);
      } else if (node.kind === 'if') {
        const entry = note(node.condition.key, node.condition.key, false, false);
        const answer = node.condition.equals?.trim();
        const folded = answer?.toLowerCase();
        if (answer && folded && !entry.compared.has(folded)) entry.compared.set(folded, answer);
        walk(node.then);
        walk(node.otherwise);
      }
    }
  };
  for (const text of templateStrings(payload)) walk(parseCached(text).nodes);
  return [...found].map(([key, entry]) => ({
    key,
    label: entry.label,
    conditionOnly: entry.printed === 0,
    hasFallback: entry.printed > 0 && entry.fallbacks === entry.printed,
    ...(entry.compared.size > 0 && { comparedWith: [...entry.compared.values()] }),
  }));
}

/** What an author should fix: broken tags, open blocks and unknown filters. */
export function templateProblems(payload: unknown): TemplateProblem[] {
  const problems: TemplateProblem[] = [];
  const walk = (nodes: readonly TemplateNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'if') {
        walk(node.then);
        walk(node.otherwise);
      } else if (node.kind === 'variable') {
        for (const filter of node.filters) {
          const [words = ''] = filter.args;
          if (filter.name === 'default' && isBrokenMovingValue(words)) {
            problems.push({
              code: 'bad-tag',
              message: `“${words}” is not a date this can work out.`,
              tag: node.raw,
            });
          }
          if (isTemplateFilter(filter.name)) continue;
          problems.push({
            code: 'unknown-filter',
            message: `“${filter.name}” is not a filter. It is ignored.`,
            tag: node.raw,
          });
        }
      }
    }
  };
  for (const text of templateStrings(payload)) {
    const result = parseCached(text);
    problems.push(...result.problems);
    walk(result.nodes);
  }
  return problems;
}
