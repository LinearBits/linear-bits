/**
 * Experiments Lab canvases are sandboxes, gated by the `experiments`
 * site-config flag — which ships OFF, so nav, maps, landing, and deep links
 * stay dark until an operator turns it on.
 *
 * The build term is not redundant: the lab chunk is compiled into dev builds
 * only (see routes.tsx), so a production build has nothing to open even with
 * the flag on. ANDing it here keeps the flag from lighting entry points that
 * would land on a 404.
 *
 * The flag arrives through the mirror pattern onto `AppRuntime` (same as the
 * notebook skin and run-attestation gates) rather than a hook: most callers —
 * URL resolution, the route table, atlas graph building — run outside React.
 */
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { DEFAULT_FEATURE_FLAGS } from '../siteConfig';

interface ExperimentsAccessState {
  flagEnabled: boolean;
}

const EXPERIMENTS_ACCESS_TOKEN = createRuntimeToken<ExperimentsAccessState>(
  'lib/featureFlags/experimentsAccess',
);

function experimentsState(runtime: AppRuntime): ExperimentsAccessState {
  return runtime.get(EXPERIMENTS_ACCESS_TOKEN, () => ({
    flagEnabled: DEFAULT_FEATURE_FLAGS.experiments,
  }));
}

/** Publish the site-config value. Called by SiteConfigProvider on every load. */
export function setExperimentsEnabled(
  enabled: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  experimentsState(runtime).flagEnabled = enabled;
}

export function isExperimentsEnabled(runtime: AppRuntime = currentAppRuntime()): boolean {
  const flagEnabled = experimentsState(runtime).flagEnabled;
  return import.meta.env.DEV && flagEnabled;
}
