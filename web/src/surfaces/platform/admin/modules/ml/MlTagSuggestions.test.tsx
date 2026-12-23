/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { fetchMlTool } from '@/platform/api/mlApi';
import { MlTagSuggestions } from './MlTagSuggestions';

vi.mock('@/platform/api/mlApi', () => ({ fetchMlTool: vi.fn() }));

const TITLE = 'Container With Most Water';
const BODY = ['Move two pointers inward from both ends of the sorted array.'];

async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(900);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

describe('MlTagSuggestions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(fetchMlTool).mockResolvedValue({
      available: true,
      module: 'autotag',
      result: {
        tags: [
          { tag: 'two-pointers', p: 0.91 },
          { tag: 'array', p: 0.8 },
          { tag: 'greedy', p: 0.4 },
        ],
        threshold_hits: ['two-pointers', 'array', 'greedy', 'sorting'],
      },
    });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('offers up to three confident tags the field lacks, and adds one on click', async () => {
    const onAdd = vi.fn();
    render(<MlTagSuggestions title={TITLE} body={BODY} tags="array" onAdd={onAdd} />);
    await settle();

    expect(fetchMlTool).toHaveBeenCalledTimes(1);
    expect(fetchMlTool).toHaveBeenCalledWith(
      'autotag',
      {
        title: TITLE,
        body: BODY[0],
        top_k: 8,
      },
      expect.anything(),
    );
    const group = screen.getByRole('group', { name: 'Suggested tags' });
    expect(group.textContent).toContain('two-pointers');
    expect(group.textContent).not.toContain('array');
    expect(screen.getAllByRole('button')).toHaveLength(3);

    fireEvent.click(screen.getByRole('button', { name: 'Add suggested tag two-pointers' }));
    expect(onAdd).toHaveBeenCalledWith('two-pointers');
  });

  it('asks once per settled draft, not per keystroke or whitespace edit', async () => {
    const { rerender } = render(
      <MlTagSuggestions title={TITLE} body={BODY} tags="" onAdd={vi.fn()} />,
    );
    rerender(<MlTagSuggestions title={`${TITLE} `} body={BODY} tags="" onAdd={vi.fn()} />);
    rerender(<MlTagSuggestions title={`${TITLE}  `} body={BODY} tags="" onAdd={vi.fn()} />);
    await settle();
    expect(fetchMlTool).toHaveBeenCalledTimes(1);
  });

  it('never asks for a short draft or a view-only operator', async () => {
    const { container, rerender } = render(
      <MlTagSuggestions title="Hi" body={['']} tags="" onAdd={vi.fn()} />,
    );
    await settle();
    expect(fetchMlTool).not.toHaveBeenCalled();
    expect(container.firstChild).toBeNull();

    rerender(<MlTagSuggestions title={TITLE} body={BODY} tags="" disabled onAdd={vi.fn()} />);
    await settle();
    expect(fetchMlTool).not.toHaveBeenCalled();
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing when the model is off or no AI key is configured', async () => {
    vi.mocked(fetchMlTool).mockResolvedValue({ available: false, reason: 'Add an AI key' });
    const { container } = render(
      <MlTagSuggestions title={TITLE} body={BODY} tags="" onAdd={vi.fn()} />,
    );
    await settle();
    expect(container.firstChild).toBeNull();
  });
});
