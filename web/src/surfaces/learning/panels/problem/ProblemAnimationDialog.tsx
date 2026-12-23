import {
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  FilmIcon,
  LayersIcon,
  XIcon,
} from 'lucide-react';
import { pagePath } from '@/lib/navigation/appRoute';
import { addToIdeaBoard } from '@/lib/navigation/ideaBoardInbox';
import { staticCatalog, type Item } from '@/content';
import { useCatalog } from '@/content/catalogLive';
import { codeVariantApproachLabel } from '@/domain/learn/codeVariants';
import { MethodGuideContent } from './MethodGuideContent';
import { isEditableTarget } from '@/lib/utils/keyboard';
import { CanvasStaticContext } from '@/lib/canvas';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { stepPlanRunTo } from '@/store/study/planRunSignal';
import {
  useCatalogItemAccess,
  useIsPracticeBlocked,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { useFeaturePlanPrompt } from '@/surfaces/learning/learn/premium/featurePlanAccess';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import {
  mergeCatalogItemAccess,
  PracticeAccessContext,
  usePracticeAccess,
} from '@/surfaces/learning/learn/premium/practiceAccess';
import {
  pagerItemsForItem,
  pagerScopeSourceForItem,
  usePagerScopeDeps,
} from '@/store/study/pagerItems';
import { carryCurrentStage } from '@/store/study/studioStageCarry';
import {
  pagerFillPercent,
  resolveStudioPagerNeighbors,
  unitLabel,
  type StudioPagerDirection,
} from '@/hooks/useProblemPager';
import { CompactSegmentedTabs, type CompactSegmentedTab } from '@/shell/CompactSegmentedTabs';
import { useOptionalWorkspaceNavigation } from '@/store/workspace';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { ensureReactFlowCssLoaded } from '@/styles/ensureWorkspaceCss';
import { listProblemAnimations, type ProblemAnimationMeta } from '@/content/problemAnimations';
import { useSelectedAlternativeVariant } from './useSelectedAlternativeVariant';
import { ProblemAnimationPlayer } from './ProblemAnimationPlayer';
import './ProblemAnimationDialog.css';

type VariantTab = CompactSegmentedTab & { id: string };

type ProblemAnimationDialogProps = {
  item: Item;
  animations: readonly ProblemAnimationMeta[];
  preferredInput?: unknown;
  /** Replay tab to open on (a refresh of `?animv=`); ignored when the item has no such replay. */
  initialAnimationId?: string | null;
  /** The learner picked another replay tab; null is the item's default replay. */
  onAnimationChange?: (animationId: string | null) => void;
  onSelectItem?: (item: Item) => void;
  onClose: () => void;
};

export function ProblemAnimationDialog(props: ProblemAnimationDialogProps) {
  const [pagedItemState, setPagedItemState] = useState<{
    allowedItemIds: ReadonlySet<string>;
    item: Item;
  } | null>(null);
  const currentItem =
    pagedItemState && pagedItemState.allowedItemIds.has(props.item.id)
      ? pagedItemState.item
      : props.item;
  const inheritedAccess = usePracticeAccess();
  const keyedAccess = useCatalogItemAccess(currentItem.id);
  const access = mergeCatalogItemAccess(inheritedAccess, keyedAccess);
  // `animations` is a prop of `ProblemAnimationDialogAllowed` and a dep of its
  // active-id effect. Rebuilt raw it was a new array on every render, so that
  // effect re-ran every render — memoize the map and the resolved list together.
  const animations = useMemo(() => {
    const canonical = listProblemAnimations(currentItem);
    if (currentItem.id !== props.item.id) return canonical;
    const byId = new Map(canonical.map((animation) => [animation.id, animation] as const));
    return props.animations.flatMap((animation) => {
      const match = byId.get(animation.id);
      return match ? [match] : [];
    });
  }, [currentItem, props.item.id, props.animations]);
  const baseItemId = props.item.id;
  const onSelectItem = props.onSelectItem;
  const handleSelectItem = useCallback(
    (nextItem: Item) => {
      setPagedItemState((current) => ({
        allowedItemIds: new Set([...(current?.allowedItemIds ?? []), baseItemId, nextItem.id]),
        item: nextItem,
      }));
      onSelectItem?.(nextItem);
    },
    [baseItemId, onSelectItem],
  );
  if (access.state !== 'open' || animations.length === 0) return null;
  return (
    <PracticeAccessContext.Provider value={access}>
      <ProblemAnimationDialogAllowed
        {...props}
        item={currentItem}
        baseItemId={baseItemId}
        animations={animations}
        preferredInput={currentItem.id === props.item.id ? props.preferredInput : undefined}
        initialAnimationId={
          currentItem.id === props.item.id ? (props.initialAnimationId ?? null) : null
        }
        onSelectItem={handleSelectItem}
      />
    </PracticeAccessContext.Provider>
  );
}

function ProblemAnimationDialogAllowed({
  item,
  baseItemId,
  animations,
  preferredInput,
  initialAnimationId,
  onAnimationChange,
  onSelectItem,
  onClose,
}: ProblemAnimationDialogProps & { baseItemId: string }) {
  const parentStatic = useContext(CanvasStaticContext);
  const rawSelectedAlternative = useSelectedAlternativeVariant();
  const selectedAlternative =
    item.id === baseItemId && (!parentStatic || parentStatic.item.id === item.id)
      ? rawSelectedAlternative
      : undefined;
  const { catalog: liveCatalog } = useCatalog();
  const catalog = liveCatalog.items.length > 0 ? liveCatalog : staticCatalog;
  const navigation = useOptionalWorkspaceNavigation();
  const boardOn = useFeatureFlag('interview_canvas');
  // Every board sits behind the `canvas` plan wall: a viewer without it is
  // asked here instead of pinning onto that wall.
  const canvasPlan = useFeaturePlanPrompt('canvas', 'animation-pin-to-board');
  const isPracticeBlocked = useIsPracticeBlocked();
  const activeTrackId = navigation?.activeTrackId ?? null;
  const activeCategoryId = navigation?.activeCategoryId ?? null;
  const scopeDeps = usePagerScopeDeps();
  const pager = useMemo(() => {
    const canOpenReplay = (entry: Item) =>
      !isPracticeBlocked(entry.id) && listProblemAnimations(entry).length > 0;
    const rawScope = pagerItemsForItem(catalog, item.id, activeTrackId, activeCategoryId);
    // A Practice set (or a running plan) is the whole walk: replays page through
    // its animated problems only, even when that leaves nothing to step to.
    const source = pagerScopeSourceForItem(item.id);
    if ((source === 'practice' || source === 'run') && rawScope?.some((e) => e.id === item.id)) {
      return resolveStudioPagerNeighbors(
        catalog,
        item.id,
        rawScope.filter((entry) => entry.id === item.id || canOpenReplay(entry)),
      );
    }
    const animatedScope = rawScope?.filter(canOpenReplay);
    if (
      animatedScope &&
      animatedScope.length > 1 &&
      animatedScope.some((entry) => entry.id === item.id)
    ) {
      return resolveStudioPagerNeighbors(catalog, item.id, animatedScope);
    }
    const animatedCatalog = catalog.items.filter((entry) => entry.pluginId && canOpenReplay(entry));
    if (animatedCatalog.some((entry) => entry.id === item.id)) {
      return resolveStudioPagerNeighbors(catalog, item.id, animatedCatalog);
    }
    return resolveStudioPagerNeighbors(catalog, item.id, rawScope);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalog, item.id, activeTrackId, activeCategoryId, isPracticeBlocked, ...scopeDeps]);
  const pagerScope = useMemo(
    () => pagerScopeSourceForItem(item.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [item.id, ...scopeDeps],
  );
  const practiceScoped = pagerScope === 'practice' || pagerScope === 'run';
  const titleId = useId();
  const panelId = `problem-animation-panel-${useId()}`;
  const panelRef = useRef<HTMLDivElement>(null);
  const pagerRef = useRef<HTMLElement>(null);
  const [headSlot, setHeadSlot] = useState<HTMLDivElement | null>(null);
  const steppedRef = useRef(false);
  const selectedMethodLabel = selectedAlternative
    ? codeVariantApproachLabel(selectedAlternative)
    : '';
  const matchingAnimation = selectedAlternative?.approachId
    ? animations
        .slice(1)
        .find(
          (animation) =>
            animation.id === selectedAlternative.approachId ||
            animation.approachId === selectedAlternative.approachId,
        )
    : undefined;
  const defaultAnimationId = matchingAnimation?.id ?? animations[0]?.id ?? '';
  const [activeId, setActiveId] = useState(() =>
    initialAnimationId && animations.some((anim) => anim.id === initialAnimationId)
      ? initialAnimationId
      : defaultAnimationId,
  );
  const activeItemIdRef = useRef(item.id);

  useEffect(() => {
    if (activeItemIdRef.current !== item.id) {
      activeItemIdRef.current = item.id;
      setActiveId(defaultAnimationId);
      onAnimationChange?.(defaultAnimationId || null);
      return;
    }
    if (!animations.some((anim) => anim.id === activeId)) {
      setActiveId(defaultAnimationId);
    }
  }, [animations, activeId, defaultAnimationId, item.id, onAnimationChange]);

  const stepProblem = useCallback(
    (target: Item | undefined) => {
      if (!target || target.id === item.id) return;
      steppedRef.current = true;
      onSelectItem?.(target);
      const memoryRoomOpen =
        typeof document !== 'undefined' &&
        document.querySelector('[data-memory-room-dialog-shell]') !== null;
      if (
        navigation?.problemFocused &&
        (navigation.activeItemId === item.id || navigation.activeItemId === baseItemId) &&
        !memoryRoomOpen
      ) {
        carryCurrentStage();
        // A running plan moves its own step so the runner bar follows the replay.
        if (!stepPlanRunTo(target.id)) navigation.openProblem(target.id);
      }
    },
    [baseItemId, item.id, navigation, onSelectItem],
  );

  useLayoutEffect(() => {
    if (!steppedRef.current) return;
    steppedRef.current = false;
    const pagerEl = pagerRef.current;
    if (!pagerEl || typeof document === 'undefined') return;
    const activeEl = document.activeElement;
    if (
      !activeEl ||
      activeEl === document.body ||
      (pagerEl.contains(activeEl) && activeEl.matches(':disabled'))
    ) {
      pagerEl
        .querySelector<HTMLButtonElement>('.problem-animation-dialog__pager-btn:not(:disabled)')
        ?.focus();
    }
  }, [item.id]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
      if (isEditableTarget(event.target) || event.isComposing) return;
      const foreignModal = [...document.querySelectorAll('[aria-modal="true"]')].some(
        (modal) => modal !== panelRef.current && !panelRef.current?.contains(modal),
      );
      if (foreignModal) return;
      const isBracket = event.key === '[' || event.key === ']';
      if (
        !isBracket &&
        event.target instanceof Element &&
        event.target.closest(
          '.anim-transport, [role="tablist"], [role="slider"], [role="radiogroup"], [role="listbox"], [role="menu"], [role="spinbutton"]',
        )
      ) {
        return;
      }
      if (
        (event.key === 'f' || event.key === 'F') &&
        !(
          event.target instanceof Element &&
          event.target.closest('input, textarea, [contenteditable="true"]')
        )
      ) {
        event.preventDefault();
        if (!document.fullscreenElement) {
          panelRef.current?.requestFullscreen?.().catch(() => {});
        } else {
          document.exitFullscreen?.().catch(() => {});
        }
        return;
      }
      const direction: StudioPagerDirection | null =
        event.key === 'ArrowLeft' || event.key === '['
          ? 'prev'
          : event.key === 'ArrowRight' || event.key === ']'
            ? 'next'
            : null;
      if (!direction) return;
      event.preventDefault();
      const target = direction === 'prev' ? pager?.prev : pager?.next;
      if (target) stepProblem(target);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [pager?.next, pager?.prev, stepProblem]);

  // A few boards (find-duplicate-number) draw on React Flow. The workspace only
  // loads its stylesheet in visualize/play mode, and memory rooms never do, so
  // without this the nodes fall back to normal flow and stack into a staircase.
  useEffect(() => {
    void ensureReactFlowCssLoaded();
  }, []);

  useFocusTrap(true, panelRef, {
    onEscape: onClose,
    initialFocusSelector: '.problem-animation-dialog__close',
  });
  useBodyScrollLock(true);

  const tabs: VariantTab[] = useMemo(
    () =>
      animations.map((anim) => ({
        id: anim.id,
        label: anim.variant?.trim() || anim.title,
        meta: 'Animation',
        color: 'var(--accent)',
        Icon: FilmIcon,
      })),
    [animations],
  );

  const active =
    (activeItemIdRef.current === item.id
      ? animations.find((anim) => anim.id === activeId)
      : undefined) ??
    matchingAnimation ??
    animations[0];
  if (!active) return null;
  const referenceReplay = active.id === animations[0]?.id;
  const selectedMethodMatchesReplay = active.id === matchingAnimation?.id;
  const showPager = Boolean(pager && pager.index != null && pager.total > 1);
  const pagerUnit = pager ? unitLabel(pager.kind) : 'problem';
  const pagerFill = pager && pager.index != null ? pagerFillPercent(pager.index, pager.total) : 0;

  const panel = (
    <div
      className="problem-animation-dialog"
      role="presentation"
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <button
        tabIndex={0}
        type="button"
        className="problem-animation-dialog__backdrop"
        aria-label="Close animation dialog"
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className="problem-animation-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        {/* The visible title lives in the header slot (rendered by the player), so the
            dialog's accessible name is carried by this off-screen heading. */}
        <h2 id={titleId} className="problem-animation-dialog__sr-title">
          {item.title}
        </h2>
        <header className="problem-animation-dialog__header">
          {showPager && pager ? (
            <nav
              ref={pagerRef}
              aria-label={pager.kind === 'problem' ? 'Problem pagination' : 'Lesson pagination'}
              className="problem-animation-dialog__pager"
            >
              <button
                tabIndex={!pager.first ? -1 : 0}
                type="button"
                className="problem-animation-dialog__pager-btn"
                aria-label={
                  pager.first
                    ? `First ${pagerUnit}: ${pager.first.title}`
                    : `Already at first ${pagerUnit}`
                }
                title={
                  pager.first
                    ? `First ${pagerUnit}: ${pager.first.title}`
                    : `Already at first ${pagerUnit}`
                }
                disabled={!pager.first}
                onClick={() => stepProblem(pager.first)}
              >
                <ChevronsLeftIcon aria-hidden />
              </button>
              <button
                tabIndex={!pager.prev ? -1 : 0}
                type="button"
                className="problem-animation-dialog__pager-btn"
                aria-label={
                  pager.prev ? `Previous: ${pager.prev.title} (←)` : `No previous ${pagerUnit}`
                }
                title={
                  pager.prev ? `Previous: ${pager.prev.title} (←)` : `No previous ${pagerUnit}`
                }
                disabled={!pager.prev}
                onClick={() => stepProblem(pager.prev)}
              >
                <ChevronLeftIcon aria-hidden />
              </button>
              <span
                className="problem-animation-dialog__pager-folio"
                aria-live="polite"
                aria-current="page"
                title={
                  practiceScoped ? `${item.title} · stepping through your practice set` : item.title
                }
              >
                <span className="problem-animation-dialog__pager-label">
                  {practiceScoped ? (
                    <span className="problem-animation-dialog__pager-scope">Practice</span>
                  ) : null}
                  <span className="problem-animation-dialog__pager-index">{pager.index}</span>
                  <span className="problem-animation-dialog__pager-sep">of</span>
                  <span className="problem-animation-dialog__pager-total">{pager.total}</span>
                </span>
                <span className="problem-animation-dialog__pager-rail" aria-hidden>
                  <span
                    className="problem-animation-dialog__pager-rail-fill"
                    style={{ width: `${pagerFill}%` }}
                  />
                </span>
              </span>
              <button
                tabIndex={!pager.next ? -1 : 0}
                type="button"
                className="problem-animation-dialog__pager-btn"
                aria-label={pager.next ? `Next: ${pager.next.title} (→)` : `No next ${pagerUnit}`}
                title={pager.next ? `Next: ${pager.next.title} (→)` : `No next ${pagerUnit}`}
                disabled={!pager.next}
                onClick={() => stepProblem(pager.next)}
              >
                <ChevronRightIcon aria-hidden />
              </button>
              <button
                tabIndex={!pager.last ? -1 : 0}
                type="button"
                className="problem-animation-dialog__pager-btn"
                aria-label={
                  pager.last
                    ? `Last ${pagerUnit}: ${pager.last.title}`
                    : `Already at last ${pagerUnit}`
                }
                title={
                  pager.last
                    ? `Last ${pagerUnit}: ${pager.last.title}`
                    : `Already at last ${pagerUnit}`
                }
                disabled={!pager.last}
                onClick={() => stepProblem(pager.last)}
              >
                <ChevronsRightIcon aria-hidden />
              </button>
            </nav>
          ) : null}
          <div ref={setHeadSlot} className="problem-animation-dialog__head" />
          <div className="problem-animation-dialog__actions">
            {boardOn ? (
              <button
                tabIndex={0}
                type="button"
                className="problem-animation-dialog__canvas-pin flex items-center gap-1.5 rounded-lg border border-edge/60 bg-panel/80 px-2.5 py-1 text-xs font-semibold text-ink2 transition-colors hover:border-accent/60 hover:bg-accent/15 hover:text-ink shadow-sm"
                aria-label={`Pin Animation to Collaborative Canvas${canvasPlan.locked ? PRO_LOCK_SR_SUFFIX : ''}`}
                title={
                  canvasPlan.locked
                    ? `Boards come with ${canvasPlan.planName}`
                    : 'Pin the animation to the collaborative board'
                }
                data-plan-locked={canvasPlan.locked ? '' : undefined}
                onClick={() => {
                  if (canvasPlan.locked) {
                    canvasPlan.prompt();
                    return;
                  }
                  // A board open in this tab takes the card at once; otherwise the
                  // request waits in the inbox and the board opens in a new tab.
                  const result = addToIdeaBoard(
                    { kind: 'animation', id: item.id, animationId: active.id },
                    { open: false },
                  );
                  onClose();
                  if (result === 'placed') return;
                  if (navigation) {
                    navigation.enterCanvas();
                  } else if (typeof window !== 'undefined') {
                    window.location.assign(`${pagePath('interview')}?view=ideas`);
                  }
                }}
              >
                <ProLockGlyph locked={canvasPlan.locked}>
                  <LayersIcon className="h-3.5 w-3.5" aria-hidden />
                </ProLockGlyph>
                <span className="hidden sm:inline">Pin to Board</span>
              </button>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              className="problem-animation-dialog__close"
              aria-label="Close"
              onClick={onClose}
            >
              <XIcon aria-hidden />
            </button>
          </div>
        </header>
        {tabs.length > 1 ? (
          <div className="problem-animation-dialog__tabs">
            <CompactSegmentedTabs
              tabs={tabs}
              activeKey={active.id}
              keyFor={(tab) => tab.id}
              onSelect={(tab) => {
                setActiveId(tab.id);
                onAnimationChange?.(tab.id === defaultAnimationId ? null : tab.id);
              }}
              controlsFor={() => panelId}
              ariaLabel="Animation variants"
              selectedClassName="bg-panel text-ink"
              idleClassName="text-ink3 hover:bg-panel/70 hover:text-ink"
            />
          </div>
        ) : null}
        <div
          id={panelId}
          role="tabpanel"
          aria-label={active.variant?.trim() || active.title}
          className="problem-animation-dialog__body"
        >
          {selectedAlternative ? (
            <div className="problem-animation-dialog__method-scope">
              <p>
                {referenceReplay
                  ? 'This replay and its Big-O teach the reference method.'
                  : selectedMethodMatchesReplay
                    ? `This replay follows your selected code method: ${selectedMethodLabel}.`
                    : `This replay teaches ${active.variant?.trim() || active.title}.`}{' '}
                {!selectedMethodMatchesReplay
                  ? `Selected code method: ${selectedMethodLabel}.`
                  : null}
              </p>
              <details className="problem-animation-dialog__method-guide">
                <summary tabIndex={0}>How {selectedMethodLabel} works</summary>
                <div className="problem-animation-dialog__method-guide-content">
                  <MethodGuideContent
                    variant={selectedAlternative}
                    label={selectedMethodLabel}
                    showTitle={false}
                  />
                </div>
              </details>
            </div>
          ) : !referenceReplay ? (
            <div className="problem-animation-dialog__method-scope">
              <p>
                This replay teaches {active.variant?.trim() || active.title}. The Code Studio
                reference uses {animations[0]?.variant?.trim() || animations[0]?.title}.
              </p>
            </div>
          ) : null}
          <ProblemAnimationPlayer
            key={`${item.id}:${active.id}`}
            item={item}
            animationId={active.id}
            approachId={active.approachId}
            preferredInput={preferredInput}
            referenceReplay={referenceReplay}
            replayMethodLabel={active.variant?.trim() || active.title}
            referenceScoped={!!selectedAlternative && referenceReplay}
            headSlot={headSlot}
          />
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(panel, document.body);
}
