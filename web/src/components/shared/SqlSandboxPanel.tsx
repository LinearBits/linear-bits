import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeftIcon, DatabaseIcon, PlayIcon, RotateCcwIcon } from 'lucide-react';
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

  useEffect(() => {
    return () => {
      void sessionRef.current?.close();
      sessionRef.current = null;
    };
  }, []);

  const ensureSession = useCallback(async () => {
    if (sessionRef.current) return sessionRef.current;
    setStatus('booting');
    const created = await sessionFactory();
    sessionRef.current = created;
    setStatus('ready');
    return created;
  }, [sessionFactory]);

  const handleRun = useCallback(async () => {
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
    }
  }, [ensureSession, sql]);

  return (
    <div
      data-testid="sql-sandbox-page"
      className="mx-auto flex h-full max-w-5xl flex-col gap-4 p-4 sm:p-6"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-edge pb-3">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              tabIndex={0}
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-panel2"
            >
              <ArrowLeftIcon size={14} aria-hidden="true" />
              {backLabel}
            </button>
          )}
          <div>
            <h1 className="flex items-center gap-2 text-lg font-semibold text-ink">
              <DatabaseIcon size={18} className="text-accent" aria-hidden="true" />
              SQL Analytics Sandbox (DuckDB-Wasm)
            </h1>
            <p className="text-xs text-ink3">
              Client-side columnar SQL in an isolated Web Worker — preloaded with{' '}
              <code>department_salaries</code>.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {PRESET_QUERIES.map((preset) => (
            <button
              key={preset.label}
              tabIndex={0}
              type="button"
              onClick={() => setSql(preset.sql)}
              className="rounded-md border border-edge bg-panel px-2.5 py-1 text-xs text-ink2 hover:bg-panel2"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </header>

      <div className="flex flex-col gap-2">
        <label htmlFor="duckdb-sql-input" className="text-xs font-medium text-ink2">
          SQL Query
        </label>
        <textarea
          id="duckdb-sql-input"
          rows={8}
          value={sql}
          onChange={(e) => setSql(e.target.value)}
          className="w-full rounded-lg border border-edge bg-panel2 p-3 font-mono text-xs leading-relaxed text-ink outline-none focus:border-accent"
          spellCheck={false}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            onClick={() => void handleRun()}
            disabled={status === 'booting' || status === 'running'}
            className="inline-flex items-center gap-1.5 rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-accent-ink disabled:opacity-60"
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
            className="inline-flex items-center gap-1 rounded-md border border-edge bg-panel px-2.5 py-1.5 text-xs text-ink2 hover:bg-panel2"
          >
            <RotateCcwIcon size={13} aria-hidden="true" />
            Reset
          </button>
          {result && (
            <span className="ml-auto text-xs text-ink3 tabular-nums">
              {result.rowCount.toLocaleString()} rows in {result.elapsedMs} ms
            </span>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 font-mono text-xs text-bad"
        >
          {error}
        </div>
      )}

      {result && (
        <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-edge bg-panel">
          {result.columns.length === 0 ? (
            <p className="p-4 text-xs text-ink3">Query completed with no result columns.</p>
          ) : (
            <table className="w-full border-collapse text-left text-xs">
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
                      <td key={cIdx} className="px-3 py-1.5 font-mono text-ink2">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
