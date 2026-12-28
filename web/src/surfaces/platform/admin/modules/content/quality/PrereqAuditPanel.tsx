import { useMemo } from 'react';
import {
  GitBranchIcon,
  LightbulbIcon,
  NetworkIcon,
  SearchCheckIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { pct } from '@admin/lib/format';
import { AdminDetailSection } from '@admin/shell/detail/AdminDetailHost';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import {
  fetchPrereqAudit,
  type PrereqAuditResponse,
  type PrereqEdgeReport,
} from './prereqAuditApi';
import { ReportCard, Th, useReport } from './QualityReport';
import { useDetailRows } from '@admin/shell/detail/useDetailRows';

const VERDICT_STYLE: Record<PrereqEdgeReport['verdict'], string> = {
  supported: 'text-good',
  weak: 'text-bad',
  insufficient_data: 'text-ink3',
};

const VERDICT_MEANING: Record<PrereqEdgeReport['verdict'], string> = {
  supported:
    'Learners who completed the prerequisite first succeed on the item measurably more often.',
  weak: 'Completing the prerequisite first adds no measurable lift — the edge may be unnecessary or point the wrong way.',
  insufficient_data: 'Too few learners on one side of the comparison to judge this edge yet.',
};

/** A signed whole-percentage lift: "+12%", "-4%". */
function liftLabel(value: number): string {
  return `${value > 0 ? '+' : ''}${pct(value)}`;
}

type Suggestion = PrereqAuditResponse['suggestions'][number];

const edgeKey = (edge: { itemId: string; prereqId: string }) => `${edge.itemId}<-${edge.prereqId}`;

function EdgeTitle({ prereqId, itemId }: { prereqId: string; itemId: string }) {
  return (
    <>
      <span className="font-mono">{prereqId}</span> → <span className="font-mono">{itemId}</span>
    </>
  );
}

/**
 * Content-QA report: validates the authored prerequisite graph against real
 * attempt sequences. For each edge it compares success on the item for learners
 * who completed the prerequisite first vs those who didn't; weak edges add no
 * lift. It also proposes non-authored orderings that strongly predict success.
 */
export function PrereqAuditPanel() {
  const { state, load } = useReport(fetchPrereqAudit);
  return (
    <ReportCard
      icon={GitBranchIcon}
      title="Prerequisite graph audit"
      info={{
        summary:
          'Checks each authored prerequisite against real attempt sequences, and proposes orderings the graph does not have yet.',
        points: [
          'Lift is the item success-rate difference between learners who completed the prerequisite first and those who didn’t; weak edges add no measurable lift.',
          'Suggested prerequisites are non-authored orderings that strongly predict success.',
          'Click an edge or a suggestion for its full numbers.',
        ],
        note: 'Uses attempt outcomes from the last 180 days, capped at 50,000 learner-item outcomes; a capped sample marks every verdict partial.',
      }}
      state={state}
      loadingLabel="Analyzing attempt sequences…"
      onRefresh={load}
    >
      {(data: PrereqAuditResponse) => <PrereqAuditReport data={data} />}
    </ReportCard>
  );
}

const NO_EDGES: PrereqEdgeReport[] = [];
const NO_SUGGESTIONS: Suggestion[] = [];

function PrereqAuditReport({ data }: { data: PrereqAuditResponse }) {
  const edges = data.edges ?? NO_EDGES;
  const suggestions = data.suggestions ?? NO_SUGGESTIONS;
  const partial = data.sampleTruncated;
  const sampleSize = Number.isFinite(data.sampleSize) ? data.sampleSize.toLocaleString() : '—';
  const counts = useMemo(
    () => ({
      supported: edges.filter((edge) => edge.verdict === 'supported').length,
      thin: edges.filter((edge) => edge.verdict === 'insufficient_data').length,
    }),
    [edges],
  );
  const partialNote = partial ? ' This sample was capped, so the verdict is partial.' : '';

  const edgeDetail = useDetailRows({
    rows: edges,
    keyOf: edgeKey,
    build: (edge) => {
      const thin = edge.verdict === 'insufficient_data';
      return {
        title: <EdgeTitle prereqId={edge.prereqId} itemId={edge.itemId} />,
        subtitle: 'Authored prerequisite edge',
        icon: GitBranchIcon,
        badges: (
          <span className={cn('text-[11px] font-semibold', VERDICT_STYLE[edge.verdict])}>
            {edge.verdict.replaceAll('_', ' ')}
            {partial ? ' · partial' : ''}
          </span>
        ),
        body: (
          <>
            <AdminDetailSection
              title="Edge"
              fields={[
                { label: 'Prerequisite', value: <code>{edge.prereqId}</code> },
                { label: 'Item', value: <code>{edge.itemId}</code> },
                {
                  label: 'Verdict',
                  value: `${VERDICT_MEANING[edge.verdict]}${partialNote}`,
                  wide: true,
                },
              ]}
            />
            <AdminDetailSection
              title="Outcomes"
              fields={[
                { label: 'Learners with', value: edge.learnersWith.toLocaleString() },
                { label: 'Success with', value: thin ? '—' : pct(edge.successWith) },
                { label: 'Learners without', value: edge.learnersWithout.toLocaleString() },
                { label: 'Success without', value: thin ? '—' : pct(edge.successWithout) },
                { label: 'Lift', value: thin ? '—' : liftLabel(edge.lift) },
              ]}
            />
          </>
        ),
      };
    },
  });

  const suggestionDetail = useDetailRows({
    rows: suggestions,
    keyOf: edgeKey,
    build: (suggestion) => ({
      title: <EdgeTitle prereqId={suggestion.prereqId} itemId={suggestion.itemId} />,
      subtitle: 'Suggested missing prerequisite',
      icon: LightbulbIcon,
      badges: (
        <span className="text-[11px] font-semibold text-good">{liftLabel(suggestion.lift)}</span>
      ),
      body: (
        <AdminDetailSection
          title="Suggestion"
          fields={[
            { label: 'Prerequisite', value: <code>{suggestion.prereqId}</code> },
            { label: 'Item', value: <code>{suggestion.itemId}</code> },
            { label: 'Lift', value: liftLabel(suggestion.lift) },
            { label: 'Learners', value: suggestion.learners.toLocaleString() },
            {
              label: 'Next step',
              value: `Not in the authored graph. Add it on the item's prerequisites in the Catalog editor if the ordering is intended.${partialNote}`,
              wide: true,
            },
          ]}
        />
      ),
    }),
  });

  return (
    <div className="space-y-2">
      {partial ? (
        <p
          role="status"
          className="rounded-lg border border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] p-2 text-[11px] text-warn"
        >
          This audit used a capped sample of {sampleSize} learner-item outcomes. Verdicts are
          partial and may change with the full data set.
        </p>
      ) : (
        <p className="text-[11px] text-ink3">
          Sample: {sampleSize} learner-item outcomes from the last 180 days.
        </p>
      )}

      {edges.length === 0 && suggestions.length === 0 ? (
        <p className="text-xs text-ink3">No prerequisite edges or suggestions in this sample.</p>
      ) : (
        <>
          <StatGrid className="md:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={NetworkIcon}
              label="Authored edges"
              value={edges.length.toLocaleString()}
              sub={`${counts.thin.toLocaleString()} without enough data`}
              info={{ summary: 'Prerequisite links in the authored graph that the sample covers.' }}
            />
            <StatCard
              icon={SearchCheckIcon}
              label="Supported"
              value={counts.supported.toLocaleString()}
              tone="good"
              {...(edges.length > 0
                ? { ring: { value: counts.supported, max: edges.length } }
                : {})}
              info={{ summary: 'Edges whose prerequisite measurably lifts item success.' }}
            />
            <StatCard
              icon={TriangleAlertIcon}
              label="Weak"
              value={data.weakCount.toLocaleString()}
              tone={data.weakCount > 0 ? 'warn' : 'good'}
              sub={`${data.weakCount} weak ${data.weakCount === 1 ? 'edge' : 'edges'} of ${edges.length} authored${partial ? ' (partial)' : ''}.`}
              info={{
                summary:
                  'Edges that add no measurable lift. Review whether the prerequisite is needed or points the wrong way.',
              }}
            />
            <StatCard
              icon={LightbulbIcon}
              label="Suggestions"
              value={suggestions.length.toLocaleString()}
              tone="info"
              info={{
                summary:
                  'Orderings outside the authored graph that strongly predict success on the item.',
              }}
            />
          </StatGrid>

          {edges.length > 0 ? (
            <div
              className="overflow-x-auto rounded-lg border border-edge"
              role="region"
              tabIndex={0}
              aria-label="Prerequisite graph audit results"
            >
              <table
                className="w-full min-w-[32rem] text-left text-xs tabular-nums"
                aria-label="Prerequisite graph audit results"
              >
                <thead className="bg-panel2 text-[10px] uppercase tracking-wider text-ink3">
                  <tr>
                    <Th>Prereq → Item</Th>
                    <Th>With</Th>
                    <Th>Without</Th>
                    <Th>Lift</Th>
                    <Th>Verdict</Th>
                  </tr>
                </thead>
                <tbody>
                  {edges.map((edge, index) => {
                    const thin = edge.verdict === 'insufficient_data';
                    return (
                      <tr
                        key={edgeKey(edge)}
                        {...edgeDetail.rowProps(index, 'border-t border-edge')}
                      >
                        <th scope="row" className="px-2 py-1.5 text-left font-normal text-ink3">
                          <span className="font-mono text-ink">{edge.prereqId}</span> →{' '}
                          <span className="font-mono text-ink">{edge.itemId}</span>
                        </th>
                        <td className="px-2 py-1.5">
                          {thin ? `n=${edge.learnersWith}` : pct(edge.successWith)}
                        </td>
                        <td className="px-2 py-1.5">
                          {thin ? `n=${edge.learnersWithout}` : pct(edge.successWithout)}
                        </td>
                        <td className="px-2 py-1.5">{thin ? '—' : liftLabel(edge.lift)}</td>
                        <td
                          className={cn('px-2 py-1.5 font-semibold', VERDICT_STYLE[edge.verdict])}
                        >
                          {edge.verdict.replaceAll('_', ' ')}
                          {partial ? (
                            <span className="ms-1 text-[10px] font-normal text-warn">partial</span>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : null}

          {suggestions.length > 0 ? (
            <div>
              <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-ink3">
                Suggested missing prerequisites{partial ? ' (partial)' : ''}
              </h4>
              <ul className="space-y-0.5 text-xs" aria-label="Suggested missing prerequisites">
                {suggestions.map((s, index) => (
                  <li
                    key={edgeKey(s)}
                    {...suggestionDetail.rowProps(
                      index,
                      'flex items-center justify-between gap-2 rounded-lg border border-edge px-2 py-1.5',
                    )}
                  >
                    <span className="min-w-0 truncate">
                      <span className="font-mono text-ink">{s.prereqId}</span> →{' '}
                      <span className="font-mono text-ink">{s.itemId}</span>
                    </span>
                    <span className="shrink-0 text-[11px] text-good">
                      {liftLabel(s.lift)} · {s.learners.toLocaleString()} learners
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
