import { decodeRoutePart, pagePath, pathnameRest } from '@/lib/navigation/appRoute';
import { findProFeature, type ProFeatureId } from './registry';
import type { ProFeature, ProFeatureEntry } from './types';

export function proFeaturePath(id: ProFeatureId): string {
  return `${pagePath('pro')}/${id}`;
}

export function proEntryHref(entry: ProFeatureEntry): string {
  return `${pagePath(entry.page)}${entry.to ?? ''}`;
}

export type ProLocation =
  | { readonly view: 'hub' }
  | { readonly view: 'feature'; readonly feature: ProFeature<ProFeatureId> }
  | { readonly view: 'missing' };

/** Which Pro page a pathname names: the hub, one feature, or nothing that exists. */
export function parseProLocation(pathname: string): ProLocation {
  const [, slug, ...rest] = pathnameRest(pathname).split('/');
  if (!slug) return { view: 'hub' };
  const feature = rest.length === 0 ? findProFeature(decodeRoutePart(slug)) : null;
  return feature ? { view: 'feature', feature } : { view: 'missing' };
}
