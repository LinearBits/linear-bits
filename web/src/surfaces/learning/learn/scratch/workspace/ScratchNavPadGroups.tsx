import { isImeComposing } from '@/lib/utils/keyboard';
import type { MutableRefObject } from 'react';
import { ArchiveIcon, ArchiveRestoreIcon, MoreHorizontalIcon, PinIcon, XIcon } from 'lucide-react';
import type { ScratchItem } from '@/store/persistence/multiScratchStore';
import type { ScratchType } from '@/store/persistence/scratchTemplates';
import { DEFAULT_SCRATCH_NOTE_ID } from '../scratchNote';
import { SCRATCH_TYPE_LABEL, ScratchTypeIcon } from './scratchTabs';
import { NavRow, type TypeFilter } from './ScratchNavRow';

interface ScratchNavPadGroupsProps {
  id: string;
  compact: boolean;
  typeFilter: TypeFilter;
  groups: readonly { type: TypeFilter; items: ScratchItem[] }[];
  totalScratches: number;
  workingCount: number;
  columnIds: readonly string[];
  selectedId: string;
  multiPane: boolean;
  editingId: string | null;
  renameSettledRef: MutableRefObject<boolean>;
  contextMenuScratchId: string | undefined;
  tabDomId: (tabId: string) => string;
  tabIndexFor: (tabId: string) => number;
  onOpen: (tabId: string) => void;
  onOpenToSide: (tabId: string) => void;
  onStartRename: (scratchId: string) => void;
  onEndRename: (scratchId: string, refocus: boolean) => void;
  onCommitRename: (scratch: ScratchItem, value: string, refocus: boolean) => void;
  onMovePad: (scratch: ScratchItem, direction: 'up' | 'down') => void;
  onOpenOptions: (scratch: ScratchItem, anchor: HTMLElement, at?: { x: number; y: number }) => void;
  onCloseOptions: (refocus?: boolean) => void;
  onToggleArchived: (scratch: ScratchItem) => void;
  onRemovePad: (scratch: ScratchItem) => void;
}

export function ScratchNavPadGroups({
  id,
  compact,
  typeFilter,
  groups,
  totalScratches,
  workingCount,
  columnIds,
  selectedId,
  multiPane,
  editingId,
  renameSettledRef,
  contextMenuScratchId,
  tabDomId,
  tabIndexFor,
  onOpen,
  onOpenToSide,
  onStartRename,
  onEndRename,
  onCommitRename,
  onMovePad,
  onOpenOptions,
  onCloseOptions,
  onToggleArchived,
  onRemovePad,
}: ScratchNavPadGroupsProps) {
  return (
    <>
      {groups.map((group) => {
        const groupId = `${id}-group-${group.type}`;
        return (
          <div key={group.type} className="scratch-nav__group">
            {typeFilter === 'all' ? (
              <p className="scratch-nav__subheading" id={groupId}>
                {SCRATCH_TYPE_LABEL[group.type as ScratchType]}
              </p>
            ) : null}
            <ul
              className="scratch-nav__list"
              {...(typeFilter === 'all'
                ? { 'aria-labelledby': groupId }
                : { 'aria-label': 'Scratches' })}
            >
              {group.items.map((scratch) => {
                const pane = columnIds.indexOf(scratch.id);
                const deletable = totalScratches > 1 && scratch.id !== DEFAULT_SCRATCH_NOTE_ID;
                // My Notes is the synced pad note; the last working pad stays.
                const archivable =
                  scratch.id !== DEFAULT_SCRATCH_NOTE_ID && (scratch.archived || workingCount > 1);
                const subtitle = scratch.lesson?.lessonTitle ?? scratch.problemTitle;
                return (
                  <NavRow
                    key={scratch.id}
                    domId={tabDomId(scratch.id)}
                    title={
                      compact
                        ? scratch.title
                        : `${scratch.title} — double-click or F2 to rename, right-click for more`
                    }
                    icon={<ScratchTypeIcon type={scratch.type} className="scratch-nav__icon" />}
                    name={scratch.title}
                    editor={
                      editingId === scratch.id ? (
                        <input
                          type="text"
                          autoFocus
                          aria-label={`Rename ${scratch.title}`}
                          defaultValue={scratch.title}
                          className="scratch-nav__rename"
                          onKeyDown={(event) => {
                            event.stopPropagation();
                            if (isImeComposing(event)) return;
                            if (event.key === 'Enter') {
                              onCommitRename(scratch, event.currentTarget.value, true);
                            } else if (event.key === 'Escape') {
                              renameSettledRef.current = true;
                              onEndRename(scratch.id, true);
                            }
                          }}
                          onBlur={(event) =>
                            onCommitRename(scratch, event.currentTarget.value, false)
                          }
                        />
                      ) : undefined
                    }
                    label={
                      <>
                        <span className="scratch-nav__name">{scratch.title}</span>
                        {subtitle && subtitle !== scratch.title ? (
                          <span className="scratch-nav__sub">{subtitle}</span>
                        ) : null}
                      </>
                    }
                    meta={
                      scratch.pinned ? (
                        <PinIcon className="scratch-nav__pin" aria-label="Pinned" />
                      ) : null
                    }
                    pane={pane}
                    selected={scratch.id === selectedId}
                    multiPane={multiPane}
                    tabIndex={tabIndexFor(scratch.id)}
                    onOpen={() => onOpen(scratch.id)}
                    onOpenToSide={() => onOpenToSide(scratch.id)}
                    onDoubleClick={compact ? undefined : () => onStartRename(scratch.id)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      onOpenOptions(scratch, event.currentTarget as HTMLElement, {
                        x: event.clientX,
                        y: event.clientY,
                      });
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'F2') {
                        event.preventDefault();
                        onStartRename(scratch.id);
                      } else if (
                        event.key === 'ContextMenu' ||
                        (event.shiftKey && event.key === 'F10')
                      ) {
                        event.preventDefault();
                        onOpenOptions(scratch, event.currentTarget);
                      } else if (
                        event.altKey &&
                        (event.key === 'ArrowUp' || event.key === 'ArrowDown')
                      ) {
                        event.preventDefault();
                        onMovePad(scratch, event.key === 'ArrowUp' ? 'up' : 'down');
                      }
                    }}
                    actions={
                      <>
                        <button
                          type="button"
                          className="scratch-nav__action"
                          aria-label={`Options for ${scratch.title}`}
                          aria-haspopup="menu"
                          aria-expanded={contextMenuScratchId === scratch.id}
                          title="More"
                          tabIndex={tabIndexFor(scratch.id)}
                          onClick={(event) => {
                            if (contextMenuScratchId === scratch.id) onCloseOptions(false);
                            else onOpenOptions(scratch, event.currentTarget);
                          }}
                        >
                          <MoreHorizontalIcon aria-hidden="true" />
                        </button>
                        {archivable ? (
                          <button
                            type="button"
                            className="scratch-nav__action"
                            aria-label={`${scratch.archived ? 'Restore' : 'Archive'} ${scratch.title}`}
                            title={
                              scratch.archived
                                ? 'Restore from the archive'
                                : 'Archive for reference'
                            }
                            tabIndex={tabIndexFor(scratch.id)}
                            onClick={() => onToggleArchived(scratch)}
                            data-testid={`archive-scratch-${scratch.id}`}
                          >
                            {scratch.archived ? (
                              <ArchiveRestoreIcon aria-hidden="true" />
                            ) : (
                              <ArchiveIcon aria-hidden="true" />
                            )}
                          </button>
                        ) : null}
                        {deletable ? (
                          <button
                            type="button"
                            className="scratch-nav__action scratch-nav__action--danger"
                            aria-label={`Delete ${scratch.title}`}
                            title="Delete scratch"
                            tabIndex={tabIndexFor(scratch.id)}
                            onClick={() => void onRemovePad(scratch)}
                          >
                            <XIcon aria-hidden="true" />
                          </button>
                        ) : null}
                      </>
                    }
                  />
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}
