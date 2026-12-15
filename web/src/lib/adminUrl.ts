import { pagePath } from '@/lib/navigation/appRoute';

/**
 * Path of the admin console, which now lives inside this app at `/admin`
 * rather than in a separately deployed SPA. Kept as a helper so the deploy
 * base path (`import.meta.env.BASE_URL`) is applied in exactly one place.
 */
export function getAdminUrl(path = ''): string {
  const rest = path.replace(/^\/+/, '');
  const base = pagePath('admin');
  return rest ? `${base}/${rest}` : base;
}

/**
 * The one platform admin for ERP: the console's ERP Platform Ops module
 * (`/admin/erp`), optionally on a tab (`?tab=`) with a search (`?q=`).
 */
export function platformAdminUrl(tab?: string, q?: string): string {
  const params = new URLSearchParams();
  if (tab) params.set('tab', tab);
  if (q) params.set('q', q);
  const qs = params.toString();
  const base = getAdminUrl('erp');
  return qs ? `${base}?${qs}` : base;
}
