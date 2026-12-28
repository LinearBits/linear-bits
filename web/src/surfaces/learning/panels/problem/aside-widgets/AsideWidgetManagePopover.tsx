import { useCallback, useId, useMemo, useState, type CSSProperties, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { EyeIcon, EyeOffIcon, GripVerticalIcon } from 'lucide-react';
import { useAnchoredPopover } from '@linearbits/shared/ui/useAnchoredPopover';
import { reorderIds } from '@/lib/dnd';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { chromeText } from '@/shell/chromeUi';
import type { AsideWidget } from './types';

function ManageRow({
  widget,
  hidden,
  selected,
  onSelect,
  onToggleHidden,
}: {
  widget: AsideWidget;
  hidden: boolean;
  selected: boolean;
  onSelect: () => void;
  onToggleHidden: () => void;
}) {
  const Icon = widget.icon;
  const pinned = Boolean(widget.pinned);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: widget.id,
    disabled: pinned,
  });
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.55 : undefined,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'nodrag nopan aside-widget-manage__row group',
        selected && 'aside-widget-manage__row--selected',
        hidden && 'aside-widget-manage__row--hidden',
        pinned && 'aside-widget-manage__row--pinned',
        isDragging && 'z-10',
      )}
    >
      {pinned ? (
        <Tooltip label="Always visible at the bottom">
          <span className="aside-widget-manage__grip aside-widget-manage__grip--static" aria-hidden>
            <GripVerticalIcon className="h-3.5 w-3.5 text-ink3 opacity-25" aria-hidden />
          </span>
        </Tooltip>
      ) : (
        <button
          type="button"
          className="aside-widget-manage__grip nowheel nodrag"
          aria-label={`Reorder ${widget.title}`}
          {...attributes}
          tabIndex={attributes.tabIndex ?? 0}
          {...listeners}
        >
          <GripVerticalIcon
            className="h-3.5 w-3.5 text-ink3 opacity-40 group-hover:opacity-80"
            aria-hidden
          />
        </button>
      )}
      <button
        tabIndex={0}
        type="button"
        className="aside-widget-manage__select nowheel nodrag"
        aria-label={`Show ${widget.title} preview`}
        aria-pressed={selected}
        onClick={onSelect}
      >
        <span className="aside-widget-manage__thumb" aria-hidden>
          <Icon className="h-3.5 w-3.5" />
        </span>
        <span className={cn('aside-widget-manage__label truncate', chromeText.sm)}>
          {widget.title}
        </span>
      </button>
      {pinned ? (
        <span
          className="aside-widget-manage__toggle aside-widget-manage__toggle--pinned"
          aria-label={`${widget.title} always visible`}
        >
          <EyeIcon className="h-3.5 w-3.5" aria-hidden />
        </span>
      ) : (
        <button
          tabIndex={0}
          type="button"
          className="aside-widget-manage__toggle nowheel nodrag"
          aria-label={hidden ? `Show ${widget.title}` : `Hide ${widget.title}`}
          aria-pressed={!hidden}
          onClick={onToggleHidden}
        >
          {hidden ? (
            <EyeOffIcon className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <EyeIcon className="h-3.5 w-3.5" aria-hidden />
          )}
        </button>
      )}
    </div>
  );
}

export function AsideWidgetManagePopover({
  open,
  panelId: panelIdProp,
  onOpenChange,
  anchorRef,
  ordered,
  hiddenIds,
  onReorder,
  onToggleHidden,
  onRestoreAndFocus,
}: {
  open: boolean;
  panelId?: string;
  onOpenChange: (open: boolean) => void;
  anchorRef: RefObject<HTMLElement | null>;
  ordered: readonly AsideWidget[];
  hiddenIds: readonly string[];
  onReorder: (order: string[]) => void;
  onToggleHidden: (id: string) => void;
  onRestoreAndFocus: (id: string) => void;
}) {
  const generatedPanelId = useId();
  const panelId = panelIdProp ?? generatedPanelId;
  const hiddenSet = useMemo(() => new Set(hiddenIds), [hiddenIds]);
  const [previewId, setPreviewId] = useState<string | null>(null);

  const previewWidget = useMemo(() => {
    const preferred =
      (previewId && ordered.find((widget) => widget.id === previewId)) ||
      ordered.find((widget) => hiddenSet.has(widget.id)) ||
      ordered[0];
    return preferred ?? null;
  }, [hiddenSet, ordered, previewId]);

  const itemIds = useMemo(() => ordered.map((widget) => widget.id), [ordered]);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      onReorder(reorderIds(itemIds, event));
    },
    [itemIds, onReorder],
  );

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: () => onOpenChange(false),
    align: 'right',
    placement: 'above',
    anchorRef,
    gap: 6,
    panelWidth: 280,
  });
  useFocusTrap(open && pos !== null, panelRef, {
    onEscape: () => onOpenChange(false),
    restoreFocusRef: anchorRef,
  });

  if (!open || typeof document === 'undefined') return null;

  const Preview = previewWidget?.Preview;

  return createPortal(
    <div
      ref={panelRef}
      id={panelId}
      role="dialog"
      aria-label="Manage aside widgets"
      style={panelStyle}
      className={cn(
        'aside-widget-manage nodrag nowheel fixed z-[80]',
        !pos && 'invisible',
        pos && 'aside-widget-manage--visible',
      )}
    >
      <div className="aside-widget-manage__header">
        <span className={cn(chromeText.sm, 'font-semibold text-ink')}>Widgets</span>
        <span className={cn(chromeText.xs, 'text-ink3')}>Drag to reorder · eye to show/hide</span>
      </div>

      {ordered.length === 0 ? (
        <p className={cn('aside-widget-manage__empty', chromeText.sm, 'text-ink3')}>
          No widgets available for this problem.
        </p>
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={itemIds} strategy={verticalListSortingStrategy}>
            <div className="aside-widget-manage__list">
              {ordered.map((widget) => {
                const hidden = hiddenSet.has(widget.id);
                return (
                  <ManageRow
                    key={widget.id}
                    widget={widget}
                    hidden={hidden}
                    selected={previewWidget?.id === widget.id}
                    onSelect={() => {
                      setPreviewId(widget.id);
                      onRestoreAndFocus(widget.id);
                    }}
                    onToggleHidden={() => {
                      if (hidden) onRestoreAndFocus(widget.id);
                      else onToggleHidden(widget.id);
                    }}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {Preview ? (
        <div className="aside-widget-manage__preview" aria-live="polite">
          <Preview />
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
