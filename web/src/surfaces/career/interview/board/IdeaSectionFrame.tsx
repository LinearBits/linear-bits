import { memo, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ClockIcon,
  LayersIcon,
  LayoutGridIcon,
  PlusIcon,
  ThumbsUpIcon,
} from 'lucide-react';
import { IdeaLayerBadge } from './IdeaLayerBadge';
import type {
  IdeaColor,
  IdeaKind,
  IdeaNote,
  IdeaNotePreset,
  IdeaSection,
} from './ideaBoardDocument';
import { nodeKind } from './ideaNodeKinds';
import type { IdeaNodeEnv } from './ideaNodeTypes';
import {
  DEFAULT_CARD_MINUTES,
  SECTION_COMPACT_WIDTH,
  SECTION_WIDE_WIDTH,
  cardLabel,
  formatMinutes,
  kindCounts,
  plannedMinutes,
  readingOrder,
  sectionMembers,
  sectionProgress,
  sectionStatus,
  topVoted,
} from './ideaSectionActions';
import {
  buildSectionActions as sectionActions,
  sectionCardSize,
  summarizeSectionNote as summarize,
} from './ideaSectionFrameActions';
import {
  DescriptionText,
  SectionDescriptionEditor,
  SectionTagEditor,
  SectionTitleEditor,
} from './IdeaSectionEditors';
import { IdeaSectionTopPanel, type SectionAddKind } from './IdeaSectionTopPanel';
import './idea-node-section.css';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

/** A folded section is just its header (38px + the 1px border). */
export const SECTION_COLLAPSED_H = 40;
/** Controls own their presses; everything else on a frame starts a move. */
const NO_DRAG =
  'button, a, input, textarea, select, [contenteditable="true"], [role="menu"], [role="toolbar"], .nodrag';

const STATUS_WORD = { open: 'not started', working: 'in progress', done: 'all done' } as const;
/** Kinds shown as icons in the header's flow summary before "+N". */
const FLOW_KINDS_SHOWN = 4;

/** Card kinds the "Add card" menu offers, with the same presets as the board's add menus. */
const ADD_KINDS: readonly {
  kind: IdeaKind;
  title: string;
  color?: IdeaColor;
  language?: string;
}[] = [
  { kind: 'idea', title: 'Idea' },
  { kind: 'question', title: 'Question' },
  { kind: 'decision', title: 'Decision' },
  { kind: 'code', title: 'Code solution', color: 'sky', language: 'java' },
  { kind: 'whiteboard', title: 'Sketch board', color: 'lavender' },
  { kind: 'image', title: 'Image', color: 'mint' },
];

type Draft = { id: string; x: number; y: number; width?: number; height?: number };

export const IdeaSectionFrame = memo(function IdeaSectionFrame({
  section,
  board,
  env,
  draft,
  selected,
  grouped = false,
  dragging,
  onSelect,
  onDrag,
  onResize,
  onAddNote,
  onSelectNotes,
  onRunSection,
  members: membersProp,
  stackHeight,
  revision,
}: {
  section: IdeaSection;
  board: IdeaBoardApi;
  /** Board services shared with cards: toolkit bridge, notices, reveal. */
  env: IdeaNodeEnv;
  draft: Draft | undefined;
  selected: boolean;
  /** Part of a multi-selection (⌘A): highlighted, without its own toolbar. */
  grouped?: boolean | undefined;
  dragging: boolean;
  onSelect: (id: string) => void;
  onDrag: (event: PointerEvent<HTMLElement>, id: string, x: number, y: number) => void;
  onResize: (event: PointerEvent<HTMLElement>, section: IdeaSection) => void;
  onAddNote: (section: IdeaSection, preset?: IdeaNotePreset) => void;
  /** Select these cards (multi-selection). */
  onSelectNotes: (ids: string[]) => void;
  /** Run the section's cards in the flow runner; the "Run section" action shows only when set. */
  onRunSection?: ((sectionId: string) => void) | undefined;
  /**
   * The frame's cards, precomputed by the board (one pass for every frame) and
   * stable across drag and pan frames. Read from `board.notes` when absent.
   */
  members?: readonly IdeaNote[] | undefined;
  /** Drawn height while the group's cards are stacked (the board computes the deck). */
  stackHeight?: number | undefined;
  /** Extra key for the derived header data (counts, order, top vote); change it to recompute. */
  revision?: unknown;
}) {
  const [field, setField] = useState<'title' | 'tag' | 'description' | null>(null);
  const frameRef = useRef<HTMLElement>(null);
  const [world, setWorld] = useState<HTMLElement | null>(null);
  const [accent, setAccent] = useState('');
  useEffect(() => {
    const frame = frameRef.current;
    if (!selected || !frame) return;
    setWorld(frame.closest<HTMLElement>('.idea-board__world'));
    // The portalled toolbar sits outside the frame, so it carries the frame's colour.
    setAccent(getComputedStyle(frame).getPropertyValue('--idea-accent').trim());
  }, [selected, section.color]);
  const x = draft?.x ?? section.x;
  const y = draft?.y ?? section.y;
  const width = draft?.width ?? section.width;
  const height = section.collapsed
    ? SECTION_COLLAPSED_H
    : (stackHeight ?? draft?.height ?? section.height);
  const stacked = !!stackHeight && !section.collapsed;
  const name = section.title.trim() || 'Untitled section';
  const label = section.label.trim();
  const description = section.description.trim();
  // Header data only changes with the cards, never with a drag or pan frame.
  const notes = board.notes;
  const members = useMemo(
    () => membersProp ?? sectionMembers(notes, section.id),
    [membersProp, notes, section.id],
  );
  const { ordered, progress, status, top, kinds, planned } = useMemo(() => {
    void revision;
    const inOrder = readingOrder(members, sectionCardSize);
    const counts = sectionProgress(members);
    return {
      ordered: inOrder,
      progress: counts,
      status: sectionStatus(counts),
      top: topVoted(members),
      kinds: kindCounts(inOrder),
      planned: plannedMinutes(members),
    };
  }, [members, revision]);
  const editing = board.canEdit ? field : null;
  const size =
    width < SECTION_COMPACT_WIDTH ? 'compact' : width >= SECTION_WIDE_WIDTH ? 'wide' : undefined;
  const tagShown = !!label || editing === 'tag' || (selected && board.canEdit);

  const startRename = useCallback(() => {
    if (board.canEdit) setField('title');
  }, [board.canEdit]);
  const startTag = useCallback(() => {
    if (board.canEdit) setField('tag');
  }, [board.canEdit]);
  const startDescribe = useCallback(() => {
    if (board.canEdit && !section.collapsed) setField('description');
  }, [board.canEdit, section.collapsed]);
  const stopEditing = (refocus: boolean) => {
    setField(null);
    if (refocus) frameRef.current?.focus();
  };
  const saveTitle = (value: string | null, refocus: boolean) => {
    stopEditing(refocus);
    if (value === null || value === section.title) return;
    board.checkpoint();
    board.updateSection(section.id, { title: value });
  };
  const saveTag = (value: string | null, refocus: boolean) => {
    stopEditing(refocus);
    const next = value?.trim();
    if (next === undefined || next === label) return;
    board.checkpoint();
    board.updateSection(section.id, { label: next });
  };
  const saveDescription = (value: string | null, refocus: boolean) => {
    stopEditing(refocus);
    const next = value?.trim();
    if (next === undefined || next === description) return;
    board.checkpoint();
    board.updateSection(section.id, { description: next });
  };

  const addKinds: SectionAddKind[] = useMemo(
    () =>
      ADD_KINDS.map((item) => {
        const module = nodeKind(item.kind);
        return {
          kind: item.kind,
          label: module.label,
          icon: module.icon,
          run: () =>
            onAddNote(section, {
              kind: item.kind,
              title: item.title,
              ...(item.color ? { color: item.color } : {}),
              ...(item.language ? { language: item.language } : {}),
            }),
        };
      }),
    [section, onAddNote],
  );

  const currentActions = useMemo(
    () =>
      selected
        ? sectionActions({
            section,
            board,
            env,
            members,
            ordered,
            onAddNote,
            onSelectNotes,
            onSelect,
            onRunSection,
            rename: startRename,
            editTag: startTag,
            editDescription: startDescribe,
          })
        : [],
    [
      selected,
      section,
      board,
      env,
      members,
      ordered,
      onAddNote,
      onSelectNotes,
      onSelect,
      onRunSection,
      startRename,
      startTag,
      startDescribe,
    ],
  );

  const toolbar = selected ? (
    <IdeaSectionTopPanel
      section={section}
      board={board}
      actions={currentActions}
      addKinds={addKinds}
    />
  ) : null;

  const kindWords = kinds.map(({ kind, count }) => `${count} ${nodeKind(kind).label}`).join(', ');

  return (
    <section
      ref={frameRef}
      className="idea-board__section idea-section"
      data-section-id={section.id}
      data-color={section.color}
      data-status={progress.total ? status : undefined}
      data-collapsed={section.collapsed || undefined}
      data-stacked={stacked || undefined}
      data-selected={selected || grouped || undefined}
      data-dragging={dragging || undefined}
      data-size={size}
      data-tagged={tagShown || undefined}
      data-board-layer={section.visibility}
      tabIndex={0}
      style={{ transform: `translate(${x}px, ${y}px)`, width, height }}
      aria-label={`Section: ${section.title || 'Untitled'}`}
      onPointerDown={(event) => {
        if ((event.target as HTMLElement).closest(NO_DRAG)) return;
        onDrag(event, section.id, x, y);
      }}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(section.id);
      }}
      onDoubleClick={(event) => {
        const target = event.target as HTMLElement;
        if (target.closest(NO_DRAG)) return;
        event.stopPropagation();
        // Description: edit it. Header: rename. Empty frame: drop a card right here.
        if (target.closest('.idea-section__desc')) startDescribe();
        else if (target.closest('.idea-section__head')) startRename();
        else if (board.canEdit && !section.collapsed)
          onAddNote(section, { kind: 'idea', title: 'Note' });
      }}
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (event.key === 'F2' && board.canEdit) {
          event.preventDefault();
          startRename();
        }
      }}
      onFocus={(event) => {
        if (event.target === event.currentTarget) onSelect(section.id);
      }}
    >
      {selected && !world ? toolbar : null}
      {selected && world
        ? createPortal(
            // Above every card: the group stays behind its cards when selected,
            // so its toolbar rides a world-level anchor the same size and place.
            <div
              className="idea-section-bar-anchor"
              data-tagged={tagShown || undefined}
              style={{
                transform: `translate(${x}px, ${y}px)`,
                width,
                height,
                ...(accent ? { ['--idea-accent' as string]: accent } : {}),
              }}
            >
              {toolbar}
            </div>,
            world,
          )
        : null}
      {editing === 'tag' ? (
        <SectionTagEditor initial={label} onDone={saveTag} />
      ) : label ? (
        board.canEdit ? (
          <button
            tabIndex={0}
            type="button"
            className="idea-section__tag"
            aria-label={`Edit phase tag ${label}`}
            title="Phase tag — click to edit"
            onClick={startTag}
          >
            {label}
          </button>
        ) : (
          <span className="idea-section__tag" title="Phase">
            {label}
          </span>
        )
      ) : board.canEdit ? (
        <button
          tabIndex={0}
          type="button"
          className="idea-section__tag idea-section__tag--add"
          aria-label="Add phase tag"
          title="Add a phase tag (Input data, Coding, Went well…)"
          onClick={startTag}
        >
          <PlusIcon size={10} aria-hidden />
          tag
        </button>
      ) : null}
      <IdeaLayerBadge layer={section.visibility} className="idea-layer-badge--card" />
      <header className="idea-section__head">
        <div className="idea-section__row">
          <button
            tabIndex={!board.canEdit ? -1 : 0}
            type="button"
            className="idea-section__icon idea-board__section-fold"
            aria-label={`${section.collapsed ? 'Expand' : 'Collapse'} section ${section.title}`}
            aria-expanded={!section.collapsed}
            title={section.collapsed ? 'Expand section' : 'Collapse section'}
            disabled={!board.canEdit}
            onClick={(event) => {
              event.stopPropagation();
              board.checkpoint();
              board.updateSection(section.id, { collapsed: !section.collapsed });
            }}
          >
            {section.collapsed ? <ChevronRightIcon size={14} /> : <ChevronDownIcon size={14} />}
          </button>
          {!section.collapsed && (section.stacked || members.length > 1) ? (
            <button
              tabIndex={!board.canEdit ? -1 : 0}
              type="button"
              className="idea-section__icon idea-section__stack-toggle"
              aria-label={
                section.stacked ? `Spread the cards of ${name}` : `Stack the cards of ${name}`
              }
              aria-pressed={!!section.stacked}
              title={section.stacked ? 'Spread cards' : 'Stack cards — every title stays readable'}
              disabled={!board.canEdit}
              onClick={(event) => {
                event.stopPropagation();
                board.checkpoint();
                board.updateSection(section.id, { stacked: !section.stacked });
              }}
            >
              {section.stacked ? <LayoutGridIcon size={13} /> : <LayersIcon size={13} />}
            </button>
          ) : null}
          {editing === 'title' ? (
            <SectionTitleEditor initial={section.title} onDone={saveTitle} />
          ) : (
            <h3
              className="idea-section__title"
              data-empty={!section.title.trim() || undefined}
              title={board.canEdit ? `${name} — double-click to rename` : name}
            >
              {name}
            </h3>
          )}
          {kinds.length ? (
            <span
              className="idea-section__flow"
              role="img"
              aria-label={`Cards by kind: ${kindWords}`}
              title={kindWords}
            >
              {kinds.slice(0, FLOW_KINDS_SHOWN).map(({ kind, count }) => {
                const Icon = nodeKind(kind).icon;
                return (
                  <span key={kind} className="idea-section__flow-item">
                    <Icon size={11} aria-hidden />
                    {count}
                  </span>
                );
              })}
              {kinds.length > FLOW_KINDS_SHOWN ? (
                <span className="idea-section__flow-item">+{kinds.length - FLOW_KINDS_SHOWN}</span>
              ) : null}
            </span>
          ) : null}
          {progress.total ? (
            <span
              className="idea-section__chip idea-section__time"
              title={`Planned time: ${formatMinutes(planned)} (cards without their own minutes count ${DEFAULT_CARD_MINUTES})`}
            >
              <ClockIcon size={10} aria-hidden />
              {`≈ ${formatMinutes(planned)}`}
            </span>
          ) : null}
          {top ? (
            <button
              tabIndex={0}
              type="button"
              className="idea-section__chip idea-section__top"
              aria-label={`Top voted in ${name}: ${cardLabel(top, summarize)}, ${top.votes.length} ${
                top.votes.length === 1 ? 'vote' : 'votes'
              }`}
              title={`Top voted: ${cardLabel(top, summarize)}`}
              onClick={(event) => {
                event.stopPropagation();
                onSelectNotes([top.id]);
                env.reveal(top.id);
              }}
            >
              <ThumbsUpIcon size={10} aria-hidden />
              <span className="idea-section__top-votes">{top.votes.length}</span>
              <span className="idea-section__top-title">{cardLabel(top, summarize)}</span>
            </button>
          ) : null}
          <span
            className="idea-section__chip idea-section__count"
            title={`${progress.total} ${progress.total === 1 ? 'card' : 'cards'} · ${progress.done} done · ${progress.working} in progress`}
          >
            {progress.done ? `${progress.done}/${progress.total}` : progress.total}
          </span>
          {progress.total ? (
            <span
              className="idea-section__status"
              data-status={status}
              role="img"
              aria-label={`Section status: ${STATUS_WORD[status]}`}
              title={STATUS_WORD[status]}
            />
          ) : null}
          <button
            tabIndex={!board.canEdit ? -1 : 0}
            type="button"
            className="idea-section__icon idea-section__add"
            title="Add a card (or double-click the frame)"
            aria-label={`Add note to ${section.title}`}
            disabled={!board.canEdit}
            onClick={(event) => {
              event.stopPropagation();
              onAddNote(section);
            }}
          >
            <PlusIcon size={14} />
          </button>
        </div>
        {section.collapsed ? null : editing === 'description' ? (
          <SectionDescriptionEditor initial={section.description} onDone={saveDescription} />
        ) : description ? (
          <p
            className="idea-section__desc"
            title={board.canEdit ? 'Double-click to edit the description' : undefined}
          >
            <DescriptionText text={description} />
          </p>
        ) : selected && board.canEdit ? (
          <button
            tabIndex={0}
            type="button"
            className="idea-section__desc-add"
            onClick={(event) => {
              event.stopPropagation();
              startDescribe();
            }}
          >
            Add a description
          </button>
        ) : null}
        {progress.total ? (
          <div
            className="idea-section__progress"
            role="progressbar"
            aria-label={`${name} progress`}
            aria-valuemin={0}
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            aria-valuetext={`${progress.done} of ${progress.total} done`}
          >
            <span
              className="idea-section__progress-done"
              style={{ width: `${(progress.done / progress.total) * 100}%` }}
            />
            <span
              className="idea-section__progress-working"
              style={{ width: `${(progress.working / progress.total) * 100}%` }}
            />
          </div>
        ) : null}
      </header>
      {section.collapsed || stacked ? null : (
        <button
          tabIndex={!board.canEdit ? -1 : 0}
          type="button"
          className="idea-board__section-resize nodrag"
          aria-label={`Resize section ${section.title}`}
          disabled={!board.canEdit}
          onPointerDown={(event) => onResize(event, section)}
        />
      )}
    </section>
  );
});
