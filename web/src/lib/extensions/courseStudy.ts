import type {
  CourseStudyApi,
  CourseStudyEncyclopediaCard,
  CourseStudyEncyclopediaEntry,
  CourseStudyKitInfo,
  CourseStudyPart,
  CourseStudyParts,
} from '@linearbits/sdk';
import type { DiscoveredStudyKit } from '@/lib/_generated/discoveredStudyKits';
import { buildAppUrl, pagePath } from '@/lib/navigation/appRoute';
import { courseLanguage } from './languageCoursePacks';

const encyclopediaPath = (entryId: string) => `${pagePath('tech')}/${encodeURIComponent(entryId)}`;

function defaultExport(namespace: unknown): unknown {
  return typeof namespace === 'object' && namespace !== null && 'default' in namespace
    ? namespace.default
    : namespace;
}

/**
 * `host.courseStudy` over the study kits that scripts/sync-installed-packs.mjs
 * discovered, plus the Tech Encyclopedia deck. Every part is a dynamic import.
 * `courseCategoryIds` lists each course's browse categories by course id.
 */
export function createCourseStudyApi(
  registry: readonly DiscoveredStudyKit[],
  courseCategoryIds: ReadonlyMap<string, readonly string[]> = new Map(),
): CourseStudyApi {
  const kits: readonly CourseStudyKitInfo[] = registry.map((kit) => {
    const categoryIds = courseCategoryIds.get(kit.id);
    const language = courseLanguage(kit.id);
    return Object.freeze({
      id: kit.id,
      title: kit.title,
      packageName: kit.source,
      path: `${pagePath('course')}/${encodeURIComponent(kit.id)}`,
      ...(categoryIds?.length ? { categoryIds } : {}),
      ...(language ? { language } : {}),
    });
  });
  return Object.freeze({
    kits: Object.freeze(kits),
    load<P extends CourseStudyPart>(kitId: string, part: P): Promise<CourseStudyParts[P]> {
      const kit = registry.find((entry) => entry.id === kitId);
      if (!kit) {
        return Promise.reject(new Error(`No installed course pack has a "${kitId}" study kit`));
      }
      return kit.load[part]().then((namespace) => defaultExport(namespace) as CourseStudyParts[P]);
    },
    async loadEncyclopediaDeck(): Promise<readonly CourseStudyEncyclopediaCard[]> {
      const { default: deck } = await import('@linearbits/encyclopedia/flashcards.json');
      return deck.cards.map((card) => ({
        id: card.id,
        entryId: card.skillId,
        entryName: card.skillName,
        categoryId: card.categoryId,
        cardType: card.cardType,
        front: card.front,
        back: card.back,
        tags: card.tags,
        path: encyclopediaPath(card.skillId),
      }));
    },
    async loadEncyclopediaEntries(): Promise<readonly CourseStudyEncyclopediaEntry[]> {
      const { TECH_SKILLS } = await import('@linearbits/encyclopedia');
      return TECH_SKILLS.map((skill) => ({
        id: skill.id,
        name: skill.name,
        aliases: [
          ...new Set([skill.lexiconName ?? '', ...(skill.aliases ?? [])].filter(Boolean)),
        ].filter((alias) => alias !== skill.name),
        path: encyclopediaPath(skill.id),
      }));
    },
    itemPath: (itemId: string) =>
      buildAppUrl('workspace', '', `item=${encodeURIComponent(itemId)}`),
  });
}
