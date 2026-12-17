import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  BadgeCheck,
  Check,
  ChevronDown,
  CircleDashed,
  Crown,
  Eye,
  FileCheck2,
  Fingerprint,
  Info,
  Link2,
  Linkedin,
  Loader2,
  Lock,
  Mail,
  Medal,
  Printer,
  Share2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { type Credential, claimCertification } from '@linearbits/shared/api/credentialsApi';
import { CredentialControls } from './CredentialControls';
import { writeClipboardText } from '@/platform/clipboard';
import { useSeoRoute } from '@/hooks/useSeoRoute';
import { breadcrumbNode, itemListNode, learningResourceNode, webPageNode } from '@/lib/seo';
import { pagePath } from '@/lib/navigation/appRoute';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useAuthOptional } from '@/shell/auth';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useLearnerCertificates } from './useLearnerCertificates';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import {
  CERTIFICATE_CLAIMS,
  CERTIFICATION_ATTESTATION_UNAVAILABLE,
  CERTIFICATION_CLAIM_LIMIT_REACHED,
  certificationClaimErrorMessage,
} from './certificationClaimCopy';
import {
  CERTIFICATION_RULES,
  certificationStandingPercent,
  type CertificationRequirement,
  type CertificationStatus,
  type RequirementStatus,
} from '@/store/persistence/certifications';
import { CERTIFICATIONS_PROMISE } from '@/lib/seo/site';
import { useWorkspaceNavigation } from '@/store/workspace';
import { certificationTier, type CertificationTier } from './certificationCatalog';
import {
  TRACK_FILTERS,
  filterCounts,
  formatIssuedDate,
  generateVerificationHash,
  matchesFilter,
  nextStep,
  remainingLabel,
  requirementEvidence,
  requirementKindTitle,
  requirementKinds,
  requirementTargetFor,
  shareLinks,
  trackState,
  type TrackFilter,
  type TrackState,
} from './certificationInsights';
import './certifications.css';
import { completionPercent } from '@/lib/utils/completionPercent';
import { LearnClusterBar } from '@/components/shared/LearnClusterScaffold';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

type ClaimPhase = 'idle' | 'claiming' | 'claimed' | 'error';
const STATE_LABEL: Record<TrackState, string> = {
  claimed: 'Claimed',
  revoked: 'Revoked',
  ready: 'Ready to claim',
  in_progress: 'In progress',
  locked: 'Not started',
};

function TierIcon({ tier, className }: { tier: CertificationTier; className?: string }) {
  if (tier === 'master') return <Crown className={className} aria-hidden />;
  if (tier === 'practitioner') return <Medal className={className} aria-hidden />;
  if (tier === 'foundations') return <ShieldCheck className={className} aria-hidden />;
  return <Award className={className} aria-hidden />;
}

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
      return () => nav.enterLearn();
  }
}

/** SVG ring that reads the track's standing at a glance. */
function StandingRing({
  percent,
  state,
  tier,
}: {
  percent: number;
  state: TrackState;
  tier: CertificationTier;
}) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dash = (Math.min(100, Math.max(0, percent)) / 100) * circumference;
  return (
    <span className="cert-ring" data-state={state} aria-hidden>
      <svg viewBox="0 0 64 64" className="cert-ring__svg">
        <circle className="cert-ring__track" cx="32" cy="32" r={radius} />
        <circle
          className="cert-ring__fill"
          cx="32"
          cy="32"
          r={radius}
          strokeDasharray={`${dash} ${circumference - dash}`}
        />
      </svg>
      <span className="cert-ring__icon">
        {state === 'claimed' ? (
          <BadgeCheck className="h-5 w-5" aria-hidden />
        ) : (
          <TierIcon tier={tier} className="h-5 w-5" />
        )}
      </span>
    </span>
  );
}

function RequirementRow({
  status,
  claimed,
  onContinue,
}: {
  status: RequirementStatus;
  claimed: boolean;
  onContinue?: () => void;
}) {
  const pct = status.met ? 100 : completionPercent(status.progress, status.target);
  const hintId = useId();
  const done = status.met || claimed;
  return (
    <li className="cert-req" data-met={done ? 'true' : 'false'}>
      <span className="cert-req__mark">
        {done ? (
          <BadgeCheck className="h-4 w-4" aria-hidden />
        ) : (
          <CircleDashed className="h-4 w-4" aria-hidden />
        )}
      </span>
      <div className="cert-req__body">
        <div className="cert-req__head">
          {done || !onContinue ? (
            <span className="cert-req__label">{status.label}</span>
          ) : (
            <button type="button" onClick={onContinue} className="cert-req__label cert-req__link">
              <span className="truncate">{status.label}</span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden />
            </button>
          )}
          <span className="cert-req__hint">
            <button
              type="button"
              className="cert-req__info"
              aria-label={`What counts for “${status.label}”`}
              aria-describedby={hintId}
            >
              <Info className="h-3.5 w-3.5" aria-hidden />
            </button>
            <span role="tooltip" id={hintId} className="cert-req__tooltip">
              {requirementEvidence(status.requirement.kind)}
            </span>
          </span>
          <span className="cert-req__count">
            {status.progress}
            <span className="cert-req__count-sep">/</span>
            {status.target}
          </span>
        </div>
        <div
          className="cert-req__track"
          role="progressbar"
          aria-label={status.label}
          aria-valuemin={0}
          aria-valuemax={status.target}
          aria-valuenow={status.progress}
        >
          <div className="cert-req__fill" style={{ width: `${done ? 100 : pct}%` }} />
        </div>
        {!done ? <span className="cert-req__remaining">{remainingLabel(status)}</span> : null}
      </div>
    </li>
  );
}

type CopyState = 'idle' | 'copied' | 'failed';

function useCopy(): [CopyState, (text: string) => Promise<void>] {
  const [copied, setCopied] = useState<CopyState>('idle');
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  // A refused clipboard used to do nothing at all: the learner clicked "Copy
  // link" and could not tell whether the link was on their clipboard.
  const copy = useCallback(async (text: string) => {
    let next: CopyState = 'copied';
    try {
      await writeClipboardText(text);
    } catch {
      next = 'failed';
    }
    setCopied(next);
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied('idle'), 1500);
  }, []);
  return [copied, copy];
}

function copyLabel(state: CopyState): string {
  return state === 'copied' ? 'Link copied' : state === 'failed' ? 'Copy failed' : 'Copy link';
}

function ShareMenu({
  status,
  credential,
}: {
  status: CertificationStatus;
  credential: Credential;
}) {
  const [open, setOpen] = useState(false);
  const [copied, copy] = useCopy();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const links = useMemo(() => shareLinks(status, credential), [credential, status]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // The options unmount with the panel; take the focus back to Share.
      if (root.current?.contains(document.activeElement)) trigger.current?.focus();
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="cert-share" ref={root}>
      {/* A disclosure, not a menu: the options are plain buttons and links
          reached with Tab, which needs no arrow-key menu contract. */}
      <button
        ref={trigger}
        type="button"
        className="cert-card__cta cert-card__cta--ghost"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <Share2 className="h-4 w-4" aria-hidden />
        Share
        <ChevronDown className="h-3.5 w-3.5" aria-hidden />
      </button>
      {open ? (
        <div
          id={panelId}
          role="group"
          className="cert-share__menu"
          aria-label={`Share ${status.title}`}
        >
          <button
            type="button"
            className="cert-share__item"
            onClick={() => void copy(links.verifyUrl)}
          >
            {copied === 'copied' ? (
              <Check className="h-4 w-4" aria-hidden />
            ) : (
              <Link2 className="h-4 w-4" aria-hidden />
            )}
            {copyLabel(copied)}
          </button>
          <a
            className="cert-share__item"
            href={links.linkedInAddToProfile}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Linkedin className="h-4 w-4" aria-hidden />
            Add to LinkedIn profile
          </a>
          <a
            className="cert-share__item"
            href={links.linkedInFeedShare}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Linkedin className="h-4 w-4" aria-hidden />
            Share to LinkedIn feed
          </a>
          <a
            className="cert-share__item"
            href={links.xPost}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Share2 className="h-4 w-4" aria-hidden />
            Post on X
          </a>
          <a className="cert-share__item" href={links.mailto}>
            <Mail className="h-4 w-4" aria-hidden />
            Send by email
          </a>
        </div>
      ) : null}
    </div>
  );
}

function CertificatePreviewModal({
  status,
  credential,
  onClose,
}: {
  status: CertificationStatus;
  credential: Credential;
  onClose: () => void;
}) {
  const [copied, copy] = useCopy();
  const auth = useAuthOptional();
  const dialogRef = useRef<HTMLDivElement>(null);
  const learnerName =
    auth?.profile?.display_name?.trim() ||
    auth?.profile?.email?.trim() ||
    (auth?.userId ? `Learner ${auth.userId.slice(0, 6)}` : 'Verified Learner');
  const links = shareLinks(status, credential);
  const hash = generateVerificationHash(credential.publicSlug, credential.issuedAt);

  useBodyScrollLock(true);
  useFocusTrap(true, dialogRef, { onEscape: onClose });

  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  return (
    <div
      className="cert-preview-scrim"
      role="dialog"
      aria-modal="true"
      aria-label={`${status.title} certificate preview`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} className="cert-preview-dialog">
        <div className="cert-preview-card cert-foil-border">
          <div className="cert-preview-card__seal">
            <Award className="h-8 w-8" aria-hidden />
          </div>
          <p className="cert-preview-card__subhead">Certificate of Mastery</p>
          <h2 className="cert-preview-card__title">{status.title}</h2>
          <div className="cert-preview-card__recipient">
            <span className="cert-preview-card__recipient-label">Awarded to</span>
            <span className="cert-preview-card__recipient-name">{learnerName}</span>
          </div>

          <div className="cert-preview-card__details">
            <div className="cert-preview-card__detail-item">
              <span className="cert-preview-card__detail-label">Issued</span>
              <span className="cert-preview-card__detail-value">
                {formatIssuedDate(credential.issuedAt)}
              </span>
            </div>
            <div className="cert-preview-card__detail-item">
              <span className="cert-preview-card__detail-label">Verification Hash</span>
              <span className="cert-preview-card__detail-value">{hash}</span>
            </div>
            <div className="cert-preview-card__detail-item">
              <span className="cert-preview-card__detail-label">Credential ID</span>
              <span className="cert-preview-card__detail-value">{credential.publicSlug}</span>
            </div>
          </div>

          <div className="cert-preview-card__actions">
            <button type="button" className="cert-card__cta" onClick={handlePrint}>
              <Printer className="h-4 w-4" aria-hidden />
              Print / PDF
            </button>
            <button
              type="button"
              className="cert-card__cta cert-card__cta--ghost"
              onClick={() => void copy(links.verifyUrl)}
            >
              {copied === 'copied' ? (
                <Check className="h-4 w-4" aria-hidden />
              ) : (
                <Link2 className="h-4 w-4" aria-hidden />
              )}
              {copyLabel(copied)}
            </button>
            <button
              type="button"
              className="cert-card__cta cert-card__cta--ghost"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function ClaimFooter({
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
  /** False while the claimed-credential list is loading or failed to load. */
  claimedKnown: boolean;
  claimedFailed: boolean;
  claimedCredential: Credential | undefined;
  attestationEnabled: boolean;
  onClaimed: (credential: Credential) => void;
}) {
  const { navigateToAppUrl } = useWorkspaceNavigation();
  const { canMark: hasClaimPlan, requireAccount } = usePersonalizationAccess({
    requiresPro: true,
    source: 'certifications-claim',
    title: 'Claim verified awards with Pro',
    lede: 'Pro includes hosted code verification and verified award claims.',
  });
  // A Free claim allowance (admin Usage limits → Certificate claims above 0)
  // claims without Pro; the server meters it.
  const claimMeter = useOptionalEntitlements()?.meter(CERTIFICATE_CLAIMS);
  const claimTaster = Boolean(claimMeter && (claimMeter.unlimited || claimMeter.limit > 0));
  const canClaim = hasClaimPlan || claimTaster;
  const [phase, setPhase] = useState<ClaimPhase>(claimedCredential ? 'claimed' : 'idle');
  const [message, setMessage] = useState('');
  const [copied, copy] = useCopy();
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    setPhase(claimedCredential ? 'claimed' : 'idle');
  }, [claimedCredential]);

  const claim = useCallback(async () => {
    if (!claimTaster && !requireAccount()) return;
    setPhase('claiming');
    setMessage('');
    const res = await claimCertification(status.id);
    if (res.ok) {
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

  if (claimedCredential) {
    const slug = claimedCredential.publicSlug;
    const openVerify = () => navigateToAppUrl(`${pagePath('verify')}/${encodeURIComponent(slug)}`);
    const links = shareLinks(status, claimedCredential);
    return (
      <>
        <div className="cert-card__actions">
          <button type="button" onClick={openVerify} className="cert-card__cta">
            <BadgeCheck className="h-4 w-4" aria-hidden />
            View certificate
          </button>
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="cert-card__cta cert-card__cta--ghost"
          >
            <Eye className="h-4 w-4" aria-hidden />
            Preview award
          </button>
          <button
            type="button"
            onClick={() => void copy(links.verifyUrl)}
            className="cert-card__cta cert-card__cta--ghost"
          >
            {copied === 'copied' ? (
              <Check className="h-4 w-4" aria-hidden />
            ) : (
              <Link2 className="h-4 w-4" aria-hidden />
            )}
            {copyLabel(copied)}
          </button>
          <ShareMenu status={status} credential={claimedCredential} />
        </div>
        <CredentialControls
          credential={claimedCredential}
          onRotated={onClaimed}
          onRevoked={onClaimed}
        />
        {previewOpen ? (
          <CertificatePreviewModal
            status={status}
            credential={claimedCredential}
            onClose={() => setPreviewOpen(false)}
          />
        ) : null}
      </>
    );
  }

  if (status.revoked) return <p className="cert-card__muted">This award was revoked.</p>;

  if (!status.eligible) {
    const step = nextStep(status);
    return (
      <div className="cert-card__standing">
        <span className="cert-card__pct">
          {certificationStandingPercent(status.completion, status.eligible)}%
        </span>
        {step ? <span className="cert-card__step">{step.label}</span> : null}
      </div>
    );
  }

  if (!signedIn) {
    return (
      <button
        type="button"
        onClick={() => openAuthDialog({ tab: 'signup', source: 'certifications-claim' })}
        className="cert-card__cta"
      >
        <ShieldCheck className="h-4 w-4" aria-hidden />
        Sign in and get Pro to claim
      </button>
    );
  }

  if (!canClaim) {
    return (
      <button type="button" onClick={requireAccount} className="cert-card__cta">
        Get Pro to claim this award
      </button>
    );
  }

  // Offering Claim before the credential list lands re-prompts for an award the
  // learner already holds, and the server answers that with a misleading 409.
  if (!claimedKnown && phase === 'idle') {
    return (
      <span className="text-sm text-ink3">
        {claimedFailed ? 'Could not check your awards' : 'Checking your awards…'}
      </span>
    );
  }

  if (!attestationEnabled) {
    return <p className="cert-card__muted">{CERTIFICATION_ATTESTATION_UNAVAILABLE}</p>;
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      {phase === 'error' && message ? (
        <p className="cert-card__error" role="alert">
          {message}
        </p>
      ) : null}
      <button
        type="button"
        onClick={() => void claim()}
        disabled={phase === 'claiming'}
        className="cert-card__cta cert-card__cta--pulse"
      >
        {phase === 'claiming' ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <Sparkles className="h-4 w-4" aria-hidden />
        )}
        {phase === 'error' ? 'Retry claim' : 'Claim award'}
      </button>
    </div>
  );
}

function CertificationCard({
  status,
  state,
  signedIn,
  claimedKnown,
  claimedFailed,
  claimedCredential,
  attestationEnabled,
  isNext,
  onClaimed,
}: {
  status: CertificationStatus;
  state: TrackState;
  signedIn: boolean;
  claimedKnown: boolean;
  claimedFailed: boolean;
  claimedCredential: Credential | undefined;
  attestationEnabled: boolean;
  isNext: boolean;
  onClaimed: (credential: Credential) => void;
}) {
  const nav = useWorkspaceNavigation();
  const tier = certificationTier(status.id);
  const claimed = state === 'claimed';
  const percent = claimed ? 100 : certificationStandingPercent(status.completion, status.eligible);
  const metCount = status.statuses.filter((s) => s.met).length;

  return (
    <article
      className="cert-card"
      data-state={state}
      data-next={isNext || undefined}
      id={`track-${status.id}`}
    >
      <div className="cert-card__badges">
        <span className="cert-card__badge" data-tone={state}>
          {STATE_LABEL[state]}
        </span>
        {isNext && !claimed ? (
          <span className="cert-card__badge cert-card__badge--next">Up next</span>
        ) : null}
      </div>
      <header className="cert-card__head">
        <StandingRing percent={percent} state={state} tier={tier} />
        <div className="min-w-0">
          <p className="cert-card__tier">{tier === 'default' ? 'Track' : tier}</p>
          <h2 className="cert-card__title">{status.title}</h2>
          <p className="cert-card__desc">{status.description}</p>
        </div>
      </header>
      <p className="cert-card__meta">
        <span>
          {metCount}/{status.statuses.length} requirements met
        </span>
        {claimedCredential ? (
          <span>Issued {formatIssuedDate(claimedCredential.issuedAt)}</span>
        ) : (
          <span>Rules v{status.version}</span>
        )}
      </p>
      <ul className="cert-card__reqs">
        {status.statuses.map((req) => {
          // Spread rather than pass `undefined`: `exactOptionalPropertyTypes`
          // treats an explicit undefined as a value, which an optional prop
          // does not accept.
          const onContinue =
            req.met || claimed ? undefined : continueForRequirement(req.requirement.kind, nav);
          return (
            <RequirementRow
              key={req.label}
              status={req}
              claimed={claimed}
              {...(onContinue ? { onContinue } : {})}
            />
          );
        })}
      </ul>
      <footer className="cert-card__footer">
        <ClaimFooter
          status={status}
          signedIn={signedIn}
          claimedKnown={claimedKnown}
          claimedFailed={claimedFailed}
          claimedCredential={claimedCredential}
          attestationEnabled={attestationEnabled}
          onClaimed={onClaimed}
        />
      </footer>
    </article>
  );
}

/** Three-rung ladder in the hero: each rung jumps to its card. */
function Ladder({
  statuses,
  claimedById,
  nextId,
  onJump,
}: {
  statuses: readonly CertificationStatus[];
  claimedById: Record<string, Credential>;
  nextId: string | null;
  onJump: (id: string) => void;
}) {
  return (
    <ol className="cert-ladder" aria-label="Certification ladder">
      {statuses.map((status, index) => {
        const state = trackState(status, claimedById);
        const percent =
          state === 'claimed'
            ? 100
            : certificationStandingPercent(status.completion, status.eligible);
        return (
          <li key={status.id} className="cert-ladder__rung" data-state={state}>
            <button
              type="button"
              className="cert-ladder__button"
              onClick={() => onJump(status.id)}
              aria-current={status.id === nextId ? 'step' : undefined}
            >
              <span className="cert-ladder__dot">
                {state === 'claimed' ? (
                  <Check className="h-3.5 w-3.5" aria-hidden />
                ) : state === 'locked' ? (
                  <Lock className="h-3 w-3" aria-hidden />
                ) : (
                  <TierIcon tier={certificationTier(status.id)} className="h-3.5 w-3.5" />
                )}
              </span>
              <span className="cert-ladder__text">
                <span className="cert-ladder__step">Rung {index + 1}</span>
                <span className="cert-ladder__title">{status.title.replace(/^DSA\s+/, '')}</span>
                <span className="cert-ladder__pct">
                  {status.revoked ? 'Revoked' : `${percent}%`}
                </span>
              </span>
            </button>
            {index < statuses.length - 1 ? (
              <span className="cert-ladder__rail" aria-hidden>
                <span className="cert-ladder__rail-fill" style={{ width: `${percent}%` }} />
              </span>
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

function Spotlight({
  status,
  state,
  claimedKnown,
  onJump,
}: {
  status: CertificationStatus;
  state: TrackState;
  claimedKnown: boolean;
  onJump: (id: string) => void;
}) {
  const nav = useWorkspaceNavigation();
  const sortedUnmet = useMemo(
    () =>
      status.statuses
        .filter((s) => !s.met)
        .sort((a, b) => a.target - a.progress - (b.target - b.progress)),
    [status.statuses],
  );
  const step = nextStep(status);
  const percent = certificationStandingPercent(status.completion, status.eligible);
  const jump = () => onJump(status.id);

  return (
    <section
      className="cert-spotlight"
      aria-labelledby="cert-spotlight-title"
      {...tourAnchor(TOUR_ANCHORS.certificationsNext)}
    >
      <div className="cert-spotlight__copy">
        <p className="cert-spotlight__eyebrow">
          <Sparkles className="h-3.5 w-3.5" aria-hidden />
          {state === 'ready' ? 'Ready to claim' : 'Up next'}
        </p>
        <h2 id="cert-spotlight-title" className="cert-spotlight__title">
          {state === 'ready'
            ? `${status.title} is ready to claim`
            : step
              ? `Next step for ${status.title}: ${step.label}`
              : status.title}
        </h2>
        <p className="cert-spotlight__desc">
          {state === 'ready'
            ? 'Every requirement is met on this device. Claim it to mint a signed, shareable award.'
            : `You are ${percent}% of the way there. Every requirement must be met; the closest is listed first.`}
        </p>
        <div className="cert-spotlight__actions">
          {state === 'ready' ? (
            <button type="button" className="cert-card__cta" onClick={jump}>
              <BadgeCheck className="h-4 w-4" aria-hidden />
              {claimedKnown ? 'Go to claim' : 'Open track'}
            </button>
          ) : step ? (
            <button
              type="button"
              className="cert-card__cta"
              onClick={continueForRequirement(step.requirement.requirement.kind, nav)}
            >
              Continue
              <ArrowUpRight className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
          <button type="button" className="cert-card__cta cert-card__cta--ghost" onClick={jump}>
            See all requirements
          </button>
        </div>
      </div>
      {sortedUnmet.length > 0 ? (
        <ul className="cert-spotlight__chips" aria-label="Remaining requirements">
          {sortedUnmet.map((req) => (
            <li key={req.label}>
              <button
                type="button"
                className="cert-chip"
                onClick={continueForRequirement(req.requirement.kind, nav)}
              >
                <span className="cert-chip__label">{req.label}</span>
                <span className="cert-chip__value">{remainingLabel(req)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function CompareTable({
  statuses,
  claimedById,
}: {
  statuses: readonly CertificationStatus[];
  claimedById: Record<string, Credential>;
}) {
  const kinds = requirementKinds(statuses);
  const first = statuses[0];
  if (!first) return null;
  return (
    <section
      className="cert-compare"
      aria-labelledby="cert-compare-title"
      {...tourAnchor(TOUR_ANCHORS.certificationsCompare)}
    >
      <div className="cert-section__head">
        <h2 id="cert-compare-title" className="cert-section__title">
          Compare tracks
        </h2>
        <p className="cert-section__desc">
          Each rung raises every threshold. Your current evidence is shown against each target.
        </p>
      </div>
      <div className="cert-compare__scroll">
        <table className="cert-compare__table">
          <thead>
            <tr>
              <th scope="col">Requirement</th>
              <th scope="col" className="cert-compare__you">
                You
              </th>
              {statuses.map((status) => (
                <th scope="col" key={status.id} data-state={trackState(status, claimedById)}>
                  {status.title.replace(/^DSA\s+/, '')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {kinds.map((kind) => {
              // Per-track progress is capped at its target, so the largest cap
              // across tracks is the closest thing to the raw evidence count.
              const rawMine = Math.max(
                0,
                ...statuses.flatMap((s) =>
                  s.statuses.filter((r) => r.requirement.kind === kind).map((r) => r.progress),
                ),
              );
              return (
                <tr key={kind}>
                  <th scope="row">{requirementKindTitle(kind)}</th>
                  <td className="cert-compare__you">{rawMine}</td>
                  {statuses.map((status) => {
                    const target = requirementTargetFor(status, kind);
                    const met = target !== null && rawMine >= target;
                    return (
                      <td key={status.id} data-met={target === null ? undefined : met}>
                        {target === null ? (
                          <span className="cert-compare__na">—</span>
                        ) : (
                          <>
                            {met ? <Check className="h-3.5 w-3.5" aria-label="met" /> : null}
                            {target}
                          </>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function HowItWorks({ attestationEnabled }: { attestationEnabled: boolean }) {
  const steps = [
    {
      icon: <FileCheck2 className="h-5 w-5" aria-hidden />,
      title: 'Evidence is server-owned',
      body: 'Signed-in progress and claims use the same recorded runs, course completions, streaks, and reviews.',
    },
    {
      icon: <Fingerprint className="h-5 w-5" aria-hidden />,
      title: 'Awards are signed',
      body: 'Each award carries a signed statement of the evidence hash, the rules version and the issue date. Rules never change in place: a new version is a new rule set.',
    },
    {
      icon: <ShieldCheck className="h-5 w-5" aria-hidden />,
      title: 'Anyone can verify',
      body: attestationEnabled
        ? 'Your share link opens a public verify page that checks the signature and current status without a sign-in. Revoked awards say so.'
        : 'Verification links open a public page anyone can check. Signed awards need trusted-run verification, which is not enabled on this server yet.',
    },
  ];
  return (
    <section
      className="cert-how"
      aria-labelledby="cert-how-title"
      {...tourAnchor(TOUR_ANCHORS.certificationsVerify)}
    >
      <div className="cert-section__head">
        <h2 id="cert-how-title" className="cert-section__title">
          How verification works
        </h2>
      </div>
      <ol className="cert-how__grid">
        {steps.map((step, index) => (
          <li key={step.title} className="cert-how__step">
            <span className="cert-how__icon">{step.icon}</span>
            <span className="cert-how__index">0{index + 1}</span>
            <h3 className="cert-how__title">{step.title}</h3>
            <p className="cert-how__body">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * Certification standing against published rules, with server claim minting
 * when eligible (attested evidence, not client-mirrored mastered counts).
 */
export function CertificationsPage({ embedded = false }: { embedded?: boolean } = {}) {
  useSeoRoute(
    'learn-certifications',
    ({ origin, route }) => [
      webPageNode(origin, {
        path: route.path,
        name: route.title,
        description: route.description,
        breadcrumb: [{ name: 'Certifications', path: route.path }],
      }),
      breadcrumbNode(origin, route.path, [{ name: 'Certifications', path: route.path }]),
      learningResourceNode(origin, {
        path: route.path,
        name: 'LinearBits Certifications',
        description: route.description,
        teaches:
          'Data structures and algorithms mastery, memory retention, spaced review, and coding consistency',
        accessibleForFree: true,
      }),
      itemListNode(
        origin,
        route.path,
        'Algorithm Mastery Certifications',
        CERTIFICATION_RULES.map((cert) => ({
          name: cert.title,
          description: cert.description,
        })),
      ),
    ],
    undefined,
    { enabled: !embedded },
  );
  const { enterLearn } = useWorkspaceNavigation();
  useAppHeader({
    title: 'Certifications',
    onBack: enterLearn,
    backLabel: 'Back to My Learning',
    enabled: !embedded,
  });

  const {
    signedIn,
    statuses,
    claimedById,
    claimedKnown,
    claimedPhase,
    standingFailed,
    claimedCount,
    eligibleCount,
    onClaimed,
    reload,
    reloadStanding,
  } = useLearnerCertificates();
  const attestationEnabled = useFeatureFlag('run_attestation');
  const { canMark: hasProgressPlan } = usePersonalizationAccess();
  const [filter, setFilter] = useState<TrackFilter>('all');
  // The guest pitch asks for sign-in; an account only hears what it still lacks.
  const lede = !signedIn
    ? CERTIFICATIONS_PROMISE
    : hasProgressPlan
      ? 'Practice every track, meet each requirement, and claim a shareable DSA award.'
      : 'Practice every track free. Pro saves your progress to your account and includes verified awards.';

  // 100% only when every track is claimed or claimable: an average of 99.97%
  // rounded up beside a locked award.
  const ladderPct = statuses.every((s) => claimedById[s.id] || s.eligible)
    ? statuses.length > 0
      ? 100
      : 0
    : completionPercent(
        statuses.reduce((sum, s) => sum + (claimedById[s.id] ? 1 : s.completion), 0),
        statuses.length,
      );
  const spotlight =
    statuses.find((s) => !claimedById[s.id] && s.eligible) ??
    statuses.find((s) => !s.revoked && !claimedById[s.id]) ??
    null;
  const nextId = spotlight?.id ?? null;
  const counts = useMemo(() => filterCounts(statuses, claimedById), [claimedById, statuses]);
  const visible = statuses.filter((s) => matchesFilter(trackState(s, claimedById), filter));
  // Show all tracks before scrolling if the target card is filtered out.
  const [jumpTarget, setJumpTarget] = useState<{ id: string } | null>(null);
  const jumpToTrack = useCallback(
    (id: string) => {
      if (!visible.some((status) => status.id === id)) setFilter('all');
      setJumpTarget({ id });
    },
    [visible],
  );
  useEffect(() => {
    if (!jumpTarget) return;
    document
      .getElementById(`track-${jumpTarget.id}`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setJumpTarget(null);
  }, [jumpTarget]);
  const metRequirements = statuses.reduce(
    (sum, s) => sum + s.statuses.filter((r) => r.met || claimedById[s.id]).length,
    0,
  );
  const totalRequirements = statuses.reduce((sum, s) => sum + s.statuses.length, 0);

  return (
    <div className="cert-hub bg-studio">
      <LearnClusterBar cluster="mastery" activeTab="certifications" />
      <div className="cert-hub__inner">
        <header className="cert-hub__hero">
          <div className="cert-hub__hero-copy">
            <span className="cert-hub__eyebrow">
              <Award className="h-3 w-3" aria-hidden />
              Certifications
            </span>
            <h1 className="cert-hub__title">Claim a shareable DSA award.</h1>
            <p className="cert-hub__lede">
              {attestationEnabled
                ? lede
                : `${lede} Signed awards need trusted-run verification, which is not enabled on this server yet.`}
            </p>
            {!signedIn ? (
              <button
                type="button"
                className="cert-card__cta cert-hub__hero-cta"
                onClick={() => openAuthDialog({ tab: 'signup', source: 'certifications-hero' })}
              >
                <ShieldCheck className="h-4 w-4" aria-hidden />
                Sign in to earn certificates
              </button>
            ) : null}
          </div>

          <div className="cert-hub__panel" {...tourAnchor(TOUR_ANCHORS.certificationsProgress)}>
            <div className="cert-hub__ladder" aria-label="Ladder progress">
              <div className="cert-hub__ladder-head">
                <span className="cert-hub__ladder-label">Overall progress</span>
                <span className="cert-hub__ladder-value">{ladderPct}%</span>
              </div>
              <div className="cert-hub__ladder-track">
                <div className="cert-hub__ladder-fill" style={{ width: `${ladderPct}%` }} />
              </div>
            </div>
            <dl className="cert-hub__stats">
              <div className="cert-hub__stat">
                <dt>Claimed</dt>
                <dd>
                  {claimedCount}
                  <span className="cert-hub__stat-of">/{statuses.length}</span>
                </dd>
              </div>
              <div className="cert-hub__stat">
                <dt>Ready</dt>
                <dd>{eligibleCount}</dd>
              </div>
              <div className="cert-hub__stat">
                <dt>Met</dt>
                <dd>
                  {metRequirements}
                  <span className="cert-hub__stat-of">/{totalRequirements}</span>
                </dd>
              </div>
              <div className="cert-hub__stat">
                <dt>Rules</dt>
                <dd>v{statuses[0]?.version ?? '—'}</dd>
              </div>
            </dl>
            <Ladder
              statuses={statuses}
              claimedById={claimedById}
              nextId={nextId}
              onJump={jumpToTrack}
            />
          </div>
        </header>

        {claimedPhase === 'error' ? (
          <p role="status" className="cert-hub__notice">
            We could not load your claimed awards, so this ladder may read low.
            <button type="button" onClick={reload} className="cert-hub__notice-action">
              Retry
            </button>
          </p>
        ) : null}
        {standingFailed ? (
          <p role="status" className="cert-hub__notice">
            We could not load your verified progress.
            <button type="button" onClick={reloadStanding} className="cert-hub__notice-action">
              Retry verified progress
            </button>
          </p>
        ) : null}

        {spotlight ? (
          <Spotlight
            status={spotlight}
            state={trackState(spotlight, claimedById)}
            claimedKnown={claimedKnown}
            onJump={jumpToTrack}
          />
        ) : claimedCount === statuses.length ? (
          <section className="cert-spotlight cert-spotlight--done">
            <p className="cert-spotlight__eyebrow">
              <Crown className="h-3.5 w-3.5" aria-hidden />
              Ladder complete
            </p>
            <h2 className="cert-spotlight__title">Every track is claimed.</h2>
            <p className="cert-spotlight__desc">
              Share your awards from the cards below. New rule versions will appear here first.
            </p>
          </section>
        ) : null}

        <section className="cert-tracks" aria-labelledby="cert-tracks-title">
          <div
            className="cert-section__head cert-section__head--row"
            {...tourAnchor(TOUR_ANCHORS.certificationsTracks)}
          >
            <div>
              <h2 id="cert-tracks-title" className="cert-section__title">
                Tracks
              </h2>
              <p className="cert-section__desc">
                Three rungs over solves, courses, streaks and reviews. Every requirement must be
                met.
              </p>
            </div>
            <div className="cert-filter" role="tablist" aria-label="Filter tracks">
              {TRACK_FILTERS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="tab"
                  aria-selected={filter === option.id}
                  className="cert-filter__tab"
                  onClick={() => setFilter(option.id)}
                >
                  {option.label}
                  <span className="cert-filter__count">{counts[option.id]}</span>
                </button>
              ))}
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="cert-tracks__empty">
              Nothing here yet.{' '}
              <button
                type="button"
                className="cert-hub__notice-action"
                onClick={() => setFilter('all')}
              >
                Show all tracks
              </button>
            </p>
          ) : (
            <div className="cert-hub__grid">
              {visible.map((status) => (
                <CertificationCard
                  key={status.id}
                  status={status}
                  state={trackState(status, claimedById)}
                  signedIn={signedIn}
                  claimedKnown={claimedKnown}
                  claimedFailed={claimedPhase === 'error'}
                  claimedCredential={claimedKnown ? claimedById[status.id] : undefined}
                  attestationEnabled={attestationEnabled}
                  isNext={status.id === nextId}
                  onClaimed={onClaimed}
                />
              ))}
            </div>
          )}
        </section>

        <CompareTable statuses={statuses} claimedById={claimedById} />
        <HowItWorks attestationEnabled={attestationEnabled} />

        <p className="cert-hub__foot">
          {attestationEnabled
            ? 'Sign in to check verified progress. Share links open a public verify page anyone can check.'
            : 'Claiming a signed award is available when trusted-run verification is enabled.'}
        </p>
      </div>
    </div>
  );
}
