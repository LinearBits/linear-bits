/**
 * Site identity — the single source of truth for every surface that names the
 * product to a machine: `<head>` meta, schema.org JSON-LD, robots.txt, the
 * sitemap, and llms.txt.
 *
 * Nothing here may import from the app. These constants are consumed both at
 * runtime (React routes) and at build time (scripts/build-seo-assets.mts under
 * vite-node), so the module stays pure data.
 */

/** Brand name, as it should appear in search results and answer-engine citations. */
export const SITE_NAME = 'LinearBits';

/** Suffix appended to every route title. Kept short — search engines truncate ~60 chars. */
export const TITLE_SUFFIX = `· ${SITE_NAME}`;

export const SITE_TAGLINE = 'Remember the pattern on interview day';

/**
 * Learn's `document.title`: the `/home` landing's title and the head every Learn
 * route falls back to. The site root is the company platform — see PLATFORM_TITLE.
 */
export const DEFAULT_TITLE = `${SITE_NAME} — ${SITE_TAGLINE}`;

/** Learn's meta description: the `/home` landing and the Learn fallback. */
export const DEFAULT_DESCRIPTION =
  'You solved it once. Can you still write it? Walk a memory room, rebuild the code notes-away, and review on a schedule so interview day isn’t blank.';

/** Learn's landing page. The site root (`/`) is the company platform. */
export const LEARN_LANDING_PATH = '/home';

/**
 * The site root (`/`) is the unified company platform, not Learn. Its title,
 * description and summary are index.html's static head (mirrored by hand and
 * pinned by indexHtml.test.ts), the `home` route row, and the site-wide
 * Organization/WebSite JSON-LD. Copy follows the platform hero in
 * src/apps/erp/shell/public/PublicSitePages.tsx.
 */
export const PLATFORM_TITLE = `${SITE_NAME} — Tech Interview Preparation and Career Platform`;

export const PLATFORM_DESCRIPTION =
  'Master Data Structures, System Design, Full-Stack prep, and Company Loops in one platform — with Jobs, Resumes, and Pipeline built in, plus Linear ERP.';

export const PLATFORM_SUMMARY =
  `${SITE_NAME} is a tech interview preparation and career platform. One account covers ` +
  'DSA and Memory Rooms, a 160-skill Full-Stack Tech Hub, System Design, Company Loops, and ' +
  'Job Search, Resumes, and Application Pipeline — alongside Linear ERP as an independent business suite.';

/**
 * One paragraph an answer engine can quote verbatim when asked "what is
 * LinearBits?". Written to be self-contained: no pronouns pointing at
 * surrounding page context, no marketing superlatives to strip out.
 */
// No problem count here: llms.txt states the exact figure from the catalog, and
// a second hand-maintained number would only drift away from it.
export const SITE_ABSTRACT =
  'LinearBits is a memory system for data structures and algorithms, built for the gap between ' +
  'solving a problem and still being able to write it months later. Every pattern gets a place — ' +
  'a guide and a district in BigO City — and every problem an illustrated room. LinearBits takes ' +
  'the notes away, checks whether the move can be rebuilt in an in-browser code studio, and ' +
  'returns each concept on a spaced-repetition schedule so it can be recalled on interview day.';

/**
 * Public access policy used by crawler-facing copy.
 *
 * The SEO strings below carry no library or free-set count: they ship as static
 * HTML, and a typed number drifts from the catalog the moment either changes
 * (the "391 / 380+ / 20 free" audit finding). Pages that show a number render
 * it from `useSiteStats()`; `staticCopyCounts.test.ts` keeps them out of here.
 */
export const LEARNING_ACCESS_CLAIM =
  'Every Easy problem, lesson, reference solution, Memory Room, Doodle, and recall practice session is free, with your progress saved in this browser. ' +
  'Pro unlocks all Medium and Hard problems, saves your learning to your account on every device, and adds hosted code execution and verification, AI coaching, more live Canvas capacity, and managed Jobs tools.';

/**
 * Courses dashboard pitch. The live page and SEO both quote this so a
 * crawler cannot sell a different page than the one the visitor opens.
 */
export const COURSE_MAP_PROMISE =
  'Browse lessons, practice problems and checkpoints without signing in.';

/** Mind maps hub pitch — landing toolkit, SEO, and the live list stay aligned. */
export const MIND_MAPS_PROMISE =
  'See the whole chapter as one picture — the moves, the traps, which room sits where. Every map is free to explore.';

/** Certifications hub pitch — search results quote the same award as the live page. */
export const CERTIFICATIONS_PROMISE =
  'Practice every track free, with progress saved in this browser. Pro saves it to your account and includes verified DSA awards.';

/** City cast (Pattern Verse) pitch — landing, SEO, and the live hero stay aligned. */
export const CITY_CAST_PROMISE =
  'Meet a guide. See their world. Remember the pattern. Free to explore without an account.';

/** Memory language hub pitch — landing toolkit and SEO quote the same city. */
export const MEMORY_LANGUAGE_PROMISE =
  'Read the signs of BigO City through picture quizzes, then use the pattern in a practice room.';

/** Memory House pitch — landing, foyer SEO, and the toolkit stay one sentence. */
export const MEMORY_HOUSE_PROMISE =
  'Walk the house and explore published Memory Rooms with no account.';

/** Scene Book pitch — landing, the live masthead, and SEO stay one sentence. */
export const SCENE_BOOK_PROMISE =
  'The room contract: anchor, invariant, cost. Browse every published scene free.';

/** Memory alphabet pitch — guests can try; an account keeps the board. */
export const MEMORY_ALPHABET_PROMISE =
  'One picture for every digit and letter — the pegs you hang a Memory House room on. Try it free; Pro saves your choices to your account.';

/** Public name for `/learn/dojo` while problem Recall sessions stay retired. */
export const DOJO_HUB_LABEL = 'Game Dojos';

/** Game Dojos pitch. */
export const DOJO_PROMISE =
  'Play every published pattern game with no account. Results save in this browser; Pro saves them to your account.';

/** Longer Game Dojos summary for search and answer engines. */
export const DOJO_SUMMARY =
  'Hands-on pattern games for recognizing algorithm moves under time pressure. Play published sessions free with results saved in this browser, or save them to your account with Pro.';

/** Sidebar and document name for `/learn/problems` — a gallery into memory rooms. */
export const MEMORY_GALLERY_LABEL = 'Memory gallery';

/** Memory gallery pitch — readable without an account. */
export const FREE_PROBLEMS_PROMISE =
  'Explore Easy interview problems, lessons, visual explanations, and Memory Rooms for free — with previews of Medium and Hard problems.';

export const SITE_AUTHOR = 'Ahmed Abdelmaaboud';

/** BCP-47 tag for `<html lang>` and sitemap/hreflang alternates. */
export const SITE_LANGUAGE = 'en';

/** Production origin. Overridden per-environment by `VITE_PUBLIC_APP_URL`. */
export const CANONICAL_ORIGIN = 'https://linearbits.com';

/** Site-wide share image, resolved against the public origin. */
export const OG_IMAGE_PATH = '/og-image.png';
export const OG_IMAGE_ALT = 'LinearBits — remember the pattern on interview day';
export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;

/** Logo used as the Organization mark in structured data. */
export const LOGO_PATH = '/assets/logo-icon-256.webp';

export const SITE_SOCIAL_PROFILES = [
  { label: 'LinkedIn', url: 'https://www.linkedin.com/company/linearbits/' },
  { label: 'Instagram', url: 'https://www.instagram.com/linearbits/' },
  { label: 'Facebook', url: 'https://www.facebook.com/linearbits/' },
] as const;

/**
 * The one address a person can write to — footer, about page, and every support
 * fallback (a subscriber who cannot reach the Stripe portal still has to be able
 * to cancel). Kept here rather than re-typed per surface so it can never drift.
 */
export const SITE_CONTACT_EMAIL = 'hello@linearbits.com';

export interface SiteOperator {
  name?: string | undefined;
  productName?: string | undefined;
  tagline?: string | undefined;
  description?: string | undefined;
  logoPath?: string | undefined;
  icon192Path?: string | undefined;
  icon512Path?: string | undefined;
  shareImagePath?: string | undefined;
  authorName?: string | undefined;
  contactEmail?: string | undefined;
  securityEmail?: string | undefined;
  socialLinks: readonly { label: string; url: string }[];
}

export const REFERENCE_SITE_OPERATOR: SiteOperator = {
  name: 'Linear Bits LLC',
  authorName: SITE_AUTHOR,
  contactEmail: SITE_CONTACT_EMAIL,
  securityEmail: 'security@linearbits.com',
  socialLinks: SITE_SOCIAL_PROFILES,
};

function validPublicImagePath(value: unknown, formats: string): boolean {
  if (value === undefined) return true;
  if (typeof value !== 'string' || value.trim() !== value) return false;
  return new RegExp(`^(?:/[a-z0-9_-][a-z0-9_.-]*)+\\.(?:${formats})$`, 'i').test(value);
}

export function siteOperator(origin: string, setting?: string): SiteOperator {
  if (!setting?.trim()) {
    return origin === CANONICAL_ORIGIN ? REFERENCE_SITE_OPERATOR : { socialLinks: [] };
  }
  const fail = () =>
    new Error(
      'VITE_PUBLIC_OPERATOR must contain a name and valid optional branding, author, emails, and HTTPS social links.',
    );
  let parsed: Partial<SiteOperator>;
  try {
    parsed = JSON.parse(setting);
  } catch {
    throw fail();
  }
  if (
    !parsed ||
    typeof parsed !== 'object' ||
    typeof parsed.name !== 'string' ||
    !parsed.name.trim()
  ) {
    throw fail();
  }
  for (const text of [parsed.productName, parsed.tagline, parsed.description, parsed.authorName]) {
    if (text !== undefined && (typeof text !== 'string' || !text.trim())) throw fail();
  }
  if (
    !validPublicImagePath(parsed.logoPath, 'svg|png|webp') ||
    !validPublicImagePath(parsed.icon192Path, 'png') ||
    !validPublicImagePath(parsed.icon512Path, 'png') ||
    !validPublicImagePath(parsed.shareImagePath, 'png|jpe?g|webp')
  ) {
    throw fail();
  }
  for (const email of [parsed.contactEmail, parsed.securityEmail]) {
    if (
      email !== undefined &&
      (typeof email !== 'string' || !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email))
    ) {
      throw fail();
    }
  }
  const socialLinks = parsed.socialLinks ?? [];
  if (!Array.isArray(socialLinks)) throw fail();
  for (const link of socialLinks) {
    if (typeof link?.label !== 'string' || !link.label.trim() || typeof link.url !== 'string') {
      throw fail();
    }
    let url: URL;
    try {
      url = new URL(link.url);
    } catch {
      throw fail();
    }
    if (url.protocol !== 'https:' || url.username || url.password) throw fail();
  }
  return {
    name: parsed.name.trim(),
    productName: parsed.productName?.trim(),
    tagline: parsed.tagline?.trim(),
    description: parsed.description?.trim(),
    logoPath: parsed.logoPath,
    icon192Path: parsed.icon192Path,
    icon512Path: parsed.icon512Path,
    shareImagePath: parsed.shareImagePath,
    authorName: parsed.authorName?.trim(),
    contactEmail: parsed.contactEmail,
    securityEmail: parsed.securityEmail,
    socialLinks,
  };
}

export function deploymentTitle(title: string, operator: SiteOperator): string {
  if (title === DEFAULT_TITLE || (title === PLATFORM_TITLE && operator.tagline)) {
    return `${operator.productName ?? SITE_NAME} — ${operator.tagline ?? SITE_TAGLINE}`;
  }
  if (!operator.productName) return title;
  if (title === PLATFORM_TITLE) return `${operator.productName}${title.slice(SITE_NAME.length)}`;
  if (title.endsWith(TITLE_SUFFIX)) {
    return `${title.slice(0, -TITLE_SUFFIX.length)}· ${operator.productName}`;
  }
  return title;
}

export function deploymentCopy(text: string, operator: SiteOperator): string {
  if ((text === DEFAULT_DESCRIPTION || text === PLATFORM_DESCRIPTION) && operator.description) {
    return operator.description;
  }
  const { productName } = operator;
  return productName ? text.replaceAll(SITE_NAME, () => productName) : text;
}

export function deploymentShareImageAlt(operator: SiteOperator): string {
  if (operator.tagline) return `${operator.productName ?? SITE_NAME} — ${operator.tagline}`;
  return deploymentCopy(OG_IMAGE_ALT, operator);
}

/** Join a path onto an origin without doubling or dropping the separator. */
export function absoluteUrl(origin: string, path = '/'): string {
  const base = origin.replace(/\/+$/, '');
  const suffix = path.startsWith('/') ? path : `/${path}`;
  return `${base}${suffix}`;
}

/** Compose a route title: `"Pricing" → "Pricing · LinearBits"`. */
export function pageTitle(label: string): string {
  return `${label} ${TITLE_SUFFIX}`;
}

/** Longest title and description a result page shows whole; `routeShells.test.ts` holds every shell to them. */
const SEO_TITLE_BUDGET = 70;
const SEO_DESCRIPTION_BUDGET = 160;

function clipAtWord(text: string, budget: number): string {
  const head = text.slice(0, budget);
  const cut = head.slice(0, head.lastIndexOf(' ')).replace(/[\s,;:—–-]+$/, '');
  return `${cut}…`;
}

/**
 * Title for a page whose label is authored prose (an article headline) and so
 * has no length bound. Keeps the words over the site suffix, and only when the
 * label alone is still too long cuts it at a word boundary.
 */
export function fitPageTitle(label: string): string {
  const suffixed = pageTitle(label);
  if (suffixed.length <= SEO_TITLE_BUDGET) return suffixed;
  return label.length <= SEO_TITLE_BUDGET ? label : clipAtWord(label, SEO_TITLE_BUDGET);
}

/**
 * Meta description from authored prose of any length: the leading whole
 * sentences that fit, or a word-boundary cut when the first one alone does not.
 */
export function fitPageDescription(text: string): string {
  const full = text.trim();
  if (full.length <= SEO_DESCRIPTION_BUDGET) return full;
  let fitted = '';
  for (const sentence of full.match(/[^.!?]+[.!?]+(?:\s+|$)/g) ?? []) {
    if ((fitted + sentence).trimEnd().length > SEO_DESCRIPTION_BUDGET) break;
    fitted += sentence;
  }
  // Under ~a third of the budget reads as a stub in a result snippet.
  return fitted.trimEnd().length >= 60
    ? fitted.trimEnd()
    : clipAtWord(full, SEO_DESCRIPTION_BUDGET);
}
