import type * as DuckDB from '@duckdb/duckdb-wasm';
import duckdbEhWasmUrl from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import duckdbEhWorkerUrl from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import duckdbMvpWasmUrl from '@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url';
import duckdbMvpWorkerUrl from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';

export interface SqlQueryResult {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly string[])[];
  readonly elapsedMs: number;
  readonly rowCount: number;
}

export interface SqlEngineSession {
  runQuery: (sql: string) => Promise<SqlQueryResult>;
  close: () => Promise<void>;
}

const SAMPLE_SEED_SQL = `
CREATE OR REPLACE TABLE department_salaries (
  id INTEGER,
  employee_name VARCHAR,
  department VARCHAR,
  salary INTEGER,
  hired_year INTEGER
);
INSERT INTO department_salaries VALUES
  (1, 'Amina Hassan', 'Engineering', 142000, 2022),
  (2, 'Marcus Chen', 'Engineering', 158000, 2021),
  (3, 'Sofia Rossi', 'Product', 131000, 2023),
  (4, 'David Okafor', 'Engineering', 129000, 2024),
  (5, 'Nour El-Din', 'Operations', 98000, 2020),
  (6, 'Elena Novak', 'Product', 136000, 2022);
`;

export const DEFAULT_SQL_SAMPLE = `-- Single-threaded DuckDB-Wasm (runs 100% locally in a browser Web Worker)
SELECT
  department,
  COUNT(*) AS headcount,
  ROUND(AVG(salary), 0) AS avg_salary,
  MAX(salary) AS top_salary
FROM department_salaries
GROUP BY department
ORDER BY avg_salary DESC;`;

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'object') {
    return JSON.stringify(value, (_k, v) => (typeof v === 'bigint' ? v.toString() : v));
  }
  return String(value);
}

/**
 * Boots an isolated single-threaded DuckDB-Wasm worker (no COEP/SharedArrayBuffer
 * needed) using local bundled assets and seeds sample analytical tables.
 */
export async function createLocalDuckDbSession(): Promise<SqlEngineSession> {
  if (typeof Worker === 'undefined') {
    throw new Error('Web Workers are required for in-browser SQL execution.');
  }
  const duckdb: typeof DuckDB = await import('@duckdb/duckdb-wasm');
  const bundle = await duckdb.selectBundle({
    mvp: { mainModule: duckdbMvpWasmUrl, mainWorker: duckdbMvpWorkerUrl },
    eh: { mainModule: duckdbEhWasmUrl, mainWorker: duckdbEhWorkerUrl },
  });
  const workerUrl = bundle.mainWorker;
  if (!workerUrl) {
    throw new Error('No compatible single-threaded DuckDB-Wasm worker bundle found.');
  }
  const worker = new Worker(workerUrl);
  const logger = new duckdb.VoidLogger();
  const db = new duckdb.AsyncDuckDB(logger, worker);
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  const conn = await db.connect();
  await conn.query(SAMPLE_SEED_SQL);

  return {
    async runQuery(sql: string): Promise<SqlQueryResult> {
      const trimmed = sql.trim();
      if (!trimmed) {
        return { columns: [], rows: [], elapsedMs: 0, rowCount: 0 };
      }
      const started = performance.now();
      const arrow = await conn.query(trimmed);
      const elapsedMs = Math.max(1, Math.round(performance.now() - started));
      const columns = arrow.schema.fields.map((f) => f.name);
      const rawRows = arrow.toArray() as Array<Record<string, unknown>>;
      const rows = rawRows.slice(0, 500).map((row) => columns.map((col) => formatCell(row[col])));
      return { columns, rows, elapsedMs, rowCount: rawRows.length };
    },
    async close() {
      await conn.close();
      await db.terminate();
      worker.terminate();
    },
  };
}
