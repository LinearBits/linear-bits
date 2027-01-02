import type { Catalog } from '@/content/catalog';
import {
  compileInterviewCheatSheet,
  type CheatSheetProblemEntry,
} from '@/domain/learn/cheatSheetCompiler';
import { computeCanonicalReadiness } from '@/domain/learn/readinessScore';
import { useBookmarks } from '@/store/persistence/bookmarks';
import { useLearnProfile } from '@/store/persistence/learnProfile';
import { SCRATCH_PAD_ITEM_ID, useProblemNotes } from '@/store/persistence/notes';
import { useProblemConfidenceMap } from '@/store/persistence/problemConfidence';
import { useProgress } from '@/store/persistence/progress';

function readTargetCompany(profile: unknown): string | undefined {
  if (!profile || typeof profile !== 'object') return undefined;
  const raw = (profile as { targetCompany?: unknown }).targetCompany;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : undefined;
}

/**
 * Returns a callback that compiles the learner's current notes, gotcha cues,
 * confidence flags, bookmarks, and weak patterns into a single Markdown cheat sheet.
 */
export function useCompileInterviewCheatSheet(catalog: Catalog): () => string {
  const notes = useProblemNotes();
  const confidenceMap = useProblemConfidenceMap();
  const bookmarks = useBookmarks();
  const progress = useProgress();
  const { profile } = useLearnProfile();

  return () => {
    const bookmarkSet = new Set(bookmarks.itemIds);
    const allIds = new Set<string>([
      ...Object.keys(notes).filter((id) => id !== SCRATCH_PAD_ITEM_ID && notes[id]?.body.trim()),
      ...Object.keys(confidenceMap),
      ...bookmarks.itemIds,
    ]);

    const patternFailures = new Map<string, number>();
    let solvedCount = 0;
    let problemCount = 0;
    let attempts = 0;
    let correct = 0;

    for (const item of catalog.items) {
      if (!item.pluginId) continue;
      problemCount += 1;
      const stat = progress?.stats?.[item.id];
      attempts += stat?.attempts ?? 0;
      correct += stat?.correct ?? 0;
      const solved = (stat?.correct ?? 0) > 0 || stat?.runPassed === true;
      if (solved) {
        solvedCount += 1;
      } else {
        const pattern =
          item.tags?.[0] ?? catalog.getTopic(item.topicId)?.title ?? 'Core Algorithms';
        const conf = confidenceMap[item.id];
        if (conf && conf.level !== 'solid') {
          patternFailures.set(pattern, (patternFailures.get(pattern) ?? 0) + 2);
        }
      }
    }

    const { score: readinessScore } = computeCanonicalReadiness({
      coverage: problemCount ? solvedCount / problemCount : 0,
      accuracy: attempts > 0 ? correct / attempts : null,
      cadence: 0.5,
    });

    const weakPatterns = [...patternFailures.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6)
      .map(([pattern]) => pattern);

    const entries: CheatSheetProblemEntry[] = [];
    for (const id of allIds) {
      const item = catalog.getItem(id);
      const conf = confidenceMap[id];
      const note = notes[id]?.body?.trim();
      const pattern =
        item?.tags?.[0] ??
        (item ? catalog.getTopic(item.topicId)?.title : undefined) ??
        'General Patterns';
      entries.push({
        id,
        title: item?.title ?? id,
        pattern,
        ...(item?.difficulty ? { difficulty: item.difficulty } : {}),
        ...(conf?.level ? { confidence: conf.level } : {}),
        ...(conf?.gotcha ? { gotcha: conf.gotcha } : {}),
        ...(note ? { note } : {}),
        ...(bookmarkSet.has(id) ? { bookmarked: true } : {}),
      });
    }

    const targetCompany = readTargetCompany(profile);
    return compileInterviewCheatSheet({
      ...(targetCompany ? { targetCompany } : {}),
      readinessScore,
      weakPatterns,
      entries,
    });
  };
}
