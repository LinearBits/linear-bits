import type { KeyboardEvent, RefObject } from 'react';
import { ChevronDownIcon, ChevronRightIcon, Clock3Icon, SplineIcon } from 'lucide-react';
import type { IdeaNote, IdeaSection, IdeaStatus } from './ideaBoardDocument';
import { nodeKind } from './ideaNodeKinds';

export const OUTLINE_STATUS_LABEL: Record<IdeaStatus, string> = {
  open: 'Open',
  working: 'Working',
  done: 'Done',
};

export interface OutlineGroup {
  id: string;
  section: IdeaSection | null;
  title: string;
  notes: IdeaNote[];
}

export interface OutlineRow {
  note: IdeaNote;
  label: string;
  minutes: number;
  links: { in: number; out: number } | undefined;
  metric: { text: string; goal: string } | undefined;
}

export interface ShownOutlineGroup {
  group: OutlineGroup;
  done: number;
  total: number;
  minutes: number;
  rows: OutlineRow[];
}

export function IdeaBoardOutlineBody({
  listRef,
  ids,
  shownGroups,
  folded,
  selectedId,
  noteCount,
  filter,
  onToggleGroup,
  onReveal,
  onMoveFocus,
}: {
  listRef: RefObject<HTMLDivElement | null>;
  ids: string;
  shownGroups: ShownOutlineGroup[];
  folded: ReadonlySet<string>;
  selectedId: string | null;
  noteCount: number;
  filter: 'all' | IdeaStatus | 'voted';
  onToggleGroup: (id: string) => void;
  onReveal: (id: string) => void;
  onMoveFocus: (event: KeyboardEvent<HTMLDivElement>) => void;
}) {
  return (
    <div
      ref={listRef}
      className="idea-chrome-outline__body"
      role="tabpanel"
      id={`${ids}-panel-outline`}
      aria-labelledby={`${ids}-tab-outline`}
      onKeyDown={onMoveFocus}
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
                onClick={() => onToggleGroup(group.id)}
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
                            title={OUTLINE_STATUS_LABEL[note.status]}
                          >
                            <span className="sr-only">{OUTLINE_STATUS_LABEL[note.status]}</span>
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
          {!noteCount
            ? 'The board is empty. Add a card or start from a template.'
            : filter === 'voted'
              ? 'No cards have votes yet.'
              : filter === 'all'
                ? 'No cards on this page.'
                : `No ${OUTLINE_STATUS_LABEL[filter].toLowerCase()} cards.`}
        </p>
      )}
    </div>
  );
}
