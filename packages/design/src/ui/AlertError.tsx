import { useEffect, useState, type ReactNode } from 'react';
import { CheckIcon, CopyIcon } from 'lucide-react';
import { Admonition, type AdmonitionType } from './Admonition';
import { chromeText } from './chromeTypography';
import { cn } from './cn';
import { copyToClipboard } from './copyToClipboard';
import { Button } from './formControls';

export interface AlertErrorProps {
  readonly subject?: string | undefined;
  readonly error?: { readonly message: string } | Error | string | null | undefined;
  readonly description?: string | undefined;
  readonly requestId?: string | undefined;
  readonly eventId?: string | undefined;
  readonly showErrorPrefix?: boolean | undefined;
  readonly showDiagnosticsCopy?: boolean | undefined;
  readonly type?: AdmonitionType | undefined;
  readonly layout?: 'vertical' | 'horizontal' | 'responsive' | undefined;
  readonly actions?: ReactNode | undefined;
  readonly className?: string | undefined;
  readonly children?: ReactNode | undefined;
}

export function formatAlertErrorDiagnostics({
  subject,
  message,
  requestId,
  eventId,
}: {
  subject?: string | undefined;
  message?: string | undefined;
  requestId?: string | undefined;
  eventId?: string | undefined;
}): string {
  const lines = [
    subject ? `Subject: ${subject}` : null,
    message ? `Message: ${message}` : null,
    requestId ? `Request ID: ${requestId}` : null,
    eventId ? `Event ID: ${eventId}` : null,
    `Timestamp: ${new Date().toISOString()}`,
  ];
  return lines.filter(Boolean).join('\n');
}

/**
 * AlertError — standardized warning/error panel displaying friendly retry
 * guidance, quiet request/event lookup IDs, and one-click Copy diagnostics.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/AlertError.tsx`
 * (Apache-2.0).
 */
export function AlertError({
  subject,
  error,
  description = 'Try refreshing your browser. If the issue persists, share the reference ID below with support.',
  requestId,
  eventId,
  showErrorPrefix = true,
  showDiagnosticsCopy = true,
  type = 'warning',
  layout,
  actions,
  className,
  children,
}: AlertErrorProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return undefined;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  const rawMessage = typeof error === 'string' ? error : error?.message;
  const formattedMessage = rawMessage?.includes('503')
    ? '503 Service Temporarily Unavailable'
    : rawMessage;
  const diagnostics = formatAlertErrorDiagnostics({
    subject,
    message: formattedMessage,
    requestId,
    eventId,
  });

  const handleCopy = () => {
    copyToClipboard(diagnostics, { onSuccess: () => setCopied(true) });
  };

  const combinedActions = (
    <div className="flex flex-wrap items-center gap-2">
      {actions}
      {showDiagnosticsCopy && (formattedMessage || requestId || eventId) && (
        <Button type="button" size="xs" variant="default" onClick={handleCopy}>
          {copied ? (
            <CheckIcon aria-hidden="true" className="size-3.5 text-good" />
          ) : (
            <CopyIcon aria-hidden="true" className="size-3.5" />
          )}
          {copied ? 'Copied' : 'Copy details'}
        </Button>
      )}
      <span className="sr-only" role="status">
        {copied ? 'Error details copied to clipboard' : ''}
      </span>
    </div>
  );

  return (
    <Admonition
      type={type}
      role="alert"
      layout={layout ?? (actions ? 'vertical' : 'responsive')}
      title={subject ?? 'Something went wrong'}
      description={
        <div className="space-y-1.5">
          {formattedMessage && (
            <p>
              {showErrorPrefix ? 'Error: ' : ''}
              {formattedMessage}
            </p>
          )}
          <p>{description}</p>
          {(requestId || eventId) && (
            <dl className={cn(chromeText.tight, 'mt-1.5 space-y-0.5 text-ink3')}>
              {requestId && (
                <div className="flex gap-1.5">
                  <dt>Request ID:</dt>
                  <dd className="font-mono">{requestId}</dd>
                </div>
              )}
              {eventId && (
                <div className="flex gap-1.5">
                  <dt>Event ID:</dt>
                  <dd className="font-mono">{eventId}</dd>
                </div>
              )}
            </dl>
          )}
          {children}
        </div>
      }
      actions={combinedActions}
      className={className}
    />
  );
}
