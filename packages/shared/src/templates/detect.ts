import { inferTemplateVariable } from './hints';
import { templateKey } from './parse';
import { templateReferences, templateStrings } from './render';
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
const DAY_NAME =
  '(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|(?:Mon|Tues?|Wed|Thu(?:rs?)?|Fri|Sat|Sun)\\b\\.?)';
const DATE = `(?:\\d{1,2}(?:st|nd|rd|th)? ${MONTHS}(?:,? \\d{4})?|${MONTHS} \\d{1,2}(?:st|nd|rd|th)?(?:,? \\d{4})?|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}/\\d{1,2}/\\d{2,4})\\b`;
/** A weekday beside a date goes with it: another date falls on another day. */
const DAY_AFTER = `(?: \\(${DAY_NAME}\\)|, ${DAY_NAME}(?=[.;:)\\n]|$|,(?! (?:the )?${DATE})))`;
const WHOLE_DATE = new RegExp(`^${DATE}$`);
const DATE_WITH_DAY = new RegExp(
  `\\b(?:${DAY_NAME},? (?:the )?${DATE}${DAY_AFTER}?|${DATE}${DAY_AFTER})`,
  'g',
);

// A run that can start anywhere has a limit, or a long text of one kind takes seconds.
const PATTERNS: readonly Pattern[] = [
  {
    key: 'email',
    label: 'Email',
    type: 'email',
    match: /(?<![\w.+-])[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+/g,
  },
  { key: 'link', label: 'Link', type: 'url', match: /https?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?]/g },
  {
    key: 'date',
    label: 'Date',
    type: 'text',
    match: new RegExp(`\\b(?:${DAY_NAME},? (?:the )?)?${DATE}${DAY_AFTER}?`, 'g'),
  },
  {
    key: 'amount',
    label: 'Amount',
    type: 'text',
    match:
      /(?:[$€£¥₹]|\b(?:USD|EUR|GBP|EGP|AED|SAR|CAD|AUD)\s?)\d[\d,]*(?:\.\d+)?k?\b|\b\d[\d,]{0,24}(?:\.\d+)?\s?(?:USD|EUR|GBP|EGP|AED|SAR|CAD|AUD)\b/g,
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
    match: /(?<![\w/-])\+?\d[\d\s().-]{7,28}\d(?![\w/-])/g,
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

/** A 1 for every letter that belongs to a tag; one left open runs to the end. */
function tagMask(source: string): Uint8Array {
  const mask = new Uint8Array(source.length);
  for (const [open, close] of [
    ['{{', '}}'],
    ['[[', ']]'],
  ] as const) {
    let start = source.indexOf(open);
    while (start !== -1) {
      const end = source.indexOf(close, start);
      mask.fill(1, start, end === -1 ? source.length : end + close.length);
      start = end === -1 ? -1 : source.indexOf(open, end + close.length);
    }
  }
  return mask;
}

/** Every place the words appear on their own, outside an existing tag. */
function occurrences(source: string, words: string, tags = tagMask(source)): number[] {
  const found: number[] = [];
  const [first, last] = [isWordChar(words[0]), isWordChar(words.at(-1))];
  let start = source.indexOf(words);
  while (start !== -1) {
    const end = start + words.length;
    const partOfWord =
      (first && isWordChar(source[start - 1])) || (last && isWordChar(source[end]));
    if (!partOfWord && !tags[start]) found.push(start);
    start = source.indexOf(words, end);
  }
  return found;
}

/** More than anyone reads through at once; the rest are offered once these are marked. */
const SUGGESTION_LIMIT = 60;

const contains = (a: string, b: string) => a.includes(b) || b.includes(a);

/**
 * Find what would change between uses of a finished text: values the app knows
 * (`{ company: 'Northwind' }`) and shapes such as dates, amounts and links.
 *
 * A name the text already uses is taken, so a second date becomes `date2`. `replaced`
 * holds the words each name took the place of so far; the same words get the same name.
 */
export function suggestTemplateVariables(
  payload: unknown,
  known: TemplateValues = {},
  replaced: TemplateValues = {},
): VariableSuggestion[] {
  const strings = templateStrings(payload);
  const tags = strings.map(tagMask);
  const suggestions: VariableSuggestion[] = [];
  const keys = new Set(templateReferences(payload).map((item) => item.key));
  const uniqueKey = (key: string, words: string) => {
    let next = key;
    for (let n = 2; keys.has(next) && replaced[next] !== words; n += 1) next = `${key}${n}`;
    keys.add(next);
    return next;
  };
  const countAll = (words: string) =>
    strings.reduce((total, text, index) => total + occurrences(text, words, tags[index]).length, 0);

  const entries = Object.entries(known)
    .map(([key, value]) => ({ key, value: value?.trim() ?? '' }))
    // A one-letter value would match far too much to be useful.
    .filter((item) => item.value.length > 1)
    .sort((a, b) => b.value.length - a.value.length);
  const datesWithDay = strings.flatMap((text) => text.match(DATE_WITH_DAY) ?? []);
  for (const { key, value } of entries) {
    if (suggestions.some((item) => item.text === value)) continue;
    // Left to the date pattern below, which takes the weekday beside it too.
    if (WHOLE_DATE.test(value) && datesWithDay.some((words) => words.includes(value))) continue;
    const count = countAll(value);
    if (count === 0) continue;
    const variable = inferTemplateVariable(key);
    keys.add(key);
    suggestions.push({
      // The app's own name for this fact, so it is the same variable wherever the fact appears.
      key,
      label: variable.label,
      type: variable.type ?? 'text',
      text: value,
      count,
      source: 'known',
    });
  }

  for (const pattern of PATTERNS) {
    if (suggestions.length >= SUGGESTION_LIMIT) break;
    const seen = new Set<string>();
    for (const text of strings) {
      for (const match of text.matchAll(pattern.match)) {
        if (suggestions.length >= SUGGESTION_LIMIT) break;
        const words = (pattern.group ? match[pattern.group] : match[0])?.trim() ?? '';
        if (!words || seen.has(words)) continue;
        seen.add(words);
        if (pattern.key === 'contact' && NOT_NAMES.has(words.split(/\s/)[0]?.toLowerCase() ?? '')) {
          continue;
        }
        if (suggestions.some((item) => contains(item.text, words))) continue;
        const count = countAll(words);
        if (count === 0) continue;
        const key = uniqueKey(pattern.key, words);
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

/** Values that say nothing about a person, a company or a deal. */
const PLAIN_EXAMPLES = new Set(['date', 'time', 'percent', 'number']);

/**
 * Turn finished work into a template: each accepted suggestion becomes a
 * variable. A date or a percentage stays on as the field's example; a name, an
 * address, a link or an amount does not, since the next reader is someone else.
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
    variables: accepted.map((item) => {
      const made = { ...inferTemplateVariable(templateKey(item.key), item.label), type: item.type };
      const kind = item.source === 'pattern' ? item.key.replace(/\d+$/, '') : item.type;
      return PLAIN_EXAMPLES.has(kind) ? { ...made, placeholder: item.text } : made;
    }),
  };
}
