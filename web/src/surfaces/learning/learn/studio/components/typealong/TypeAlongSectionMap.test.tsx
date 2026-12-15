/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';

const view = vi.hoisted(() => ({ inlineCalls: 0 }));

// Every card renders its steps through withInlineCode, so its call count is a
// direct measure of how many cards re-rendered.
vi.mock('./typeAlongView', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./typeAlongView')>();
  return {
    ...actual,
    withInlineCode: (text: string) => {
      view.inlineCalls += 1;
      return actual.withInlineCode(text);
    },
  };
});

import {
  dispatchKey,
  disposeSession,
  ensureSession,
  getSession,
} from '@/store/typealong/typeAlongSession';
import { TypeAlongSectionMap } from './TypeAlongSectionMap';

const ID = 'section-map-test';
const REFERENCE = `func twoSum(nums []int, target int) []int {
	seen := map[int]int{}
	for i, n := range nums {
		if j, ok := seen[target-n]; ok {
			return []int{j, i}
		}
		seen[n] = i
	}
	return nil
}
`;

afterEach(() => {
  cleanup();
  disposeSession(ID);
  view.inlineCalls = 0;
});

describe('TypeAlongSectionMap', () => {
  it('re-renders no card on a keystroke that stays inside the active section', async () => {
    ensureSession(
      ID,
      {
        reference: REFERENCE,
        lang: 'go',
        itemId: 'two-sum',
        langIdx: 0,
        tags: undefined,
        timeLabel: undefined,
        spaceLabel: undefined,
        difficulty: undefined,
      },
      'continuous',
    );
    const { container } = render(<TypeAlongSectionMap sessionId={ID} />);
    expect(container.querySelectorAll('.tal-map__item').length).toBeGreaterThan(1);
    const mounted = view.inlineCalls;
    expect(mounted).toBeGreaterThan(0);
    const activeBefore = container.querySelector('.tal-map__item--active')?.textContent;

    const cursor = getSession(ID)!.state.cursor;
    await act(async () => {
      dispatchKey(ID, 'f');
    });

    expect(getSession(ID)!.state.cursor).toBeGreaterThan(cursor);
    expect(container.querySelector('.tal-map__item--active')?.textContent).toBe(activeBefore);
    expect(view.inlineCalls).toBe(mounted);
  });
});
