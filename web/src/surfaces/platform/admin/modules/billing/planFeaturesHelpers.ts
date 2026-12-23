import {
  type FeatureEnforcement,
  type FeatureTier,
  type PlanFeatureRow,
  type PlanFeaturesSnapshot,
  type PlanFeatureUpdate,
} from './planFeaturesApi';

export type RowDraft = {
  active: boolean;
  plans: Record<string, boolean>;
  offers: Record<string, boolean>;
};

export type TierFilter = 'all' | FeatureTier;

export const REASON_MAX = 500;

export const ENFORCEMENT_LABEL: Record<FeatureEnforcement, string> = {
  'api+app': 'API + app',
  api: 'API',
  app: 'App only',
  none: 'Label only',
};

export const ENFORCEMENT_HINT: Record<FeatureEnforcement, string> = {
  'api+app': 'The API refuses accounts without it and the app walls the surface.',
  api: 'The API decides; the app shows whatever the API serves.',
  app: 'The learner app walls the surface; the API serves the underlying data either way.',
  none: 'Nothing in Learn reads this feature: it changes plan cards only, or another service enforces it.',
};

export const TIER_LABEL: Record<FeatureTier, string> = {
  free: 'Free',
  pro: 'Paid only',
  none: 'No plan',
  off: 'Off',
};

// Ink text on a tinted fill: the accent and good hues fail contrast as 9px text.
export const tierChipCls: Record<FeatureTier, string> = {
  free: 'border-[color:color-mix(in_srgb,var(--good)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_16%,transparent)] text-ink',
  pro: 'border-[color:color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color:color-mix(in_srgb,var(--accent)_20%,transparent)] text-ink',
  none: 'border-edge text-ink2',
  off: 'border-[color:color-mix(in_srgb,var(--warn)_45%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_14%,transparent)] text-ink',
};

export const chipCls =
  'inline-flex items-center rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide';

/** Free, then the sold plan, then legacy and anything else. */
export function planRank(id: string): number {
  if (id === 'free') return 0;
  if (id === 'pro') return 1;
  if (id === 'starter') return 3;
  return 2;
}

export function draftOf(row: PlanFeatureRow): RowDraft {
  return { active: row.active, plans: { ...row.plans }, offers: { ...row.offers } };
}

/**
 * What the operator actually changed: only the cells that differ from the row
 * as last read. Drafts are stored this way, not as a full copy of the row, so
 * a reload after another operator's save shows their change instead of
 * replaying the stale copy back over it as if it were this operator's edit.
 */
export type TouchedCells = {
  active?: boolean;
  plans: Record<string, boolean>;
  offers: Record<string, boolean>;
};

export function touchedCells(row: PlanFeatureRow, view: RowDraft): TouchedCells | undefined {
  const pick = (saved: Record<string, boolean>, next: Record<string, boolean>) => {
    const out: Record<string, boolean> = {};
    for (const [id, included] of Object.entries(next)) {
      if (Boolean(saved[id]) !== included) out[id] = included;
    }
    return out;
  };
  const plans = pick(row.plans, view.plans);
  const offers = pick(row.offers, view.offers);
  const active = view.active !== row.active ? view.active : undefined;
  if (active === undefined && !Object.keys(plans).length && !Object.keys(offers).length) {
    return undefined;
  }
  return { ...(active !== undefined ? { active } : {}), plans, offers };
}

export function viewOf(row: PlanFeatureRow, touched: TouchedCells | undefined): RowDraft {
  if (!touched) return draftOf(row);
  return {
    active: touched.active ?? row.active,
    plans: { ...row.plans, ...touched.plans },
    offers: { ...row.offers, ...touched.offers },
  };
}

function diffGrants(
  before: Record<string, boolean>,
  after: Record<string, boolean>,
): Record<string, boolean> | undefined {
  const changed: Record<string, boolean> = {};
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (Boolean(before[id]) !== Boolean(after[id])) changed[id] = Boolean(after[id]);
  }
  return Object.keys(changed).length ? changed : undefined;
}

/** Only what moved, so an untouched plan is never rewritten. */
export function diffRow(row: PlanFeatureRow, draft: RowDraft): Omit<PlanFeatureUpdate, 'reason'> {
  const update: Omit<PlanFeatureUpdate, 'reason'> = {};
  if (draft.active !== row.active) update.active = draft.active;
  const plans = diffGrants(row.plans, draft.plans);
  const offers = diffGrants(row.offers, draft.offers);
  if (plans) update.plans = plans;
  if (offers) update.offers = offers;
  return update;
}

export function isEmptyUpdate(update: Omit<PlanFeatureUpdate, 'reason'>): boolean {
  return update.active === undefined && !update.plans && !update.offers;
}

/** Paid plans the draft leaves without a feature Free includes. */
export function paidPlansMissingFreeFeature(
  draft: RowDraft,
  plans: PlanFeaturesSnapshot['plans'],
): string[] {
  if (!draft.plans.free) return [];
  return plans
    .filter((plan) => plan.active && plan.id !== 'free' && !draft.plans[plan.id])
    .map((plan) => plan.name || plan.id);
}

/** Human lines for the confirm dialog, consequences first. */
export function summarize(
  row: PlanFeatureRow,
  update: Omit<PlanFeatureUpdate, 'reason'>,
  snapshot: PlanFeaturesSnapshot,
): string[] {
  const name = row.display_name || row.key;
  const lines: string[] = [];
  if (update.active === false) {
    lines.push(
      row.off_means === 'open'
        ? `Switch ${name} off: the gate lifts and everyone gets it, guests included.`
        : `Switch ${name} off: no plan grants it.`,
    );
  }
  if (update.active === true) lines.push(`Switch ${name} back on.`);
  const planName = (id: string) => snapshot.plans.find((p) => p.id === id)?.name ?? id;
  const offerName = (id: string) => snapshot.offers.find((o) => o.id === id)?.title ?? id;
  for (const [id, included] of Object.entries(update.plans ?? {})) {
    lines.push(
      included
        ? `${planName(id)} now includes ${name}.`
        : `${planName(id)} no longer includes ${name}. Members on ${planName(id)} lose it on their next request.`,
    );
  }
  for (const [id, included] of Object.entries(update.offers ?? {})) {
    lines.push(
      included
        ? `The ${offerName(id)} add-on now grants ${name}.`
        : `The ${offerName(id)} add-on no longer grants ${name}.`,
    );
  }
  if (row.enforcement === 'none') {
    lines.push(
      'Nothing in Learn enforces this feature: only plan cards and other services change.',
    );
  } else if (row.enforcement === 'app') {
    lines.push('Enforced by the learner app only; the API keeps serving the underlying data.');
  }
  return lines;
}
