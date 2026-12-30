import {
  LEARN_LANDING_PATH,
  OG_IMAGE_ALT,
  OG_IMAGE_HEIGHT,
  OG_IMAGE_PATH,
  OG_IMAGE_WIDTH,
  LEARN_NAME,
  SITE_ABSTRACT,
  SITE_AUTHOR,
  SITE_LANGUAGE,
  absoluteUrl,
  siteOperator,
} from './site.ts';
import {
  ORGANIZATION_ID,
  WEBSITE_ID,
  compact,
  id,
  ref,
  type JsonLdNode,
} from './structuredDataGraph.ts';

export {
  organizationNode,
  seoGraph,
  type JsonLdGraph,
  type JsonLdNode,
} from './structuredDataGraph.ts';

export interface WebPageInput {
  path: string;
  name: string;
  description: string;
  /** Breadcrumb trail excluding Home, which is prepended. Order: shallow → deep. */
  breadcrumb?: readonly { name: string; path: string }[];
  /** ISO-8601 date the page's content last changed, when the app knows it. */
  dateModified?: string;
}

/** The page itself, bound to the site and organization by `@id`. */
export function webPageNode(origin: string, input: WebPageInput): JsonLdNode {
  const url = absoluteUrl(origin, input.path);
  return compact({
    '@type': 'WebPage',
    '@id': `${url}#webpage`,
    url,
    name: input.name,
    description: input.description,
    inLanguage: SITE_LANGUAGE,
    isPartOf: ref(id(origin, WEBSITE_ID)),
    about: ref(id(origin, ORGANIZATION_ID)),
    primaryImageOfPage: {
      '@type': 'ImageObject',
      url: absoluteUrl(origin, OG_IMAGE_PATH),
      width: OG_IMAGE_WIDTH,
      height: OG_IMAGE_HEIGHT,
      caption: OG_IMAGE_ALT,
    },
    dateModified: input.dateModified,
    breadcrumb: input.breadcrumb?.length
      ? ref(`${absoluteUrl(origin, input.path)}#breadcrumb`)
      : undefined,
  });
}

/**
 * Breadcrumb trail. Home is prepended automatically, so callers pass only the
 * trail below it — matching what the page's own back-navigation shows.
 */
export function breadcrumbNode(
  origin: string,
  pagePath: string,
  trail: readonly { name: string; path: string }[],
): JsonLdNode {
  const crumbs = [{ name: 'Home', path: '/' }, ...trail];
  return {
    '@type': 'BreadcrumbList',
    '@id': `${absoluteUrl(origin, pagePath)}#breadcrumb`,
    itemListElement: crumbs.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: absoluteUrl(origin, crumb.path),
    })),
  };
}

export interface CourseInput {
  /** Course id — becomes the `@id` fragment, so it must be stable. */
  id: string;
  name: string;
  description: string;
  /** Path the course is reachable at, e.g. "/learn/map". */
  path: string;
  /** Topic names, surfaced as the syllabus. */
  topics?: readonly string[];
  /**
   * True only when the WHOLE course is open without paying. Omitted otherwise —
   * this used to be hardcoded `true` for every course while most of the library
   * is behind Pro, which is a misstatement Google reads as a paywall signal.
   * A partly-free course asserts nothing rather than claiming either extreme.
   */
  accessibleForFree?: boolean;
  /**
   * Total estimated minutes across the course's items, from the catalog's own
   * per-item estimates. Omitted when the catalog has none — the previous
   * hardcoded `PT2H` was the same figure for a 3-item course and a 60-item one.
   */
  workloadMinutes?: number;
}

/** Minutes → an ISO 8601 duration schema.org accepts ("PT4H30M"). */
function isoDuration(minutes: number): string | undefined {
  const total = Math.round(minutes);
  if (!Number.isFinite(total) || total <= 0) return undefined;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  // `total > 0` above guarantees at least one component, so the string is never
  // the bare "PT" that schema.org would reject.
  return `PT${hours ? `${hours}H` : ''}${rest ? `${rest}M` : ''}`;
}

/**
 * A course in the curriculum. `hasCourseInstance` is what Google's Course rich
 * result requires; without it the node is valid schema but ineligible.
 */
export function courseNode(origin: string, input: CourseInput): JsonLdNode {
  const url = absoluteUrl(origin, input.path);
  return compact({
    '@type': 'Course',
    '@id': `${url}#course-${input.id}`,
    name: input.name,
    description: input.description,
    url,
    provider: ref(id(origin, ORGANIZATION_ID)),
    inLanguage: SITE_LANGUAGE,
    isAccessibleForFree: input.accessibleForFree === true ? true : undefined,
    teaches: input.topics?.length ? [...input.topics] : undefined,
    hasCourseInstance: compact({
      '@type': 'CourseInstance',
      courseMode: 'online',
      courseWorkload: input.workloadMinutes ? isoDuration(input.workloadMinutes) : undefined,
    }),
  });
}

export interface ListItemInput {
  name: string;
  /** Absolute path, or omit for an unlinked entry. */
  path?: string;
  description?: string;
}

/**
 * An ordered list of what a hub page contains. This is how a listing page tells
 * an answer engine what it covers without the engine having to crawl every
 * child route.
 */
export function itemListNode(
  origin: string,
  pagePath: string,
  name: string,
  items: readonly ListItemInput[],
): JsonLdNode {
  return {
    '@type': 'ItemList',
    '@id': `${absoluteUrl(origin, pagePath)}#itemlist`,
    name,
    numberOfItems: items.length,
    itemListOrder: 'https://schema.org/ItemListOrderAscending',
    itemListElement: items.map((item, index) =>
      compact({
        '@type': 'ListItem',
        position: index + 1,
        name: item.name,
        description: item.description,
        url: item.path ? absoluteUrl(origin, item.path) : undefined,
      }),
    ),
  };
}

export interface LearningResourceInput {
  path: string;
  name: string;
  description: string;
  teaches: string;
  image?: string;
  difficulty?: string;
  accessibleForFree?: boolean;
}

/** A public lesson or practice preview with a concrete learning objective. */
export function learningResourceNode(origin: string, input: LearningResourceInput): JsonLdNode {
  const url = absoluteUrl(origin, input.path);
  const image = input.image
    ? /^https?:\/\//i.test(input.image)
      ? input.image
      : absoluteUrl(origin, input.image)
    : undefined;
  return compact({
    '@type': 'LearningResource',
    '@id': `${url}#learning-resource`,
    name: input.name,
    description: input.description,
    url,
    inLanguage: SITE_LANGUAGE,
    provider: ref(id(origin, ORGANIZATION_ID)),
    teaches: input.teaches,
    educationalLevel: input.difficulty,
    isAccessibleForFree: input.accessibleForFree === true ? true : undefined,
    image,
  });
}

export interface ArticleInput {
  path: string;
  title: string;
  description: string;
  image?: string | undefined;
  imageWidth?: number | undefined;
  imageHeight?: number | undefined;
  imageAlt?: string | undefined;
  datePublished?: string | undefined;
  dateModified?: string | undefined;
  author?: string | undefined;
  category?: string | undefined;
  series?: string | undefined;
  wordCount?: number | undefined;
}

/** An authored research article or technical guide. */
export function articleNode(
  origin: string,
  input: ArticleInput,
  operator = siteOperator(origin),
): JsonLdNode {
  const url = absoluteUrl(origin, input.path);
  const image = input.image
    ? /^https?:\/\//i.test(input.image)
      ? input.image
      : absoluteUrl(origin, input.image)
    : undefined;
  return compact({
    '@type': 'TechArticle',
    '@id': `${url}#article`,
    url,
    headline: input.title,
    name: input.title,
    description: input.description,
    inLanguage: SITE_LANGUAGE,
    mainEntityOfPage: url,
    author: {
      '@type': 'Person',
      name: input.author ?? operator.authorName ?? SITE_AUTHOR,
    },
    publisher: ref(id(origin, ORGANIZATION_ID)),
    datePublished: input.datePublished,
    dateModified: input.dateModified ?? input.datePublished,
    articleSection: input.category,
    partOfSeries: input.series
      ? {
          '@type': 'CreativeWorkSeries',
          name: input.series,
        }
      : undefined,
    image: image
      ? compact({
          '@type': 'ImageObject',
          url: image,
          width: input.imageWidth,
          height: input.imageHeight,
          caption: input.imageAlt,
        })
      : undefined,
    wordCount: input.wordCount,
  });
}

export interface FaqEntry {
  question: string;
  /** Plain-text answer. Keep it self-contained — it is quoted without the page around it. */
  answer: string;
}

/**
 * Question/answer pairs. The single highest-yield node for answer engines: it
 * hands them a pre-written, attributable answer instead of making them
 * paraphrase prose.
 */
export function faqNode(
  origin: string,
  pagePath: string,
  entries: readonly FaqEntry[],
): JsonLdNode {
  return {
    '@type': 'FAQPage',
    '@id': `${absoluteUrl(origin, pagePath)}#faq`,
    mainEntity: entries.map((entry) => ({
      '@type': 'Question',
      name: entry.question,
      acceptedAnswer: { '@type': 'Answer', text: entry.answer },
    })),
  };
}

export interface OfferInput {
  name: string;
  price: number;
  priceCurrency: string;
  /** ISO-8601 duration, e.g. "P1M" for monthly. Omit for one-off or free plans. */
  billingDuration?: string;
  description?: string;
}

/** Published learning is free; saved personalization has a separate Pro offer. */
function freeTierPriceSpecification(priceCurrency: string): JsonLdNode {
  return {
    '@type': 'UnitPriceSpecification',
    price: 0,
    priceCurrency,
  };
}

/**
 * Learn as a product, with its plans. Powers the price/rating result shape. Its
 * landing is `/home`; the site root is the company platform.
 */
export function softwareApplicationNode(
  origin: string,
  offers: readonly OfferInput[] = [],
): JsonLdNode {
  return compact({
    '@type': 'SoftwareApplication',
    '@id': id(origin, '#app'),
    name: LEARN_NAME,
    description: SITE_ABSTRACT,
    url: absoluteUrl(origin, LEARN_LANDING_PATH),
    applicationCategory: 'EducationalApplication',
    operatingSystem: 'Web browser',
    inLanguage: SITE_LANGUAGE,
    publisher: ref(id(origin, ORGANIZATION_ID)),
    offers: offers.length
      ? offers.map((offer) =>
          compact({
            '@type': 'Offer',
            name: offer.name,
            price: offer.price,
            priceCurrency: offer.priceCurrency,
            description: offer.description,
            availability: 'https://schema.org/InStock',
            url: absoluteUrl(origin, '/pricing'),
            ...(offer.billingDuration
              ? {
                  priceSpecification: {
                    '@type': 'UnitPriceSpecification',
                    price: offer.price,
                    priceCurrency: offer.priceCurrency,
                    billingDuration: offer.billingDuration,
                  },
                }
              : offer.price === 0
                ? { priceSpecification: freeTierPriceSpecification(offer.priceCurrency) }
                : {}),
          }),
        )
      : undefined,
  });
}

export interface DefinedTermInput {
  term: string;
  definition: string;
  /** Category the term is filed under, e.g. "Databases". */
  category?: string;
}

/**
 * Glossary entries. Answer engines resolve "what is a trie?" against
 * `DefinedTerm` nodes far more reliably than against body prose.
 */
export function definedTermSetNode(
  origin: string,
  pagePath: string,
  name: string,
  terms: readonly DefinedTermInput[],
): JsonLdNode {
  const setId = `${absoluteUrl(origin, pagePath)}#terms`;
  return {
    '@type': 'DefinedTermSet',
    '@id': setId,
    name,
    hasDefinedTerm: terms.map((term) =>
      compact({
        '@type': 'DefinedTerm',
        name: term.term,
        description: term.definition,
        inDefinedTermSet: ref(setId),
        termCode: term.category,
      }),
    ),
  };
}
