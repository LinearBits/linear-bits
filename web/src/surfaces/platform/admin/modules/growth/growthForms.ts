import type { CompDuration } from '@admin/modules/comps/compsApi';
import { formatDateTime } from '@admin/lib/format';
import {
  BILLING_INTERVALS,
  PROMO_CODE_PATTERN,
  type BillingInterval,
  type PromoCode,
  type PromoCodeInput,
  type ReferralProgramSettings,
  type ReferralSettingsInput,
} from './growthApi';

/**
 * Form state and validation for the Growth module, kept apart from the panels
 * so the rules the server enforces are checked (and tested) in one place.
 */

export type PromoPresetId = 'free_month' | 'two_weeks' | 'custom';

export const PROMO_PRESETS: readonly {
  id: PromoPresetId;
  label: string;
  hint: string;
  trialDays: number | null;
}[] = [
  { id: 'free_month', label: 'Free month', hint: '30 days on Pro, new customers', trialDays: 30 },
  {
    id: 'two_weeks',
    label: 'Two weeks free',
    hint: '14 days on Pro, new customers',
    trialDays: 14,
  },
  { id: 'custom', label: 'Custom', hint: 'Any length, plans and limits', trialDays: null },
];

export type PromoDraft = {
  code: string;
  description: string;
  trialDays: string;
  planIds: string[];
  intervals: BillingInterval[];
  newCustomersOnly: boolean;
  maxRedemptions: string;
  perCustomerLimit: string;
  startsAt: string;
  expiresAt: string;
  campaign: string;
  active: boolean;
};

export type PromoDraftErrors = Partial<Record<keyof PromoDraft, string>>;

export const PROMO_DESCRIPTION_MAX = 500;
export const PROMO_CAMPAIGN_MAX = 64;

export function promoDraftForPreset(preset: PromoPresetId, base?: PromoDraft): PromoDraft {
  const days = PROMO_PRESETS.find((option) => option.id === preset)?.trialDays ?? null;
  const start: PromoDraft = base ?? {
    code: '',
    description: '',
    trialDays: '30',
    planIds: ['pro'],
    intervals: ['month', 'year'],
    newCustomersOnly: true,
    maxRedemptions: '',
    perCustomerLimit: '1',
    startsAt: '',
    expiresAt: '',
    campaign: '',
    active: true,
  };
  if (days === null) return start;
  return {
    ...start,
    trialDays: String(days),
    planIds: ['pro'],
    intervals: ['month', 'year'],
    newCustomersOnly: true,
  };
}

/** The preset a draft still matches, so the picker follows hand edits. */
export function presetOfDraft(draft: PromoDraft): PromoPresetId {
  const standard =
    draft.planIds.length === 1 &&
    draft.planIds[0] === 'pro' &&
    sameSet(draft.intervals, ['month', 'year']) &&
    draft.newCustomersOnly;
  if (standard && draft.trialDays === '30') return 'free_month';
  if (standard && draft.trialDays === '14') return 'two_weeks';
  return 'custom';
}

/** `2026-11-01T09:00` in local time, as a `datetime-local` input wants it. */
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** A `datetime-local` value (local time) as an RFC3339 instant, or null when blank. */
function fromLocalInput(value: string): string | null {
  if (!value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function promoDraftFromCode(code: PromoCode): PromoDraft {
  return {
    code: code.code,
    description: code.description,
    trialDays: String(code.trial_days),
    planIds: [...code.plan_ids],
    intervals: [...code.intervals],
    newCustomersOnly: code.new_customers_only,
    maxRedemptions: code.max_redemptions === null ? '' : String(code.max_redemptions),
    perCustomerLimit: String(code.per_customer_limit),
    startsAt: toLocalInput(code.starts_at),
    expiresAt: toLocalInput(code.expires_at),
    campaign: code.campaign ?? '',
    active: code.active,
  };
}

function wholeNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function normalizePromoCodeText(value: string): string {
  return value.trim().toUpperCase();
}

export function validatePromoDraft(draft: PromoDraft, editing = false): PromoDraftErrors {
  const errors: PromoDraftErrors = {};
  const code = normalizePromoCodeText(draft.code);
  if (!editing && code && !PROMO_CODE_PATTERN.test(code)) {
    errors.code =
      '3–32 characters: letters, digits, - or _, starting with a letter or digit. Leave blank to generate one.';
  }
  const days = wholeNumber(draft.trialDays);
  if (days === null || days < 1 || days > 365) {
    errors.trialDays = 'A whole number of days from 1 to 365.';
  }
  if (draft.planIds.length === 0) errors.planIds = 'Pick at least one plan.';
  if (draft.intervals.length === 0) errors.intervals = 'Pick at least one billing cycle.';
  if (draft.maxRedemptions.trim()) {
    const max = wholeNumber(draft.maxRedemptions);
    if (max === null || max < 1) errors.maxRedemptions = 'Blank for unlimited, or 1 or more.';
  }
  const perCustomer = wholeNumber(draft.perCustomerLimit);
  if (perCustomer === null || perCustomer < 1 || perCustomer > 10) {
    errors.perCustomerLimit = 'From 1 to 10.';
  }
  const starts = draft.startsAt.trim() ? fromLocalInput(draft.startsAt) : null;
  const expires = draft.expiresAt.trim() ? fromLocalInput(draft.expiresAt) : null;
  if (draft.startsAt.trim() && !starts) errors.startsAt = 'Not a valid date.';
  if (draft.expiresAt.trim() && !expires) errors.expiresAt = 'Not a valid date.';
  if (starts && expires && Date.parse(expires) <= Date.parse(starts)) {
    errors.expiresAt = 'Must be after the start.';
  }
  if (draft.description.length > PROMO_DESCRIPTION_MAX) {
    errors.description = `At most ${PROMO_DESCRIPTION_MAX} characters.`;
  }
  if (draft.campaign.trim().length > PROMO_CAMPAIGN_MAX) {
    errors.campaign = `At most ${PROMO_CAMPAIGN_MAX} characters.`;
  }
  return errors;
}

/** The request body for a valid draft. A blank code is left out (server-generated). */
export function promoInputFromDraft(draft: PromoDraft): PromoCodeInput {
  const code = normalizePromoCodeText(draft.code);
  const campaign = draft.campaign.trim();
  return {
    ...(code ? { code } : {}),
    description: draft.description.trim(),
    trial_days: Number(draft.trialDays.trim()),
    plan_ids: [...draft.planIds],
    intervals: BILLING_INTERVALS.filter((interval) => draft.intervals.includes(interval)),
    new_customers_only: draft.newCustomersOnly,
    max_redemptions: draft.maxRedemptions.trim() ? Number(draft.maxRedemptions.trim()) : null,
    per_customer_limit: Number(draft.perCustomerLimit.trim()),
    starts_at: fromLocalInput(draft.startsAt),
    expires_at: fromLocalInput(draft.expiresAt),
    active: draft.active,
    campaign: campaign || null,
  };
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value) => b.includes(value));
}

function sameInstant(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  return Date.parse(a) === Date.parse(b);
}

/** Only the fields an edit changed — a PATCH that leaves the rest alone. */
export function promoPatch(
  original: PromoCode,
  input: PromoCodeInput,
): Partial<Omit<PromoCodeInput, 'code'>> {
  const patch: Partial<Omit<PromoCodeInput, 'code'>> = {};
  if (input.description !== original.description) patch.description = input.description;
  if (input.trial_days !== original.trial_days) patch.trial_days = input.trial_days;
  if (!sameSet(input.plan_ids, original.plan_ids)) patch.plan_ids = input.plan_ids;
  if (!sameSet(input.intervals, original.intervals)) patch.intervals = input.intervals;
  if (input.new_customers_only !== original.new_customers_only) {
    patch.new_customers_only = input.new_customers_only;
  }
  if (input.max_redemptions !== original.max_redemptions) {
    patch.max_redemptions = input.max_redemptions;
  }
  if (input.per_customer_limit !== original.per_customer_limit) {
    patch.per_customer_limit = input.per_customer_limit;
  }
  // Compared as instants: the form keeps minutes, the server may keep seconds.
  if (!sameInstant(input.starts_at, toMinute(original.starts_at)))
    patch.starts_at = input.starts_at;
  if (!sameInstant(input.expires_at, toMinute(original.expires_at))) {
    patch.expires_at = input.expires_at;
  }
  if (input.active !== original.active) patch.active = input.active;
  if ((input.campaign ?? null) !== (original.campaign ?? null)) patch.campaign = input.campaign;
  return patch;
}

function toMinute(iso: string | null): string | null {
  return iso ? fromLocalInput(toLocalInput(iso)) : null;
}

const CYCLE_ADVERB: Record<BillingInterval, string> = {
  week: 'weekly',
  month: 'monthly',
  year: 'yearly',
};

export function planLabel(planId: string): string {
  return planId ? planId.charAt(0).toUpperCase() + planId.slice(1) : planId;
}

export function cyclesLabel(intervals: readonly string[]): string {
  return BILLING_INTERVALS.filter((interval) => intervals.includes(interval))
    .map((interval) => CYCLE_ADVERB[interval])
    .join(' or ');
}

const SHORT_DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

/**
 * What the customer experiences, in one sentence, plus the limits that apply.
 * The first line is the promise the pricing page makes; it is what an owner
 * should read before publishing a code.
 */
export function promoPreview(draft: PromoDraft): { sentence: string; terms: string[] } {
  const days = wholeNumber(draft.trialDays);
  const length = days === null ? 'the trial' : `${days} day${days === 1 ? '' : 's'}`;
  const plans = draft.planIds.length ? draft.planIds.map(planLabel).join(' or ') : 'the plan';
  const cycles = cyclesLabel(draft.intervals);
  const sentence = `Customers enter a card and pay nothing for ${length}; then ${plans}${cycles ? ` ${cycles}` : ''} renews unless they cancel.`;
  const terms: string[] = [
    draft.newCustomersOnly ? 'New customers only' : 'Open to returning customers',
  ];
  const max = wholeNumber(draft.maxRedemptions);
  terms.push(max ? `Up to ${max.toLocaleString()} redemptions` : 'Unlimited redemptions');
  const perCustomer = wholeNumber(draft.perCustomerLimit);
  if (perCustomer && perCustomer > 1) terms.push(`${perCustomer} uses per customer`);
  const starts = fromLocalInput(draft.startsAt);
  const expires = fromLocalInput(draft.expiresAt);
  if (starts) terms.push(`From ${formatDateTime(starts, SHORT_DATE)}`);
  if (expires) terms.push(`Until ${formatDateTime(expires, SHORT_DATE)}`);
  if (!draft.active) terms.push('Saved inactive — nobody can redeem it yet');
  return { sentence, terms };
}

// ---------------------------------------------------------------------------
// Referral program settings

export const REFERRAL_SHARE_MAX = 280;
export const REFERRAL_REASON_MAX = 500;
export const REFERRAL_MILESTONES_MAX = 6;

type MilestoneDraft = { key: string; referrals: string; reward: CompDuration };

export type ReferralSettingsDraft = {
  enabled: boolean;
  refereeReward: CompDuration;
  referrerReward: CompDuration;
  rewardCap: string;
  rewardWindowDays: string;
  milestones: MilestoneDraft[];
  shareMessage: string;
};

export type ReferralSettingsErrors = {
  rewardCap?: string;
  rewardWindowDays?: string;
  milestones?: string;
  /** Per-row messages, keyed by the row's draft key. */
  milestoneRows?: Record<string, string>;
  shareMessage?: string;
  reason?: string;
};

export function milestoneKey(): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  if (uuid) return `milestone-${uuid}`;
  return `milestone-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function settingsDraftFrom(settings: ReferralProgramSettings): ReferralSettingsDraft {
  return {
    enabled: settings.enabled,
    refereeReward: settings.referee_reward,
    referrerReward: settings.referrer_reward,
    rewardCap: String(settings.reward_cap),
    rewardWindowDays: String(settings.reward_window_days),
    milestones: settings.milestones.map((row) => ({
      key: milestoneKey(),
      referrals: String(row.referrals),
      reward: row.reward,
    })),
    shareMessage: settings.share_message,
  };
}

export function validateReferralSettings(
  draft: ReferralSettingsDraft,
  reason: string,
): ReferralSettingsErrors {
  const errors: ReferralSettingsErrors = {};
  const cap = wholeNumber(draft.rewardCap);
  if (cap === null || cap > 1000) errors.rewardCap = 'From 0 to 1,000 rewarded friends.';
  const window = wholeNumber(draft.rewardWindowDays);
  if (window === null || window < 1 || window > 3650) {
    errors.rewardWindowDays = 'From 1 to 3,650 days.';
  }
  if (draft.milestones.length > REFERRAL_MILESTONES_MAX) {
    errors.milestones = `At most ${REFERRAL_MILESTONES_MAX} milestones.`;
  }
  const rows: Record<string, string> = {};
  let previous = 0;
  for (const row of draft.milestones) {
    const count = wholeNumber(row.referrals);
    if (count === null || count < 1 || count > 1000) {
      rows[row.key] = 'From 1 to 1,000 friends.';
      continue;
    }
    if (count <= previous) {
      rows[row.key] = `Must be more than ${previous} — milestones climb.`;
    }
    previous = Math.max(previous, count);
  }
  if (Object.keys(rows).length > 0) {
    errors.milestoneRows = rows;
    errors.milestones ??= 'Each milestone needs more friends than the one before it.';
  }
  if (!draft.shareMessage.trim()) errors.shareMessage = 'Write the message members share.';
  else if (draft.shareMessage.length > REFERRAL_SHARE_MAX) {
    errors.shareMessage = `At most ${REFERRAL_SHARE_MAX} characters.`;
  }
  if (!reason.trim()) errors.reason = 'Say why — it goes in the audit log.';
  else if (reason.length > REFERRAL_REASON_MAX) {
    errors.reason = `At most ${REFERRAL_REASON_MAX} characters.`;
  }
  return errors;
}

export function hasSettingsErrors(errors: ReferralSettingsErrors): boolean {
  return Object.keys(errors).length > 0;
}

export function settingsInputFromDraft(draft: ReferralSettingsDraft): ReferralSettingsInput {
  return {
    enabled: draft.enabled,
    referee_reward: draft.refereeReward,
    referrer_reward: draft.referrerReward,
    reward_cap: Number(draft.rewardCap.trim()),
    reward_window_days: Number(draft.rewardWindowDays.trim()),
    milestones: draft.milestones.map((row) => ({
      referrals: Number(row.referrals.trim()),
      reward: row.reward,
    })),
    share_message: draft.shareMessage.trim(),
  };
}

/** Compares what would be saved, so a draft edited back to the original is clean. */
export function settingsDraftDirty(
  draft: ReferralSettingsDraft,
  saved: ReferralProgramSettings,
): boolean {
  const current = JSON.stringify([
    draft.enabled,
    draft.refereeReward,
    draft.referrerReward,
    draft.rewardCap.trim(),
    draft.rewardWindowDays.trim(),
    draft.milestones.map((row) => [row.referrals.trim(), row.reward]),
    draft.shareMessage.trim(),
  ]);
  const original = JSON.stringify([
    saved.enabled,
    saved.referee_reward,
    saved.referrer_reward,
    String(saved.reward_cap),
    String(saved.reward_window_days),
    saved.milestones.map((row) => [String(row.referrals), row.reward]),
    saved.share_message.trim(),
  ]);
  return current !== original;
}
