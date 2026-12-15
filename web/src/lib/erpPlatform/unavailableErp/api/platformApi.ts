/**
 * Fallback stub when the sibling `../../linear-erp-oss` checkout is absent: the
 * part of ERP's platform API the admin dashboard reads.
 */
export interface PlatformTenantSummary {
  readonly id: string;
  readonly name: string;
  readonly status?: string;
  readonly is_active?: boolean;
}

export async function fetchPlatformTenantSummaries(
  _signal?: AbortSignal,
): Promise<readonly PlatformTenantSummary[]> {
  throw new Error('Linear ERP is not part of this build.');
}
