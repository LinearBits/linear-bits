/**
 * @vitest-environment happy-dom
 */
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MisconceptionPanel } from './MisconceptionPanel';
import { fetchMisconceptions } from './misconceptionsApi';

vi.mock('./misconceptionsApi', () => ({ fetchMisconceptions: vi.fn() }));

type MisconceptionsResult = Awaited<ReturnType<typeof fetchMisconceptions>>;

function clusterFor(itemId: string): MisconceptionsResult {
  return {
    ok: true,
    status: 200,
    data: {
      contractVersion: 1,
      itemId,
      policyVersion: 'misconception-frequency-v2',
      clusters: [{ clusterId: 1, label: `${itemId} cluster`, count: 5, examples: ['x'] }],
    },
  };
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('MisconceptionPanel', () => {
  it('ignores the response for an item the operator already moved off', async () => {
    const pending: Array<(value: MisconceptionsResult) => void> = [];
    vi.mocked(fetchMisconceptions).mockImplementation(
      () =>
        new Promise<MisconceptionsResult>((resolve) => {
          pending.push(resolve);
        }),
    );

    // The panel is mounted inside the item editor and stays mounted across
    // selections — only `itemId` changes.
    const { rerender } = render(<MisconceptionPanel itemId="item-a" />);
    rerender(<MisconceptionPanel itemId="item-b" />);

    pending[1]!(clusterFor('item-b'));
    expect(await screen.findByText('item-b cluster')).toBeTruthy();

    pending[0]!(clusterFor('item-a'));
    await Promise.resolve();
    expect(screen.queryByText('item-a cluster')).toBeNull();
    expect(screen.getByText('item-b cluster')).toBeTruthy();
  });

  it('hides the previous item immediately when the selection changes', async () => {
    let resolveNext: ((value: MisconceptionsResult) => void) | undefined;
    vi.mocked(fetchMisconceptions)
      .mockResolvedValueOnce(clusterFor('item-a'))
      .mockImplementationOnce(
        () =>
          new Promise<MisconceptionsResult>((resolve) => {
            resolveNext = resolve;
          }),
      );
    const { rerender } = render(<MisconceptionPanel itemId="item-a" />);
    await screen.findByText('item-a cluster');

    rerender(<MisconceptionPanel itemId="item-b" />);
    expect(screen.queryByText('item-a cluster')).toBeNull();
    expect(screen.getByText('Mining wrong answers…')).toBeTruthy();

    resolveNext!(clusterFor('item-b'));
    expect(await screen.findByText('item-b cluster')).toBeTruthy();
  });
  it('says the counts are learners and how answers were grouped', async () => {
    vi.mocked(fetchMisconceptions).mockResolvedValueOnce(clusterFor('item-a'));
    render(<MisconceptionPanel itemId="item-a" />);

    expect(await screen.findByText('5 learners')).toBeTruthy();
    expect(screen.getByText(/Grouped by identical answer/).textContent).toContain(
      'one recent wrong answer per learner',
    );
  });
});
