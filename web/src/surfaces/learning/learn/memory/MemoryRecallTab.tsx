import { BookA, GitBranch } from 'lucide-react';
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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge bg-panel px-4 py-2">
        <div
          role="tablist"
          aria-label="Mind Maps and Memory Alphabet views"
          className="inline-flex items-center gap-1 rounded-lg border border-edge bg-studio p-0.5"
        >
          {mindMapsEnabled ? (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveView === 'mind-maps'}
              onClick={() => onChangeView('mind-maps')}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-ink-2 transition aria-selected:bg-panel aria-selected:text-ink aria-selected:shadow-xs"
            >
              <GitBranch size={14} aria-hidden="true" />
              <span>Mind Maps Grid</span>
            </button>
          ) : null}
          {alphabetEnabled ? (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveView === 'alphabet'}
              onClick={() => onChangeView('alphabet')}
              className="inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium text-ink-2 transition aria-selected:bg-panel aria-selected:text-ink aria-selected:shadow-xs"
            >
              <BookA size={14} aria-hidden="true" />
              <span>Memory Alphabet</span>
            </button>
          ) : null}
        </div>
        <p className="text-xs text-ink-3">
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
