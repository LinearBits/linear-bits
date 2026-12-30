/**
 * schema.org JSON-LD builders.
 *
 * Structured data is the one channel read identically by classic search
 * (rich results) and by answer engines (grounding an LLM's claim about the
 * page). Both reward the same thing: stable entity identity. Every node here
 * carries an `@id` derived from the canonical origin, and cross-links by `@id`
 * rather than by repeating the entity — so "LinearBits" resolves to one
 * organization across every page instead of ten look-alike copies.
 *
 * Builders are pure and return plain objects. Emitting them is the caller's job
 * (`usePageSeo({ structuredData })` at runtime, `JSON.stringify` at build time).
 */
import {
  LOGO_PATH,
  OG_IMAGE_PATH,
  PLATFORM_DESCRIPTION,
  PLATFORM_SUMMARY,
  REFERENCE_SITE_OPERATOR,
  LEARN_NAME,
  SITE_ABSTRACT,
  SITE_AUTHOR,
  SITE_LANGUAGE,
  SITE_NAME,
  absoluteUrl,
  deploymentCopy,
  deploymentShareImageAlt,
  siteOperator,
  type SiteOperator,
} from './site.ts';

/** A single schema.org node. Values stay `unknown` — the shape is the vocabulary's business. */
export type JsonLdNode = Record<string, unknown>;

/** A `@graph` document, ready to serialize into a `application/ld+json` tag. */
export interface JsonLdGraph extends JsonLdNode {
  '@context': 'https://schema.org';
  '@graph': JsonLdNode[];
}

/** Stable `@id` anchors. Shared so every builder points at the same entities. */
export const ORGANIZATION_ID = '#organization';
export const WEBSITE_ID = '#website';

export function id(origin: string, anchor: string): string {
  return `${absoluteUrl(origin, '/')}${anchor}`;
}

/** `{ '@id': … }` reference — how one node cites another without duplicating it. */
export function ref(value: string): JsonLdNode {
  return { '@id': value };
}

/** Drop keys whose value is undefined so optional fields never emit `null`. */
export function compact(node: JsonLdNode): JsonLdNode {
  return Object.fromEntries(Object.entries(node).filter(([, value]) => value !== undefined));
}

/**
 * The publisher entity. One per site; every other node references it by `@id`.
 * It is the company, so it carries the platform summary; Learn's own abstract
 * stays on the SoftwareApplication node the `/home` landing publishes.
 */
export function organizationNode(origin: string, operator = siteOperator(origin)): JsonLdNode {
  const name = operator.productName ?? SITE_NAME;
  const reference = operator === REFERENCE_SITE_OPERATOR;
  return compact({
    '@type': 'Organization',
    '@id': id(origin, ORGANIZATION_ID),
    name: reference ? SITE_NAME : (operator.name ?? name),
    alternateName: !reference && operator.name && operator.name !== name ? name : undefined,
    url: absoluteUrl(origin, '/'),
    logo: absoluteUrl(origin, operator.logoPath ?? LOGO_PATH),
    description: operator.description ?? deploymentCopy(PLATFORM_SUMMARY, operator),
    founder: operator.authorName
      ? { '@type': 'Person', name: operator.authorName }
      : reference
        ? { '@type': 'Person', name: SITE_AUTHOR }
        : undefined,
    sameAs: operator.socialLinks.length ? operator.socialLinks.map(({ url }) => url) : undefined,
  });
}

/**
 * The site entity. Carries the abstract an answer engine quotes for "what is X?".
 * The site root is the company platform, so it mirrors index.html's static head.
 */
function webSiteNode(origin: string, operator: SiteOperator): JsonLdNode {
  const name = operator.productName ?? SITE_NAME;
  return {
    '@type': 'WebSite',
    '@id': id(origin, WEBSITE_ID),
    name,
    url: absoluteUrl(origin, '/'),
    description: deploymentCopy(PLATFORM_DESCRIPTION, operator),
    abstract: operator.description ?? deploymentCopy(PLATFORM_SUMMARY, operator),
    inLanguage: SITE_LANGUAGE,
    publisher: ref(id(origin, ORGANIZATION_ID)),
  };
}

/**
 * Wrap nodes into a `@graph` document. The site-wide Organization and WebSite
 * nodes are always included so a page is self-describing even when it is the
 * only one an engine fetched.
 */
export function seoGraph(
  origin: string,
  nodes: readonly JsonLdNode[],
  operator = siteOperator(origin),
): JsonLdGraph {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      organizationNode(origin, operator),
      webSiteNode(origin, operator),
      ...nodes.map((node) => {
        if (node['@type'] === 'SoftwareApplication' && node['@id'] === id(origin, '#app')) {
          return {
            ...node,
            name: operator.productName ?? LEARN_NAME,
            description: operator.description ?? deploymentCopy(SITE_ABSTRACT, operator),
          };
        }
        const primaryImage = node.primaryImageOfPage as JsonLdNode | undefined;
        if (
          node['@type'] === 'WebPage' &&
          primaryImage?.url === absoluteUrl(origin, OG_IMAGE_PATH)
        ) {
          return {
            ...node,
            primaryImageOfPage: {
              ...primaryImage,
              url: absoluteUrl(origin, operator.shareImagePath ?? OG_IMAGE_PATH),
              caption: deploymentShareImageAlt(operator),
            },
          };
        }
        return node;
      }),
    ],
  };
}
