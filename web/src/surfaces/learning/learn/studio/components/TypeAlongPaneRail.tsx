import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import type { CSSProperties, PointerEventHandler, ReactNode } from 'react';
import {
  GaugeIcon,
  GripVerticalIcon,
  LightbulbIcon,
  ListTreeIcon,
  LockIcon,
  TrophyIcon,
  WorkflowIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { plural } from '@/lib/utils/plural';
import { recordEngagement } from '@/lib/analytics/engagement';
import type { TypeAlongBest, TypeAlongRailTab } from '@/store/typealong/typeAlongStats';
import type { TypeAlongPrefs } from '@/store/typealong/typeAlongStats';
import type { CodeSection } from '@linearbits/typealong/typeAlongSections';
import { TypeAlongConcepts } from './typealong/TypeAlongConcepts';
import { TypeAlongExplainRail } from './typealong/TypeAlongExplainRail';
import { TypeAlongSectionMap } from './typealong/TypeAlongSectionMap';
import { TypeAlongModeControls } from './TypeAlongModeControls';
import { TypeAlongPracticeChip } from './typealong/TypeAlongPractice';
import type { MemoryRoomNote } from './typealong/memoryRoomNotes';

export function TypeAlongCompactBar({
  sessionId,
  lang,
  pct,
  liveWpmNode,
  vsBestNode,
  combo,
  acc,
  misses,
  best,
  showVsBest,
  prefs,
  codeInsightsAllowed,
  codeInsightsPlanName,
  onRequestCodeInsights,
  peek,
  onPrefs,
  onPeek,
  onRestart,
}: {
  sessionId: string;
  lang: string | undefined;
  pct: number;
  liveWpmNode: ReactNode;
  vsBestNode: ReactNode;
  combo: number;
  acc: number;
  misses: number;
  best: TypeAlongBest | null;
  showVsBest: boolean;
  prefs: TypeAlongPrefs;
  codeInsightsAllowed: boolean;
  codeInsightsPlanName: string;
  onRequestCodeInsights: () => void;
  peek: boolean;
  onPrefs: (patch: Partial<TypeAlongPrefs>) => void;
  onPeek: (next: boolean) => void;
  onRestart: () => void;
}) {
  return (
    <div className="tal-bar flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-edge px-3 py-1.5 text-xs">
      {lang && <span className="hidden uppercase tracking-wide text-ink3 sm:inline">{lang}</span>}
      <span className="tabular-nums text-ink3" title="Progress through the solution">
        <span className="text-ink">{pct}</span>%
      </span>
      <TypeAlongPracticeChip sessionId={sessionId} />

      <div className="ml-auto flex items-center gap-2.5 tabular-nums text-ink3">
        <span className="inline-flex items-center gap-1" title="Words per minute (typed chars)">
          <GaugeIcon className="h-3 w-3" />
          <span className="text-ink">{liveWpmNode}</span> wpm
        </span>
        {combo >= 3 && (
          <span className="tal-combo-count inline-flex items-center gap-0.5 text-accent">
            <ZapIcon className="h-3 w-3" />
            {combo}
          </span>
        )}
        <span className={cn(acc >= 95 ? 'text-good' : acc >= 80 ? 'text-ink' : 'text-bad')}>
          {acc}%
        </span>
        <span>
          <span className={cn(misses > 0 ? 'text-bad' : 'text-ink')}>{misses}</span>{' '}
          {plural(misses, 'miss', 'misses')}
        </span>
        {best && (
          <span className="hidden items-center gap-1 md:inline-flex" title="Your best WPM">
            <TrophyIcon className="h-3 w-3 text-good" />
            {best.wpm}
            {showVsBest && vsBestNode}
          </span>
        )}

        <span className="mx-0.5 h-3 w-px bg-edge" aria-hidden />

        <TypeAlongModeControls
          prefs={prefs}
          codeInsightsAllowed={codeInsightsAllowed}
          codeInsightsPlanName={codeInsightsPlanName}
          onRequestCodeInsights={onRequestCodeInsights}
          peek={peek}
          onPrefs={onPrefs}
          onPeek={onPeek}
          onRestart={onRestart}
          variant="bar"
        />
      </div>
    </div>
  );
}

const RAIL_TABS: { id: TypeAlongRailTab; label: string; icon: LucideIcon }[] = [
  { id: 'map', label: 'Map', icon: ListTreeIcon },
  { id: 'explain', label: 'Explain', icon: LightbulbIcon },
  { id: 'concepts', label: 'Concepts', icon: WorkflowIcon },
];

export function TypeAlongPaneRail({
  sessionId,
  itemId,
  railWidth,
  hideChromeStats,
  pct,
  liveWpmNode,
  vsBestNode,
  acc,
  misses,
  combo,
  best,
  showVsBest,
  prefs,
  codeInsightsAllowed,
  codeInsightsPlanName,
  onRequestCodeInsights,
  peek,
  activeSection,
  activeSectionIndex,
  sectionCount,
  hidePending,
  activeExplain,
  activeLineIndex,
  lineNote,
  tipItems,
  onRailResizeDown,
  onRailResizeMove,
  onRailResizeUp,
  onPrefs,
  onPeek,
  onRestart,
  onJumpToSection,
}: {
  sessionId: string;
  itemId: string;
  railWidth: number;
  hideChromeStats: boolean;
  pct: number;
  liveWpmNode: ReactNode;
  vsBestNode: ReactNode;
  acc: number;
  misses: number;
  combo: number;
  best: TypeAlongBest | null;
  showVsBest: boolean;
  prefs: TypeAlongPrefs;
  codeInsightsAllowed: boolean;
  codeInsightsPlanName: string;
  onRequestCodeInsights: () => void;
  peek: boolean;
  activeSection: CodeSection | null;
  activeSectionIndex: number;
  sectionCount: number;
  hidePending: boolean;
  activeExplain: ReturnType<
    typeof import('./typealong/typeAlongView').useTypeAlongDerived
  >['activeExplain'];
  activeLineIndex: number;
  lineNote: MemoryRoomNote | undefined;
  tipItems: ReactNode;
  onRailResizeDown: PointerEventHandler<HTMLDivElement>;
  onRailResizeMove: PointerEventHandler<HTMLDivElement>;
  onRailResizeUp: PointerEventHandler<HTMLDivElement>;
  onPrefs: (patch: Partial<TypeAlongPrefs>) => void;
  onPeek: (next: boolean) => void;
  onRestart: () => void;
  onJumpToSection: (sectionIndex: number) => void;
}) {
  const railTab = prefs.railTab;

  return (
    <aside
      className="tal-rail nowheel nodrag"
      style={{ ['--tal-rail-w' as string]: `${railWidth}px` } as CSSProperties}
      aria-label="Type-along guide"
      onPointerDownCapture={(e) => e.stopPropagation()}
    >
      {/* Drag-to-resize handle on the column's inner edge. */}
      <div
        className="tal-rail__resize"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize the guide column"
        onPointerDown={onRailResizeDown}
        onPointerMove={onRailResizeMove}
        onPointerUp={onRailResizeUp}
        onPointerCancel={onRailResizeUp}
      >
        <GripVerticalIcon className="h-4 w-4" />
      </div>

      {!hideChromeStats && (
        <div className="tal-rail__section tal-rail__head">
          <div className="tal-rail__stats">
            <div className="tal-rail__stat" title="Progress through the solution">
              <span className="tal-rail__stat-value">{pct}%</span>
              <span className="tal-rail__stat-label">progress</span>
            </div>
            <div className="tal-rail__stat" title="Words per minute (typed chars)">
              <span className="tal-rail__stat-value inline-flex items-center gap-1">
                <GaugeIcon className="h-3.5 w-3.5 text-ink3" />
                {liveWpmNode}
              </span>
              <span className="tal-rail__stat-label">wpm</span>
            </div>
            <div className="tal-rail__stat">
              <span
                className={cn(
                  'tal-rail__stat-value',
                  acc >= 95 ? 'text-good' : acc >= 80 ? 'text-ink' : 'text-bad',
                )}
              >
                {acc}%
              </span>
              <span className="tal-rail__stat-label">accuracy</span>
            </div>
            <div className="tal-rail__stat">
              <span className={cn('tal-rail__stat-value', misses > 0 ? 'text-bad' : 'text-ink')}>
                {misses}
              </span>
              <span className="tal-rail__stat-label">misses</span>
            </div>
            {combo >= 3 && (
              <div className="tal-rail__stat">
                <span className="tal-rail__stat-value inline-flex items-center gap-1 text-accent">
                  <ZapIcon className="h-3.5 w-3.5" />
                  {combo}
                </span>
                <span className="tal-rail__stat-label">combo</span>
              </div>
            )}
            {best && (
              <div className="tal-rail__stat" title="Your best WPM">
                <span className="tal-rail__stat-value inline-flex items-center gap-1">
                  <TrophyIcon className="h-3.5 w-3.5 text-good" />
                  {best.wpm}
                  {showVsBest && vsBestNode}
                </span>
                <span className="tal-rail__stat-label">best</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab bar */}
      <div
        className="tal-rail__tabs"
        role="tablist"
        aria-label="Guide views"
        onKeyDown={(event) =>
          rovingKeyDown(event, '[role="tab"]', {
            orientation: 'horizontal',
            activate: codeInsightsAllowed,
          })
        }
      >
        {RAIL_TABS.map((t) => {
          const on = railTab === t.id;
          const TabIcon = t.icon;
          return (
            <button
              tabIndex={on ? 0 : -1}
              key={t.id}
              type="button"
              role="tab"
              aria-selected={on}
              aria-label={codeInsightsAllowed ? t.label : `${t.label} with ${codeInsightsPlanName}`}
              className={cn('tal-rail__tab', on && 'tal-rail__tab--active')}
              onClick={() => {
                if (!codeInsightsAllowed) {
                  onRequestCodeInsights();
                  return;
                }
                if (t.id === 'explain')
                  recordEngagement('explanation_requested', {
                    section: 'problem',
                    feature: 'code_explanation',
                    action: 'open',
                    problemId: itemId,
                  });
                onPrefs({ railTab: t.id });
              }}
            >
              <TabIcon className="h-3.5 w-3.5" />
              {t.label}
              {!codeInsightsAllowed ? <LockIcon className="h-3 w-3" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>

      {/* Active tab body */}
      <div className="tal-rail__body" role="tabpanel">
        {railTab === 'map' && codeInsightsAllowed && (
          <TypeAlongSectionMap sessionId={sessionId} onJump={onJumpToSection} />
        )}
        {railTab === 'explain' && codeInsightsAllowed && (
          <TypeAlongExplainRail
            activeSection={activeSection}
            activeSectionIndex={activeSectionIndex}
            sectionCount={sectionCount}
            hidePending={hidePending}
            activeExplain={activeExplain}
            activeLineIndex={activeLineIndex}
            lineNote={lineNote}
          />
        )}
        {railTab === 'concepts' && codeInsightsAllowed && (
          <TypeAlongConcepts sessionId={sessionId} />
        )}
        {!codeInsightsAllowed && (
          <div className="p-3 text-sm text-ink3">
            <p>
              The code map, explanations, and concepts are included with {codeInsightsPlanName}.
            </p>
            <button
              tabIndex={0}
              type="button"
              className="mt-2 font-semibold text-accent underline"
              onClick={onRequestCodeInsights}
            >
              Open with {codeInsightsPlanName}
            </button>
          </div>
        )}
      </div>

      {/* Footer — modes always reachable, tips hidden in zen. */}
      <div className="tal-rail__foot">
        <div className="tal-rail__modes">
          <TypeAlongModeControls
            prefs={prefs}
            codeInsightsAllowed={codeInsightsAllowed}
            codeInsightsPlanName={codeInsightsPlanName}
            onRequestCodeInsights={onRequestCodeInsights}
            peek={peek}
            onPrefs={onPrefs}
            onPeek={onPeek}
            onRestart={onRestart}
            variant="rail"
          />
        </div>
        {!prefs.zen && <div className="tal-rail__tips">{tipItems}</div>}
      </div>
    </aside>
  );
}
