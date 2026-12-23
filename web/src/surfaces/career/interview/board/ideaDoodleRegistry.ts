/**
 * Which problems have a doodle explainer, and the explainer modules a doodle
 * card draws with. Light, so the problem card and the study-set seeding can
 * ask without pulling the doodle card itself.
 */
import { useQuery } from '@tanstack/react-query';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';

import {
  loadScribbleExplainers,
  loadScribbleLayout,
  type ScribbleExplainersModule,
  type ScribbleLayoutModule,
} from '@/lib/memory/scribbleHost';

type DoodleRegistry = ScribbleExplainersModule;
export type DoodleModules = {
  registry: DoodleRegistry;
  layout: ScribbleLayoutModule;
};
interface DoodleRegistryStore {
  registry: Promise<DoodleRegistry> | null;
  modules: Promise<DoodleModules> | null;
  known: Map<string, boolean>;
}

const DOODLE_REGISTRY_TOKEN = createRuntimeToken<DoodleRegistryStore>(
  'career/idea-doodle-registry',
);

function storeOf(runtime: AppRuntime): DoodleRegistryStore {
  return runtime.get(DOODLE_REGISTRY_TOKEN, () => ({
    registry: null,
    modules: null,
    known: new Map(),
  }));
}

/** Which problems have doodles: a map of lazy loaders, no drawings. */
function loadDoodleRegistry(runtime: AppRuntime = currentAppRuntime()): Promise<DoodleRegistry> {
  const store = storeOf(runtime);
  if (store.registry) return store.registry;
  const pending = loadScribbleExplainers(runtime);
  store.registry = pending;
  // A failed chunk load (offline, a deploy in between) must not stick for the session.
  pending.catch(() => {
    if (store.registry === pending) store.registry = null;
  });
  return pending;
}

/** The registry plus the step context and stylesheet a card draws with, imported once. */
export function loadDoodleModules(
  runtime: AppRuntime = currentAppRuntime(),
): Promise<DoodleModules> {
  const store = storeOf(runtime);
  if (store.modules) return store.modules;
  const pending = Promise.all([loadDoodleRegistry(runtime), loadScribbleLayout(runtime)]).then(
    ([registry, layout]) => ({ registry, layout }),
  );
  store.modules = pending;
  pending.catch(() => {
    if (store.modules === pending) store.modules = null;
  });
  return pending;
}

/** What the registry said about a problem's doodles; undefined until it has answered. */
export function knownProblemDoodles(
  itemId: string,
  runtime: AppRuntime = currentAppRuntime(),
): boolean | undefined {
  return storeOf(runtime).known.get(itemId);
}

/** Whether a problem has a doodle explainer (loads only the registry). */
export async function problemHasDoodles(
  itemId: string,
  runtime: AppRuntime = currentAppRuntime(),
): Promise<boolean> {
  const known = storeOf(runtime).known.get(itemId);
  if (known !== undefined) return known;
  try {
    const has = (await loadDoodleRegistry(runtime)).hasScribbleExplainer(itemId);
    storeOf(runtime).known.set(itemId, has);
    return has;
  } catch {
    return false;
  }
}

/**
 * The same answer for a render: null until the registry has answered, and
 * false while doodle explainers are switched off.
 */
export function useProblemHasDoodles(itemId: string, enabled = true): boolean | null {
  const runtime = useAppRuntime();
  const doodlesOn = useFeatureFlag('scribble_explainers');
  const query = useQuery(
    {
      queryKey: ['problem-has-doodles', itemId],
      enabled: Boolean(doodlesOn && enabled && itemId),
      staleTime: () => (storeOf(runtime).known.has(itemId) ? Infinity : 0),
      // `known` keeps real answers; a failed load must be asked again on reopen.
      gcTime: 0,
      queryFn: () => problemHasDoodles(itemId, runtime),
    },
    runtime.queryClient,
  );
  if (!doodlesOn) return false;
  const known = storeOf(runtime).known;
  if (known.has(itemId)) return known.get(itemId)!;
  return query.data ?? null;
}
