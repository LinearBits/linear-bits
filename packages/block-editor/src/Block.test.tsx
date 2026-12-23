/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BoxIcon } from 'lucide-react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { BlockNotesEditor } from './BlockNotesEditor';
import { blockRegistry } from './blockRegistry';
import { lazyBlockRenderer } from './lazyBlockRenderer';

const FRAGILE = 'fragile-test-block';

function FragileBlock({ block }: { block: { props?: { rows?: unknown } } }) {
  const rows = block.props?.rows;
  if (!Array.isArray(rows)) throw new Error('rows must be an array');
  return <div>Rows: {rows.length}</div>;
}

const broken = JSON.stringify([
  { id: 'b1', type: FRAGILE, content: 'kept text', props: { rows: 'not-a-list' } },
]);

describe('Block plugin error boundary', () => {
  let registration: { dispose: () => void };
  beforeAll(() => {
    registration = blockRegistry.register({
      type: FRAGILE,
      label: 'Fragile',
      desc: 'Throws on bad rows',
      icon: BoxIcon,
      category: 'Data & Layout',
      Renderer: FragileBlock,
      createInitialData: () => ({ rows: [] }),
    });
  });
  afterAll(() => registration.dispose());
  afterEach(cleanup);

  it('resets a crashed block to its starting data and saves it', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onChange = vi.fn();
    render(<BlockNotesEditor value={broken} onChange={onChange} />);

    expect(screen.getByText(/failed to\s+render/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reset block' }));

    expect(screen.getByText('Rows: 0')).toBeTruthy();
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const [saved] = JSON.parse(onChange.mock.calls.at(-1)![0]);
    expect(saved).toMatchObject({ id: 'b1', type: FRAGILE, content: 'kept text' });
    expect(saved.props).toEqual({ rows: [] });
  });

  it('recovers when the crashed block is turned into another type', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { rerender } = render(<BlockNotesEditor value={broken} onChange={() => {}} />);
    expect(screen.getByText(/failed to\s+render/)).toBeTruthy();

    rerender(
      <BlockNotesEditor
        value={JSON.stringify([{ id: 'b1', type: 'paragraph', content: 'kept text' }])}
        onChange={() => {}}
      />,
    );
    expect(screen.queryByText(/failed to\s+render/)).toBeNull();
    expect(screen.getByText('kept text')).toBeTruthy();
  });
});

describe('lazy block chunk that fails to load', () => {
  const LAZY = 'lazy-test-block';
  let attempts = 0;
  let failuresLeft = 0;
  let registration: { dispose: () => void };

  function LoadedBlock({ block }: { block: { props?: { rows?: unknown[] } } }) {
    return <div>Loaded rows: {block.props?.rows?.length ?? 0}</div>;
  }

  beforeAll(() => {
    registration = blockRegistry.register({
      type: LAZY,
      label: 'Lazy',
      desc: 'Loads from a chunk',
      icon: BoxIcon,
      category: 'Data & Layout',
      Renderer: lazyBlockRenderer(async () => {
        attempts += 1;
        if (failuresLeft > 0) {
          failuresLeft -= 1;
          throw new TypeError('Failed to fetch dynamically imported module');
        }
        return { default: LoadedBlock };
      }, 0),
      createInitialData: () => ({ rows: [] }),
    });
  });
  afterAll(() => registration.dispose());
  afterEach(cleanup);

  const saved = JSON.stringify([{ id: 'l1', type: LAZY, content: '', props: { rows: [1, 2, 3] } }]);

  it('retries a failed load once on its own, then loads it again from Reset without wiping the data', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    failuresLeft = 2;
    attempts = 0;
    const onChange = vi.fn();
    render(<BlockNotesEditor value={saved} onChange={onChange} />);

    expect(await screen.findByText(/failed to\s+render/)).toBeTruthy();
    expect(attempts).toBe(2);

    fireEvent.click(screen.getByRole('button', { name: 'Reset block' }));
    expect(await screen.findByText('Loaded rows: 3')).toBeTruthy();
    expect(attempts).toBe(3);
    expect(onChange).not.toHaveBeenCalled();
  });
});
