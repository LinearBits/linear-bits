import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  CheckIcon,
  EyeIcon,
  Link2Icon,
  Loader2Icon,
  LockIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from 'lucide-react';
import { type Credential, claimCertification } from '@linearbits/shared/api/credentialsApi';
import { CredentialControls } from './CredentialControls';
import { pagePath } from '@/lib/navigation/appRoute';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import {
  CERTIFICATE_CLAIMS,
  CERTIFICATION_ATTESTATION_UNAVAILABLE,
  CERTIFICATION_CLAIM_LIMIT_REACHED,
  certificationClaimErrorMessage,
} from './certificationClaimCopy';
import {
  certificationStandingPercent,
  type CertificationStatus,
} from '@/store/persistence/certifications';
import { useWorkspaceNavigation } from '@/store/workspace';
import { certificationTier } from './certificationCatalog';
import {
  formatIssuedDate,
  nextStep,
  shareLinks,
  trackState,
  type TrackState,
} from './certificationInsights';
import {
  type ClaimPhase,
  STATE_LABEL,
  TierIcon,
  continueForRequirement,
  copyLabel,
  useCopy,
  StandingRing,
  RequirementRow,
  ShareMenu,
  CertificatePreviewModal,
} from './CertificationVisuals';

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
  const nav = useWorkspaceNavigation();
  const { navigateToAppUrl } = nav;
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
          <button tabIndex={0} type="button" onClick={openVerify} className="cert-card__cta">
            <BadgeCheckIcon className="h-4 w-4" aria-hidden />
            View certificate
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="cert-card__cta cert-card__cta--ghost"
          >
            <EyeIcon className="h-4 w-4" aria-hidden />
            Preview award
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => void copy(links.verifyUrl)}
            className="cert-card__cta cert-card__cta--ghost"
          >
            {copied === 'copied' ? (
              <CheckIcon className="h-4 w-4" aria-hidden />
            ) : (
              <Link2Icon className="h-4 w-4" aria-hidden />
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
    const onNextStep = step
      ? continueForRequirement(step.requirement.requirement.kind, nav)
      : undefined;
    return (
      <div className="cert-card__standing flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="cert-card__pct">
            {certificationStandingPercent(status.completion, status.eligible)}%
          </span>
          {step ? <span className="cert-card__step">{step.label}</span> : null}
        </div>
        {onNextStep ? (
          <button
            tabIndex={0}
            type="button"
            onClick={onNextStep}
            className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent-bg px-2.5 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent/15 active:scale-[0.98]"
          >
            Continue track
            <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden />
          </button>
        ) : null}
      </div>
    );
  }

  if (!signedIn) {
    return (
      <button
        tabIndex={0}
        type="button"
        onClick={() => openAuthDialog({ tab: 'signup', source: 'certifications-claim' })}
        className="cert-card__cta"
      >
        <ShieldCheckIcon className="h-4 w-4" aria-hidden />
        Sign in and get Pro to claim
      </button>
    );
  }

  if (!canClaim) {
    return (
      <button tabIndex={0} type="button" onClick={requireAccount} className="cert-card__cta">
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
        tabIndex={0}
        type="button"
        onClick={() => void claim()}
        disabled={phase === 'claiming'}
        className="cert-card__cta cert-card__cta--pulse"
      >
        {phase === 'claiming' ? (
          <Loader2Icon className="h-4 w-4 animate-spin" aria-hidden />
        ) : (
          <SparklesIcon className="h-4 w-4" aria-hidden />
        )}
        {phase === 'error' ? 'Retry claim' : 'Claim award'}
      </button>
    </div>
  );
}

export function CertificationCard({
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
      tabIndex={-1}
      aria-label={status.title}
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
export function Ladder({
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
              tabIndex={0}
              type="button"
              className="cert-ladder__button"
              onClick={() => onJump(status.id)}
              aria-current={status.id === nextId ? 'step' : undefined}
            >
              <span className="cert-ladder__dot">
                {state === 'claimed' ? (
                  <CheckIcon className="h-3.5 w-3.5" aria-hidden />
                ) : state === 'locked' ? (
                  <LockIcon className="h-3 w-3" aria-hidden />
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
