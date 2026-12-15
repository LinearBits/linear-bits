/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({ loadEchoIndex: vi.fn() }));

vi.mock('@/content/echoes', () => ({
  loadEchoIndex: mocks.loadEchoIndex,
  loadedEchoIndex: () => null,
}));

// The browser only reuses GroupCard for a loaded index; it never renders here.
vi.mock('./TypeAlongEchoesPanel', () => ({
  GroupCard: () => null,
}));

import { TypeAlongPatternsBrowser } from './TypeAlongPatternsBrowser';

describe('TypeAlongPatternsBrowser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('reports an unreachable index instead of spinning on the loading note', async () => {
    mocks.loadEchoIndex.mockRejectedValue(new Error('chunk load failed'));

    render(<TypeAlongPatternsBrowser />);

    expect(await screen.findByText('Pattern library unavailable offline.')).toBeTruthy();
    expect(screen.queryByText('Loading the library…')).toBeNull();
  });

  it('does not pretend a withheld index is a failed search', async () => {
    mocks.loadEchoIndex.mockResolvedValue({
      groups: [],
      byKey: {},
      concepts: [],
      stats: { problems: 0, blocks: 0, groups: 0, concepts: 0 },
    });

    render(<TypeAlongPatternsBrowser />);

    expect(
      await screen.findByText(/The pattern library is not bundled in this browser/i),
    ).toBeTruthy();
    expect(screen.queryByText(/No patterns match/)).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
  });
});
