/**
 * Bottom results panel (CARTO Workflows' Results / Strudel Flow's pattern
 * panel): the board as a sections → cards outline with status, owner,
 * minutes, metric values and link counts, filterable by status; click a row to
 * reveal the card. A Markdown tab shows the same board as text to copy.
 * Height is resizable and remembered per browser.
 */
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type KeyboardEvent,
  type PointerEvent,
  type SetStateAction,
} from 'react';
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  Clock3Icon,
  CopyIcon,
  DownloadIcon,
  SplineIcon,
  XIcon,
} from 'lucide-react';
import { copyTextToClipboard } from '../interviewControls';
import type { IdeaNote, IdeaSection, IdeaStatus } from './ideaBoardDocument';
import { downloadBoardMarkdown } from './ideaBoardExport';
import { boardMarkdown } from './ideaBoardShare';
import {
  formatMetricValue,
  goalLine,
  metricConfig,
  metricInputs,
  rollupMetric,
} from './ideaMetricNode';
import { cardSummary, nodeKind } from './ideaNodeKinds';
import { groupNotesBySection } from './ideaBoardPresentation';
import { cardLabel, readingOrder, sectionProgress } from './ideaSectionActions';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import './idea-board-chrome.css';

export const OUTLINE_HEIGHT_KEY = 'linear-pad:idea-board-outline-height';
const DEFAULT_HEIGHT = 260;
const MIN_HEIGHT = 140;
/** Header strip height when minimised (matches `.idea-chrome-outline__head`). */
export const OUTLINE_HEADER_HEIGHT = 44;

/** Status filters, plus the cards people voted for (most votes first). */
type Filter = 'all' | IdeaStatus | 'voted';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'working', label: 'Working' },
  { value: 'done', label: 'Done' },
  { value: 'voted', label: 'Voted' },
];
const STATUS_LABEL: Record<IdeaStatus, string> = {
  open: 'Open',
  working: 'Working',
  done: 'Done',
};
/** Keys the panel's own controls act on; the board's shortcuts must not see them. */
const PANEL_KEYS = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Enter',
  ' ',
  'Spacebar',
  'Home',
  'End',
]);

const summarize = cardSummary;
const sizeOf = (note: IdeaNote) => ({ width: note.width ?? 260, height: note.height ?? 176 });

function maxHeight(): number {
  return typeof window === 'undefined' ? 600 : Math.max(MIN_HEIGHT, window.innerHeight * 0.7);
}
const clampHeight = (value: number) =>
  Math.round(Math.max(MIN_HEIGHT, Math.min(maxHeight(), value)));

function readHeight(): number {
  try {
    const stored = Number(window.localStorage.getItem(OUTLINE_HEIGHT_KEY));
    return stored > 0 ? clampHeight(stored) : DEFAULT_HEIGHT;
  } catch {
    return DEFAULT_HEIGHT;
  }
}

function writeHeight(value: number): void {
  try {
    window.localStorage.setItem(OUTLINE_HEIGHT_KEY, String(value));
  } catch {
    // Private mode: the height still applies for this session.
  }
}

function noteMinutes(note: IdeaNote): number {
  const value = Number(note.meta.minutes);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

interface Group {
  id: string;
  section: IdeaSection | null;
  title: string;
  notes: IdeaNote[];
}

interface OutlineRow {
  note: IdeaNote;
  label: string;
  minutes: number;
  links: { in: number; out: number } | undefined;
  metric: { text: string; goal: string } | undefined;
}

interface ShownGroup {
  group: Group;
  done: number;
  total: number;
  minutes: number;
  rows: OutlineRow[];
}

export interface IdeaBoardOutlinePanelProps {
  open: boolean;
  onClose: () => void;
  board: IdeaBoardApi;
  /** Bring a card into view (and select it). */
  onReveal: (id: string) => void;
  selectedId: string | null;
  /** Board name for the Markdown heading and file name. */
  title?: string | undefined;
  /** The panel's current height in px (0 when closed), so floating chrome can sit above it. */
  onHeightChange?: ((height: number) => void) | undefined;
}

/**
 * Closed, the panel reports no height and mounts nothing, so the link counts,
 * metric rollups and section ordering below don't rerun on every board edit.
 */
export function IdeaBoardOutlinePanel({ open, ...props }: IdeaBoardOutlinePanelProps) {
  const reportHeight = useRef(props.onHeightChange);
  reportHeight.current = props.onHeightChange;
  useEffect(() => {
    if (!open) reportHeight.current?.(0);
  }, [open]);
  // The view (tab, filter, folds, minimised) outlives a close, so reopening
  // comes back to where you were.
  const [tab, setTab] = useState<'outline' | 'markdown'>('outline');
  const [filter, setFilter] = useState<Filter>('all');
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set());
  const [minimised, setMinimised] = useState(false);
  return open ? (
    <OutlinePanel
      {...props}
      view={{ tab, setTab, filter, setFilter, folded, setFolded, minimised, setMinimised }}
    />
  ) : null;
}

interface OutlineView {
  tab: 'outline' | 'markdown';
  setTab: (tab: 'outline' | 'markdown') => void;
  filter: Filter;
  setFilter: (filter: Filter) => void;
  folded: ReadonlySet<string>;
  setFolded: Dispatch<SetStateAction<ReadonlySet<string>>>;
  minimised: boolean;
  setMinimised: Dispatch<SetStateAction<boolean>>;
}

function OutlinePanel({
  onClose,
  board,
  onReveal,
  selectedId,
  title = '',
  onHeightChange,
  view,
}: Omit<IdeaBoardOutlinePanelProps, 'open'> & { view: OutlineView }) {
  const ids = useId();
  const { tab, setTab, filter, setFilter, folded, setFolded, minimised, setMinimised } = view;
  const [height, setHeight] = useState(readHeight);
  const [copied, setCopied] = useState(false);
  const drag = useRef<{ startY: number; startHeight: number; last: number } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const shownHeight = minimised ? OUTLINE_HEADER_HEIGHT : height;
  const reportHeight = useRef(onHeightChange);
  reportHeight.current = onHeightChange;
  useEffect(() => {
    reportHeight.current?.(shownHeight);
  }, [shownHeight]);

  const linkCounts = useMemo(() => {
    const counts = new Map<string, { in: number; out: number }>();
    const bump = (id: string, side: 'in' | 'out') => {
      const entry = counts.get(id) ?? { in: 0, out: 0 };
      entry[side]++;
      counts.set(id, entry);
    };
    for (const link of board.links) {
      bump(link.source, 'out');
      bump(link.target, 'in');
    }
    return counts;
  }, [board.links]);

  // Metric cards show their live value (rolled up from linked inputs), as on the card.
  const metrics = useMemo(() => {
    const readings = new Map<string, { text: string; goal: string }>();
    for (const note of board.notes) {
      if (note.kind !== 'metric') continue;
      const config = metricConfig(note);
      const value = rollupMetric(note.id, metricInputs(note, board.notes), board.links).value;
      if (value === null) continue;
      readings.set(note.id, {
        text: formatMetricValue(value, config, true),
        goal: goalLine(config, value),
      });
    }
    return readings;
  }, [board.notes, board.links]);

  const groups = useMemo<Group[]>(() => {
    const { bySection, unsorted } = groupNotesBySection(board.sections, board.notes);
    const result: Group[] = board.sections.map((section) => ({
      id: section.id,
      section,
      title: section.title.trim() || 'Untitled section',
      notes: readingOrder(bySection.get(section.id) ?? [], sizeOf),
    }));
    if (unsorted.length)
      result.push({
        id: 'unsorted',
        section: null,
        title: board.sections.length ? 'Unsorted cards' : 'Cards',
        notes: readingOrder(unsorted, sizeOf),
      });
    return result;
  }, [board.notes, board.sections]);

  const counts = useMemo(() => {
    const progress = sectionProgress(board.notes);
    return {
      all: progress.total,
      open: progress.open,
      working: progress.working,
      done: progress.done,
      voted: board.notes.filter((note) => note.votes.length > 0).length,
    };
  }, [board.notes]);
  const totalMinutes = useMemo(
    () => board.notes.reduce((sum, note) => sum + noteMinutes(note), 0),
    [board.notes],
  );
  const { notes, sections, links } = board;
  const markdown = useMemo(
    () =>
      tab === 'markdown' ? boardMarkdown({ notes, sections, links }, { title, summarize }) : '',
    [tab, notes, sections, links, title],
  );

  // Rows only change with the board, the filter or the rollups — not on every render.
  const shownGroups = useMemo<ShownGroup[]>(() => {
    const visible = (note: IdeaNote) =>
      filter === 'all' || (filter === 'voted' ? note.votes.length > 0 : note.status === filter);
    const order = (notes: readonly IdeaNote[]) =>
      filter === 'voted' ? [...notes].sort((a, b) => b.votes.length - a.votes.length) : notes;
    return groups
      .filter((group) => filter === 'all' || group.notes.some(visible))
      .map((group) => {
        const progress = sectionProgress(group.notes);
        return {
          group,
          done: progress.done,
          total: progress.total,
          minutes: group.notes.reduce((sum, note) => sum + noteMinutes(note), 0),
          rows: order(group.notes.filter(visible)).map((note) => ({
            note,
            label: cardLabel(note, summarize),
            minutes: noteMinutes(note),
            links: linkCounts.get(note.id),
            metric: metrics.get(note.id),
          })),
        };
      });
  }, [groups, filter, linkCounts, metrics]);

  // When the selection changes (not on every board edit), unfold its section
  // and scroll its row into view.
  const groupsRef = useRef(groups);
  groupsRef.current = groups;
  useEffect(() => {
    if (!selectedId) return;
    const group = groupsRef.current.find((entry) =>
      entry.notes.some((note) => note.id === selectedId),
    );
    if (group)
      setFolded((current) => {
        if (!current.has(group.id)) return current;
        const next = new Set(current);
        next.delete(group.id);
        return next;
      });
    const frame = window.requestAnimationFrame(() => {
      const row = [
        ...(listRef.current?.querySelectorAll<HTMLElement>('[data-outline-row]') ?? []),
      ].find((element) => element.dataset.outlineRow === selectedId);
      row?.scrollIntoView?.({ block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [selectedId, setFolded]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const toggleGroup = (id: string) =>
    setFolded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const startResize = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = { startY: event.clientY, startHeight: height, last: height };
    setMinimised(false);
  };
  const moveResize = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    drag.current.last = clampHeight(drag.current.startHeight + drag.current.startY - event.clientY);
    setHeight(drag.current.last);
  };
  const endResize = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    writeHeight(drag.current.last);
    drag.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
  };
  const resizeByKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 64 : 16;
    const next =
      event.key === 'ArrowUp'
        ? height + step
        : event.key === 'ArrowDown'
          ? height - step
          : event.key === 'Home'
            ? maxHeight()
            : event.key === 'End'
              ? MIN_HEIGHT
              : null;
    if (next === null) return;
    event.preventDefault();
    event.stopPropagation();
    const clamped = clampHeight(next);
    setHeight(clamped);
    writeHeight(clamped);
  };

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    const rows = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-outline-nav]') ?? [])];
    const index = rows.indexOf(document.activeElement as HTMLElement);
    if (index < 0) return;
    event.preventDefault();
    event.stopPropagation();
    rows[
      Math.max(0, Math.min(rows.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))
    ]?.focus();
  };

  const copyMarkdown = async () => {
    if (await copyTextToClipboard(markdown)) setCopied(true);
  };

  return (
    <section
      className="idea-chrome-outline nodrag"
      aria-label="Board outline"
      data-minimised={minimised}
      style={{ height: shownHeight }}
      onPointerDown={(event) => event.stopPropagation()}
      onWheel={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          onClose();
          return;
        }
        // Space/Enter on a focused row or tab, arrows, Home/End: the panel's, not the board's.
        if (PANEL_KEYS.has(event.key)) event.stopPropagation();
      }}
    >
      <div
        className="idea-chrome-outline__grip"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize outline"
        aria-valuemin={MIN_HEIGHT}
        aria-valuemax={Math.round(maxHeight())}
        aria-valuenow={height}
        tabIndex={0}
        onPointerDown={startResize}
        onPointerMove={moveResize}
        onPointerUp={endResize}
        onPointerCancel={endResize}
        onKeyDown={resizeByKey}
      />
      <div className="idea-chrome-outline__head">
        <div className="idea-chrome-tabs" role="tablist" aria-label="Outline view">
          {(['outline', 'markdown'] as const).map((value) => (
            <button
              tabIndex={0}
              key={value}
              type="button"
              role="tab"
              id={`${ids}-tab-${value}`}
              aria-selected={tab === value}
              aria-controls={`${ids}-panel-${value}`}
              onClick={() => {
                setTab(value);
                setMinimised(false);
              }}
            >
              {value === 'outline' ? 'Outline' : 'Markdown'}
            </button>
          ))}
        </div>
        {tab === 'outline' ? (
          <div className="idea-chrome-chips" role="group" aria-label="Filter cards">
            {FILTERS.map((option) => (
              <button
                tabIndex={0}
                key={option.value}
                type="button"
                className="idea-chrome-chip"
                data-status={option.value}
                aria-pressed={filter === option.value}
                onClick={() => setFilter(option.value)}
              >
                {option.label}
                <small>{counts[option.value]}</small>
              </button>
            ))}
          </div>
        ) : (
          <div className="idea-chrome-outline__md-actions">
            <button
              tabIndex={0}
              type="button"
              className="idea-chrome-chip"
              onClick={() => void copyMarkdown()}
            >
              {copied ? <CheckIcon size={13} aria-hidden /> : <CopyIcon size={13} aria-hidden />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              tabIndex={0}
              type="button"
              className="idea-chrome-chip"
              onClick={() => downloadBoardMarkdown(title || 'board', markdown)}
            >
              <DownloadIcon size={13} aria-hidden />
              Download
            </button>
          </div>
        )}
        <span className="idea-chrome-outline__summary">
          {board.sections.length} {board.sections.length === 1 ? 'section' : 'sections'} ·{' '}
          {board.links.length} {board.links.length === 1 ? 'link' : 'links'}
          {totalMinutes ? ` · ${totalMinutes} min` : ''}
        </span>
        <button
          tabIndex={0}
          type="button"
          className="idea-chrome-icon-btn"
          aria-label={minimised ? 'Expand outline' : 'Minimize outline'}
          aria-expanded={!minimised}
          onClick={() => setMinimised((value) => !value)}
        >
          {minimised ? (
            <ChevronUpIcon size={15} aria-hidden />
          ) : (
            <ChevronDownIcon size={15} aria-hidden />
          )}
        </button>
        <button
          tabIndex={0}
          type="button"
          className="idea-chrome-icon-btn"
          aria-label="Close outline"
          onClick={onClose}
        >
          <XIcon size={15} aria-hidden />
        </button>
      </div>
      {minimised ? null : tab === 'outline' ? (
        <div
          ref={listRef}
          className="idea-chrome-outline__body"
          role="tabpanel"
          id={`${ids}-panel-outline`}
          aria-labelledby={`${ids}-tab-outline`}
          onKeyDown={moveFocus}
        >
          {shownGroups.length ? (
            shownGroups.map(({ group, done, total, minutes, rows }) => {
              const isFolded = folded.has(group.id);
              return (
                <div key={group.id} className="idea-chrome-outline__group">
                  <button
                    tabIndex={0}
                    type="button"
                    className="idea-chrome-outline__group-head"
                    aria-expanded={!isFolded}
                    data-outline-nav
                    data-color={group.section?.color}
                    onClick={() => toggleGroup(group.id)}
                  >
                    {isFolded ? (
                      <ChevronRightIcon size={13} aria-hidden />
                    ) : (
                      <ChevronDownIcon size={13} aria-hidden />
                    )}
                    <span className="idea-chrome-outline__swatch" aria-hidden />
                    <strong>{group.title}</strong>
                    {group.section?.label ? (
                      <span className="idea-chrome-outline__tag">{group.section.label}</span>
                    ) : null}
                    <small>
                      {done}/{total} done
                      {minutes ? ` · ${minutes} min` : ''}
                    </small>
                  </button>
                  {isFolded ? null : rows.length ? (
                    <ul>
                      {rows.map(({ note, label, minutes: minutesValue, links, metric }) => {
                        const kind = nodeKind(note.kind);
                        const Icon = kind.icon;
                        const linkTotal = links ? links.in + links.out : 0;
                        return (
                          <li key={note.id}>
                            <button
                              tabIndex={0}
                              type="button"
                              className="idea-chrome-outline__row"
                              data-outline-row={note.id}
                              data-outline-nav
                              aria-current={note.id === selectedId ? 'true' : undefined}
                              onClick={() => onReveal(note.id)}
                            >
                              <span className="idea-chrome-outline__kind" title={kind.label}>
                                <Icon size={13} aria-hidden />
                                <span className="sr-only">{kind.label}</span>
                              </span>
                              <span
                                className="idea-chrome-dot"
                                data-status={note.status}
                                title={STATUS_LABEL[note.status]}
                              >
                                <span className="sr-only">{STATUS_LABEL[note.status]}</span>
                              </span>
                              <span className="idea-chrome-outline__title">{label}</span>
                              {note.assignee ? (
                                <span className="idea-chrome-outline__owner">@{note.assignee}</span>
                              ) : null}
                              {metric ? (
                                <span
                                  className="idea-chrome-outline__metric"
                                  title={metric.goal || undefined}
                                >
                                  {metric.text}
                                </span>
                              ) : null}
                              {minutesValue ? (
                                <span className="idea-chrome-outline__meta">
                                  <Clock3Icon size={11} aria-hidden />
                                  {minutesValue} min
                                </span>
                              ) : null}
                              {linkTotal ? (
                                <span
                                  className="idea-chrome-outline__meta"
                                  title={`${links?.in ?? 0} in · ${links?.out ?? 0} out`}
                                >
                                  <SplineIcon size={11} aria-hidden />
                                  {linkTotal}
                                  <span className="sr-only">
                                    {linkTotal === 1 ? ' link' : ' links'}
                                  </span>
                                </span>
                              ) : null}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : (
                    <p className="idea-chrome-outline__empty">No cards yet.</p>
                  )}
                </div>
              );
            })
          ) : (
            <p className="idea-chrome-outline__empty">
              {!board.notes.length
                ? 'The board is empty. Add a card or start from a template.'
                : filter === 'voted'
                  ? 'No cards have votes yet.'
                  : filter === 'all'
                    ? 'No cards on this page.'
                    : `No ${STATUS_LABEL[filter].toLowerCase()} cards.`}
            </p>
          )}
        </div>
      ) : (
        <div
          className="idea-chrome-outline__body"
          role="tabpanel"
          id={`${ids}-panel-markdown`}
          aria-labelledby={`${ids}-tab-markdown`}
        >
          <pre className="idea-chrome-outline__markdown" tabIndex={0}>
            {markdown}
          </pre>
        </div>
      )}
    </section>
  );
}
