import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BoxIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CornerUpRightIcon,
  GitBranchIcon,
  OrbitIcon,
  PauseIcon,
  PlayIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useReducedMotion } from '@/lib/utils/useReducedMotion';
import {
  CODE_SHAPE_FALLBACK_RING,
  buildCodeShapeStage,
  codeShapeDepthZ,
  codeShapeFrontArcPath,
  codeShapeRingBandPath,
  codeShapeSpiralSegments,
  projectCodeShapePoint,
} from './codeShapeLayout';
import { buildCodeShapeModel, type CodeShapeKind, type CodeShapeNode } from './codeShapeModel';
import { CodeShapeTrigger } from './CodeShapeTrigger';
import './CodeShapeExperiment.css';

function nodeToken(node: CodeShapeNode): string {
  if (node.kind === 'loop')
    return node.source.match(/\b(for|while)\b/)?.[1]?.toUpperCase() ?? 'LOOP';
  if (node.kind === 'condition') {
    return (
      node.source
        .match(/\b(type\s+switch|switch|select|match|else\s+if|elif|if|else|case)\b/)?.[1]
        ?.toUpperCase() ?? 'GATE'
    );
  }
  return 'RETURN';
}

function ShapeStage({
  nodes,
  activeNode,
  markerId,
}: {
  nodes: readonly CodeShapeNode[];
  activeNode: CodeShapeNode | null;
  markerId: string;
}) {
  // `nodes` is stable between walk steps (only `activeNode` advances every
  // 920ms), so the stage geometry is derived once per `nodes`, not per step.
  const {
    loops,
    conditions,
    returns,
    loopById,
    conditionById,
    rings,
    rootLoopsByScope,
    linkedRootPairs,
    gatePositions,
    firstRootRing,
    entry,
  } = useMemo(() => buildCodeShapeStage(nodes), [nodes]);

  return (
    <svg
      className="code-shape-stage__svg"
      viewBox="0 0 690 500"
      role="img"
      aria-label="Three-dimensional code structure where deeper wells are nested loops, portals are conditions, and elevated rails are returns"
    >
      <title>Three-dimensional code structure</title>
      <desc>
        Nested loops descend into deeper wells. Conditions stand as branch portals. Returns rise
        above the wells and leave through the exit rail.
      </desc>
      <defs>
        <linearGradient id={`${markerId}-floor`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--shape-loop)" stopOpacity="0.02" />
          <stop offset="1" stopColor="var(--shape-loop)" stopOpacity="0.13" />
        </linearGradient>
        <linearGradient id={`${markerId}-well-surface`} x1="0.18" y1="0" x2="0.82" y2="1">
          <stop offset="0" stopColor="var(--shape-loop)" stopOpacity="0.16" />
          <stop offset="0.58" stopColor="var(--shape-loop)" stopOpacity="0.05" />
          <stop offset="1" stopColor="var(--shape-condition)" stopOpacity="0.08" />
        </linearGradient>
        <linearGradient id={`${markerId}-well-wall`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--shape-loop)" stopOpacity="0.08" />
          <stop offset="1" stopColor="var(--shape-loop)" stopOpacity="0.32" />
        </linearGradient>
        <linearGradient id={`${markerId}-spiral`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--shape-loop)" stopOpacity="0.92" />
          <stop offset="0.68" stopColor="var(--shape-loop)" stopOpacity="0.7" />
          <stop offset="1" stopColor="var(--shape-condition)" stopOpacity="0.72" />
        </linearGradient>
        <linearGradient id={`${markerId}-gate`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--shape-condition)" stopOpacity="0.42" />
          <stop offset="1" stopColor="var(--shape-condition)" stopOpacity="0.12" />
        </linearGradient>
        <linearGradient id={`${markerId}-return`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="var(--shape-return)" stopOpacity="0.48" />
          <stop offset="1" stopColor="var(--shape-return)" stopOpacity="1" />
        </linearGradient>
        <radialGradient id={`${markerId}-beacon`} cx="35%" cy="28%" r="70%">
          <stop offset="0" stopColor="var(--panel)" stopOpacity="0.95" />
          <stop offset="0.3" stopColor="var(--shape-loop)" stopOpacity="0.95" />
          <stop offset="1" stopColor="var(--shape-loop)" stopOpacity="0.42" />
        </radialGradient>
        <filter id={`${markerId}-glow`} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={`${markerId}-shadow`} x="-40%" y="-80%" width="180%" height="260%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <marker
          id={`${markerId}-loop-arrow`}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--shape-loop)" />
        </marker>
        <marker
          id={`${markerId}-return-arrow`}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 0 L 10 5 L 0 10 z" fill="var(--shape-return)" />
        </marker>
      </defs>

      <g className="code-shape-world" aria-hidden="true">
        <path
          className="code-shape-world__floor"
          d="M 72 442 L 638 442 L 548 112 L 142 112 Z"
          fill={`url(#${markerId}-floor)`}
        />
        <line className="code-shape-world__horizon" x1="126" y1="112" x2="564" y2="112" />
        <ellipse className="code-shape-world__ambient" cx="345" cy="390" rx="250" ry="54" />
      </g>
      <g className="code-shape-grid" aria-hidden="true">
        {Array.from({ length: 9 }, (_, index) => {
          const progress = index / 8;
          return (
            <line
              key={`ray-${index}`}
              x1={142 + progress * 406}
              y1="112"
              x2={72 + progress * 566}
              y2="442"
            />
          );
        })}
        {Array.from({ length: 8 }, (_, index) => {
          const progress = Math.pow((index + 1) / 8, 1.58);
          const y = 112 + progress * 330;
          const left = 142 - progress * 70;
          const right = 548 + progress * 90;
          return <line key={`row-${index}`} x1={left} y1={y} x2={right} y2={y} />;
        })}
      </g>

      <text x="78" y="430" className="code-shape-stage__axis">
        OUTSIDE · ENTRY
      </text>
      {loops.length > 0 ? (
        <text
          x={(firstRootRing?.x ?? 306) - (firstRootRing?.rx ?? 146) * 0.42}
          y={(firstRootRing?.y ?? 286) + (firstRootRing?.ry ?? 72) * 0.66}
          className="code-shape-stage__axis code-shape-stage__axis--inside"
        >
          INSIDE · DEEPER
        </text>
      ) : null}
      <path className="code-shape-exit-rail" d="M 654 58 L 654 425" aria-hidden="true" />

      {linkedRootPairs.map(([root, nextRoot]) => {
        const from = rings.get(root.id);
        const next = rings.get(nextRoot.id);
        if (!from || !next) return null;
        const fromCenter = projectCodeShapePoint({ x: from.x, y: from.y + from.ry }, 0);
        const nextCenter = projectCodeShapePoint({ x: next.x, y: next.y - next.ry }, 0);
        const path = `M ${fromCenter.x} ${fromCenter.y} C ${fromCenter.x} ${fromCenter.y + 26}, ${nextCenter.x} ${nextCenter.y - 26}, ${nextCenter.x} ${nextCenter.y}`;
        return (
          <g key={`root-link-${root.id}`} className="code-shape-root-link">
            <path className="code-shape-route-shadow" d={path} transform="translate(0 7)" />
            <path d={path} markerEnd={`url(#${markerId}-loop-arrow)`} />
          </g>
        );
      })}

      {loops.map((loop) => {
        if (!loop.parentLoopId) return null;
        const parent = rings.get(loop.parentLoopId);
        const child = rings.get(loop.id);
        const parentLoop = loopById.get(loop.parentLoopId);
        if (!parent || !child || !parentLoop) return null;
        const from = projectCodeShapePoint(
          { x: parent.x, y: parent.y },
          codeShapeDepthZ(parentLoop.depth),
        );
        const to = projectCodeShapePoint({ x: child.x, y: child.y }, codeShapeDepthZ(loop.depth));
        return (
          <g key={`depth-link-${loop.id}`} className="code-shape-depth-link" aria-hidden="true">
            <path
              d={`M ${from.x} ${from.y} C ${from.x - 12} ${from.y + 12}, ${to.x + 12} ${to.y - 12}, ${to.x} ${to.y}`}
            />
            <circle cx={to.x} cy={to.y} r="3.5" />
          </g>
        );
      })}

      {loops.length === 0 && nodes.length > 0 ? (
        <g className="code-shape-linear-route">
          <path
            className="code-shape-route-shadow"
            d="M 92 330 C 220 242, 378 352, 530 268"
            transform="translate(0 8)"
          />
          <path
            d="M 92 330 C 220 242, 378 352, 530 268"
            markerEnd={`url(#${markerId}-loop-arrow)`}
          />
        </g>
      ) : null}
      {nodes.length > 0 ? (
        <g className="code-shape-entry">
          <line x1={entry.x} y1={entry.y + 7} x2={entry.x} y2={entry.y + 23} />
          <ellipse cx={entry.x} cy={entry.y + 24} rx="14" ry="5" />
          <circle cx={entry.x} cy={entry.y} r="8" fill={`url(#${markerId}-beacon)`} />
          <text x={entry.x + 14} y={entry.y + 4}>
            enter
          </text>
        </g>
      ) : null}

      {loops.map((loop) => {
        const ring = rings.get(loop.id) ?? CODE_SHAPE_FALLBACK_RING;
        const z = codeShapeDepthZ(loop.depth);
        const center = projectCodeShapePoint({ x: ring.x, y: ring.y }, z);
        const thickness = Math.max(6, 11 - loop.depth);
        const segments = codeShapeSpiralSegments(ring, loop.depth);
        const beacon = projectCodeShapePoint(
          { x: ring.x - ring.rx * 0.72, y: ring.y - ring.ry * 0.68 },
          z,
        );
        const active = activeNode?.id === loop.id;
        return (
          <g
            key={loop.id}
            className={cn('code-shape-orbit', active && 'code-shape-node--active')}
            data-code-shape-kind="loop"
            data-code-shape-depth={loop.depth}
          >
            <ellipse
              className="code-shape-orbit__shadow"
              cx={center.x}
              cy={center.y + thickness + 9}
              rx={ring.rx * 0.9}
              ry={Math.max(12, ring.ry * 0.54)}
              filter={`url(#${markerId}-shadow)`}
            />
            <path
              className="code-shape-orbit__wall"
              d={codeShapeRingBandPath(center, ring.rx, ring.ry, thickness)}
              fill={`url(#${markerId}-well-wall)`}
            />
            <ellipse
              className="code-shape-orbit__surface"
              cx={center.x}
              cy={center.y}
              rx={ring.rx}
              ry={ring.ry}
              fill={`url(#${markerId}-well-surface)`}
              filter={active ? `url(#${markerId}-glow)` : undefined}
            />
            {segments.map((segment) => (
              <path
                key={`shadow-${segment.index}`}
                d={segment.d}
                className={`code-shape-spiral__shadow code-shape-spiral__shadow--${segment.index}`}
                transform="translate(0 7)"
              />
            ))}
            {segments.map((segment) => (
              <path
                key={segment.index}
                d={segment.d}
                className={cn(
                  'code-shape-spiral',
                  `code-shape-spiral--segment-${segment.index}`,
                  active && 'code-shape-spiral--active',
                )}
                stroke={`url(#${markerId}-spiral)`}
                markerEnd={
                  segment.index === segments.length - 1 ? `url(#${markerId}-loop-arrow)` : undefined
                }
              />
            ))}
            <path
              className="code-shape-orbit__front"
              d={codeShapeFrontArcPath(center, ring.rx, ring.ry)}
            />
            <ellipse
              className="code-shape-orbit__beacon-shadow"
              cx={beacon.x}
              cy={beacon.y + 6}
              rx="7"
              ry="3"
            />
            <circle className="code-shape-orbit__beacon" cx={beacon.x} cy={beacon.y} r="5" />
            <g
              transform={`translate(${beacon.x - 8} ${beacon.y - 23})`}
              className="code-shape-orbit__tag"
            >
              <rect
                className="code-shape-orbit__tag-base"
                x="-5"
                y="-7"
                width="106"
                height="26"
                rx="13"
              />
              <rect x="-5" y="-13" width="106" height="26" rx="13" />
              <text x="8" y="4">
                {nodeToken(loop)} · L{loop.line} · D{loop.depth}
              </text>
            </g>
          </g>
        );
      })}

      {conditions.map((condition) => {
        const position = gatePositions.get(condition.id) ?? { x: 318, y: 248 };
        const token = nodeToken(condition);
        const binaryGate = token === 'IF' || token === 'ELIF' || token === 'ELSE IF';
        const active = activeNode?.id === condition.id;
        return (
          <g
            key={condition.id}
            transform={`translate(${position.x} ${position.y})`}
            className={cn('code-shape-gate', active && 'code-shape-node--active')}
            data-code-shape-kind="condition"
            data-code-shape-depth={condition.depth}
          >
            <path className="code-shape-gate__continue" d="M -13 18 C -26 29, -42 36, -55 29" />
            <text className="code-shape-gate__branch-label" x="-56" y="51">
              {binaryGate ? 'no · continue' : 'next branch'}
            </text>
            <line className="code-shape-gate__stem" x1="0" y1="15" x2="0" y2="31" />
            <rect
              className="code-shape-gate__base"
              x="-16"
              y="-16"
              width="32"
              height="32"
              rx="5"
              transform="translate(0 8) rotate(45)"
            />
            <rect
              className="code-shape-gate__face"
              x="-16"
              y="-16"
              width="32"
              height="32"
              rx="5"
              transform="rotate(45)"
              fill={`url(#${markerId}-gate)`}
              filter={active ? `url(#${markerId}-glow)` : undefined}
            />
            <path className="code-shape-gate__shine" d="M -12 -4 L -3 -13 L 9 -1" />
            <text y="4">{token.slice(0, 6)}</text>
            <text className="code-shape-gate__line" y="34">
              L{condition.line} · D{condition.depth}
            </text>
          </g>
        );
      })}

      {returns.map((returnNode, index) => {
        const parentLoop = returnNode.parentLoopId ? loopById.get(returnNode.parentLoopId) : null;
        const ring = returnNode.parentLoopId
          ? (rings.get(returnNode.parentLoopId) ?? CODE_SHAPE_FALLBACK_RING)
          : CODE_SHAPE_FALLBACK_RING;
        const parentCondition = returnNode.parentConditionId
          ? conditionById.get(returnNode.parentConditionId)
          : null;
        const parentGate = returnNode.parentConditionId
          ? gatePositions.get(returnNode.parentConditionId)
          : null;
        const scopedRoots = rootLoopsByScope.get(returnNode.scopeId) ?? [];
        const lastRootNode = scopedRoots[scopedRoots.length - 1];
        const lastRoot = lastRootNode ? rings.get(lastRootNode.id) : null;
        const start = parentGate
          ? { x: parentGate.x + 19, y: parentGate.y - 2 }
          : returnNode.parentLoopId
            ? projectCodeShapePoint(
                { x: ring.x + ring.rx * 0.42, y: ring.y + ring.ry * 0.24 },
                codeShapeDepthZ(parentLoop?.depth ?? returnNode.depth),
              )
            : lastRoot
              ? projectCodeShapePoint(
                  {
                    x: lastRoot.x + lastRoot.rx * 0.5,
                    y: lastRoot.y + lastRoot.ry * 0.72,
                  },
                  codeShapeDepthZ(lastRootNode?.depth ?? 1),
                )
              : { x: 420, y: 286 };
        const parentToken = parentCondition ? nodeToken(parentCondition) : '';
        const routeLabel = parentGate
          ? parentToken === 'IF' || parentToken === 'ELIF' || parentToken === 'ELSE IF'
            ? 'yes'
            : 'branch'
          : lastRoot
            ? 'after loops'
            : 'exit';
        const endY =
          returns.length === 1 ? 112 : 92 + (index / Math.max(1, returns.length - 1)) * 300;
        const exitZ = 24;
        const controlOne = projectCodeShapePoint(
          { x: Math.max(start.x + 30, 486), y: start.y - 4 },
          12,
        );
        const controlTwo = projectCodeShapePoint({ x: 552, y: endY }, exitZ);
        const end = projectCodeShapePoint({ x: 622, y: endY }, exitZ);
        const dock = projectCodeShapePoint({ x: 548, y: endY - 17 }, exitZ);
        const beamPath = `M ${start.x} ${start.y} C ${controlOne.x} ${controlOne.y}, ${controlTwo.x} ${controlTwo.y}, ${end.x} ${end.y}`;
        const active = activeNode?.id === returnNode.id;
        return (
          <g
            key={returnNode.id}
            className={cn('code-shape-return', active && 'code-shape-node--active')}
            data-code-shape-kind="return"
            data-code-shape-depth={returnNode.depth}
          >
            <path className="code-shape-return__shadow" d={beamPath} transform="translate(0 8)" />
            <path
              className="code-shape-return__beam"
              d={beamPath}
              markerEnd={`url(#${markerId}-return-arrow)`}
              filter={active ? `url(#${markerId}-glow)` : undefined}
            />
            <path
              className="code-shape-return__highlight"
              d={beamPath}
              stroke={`url(#${markerId}-return)`}
            />
            <circle className="code-shape-return__launch" cx={start.x} cy={start.y} r="4" />
            <text x={start.x + 13} y={start.y - 9} className="code-shape-return__route">
              {routeLabel}
            </text>
            <g className="code-shape-return__dock" transform={`translate(${dock.x} ${dock.y})`}>
              <rect
                className="code-shape-return__dock-base"
                y="7"
                width="106"
                height="28"
                rx="14"
              />
              <rect width="106" height="28" rx="14" />
              <text x="13" y="18">
                RETURN · L{returnNode.line}
              </text>
            </g>
          </g>
        );
      })}

      {nodes.length === 0 ? (
        <g className="code-shape-empty">
          <ellipse cx="318" cy="307" rx="76" ry="22" />
          <circle cx="318" cy="276" r="60" />
          <text x="318" y="272">
            No control shapes yet
          </text>
          <text x="318" y="296">
            Add a loop, condition, or return
          </text>
        </g>
      ) : null}
    </svg>
  );
}

const KIND_META: Record<CodeShapeKind, { label: string; detail: string }> = {
  loop: { label: 'Orbit', detail: 'repeats inward' },
  condition: { label: 'Gate', detail: 'chooses a path' },
  return: { label: 'Exit', detail: 'leaves the shape' },
};

const EMPTY_SHAPE_MODEL = {
  nodes: [],
  lineCount: 0,
  maxDepth: 0,
  counts: { loop: 0, condition: 0, return: 0 },
} as const;

export function CodeShapeExperiment({
  code,
  language,
  initialOpen = false,
}: {
  code: string;
  language: string;
  initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const markerId = useId().replace(/:/g, '');
  const reducedMotion = useReducedMotion();
  const model = useMemo(
    () => (open ? buildCodeShapeModel(code, language) : EMPTY_SHAPE_MODEL),
    [code, language, open],
  );
  const activeNode = model.nodes[activeIndex] ?? null;
  const close = () => {
    setPlaying(false);
    setOpen(false);
  };

  useFocusTrap(open, dialogRef, {
    onEscape: close,
    initialFocusSelector: '[data-code-shape-close]',
  });
  useBodyScrollLock(open);

  useEffect(() => {
    if (!playing || reducedMotion || !open || model.nodes.length === 0) return;
    const timeout = window.setTimeout(() => {
      if (activeIndex >= model.nodes.length - 1) {
        setPlaying(false);
      } else {
        setActiveIndex((index) => index + 1);
      }
    }, 920);
    return () => window.clearTimeout(timeout);
  }, [activeIndex, model.nodes.length, open, playing, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) setPlaying(false);
  }, [reducedMotion]);

  useEffect(() => {
    if (activeIndex < model.nodes.length) return;
    setActiveIndex(Math.max(0, model.nodes.length - 1));
  }, [activeIndex, model.nodes.length]);

  const selectPrevious = () => {
    setPlaying(false);
    setActiveIndex((index) => (index <= 0 ? Math.max(0, model.nodes.length - 1) : index - 1));
  };

  const selectNext = () => {
    setPlaying(false);
    setActiveIndex((index) => (index + 1) % Math.max(1, model.nodes.length));
  };

  const toggleWalk = () => {
    if (reducedMotion) {
      selectNext();
      return;
    }
    if (playing) {
      setPlaying(false);
      return;
    }
    if (activeIndex >= model.nodes.length - 1) setActiveIndex(0);
    setPlaying(true);
  };

  const dialog =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="code-shape-backdrop nodrag nopan nowheel"
            data-code-shape-overlay="true"
            onClick={(event) => {
              if (event.target === event.currentTarget) close();
            }}
          >
            <div
              ref={dialogRef}
              className="code-shape-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={descriptionId}
              data-playing={playing ? 'true' : 'false'}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  close();
                  return;
                }
                if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                  event.preventDefault();
                  event.stopPropagation();
                }
              }}
            >
              <header className="code-shape-dialog__header">
                <div className="code-shape-dialog__mark" aria-hidden>
                  <BoxIcon />
                </div>
                <div className="code-shape-dialog__heading">
                  <span>
                    <SparklesIcon aria-hidden />
                    Structure lens · spatial experiment
                  </span>
                  <h2 id={titleId}>Step inside your code</h2>
                  <p id={descriptionId} className="sr-only">
                    Deeper wells mean nested loops. Portals split branches. Returns rise back out.
                  </p>
                  <p aria-hidden="true">
                    Loops descend by scope. Gates split the plane. Returns rise back out.
                  </p>
                </div>
                <div className="code-shape-dialog__header-actions">
                  <span className="code-shape-dimension">3D</span>
                  <span className="code-shape-language">{language.toUpperCase()}</span>
                  <button
                    tabIndex={0}
                    type="button"
                    className="code-shape-icon-button"
                    aria-label="Close code shape"
                    data-code-shape-close
                    onClick={close}
                  >
                    <XIcon aria-hidden />
                  </button>
                </div>
              </header>

              <div className="code-shape-dialog__body">
                <section className="code-shape-stage" aria-label="Code shape canvas">
                  <div className="code-shape-stage__topline">
                    <div>
                      <span>3D depth map</span>
                      <strong>
                        {model.counts.loop === 0
                          ? 'A straight path'
                          : model.maxDepth > 1
                            ? `${model.maxDepth} nested levels`
                            : model.counts.loop > 1
                              ? `${model.counts.loop} loop paths`
                              : 'One inward loop'}
                      </strong>
                    </div>
                    <div className="code-shape-trace-controls">
                      <button
                        tabIndex={0}
                        type="button"
                        className="code-shape-icon-button"
                        aria-label="Previous landmark"
                        disabled={model.nodes.length === 0}
                        onClick={selectPrevious}
                      >
                        <ChevronLeftIcon aria-hidden />
                      </button>
                      <output
                        className="code-shape-progress"
                        aria-label={`Landmark ${model.nodes.length === 0 ? 0 : activeIndex + 1} of ${model.nodes.length}`}
                      >
                        {model.nodes.length === 0 ? 0 : activeIndex + 1} / {model.nodes.length}
                      </output>
                      <button
                        tabIndex={0}
                        type="button"
                        className="code-shape-icon-button"
                        aria-label="Next landmark"
                        disabled={model.nodes.length === 0}
                        onClick={selectNext}
                      >
                        <ChevronRightIcon aria-hidden />
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        className="code-shape-play"
                        disabled={model.nodes.length === 0}
                        onClick={toggleWalk}
                      >
                        {playing ? <PauseIcon aria-hidden /> : <PlayIcon aria-hidden />}
                        {reducedMotion
                          ? 'Step structure'
                          : playing
                            ? 'Pause walk'
                            : 'Walk structure'}
                      </button>
                    </div>
                  </div>
                  <div className="code-shape-stage__canvas">
                    <div className="code-shape-stage__scene">
                      <ShapeStage nodes={model.nodes} activeNode={activeNode} markerId={markerId} />
                    </div>
                    {activeNode ? (
                      <div
                        className="code-shape-stage__caption"
                        aria-live={playing ? 'off' : 'polite'}
                      >
                        <span>
                          {KIND_META[activeNode.kind].label} · line {activeNode.line} · depth{' '}
                          {activeNode.depth}
                        </span>
                        <code>{activeNode.source}</code>
                      </div>
                    ) : null}
                  </div>
                  <div className="code-shape-legend" aria-label="Shape legend">
                    <span>
                      <OrbitIcon aria-hidden /> Orbit <small>loop</small>
                    </span>
                    <span>
                      <GitBranchIcon aria-hidden /> Gate <small>condition</small>
                    </span>
                    <span>
                      <CornerUpRightIcon aria-hidden /> Exit <small>return</small>
                    </span>
                  </div>
                </section>

                <aside className="code-shape-inspector" aria-label="Detected code shapes">
                  <div className="code-shape-inspector__summary">
                    <span>Scene layers</span>
                    <strong>{model.nodes.length} landmarks</strong>
                    <p>{model.lineCount} source lines translated into control-flow geometry.</p>
                  </div>
                  <div className="code-shape-stats">
                    {(['loop', 'condition', 'return'] as const).map((kind) => (
                      <div key={kind}>
                        <strong>{model.counts[kind]}</strong>
                        <span>
                          {KIND_META[kind].label}
                          {model.counts[kind] === 1 ? '' : 's'}
                        </span>
                      </div>
                    ))}
                  </div>
                  <ol className="code-shape-steps">
                    {model.nodes.map((node, index) => (
                      <li key={node.id}>
                        <button
                          tabIndex={0}
                          type="button"
                          className={cn(
                            'code-shape-step',
                            index === activeIndex && 'code-shape-step--active',
                          )}
                          data-kind={node.kind}
                          aria-current={index === activeIndex ? 'step' : undefined}
                          onClick={() => {
                            setPlaying(false);
                            setActiveIndex(index);
                          }}
                        >
                          <span
                            className={`code-shape-step__glyph code-shape-step__glyph--${node.kind}`}
                          >
                            {node.kind === 'loop' ? (
                              <OrbitIcon aria-hidden />
                            ) : node.kind === 'condition' ? (
                              <GitBranchIcon aria-hidden />
                            ) : (
                              <CornerUpRightIcon aria-hidden />
                            )}
                          </span>
                          <span className="code-shape-step__copy">
                            <strong>
                              {KIND_META[node.kind].label}
                              <small>L{node.line}</small>
                            </strong>
                            <code>{node.source}</code>
                            <span className="sr-only">
                              Depth {node.depth}
                              {node.parentLoopId ? ', nested inside a loop' : ', outer scope'}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                    {model.nodes.length === 0 ? (
                      <li>
                        <p className="code-shape-steps__empty">
                          This code has no loop, condition, or return yet. Add one and reopen the
                          lens.
                        </p>
                      </li>
                    ) : null}
                  </ol>
                  <footer className="code-shape-inspector__footer">
                    <span>How to read it</span>
                    <p>Move inward and down. Gates split the plane; exits rise back out.</p>
                  </footer>
                </aside>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <CodeShapeTrigger
        expanded={open}
        onOpen={() => {
          setActiveIndex(0);
          setOpen(true);
        }}
      />
      {dialog}
    </>
  );
}
