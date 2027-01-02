import { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheckIcon, CheckIcon, Loader2Icon } from 'lucide-react';
import { absoluteVerifyUrl } from '@linearbits/shared/api/appLinks';
import { issueProblemCredential } from '@linearbits/shared/api/credentialsApi';
import { copyText } from '@/platform/clipboard';
import type { Item } from '@/content/types';
import { useProgressPort } from '@/store/study';
import { useAuthOptional } from '@/shell/auth';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';

type Phase = 'idle' | 'issuing' | 'issued' | 'error';

/**
 * Compact "Get credential" action for the problem surface bar. It appears only
 * when the signed-in learner has current-version canonical run evidence
 * (run_passed) for this problem — the same gate the server enforces on issuance.
 * On success it mints a signed credential and offers the absolute public verify
 * URL for sharing (`/verify/{slug}`). Issuing is a Pro save: a Free member's
 * click opens the Pro chooser instead of a request the server would refuse.
 */
export function IssueCredentialButton({ item }: { item: Item }) {
  const credentialsOn = useFeatureFlag('credentials');
  const auth = useAuthOptional();
  const isAnonymous = auth?.isAnonymous ?? true;
  const port = useProgressPort();
  const access = usePersonalizationAccess({
    source: 'problem-credential',
    title: 'Issue your credential with Pro',
    lede: 'Pro issues verifiable credentials for the problems you have solved and keeps them on your account.',
  });
  const { requireAccount } = access;
  // Issuing is a Pro save: the lock shows only once the plan has answered.
  const issueLocked = !access.canMark && !access.pending;
  const [phase, setPhase] = useState<Phase>('idle');
  /** True after a 409: the evidence is stale, so re-sending cannot succeed. */
  const [blocked, setBlocked] = useState(false);
  const [slug, setSlug] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const scope = `${auth?.userId ?? ''}:${item.id}`;
  const scopeRef = useRef(scope);
  const issuingRef = useRef(false);
  scopeRef.current = scope;
  useEffect(() => {
    setPhase('idle');
    setBlocked(false);
    setSlug(null);
    setMessage('');
    issuingRef.current = false;
  }, [scope]);
  const { copiedKey: copyState, markCopied: flashCopyState } = useKeyedCopyFeedback<
    'copied' | 'failed'
  >();

  const stat = port.statFor(item.id);
  // Current-version evidence only, as resolveLearningState counts it: a pass on
  // an older content version is exactly what the server refuses with 409.
  const eligible =
    item.kind === 'problem' &&
    !isAnonymous &&
    stat?.runPassed === true &&
    stat.runPassedVersion === item.contentVersion;

  const issue = useCallback(async () => {
    if (issuingRef.current || !requireAccount()) return;
    const requestedScope = scopeRef.current;
    issuingRef.current = true;
    setPhase('issuing');
    try {
      const res = await issueProblemCredential({
        subjectId: item.id,
        ...(item.contentVersion ? { contentVersion: item.contentVersion } : {}),
      });
      if (scopeRef.current !== requestedScope) return;
      if (res.ok && res.data?.publicSlug) {
        setSlug(res.data.publicSlug);
        setPhase('issued');
      } else {
        setBlocked(!res.ok && res.status === 409);
        setMessage(
          !res.ok && res.status === 409
            ? // 409 means the evidence is stale, which retrying cannot change —
              // say what would.
              'Run this problem again on the current version, then issue the credential'
            : !res.ok && res.status === 401
              ? 'Sign in to issue credentials'
              : !res.ok && res.status === 402
                ? 'Credentials are part of Pro'
                : ((!res.ok ? res.error : undefined) ?? 'Could not issue credential'),
        );
        setPhase('error');
      }
    } finally {
      if (scopeRef.current === requestedScope) {
        issuingRef.current = false;
      }
    }
  }, [item.id, item.contentVersion, requireAccount]);

  const copyLink = useCallback(async () => {
    if (!slug) return;
    flashCopyState((await copyText(absoluteVerifyUrl(slug))) ? 'copied' : 'failed');
  }, [flashCopyState, slug]);

  if (!credentialsOn || (!eligible && phase === 'idle')) return null;

  const base = cn(
    'inline-flex h-7 shrink-0 items-center gap-1 rounded-md border border-edge bg-panel2/70 px-2 font-medium transition-colors',
    chromeText.xs,
  );

  if (phase === 'issued' && slug) {
    const copyLabel =
      copyState === 'copied'
        ? 'Verify link copied'
        : copyState === 'failed'
          ? 'Copy verify link failed'
          : 'Copy verify link';
    return (
      <button
        tabIndex={0}
        type="button"
        onClick={() => void copyLink()}
        aria-label={copyLabel}
        className={cn(base, 'hover:bg-panel', copyState === 'failed' ? 'text-bad' : 'text-good')}
      >
        {copyState === 'copied' ? (
          <CheckIcon className="h-3.5 w-3.5" />
        ) : (
          <BadgeCheckIcon className="h-3.5 w-3.5" />
        )}
        <span className="hidden sm:inline">
          {copyState === 'copied'
            ? 'Link copied'
            : copyState === 'failed'
              ? 'Copy failed'
              : 'Copy verify link'}
        </span>
      </button>
    );
  }

  if (phase === 'error') {
    // A 409 means the run evidence is stale. Retrying the SAME request can only
    // fail again, so that state states the blocker instead of offering a retry.
    if (blocked) {
      return (
        <Tooltip label={message}>
          <span className={cn(base, 'cursor-default text-bad')} role="status">
            <BadgeCheckIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Needs a fresh run</span>
          </span>
        </Tooltip>
      );
    }
    return (
      <Tooltip label={message}>
        <button
          tabIndex={0}
          type="button"
          onClick={() => void issue()}
          aria-label={message ? `Retry — ${message}` : 'Retry issuing the credential'}
          className={cn(base, 'text-bad hover:bg-panel')}
        >
          <BadgeCheckIcon className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Retry</span>
        </button>
      </Tooltip>
    );
  }

  return (
    <Tooltip label="Issue a verifiable proof-of-mastery credential">
      <button
        tabIndex={0}
        type="button"
        onClick={() => void issue()}
        disabled={phase === 'issuing' || access.pending}
        aria-label={`Get credential — issue a verifiable proof-of-mastery credential${issueLocked ? PRO_LOCK_SR_SUFFIX : ''}`}
        className={cn(base, 'text-ink2 hover:bg-panel hover:text-ink disabled:opacity-50')}
      >
        {phase === 'issuing' ? (
          <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <ProLockGlyph locked={issueLocked}>
            <BadgeCheckIcon className="h-3.5 w-3.5 text-accent" />
          </ProLockGlyph>
        )}
        <span className="hidden sm:inline">Get credential</span>
      </button>
    </Tooltip>
  );
}
