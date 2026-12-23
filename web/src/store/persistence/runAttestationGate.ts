import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';

/**
 * Mirror of the `run_attestation` site-config flag for the store layer.
 * SiteConfigProvider publishes the operator-facing capability here for
 * non-React consumers. Defaults OFF to match the offline SPA fallback; once
 * /api/config/site answers, the Go backend has already overlaid the flag —
 * forced ON only when pad-api's v2 challenge/result keys and trusted judge are
 * configured, forced OFF otherwise. The admin toggle is only a kill switch
 * while that capability is healthy. This flag never authorizes the browser to
 * mint evidence; the signed result must still be consumed by pad-api.
 */
interface RunAttestationGateState {
  enabled: boolean;
}

const RUN_ATTESTATION_GATE_TOKEN = createRuntimeToken<RunAttestationGateState>(
  'store/runAttestationGate',
);

function stateOf(runtime: AppRuntime): RunAttestationGateState {
  return runtime.get(RUN_ATTESTATION_GATE_TOKEN, () => ({ enabled: false }));
}

export function setRunAttestationEnabled(
  enabled: boolean,
  runtime: AppRuntime = currentAppRuntime(),
): void {
  stateOf(runtime).enabled = enabled;
}

export function isRunAttestationEnabled(runtime: AppRuntime = currentAppRuntime()): boolean {
  return stateOf(runtime).enabled;
}
