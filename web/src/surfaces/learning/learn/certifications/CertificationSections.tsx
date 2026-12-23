import { useMemo } from 'react';
import {
  ArrowUpRightIcon,
  BadgeCheckIcon,
  CheckIcon,
  FileCheck2Icon,
  FingerprintIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from 'lucide-react';
import type { Credential } from '@linearbits/shared/api/credentialsApi';
import {
  certificationStandingPercent,
  type CertificationStatus,
} from '@/store/persistence/certifications';
import { useWorkspaceNavigation } from '@/store/workspace';
import {
  nextStep,
  remainingLabel,
  requirementKindTitle,
  requirementKinds,
  requirementTargetFor,
  trackState,
  type TrackState,
} from './certificationInsights';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { continueForRequirement } from './CertificationVisuals';

export function Spotlight({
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
          <SparklesIcon className="h-3.5 w-3.5" aria-hidden />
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
            <button tabIndex={0} type="button" className="cert-card__cta" onClick={jump}>
              <BadgeCheckIcon className="h-4 w-4" aria-hidden />
              {claimedKnown ? 'Go to claim' : 'Open track'}
            </button>
          ) : step ? (
            <button
              tabIndex={0}
              type="button"
              className="cert-card__cta"
              onClick={continueForRequirement(step.requirement.requirement.kind, nav)}
            >
              Continue
              <ArrowUpRightIcon className="h-4 w-4" aria-hidden />
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className="cert-card__cta cert-card__cta--ghost"
            onClick={jump}
          >
            See all requirements
          </button>
        </div>
      </div>
      {sortedUnmet.length > 0 ? (
        <ul className="cert-spotlight__chips" aria-label="Remaining requirements">
          {sortedUnmet.map((req) => (
            <li key={req.label}>
              <button
                tabIndex={0}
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

export function CompareTable({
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
                            {met ? <CheckIcon className="h-3.5 w-3.5" aria-label="met" /> : null}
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

export function HowItWorks({ attestationEnabled }: { attestationEnabled: boolean }) {
  const steps = [
    {
      icon: <FileCheck2Icon className="h-5 w-5" aria-hidden />,
      title: 'Evidence is server-owned',
      body: 'Signed-in progress and claims use the same recorded runs, course completions, streaks, and reviews.',
    },
    {
      icon: <FingerprintIcon className="h-5 w-5" aria-hidden />,
      title: 'Awards are signed',
      body: 'Each award carries a signed statement of the evidence hash, the rules version and the issue date. Rules never change in place: a new version is a new rule set.',
    },
    {
      icon: <ShieldCheckIcon className="h-5 w-5" aria-hidden />,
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
