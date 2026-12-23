import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AwardIcon,
  BadgeCheckIcon,
  CheckIcon,
  ExternalLinkIcon,
  Link2Icon,
  LinkedinIcon,
  Loader2Icon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  ShieldXIcon,
} from 'lucide-react';
import { absoluteVerifyUrl } from '@linearbits/shared/api/appLinks';
import { apiServerHttpBase } from '@linearbits/shared/api/config';
import {
  fetchPublicCredential,
  type PublicCredential,
} from '@linearbits/shared/api/credentialsApi';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { writeClipboardText } from '@/platform/clipboard';
import { COPY_FEEDBACK_MS } from '@/lib/utils/copyFeedback';
import { usePageSeo } from '@/hooks/useDocumentTitle';
import { pagePath } from '@/lib/navigation/appRoute';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { BrandLogo, BrandWordmark } from '@/shell/BrandLogo';
import { useWorkspaceNavigation } from '@/store/workspace';
import '@/surfaces/learning/learn/certifications/certifications.css';
import {
  anchorStatusCopy,
  credentialSubjectTitle,
  evidenceRows,
  formatIssuedAt,
  holderLabel,
  parseVerifySlugFromPathname,
} from './verifyCredential';

type LoadState =
  | { phase: 'landing'; routeSlug: null }
  | { phase: 'loading'; routeSlug: string }
  | { phase: 'missing'; routeSlug: string | undefined }
  | { phase: 'error'; routeSlug: string }
  | { phase: 'ready'; routeSlug: string; credential: PublicCredential };

function unresolvedState(routeSlug: string | null | undefined): LoadState {
  if (routeSlug === null) return { phase: 'landing', routeSlug };
  if (routeSlug === undefined) return { phase: 'missing', routeSlug };
  return { phase: 'loading', routeSlug };
}

function useVerifySlug(): string | null | undefined {
  return parseVerifySlugFromPathname(useAppPathname());
}

/**
 * Public recruiter-facing proof page for a signed credential.
 * Loads `GET /api/credentials/public/{slug}` — no auth required.
 */
export function VerifyCredentialPage() {
  const slug = useVerifySlug();
  const runtime = useAppRuntime();
  const { goHome, enterCertifications, navigateToAppUrl } = useWorkspaceNavigation();
  const [copiedFor, setCopiedFor] = useState('');
  const copyRequestId = useRef(0);
  const credentialQuery = useQuery(
    {
      queryKey: ['public-credential', typeof slug === 'string' ? slug : null],
      enabled: typeof slug === 'string',
      staleTime: 0,
      queryFn: async (): Promise<LoadState> => {
        if (typeof slug !== 'string') return unresolvedState(slug);
        const res = await fetchPublicCredential(slug);
        // Only a definitive 404 means "no such credential". A transport failure
        // or 5xx must never render as "not found" — this page is a third party's
        // only evidence, and an outage claiming a credential is fake breaks trust.
        if (res.ok) return { phase: 'ready', routeSlug: slug, credential: res.data };
        if (res.status === 404) return { phase: 'missing', routeSlug: slug };
        return { phase: 'error', routeSlug: slug };
      },
    },
    runtime.queryClient,
  );
  const viewState: LoadState =
    typeof slug !== 'string'
      ? unresolvedState(slug)
      : credentialQuery.isFetching ||
          !credentialQuery.data ||
          credentialQuery.data.routeSlug !== slug
        ? { phase: 'loading', routeSlug: slug }
        : credentialQuery.data;

  const verifyUrl = typeof slug === 'string' ? absoluteVerifyUrl(slug) : '';

  useEffect(() => {
    copyRequestId.current += 1;
    setCopiedFor('');
    return () => {
      copyRequestId.current += 1;
    };
  }, [verifyUrl]);

  const copied = Boolean(verifyUrl && copiedFor === verifyUrl);
  const ready = viewState.phase === 'ready' ? viewState.credential : null;
  const revoked = ready?.status === 'revoked';
  const title = ready
    ? `${credentialSubjectTitle(ready)} · Verify`
    : viewState.phase === 'missing'
      ? 'Credential not found · LinearBits'
      : 'Verify credential · LinearBits';

  usePageSeo(
    useMemo(() => {
      if (!ready || revoked) {
        return { title, robots: 'noindex,nofollow' as const };
      }
      const holder = holderLabel(ready.holder);
      return {
        title: `${credentialSubjectTitle(ready)} · LinearBits`,
        description: `Signed credential for ${holder}. Issued ${formatIssuedAt(ready.issuedAt)}. Verify independently via Ed25519 JWS.`,
        path: typeof slug === 'string' ? `/verify/${encodeURIComponent(slug)}` : '/verify',
        robots: 'noindex,nofollow' as const,
      };
    }, [ready, revoked, slug, title]),
  );

  const copyLink = useCallback(async () => {
    if (!verifyUrl) return;
    const requestId = ++copyRequestId.current;
    setCopiedFor('');
    try {
      await writeClipboardText(verifyUrl);
      if (requestId !== copyRequestId.current) return;
      setCopiedFor(verifyUrl);
      setTimeout(() => {
        if (requestId === copyRequestId.current) setCopiedFor('');
      }, COPY_FEEDBACK_MS);
    } catch {
      /* clipboard unavailable */
    }
  }, [verifyUrl]);

  const rows = ready ? evidenceRows(ready.evidence ?? {}) : [];
  const anchorCopy = ready ? anchorStatusCopy(ready.anchor) : null;

  return (
    <div className="cert-verify bg-studio">
      <header className="border-b border-border-default bg-surface-100 pt-[env(safe-area-inset-top)]">
        <nav
          aria-label="Credential verification"
          className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-0.5 md:px-6"
        >
          <button
            tabIndex={0}
            type="button"
            aria-label="LinearBits home"
            onClick={() => goHome()}
            className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-accent"
          >
            <BrandLogo size="sm" />
            <BrandWordmark />
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => enterCertifications()}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-accent hover:bg-panel2 focus-visible:outline-2 focus-visible:outline-accent"
          >
            <AwardIcon className="size-4 shrink-0" aria-hidden="true" /> Certifications
          </button>
        </nav>
      </header>
      <div className="mx-auto flex w-full min-w-0 max-w-2xl flex-col gap-5 px-4 py-8 [overflow-wrap:anywhere] md:px-6">
        <div className="flex flex-col gap-2 border-b border-border-default pb-4" aria-live="polite">
          <h1 className="heading-title text-balance text-ink">
            {viewState.phase === 'landing'
              ? 'Verify a LinearBits credential'
              : viewState.phase === 'loading'
                ? 'Checking credential…'
                : viewState.phase === 'missing'
                  ? 'Credential not found'
                  : viewState.phase === 'error'
                    ? 'Could not check this credential'
                    : revoked
                      ? 'Credential revoked'
                      : credentialSubjectTitle(ready!)}
          </h1>
          <p className="text-sm leading-relaxed text-ink3">
            {viewState.phase === 'landing'
              ? 'Open the verification link attached to a shared credential to check its signed evidence and current status.'
              : viewState.phase === 'loading'
                ? 'Fetching the signed proof from LinearBits.'
                : viewState.phase === 'missing'
                  ? 'This link is invalid, expired, or the slug was rotated.'
                  : viewState.phase === 'error'
                    ? 'The verification service could not be reached. This says nothing about the credential itself.'
                    : revoked
                      ? 'The issuer revoked this credential. It should not be trusted.'
                      : 'A signed proof-of-mastery credential. Anyone can re-check the Ed25519 JWS against the published JWKS without trusting this page.'}
          </p>
        </div>

        {viewState.phase === 'loading' ? (
          <div className="flex items-center gap-2 rounded-lg border border-border-default bg-surface-100 px-4 py-6 text-sm text-foreground-light">
            <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden />
            Loading…
          </div>
        ) : null}

        {viewState.phase === 'landing' ? (
          <div className="flex items-start gap-3 rounded-lg border border-border-default bg-surface-100 p-5">
            <ShieldCheckIcon className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden />
            <div className="min-w-0 text-sm leading-relaxed text-foreground-light">
              Each credential has a unique public verification URL. Ask the holder to share that
              link, or open Certifications to see how credentials are earned.
            </div>
          </div>
        ) : null}

        {viewState.phase === 'missing' ? (
          <div className="flex items-start gap-3 rounded-lg border border-border-default bg-surface-100 p-5">
            <ShieldXIcon className="mt-0.5 h-5 w-5 shrink-0 text-foreground-lighter" aria-hidden />
            <div className="min-w-0 text-sm text-foreground-light">
              No public credential matches this slug.
              {slug ? (
                <p className="mt-1 rounded border border-border-control bg-field px-2 py-1 font-mono text-xs text-foreground-light break-all">
                  {slug}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}

        {viewState.phase === 'error' ? (
          <div className="flex items-start gap-3 rounded-lg border border-border-default bg-surface-100 p-5">
            <ShieldAlertIcon
              className="mt-0.5 h-5 w-5 shrink-0 text-foreground-lighter"
              aria-hidden
            />
            <div className="flex min-w-0 flex-col items-start gap-3 text-sm text-foreground-light">
              Could not reach the verification service — check your connection and try again.
              <button
                tabIndex={0}
                type="button"
                onClick={() => void credentialQuery.refetch()}
                className="cert-card__cta"
              >
                Retry
              </button>
            </div>
          </div>
        ) : null}

        {ready ? (
          <article
            className={`flex min-w-0 flex-col gap-4 rounded-lg border bg-surface-100 p-4 sm:p-5 ${
              revoked ? 'border-border-destructive' : 'border-border-default'
            }`}
          >
            <div className="flex items-start gap-3">
              <span
                className={`grid size-9 shrink-0 place-items-center rounded-md ${
                  revoked ? 'bg-bad/15 text-bad' : 'bg-accent text-accent-contrast'
                }`}
              >
                {revoked ? (
                  <ShieldAlertIcon className="h-5 w-5" aria-hidden />
                ) : (
                  <BadgeCheckIcon className="h-5 w-5" aria-hidden />
                )}
              </span>
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-mono text-xs text-ink3">
                  <span
                    className={`rounded-md border px-1.5 py-0.5 font-sans font-medium ${revoked ? 'border-bad/30 bg-bad/10 text-bad' : 'border-accent/30 bg-accent/10 text-accent'}`}
                  >
                    {revoked ? 'Revoked' : 'Issued'}
                  </span>
                  {ready.subjectKind}
                  {ready.contentVersion ? ` · v${ready.contentVersion}` : ''}
                </p>
                <h2 className="mt-1 text-base font-semibold text-ink">
                  {revoked ? credentialSubjectTitle(ready) : 'Credential details'}
                </h2>
                <p className="mt-1 text-sm text-ink2">
                  Issued to{' '}
                  <span className="font-medium text-ink">{holderLabel(ready.holder)}</span>
                  {' · '}
                  {formatIssuedAt(ready.issuedAt)}
                </p>
              </div>
            </div>

            {rows.length > 0 ? (
              <dl
                aria-label="Credential evidence"
                className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-3 border-t border-border-muted pt-4"
              >
                {rows.map((row) => (
                  <div key={row.label} className="min-w-0">
                    <dt className="text-xs text-foreground-lighter">{row.label}</dt>
                    <dd className="mt-0.5 text-sm font-medium tabular-nums text-ink">
                      {row.value}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}

            <div className="flex flex-col gap-3 border-t border-border-muted pt-4 text-xs leading-relaxed text-foreground-lighter">
              <dl aria-label="Signature details" className="grid gap-2">
                <div>
                  <dt className="heading-meta text-foreground-lighter">Signing key</dt>
                  <dd className="mt-1 rounded border border-border-control bg-field px-2.5 py-1.5 font-mono text-ink">
                    {ready.signingKeyId}
                  </dd>
                </div>
                <div>
                  <dt className="heading-meta text-foreground-lighter">Evidence hash</dt>
                  <dd className="mt-1 rounded border border-border-control bg-field px-2.5 py-1.5 font-mono text-ink break-all">
                    {ready.evidenceHashHex}
                  </dd>
                </div>
              </dl>
              {anchorCopy ? <p>{anchorCopy}</p> : null}
              <a
                className="inline-flex w-fit items-center gap-1 text-accent hover:underline"
                href={`${apiServerHttpBase()}/.well-known/linearbits-credential-jwks.json`}
                target="_blank"
                rel="noreferrer"
              >
                Published JWKS
                <ExternalLinkIcon className="h-3 w-3" aria-hidden />
              </a>
            </div>

            {!revoked && verifyUrl ? (
              <div className="-mx-4 -mb-4 flex flex-col gap-4 rounded-b-lg border-t border-border-default bg-surface-75 px-4 py-3.5 sm:-mx-5 sm:-mb-5 sm:px-5">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => void copyLink()}
                    className="cert-card__cta"
                  >
                    {copied ? (
                      <CheckIcon className="h-4 w-4" aria-hidden />
                    ) : (
                      <Link2Icon className="h-4 w-4" aria-hidden />
                    )}
                    {copied ? 'Link copied' : 'Copy verify link'}
                  </button>
                  <a
                    href={`https://www.linkedin.com/sharing/share-offsite/?${new URLSearchParams({ url: verifyUrl }).toString()}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="cert-card__cta cert-card__cta--ghost"
                  >
                    <LinkedinIcon className="h-4 w-4" aria-hidden />
                    Share to LinkedIn
                  </a>
                </div>
              </div>
            ) : null}
          </article>
        ) : null}

        {slug && viewState.phase === 'missing' ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => navigateToAppUrl(pagePath('verify'))}
            className="min-h-11 self-start rounded-lg px-2 text-sm text-ink2 hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-accent"
          >
            Clear slug
          </button>
        ) : null}
      </div>
    </div>
  );
}
