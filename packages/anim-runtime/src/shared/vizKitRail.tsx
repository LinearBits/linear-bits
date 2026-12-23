/**
 * State-rail section, tree, stack, phase-step, and result primitives for
 * `VizStage` side rails.
 */
import { Fragment, type CSSProperties, type ReactNode } from 'react';
import { cn } from '../utils/cn';
import { resolveRailRootIcon, resolveRailRootTone, type RailRootTone } from './vizIcons';
import { VizValue } from './vizKitPrimitives';
import { vizText } from './vizTokens';

/** Colored root icon for a rail section label — roots only, never child rows. */
function RailRootIcon({
  label,
  icon,
  tone,
}: {
  label: ReactNode;
  icon?: ReactNode;
  tone?: RailRootTone;
}) {
  const glyph = icon ?? resolveRailRootIcon(label);
  const resolvedTone = tone ?? resolveRailRootTone(label);
  return (
    <span className={cn('viz-rail-root-icon', `viz-rail-root-icon--${resolvedTone}`)}>{glyph}</span>
  );
}

/** A labelled group in the rail — root label gets a small tree icon; children indent under a guide. */
export function RailSection({
  label,
  hint,
  icon,
  iconTone,
  children,
  className,
}: {
  label?: ReactNode;
  hint?: ReactNode;
  /** Override the auto-picked root icon (see resolveRailRootIcon). */
  icon?: ReactNode;
  /** Override the auto-picked root icon color. */
  iconTone?: RailRootTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('viz-rail-section', className)}>
      {label != null && (
        <div className={cn('viz-rail-label', vizText['2xs'])}>
          <span className="viz-rail-label-leading">
            <RailRootIcon
              label={label}
              {...(icon !== undefined ? { icon } : {})}
              {...(iconTone !== undefined ? { tone: iconTone } : {})}
            />
            <span className="viz-rail-label-text">{label}</span>
          </span>
          {hint != null && <span className="viz-rail-hint">{hint}</span>}
        </div>
      )}
      {children}
    </div>
  );
}

/**
 * Indented child group under a `RailSection` — for grouping related stats
 * (e.g. a "window" section holding lo/hi/sum) so the hierarchy between a
 * section and its sub-values is visible, not just implied by order.
 */
export function RailSubsection({
  label,
  children,
  className,
}: {
  label?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('viz-subsection', className)}>
      {label != null && <div className={cn('viz-rail-hint', vizText['2xs'])}>{label}</div>}
      {children}
    </div>
  );
}

export interface TreeNode {
  /** Left-hand key/label for this row. */
  k: ReactNode;
  /** Right-hand value — flashes briefly when it changes between frames. */
  v: ReactNode;
  tone?: 'accent' | 'good' | 'bad' | 'warn';
  /** Nested rows, indented one level further with a guide line. */
  children?: readonly TreeNode[];
}

function TreeRows({ nodes, depth }: { nodes: readonly TreeNode[]; depth: number }) {
  return (
    <>
      {nodes.map((node, i) => (
        <Fragment key={i}>
          <div
            className={cn('viz-tree-row', depth === 0 && 'viz-tree-row--root')}
            style={{ '--vt-depth': depth } as CSSProperties}
          >
            {depth === 0 && <RailRootIcon label={node.k} />}
            <span className={cn('viz-tree-k', vizText['2xs'])}>{node.k}</span>
            <span
              className={cn('viz-tree-v', vizText.xs, node.tone && `viz-rail-stat-v--${node.tone}`)}
            >
              <VizValue value={node.v} />
            </span>
          </div>
          {node.children && node.children.length > 0 && (
            <TreeRows nodes={node.children} depth={depth + 1} />
          )}
        </Fragment>
      ))}
    </>
  );
}

/**
 * Indented, multi-row tree for structured state that a single flat line
 * can't convey intuitively — maps (`seen`), path stacks, nested groups.
 * Each level nests with a small guide line, like a file tree.
 */
export function VizTree({ nodes, className }: { nodes: readonly TreeNode[]; className?: string }) {
  if (nodes.length === 0) return null;
  return (
    <div className={cn('viz-tree', className)}>
      <TreeRows nodes={nodes} depth={0} />
    </div>
  );
}

export type RailStackItem =
  | string
  | number
  | { label: ReactNode; tone?: 'accent' | 'good' | 'bad' | 'warn' };

/**
 * Vertical stack / queue column rendered as indented tree rows under a
 * labelled root section. Top-of-collection is drawn first; overflow scrolls
 * inside the rail without clipping or rescaling the main animation.
 */
export function RailStack({
  label,
  items,
  empty = '∅',
  topLabel,
  bottomLabel,
  highlightEnd = 'top',
  className,
}: {
  label?: ReactNode;
  items: readonly RailStackItem[];
  empty?: ReactNode;
  /** Small tag next to the leading edge (e.g. "top", "front"). */
  topLabel?: ReactNode;
  bottomLabel?: ReactNode;
  /** Which end is the "live" end to accent — 'top' (LIFO) or 'bottom'. */
  highlightEnd?: 'top' | 'bottom' | 'none';
  className?: string;
}) {
  // Render top-of-collection first (visually on top), base last.
  const ordered = items.slice().reverse();
  return (
    <RailSection label={label} {...(className !== undefined ? { className } : {})}>
      <div className="viz-tree">
        {topLabel != null && items.length > 0 && (
          <div
            className={cn('viz-tree-hint viz-rail-edge', vizText['2xs'])}
            style={{ '--vt-depth': 1 } as CSSProperties}
          >
            {topLabel}
          </div>
        )}
        {ordered.length === 0 ? (
          <div className="viz-tree-row" style={{ '--vt-depth': 1 } as CSSProperties}>
            <span className={cn('viz-tree-v font-mono', vizText.xs, 'text-ink3')}>{empty}</span>
          </div>
        ) : (
          ordered.map((raw, idx) => {
            const isTop = idx === 0;
            const isBottom = idx === ordered.length - 1;
            const live =
              (highlightEnd === 'top' && isTop) || (highlightEnd === 'bottom' && isBottom);
            const item = typeof raw === 'object' ? raw : { label: raw, tone: undefined };
            const tone = item.tone ?? (live ? 'accent' : undefined);
            // Stable key from the base so pushing a new top only mounts the new row.
            const key = ordered.length - 1 - idx;
            return (
              <div key={key} className="viz-tree-row" style={{ '--vt-depth': 1 } as CSSProperties}>
                <span
                  className={cn(
                    'viz-tree-v font-mono',
                    vizText.xs,
                    tone && `viz-rail-stat-v--${tone}`,
                  )}
                >
                  <VizValue value={item.label} />
                </span>
              </div>
            );
          })
        )}
        {bottomLabel != null && items.length > 0 && (
          <div
            className={cn('viz-tree-hint viz-rail-edge viz-rail-edge--bottom', vizText['2xs'])}
            style={{ '--vt-depth': 1 } as CSSProperties}
          >
            {bottomLabel}
          </div>
        )}
      </div>
    </RailSection>
  );
}

export interface RailStep {
  id: string;
  label: ReactNode;
}

type RailStepState = 'done' | 'current' | 'pending';

/** Dot / ping / check marker for one RailSteps row. */
function RailStepMarker({ state }: { state: RailStepState }) {
  // Wrapper span caps the svg — bare svgs get width:100% from `.board-area svg`.
  return (
    <span className="viz-rail-step-icon">
      <svg viewBox="0 0 12 12" aria-hidden="true">
        {state === 'current' && <circle className="viz-rail-step-ping" cx="6" cy="6" r="4" />}
        <circle className="viz-rail-step-core" cx="6" cy="6" r={state === 'pending' ? 3 : 4.5} />
        {state === 'done' && <path className="viz-rail-step-check" d="M4 6.2 5.4 7.6 8.1 4.5" />}
      </svg>
    </span>
  );
}

/**
 * Top-down list of algorithm stages for the rail — a mini roadmap showing
 * which phase the current frame is in (done → current → upcoming). Pair with
 * a state that carries a `phase` discriminant.
 */
export function RailSteps({
  label = 'phase',
  steps,
  activeId,
  className,
}: {
  label?: ReactNode;
  steps: readonly RailStep[];
  activeId: string | null | undefined;
  className?: string;
}) {
  const activeIdx = steps.findIndex((s) => s.id === activeId);
  return (
    <RailSection label={label} {...(className !== undefined ? { className } : {})}>
      <div className="viz-rail-steps">
        {steps.map((step, idx) => {
          const state: RailStepState =
            activeIdx < 0
              ? 'pending'
              : idx < activeIdx
                ? 'done'
                : idx === activeIdx
                  ? 'current'
                  : 'pending';
          return (
            <div
              key={step.id}
              className={cn(
                'viz-rail-step',
                vizText.xs,
                state !== 'pending' && `viz-rail-step--${state}`,
              )}
              title={typeof step.label === 'string' ? step.label : undefined}
            >
              <RailStepMarker state={state} />
              <span className="viz-rail-step-label">{step.label}</span>
            </div>
          );
        })}
      </div>
    </RailSection>
  );
}

/** Groups RailStats as indented tree rows under one section label. */
export function RailGroup({ label, children }: { label?: ReactNode; children: ReactNode }) {
  return (
    <RailSection label={label}>
      <div className="viz-tree">{children}</div>
    </RailSection>
  );
}

/** A single emphasized result row for the rail (the running / final answer). */
export function RailResult({
  label = 'result',
  value,
  tone = 'good',
}: {
  label?: ReactNode;
  value: ReactNode;
  tone?: 'accent' | 'good' | 'bad' | 'warn';
}) {
  return (
    <RailSection label={label} iconTone={tone}>
      <div className="viz-tree">
        <div
          className={cn('viz-tree-row viz-rail-result-row', `viz-rail-result-row--${tone}`)}
          style={{ '--vt-depth': 1 } as CSSProperties}
        >
          <span className={cn('viz-tree-v font-mono', vizText.base, `viz-rail-stat-v--${tone}`)}>
            {value}
          </span>
        </div>
      </div>
    </RailSection>
  );
}
