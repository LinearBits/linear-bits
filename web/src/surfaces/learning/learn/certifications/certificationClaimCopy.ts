/** Copy for the claim path when trusted-run attestation is not live. */
export const CERTIFICATION_ATTESTATION_UNAVAILABLE =
  'Claiming awards requires trusted-run verification, which is disabled on this server.';

export function certificationClaimErrorMessage(status: number, error: string | undefined): string {
  if (status === 409) {
    if (error === 'certificate revoked') return 'This award was revoked.';
    return 'Server standing is not eligible yet — keep practicing with attested solves.';
  }
  if (status === 401) return 'Sign in and get Pro to claim';
  if (status === 402) return 'Pro is required to claim this award';
  if (status === 503) return 'Credential signing is not configured on the server';
  return error ?? 'Could not claim certification';
}

/** Usage-limit meter for claims by accounts without Pro (migration 301). */
export const CERTIFICATE_CLAIMS = 'certificate_claims';

/** A Free account spent its period's claim allowance. */
export const CERTIFICATION_CLAIM_LIMIT_REACHED =
  'You have used your free award claims for now. Upgrade to claim without a limit.';
