import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PlusIcon, Trash2Icon } from 'lucide-react';
import {
  accountQuery,
  setAccountQueryData,
  useAccountQuery,
} from '@/platform/api/query/accountQuery';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { Btn, FormCard, FormCardContent, FormCardFooter } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import {
  COMP_DURATIONS,
  compDurationPhrase,
  type CompDuration,
} from '@admin/modules/comps/compsApi';
import {
  btnCls,
  ErrorRetry,
  Field,
  inputCls,
  LoadingLine,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { ReasonPicks } from '@admin/shell/forms/ReasonPicks';
import { REFERRAL_RULE_REASONS } from '@admin/shell/forms/readyReasons';
import { InfoButton } from '@admin/shell/InfoPopover';
import { useToast } from '@admin/shell/ToastProvider';
import {
  getReferralSettings,
  growthUnavailable,
  updateReferralSettings,
  type ReferralProgramSettings,
} from './growthApi';
import {
  hasSettingsErrors,
  milestoneKey,
  REFERRAL_MILESTONES_MAX,
  REFERRAL_REASON_MAX,
  REFERRAL_SHARE_MAX,
  settingsDraftDirty,
  settingsDraftFrom,
  settingsInputFromDraft,
  validateReferralSettings,
  type ReferralSettingsDraft,
  type ReferralSettingsErrors,
} from './growthForms';
import { dateTime, GrowthUnavailable } from './growthUi';

type Load =
  | { status: 'loading' }
  | { status: 'ready'; settings: ReferralProgramSettings }
  | { status: 'unavailable'; code: number }
  | { status: 'error'; error: string };

function RewardSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: CompDuration;
  onChange: (value: CompDuration) => void;
}) {
  return (
    <Field label={label}>
      <select
        className={inputCls}
        value={value}
        onChange={(event) => onChange(event.target.value as CompDuration)}
      >
        {COMP_DURATIONS.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label} of Pro
          </option>
        ))}
      </select>
    </Field>
  );
}

export function ReferralSettingsPanel({ reload }: { reload: number }) {
  const identity = useAccountIdentity();
  const settingsQuery = useMemo(
    () =>
      accountQuery(['admin', 'growth', 'referral-settings'], () => getReferralSettings(), {
        staleTime: 0,
      }),
    [],
  );
  const query = useAccountQuery(settingsQuery);
  const { refetch } = query;
  const prevReloadRef = useRef(reload);
  useEffect(() => {
    if (prevReloadRef.current !== reload) {
      prevReloadRef.current = reload;
      void refetch();
    }
  }, [reload, refetch]);
  const again = useCallback(() => {
    void refetch();
  }, [refetch]);

  const res = query.data;
  const load: Load =
    query.isPending && !query.isError
      ? { status: 'loading' }
      : query.isError
        ? {
            status: 'error',
            error:
              query.error instanceof Error
                ? query.error.message
                : 'Could not load program settings',
          }
        : res?.ok
          ? { status: 'ready', settings: res.data }
          : res && growthUnavailable(res)
            ? { status: 'unavailable', code: res.status }
            : { status: 'error', error: res?.error ?? 'Could not load program settings' };

  if (load.status === 'loading') {
    return (
      <div className="p-3">
        <LoadingLine>Loading program settings…</LoadingLine>
      </div>
    );
  }
  if (load.status === 'unavailable') {
    return (
      <div className="p-3">
        <GrowthUnavailable
          what="Referral program settings"
          detail={`/api/admin/growth/referrals/settings answered ${load.code}. Deploy the backend with migration 337 (referral program), then check again. Until then the program runs on its built-in defaults: a week for each side, ten rewards per 90 days.`}
          onRetry={again}
        />
      </div>
    );
  }
  if (load.status === 'error') {
    return (
      <div className="p-3">
        <ErrorRetry message={load.error} onRetry={again} />
      </div>
    );
  }
  return (
    <SettingsForm
      saved={load.settings}
      onSaved={(settings) =>
        setAccountQueryData(identity, settingsQuery, { ok: true, status: 200, data: settings })
      }
    />
  );
}

function SettingsForm({
  saved,
  onSaved,
}: {
  saved: ReferralProgramSettings;
  onSaved: (settings: ReferralProgramSettings) => void;
}) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<ReferralSettingsDraft>(() => settingsDraftFrom(saved));
  const [baseline, setBaseline] = useState(saved);
  if (baseline !== saved) {
    // A save (or a refresh) installed new settings: the form follows them.
    setBaseline(saved);
    setDraft(settingsDraftFrom(saved));
  }
  const [reason, setReason] = useState('');
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState('');

  const dirty = settingsDraftDirty(draft, saved);
  const errors = validateReferralSettings(draft, reason);
  // The reason is asked for at Save; every other rule shows as soon as it breaks.
  const { reason: _reasonError, ...ruleErrors } = errors;
  const shown: ReferralSettingsErrors = attempted ? errors : ruleErrors;
  useUnsavedChangesWarning(dirty);

  const patch = (next: Partial<ReferralSettingsDraft>) =>
    setDraft((current) => ({ ...current, ...next }));

  const save = useCallback(async () => {
    setAttempted(true);
    setServerError('');
    if (!dirty || hasSettingsErrors(validateReferralSettings(draft, reason))) return;
    setSaving(true);
    try {
      const res = await updateReferralSettings(settingsInputFromDraft(draft), reason.trim());
      if (!res.ok) {
        setServerError(res.error || 'Could not save the program settings');
        return;
      }
      setReason('');
      setAttempted(false);
      toast('Referral program saved', 'good');
      onSaved(res.data);
    } finally {
      setSaving(false);
    }
  }, [dirty, draft, onSaved, reason, toast]);

  const saveScope = useAdminSaveShortcut(() => void save(), dirty && !saving);

  const addMilestone = () => {
    const last = draft.milestones[draft.milestones.length - 1];
    const lastCount = last ? Number(last.referrals) || 0 : 0;
    patch({
      milestones: [
        ...draft.milestones,
        {
          key: milestoneKey(),
          referrals: String(lastCount > 0 ? lastCount + 5 : 3),
          reward: 'two_week',
        },
      ],
    });
  };

  const shareUrl = `${publicAppUrl()}/start?ref=YOURCODE`;

  return (
    <div ref={saveScope} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <form
        noValidate
        aria-label="Referral program settings"
        className="grid gap-3 p-3 xl:grid-cols-[minmax(0,1fr)_20rem]"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <div className="space-y-3">
          <section className="space-y-2.5 rounded-xl border border-edge bg-panel p-3">
            <label className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5 size-3.5 accent-[var(--accent)]"
                checked={draft.enabled}
                onChange={(event) => patch({ enabled: event.target.checked })}
              />
              <span>
                <span className="block text-xs font-semibold text-ink">Program enabled</span>
                <span className="block text-[11px] text-ink3">
                  Paused: links still load, new claims are refused, rewards already owed are still
                  paid.
                </span>
              </span>
            </label>
            <div className="grid gap-2 sm:grid-cols-2">
              <RewardSelect
                label="Friend gets"
                value={draft.refereeReward}
                onChange={(refereeReward) => patch({ refereeReward })}
              />
              <RewardSelect
                label="Referrer gets"
                value={draft.referrerReward}
                onChange={(referrerReward) => patch({ referrerReward })}
              />
              <Field
                label="Reward cap"
                hint="Most referrer rewards in one window. 0 pays none."
                {...(shown.rewardCap ? { error: shown.rewardCap } : {})}
              >
                <input
                  className={inputCls}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={1000}
                  value={draft.rewardCap}
                  onChange={(event) => patch({ rewardCap: event.target.value })}
                />
              </Field>
              <Field
                label="Cap window (days)"
                {...(shown.rewardWindowDays ? { error: shown.rewardWindowDays } : {})}
              >
                <input
                  className={inputCls}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={3650}
                  value={draft.rewardWindowDays}
                  onChange={(event) => patch({ rewardWindowDays: event.target.value })}
                />
              </Field>
            </div>
          </section>

          <section className="space-y-2 rounded-xl border border-edge bg-panel p-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-ink">Milestones</h2>
              <InfoButton
                label="About milestones"
                align="end"
                info={{
                  title: 'Milestones',
                  summary:
                    'A bonus when a referrer’s lifetime count of rewarded friends reaches a number — paid once, as a referral gift.',
                  points: [
                    'Counts climb strictly: each milestone needs more friends than the one before.',
                    `Up to ${REFERRAL_MILESTONES_MAX} milestones, each from 1 to 1,000 friends.`,
                    'Removing a milestone does not take back awards already given.',
                  ],
                }}
              />
            </header>
            {draft.milestones.length === 0 ? (
              <p className="text-[11px] text-ink3">
                No milestones — referrers earn per friend only.
              </p>
            ) : (
              <ol className="space-y-1.5">
                {draft.milestones.map((row, index) => {
                  const rowError = shown.milestoneRows?.[row.key];
                  return (
                    <li key={row.key} className="grid grid-cols-[1fr_1fr_auto] items-start gap-1.5">
                      <Field
                        label={`Milestone ${index + 1}: friends`}
                        {...(rowError ? { error: rowError } : {})}
                      >
                        <input
                          className={inputCls}
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={1000}
                          value={row.referrals}
                          onChange={(event) =>
                            patch({
                              milestones: draft.milestones.map((item) =>
                                item.key === row.key
                                  ? { ...item, referrals: event.target.value }
                                  : item,
                              ),
                            })
                          }
                        />
                      </Field>
                      <Field label="Bonus">
                        <select
                          className={inputCls}
                          value={row.reward}
                          onChange={(event) =>
                            patch({
                              milestones: draft.milestones.map((item) =>
                                item.key === row.key
                                  ? { ...item, reward: event.target.value as CompDuration }
                                  : item,
                              ),
                            })
                          }
                        >
                          {COMP_DURATIONS.map((option) => (
                            <option key={option.id} value={option.id}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <button
                        tabIndex={0}
                        type="button"
                        className={cn(btnCls, 'mt-[18px]')}
                        aria-label={`Remove milestone ${index + 1}`}
                        onClick={() =>
                          patch({
                            milestones: draft.milestones.filter((item) => item.key !== row.key),
                          })
                        }
                      >
                        <Trash2Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
            {shown.milestones ? (
              <p role="alert" className="text-[11px] text-bad">
                {shown.milestones}
              </p>
            ) : null}
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              disabled={draft.milestones.length >= REFERRAL_MILESTONES_MAX}
              onClick={addMilestone}
            >
              <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" /> Add milestone
            </button>
          </section>

          <FormCard className="rounded-xl">
            <FormCardContent divided={false} className="space-y-2 p-3">
              <Field
                label={`Share message (${draft.shareMessage.length}/${REFERRAL_SHARE_MAX})`}
                {...(shown.shareMessage ? { error: shown.shareMessage } : {})}
              >
                <textarea
                  className={cn(inputCls, 'h-20 resize-none')}
                  value={draft.shareMessage}
                  onChange={(event) => patch({ shareMessage: event.target.value })}
                />
              </Field>
              <Field
                label="Reason for this change"
                required
                {...(shown.reason
                  ? { error: shown.reason }
                  : { hint: 'Recorded in the audit log.' })}
              >
                <textarea
                  className={cn(inputCls, 'h-14 resize-none')}
                  value={reason}
                  maxLength={REFERRAL_REASON_MAX}
                  placeholder="Doubling the referrer reward for the November push."
                  onChange={(event) => setReason(event.target.value)}
                />
              </Field>
              <ReasonPicks
                reasons={REFERRAL_RULE_REASONS}
                value={reason}
                maxLength={REFERRAL_REASON_MAX}
                onPick={setReason}
              />
              {serverError ? (
                <p role="alert" className="text-xs text-bad">
                  {serverError}
                </p>
              ) : null}
            </FormCardContent>
            <FormCardFooter
              dirty={dirty}
              hint={
                dirty
                  ? undefined
                  : saved.updated_at
                    ? `Last saved ${dateTime(saved.updated_at)}${saved.updated_by_email ? ` by ${saved.updated_by_email}` : ''}`
                    : 'Never changed — built-in defaults'
              }
            >
              {dirty ? (
                <Btn
                  size="sm"
                  variant="quiet"
                  disabled={saving}
                  onClick={() => {
                    setDraft(settingsDraftFrom(saved));
                    setAttempted(false);
                    setServerError('');
                  }}
                >
                  Cancel
                </Btn>
              ) : null}
              <Btn size="sm" variant="primary" type="submit" loading={saving} disabled={!dirty}>
                Save program
              </Btn>
            </FormCardFooter>
          </FormCard>
        </div>

        <aside aria-label="Share card preview" className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink3">
            What a member shares
          </p>
          <div className="overflow-hidden rounded-xl border border-edge bg-panel shadow-theme-sm">
            <div className="h-1.5 bg-accent" aria-hidden="true" />
            <div className="space-y-2 p-3">
              <p
                className="whitespace-pre-wrap break-words text-sm text-ink"
                data-testid="share-preview"
              >
                {draft.shareMessage.trim() || 'Your share message appears here.'}
              </p>
              <p className="truncate rounded-md border border-edge bg-panel2 px-2 py-1 font-mono text-[11px] text-accent">
                {shareUrl}
              </p>
              <p className="text-[11px] text-ink3">
                Your friend gets {compDurationPhrase(draft.refereeReward)} of Pro free. You get{' '}
                {compDurationPhrase(draft.referrerReward)} when they walk their first memory room.
              </p>
            </div>
          </div>
          {!draft.enabled ? (
            <p className="rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] px-2.5 py-1.5 text-[11px] text-warn">
              The program is paused: the link loads, but friends cannot claim it.
            </p>
          ) : null}
        </aside>
      </form>
    </div>
  );
}
