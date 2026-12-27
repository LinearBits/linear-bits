import type { ReactNode } from 'react';
import { Admonition } from './Admonition';
import { cn } from './cn';

export interface NoPermissionProps {
  /** Human action phrase, e.g. `"view payroll settings"` or `"void invoices"`. */
  readonly resourceText: string;
  /** Optional RBAC permission key shown quietly in monospace. */
  readonly permission?: string | undefined;
  readonly isFullPage?: boolean | undefined;
  readonly description?: string | undefined;
  readonly actions?: ReactNode | undefined;
  readonly className?: string | undefined;
}

/**
 * NoPermission — standardized RBAC access-denied card naming the gated action
 * (and optional permission code) with administrator contact guidance.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/NoPermission.tsx`
 * (Apache-2.0).
 */
export function NoPermission({
  resourceText,
  permission,
  isFullPage = false,
  description = 'Contact your workspace owner or administrator for assistance.',
  actions,
  className,
}: NoPermissionProps) {
  const card = (
    <Admonition
      type="warning"
      role="alert"
      titleAs={isFullPage ? 'h1' : undefined}
      title={`You need additional permissions to ${resourceText}`}
      description={
        <span>
          {description}
          {permission ? (
            <>
              {' '}
              Required: <code className="font-mono text-xs">{permission}</code>.
            </>
          ) : null}
        </span>
      }
      actions={actions}
      className={className}
    />
  );

  if (!isFullPage) return card;

  return (
    <div className={cn('flex h-full min-h-[240px] flex-1 items-center justify-center p-6')}>
      <div className="w-full max-w-lg">{card}</div>
    </div>
  );
}
