/**
 * AI crawler policy.
 *
 * Modern robots.txt has two application-managed audiences, and treating them as one is the mistake
 * that either hides the site from answer engines or donates the whole corpus to
 * model training:
 *
 *  - **Answer engines** fetch a page to answer a question *now* and cite it.
 *    They send referral traffic and are the AI-era equivalent of search
 *    ranking, so they get the same access as Googlebot.
 *  - **Training crawlers** bulk-collect text for future model training. They
 *    can read the same public pages, but not account, admin, or token routes.
 *
 * The two are separate user-agent tokens even within one vendor — `Applebot`
 * powers Siri/Spotlight while `Applebot-Extended` is training-only, and
 * `Google-Extended` gates Gemini training WITHOUT affecting Google Search
 * ranking. That separation is what makes the split policy below safe.
 *
 * Cloudflare's bot policy must match this route policy on proxied hostnames.
 */

export type CrawlerPurpose =
  /** Fetches to answer a live user question, and cites the source. */
  | 'answer-engine'
  /** Bulk-collects text for model training. No referral, no citation. */
  | 'training';

export interface CrawlerPolicy {
  /** robots.txt `User-agent` token, verbatim (matching is case-insensitive). */
  userAgent: string;
  /** Vendor/product this token belongs to, for the generated comment. */
  vendor: string;
  purpose: CrawlerPurpose;
}

/**
 * Answer engines. Allowed on the same paths as any search crawler, because
 * being fetchable is the entire mechanism by which the site gets cited.
 */
const ANSWER_ENGINES: readonly CrawlerPolicy[] = [
  { userAgent: 'OAI-SearchBot', vendor: 'OpenAI — ChatGPT search index', purpose: 'answer-engine' },
  { userAgent: 'ChatGPT-User', vendor: 'OpenAI — user-initiated fetch', purpose: 'answer-engine' },
  {
    userAgent: 'Claude-User',
    vendor: 'Anthropic — user-initiated fetch',
    purpose: 'answer-engine',
  },
  {
    userAgent: 'Claude-SearchBot',
    vendor: 'Anthropic — search result fetch',
    purpose: 'answer-engine',
  },
  { userAgent: 'PerplexityBot', vendor: 'Perplexity — search index', purpose: 'answer-engine' },
  {
    userAgent: 'Perplexity-User',
    vendor: 'Perplexity — user-initiated fetch',
    purpose: 'answer-engine',
  },
  { userAgent: 'DuckAssistBot', vendor: 'DuckDuckGo — DuckAssist', purpose: 'answer-engine' },
  { userAgent: 'MistralAI-User', vendor: 'Mistral — Le Chat fetch', purpose: 'answer-engine' },
  { userAgent: 'Applebot', vendor: 'Apple — Siri & Spotlight', purpose: 'answer-engine' },
  { userAgent: 'YouBot', vendor: 'You.com — search & citations', purpose: 'answer-engine' },
  {
    userAgent: 'Meta-ExternalFetcher',
    vendor: 'Meta — user-initiated fetch',
    purpose: 'answer-engine',
  },
  {
    userAgent: 'Meta-WebIndexer',
    vendor: 'Meta — Meta AI search index',
    purpose: 'answer-engine',
  },
  {
    userAgent: 'Google-CloudVertexBot',
    vendor: 'Google — Vertex AI Search & grounding',
    purpose: 'answer-engine',
  },
];

/** Training crawlers get public pages under the same private-path exclusions. */
const TRAINING_CRAWLERS: readonly CrawlerPolicy[] = [
  { userAgent: 'GPTBot', vendor: 'OpenAI — model training', purpose: 'training' },
  { userAgent: 'ClaudeBot', vendor: 'Anthropic — model training', purpose: 'training' },
  {
    userAgent: 'Google-Extended',
    vendor: 'Google — Gemini training (not Search)',
    purpose: 'training',
  },
  {
    userAgent: 'Applebot-Extended',
    vendor: 'Apple — model training (not Siri)',
    purpose: 'training',
  },
  { userAgent: 'Meta-ExternalAgent', vendor: 'Meta — model training', purpose: 'training' },
  { userAgent: 'CCBot', vendor: 'Common Crawl — open training corpus', purpose: 'training' },
  { userAgent: 'Bytespider', vendor: 'ByteDance — model training', purpose: 'training' },
  { userAgent: 'Diffbot', vendor: 'Diffbot — knowledge graph scrape', purpose: 'training' },
  { userAgent: 'Omgilibot', vendor: 'Webz.io — dataset resale', purpose: 'training' },
  { userAgent: 'ImagesiftBot', vendor: 'Imagesift — image dataset', purpose: 'training' },
  { userAgent: 'anthropic-ai', vendor: 'Anthropic — retired training token', purpose: 'training' },
  { userAgent: 'cohere-ai', vendor: 'Cohere — model training', purpose: 'training' },
  {
    userAgent: 'Amazonbot',
    vendor: 'Amazon — Alexa search & foundation models',
    purpose: 'training',
  },
  { userAgent: 'PanguBot', vendor: 'Huawei — model training', purpose: 'training' },
  { userAgent: 'Timpibot', vendor: 'Timpi — dataset crawl', purpose: 'training' },
];

export const AI_CRAWLERS: readonly CrawlerPolicy[] = [...ANSWER_ENGINES, ...TRAINING_CRAWLERS];

export function crawlersByPurpose(purpose: CrawlerPurpose): readonly CrawlerPolicy[] {
  return AI_CRAWLERS.filter((crawler) => crawler.purpose === purpose);
}

/**
 * Google's ad landing-page crawlers. Deliberately NOT part of `AI_CRAWLERS` —
 * these index nothing and answer nothing; they fetch the destination of a paid
 * click to score its landing-page experience.
 *
 * They need their own group because the organic policy and the ad policy
 * genuinely disagree. `/start` is Disallowed above: it is an interactive,
 * session-scoped funnel with nothing to offer a search result — and it is
 * exactly where the ads point. AdsBot ignores the
 * wildcard group precisely so an advertiser cannot block their own ads by
 * accident, but relying on that silently means one future explicit AdsBot rule
 * turns every ad into "destination not crawlable". Saying it out loud is the
 * point of this list.
 */
export const AD_LANDING_CRAWLERS: readonly { userAgent: string; vendor: string }[] = [
  { userAgent: 'AdsBot-Google', vendor: 'Google Ads — desktop landing-page quality' },
  { userAgent: 'AdsBot-Google-Mobile', vendor: 'Google Ads — mobile landing-page quality' },
];
