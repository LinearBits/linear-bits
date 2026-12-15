import { describe, expect, it } from 'vitest';
import {
  EMPTY_RESOURCE_DRAFT,
  cleanResourceDraft,
  draftFromResource,
  resourceEmptyMessage,
  resourceSyncLabel,
  sameResourceDraft,
} from './resourceDraft';
import { FREE_RESOURCES } from './freeResources';

describe('resource drafts', () => {
  it('trims a draft and refuses one without a name or an https link', () => {
    expect(cleanResourceDraft({ ...EMPTY_RESOURCE_DRAFT, url: 'https://a.test' })).toEqual({
      ok: false,
      error: 'Name the link.',
      field: 'name',
    });
    expect(
      cleanResourceDraft({ ...EMPTY_RESOURCE_DRAFT, name: 'A', url: 'http://a.test' }),
    ).toEqual({ ok: false, error: 'Use an https link.', field: 'url' });
    expect(
      cleanResourceDraft({
        ...EMPTY_RESOURCE_DRAFT,
        name: 'A',
        url: 'https://a.test',
        sourceUrl: 'git@x',
      }),
    ).toEqual({ ok: false, error: 'The source link has to be https too.', field: 'sourceUrl' });
    expect(
      cleanResourceDraft({ ...EMPTY_RESOURCE_DRAFT, name: ' A ', url: ' https://a.test ' }),
    ).toEqual({ ok: true, draft: { ...EMPTY_RESOURCE_DRAFT, name: 'A', url: 'https://a.test' } });
  });

  it('tells an edited draft from the one the form opened with', () => {
    const resource = FREE_RESOURCES[0]!;
    const opened = draftFromResource(resource);
    expect(sameResourceDraft(opened, draftFromResource(resource))).toBe(true);
    expect(sameResourceDraft(opened, { ...opened, license: `${opened.license} ` })).toBe(false);
    expect(sameResourceDraft(EMPTY_RESOURCE_DRAFT, { ...EMPTY_RESOURCE_DRAFT })).toBe(true);
  });

  it('reads a saved link back into an editable draft', () => {
    const resource = FREE_RESOURCES[0]!;
    const draft = draftFromResource(resource);
    expect(draft.name).toBe(resource.name);
    expect(draft.sourceUrl).toBe(resource.source?.url ?? '');
  });

  it('says where the links are saved', () => {
    expect(resourceSyncLabel('loading', 0, false)).toBe('Opening the library…');
    expect(resourceSyncLabel('database', 1, false)).toBe('1 link is still on this browser');
    expect(resourceSyncLabel('database', 3, false)).toBe('3 links are still on this browser');
    expect(resourceSyncLabel('memory', 0, false)).toBe('Saved for this server session');
    expect(resourceSyncLabel('offline', 0, false)).toBe('On this browser');
    expect(resourceSyncLabel('database', 0, true)).toBe('Your links are saved privately');
    expect(resourceSyncLabel('offline', 0, true)).toBe('Private workspace unavailable');
  });

  it('says why the shelves are empty', () => {
    const view = { query: '', narrowed: false, showArchived: false, archivedCount: 0 };
    expect(resourceEmptyMessage(view)).toBe('No links in the library yet.');
    expect(resourceEmptyMessage({ ...view, narrowed: true })).toBe('No links match these filters.');
    expect(resourceEmptyMessage({ ...view, query: ' rust ', narrowed: true })).toBe(
      'No matches for “rust”',
    );
    expect(
      resourceEmptyMessage({ ...view, query: 'rust', narrowed: true, showArchived: true }),
    ).toBe('No archived links.');
    expect(
      resourceEmptyMessage({ query: 'rust', narrowed: true, showArchived: true, archivedCount: 2 }),
    ).toBe('No matches for “rust”');
  });
});
