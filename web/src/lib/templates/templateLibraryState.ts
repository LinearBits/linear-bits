import type { SavedTemplate } from '@linearbits/shared/templates';

interface Stamped<T> {
  readonly v: T;
  readonly at: string;
}

/** One surface's saved templates, stars, recent use and remembered answers. */
export interface TemplateLibraryState {
  readonly items: readonly SavedTemplate[];
  /** When a template was deleted, so another device does not bring it back. */
  readonly removed: Readonly<Record<string, string>>;
  readonly stars: Readonly<Record<string, Stamped<boolean>>>;
  /** When each template was last used, built-in ones included. */
  readonly used: Readonly<Record<string, string>>;
  readonly answers: Readonly<Record<string, Stamped<string>>>;
}

export const EMPTY_TEMPLATE_LIBRARY: TemplateLibraryState = {
  items: [],
  removed: {},
  stars: {},
  used: {},
  answers: {},
};

export const TEMPLATE_LIMIT = 60;
/** The account store takes 32 KB in one value, so a long library is written in parts below that. */
export const TEMPLATE_PART_BYTES = 30_000;
export const TEMPLATE_PART_LIMIT = 6;
export const TEMPLATE_MAX_BYTES = 24_000;
const USED_LIMIT = 24;
const ANSWER_LIMIT = 30;
const ANSWER_MAX_CHARS = 200;
const REMOVED_LIMIT = 60;
const STAR_LIMIT = 100;

const encoder = new TextEncoder();
export const storedBytes = (value: unknown): number => encoder.encode(JSON.stringify(value)).length;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string => typeof value === 'string' && value !== '';

function readItem(value: unknown): SavedTemplate | null {
  if (!isRecord(value)) return null;
  if (!isText(value['id']) || !isText(value['title']) || !isText(value['surface'])) return null;
  if (!isText(value['createdAt']) || !isText(value['updatedAt'])) return null;
  if (value['payload'] === undefined) return null;
  const variables = Array.isArray(value['variables'])
    ? value['variables'].filter(
        (item) => isRecord(item) && isText(item['key']) && isText(item['label']),
      )
    : [];
  return { ...value, variables } as unknown as SavedTemplate;
}

function readStamps<T>(value: unknown, valid: (item: unknown) => item is T) {
  const stamps: Record<string, Stamped<T>> = {};
  if (!isRecord(value)) return stamps;
  for (const [key, item] of Object.entries(value)) {
    if (isRecord(item) && isText(item['at']) && valid(item['v'])) {
      stamps[key] = { v: item['v'], at: item['at'] };
    }
  }
  return stamps;
}

function readTimes(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter((entry): entry is [string, string] => isText(entry[1])),
  );
}

/** Whatever storage holds, as a library: a broken entry is dropped, not the whole list. */
export function readTemplateLibrary(value: unknown): TemplateLibraryState {
  if (!isRecord(value)) return EMPTY_TEMPLATE_LIBRARY;
  return {
    items: (Array.isArray(value['items']) ? value['items'] : [])
      .map(readItem)
      .filter((item): item is SavedTemplate => item !== null),
    removed: readTimes(value['removed']),
    stars: readStamps(value['stars'], (item): item is boolean => typeof item === 'boolean'),
    used: readTimes(value['used']),
    answers: readStamps(value['answers'], (item): item is string => typeof item === 'string'),
  };
}

function newest<T>(
  a: Readonly<Record<string, T>>,
  b: Readonly<Record<string, T>>,
  at: (item: T) => string,
  limit: number,
): Record<string, T> {
  const merged = { ...a };
  for (const [key, item] of Object.entries(b)) {
    const mine = merged[key];
    if (mine === undefined || at(item) > at(mine)) merged[key] = item;
  }
  return Object.fromEntries(
    Object.entries(merged)
      .sort((left, right) => at(right[1]).localeCompare(at(left[1])))
      .slice(0, limit),
  );
}

/** Join two copies of a library entry by entry; the later change of each one wins. */
export function mergeTemplateLibraries(
  a: TemplateLibraryState,
  b: TemplateLibraryState,
): TemplateLibraryState {
  const removed = newest(a.removed, b.removed, (at) => at, REMOVED_LIMIT);
  const items = new Map<string, SavedTemplate>();
  for (const item of [...a.items, ...b.items]) {
    const known = items.get(item.id);
    if (!known || item.updatedAt > known.updatedAt) items.set(item.id, item);
  }
  return {
    items: [...items.values()]
      .filter((item) => !((removed[item.id] ?? '') >= item.updatedAt))
      .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
      .slice(0, TEMPLATE_LIMIT),
    removed,
    stars: newest(a.stars, b.stars, (item) => item.at, STAR_LIMIT),
    used: newest(a.used, b.used, (at) => at, USED_LIMIT),
    answers: newest(a.answers, b.answers, (item) => item.at, ANSWER_LIMIT),
  };
}

/** Answers worth offering again; anything long belongs in the template itself. */
export function rememberableAnswers(
  values: Readonly<Record<string, string | undefined>>,
  at: string,
): Record<string, Stamped<string>> {
  const answers: Record<string, Stamped<string>> = {};
  for (const [key, value] of Object.entries(values)) {
    const text = value?.trim() ?? '';
    if (text && text.length <= ANSWER_MAX_CHARS) answers[key] = { v: text, at };
  }
  return answers;
}

/** One stored value. The first says how many there are; the rest hold only templates. */
export interface TemplateLibraryPart extends Partial<TemplateLibraryState> {
  readonly parts?: number | undefined;
}

export function splitTemplateLibrary(state: TemplateLibraryState): TemplateLibraryPart[] {
  let answers = Object.entries(state.answers);
  const head = () => ({ ...state, items: [], answers: Object.fromEntries(answers), parts: 99 });
  while (answers.length > 0 && storedBytes(head()) > TEMPLATE_PART_BYTES) {
    answers = answers.slice(0, -1);
  }
  const first = head();
  const parts: { size: number; items: SavedTemplate[] }[] = [
    { size: storedBytes(first), items: [] },
  ];
  for (const item of state.items) {
    const size = storedBytes(item) + 1;
    let part = parts.find((candidate) => candidate.size + size <= TEMPLATE_PART_BYTES);
    if (!part) {
      part = { size: storedBytes({ items: [] }), items: [] };
      parts.push(part);
    }
    part.items.push(item);
    part.size += size;
  }
  return parts.map(({ items }, index) =>
    index === 0 ? { ...first, items, parts: parts.length } : { items },
  );
}

export function partCount(value: unknown): number {
  const count = isRecord(value) ? value['parts'] : undefined;
  return typeof count === 'number' && count > 1
    ? Math.min(Math.floor(count), TEMPLATE_PART_LIMIT)
    : 1;
}
