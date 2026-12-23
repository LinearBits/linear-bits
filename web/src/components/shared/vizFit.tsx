import {
  Component,
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { cn } from '@/lib/utils/cn';
import { nodeText, RADIUS_CTRL } from '@linearbits/design/ui/typography';
import {
  VIZ_FIT_PAD,
  VIZ_MEASURE_SELECTOR,
  computeVizFitLayout,
  mergeFootprint,
  resolveMeasureSize,
  type VizMeasureSize,
} from '@/lib/canvas/vizFitMeasure';

/**
 * Every frame of the current run, so the fit can hold one scale for the whole
 * run. Without it the box re-fits each frame to that frame's own size: a board
 * that grows (a trie gaining nodes, a table filling in) zooms out step by step
 * and one that grows then shrinks breathes in and out.
 */
export interface VizFitFootprint {
  /** Identity of the run (animation + input). A new key re-measures. */
  readonly key: string;
  /** One board per frame, built exactly like `children`. */
  readonly frames: readonly ReactNode[];
}

/** The element whose natural size the fit math reads (board, primitive, or the wrapper). */
function measureTargetIn(root: HTMLElement): HTMLElement {
  return (
    root.querySelector<HTMLElement>('.board-area') ??
    root.querySelector<HTMLElement>(VIZ_MEASURE_SELECTOR) ??
    root
  );
}

interface VizFitLayoutState {
  scale: number;
  w: number;
  h: number;
  nw: number;
  nh: number;
  fillH: number;
  fillW: number;
}

function attachVizFitSync({
  measureEl,
  content,
  footprintKey,
  footprintRef,
  footprintSize,
  hug,
  stretchStage,
  maxUpscale,
  fitPad,
  lastMeasureW,
  syncRef,
  setMeasuredKey,
  setLayout,
}: {
  measureEl: HTMLElement;
  content: HTMLElement;
  footprintKey: string | undefined;
  footprintRef: RefObject<HTMLDivElement | null>;
  footprintSize: RefObject<{ key: string; size: VizMeasureSize } | null>;
  hug: boolean;
  stretchStage: boolean;
  maxUpscale: number | undefined;
  fitPad: number;
  lastMeasureW: RefObject<number>;
  syncRef: RefObject<(() => void) | null>;
  setMeasuredKey: (key: string | null) => void;
  setLayout: (updater: (prev: VizFitLayoutState) => VizFitLayoutState) => void;
}): () => void {
  const measureFootprint = (cw: number): VizMeasureSize | null => {
    if (footprintKey === undefined) return null;
    const cached = footprintSize.current;
    if (cached && cached.key === footprintKey) return cached.size;
    const layer = footprintRef.current;
    if (!layer || layer.childElementCount === 0) return null;
    let size: VizMeasureSize = { w: 0, h: 0, boxH: 0 };
    for (const frame of Array.from(layer.children) as HTMLElement[]) {
      size = mergeFootprint(size, resolveMeasureSize(measureTargetIn(frame), cw));
    }
    // Not laid out yet (hidden ancestor): measure again on the next sync.
    if (size.w === 0 || size.h === 0) return null;
    footprintSize.current = { key: footprintKey, size };
    setMeasuredKey(footprintKey);
    return size;
  };

  // Zero-size retries are capped and cancellable: an unmounted or
  // permanently-hidden box must not keep a self-rescheduling rAF chain alive
  // (the ResizeObserver below re-syncs when a hidden box becomes visible).
  let retryRaf = 0;
  let retries = 0;
  let disposed = false;
  const MAX_ZERO_RETRIES = 30;

  const sync = () => {
    if (disposed) return;
    retryRaf = 0;
    const cw = measureEl.clientWidth;
    // In `hug` the node auto-heights to this box, so reading the parent's
    // clientHeight would feed back into the scale (runaway shrink). Bind the
    // fit to width and cap by the viewport so tall boards still fit.
    const ch = hug ? Math.max(1, window.innerHeight - fitPad * 2) : measureEl.clientHeight;
    if (cw === 0 || ch === 0) {
      if (retries++ < MAX_ZERO_RETRIES) retryRaf = requestAnimationFrame(sync);
      return;
    }

    const target = measureTargetIn(content);
    const live = resolveMeasureSize(target, cw);
    const { w: nw, h: nh } = live;
    if (nw === 0 || nh === 0) {
      if (retries++ < MAX_ZERO_RETRIES) retryRaf = requestAnimationFrame(sync);
      return;
    }
    retries = 0;

    // The run's footprint is the largest of every frame and this one; fitting
    // to it holds one scale for the whole run. A narrower frame stays anchored
    // at the footprint's left edge: re-centring it would slide every cell
    // sideways whenever one row grows or shrinks by a cell.
    const footprintMax = measureFootprint(cw);
    const run = footprintMax ? mergeFootprint(live, footprintMax) : live;

    // Scale is derived from the main animation height (`nh`); the box is sized
    // to the full stage (`boxH`) so a growing rail extends the box downward
    // without ever rescaling the board.
    // Compact stages keep the rail in-flow — use full stage height for hug too,
    // otherwise overflow:hidden clips the right rail column.
    const compact = target.classList.contains('viz-stage--compact');
    const fitH = hug && !compact ? run.h : run.boxH;
    const fit = computeVizFitLayout(run.w, fitH, cw, ch, fitPad, maxUpscale);
    lastMeasureW.current = cw;
    // Staged boards (main animation + side rail) stretch to the full panel
    // height so the rail column reaches the bottom. On mobile, also stretch
    // width so the rail sits flush right and the main animation gets the
    // leftover space. Compact stages opt out — no hollow frame.
    const isStage = stretchStage && !hug && target.classList.contains('viz-stage') && !compact;
    const fillH = isStage ? Math.max(1, ch - fitPad * 2) : 0;
    const fillW =
      isStage && measureEl.closest('.mobile-viz-board') ? Math.max(1, cw - fitPad * 2) : 0;
    const next = {
      scale: fit.scale,
      w: fit.w,
      h: fit.h,
      nw: run.w,
      nh: run.boxH,
      fillH,
      fillW,
    };
    // Bail on identical values: the eased box resize re-fires the observer
    // for ~13 frames per step, and each converged tick must not re-render.
    setLayout((prev) =>
      prev.scale === next.scale &&
      prev.w === next.w &&
      prev.h === next.h &&
      prev.nw === next.nw &&
      prev.nh === next.nh &&
      prev.fillH === next.fillH &&
      prev.fillW === next.fillW
        ? prev
        : next,
    );
  };

  let remeasureRaf = 0;
  const onRemeasure = () => {
    cancelAnimationFrame(remeasureRaf);
    remeasureRaf = requestAnimationFrame(sync);
  };
  syncRef.current = sync;
  onRemeasure();
  content.addEventListener('vizfit:remeasure', onRemeasure);

  return () => {
    disposed = true;
    cancelAnimationFrame(retryRaf);
    cancelAnimationFrame(remeasureRaf);
    if (syncRef.current === sync) syncRef.current = null;
    content.removeEventListener('vizfit:remeasure', onRemeasure);
  };
}

/** A frame that throws while measuring must not take the live board down with it. */
class FootprintBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Hidden copies of every frame, laid out in the same `.viz-fit-box__content >
 * .flip-frame` context as the live board so the same board CSS applies. Memoized
 * so stepping the player never re-renders the copies.
 */
const FootprintFrames = memo(function FootprintFrames({
  frames,
}: {
  readonly frames: readonly ReactNode[];
}) {
  return (
    <>
      {frames.map((node, i) => (
        <div key={i} className="viz-fit-box__content">
          <div className="flip-frame">{node}</div>
        </div>
      ))}
    </>
  );
});

/**
 * Auto-scaling viz container: measures its board content and downscales it to
 * fit the flex slot (or hug-wraps to the scaled size). Depends only on the pure
 * fit math in lib/canvas/vizFitMeasure, so it lives in the shared components
 * leaf — both canvas panels (shell) and plugin views can consume it. `nodeui`
 * re-exports it for its existing shell/canvas consumers.
 */
export function VizFitBox({
  children,
  className,
  remeasureKey,
  layout: layoutMode = 'fill',
  measureRef,
  stretchStage = true,
  maxUpscale,
  fitPad = VIZ_FIT_PAD,
  footprint,
}: {
  /**
   * The board only. The fit math measures `.board-area` (or a primitive) and
   * sizes the clipped stage to *that*, so sibling chrome rendered in here —
   * legends, Δ strips, captions — is height the board silently loses. Render
   * chrome outside the box.
   */
  readonly children: ReactNode;
  readonly className?: string;
  /** Bumps remeasure when viz frame/step changes. */
  readonly remeasureKey?: string | number;
  /** `fill` expands to the flex slot; `hug` shrink-wraps to scaled board size. */
  readonly layout?: 'fill' | 'hug';
  /** Flex-area element used for fit math when `layout="hug"`. */
  readonly measureRef?: RefObject<HTMLElement | null>;
  /** Let staged boards extend their rail to the full available panel height. */
  readonly stretchStage?: boolean;
  /** Optional surface-specific cap for enlarging small boards. */
  readonly maxUpscale?: number;
  /** Inner padding subtracted from the fit container (default 4px). */
  readonly fitPad?: number;
  /** Every frame of the run; the fit then holds the largest frame's size for all of them. */
  readonly footprint?: VizFitFootprint;
}) {
  const selfRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const footprintRef = useRef<HTMLDivElement>(null);
  // The run's largest frame, measured once per footprint key. The hidden copies
  // are mounted only until then: kept around, they would sit in every layout and
  // style pass and be cloned by every snapshot/GIF export of the board.
  const footprintSize = useRef<{ key: string; size: VizMeasureSize } | null>(null);
  const footprintKey = footprint?.key;
  const [measuredKey, setMeasuredKey] = useState<string | null>(null);
  const [layout, setLayout] = useState({
    scale: 1,
    w: 0,
    h: 0,
    nw: 0,
    nh: 0,
    fillH: 0,
    fillW: 0,
  });
  // Ease size/scale changes only after the first painted layout, so mount
  // doesn't animate in from zero.
  const [animReady, setAnimReady] = useState(false);
  const lastMeasureW = useRef(0);
  const syncRef = useRef<(() => void) | null>(null);
  const hug = layoutMode === 'hug';

  useEffect(() => {
    const id = requestAnimationFrame(() => setAnimReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useLayoutEffect(() => {
    const measureEl = hug && measureRef?.current ? measureRef.current : selfRef.current;
    const content = contentRef.current;
    if (!measureEl || !content) return;
    if (typeof ResizeObserver === 'undefined') return;
    return attachVizFitSync({
      measureEl,
      content,
      footprintKey,
      footprintRef,
      footprintSize,
      hug,
      stretchStage,
      maxUpscale,
      fitPad,
      lastMeasureW,
      syncRef,
      setMeasuredKey,
      setLayout,
    });
    // `children` is deliberately not a dep: every consumer signals content
    // changes via remeasureKey, and a ReactNode dep re-runs this (and its
    // forced layout reads) on every parent render — per frame during playback.
  }, [remeasureKey, hug, measureRef, stretchStage, maxUpscale, fitPad, footprintKey]);

  // Persistent observer — created once per (hug, measureRef), NOT per frame.
  // Re-observing every step would deliver the spec-mandated initial
  // notification one rendered frame later, mid-FLIP, where translated movers
  // inflate scrollWidth and jitter the fit. RO ignores transforms, so with a
  // stable observation a pure position-morph step fires nothing.
  useLayoutEffect(() => {
    const measureEl = hug && measureRef?.current ? measureRef.current : selfRef.current;
    const content = contentRef.current;
    if (!measureEl || !content) return;
    let observerRaf = 0;
    const footprintLayer = footprintRef.current;
    const ro = new ResizeObserver((entries) => {
      // Mounted hidden frames re-laid out (a new run): the cached footprint is
      // stale. The layer emptying itself once measured is not a change.
      if (
        footprintLayer &&
        footprintLayer.childElementCount > 0 &&
        entries.some((e) => e.target === footprintLayer)
      ) {
        footprintSize.current = null;
      }
      // In hug mode the measure parent's *height* follows our own eased box —
      // only width changes demand a re-fit, so ignore pure-height echoes.
      if (
        hug &&
        entries.every(
          (e) => e.target === measureEl && Math.round(e.contentRect.width) === lastMeasureW.current,
        )
      ) {
        return;
      }
      if (observerRaf !== 0) return;
      observerRaf = requestAnimationFrame(() => {
        observerRaf = 0;
        syncRef.current?.();
      });
    });
    ro.observe(measureEl);
    ro.observe(content);
    if (footprintLayer) ro.observe(footprintLayer);
    // A web font landing after the measurement changes every frame's width:
    // mount the hidden copies again and re-measure.
    const fonts = typeof document === 'undefined' ? undefined : document.fonts;
    const onFontsLoaded = () => {
      footprintSize.current = null;
      setMeasuredKey(null);
    };
    fonts?.addEventListener?.('loadingdone', onFontsLoaded);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(observerRaf);
      fonts?.removeEventListener?.('loadingdone', onFontsLoaded);
    };
  }, [hug, measureRef]);

  const scaled = layout.scale !== 1 && layout.nw > 0 && layout.nh > 0;
  // Staged fill: stretch the scaled content to the full panel so the rail
  // reaches the right edge and bottom. Applies even at scale 1.
  const stageFillH = !hug && layout.fillH > 0 && layout.nw > 0;
  const stageFillW = !hug && layout.fillW > 0 && layout.nw > 0;
  const stageFill = stageFillH || stageFillW;
  const sized = scaled || stageFill || (hug && layout.nw > 0 && layout.h > 0);
  const contentH = stageFillH ? layout.fillH / layout.scale : sized ? layout.nh : undefined;
  const contentW = stageFillW ? layout.fillW / layout.scale : sized ? layout.nw : undefined;
  const stageH = stageFillH ? layout.fillH : layout.h || undefined;
  const stageW = stageFillW ? layout.fillW : layout.w || undefined;
  const hugSize =
    hug && layout.w > 0 && layout.h > 0
      ? { width: layout.w + fitPad * 2, height: layout.h + fitPad * 2, maxWidth: '100%' }
      : undefined;

  return (
    <div
      data-layout={layoutMode}
      ref={selfRef}
      className={cn(
        'viz-fit-box relative flex overflow-hidden',
        hug
          ? 'viz-board-col--hug shrink-0 items-start justify-start'
          : 'min-h-0 flex-1 items-center justify-center',
        hug ? 'viz-fit-box--hug' : 'viz-fit-box--fill',
        animReady && 'viz-fit-anim-size',
        // Callers must not re-introduce h-full/flex-1 on hug boards — that recreates the hollow frame.
        hug && '!h-auto !max-h-none !flex-none',
        className,
      )}
      style={hugSize}
    >
      <div
        className={cn('viz-fit-box__stage', animReady && 'viz-fit-anim-size')}
        style={{
          width: stageW,
          height: stageH,
          // Clip the unscaled layout box, but let glyphs that sit flush with the
          // board's edge keep their overhang (a hard clip shaves the first letter).
          ...(sized ? { overflow: 'clip', overflowClipMargin: '4px' } : {}),
          flexShrink: 0,
        }}
      >
        <div
          ref={contentRef}
          className={cn('viz-fit-box__content', animReady && 'viz-fit-anim-scale')}
          style={{
            width: contentW,
            height: contentH,
            transform: sized && layout.scale !== 1 ? `scale(${layout.scale})` : undefined,
            transformOrigin: '0 0',
          }}
        >
          {children}
        </div>
      </div>
      <div
        ref={footprintRef}
        aria-hidden
        className="viz-fit-box__footprint"
        style={FOOTPRINT_STYLE}
      >
        {footprint && measuredKey !== footprint.key ? (
          <FootprintBoundary key={footprint.key}>
            <FootprintFrames frames={footprint.frames} />
          </FootprintBoundary>
        ) : null}
      </div>
    </div>
  );
}

/** Laid out (so it can be measured) but never painted, hit, or announced. */
const FOOTPRINT_STYLE = {
  position: 'absolute',
  left: 0,
  top: 0,
  visibility: 'hidden',
  pointerEvents: 'none',
  contain: 'layout style',
} as const;

/** Compact segmented control (mono label, active pill) for in-node tabs. */
export function MiniTabs<T extends string>({
  value,
  options,
  onChange,
  label = 'Options',
}: {
  readonly value: T;
  readonly options: readonly { readonly v: T; readonly label: ReactNode }[];
  readonly onChange: (v: T) => void;
  readonly label?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="mini-tabs nodrag inline-flex items-center gap-0.5 rounded-lg bg-panel2 p-0.5"
    >
      {options.map((o) => (
        <button
          tabIndex={0}
          key={o.v}
          type="button"
          role="tab"
          aria-selected={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            cn(
              RADIUS_CTRL,
              'inline-flex items-center justify-center px-2 py-1 font-medium transition-colors',
              nodeText.sm,
            ),
            'mini-tabs__button',
            value === o.v
              ? 'mini-tabs__button--active bg-panel text-ink shadow-[var(--shadow-sm)]'
              : 'text-ink3 hover:text-ink',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
