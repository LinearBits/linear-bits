import {
  TEMPLATE_VARIABLE_TYPES,
  type TemplateDefinition,
  type TemplateOption,
  type TemplateVariable,
  type TemplateVariableType,
} from '@linearbits/shared/templates';

const MAX_VARIABLES = 100;
const MAX_OPTIONS = 100;
const MAX_NAMES = 20;
/** Far more than any form or record nests; what reads a payload calls itself for each level. */
const MAX_DEPTH = 40;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const words = (value: unknown): string | undefined =>
  typeof value === 'string' ? value : undefined;

const named = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

const names = (value: unknown): readonly string[] | undefined =>
  Array.isArray(value) ? value.filter(named).slice(0, MAX_NAMES) : undefined;

function readOptions(value: unknown): readonly TemplateOption[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const options = value.slice(0, MAX_OPTIONS).flatMap((item): TemplateOption[] => {
    if (!isRecord(item) || typeof item['value'] !== 'string') return [];
    const label = words(item['label']);
    return [{ value: item['value'], ...(label !== undefined && { label }) }];
  });
  return options.length > 0 ? options : undefined;
}

const TYPES: ReadonlySet<unknown> = new Set(TEMPLATE_VARIABLE_TYPES);

/** Variables from storage or a file, with only the parts that are what they should be. */
export function readTemplateVariables(value: unknown): readonly TemplateVariable[] {
  if (!Array.isArray(value)) return [];
  const found = new Map<string, TemplateVariable>();
  for (const item of value) {
    if (found.size >= MAX_VARIABLES) break;
    if (!isRecord(item) || !named(item['key']) || !named(item['label'])) continue;
    if (found.has(item['key'])) continue;
    const variable: TemplateVariable = {
      key: item['key'],
      label: item['label'],
      type: TYPES.has(item['type']) ? (item['type'] as TemplateVariableType) : undefined,
      placeholder: words(item['placeholder']),
      defaultValue: words(item['defaultValue']),
      options: readOptions(item['options']),
      help: words(item['help']),
      optional: item['optional'] === true || undefined,
      sources: names(item['sources']),
      group: words(item['group']),
      remember: item['remember'] === true || undefined,
    };
    found.set(
      variable.key,
      Object.fromEntries(
        Object.entries(variable).filter(([, part]) => part !== undefined),
      ) as unknown as TemplateVariable,
    );
  }
  return [...found.values()];
}

function isDeeperThan(value: unknown, levels: number): boolean {
  if (typeof value !== 'object' || value === null) return false;
  return levels === 0 || Object.values(value).some((item) => isDeeperThan(item, levels - 1));
}

type TemplateParts = Omit<TemplateDefinition, 'id' | 'title'>;

/** Everything about a template but its name; null when there is no payload to use. */
export function readTemplateParts(value: Readonly<Record<string, unknown>>): TemplateParts | null {
  const payload = value['payload'];
  if (payload === undefined || payload === null || isDeeperThan(payload, MAX_DEPTH)) return null;
  return {
    description: words(value['description']),
    category: words(value['category']),
    tags: names(value['tags']),
    when: words(value['when']),
    payload,
    variables: readTemplateVariables(value['variables']),
  };
}
