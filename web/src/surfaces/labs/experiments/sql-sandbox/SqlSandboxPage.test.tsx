/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SqlSandboxPage } from './SqlSandboxPage';

afterEach(cleanup);

describe('SqlSandboxPage (DuckDB-Wasm workbench)', () => {
  it('runs SQL against the injected session factory and renders tabular results', async () => {
    const close = vi.fn(async () => {});
    const runQuery = vi.fn(async () => ({
      columns: ['department', 'headcount'],
      rows: [
        ['Engineering', '3'],
        ['Product', '2'],
      ],
      elapsedMs: 4,
      rowCount: 2,
    }));
    const sessionFactory = vi.fn(async () => ({ runQuery, close }));

    render(<SqlSandboxPage onBack={vi.fn()} sessionFactory={sessionFactory} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Run SQL' })[0]!);

    await waitFor(() => expect(screen.getByText('Engineering')).toBeTruthy());
    expect(screen.getByText('2 rows in 4 ms')).toBeTruthy();
    expect(runQuery).toHaveBeenCalledTimes(1);
  });

  it('surfaces SQL execution errors without crashing', async () => {
    const sessionFactory = vi.fn(async () => ({
      runQuery: async () => {
        throw new Error('Parser Error: syntax error');
      },
      close: async () => {},
    }));

    render(<SqlSandboxPage onBack={vi.fn()} sessionFactory={sessionFactory} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Run SQL' })[0]!);

    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Parser Error: syntax error'),
    );
  });
});
