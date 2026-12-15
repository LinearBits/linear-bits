import { leadingChars } from '@/lib/utils/codePoints';

/**
 * Request and answer shapes for the gateway's `autotag` tool (topic tags from a
 * problem's prose), shared by the learner hook and the admin authoring form so
 * both ask with the same text and read the answer the same way.
 *
 * Contract: backend/internal/domains/learning/learning/ml_tools_llm.go, which
 * answers with the learner's own AI provider key (or the platform key for
 * staff) — payload `{title, body, top_k}`, answer
 * `{tags:[{tag,p}], threshold_hits:[tag]}` where `threshold_hits` are the tags
 * the model scored at p >= 0.5.
 */

/** Below this there is not enough prose for a topic read worth a request. */
const MIN_CHARS = 24;
const MAX_TITLE_CHARS = 300;
/** Well under the 64 KiB gateway cap; the opening prose carries the topic. */
const MAX_BODY_CHARS = 6000;
export const AUTOTAG_TOP_K = 8;

/** Unpaired UTF-16 surrogates; replaced so the request carries only valid UTF-8 text. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

export interface AutotagDocument {
  title: string;
  body: string;
}

function clean(text: string | null | undefined): string {
  return (text ?? '').replace(LONE_SURROGATE, '�').replace(/\s+/g, ' ').trim();
}

/**
 * The document the model reads, or null when there is too little prose.
 * Whitespace-only edits produce the same document, so they never re-ask.
 */
export function autotagDocument(
  title: string | null | undefined,
  bodyParts: readonly (string | null | undefined)[],
): AutotagDocument | null {
  const head = clean(title);
  const body = bodyParts.map(clean).filter(Boolean).join('\n');
  if (head.length + body.length < MIN_CHARS) return null;
  return { title: leadingChars(head, MAX_TITLE_CHARS), body: leadingChars(body, MAX_BODY_CHARS) };
}

/** Comma-separated tag field → its tags, trimmed, blanks dropped. */
export function splitTagList(value: string): string[] {
  return value
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean);
}

/** Appends one tag to a comma-separated tag field, keeping what was typed. */
export function appendToTagList(value: string, tag: string): string {
  const kept = value.replace(/[\s,]+$/, '');
  return kept ? `${kept}, ${tag}` : tag;
}

/**
 * The confident tags from an autotag answer — only its `threshold_hits`, never
 * the raw top-k — normalised, minus what the field already holds, at most
 * `limit`. Anything malformed reads as "no suggestions".
 */
export function pickAutotagTags(
  answer: unknown,
  {
    exclude = [],
    limit = 3,
    normalize = (tag: string) => tag.trim().toLowerCase() || null,
  }: {
    exclude?: readonly string[];
    limit?: number;
    normalize?: (tag: string) => string | null;
  } = {},
): string[] {
  if (!answer || typeof answer !== 'object') return [];
  const hits = (answer as { threshold_hits?: unknown }).threshold_hits;
  if (!Array.isArray(hits)) return [];
  const taken = new Set(exclude.map((tag) => normalize(tag)).filter(Boolean));
  const picked: string[] = [];
  for (const raw of hits) {
    if (picked.length >= limit) break;
    if (typeof raw !== 'string') continue;
    const tag = normalize(raw);
    if (!tag || taken.has(tag)) continue;
    taken.add(tag);
    picked.push(tag);
  }
  return picked;
}
