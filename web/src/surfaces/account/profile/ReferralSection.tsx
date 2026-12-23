import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import {
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  GiftIcon,
  Loader2Icon,
  MailIcon,
  UserPlusIcon,
} from 'lucide-react';
import { Admonition } from '@linearbits/design/ui/Admonition';
import { ErrorDisplay } from '@linearbits/design/ui/StatePanels';
import { publicAppUrl } from '@linearbits/shared/api/config';
import {
  getReferralStatus,
  type ReferralHistoryEntry,
  type ReferralHistoryStatus,
  type ReferralStatus,
} from '@/platform/api/referralsApi';
import { pendingReferralCode } from '@/lib/analytics/acquisitionCampaign';
import { rememberOwnReferralCode } from './referralVisit';
import { track } from '@/lib/analytics/track';
import { cn } from '@/lib/utils/cn';
import { plural } from '@/lib/utils/plural';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { useAuth } from '@/platform/session/authContext';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { claimPendingReferral } from '@/shell/auth/accountEntry';
import { SharePageButton } from '@/surfaces/learning/learn/share/SharePageButton';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';
import { ReferralMilestoneTrack } from './ReferralMilestoneTrack';
import { IconChip } from '@/components/shared/profileUi';
import {
  REFERRAL_SECTION_ID,
  consumeReferralFocus,
  referralFocusRequested,
  subscribeReferralFocus,
} from '@/lib/navigation/referralFocus';
import {
  refereeReward,
  referrerRewardIsOneWeek,
  shareSubject,
  referralHeadline,
  referrerReward,
  shareIntentUrls,
  shareMessage,
  sortedMilestones,
  type ShareChannel,
} from './referralProgram';

/** History rows shown before "Show all". */
const HISTORY_PREVIEW = 5;

function formatDate(iso: string, month: 'long' | 'short' = 'long'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString(undefined, { day: 'numeric', month, year: 'numeric' });
}

/** The section hue as text: the raw hue is too light for small type on paper. */
const ACCENT_INK = 'text-[var(--ph-ink,var(--text))]';

const STATUS_CHIP: Record<ReferralHistoryStatus, { label: string; className: string }> = {
  joined: {
    label: 'Joined',
    className: `border-[var(--ph-line)] bg-[var(--ph-soft-2)] ${ACCENT_INK}`,
  },
  activated: { label: 'Activated', className: 'border-good/30 bg-good/10 text-good' },
  revoked: { label: 'Revoked', className: 'border-bad/30 bg-bad/10 text-bad' },
};

function BrandGlyph({ channel }: { channel: Exclude<ShareChannel, 'email'> }) {
  // Monochrome marks drawn in currentColor, so they follow the theme.
  const paths: Record<typeof channel, string> = {
    x: 'M17.75 3h3.07l-6.7 7.66L22 21h-6.17l-4.83-6.32L5.47 21H2.4l7.17-8.2L2 3h6.33l4.36 5.77L17.75 3Zm-1.08 16.17h1.7L7.4 4.74H5.58l11.09 14.43Z',
    linkedin:
      'M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.75h4V21H3V9.75Zm6.5 0h3.83v1.54h.06c.53-1 1.84-2.06 3.79-2.06 4.05 0 4.8 2.67 4.8 6.13V21h-4v-4.98c0-1.19-.02-2.72-1.66-2.72-1.66 0-1.92 1.3-1.92 2.63V21h-4V9.75Z',
    whatsapp:
      'M12.04 2a9.9 9.9 0 0 0-8.47 15.03L2.5 21.5l4.6-1.05A9.9 9.9 0 1 0 12.04 2Zm0 18.1a8.2 8.2 0 0 1-4.18-1.15l-.3-.18-2.73.62.64-2.65-.2-.31a8.2 8.2 0 1 1 6.77 3.67Zm4.5-6.14c-.25-.12-1.46-.72-1.69-.8-.23-.08-.39-.12-.55.12-.16.25-.63.8-.78.96-.14.16-.29.18-.53.06a6.7 6.7 0 0 1-3.32-2.9c-.25-.43.25-.4.71-1.33.08-.16.04-.3-.02-.43l-.74-1.8c-.2-.47-.4-.4-.55-.41h-.47a.9.9 0 0 0-.65.3 2.74 2.74 0 0 0-.86 2.04 4.77 4.77 0 0 0 1 2.53 10.9 10.9 0 0 0 4.18 3.7c1.55.67 2.16.73 2.94.61.47-.07 1.46-.6 1.67-1.18.2-.58.2-1.08.14-1.18-.06-.1-.22-.16-.47-.29Z',
  };
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
      <path d={paths[channel]} />
    </svg>
  );
}

const SHARE_TARGETS: { channel: ShareChannel; label: string }[] = [
  { channel: 'x', label: 'X' },
  { channel: 'linkedin', label: 'LinkedIn' },
  { channel: 'whatsapp', label: 'WhatsApp' },
  { channel: 'email', label: 'Email' },
];

function Disclosure({
  label,
  open,
  onToggle,
  controls,
  testId,
}: {
  label: ReactNode;
  open: boolean;
  onToggle: () => void;
  controls: string;
  testId?: string;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      className="inline-flex items-center gap-1 rounded-full text-xs font-semibold text-ink2 underline-offset-2 transition-colors hover:text-ink hover:underline touch-manipulation"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      data-testid={testId}
    >
      {label}
      <ChevronDownIcon
        className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')}
        aria-hidden="true"
      />
    </button>
  );
}

function HistoryRow({ entry }: { entry: ReferralHistoryEntry }) {
  const chip = STATUS_CHIP[entry.status] ?? STATUS_CHIP.joined;
  return (
    <li
      className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
      data-testid="referral-history-row"
    >
      <span className="min-w-0 font-mono text-xs text-ink [overflow-wrap:anywhere]">
        {entry.friend}
      </span>
      <span className="flex items-center gap-2 text-[length:var(--fs-tight,11px)] text-ink3">
        <span>Joined {formatDate(entry.joined_at, 'short')}</span>
        {entry.rewarded_at ? (
          <span>· Rewarded {formatDate(entry.rewarded_at, 'short')}</span>
        ) : null}
        <span
          className={cn('rounded-full border px-2 py-0.5 font-semibold', chip.className)}
          data-status={entry.status}
        >
          {chip.label}
        </span>
      </span>
    </li>
  );
}

/**
 * "Invite friends" — the member's share link and every way to send it, what
 * the program pays each side, how far along the milestone ladder they are,
 * and who has joined through their link. For someone who arrived through a
 * friend's link it also says when their own reward runs until.
 */
export function ReferralSection({ readOnly = false }: { readOnly?: boolean }) {
  const runtime = useAppRuntime();
  const { userId, isAnonymous, loading: authLoading, identityEpoch } = useAuth();
  const accountId = !authLoading && userId && !isAnonymous ? userId : null;
  const audienceKey = accountId ? JSON.stringify([accountId, identityEpoch]) : null;
  const [status, setStatus] = useState<ReferralStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [focusPending, setFocusPending] = useState(referralFocusRequested);
  const { copied, copy } = useCopyFeedback();
  const requestId = useRef(0);
  const sectionRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const historyId = useId();
  const howId = useId();

  const load = useCallback(async () => {
    const request = ++requestId.current;
    if (!audienceKey) {
      setStatus(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    // A code parked by a share link that sign-up could not redeem (say the
    // address was unverified then) gets one more try whenever the card opens.
    if (!readOnly && pendingReferralCode()) await claimPendingReferral(runtime);
    const result = await getReferralStatus();
    if (request !== requestId.current) return;
    setLoading(false);
    if (!result.ok || !result.data) {
      setError(
        result.ok
          ? 'Could not load your referral link.'
          : humanizeRequestError(result, 'Could not load your referral link.'),
      );
      setStatus(null);
      return;
    }
    setStatus(result.data);
    // Never while impersonating: the code belongs to the member, not this browser.
    if (!readOnly) rememberOwnReferralCode(result.data.code);
  }, [audienceKey, readOnly, runtime]);

  useEffect(() => {
    void load();
  }, [load]);

  // "Invite friends" in the account menu asks for this card by name.
  useEffect(() => subscribeReferralFocus(() => setFocusPending(true)), []);
  useEffect(() => {
    if (!focusPending || loading || !sectionRef.current) return;
    if (!consumeReferralFocus()) {
      setFocusPending(false);
      return;
    }
    setFocusPending(false);
    const frame = requestAnimationFrame(() => {
      const reduced =
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      sectionRef.current?.scrollIntoView?.({
        block: 'start',
        behavior: reduced ? 'auto' : 'smooth',
      });
      headingRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusPending, loading]);

  if (!audienceKey) return null;

  const shareUrl = status?.share_path ? `${publicAppUrl()}${status.share_path}` : '';
  const paused = status?.program?.enabled === false;
  const disabled = status?.code_disabled === true;
  const canShare = Boolean(status && shareUrl && !paused && !disabled);
  const message = status ? shareMessage(status) : '';
  const intents =
    canShare && status ? shareIntentUrls(message, shareUrl, shareSubject(status)) : null;
  const milestones = sortedMilestones(status?.program?.milestones);
  const history = status?.history;
  const visibleHistory = history && !historyOpen ? history.slice(0, HISTORY_PREVIEW) : history;
  const rewardIsWeek = status ? referrerRewardIsOneWeek(status) : true;

  // What renders below the headline: the loader, the error, or the program.
  const shown = !loading && !error ? status : null;

  return (
    <section
      ref={sectionRef}
      id={REFERRAL_SECTION_ID}
      aria-labelledby="referral-title"
      className="pf-card min-w-0 scroll-mt-24 [overflow-wrap:anywhere]"
      data-testid="referral-section"
    >
      <div className="pf-card__head">
        <IconChip icon={GiftIcon} solid />
        <div className="min-w-0 flex-1">
          <h3
            id="referral-title"
            ref={headingRef}
            tabIndex={-1}
            className="pf-card__title outline-none"
          >
            Invite friends
          </h3>
          {shown ? (
            <p className="pf-card__desc">
              A friend who signs up with your link gets {refereeReward(shown)} of Pro. Once they
              walk their first room, you get {referrerReward(shown)} too.
            </p>
          ) : null}
        </div>
      </div>

      <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(100%,21rem),1fr))] gap-5">
        <div className="min-w-0">
          {shown ? (
            <p
              className="text-base font-semibold leading-snug tracking-tight text-ink"
              data-testid="referral-hero"
            >
              {referralHeadline(shown)}
            </p>
          ) : null}
          {shown?.claimed_until ? (
            <p className="mt-1.5 text-xs font-medium text-good" data-testid="referral-claimed">
              Your referral reward{' '}
              {new Date(shown.claimed_until).getTime() > Date.now()
                ? 'runs until'
                : 'was granted through'}{' '}
              {formatDate(shown.claimed_until)}.
            </p>
          ) : null}

          {loading ? (
            <div className="mt-3 space-y-2" role="status" aria-live="polite">
              <p className="flex items-center gap-2 text-xs text-ink3">
                <Loader2Icon
                  className="h-3.5 w-3.5 animate-spin text-[var(--ph,var(--accent))]"
                  aria-hidden="true"
                />{' '}
                Loading your invite link…
              </p>
              <div
                className="h-10 animate-pulse rounded-[var(--pf-radius-ctl)] bg-panel2/80"
                aria-hidden="true"
              />
            </div>
          ) : error ? (
            <ErrorDisplay
              title="Could not load invite link"
              errorMessage={error}
              className="mt-3"
              actions={
                <button
                  tabIndex={0}
                  type="button"
                  className="rounded border border-edge bg-panel px-2 py-1 text-xs font-medium text-ink transition-colors hover:bg-panel2"
                  onClick={() => void load()}
                >
                  Try again
                </button>
              }
            />
          ) : status ? (
            <>
              {paused ? (
                <Admonition
                  type="warning"
                  layout="vertical"
                  role="status"
                  data-testid="referral-paused"
                  className="mt-3"
                  description="Invites are paused right now, so new friends can't claim a link. Rewards you've already earned still arrive."
                />
              ) : disabled ? (
                <Admonition
                  type="destructive"
                  layout="vertical"
                  role="status"
                  data-testid="referral-code-disabled"
                  className="mt-3"
                  description="Your invite link has been turned off, so new friends can't use it. Contact support if this looks wrong."
                />
              ) : null}

              {!paused && !disabled ? (
                <div className="pf-inset mt-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <code
                      className="min-w-0 flex-[1_1_13rem] whitespace-normal rounded-md [overflow-wrap:anywhere] border border-edge bg-panel px-3 py-2 font-mono text-xs text-ink select-all selection:bg-[var(--ph-glow)]"
                      aria-label="Your referral link"
                      title={shareUrl}
                      data-testid="referral-link"
                    >
                      {shareUrl}
                    </code>
                    {!readOnly ? (
                      <button
                        tabIndex={0}
                        type="button"
                        className={cn(
                          'inline-flex min-h-9 items-center gap-1.5 rounded-md pointer-coarse:min-h-11 border px-3 text-xs font-semibold transition-all duration-150 active:scale-95 touch-manipulation',
                          copied
                            ? 'border-good/30 bg-good/10 text-good shadow-theme-xs'
                            : 'border-transparent bg-accent text-accent-ink hover:opacity-90',
                        )}
                        onClick={() => {
                          void copy(shareUrl).then((ok) => {
                            if (ok) track('share_click', { surface: 'profile', channel: 'copy' });
                          });
                        }}
                      >
                        {copied ? (
                          <CheckIcon className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <CopyIcon className="h-3 w-3" aria-hidden="true" />
                        )}
                        {copied ? 'Copied' : 'Copy link'}
                      </button>
                    ) : null}
                  </div>
                  {!readOnly && intents ? (
                    <div
                      className="mt-2.5 flex flex-wrap items-center gap-1.5"
                      role="group"
                      aria-label="Share your invite"
                      data-testid="referral-share"
                    >
                      <SharePageButton
                        surface="profile"
                        title={shareSubject(status)}
                        text={message}
                        url={status.share_path}
                      />
                      {SHARE_TARGETS.map(({ channel, label }) => (
                        <a
                          key={channel}
                          href={intents[channel]}
                          {...(channel === 'email'
                            ? {}
                            : { target: '_blank', rel: 'noopener noreferrer' })}
                          className="inline-flex items-center gap-1.5 rounded-full border border-edge bg-panel px-3 py-1.5 text-xs font-semibold text-ink2 transition-all duration-150 hover:border-[var(--ph-line)] hover:text-ink active:scale-95 touch-manipulation"
                          aria-label={`Share on ${label}`}
                          data-channel={channel}
                          onClick={() => track('share_click', { surface: 'profile', channel })}
                        >
                          {channel === 'email' ? (
                            <MailIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <BrandGlyph channel={channel} />
                          )}
                          {label}
                        </a>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : null}
        </div>

        {shown ? (
          <dl
            aria-label="Referral activity"
            className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,8rem),1fr))] content-start gap-2.5 tabular-nums"
            data-testid="referral-counts"
          >
            {shown.visits !== undefined ? (
              <div className="pf-stat">
                <dt>Link visits</dt>
                <dd>{shown.visits}</dd>
              </div>
            ) : null}
            <div className="pf-stat">
              <dt>Friends joined</dt>
              <dd>{shown.invited}</dd>
            </div>
            {shown.pending !== undefined ? (
              <div className="pf-stat">
                <dt>Pending activation</dt>
                <dd>{shown.pending}</dd>
              </div>
            ) : null}
            <div className="pf-stat">
              <dt>{rewardIsWeek ? 'Weeks earned' : 'Rewards earned'}</dt>
              <dd>{shown.rewarded}</dd>
            </div>
            <div className="pf-stat">
              <dt>
                Left this {shown.reward_window_days} {plural(shown.reward_window_days, 'day')}
              </dt>
              <dd>{shown.rewards_remaining}</dd>
            </div>
          </dl>
        ) : null}
      </div>

      {shown ? (
        <>
          <ReferralMilestoneTrack milestones={milestones} rewarded={shown.rewarded} />

          {history ? (
            <div className="mt-5" data-testid="referral-history">
              <h4 className="pf-subhead">Your invites</h4>
              {history.length ? (
                <>
                  <ul id={historyId} className="mt-1 divide-y divide-edge/60">
                    {visibleHistory?.map((entry) => (
                      <HistoryRow key={entry.id} entry={entry} />
                    ))}
                  </ul>
                  {history.length > HISTORY_PREVIEW ? (
                    <Disclosure
                      label={historyOpen ? 'Show fewer' : `Show all ${history.length}`}
                      open={historyOpen}
                      onToggle={() => setHistoryOpen((open) => !open)}
                      controls={historyId}
                      testId="referral-history-toggle"
                    />
                  ) : null}
                </>
              ) : (
                <p className="mt-1.5 flex items-center gap-2 text-xs text-ink3">
                  <UserPlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  No one has joined through your link yet — friends show up here as they sign up.
                </p>
              )}
            </div>
          ) : null}

          <div className="mt-4 border-t border-edge pt-3">
            <Disclosure
              label="How it works"
              open={howOpen}
              onToggle={() => setHowOpen((open) => !open)}
              controls={howId}
              testId="referral-how-toggle"
            />
            {howOpen ? (
              <ol
                id={howId}
                className="mt-2.5 grid gap-2.5 grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]"
              >
                {[
                  {
                    title: 'Share your link',
                    body: 'Send it to a friend who is preparing for interviews.',
                  },
                  {
                    title: 'They join',
                    body: `They sign up with your link and get ${refereeReward(shown)} of Pro.`,
                  },
                  {
                    title: 'You earn',
                    body: `When they walk their first room you get ${referrerReward(shown)} — up to ${shown.reward_cap} ${plural(shown.reward_cap, 'reward')} every ${shown.reward_window_days} ${plural(shown.reward_window_days, 'day')}.`,
                  },
                ].map((step, index) => (
                  <li key={step.title} className="pf-inset text-xs">
                    <span
                      className={cn(
                        'grid h-5 w-5 place-items-center rounded-full bg-[var(--ph-soft-2)] text-[length:var(--fs-tight,11px)] font-bold',
                        ACCENT_INK,
                      )}
                    >
                      {index + 1}
                    </span>
                    <strong className="mt-1.5 block text-ink">{step.title}</strong>
                    <span className="mt-0.5 block text-ink2">{step.body}</span>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
