import { useCallback, useMemo } from 'react';
import { copyText } from '@/platform/clipboard';
import { downloadBlob } from '@/lib/utils/downloadBlob';
import { pushNoteToBoard } from '../../board/boardPushEvents';
import { boardPushMessage } from '../../board/boardPushFeedback';
import {
  buildRetrospectiveSummary,
  buildSessionCsv,
  buildSessionSummary,
  buildSlackSummary,
} from '../logic';
import type { usePokerStrings } from '../strings';
import type { usePlanningPoker } from '../usePlanningPoker';

type PokerVm = ReturnType<typeof usePlanningPoker>;
type PokerStrings = ReturnType<typeof usePokerStrings>;

export function usePlanningPokerExports({
  vm,
  t,
  showToast,
}: {
  vm: PokerVm;
  t: PokerStrings;
  showToast: (message: string, ms: number) => void;
}) {
  const exportSummary = useCallback(
    () => copyText(buildSessionSummary(vm.stories, t.poker)),
    [vm.stories, t],
  );

  const csvStrings = useMemo(
    () => ({
      colStory: t.poker.csvStory,
      colEstimate: t.poker.csvEstimate,
      colNotes: t.poker.csvNotes,
    }),
    [t],
  );

  const exportCsv = useCallback(
    () => copyText(buildSessionCsv(vm.stories, csvStrings)),
    [vm.stories, csvStrings],
  );

  const downloadCsv = useCallback(() => {
    const csv = buildSessionCsv(vm.stories, csvStrings);
    downloadBlob('planning-poker.csv', new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  }, [vm.stories, csvStrings]);

  const exportSlack = useCallback(() => copyText(buildSlackSummary(vm.stories)), [vm.stories]);

  const exportRetro = useCallback(
    () => copyText(buildRetrospectiveSummary(vm.stories)),
    [vm.stories],
  );

  const exportStickyToWhiteboard = useCallback(() => {
    const story = vm.activeStory;
    if (!story) return;
    const text = `📌 ${story.title}${story.estimate ? ` (${story.estimate} pts)` : ''}${story.priority ? ` [${story.priority}]` : ''}`;
    // The board (when one is open and editable) adds the card; the clipboard
    // copy covers a poker room with no board to receive it.
    const added = pushNoteToBoard({
      title: story.title,
      body: [
        story.estimate ? `Estimate: ${story.estimate} pts` : 'Not estimated yet',
        story.priority ? `Priority: ${story.priority}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
      tags: ['poker', ...(story.priority ? [String(story.priority)] : [])],
    });
    void copyText(text);
    showToast(
      added > 0
        ? `Added “${story.title}” to the board (and copied it)`
        : `Copied “${story.title}” · ${boardPushMessage(0, 1)}`,
      2500,
    );
  }, [vm.activeStory, showToast]);

  const importDsaProblem = useCallback(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    const itemParam = sp.get('item');
    if (itemParam) {
      const formattedTitle = itemParam
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ');
      vm.addStory(`Implement ${formattedTitle} [P1]`);
      showToast(`Imported ${formattedTitle} to backlog!`, 2500);
      return;
    }
    vm.addStory('Implement Two Sum (Sorted Array) [P1]');
    showToast('Imported DSA problem to backlog!', 2500);
  }, [vm, showToast]);

  return {
    exportSummary,
    exportCsv,
    downloadCsv,
    exportSlack,
    exportRetro,
    exportStickyToWhiteboard,
    importDsaProblem,
  };
}
