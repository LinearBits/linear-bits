import type { MouseEvent, ReactNode } from 'react';
import { useOptionalWorkspaceNavigation } from '@/store/workspace/useWorkspace';

/**
 * In-page anchors shared by the bands and the footer's Product/Method columns.
 * Only bands the landing actually paints: the journey-map rebuild retired the
 * `method`, `library` and `evidence` bands, and footer jumps still aimed at
 * them scrolled nowhere (LandingPage.test checks every jump has a target).
 */
export const LANDING_SECTION_IDS = {
  features: 'features',
  journey: 'journey',
} as const;

/**
 * True for the plain left click that should stay a client-side transition.
 * Modifier and middle clicks are the browser's (open in a new tab, copy link).
 */
export function isPlainLeftClick(event: MouseEvent<HTMLElement>): boolean {
  if (event.button !== 0) return false;
  return !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);
}

/**
 * Text link in a band's doc list. With `href` it is a crawlable anchor whose
 * plain left click stays a client-side transition (modifier/middle clicks fall
 * through to the browser), going to its own `href` when no `onClick` is given;
 * without one it is a button.
 */
export function DocLink({
  href,
  onClick,
  children,
}: {
  href?: string | undefined;
  onClick?: (() => void) | undefined;
  children: ReactNode;
}) {
  const navigation = useOptionalWorkspaceNavigation();
  if (href) {
    return (
      <a
        href={href}
        className="lp-doclink"
        onClick={(event: MouseEvent<HTMLAnchorElement>) => {
          if (!isPlainLeftClick(event)) return;
          const go = onClick ?? inAppNavigator(navigation, href);
          if (!go) return;
          event.preventDefault();
          go();
        }}
      >
        {children}
      </a>
    );
  }
  return (
    <button type="button" className="lp-doclink" onClick={onClick}>
      {children}
    </button>
  );
}

function inAppNavigator(
  navigation: ReturnType<typeof useOptionalWorkspaceNavigation>,
  href: string,
): (() => void) | null {
  return navigation && href.startsWith('/') && !href.startsWith('//')
    ? () => navigation.navigateToAppUrl(href)
    : null;
}

/**
 * Click handler for plain in-app anchors rendered by shared components: a
 * plain left click on a same-origin path becomes a client-side transition.
 */
export function useInAppLinkHandler(): (
  href: string,
  event: MouseEvent<HTMLAnchorElement>,
) => void {
  const navigation = useOptionalWorkspaceNavigation();
  return (href, event) => {
    if (!isPlainLeftClick(event)) return;
    const go = inAppNavigator(navigation, href);
    if (!go) return;
    event.preventDefault();
    go();
  };
}

/**
 * Primary CTA as a REAL link: plain click stays client-side (the enter*
 * navigator keeps the SPA state), while middle-click / ⌘-click / copy-link
 * behave the way links owe a visitor.
 *
 * Without `onClick` the link goes to its own `href`: an in-app path through
 * the workspace navigator, anything else as a plain browser link. Call sites
 * used to pass `() => {}` here, and since the plain click is always
 * prevented, every one of those CTAs did nothing at all.
 */
export function CtaLink({
  href,
  onClick,
  className,
  ariaLabel,
  children,
}: {
  href: string;
  onClick?: () => void;
  className: string;
  ariaLabel: string;
  children: ReactNode;
}) {
  const navigation = useOptionalWorkspaceNavigation();
  return (
    <a
      href={href}
      className={className}
      aria-label={ariaLabel}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        if (!isPlainLeftClick(event)) return;
        const go = onClick ?? inAppNavigator(navigation, href);
        if (!go) return;
        event.preventDefault();
        go();
      }}
    >
      {children}
    </a>
  );
}
