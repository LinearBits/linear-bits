import type { LucideIcon } from 'lucide-react';
import type { AppPage } from '@/lib/navigation/routeDefs';
import type { FeatureFlagKey } from '@/lib/siteConfig';
import type { MeterKey, PlanAllowance } from '../planAllowances';

/** Plan flags that open a Pro feature (admin → Billing catalog → Pro features). */
export type ProFlagKey =
  | 'personalization'
  | 'code_execution'
  | 'debug_trace'
  | 'extra_solutions'
  | 'games'
  | 'plans'
  | 'timed_assessments'
  | 'printable_packs'
  | 'company_loops'
  | 'depth_rooms'
  | 'auto_apply'
  | 'priority_support';

/**
 * What a plan must hold. `flag` is on or off. `allowance` is a Usage limits
 * meter: any amount above zero opens the feature, and Pro may raise it.
 */
export type ProEntitlement =
  | { readonly kind: 'flag'; readonly key: ProFlagKey }
  | { readonly kind: 'allowance'; readonly meter: MeterKey };

/** Live catalog allowances for the two plans a feature compares. */
export interface ProFacts {
  readonly free: (meter: MeterKey) => PlanAllowance | null;
  readonly pro: (meter: MeterKey) => PlanAllowance | null;
}

/** Plain text, or text that quotes an allowance and so needs the live catalog. */
export type ProCopy = string | ((facts: ProFacts) => string);

export type ProFeatureGroupId = 'code' | 'practice' | 'progress' | 'career';

export interface ProFeatureGroup {
  readonly id: ProFeatureGroupId;
  readonly label: string;
  readonly summary: string;
}

export interface ProFeatureDetail {
  readonly title: string;
  readonly body: string;
}

export interface ProFeatureEntry {
  readonly page: AppPage;
  /** Path, query or hash under the page. */
  readonly to?: string;
  readonly label: string;
}

export interface ProFeature<Id extends string = string> {
  /** URL slug under `/pro`. Renaming it breaks shared links. */
  readonly id: Id;
  readonly group: ProFeatureGroupId;
  readonly icon: LucideIcon;
  readonly title: string;
  /** One line that says what the learner gets. */
  readonly tagline: string;
  readonly entitlement: ProEntitlement;
  readonly free: ProCopy;
  readonly pro: ProCopy;
  readonly details: readonly ProFeatureDetail[];
  /** How to use it, in order. */
  readonly steps: readonly string[];
  /** A usage limit Free can spend on part of the feature without the plan flag. */
  readonly freeMeter?: MeterKey;
  /** Usage limits that cap the feature, shown with live balances. */
  readonly meters?: readonly MeterKey[];
  readonly open: ProFeatureEntry;
  /** Other pages the feature also lives on. */
  readonly links?: readonly ProFeatureEntry[];
  /** Release flags beyond the entry page's own; any one off means not released. */
  readonly release?: readonly FeatureFlagKey[];
  /** Customer rollout flag. Admins have the feature before it is on. */
  readonly rollout?: FeatureFlagKey;
}

export function defineProFeature<const Id extends string>(feature: ProFeature<Id>): ProFeature<Id> {
  return feature;
}
