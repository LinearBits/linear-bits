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
let runAttestationEnabled = false;

export function setRunAttestationEnabled(enabled: boolean): void {
  runAttestationEnabled = enabled;
}

export function isRunAttestationEnabled(): boolean {
  return runAttestationEnabled;
}
