import { useCallback, useMemo, useRef, type KeyboardEvent } from 'react';
import { BookAIcon, GitBranchIcon } from 'lucide-react';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { MemoryAlphabetContent } from '@/surfaces/learning/learn/memory-alphabet/MemoryAlphabetContent';
import { MindMapsAtlasView } from '@/surfaces/learning/learn/mind-maps/MindMapsAtlasView';
import type { MindMapAtlasTabId } from '@/surfaces/learning/learn/mind-maps/mindMapAtlasData';

export interface MemoryRecallTabProps {
  readonly view: 'mind-maps' | 'alphabet';
  readonly mapId?: string | undefined;
  readonly onChangeView: (view: 'mind-maps' | 'alphabet') => void;
  readonly onSelectMap: (mapId: MindMapAtlasTabId | undefined) => void;
}

export function MemoryRecallTab({ view, mapId, onChangeView, onSelectMap }: MemoryRecallTabProps) {
  const mindMapsEnabled = useFeatureFlag('mind_maps');
  const alphabetEnabled = useFeatureFlag('memory_alphabet');
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const availableViews = useMemo<readonly ('mind-maps' | 'alphabet')[]>(
    () => [
      ...(mindMapsEnabled ? (['mind-maps'] as const) : []),
      ...(alphabetEnabled ? (['alphabet'] as const) : []),
    ],
    [mindMapsEnabled, alphabetEnabled],
  );

  const handleTabKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (availableViews.length < 2) return;
      const idx = availableViews.indexOf(
        view === 'alphabet' && alphabetEnabled ? 'alphabet' : 'mind-maps',
      );
      if (idx < 0) return;
      let nextIdx = -1;
      if (event.key === 'ArrowRight') nextIdx = (idx + 1) % availableViews.length;
      else if (event.key === 'ArrowLeft')
        nextIdx = (idx - 1 + availableViews.length) % availableViews.length;
      else if (event.key === 'Home') nextIdx = 0;
      else if (event.key === 'End') nextIdx = availableViews.length - 1;
      if (nextIdx < 0) return;
      event.preventDefault();
      const target = availableViews[nextIdx];
      if (!target) return;
      onChangeView(target);
      tabRefs.current[target]?.focus();
    },
    [alphabetEnabled, availableViews, onChangeView, view],
  );

  const effectiveView =
    view === 'alphabet' && alphabetEnabled
      ? 'alphabet'
      : mindMapsEnabled
        ? 'mind-maps'
        : alphabetEnabled
          ? 'alphabet'
          : 'mind-maps';

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-studio">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge bg-bg px-4 py-1.5 sm:px-6">
        <div
          role="tablist"
          aria-label="Mind Maps and Memory Alphabet views"
          onKeyDown={handleTabKeyDown}
          className="inline-flex items-center gap-0.5 rounded-md border border-edge bg-panel p-0.5"
        >
          {mindMapsEnabled ? (
            <button
              ref={(node) => {
                tabRefs.current['mind-maps'] = node;
              }}
              type="button"
              role="tab"
              aria-selected={effectiveView === 'mind-maps'}
              tabIndex={effectiveView === 'mind-maps' ? 0 : -1}
              onClick={() => onChangeView('mind-maps')}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-ink2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent aria-selected:bg-panel2 aria-selected:text-ink"
            >
              <GitBranchIcon size={13} aria-hidden="true" />
              <span>Mind Maps</span>
            </button>
          ) : null}
          {alphabetEnabled ? (
            <button
              ref={(node) => {
                tabRefs.current.alphabet = node;
              }}
              type="button"
              role="tab"
              aria-selected={effectiveView === 'alphabet'}
              tabIndex={effectiveView === 'alphabet' ? 0 : -1}
              onClick={() => onChangeView('alphabet')}
              className="inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium text-ink2 transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent aria-selected:bg-panel2 aria-selected:text-ink"
            >
              <BookAIcon size={13} aria-hidden="true" />
              <span>Memory Alphabet</span>
            </button>
          ) : null}
        </div>
        <p className="text-xs text-ink3">
          {effectiveView === 'mind-maps'
            ? 'Snap pattern hooks onto topic cores, or test active recall.'
            : 'Personalize 0–9 and A–Z peg images, number stories, and instant drill.'}
        </p>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {effectiveView === 'alphabet' && alphabetEnabled ? (
          <MemoryAlphabetContent embedded />
        ) : mindMapsEnabled ? (
          <MindMapsAtlasView activeMapId={mapId} onSelectMap={onSelectMap} />
        ) : (
          <div className="flex flex-1 items-center justify-center p-8 text-sm text-ink-2">
            Recall study surfaces are currently unavailable.
          </div>
        )}
      </div>
    </div>
  );
}
