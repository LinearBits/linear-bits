import { type PageRecord } from '@linearbits/shared/api/usersApi';
import { getBlockPlugin } from '@linearbits/shared/blocks/registry';
import { type BlockNode } from '@linearbits/shared/blocks/types';
import { type CsvColumn } from '@admin/lib/csv';

/**
 * A block id no other block on the page holds. The server rejects a save with a
 * duplicate id, and ids built from the clock alone repeat within a millisecond —
 * including the ones a plugin's starter children are stamped with.
 */
export function freshBlockId(pluginId: string): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `${pluginId}-${uuid.replace(/-/g, '')}`;
  return `${pluginId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function withFreshIds(node: BlockNode): BlockNode {
  return {
    ...node,
    id: freshBlockId(node.pluginId),
    ...(node.children ? { children: node.children.map(withFreshIds) } : {}),
  };
}

export function newBlockNode(pluginId: string): BlockNode {
  const plugin = getBlockPlugin(pluginId);
  return {
    id: freshBlockId(pluginId),
    pluginId,
    data: { ...(plugin?.defaultData ?? {}) },
    ...(plugin?.createInitialChildren
      ? { children: plugin.createInitialChildren().map(withFreshIds) }
      : {}),
  };
}

function contentJson(content: PageRecord['content']): string {
  return JSON.stringify(content);
}

/** Comparable only with other snapshots from this function. */
export function pageSnapshot(page: PageRecord): string {
  return `${JSON.stringify([page.title, page.slug, page.summary ?? ''])}\n${contentJson(page.content)}`;
}

/** Id of the block that owns `blockId` as a direct child, or null at the root. */
export function parentBlockId(root: BlockNode[], blockId: string): string | null {
  for (const node of root) {
    if (!node.children?.length) continue;
    if (node.children.some((child) => child.id === blockId)) return node.id;
    const nested = parentBlockId(node.children, blockId);
    if (nested) return nested;
  }
  return null;
}

const SNIPPET_FIELDS = [
  'title',
  'heading',
  'headline',
  'question',
  'label',
  'body',
  'text',
  'code',
];

/** A line of the block's own text, so an outline of ten "Text" rows can be told apart. */
export function blockSnippet(node: BlockNode): string {
  for (const field of SNIPPET_FIELDS) {
    const value = node.data[field];
    if (typeof value === 'string' && value.trim()) {
      const line = value
        .replace(/[#*_`>]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      return line.length > 80 ? `${line.slice(0, 79)}…` : line;
    }
  }
  return '';
}

const BLANK = /\[\[([^[\]\n]+)\]\]/g;

/** Template blanks nobody replaced yet. Code is left out: `[[` is ordinary there. */
export function pageBlanks(root: readonly BlockNode[], summary = ''): string[] {
  const found = new Set<string>();
  const read = (value: unknown): void => {
    if (typeof value === 'string') {
      for (const match of value.matchAll(BLANK)) found.add(match[1]!.trim());
    } else if (Array.isArray(value)) value.forEach(read);
    else if (value && typeof value === 'object') Object.values(value).forEach(read);
  };
  const walk = (nodes: readonly BlockNode[]) => {
    for (const node of nodes) {
      if (node.pluginId !== 'codeSnippet') read(node.data);
      if (node.children) walk(node.children);
    }
  };
  read(summary);
  walk(root);
  return [...found];
}

export function validPageSlug(value: string): boolean {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

/**
 * The page routes answer 409 for two different things: a stale revision, and a
 * slug another page already holds. Only the first is fixed by reloading; the
 * second is fixed by editing the slug, which a reload would throw away.
 */
export function isSlugCollision(error: string): boolean {
  return /slug already exists/i.test(error);
}

/** First `<base>-N` the library is not already using — the recovery a slug collision needs. */
export function nextFreeSlug(base: string, existing: PageRecord[]): string {
  const taken = new Set(existing.map((page) => page.slug));
  for (let suffix = 2; suffix <= 50; suffix += 1) {
    const candidate = `${base}-${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Date.now().toString(36)}`;
}

/** Attempts before a duplicate gives up hunting for a free `-copy-N` slug. */
const DUPLICATE_SLUG_ATTEMPTS = 20;

/** `<slug>-copy`, then `<slug>-copy-2`, `-copy-3`… skipping slugs the library already holds. */
export function duplicateSlugCandidates(
  slug: string,
  existing: readonly string[],
  limit = DUPLICATE_SLUG_ATTEMPTS,
): string[] {
  const base = `${slug.replace(/-copy(?:-\d+)?$/, '')}-copy`;
  const taken = new Set(existing);
  const out: string[] = [];
  for (let n = 1; out.length < limit && n < limit * 5; n += 1) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    if (!taken.has(candidate)) out.push(candidate);
  }
  return out;
}

export const PAGE_CSV_COLUMNS: readonly CsvColumn<PageRecord>[] = [
  { header: 'id', value: (page) => page.id },
  { header: 'slug', value: (page) => page.slug },
  { header: 'title', value: (page) => page.title },
  { header: 'summary', value: (page) => page.summary },
  { header: 'published', value: (page) => page.published },
  { header: 'created_at', value: (page) => page.created_at ?? '' },
  { header: 'updated_at', value: (page) => page.updated_at ?? '' },
];

export const HERO_NOTICE =
  'The landing hero points at this page — the public homepage hero band goes blank until Config points somewhere else.';

export type PageOperation =
  'refresh' | 'open' | 'create' | 'save' | 'publish' | 'unpublish' | 'delete';
