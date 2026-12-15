import type { JsonLdNode } from './structuredData';

/** What a page publishes to `<head>`; `usePageSeo` applies it and the SEO generator prerenders it. */
export interface PageSeoOptions {
  /** Full `document.title`, e.g. "Pricing · LinearBits". */
  title: string;
  /** Meta description; only set (and reflected into OG/Twitter) for indexable pages. */
  description?: string;
  /** Canonical path (e.g. "/pricing"); required to publish a canonical/og:url. */
  path?: string;
  /** Defaults to `noindex,nofollow` — most in-app routes are account/session views. */
  robots?: 'index,follow' | 'noindex,nofollow';
  /** `og:type`; defaults to `website`, which is also what unmount restores. */
  type?: 'website' | 'article';
  /** Route-specific social image. Absolute CDN URLs are supported. */
  image?: string;
  imageAlt?: string;
  /**
   * Route-level schema.org nodes. Wrapped in a `@graph` alongside the site-wide
   * Organization/WebSite entities so each page stays self-describing to a
   * crawler that fetched only that one URL. Cleared on unmount.
   */
  structuredData?: readonly JsonLdNode[];
  /** Set to false to disable updating page SEO metadata (e.g. when embedded in a hub). */
  enabled?: boolean | undefined;
}
