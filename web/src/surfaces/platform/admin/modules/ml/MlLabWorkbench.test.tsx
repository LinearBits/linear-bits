/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { fetchMlAnomalies, predictMl } from './mlLabApi';
import { MlLabWorkbench } from './MlLabWorkbench';

vi.mock('@admin/shell/useAdminPermission', () => ({
  useIsPlatformOwner: () => true,
}));

vi.mock('./mlLabApi', async () => ({
  ...(await vi.importActual<typeof import('./mlLabApi')>('./mlLabApi')),
  predictMl: vi.fn(),
  fetchMlAnomalies: vi.fn(),
}));

function ok<T>(data: T) {
  return { ok: true as const, status: 200, data };
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

function renderAt(search = '') {
  return render(
    <MemoryRouter initialEntries={[`/ml${search}`]}>
      <MlLabWorkbench />
      <LocationProbe />
    </MemoryRouter>,
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('ML Lab — Playground', () => {
  it('falls back from retired tabs and module links', () => {
    renderAt('?tab=churn&module=spellfix');

    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual([
      'Playground',
      'Anomalies',
    ]);
    expect((screen.getByLabelText('Endpoint') as HTMLSelectElement).value).toBe('study_time');
    expect(screen.queryByRole('option', { name: 'Spelling fix' })).toBeNull();
  });

  it('prefills and runs the retained near-duplicate batch endpoint', async () => {
    vi.mocked(predictMl).mockResolvedValue(
      ok({
        available: true as const,
        result: { pairs: [{ a: 0, b: 1, similarity: 0.8 }], groups: [] },
      }),
    );
    renderAt('?tab=playground&module=neardup');
    const payload = screen.getByLabelText(/Payload \(JSON\)/) as HTMLTextAreaElement;

    expect(JSON.parse(payload.value).texts).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Run neardup' }));

    expect(await screen.findByTestId('ml-result-view')).toBeTruthy();
    expect(screen.getByLabelText('Raw JSON response').textContent).toContain('"similarity"');
    expect(vi.mocked(predictMl).mock.calls[0]?.[0]).toBe('neardup');
  });

  it('switches endpoints, their sample and the URL', async () => {
    renderAt('?tab=playground');
    fireEvent.change(screen.getByLabelText('Endpoint'), { target: { value: 'plan_pacing' } });

    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toContain('module=plan_pacing'),
    );
    const payload = screen.getByLabelText(/Payload \(JSON\)/) as HTMLTextAreaElement;
    expect(JSON.parse(payload.value)).toMatchObject({ total_items: 40 });
  });

  it('does not submit invalid JSON', () => {
    renderAt('?tab=playground&module=study_time');
    fireEvent.change(screen.getByLabelText(/Payload \(JSON\)/), { target: { value: '{nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Run study_time' }));

    expect(screen.getByRole('alert').textContent).toContain('not valid JSON');
    expect(predictMl).not.toHaveBeenCalled();
  });

  it('drops the answer of a pending run when the sample is reset', async () => {
    let answer!: (value: Awaited<ReturnType<typeof predictMl>>) => void;
    vi.mocked(predictMl).mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderAt('?tab=playground&module=study_time');
    fireEvent.change(screen.getByLabelText(/Payload \(JSON\)/), {
      target: { value: '{"timestamps":[]}' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Run study_time' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset sample' }));
    await act(async () => {
      answer(ok({ available: true as const, result: { top_slots: [] } }));
    });

    expect(screen.queryByTestId('ml-result-view')).toBeNull();
    expect(vi.mocked(predictMl).mock.calls[0]?.[2]?.aborted).toBe(true);
  });
});

describe('ML Lab — anomalies', () => {
  it('draws each metric with its expected band and anomaly markers', async () => {
    const points = Array.from({ length: 14 }, (_, index) => ({
      date: `2026-10-${String(index + 1).padStart(2, '0')}`,
      value: index === 9 ? 90 : 20,
      expected: 20,
      lower: 14,
      upper: 26,
      z: index === 9 ? 7.2 : 0.1,
      is_anomaly: index === 9,
    }));
    vi.mocked(fetchMlAnomalies).mockResolvedValue(
      ok({
        available: true as const,
        metrics: [
          {
            metric: 'client_errors',
            result: {
              points,
              anomalies: [
                {
                  date: '2026-10-10',
                  value: 90,
                  expected: 20,
                  z: 7.2,
                  direction: 'spike' as const,
                },
              ],
              level_shift: { date: '2026-10-12', delta: 4 },
              trend: 'up' as const,
            },
          },
          {
            metric: 'signups',
            result: {
              points: points.map((p) => ({ ...p, value: 20, is_anomaly: false })),
              anomalies: [],
              level_shift: null,
              trend: 'flat' as const,
            },
          },
        ],
      }),
    );
    renderAt('?tab=anomalies');

    const errors = await screen.findByRole('region', { name: 'client errors anomalies' });
    expect(within(errors).getByTestId('ml-anomaly-band')).toBeTruthy();
    expect(within(errors).getAllByTestId('ml-anomaly-marker')).toHaveLength(1);
    expect(within(errors).getByText('1 anomaly')).toBeTruthy();
    expect(within(errors).getByText(/Level shift from 2026-10-12/, { selector: 'p' })).toBeTruthy();
    expect(within(errors).getByText('2026-10-10')).toBeTruthy();

    const signups = screen.getByRole('region', { name: 'signups anomalies' });
    expect(within(signups).queryAllByTestId('ml-anomaly-marker')).toHaveLength(0);
    expect(within(signups).getByText('normal')).toBeTruthy();
    expect(screen.queryByText(/Not scored this time/)).toBeNull();
    expect(fetchMlAnomalies).toHaveBeenCalledWith(90);

    fireEvent.click(screen.getByRole('button', { name: '30 days' }));
    await waitFor(() => expect(fetchMlAnomalies).toHaveBeenLastCalledWith(30));
  });

  it('says which metrics the model could not score instead of dropping them', async () => {
    const points = Array.from({ length: 14 }, (_, index) => ({
      date: `2026-10-${String(index + 1).padStart(2, '0')}`,
      value: 20,
      expected: 20,
      lower: 14,
      upper: 26,
      z: 0,
      is_anomaly: false,
    }));
    vi.mocked(fetchMlAnomalies).mockResolvedValue(
      ok({
        available: true as const,
        metrics: [
          {
            metric: 'signups',
            result: { points, anomalies: [], level_shift: null, trend: 'flat' as const },
          },
        ],
        unavailable: [{ metric: 'client_errors', reason: 'model timed out' }],
      }),
    );
    renderAt('?tab=anomalies');

    expect(await screen.findByRole('region', { name: 'signups anomalies' })).toBeTruthy();
    expect(screen.getByText(/Not scored this time/).textContent).toContain(
      'client errors (model timed out)',
    );
  });
});
