import { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheckIcon, CheckIcon, CircleDashedIcon, Loader2Icon } from 'lucide-react';
import { absoluteVerifyUrl } from '@linearbits/shared/api/appLinks';
import { issueTrackCredential } from '@linearbits/shared/api/credentialsApi';
import { useLiveCatalog } from '@/content/catalogStore';
import { writeClipboardText } from '@/platform/clipboard';
import { useAccountQuery } from '@/platform/api/query/accountQuery';
import { courseEvidenceQuery } from '@/platform/api/queries/courseEvidenceQueries';
import { useAuthOptional } from '@/shell/auth';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { courseEvidenceGap } from './courseEvidenceSummary';

type Phase = 'idle' | 'issuing' | 'issued' | 'error';

/**
 * "Get course credential" when the learner has cleared a course (progress = 1).
 * Issuing is a Pro save, so a Free member's click opens the Pro chooser.
 */
export function IssueTrackCredentialButton({
  courseId,
  cleared,
}: {
  courseId: string;
  cleared: boolean;
}) {
  const credentialsOn = useFeatureFlag('credentials');
  const auth = useAuthOptional();
  const isAnonymous = auth?.isAnonymous ?? true;
  const access = usePersonalizationAccess({
    source: 'course-credential',
    title: 'Issue your course credential with Pro',
    lede: 'Pro issues verifiable credentials for the courses you clear and keeps them on your account.',
  });
  const { requireAccount } = access;
  // Issuing is a Pro save: the lock shows only once the plan has answered.
  const issueLocked = !access.canMark && !access.planUnresolved;
  const [phase, setPhase] = useState<Phase>('idle');
  const [slug, setSlug] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  // Owns the reset timer so rapid re-copies don't race and unmounting mid-toast
  // doesn't set state on an unmounted component.
  const copyResetTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (copyResetTimer.current !== null) window.clearTimeout(copyResetTimer.current);
    },
    [],
  );

  const eligible = cleared && !isAnonymous;
  // The server's verdict says which items it does not count yet (an
  // unverified pass, a run on an older version), so a learner who looks done
  // sees why the credential is not issued.
  const { data: evidence, refetch } = useAccountQuery(
    credentialsOn && eligible ? courseEvidenceQuery(courseId) : null,
  );
  const catalog = useLiveCatalog();
  const gap = evidence
    ? courseEvidenceGap(evidence, (id) => catalog.getItem(id)?.title ?? id)
    : null;

  // An issued slug belongs to one learner and one course. A sign-out, account
  // switch or a recycled row must not keep offering the previous credential's
  // verify link, and a POST still in flight across that change is dropped.
  const scope = `${auth?.userId ?? ''}:${courseId}`;
  const scopeRef = useRef(scope);
  const issuingRef = useRef(false);
  useEffect(() => {
    if (scopeRef.current === scope) return;
    scopeRef.current = scope;
    issuingRef.current = false;
    setPhase('idle');
    setSlug(null);
    setMessage('');
    setCopyState('idle');
  }, [scope]);

  const issue = useCallback(async () => {
    if (issuingRef.current) return;
    if (!requireAccount()) return;
    const requestedScope = scopeRef.current;
    issuingRef.current = true;
    setPhase('issuing');
    const res = await issueTrackCredential({ subjectId: courseId });
    if (scopeRef.current !== requestedScope) return;
    issuingRef.current = false;
    if (res.ok) {
      setSlug(res.data.publicSlug);
      setPhase('issued');
    } else {
      if (res.status === 409) void refetch();
      setMessage(
        res.status === 409
          ? 'Finish every required item first'
          : res.status === 401
            ? 'Sign in to issue credentials'
            : res.status === 402
              ? 'Credentials are part of Pro'
              : (res.error ?? 'Could not issue credential'),
      );
      setPhase('error');
    }
  }, [courseId, refetch, requireAccount]);

  const copyLink = useCallback(async () => {
    if (!slug) return;
    let ok = true;
    try {
      await writeClipboardText(absoluteVerifyUrl(slug));
    } catch {
      ok = false;
    }
    setCopyState(ok ? 'copied' : 'failed');
    if (copyResetTimer.current !== null) window.clearTimeout(copyResetTimer.current);
    copyResetTimer.current = window.setTimeout(() => setCopyState('idle'), 1500);
  }, [slug]);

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

  if (gap && phase !== 'issuing') {
    return (
      <Tooltip label={gap.detail}>
        <span role="status" aria-label={gap.detail} className={cn(base, 'text-ink3')}>
          <CircleDashedIcon className="h-3.5 w-3.5" aria-hidden />
          <span className="hidden sm:inline">{gap.short}</span>
        </span>
      </Tooltip>
    );
  }

  if (phase === 'error') {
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
    <Tooltip label="Issue a verifiable course-clear credential">
      <button
        tabIndex={0}
        type="button"
        onClick={() => void issue()}
        disabled={phase === 'issuing' || access.pending}
        aria-label={`Get course credential${issueLocked ? PRO_LOCK_SR_SUFFIX : ''}`}
        className={cn(base, 'text-ink2 hover:bg-panel hover:text-ink disabled:opacity-50')}
      >
        {phase === 'issuing' ? (
          <Loader2Icon className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <ProLockGlyph locked={issueLocked}>
            <BadgeCheckIcon className="h-3.5 w-3.5 text-accent" />
          </ProLockGlyph>
        )}
        <span className="hidden sm:inline">Get course credential</span>
      </button>
    </Tooltip>
  );
}
