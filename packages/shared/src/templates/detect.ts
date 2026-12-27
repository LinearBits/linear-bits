import { escapeRegExp } from '../escapeRegExp';
import { inferTemplateVariable } from './hints';
import { templateKey } from './parse';
import { templateStrings } from './render';
import type { TemplateValues, TemplateVariable, TemplateVariableType } from './types';

/** A part of finished text that will differ next time. */
export interface VariableSuggestion {
  readonly key: string;
  readonly label: string;
  readonly type: TemplateVariableType;
  /** The words in the text it replaces. */
  readonly text: string;
  /** How many times they appear. */
  readonly count: number;
  /** `known` comes from the open record; `pattern` was recognised by its shape. */
  readonly source: 'known' | 'pattern';
}

interface Pattern {
  readonly key: string;
  readonly label: string;
  readonly type: TemplateVariableType;
  readonly match: RegExp;
  /** Which group holds the value; the whole match when absent. */
  readonly group?: number;
}

const MONTHS =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const NAME = "\\p{Lu}[\\p{L}'’-]+";

const PATTERNS: readonly Pattern[] = [
  { key: 'email', label: 'Email', type: 'email', match: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { key: 'link', label: 'Link', type: 'url', match: /https?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?]/g },
  {
    key: 'date',
    label: 'Date',
    type: 'text',
    match: new RegExp(
      `\\b(?:\\d{1,2}(?:st|nd|rd|th)? ${MONTHS}(?:,? \\d{4})?|${MONTHS} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}/\\d{2,4})\\b`,
      'g',
    ),
  },
  {
    key: 'amount',
    label: 'Amount',
    type: 'text',
    match:
      /(?:[$€£¥₹]|\b(?:USD|EUR|GBP|EGP|AED|SAR|CAD|AUD)\s?)\d[\d,]*(?:\.\d+)?k?\b|\b\d[\d,]*(?:\.\d+)?\s?(?:USD|EUR|GBP|EGP|AED|SAR|CAD|AUD)\b/g,
  },
  {
    key: 'time',
    label: 'Time',
    type: 'text',
    match: /\b\d{1,2}(?::\d{2})?\s?(?:am|pm|AM|PM)\b|\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g,
  },
  { key: 'percent', label: 'Percentage', type: 'text', match: /\b\d+(?:\.\d+)?%/g },
  {
    key: 'phone',
    label: 'Phone',
    type: 'phone',
    match: /(?<![\w/-])\+?\d[\d\s().-]{7,}\d(?![\w/-])/g,
  },
  {
    key: 'reference',
    label: 'Reference number',
    type: 'text',
    match: /\b[A-Z]{2,5}-\d{2,}\b|(?<=\s)#\d{2,}\b/g,
  },
  {
    key: 'contact',
    label: 'First name',
    type: 'text',
    match: new RegExp(`^(?:Hi|Hello|Hey|Dear)\\s+(${NAME}(?:\\s${NAME})?)\\s*[,!:]`, 'gmu'),
    group: 1,
  },
];

/** Words that follow a greeting but are not a person's name. */
const NOT_NAMES = new Set(['there', 'all', 'team', 'everyone', 'hiring', 'sir', 'madam', 'both']);

const isWordChar = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}_]/u.test(char);

/** Every place the words appear on their own, outside an existing tag. */
function occurrences(source: string, words: string): number[] {
  const found: number[] = [];
  const pattern = new RegExp(escapeRegExp(words), 'g');
  for (const match of source.matchAll(pattern)) {
    const start = match.index;
    const end = start + words.length;
    if (isWordChar(words[0]) && isWordChar(source[start - 1])) continue;
    if (isWordChar(words.at(-1)) && isWordChar(source[end])) continue;
    const before = source.slice(0, start);
    if (before.lastIndexOf('{{') > before.lastIndexOf('}}')) continue;
    if (before.lastIndexOf('[[') > before.lastIndexOf(']]')) continue;
    found.push(start);
  }
  return found;
}

const contains = (a: string, b: string) => a.includes(b) || b.includes(a);

/**
 * Find what would change between uses of a finished text: values the app knows
 * (`{ company: 'Northwind' }`) and shapes such as dates, amounts and links.
 */
export function suggestTemplateVariables(
  payload: unknown,
  known: TemplateValues = {},
): VariableSuggestion[] {
  const strings = templateStrings(payload);
  const suggestions: VariableSuggestion[] = [];
  const keys = new Set<string>();
  const uniqueKey = (key: string) => {
    let next = key;
    for (let n = 2; keys.has(next); n += 1) next = `${key}${n}`;
    keys.add(next);
    return next;
  };
  const countAll = (words: string) =>
    strings.reduce((total, text) => total + occurrences(text, words).length, 0);

  const entries = Object.entries(known)
    .map(([key, value]) => ({ key, value: value?.trim() ?? '' }))
    // A one-letter value would match far too much to be useful.
    .filter((item) => item.value.length > 1)
    .sort((a, b) => b.value.length - a.value.length);
  for (const { key, value } of entries) {
    if (suggestions.some((item) => item.text === value)) continue;
    const count = countAll(value);
    if (count === 0) continue;
    const variable = inferTemplateVariable(key);
    suggestions.push({
      key: uniqueKey(key),
      label: variable.label,
      type: variable.type ?? 'text',
      text: value,
      count,
      source: 'known',
    });
  }

  for (const pattern of PATTERNS) {
    const seen = new Set<string>();
    for (const text of strings) {
      for (const match of text.matchAll(pattern.match)) {
        const words = (pattern.group ? match[pattern.group] : match[0])?.trim() ?? '';
        if (!words || seen.has(words)) continue;
        seen.add(words);
        if (pattern.key === 'contact' && NOT_NAMES.has(words.split(/\s/)[0]?.toLowerCase() ?? '')) {
          continue;
        }
        if (suggestions.some((item) => contains(item.text, words))) continue;
        const count = countAll(words);
        if (count === 0) continue;
        const key = uniqueKey(pattern.key);
        const suffix = key.slice(pattern.key.length);
        suggestions.push({
          key,
          label: suffix ? `${pattern.label} ${suffix}` : pattern.label,
          type: pattern.type,
          text: words,
          count,
          source: 'pattern',
        });
      }
    }
  }
  return suggestions;
}

function replaceWords(source: string, words: string, tag: string): string {
  let result = '';
  let cursor = 0;
  for (const start of occurrences(source, words)) {
    if (start < cursor) continue;
    result += source.slice(cursor, start) + tag;
    cursor = start + words.length;
  }
  return result + source.slice(cursor);
}

export interface TemplatizedPayload<TPayload> {
  readonly payload: TPayload;
  readonly variables: TemplateVariable[];
}

/**
 * Turn finished work into a template: each accepted suggestion becomes a
 * variable, and the words it replaces stay on as the field's example.
 */
export function templatizePayload<TPayload>(
  payload: TPayload,
  accepted: readonly VariableSuggestion[],
): TemplatizedPayload<TPayload> {
  // Longest first, so "Northwind Traders" is taken before "Northwind".
  const order = [...accepted].sort((a, b) => b.text.length - a.text.length);
  const change = (value: unknown): unknown => {
    if (typeof value === 'string') {
      return order.reduce(
        (text, item) => replaceWords(text, item.text, `{{${templateKey(item.key)}}}`),
        value,
      );
    }
    if (Array.isArray(value)) return value.map(change);
    if (typeof value === 'object' && value !== null) {
      return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, change(item)]));
    }
    return value;
  };
  return {
    payload: change(payload) as TPayload,
    variables: accepted.map((item) => ({
      ...inferTemplateVariable(templateKey(item.key), item.label),
      type: item.type,
      placeholder: item.text,
    })),
  };
}
