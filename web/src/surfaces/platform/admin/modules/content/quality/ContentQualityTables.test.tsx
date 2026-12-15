/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { AdminDetailHost } from '@admin/shell/detail/AdminDetailHost';
import { fetchPrereqAudit } from './prereqAuditApi';
import { PrereqAuditPanel } from './PrereqAuditPanel';

vi.mock('./prereqAuditApi', async () => {
  const actual = await vi.importActual<typeof import('./prereqAuditApi')>('./prereqAuditApi');
  return { ...actual, fetchPrereqAudit: vi.fn() };
});

beforeEach(() => {
  vi.mocked(fetchPrereqAudit).mockResolvedValue({
    ok: true,
    status: 200,
    data: {
      contractVersion: 1,
      policyVersion: 'prereq-audit-v1',
      edges: [
        {
          itemId: 'two-sum',
          prereqId: 'arrays',
          learnersWith: 20,
          learnersWithout: 16,
          successWith: 0.8,
          successWithout: 0.5,
          lift: 0.3,
          verdict: 'supported',
        },
      ],
      suggestions: [],
      weakCount: 0,
      sampleSize: 36,
      sampleTruncated: false,
    },
  });
});

afterEach(() => cleanup());

describe('content quality tables', () => {
  it('names the prerequisite audit table and scopes every column header', async () => {
    render(<PrereqAuditPanel />);

    const table = await screen.findByRole('table', { name: 'Prerequisite graph audit results' });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(5);
    for (const header of within(table).getAllByRole('columnheader')) {
      expect(header.getAttribute('scope')).toBe('col');
    }
    expect(within(table).getByRole('rowheader').getAttribute('scope')).toBe('row');
  });

  it('labels a capped audit as partial even when no edges meet the sample', async () => {
    vi.mocked(fetchPrereqAudit).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        contractVersion: 1,
        policyVersion: 'prereq-audit-v1',
        edges: [],
        suggestions: [],
        weakCount: 0,
        sampleSize: 50_000,
        sampleTruncated: true,
      },
    });
    render(<PrereqAuditPanel />);

    expect(await screen.findByText(/capped sample of 50,000 learner-item outcomes/)).toBeTruthy();
    expect(screen.getByText('No prerequisite edges or suggestions in this sample.')).toBeTruthy();
  });
  it('marks each verdict of a truncated audit as partial and states the sample otherwise', async () => {
    vi.mocked(fetchPrereqAudit).mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        contractVersion: 1,
        policyVersion: 'prereq-audit-v1',
        edges: [
          {
            itemId: 'two-sum',
            prereqId: 'arrays',
            learnersWith: 20,
            learnersWithout: 16,
            successWith: 0.8,
            successWithout: 0.5,
            lift: 0.3,
            verdict: 'supported',
          },
        ],
        suggestions: [],
        weakCount: 0,
        sampleSize: 50_000,
        sampleTruncated: true,
      },
    });
    render(<PrereqAuditPanel />);

    const table = await screen.findByRole('table', { name: 'Prerequisite graph audit results' });
    expect(within(table).getByText('partial')).toBeTruthy();
    cleanup();

    render(<PrereqAuditPanel />);
    expect(await screen.findByText(/Sample: 36 learner-item outcomes/)).toBeTruthy();
    expect(screen.queryByText('partial')).toBeNull();
  });

  it('opens an audit edge in the details sidebar', async () => {
    render(
      <AdminDetailHost resetKey="t">
        <PrereqAuditPanel />
      </AdminDetailHost>,
    );

    const audit = await screen.findByRole('table', { name: 'Prerequisite graph audit results' });
    const edgeRow = within(audit).getAllByRole('row')[1]!;
    fireEvent.keyDown(edgeRow, { key: 'Enter' });
    const edge = await screen.findByRole('complementary', { name: 'arrays → two-sum' });
    expect(within(edge).getByText('Lift')).toBeTruthy();
    expect(within(edge).getByText('+30%')).toBeTruthy();
    expect(edgeRow.getAttribute('aria-selected')).toBe('true');
  });
});
