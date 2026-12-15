import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, BadgeCheck, Check, Crown, Link2, Loader2, Medal, ShieldCheck } from 'lucide-react';
import { absoluteVerifyUrl } from '@linearbits/shared/api/appLinks';
import { claimCertification, type Credential } from '@linearbits/shared/api/credentialsApi';
import { pagePath } from '@/lib/navigation/appRoute';
import { copyText } from '@/platform/clipboard';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/shell/auth';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import {
  CERTIFICATE_CLAIMS,
  CERTIFICATION_ATTESTATION_UNAVAILABLE,
  CERTIFICATION_CLAIM_LIMIT_REACHED,
  certificationClaimErrorMessage,
} from '@/surfaces/learning/learn/certifications/certificationClaimCopy';
import { EagleMark } from '@/shell/EagleMark';
import {
  certificationTier,
  type CertificationTier,
} from '@/surfaces/learning/learn/certifications/certificationCatalog';
import { RUN_QUEUE_ID } from './DashboardRunQueue';
import { certificationStandingPercent } from '@/store/persistence/certifications';
import { useLearnProfile } from '@/store/persistence/learnProfile';
import { useWorkspaceNavigation } from '@/store/workspace';
import type {
  CertificationRequirement,
  CertificationStatus,
} from '@/store/persistence/certifications';
import { normalizeLearningProfile } from './learningInsights';
import { LearnWidget } from './widgets/LearnWidget';
import { useLearnerCertificates } from '@/surfaces/learning/learn/certifications/useLearnerCertificates';
import { usePersonalizationAccess } from '@/surfaces/learning/learn/marks/useProblemMarksAccount';
import './dashboard-certificates.css';

/** Local copy so the workspace boot graph does not load the credential verifier. */
function formatIssuedAt(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
}

function TierIcon({ tier, className }: { tier: CertificationTier; className?: string }) {
  if (tier === 'master') return <Crown className={className} aria-hidden />;
  if (tier === 'practitioner') return <Medal className={className} aria-hidden />;
  return <ShieldCheck className={className} aria-hidden />;
}

function holderName(profileName: string, authName: string | undefined): string {
  const fromAuth = authName?.trim();
  if (fromAuth) return fromAuth;
  const fromProfile = profileName.trim();
  if (fromProfile) return fromProfile;
  return 'LinearBits learner';
}

/** Requirement kinds earned from the queue on this page, not another route. */
const ON_PAGE_REQUIREMENTS: ReadonlySet<CertificationRequirement['kind']> = new Set([
  'day_streak',
  'daily_challenges',
  'review_reps',
]);

function continueForRequirement(
  kind: CertificationRequirement['kind'],
  nav: ReturnType<typeof useWorkspaceNavigation>,
): () => void {
  switch (kind) {
    case 'problems_solved':
      return () => nav.enterPlans();
    case 'courses_completed':
      return () => nav.enterCourseMap();
    case 'day_streak':
    case 'daily_challenges':
    case 'review_reps':
      // These are earned from today's queue. Where it shares the page, point
      // at it; on Analytics it does not, so go to My Learning.
      return () => {
        const queue = document.getElementById(RUN_QUEUE_ID);
        if (queue) queue.scrollIntoView({ behavior: 'smooth', block: 'start' });
        else nav.enterLearn();
      };
  }
}

function diplomaState(
  status: CertificationStatus,
  claimed: boolean,
): 'claimed' | 'ready' | 'progress' {
  if (claimed) return 'claimed';
  if (status.eligible) return 'ready';
  return 'progress';
}

function CertificateActions({
  status,
  signedIn,
  claimedKnown,
  claimedFailed,
  claimedCredential,
  attestationEnabled,
  onClaimed,
}: {
  status: CertificationStatus;
  signedIn: boolean;
  claimedKnown: boolean;
  claimedFailed: boolean;
  claimedCredential: Credential | undefined;
  attestationEnabled: boolean;
  onClaimed: (credential: Credential) => void;
}) {
  const nav = useWorkspaceNavigation();
  // The certifications page's gate: a claim is a Pro credential, not saved learning,
  // so a plan with personalization but not Pro was offered a claim the server refuses.
  const { canMark: hasClaimPlan, requireAccount } = usePersonalizationAccess({
    requiresPro: true,
    source: 'certifications-claim',
    title: 'Claim verified awards with Pro',
    lede: 'Pro includes hosted code verification and verified award claims.',
  });
  // Same allowance the certifications page honours: a Free claim allowance
  // (admin Usage limits → Certificate claims above 0) claims without Pro.
  const claimMeter = useOptionalEntitlements()?.meter(CERTIFICATE_CLAIMS);
  const claimTaster = Boolean(claimMeter && (claimMeter.unlimited || claimMeter.limit > 0));
  const canClaim = hasClaimPlan || claimTaster;
  const { navigateToAppUrl } = nav;
  const [phase, setPhase] = useState<'idle' | 'claiming' | 'claimed' | 'error'>(
    claimedCredential ? 'claimed' : 'idle',
  );
  const [slug, setSlug] = useState<string | null>(claimedCredential?.publicSlug ?? null);
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState<'idle' | 'copied' | 'failed'>('idle');
  const copyResetTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (copyResetTimer.current !== null) window.clearTimeout(copyResetTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!claimedCredential) {
      setSlug(null);
      setPhase('idle');
      setCopied('idle');
      setMessage('');
      return;
    }
    setSlug(claimedCredential.publicSlug);
    setPhase('claimed');
  }, [claimedCredential]);

  const claim = useCallback(async () => {
    if (!claimTaster && !requireAccount()) return;
    setPhase('claiming');
    setMessage('');
    const res = await claimCertification(status.id);
    if (res.ok) {
      setSlug(res.data.publicSlug);
      setPhase('claimed');
      onClaimed(res.data);
      return;
    }
    setMessage(
      res.status === 402 && claimTaster
        ? CERTIFICATION_CLAIM_LIMIT_REACHED
        : certificationClaimErrorMessage(res.status, res.error),
    );
    setPhase('error');
    if (res.status === 402) requireAccount();
  }, [claimTaster, onClaimed, requireAccount, status.id]);

  const copyLink = useCallback(async () => {
    if (!slug) return;
    const ok = await copyText(absoluteVerifyUrl(slug));
    setCopied(ok ? 'copied' : 'failed');
    if (copyResetTimer.current !== null) window.clearTimeout(copyResetTimer.current);
    copyResetTimer.current = window.setTimeout(() => setCopied('idle'), 1800);
  }, [slug]);

  if (phase === 'claimed' && slug) {
    return (
      <div className="learn-cert__actions">
        <button
          type="button"
          className="learn-cert__cta"
          onClick={() => navigateToAppUrl(`${pagePath('verify')}/${encodeURIComponent(slug)}`)}
        >
          <BadgeCheck className="h-4 w-4" aria-hidden />
          View certificate
        </button>
        <button
          type="button"
          className="learn-cert__cta learn-cert__cta--ghost"
          onClick={() => void copyLink()}
        >
          {copied === 'copied' ? (
            <Check className="h-4 w-4" aria-hidden />
          ) : (
            <Link2 className="h-4 w-4" aria-hidden />
          )}
          {copied === 'copied'
            ? 'Link copied'
            : copied === 'failed'
              ? 'Copy failed'
              : 'Copy share link'}
        </button>
        <span className="sr-only" role="status" aria-live="polite">
          {copied === 'copied'
            ? 'Share link copied'
            : copied === 'failed'
              ? 'Could not copy link'
              : ''}
        </span>
      </div>
    );
  }

  if (!status.eligible) {
    const nextReq = status.statuses.find((req) => !req.met);
    return (
      <div className="learn-cert__actions">
        <p className="learn-cert__standing">
          {certificationStandingPercent(status.completion, status.eligible)}% toward this award
        </p>
        {nextReq ? (
          <button
            type="button"
            className="learn-cert__cta"
            onClick={continueForRequirement(nextReq.requirement.kind, nav)}
          >
            {/* Name the destination: three of the five kinds now scroll to
                today's queue on this page rather than navigating. */}
            {ON_PAGE_REQUIREMENTS.has(nextReq.requirement.kind)
              ? 'Go to today’s queue'
              : 'Continue practice'}
          </button>
        ) : null}
      </div>
    );
  }

  if (!signedIn) {
    return (
      <div className="learn-cert__actions">
        <button
          type="button"
          className="learn-cert__cta"
          onClick={() => openAuthDialog({ tab: 'signup', source: 'dashboard-certificates' })}
        >
          <ShieldCheck className="h-4 w-4" aria-hidden />
          Sign in and get Pro to claim
        </button>
      </div>
    );
  }

  if (!canClaim) {
    return (
      <button type="button" className="learn-cert__cta" onClick={requireAccount}>
        Get Pro to claim this award
      </button>
    );
  }

  if (!claimedKnown && phase === 'idle') {
    return (
      <p className="learn-cert__standing">
        {claimedFailed ? 'Could not check your awards' : 'Checking your awards…'}
      </p>
    );
  }

  if (!attestationEnabled) {
    return <p className="learn-cert__standing">{CERTIFICATION_ATTESTATION_UNAVAILABLE}</p>;
  }

  return (
    <div className="learn-cert__actions">
      {phase === 'error' && message ? (
        <p className="learn-cert__error" role="alert">
          {message}
        </p>
      ) : null}
      <button
        type="button"
        className="learn-cert__cta"
        disabled={phase === 'claiming'}
        onClick={() => void claim()}
      >
        {phase === 'claiming' ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Award className="h-4 w-4" aria-hidden />
        )}
        {phase === 'error' ? 'Retry claim' : 'Claim award'}
      </button>
    </div>
  );
}

function Diploma({
  status,
  claimed,
  confirming,
  credential,
  name,
}: {
  status: CertificationStatus;
  claimed: boolean;
  confirming: boolean;
  credential: Credential | undefined;
  name: string;
}) {
  const tier = certificationTier(status.id);
  const state = diplomaState(status, claimed);
  const nextReq = status.statuses.find((req) => !req.met);
  const earnedCopy = claimed
    ? 'has been awarded'
    : confirming
      ? 'is confirming the award'
      : status.eligible
        ? 'is ready to claim'
        : 'is working toward';

  return (
    <article className="learn-cert__diploma" data-state={state} aria-labelledby="learn-cert-title">
      <div className="learn-cert__frame">
        <header className="learn-cert__brand">
          <EagleMark className="learn-cert__mark" />
          <div>
            <p className="learn-cert__issuer">LinearBits</p>
            <p className="learn-cert__kind">Certificate of Achievement</p>
          </div>
        </header>

        <p className="learn-cert__presents">This certifies that</p>
        <p className="learn-cert__name">{name}</p>
        <p className="learn-cert__earned">{earnedCopy}</p>
        <h3 id="learn-cert-title" className="learn-cert__title">
          {status.title}
        </h3>
        <p className="learn-cert__lede">{status.description}</p>

        {state === 'progress' && nextReq ? (
          <p className="learn-cert__next-req">
            Next: {nextReq.label} · {nextReq.progress}/{nextReq.target}
          </p>
        ) : null}

        <footer className="learn-cert__colophon">
          <div>
            <span>Issued</span>
            <strong>
              {claimed && credential ? formatIssuedAt(credential.issuedAt) : 'Pending claim'}
            </strong>
          </div>
          <div className="learn-cert__seal" data-tier={tier} aria-hidden>
            <TierIcon tier={tier} className="h-5 w-5" />
          </div>
          <div>
            <span>Proof</span>
            <strong>{claimed ? 'Signed award' : `Rules v${status.version}`}</strong>
          </div>
        </footer>
      </div>
    </article>
  );
}

/** Diploma vault on My Learning — claimed awards, next unlock, claim and share. */
export function DashboardCertificates() {
  const enabled = useFeatureFlag('certifications');
  const attestationEnabled = useFeatureFlag('run_attestation');
  const nav = useWorkspaceNavigation();
  const { enterCertifications } = nav;
  const auth = useAuthOptional();
  const storedProfile = useLearnProfile();
  const certs = useLearnerCertificates({ enabled });
  const [focusId, setFocusId] = useState<string | null>(null);
  const featured = useMemo(() => {
    if (focusId) return certs.statuses.find((status) => status.id === focusId) ?? certs.featured;
    return certs.featured;
  }, [certs.featured, certs.statuses, focusId]);

  if (!enabled || !featured) return null;

  const name = holderName(
    normalizeLearningProfile(storedProfile.profile).learnerName,
    auth?.profile?.display_name,
  );
  const featuredCredential = certs.claimedKnown ? certs.claimedById[featured.id] : undefined;
  const featuredClaimed = Boolean(featuredCredential);
  // The full diploma frame is earned: it renders only once a track is ready to
  // claim or already claimed. Until then the section stays a compact row.
  const showDiploma = featuredClaimed || featured.eligible;
  const nextReq = featured.statuses.find((req) => !req.met);

  return (
    <LearnWidget
      id="certs"
      className="learn-cert"
      title="Certificates"
      sensitive
      stat={`${certs.claimedCount} claimed${certs.eligibleCount > 0 ? ` · ${certs.eligibleCount} ready` : ''}`}
      action={
        <button type="button" className="lw-btn" data-weight="ghost" onClick={enterCertifications}>
          All tracks
        </button>
      }
      {...(showDiploma ? { dataAttrs: { 'data-diploma': 'true' } } : {})}
    >
      {certs.claimedPhase === 'error' ? (
        <p role="status" className="learn-cert__notice">
          We could not load your claimed awards.
          <button type="button" className="learn-cert__notice-action" onClick={certs.reload}>
            Retry
          </button>
        </p>
      ) : null}
      {certs.standingFailed ? (
        <p role="status" className="learn-cert__notice">
          We could not load your verified progress.
          <button
            type="button"
            className="learn-cert__notice-action"
            onClick={certs.reloadStanding}
          >
            Retry verified progress
          </button>
        </p>
      ) : null}

      {showDiploma ? (
        <>
          <Diploma
            status={featured}
            claimed={featuredClaimed}
            confirming={
              certs.signedIn &&
              !certs.claimedKnown &&
              certs.claimedPhase !== 'error' &&
              featured.eligible
            }
            credential={featuredCredential}
            name={name}
          />

          <CertificateActions
            key={featured.id}
            status={featured}
            signedIn={certs.signedIn}
            claimedKnown={certs.claimedKnown}
            claimedFailed={certs.claimedPhase === 'error'}
            claimedCredential={featuredCredential}
            attestationEnabled={attestationEnabled}
            onClaimed={certs.onClaimed}
          />
        </>
      ) : (
        <div className="learn-cert__compact">
          <span
            className="learn-cert__seal learn-cert__compact-seal"
            data-tier={certificationTier(featured.id)}
            aria-hidden
          >
            <TierIcon tier={certificationTier(featured.id)} className="h-4 w-4" />
          </span>
          <p className="learn-cert__compact-copy">
            <strong>{featured.title}</strong> —{' '}
            {featured.revoked ? (
              'Revoked'
            ) : (
              <>
                {certificationStandingPercent(featured.completion, featured.eligible)}%{' '}
                {certs.claimedCount > 0 ? 'toward this award' : 'toward your first award'}
              </>
            )}
          </p>
          {nextReq ? (
            <button
              type="button"
              className="learn-cert__cta"
              onClick={continueForRequirement(nextReq.requirement.kind, nav)}
            >
              {ON_PAGE_REQUIREMENTS.has(nextReq.requirement.kind)
                ? 'Go to today’s queue'
                : 'Continue practice'}
            </button>
          ) : null}
        </div>
      )}

      <ol className="learn-cert__ladder" aria-label="Certifications">
        {certs.statuses.map((status) => {
          const claimed = Boolean(certs.claimedById[status.id]);
          const tier = certificationTier(status.id);
          const selected = status.id === featured.id;
          return (
            <li key={status.id}>
              <button
                type="button"
                className="learn-cert__rung"
                data-state={diplomaState(status, claimed)}
                data-selected={selected ? '' : undefined}
                aria-pressed={selected}
                onClick={() => setFocusId(status.id)}
              >
                <span className="learn-cert__rung-icon">
                  <TierIcon tier={tier} className="h-4 w-4" />
                </span>
                <span className="learn-cert__rung-copy">
                  <strong>{status.title}</strong>
                  <small>
                    {claimed
                      ? 'Claimed'
                      : status.revoked
                        ? 'Revoked'
                        : status.eligible
                          ? attestationEnabled
                            ? 'Ready to claim'
                            : 'Practice recorded'
                          : `${certificationStandingPercent(status.completion, status.eligible)}%`}
                  </small>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </LearnWidget>
  );
}
