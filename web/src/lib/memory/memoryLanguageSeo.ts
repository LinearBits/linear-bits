import type { PageSeoOptions } from '@/lib/seo/pageSeoOptions';
import {
  breadcrumbNode,
  itemListNode,
  learningResourceNode,
  pageTitle,
  webPageNode,
  type SeoRoute,
} from '@/lib/seo';

/** A chapter's lead picture: the first question's scene. */
export interface MemoryLanguageChapterImage {
  readonly imagePath: string;
  readonly imageAlt: string;
  readonly imageWidth?: number;
  readonly imageHeight?: number;
  readonly imageSources?: readonly { readonly src: string; readonly width: number }[];
}

/** A question as the crawler shell lists it on the chapter's picture path. */
export interface MemoryLanguagePicturePathStep {
  readonly prompt: string;
  readonly hint: string;
}

/**
 * What the public route, its SEO and the crawler shells need about a chapter.
 * `content/_generated/memoryLanguageChapters.ts` carries one per published chapter,
 * so the build prerenders them without loading the quiz itself.
 */
export interface MemoryLanguageSeoChapter {
  readonly id: string;
  readonly title: string;
  readonly eyebrow: string;
  readonly summary: string;
  readonly lead?: MemoryLanguageChapterImage;
  readonly questions: readonly MemoryLanguagePicturePathStep[];
}

export function memoryLanguageSeoChapter(chapter: {
  readonly id: string;
  readonly title: string;
  readonly eyebrow: string;
  readonly summary: string;
  readonly questions: readonly (MemoryLanguageChapterImage & MemoryLanguagePicturePathStep)[];
}): MemoryLanguageSeoChapter {
  const lead = chapter.questions[0];
  return {
    id: chapter.id,
    title: chapter.title,
    eyebrow: chapter.eyebrow,
    summary: chapter.summary,
    ...(lead
      ? {
          lead: {
            imagePath: lead.imagePath,
            imageAlt: lead.imageAlt,
            ...(lead.imageWidth ? { imageWidth: lead.imageWidth } : {}),
            ...(lead.imageHeight ? { imageHeight: lead.imageHeight } : {}),
            ...(lead.imageSources
              ? { imageSources: lead.imageSources.map(({ src, width }) => ({ src, width })) }
              : {}),
          },
        }
      : {}),
    questions: chapter.questions.map(({ prompt, hint }) => ({ prompt, hint })),
  };
}

export const QUIZ_IMAGE_SIZES = '(max-width: 820px) calc(100vw - 26px), 560px';

export function quizImageSrcSet(image: Pick<MemoryLanguageChapterImage, 'imageSources'>) {
  return image.imageSources?.map(({ src, width }) => `${src} ${width}w`).join(', ');
}

export function memoryLanguageChapterPath(chapterId: string): string {
  return `/learn/memory-language/${encodeURIComponent(chapterId)}`;
}

/**
 * Hub words shared by the live Memory language page and the crawler shell, so
 * first paint and the hydrated page use the same message.
 */
export const MEMORY_LANGUAGE_HUB_EYEBROW = 'BigO City · Memory language';
export const MEMORY_LANGUAGE_HUB_H1 = 'Read the room. Remember the code.';
export const MEMORY_LANGUAGE_HUB_LEDE =
  'The setting reveals the data structure. The action reveals the method. Decode the scene, then carry the pattern into practice.';

export function buildMemoryLanguageSeo(input: {
  origin: string;
  route: SeoRoute;
  chapters: readonly Pick<MemoryLanguageSeoChapter, 'id' | 'title' | 'summary'>[];
  chapter?: MemoryLanguageSeoChapter;
  missing?: boolean;
}): PageSeoOptions {
  const { origin, route, chapters, chapter, missing } = input;
  if (missing) return { title: pageTitle('Chapter not found'), robots: 'noindex,nofollow' };

  if (!chapter) {
    const trail = [{ name: 'Memory language', path: route.path }];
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
          'Memory language chapters',
          chapters.map((item) => ({
            name: item.title,
            path: memoryLanguageChapterPath(item.id),
            description: item.summary,
          })),
        ),
      ],
    };
  }

  const path = memoryLanguageChapterPath(chapter.id);
  const trail = [
    { name: 'Memory language', path: route.path },
    { name: chapter.title, path },
  ];
  const leadQuestion = chapter.lead;
  return {
    title: pageTitle(chapter.title),
    description: chapter.summary,
    path,
    robots: 'index,follow',
    type: 'article',
    ...(leadQuestion ? { image: leadQuestion.imagePath, imageAlt: leadQuestion.imageAlt } : {}),
    structuredData: [
      webPageNode(origin, {
        path,
        name: chapter.title,
        description: chapter.summary,
        breadcrumb: trail,
      }),
      breadcrumbNode(origin, path, trail),
      learningResourceNode(origin, {
        path,
        name: chapter.title,
        description: chapter.summary,
        teaches: `How to read ${chapter.questions.length} visual algorithm cues`,
        ...(leadQuestion ? { image: leadQuestion.imagePath } : {}),
        accessibleForFree: true,
      }),
    ],
  };
}
