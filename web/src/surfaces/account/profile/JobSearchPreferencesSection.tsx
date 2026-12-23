import { useId } from 'react';
import {
  BadgeDollarSignIcon,
  Clock3Icon,
  FileCheck2Icon,
  GhostIcon,
  LayoutGridIcon,
  RadioTowerIcon,
  RotateCcwIcon,
  Rows3Icon,
  SlidersHorizontalIcon,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { focusRing } from '@linearbits/design/ui/typography';
import { useAuth } from '@/platform/session/authContext';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { normalizeJobsSiteConfig } from '@/lib/siteConfig';
import { useJobSearchPrefsSync } from '@/surfaces/account/settings/useJobSearchPrefsSync';
import { CardHeader, ToggleRow } from '@/components/shared/profileUi';
import {
  resetJobSearchPrefs,
  resolveJobSearchSort,
  resolveJobSearchView,
  updateJobSearchPrefs,
  useJobSearchPrefs,
  type JobSearchSignals,
  type JobSearchSort,
  type JobSearchWorkMode,
} from '@/store/user-prefs/jobSearchPrefs';

const SORT_LABELS: Readonly<Record<JobSearchSort, string>> = {
  fresh: 'Freshest first',
  relevance: 'Most relevant',
  posted: 'Newest posting',
  salary: 'Highest salary',
  match: 'Best résumé match',
  ghost: 'Lowest ghost risk',
  company: 'Company A–Z',
};

const WORK_MODE_LABELS: Readonly<Record<JobSearchWorkMode, string>> = {
  '': 'Any work mode',
  remote: 'Remote',
  hybrid: 'Hybrid',
  on_site: 'On-site',
};

const SIGNALS: readonly {
  key: keyof JobSearchSignals;
  label: string;
  detail: string;
  icon: LucideIcon;
}[] = [
  { key: 'salary', label: 'Salary', detail: 'Disclosed pay ranges', icon: BadgeDollarSignIcon },
  {
    key: 'match',
    label: 'Résumé match',
    detail: 'Fit score when a résumé is active',
    icon: FileCheck2Icon,
  },
  { key: 'freshness', label: 'Freshness', detail: 'Posting and update recency', icon: Clock3Icon },
  {
    key: 'ghostRisk',
    label: 'Ghost risk',
    detail: 'Confidence the role is still open',
    icon: GhostIcon,
  },
];

/**
 * Profile → Jobs: how the job board opens for this reader. The same
 * preference the board's view switch writes, kept with Learn's other
 * preferences and carried on the account with its saved searches.
 */
export function JobSearchPreferencesSection({ readOnly = false }: { readOnly?: boolean }) {
  useJobSearchPrefsSync();
  const ids = useId();
  const { userId, isAnonymous } = useAuth();
  const prefs = useJobSearchPrefs();
  const site = normalizeJobsSiteConfig(useSiteConfig().config.jobs);
  const view = resolveJobSearchView(prefs, site.defaultView);
  const sort = resolveJobSearchSort(prefs, site.defaultSort);
  const synced = Boolean(userId) && !isAnonymous;
  const customized =
    prefs.view !== null ||
    prefs.defaultSort !== null ||
    prefs.defaultWorkMode !== '' ||
    Object.values(prefs.signals).some((on) => !on);

  return (
    <section aria-labelledby={`${ids}-title`} className="space-y-4">
      <div className="pf-card">
        <CardHeader
          icon={SlidersHorizontalIcon}
          title="Job board"
          titleId={`${ids}-title`}
          description={
            synced
              ? 'Saved to your account and applied on every device.'
              : 'Saved on this browser. Sign in to carry them to your other devices.'
          }
          actions={
            <button
              tabIndex={readOnly || !customized ? -1 : 0}
              type="button"
              onClick={resetJobSearchPrefs}
              disabled={readOnly || !customized}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-[var(--pf-radius-ctl)] border border-edge bg-panel px-2.5 text-xs font-semibold text-ink2 transition hover:border-[var(--ph-line)] hover:text-ink disabled:opacity-40',
                focusRing,
              )}
            >
              <RotateCcwIcon className="size-3.5" aria-hidden />
              Reset
            </button>
          }
        />

        <div className="pf-card__body grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,14rem),1fr))]">
          <fieldset disabled={readOnly} className="min-w-0">
            <legend className="pf-label">Results view</legend>
            <div className="pf-seg max-w-full flex-wrap">
              {(
                [
                  { id: 'list', label: 'List', Icon: Rows3Icon },
                  { id: 'grid', label: 'Cards', Icon: LayoutGridIcon },
                ] as const
              ).map(({ id, label, Icon }) => (
                <button
                  tabIndex={0}
                  key={id}
                  type="button"
                  aria-pressed={view === id}
                  onClick={() => updateJobSearchPrefs({ view: id })}
                  className="pf-seg__btn"
                >
                  <Icon className="size-3.5" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="min-w-0">
            <label htmlFor={`${ids}-sort`} className="pf-label">
              Default sort
            </label>
            <select
              id={`${ids}-sort`}
              value={sort}
              disabled={readOnly}
              onChange={(event) =>
                updateJobSearchPrefs({ defaultSort: event.target.value as JobSearchSort })
              }
              className="pf-select"
            >
              {(Object.keys(SORT_LABELS) as JobSearchSort[]).map((value) => (
                <option key={value} value={value}>
                  {SORT_LABELS[value]}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor={`${ids}-mode`} className="pf-label">
              Work mode
            </label>
            <select
              id={`${ids}-mode`}
              value={prefs.defaultWorkMode}
              disabled={readOnly}
              onChange={(event) =>
                updateJobSearchPrefs({ defaultWorkMode: event.target.value as JobSearchWorkMode })
              }
              className="pf-select"
            >
              {(Object.keys(WORK_MODE_LABELS) as JobSearchWorkMode[]).map((value) => (
                <option key={value} value={value}>
                  {WORK_MODE_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <fieldset disabled={readOnly} aria-labelledby={`${ids}-signals`} className="pf-card min-w-0">
        <CardHeader
          icon={RadioTowerIcon}
          title="Signals on each posting"
          titleId={`${ids}-signals`}
          as="p"
          description="What each job card shows at a glance on the board."
        />
        <div className="pf-card__body grid gap-2.5 grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))]">
          {SIGNALS.map(({ key, label, detail, icon }) => (
            <ToggleRow
              key={key}
              icon={icon}
              title={label}
              hint={detail}
              input={{
                checked: prefs.signals[key],
                onChange: (event) =>
                  updateJobSearchPrefs({
                    signals: { ...prefs.signals, [key]: event.target.checked },
                  }),
              }}
            />
          ))}
        </div>
      </fieldset>
    </section>
  );
}
