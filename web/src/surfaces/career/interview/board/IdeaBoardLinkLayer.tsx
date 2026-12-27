import { chordHint } from '@/lib/utils/keyboard';
import {
  Fragment,
  memo,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { PlusIcon, XIcon } from 'lucide-react';
import type { Guides, LinkGeometry, Point } from './ideaBoardGeometry';
import type { IdeaLink, IdeaLinkDash } from './ideaBoardDocument';
import {
  formatWeight,
  linkChipText,
  linkEndsName,
  linkTooltip,
  weightMagnitude,
  weightStrokeBoost,
  weightTone,
} from './ideaLinkStyle';
import { IdeaLinkToolbar, LINK_STROKE } from './IdeaLinkToolbar';
import './idea-node-links.css';

export { IdeaLinkToolbar };

/** Dash periods divide 16 so the marching offset loops without a jump. */
const DASH: Record<IdeaLinkDash, string | undefined> = {
  solid: undefined,
  dashed: '9 7',
  dotted: '0.5 7.5',
};

export interface RenderedLink {
  link: IdeaLink;
  geo: LinkGeometry;
  /** An end sits on a folded section frame rather than its card. */
  folded: boolean;
}

/** "in" when the link touches a focused card, "out" when others are focused, undefined otherwise. */
function focusOf(link: IdeaLink, focusIds: ReadonlySet<string> | undefined) {
  if (!focusIds || focusIds.size === 0) return undefined;
  return focusIds.has(link.source) || focusIds.has(link.target) ? 'in' : 'out';
}

/**
 * One link. Memoised: the board reuses each `entry` while its two ends and its
 * style are unchanged, so a drag only re-renders the links it actually moves,
 * and its tooltip is text, so renaming a card re-renders only its own links.
 */
const IdeaLinkPath = memo(function IdeaLinkPath({
  entry,
  selected,
  erasing,
  focus,
  active,
  animate,
  onSelectLink,
  tooltip,
}: {
  entry: RenderedLink;
  selected: boolean;
  erasing: boolean;
  focus: ReturnType<typeof focusOf>;
  active: boolean;
  animate: boolean;
  onSelectLink: (id: string) => void;
  tooltip: string;
}) {
  const { link, geo, folded } = entry;
  const stroke = LINK_STROKE[link.color];
  const arrow = `url(#idea-arrow-${link.color})`;
  // "Blocks" ends in a tee (⊣) rather than an arrowhead.
  const end = link.relation === 'blocks' ? `url(#idea-tee-${link.color})` : arrow;
  const flowing = link.animated && animate;
  const boost = weightStrokeBoost(link.weight);
  return (
    <g
      className="idea-board__link"
      data-chain-link-id={link.id}
      data-selected={selected || undefined}
      data-folded={folded || undefined}
      data-erasing={erasing || undefined}
      data-relation={link.relation !== 'none' ? link.relation : undefined}
      data-weighted={link.weight !== null || undefined}
      data-focus={focus}
      data-active={active || undefined}
      data-board-layer={link.visibility}
      style={boost ? ({ '--idea-link-boost': `${boost}px` } as CSSProperties) : undefined}
    >
      <path className="idea-board__link-halo" d={geo.d} />
      <path
        className={`idea-board__link-line${flowing ? ' idea-board__link-line--animated' : ''}`}
        d={geo.d}
        style={{ stroke }}
        strokeDasharray={link.animated && link.dash === 'solid' ? '9 7' : DASH[link.dash]}
        markerEnd={link.marker !== 'none' ? end : undefined}
        markerStart={link.marker === 'both' ? arrow : undefined}
      />
      {flowing && link.dash !== 'dotted' ? (
        <circle className="idea-board__link-pulse" r="4" style={{ fill: stroke }}>
          <animateMotion dur="2.6s" repeatCount="indefinite" path={geo.d} />
        </circle>
      ) : null}
      {active ? (
        <path
          className={`idea-board__link-run${animate ? ' idea-board__link-run--flow' : ''}`}
          d={geo.d}
        />
      ) : null}
      <path
        className="idea-board__link-hit"
        d={geo.d}
        data-link-id={link.id}
        onClick={(event) => {
          event.stopPropagation();
          onSelectLink(link.id);
        }}
      >
        <title>{tooltip}</title>
      </path>
    </g>
  );
});

/** SVG layer in world space: links, the in-progress connection line and alignment guides. */
export const IdeaLinkSvg = memo(function IdeaLinkSvg({
  links,
  selectedLink,
  erasing,
  preview,
  guides,
  marquee,
  eraserTrail,
  animate,
  onSelectLink,
  focusIds,
  activeLinkIds,
  titleOf,
}: {
  links: readonly RenderedLink[];
  selectedLink: string | null;
  /** Links the eraser has touched; they go on release. */
  erasing: readonly string[];
  preview: { d: string; valid: boolean } | null;
  guides: Guides | null;
  marquee: { kind: 'rect' | 'lasso'; points: Point[] } | null;
  eraserTrail: readonly Point[] | null;
  animate: boolean;
  onSelectLink: (id: string) => void;
  /** Cards in focus: links touching them are emphasised, every other link dims. */
  focusIds?: ReadonlySet<string> | undefined;
  /** Links the flow runner is walking right now: they glow and flow in accent. */
  activeLinkIds?: ReadonlySet<string> | undefined;
  /** Card title lookup for each link's native tooltip ("A → B · supports · +0.82"). */
  titleOf?: ((noteId: string) => string) | undefined;
}) {
  const erased = erasing.length ? new Set(erasing) : null;
  // Tooltips are rebuilt only for links whose record or card titles changed (not per drag frame).
  // Keyed on the titles, not the lookup: the board hands over a new one on every transaction.
  type Tooltip = {
    link: IdeaLink;
    source: string | undefined;
    target: string | undefined;
    text: string;
  };
  const tooltipsRef = useRef(new Map<string, Tooltip>());
  const tooltips = new Map<string, Tooltip>();
  const tooltipOf = (link: IdeaLink) => {
    const cached = tooltipsRef.current.get(link.id);
    const source = titleOf?.(link.source);
    const target = titleOf?.(link.target);
    const entry =
      cached && cached.link === link && cached.source === source && cached.target === target
        ? cached
        : { link, source, target, text: linkTooltip(link, titleOf) };
    tooltips.set(link.id, entry);
    return entry.text;
  };
  useEffect(() => {
    tooltipsRef.current = tooltips;
  });
  return (
    <svg className="idea-board__links" width="10000" height="10000" aria-label="Note connections">
      <defs>
        {Object.entries(LINK_STROKE).map(([color, stroke]) => (
          <Fragment key={color}>
            <marker
              id={`idea-arrow-${color}`}
              markerWidth="9"
              markerHeight="9"
              refX="7.5"
              refY="4.5"
              orient="auto-start-reverse"
              markerUnits="userSpaceOnUse"
            >
              {/* Colours are CSS variables: style, not presentation attributes. */}
              <path d="M 0 0 L 9 4.5 L 0 9 Z" style={{ fill: stroke }} />
            </marker>
            <marker
              id={`idea-tee-${color}`}
              markerWidth="6"
              markerHeight="14"
              refX="3"
              refY="7"
              orient="auto"
              markerUnits="userSpaceOnUse"
            >
              <path
                d="M 3 1.5 L 3 12.5"
                fill="none"
                style={{ stroke }}
                strokeWidth="3"
                strokeLinecap="round"
              />
            </marker>
          </Fragment>
        ))}
      </defs>
      {links.map((entry) => (
        <IdeaLinkPath
          key={entry.link.id}
          entry={entry}
          selected={selectedLink === entry.link.id}
          erasing={!!erased?.has(entry.link.id)}
          focus={focusOf(entry.link, focusIds)}
          active={activeLinkIds?.has(entry.link.id) ?? false}
          animate={animate}
          onSelectLink={onSelectLink}
          tooltip={tooltipOf(entry.link)}
        />
      ))}
      {preview ? (
        <path
          className="idea-board__link-preview"
          data-valid={preview.valid || undefined}
          d={preview.d}
        />
      ) : null}
      {guides
        ? [
            ...guides.vertical.map((g) => (
              <line
                key={`v${g.x}`}
                className="idea-board__guide"
                x1={g.x}
                x2={g.x}
                y1={g.y1}
                y2={g.y2}
              />
            )),
            ...guides.horizontal.map((g) => (
              <line
                key={`h${g.y}`}
                className="idea-board__guide"
                x1={g.x1}
                x2={g.x2}
                y1={g.y}
                y2={g.y}
              />
            )),
          ]
        : null}
      {marquee && marquee.points.length > 1 ? (
        marquee.kind === 'rect' ? (
          <rect
            className="idea-board__marquee"
            x={Math.min(marquee.points[0]!.x, marquee.points[marquee.points.length - 1]!.x)}
            y={Math.min(marquee.points[0]!.y, marquee.points[marquee.points.length - 1]!.y)}
            width={Math.abs(marquee.points[0]!.x - marquee.points[marquee.points.length - 1]!.x)}
            height={Math.abs(marquee.points[0]!.y - marquee.points[marquee.points.length - 1]!.y)}
          />
        ) : (
          <polygon
            className="idea-board__marquee"
            points={marquee.points.map((p) => `${p.x},${p.y}`).join(' ')}
          />
        )
      ) : null}
      {eraserTrail && eraserTrail.length > 1 ? (
        <polyline
          className="idea-board__eraser-trail"
          points={eraserTrail.map((p) => `${p.x},${p.y}`).join(' ')}
        />
      ) : null}
    </svg>
  );
});

/** Hover grace so the pointer can travel from the line onto its midpoint buttons. */
const HOVER_GRACE_MS = 160;
const HOVER_TARGETS = '.idea-board__link-hit[data-link-id], .idea-board__link-label[data-link-id]';

/**
 * Which link the pointer is over. Delegated on the world element so it sees the
 * SVG hit paths (another component) and the HTML chips alike, without wiring.
 */
function useHoveredLink(hostRef: RefObject<HTMLElement | null>): string | null {
  const [hovered, setHovered] = useState<string | null>(null);
  useEffect(() => {
    const host = hostRef.current?.parentElement;
    if (!host) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const idOf = (node: EventTarget | null) =>
      node instanceof Element
        ? (node.closest(HOVER_TARGETS)?.getAttribute('data-link-id') ?? null)
        : null;
    const over = (event: Event) => {
      const id = idOf(event.target);
      if (!id) return;
      clearTimeout(timer);
      setHovered(id);
    };
    const out = (event: Event) => {
      const from = idOf(event.target);
      if (!from || idOf((event as MouseEvent).relatedTarget) === from) return;
      clearTimeout(timer);
      timer = setTimeout(
        () => setHovered((current) => (current === from ? null : current)),
        HOVER_GRACE_MS,
      );
    };
    host.addEventListener('pointerover', over);
    host.addEventListener('pointerout', out);
    return () => {
      clearTimeout(timer);
      host.removeEventListener('pointerover', over);
      host.removeEventListener('pointerout', out);
    };
  }, [hostRef]);
  return hovered;
}

interface LinkLabelProps {
  entry: RenderedLink;
  selected: boolean;
  hovered: boolean;
  showLabels: boolean;
  hasButtons: boolean;
  focus: ReturnType<typeof focusOf>;
  active: boolean;
  /** The two cards' titles (undefined without a title lookup): text, so a rename redraws only its links. */
  sourceTitle: string | undefined;
  targetTitle: string | undefined;
  onSelectLink: (id: string) => void;
  onDeleteLink: ((id: string) => void) | undefined;
  onInsertOnLink: ((id: string, at: Point) => void) | undefined;
}

/**
 * One link's midpoint chip and hover buttons. Memoised: the board reuses each
 * `entry` while the link and its ends are unchanged, so a drag frame or another
 * card's edit leaves every other label alone.
 */
const IdeaLinkLabel = memo(function IdeaLinkLabel({
  entry,
  selected,
  hovered,
  showLabels,
  hasButtons,
  focus,
  active,
  sourceTitle,
  targetTitle,
  onSelectLink,
  onDeleteLink,
  onInsertOnLink,
}: LinkLabelProps) {
  const { link, geo } = entry;
  const chip = showLabels && !selected;
  const text = chip ? linkChipText(link) : '';
  const weight = chip ? link.weight : null;
  const buttons = hasButtons && (selected || hovered);
  if (!text && weight === null && !buttons) return null;
  const titleOf =
    sourceTitle === undefined
      ? undefined
      : (id: string) => (id === link.source ? sourceTitle : (targetTitle ?? ''));
  const label = link.label.trim();
  const name = linkEndsName(link, titleOf) ?? label;
  return (
    <div
      className="idea-board__link-label nodrag"
      data-link-id={link.id}
      data-hovered={hovered || undefined}
      data-focus={focus}
      data-active={active || undefined}
      data-board-layer={link.visibility}
      style={
        {
          transform: `translate(${geo.mid.x}px, ${geo.mid.y}px)`,
          '--idea-link-tint': LINK_STROKE[link.color],
        } as CSSProperties
      }
    >
      {text || weight !== null ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-link-chip"
          data-bare={!text || undefined}
          data-step-chip={/^Step\s+\d+$/i.test(text) ? 'true' : undefined}
          onClick={() => onSelectLink(link.id)}
          aria-label={`${text ? `Edit connection ${text}` : 'Edit connection'}${
            weight !== null ? `, weight ${formatWeight(weight)}` : ''
          }`}
          title={linkTooltip(link, titleOf)}
        >
          {label && link.relation !== 'none' ? (
            <span className="idea-link-chip__dot" aria-hidden />
          ) : null}
          {text ? (
            <span className="idea-link-chip__text" data-relation-word={!label || undefined}>
              {text}
            </span>
          ) : null}
          {weight !== null ? (
            <span
              className="idea-link-weight"
              data-tone={weightTone(weight)}
              style={{ '--idea-link-mag': weightMagnitude(weight) } as CSSProperties}
            >
              {formatWeight(weight)}
            </span>
          ) : null}
        </button>
      ) : null}
      {buttons ? (
        <span className="idea-link-hover">
          {onInsertOnLink ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-link-hover__button"
              data-action="insert"
              aria-label={
                name ? `Insert a card on connection ${name}` : 'Insert a card on this connection'
              }
              title="Insert a card here"
              onClick={() => onInsertOnLink(link.id, geo.mid)}
            >
              <PlusIcon size={12} strokeWidth={2.6} />
            </button>
          ) : null}
          {onDeleteLink ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-link-hover__button"
              data-action="delete"
              aria-label={name ? `Delete connection ${name}` : 'Delete this connection'}
              title={`Delete connection (undo with ${chordHint('⌘Z')})`}
              onClick={() => onDeleteLink(link.id)}
            >
              <XIcon size={12} strokeWidth={2.6} />
            </button>
          ) : null}
        </span>
      ) : null}
    </div>
  );
});

/**
 * HTML overlay at each link's midpoint (React Flow's EdgeLabelRenderer):
 * compact label pills, signed weight badges, and Strudel-style hover buttons
 * — × deletes, + drops a card onto the connection. The selected link shows
 * only its buttons; its label lives in the edge toolbar.
 */
export const IdeaLinkLabels = memo(function IdeaLinkLabels({
  links,
  selectedLink,
  canEdit,
  onSelectLink,
  showLabels = true,
  titleOf,
  focusIds,
  activeLinkIds,
  onDeleteLink,
  onInsertOnLink,
}: {
  links: readonly RenderedLink[];
  selectedLink: string | null;
  canEdit: boolean;
  onSelectLink: (id: string) => void;
  /** false hides label pills and weight badges (hover buttons stay). Default true. */
  showLabels?: boolean | undefined;
  /** Card title lookup for tooltips and button names ("Delete connection A → B"). */
  titleOf?: ((noteId: string) => string) | undefined;
  focusIds?: ReadonlySet<string> | undefined;
  activeLinkIds?: ReadonlySet<string> | undefined;
  onDeleteLink?: ((id: string) => void) | undefined;
  /** Insert a new card on the link at `at` (world space; the link's midpoint). */
  onInsertOnLink?: ((id: string, at: Point) => void) | undefined;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const hovered = useHoveredLink(hostRef);
  const hasButtons = canEdit && !!(onDeleteLink || onInsertOnLink);
  return (
    <div ref={hostRef} className="idea-link-labels">
      {links.map((entry) => (
        <IdeaLinkLabel
          key={entry.link.id}
          entry={entry}
          selected={entry.link.id === selectedLink}
          hovered={hovered === entry.link.id}
          showLabels={showLabels}
          hasButtons={hasButtons}
          focus={focusOf(entry.link, focusIds)}
          active={activeLinkIds?.has(entry.link.id) ?? false}
          sourceTitle={titleOf?.(entry.link.source)}
          targetTitle={titleOf?.(entry.link.target)}
          onSelectLink={onSelectLink}
          onDeleteLink={onDeleteLink}
          onInsertOnLink={onInsertOnLink}
        />
      ))}
    </div>
  );
});

/** Draggable link ends (React Flow's reconnect edge): drop on a card to rewire, on empty canvas to delete. */
export function IdeaLinkEnds({
  link,
  source,
  target,
  onBegin,
}: {
  link: IdeaLink;
  source: Point;
  target: Point;
  onBegin: (event: ReactPointerEvent<HTMLElement>, end: 'source' | 'target') => void;
}) {
  return (
    <>
      {(['source', 'target'] as const).map((end) => {
        const point = end === 'source' ? source : target;
        return (
          <button
            tabIndex={0}
            key={end}
            type="button"
            className="idea-board__link-end nodrag"
            data-end={end}
            aria-label={`Drag to reconnect the ${end === 'source' ? 'start' : 'end'} of ${link.label || 'this connection'}`}
            title="Drag to another card to reconnect · drop on empty canvas to delete"
            style={{ transform: `translate(${point.x}px, ${point.y}px)` }}
            onPointerDown={(event) => onBegin(event, end)}
          />
        );
      })}
    </>
  );
}
