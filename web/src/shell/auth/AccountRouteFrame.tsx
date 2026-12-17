import type { ReactNode } from 'react';
import { getAppBasePath } from '@/lib/navigation/appRoute';
import { BrandLogo, BrandWordmark } from '@/shell/BrandLogo';
import { useWorkspaceNavigation } from '@/store/workspace';

export function AccountRouteFrame({ children }: { children: ReactNode }) {
  const { goHome } = useWorkspaceNavigation();

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col bg-studio text-ink">
      <header className="shrink-0 border-b border-border-default bg-surface-100 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-(--studio-header-h) w-full max-w-[90rem] items-center ps-[max(1rem,env(safe-area-inset-left))] pe-[max(1rem,env(safe-area-inset-right))] sm:px-6">
          <a
            href={`${getAppBasePath()}/`}
            aria-label="LinearBits home"
            className="inline-flex min-h-(--studio-control-h) min-w-0 items-center gap-2 rounded-md font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent"
            onClick={(event) => {
              if (
                event.button === 0 &&
                !event.metaKey &&
                !event.ctrlKey &&
                !event.shiftKey &&
                !event.altKey
              ) {
                event.preventDefault();
                goHome();
              }
            }}
          >
            <BrandLogo size="sm" />
            <BrandWordmark />
          </a>
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="mx-auto flex min-h-full w-full max-w-lg items-center px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:px-6 sm:py-10">
          <div className="w-full min-w-0 rounded-lg border border-border-default bg-surface-100 p-5 shadow-theme-lg [overflow-wrap:anywhere] sm:p-7">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
