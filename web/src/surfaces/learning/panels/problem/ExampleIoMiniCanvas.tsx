import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { clipboardWriteSupported, writeClipboardText } from '@/platform/clipboard';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { PuzzlePiece } from '@/surfaces/learning/learn/mind-maps/puzzle/PuzzlePiece';
import {
  PUZZLE_BLEED,
  PUZZLE_JOINT_DEPTH,
  type PuzzleJointSpec,
  type PuzzleJointState,
} from '@/surfaces/learning/learn/mind-maps/puzzle/puzzleGeometry';
import './ExampleIoPuzzle.css';

type ExampleIoPortKind = 'input' | 'output';

export type ExampleIoPort = {
  id: string;
  kind: ExampleIoPortKind;
  label: string;
  /** Raw value used for clipboard copy. */
  value: unknown;
  missingLabel?: string;
  body?: ReactNode;
  /** Header controls rendered before the copy button. */
  actions?: ReactNode;
  /** Row under the header — the case tabs on a multi-case input. */
  strip?: ReactNode;
  /** Makes the body the tab panel for `strip`'s tablist. */
  panel?: { id: string; labelledBy: string };
  /** Changing it replays the body's swap-in, so a new case reads as new. */
  bodyKey?: string;
};

type ExampleIoPortCardProps = Omit<ExampleIoPort, 'id'>;

function serializeValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value === undefined) return '';
  if (value === null) return 'null';
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function stopPaneEvent(event: { stopPropagation: () => void }) {
  event.stopPropagation();
}

/** Below this the two cards cannot sit side by side and legibly, so they stack. */
const STACK_BELOW_PX = 360;

/**
 * The seam the two cards share: the input carries the tab, the output the
 * socket it seats into. Both sit at the same fraction of edges that match in
 * length — equal heights side by side, equal widths stacked — so the tab lands
 * dead centre of its socket either way.
 */
function jointsFor(
  kind: ExampleIoPortKind,
  state: PuzzleJointState,
  stacked: boolean,
): PuzzleJointSpec[] {
  if (stacked) {
    return kind === 'input'
      ? [{ side: 'bottom', at: 0.5, kind: 'tab', state }]
      : [{ side: 'top', at: 0.5, kind: 'socket', state }];
  }
  return kind === 'input'
    ? [{ side: 'right', at: 0.5, kind: 'tab', state }]
    : [{ side: 'left', at: 0.5, kind: 'socket', state }];
}

function ExampleIoPortCard({
  kind,
  label,
  value,
  missingLabel,
  body,
  actions,
  strip,
  panel,
  bodyKey,
}: ExampleIoPortCardProps) {
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<number | null>(null);
  const canCopy = missingLabel == null && value !== undefined && clipboardWriteSupported();
  const copyLabel = kind === 'input' ? 'Copy input value' : 'Copy output value';

  const copy = useCallback(async () => {
    if (!canCopy) return;
    try {
      await writeClipboardText(serializeValue(value));
      setCopied(true);
      if (copyTimer.current != null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => {
        setCopied(false);
        copyTimer.current = null;
      }, 1200);
    } catch {
      setCopied(false);
    }
  }, [canCopy, value]);

  useEffect(() => {
    return () => {
      if (copyTimer.current != null) window.clearTimeout(copyTimer.current);
    };
  }, []);

  return (
    <article
      className={cn('example-io-node nodrag nopan', `example-io-node--${kind}`)}
      data-io-kind={kind}
      onPointerDown={stopPaneEvent}
      onMouseDown={stopPaneEvent}
      onClick={stopPaneEvent}
    >
      <header className="example-io-node__head">
        <span className="example-io-node__label">{label}</span>
        {actions}
        {canCopy ? (
          <Tooltip label={copyLabel} side="left">
            <button
              tabIndex={0}
              type="button"
              className="example-io-node__copy nodrag nopan"
              onPointerDown={stopPaneEvent}
              onClick={(event) => {
                stopPaneEvent(event);
                void copy();
              }}
              aria-label={copyLabel}
            >
              {copied ? (
                <CheckIcon className="example-io-node__copy-icon" strokeWidth={2.4} aria-hidden />
              ) : (
                <CopyIcon className="example-io-node__copy-icon" strokeWidth={2.4} aria-hidden />
              )}
            </button>
          </Tooltip>
        ) : null}
      </header>
      {strip ? <div className="example-io-node__strip">{strip}</div> : null}
      <div
        className="example-io-node__body nowheel nodrag nopan"
        {...(panel
          ? { id: panel.id, role: 'tabpanel', 'aria-labelledby': panel.labelledBy, tabIndex: 0 }
          : {})}
      >
        <div key={bodyKey} className="example-io-node__swap">
          {missingLabel != null ? <p className="example-io-node__empty">{missingLabel}</p> : body}
        </div>
      </div>
    </article>
  );
}

/**
 * Input ⇄ Output as two interlocking jigsaw pieces (the mind-map board's
 * geometry, one seam wide). Plain DOM rather than a flow canvas so the case
 * tabs and header buttons stay clickable inside the studio canvas.
 *
 * `latchKey` re-flares the seam when the walkthrough changes; the entrance
 * latch itself only runs on mount, so selecting a case never steals focus.
 *
 * Below `STACK_BELOW_PX` the pair stacks and the seam moves to the block edge —
 * measured rather than queried because the joint sides are a React prop, not CSS.
 */
export const ExampleIoMiniCanvas = memo(function ExampleIoMiniCanvas({
  ports,
  latchKey,
}: {
  ports: readonly ExampleIoPort[];
  latchKey?: string;
}) {
  const interlocked = ports.length >= 2;
  const rootRef = useRef<HTMLDivElement>(null);
  const [stacked, setStacked] = useState(false);
  const [hot, setHot] = useState(false);
  const mounted = useRef(false);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = (width: number) => {
      setStacked(width > 0 && width < STACK_BELOW_PX);
    };
    let pendingWidth = 0;
    let frame = 0;
    const schedule = (width: number) => {
      pendingWidth = width;
      if (frame !== 0) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update(pendingWidth);
      });
    };
    frame = requestAnimationFrame(() => {
      frame = 0;
      update(el.clientWidth);
    });
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) schedule(entry.contentRect.width);
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    // Skip the mount pass — the entrance latch already flashes the seam there.
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (!interlocked) return;
    setHot(true);
    const timer = window.setTimeout(() => setHot(false), 560);
    return () => window.clearTimeout(timer);
  }, [interlocked, latchKey]);

  if (ports.length === 0) return null;

  const jointState: PuzzleJointState = hot ? 'hot' : 'locked';

  return (
    <div
      ref={rootRef}
      className="example-io-canvas nodrag nowheel nopan"
      role="group"
      aria-label="Example input/output canvas"
      data-layout={stacked ? 'stacked' : 'row'}
      style={
        {
          '--io-bleed': `${PUZZLE_BLEED}px`,
          '--io-joint-depth': `${PUZZLE_JOINT_DEPTH}px`,
        } as CSSProperties
      }
      onPointerDown={stopPaneEvent}
      onMouseDown={stopPaneEvent}
    >
      <div
        className="example-io-canvas__flow"
        aria-label="Example input to output canvas"
        data-edge-count={String(interlocked ? 1 : 0)}
      >
        {ports.map((port, index) => (
          <div
            key={port.id}
            className={cn('example-io-piece', `example-io-piece--${port.kind}`)}
            data-latched={String(interlocked)}
            style={{ '--latch-order': index } as CSSProperties}
          >
            <PuzzlePiece joints={interlocked ? jointsFor(port.kind, jointState, stacked) : []}>
              <ExampleIoPortCard
                kind={port.kind}
                label={port.label}
                value={port.value}
                {...(port.body !== undefined ? { body: port.body } : {})}
                {...(port.missingLabel ? { missingLabel: port.missingLabel } : {})}
                {...(port.actions !== undefined ? { actions: port.actions } : {})}
                {...(port.strip !== undefined ? { strip: port.strip } : {})}
                {...(port.panel ? { panel: port.panel } : {})}
                {...(port.bodyKey !== undefined ? { bodyKey: port.bodyKey } : {})}
              />
            </PuzzlePiece>
          </div>
        ))}
      </div>
    </div>
  );
});
