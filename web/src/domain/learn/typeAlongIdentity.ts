import { canonicalItemId } from '@/lib/content/itemAliases';

/**
 * Persistence-key prefixes used by TypeAlong surfaces that are not catalog
 * item ids. Course gates + `/api/typealong-progress` must target the real item.
 *
 * A prefix belongs here only while no catalog item id starts with it: the result
 * of this function is what the client syncs, and it is applied to ids that are
 * already canonical (server rows, stored records), so it must not destroy a real
 * one. `pattern-` was listed, but the Algorithm Patterns course publishes 24
 * readings named `pattern-*`; stripping it merged their progress into the
 * same-named problem or into an id that does not exist. The pattern panel passes
 * its curriculum id explicitly, so nothing needs the mapping. The Go twin is
 * `typeAlongSurfacePrefixes`; typeAlongIdentity.test.ts and
 * TestTypeAlongSurfacePrefixesDoNotShadowCatalogIDs guard both.
 */
const TYPEALONG_SURFACE_PREFIXES = [
  'aside-',
  'copy-',
  'mobile-read-',
  'overview-',
  'ref-',
] as const;

export function curriculumItemIdForTypeAlong(
  persistenceItemId: string,
  curriculumItemId?: string,
): string {
  const id = surfaceItemId(persistenceItemId, curriculumItemId);
  return id && canonicalItemId(id);
}

function surfaceItemId(persistenceItemId: string, curriculumItemId?: string): string {
  const explicit = curriculumItemId?.trim();
  if (explicit) return explicit;
  const id = persistenceItemId.trim();
  if (!id) return '';

  for (const prefix of TYPEALONG_SURFACE_PREFIXES) {
    if (id.startsWith(prefix)) {
      const rest = id.slice(prefix.length).trim();
      if (rest) return rest;
    }
  }

  // Numbered lesson snippet keys: lesson-<itemId>-<n>
  const lesson = /^lesson-(.+)-\d+$/.exec(id);
  if (lesson?.[1]) return lesson[1];

  return id;
}
