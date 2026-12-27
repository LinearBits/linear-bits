import { resolveDynamicValue, type TemplateFormatOptions } from './format';
import { inferTemplateVariable } from './hints';
import { templateReferences } from './render';
import type { TemplateDefinition, TemplateValues, TemplateVariable } from './types';

/**
 * Every variable a template needs: the ones it describes, then any its text
 * uses without describing, worked out from the name.
 */
export function templateVariables(
  template: Pick<TemplateDefinition, 'payload' | 'variables'>,
): TemplateVariable[] {
  const described = new Map((template.variables ?? []).map((item) => [item.key, item]));
  const references = templateReferences(template.payload);
  const used = references.map((reference): TemplateVariable => {
    const known = described.get(reference.key);
    const base =
      known ??
      (reference.conditionOnly
        ? {
            ...inferTemplateVariable(reference.key),
            type: 'toggle' as const,
            defaultValue: undefined,
          }
        : inferTemplateVariable(reference.key, reference.label));
    const optional = base.optional ?? (reference.conditionOnly || reference.hasFallback);
    return optional ? { ...base, optional } : base;
  });
  const order = [...described.keys()];
  return used.sort((a, b) => {
    const left = order.indexOf(a.key);
    const right = order.indexOf(b.key);
    return (left === -1 ? order.length : left) - (right === -1 ? order.length : right);
  });
}

export type TemplateValueOrigin = 'typed' | 'context' | 'remembered' | 'default' | 'missing';

export interface ResolvedTemplateValue {
  readonly value: string;
  readonly origin: TemplateValueOrigin;
}

export interface ResolveTemplateValuesInput extends TemplateFormatOptions {
  readonly variables: readonly TemplateVariable[];
  /** What the person typed. An empty string is an answer: they cleared it. */
  readonly typed?: TemplateValues | undefined;
  /** What the app knows: the open record, the profile, the workspace. */
  readonly context?: TemplateValues | undefined;
  /** What the person used last time. */
  readonly remembered?: TemplateValues | undefined;
}

function firstFilled(values: TemplateValues | undefined, keys: readonly string[]): string {
  if (!values) return '';
  for (const key of keys) {
    const value = Object.hasOwn(values, key) ? values[key] : undefined;
    if (value?.trim()) return value;
  }
  return '';
}

/** Best answer for each variable: typed, then the app's context, then last time, then the default. */
export function resolveTemplateValues({
  variables,
  typed = {},
  context,
  remembered,
  ...format
}: ResolveTemplateValuesInput): Record<string, ResolvedTemplateValue> {
  const resolved: Record<string, ResolvedTemplateValue> = {};
  for (const variable of variables) {
    const typedValue = Object.hasOwn(typed, variable.key) ? typed[variable.key] : undefined;
    if (typedValue !== undefined) {
      resolved[variable.key] = {
        value: typedValue,
        origin: typedValue.trim() ? 'typed' : 'missing',
      };
      continue;
    }
    const known = firstFilled(context, [variable.key, ...(variable.sources ?? [])]);
    if (known) {
      resolved[variable.key] = { value: known, origin: 'context' };
      continue;
    }
    const last = variable.remember ? firstFilled(remembered, [variable.key]) : '';
    if (last) {
      resolved[variable.key] = { value: last, origin: 'remembered' };
      continue;
    }
    const start = variable.defaultValue ? resolveDynamicValue(variable.defaultValue, format) : '';
    resolved[variable.key] = { value: start, origin: start ? 'default' : 'missing' };
  }
  return resolved;
}

export function plainTemplateValues(
  resolved: Readonly<Record<string, ResolvedTemplateValue>>,
): Record<string, string> {
  return Object.fromEntries(Object.entries(resolved).map(([key, item]) => [key, item.value]));
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Why a value cannot be used, in words for under the field; null when it is fine. */
export function templateValueProblem(variable: TemplateVariable, value: string): string | null {
  const text = value.trim();
  if (!text) return variable.optional ? null : `Add ${variable.label.toLowerCase()}`;
  if (variable.type === 'email' && !EMAIL.test(text)) return 'Enter an email like name@example.com';
  if (variable.type === 'url' && !/^https?:\/\/\S+\.\S+/i.test(text)) {
    return 'Enter a full link that starts with https://';
  }
  if (
    variable.type === 'choice' &&
    variable.options &&
    !variable.options.some((option) => option.value === text)
  ) {
    return 'Pick one of the choices';
  }
  return null;
}
