import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  cachedRunnerStatus,
  probeRunnerStatus,
  runnerBlockedByDeployment,
  runnerDeploymentDisabledReason,
  type RunnerAvailability,
} from './runnerStatus';
import { runDisabledReason, runEngineFor, runnableLang } from './runnerTypes';

/**
 * This deployment's runner answer for `lang`, `unknown` until the probe returns.
 *
 * Starting at `unknown` is what keeps the probe additive: every caller falls
 * back to the build-time gate until there is real evidence to override it, so a
 * slow or absent status route can never take Run away from a working runner.
 *
 * Languages the sandbox does not execute never ask. JavaScript runs in a Worker
 * and a language with no Piston URL is already refused by the build-time gate,
 * so probing for either would be a request whose answer changes nothing.
 */
export function useRunnerAvailability(lang?: string): RunnerAvailability {
  const runtime = useAppRuntime();
  const sandboxed = runEngineFor(lang) === 'piston';
  const query = useQuery(
    {
      queryKey: ['runner-availability'],
      queryFn: () => probeRunnerStatus(runtime),
      enabled: sandboxed,
      staleTime: 0,
    },
    runtime.queryClient,
  );

  if (!sandboxed) return 'unknown';
  if (query.isFetching) return cachedRunnerStatus(runtime) ?? 'unknown';
  return query.data ?? 'unknown';
}

/**
 * Whether this language can Run on this deployment, and why not when it cannot.
 *
 * Combines the build-time engine gate with the runtime probe so every Run
 * surface answers the same question. `disabledReason` is always set: when the
 * language is runnable it is the "why this is on" tip (`runDisabledReason`
 * returns the ⌘⏎ hint for JavaScript).
 */
export function useRunnableLang(lang?: string): {
  runnable: boolean;
  disabledReason: string;
} {
  const deploymentBlocked = runnerBlockedByDeployment(useRunnerAvailability(lang), lang);
  return {
    runnable: runnableLang(lang) && !deploymentBlocked,
    disabledReason: deploymentBlocked
      ? runnerDeploymentDisabledReason(lang)
      : runDisabledReason(lang),
  };
}
