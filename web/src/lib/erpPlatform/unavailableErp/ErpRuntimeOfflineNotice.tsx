import type { ReactNode } from 'react';
import type { ErpRuntimeOfflineReason } from '@/lib/erpPlatform/runtimeStatus';

/**
 * Fallback stub when the sibling `../../linear-erp-oss` checkout is absent.
 */
export function ErpRuntimeOfflineNotice(_props: {
  readonly reason: ErpRuntimeOfflineReason;
  readonly actions?: ReactNode;
}) {
  return null;
}
