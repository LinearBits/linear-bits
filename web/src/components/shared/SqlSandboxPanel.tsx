import { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeftIcon,
  Columns3Icon,
  DatabaseIcon,
  PlayIcon,
  RotateCcwIcon,
  TableIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import {
  DEFAULT_SQL_SAMPLE,
  createLocalDuckDbSession,
  type SqlEngineSession,
  type SqlQueryResult,
} from './duckdbRunner';

export interface SqlSandboxPanelProps {
  onBack?: () => void;
  backLabel?: string;
  sessionFactory?: () => Promise<SqlEngineSession>;
}

const SAMPLE_SCHEMA: readonly { readonly name: string; readonly type: string }[] = [
  { name: 'employee_name', type: 'VARCHAR' },
  { name: 'department', type: 'VARCHAR' },
  { name: 'salary', type: 'INTEGER' },
];

const STATUS_META: Record<
  'idle' | 'booting' | 'ready' | 'running' | 'error',
  { label: string; dotClass: string }
> = {
  idle: { label: 'DuckDB-Wasm idle', dotClass: 'bg-ink3' },
  booting: { label: 'Loading engine…', dotClass: 'bg-warn' },
  ready: { label: 'DuckDB-Wasm ready', dotClass: 'bg-good' },
  running: { label: 'Running query…', dotClass: 'bg-accent' },
  error: { label: 'Query error', dotClass: 'bg-bad' },
};

const PRESET_QUERIES: readonly { readonly label: string; readonly sql: string }[] = [
  { label: 'Department summary', sql: DEFAULT_SQL_SAMPLE },
  {
    label: 'Window rank by dept',
    sql: `SELECT
  employee_name,
  department,
  salary,
  DENSE_RANK() OVER (PARTITION BY department ORDER BY salary DESC) AS dept_rank
FROM department_salaries
ORDER BY department, dept_rank;`,
  },
];

const SqlResultTable = memo(function SqlResultTable({
  result,
}: {
  readonly result: SqlQueryResult | null;
}) {
  if (!result) {
    return (
      <div className="flex h-full min-h-[10rem] flex-col items-center justify-center gap-1.5 p-6 text-center">
        <TableIcon size={18} className="text-ink3" aria-hidden="true" />
        <p className="text-[13px] font-medium text-ink2">No results yet</p>
        <p className="text-[12px] text-ink3">
          Click <strong>Run SQL</strong> to execute your query against{' '}
          <code className="font-mono text-ink2">department_salaries</code>.
        </p>
      </div>
    );
  }
  if (result.columns.length === 0) {
    return <p className="p-4 text-[12px] text-ink3">Query completed with no result columns.</p>;
  }
  return (
    <table className="w-full border-collapse text-start text-[12px]">
      <thead className="sticky top-0 border-b border-edge bg-panel2">
        <tr>
          {result.columns.map((col) => (
            <th key={col} scope="col" className="px-3 py-2 font-semibold text-ink">
              {col}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="divide-y divide-edge/60">
        {result.rows.map((row, rIdx) => (
          <tr key={rIdx} className={cn(rIdx % 2 === 1 && 'bg-panel2/30')}>
            {row.map((cell, cIdx) => (
              <td key={cIdx} className="px-3 py-1.5 font-mono text-ink2 tabular-nums">
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
});

export function SqlSandboxPanel({
  onBack,
  backLabel = 'All Experiments',
  sessionFactory = createLocalDuckDbSession,
}: SqlSandboxPanelProps) {
  const [sql, setSql] = useState(DEFAULT_SQL_SAMPLE);
  const [status, setStatus] = useState<'idle' | 'booting' | 'ready' | 'running' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SqlQueryResult | null>(null);
  const sessionRef = useRef<SqlEngineSession | null>(null);
  const sessionPromiseRef = useRef<Promise<SqlEngineSession> | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    return () => {
      void sessionRef.current?.close();
      sessionRef.current = null;
      sessionPromiseRef.current = null;
    };
  }, []);

  const ensureSession = useCallback(async () => {
    if (sessionRef.current) return sessionRef.current;
    if (sessionPromiseRef.current) return sessionPromiseRef.current;
    setStatus('booting');
    const pending = sessionFactory()
      .then((created) => {
        sessionRef.current = created;
        sessionPromiseRef.current = null;
        setStatus('ready');
        return created;
      })
      .catch((err) => {
        sessionPromiseRef.current = null;
        throw err;
      });
    sessionPromiseRef.current = pending;
    return pending;
  }, [sessionFactory]);

  const handleRun = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError(null);
    try {
      const session = await ensureSession();
      setStatus('running');
      const next = await session.runQuery(sql);
      setResult(next);
      setStatus('ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'SQL execution failed');
      setStatus('error');
    } finally {
      busyRef.current = false;
    }
  }, [ensureSession, sql]);

  const statusMeta = STATUS_META[status];
  const lineCount = Math.max(10, sql.split('\n').length + 1);

  return (
    <div
      data-testid="sql-sandbox-page"
      className="mx-auto flex h-full w-full max-w-6xl flex-col gap-4 p-4 sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-edge pb-3">
        <div className="flex min-w-0 items-center gap-3">
          {onBack && backLabel !== 'Home' && (
            <button
              tabIndex={0}
              type="button"
              onClick={onBack}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-[12px] font-medium text-ink hover:bg-panel2 pointer-coarse:min-h-11"
            >
              <ArrowLeftIcon size={14} aria-hidden="true" />
              {backLabel}
            </button>
          )}
          <div className="min-w-0">
            <h1 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-ink">
              <DatabaseIcon size={18} className="shrink-0 text-accent" aria-hidden="true" />
              <span>SQL Analytics Sandbox</span>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel px-2 py-0.5 font-mono text-[12px] font-normal text-ink2">
                <span
                  className={cn('size-1.5 rounded-full', statusMeta.dotClass)}
                  aria-hidden="true"
                />
                {statusMeta.label}
              </span>
            </h1>
            <p className="mt-0.5 text-[12px] text-ink3">
              Client-side columnar SQL in an isolated Web Worker — preloaded with{' '}
              <code className="font-mono text-ink2">department_salaries</code>.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Preset queries">
          {PRESET_QUERIES.map((preset) => (
            <button
              key={preset.label}
              tabIndex={0}
              type="button"
              onClick={() => setSql(preset.sql)}
              className="min-h-8 rounded-md border border-edge bg-panel px-2.5 py-1 text-[12px] text-ink2 hover:border-accent hover:text-ink pointer-coarse:min-h-11"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        {/* Schema Sidebar — order-2 on mobile so editor & Run SQL stay above the fold */}
        <aside
          aria-label="Loaded tables"
          className="order-2 flex flex-col gap-2 rounded-lg border border-edge bg-panel p-3 lg:order-1"
        >
          <div className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-ink3">
            <Columns3Icon size={13} aria-hidden="true" />
            <span>Schema</span>
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5 font-mono text-[12px] font-semibold text-ink">
              <TableIcon size={13} className="shrink-0 text-accent" aria-hidden="true" />
              <span className="truncate">department_salaries</span>
            </div>
            <ul className="flex flex-col divide-y divide-edge/60 border-s border-edge ps-2.5">
              {SAMPLE_SCHEMA.map((col) => (
                <li
                  key={col.name}
                  className="flex items-center justify-between gap-2 py-1.5 font-mono text-[12px]"
                >
                  <span className="truncate text-ink2">{col.name}</span>
                  <span className="shrink-0 text-ink3">{col.type}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="mt-auto pt-2 text-[12px] leading-snug text-ink3">
            Queries run locally in your browser — no data leaves this device.
          </p>
        </aside>

        {/* Editor & Results Split Pane */}
        <div className="order-1 flex min-h-0 flex-col gap-3 lg:order-2">
          <div className="overflow-hidden rounded-lg border border-edge bg-panel">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-edge bg-panel2 px-3 py-2">
              <label htmlFor="duckdb-sql-input" className="text-[12px] font-medium text-ink2">
                SQL Query
              </label>
              <div className="flex items-center gap-2 lg:hidden">
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => void handleRun()}
                  disabled={status === 'booting' || status === 'running'}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[12px] font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-60 sm:min-h-8"
                >
                  <PlayIcon size={13} aria-hidden="true" />
                  {status === 'booting'
                    ? 'Loading…'
                    : status === 'running'
                      ? 'Running…'
                      : 'Run SQL'}
                </button>
              </div>
              <span className="hidden text-[12px] text-ink3 sm:inline">
                Press{' '}
                <kbd className="rounded border border-edge bg-panel px-1.5 py-0.5 font-mono text-[12px]">
                  ⌘/Ctrl
                </kbd>{' '}
                +{' '}
                <kbd className="rounded border border-edge bg-panel px-1.5 py-0.5 font-mono text-[12px]">
                  Enter
                </kbd>{' '}
                to run
              </span>
            </div>
            <div className="flex bg-bg">
              <div
                aria-hidden="true"
                className="hidden select-none border-e border-edge bg-panel px-2.5 py-3 text-end font-mono text-[13px] leading-relaxed text-ink3 sm:block"
              >
                {Array.from({ length: lineCount }, (_, idx) => (
                  <div key={idx}>{idx + 1}</div>
                ))}
              </div>
              <textarea
                id="duckdb-sql-input"
                rows={10}
                value={sql}
                onChange={(e) => setSql(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void handleRun();
                  }
                }}
                className="min-h-[14rem] w-full resize-y bg-transparent p-3 font-mono text-[13px] leading-relaxed text-ink outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                spellCheck={false}
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-edge bg-panel2 px-3 py-2">
              <button
                tabIndex={0}
                type="button"
                onClick={() => void handleRun()}
                disabled={status === 'booting' || status === 'running'}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-[12px] font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-60 sm:min-h-8 pointer-coarse:min-h-11"
              >
                <PlayIcon size={13} aria-hidden="true" />
                {status === 'booting'
                  ? 'Loading DuckDB-Wasm…'
                  : status === 'running'
                    ? 'Running…'
                    : 'Run SQL'}
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => setSql(DEFAULT_SQL_SAMPLE)}
                className="inline-flex min-h-8 items-center gap-1 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-[12px] text-ink2 hover:border-accent hover:text-ink pointer-coarse:min-h-11"
              >
                <RotateCcwIcon size={13} aria-hidden="true" />
                Reset
              </button>
              {result && (
                <span className="ms-auto font-mono text-[12px] text-ink3 tabular-nums">
                  {result.rowCount.toLocaleString()} rows in {result.elapsedMs} ms
                </span>
              )}
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 font-mono text-[12px] text-bad"
            >
              {error}
            </div>
          )}

          <div className="min-h-[10rem] flex-1 overflow-auto rounded-lg border border-edge bg-panel">
            <SqlResultTable result={result} />
          </div>
        </div>
      </div>
    </div>
  );
}
