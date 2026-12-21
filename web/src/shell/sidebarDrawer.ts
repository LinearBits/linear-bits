import { preloadableLazy } from './preloadableLazy';

/** The workspace rail; also the slide-over drawer the header button opens. */
export const ErpSidebarHost = preloadableLazy(() =>
  import('@erp/shell/ErpShellEntry').then((m) => m.ErpSidebarEntry),
);

/** Learn's own sidebar body, mounted inside the single persistent platform rail. */
export const AppSidebarLearnSections = preloadableLazy(() =>
  import('./chrome/AppSidebarLearnSections').then((m) => m.AppSidebarLearnSections),
);

/** Have the closed drawer ready, so the header button opens it in one frame. */
export function preloadSidebarDrawer({ learn }: { learn: boolean }): void {
  void ErpSidebarHost.preload().catch(() => undefined);
  void import('@erp/shell/ErpShellEntry').then((m) => m.preloadErpSidebar()).catch(() => undefined);
  if (learn) void AppSidebarLearnSections.preload().catch(() => undefined);
}
