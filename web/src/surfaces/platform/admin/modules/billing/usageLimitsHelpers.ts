import {
  describeCell,
  sameCell,
  type UsageLimitCell,
  type UsageLimitPeriod,
  type UsageLimitRow,
  type UsageLimitsSnapshot,
  type UsageLimitUpdate,
} from './usageLimitsApi';

export type RowDraft = {
  period: UsageLimitPeriod;
  active: boolean;
  plans: Record<string, UsageLimitCell>;
  offers: Record<string, UsageLimitCell>;
};

export const PERIOD_LABELS: Record<UsageLimitPeriod, string> = {
  day: 'Per day (UTC)',
  week: 'Per week (Mon UTC)',
  month: 'Per month',
  never: 'Total (never resets)',
  billing_cycle: 'Per billing cycle',
};

export const NONE: UsageLimitCell = { mode: 'none' };
export const REASON_MAX = 500;

export function cellRank(cell: UsageLimitCell): number {
  if (cell.mode === 'unlimited') return 1_000_001;
  if (cell.mode === 'limit') return cell.limit;
  return 0;
}

export function draftOf(row: UsageLimitRow): RowDraft {
  return { period: row.period, active: row.active, plans: row.plans, offers: row.offers };
}

/**
 * Only the cells the operator changed, so a reload after another operator's
 * save shows their change instead of replaying a stale full copy over it.
 */
export type TouchedCells = UsageLimitUpdate;

export function viewOf(row: UsageLimitRow, touched: TouchedCells | undefined): RowDraft {
  if (!touched) return draftOf(row);
  return {
    period: touched.period ?? row.period,
    active: touched.active ?? row.active,
    plans: { ...row.plans, ...touched.plans },
    offers: { ...row.offers, ...touched.offers },
  };
}

/** Only what moved, so an untouched plan is never rewritten. */
export function diffRow(row: UsageLimitRow, draft: RowDraft): UsageLimitUpdate {
  const update: UsageLimitUpdate = {};
  if (draft.period !== row.period) update.period = draft.period;
  if (draft.active !== row.active) update.active = draft.active;
  const diffCells = (
    before: Record<string, UsageLimitCell>,
    after: Record<string, UsageLimitCell>,
  ) => {
    const changed: Record<string, UsageLimitCell> = {};
    for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
      const next = after[id] ?? NONE;
      if (!sameCell(before[id] ?? NONE, next)) changed[id] = next;
    }
    return Object.keys(changed).length ? changed : undefined;
  };
  const plans = diffCells(row.plans, draft.plans);
  const offers = diffCells(row.offers, draft.offers);
  if (plans) update.plans = plans;
  if (offers) update.offers = offers;
  return update;
}

export function isEmptyUpdate(update: UsageLimitUpdate): boolean {
  return (
    update.period === undefined &&
    update.active === undefined &&
    update.plans === undefined &&
    update.offers === undefined
  );
}

export function cellValid(cell: UsageLimitCell): boolean {
  return (
    cell.mode !== 'limit' ||
    (Number.isInteger(cell.limit) && cell.limit >= 0 && cell.limit <= 1_000_000)
  );
}

/** Human summary of a pending save, for the confirm dialog. */
export function summarize(
  row: UsageLimitRow,
  update: UsageLimitUpdate,
  snapshot: UsageLimitsSnapshot,
) {
  const period = update.period ?? row.period;
  const lines: string[] = [];
  if (update.period)
    lines.push(`Period: ${PERIOD_LABELS[row.period]} → ${PERIOD_LABELS[update.period]}`);
  if (update.active !== undefined)
    lines.push(update.active ? 'Turn the limit on' : 'Turn the limit off');
  const name = (id: string, kind: 'plan' | 'offer') =>
    kind === 'plan'
      ? (snapshot.plans.find((p) => p.id === id)?.name ?? id)
      : `+ ${snapshot.offers.find((o) => o.id === id)?.title ?? id}`;
  for (const [kind, cells, before] of [
    ['plan', update.plans, row.plans],
    ['offer', update.offers, row.offers],
  ] as const) {
    for (const [id, cell] of Object.entries(cells ?? {})) {
      lines.push(
        `${name(id, kind)}: ${describeCell(before[id] ?? NONE, row.period)} → ${describeCell(cell, period)}`,
      );
    }
  }
  return lines;
}
