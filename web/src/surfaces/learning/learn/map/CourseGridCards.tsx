import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import { LockIcon, LogInIcon, SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { DIFFICULTY_TINT } from '@/content/difficultyTint';
import { microCodingLogo } from '@/content/microCodingLogos';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import {
  ContentLockChip,
  lockChipKind,
  type LockChipKind,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import type { MapCardFlowNode, MapNodeStatus } from '@/domain/learn/mapTypes';
import { MiniFlowPreview } from './nodes/MiniFlowPreview';
import { PatternFlowCanvas } from '@/surfaces/learning/panels/problem/PatternFlowCanvas';
import { KindMark } from '@/surfaces/learning/learn/marks/LessonMark';
import { STATUS_META, cardAriaLabel, kindIcon } from './statusMeta';
import { completionPercent } from '@/lib/utils/completionPercent';
import { clamp01 } from './courseGridHelpers';

const RING_R = 12;
const RING_C = 2 * Math.PI * RING_R;

const VIRTUALIZE_BOARD_CARDS_AT = 48;
const BOARD_CARD_COL_MIN = 196;
const BOARD_CARD_GAP = 6;
const BOARD_CARD_ROW = 194;

/**
 * Scrolls a virtualized grid's window onto one of its cards so the row mounts.
 * Returns false when the card is not in this grid.
 */
export type RevealCard = (nodeId: string) => boolean;
export type RevealRegistry = Map<string, RevealCard>;

/** Round-capped progress arc over a faint track — the board twin of the canvas ring. */
function GridRing({
  progress,
  status,
  locked,
  lockKind,
  children,
}: {
  progress: number;
  status: MapNodeStatus;
  locked: boolean;
  lockKind?: LockChipKind | undefined;
  children: ReactNode;
}) {
  const p = clamp01(progress);
  return (
    <span
      className="grid-card__ring"
      data-status={status}
      {...(lockKind ? { 'data-lock': lockKind } : {})}
      aria-hidden="true"
    >
      <svg className="grid-card__ring-svg" viewBox="0 0 28 28">
        <circle className="grid-card__ring-track" cx="14" cy="14" r={RING_R} />
        {!locked && p > 0 ? (
          <circle
            className="grid-card__ring-arc"
            cx="14"
            cy="14"
            r={RING_R}
            style={{ strokeDasharray: `${(p * RING_C).toFixed(2)} ${RING_C.toFixed(2)}` }}
          />
        ) : null}
      </svg>
      <span className="grid-card__ring-glyph">{children}</span>
    </span>
  );
}

/**
 * Memoized: the board re-renders on every search keystroke and facet change
 * (new `visibleSections` array), but most individual card `node` objects are
 * referentially unchanged from the last render — memo skips re-rendering those.
 */
const GridCard = memo(function GridCard({
  node,
  onOpen,
}: {
  node: MapCardFlowNode;
  onOpen: (node: MapCardFlowNode) => void;
}) {
  const data = node.data;
  const status = data.status;
  const locked = status === 'locked';
  const lockKind = data.paywallLocked ? lockChipKind(data.unlock) : undefined;
  // A paywall card remains one native trigger: centralized navigation decides
  // whether to open sign-in or the premium dialog. Prerequisite locks stay inert.
  const actionable = !locked || data.paywallLocked === true;
  const LanguageLogo = data.variant === 'course' ? microCodingLogo(data.refId) : null;
  const Icon = data.variant === 'item' ? kindIcon(data.kind) : courseIcon(data.icon);
  const difficultyColor = data.difficulty ? DIFFICULTY_TINT[data.difficulty] : undefined;
  const pct = completionPercent(data.progress, 1);
  const showPct = data.variant === 'course' && pct > 0 && pct < 100;
  const blockedBy = locked ? (data.blockedBy ?? []) : [];
  // An aria-label on a button replaces its whole subtree for screen readers,
  // so the visible subtitle/meta must come back as a description.
  const uid = useId();
  const subtitleId = `${uid}s`;
  const footId = `${uid}f`;
  const hasFootText = Boolean(data.difficulty || data.meta || blockedBy.length);
  const describedBy =
    [data.subtitle ? subtitleId : null, hasFootText ? footId : null].filter(Boolean).join(' ') ||
    undefined;

  return (
    <button
      type="button"
      className={cn(
        'grid-card',
        data.beacon && 'grid-card--beacon',
        data.active && 'grid-card--active',
      )}
      data-variant={data.variant}
      data-status={status}
      {...(lockKind ? { 'data-lock': lockKind } : {})}
      data-card-id={node.id}
      // The graph builders compose this with the live lock hold, token price
      // and balance, and rebuild the nodes when those change.
      aria-label={node.ariaLabel ?? cardAriaLabel(data)}
      {...(describedBy ? { 'aria-describedby': describedBy } : {})}
      aria-disabled={!actionable || undefined}
      // A course grid can hold dozens of prerequisite-locked cards whose
      // activation does nothing. Skip those while keeping paywall cards in the
      // tab order because centralized navigation gives them a real next step.
      tabIndex={actionable ? undefined : -1}
      onClick={() => {
        if (actionable) onOpen(node);
      }}
    >
      <span className="grid-card__head">
        <GridRing progress={data.progress} status={status} locked={locked} lockKind={lockKind}>
          {locked ? (
            lockKind === 'sign-in' ? (
              <LogInIcon size={9} />
            ) : (
              <LockIcon size={9} />
            )
          ) : LanguageLogo ? (
            <LanguageLogo className="h-2.5 w-2.5" />
          ) : (
            <Icon size={10} />
          )}
        </GridRing>
        {data.sequence ? (
          <span className="grid-card__step">{String(data.sequence.index).padStart(2, '0')}</span>
        ) : null}
        {data.beacon ? (
          <span className="grid-card__beacon-tag">
            <SparklesIcon size={9} /> Up next
          </span>
        ) : (
          <span className="grid-card__status" data-status={status}>
            {showPct ? `${pct}%` : STATUS_META[status].label}
          </span>
        )}
      </span>
      <span className="grid-card__titles">
        <strong>
          <KindMark kind={data.kind} className="grid-card__kind-mark" />
          <span className="grid-card__title-text">{data.title}</span>
        </strong>
        {data.subtitle ? <small id={subtitleId}>{data.subtitle}</small> : null}
      </span>
      {data.preview ? (
        <span className="grid-card__preview" aria-hidden="true">
          {data.variant === 'lab' ? (
            <PatternFlowCanvas spec={data.preview} label={`${data.title} flow`} />
          ) : (
            <MiniFlowPreview spec={data.preview} />
          )}
        </span>
      ) : null}
      <span className="grid-card__foot" id={footId}>
        {data.difficulty ? (
          <span
            className="grid-card__difficulty"
            style={{ ['--diff-tint' as string]: difficultyColor }}
          >
            {data.difficulty}
          </span>
        ) : null}
        {data.meta ? <span className="grid-card__meta">{data.meta}</span> : null}
        {blockedBy.length ? (
          // Full list, wrapped — a "+2" would hide prereq names from touch
          // users, who get no hover title and no rail below 820px.
          <span className="grid-card__blocked">After {blockedBy.join(', ')}</span>
        ) : null}
        {data.paywallLocked ? (
          <ContentLockChip
            unlock={data.unlock}
            itemKind={data.kind}
            data-testid="grid-card-lock"
            className="grid-card__unlock"
          />
        ) : null}
      </span>
    </button>
  );
});

export function BoardCardGrid({
  sectionId,
  cards,
  onOpen,
  scrollRef,
  revealers,
}: {
  sectionId: string;
  cards: readonly MapCardFlowNode[];
  onOpen: (node: MapCardFlowNode) => void;
  scrollRef: RefObject<HTMLDivElement | null>;
  revealers: RefObject<RevealRegistry | null>;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(1);
  useLayoutEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const measure = () => {
      const width = el.clientWidth;
      setCols(
        Math.max(1, Math.floor((width + BOARD_CARD_GAP) / (BOARD_CARD_COL_MIN + BOARD_CARD_GAP))),
      );
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  const virtualize = cards.length >= VIRTUALIZE_BOARD_CARDS_AT;
  // The board's ref attaches after this child's layout effects on mount, so the
  // scroller is read in a passive effect and held as state: the virtualizer
  // would otherwise stay detached until some unrelated re-render.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  useEffect(() => {
    if (virtualize) setScroller(scrollRef.current);
  }, [virtualize, scrollRef]);
  // The grid sits below the toolbar and every earlier section, so the
  // virtualizer must know where it starts inside the scroller or it renders
  // the rows for a window measured from the top of the board. Re-measured when
  // filtering hands this grid new cards (earlier sections reflow with it) and
  // when the board resizes.
  const [scrollMargin, setScrollMargin] = useState(0);
  useLayoutEffect(() => {
    const grid = gridRef.current;
    if (!virtualize || !grid || !scroller) return;
    const measure = () => {
      const next = Math.round(
        grid.getBoundingClientRect().top -
          scroller.getBoundingClientRect().top -
          scroller.clientTop +
          scroller.scrollTop,
      );
      setScrollMargin((prev) => (prev === next ? prev : next));
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(scroller);
    return () => ro?.disconnect();
  }, [virtualize, scroller, cards, cols]);
  const rowCount = Math.ceil(cards.length / cols);
  const virtualizer = useVirtualizer({
    count: virtualize ? rowCount : 0,
    getScrollElement: () => scroller,
    estimateSize: () => BOARD_CARD_ROW,
    overscan: 4,
    scrollMargin,
  });

  // Jumps (N, Random) query the DOM for their card; a virtualized row off-screen
  // has none, so the board asks this grid to scroll it into the window first.
  useEffect(() => {
    const registry = revealers.current;
    if (!virtualize || !registry) return;
    registry.set(sectionId, (nodeId) => {
      const index = cards.findIndex((node) => node.id === nodeId);
      if (index === -1) return false;
      virtualizer.scrollToIndex(Math.floor(index / cols), { align: 'center' });
      return true;
    });
    return () => {
      registry.delete(sectionId);
    };
  }, [cards, cols, revealers, sectionId, virtualize, virtualizer]);

  if (!virtualize) {
    return (
      <div ref={gridRef} className="course-board__grid" role="list">
        {cards.map((node) => (
          <div key={node.id} role="listitem" className="course-board__cell">
            <GridCard node={node} onOpen={onOpen} />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      ref={gridRef}
      className="course-board__grid course-board__grid--virtual"
      role="list"
      style={{ height: virtualizer.getTotalSize() }}
    >
      {virtualizer.getVirtualItems().map((row) => {
        const start = row.index * cols;
        const slice = cards.slice(start, start + cols);
        return (
          <div
            key={row.key}
            role="presentation"
            className="course-board__virtual-row"
            style={{
              transform: `translateY(${row.start - scrollMargin}px)`,
              gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
            }}
          >
            {slice.map((node) => (
              <div key={node.id} role="listitem" className="course-board__cell">
                <GridCard node={node} onOpen={onOpen} />
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
