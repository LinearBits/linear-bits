/**
 * The legal documents every paid surface has to link to.
 *
 * Bodies live in the admin CMS (rendered by shell/pages/PageView) and are seeded
 * by backend/db/migrations so the slugs resolve in every environment rather than only
 * wherever an admin happened to publish. This module is the single list the
 * footer, the sign-up consent line and the cookie banner all read from, so a
 * renamed slug can never leave one surface pointing at a 404.
 */
import { cmsPagePath, pagePath, type AppPage } from './appRoute';

export type LegalPage = {
  slug: string;
  /** Link label. Keep short — these render in a dense footer row. */
  label: string;
  /** Canonical public path. The CMS `/pages/*` route remains a compatibility alias. */
  route?: Extract<AppPage, 'terms' | 'privacy'>;
};

export const LEGAL_PAGES = {
  terms: { slug: 'terms', label: 'Terms', route: 'terms' },
  privacy: { slug: 'privacy', label: 'Privacy', route: 'privacy' },
  refunds: { slug: 'refunds', label: 'Refunds' },
  cookies: { slug: 'cookies', label: 'Cookies' },
} as const satisfies Record<string, LegalPage>;

export type LegalPageKey = keyof typeof LEGAL_PAGES;

export const LEGAL_PAGE_LIST: readonly LegalPage[] = Object.values(LEGAL_PAGES);

export function legalPagePath(page: LegalPage): string {
  return page.route ? pagePath(page.route) : cmsPagePath(page.slug);
}

export function legalPageHref(key: LegalPageKey): string {
  return legalPagePath(LEGAL_PAGES[key]);
}

export function legalPageCanonicalPath(slug: string): string {
  const page = LEGAL_PAGE_LIST.find((candidate) => candidate.slug === slug);
  if (!page) return cmsPagePath(slug);
  return legalPagePath(page);
}
