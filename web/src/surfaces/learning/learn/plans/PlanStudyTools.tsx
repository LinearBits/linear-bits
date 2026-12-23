import { useEffect, useId, useMemo, useState } from 'react';
import { AlarmClockIcon, ArrowRightIcon, ChevronDownIcon, Loader2Icon } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import { studioChrome } from '@/shell/studioChrome';
import { useAuthOptional } from '@/platform/session/authContext';
import { MockAssessmentStartButton } from '@/surfaces/career/interview/practice/MockAssessmentStartButton';
import { MOCK_DURATION_MINUTES, MOCK_PROBLEM_COUNT } from '@/store/interview/mockAssessment';
import { usePlan } from './PlanContext';
import { ScratchPadCard } from '@/surfaces/learning/learn/scratch/ScratchPadCard';
import type { PrepPlan, PrepPlanSummary } from './data/prepPlansApi';
import type { PlansRepository } from './data/planRepository';
import './plan-study-tools.css';

type LoadedPlan = {
  repo: PlansRepository;
  audience: string;
  id: string;
  revision: string;
  plan: PrepPlan | null;
  error: boolean;
};

function planOptionLabels(plans: readonly PrepPlanSummary[]): string[] {
  const names = plans.map((plan) => `${plan.title} · ${countLabel(plan.itemCount, 'problem')}`);
  const nameCounts = new Map<string, number>();
  for (const name of names) nameCounts.set(name, (nameCounts.get(name) ?? 0) + 1);

  const datedNames = plans.map((plan, index) => {
    const name = names[index]!;
    if (nameCounts.get(name) === 1) return name;
    const updated = new Date(plan.updatedAt).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
    return `Updated ${updated} · ${name}`;
  });
  const datedCounts = new Map<string, number>();
  for (const name of datedNames) datedCounts.set(name, (datedCounts.get(name) ?? 0) + 1);
  const seen = new Map<string, number>();
  return datedNames.map((name) => {
    const count = datedCounts.get(name) ?? 1;
    if (count === 1) return name;
    const number = (seen.get(name) ?? 0) + 1;
    seen.set(name, number);
    return `${number} of ${count} · ${name}`;
  });
}

export function PlanStudyTools({
  plans,
  loading,
}: {
  plans: readonly PrepPlanSummary[];
  loading: boolean;
}) {
  const { repo, activePlan } = usePlan();
  const auth = useAuthOptional();
  const audience = `${repo.kind}:${auth?.userId ?? 'guest'}`;
  const optionLabels = planOptionLabels(plans);
  const titleId = useId();
  const selectId = useId();
  const [choice, setChoice] = useState<{ audience: string; id: string } | null>(null);
  const [loaded, setLoaded] = useState<LoadedPlan | null>(null);
  const [retry, setRetry] = useState(0);
  const chosen = choice?.audience === audience ? plans.find((plan) => plan.id === choice.id) : null;
  const selected = chosen ?? plans.find((plan) => plan.id === activePlan?.id) ?? plans[0];
  const selectedId = selected?.id ?? '';
  const revision = selected?.updatedAt ?? '';
  // The plan open in the builder is the freshest copy of itself — when it is
  // the one selected here there is nothing to fetch. It still waits out a
  // loading list: across a repo flip the open plan belongs to the old repo.
  const active = !loading && activePlan?.id === selectedId ? activePlan : null;
  const activeSelected = active !== null;

  useEffect(() => {
    if (loading || !selectedId || activeSelected) return;
    let cancelled = false;
    void Promise.resolve()
      .then(() => repo.get(selectedId))
      .then(
        (plan) => {
          if (!cancelled) {
            setLoaded({ repo, audience, id: selectedId, revision, plan, error: !plan });
          }
        },
        () => {
          if (!cancelled) {
            setLoaded({ repo, audience, id: selectedId, revision, plan: null, error: true });
          }
        },
      );
    return () => {
      cancelled = true;
    };
  }, [repo, audience, selectedId, revision, loading, retry, activeSelected]);

  const current: { plan: PrepPlan | null; error: boolean } | null = active
    ? { plan: active, error: false }
    : !loading &&
        loaded?.repo === repo &&
        loaded.audience === audience &&
        loaded.id === selectedId &&
        loaded.revision === revision
      ? loaded
      : null;
  const selectedPlan = current?.plan ?? null;
  const itemIds = useMemo(
    () => selectedPlan?.items.map((item) => item.itemId) ?? [],
    [selectedPlan],
  );
  const pending = loading || (!!selectedId && !current);

  return (
    <section className="plan-study-tools studio-surface-card" aria-labelledby={titleId}>
      <div className="studio-surface-card__head">
        <div>
          <span className={studioChrome.metaLabel}>Beyond the practice run</span>
          <h2 id={titleId}>Practice tools</h2>
        </div>
      </div>

      <div className="plan-study-tools__selection">
        <label htmlFor={selectId}>Choose a practice set</label>
        <div className="plan-study-tools__select">
          <select
            id={selectId}
            value={selectedId}
            disabled={loading || plans.length === 0}
            onChange={(event) => setChoice({ audience, id: event.target.value })}
          >
            {!selectedId && (
              <option value="">{loading ? 'Loading plans…' : 'No practice sets yet'}</option>
            )}
            {plans.map((plan, index) => (
              <option key={plan.id} value={plan.id}>
                {optionLabels[index]}
              </option>
            ))}
          </select>
          <ChevronDownIcon aria-hidden="true" />
        </div>
        {pending ? (
          <p className="plan-study-tools__status" role="status">
            <Loader2Icon className="animate-spin" aria-hidden="true" /> Loading your study tools…
          </p>
        ) : current?.error ? (
          <div className="plan-study-tools__status" role="alert">
            <span>This plan could not be loaded.</span>
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                setLoaded(null);
                setRetry((value) => value + 1);
              }}
            >
              Try again <ArrowRightIcon aria-hidden="true" />
            </button>
          </div>
        ) : !selectedId ? (
          <p className="plan-study-tools__status">
            Build a session or choose a curated set to use these tools.
          </p>
        ) : null}
      </div>

      <div className="plan-study-tools__cards">
        <article className="plan-study-tools__card plan-study-tools__card--assessment">
          <span className="plan-study-tools__icon" aria-hidden="true">
            <AlarmClockIcon />
          </span>
          <span className={studioChrome.metaLabel}>Under pressure</span>
          <h3>Timed assessment</h3>
          <p>A blank editor and a clock. Timed assessments come with Pro.</p>
          <span className="plan-study-tools__detail">
            Up to {MOCK_PROBLEM_COUNT} problems · {MOCK_DURATION_MINUTES} minutes
          </span>
          <div className="plan-study-tools__action">
            {selectedPlan ? (
              <MockAssessmentStartButton
                key={`${audience}:${selectedId}`}
                planId={selectedPlan.id}
                planTitle={selectedPlan.title}
                itemIds={itemIds}
                compact
              />
            ) : (
              <span className="plan-study-tools__placeholder">
                Choose a session to build your assessment.
              </span>
            )}
          </div>
        </article>
        <ScratchPadCard />
      </div>
    </section>
  );
}
