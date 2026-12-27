import { lazy, useEffect, useId, useRef, type ComponentType } from 'react';
import { createPortal } from 'react-dom';
import { XIcon } from 'lucide-react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { canAccessExtension } from '@/lib/extensions/access';
import {
  getExtensionModuleAccess,
  getExtensionStudioActions,
  isExtensionEnabled,
  type ExtensionStudioSurface,
  type OwnedStudioAction,
} from '@/lib/extensions/contributions';
import { closeOverlay, openOverlay, useOverlayParam } from '@/lib/navigation/overlayRoute';
import { useBackdropDismiss } from '@/lib/utils/useBackdropDismiss';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { ExtensionFrame, useExtensionHostServices } from './ExtensionFrame';

const EXTENSION_STUDIO_ACTIONS_TOKEN = createRuntimeToken<Map<string, ComponentType>>(
  'shell/extensionStudioActions',
);

function actionComponent(runtime: AppRuntime, { action }: OwnedStudioAction): ComponentType {
  const lazyActions = runtime.get(EXTENSION_STUDIO_ACTIONS_TOKEN, () => new Map());
  let cached = lazyActions.get(action.id);
  if (!cached) {
    cached = lazy(action.load);
    lazyActions.set(action.id, cached);
  }
  return cached;
}

/**
 * Renders extension-contributed masthead action chips for the Problem or Lesson
 * Studio, opening the chosen extension view in an error-isolated URL-backed drawer
 * (`?extdrawer=<id>`) so browser Back closes it before leaving the page.
 */
export function ExtensionStudioActions({ surface }: { surface: ExtensionStudioSurface }) {
  const runtime = useAppRuntime();
  const services = useExtensionHostServices();
  const activeId = useOverlayParam('extdrawer');
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const titleId = useId();

  const available = getExtensionStudioActions(surface).filter(({ owner, action }) => {
    if (!isExtensionEnabled(owner, action.flag, services)) return false;
    if (!canAccessExtension([getExtensionModuleAccess(owner), action.access], services.viewer)) {
      return false;
    }
    return true;
  });

  const active = available.find(({ action }) => action.id === activeId) ?? null;

  useEffect(() => {
    if (activeId && !active && getExtensionStudioActions().some((a) => a.action.id === activeId)) {
      // Only clear when no surface can render it (e.g. flag turned off or signed out).
      const globallyAvailable = getExtensionStudioActions().some(({ owner, action }) => {
        if (action.id !== activeId) return false;
        if (!isExtensionEnabled(owner, action.flag, services)) return false;
        if (
          !canAccessExtension([getExtensionModuleAccess(owner), action.access], services.viewer)
        ) {
          return false;
        }
        return true;
      });
      if (!globallyAvailable) closeOverlay('extdrawer');
    }
  }, [active, activeId, services]);

  useFocusTrap(Boolean(active), drawerRef, {
    onEscape: () => {
      closeOverlay('extdrawer');
    },
  });

  const backdrop = useBackdropDismiss<HTMLDivElement>(() => closeOverlay('extdrawer'));

  if (!available.length) return null;

  const ActiveComponent = active ? actionComponent(runtime, active) : null;

  return (
    <>
      {available.map(({ action }) => {
        const Icon = action.icon;
        const isOpen = active?.action.id === action.id;
        return (
          <button
            tabIndex={0}
            key={action.id}
            type="button"
            aria-expanded={isOpen}
            onClick={() => {
              if (isOpen) closeOverlay('extdrawer');
              else openOverlay('extdrawer', action.id);
            }}
            className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg border border-edge bg-panel2/80 px-2 text-xs font-medium text-ink transition-colors hover:border-accent/50 hover:text-accent"
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{action.label}</span>
          </button>
        );
      })}

      {active && ActiveComponent && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed inset-0 z-[75] flex justify-end bg-bg/60 backdrop-blur-sm"
              {...backdrop}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
            >
              <div
                ref={drawerRef}
                onClick={(event) => event.stopPropagation()}
                className="flex h-full w-full max-w-md flex-col border-l border-edge bg-panel text-ink shadow-2xl"
              >
                <header className="flex items-center justify-between gap-2 border-b border-edge px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[length:var(--fs-tight,11px)] font-semibold uppercase tracking-wider text-ink3">
                      Extension · {active.owner}
                    </p>
                    <h2 id={titleId} className="truncate text-sm font-semibold text-ink">
                      {active.action.title ?? active.action.label}
                    </h2>
                  </div>
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label="Close extension panel"
                    onClick={() => closeOverlay('extdrawer')}
                    className="grid h-8 w-8 place-items-center rounded-lg border border-edge bg-bg text-ink3 hover:text-ink"
                  >
                    <XIcon className="h-4 w-4" aria-hidden="true" />
                  </button>
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto p-4">
                  <ExtensionFrame
                    extensionId={active.owner}
                    label={active.action.title ?? active.action.label}
                  >
                    <ActiveComponent />
                  </ExtensionFrame>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
