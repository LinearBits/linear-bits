import type { ReactNode } from 'react';
import { ChevronDownIcon, Loader2Icon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { LEGAL_PAGES, legalPageHref } from '@/surfaces/marketing/legal/legalPages';
import { authStrings as s } from '../strings';
import { GoogleMark } from './GoogleMark';

export function AuthPopoverGoogleLead({
  providersLoading,
  moreOpen,
  moreShown,
  moreId,
  errorNode,
  onContinueWithGoogle,
  onToggleMore,
}: {
  providersLoading: boolean;
  moreOpen: boolean;
  moreShown: boolean;
  moreId: string;
  errorNode: ReactNode;
  onContinueWithGoogle: () => void;
  onToggleMore: () => void;
}) {
  return (
    <div className="auth-google-lead flex flex-col gap-2">
      <button
        type="button"
        // aria-disabled, not disabled, while providers load: a disabled
        // button cannot take the dialog's initial focus.
        onClick={providersLoading ? undefined : onContinueWithGoogle}
        aria-disabled={providersLoading || undefined}
        aria-busy={providersLoading || undefined}
        tabIndex={0}
        {...(moreShown ? {} : { 'data-auth-autofocus': '' })}
        className="auth-google-button inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2.5 rounded-md border border-border-control bg-control px-4 text-[0.875rem] font-semibold text-ink shadow-theme-sm transition hover:border-border-control-hover hover:bg-surface-200 active:scale-[0.99] aria-disabled:cursor-wait aria-disabled:opacity-70"
      >
        {providersLoading ? (
          <Loader2Icon className="h-[1.125rem] w-[1.125rem] shrink-0 animate-spin" aria-hidden />
        ) : (
          <GoogleMark className="h-[1.125rem] w-[1.125rem] shrink-0" />
        )}
        {s.continueWithGoogle}
      </button>
      <p className="text-center text-[length:var(--fs-2xs)] leading-snug text-ink3">
        {s.continueLegalPrefix}{' '}
        <a
          href={legalPageHref('terms')}
          target="_blank"
          rel="noopener noreferrer"
          className="auth-popover-link font-semibold underline underline-offset-2"
        >
          {LEGAL_PAGES.terms.label}
        </a>{' '}
        {s.signupLegalJoin}{' '}
        <a
          href={legalPageHref('privacy')}
          target="_blank"
          rel="noopener noreferrer"
          className="auth-popover-link font-semibold underline underline-offset-2"
        >
          {LEGAL_PAGES.privacy.label}
        </a>
        .
      </p>
      {!moreShown ? errorNode : null}
      <button
        type="button"
        aria-expanded={moreOpen}
        // Only while the region exists; a dangling id is an ARIA error.
        tabIndex={0}
        {...(moreOpen ? { 'aria-controls': moreId } : {})}
        data-testid="auth-more-options"
        onClick={onToggleMore}
        className="auth-more-toggle mt-0.5 inline-flex items-center justify-center gap-1 self-center rounded-md px-3 py-1 text-xs font-semibold text-ink3 transition hover:bg-panel2 hover:text-ink"
      >
        {moreOpen ? s.fewerOptions : s.moreOptions}
        <ChevronDownIcon
          aria-hidden
          className={cn('h-3.5 w-3.5 transition-transform', moreOpen && 'rotate-180')}
        />
      </button>
    </div>
  );
}
