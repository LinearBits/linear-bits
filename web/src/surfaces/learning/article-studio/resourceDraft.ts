import type { FreeResource } from './freeResources';
import type { ResourceDraft, ResourcePersistence } from './resourceLibrary';

export const EMPTY_RESOURCE_DRAFT: ResourceDraft = {
  name: '',
  url: '',
  lane: 'ideas',
  summary: '',
  license: '',
  sourceUrl: '',
};

export function draftFromResource(resource: FreeResource): ResourceDraft {
  return {
    name: resource.name,
    url: resource.url,
    lane: resource.lane,
    summary: resource.summary,
    license: resource.license,
    sourceUrl: resource.source?.url ?? '',
  };
}

/** The draft fields a save can refuse, so the form can point at the one to fix. */
export type ResourceDraftField = 'name' | 'url' | 'sourceUrl';

/** True when the draft still reads exactly as it did when the form opened. */
export function sameResourceDraft(a: ResourceDraft, b: ResourceDraft): boolean {
  return (
    a.name === b.name &&
    a.url === b.url &&
    a.lane === b.lane &&
    a.summary === b.summary &&
    a.license === b.license &&
    a.sourceUrl === b.sourceUrl
  );
}

/** The draft as it will be saved, trimmed, or what still stops it from saving and where. */
export function cleanResourceDraft(
  draft: ResourceDraft,
): { ok: true; draft: ResourceDraft } | { ok: false; error: string; field: ResourceDraftField } {
  const clean = {
    ...draft,
    name: draft.name.trim(),
    url: draft.url.trim(),
    summary: draft.summary.trim(),
    license: draft.license.trim(),
    sourceUrl: draft.sourceUrl.trim(),
  };
  if (!clean.name) return { ok: false, error: 'Name the link.', field: 'name' };
  if (!clean.url.startsWith('https://')) {
    return { ok: false, error: 'Use an https link.', field: 'url' };
  }
  if (clean.sourceUrl && !clean.sourceUrl.startsWith('https://')) {
    return { ok: false, error: 'The source link has to be https too.', field: 'sourceUrl' };
  }
  return { ok: true, draft: clean };
}

export function resourceEmptyMessage(view: {
  query: string;
  narrowed: boolean;
  showArchived: boolean;
  archivedCount: number;
}): string {
  if (view.showArchived && view.archivedCount === 0) return 'No archived links.';
  if (view.query.trim()) return `No matches for “${view.query.trim()}”`;
  return view.narrowed ? 'No links match these filters.' : 'No links in the library yet.';
}

export type ResourceSync = 'loading' | ResourcePersistence | 'offline';

/** Where the library's links live right now, in the words the mast shows. */
export function resourceSyncLabel(sync: ResourceSync, pending: number, member: boolean): string {
  if (member) {
    if (sync === 'database') return 'Your links are saved privately';
    return sync === 'offline' ? 'Private workspace unavailable' : 'Opening your links…';
  }
  if (sync === 'loading') return 'Opening the library…';
  if (pending > 0) {
    return pending === 1
      ? '1 link is still on this browser'
      : `${pending} links are still on this browser`;
  }
  if (sync === 'database') return 'Saved in the studio database';
  if (sync === 'memory') return 'Saved for this server session';
  return 'On this browser';
}
