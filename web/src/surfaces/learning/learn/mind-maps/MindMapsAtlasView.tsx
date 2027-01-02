import { useMemo, useState } from 'react';
import { Btn, SearchField } from '@linearbits/sdk/ui';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  BrainIcon,
  CheckCircle2Icon,
  EyeIcon,
  EyeOffIcon,
  GitForkIcon,
  SparklesIcon,
} from 'lucide-react';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { mindMapDioramaImage } from '@/lib/memory/memoryDioramaCatalog';
import { countLabel } from '@/lib/utils/plural';
import {
  recordMindMapPuzzleComplete,
  recordMindMapRecall,
  useMindMapProgress,
} from '@/store/persistence/mindMapProgress';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import {
  MIND_MAP_ATLAS_GROUPS,
  MIND_MAP_ATLAS_TABS,
  isMindMapAtlasTabId,
  mindMapAtlasGroup,
  mindMapAtlasTab,
  type MindMapAtlasGroupId,
  type MindMapAtlasTabId,
} from './mindMapAtlasData';
import { MindMapBranchVisual } from './MindMapBranchVisual';
import { MindMapPuzzleBoard } from './puzzle/MindMapPuzzleBoard';
import './atlasTones.css';
import './mind-maps-page.css';
import './mind-maps-flat.css';

const EMPTY_REVEALED: ReadonlySet<string> = new Set<string>([]);

export interface MindMapsAtlasViewProps {
  readonly activeMapId?: string | undefined;
  readonly onSelectMap: (mapId: MindMapAtlasTabId | undefined) => void;
}

export function MindMapsAtlasView({ activeMapId, onSelectMap }: MindMapsAtlasViewProps) {
  const mindMapProgress = useMindMapProgress();
  const [groupFilter, setGroupFilter] = useState<'all' | MindMapAtlasGroupId>('all');
  const [query, setQuery] = useState('');
  const [recallMode, setRecallMode] = useState(false);
  const [revealedState, setRevealedState] = useState<{
    tabId: string;
    recallMode: boolean;
    ids: ReadonlySet<string>;
  }>({ tabId: '', recallMode: false, ids: EMPTY_REVEALED });

  const selectedId = activeMapId && isMindMapAtlasTabId(activeMapId) ? activeMapId : undefined;
  const activeTab = selectedId ? mindMapAtlasTab(selectedId) : null;

  const sameContext =
    revealedState.tabId === (selectedId ?? '') && revealedState.recallMode === recallMode;
  const revealedBranches = sameContext ? revealedState.ids : EMPTY_REVEALED;

  const filteredTabs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return MIND_MAP_ATLAS_TABS.filter((tab) => {
      if (groupFilter !== 'all' && tab.groupId !== groupFilter) return false;
      if (!q) return true;
      return [
        tab.title,
        tab.summary,
        tab.core,
        tab.mnemonic,
        ...tab.branches.flatMap((branch) => [
          branch.title,
          branch.hook,
          branch.signal,
          branch.move,
          ...branch.examples,
        ]),
      ].some((text) => text.toLowerCase().includes(q));
    });
  }, [groupFilter, query]);

  const toggleBranch = (branchId: string) => {
    if (!recallMode || !selectedId || !activeTab) return;
    const prevIds =
      revealedState.tabId === selectedId && revealedState.recallMode === recallMode
        ? revealedState.ids
        : EMPTY_REVEALED;
    const next = new Set(prevIds);
    if (next.has(branchId)) next.delete(branchId);
    else next.add(branchId);
    setRevealedState({ tabId: selectedId, recallMode, ids: next });
    if (activeTab.branches.length > 0 && next.size > 0) {
      const pct = Math.round((next.size / activeTab.branches.length) * 100);
      recordMindMapRecall(selectedId, pct);
      if (next.size === activeTab.branches.length) {
        recordMindMapPuzzleComplete(selectedId);
      }
    }
  };

  if (activeTab && selectedId) {
    const deck = filteredTabs.includes(activeTab) ? filteredTabs : MIND_MAP_ATLAS_TABS;
    const currentIndex = deck.findIndex((tab) => tab.id === selectedId);
    const prevTab = deck[(currentIndex - 1 + deck.length) % deck.length]!;
    const nextTab = deck[(currentIndex + 1) % deck.length]!;
    const group = mindMapAtlasGroup(activeTab.groupId);
    const TopicIcon = courseIcon(activeTab.icon);

    return (
      <section
        className="mind-map-deck flex min-h-0 flex-1 flex-col bg-studio"
        data-atlas-tone={activeTab.tone}
        data-recall={recallMode || undefined}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge bg-panel px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              tabIndex={0}
              type="button"
              onClick={() => onSelectMap(undefined)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-edge bg-studio px-2.5 text-xs font-medium text-ink hover:bg-panel-2"
            >
              <ArrowLeftIcon size={14} aria-hidden="true" />
              <span>All Mind Maps</span>
            </button>
            <span className="grid size-7 shrink-0 place-items-center rounded-md border border-edge bg-studio text-accent">
              <TopicIcon size={15} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-3">
                {group.label} · {countLabel(activeTab.branches.length, 'branch', 'branches')}
                {mindMapProgress[selectedId]?.recallCompletedAt ? ' · Recalled ✓' : ''}
              </p>
              <h2 className="truncate text-sm font-semibold text-ink">{activeTab.title}</h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              tabIndex={0}
              type="button"
              aria-pressed={recallMode}
              onClick={() => {
                setRecallMode(!recallMode);
                setRevealedState({
                  tabId: selectedId,
                  recallMode: !recallMode,
                  ids: EMPTY_REVEALED,
                });
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-edge bg-studio px-2.5 text-xs font-medium text-ink hover:bg-panel-2 aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:text-accent"
            >
              {recallMode ? (
                <EyeOffIcon size={14} aria-hidden="true" />
              ) : (
                <EyeIcon size={14} aria-hidden="true" />
              )}
              <span>Recall mode</span>
            </button>
            {recallMode && (
              <>
                <span role="status" className="text-xs text-ink-2 tabular-nums">
                  {revealedBranches.size} of {activeTab.branches.length} revealed
                </span>
                <Btn
                  size="sm"
                  onClick={() => {
                    const revealingAll = revealedBranches.size !== activeTab.branches.length;
                    setRevealedState({
                      tabId: selectedId,
                      recallMode,
                      ids: revealingAll
                        ? new Set(activeTab.branches.map((branch) => branch.id))
                        : EMPTY_REVEALED,
                    });
                    if (revealingAll && activeTab.branches.length > 0) {
                      recordMindMapRecall(selectedId, 100);
                      recordMindMapPuzzleComplete(selectedId);
                    }
                  }}
                >
                  {revealedBranches.size === activeTab.branches.length ? 'Hide all' : 'Reveal all'}
                </Btn>
              </>
            )}
            <button
              tabIndex={0}
              type="button"
              onClick={() => navigateToAppUrl('/learn/map?view=flowchart')}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-2.5 text-xs font-semibold text-accent hover:bg-accent/20"
            >
              <GitForkIcon size={14} aria-hidden="true" />
              <span>Pattern Flowchart</span>
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => onSelectMap(prevTab.id)}
              disabled={deck.length < 2}
              aria-label={`Previous: ${prevTab.title}`}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-edge bg-studio px-2 text-xs text-ink-2 hover:text-ink"
            >
              <ArrowLeftIcon size={13} aria-hidden="true" />
            </button>
            <button
              tabIndex={0}
              type="button"
              onClick={() => onSelectMap(nextTab.id)}
              disabled={deck.length < 2}
              aria-label={`Next: ${nextTab.title}`}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-edge bg-studio px-2 text-xs text-ink-2 hover:text-ink"
            >
              <ArrowRightIcon size={13} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
          <div className="mind-map-deck__stage">
            <div className="mind-map-deck__slide" key={selectedId}>
              <MindMapPuzzleBoard
                mindMap={activeTab}
                coreHeadingLevel="h3"
                recallMode={recallMode}
                revealedBranches={revealedBranches}
                onToggleBranch={toggleBranch}
                BranchVisual={MindMapBranchVisual}
              />
            </div>
          </div>
          <p className="mt-3 flex items-center justify-center gap-2 text-xs text-ink-3">
            <BrainIcon size={14} aria-hidden="true" />
            <span>
              {recallMode
                ? 'Recall each branch from memory, then snap it into the core.'
                : 'Say the four hook verbs, then rebuild each signal → move.'}
            </span>
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto bg-studio p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-edge bg-panel p-4">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Filter by track"
        >
          <button
            tabIndex={0}
            type="button"
            aria-pressed={groupFilter === 'all'}
            onClick={() => setGroupFilter('all')}
            className="rounded-md border border-edge px-2.5 py-1 text-xs font-medium text-ink-2 transition aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:text-ink"
          >
            All ({MIND_MAP_ATLAS_TABS.length})
          </button>
          {MIND_MAP_ATLAS_GROUPS.map((group) => {
            const count = MIND_MAP_ATLAS_TABS.filter((t) => t.groupId === group.id).length;
            return (
              <button
                tabIndex={0}
                key={group.id}
                type="button"
                aria-pressed={groupFilter === group.id}
                onClick={() => setGroupFilter(group.id)}
                className="rounded-md border border-edge px-2.5 py-1 text-xs font-medium text-ink-2 transition aria-pressed:border-accent aria-pressed:bg-accent/15 aria-pressed:text-ink"
              >
                {group.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <SearchField
            value={query}
            onChange={setQuery}
            onClear={() => setQuery('')}
            placeholder="Search mind maps"
            label="Search mind maps"
            className="min-w-0 flex-1 sm:w-60 sm:flex-none"
          />
          <span role="status" className="text-xs text-ink-2">
            {countLabel(filteredTabs.length, 'map')}
          </span>
          {(() => {
            const recalledCount = MIND_MAP_ATLAS_TABS.filter((tab) =>
              Boolean(mindMapProgress[tab.id]?.recallCompletedAt),
            ).length;
            return recalledCount > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-good/40 bg-goodbg px-2.5 py-0.5 text-xs font-semibold tabular-nums text-good">
                <CheckCircle2Icon size={12} aria-hidden="true" />
                {recalledCount}/{MIND_MAP_ATLAS_TABS.length} recalled
              </span>
            ) : null;
          })()}
          <button
            tabIndex={0}
            type="button"
            onClick={() => navigateToAppUrl('/learn/map?view=flowchart')}
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-accent/30 bg-accent/10 px-2.5 text-xs font-semibold text-accent hover:bg-accent/20"
          >
            <GitForkIcon size={14} aria-hidden="true" />
            <span>Pattern Flowchart</span>
          </button>
        </div>
      </div>

      {filteredTabs.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-edge bg-panel p-10 text-center text-sm text-ink-2">
          <p>No mind maps match “{query}”.</p>
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              setQuery('');
              setGroupFilter('all');
            }}
            className="rounded-md border border-edge bg-studio px-3 py-1 text-xs font-medium text-ink"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <ul
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
          aria-label="Mind maps atlas"
        >
          {filteredTabs.map((tab) => {
            const group = mindMapAtlasGroup(tab.groupId);
            const TopicIcon = courseIcon(tab.icon);
            const plateSrc = mindMapDioramaImage(tab.id);
            return (
              <li key={tab.id}>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => onSelectMap(tab.id)}
                  className="diorama-press group flex h-full w-full flex-col overflow-hidden rounded-lg border border-[var(--diorama-brass-line,var(--edge))] bg-panel text-left transition hover:border-[var(--diorama-brass,var(--accent))] hover:bg-panel-2"
                >
                  {plateSrc ? (
                    <span className="block aspect-video w-full overflow-hidden border-b border-[var(--diorama-brass-line,var(--edge))] bg-surface-2">
                      <img
                        src={plateSrc}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                    </span>
                  ) : null}
                  <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--diorama-brass,var(--accent))]">
                          <TopicIcon size={13} aria-hidden="true" />
                          {group.label}
                        </span>
                        <span className="rounded border border-edge bg-studio px-2 py-0.5 text-xs font-medium text-ink-2">
                          {countLabel(tab.branches.length, 'branch', 'branches')}
                        </span>
                      </div>
                      <h3 className="diorama-display text-base font-semibold text-ink group-hover:underline">
                        {tab.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-ink-2">{tab.core}</p>
                      <p className="line-clamp-2 text-xs text-ink-3">{tab.summary}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
                        <SparklesIcon size={12} aria-hidden="true" />
                        Open jigsaw board
                      </span>
                      {mindMapProgress[tab.id]?.recallCompletedAt ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-goodbg px-2 py-0.5 text-xs font-semibold text-good">
                          <CheckCircle2Icon size={11} aria-hidden="true" />
                          Recalled
                        </span>
                      ) : (mindMapProgress[tab.id]?.bestRevealedPct ?? 0) > 0 ? (
                        <span className="font-mono text-xs tabular-nums text-ink-2">
                          {mindMapProgress[tab.id]!.bestRevealedPct}% recalled
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
