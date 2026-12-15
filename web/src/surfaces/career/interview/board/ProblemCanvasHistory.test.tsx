// @vitest-environment happy-dom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProblemCanvasHistory } from './ProblemCanvasHistory';

const api = vi.hoisted(() => ({
  fetchProblemCanvasHistory: vi.fn(),
  captureProblemCanvasVersion: vi.fn(),
  fetchProblemCanvasVersion: vi.fn(),
  deleteProblemCanvasVersion: vi.fn(),
}));
vi.mock('./problemCanvasApi', () => api);

const version = { canvasUpdatedAt: '2026-11-20T12:00:00Z', capturedAt: '2026-11-20T12:01:00Z' };
const result = (data: unknown) => ({ ok: true, status: 200, data });

beforeEach(() => {
  vi.resetAllMocks();
});

describe('Study Canvas history', () => {
  it('hides a disabled pilot when the owner has no versions', async () => {
    api.fetchProblemCanvasHistory.mockResolvedValue(
      result({
        available: false,
        canCapture: false,
        versions: [],
      }),
    );
    render(<ProblemCanvasHistory itemId="two-sum" saved onRestore={vi.fn()} />);
    await waitFor(() => expect(api.fetchProblemCanvasHistory).toHaveBeenCalled());
    expect(screen.queryByRole('button', { name: 'Canvas version history' })).toBeNull();
  });

  it('keeps existing owner export and deletion available after downgrade', async () => {
    api.fetchProblemCanvasHistory.mockResolvedValue(
      result({
        available: true,
        canCapture: false,
        versions: [version],
      }),
    );
    render(<ProblemCanvasHistory itemId="two-sum" saved onRestore={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Canvas version history' }));
    expect(screen.getByRole('button', { name: 'Export' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save version' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restore' })).toBeNull();

    fireEvent.click(screen.getByTestId('canvas-history-preview-toggle'));
    expect(screen.getByTestId('canvas-history-pro-preview').textContent).toContain(
      'Pro Cloud Checkpoints (up to 8 versions/canvas',
    );
  });

  it('restores only the chosen existing account version after explicit confirmation', async () => {
    api.fetchProblemCanvasHistory.mockResolvedValue(
      result({
        available: true,
        canCapture: true,
        versions: [version],
      }),
    );
    api.fetchProblemCanvasVersion.mockResolvedValue(result({ ...version, update: 'YWJj' }));
    const onRestore = vi.fn();
    render(<ProblemCanvasHistory itemId="two-sum" saved onRestore={onRestore} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Canvas version history' }));
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    expect(api.fetchProblemCanvasVersion).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Replace current canvas' }));
    await waitFor(() => expect(onRestore).toHaveBeenCalledWith('YWJj'));
    expect(api.fetchProblemCanvasVersion).toHaveBeenCalledWith(
      'two-sum',
      version.canvasUpdatedAt,
      expect.any(AbortSignal),
    );
  });
});
