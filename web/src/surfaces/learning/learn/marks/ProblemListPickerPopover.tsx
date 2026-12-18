import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ListPlus, Plus, X } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { useSyncedStudyLists } from '@/hooks/useStudyListsSync';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { cn } from '@/lib/utils/cn';
import { createScrollMovementGuard } from '@/lib/utils/scrollDidMove';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import {
  createStudyList,
  STUDY_LIST_COLORS,
  toggleStudyListItem,
  type StudyListColor,
} from '@/store/persistence/studyLists';
import { problemMastheadLabeledToolClasses } from './problemMastheadLabeledTool';
import './problem-marks.css';

export type ProblemListPickerVariant = 'row' | 'tool' | 'masthead';

/**
 * LeetCode-style "+ Add to List" popover allowing learners to organize any
 * problem into one or more personal custom lists — or create a new list inline
 * in a single click. Free for Guest (browser storage) and signed-in accounts
 * (synced via `/api/learning/lists`).
 */
export function ProblemListPickerPopover({
  itemId,
  variant = 'row',
  className,
}: {
  itemId: string;
  variant?: ProblemListPickerVariant;
  className?: string;
}) {
  const canonical = canonicalItemId(itemId);
  const { lists } = useSyncedStudyLists();
  const [open, setOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newColor, setNewColor] = useState<StudyListColor>('blue');
  const [busy, setBusy] = useState(false);
  const [position, setPosition] = useState({ left: 12, top: 12 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();

  const memberListIds = useMemo(() => {
    const set = new Set<string>();
    for (const list of lists) {
      if (list.itemIds.includes(canonical)) set.add(list.id);
    }
    return set;
  }, [canonical, lists]);

  const inCount = memberListIds.size;
  const close = useCallback(() => setOpen(false), []);

  useLayoutEffect(() => {
    if (!open) return;
    const anchor = triggerRef.current?.getBoundingClientRect();
    const panel = panelRef.current?.getBoundingClientRect();
    if (!anchor || !panel) return;
    const left = Math.max(
      12,
      Math.min(anchor.right - panel.width, window.innerWidth - panel.width - 12),
    );
    const preferBelow = anchor.bottom + 8 + panel.height <= window.innerHeight - 12;
    const top = preferBelow ? anchor.bottom + 6 : Math.max(12, anchor.top - panel.height - 6);
    setPosition({ left, top });
  }, [open, lists.length]);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) close();
    };
    const scrollMoved = createScrollMovementGuard([triggerRef.current, panelRef.current]);
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      if (scrollMoved(event)) close();
    };
    window.addEventListener('pointerdown', onOutside);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', close, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onOutside);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [close, open]);

  useFocusTrap(open, panelRef, { onEscape: close, restoreFocusRef: triggerRef });

  const handleCreate = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    try {
      await createStudyList({ title: trimmed, color: newColor, itemIds: [canonical] });
      setNewTitle('');
    } finally {
      setBusy(false);
    }
  };

  const label =
    inCount > 0
      ? `In ${inCount} ${inCount === 1 ? 'list' : 'lists'} — manage lists`
      : 'Add to custom list';

  const triggerClass =
    variant === 'masthead'
      ? problemMastheadLabeledToolClasses(inCount > 0)
      : variant === 'tool'
        ? cn('pmk-tool', inCount > 0 && 'pmk-tool--on')
        : cn('pmk-row', inCount > 0 && 'pmk-row--on');

  const trigger = (
    <button
      ref={triggerRef}
      type="button"
      className={cn(triggerClass, 'nodrag nowheel', className)}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      data-testid={`add-to-list-${canonical}`}
      onClick={(event: MouseEvent) => {
        event.stopPropagation();
        setOpen((prev) => !prev);
      }}
    >
      <ListPlus aria-hidden="true" />
      {variant === 'masthead' ? (
        <span className="orb-tool__caption">{inCount > 0 ? `Lists (${inCount})` : 'List'}</span>
      ) : null}
    </button>
  );

  return (
    <>
      <Tooltip label={label} side="bottom" className="shrink-0">
        {trigger}
      </Tooltip>
      {open &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-labelledby={titleId}
            className="fixed z-50 w-72 rounded-xl border border-edge bg-panel p-3 text-ink shadow-xl"
            style={position}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2
                id={titleId}
                className="m-0 text-xs font-semibold uppercase tracking-wider text-ink3"
              >
                Save to study list
              </h2>
              <button
                type="button"
                onClick={close}
                aria-label="Close list picker"
                className="rounded p-1 text-ink3 transition hover:bg-panel2 hover:text-ink"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {lists.length > 0 ? (
              <ul className="mb-2.5 max-h-48 space-y-1 overflow-y-auto pr-0.5">
                {lists.map((list) => {
                  const checked = memberListIds.has(list.id);
                  const dot = STUDY_LIST_COLORS.find((c) => c.id === list.color)?.dot ?? '#3b82f6';
                  return (
                    <li key={list.id}>
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={checked}
                        onClick={() => void toggleStudyListItem(list.id, canonical, 'toggle')}
                        className={cn(
                          'flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition',
                          checked
                            ? 'bg-accent/12 font-medium text-ink'
                            : 'text-ink2 hover:bg-panel2 hover:text-ink',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-4 w-4 shrink-0 items-center justify-center rounded border transition',
                            checked
                              ? 'border-accent bg-accent text-accent-contrast'
                              : 'border-edge bg-studio',
                          )}
                        >
                          {checked ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                        </span>
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: dot }}
                          aria-hidden="true"
                        />
                        <span className="min-w-0 flex-1 truncate">{list.title}</span>
                        <span className="font-mono text-[11px] tabular-nums text-ink3">
                          {list.itemIds.length}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="mb-2.5 rounded-lg border border-dashed border-edge px-2.5 py-2 text-xs text-ink3">
                No custom lists yet. Create one below to organize problems for revision or target
                loops.
              </p>
            )}

            <form
              onSubmit={(e) => void handleCreate(e)}
              className="space-y-2 border-t border-edge pt-2.5"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  maxLength={80}
                  placeholder="New list name (e.g. Blind Spots)"
                  aria-label="New study list name"
                  className="min-w-0 flex-1 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5 text-xs text-ink outline-none placeholder:text-ink3 focus:border-accent"
                />
                <button
                  type="submit"
                  disabled={!newTitle.trim() || busy}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-xs font-semibold text-accent-contrast transition hover:opacity-90 disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add
                </button>
              </div>
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="List color">
                {STUDY_LIST_COLORS.map((swatch) => (
                  <button
                    key={swatch.id}
                    type="button"
                    role="radio"
                    aria-checked={newColor === swatch.id}
                    aria-label={swatch.label}
                    onClick={() => setNewColor(swatch.id)}
                    className={cn(
                      'h-4 w-4 rounded-full transition',
                      newColor === swatch.id &&
                        'ring-2 ring-accent ring-offset-1 ring-offset-panel',
                    )}
                    style={{ backgroundColor: swatch.dot }}
                  />
                ))}
              </div>
            </form>
          </div>,
          document.body,
        )}
    </>
  );
}
