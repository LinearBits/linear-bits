/**
 * Deep-link into another problem's Run → Type-along feature from an Echoes match, so a
 * learner can jump straight to seeing the same block in a different problem
 * without losing their current run (opened in a new tab by the caller).
 */
import { buildShareUrl } from '@/store/navigation/shareState';
import { getPluginMeta } from '@/core/pluginMetaSummary';

export function problemTypeAlongUrl(problemId: string): string {
  const id = getPluginMeta(problemId)?.number;
  return buildShareUrl({
    item: problemId,
    ...(id ? { id } : {}),
    focus: 'problem',
    mode: 'learn',
    tab: 'run',
    drill: 'type',
  });
}
