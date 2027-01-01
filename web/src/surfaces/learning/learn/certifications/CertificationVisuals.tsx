import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRightIcon,
  AwardIcon,
  BadgeCheckIcon,
  CheckIcon,
  ChevronDownIcon,
  CircleDashedIcon,
  CrownIcon,
  InfoIcon,
  Link2Icon,
  LinkedinIcon,
  MailIcon,
  MedalIcon,
  PrinterIcon,
  Share2Icon,
  ShieldCheckIcon,
} from 'lucide-react';
import type { Credential } from '@linearbits/shared/api/credentialsApi';
import { writeClipboardText } from '@/platform/clipboard';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useAuthOptional } from '@/shell/auth';
import type {
  CertificationRequirement,
  CertificationStatus,
  RequirementStatus,
} from '@/store/persistence/certifications';
import { useWorkspaceNavigation } from '@/store/workspace';
import type { CertificationTier } from './certificationCatalog';
import {
  formatIssuedDate,
  generateVerificationHash,
  remainingLabel,
  requirementEvidence,
  shareLinks,
  type TrackState,
} from './certificationInsights';
import { completionPercent } from '@/lib/utils/completionPercent';

export type ClaimPhase = 'idle' | 'claiming' | 'claimed' | 'error';
export const STATE_LABEL: Record<TrackState, string> = {
  claimed: 'Claimed',
  revoked: 'Revoked',
  ready: 'Ready to claim',
  in_progress: 'In progress',
  locked: 'Not started',
};

export function TierIcon({ tier, className }: { tier: CertificationTier; className?: string }) {
  if (tier === 'master') return <CrownIcon className={className} aria-hidden />;
  if (tier === 'practitioner') return <MedalIcon className={className} aria-hidden />;
  if (tier === 'foundations') return <ShieldCheckIcon className={className} aria-hidden />;
  return <AwardIcon className={className} aria-hidden />;
}

export function continueForRequirement(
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
export function StandingRing({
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
          <BadgeCheckIcon className="h-5 w-5" aria-hidden />
        ) : (
          <TierIcon tier={tier} className="h-5 w-5" />
        )}
      </span>
    </span>
  );
}

export function RequirementRow({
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
          <BadgeCheckIcon className="h-4 w-4" aria-hidden />
        ) : (
          <CircleDashedIcon className="h-4 w-4" aria-hidden />
        )}
      </span>
      <div className="cert-req__body">
        <div className="cert-req__head">
          {done || !onContinue ? (
            <span className="cert-req__label">{status.label}</span>
          ) : (
            <button
              tabIndex={0}
              type="button"
              onClick={onContinue}
              className="cert-req__label cert-req__link"
            >
              <span className="truncate">{status.label}</span>
              <ArrowUpRightIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            </button>
          )}
          <span className="cert-req__hint">
            <button
              tabIndex={0}
              type="button"
              className="cert-req__info"
              aria-label={`What counts for “${status.label}”`}
              aria-describedby={hintId}
            >
              <InfoIcon className="h-3.5 w-3.5" aria-hidden />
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

export function useCopy(): [CopyState, (text: string) => Promise<void>] {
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

export function copyLabel(state: CopyState): string {
  return state === 'copied' ? 'Link copied' : state === 'failed' ? 'Copy failed' : 'Copy link';
}

export function ShareMenu({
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
        tabIndex={0}
        ref={trigger}
        type="button"
        className="cert-card__cta cert-card__cta--ghost"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
      >
        <Share2Icon className="h-4 w-4" aria-hidden />
        Share
        <ChevronDownIcon className="h-3.5 w-3.5" aria-hidden />
      </button>
      {open ? (
        <div
          id={panelId}
          role="group"
          className="cert-share__menu"
          aria-label={`Share ${status.title}`}
        >
          <button
            tabIndex={0}
            type="button"
            className="cert-share__item"
            onClick={() => void copy(links.verifyUrl)}
          >
            {copied === 'copied' ? (
              <CheckIcon className="h-4 w-4" aria-hidden />
            ) : (
              <Link2Icon className="h-4 w-4" aria-hidden />
            )}
            {copyLabel(copied)}
          </button>
          <a
            className="cert-share__item"
            href={links.linkedInAddToProfile}
            target="_blank"
            rel="noopener noreferrer"
          >
            <LinkedinIcon className="h-4 w-4" aria-hidden />
            Add to LinkedIn profile
          </a>
          <a
            className="cert-share__item"
            href={links.linkedInFeedShare}
            target="_blank"
            rel="noopener noreferrer"
          >
            <LinkedinIcon className="h-4 w-4" aria-hidden />
            Share to LinkedIn feed
          </a>
          <a
            className="cert-share__item"
            href={links.xPost}
            target="_blank"
            rel="noopener noreferrer"
          >
            <Share2Icon className="h-4 w-4" aria-hidden />
            Post on X
          </a>
          <a className="cert-share__item" href={links.mailto}>
            <MailIcon className="h-4 w-4" aria-hidden />
            Send by email
          </a>
        </div>
      ) : null}
    </div>
  );
}

export function CertificatePreviewModal({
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
        <div className="cert-preview-grid">
          <div className="cert-preview-meta">
            <div>
              <p className="cert-preview-meta__eyebrow">Verified credential</p>
              <h2 className="cert-preview-meta__title">{status.title}</h2>
              <p className="cert-preview-meta__sub">
                Review the certificate layout on the right before printing or saving as PDF.
              </p>
            </div>

            <dl className="cert-preview-meta__list">
              <div>
                <dt>Recipient</dt>
                <dd>{learnerName}</dd>
              </div>
              <div>
                <dt>Issued</dt>
                <dd>{formatIssuedDate(credential.issuedAt)}</dd>
              </div>
              <div>
                <dt>Credential ID</dt>
                <dd className="font-mono">{credential.publicSlug}</dd>
              </div>
              <div>
                <dt>Verify code</dt>
                <dd className="font-mono">{hash}</dd>
              </div>
            </dl>

            <div className="cert-preview-card__actions">
              <button tabIndex={0} type="button" className="cert-card__cta" onClick={handlePrint}>
                <PrinterIcon className="h-4 w-4" aria-hidden />
                Print / PDF
              </button>
              <button
                tabIndex={0}
                type="button"
                className="cert-card__cta cert-card__cta--ghost"
                onClick={() => void copy(links.verifyUrl)}
              >
                {copied === 'copied' ? (
                  <CheckIcon className="h-4 w-4" aria-hidden />
                ) : (
                  <Link2Icon className="h-4 w-4" aria-hidden />
                )}
                {copyLabel(copied)}
              </button>
              <button
                tabIndex={0}
                type="button"
                className="cert-card__cta cert-card__cta--ghost"
                onClick={onClose}
              >
                Close
              </button>
            </div>
          </div>

          <section className="cert-preview-stage" aria-label="Print preview">
            <div className="cert-preview-stage__head">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink2">
                <PrinterIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
                Print preview
              </span>
              <span className="text-2xs text-ink3">Certificate</span>
            </div>
            <div className="cert-preview-card cert-foil-border">
              <div className="cert-preview-card__seal">
                <AwardIcon className="h-8 w-8" aria-hidden />
              </div>
              <p className="cert-preview-card__subhead">Certificate of Mastery</p>
              <h3 className="cert-preview-card__title">{status.title}</h3>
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
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
