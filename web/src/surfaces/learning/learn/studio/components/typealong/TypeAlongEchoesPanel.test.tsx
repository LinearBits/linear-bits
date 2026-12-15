/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const echo = vi.hoisted(() => {
  const member = (problemId: string, title: string, difficulty: string) => ({
    problemId,
    title,
    difficulty,
    lang: 'java',
    sectionIndex: 0,
    snippet: 'a, b = b, a',
    level: 'statement' as const,
  });
  const index = {
    groups: [
      {
        key: 'concept:swap',
        concept: 'swap',
        kind: 'statement' as const,
        label: 'Swap two elements',
        members: [member('p-a', 'Problem A', 'Easy'), member('p-b', 'Problem B', 'Medium')],
        size: 2,
      },
    ],
    byKey: { 'concept:swap': 0 },
    concepts: [{ id: 'swap', label: 'Swap', blurb: 'Exchange two slots.', simKey: 'swap' }],
    stats: { problems: 2, blocks: 2, groups: 1, concepts: 1 },
  };
  return { index };
});

const counts = vi.hoisted(() => ({ sim: 0, url: 0 }));
const auth = vi.hoisted(() => ({ value: null as unknown }));

vi.mock('@/content/echoes', () => ({
  loadedEchoIndex: () => echo.index,
  loadEchoIndex: async () => echo.index,
  echoesForText: (index: { groups: unknown[] }) => index.groups,
  echoReachForText: () => 0,
}));
vi.mock('@/shell/auth', () => ({ useAuthOptional: () => auth.value }));
vi.mock('./TypeAlongBlockSim', () => ({
  TypeAlongBlockSim: () => {
    counts.sim += 1;
    return null;
  },
}));
vi.mock('./TypeAlongEchoConstellation', () => ({ TypeAlongEchoConstellation: () => null }));
vi.mock('./echoNav', () => ({
  problemTypeAlongUrl: (id: string) => {
    counts.url += 1;
    return `/learn/studio/${id}`;
  },
}));

import { dispatchKey, disposeSession, ensureSession } from '@/store/typealong/typeAlongSession';
import { otherProblemMembers, TypeAlongEchoesSection } from './TypeAlongEchoesPanel';

const ID = 'echoes-panel-test';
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
  auth.value = null;
});

function openSession() {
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
}

describe('TypeAlongEchoesSection', () => {
  it('leaves every group card alone while the caret stays inside one section', () => {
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
    const { container } = render(<TypeAlongEchoesSection sessionId={ID} />);
    expect(container.querySelectorAll('.echo-group').length).toBe(1);
    expect(counts.sim).toBe(1);
    const urlsAfterMount = counts.url;
    expect(urlsAfterMount).toBe(2);

    for (const key of ['f', 'u', 'n']) {
      act(() => {
        dispatchKey(ID, key);
      });
    }

    expect(counts.sim).toBe(1);
    expect(counts.url).toBe(urlsAfterMount);
  });
});

describe('TypeAlongEchoesSection static echoes', () => {
  it('shows catalog echoes without a hosted request for a signed-in learner', async () => {
    vi.useFakeTimers();
    try {
      auth.value = { profile: { id: 'u1' }, isAnonymous: false };
      openSession();
      const { container } = render(<TypeAlongEchoesSection sessionId={ID} />);

      await act(async () => {
        vi.advanceTimersByTime(300);
      });

      expect(container.querySelectorAll('.echo-group')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('otherProblemMembers', () => {
  it("drops a foundation problem's own plugin-id member", () => {
    const members = [{ problemId: 'prep-sorting-3sum' }, { problemId: 'two-sum' }];
    expect(otherProblemMembers(members, 'three-sum-core')).toEqual([{ problemId: 'two-sum' }]);
    expect(otherProblemMembers(members, 'two-sum')).toEqual([{ problemId: 'prep-sorting-3sum' }]);
  });
});
