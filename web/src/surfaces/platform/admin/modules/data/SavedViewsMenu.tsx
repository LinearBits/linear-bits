import { useRef, useState } from 'react';
import { BookmarkIcon, CheckIcon, PencilIcon, Trash2Icon, XIcon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { Popover } from '@admin/shell/overlays';
import { cn } from '@linearbits/shared/ui/cn';
import { MAX_VIEW_NAME, type SavedView } from './savedViews';

const iconBtn =
  'grid size-8 shrink-0 place-items-center rounded-lg text-ink3 transition hover:bg-panel2 hover:text-ink';

function viewSummary(view: SavedView): string {
  const parts: string[] = [];
  if (view.q) parts.push(`“${view.q}”`);
  if (view.filters.length)
    parts.push(`${view.filters.length} filter${view.filters.length === 1 ? '' : 's'}`);
  if (view.sort) parts.push(`${view.sort} ${view.order}`);
  if (view.hiddenCols.length) parts.push(`${view.hiddenCols.length} hidden`);
  if (view.pageSize) parts.push(`${view.pageSize}/page`);
  return parts.join(' · ') || 'Default view';
}

/**
 * The Database explorer's "Views" button: name and save the table's current
 * search, filters, sort, hidden columns and page size, then apply, rename or
 * delete saved views. Storage is per browser and per table.
 */
export function SavedViewsMenu({
  tableLabel,
  views,
  onSave,
  onApply,
  onRename,
  onDelete,
}: {
  tableLabel: string;
  views: SavedView[];
  onSave: (name: string) => void;
  onApply: (view: SavedView) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const close = () => {
    setOpen(false);
    setRenaming(null);
    setConfirmDelete(null);
    buttonRef.current?.focus();
  };

  const nameTaken = (candidate: string, exceptId?: string) =>
    views.some((v) => v.id !== exceptId && v.name.toLowerCase() === candidate.trim().toLowerCase());

  const commitRename = () => {
    if (!renaming) return;
    const clean = renaming.name.trim();
    if (clean && !nameTaken(clean, renaming.id)) onRename(renaming.id, clean);
    setRenaming(null);
  };

  const trimmed = name.trim();
  const overwriting = trimmed !== '' && nameTaken(trimmed);

  return (
    <>
      <button
        tabIndex={0}
        ref={buttonRef}
        type="button"
        className={btnCls}
        onClick={() => (open ? close() : setOpen(true))}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <BookmarkIcon className="h-3.5 w-3.5" aria-hidden="true" /> Views
        {views.length > 0 ? (
          <span className="rounded-full bg-panel2 px-1.5 text-[10px] text-ink3">
            {views.length}
          </span>
        ) : null}
      </button>
      <Popover
        open={open}
        onClose={close}
        anchorRef={buttonRef}
        label="Saved views"
        className="w-[min(22rem,calc(100vw-1rem))] p-2.5"
      >
        <form
          className="flex items-end gap-1.5"
          onSubmit={(event) => {
            event.preventDefault();
            if (!trimmed) return;
            onSave(trimmed);
            setName('');
          }}
        >
          <label className="min-w-0 flex-1">
            <span className={consoleChrome.metaLabel}>Save current view</span>
            <input
              data-popover-autofocus
              className={cn(inputCls, 'mt-1')}
              value={name}
              maxLength={MAX_VIEW_NAME}
              onChange={(event) => setName(event.target.value)}
              placeholder={`e.g. Recent ${tableLabel.toLowerCase()}`}
              aria-label="View name"
            />
          </label>
          <button
            tabIndex={!trimmed ? -1 : 0}
            type="submit"
            className={primaryBtnCls}
            disabled={!trimmed}
          >
            {overwriting ? 'Overwrite' : 'Save'}
          </button>
        </form>
        <p className="mt-1 text-[10px] text-ink3">
          Saves search, filters, sort, hidden columns and page size in this browser.
        </p>

        <div className="mt-2.5 border-t border-edge pt-2">
          {views.length === 0 ? (
            <p className={consoleChrome.empty}>
              No saved views for {tableLabel.toLowerCase()} yet.
            </p>
          ) : (
            <ul className="max-h-72 space-y-0.5 overflow-y-auto" aria-label="Saved views list">
              {views.map((view) => (
                <li key={view.id} className="flex min-h-8 items-center gap-1">
                  {renaming?.id === view.id ? (
                    <form
                      className="flex min-w-0 flex-1 items-center gap-1"
                      onSubmit={(event) => {
                        event.preventDefault();
                        commitRename();
                      }}
                    >
                      <input
                        autoFocus
                        className={cn(inputCls, 'min-w-0 flex-1')}
                        value={renaming.name}
                        maxLength={MAX_VIEW_NAME}
                        aria-label={`Rename ${view.name}`}
                        onChange={(event) => setRenaming({ id: view.id, name: event.target.value })}
                        onKeyDown={(event) => {
                          if (event.key === 'Escape') {
                            event.stopPropagation();
                            setRenaming(null);
                          }
                        }}
                      />
                      <button
                        tabIndex={0}
                        type="submit"
                        className={iconBtn}
                        aria-label="Save name"
                        disabled={!renaming.name.trim() || nameTaken(renaming.name, view.id)}
                      >
                        <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        className={iconBtn}
                        aria-label="Cancel rename"
                        onClick={() => setRenaming(null)}
                      >
                        <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </form>
                  ) : (
                    <>
                      <button
                        tabIndex={0}
                        type="button"
                        className="min-w-0 flex-1 rounded-lg px-2 py-1 text-start transition hover:bg-panel2"
                        onClick={() => {
                          onApply(view);
                          close();
                        }}
                        aria-label={`Apply view ${view.name}`}
                      >
                        <span className="block truncate text-xs font-semibold text-ink">
                          {view.name}
                        </span>
                        <span className="block truncate text-[10px] text-ink3">
                          {viewSummary(view)}
                        </span>
                      </button>
                      {confirmDelete === view.id ? (
                        <>
                          <button
                            tabIndex={0}
                            type="button"
                            className="inline-flex min-h-8 items-center rounded-lg px-2 text-[11px] font-semibold text-bad transition hover:bg-[color:color-mix(in_srgb,var(--bad)_10%,transparent)]"
                            onClick={() => {
                              onDelete(view.id);
                              setConfirmDelete(null);
                            }}
                          >
                            Delete
                          </button>
                          <button
                            tabIndex={0}
                            type="button"
                            className={iconBtn}
                            aria-label="Keep view"
                            onClick={() => setConfirmDelete(null)}
                          >
                            <XIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            tabIndex={0}
                            type="button"
                            className={iconBtn}
                            aria-label={`Rename view ${view.name}`}
                            onClick={() => setRenaming({ id: view.id, name: view.name })}
                          >
                            <PencilIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            tabIndex={0}
                            type="button"
                            className={iconBtn}
                            aria-label={`Delete view ${view.name}`}
                            onClick={() => setConfirmDelete(view.id)}
                          >
                            <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </Popover>
    </>
  );
}
