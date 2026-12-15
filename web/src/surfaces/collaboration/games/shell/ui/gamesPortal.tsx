import type { ReactNode, ReactPortal } from 'react';
import { createPortal } from 'react-dom';
import { useGamesLocaleOptional } from '../locale';

/** Carries the arcade's scope (styles, direction, language) to content portaled out of it. */
function GamesPortalScope({ children }: { readonly children: ReactNode }) {
  const locale = useGamesLocaleOptional();
  return (
    <div
      className="erp-games erp-games--portal"
      dir={locale?.isRtl ? 'rtl' : 'ltr'}
      lang={locale?.locale ?? 'en'}
    >
      {children}
    </div>
  );
}

/** `createPortal` for arcade overlays: they keep the arcade's scoped styles. */
export function createGamesPortal(node: ReactNode, container: Element): ReactPortal {
  return createPortal(<GamesPortalScope>{node}</GamesPortalScope>, container);
}
