import { resolveDynamicValue, type TemplateFormatOptions } from './format';
import { inferTemplateVariable } from './hints';
import { variableChoices } from './movingLabel';
import { templateReferences, type TemplateReference } from './render';
import type { TemplateDefinition, TemplateValues, TemplateVariable } from './types';

/**
 * A name the text only asks about: a tick, or a choice of the answers it compares
 * with, since a tick can never equal "warm".
 */
function askedVariable({ key, comparedWith = [] }: TemplateReference): TemplateVariable {
  const { options: _options, ...inferred } = inferTemplateVariable(key);
  if (comparedWith.length === 0) return { ...inferred, type: 'toggle' };
  return {
    ...inferred,
    type: 'choice',
    options: comparedWith.map((value) => ({
      value,
      label: value.charAt(0).toUpperCase() + value.slice(1),
    })),
  };
}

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
        ? askedVariable(reference)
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
  /** The person emptied a field that would fill itself, so there is a value to bring back. */
  readonly cleared?: true | undefined;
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
  const own = (variable: TemplateVariable): ResolvedTemplateValue => {
    const known = firstFilled(context, [variable.key, ...(variable.sources ?? [])]);
    if (known) return { value: known, origin: 'context' };
    const last = variable.remember ? firstFilled(remembered, [variable.key]) : '';
    if (last) return { value: last, origin: 'remembered' };
    const start = variable.defaultValue ? resolveDynamicValue(variable.defaultValue, format) : '';
    return { value: start, origin: start ? 'default' : 'missing' };
  };
  const resolved: Record<string, ResolvedTemplateValue> = {};
  for (const variable of variables) {
    const answer = Object.hasOwn(typed, variable.key) ? typed[variable.key] : undefined;
    if (answer === undefined) resolved[variable.key] = own(variable);
    else if (answer.trim()) resolved[variable.key] = { value: answer, origin: 'typed' };
    else {
      const cleared = own(variable).value !== '';
      resolved[variable.key] = {
        value: answer,
        origin: 'missing',
        ...(cleared && { cleared }),
      };
    }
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
export function templateValueProblem(
  variable: TemplateVariable,
  value: string,
  options: TemplateFormatOptions = {},
): string | null {
  const text = value.trim();
  if (!text) return variable.optional ? null : `Add ${variable.label.toLowerCase()}`;
  if (variable.type === 'email' && !EMAIL.test(text)) return 'Enter an email like name@example.com';
  if (variable.type === 'url' && !/^https?:\/\/\S+\.\S+/i.test(text)) {
    return 'Enter a full link that starts with https://';
  }
  if (
    variable.type === 'choice' &&
    variable.options?.length &&
    !variable.options.some((option) => option.value === text) &&
    !variableChoices(variable, options).some((option) => option.value === text)
  ) {
    return 'Pick one of the choices';
  }
  return null;
}
