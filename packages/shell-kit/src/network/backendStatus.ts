import { serviceApiHttpBase, type ProductServiceScope } from '@linearbits/shared/api';

export function backendHealthProbePath(scope: ProductServiceScope = 'core'): string {
  if (typeof location === 'undefined') return '/healthz';
  try {
    if (new URL(serviceApiHttpBase(scope)).origin === location.origin) return '/api/healthz';
  } catch {
    // Explicit non-origin URL keeps /healthz.
  }
  return '/healthz';
}
