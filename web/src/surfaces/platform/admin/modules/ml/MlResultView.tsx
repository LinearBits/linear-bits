import { anomalyResult } from './mlLabApi';
import { MlAnomalyChart } from './MlAnomalyChart';
import { MlChip, ProbabilityBar, featureLabel, numLabel, pctLabel } from './mlLabUi';

/**
 * A readable rendering of any pad module's answer. The 20 contracts share a
 * handful of shapes — top-level scalars, `{label, p}` rankings, row lists
 * (`scores`, `skills`, `items`, `results`…), string lists and a daily series —
 * so the view is driven by shape rather than by one component per module, and a
 * module whose contract grows a field still shows it. The raw JSON sits beside
 * it in the Playground for anything this misses.
 */

type Json = Record<string, unknown>;

function isRecord(value: unknown): value is Json {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Keys whose 0–1 numbers read as percentages. */
function isProbabilityKey(key: string): boolean {
  return /^(p|p_.+|.+_p|confidence|share|similarity|threshold)$/.test(key);
}

function scalarLabel(key: string, value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  if (typeof value === 'number') {
    return isProbabilityKey(key) && value >= 0 && value <= 1 ? pctLabel(value) : numLabel(value);
  }
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) {
    if (value.every((item) => typeof item !== 'object' || item === null)) {
      return value.map((item) => String(item)).join(', ') || '—';
    }
    return value
      .filter(isRecord)
      .map((item) => {
        if ('feature' in item && 'contribution' in item) {
          const c = Number(item.contribution);
          return `${featureLabel(String(item.feature))} ${c >= 0 ? '+' : ''}${numLabel(c)}`;
        }
        return Object.entries(item)
          .map(([k, v]) => `${k} ${scalarLabel(k, v)}`)
          .join(' ');
      })
      .join(' · ');
  }
  if (isRecord(value)) {
    return (
      Object.entries(value)
        // `p: {negative, neutral, positive}` reads as percentages; `features: {…}` as counts.
        .map(([k, v]) => `${k} ${scalarLabel(isProbabilityKey(key) ? 'p' : k, v)}`)
        .join(' · ')
    );
  }
  return String(value);
}

/** `[{approach|label|lang|category|tag, p}]` — a ranking worth drawing as bars. */
function rankingLabelKey(rows: readonly unknown[]): string | null {
  if (rows.length === 0 || !rows.every(isRecord)) return null;
  const first = rows[0] as Json;
  const keys = Object.keys(first);
  if (keys.length !== 2 || !keys.includes('p') || typeof first.p !== 'number') return null;
  const label = keys.find((key) => key !== 'p')!;
  return typeof first[label] === 'string' ? label : null;
}

function RowTable({ name, rows }: { name: string; rows: readonly Json[] }) {
  const columns: string[] = [];
  for (const row of rows.slice(0, 20)) {
    for (const key of Object.keys(row)) if (!columns.includes(key)) columns.push(key);
  }
  const shown = columns.slice(0, 8);
  return (
    <div className="overflow-x-auto rounded-lg border border-edge" role="region" aria-label={name}>
      <table className="w-full min-w-[24rem] text-left text-xs tabular-nums" aria-label={name}>
        <thead className="bg-panel2 text-[10px] uppercase tracking-wider text-ink3">
          <tr>
            {shown.map((column) => (
              <th key={column} scope="col" className="px-2 py-1.5 font-semibold">
                {featureLabel(column)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 100).map((row, index) => (
            <tr key={index} className="border-t border-edge align-top">
              {shown.map((column) => (
                <td key={column} className="max-w-[18rem] px-2 py-1.5 text-ink2">
                  {scalarLabel(column, row[column])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > 100 ? (
        <p className="border-t border-edge px-2 py-1 text-[11px] text-ink3">
          First 100 of {rows.length.toLocaleString()} rows — the JSON has the rest.
        </p>
      ) : null}
    </div>
  );
}

function Section({ name, value }: { name: string; value: unknown[] }) {
  const title = featureLabel(name);
  if (value.length === 0) {
    return (
      <section className="space-y-1">
        <h4 className="text-[11px] font-semibold text-ink3">{title}</h4>
        <p className="text-xs text-ink3">None.</p>
      </section>
    );
  }
  const labelKey = rankingLabelKey(value);
  let body;
  if (labelKey) {
    body = (
      <div className="space-y-1">
        {(value as Json[]).map((row, index) => (
          <ProbabilityBar key={index} label={String(row[labelKey])} value={Number(row.p)} />
        ))}
      </div>
    );
  } else if (value.every((item) => typeof item === 'string')) {
    body = (
      <div className="flex flex-wrap gap-1">
        {(value as string[]).map((item, index) => (
          <MlChip key={`${item}-${index}`} tone="accent">
            {item}
          </MlChip>
        ))}
      </div>
    );
  } else if (value.every(Array.isArray)) {
    body = (
      <ul className="space-y-0.5 text-xs text-ink2">
        {(value as unknown[][]).map((group, index) => (
          <li key={index}>
            Group {index + 1}: {group.map((item) => String(item)).join(', ')}
          </li>
        ))}
      </ul>
    );
  } else if (value.every(isRecord)) {
    body = <RowTable name={title} rows={value as Json[]} />;
  } else {
    body = <p className="text-xs text-ink2">{scalarLabel(name, value)}</p>;
  }
  return (
    <section className="space-y-1">
      <h4 className="text-[11px] font-semibold text-ink3">
        {title} <span className="font-normal">({value.length.toLocaleString()})</span>
      </h4>
      {body}
    </section>
  );
}

export function MlResultView({ module, result }: { module: string; result: unknown }) {
  const series = module === 'anomaly' ? anomalyResult(result) : null;
  if (!isRecord(result)) {
    return <p className="text-xs text-ink3">The model answered {scalarLabel('', result)}.</p>;
  }
  const scalars = Object.entries(result).filter(([, value]) => !Array.isArray(value));
  const lists = Object.entries(result).filter(
    (entry): entry is [string, unknown[]] =>
      Array.isArray(entry[1]) && !(series && entry[0] === 'points'),
  );
  return (
    <div className="space-y-3" data-testid="ml-result-view">
      {series ? <MlAnomalyChart result={series} label={`${module} series`} /> : null}
      {scalars.length > 0 ? (
        <dl className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-2">
          {scalars.map(([key, value]) => (
            <div
              key={key}
              className="min-w-0 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] px-2.5 py-1.5"
            >
              <dt className="truncate text-[10px] font-semibold uppercase tracking-wider text-ink3">
                {featureLabel(key)}
              </dt>
              <dd className="break-words text-sm font-semibold tabular-nums text-ink">
                {scalarLabel(key, value)}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {lists.map(([key, value]) => (
        <Section key={key} name={key} value={value} />
      ))}
    </div>
  );
}
