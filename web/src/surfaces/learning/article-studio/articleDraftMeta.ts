import { memoizePure } from '@/lib/utils/pureMemo';
import { getPendingArticleUpload } from './articleDraftPending';
import { readArticleStorage, writeArticleStorage } from './articleDraftStorage';
import type { Article } from './types';

export const ARTICLE_STATUS_STORAGE_KEY = 'article-studio:status-by-slug:v1';
export const ARTICLE_NOTES_STORAGE_KEY = 'article-studio:notes-by-slug:v1';
export const ARTICLE_STAGED_STORAGE_KEY = 'article-studio:staged-slugs:v1';
export const ARTICLE_STAGED_NOTES_KEY = 'article-studio:staged-notes-by-slug:v1';
export const ARTICLE_META_STORAGE_KEY = 'article-studio:meta-by-slug:v1';
const DEFAULT_STAGED_SLUGS = ['why-you-remember-the-road', 'two-sum-complement-lens'];
export const CUSTOM_ARTICLES_EVENT = 'article-studio-custom-change';

export type StudioArticleStatus = 'published' | 'review' | 'unpublished';

export interface StudioArticleVersionSummary {
  id: string;
  slug: string;
  versionNumber: number;
  versionLabel: string;
  status: StudioArticleStatus;
  title: string;
  subtitle?: string;
  summary?: string;
  invariant?: string;
  article?: Article;
  createdAt?: string;
}

export interface StudioArticleMetadata {
  featured?: boolean;
  isBookmarked?: boolean;
  difficulty?: string;
  activeVersionNumber?: number;
  updatedAt?: string;
  versions?: StudioArticleVersionSummary[];
  /** Hidden from the admin working list; never changes the publish status. */
  isArchived?: boolean;
  archivedAt?: string;
}

export interface ServerHydratedArticleInput {
  slug: string;
  status: StudioArticleStatus | string;
  reviewNotes?: string;
  isStaged?: boolean;
  stagedNote?: string;
  isArchived?: boolean;
  archivedAt?: string;
  featured?: boolean;
  isBookmarked?: boolean;
  difficulty?: string;
  activeVersionNumber?: number;
  updatedAt?: string;
  versions?: StudioArticleVersionSummary[];
  article?: unknown;
}

/**
 * Each stored value is parsed once per raw string: asking again while the
 * value has not changed returns the last answer. Answers are shared, so
 * callers copy before they edit.
 */
const stagedSlugsOf = memoizePure((raw: string) => {
  let slugs: string[] = [...DEFAULT_STAGED_SLUGS];
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        slugs = parsed.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
      }
    } catch {
      // A value that does not parse reads as the defaults.
    }
  }
  return { slugs, set: new Set(slugs) as ReadonlySet<string> };
}, 1);

function stringRecordOf(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    const parsed = JSON.parse(raw || '{}') as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') out[k] = v;
      }
    }
  } catch {
    // A value that does not parse reads as empty.
  }
  return out;
}

const stagedNotesOf = memoizePure(stringRecordOf, 1);
const reviewNotesOf = memoizePure(stringRecordOf, 1);

function storedStagedSlugs(): { slugs: readonly string[]; set: ReadonlySet<string> } {
  try {
    return stagedSlugsOf(readArticleStorage(ARTICLE_STAGED_STORAGE_KEY) ?? '');
  } catch {
    return stagedSlugsOf('');
  }
}

export function listStagedArticleSlugs(): string[] {
  if (typeof window === 'undefined') return [...DEFAULT_STAGED_SLUGS];
  return [...storedStagedSlugs().slugs];
}

export function isArticleStaged(slug: string): boolean {
  if (typeof window === 'undefined') return DEFAULT_STAGED_SLUGS.includes(slug);
  return storedStagedSlugs().set.has(slug);
}

export function toggleArticleStaged(slug: string, forceOrNote?: boolean | string): boolean {
  const current = new Set(listStagedArticleSlugs());
  const nextState = typeof forceOrNote === 'boolean' ? forceOrNote : !current.has(slug);
  if (nextState) {
    current.add(slug);
  } else {
    current.delete(slug);
  }
  if (typeof forceOrNote === 'string' && forceOrNote.trim().length > 0) {
    setArticleStagedNote(slug, forceOrNote, false);
  }
  if (typeof window !== 'undefined') {
    try {
      writeArticleStorage(ARTICLE_STAGED_STORAGE_KEY, JSON.stringify([...current]));
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    } catch {
      // Ignore restricted storage errors
    }
  }
  return nextState;
}

export function listArticleStagedNotes(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    return stagedNotesOf(readArticleStorage(ARTICLE_STAGED_NOTES_KEY) ?? '');
  } catch {
    return {};
  }
}

export function getArticleStagedNote(slug: string): string {
  return listArticleStagedNotes()[slug] ?? '';
}

export function setArticleStagedNote(slug: string, note: string, emitEvent = true): void {
  if (typeof window === 'undefined') return;
  try {
    const map = { ...listArticleStagedNotes(), [slug]: note };
    writeArticleStorage(ARTICLE_STAGED_NOTES_KEY, JSON.stringify(map));
    if (emitEvent) {
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    }
  } catch {
    // Ignore restricted storage errors
  }
}

/** A status the studio does not know reads as review: unknown never means live. */
export function normalizeStudioArticleStatus(value: unknown): StudioArticleStatus {
  if (value === 'review' || value === 'unpublished' || value === 'published') {
    return value;
  }
  return 'review';
}

const statusesOf = memoizePure((raw: string) => {
  const out: Record<string, StudioArticleStatus> = {};
  try {
    const parsed = JSON.parse(raw || '{}') as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      for (const [slug, status] of Object.entries(parsed)) {
        out[slug] = normalizeStudioArticleStatus(status);
      }
    }
  } catch {
    // A value that does not parse reads as empty.
  }
  return out;
}, 1);

export function listArticleStatuses(): Record<string, StudioArticleStatus> {
  if (typeof window === 'undefined') return {};
  try {
    return statusesOf(readArticleStorage(ARTICLE_STATUS_STORAGE_KEY) ?? '');
  } catch {
    return {};
  }
}

/**
 * A bundled article with no studio row is live. A new studio draft with no
 * known status is not: it waits for review until the server says otherwise.
 */
export function getArticleStatus(slug: string): StudioArticleStatus {
  const map = listArticleStatuses();
  return map[slug] ?? (getPendingArticleUpload(slug)?.create ? 'review' : 'published');
}

export function listArticleReviewNotes(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    return reviewNotesOf(readArticleStorage(ARTICLE_NOTES_STORAGE_KEY) ?? '');
  } catch {
    return {};
  }
}

export function getArticleReviewNotes(slug: string): string {
  return listArticleReviewNotes()[slug] ?? '';
}

const metadataOf = memoizePure((raw: string) => {
  const out: Record<string, StudioArticleMetadata> = {};
  try {
    const parsed = JSON.parse(raw || '{}') as Record<string, unknown>;
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (v && typeof v === 'object') out[k] = v as StudioArticleMetadata;
      }
    }
  } catch {
    // A value that does not parse reads as empty.
  }
  return out;
}, 1);

export function listArticleMetadata(): Record<string, StudioArticleMetadata> {
  if (typeof window === 'undefined') return {};
  try {
    return metadataOf(readArticleStorage(ARTICLE_META_STORAGE_KEY) ?? '');
  } catch {
    return {};
  }
}

export function getArticleMetadata(slug: string): StudioArticleMetadata {
  return listArticleMetadata()[slug] ?? {};
}

export function isArticleArchived(slug: string): boolean {
  return Boolean(getArticleMetadata(slug).isArchived);
}

/** Archives or restores an article locally; archiving also leaves the Current story. */
export function setArticleArchived(slug: string, archived: boolean): StudioArticleMetadata {
  const next: StudioArticleMetadata = { ...getArticleMetadata(slug) };
  if (archived) {
    if (isArticleStaged(slug)) toggleArticleStaged(slug, false);
    next.isArchived = true;
    next.archivedAt = next.archivedAt || new Date().toISOString();
  } else {
    delete next.isArchived;
    delete next.archivedAt;
  }
  return replaceArticleMetadata(slug, next);
}

/** Puts back a whole metadata record, e.g. after the server refused a change to it. */
export function replaceArticleMetadata(
  slug: string,
  next: StudioArticleMetadata,
): StudioArticleMetadata {
  if (typeof window !== 'undefined') {
    try {
      const map = { ...listArticleMetadata(), [slug]: next };
      writeArticleStorage(ARTICLE_META_STORAGE_KEY, JSON.stringify(map));
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    } catch {
      // Ignore restricted storage errors
    }
  }
  return next;
}

export function setArticleMetadata(
  slug: string,
  patch: Partial<StudioArticleMetadata>,
  emitEvent = true,
): StudioArticleMetadata {
  const existing = getArticleMetadata(slug);
  const merged: StudioArticleMetadata = { ...existing, ...patch };
  if (typeof window !== 'undefined') {
    try {
      const map = { ...listArticleMetadata(), [slug]: merged };
      writeArticleStorage(ARTICLE_META_STORAGE_KEY, JSON.stringify(map));
      if (emitEvent) {
        window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
      }
    } catch {
      // Ignore restricted storage errors
    }
  }
  return merged;
}

export function setArticleStatus(
  slug: string,
  status: StudioArticleStatus,
  reviewNotes?: string,
): StudioArticleStatus {
  const normalized = normalizeStudioArticleStatus(status);
  if (typeof window !== 'undefined') {
    try {
      const current = { ...listArticleStatuses(), [slug]: normalized };
      writeArticleStorage(ARTICLE_STATUS_STORAGE_KEY, JSON.stringify(current));
      if (reviewNotes !== undefined) {
        const notesMap = { ...listArticleReviewNotes(), [slug]: reviewNotes };
        writeArticleStorage(ARTICLE_NOTES_STORAGE_KEY, JSON.stringify(notesMap));
      }
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    } catch {
      // Ignore restricted storage errors
    }
  }
  return normalized;
}

export function applyServerArticleStatuses(statusBySlug: Record<string, string>): void {
  if (typeof window === 'undefined' || !statusBySlug) return;
  try {
    const current = { ...listArticleStatuses() };
    let changed = false;
    for (const [slug, rawStatus] of Object.entries(statusBySlug)) {
      const next = normalizeStudioArticleStatus(rawStatus);
      if (current[slug] !== next) {
        current[slug] = next;
        changed = true;
      }
    }
    if (changed) {
      writeArticleStorage(ARTICLE_STATUS_STORAGE_KEY, JSON.stringify(current));
      window.dispatchEvent(new CustomEvent(CUSTOM_ARTICLES_EVENT));
    }
  } catch {
    // Ignore restricted storage errors
  }
}
