import { createElement, type ComponentType, type ReactNode } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { PanelNodeBodyProps } from './panelNodeBodyTypes';
import { PanelBodyErrorBoundary } from './panelBodyErrorBoundary';
import { reportCrash } from '@/lib/telemetry/crashReporter';

export type { PanelNodeBodyProps } from './panelNodeBodyTypes';

export type PanelNodeBodyRenderer = ComponentType<PanelNodeBodyProps>;

interface PanelNodeRegistryState {
  renderer: PanelNodeBodyRenderer | null;
}

const PANEL_NODE_REGISTRY_TOKEN =
  createRuntimeToken<PanelNodeRegistryState>('core/panelNodeRegistry');

function registryState(runtime: AppRuntime): PanelNodeRegistryState {
  return runtime.get(PANEL_NODE_REGISTRY_TOKEN, () => ({ renderer: null }));
}

export function registerPanelNodeBodyRenderer(
  r: PanelNodeBodyRenderer,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  registryState(runtime).renderer = r;
}

export function PanelNodeBodySlot(props: PanelNodeBodyProps): ReactNode {
  const runtime = useAppRuntime();
  const renderer = registryState(runtime).renderer;
  if (!renderer) {
    if (import.meta.env.DEV) throw new Error('PanelNodeBody renderer not registered');
    // Prod: don't crash the app, but surface the wiring bug rather than render a
    // silent blank node (the DEV throw above already flags it loudly).
    const error = new Error('PanelNodeBody renderer not registered — panel body will not render');
    console.error(error.message);
    reportCrash(error, { where: 'panel-renderer-registry' });
    return createElement(
      'div',
      {
        className: 'grid h-full place-items-center p-4 text-center text-sm text-ink2',
        role: 'alert',
      },
      'This panel failed to load. Reopen it to retry.',
    );
  }
  return createElement(
    PanelBodyErrorBoundary,
    { resetKey: props.id },
    createElement(renderer, props),
  );
}
