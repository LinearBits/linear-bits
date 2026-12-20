/**
 * Inline text link that marks itself as leaving the app.
 *
 * Adapted from Supabase `packages/ui-patterns/src/TextLink` and Studio
 * `apps/studio/components/ui/InlineLink.tsx` (Apache-2.0).
 */
import { ExternalLinkIcon } from 'lucide-react';
import type { AnchorHTMLAttributes, ReactNode } from 'react';
import { cn } from './cn';
import { focusRing } from './typography';

export interface TextLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  readonly href: string;
  readonly children: ReactNode;
}

export function TextLink({ href, className, children, ...props }: TextLinkProps) {
  const external = /^https?:\/\//i.test(href);
  return (
    <a
      href={href}
      {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      {...props}
      className={cn(
        focusRing,
        'inline-flex items-center gap-1 rounded-sm font-medium text-accent-text underline decoration-transparent underline-offset-2 transition-colors hover:decoration-current motion-reduce:transition-none',
        className,
      )}
    >
      {children}
      {external ? (
        <>
          <ExternalLinkIcon aria-hidden="true" className="size-3 shrink-0" />
          <span className="sr-only">{' (opens in a new tab)'}</span>
        </>
      ) : null}
    </a>
  );
}
