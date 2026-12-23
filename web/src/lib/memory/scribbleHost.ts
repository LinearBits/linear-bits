import type { ComponentType, Context, ReactNode } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

export type ScribbleTone =
  'pink' | 'blue' | 'orange' | 'green' | 'purple' | 'teal' | 'yellow' | 'red';

export interface ScribbleStep {
  id: string;
  /** Short name on the step trail. */
  label: string;
  tone: ScribbleTone;
  View: ComponentType;
}

/** One of a problem's solutions, as the dialog's method picker lists it. */
export interface ScribbleMethod {
  /** Absent for the reference solution. */
  approachId?: string;
  label: string;
}

export interface ScribbleExplainer {
  itemId: string;
  /** Banner words; alternate words take the two banner inks. */
  title: string;
  kicker: string;
  steps: readonly ScribbleStep[];
  /** The alternate solution this explainer teaches; absent for the reference. */
  method?: string;
  /** On the reference explainer: every solution with doodles, reference first. */
  methods?: readonly ScribbleMethod[];
}

export interface ScribbleExplainersModule {
  hasScribbleExplainer: (itemId: string) => boolean;
  loadScribbleExplainer: (
    itemId: string,
    method?: string,
    runtime?: AppRuntime,
  ) => Promise<ScribbleExplainer>;
}

interface ScribbleStepLayoutProps {
  title: string;
  scene: ReactNode;
  note?: ReactNode;
  controls?: ReactNode;
  children: ReactNode;
}

interface ScribbleMethodPickerProps {
  methods: readonly ScribbleMethod[];
  current: string | undefined;
  pending: string | null | undefined;
  onPick: (approachId: string | undefined) => void;
  className?: string;
}

export interface ScribbleLayoutModule {
  ScribbleStepContext: Context<{ index: number; total: number }>;
  ScribbleStepLayout: ComponentType<ScribbleStepLayoutProps>;
  MethodPicker: ComponentType<ScribbleMethodPickerProps>;
}

interface ScribbleHostState {
  loadRegistryFn: (() => Promise<ScribbleExplainersModule>) | null;
  loadLayoutFn: (() => Promise<ScribbleLayoutModule>) | null;
}

const SCRIBBLE_HOST_TOKEN = createRuntimeToken<ScribbleHostState>('lib/memory/scribbleHost');

function hostState(runtime: AppRuntime): ScribbleHostState {
  return runtime.get(SCRIBBLE_HOST_TOKEN, () => ({
    loadRegistryFn: null,
    loadLayoutFn: null,
  }));
}

/** Registered once by the shell at boot so canvas doodle cards never import `learn/studio`. */
export function registerScribbleHost(
  loaders: {
    loadRegistry?: () => Promise<ScribbleExplainersModule>;
    loadLayout?: () => Promise<ScribbleLayoutModule>;
  },
  runtime: AppRuntime = currentAppRuntime(),
): void {
  const state = hostState(runtime);
  if (loaders.loadRegistry) state.loadRegistryFn = loaders.loadRegistry;
  if (loaders.loadLayout) state.loadLayoutFn = loaders.loadLayout;
}

export async function loadScribbleExplainers(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ScribbleExplainersModule> {
  const loadRegistryFn = hostState(runtime).loadRegistryFn;
  if (!loadRegistryFn) throw new Error('Scribble registry loader not registered');
  return loadRegistryFn();
}

export async function loadScribbleLayout(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<ScribbleLayoutModule> {
  const loadLayoutFn = hostState(runtime).loadLayoutFn;
  if (!loadLayoutFn) throw new Error('Scribble layout loader not registered');
  return loadLayoutFn();
}
