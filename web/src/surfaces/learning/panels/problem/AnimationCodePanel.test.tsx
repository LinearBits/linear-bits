/** @vitest-environment happy-dom */
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { CodeVariant } from '@/domain/learn/codeVariants';
import { AnimationCodePanel, pickReplayVariant, replayFileLabel } from './AnimationCodePanel';

const go: CodeVariant = { text: 'func search() {}\n', lang: 'go', file: 'solution.go' };
const java: CodeVariant = {
  text: `class Solution {
    int search(int[] nums, int target) {
        int lo = 0;
        int hi = nums.length - 1;
        while (lo <= hi) {
            int mid = lo + (hi - lo) / 2;
            if (nums[mid] == target) return mid;
            if (nums[mid] < target) lo = mid + 1;
            else hi = mid - 1;
        }
        return -1;
    }
}
`,
  lang: 'java',
  file: 'Solution.java',
};

function activeLineText(): string | null {
  const row = document.querySelector('.anim-code__line[data-active] .anim-code__text');
  return row?.textContent?.trim() ?? null;
}

const altJava: CodeVariant = {
  text: 'class Solution { int search(int[] a, int t) { return 0; } }\n',
  lang: 'java',
  file: 'variants/half-open-lower-bound.java',
};
const ts: CodeVariant = { text: 'function search() {}\n', lang: 'typescript', file: 'solution.ts' };

describe('pickReplayVariant', () => {
  it('prefers Java over the plugin default', () => {
    expect(pickReplayVariant([go, java])?.lang).toBe('java');
  });

  it('never shows an alternative approach beside frames recorded from the primary', () => {
    // The alternate is Java and the primary is not — approach still wins, because
    // the board is narrating the primary algorithm.
    expect(pickReplayVariant([go, altJava])?.file).toBe('solution.go');
    expect(pickReplayVariant([go, altJava, java])?.file).toBe('Solution.java');
    expect(pickReplayVariant([altJava])).toBeNull();
  });

  it("an alternate's replay shows only that approach", () => {
    const altGo: CodeVariant = {
      text: 'func search() {}\n',
      lang: 'go',
      file: 'variants/half-open-lower-bound.go',
      approachId: 'half-open-lower-bound',
    };
    const withId = { ...altJava, approachId: 'half-open-lower-bound' };
    expect(pickReplayVariant([go, java, withId, altGo], 'java', 'half-open-lower-bound')).toBe(
      withId,
    );
    expect(pickReplayVariant([go, java, withId, altGo], 'go', 'half-open-lower-bound')).toBe(altGo);
    // Never the reference beside an alternate's frames.
    expect(pickReplayVariant([go, java], 'java', 'half-open-lower-bound')).toBeNull();
    expect(pickReplayVariant([go, withId], 'java', 'other-approach')).toBeNull();
  });

  it('stays inside the languages the studio teaches', () => {
    expect(pickReplayVariant([ts, go])?.lang).toBe('go');
    // …unless a port in one of them is all the problem has.
    expect(pickReplayVariant([ts])?.lang).toBe('typescript');
  });

  it('falls back to the first usable variant when the problem has no Java port', () => {
    expect(pickReplayVariant([go])?.lang).toBe('go');
    expect(pickReplayVariant([{ text: '   ', lang: 'java' }, go])?.lang).toBe('go');
    expect(pickReplayVariant([])).toBeNull();
  });

  it('names a file when the variant carries none', () => {
    expect(replayFileLabel({ text: 'x', lang: 'python' })).toBe('solution.py');
    expect(replayFileLabel(java)).toBe('Solution.java');
  });
});

describe('AnimationCodePanel', () => {
  it('marks the line the step is executing', () => {
    render(
      <AnimationCodePanel animationId="binary-search" variant={java} move={{ type: 'MID' }} />,
    );

    expect(screen.getByText('Solution.java')).toBeTruthy();
    expect(screen.getByText('Reference method')).toBeTruthy();
    expect(
      screen.getByRole('group', { name: 'Solution.java — reference solution source' }),
    ).toBeTruthy();
    expect(document.querySelectorAll('.anim-code__line')).toHaveLength(13);
    expect(activeLineText()).toBe('int mid = lo + (hi - lo) / 2;');
    expect(
      document.querySelector('.anim-code__line[data-active]')?.getAttribute('aria-current'),
    ).toBe('step');
  });

  it('names a replay method when its source belongs to another problem', () => {
    render(
      <AnimationCodePanel
        animationId="binary-search-recursive"
        variant={go}
        move={{ type: 'INIT' }}
        methodLabel="Recursive method"
      />,
    );

    expect(screen.getByText('Recursive method')).toBeTruthy();
    expect(
      screen.getByRole('group', { name: 'solution.go — recursive method source' }),
    ).toBeTruthy();
  });

  it('moves the active line with the step', () => {
    const { rerender } = render(
      <AnimationCodePanel animationId="binary-search" variant={java} move={{ type: 'INIT' }} />,
    );
    expect(activeLineText()).toBe('int lo = 0;');

    rerender(
      <AnimationCodePanel animationId="binary-search" variant={java} move={{ type: 'FOUND' }} />,
    );
    expect(activeLineText()).toBe('if (nums[mid] == target) return mid;');
  });

  it('renders the source with no active line for an unmapped animation', () => {
    render(
      <AnimationCodePanel
        animationId="imp-27-combinations"
        variant={java}
        move={{ type: 'STEP' }}
      />,
    );
    expect(document.querySelector('.anim-code__line[data-active]')).toBeNull();
    expect(document.querySelectorAll('.anim-code__line').length).toBeGreaterThan(0);
  });

  it('lights the walk in from the function header on the first step', () => {
    render(
      <AnimationCodePanel
        animationId="binary-search"
        variant={java}
        move={{ type: 'INIT' }}
        atStart
      />,
    );
    expect(activeLineText()).toBe('int lo = 0;');
    const entry = [...document.querySelectorAll('.anim-code__line[data-entry]')].map((row) =>
      row.textContent?.trim(),
    );
    expect(entry).toEqual(['int search(int[] nums, int target) {']);
  });

  it('drops the header band once the replay moves on', () => {
    const { rerender } = render(
      <AnimationCodePanel
        animationId="binary-search"
        variant={java}
        move={{ type: 'INIT' }}
        atStart
      />,
    );
    rerender(
      <AnimationCodePanel animationId="binary-search" variant={java} move={{ type: 'MID' }} />,
    );
    expect(document.querySelector('.anim-code__line[data-entry]')).toBeNull();
  });

  it('does not render a summary note under the source', () => {
    render(
      <AnimationCodePanel animationId="binary-search" variant={java} move={{ type: 'INIT' }} />,
    );
    expect(document.querySelector('.anim-code__note')).toBeNull();
  });
});
