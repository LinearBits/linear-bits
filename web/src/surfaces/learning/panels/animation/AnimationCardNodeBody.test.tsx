// @vitest-environment happy-dom
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AnimationCardNodeBody } from './AnimationCardNodeBody';

vi.mock('@/surfaces/collaboration/board', () => ({
  useBoard: () => ({
    setNodes: vi.fn(),
  }),
}));

const frame = (caption: string, nums: number[]) => ({
  move: { type: 'STEP', note: caption, caption },
  state: { nums },
});

const mockPlugin = {
  meta: { id: 'prep-arrays-two-sum', title: 'Two Sum' },
  inputs: [
    { id: 'a', label: '[2,7,11,15] → 9', value: { nums: [2, 7, 11, 15], target: 9 } },
    { id: 'b', label: '[3,3] → 6', value: { nums: [3, 3], target: 6 } },
  ],
  record: ({ nums }: { nums: number[] }) =>
    nums.length === 2
      ? [frame('Start on [3,3]', nums), frame('Found 3 + 3 = 6', nums)]
      : [
          frame('Initial state: pointers at index 0 and 3', nums),
          frame('Comparing sum 17 > 9, decrement right pointer', nums),
          frame('Found target sum 9 with indices [0, 1]', nums),
        ],
  View: ({ frame }: any) => <div data-testid="mock-plugin-view">{frame.state.nums.join(',')}</div>,
};

vi.mock('@/core/registry', () => ({
  loadPlugin: vi.fn(async (id: string) => ({
    ...mockPlugin,
    meta: { ...mockPlugin.meta, id },
  })),
}));

describe('AnimationCardNodeBody', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('loads and renders algorithm animation viewport and initial step', async () => {
    render(<AnimationCardNodeBody problemId="prep-arrays-two-sum" />);

    // Waits for plugin to load and render view
    await waitFor(() => {
      expect(screen.getByTestId('mock-plugin-view')).toBeDefined();
    });

    expect(screen.getAllByText(/Initial state: pointers at index 0 and 3/i).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText(/Step 1 of 3/i)).toBeDefined();
  });

  it('scrubs and advances steps using transport controls', async () => {
    render(<AnimationCardNodeBody problemId="two-sum" />);
    expect(await screen.findByText(/Step 1 of 3/i)).toBeDefined();

    // Advance to next step
    const nextBtn = screen.getByRole('button', { name: /Next step/i });
    fireEvent.click(nextBtn);

    expect(screen.getByText(/Step 2 of 3/i)).toBeDefined();

    // Previous step
    const prevBtn = screen.getByRole('button', { name: /Previous step/i });
    fireEvent.click(prevBtn);

    expect(screen.getByText(/Step 1 of 3/i)).toBeDefined();
  });

  it('toggles solo / follow playback mode', async () => {
    render(<AnimationCardNodeBody problemId="two-sum" />);

    await waitFor(() => {
      expect(screen.getByText('Follow')).toBeDefined();
    });

    const followBtn = screen.getByRole('button', { name: /Follow/i });
    fireEvent.click(followBtn);

    expect(screen.getByText('Solo')).toBeDefined();
  });

  it('switches animation when selected from dropdown', async () => {
    render(<AnimationCardNodeBody problemId="two-sum" />);

    const select = screen.getByRole('combobox', { name: /Select Algorithm Animation/i });
    fireEvent.change(select, { target: { value: 'binary-search' } });

    await waitFor(() => {
      expect(screen.getByTestId('mock-plugin-view')).toBeDefined();
    });
  });

  it('replays the example input picked from the input dropdown', async () => {
    render(<AnimationCardNodeBody problemId="prep-arrays-two-sum" />);

    const input = await screen.findByRole('combobox', { name: 'Example input' });
    expect(screen.getByTestId('mock-plugin-view').textContent).toBe('2,7,11,15');

    fireEvent.click(screen.getByRole('button', { name: /Next step/i }));
    await waitFor(() => expect(screen.getByText(/Step 2 of 3/i)).toBeDefined());

    fireEvent.change(input, { target: { value: 'b' } });

    await waitFor(() => {
      expect(screen.getByTestId('mock-plugin-view').textContent).toBe('3,3');
    });
    expect(screen.getByText(/Step 1 of 2/i)).toBeDefined();
    expect(screen.getAllByText('Start on [3,3]').length).toBeGreaterThan(0);
  });

  it('reads a card saved with a retired animation id as its replacement', async () => {
    const { loadPlugin } = await import('@/core/registry');
    render(<AnimationCardNodeBody problemId="two-sum" />);

    await screen.findByTestId('mock-plugin-view');
    expect(loadPlugin).toHaveBeenCalledWith('prep-arrays-two-sum');
    const select = screen.getByRole('combobox', {
      name: /Select Algorithm Animation/i,
    }) as HTMLSelectElement;
    expect(select.value).toBe('prep-arrays-two-sum');
  });
});
