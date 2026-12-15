/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HostedLabContext, type HostedLab } from './hostedLab';

const mocks = vi.hoisted(() => ({
  runCode: vi.fn(),
  build: vi.fn(),
}));

vi.mock('@/lib/run', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/run')>()),
  runCode: mocks.runCode,
}));
vi.mock('@/lib/run/perfLab', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/run/perfLab')>()),
  buildPerfLabProgram: mocks.build,
}));

import { PerformanceLab } from './PerformanceLab';

/** Markers carry the build's random token; any 16 hex digits parse. */
const TOKEN = '0123456789abcdef';

function labOutput(points: Array<[number, number]>): string {
  return [
    ...points.map(([n, ns]) => `__LBPERF_${TOKEN}__${JSON.stringify({ n, ns, reps: 1 })}`),
    `__LBPERF_${TOKEN}_END__${JSON.stringify({ stop: 'cap' })}`,
    '[0, 1]',
  ].join('\n');
}

function renderLab(lab: Partial<HostedLab> = {}, referenceTime = 'O(n)') {
  const value: HostedLab = {
    slug: 'prep-arrays-two-sum',
    lang: 'java',
    readDraft: () => 'class Solution {}',
    allowRun: vi.fn(() => true),
    noteCharged: vi.fn(),
    handleDenial: vi.fn(),
    ...lab,
  };
  render(
    <HostedLabContext.Provider value={value}>
      <PerformanceLab
        code="class Solution {}"
        exampleInput={{ nums: [2, 7, 11, 15], target: 9 }}
        referenceTime={referenceTime}
      />
    </HostedLabContext.Provider>,
  );
  return value;
}

describe('PerformanceLab', () => {
  beforeEach(() => {
    mocks.runCode.mockReset();
    mocks.build.mockReset();
    mocks.build.mockReturnValue({
      ok: true,
      source: 'lab',
      stdin: '',
      entrypoint: 'twoSum',
      scaled: ['nums'],
    });
  });

  it('measures a linear solution and agrees with a linear reference', async () => {
    const linear: Array<[number, number]> = [1024, 2048, 4096, 8192, 16384, 32768].map((n) => [
      n,
      n * 40,
    ]);
    mocks.runCode.mockResolvedValue({
      ok: true,
      stdout: labOutput(linear),
      stderr: '',
      exitCode: 0,
      timeMs: 400,
      engine: 'piston',
    });
    const lab = renderLab();
    fireEvent.click(screen.getByRole('button', { name: /measure growth/i }));
    await waitFor(() => expect(screen.getByText(/Measured:/)).toBeTruthy());
    expect(lab.allowRun).toHaveBeenCalled();
    expect(mocks.runCode).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'lab', meterProblemId: 'prep-arrays-two-sum' }),
    );
    expect(screen.getByText(/the same as the reference/)).toBeTruthy();
    expect(screen.getByRole('img', { name: /time per call grew/i })).toBeTruthy();
  });

  it('does not set a rough nanosecond read against the reference', async () => {
    const flat: Array<[number, number]> = [16, 1024, 65536, 1048576].map((n, i) => [n, 40 - i * 2]);
    mocks.runCode.mockResolvedValue({
      ok: true,
      stdout: labOutput(flat),
      stderr: '',
      exitCode: 0,
      timeMs: 400,
      engine: 'piston',
    });
    renderLab({}, 'O(log n)');
    fireEvent.click(screen.getByRole('button', { name: /measure growth/i }));
    await waitFor(() => expect(screen.getByText(/too fast or too noisy/)).toBeTruthy());
    expect(screen.queryByText(/grows like/)).toBeNull();
    expect(screen.getByText(/The reference runs in/)).toBeTruthy();
  });

  it('says why a solution cannot be measured', async () => {
    mocks.build.mockReturnValue({ ok: false, reason: 'Linked lists cannot be scaled yet.' });
    renderLab();
    fireEvent.click(screen.getByRole('button', { name: /measure growth/i }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/Linked lists/));
    expect(mocks.runCode).not.toHaveBeenCalled();
  });

  it('spends nothing when the meter refuses the run', () => {
    const lab = renderLab({ allowRun: vi.fn(() => false) });
    fireEvent.click(screen.getByRole('button', { name: /measure growth/i }));
    expect(lab.allowRun).toHaveBeenCalled();
    expect(mocks.runCode).not.toHaveBeenCalled();
  });

  it('never asks the meter for code the lab cannot instrument', async () => {
    mocks.build.mockReturnValue({ ok: false, reason: 'Linked lists cannot be scaled yet.' });
    const lab = renderLab();
    fireEvent.click(screen.getByRole('button', { name: /measure growth/i }));
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy());
    expect(lab.allowRun).not.toHaveBeenCalled();
  });

  it('stays out of the way for a language the lab cannot instrument', () => {
    renderLab({ lang: 'go' });
    expect(screen.queryByTestId('performance-lab')).toBeNull();
  });
});
