import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  ArrowLeftRightIcon,
  ArrowRightIcon,
  CheckIcon,
  MinusIcon,
  MoveRightIcon,
  RotateCcwIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  WavesIcon,
  XIcon,
} from 'lucide-react';
import { IDEA_COLOR_OPTIONS } from './IdeaNodeTopPanel';
import type { IdeaLinkPath, Point } from './ideaBoardGeometry';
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
  relationPreset,
  snapWeight,
  weightTone,
} from './ideaLinkStyle';
import { isImeComposing, chordHint } from '@/lib/utils/keyboard';

export const LINK_STROKE: Record<IdeaLinkColor, string> = {
  accent: 'var(--accent)',
  ink: 'var(--text-2)',
  ...Object.fromEntries(IDEA_COLOR_OPTIONS.map((option) => [option.id, option.hex])),
} as Record<IdeaLinkColor, string>;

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

function IdeaLinkWeightEditor({
  weight,
  onChange,
}: {
  weight: number | null;
  onChange: (weight: number | null) => void;
}) {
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
              if (isImeComposing(event)) {
                event.stopPropagation();
                return;
              }
              if (event.key === 'Enter') done();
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
                title={`Delete connection (Delete · undo with ${chordHint('⌘Z')})`}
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
