import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useAsideWidgetPrefs } from './asideWidgetPrefs';
import { AsideWidgetManagePopover } from './AsideWidgetManagePopover';
import { AsideWidgetTransport } from './AsideWidgetTransport';
import { resolveAsideWidgets } from './resolveAsideWidgets';
import type { AsideWidget } from './types';
import { MEMORY_SCENE_WIDGET_ID, SAMPLE_CODE_WIDGET_ID } from './widgetIds';

/** Height-fill mode for the notebook leaf. Mixed stacks stay content-sized. */
export function asideStackMode(
  visibleIds: readonly string[],
): 'scene-code' | 'scene' | 'code' | 'mixed' {
  if (
    visibleIds.length === 2 &&
    visibleIds.includes(MEMORY_SCENE_WIDGET_ID) &&
    visibleIds.includes(SAMPLE_CODE_WIDGET_ID)
  ) {
    return 'scene-code';
  }
  if (visibleIds.length === 1 && visibleIds[0] === MEMORY_SCENE_WIDGET_ID) return 'scene';
  if (visibleIds.length === 1 && visibleIds[0] === SAMPLE_CODE_WIDGET_ID) return 'code';
  return 'mixed';
}

/** After hiding `id`, pick the nearest remaining widget (same index, else previous). */
export function nextActiveAfterHide(
  visibleIds: readonly string[],
  hiddenId: string,
): string | null {
  const index = visibleIds.indexOf(hiddenId);
  const remaining = visibleIds.filter((id) => id !== hiddenId);
  if (remaining.length === 0) return null;
  if (index < 0) return remaining[0] ?? null;
  return remaining[Math.min(index, remaining.length - 1)] ?? null;
}

/** Reorder available ids without moving unavailable saved ids from their slots. */
export function mergeReorderWithSavedOrder(
  nextAvailableOrder: readonly string[],
  savedOrder: readonly string[],
): string[] {
  const available = new Set(nextAvailableOrder);
  const reordered = [...nextAvailableOrder];
  const merged = savedOrder.map((id) => (available.has(id) ? reordered.shift()! : id));
  return [...merged, ...reordered];
}

function AsideWidgetSlot({ widget }: { widget: AsideWidget }) {
  return (
    <section
      className={cn('aside-widget-deck__slot', widget.pinned && 'aside-widget-deck__slot--pinned')}
      aria-label={widget.title}
      data-widget-id={widget.id}
    >
      <div className="aside-widget-deck__body">{widget.body}</div>
    </section>
  );
}

export function AsideWidgetDeck({ widgets }: { widgets: readonly AsideWidget[] }) {
  const [prefs, setPrefs] = useAsideWidgetPrefs();
  const { ordered, visible, pinned, hidden } = useMemo(
    () => resolveAsideWidgets(widgets, prefs),
    [prefs, widgets],
  );

  const [manageOpen, setManageOpen] = useState(false);
  const manageTriggerRef = useRef<HTMLButtonElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const managePanelId = useId();

  const scrollToWidget = useCallback((id: string) => {
    const root = pageRef.current;
    if (!root) return;
    const target = root.querySelector<HTMLElement>(`[data-widget-id="${CSS.escape(id)}"]`);
    target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);

  // Write back the saved list, not `hidden`: that one is clamped to this
  // problem's widgets, and saving it unhid every widget this problem lacks.
  const hideWidget = useCallback(
    (id: string) => {
      if (pinned.some((widget) => widget.id === id)) return;
      if (!hidden.includes(id)) {
        setPrefs({ hidden: [...prefs.hidden.filter((entry) => entry !== id), id] });
      }
    },
    [hidden, pinned, prefs.hidden, setPrefs],
  );

  const restoreAndFocus = useCallback(
    (id: string) => {
      if (hidden.includes(id)) {
        setPrefs({ hidden: prefs.hidden.filter((entry) => entry !== id) });
      }
      requestAnimationFrame(() => scrollToWidget(id));
    },
    [hidden, prefs.hidden, scrollToWidget, setPrefs],
  );

  const toggleHidden = useCallback(
    (id: string) => {
      if (pinned.some((widget) => widget.id === id)) return;
      if (hidden.includes(id)) {
        restoreAndFocus(id);
        return;
      }
      hideWidget(id);
    },
    [hidden, hideWidget, pinned, restoreAndFocus],
  );

  const reorder = useCallback(
    (nextOrder: string[]) => {
      setPrefs({ order: mergeReorderWithSavedOrder(nextOrder, prefs.order) });
    },
    [prefs.order, setPrefs],
  );

  const emptyCopy =
    widgets.length === 0
      ? 'No explanation widgets for this problem.'
      : pinned.length > 0
        ? 'Other widgets are hidden.'
        : 'All widgets are hidden.';

  const showManage = widgets.some((widget) => !widget.pinned);
  const stack = asideStackMode(visible.map((widget) => widget.id));

  return (
    <div className="aside-widget-deck flex h-full min-h-0 w-full flex-col overflow-hidden">
      {visible.length > 0 ? (
        <div
          ref={pageRef}
          className="aside-widget-deck__page aside-widget-deck__stack nowheel min-h-0 flex-1"
          data-aside-stack={stack}
          role="region"
          aria-label="Aside widgets"
        >
          {visible.map((widget) => (
            <AsideWidgetSlot key={widget.id} widget={widget} />
          ))}
        </div>
      ) : (
        <div className="aside-widget-deck__empty min-h-0 flex-1">
          <p className={cn(chromeText.sm, 'text-ink3')}>{emptyCopy}</p>
          {showManage ? (
            <button
              tabIndex={0}
              type="button"
              className="aside-widget-deck__empty-cta nowheel nodrag"
              onClick={() => setManageOpen(true)}
            >
              Show widgets
            </button>
          ) : null}
        </div>
      )}

      {pinned.length > 0 ? (
        <div className="aside-widget-deck__pinned nowheel" aria-label="Pinned aside widgets">
          {pinned.map((widget) => (
            <AsideWidgetSlot key={widget.id} widget={widget} />
          ))}
        </div>
      ) : null}

      {showManage ? (
        <div className="aside-widget-deck__toolbar">
          <AsideWidgetTransport
            manageOpen={manageOpen}
            managePanelId={managePanelId}
            manageTriggerRef={manageTriggerRef}
            onToggleManage={() => setManageOpen((open) => !open)}
          />
        </div>
      ) : null}

      <AsideWidgetManagePopover
        open={manageOpen}
        panelId={managePanelId}
        onOpenChange={setManageOpen}
        anchorRef={manageTriggerRef}
        ordered={ordered}
        hiddenIds={hidden}
        onReorder={reorder}
        onToggleHidden={toggleHidden}
        onRestoreAndFocus={restoreAndFocus}
      />
    </div>
  );
}
