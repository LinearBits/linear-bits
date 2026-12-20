import type { AnalyticsOrigin } from './track';

/**
 * Folds a dialog's free-text `source` label into the closed `origin` set.
 *
 * Every sign-in and upgrade call site already names where it stands
 * (`locked-catalog-item`, `run-studio-upgrade`, `feature:premium_content`…) and
 * until now nothing read those labels, so signups and upgrades could not be
 * attributed to the wall that produced them. The labels themselves cannot go to
 * analytics — they are open-ended strings — so they are folded here, first match
 * wins, and an unrecognised label reports as 'other' rather than leaking.
 *
 * Order matters: `locked-recall-dojo` is a dojo ask before it is a lock, and
 * `wallet-nudge-*` is a nudge whatever else its name contains.
 */
const RULES: readonly (readonly [RegExp, AnalyticsOrigin])[] = [
  // The /pro pages, before the feature id in the label can match a later rule.
  [/^pro:/, 'pricing'],
  [/^wallet-nudge/, 'nudge'],
  [/dojo/, 'dojo'],
  [/assessment|mock-pool/, 'assessment'],
  [/(^|-)run(-|$)|runner|recall-editor|debug/, 'run'],
  [/^onboarding/, 'onboarding'],
  [/dashboard/, 'dashboard'],
  // `prompt` is promptSignIn(): the pricing cards and the upgrade dialog asking a
  // guest to authenticate before checkout.
  [/^pricing|plan-card|^store|^prompt$/, 'pricing'],
  [/^header|^auth-button|account-menu/, 'header'],
  [/^deep-link|^link/, 'link'],
  [/^locked-(affordance|section|practice|scene|problem-animation)/, 'lock'],
  [/^locked-|^product-gate|^feature:|^content-unlock|memory-rooms/, 'wall'],
];

export function analyticsOriginOf(source: string | undefined): AnalyticsOrigin {
  const label = source?.trim().toLowerCase();
  if (!label) return 'other';
  for (const [pattern, origin] of RULES) {
    if (pattern.test(label)) return origin;
  }
  return 'other';
}
