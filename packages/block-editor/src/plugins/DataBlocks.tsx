/**
 * Data Block Components
 * Table, Progress, Metrics blocks
 */

import React from 'react';
import { Table, TableBody, TableRow, TableCell } from '../ui/table';
import type { BlockComponentProps } from '../types';
import {
  PlusIcon,
  XIcon,
  Grid3X3Icon,
  BarChart3Icon,
  ActivityIcon,
  TrendingUpIcon,
  DollarSignIcon,
  UsersIcon,
  EyeIcon,
  TargetIcon,
} from 'lucide-react';

/**
 * Enhanced Table Block with headers and dynamic rows/cols
 */
export const TableBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const defaultRows: string[][] = [
    ['', '', ''],
    ['', '', ''],
  ];
  const normalizeRows = (raw: unknown): string[][] =>
    Array.isArray(raw) && raw.length > 0 && Array.isArray(raw[0]) && raw[0].length > 0
      ? (raw as string[][])
      : defaultRows;

  // Keep a synchronous ref so rapid clicks within the same render tick compose cleanly.
  const latestPropsRef = React.useRef<Record<string, unknown>>({ ...(block.props ?? {}) });
  latestPropsRef.current = { ...(block.props ?? {}) };

  const rows: string[][] = normalizeRows(block.props?.rows);

  const commitProps = (
    updater: (curr: Record<string, unknown>, currRows: string[][]) => Record<string, unknown>,
  ) => {
    const curr = latestPropsRef.current;
    const next = updater(curr, normalizeRows(curr.rows));
    latestPropsRef.current = next;
    onUpdate({ props: next });
  };

  const updateCell = (rowIndex: number, colIndex: number, value: string) => {
    commitProps((curr, currRows) => {
      const newRows = currRows.map((row, r) =>
        r === rowIndex ? row.map((cell, c) => (c === colIndex ? value : cell)) : row,
      );
      return { ...curr, rows: newRows };
    });
  };

  const addRow = () => {
    commitProps((curr, currRows) => {
      const cols = currRows[0]?.length ?? 1;
      return { ...curr, rows: [...currRows, Array(cols).fill('')] };
    });
  };

  const addCol = () => {
    commitProps((curr, currRows) => ({
      ...curr,
      rows: currRows.map((row: string[]) => [...row, '']),
    }));
  };

  const deleteRow = (index: number) => {
    commitProps((curr, currRows) => {
      if (currRows.length <= 1) return curr;
      return { ...curr, rows: currRows.filter((_: string[], i: number) => i !== index) };
    });
  };

  const deleteCol = (index: number) => {
    commitProps((curr, currRows) => {
      if ((currRows[0]?.length ?? 0) <= 1) return curr;
      return {
        ...curr,
        rows: currRows.map((row: string[]) => row.filter((_: string, i: number) => i !== index)),
      };
    });
  };

  return (
    <div className="my-3 overflow-x-auto" contentEditable={false}>
      <div className="min-w-[400px] border border-slate-200/50 dark:border-slate-700/50 rounded-lg overflow-hidden shadow-md">
        <Table className="w-full text-sm border-collapse">
          <TableBody>
            {rows.map((row: string[], rIdx: number) => (
              <TableRow
                key={rIdx}
                className="border-b border-slate-200/50 dark:border-slate-700/50 last:border-0 group/row hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
              >
                {row.map((cell: string, cIdx: number) => (
                  <TableCell
                    key={cIdx}
                    className={`border-r border-slate-200/50 dark:border-slate-700/50 last:border-0 p-0 min-w-[100px] relative ${
                      block.props?.headers && rIdx === 0
                        ? 'bg-slate-100/80 dark:bg-slate-800/80 font-bold'
                        : 'bg-white dark:bg-slate-900/50'
                    }`}
                  >
                    <input
                      className="w-full px-3 py-2.5 bg-transparent border-none focus:ring-2 focus:ring-inset focus:ring-blue-500 outline-none text-sm placeholder:text-slate-300 dark:placeholder:text-slate-600"
                      aria-label={`Row ${rIdx + 1}, column ${cIdx + 1}`}
                      value={cell}
                      onChange={(e) => updateCell(rIdx, cIdx, e.target.value)}
                      placeholder={block.props?.headers && rIdx === 0 ? 'Header' : ''}
                    />
                    {rIdx === 0 && row.length > 1 && (
                      <button
                        tabIndex={0}
                        onClick={() => deleteCol(cIdx)}
                        className="absolute top-1 end-1 p-0.5 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 hover:bg-red-100 dark:hover:bg-red-900/30 rounded text-red-500 transition-all"
                        title="Delete column"
                        aria-label={`Delete column ${cIdx + 1}`}
                      >
                        <XIcon className="w-3 h-3" />
                      </button>
                    )}
                  </TableCell>
                ))}
                <TableCell className="w-7 bg-slate-50 dark:bg-slate-800/50 p-0">
                  <button
                    tabIndex={0}
                    disabled={rows.length <= 1}
                    onClick={() => deleteRow(rIdx)}
                    className="w-full h-full flex items-center justify-center opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 hover:bg-red-100 dark:hover:bg-red-900/30 text-red-500 transition-all py-2.5"
                    title="Delete row"
                    aria-label={`Delete row ${rIdx + 1}`}
                  >
                    <XIcon className="w-3 h-3" />
                  </button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="flex gap-2 mt-2 text-xs">
        <button
          tabIndex={0}
          onClick={addRow}
          className="flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-all"
        >
          <PlusIcon className="w-3 h-3" /> Row
        </button>
        <button
          tabIndex={0}
          onClick={addCol}
          className="flex items-center gap-1 px-2.5 py-1.5 font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-all"
        >
          <PlusIcon className="w-3 h-3" /> Column
        </button>
        <button
          tabIndex={0}
          aria-pressed={Boolean(block.props?.headers)}
          onClick={() => commitProps((curr) => ({ ...curr, headers: !curr.headers }))}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 font-medium rounded-md transition-all ms-auto ${
            block.props?.headers
              ? 'bg-blue-500 text-white shadow-sm'
              : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Grid3X3Icon className="w-3 h-3" /> Headers
        </button>
      </div>
    </div>
  );
};

/**
 * Progress Block with customizable appearance
 */
export const ProgressBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const storedMax = Number(block.props?.max);
  const max = Number.isFinite(storedMax) && storedMax > 0 ? storedMax : 100;
  const value = Math.min(max, Math.max(0, Number(block.props?.value) || 0));
  const label = (block.props?.label as string) || '';
  const color = (block.props?.color as string) || 'blue';

  const colors: Record<string, string> = {
    blue: 'bg-blue-500',
    green: 'bg-emerald-500',
    yellow: 'bg-amber-500',
    red: 'bg-red-500',
    purple: 'bg-purple-500',
  };

  return (
    <div
      className="my-3 p-3.5 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200/50 dark:border-slate-700/50 shadow-md"
      contentEditable={false}
    >
      <div className="flex items-center justify-between mb-2.5">
        <input
          className="font-semibold text-slate-800 dark:text-slate-200 bg-transparent border-none focus:ring-0 p-0 text-sm placeholder:text-slate-300 dark:placeholder:text-slate-600"
          value={label}
          onChange={(e) => onUpdate({ props: { ...block.props, label: e.target.value } })}
          placeholder="Progress label..."
        />
        <span className="text-sm font-bold text-slate-600 dark:text-slate-400">
          {Math.round((value / max) * 100)}%
        </span>
      </div>
      <div className="h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden shadow-inner">
        <div
          className={`h-full ${colors[color] ?? colors.blue} transition-all duration-300 rounded-full shadow-sm`}
          style={{ width: `${(value / max) * 100}%` }}
        />
      </div>
      <div className="flex gap-2 mt-3">
        <input
          type="range"
          aria-label={label || 'Progress'}
          aria-valuetext={`${Math.round((value / max) * 100)}%`}
          min="0"
          max={max}
          value={value}
          onChange={(e) => onUpdate({ props: { ...block.props, value: parseInt(e.target.value) } })}
          className="flex-1 h-1.5"
        />
        <select
          aria-label="Progress color"
          value={color}
          onChange={(e) => onUpdate({ props: { ...block.props, color: e.target.value } })}
          className="text-xs px-2.5 py-1 border rounded-md bg-white dark:bg-slate-800 dark:border-slate-700 font-medium"
        >
          <option value="blue">Blue</option>
          <option value="green">Green</option>
          <option value="yellow">Yellow</option>
          <option value="red">Red</option>
          <option value="purple">Purple</option>
        </select>
      </div>
    </div>
  );
};

/**
 * Metrics Block for displaying KPIs
 */
export const MetricsBlock = ({ block, onUpdate }: BlockComponentProps) => {
  const metrics: Record<string, string>[] = (block.props?.metrics as
    | Record<string, string>[]
    | undefined) || [
    { label: 'Total Views', value: '12,543', change: '+12%', icon: 'eye' },
    { label: 'Revenue', value: '$45,231', change: '+8%', icon: 'dollar' },
  ];

  const iconMap: Record<string, React.ElementType> = {
    eye: EyeIcon,
    dollar: DollarSignIcon,
    users: UsersIcon,
    target: TargetIcon,
    trending: TrendingUpIcon,
    activity: ActivityIcon,
  };

  const addMetric = () => {
    onUpdate({
      props: {
        ...block.props,
        metrics: [...metrics, { label: 'New Metric', value: '0', change: '', icon: 'activity' }],
      },
    });
  };

  const updateMetric = (index: number, field: string, value: string) => {
    const newMetrics = [...(metrics as Record<string, unknown>[])];
    newMetrics[index] = { ...newMetrics[index], [field]: value };
    onUpdate({ props: { ...block.props, metrics: newMetrics } });
  };

  const removeMetric = (index: number) => {
    const newMetrics = (metrics as unknown[]).filter((_: unknown, i: number) => i !== index);
    onUpdate({ props: { ...block.props, metrics: newMetrics } });
  };

  return (
    <div className="my-3" contentEditable={false}>
      <div
        className={`grid gap-3`}
        style={{ gridTemplateColumns: `repeat(${Math.min(metrics.length, 4)}, 1fr)` }}
      >
        {(metrics as Record<string, string>[]).map((metric, i) => {
          const Icon = (metric.icon ? iconMap[metric.icon] : undefined) || BarChart3Icon;
          const isPositive = metric.change?.startsWith('+');

          return (
            <div
              // Keyed by position: a key built from the label remounted the card,
              // and dropped the label input's focus, on every keystroke.
              key={`metric-${i}`}
              className="relative group/metric p-4 bg-white dark:bg-slate-900/50 rounded-xl border border-slate-200/50 dark:border-slate-700/50 hover:shadow-lg hover:border-blue-200 dark:hover:border-blue-800 transition-all"
            >
              <button
                tabIndex={0}
                type="button"
                aria-label={`Remove metric ${metric.label || i + 1}`}
                onClick={() => removeMetric(i)}
                className="absolute top-2 end-2 p-1 opacity-0 group-hover/metric:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 hover:bg-red-100 dark:hover:bg-red-900/30 rounded text-red-500 transition-all"
              >
                <XIcon className="w-3 h-3" />
              </button>

              <div className="flex items-center gap-2 mb-3">
                <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-900/20 shadow-sm">
                  <Icon className="w-4 h-4 text-blue-500" />
                </div>
                <input
                  className="text-xs font-medium text-slate-500 dark:text-slate-400 bg-transparent border-none focus:ring-0 p-0 flex-1 placeholder:text-slate-300 dark:placeholder:text-slate-600"
                  value={metric.label}
                  onChange={(e) => updateMetric(i, 'label', e.target.value)}
                  placeholder="Label"
                />
              </div>

              <input
                className="text-2xl font-bold text-slate-800 dark:text-slate-100 bg-transparent border-none focus:ring-0 p-0 w-full mb-1 placeholder:text-slate-300 dark:placeholder:text-slate-700"
                value={metric.value}
                onChange={(e) => updateMetric(i, 'value', e.target.value)}
                placeholder="0"
              />

              <input
                className={`text-xs font-semibold bg-transparent border-none focus:ring-0 p-0 placeholder:text-slate-300 dark:placeholder:text-slate-600 ${
                  isPositive ? 'text-emerald-500' : 'text-red-500'
                }`}
                value={metric.change}
                onChange={(e) => updateMetric(i, 'change', e.target.value)}
                placeholder="+0%"
              />
            </div>
          );
        })}
      </div>
      <button
        tabIndex={0}
        onClick={addMetric}
        className="mt-3 flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-all"
      >
        <PlusIcon className="w-3.5 h-3.5" /> Add Metric
      </button>
    </div>
  );
};
