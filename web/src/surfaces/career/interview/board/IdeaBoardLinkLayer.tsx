import {
  Fragment,
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import {
  ArrowLeftRightIcon,
  ArrowRightIcon,
  CheckIcon,
  MinusIcon,
  MoveRightIcon,
  PlusIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  WavesIcon,
  XIcon,
} from 'lucide-react';
import { IDEA_COLOR_OPTIONS } from './IdeaNodeTopPanel';
import type { Guides, IdeaLinkPath, LinkGeometry, Point } from './ideaBoardGeometry';
import {
  IDEA_LINK_RELATIONS,
  type IdeaLink,
  type IdeaLinkColor,
  type IdeaLinkDash,
  type IdeaLinkMarker,
  type IdeaLinkStyle,
} from './ideaBoardDocument';
import {
  IDEA_LINK_RELATION_META,
  WEIGHT_STEP,
  clampWeight,
  formatWeight,
  isTextEntryTarget,
  linkChipText,
  linkEndsName,
  linkTooltip,
  relationPreset,
  snapWeight,
  weightMagnitude,
  weightStrokeBoost,
  weightTone,
} from './ideaLinkStyle';
import { isImeComposing } from '@/lib/utils/keyboard';
import './idea-node-links.css';

const LINK_STROKE: Record<IdeaLinkColor, string> = {
  accent: 'var(--accent)',
  ink: 'var(--text-2)',
  ...Object.fromEntries(IDEA_COLOR_OPTIONS.map((option) => [option.id, option.hex])),
} as Record<IdeaLinkColor, string>;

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
              title="Delete connection (undo with ⌘Z)"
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

const PATH_OPTIONS: { value: IdeaLinkPath; label: string; glyph: string }[] = [
  { value: 'bezier', label: 'Curved', glyph: 'M2 12 C 9 12, 7 2, 14 2' },
  {
    value: 'smoothstep',
    label: 'Rounded elbow',
    glyph: 'M2 12 H5.5 Q8 12 8 9.5 V4.5 Q8 2 10.5 2 H14',
  },
  { value: 'step', label: 'Elbow', glyph: 'M2 12 H8 V2 H14' },
  { value: 'straight', label: 'Straight', glyph: 'M2 12 L14 2' },
];

function PathGlyph({ d }: { d: string }) {
  return (
    <svg width="16" height="14" viewBox="0 0 16 14" aria-hidden>
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
const DASH_CYCLE: IdeaLinkDash[] = ['solid', 'dashed', 'dotted'];
const MARKER_CYCLE: IdeaLinkMarker[] = ['end', 'both', 'none'];
const COLOR_CYCLE: IdeaLinkColor[] = ['accent', 'sky', 'mint', 'amber', 'rose', 'ink'];

/** −1…1 slider + exact number + clear, for a link's signed weight. */
function IdeaLinkWeightEditor({
  weight,
  onChange,
}: {
  weight: number | null;
  onChange: (weight: number | null) => void;
}) {
  // Raw text while typing ("-", "0.") so the number field is not rewritten mid-entry.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span
      className="idea-link-weight-editor"
      role="group"
      aria-label="Connection weight"
      data-tone={weight === null ? undefined : weightTone(weight)}
      data-empty={weight === null || undefined}
    >
      <input
        type="range"
        min={-1}
        max={1}
        step={WEIGHT_STEP}
        value={weight ?? 0}
        aria-label="Weight"
        aria-valuetext={weight === null ? 'No weight' : formatWeight(weight)}
        title="Weight: −1 opposes … +1 reinforces"
        onChange={(event) => {
          setDraft(null);
          onChange(snapWeight(Number(event.target.value)));
        }}
      />
      <input
        type="number"
        min={-1}
        max={1}
        step={WEIGHT_STEP}
        inputMode="decimal"
        aria-label="Weight value"
        placeholder="—"
        value={draft ?? (weight === null ? '' : String(weight))}
        onChange={(event) => {
          setDraft(event.target.value);
          const next = clampWeight(event.target.value);
          if (next !== null) onChange(next);
        }}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
        }}
      />
      <button
        tabIndex={0}
        type="button"
        title="Clear weight"
        aria-label="Clear weight"
        disabled={weight === null}
        onClick={() => {
          setDraft(null);
          onChange(null);
        }}
      >
        <XIcon size={12} />
      </button>
    </span>
  );
}

/**
 * Edge toolbar (React Flow's EdgeToolbar + EdgeLabelRenderer): label, route,
 * colour, line style, arrowheads, flow animation, reverse and delete on the
 * first row; relation presets and the signed weight on the second.
 * Keys while it has focus: Delete/Backspace removes, R reverses, Escape closes.
 * The label is a local draft: `onLabel` fires once per edit (Enter, blur,
 * another toolbar action or closing), never per keystroke; Escape in the
 * field drops the draft.
 */
export function IdeaLinkToolbar({
  link,
  at,
  canEdit,
  onLabel,
  onStyle,
  onReverse,
  onDelete,
  onDone,
}: {
  link: IdeaLink;
  at: Point;
  canEdit: boolean;
  onLabel: (label: string) => void;
  onStyle: (style: Partial<IdeaLinkStyle>) => void;
  onReverse: () => void;
  onDelete: () => void;
  onDone: () => void;
}) {
  const stop = (event: ReactPointerEvent | ReactMouseEvent) => event.stopPropagation();
  const [draft, setDraft] = useState<string | null>(null);
  const [propertiesOpen, setPropertiesOpen] = useState(false);
  const toolbarRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const bar = toolbarRef.current;
    const stage = bar?.closest<HTMLElement>('.idea-board__stage');
    const world = bar?.closest<HTMLElement>('.idea-board__world');
    const island = stage
      ?.closest<HTMLElement>('.idea-board')
      ?.querySelector<HTMLElement>('.idea-board__floating-actions');
    if (!bar || !stage) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      bar.style.marginLeft = '';
      bar.dataset.placement = 'above';
      const above = bar.getBoundingClientRect();
      bar.dataset.placement = 'below';
      const below = bar.getBoundingClientRect();
      const bounds = stage.getBoundingClientRect();
      const islandBounds = island?.getBoundingClientRect();
      const fits = (rect: DOMRect) =>
        rect.top >= bounds.top + 8 && rect.bottom <= bounds.bottom - 8;
      const clearsIsland = (rect: DOMRect) =>
        !islandBounds ||
        rect.right <= islandBounds.left ||
        rect.left >= islandBounds.right ||
        rect.bottom <= islandBounds.top ||
        rect.top >= islandBounds.bottom;
      const aboveFits = fits(above) && clearsIsland(above);
      const belowFits = fits(below) && clearsIsland(below);
      const useBelow = propertiesOpen ? belowFits || !aboveFits : !aboveFits && belowFits;
      bar.dataset.placement = useBelow ? 'below' : 'above';
      const chosen = useBelow ? below : above;
      const left = bounds.left + 8;
      const right = bounds.right - 8;
      const shift =
        chosen.left < left ? left - chosen.left : chosen.right > right ? right - chosen.right : 0;
      const zoom = Number.parseFloat(getComputedStyle(bar).getPropertyValue('--idea-zoom')) || 1;
      bar.style.marginLeft = shift ? `${shift / zoom}px` : '';
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(wake) : null;
    sizes?.observe(bar);
    sizes?.observe(stage);
    if (island) sizes?.observe(island);
    // Mid-pan the placement waits for the camera to rest (`data-moving` goes):
    // measuring costs two forced layouts, too many for every pan frame.
    const moves = new MutationObserver(() => {
      if (!world?.hasAttribute('data-moving')) wake();
    });
    if (world)
      moves.observe(world, { attributes: true, attributeFilter: ['style', 'data-moving'] });
    window.addEventListener('resize', wake);
    return () => {
      cancelAnimationFrame(frame);
      sizes?.disconnect();
      moves.disconnect();
      window.removeEventListener('resize', wake);
    };
  }, [propertiesOpen, at.x, at.y]);
  const latest = useRef({ draft, label: link.label, onLabel });
  latest.current = { draft: latest.current.draft, label: link.label, onLabel };
  const setLabelDraft = (value: string | null) => {
    latest.current.draft = value;
    setDraft(value);
  };
  const commitLabel = () => {
    const { draft: value, label } = latest.current;
    if (value === null) return;
    setLabelDraft(null);
    if (value !== label) onLabel(value);
  };
  // Closing the toolbar (selection moved, canvas click) keeps what was typed.
  useEffect(
    () => () => {
      const { draft: value, label, onLabel: save } = latest.current;
      if (value !== null && value !== label) save(value);
    },
    [],
  );
  const restyle = (change: Partial<IdeaLinkStyle>) => {
    commitLabel();
    onStyle(change);
  };
  const reverse = () => {
    commitLabel();
    onReverse();
  };
  const remove = () => {
    setLabelDraft(null);
    onDelete();
  };
  const done = () => {
    commitLabel();
    onDone();
  };
  const nextDash = DASH_CYCLE[(DASH_CYCLE.indexOf(link.dash) + 1) % DASH_CYCLE.length]!;
  const nextMarker = MARKER_CYCLE[(MARKER_CYCLE.indexOf(link.marker) + 1) % MARKER_CYCLE.length]!;
  const currentPathIdx = Math.max(
    0,
    PATH_OPTIONS.findIndex((p) => p.value === link.path),
  );
  const currentPathOpt = PATH_OPTIONS[currentPathIdx] ?? PATH_OPTIONS[0]!;
  const nextPathOpt = PATH_OPTIONS[(currentPathIdx + 1) % PATH_OPTIONS.length]!;
  const currentColorIdx = Math.max(0, COLOR_CYCLE.indexOf(link.color));
  const nextColor = COLOR_CYCLE[(currentColorIdx + 1) % COLOR_CYCLE.length]!;
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      done();
      return;
    }
    if (!canEdit || event.metaKey || event.ctrlKey || event.altKey) return;
    if (isTextEntryTarget(event.target)) return;
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      event.stopPropagation();
      remove();
    } else if (event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      event.stopPropagation();
      reverse();
    }
  };
  return (
    <div
      className="idea-link-toolbar-anchor"
      style={{ transform: `translate(${at.x}px, ${at.y}px)` }}
    >
      <div
        ref={toolbarRef}
        className={`idea-link-toolbar nodrag${canEdit && propertiesOpen ? ' idea-link-toolbar--stacked' : ''}`}
        role="toolbar"
        aria-label="Connection tools"
        aria-keyshortcuts="Delete R Escape"
        data-link-id={link.id}
        data-properties-open={propertiesOpen || undefined}
        onPointerDown={stop}
        onClick={stop}
        onDoubleClick={stop}
        onWheel={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
      >
        <div className="idea-link-toolbar__row">
          <input
            autoFocus={canEdit && !link.label}
            value={draft ?? link.label}
            readOnly={!canEdit}
            onChange={(event) => setLabelDraft(event.target.value)}
            onBlur={commitLabel}
            maxLength={80}
            aria-label="Connection label"
            placeholder="Label"
            onKeyDown={(event) => {
              // Kept from the toolbar too: its Escape commits the draft and closes.
              if (isImeComposing(event)) {
                event.stopPropagation();
                return;
              }
              if (event.key === 'Enter') done();
              // Escape drops the draft; the toolbar then closes.
              else if (event.key === 'Escape') setLabelDraft(null);
            }}
          />
          {canEdit ? (
            <>
              {!propertiesOpen ? (
                <>
                  <button
                    tabIndex={0}
                    type="button"
                    data-testid="quick-cycle-link-path"
                    title={`Route: ${currentPathOpt.label} (click for ${nextPathOpt.label})`}
                    aria-label="Cycle route style"
                    onClick={() => restyle({ path: nextPathOpt.value })}
                  >
                    <PathGlyph d={currentPathOpt.glyph} />
                  </button>
                  <button
                    tabIndex={0}
                    type="button"
                    className="idea-link-toolbar__swatch"
                    data-testid="quick-cycle-link-color"
                    title={`Colour: ${link.color} (click for ${nextColor})`}
                    aria-label="Cycle connection colour"
                    onClick={() => restyle({ color: nextColor })}
                  >
                    <span style={{ background: LINK_STROKE[link.color] }} />
                  </button>
                </>
              ) : null}
              <button
                tabIndex={0}
                type="button"
                title="Connection properties"
                aria-label="Connection properties"
                aria-expanded={propertiesOpen}
                onClick={() => setPropertiesOpen((open) => !open)}
              >
                <SlidersHorizontalIcon size={13} />
              </button>
              <span className="idea-link-toolbar__style-controls" hidden={!propertiesOpen}>
                <span className="idea-link-toolbar__divider" aria-hidden />
                <span className="idea-link-toolbar__group" role="group" aria-label="Route">
                  {PATH_OPTIONS.map(({ value, label, glyph }) => (
                    <button
                      tabIndex={0}
                      key={value}
                      type="button"
                      title={label}
                      aria-label={`Route: ${label}`}
                      aria-pressed={link.path === value}
                      data-path={value}
                      onClick={() => restyle({ path: value })}
                    >
                      <PathGlyph d={glyph} />
                    </button>
                  ))}
                </span>
                <span className="idea-link-toolbar__divider" aria-hidden />
                <span
                  className="idea-link-toolbar__group"
                  role="group"
                  aria-label="Connection colour"
                >
                  {(['accent', 'ink', 'sky', 'mint', 'rose', 'amber'] as IdeaLinkColor[]).map(
                    (color) => (
                      <button
                        tabIndex={0}
                        key={color}
                        type="button"
                        className="idea-link-toolbar__swatch"
                        title={`Colour: ${color}`}
                        aria-label={`Connection colour ${color}`}
                        aria-pressed={link.color === color}
                        onClick={() => restyle({ color })}
                      >
                        <span style={{ background: LINK_STROKE[color] }} />
                      </button>
                    ),
                  )}
                </span>
                <span className="idea-link-toolbar__divider" aria-hidden />
                <button
                  tabIndex={0}
                  type="button"
                  title={`Line: ${link.dash} (click for ${nextDash})`}
                  aria-label={`Line style ${link.dash}`}
                  onClick={() => restyle({ dash: nextDash })}
                >
                  <svg width="16" height="10" viewBox="0 0 16 10" aria-hidden>
                    <line
                      x1="1"
                      y1="5"
                      x2="15"
                      y2="5"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray={
                        link.dash === 'solid'
                          ? undefined
                          : link.dash === 'dashed'
                            ? '4 3'
                            : '0.5 3.5'
                      }
                    />
                  </svg>
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  title={`Arrows: ${link.marker} (click for ${nextMarker})`}
                  aria-label={`Arrowheads ${link.marker}`}
                  onClick={() => restyle({ marker: nextMarker })}
                >
                  {link.marker === 'both' ? (
                    <ArrowLeftRightIcon size={13} />
                  ) : link.marker === 'end' ? (
                    <ArrowRightIcon size={13} />
                  ) : (
                    <MinusIcon size={13} />
                  )}
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  title={link.animated ? 'Stop flow animation' : 'Animate flow'}
                  aria-label="Animate flow"
                  aria-pressed={link.animated}
                  onClick={() => restyle({ animated: !link.animated })}
                >
                  <WavesIcon size={13} />
                </button>
              </span>
              <button
                tabIndex={0}
                type="button"
                title="Reverse direction (R)"
                aria-label="Reverse direction"
                onClick={reverse}
              >
                <MoveRightIcon size={13} className="idea-link-toolbar__flip" />
              </button>
              <span className="idea-link-toolbar__divider" aria-hidden />
              <button
                tabIndex={0}
                type="button"
                className="idea-link-toolbar__danger"
                title="Delete connection (Delete · undo with ⌘Z)"
                aria-label="Delete connection"
                onClick={remove}
              >
                <Trash2Icon size={13} />
              </button>
            </>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            title="Done (Esc)"
            aria-label="Done editing connection"
            onClick={done}
          >
            <CheckIcon size={13} />
          </button>
        </div>
        {canEdit ? (
          <div className="idea-link-toolbar__row" hidden={!propertiesOpen}>
            <span
              className="idea-link-toolbar__group idea-link-toolbar__relations"
              role="group"
              aria-label="Relation"
            >
              {IDEA_LINK_RELATIONS.map((relation) => {
                const meta = IDEA_LINK_RELATION_META[relation];
                const tint = meta.preset.color ? LINK_STROKE[meta.preset.color] : undefined;
                return (
                  <button
                    tabIndex={0}
                    key={relation}
                    type="button"
                    className="idea-link-toolbar__relation"
                    data-relation={relation}
                    title={meta.hint}
                    aria-label={`Relation: ${meta.label}`}
                    aria-pressed={link.relation === relation}
                    onClick={() => restyle(relationPreset(relation))}
                  >
                    <span
                      className="idea-link-toolbar__relation-dot"
                      style={tint ? { background: tint } : undefined}
                      aria-hidden
                    />
                    {meta.label}
                  </button>
                );
              })}
            </span>
            <span className="idea-link-toolbar__divider" aria-hidden />
            <IdeaLinkWeightEditor weight={link.weight} onChange={(weight) => restyle({ weight })} />
            <button
              tabIndex={0}
              type="button"
              title="Reset connection properties"
              aria-label="Reset connection properties"
              onClick={() =>
                restyle({
                  path: 'bezier',
                  color: 'accent',
                  dash: 'solid',
                  marker: 'end',
                  animated: false,
                  weight: null,
                  relation: 'none',
                })
              }
            >
              <RotateCcwIcon size={13} />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}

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
