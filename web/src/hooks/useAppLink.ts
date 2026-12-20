import { useCallback, useContext, type MouseEvent } from 'react';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { WorkspaceNavigationContext } from '@/store/workspace/workspaceContextStore';

export interface AppLinkProps {
  href: string;
  onClick: (event: MouseEvent<HTMLAnchorElement>) => void;
}

/**
 * Props for a real `<a>` that opens an in-app page without a reload. Modified
 * and middle clicks keep the browser's own behavior, such as a new tab.
 */
export function useAppLink(): (href: string, onFollow?: () => void) => AppLinkProps {
  const workspaceNavigate = useContext(WorkspaceNavigationContext)?.navigateToAppUrl;
  return useCallback(
    (href, onFollow) => ({
      href,
      onClick: (event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        event.preventDefault();
        onFollow?.();
        (workspaceNavigate ?? navigateToAppUrl)(href);
      },
    }),
    [workspaceNavigate],
  );
}
