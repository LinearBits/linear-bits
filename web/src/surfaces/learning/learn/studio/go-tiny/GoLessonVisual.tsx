import { useId } from 'react';
import { MicroCodingLogoMark } from '@/content/microCodingLogos';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import {
  FALLBACK_VISUAL,
  GO_LESSON_VISUAL_TOPIC_IDS,
  MICRO_TOPIC_VISUAL_ALIASES,
  TOPIC_VISUALS,
  type GoLessonVisualTopicId,
  type VisualEdge,
  type VisualNode,
} from './goLessonVisualTopics';

export { GO_LESSON_VISUAL_TOPIC_IDS };

export interface GoLessonVisualProps {
  lessonId: string;
  topicId: string;
  title: string;
  rows: string[][];
  languageLabel?: string;
}

function plainInline(value: string): string {
  return value
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim();
}

const DIAGRAM_WIDTH = 380;
const DIAGRAM_PAD_Y = 6;

const SHAPE_HALF = {
  circle: { x: 23, y: 23 },
  diamond: { x: 34, y: 25 },
  pill: { x: 34, y: 18 },
  rect: { x: 42, y: 18 },
} as const;

function nodeBoundary(node: VisualNode): number {
  return node.shape === 'circle'
    ? 24
    : node.shape === 'diamond'
      ? 34
      : node.shape === 'pill'
        ? 35
        : 43;
}

function pathFor(edge: VisualEdge, nodes: VisualNode[]): string {
  const from = nodes.find((node) => node.id === edge.from);
  const to = nodes.find((node) => node.id === edge.to);
  if (!from || !to) return '';
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const distance = Math.hypot(dx, dy) || 1;
  const unitX = dx / distance;
  const unitY = dy / distance;
  const startX = from.x + unitX * nodeBoundary(from);
  const startY = from.y + unitY * nodeBoundary(from);
  const endX = to.x - unitX * nodeBoundary(to);
  const endY = to.y - unitY * nodeBoundary(to);
  if (!edge.bend) return `M ${startX} ${startY} L ${endX} ${endY}`;
  const midpointX = (startX + endX) / 2;
  const midpointY = (startY + endY) / 2 + edge.bend;
  return `M ${startX} ${startY} Q ${midpointX} ${midpointY} ${endX} ${endY}`;
}

/** Crop the shared canvas height to the inked content so diagrams aren't letterboxed. */
function diagramViewBox(nodes: VisualNode[], edges: VisualEdge[]): string {
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const node of nodes) {
    const half = SHAPE_HALF[node.shape ?? 'rect'];
    minY = Math.min(minY, node.y - half.y);
    maxY = Math.max(maxY, node.y + half.y);
  }

  for (const edge of edges) {
    const from = nodes.find((node) => node.id === edge.from);
    const to = nodes.find((node) => node.id === edge.to);
    if (!from || !to) continue;
    if (edge.bend) {
      const midpointY = (from.y + to.y) / 2 + edge.bend;
      minY = Math.min(minY, midpointY);
      maxY = Math.max(maxY, midpointY);
    }
    if (edge.label) {
      const labelY = (from.y + to.y) / 2 + (edge.bend ?? 0) - 5;
      // fontSize 8.5 ≈ ±5 vertical extent around the baseline
      minY = Math.min(minY, labelY - 8);
      maxY = Math.max(maxY, labelY + 2);
    }
  }

  if (!Number.isFinite(minY) || !Number.isFinite(maxY)) {
    return `0 0 ${DIAGRAM_WIDTH} 150`;
  }

  const top = Math.max(0, minY - DIAGRAM_PAD_Y);
  const bottom = maxY + DIAGRAM_PAD_Y;
  return `0 ${top} ${DIAGRAM_WIDTH} ${Math.max(bottom - top, 1)}`;
}

function NodeGlyph({ node, active }: { node: VisualNode; active: boolean }) {
  const fill = active ? 'color-mix(in srgb, var(--accent) 18%, var(--panel))' : 'var(--panel)';
  const stroke = active ? 'var(--accent)' : 'var(--border-strong)';
  const common = { fill, stroke, strokeWidth: active ? 2 : 1.25 };

  return (
    <g data-active={active ? 'true' : undefined}>
      {node.shape === 'circle' ? (
        <circle cx={node.x} cy={node.y} r="23" {...common} />
      ) : node.shape === 'diamond' ? (
        <path
          d={`M ${node.x} ${node.y - 25} L ${node.x + 34} ${node.y} L ${node.x} ${
            node.y + 25
          } L ${node.x - 34} ${node.y} Z`}
          {...common}
        />
      ) : (
        <rect
          x={node.x - (node.shape === 'pill' ? 34 : 42)}
          y={node.y - 18}
          width={node.shape === 'pill' ? 68 : 84}
          height="36"
          rx={node.shape === 'pill' ? 18 : 8}
          {...common}
        />
      )}
      <text
        x={node.x}
        y={node.y + 4}
        textAnchor="middle"
        fill="var(--ink)"
        fontSize="10.5"
        fontWeight={active ? 700 : 600}
      >
        {node.label}
      </text>
    </g>
  );
}

export function GoLessonVisual({
  lessonId,
  topicId,
  title,
  rows,
  languageLabel = 'Go',
}: GoLessonVisualProps) {
  const rawId = useId();
  const svgTitleId = `${rawId.replace(/:/g, '')}-title`;
  const svgDescriptionId = `${rawId.replace(/:/g, '')}-description`;
  const markerId = `${rawId.replace(/:/g, '')}-arrow`;
  const visualTopicId = MICRO_TOPIC_VISUAL_ALIASES[topicId] ?? (topicId as GoLessonVisualTopicId);
  const config = TOPIC_VISUALS[visualTopicId] ?? FALLBACK_VISUAL;
  const syntaxRows = rows.slice(1).filter((row) => row.some((cell) => cell.trim().length > 0));
  const TopicIcon = config.icon;

  return (
    <section
      className="go-lesson-visual grid min-w-0 gap-1.5 rounded-xl border border-edge bg-panel2/30 p-2 shadow-[var(--shadow-sm)]"
      data-lesson={lessonId}
      data-topic={topicId}
      data-visual-kind={config.kind}
      data-focus-node={config.focusNodeId}
      aria-label={`${languageLabel} concept visual for ${title}`}
    >
      <figure className="go-lesson-visual__model min-w-0 overflow-hidden rounded-lg border border-edge/80 bg-panel">
        <div className="go-lesson-visual__model-head flex items-center gap-1.5 border-b border-edge/70 px-2 py-1">
          <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md bg-accentbg text-accent">
            <TopicIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p
              className={cn('font-bold uppercase tracking-[0.14em] text-accent', chromeText['2xs'])}
            >
              Mental model
            </p>
            <p className={cn('go-lesson-visual__kicker font-semibold text-ink', chromeText['2xs'])}>
              {config.kicker}
            </p>
          </div>
        </div>

        <svg
          className="go-lesson-visual__diagram block h-auto w-full"
          viewBox={diagramViewBox(config.nodes, config.edges)}
          role="img"
          aria-labelledby={`${svgTitleId} ${svgDescriptionId}`}
          preserveAspectRatio="xMidYMid meet"
        >
          <title id={svgTitleId}>Visual model: {title}</title>
          <desc id={svgDescriptionId}>{config.caption}</desc>
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 10 10"
              refX="9"
              refY="5"
              markerWidth="5"
              markerHeight="5"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 Z" fill="var(--accent)" />
            </marker>
          </defs>

          {config.edges.map((edge) => {
            const from = config.nodes.find((node) => node.id === edge.from);
            const to = config.nodes.find((node) => node.id === edge.to);
            const labelX = from && to ? (from.x + to.x) / 2 : 0;
            const labelY = from && to ? (from.y + to.y) / 2 + (edge.bend ?? 0) - 5 : 0;
            return (
              <g key={`${edge.from}-${edge.to}`}>
                <path
                  d={pathFor(edge, config.nodes)}
                  fill="none"
                  stroke="var(--accent)"
                  strokeWidth="1.5"
                  strokeDasharray={edge.dashed ? '4 4' : undefined}
                  markerEnd={`url(#${markerId})`}
                  opacity="0.8"
                />
                {edge.label ? (
                  <text
                    x={labelX}
                    y={labelY}
                    textAnchor="middle"
                    fill="var(--ink3)"
                    fontSize="8.5"
                    fontWeight="600"
                  >
                    {edge.label}
                  </text>
                ) : null}
              </g>
            );
          })}

          {config.nodes.map((node) => (
            <NodeGlyph key={node.id} node={node} active={node.id === config.focusNodeId} />
          ))}
        </svg>

        <figcaption
          className={cn(
            'go-lesson-visual__model-caption border-t border-edge/70 px-2 py-1 text-ink3',
            chromeText['2xs'],
            'leading-snug',
          )}
        >
          {config.caption}
        </figcaption>
      </figure>

      <div className="go-lesson-visual__syntax min-w-0 overflow-hidden rounded-lg border border-edge/80 bg-panel">
        <div className="go-lesson-visual__syntax-head flex items-center gap-1.5 border-b border-edge/70 px-2 py-1">
          <MicroCodingLogoMark language={languageLabel} className="h-4 w-4 shrink-0" />
          <h3 className={cn('font-bold uppercase tracking-[0.12em] text-ink', chromeText['2xs'])}>
            Quick syntax
          </h3>
          <span
            className={cn(
              'go-lesson-visual__pattern-count ml-auto rounded-full border border-edge bg-panel2 px-1.5 py-px font-mono text-ink3',
              chromeText['2xs'],
            )}
          >
            {syntaxRows.length}
          </span>
        </div>

        <div className="go-lesson-visual__syntax-grid" role="list">
          {syntaxRows.map((row, index) => {
            const syntax = plainInline(row[0] ?? '');
            const meaning = plainInline(row.slice(1).join(' — '));
            return (
              <article
                key={`${syntax}-${index}`}
                className="go-lesson-visual__syntax-card"
                aria-label={`Syntax pattern ${index + 1}`}
                role="listitem"
              >
                <span className="go-lesson-visual__syntax-gutter" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="go-lesson-visual__syntax-body min-w-0">
                  <code className="go-lesson-visual__syntax-code">{syntax}</code>
                  {meaning ? <p className="go-lesson-visual__syntax-meaning">{meaning}</p> : null}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
