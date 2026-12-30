import {
  ArrowRightIcon,
  BookOpenIcon,
  CheckCircle2Icon,
  ChevronRightIcon,
  ClockIcon,
  CompassIcon,
  Loader2Icon,
  LockIcon,
  PlusIcon,
} from 'lucide-react';
import { useMemo, useState, type CSSProperties } from 'react';
import { DifficultyChip } from '@linearbits/design/components';
import { CompanyAvatar } from '@/components/shared/CompanyAvatar';
import { browseBreadcrumbForItem } from '@/content/browse';
import type { Catalog } from '@/content/catalog';
import type { CatalogAccessVerdict } from '@/content/catalogLock';
import type { InterviewCompany } from '@/content/interviewCompanies';
import type { Difficulty, Item } from '@/content/types';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { countLabel } from '@/lib/utils/plural';
import type { ProblemStat } from '@/store/persistence/progress';
import {
  useLiveProblemUnlockBalance,
  useLiveProblemUnlockCost,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { getCompanyPrepPatterns } from '../companyLoops/companyPrepPatterns';
import { isFreePracticeTemplate, type PlanTemplateView } from '../data/planTemplatesApi';
import { planItemFallbackTitle } from '../planItemLabel';
import type { PlanItemsAccess } from '../planState/usePlanItemsAccess';
import { usePlanTemplateImpression } from '../usePlanTemplateImpression';
import { formatMinutes } from './CardChrome';
import { planLockedNeed } from './PlanTemplateCard';
import './company-practice.css';

const DIFFICULTY_ORDER: readonly Difficulty[] = ['Easy', 'Medium', 'Hard'];
const EMPTY_PROGRESS: Readonly<Record<string, ProblemStat>> = {};

type RowProgress = 'solved' | 'attempted' | 'todo';

export function resolveRowProgress(
  id: string,
  progressStats: Readonly<Record<string, ProblemStat>>,
): RowProgress {
  const stat = progressStats[canonicalItemId(id)] ?? progressStats[id];
  if (!stat) return 'todo';
  if (stat.runPassed || stat.mastered || stat.correct > 0) return 'solved';
  if (stat.attempts > 0) return 'attempted';
  return 'todo';
}

function resolveTopicLabel(
  item: Item | undefined,
  catalog: Pick<Catalog, 'getItem'>,
): string | null {
  if (!item) return null;
  if ('courses' in catalog) {
    try {
      const title = browseBreadcrumbForItem(item.id, catalog as Catalog).category?.title;
      if (title) return title;
    } catch {
      // Fall back to explicit tags when a partial test catalog is passed.
    }
  }
  const tag = item.tags?.[0]?.trim();
  if (!tag) return null;
  return tag
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function formatShortMinutes(minutes: number): string {
  const mins = Math.max(0, Math.round(minutes));
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function CompanyPracticeCard({
  template,
  company,
  existing,
  busy,
  disabled,
  access,
  catalog,
  verdictFor,
  progressStats = EMPTY_PROGRESS,
  solvedCount = 0,
  onUse,
  onOpenProblem,
  onOpenPlaybook,
  plansLocked = false,
}: {
  template: PlanTemplateView;
  company: InterviewCompany | undefined;
  existing: boolean;
  busy: boolean;
  disabled: boolean;
  access: PlanItemsAccess;
  catalog: Pick<Catalog, 'getItem'>;
  verdictFor: (id: string) => CatalogAccessVerdict;
  progressStats?: Readonly<Record<string, ProblemStat>>;
  solvedCount?: number;
  onUse: (template: PlanTemplateView) => void;
  onOpenProblem: (template: PlanTemplateView, itemId: string) => void;
  onOpenPlaybook?: ((companyId: string) => void) | undefined;
  plansLocked?: boolean;
}) {
  const impressionRef = usePlanTemplateImpression<HTMLButtonElement>(template.id);
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | Difficulty>('all');
  const [openOnly, setOpenOnly] = useState(false);

  const { lockedCount, openCount, signInUnlocks } = access;
  const lockedNeed = planLockedNeed(
    useLockHold(),
    signInUnlocks,
    useLiveProblemUnlockCost(),
    useLiveProblemUnlockBalance(),
  );
  const count = countLabel(template.problemCount, 'problem');
  const ActionIcon = busy
    ? Loader2Icon
    : plansLocked
      ? LockIcon
      : existing
        ? ArrowRightIcon
        : PlusIcon;
  const prepPatterns = useMemo(() => company && getCompanyPrepPatterns(company.id), [company]);
  const name = company?.name ?? template.title;
  const free = isFreePracticeTemplate(template);
  const canSave = !free && !plansLocked;
  const tagline =
    free && signInUnlocks && lockedCount > 0
      ? openCount > 0
        ? `Try ${countLabel(openCount, 'problem')} as a guest. Sign in with a free account to open the rest of this set.`
        : 'Sign in with a free account to open this set.'
      : template.tagline;

  const rows = useMemo(
    () =>
      template.itemIds.map((id, index) => {
        const item = catalog.getItem(id);
        const title = item?.title ?? planItemFallbackTitle(id);
        const verdict = item && verdictFor(id);
        const locked = !verdict || verdict.locked || verdict.reason !== undefined;
        const progress = resolveRowProgress(id, progressStats);
        const topic = resolveTopicLabel(item, catalog);
        const minutes =
          typeof item?.estimatedMinutes === 'number' && item.estimatedMinutes > 0
            ? item.estimatedMinutes
            : null;
        return { id, index, title, difficulty: item?.difficulty, locked, progress, topic, minutes };
      }),
    [template.itemIds, catalog, verdictFor, progressStats],
  );

  const difficultyCounts = useMemo(() => {
    const counts: Record<Difficulty, number> = { Easy: 0, Medium: 0, Hard: 0 };
    for (const row of rows) {
      if (row.difficulty) counts[row.difficulty] += 1;
    }
    const sum = counts.Easy + counts.Medium + counts.Hard;
    return sum > 0 ? counts : template.difficulty;
  }, [rows, template.difficulty]);

  const presentDifficulties = DIFFICULTY_ORDER.filter((d) => difficultyCounts[d] > 0);
  const mixTotal = difficultyCounts.Easy + difficultyCounts.Medium + difficultyCounts.Hard;
  const estimatedMinutes = useMemo(() => {
    const sum = rows.reduce((acc, row) => acc + (row.minutes ?? 0), 0);
    return sum > 0 ? sum : template.totalEstimatedMinutes > 0 ? template.totalEstimatedMinutes : 0;
  }, [rows, template.totalEstimatedMinutes]);

  const hasTopics = rows.some((row) => row.topic !== null);
  const hasEstimates = rows.some((row) => row.minutes !== null);
  const showFilters = presentDifficulties.length > 1 || (lockedCount > 0 && openCount > 0);

  const filteredRows = useMemo(
    () =>
      rows.filter((row) => {
        if (difficultyFilter !== 'all' && row.difficulty !== difficultyFilter) return false;
        if (openOnly && row.locked) return false;
        return true;
      }),
    [rows, difficultyFilter, openOnly],
  );

  const isFiltered = difficultyFilter !== 'all' || openOnly;
  const showGateDivider = !isFiltered && lockedCount > 0 && openCount > 0;
  const columnsClass = [
    'company-practice__ledger',
    hasTopics && 'has-topics',
    hasEstimates && 'has-time',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div
      className="company-practice__dossier"
      style={
        { '--company-color': company?.color ?? template.accent ?? 'var(--accent)' } as CSSProperties
      }
    >
      <div className="company-practice__hero">
        <div className="company-practice__header">
          <div className="company-practice__title" aria-live="polite">
            {company && (
              <CompanyAvatar company={company} size="lg" className="company-practice__avatar" />
            )}
            <div className="min-w-0">
              <div className="company-practice__heading-row">
                <h2>{name}</h2>
                {solvedCount > 0 && (
                  <span className="company-practice__progress-pill">
                    <CheckCircle2Icon aria-hidden className="size-3.5" />
                    {solvedCount}/{template.problemCount} solved
                  </span>
                )}
              </div>
              {tagline && <p className="company-practice__tagline">{tagline}</p>}
              <p className="company-practice__summary-line">
                <span>
                  {count}
                  {lockedCount > 0 && (
                    <>
                      {' '}
                      · {lockedCount}{' '}
                      {signInUnlocks
                        ? lockedCount === 1
                          ? 'needs a free account'
                          : 'need a free account'
                        : 'locked'}
                    </>
                  )}
                </span>
                {estimatedMinutes > 0 && (
                  <span className="company-practice__time-meta">
                    <ClockIcon aria-hidden className="size-3.5" />
                    About {formatMinutes(estimatedMinutes)}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="company-practice__actions">
            {company && onOpenPlaybook && (
              <button
                tabIndex={0}
                type="button"
                className="company-practice__secondary"
                aria-label={`Explore ${company.name} interview loop playbook`}
                onClick={() => onOpenPlaybook(company.id)}
              >
                <BookOpenIcon aria-hidden className="size-4" />
                Playbook
              </button>
            )}
            {canSave && (
              <button
                tabIndex={0}
                ref={impressionRef}
                type="button"
                className="company-practice__create"
                disabled={disabled || busy || template.problemCount === 0}
                aria-busy={busy}
                onClick={() => onUse(template)}
                aria-label={`Use plan: ${template.title} — ${count}${plansLocked ? ', Pro' : lockedCount ? `, ${lockedCount} locked` : ''}`}
              >
                <ActionIcon aria-hidden className={busy ? 'size-4 animate-spin' : 'size-4'} />
                {existing ? 'Open plan' : 'Create plan'}
              </button>
            )}
          </div>
        </div>

        {mixTotal > 0 && (
          <div className="company-practice__mix">
            <div className="company-practice__mix-bar" aria-hidden>
              {DIFFICULTY_ORDER.map((level) => {
                const value = difficultyCounts[level];
                if (value <= 0) return null;
                return (
                  <span
                    key={level}
                    data-difficulty={level.toLowerCase()}
                    style={{ flexGrow: value }}
                  />
                );
              })}
            </div>
            <div className="company-practice__mix-legend">
              {presentDifficulties.map((level) => (
                <span key={level} data-difficulty={level.toLowerCase()}>
                  <span className="company-practice__mix-dot" aria-hidden />
                  <span className="company-practice__mix-val">{difficultyCounts[level]}</span>{' '}
                  {level}
                </span>
              ))}
              {lockedCount > 0 && openCount > 0 && (
                <span className="company-practice__mix-access">{openCount} open now</span>
              )}
            </div>
          </div>
        )}
      </div>

      {showFilters && (
        <div className="company-practice__toolbar" role="group" aria-label="Filter problems">
          <div className="company-practice__filter-group">
            <button
              tabIndex={0}
              type="button"
              className="company-practice__filter-pill"
              aria-pressed={difficultyFilter === 'all'}
              onClick={() => setDifficultyFilter('all')}
            >
              All
              <span>{rows.length}</span>
            </button>
            {presentDifficulties.map((level) => (
              <button
                tabIndex={0}
                key={level}
                type="button"
                className="company-practice__filter-pill"
                data-difficulty={level.toLowerCase()}
                aria-pressed={difficultyFilter === level}
                onClick={() =>
                  setDifficultyFilter((current) => (current === level ? 'all' : level))
                }
              >
                {level}
                <span>{difficultyCounts[level]}</span>
              </button>
            ))}
          </div>

          {lockedCount > 0 && openCount > 0 && (
            <button
              tabIndex={0}
              type="button"
              className="company-practice__open-toggle"
              aria-pressed={openOnly}
              onClick={() => setOpenOnly((current) => !current)}
            >
              Open now
              <span>{openCount}</span>
            </button>
          )}
        </div>
      )}

      <div className={columnsClass}>
        <div className="company-practice__ledger-head" aria-hidden="true">
          <span className="company-practice__col-num">#</span>
          <span>Problem</span>
          {hasTopics && <span className="company-practice__col-topic">Topic</span>}
          {hasEstimates && <span className="company-practice__col-time">Est.</span>}
          <span className="company-practice__col-diff">Level</span>
          <span className="company-practice__col-status">Access</span>
        </div>

        {filteredRows.length === 0 ? (
          <div className="company-practice__empty-filter">
            <p>No problems match the selected filters.</p>
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setDifficultyFilter('all');
                setOpenOnly(false);
              }}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <ol className="company-practice__problems" aria-label={`${name} problems`}>
            {filteredRows.map((row, idx) => {
              const prevRow = filteredRows[idx - 1];
              const insertGate = showGateDivider && row.locked && prevRow && !prevRow.locked;
              const Icon = row.locked ? LockIcon : ArrowRightIcon;
              return (
                <li
                  key={row.id}
                  className={
                    row.locked ? 'company-practice__item is-locked' : 'company-practice__item'
                  }
                >
                  {insertGate && (
                    <div className="company-practice__gate-divider" aria-hidden="true">
                      <LockIcon className="size-3 shrink-0" />
                      <span>
                        {lockedCount}{' '}
                        {signInUnlocks
                          ? lockedCount === 1
                            ? 'more problem opens with a free account'
                            : 'more problems open with a free account'
                          : lockedCount === 1
                            ? `more problem needs ${lockedNeed}`
                            : `more problems need ${lockedNeed}`}
                      </span>
                    </div>
                  )}
                  <button
                    tabIndex={0}
                    type="button"
                    className="company-practice__row"
                    aria-label={`Open ${row.title}${row.locked ? ', locked' : ''}`}
                    onClick={() => onOpenProblem(template, row.id)}
                  >
                    <span className="company-practice__number" aria-hidden>
                      {row.progress === 'solved' ? (
                        <CheckCircle2Icon className="size-4 company-practice__solved-icon" />
                      ) : row.progress === 'attempted' ? (
                        <span className="company-practice__attempted-num">
                          <span className="company-practice__attempted-dot" />
                          {row.index + 1}
                        </span>
                      ) : (
                        row.index + 1
                      )}
                    </span>

                    <span className="company-practice__name">{row.title}</span>

                    {hasTopics && (
                      <span className="company-practice__topic">{row.topic ?? ''}</span>
                    )}

                    {hasEstimates && (
                      <span className="company-practice__time">
                        {row.minutes ? formatShortMinutes(row.minutes) : ''}
                      </span>
                    )}

                    <span className="company-practice__diff">
                      {row.difficulty && (
                        <DifficultyChip
                          difficulty={row.difficulty}
                          className="company-practice__chip"
                        />
                      )}
                    </span>

                    <span className="company-practice__status">
                      {row.locked ? (
                        <LockIcon aria-hidden className="size-3.5 company-practice__lock-icon" />
                      ) : (
                        <span className="company-practice__open-cue" aria-hidden>
                          <span className="company-practice__open-label">Start</span>
                          <Icon className="size-3.5 company-practice__arrow-icon" />
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      {company && onOpenPlaybook && (
        <div className="company-practice__guide">
          <div className="company-practice__guide-main">
            <span className="company-practice__guide-icon" aria-hidden>
              <CompassIcon className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="company-practice__guide-title">
                {prepPatterns
                  ? `Suggested study order for ${company.name}`
                  : `${company.name} hiring loop playbook`}
              </p>
              {prepPatterns ? (
                <div className="company-practice__pattern-flow" aria-label="Suggested patterns">
                  {prepPatterns.patterns.map((pattern, index) => (
                    <span key={pattern.name} className="company-practice__pattern-step">
                      <span className="company-practice__pattern-pill">{pattern.name}</span>
                      {index < prepPatterns.patterns.length - 1 && (
                        <ChevronRightIcon aria-hidden className="size-3 shrink-0 opacity-45" />
                      )}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="company-practice__guide-sub">
                  Level-calibrated rounds, evaluation rubrics, and preparation tips across L3 to
                  L5+.
                </p>
              )}
            </div>
          </div>

          <button
            tabIndex={0}
            type="button"
            className="company-practice__guide-cta"
            onClick={() => onOpenPlaybook(company.id)}
          >
            View {company.name} loop rounds
            <ChevronRightIcon aria-hidden className="size-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
