/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CapacityEstimatorPanel, computeCapacityEstimate } from './CapacityEstimatorPanel';

const syncMocks = vi.hoisted(() => ({
  listActiveJobApplicationsForDebrief: vi.fn(),
  saveInterviewDebriefToApplication: vi.fn(),
}));

vi.mock('@/platform/api/interviewDebriefSyncApi', () => syncMocks);

import { SaveDebriefToJobDialog } from '../console/SaveDebriefToJobDialog';

describe('CapacityEstimatorPanel & SaveDebriefToJobDialog (#17, #18)', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('#17 computes deterministic QPS, 5-year storage & bandwidth and pins card to board', () => {
    const est = computeCapacityEstimate({
      dauMillions: 10,
      requestsPerUserDay: 20,
      readWriteRatio: 9,
      payloadKb: 4,
      cacheHitPct: 80,
      targetSla: '99.95%',
    });
    // 10M * 20 / 86400 = ~2314.8 QPS avg; peak ~6944.4 QPS
    expect(Math.round(est.avgQps)).toBe(2315);
    expect(Math.round(est.peakQps)).toBe(6944);
    expect(est.latencyBudgetMs).toBe('p99 <30ms');

    const onPin = vi.fn();
    render(<CapacityEstimatorPanel onPinCapacityCard={onPin} />);
    const dauInput = screen.getByLabelText('DAU in millions') as HTMLInputElement;
    fireEvent.change(dauInput, { target: { value: '12' } });
    fireEvent.click(screen.getByTestId('sketch-pin-capacity-btn'));

    expect(onPin).toHaveBeenCalledTimes(1);
    const pinnedArg = onPin.mock.calls[0]![0];
    expect(pinnedArg.label).toBe('Capacity · 12M DAU');
    expect(pinnedArg.noteTag).toBe('sla');
  });

  it('keeps "Pinned" for its full time after a repeat pin', () => {
    vi.useFakeTimers();
    try {
      render(<CapacityEstimatorPanel onPinCapacityCard={vi.fn()} />);
      const button = screen.getByTestId('sketch-pin-capacity-btn');
      fireEvent.click(button);
      act(() => void vi.advanceTimersByTime(1000));
      fireEvent.click(button);
      act(() => void vi.advanceTimersByTime(1000));
      expect(button.textContent).toBe('Pinned to Board!');
      act(() => void vi.advanceTimersByTime(800));
      expect(button.textContent).toBe('Pin Capacity Card to Board');
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets a field be cleared and retyped without clamping it under the caret', () => {
    const onPin = vi.fn();
    render(<CapacityEstimatorPanel onPinCapacityCard={onPin} />);
    const dau = screen.getByLabelText('DAU in millions') as HTMLInputElement;
    fireEvent.change(dau, { target: { value: '' } });
    expect(dau.value).toBe('');
    fireEvent.change(dau, { target: { value: '8' } });
    expect(dau.value).toBe('8');
    fireEvent.blur(dau);
    expect(dau.value).toBe('8');
    fireEvent.change(dau, { target: { value: '0' } });
    fireEvent.click(screen.getByTestId('sketch-pin-capacity-btn'));
    expect(onPin.mock.calls[0]![0].label).toBe('Capacity · 0.01M DAU');
    fireEvent.blur(dau);
    expect(dau.value).toBe('0.01');
  });

  it('#18 loads active applications and syncs interview debrief note', async () => {
    syncMocks.listActiveJobApplicationsForDebrief.mockResolvedValue({
      ok: true,
      status: 200,
      data: [
        { id: 'app-77', jobTitle: 'Staff Engineer', jobCompany: 'Stripe', status: 'interviewing' },
      ],
    });
    syncMocks.saveInterviewDebriefToApplication.mockResolvedValue({
      ok: true,
      status: 200,
      data: { note: { id: 'note-77' } },
    });

    render(
      <SaveDebriefToJobDialog
        open
        onClose={() => {}}
        sessionId="sess-1"
        defaultFeedback="Clean sharding tradeoff"
      />,
    );

    expect(await screen.findByText(/Stripe — Staff Engineer/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save debrief' }));
    await waitFor(() =>
      expect(syncMocks.saveInterviewDebriefToApplication).toHaveBeenCalledWith(
        'app-77',
        expect.objectContaining({
          sessionId: 'sess-1',
          roundType: 'system_design',
          feedback: 'Clean sharding tradeoff',
        }),
      ),
    );
    expect(await screen.findByText(/Saved interview debrief/)).toBeTruthy();
  });
});
