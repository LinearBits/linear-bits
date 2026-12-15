import { SAME_PROBLEM_TWINS, primaryTwinOf } from '@/lib/content/catalogTwins';
import { PUBLIC_PROBLEM_SLUGS, publicProblemSlug } from '@/content/publicProblemSlugs';
import type { PublicProblemPreview } from '@/content/publicProblemPreviews';
import { publicProblemRoomImageUrl } from '@/content/publicProblemPreviewAssets';
import type { UsePageSeoOptions } from '@/hooks/useDocumentTitle';
import {
  MEMORY_GALLERY_LABEL,
  SITE_NAME,
  breadcrumbNode,
  itemListNode,
  learningResourceNode,
  pageTitle,
  webPageNode,
  type SeoRoute,
} from '@/lib/seo';

export { MEMORY_GALLERY_LABEL };

const PUBLIC_PROBLEMS_PATH = '/learn/problems';

/** A problem's public page: its clean slug when it has one, else its item id. */
export function publicProblemPath(itemId: string): string {
  return `${PUBLIC_PROBLEMS_PATH}/${encodeURIComponent(publicProblemSlug(itemId))}`;
}

/**
 * The permanent moves the production server answers with a 301: a re-slugged
 * problem's old item-id URL → its slug URL, and a retired same-problem twin's
 * URL → the page of the primary it merged into (migration 375).
 * `build-seo-assets` writes them to `public/seo-redirects.json`.
 */
export function publicProblemRedirects(): Record<string, string> {
  const moves = new Map<string, string>();
  for (const itemId of Object.keys(PUBLIC_PROBLEM_SLUGS)) {
    moves.set(`${PUBLIC_PROBLEMS_PATH}/${encodeURIComponent(itemId)}`, publicProblemPath(itemId));
  }
  for (const { primary, twins } of SAME_PROBLEM_TWINS) {
    for (const twin of twins) {
      moves.set(`${PUBLIC_PROBLEMS_PATH}/${encodeURIComponent(twin)}`, publicProblemPath(primary));
    }
  }
  return Object.fromEntries([...moves].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/**
 * Where a gallery card opens its walkable room: the problem's own path, which
 * renders the room in place. It used to be `/learn/memory-rooms#p/{id}`, a
 * fragment search engines drop — every card and shell link pointed at one URL.
 */
export function publicMemoryRoomPath(itemId: string): string {
  return publicProblemPath(itemId);
}

/**
 * Hub words shared by the live page and the crawler shell. A different H1 in
 * seo-route-shells.json was the first sentence Google and a paid-ad click saw.
 */
export const PUBLIC_PROBLEMS_HUB_EYEBROW = 'Free to read · 22 interview patterns';
export const PUBLIC_PROBLEMS_HUB_H1 =
  'Build a memory palace for the patterns interviews keep asking.';
export const PUBLIC_PROBLEMS_HUB_LANGUAGE_CTA = 'Read the Memory language';
export const PUBLIC_PROBLEMS_HUB_TOUR =
  'Explore the illustrated rooms for the patterns the app teaches. Open a room to practice recalling its pattern.';

export function publicProblemSeoDescription(preview: PublicProblemPreview): string {
  const suffix = preview.room
    ? ` One visual room and recall prompt for ${preview.pattern}.`
    : ` A ${preview.pattern} problem; its memory room is part of Pro.`;
  const budget = 160 - suffix.length;
  const summary = preview.summary.trim();
  if (summary.length <= budget) return `${summary}${suffix}`;
  const clipped = summary.slice(0, Math.max(1, budget - 1));
  const boundary = clipped.lastIndexOf(' ');
  return `${clipped.slice(0, boundary > budget * 0.65 ? boundary : undefined).trimEnd()}…${suffix}`;
}

export function buildPublicProblemsSeo(input: {
  origin: string;
  route: SeoRoute;
  previews: readonly PublicProblemPreview[];
  preview?: PublicProblemPreview;
  missing?: boolean;
}): UsePageSeoOptions {
  const { origin, route, previews, preview, missing } = input;
  if (missing) return { title: pageTitle('Problem not found'), robots: 'noindex,nofollow' };

  if (!preview) {
    const trail = [{ name: MEMORY_GALLERY_LABEL, path: route.path }];
    return {
      title: route.title,
      description: route.description,
      path: route.path,
      robots: 'index,follow',
      structuredData: [
        webPageNode(origin, {
          path: route.path,
          name: route.title,
          description: route.description,
          breadcrumb: trail,
        }),
        breadcrumbNode(origin, route.path, trail),
        itemListNode(
          origin,
          route.path,
          'Free algorithm memory-room previews',
          previews.map((item) => ({
            name: item.title,
            path: publicMemoryRoomPath(item.itemId),
            description: item.summary,
          })),
        ),
      ],
    };
  }

  const path = publicProblemPath(preview.itemId);
  const description = publicProblemSeoDescription(preview);
  // A locked teaser has no room image to share, and its room is not free.
  const room = preview.room;
  const image = room ? publicProblemRoomImageUrl(preview.itemId, room.imageUrl) : undefined;
  const trail = [
    { name: MEMORY_GALLERY_LABEL, path: route.path },
    { name: preview.title, path },
  ];
  return {
    title: pageTitle(preview.title),
    description,
    path,
    robots: 'index,follow',
    type: 'article',
    ...(image && room ? { image, imageAlt: room.imageAlt } : {}),
    structuredData: [
      webPageNode(origin, {
        path,
        name: preview.title,
        description,
        breadcrumb: trail,
      }),
      breadcrumbNode(origin, path, trail),
      learningResourceNode(origin, {
        path,
        name: preview.title,
        description,
        teaches: preview.pattern,
        difficulty: preview.difficulty,
        ...(image ? { image } : {}),
        accessibleForFree: room !== null,
      }),
    ],
  };
}

/**
 * A problem without a public memory-room preview: its statement and examples.
 *
 * Every problem's statement is readable without an account (the read tier —
 * `READ_TIER_PUBLIC_BRIEFS` exists for exactly this), so each one gets its own
 * indexable page. Only the task sentence and public I/O are published; the
 * approach, recipe and room stay behind a token.
 */
export interface PublicStatement {
  itemId: string;
  title: string;
  difficulty?: string;
  /** The course the problem sits in, when it has a public board. */
  course?: Readonly<{ id: string; title: string; path?: string }>;
  statement: string;
}

function publicStatementSeoDescription(input: PublicStatement): string {
  const kind = [input.difficulty, input.course?.title].filter(Boolean).join(' ');
  const suffix = kind ? ` ${kind} interview problem.` : ' Coding interview problem.';
  const budget = 160 - suffix.length;
  // Led by the title: a few problems share a statement word for word, and the
  // title is what keeps their snippets apart.
  const text = `${input.title}: ${input.statement.trim()}`;
  if (text.length <= budget) return `${text}${suffix}`;
  const clipped = text.slice(0, Math.max(1, budget - 1));
  const boundary = clipped.lastIndexOf(' ');
  return `${clipped.slice(0, boundary > budget * 0.65 ? boundary : undefined).trimEnd()}…${suffix}`;
}

/** Where a statement's social card is served from; mirrored by `scripts/lib/ogProblemCards.mts`. */
function publicStatementCardPath(itemId: string): string {
  return `/og/problems/${encodeURIComponent(itemId)}.jpg`;
}

function publicStatementCardAlt(statement: PublicStatement): string {
  const kind = [statement.difficulty, statement.course?.title].filter(Boolean).join(' ');
  return `${statement.title} — ${kind ? `${kind} ` : ''}memory room on ${SITE_NAME}`;
}

export function buildPublicStatementSeo(input: {
  origin: string;
  route: SeoRoute;
  statement: PublicStatement;
}): UsePageSeoOptions {
  const { origin, route, statement } = input;
  // A secondary twin of the same problem canonicalises to its primary's page.
  const path = publicProblemPath(primaryTwinOf(statement.itemId) ?? statement.itemId);
  const description = publicStatementSeoDescription(statement);
  const trail = [
    { name: MEMORY_GALLERY_LABEL, path: route.path },
    ...(statement.course?.path
      ? [{ name: statement.course.title, path: statement.course.path }]
      : []),
    { name: statement.title, path },
  ];
  // A long problem name keeps its words and drops the site suffix instead.
  const suffixed = pageTitle(statement.title);
  const title = suffixed.length <= 70 ? suffixed : statement.title;
  return {
    title,
    description,
    path,
    robots: 'index,follow',
    type: 'article',
    // The statement's own social card, rendered by build-og-problem-images from
    // its published painting. Relative: the shell generator and usePageSeo both
    // absolutise against the origin they serve.
    image: publicStatementCardPath(statement.itemId),
    imageAlt: publicStatementCardAlt(statement),
    structuredData: [
      webPageNode(origin, { path, name: statement.title, description, breadcrumb: trail }),
      breadcrumbNode(origin, path, trail),
      learningResourceNode(origin, {
        path,
        name: statement.title,
        description,
        teaches: statement.course?.title ?? 'Algorithms',
        ...(statement.difficulty ? { difficulty: statement.difficulty } : {}),
      }),
    ],
  };
}
