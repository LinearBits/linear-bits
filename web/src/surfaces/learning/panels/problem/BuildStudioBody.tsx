import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardIcon, PuzzleIcon, TypeIcon, type LucideIcon } from 'lucide-react';
import { PanelBody as PanelBodyShell } from '@/components/shared/nodeui';
import type { HeaderDensity, PanelNodeHeaderProps } from '@/core/panelNodeBodyTypes';
import { cn } from '@/lib/utils/cn';
import { readStorageJson, writeStorageJson } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { CodeStudioProvider } from '@/surfaces/learning/learn/studio/CodeStudio';
import {
  useCodeStudioContent,
  useCodeStudioPhase,
} from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import { useStudioSpineNav } from '@/surfaces/learning/learn/studio/useStudioSpineNav';
import {
  AssembleModeProvider,
  AssembleModeTabs,
} from '@/surfaces/learning/learn/studio/components/assemble/assembleModeContext';
import { RecallPane } from '@/surfaces/learning/learn/studio/components/RecallPane';
import { TypeAlongPane } from '@/surfaces/learning/learn/studio/components/TypeAlongPane';
import { PanelNodeHeader } from '@/surfaces/learning/panels/PanelNodeHeader';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { EmptyState, useCanvasStatic } from '@/surfaces/collaboration/canvas';
import {
  PracticeAccessContext,
  useCatalogItemAccess,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { LockedDrillStage } from '@/surfaces/learning/learn/premium/lockedDrillStage';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { StudioAssembleStageBody } from './StudioAssembleStageBody';

type BuildTab = 'implement' | 'type' | 'rebuild';

interface TabDef {
  id: BuildTab;
  label: string;
  icon: LucideIcon;
  hint: string;
}

function isBuildTab(v: unknown): v is BuildTab {
  return v === 'implement' || v === 'type' || v === 'rebuild';
}

function loadBuildTab(): BuildTab | null {
  return readStorageJson<BuildTab | null>(
    STORAGE_KEYS.BUILD_TAB,
    null,
    (v): v is BuildTab | null => v === null || isBuildTab(v),
  );
}

/** Fallback shown if one Build mode throws, keeping the other modes usable. */
function BuildPaneError({ mode }: { mode: string }) {
  return (
    <div className="grid min-h-0 flex-1 place-items-center p-6">
      <EmptyState title={`${mode} hit a snag`} hint="Switch modes and back, or reload to retry." />
    </div>
  );
}

/**
 * The unified "Build" surface: Implement (recall from memory), Type-along
 * (guided typing), and Rebuild (reassemble the pieces) share one node, switched
 * with a vertical side-tab rail. Only the modes the problem supports appear —
 * Implement/Type need source, Rebuild needs code pieces.
 *
 * Available panes stay mounted (inactive ones hidden) so switching modes never
 * discards an in-progress typing run or a solved puzzle board.
 */
function BuildStudioInner({
  headerProps,
  hideHeader,
  headerDensity,
  narrowBody,
  initialBuildMode,
}: {
  headerProps: PanelNodeHeaderProps;
  hideHeader: boolean;
  headerDensity: HeaderDensity;
  narrowBody: boolean;
  initialBuildMode?: BuildTab;
}) {
  const { reference } = useCodeStudioContent();
  const { hasReassemble } = useCodeStudioPhase();
  const nav = useStudioSpineNav();
  const { item } = useCanvasStatic();
  const { canSave } = usePersonalizationAccess();
  // Implement / Type-along / Rebuild are all drills. Because every available
  // pane stays mounted (see below), suppressing the tab rail alone would leave
  // a live typing session running underneath — the panes have to go too.
  const access = useCatalogItemAccess(item.id);
  const practiceBlocked = access.state !== 'open';
  const hasSource = !!reference.trim();
  const typeAlongEnabled = useFeatureFlag('typealong');
  const available = useMemo(
    () => ({
      implement: hasSource,
      type: hasSource && typeAlongEnabled,
      rebuild: hasReassemble,
    }),
    [hasSource, hasReassemble, typeAlongEnabled],
  );

  const tabs = useMemo<TabDef[]>(() => {
    const list: TabDef[] = [];
    if (available.implement)
      list.push({ id: 'implement', label: 'Implement', icon: KeyboardIcon, hint: 'From memory' });
    if (available.type)
      list.push({ id: 'type', label: 'Type-along', icon: TypeIcon, hint: 'Guided typing' });
    if (available.rebuild)
      list.push({ id: 'rebuild', label: 'Rebuild', icon: PuzzleIcon, hint: 'Reassemble pieces' });
    return list;
  }, [available]);

  const [stored, setStored] = useState<BuildTab | null>(() =>
    initialBuildMode && isBuildTab(initialBuildMode)
      ? initialBuildMode
      : canSave
        ? loadBuildTab()
        : null,
  );
  useEffect(() => {
    setStored(
      initialBuildMode && isBuildTab(initialBuildMode)
        ? initialBuildMode
        : canSave
          ? loadBuildTab()
          : null,
    );
  }, [canSave, initialBuildMode]);
  const active: BuildTab =
    tabs.find((t) => t.id === stored)?.id ??
    tabs.find((t) => t.id === initialBuildMode)?.id ??
    tabs[0]?.id ??
    'type';
  const setActive = useCallback(
    (id: BuildTab) => {
      setStored(id);
      if (canSave) writeStorageJson(STORAGE_KEYS.BUILD_TAB, id);
    },
    [canSave],
  );

  // Roving-focus arrow-key navigation for the vertical tablist.
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const onRailKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const idx = Math.max(
        0,
        tabs.findIndex((t) => t.id === active),
      );
      const nextIdx =
        e.key === 'ArrowDown' ? (idx + 1) % tabs.length : (idx - 1 + tabs.length) % tabs.length;
      const next = tabs[nextIdx];
      if (next) {
        setActive(next.id);
        tabRefs.current[nextIdx]?.focus();
      }
    },
    [tabs, active, setActive],
  );

  // The assemble mode tabs drive a drill that isn't running for a withheld
  // viewer, so they leave with it.
  const header = !hideHeader && (
    <PanelNodeHeader
      {...headerProps}
      {...(!practiceBlocked && active === 'rebuild'
        ? {
            inlineToolbar: (
              <div className="panel-inline-toolbar panel-inline-toolbar--assemble nodrag flex items-center justify-center overflow-x-auto px-1">
                <AssembleModeTabs />
              </div>
            ),
          }
        : {})}
    />
  );

  const lockedBody = (
    <PracticeAccessContext.Provider value={access}>
      <LockedDrillStage
        drill={tabs.find((t) => t.id === active)?.label ?? 'Build'}
        shape="assemble"
        className="tal-build__locked flex"
        testId="build-studio-locked"
      />
    </PracticeAccessContext.Provider>
  );

  if (tabs.length === 0) {
    return (
      <>
        {header}
        <PanelBodyShell density={headerDensity} fill flush narrow={narrowBody}>
          {practiceBlocked ? lockedBody : <RecallPane />}
        </PanelBodyShell>
      </>
    );
  }

  return (
    <>
      {header}
      <PanelBodyShell density={headerDensity} fill flush narrow={narrowBody}>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="tal-build flex min-h-0 flex-1 overflow-hidden">
            <div
              role="tablist"
              aria-orientation="vertical"
              aria-label="Build mode"
              onKeyDown={onRailKeyDown}
              className={cn('tal-build__rail', narrowBody && 'tal-build__rail--narrow')}
            >
              {tabs.map((t, i) => {
                const Icon = t.icon;
                const on = t.id === active;
                return (
                  <button
                    key={t.id}
                    ref={(el) => {
                      tabRefs.current[i] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`build-tab-${t.id}`}
                    aria-selected={on}
                    aria-controls={`build-panel-${t.id}`}
                    aria-label={`${t.label} — ${t.hint}`}
                    tabIndex={on ? 0 : -1}
                    onClick={() => setActive(t.id)}
                    className={cn('tal-build__tab', on && 'tal-build__tab--active')}
                  >
                    <Icon className="tal-build__tab-icon h-4 w-4" aria-hidden />
                    <span className="tal-build__tab-label">{t.label}</span>
                    <span className="tal-build__tab-hint">{t.hint}</span>
                  </button>
                );
              })}
            </div>

            {/* Available panes stay mounted; inactive ones are hidden so switching
                modes preserves in-progress state. Each is isolated by an error
                boundary so one throwing mode can't blank the node. */}
            <div className="tal-build__body flex min-h-0 flex-1 flex-col overflow-hidden">
              {practiceBlocked && lockedBody}
              {!practiceBlocked && available.implement && (
                <div
                  role="tabpanel"
                  id="build-panel-implement"
                  aria-labelledby="build-tab-implement"
                  className={cn('flex min-h-0 flex-1 flex-col', active !== 'implement' && 'hidden')}
                >
                  <ErrorBoundary
                    label="build-implement"
                    resetKey={active}
                    fallback={<BuildPaneError mode="Implement" />}
                  >
                    <RecallPane />
                  </ErrorBoundary>
                </div>
              )}
              {!practiceBlocked && available.type && (
                <div
                  role="tabpanel"
                  id="build-panel-type"
                  aria-labelledby="build-tab-type"
                  className={cn('flex min-h-0 flex-1 flex-col', active !== 'type' && 'hidden')}
                >
                  <ErrorBoundary
                    label="build-type"
                    resetKey={active}
                    fallback={<BuildPaneError mode="Type-along" />}
                  >
                    <TypeAlongPane onNext={nav.onNext} nextLabel={nav.nextLabel} />
                  </ErrorBoundary>
                </div>
              )}
              {!practiceBlocked && available.rebuild && (
                <div
                  role="tabpanel"
                  id="build-panel-rebuild"
                  aria-labelledby="build-tab-rebuild"
                  className={cn('flex min-h-0 flex-1 flex-col', active !== 'rebuild' && 'hidden')}
                >
                  <ErrorBoundary
                    label="build-rebuild"
                    resetKey={active}
                    fallback={<BuildPaneError mode="Rebuild" />}
                  >
                    <StudioAssembleStageBody />
                  </ErrorBoundary>
                </div>
              )}
            </div>
          </div>
        </div>
      </PanelBodyShell>
    </>
  );
}

/** Canvas-node wrapper for the merged Build stage. */
export function BuildStudioBody(props: {
  headerProps: PanelNodeHeaderProps;
  hideHeader: boolean;
  headerDensity: HeaderDensity;
  narrowBody: boolean;
  initialBuildMode?: BuildTab;
}) {
  return (
    <CodeStudioProvider>
      <AssembleModeProvider>
        <BuildStudioInner {...props} />
      </AssembleModeProvider>
    </CodeStudioProvider>
  );
}
