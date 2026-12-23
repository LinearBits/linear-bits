/**
 * Which problems have a doodle explainer, and the explainer modules a doodle
 * card draws with. Light, so the problem card and the study-set seeding can
 * ask without pulling the doodle card itself.
 */
import { useQuery } from '@tanstack/react-query';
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
let doodleRegistry: Promise<DoodleRegistry> | null = null;
let doodleModules: Promise<DoodleModules> | null = null;

/** Which problems have doodles: a map of lazy loaders, no drawings. */
function loadDoodleRegistry(): Promise<DoodleRegistry> {
  if (doodleRegistry) return doodleRegistry;
  const pending = loadScribbleExplainers();
  doodleRegistry = pending;
  // A failed chunk load (offline, a deploy in between) must not stick for the session.
  pending.catch(() => {
    if (doodleRegistry === pending) doodleRegistry = null;
  });
  return pending;
}

/** The registry plus the step context and stylesheet a card draws with, imported once. */
export function loadDoodleModules(): Promise<DoodleModules> {
  if (doodleModules) return doodleModules;
  const pending = Promise.all([loadDoodleRegistry(), loadScribbleLayout()]).then(
    ([registry, layout]) => ({ registry, layout }),
  );
  doodleModules = pending;
  pending.catch(() => {
    if (doodleModules === pending) doodleModules = null;
  });
  return pending;
}

const knownDoodles = new Map<string, boolean>();

/** What the registry said about a problem's doodles; undefined until it has answered. */
export function knownProblemDoodles(itemId: string): boolean | undefined {
  return knownDoodles.get(itemId);
}

/** Whether a problem has a doodle explainer (loads only the registry). */
export async function problemHasDoodles(itemId: string): Promise<boolean> {
  const known = knownDoodles.get(itemId);
  if (known !== undefined) return known;
  try {
    const has = (await loadDoodleRegistry()).hasScribbleExplainer(itemId);
    knownDoodles.set(itemId, has);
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
      staleTime: Infinity,
      queryFn: () => problemHasDoodles(itemId),
    },
    runtime.queryClient,
  );
  if (!doodlesOn) return false;
  if (knownDoodles.has(itemId)) return knownDoodles.get(itemId)!;
  return query.data ?? null;
}
