/**
 * Shared canvas infrastructure for Game Night. Every game renders on a fixed
 * logical board framed by a locked xyflow viewport — no pan/zoom, the whole
 * board always fits the window (works from phones to ultrawide).
 */

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  Background,
  BackgroundVariant,
  ReactFlow,
  useReactFlow,
  type ReactFlowProps,
  type Node,
} from '@xyflow/react';
import { focusRing } from '@linearbits/sdk/ui';
import { PageToolbar } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useWorkspace } from '../../store/workspace';
import { useArcadeStrings } from '../locale';

export const TOOL_BTN = cn(
  focusRing,
  'inline-flex min-h-8 items-center gap-1.5 rounded-full border border-edge bg-panel2/60 px-3 py-1.5 text-xs font-medium text-ink2 transition hover:bg-panel2 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none',
);

/** The board-size / difficulty picker in a game's toolbar. */
export const TOOL_SELECT = cn(
  focusRing,
  'min-h-8 rounded-full border border-edge bg-panel2/60 px-2.5 py-1.5 text-xs font-medium text-ink2 transition hover:bg-panel2 hover:text-ink motion-reduce:transition-none',
);

/** The win card's primary action (play again, next round). */
export const WIN_BTN = cn(
  focusRing,
  'inline-flex min-h-9 items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:-translate-y-0.5 hover:shadow-theme-md motion-reduce:transition-none motion-reduce:hover:translate-y-0',
);

/** A game's control row: its live status at the start, its controls at the end. */
export function GameToolbar({ status, controls }: { status: ReactNode; controls: ReactNode }) {
  const t = useArcadeStrings();
  return (
    <PageToolbar
      label={t.puzzle.controls}
      start={status}
      end={controls}
      className="gap-x-3 gap-y-2 border-b border-edge bg-[var(--surface-glass)] px-4 py-2 backdrop-blur-xl"
    />
  );
}

/** Player accents used by the two-player games — theme accent vs. warm pink. */
export const PLAYER_COLORS = ['var(--accent)', '#e2557b'] as const;

const CONFETTI_COLORS = ['#f6a13c', '#e2557b', '#6db33f', '#8ed1f0', '#ffd75e', '#b28ff7'];

export function Confetti({ active }: { active: boolean }) {
  const bits = useMemo(() => {
    if (!active) return [];
    return Array.from({ length: 48 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.9,
      dur: 2.4 + Math.random() * 1.8,
      drift: Math.random() * 160 - 80,
      color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    }));
  }, [active]);
  if (bits.length === 0) return null;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
      {bits.map((c, i) => (
        <span
          key={i}
          className="jigsaw-confetti"
          style={{
            left: `${c.left}%`,
            background: c.color,
            animationDelay: `${c.delay}s`,
            animationDuration: `${c.dur}s`,
            ['--drift' as string]: `${c.drift}px`,
          }}
        />
      ))}
    </div>
  );
}

/** Bottom-anchored result card shown over the board when a game ends. */
export function WinCard({
  icon,
  title,
  subtitle,
  badge,
  children,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string | undefined;
  badge?: string | undefined;
  children?: ReactNode;
}) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-end justify-center pb-6">
      <div className="pointer-events-auto flex flex-col items-center gap-3 rounded-2xl border border-edge bg-[var(--surface-glass)] px-6 py-5 text-center shadow-theme-xl ring-1 ring-accent/10 backdrop-blur-xl sm:px-8">
        <span aria-hidden="true" className="text-accent [&>svg]:h-8 [&>svg]:w-8">
          {icon}
        </span>
        <div role="status">
          <p className="text-lg font-semibold text-ink">{title}</p>
          {subtitle ? <p className="mt-1 text-sm text-ink2">{subtitle}</p> : null}
          {badge ? (
            <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-accent">
              {badge}
            </p>
          ) : null}
        </div>
        {children ? (
          <div className="flex flex-wrap items-center justify-center gap-2">{children}</div>
        ) : null}
      </div>
    </div>
  );
}

/**
 * The locked game viewport. Pass regular ReactFlow props via `flowProps`;
 * absolute-positioned overlays (peek, confetti, win cards) go in `children`.
 * Bump `fitKey` after a reset to re-frame the board.
 */
export function GameBoard<NodeType extends Node = Node>({
  boardW,
  boardH,
  fitKey = 0,
  className,
  flowProps,
  children,
}: {
  boardW: number;
  boardH: number;
  fitKey?: number;
  className?: string | undefined;
  flowProps: ReactFlowProps<NodeType>;
  children?: ReactNode;
}) {
  const { theme } = useWorkspace();
  const { setViewport } = useReactFlow();
  const wrapRef = useRef<HTMLDivElement>(null);

  const fitBoard = useCallback(() => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 1 || rect.height < 1) return;
    const zoom = Math.min(rect.width / boardW, rect.height / boardH) * 0.96;
    void setViewport({
      x: (rect.width - boardW * zoom) / 2,
      y: (rect.height - boardH * zoom) / 2,
      zoom,
    });
  }, [boardW, boardH, setViewport]);

  useLayoutEffect(() => {
    fitBoard();
  }, [fitBoard, fitKey]);

  useEffect(() => {
    // Re-measure after layout settles — orientation changes and browser-chrome
    // resizes can fire observers mid-reflow with stale rects.
    let settle: number | null = null;
    const refit = () => {
      requestAnimationFrame(fitBoard);
      if (settle != null) window.clearTimeout(settle);
      settle = window.setTimeout(fitBoard, 180);
    };
    const observer = new ResizeObserver(refit);
    if (wrapRef.current) observer.observe(wrapRef.current);
    window.addEventListener('resize', refit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', refit);
      if (settle != null) window.clearTimeout(settle);
    };
  }, [fitBoard]);

  return (
    <div ref={wrapRef} className={cn('relative h-full min-h-0 w-full', className)}>
      <ReactFlow
        minZoom={0.05}
        maxZoom={2}
        panOnDrag={false}
        panOnScroll={false}
        zoomOnScroll={false}
        zoomOnPinch={false}
        zoomOnDoubleClick={false}
        autoPanOnNodeDrag={false}
        nodesConnectable={false}
        elementsSelectable={false}
        nodesFocusable={false}
        disableKeyboardA11y
        proOptions={{ hideAttribution: true }}
        colorMode={theme}
        className="h-full w-full"
        style={{ width: '100%', height: '100%' }}
        {...flowProps}
      >
        <Background variant={BackgroundVariant.Dots} gap={24} size={1.5} />
      </ReactFlow>
      {children}
    </div>
  );
}
