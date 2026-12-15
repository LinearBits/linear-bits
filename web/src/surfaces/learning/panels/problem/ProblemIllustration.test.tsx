/** @vitest-environment happy-dom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Item } from '@/content';
import { ProblemIllustration } from './ProblemIllustration';

const item = {
  id: 'maximum-sum-window',
  pluginId: 'maximum-sum-window',
  kind: 'problem',
  title: 'Maximum Sum Window',
  tags: ['array', 'sliding-window'],
} as Item;

describe('ProblemIllustration', () => {
  it('renders an accessible SVG from the active example', () => {
    const { container } = render(
      <ProblemIllustration item={item} input={{ nums: [2, 1, 5, 1, 3, 2], k: 3 }} />,
    );

    expect(screen.getByRole('img', { name: /sliding window: 6 values/i })).toBeTruthy();
    expect(container.querySelector('[data-illustration-kind="sliding-window"]')).toBeTruthy();
    expect(container.querySelectorAll('.problem-depiction__cell--active')).toHaveLength(3);
    expect(container.querySelectorAll('.problem-depiction__bracket')).toHaveLength(2);
    expect(container.querySelector('.problem-depiction__eyebrow')).toBeNull();
    expect(screen.getByText('remove left')).toBeTruthy();
    expect(screen.getByText('add right')).toBeTruthy();
    expect(screen.getByText('keep 3 cells')).toBeTruthy();
    expect(screen.getByText('k=3 · max 9')).toBeTruthy();
    expect(
      Array.from(container.querySelectorAll('.problem-depiction__cell--active')).map(
        (cell) => cell.parentElement?.querySelector('.problem-depiction__index')?.textContent,
      ),
    ).toEqual(['2', '3', '4']);
  });

  it('selects the maximum fixed window even when it occurs after the first seven values', () => {
    const maxWindow = {
      ...item,
      id: 'prep-arrays-max-sum-of-subarray-size-k',
      pluginId: 'prep-arrays-max-sum-of-subarray-size-k',
      title: 'Max sum of subarray size k',
      tags: ['array', 'sliding-window'],
    };
    const late = render(
      <ProblemIllustration
        item={maxWindow}
        input={{ nums: [0, 0, 0, 0, 0, 0, 0, 0, 5, 6, 7], k: 3 }}
      />,
    );
    expect(late.getByText('k=3 · max 18')).toBeTruthy();
    expect(late.getByText('best window · indices 8–10')).toBeTruthy();
    late.unmount();

    const negative = render(
      <ProblemIllustration item={maxWindow} input={{ nums: [-5, -2, -3], k: 2 }} />,
    );
    expect(negative.getByText('k=2 · max -5')).toBeTruthy();
    negative.unmount();
  });

  it('does not invent numeric sums for character windows or shrink an oversized k', () => {
    const genericWindow = {
      ...item,
      id: 'fixed-string-window',
      pluginId: 'fixed-string-window',
      title: 'Fixed string window',
      tags: ['sliding-window'],
    };
    const characters = render(
      <ProblemIllustration item={genericWindow} input={{ s: 'abca', k: 2 }} />,
    );
    expect(characters.getByText('k=2 cells')).toBeTruthy();
    expect(characters.queryByText(/sum /)).toBeNull();
    characters.unmount();

    const oversized = render(
      <ProblemIllustration
        item={genericWindow}
        input={{ nums: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], k: 8 }}
      />,
    );
    expect(oversized.getByText('k=8 · first 7 shown')).toBeTruthy();
    expect(oversized.container.querySelectorAll('.problem-depiction__cell--active')).toHaveLength(
      7,
    );
    oversized.unmount();

    const longString = render(
      <ProblemIllustration item={genericWindow} input={{ s: 'abcdefghijkl', k: 11 }} />,
    );
    expect(longString.getByText('k=11 · first 7 shown')).toBeTruthy();
    longString.unmount();

    const invalid = render(
      <ProblemIllustration item={genericWindow} input={{ nums: [1, 2, 3], k: 4 }} />,
    );
    expect(invalid.getByText('enter a valid window size k')).toBeTruthy();
    invalid.unmount();
  });

  it('labels a shortened string diagram and does not invent letters for empty input', () => {
    const stringProblem = {
      ...item,
      id: 'prep-strings-longest-palindromic-substring',
      pluginId: 'prep-strings-longest-palindromic-substring',
      title: 'Longest palindromic substring',
      tags: ['string'],
    };
    const long = render(<ProblemIllustration item={stringProblem} input={{ s: 'abcdefghijkl' }} />);
    expect(long.getByRole('img', { name: /character sequence: 12 characters/i })).toBeTruthy();
    expect(long.getByText('first 9 of 12 characters shown')).toBeTruthy();
    expect(long.container.querySelectorAll('.problem-depiction__value')).toHaveLength(9);
    long.unmount();

    const empty = render(<ProblemIllustration item={stringProblem} input={{ s: '' }} />);
    expect(empty.getByText('no characters to display')).toBeTruthy();
    expect(empty.container.querySelectorAll('.problem-depiction__value')).toHaveLength(0);
    empty.unmount();
  });

  it('shows both active anagram strings and an exact frequency verdict', () => {
    const anagram = {
      ...item,
      id: 'prep-strings-is-anagram',
      pluginId: 'prep-strings-is-anagram',
      title: 'Is anagram',
      tags: ['string'],
    };
    const matching = render(
      <ProblemIllustration item={anagram} input={{ s: 'anagram', t: 'nagaram' }} />,
    );
    expect(matching.getByText('true · anagram')).toBeTruthy();
    expect(matching.getByText('all letter counts cancel')).toBeTruthy();
    const row = (container: HTMLElement, name: string) =>
      Array.from(container.querySelectorAll(`[data-array-row="${name}"] .problem-depiction__value`))
        .map((node) => node.textContent)
        .join('');
    expect(row(matching.container, 'anagram-s')).toBe('anagram');
    expect(row(matching.container, 'anagram-t')).toBe('nagaram');
    matching.unmount();

    const wrongLetter = render(
      <ProblemIllustration item={anagram} input={{ s: 'rat', t: 'car' }} />,
    );
    expect(wrongLetter.getByText('false · not anagram')).toBeTruthy();
    expect(wrongLetter.getByText('count c: 0 vs 1')).toBeTruthy();
    wrongLetter.unmount();

    const wrongLength = render(
      <ProblemIllustration item={anagram} input={{ s: 'aab', t: 'aabb' }} />,
    );
    expect(wrongLength.getByText('length 3 vs 4')).toBeTruthy();
    wrongLength.unmount();

    const empty = render(<ProblemIllustration item={anagram} input={{ s: '', t: '' }} />);
    expect(empty.getByText('both strings empty')).toBeTruthy();
    expect(empty.getByText('true · anagram')).toBeTruthy();
    expect(empty.container.querySelectorAll('.problem-depiction__value')).toHaveLength(0);
    empty.unmount();
  });

  it('checks both directions of the isomorphic character mapping', () => {
    const isomorphic = {
      ...item,
      id: 'prep-strings-is-isomorphic',
      pluginId: 'prep-strings-is-isomorphic',
      title: 'Is isomorphic',
      tags: ['string'],
    };
    const matching = render(
      <ProblemIllustration item={isomorphic} input={{ s: 'egg', t: 'add' }} />,
    );
    expect(matching.getByText('true · isomorphic')).toBeTruthy();
    expect(matching.getByText('two-way mappings agree')).toBeTruthy();
    matching.unmount();

    const forwardConflict = render(
      <ProblemIllustration item={isomorphic} input={{ s: 'foo', t: 'bar' }} />,
    );
    expect(forwardConflict.getByText('false · not isomorphic')).toBeTruthy();
    expect(forwardConflict.getByText('o maps to a, then r')).toBeTruthy();
    forwardConflict.unmount();

    const reverseConflict = render(
      <ProblemIllustration item={isomorphic} input={{ s: 'badc', t: 'baba' }} />,
    );
    expect(reverseConflict.getByText('b already paired with b')).toBeTruthy();
    reverseConflict.unmount();

    const lateConflict = render(
      <ProblemIllustration item={isomorphic} input={{ s: 'abcdefghijj', t: 'ABCDEFGHIJK' }} />,
    );
    expect(lateConflict.getByText('s · indices 4–10')).toBeTruthy();
    expect(lateConflict.getByText('j maps to J, then K')).toBeTruthy();
    expect(
      lateConflict.container.querySelectorAll('.problem-depiction__cell--active'),
    ).toHaveLength(2);
    lateConflict.unmount();

    const differentLength = render(
      <ProblemIllustration item={isomorphic} input={{ s: 'ab', t: 'a' }} />,
    );
    expect(differentLength.getByText('length 2 vs 1')).toBeTruthy();
    differentLength.unmount();
  });

  it('finds a common prefix across every word and shows a late decisive word', () => {
    const commonPrefix = {
      ...item,
      id: 'prep-strings-longest-common-prefix',
      pluginId: 'prep-strings-longest-common-prefix',
      title: 'Longest common prefix',
      tags: ['string'],
    };
    const firstExample = render(
      <ProblemIllustration item={commonPrefix} input={['flower', 'flow', 'flight']} />,
    );
    expect(firstExample.getByText('prefix fl · 2 chars')).toBeTruthy();
    expect(
      firstExample.container.querySelectorAll('.problem-depiction__cell--active'),
    ).toHaveLength(6);
    expect(firstExample.container.querySelector('[data-array-row="prefix-word-2"]')).toBeTruthy();
    firstExample.unmount();

    const none = render(
      <ProblemIllustration item={commonPrefix} input={['dog', 'racecar', 'car']} />,
    );
    expect(none.getByText('prefix ∅ · 0 chars')).toBeTruthy();
    expect(none.container.querySelectorAll('.problem-depiction__cell--active')).toHaveLength(0);
    none.unmount();

    const late = render(
      <ProblemIllustration
        item={commonPrefix}
        input={{ strs: ['flower', 'flow', 'flown', 'flotsam', 'flop', 'xylophone'] }}
      />,
    );
    expect(late.getByText('prefix ∅ · 0 chars')).toBeTruthy();
    expect(late.container.querySelector('[data-array-row="prefix-word-5"]')).toBeTruthy();
    late.unmount();

    const emptyWord = render(<ProblemIllustration item={commonPrefix} input={['flower', '']} />);
    expect(emptyWord.getByText('word 1 · empty')).toBeTruthy();
    expect(emptyWord.container.querySelectorAll('.problem-depiction__value')).toHaveLength(6);
    emptyWord.unmount();
  });

  it('selects the longest unique substring from the full active string', () => {
    const unique = {
      ...item,
      id: 'prep-strings-longest-substring-with-unique',
      pluginId: 'prep-strings-longest-substring-with-unique',
      title: 'Longest substring with unique characters',
      tags: ['string', 'sliding-window'],
    };
    const first = render(<ProblemIllustration item={unique} input={{ s: 'abcabcbb' }} />);
    expect(first.getByText('length 3')).toBeTruthy();
    expect(first.getByText('best unique span · indices 0–2')).toBeTruthy();
    first.unmount();

    const second = render(<ProblemIllustration item={unique} input={{ s: 'pwwkew' }} />);
    expect(second.getByText('best unique span · indices 2–4')).toBeTruthy();
    second.unmount();

    const staleRepeat = render(<ProblemIllustration item={unique} input={{ s: 'abba' }} />);
    expect(staleRepeat.getByText('length 2')).toBeTruthy();
    expect(staleRepeat.getByText('best unique span · indices 0–1')).toBeTruthy();
    staleRepeat.unmount();

    const late = render(<ProblemIllustration item={unique} input={{ s: 'aaaaaaaabcde' }} />);
    expect(late.getByText('length 5')).toBeTruthy();
    expect(late.getByText('best unique span · indices 7–11')).toBeTruthy();
    expect(
      Array.from(
        late.container.querySelectorAll(
          '[data-array-row="unique-substring-input"] .problem-depiction__cell--active',
        ),
      ).map((cell) => cell.parentElement?.querySelector('.problem-depiction__index')?.textContent),
    ).toEqual(['7', '8', '9', '10', '11']);
    late.unmount();

    const longSpan = render(<ProblemIllustration item={unique} input={{ s: 'abcdefghijk' }} />);
    expect(longSpan.getByText('best unique span · first 7 of 11 shown')).toBeTruthy();
    expect(longSpan.getByText('length 11')).toBeTruthy();
    longSpan.unmount();

    const empty = render(<ProblemIllustration item={unique} input={{ s: '' }} />);
    expect(empty.getByText('empty string · longest length 0')).toBeTruthy();
    empty.unmount();
  });

  it('shows the shortest covering window with repeats and leftmost ties', () => {
    const minimum = {
      ...item,
      id: 'prep-strings-min-window-substring',
      pluginId: 'prep-strings-min-window-substring',
      title: 'Min window substring',
      tags: ['string', 'sliding-window'],
    };
    const first = render(
      <ProblemIllustration item={minimum} input={'s="ADOBECODEBANC", t="ABC"'} />,
    );
    expect(first.getByText('best window · indices 9–12')).toBeTruthy();
    expect(first.getByText('answer BANC')).toBeTruthy();
    expect(first.getByText('length 4 · span 9–12')).toBeTruthy();
    first.unmount();

    const repeated = render(
      <ProblemIllustration item={minimum} input={{ s: 'AAABBC', t: 'AABC' }} />,
    );
    expect(repeated.getByText('answer AABBC')).toBeTruthy();
    repeated.unmount();

    const tie = render(<ProblemIllustration item={minimum} input={{ s: 'ABA', t: 'AB' }} />);
    expect(tie.getByText('best window · indices 0–1')).toBeTruthy();
    expect(tie.getByText('answer AB')).toBeTruthy();
    tie.unmount();

    const impossible = render(<ProblemIllustration item={minimum} input={{ s: 'a', t: 'aa' }} />);
    expect(impossible.getByText('no covering window')).toBeTruthy();
    expect(impossible.getByText('answer ∅')).toBeTruthy();
    impossible.unmount();

    const emptyTarget = render(<ProblemIllustration item={minimum} input={{ s: 'abc', t: '' }} />);
    expect(emptyTarget.getByText('empty target · answer ""')).toBeTruthy();
    emptyTarget.unmount();
  });

  it('shows an actual bubble-sort inversion and omits a swap for sorted input', () => {
    const bubble = {
      ...item,
      id: 'bubble-sort',
      pluginId: 'bubble-sort',
      title: 'Bubble sort',
      tags: ['array', 'sorting'],
    };
    const late = render(
      <ProblemIllustration item={bubble} input={{ nums: [1, 2, 3, 4, 5, 6, 7, 8, 10, 9] }} />,
    );
    expect(late.getByText('first inversion · indices 8–9')).toBeTruthy();
    expect(late.getByText('swap 10 and 9')).toBeTruthy();
    expect(
      Array.from(
        late.container.querySelectorAll(
          '[data-array-row="bubble-input"] .problem-depiction__cell--active',
        ),
      ).map((cell) => cell.parentElement?.querySelector('.problem-depiction__index')?.textContent),
    ).toEqual(['8', '9']);
    late.unmount();

    const sorted = render(<ProblemIllustration item={bubble} input={{ nums: [1, 2, 3] }} />);
    expect(sorted.getByText('input already sorted')).toBeTruthy();
    expect(sorted.getByText('no swap needed')).toBeTruthy();
    expect(sorted.container.querySelectorAll('.problem-depiction__cell--active')).toHaveLength(0);
    sorted.unmount();
  });

  it('selects the full-input minimum and does not imply a swap when it is already first', () => {
    const selection = {
      ...item,
      id: 'selection-sort',
      pluginId: 'selection-sort',
      title: 'Selection sort',
      tags: ['array', 'sorting'],
    };
    const late = render(
      <ProblemIllustration item={selection} input={{ nums: [9, 8, 7, 6, 5, 4, 3, 2, 1] }} />,
    );
    expect(late.getByText('front and minimum · input indices 0, 8')).toBeTruthy();
    expect(late.getByText('place 1 at index 0')).toBeTruthy();
    const row = late.container.querySelector('[data-array-row="selection-input"]');
    expect(
      Array.from(row?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['9', '1']);
    late.unmount();

    const first = render(<ProblemIllustration item={selection} input={{ nums: [1, 9, 3] }} />);
    expect(first.getByText('front already minimum')).toBeTruthy();
    expect(first.container.querySelectorAll('.problem-depiction__cell--active')).toHaveLength(1);
    first.unmount();
  });

  it('inserts the first out-of-order key into its actual sorted prefix', () => {
    const insertion = {
      ...item,
      id: 'insertion-sort',
      pluginId: 'insertion-sort',
      title: 'Insertion sort',
      tags: ['array', 'sorting'],
    };
    const late = render(
      <ProblemIllustration item={insertion} input={{ nums: [1, 2, 3, 4, 5, 6, 7, 8, 0] }} />,
    );
    expect(late.getByText('key and insertion point · input indices 0, 8')).toBeTruthy();
    expect(late.getByText('insert 0 at 0 · shift 8')).toBeTruthy();
    const row = late.container.querySelector('[data-array-row="insertion-input"]');
    expect(
      Array.from(row?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['1', '0']);
    late.unmount();

    const sorted = render(<ProblemIllustration item={insertion} input={{ nums: [1, 2, 3] }} />);
    expect(sorted.getByText('no insertion needed')).toBeTruthy();
    sorted.unmount();
  });

  it('derives sorted merge runs and the full merged output from the input', () => {
    const merge = {
      ...item,
      id: 'merge-sort',
      pluginId: 'merge-sort',
      title: 'Merge sort',
      tags: ['array', 'sorting'],
    };
    const { container, getByText, unmount } = render(
      <ProblemIllustration item={merge} input={{ nums: [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, -1, -2] }} />,
    );
    expect(getByText('left sorted · 4/6')).toBeTruthy();
    expect(getByText('right sorted · 4/6')).toBeTruthy();
    expect(getByText('merged · 7/12')).toBeTruthy();
    const rowValues = (name: string) =>
      Array.from(
        container.querySelectorAll(`[data-array-row="${name}"] .problem-depiction__value`),
      ).map((node) => node.textContent);
    expect(rowValues('left-sorted-run')).toEqual(['4', '5', '6', '7']);
    expect(rowValues('right-sorted-run')).toEqual(['-2', '-1', '0', '1']);
    expect(rowValues('merged-output')).toEqual(['-2', '-1', '0', '1', '2', '3', '4']);
    unmount();
  });

  it('shows a real quick-sort partition with pivot duplicates counted', () => {
    const quick = {
      ...item,
      id: 'quick-sort',
      pluginId: 'quick-sort',
      title: 'Quick sort',
      tags: ['array', 'sorting'],
    };
    const { container, getByText, unmount } = render(
      <ProblemIllustration item={quick} input={{ nums: [9, 8, 7, 6, 5, 4, 3, 2, 1, 0, -1] }} />,
    );
    expect(getByText('partitioned around 4 · positions 2–8')).toBeTruthy();
    expect(getByText('less 5')).toBeTruthy();
    expect(getByText('equal 1')).toBeTruthy();
    expect(getByText('greater 5')).toBeTruthy();
    expect(
      Array.from(
        container.querySelectorAll('[data-array-row="quick-partition"] .problem-depiction__value'),
      ).map((node) => node.textContent),
    ).toEqual(['1', '0', '-1', '4', '9', '8', '7']);
    unmount();

    const duplicates = render(
      <ProblemIllustration item={quick} input={{ nums: [3, 1, 3, 2, 3] }} />,
    );
    expect(duplicates.getByText('equal 3')).toBeTruthy();
    expect(duplicates.container.querySelectorAll('.problem-depiction__cell--active')).toHaveLength(
      3,
    );
    duplicates.unmount();
  });

  it('highlights the maximum product subarray across negatives, zeros, and late positions', () => {
    const product = {
      ...item,
      id: 'prep-arrays-max-product-of-subarray',
      pluginId: 'prep-arrays-max-product-of-subarray',
      title: 'Max product of subarray',
      tags: ['array'],
    };
    const late = render(
      <ProblemIllustration item={product} input={{ nums: [0, 0, 0, 0, 0, 0, 0, 0, -2, 3, -4] }} />,
    );
    expect(late.getByText('product 24')).toBeTruthy();
    expect(late.getByText('best product · indices 8–10')).toBeTruthy();
    expect(
      Array.from(
        late.container.querySelectorAll(
          '[data-array-row="max-product-input"] .problem-depiction__cell--active',
        ),
      ).map((cell) => cell.parentElement?.querySelector('.problem-depiction__index')?.textContent),
    ).toEqual(['8', '9', '10']);
    late.unmount();

    const zero = render(<ProblemIllustration item={product} input={{ nums: [-2, 0, -1] }} />);
    expect(zero.getByText('product 0')).toBeTruthy();
    zero.unmount();
  });

  it('computes product-except-self from the full array, including a late zero', () => {
    const product = {
      ...item,
      id: 'prep-arrays-self-exclude-product',
      pluginId: 'prep-arrays-self-exclude-product',
      title: 'Self exclude product',
      tags: ['array'],
    };
    const { container, getByText, unmount } = render(
      <ProblemIllustration item={product} input={{ nums: [1, 2, 3, 4, 5, 6, 7, 8, 0] }} />,
    );
    expect(getByText('input · indices 2–8')).toBeTruthy();
    const rowValues = (name: string) =>
      Array.from(
        container.querySelectorAll(`[data-array-row="${name}"] .problem-depiction__value`),
      ).map((node) => node.textContent);
    expect(rowValues('product-input')).toEqual(['3', '4', '5', '6', '7', '8', '0']);
    expect(rowValues('product-prefix')).toEqual(['2', '6', '24', '120', '720', '5040', '40320']);
    expect(rowValues('product-output')).toEqual(['0', '0', '0', '0', '0', '0', '40320']);
    unmount();

    const twoZeros = render(<ProblemIllustration item={product} input={{ nums: [2, 0, 3, 0] }} />);
    expect(
      Array.from(
        twoZeros.container.querySelectorAll(
          '[data-array-row="product-output"] .problem-depiction__value',
        ),
      ).map((node) => node.textContent),
    ).toEqual(['0', '0', '0', '0']);
    twoZeros.unmount();
  });

  it('renders the duplicate-and-missing scene instead of a generic scan row', () => {
    const { container } = render(
      <ProblemIllustration
        item={{
          ...item,
          id: 'prep-arrays-find-duplicate-and-missing',
          pluginId: 'prep-arrays-find-duplicate-and-missing',
          title: 'Find duplicate and missing',
          tags: ['array', 'math'],
        }}
        input={{ nums: [1, 2, 2, 4] }}
      />,
    );

    expect(screen.getByRole('img', { name: /duplicate and missing: 4 values/i })).toBeTruthy();
    expect(container.querySelector('[data-array-visual="duplicate-missing"]')).toBeTruthy();
    expect(screen.getByText('duplicate 2')).toBeTruthy();
    expect(screen.getByText('missing 3')).toBeTruthy();
  });

  it('keeps Two Sum values and indices tied to the active input', () => {
    const twoSum = {
      ...item,
      id: 'prep-arrays-two-sum',
      pluginId: 'prep-arrays-two-sum',
      title: 'Two Sum',
      tags: ['array', 'hash-map'],
    };
    const standard = render(
      <ProblemIllustration item={twoSum} input={{ nums: [2, 7, 11, 15], target: 9 }} />,
    );
    expect(
      Array.from(standard.container.querySelectorAll('.problem-depiction__value')).map(
        (node) => node.textContent,
      ),
    ).toEqual(['2', '7', '11', '15']);
    expect(standard.getByText('need 2')).toBeTruthy();
    expect(standard.getByText('2 + 7 = 9 · [0, 1]')).toBeTruthy();
    standard.unmount();

    const publishedBrief = render(<ProblemIllustration item={twoSum} input={'[2,7,11,15] → 9'} />);
    expect(publishedBrief.getByText('2 + 7 = 9 · [0, 1]')).toBeTruthy();
    publishedBrief.unmount();

    const longInput = [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 20, 50];
    const focused = render(
      <ProblemIllustration item={twoSum} input={{ nums: longInput, target: 70 }} />,
    );
    expect(
      Array.from(focused.container.querySelectorAll('.problem-depiction__value')).map(
        (node) => node.textContent,
      ),
    ).toEqual(['20', '50']);
    expect(
      Array.from(focused.container.querySelectorAll('.problem-depiction__index')).map(
        (node) => node.textContent,
      ),
    ).toEqual(['10', '11']);
    expect(focused.getByText('need 20')).toBeTruthy();
    focused.unmount();

    const sorted = render(
      <ProblemIllustration
        item={{ ...twoSum, id: 'two-sum-sorted', pluginId: 'two-sum-sorted' }}
        input={{ numbers: longInput, target: 70 }}
      />,
    );
    expect(
      Array.from(sorted.container.querySelectorAll('.problem-depiction__index')).map(
        (node) => node.textContent,
      ),
    ).toEqual(['11', '12']);
    expect(sorted.getByText('20 + 50 = 70')).toBeTruthy();
    sorted.unmount();

    const sortedBrief = render(
      <ProblemIllustration
        item={{ ...twoSum, id: 'two-sum-sorted', pluginId: 'two-sum-sorted' }}
        input={'[2,7,11,15] · t=9'}
      />,
    );
    expect(sortedBrief.getByText('2 + 7 = 9')).toBeTruthy();
    sortedBrief.unmount();

    const noPair = render(
      <ProblemIllustration item={twoSum} input={{ nums: [2, 7, 11, 15], target: 100 }} />,
    );
    expect(noPair.getByText('no pair reaches the target')).toBeTruthy();
    expect(noPair.container.querySelectorAll('.problem-depiction__cell--active')).toHaveLength(0);
    expect(noPair.getByText('no match')).toBeTruthy();
    noPair.unmount();
  });

  it('shows Jump Game reach across the full input without inventing a jump', () => {
    const jumpGame = {
      ...item,
      id: 'prep-arrays-jump-game',
      pluginId: 'prep-arrays-jump-game',
      title: 'Jump game',
      tags: ['array', 'greedy'],
    };
    const reachable = render(
      <ProblemIllustration item={jumpGame} input={{ nums: [2, 3, 1, 1, 4] }} />,
    );
    expect(reachable.getByText('last index is reachable')).toBeTruthy();
    expect(reachable.getByText('reach 4 / 4')).toBeTruthy();
    reachable.unmount();

    const stuck = render(<ProblemIllustration item={jumpGame} input={{ nums: [3, 2, 1, 0, 4] }} />);
    expect(stuck.getByText('stuck before last index')).toBeTruthy();
    expect(stuck.getByText('reach 3 / 4')).toBeTruthy();
    expect(stuck.container.querySelectorAll('.problem-depiction__cell--active')).toHaveLength(4);
    stuck.unmount();

    const zeroStart = render(<ProblemIllustration item={jumpGame} input={{ nums: [0, 2] }} />);
    expect(zeroStart.getByText('reach 0 / 1')).toBeTruthy();
    zeroStart.unmount();

    const longInput = render(
      <ProblemIllustration item={jumpGame} input={{ nums: Array(12).fill(1) }} />,
    );
    expect(longInput.getByText('last reachable · first 7 shown')).toBeTruthy();
    expect(longInput.getByText('reach 11 / 11')).toBeTruthy();
    longInput.unmount();

    for (const nums of [
      [1.5, 0],
      [2, -1, 0],
    ]) {
      const invalid = render(<ProblemIllustration item={jumpGame} input={{ nums }} />);
      expect(invalid.getByText('enter nonnegative integer jump lengths')).toBeTruthy();
      expect(invalid.container.querySelectorAll('.problem-depiction__value')).toHaveLength(0);
      invalid.unmount();
    }
  });

  it('finds the actual Next Permutation pivot and shows the resulting order', () => {
    const nextPermutation = {
      ...item,
      id: 'prep-arrays-next-permutation',
      pluginId: 'prep-arrays-next-permutation',
      title: 'Next permutation',
      tags: ['array'],
    };
    const cases = [
      { nums: [1, 2, 3], label: 'pivot i=1 · successor j=2', next: ['1', '3', '2'] },
      { nums: [2, 4, 3, 1], label: 'pivot i=0 · successor j=2', next: ['3', '1', '2', '4'] },
      {
        nums: [3, 2, 1],
        label: 'largest arrangement · wrap to ascending',
        next: ['1', '2', '3'],
      },
    ];
    for (const { nums, label, next } of cases) {
      const view = render(<ProblemIllustration item={nextPermutation} input={{ nums }} />);
      expect(view.getByText(label)).toBeTruthy();
      const output = view.container.querySelector('[data-array-row="next-permutation-output"]');
      expect(
        Array.from(output?.querySelectorAll('.problem-depiction__value') ?? []).map(
          (node) => node.textContent,
        ),
      ).toEqual(next);
      view.unmount();
    }

    const long = render(
      <ProblemIllustration
        item={nextPermutation}
        input={{ nums: [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 10] }}
      />,
    );
    expect(long.getByText('pivot i=8 · successor j=10')).toBeTruthy();
    expect(long.getByText('before · indices 4–10')).toBeTruthy();
    const output = long.container.querySelector('[data-array-row="next-permutation-output"]');
    expect(
      Array.from(output?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['5', '6', '7', '8', '10', '9', '11']);
    long.unmount();

    const empty = render(<ProblemIllustration item={nextPermutation} input={{ nums: [] }} />);
    expect(empty.getByText('enter a numeric permutation')).toBeTruthy();
    expect(empty.container.querySelectorAll('.problem-depiction__value')).toHaveLength(0);
    empty.unmount();
  });

  it('derives Task Scheduler intervals from the active task counts', () => {
    const scheduler = {
      ...item,
      id: 'prep-arrays-task-scheduler',
      pluginId: 'prep-arrays-task-scheduler',
      title: 'Task scheduler',
      tags: ['array', 'heap', 'math'],
    };
    const first = render(
      <ProblemIllustration
        item={scheduler}
        input={{ tasks: ['A', 'A', 'A', 'B', 'B', 'B'], n: 2 }}
      />,
    );
    const input = first.container.querySelector('[data-array-row="task-input"]');
    expect(
      Array.from(input?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['A', 'A', 'A', 'B', 'B', 'B']);
    expect(first.getByText('frame 8')).toBeTruthy();
    expect(first.getByText('answer 8')).toBeTruthy();
    expect(first.getByText('2 idle slots')).toBeTruthy();
    first.unmount();

    const filled = render(
      <ProblemIllustration
        item={scheduler}
        input={{ tasks: ['A', 'A', 'A', 'B', 'B', 'B', 'C', 'C', 'D', 'D'], n: 2 }}
      />,
    );
    expect(filled.getByText('input · first 7 shown')).toBeTruthy();
    expect(filled.getByText('frame 8')).toBeTruthy();
    expect(filled.getByText('answer 10')).toBeTruthy();
    expect(filled.getByText('no idle slots')).toBeTruthy();
    filled.unmount();

    const many = render(
      <ProblemIllustration
        item={scheduler}
        input={{ tasks: [...Array(11).fill('A'), 'B'], n: 1 }}
      />,
    );
    expect(many.getByText('n=1 · 12 tasks')).toBeTruthy();
    expect(many.getByText('frame 21')).toBeTruthy();
    expect(many.getByText('answer 21')).toBeTruthy();
    many.unmount();
  });

  it('uses the full height array for container area and trapped water', () => {
    const waterItem = {
      ...item,
      id: 'prep-arrays-trap-most-water',
      pluginId: 'prep-arrays-trap-most-water',
      title: 'Container with most water',
      tags: ['array'],
    };
    const container = render(
      <ProblemIllustration item={waterItem} input={{ height: [1, 8, 6, 2, 5, 4, 8, 3, 7] }} />,
    );
    expect(container.getByText('area 49')).toBeTruthy();
    expect(container.getByText('best two walls · 9 heights')).toBeTruthy();
    container.unmount();

    const latePair = render(
      <ProblemIllustration item={waterItem} input={{ height: [0, 0, 0, 0, 0, 0, 0, 8, 8] }} />,
    );
    expect(latePair.getByText('area 8')).toBeTruthy();
    latePair.unmount();

    const rainItem = {
      ...waterItem,
      id: 'prep-arrays-trap-rain-water',
      pluginId: 'prep-arrays-trap-rain-water',
      title: 'Trapping rain water',
    };
    const rain = render(
      <ProblemIllustration item={rainItem} input={{ height: [3, 0, 2, 0, 4] }} />,
    );
    expect(rain.getByText('water 7')).toBeTruthy();
    expect(rain.container.querySelectorAll('[data-trapped-water-index]')).toHaveLength(3);
    rain.unmount();

    const longRain = render(
      <ProblemIllustration
        item={rainItem}
        input={{ height: [0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1] }}
      />,
    );
    expect(longRain.getByText('water in dips · 12 heights')).toBeTruthy();
    expect(longRain.getByText('water 6')).toBeTruthy();
    longRain.unmount();
  });

  it('finds the best stock trade across the full price series', () => {
    const stockItem = {
      ...item,
      id: 'prep-arrays-max-profit-selling-stocks',
      pluginId: 'prep-arrays-max-profit-selling-stocks',
      title: 'Max profit selling stocks',
      tags: ['array'],
    };
    const first = render(
      <ProblemIllustration item={stockItem} input={{ prices: [7, 1, 5, 3, 6, 4] }} />,
    );
    expect(first.getByText('gain 5')).toBeTruthy();
    first.unmount();

    const lateTrade = render(
      <ProblemIllustration
        item={stockItem}
        input={{ prices: [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 11] }}
      />,
    );
    expect(lateTrade.getByText('best trade · 11 prices')).toBeTruthy();
    expect(lateTrade.getByText('gain 10')).toBeTruthy();
    lateTrade.unmount();

    const descending = render(
      <ProblemIllustration item={stockItem} input={{ prices: [7, 6, 4, 3, 1] }} />,
    );
    expect(descending.getByText('no profitable trade')).toBeTruthy();
    expect(descending.getByText('gain 0')).toBeTruthy();
    expect(descending.queryByText('buy')).toBeNull();
    expect(descending.queryByText('sell')).toBeNull();
    descending.unmount();
  });

  it('rotates by k modulo the full array length, including zero', () => {
    const rotateItem = {
      ...item,
      id: 'prep-arrays-rotate-array',
      pluginId: 'prep-arrays-rotate-array',
      title: 'Rotate array',
      tags: ['array'],
    };
    const cases = [
      { nums: [1, 2, 3, 4, 5, 6], k: 3, result: ['4', '5', '6', '1', '2', '3'] },
      { nums: [1, 2, 3, 4], k: 0, result: ['1', '2', '3', '4'] },
      { nums: [1, 2, 3, 4, 5], k: 7, result: ['4', '5', '1', '2', '3'] },
    ];
    for (const { nums, k, result } of cases) {
      const view = render(<ProblemIllustration item={rotateItem} input={{ nums, k }} />);
      const output = view.container.querySelector('[data-array-row="rotated-output"]');
      expect(
        Array.from(output?.querySelectorAll('.problem-depiction__value') ?? []).map(
          (node) => node.textContent,
        ),
      ).toEqual(result);
      view.unmount();
    }

    const long = render(
      <ProblemIllustration
        item={rotateItem}
        input={{ nums: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], k: 1 }}
      />,
    );
    expect(long.getByText('before · first 7 shown')).toBeTruthy();
    const output = long.container.querySelector('[data-array-row="rotated-output"]');
    expect(
      Array.from(output?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['12', '1', '2', '3', '4', '5', '6']);
    long.unmount();
  });

  it('finds the largest histogram rectangle beyond the visible prefix', () => {
    const histogram = {
      ...item,
      id: 'prep-arrays-max-rectangle-in-histogram',
      pluginId: 'prep-arrays-max-rectangle-in-histogram',
      title: 'Largest rectangle in histogram',
      tags: ['array', 'stack'],
    };
    const first = render(
      <ProblemIllustration item={histogram} input={{ heights: [2, 1, 5, 6, 2, 3] }} />,
    );
    expect(first.getByText('area 10')).toBeTruthy();
    first.unmount();

    const late = render(
      <ProblemIllustration item={histogram} input={{ heights: [...Array(11).fill(0), 6, 6] }} />,
    );
    expect(late.getByText('best rectangle · 13 bars')).toBeTruthy();
    expect(late.getByText('area 12')).toBeTruthy();
    late.unmount();
  });

  it('verifies a majority using every vote in the active input', () => {
    const majorityItem = {
      ...item,
      id: 'prep-arrays-find-majority-element',
      pluginId: 'prep-arrays-find-majority-element',
      title: 'Majority element',
      tags: ['array'],
    };
    const first = render(
      <ProblemIllustration item={majorityItem} input={{ nums: [2, 2, 1, 1, 1, 2, 2] }} />,
    );
    expect(first.getByText('majority 2')).toBeTruthy();
    expect(first.getByText('4/7 votes')).toBeTruthy();
    first.unmount();

    const lateMajority = render(
      <ProblemIllustration
        item={majorityItem}
        input={{ nums: [1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2] }}
      />,
    );
    expect(lateMajority.getByText('verify majority · first 7 shown')).toBeTruthy();
    expect(lateMajority.getByText('majority 2')).toBeTruthy();
    expect(lateMajority.getByText('7/12 votes')).toBeTruthy();
    lateMajority.unmount();

    const noMajority = render(
      <ProblemIllustration item={majorityItem} input={{ nums: [1, 2, 3, 1, 2] }} />,
    );
    expect(noMajority.getByText('no majority')).toBeTruthy();
    expect(noMajority.container.querySelectorAll('.problem-depiction__cell--active')).toHaveLength(
      0,
    );
    noMajority.unmount();
  });

  it('does not invent duplicate values and keeps late duplicate indices', () => {
    const duplicateMissing = {
      ...item,
      id: 'prep-arrays-find-duplicate-and-missing',
      pluginId: 'prep-arrays-find-duplicate-and-missing',
      title: 'Find duplicate and missing',
      tags: ['array'],
    };
    const late = render(
      <ProblemIllustration
        item={duplicateMissing}
        input={{ nums: [1, 2, 3, 4, 5, 6, 7, 8, 9, 9] }}
      />,
    );
    expect(late.getByText('duplicate 9')).toBeTruthy();
    expect(late.getByText('missing 10')).toBeTruthy();
    expect(
      Array.from(late.container.querySelectorAll('.problem-depiction__index')).map(
        (node) => node.textContent,
      ),
    ).toEqual(['8', '9']);
    late.unmount();

    const invalid = render(
      <ProblemIllustration item={duplicateMissing} input={{ nums: [1, 2, 3] }} />,
    );
    expect(invalid.getByText('input needs one duplicate and one missing')).toBeTruthy();
    expect(invalid.queryByText(/duplicate \d/)).toBeNull();
    invalid.unmount();

    const duplicateNumber = {
      ...duplicateMissing,
      id: 'prep-arrays-find-duplicate-number',
      pluginId: 'prep-arrays-find-duplicate-number',
      title: 'Find duplicate number',
    };
    const cycle = render(
      <ProblemIllustration
        item={duplicateNumber}
        input={{ nums: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 10] }}
      />,
    );
    expect(cycle.getByText('duplicate 10')).toBeTruthy();
    expect(
      Array.from(cycle.container.querySelectorAll('.problem-depiction__index')).map(
        (node) => node.textContent,
      ),
    ).toEqual(['9', '10']);
    cycle.unmount();
  });

  it('shows every sorted intersection match, including repeated and late values', () => {
    const intersection = {
      ...item,
      id: 'prep-arrays-find-intersection-of-two-sorted',
      pluginId: 'prep-arrays-find-intersection-of-two-sorted',
      title: 'Intersection of two sorted arrays',
      tags: ['array'],
    };
    const cases = [
      { a: [1, 2, 4, 5, 6], b: [2, 3, 5, 7], result: ['2', '5'] },
      { a: [1, 2, 2, 4], b: [2, 2, 3], result: ['2', '2'] },
      { a: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], b: [11, 12], result: ['11', '12'] },
    ];
    for (const { a, b, result } of cases) {
      const view = render(<ProblemIllustration item={intersection} input={{ a, b }} />);
      const output = view.container.querySelector('[data-array-row="intersection-output"]');
      expect(
        Array.from(output?.querySelectorAll('.problem-depiction__value') ?? []).map(
          (node) => node.textContent,
        ),
      ).toEqual(result);
      view.unmount();
    }

    const disjoint = render(
      <ProblemIllustration item={intersection} input={{ a: [1, 3], b: [2, 4] }} />,
    );
    expect(disjoint.getByText('no common values')).toBeTruthy();
    disjoint.unmount();
  });

  it('merges full sorted arrays and labels a shortened output as a tail', () => {
    const mergeItem = {
      ...item,
      id: 'prep-arrays-merge-two-sorted-arrays',
      pluginId: 'prep-arrays-merge-two-sorted-arrays',
      title: 'Merge two sorted arrays',
      tags: ['array'],
    };
    const long = render(
      <ProblemIllustration
        item={mergeItem}
        input={{ nums1: [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 0, 0], m: 9, nums2: [10, 11, 12], n: 3 }}
      />,
    );
    expect(long.getByText('merged · last 7 of 12')).toBeTruthy();
    const output = long.container.querySelector('[data-array-row="merge-output"]');
    expect(
      Array.from(output?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['6', '7', '8', '9', '10', '11', '12']);
    long.unmount();

    const emptyFirst = render(
      <ProblemIllustration item={mergeItem} input={{ nums1: [0, 0], m: 0, nums2: [1, 2], n: 2 }} />,
    );
    const emptyOutput = emptyFirst.container.querySelector('[data-array-row="merge-output"]');
    expect(
      Array.from(emptyOutput?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['1', '2']);
    emptyFirst.unmount();
  });

  it('shows exact move-zero, unique-prefix, and reverse results from full inputs', () => {
    const moveItem = {
      ...item,
      id: 'prep-arrays-move-all-zeros-to-end',
      pluginId: 'prep-arrays-move-all-zeros-to-end',
      title: 'Move all zeros to end',
      tags: ['array'],
    };
    const move = render(<ProblemIllustration item={moveItem} input={{ nums: [0, 1, 0, 3, 12] }} />);
    const moved = move.container.querySelector('[data-array-row="compacted-output"]');
    expect(
      Array.from(moved?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['1', '3', '12', '0', '0']);
    move.unmount();

    const longMove = render(
      <ProblemIllustration item={moveItem} input={{ nums: [0, 0, 0, 0, 0, 0, 0, 0, 1, 2] }} />,
    );
    expect(longMove.getByText('after · first 7 shown')).toBeTruthy();
    const longMoved = longMove.container.querySelector('[data-array-row="compacted-output"]');
    expect(
      Array.from(longMoved?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['1', '2', '0', '0', '0', '0', '0']);
    longMove.unmount();

    const dedupeItem = {
      ...moveItem,
      id: 'prep-arrays-remove-duplicates-in-place',
      pluginId: 'prep-arrays-remove-duplicates-in-place',
      title: 'Remove duplicates in place',
    };
    const dedupe = render(
      <ProblemIllustration
        item={dedupeItem}
        input={{ nums: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6] }}
      />,
    );
    expect(dedupe.getByText('unique prefix · k=6')).toBeTruthy();
    const unique = dedupe.container.querySelector('[data-array-row="compacted-output"]');
    expect(
      Array.from(unique?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['1', '2', '3', '4', '5', '6']);
    dedupe.unmount();

    const reverseItem = {
      ...moveItem,
      id: 'prep-arrays-reverse-array',
      pluginId: 'prep-arrays-reverse-array',
      title: 'Reverse array',
    };
    const reverse = render(
      <ProblemIllustration
        item={reverseItem}
        input={{ nums: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }}
      />,
    );
    expect(reverse.getByText('after · first 7 shown')).toBeTruthy();
    const reversed = reverse.container.querySelector('[data-array-row="reverse-output"]');
    expect(
      Array.from(reversed?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['12', '11', '10', '9', '8', '7', '6']);
    reverse.unmount();
  });

  it('renders every specialized array visual branch', () => {
    const scenes = [
      ['two-sum-sorted', ['array', 'two-pointers'], 'two-sum-pointers'],
      ['max-subarray-sum-k', ['array', 'sliding-window'], 'window'],
      ['bubble-sort', ['array', 'sorting'], 'bubble-sort'],
      ['selection-sort', ['array', 'sorting'], 'selection-sort'],
      ['insertion-sort', ['array', 'sorting'], 'insertion-sort'],
      ['merge-sort', ['array', 'sorting'], 'merge-sort'],
      ['quick-sort', ['array', 'sorting'], 'quick-sort'],
      ['prep-arrays-find-duplicate-and-missing', ['array'], 'duplicate-missing'],
      ['prep-arrays-find-duplicate-number', ['array'], 'duplicate-cycle'],
      ['prep-arrays-find-intersection-of-two-sorted', ['array'], 'intersection'],
      ['prep-arrays-find-majority-element', ['array'], 'majority-vote'],
      ['prep-arrays-jump-game', ['array'], 'jump-reach'],
      ['prep-arrays-max-product-of-subarray', ['array'], 'max-product'],
      ['prep-arrays-max-profit-selling-stocks', ['array'], 'stock-profit'],
      ['prep-arrays-max-rectangle-in-histogram', ['array', 'stack'], 'histogram'],
      ['prep-arrays-max-sum-of-subarray-size-k', ['array'], 'window'],
      ['prep-arrays-merge-two-sorted-arrays', ['array'], 'merge-arrays'],
      ['prep-arrays-move-all-zeros-to-end', ['array'], 'move-zeros'],
      ['prep-arrays-next-permutation', ['array'], 'next-permutation'],
      ['prep-arrays-remove-duplicates-in-place', ['array'], 'dedupe'],
      ['prep-arrays-reverse-array', ['array'], 'reverse'],
      ['prep-arrays-rotate-array', ['array'], 'rotate'],
      ['prep-arrays-self-exclude-product', ['array'], 'prefix-suffix'],
      ['prep-arrays-task-scheduler', ['array', 'heap', 'math'], 'task-schedule'],
      ['prep-arrays-trap-most-water', ['array'], 'container-water'],
      ['prep-arrays-trap-rain-water', ['array'], 'rain-water'],
      ['prep-arrays-two-sum', ['array', 'hash-map'], 'two-sum-map'],
    ] as const;

    for (const [id, tags, visual] of scenes) {
      const { container, unmount } = render(
        <ProblemIllustration
          item={{ ...item, id, pluginId: id, title: id.replaceAll('-', ' '), tags: [...tags] }}
          input={{ nums: [1, 2, 2, 4, 5], target: 4, k: 2 }}
        />,
      );

      expect(container.querySelector(`[data-array-visual="${visual}"]`), id).toBeTruthy();
      unmount();
    }
  });

  it('keeps static input annotations and array-specific output semantics intact', () => {
    const duplicate = render(
      <ProblemIllustration
        item={{
          ...item,
          id: 'prep-arrays-find-duplicate-and-missing',
          pluginId: 'prep-arrays-find-duplicate-and-missing',
          title: 'Find duplicate and missing',
          tags: ['array'],
        }}
        input="[1, 2, 2, 4] → dup 2, missing 3"
      />,
    );
    expect(duplicate.getByText('duplicate 2')).toBeTruthy();
    expect(duplicate.getByText('missing 3')).toBeTruthy();
    duplicate.unmount();

    const merge = render(
      <ProblemIllustration
        item={{
          ...item,
          id: 'prep-arrays-merge-two-sorted-arrays',
          pluginId: 'prep-arrays-merge-two-sorted-arrays',
          title: 'Merge two sorted arrays',
          tags: ['array'],
        }}
        input={{ nums1: [1, 3, 5, 0, 0, 0], m: 3, nums2: [2, 4, 6], n: 3 }}
      />,
    );
    const mergeOutput = merge.container.querySelector('[data-array-row="merge-output"]');
    expect(
      Array.from(mergeOutput?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['1', '2', '3', '4', '5', '6']);
    merge.unmount();

    const dedupe = render(
      <ProblemIllustration
        item={{
          ...item,
          id: 'prep-arrays-remove-duplicates-in-place',
          pluginId: 'prep-arrays-remove-duplicates-in-place',
          title: 'Remove duplicates in place',
          tags: ['array'],
        }}
        input={{ nums: [1, 1, 2, 2, 3] }}
      />,
    );
    const compacted = dedupe.container.querySelector('[data-array-row="compacted-output"]');
    expect(
      Array.from(compacted?.querySelectorAll('.problem-depiction__value') ?? []).map(
        (node) => node.textContent,
      ),
    ).toEqual(['1', '2', '3']);
    expect(dedupe.getByText('unique prefix · k=3')).toBeTruthy();
    dedupe.unmount();

    const stock = render(
      <ProblemIllustration
        item={{
          ...item,
          id: 'prep-arrays-max-profit-selling-stocks',
          pluginId: 'prep-arrays-max-profit-selling-stocks',
          title: 'Max profit selling stocks',
          tags: ['array'],
        }}
        input={{ prices: [3, 2, 6, 5, 0, 3] }}
      />,
    );
    expect(stock.getByText('gain 4')).toBeTruthy();
    stock.unmount();
  });

  it('renders three teaching hints for every visual family', () => {
    const families = [
      {
        id: 'grid',
        tags: ['grid'],
        input: {
          grid: [
            [1, 0],
            [0, 1],
          ],
        },
      },
      { id: 'window', tags: ['sliding-window'], input: { nums: [1, 2, 3], k: 2 } },
      { id: 'pointers', tags: ['two-pointers'], input: { nums: [1, 2, 3] } },
      { id: 'search', tags: ['binary-search'], input: { nums: [1, 2, 3], target: 2 } },
      { id: 'array', tags: ['array'], input: { nums: [1, 2, 3] } },
      { id: 'string', tags: ['string'], input: { s: 'abc' } },
      { id: 'list', tags: ['linked-list'], input: { list: [1, 2, 3] } },
      { id: 'tree', tags: ['tree'], input: { values: [1, 2, 3] } },
      { id: 'heap', tags: ['heap'], input: { values: [1, 2, 3] } },
      {
        id: 'graph',
        tags: ['graph'],
        input: {
          edges: [
            [0, 1],
            [1, 2],
          ],
        },
      },
      {
        id: 'intervals',
        tags: ['intervals'],
        input: {
          intervals: [
            [1, 4],
            [3, 6],
          ],
        },
      },
      { id: 'stack', tags: ['stack'], input: { values: [1, 2, 3] } },
      { id: 'queue', tags: ['queue'], input: { values: [1, 2, 3] } },
      { id: 'dp', tags: ['dp'], input: { values: [1, 2, 3] } },
      { id: 'backtrack', tags: ['backtracking'], input: { values: [1, 2, 3] } },
      { id: 'generic', tags: [], input: { limit: 3 } },
    ];

    for (const family of families) {
      const familyItem = {
        ...item,
        id: family.id,
        pluginId: family.id,
        title: family.id,
        tags: family.tags,
      } as Item;
      const { container, unmount } = render(
        <ProblemIllustration item={familyItem} input={family.input} />,
      );

      expect(container.querySelectorAll('.problem-depiction__hint')).toHaveLength(3);
      expect(container.querySelectorAll('.problem-depiction__hint-text')).toHaveLength(3);
      unmount();
    }
  });
});

describe('parentheses problem illustrations', () => {
  const rowText = (container: HTMLElement, row: string) =>
    Array.from(container.querySelectorAll(`[data-array-row="${row}"] .problem-depiction__value`))
      .map((node) => node.textContent)
      .join('');

  it('marks only unmatched brackets and rebuilds the minimum-remove result', () => {
    const removeItem = {
      ...item,
      id: 'prep-strings-minimum-remove-to-make-valid-parentheses',
      pluginId: 'prep-strings-minimum-remove-to-make-valid-parentheses',
      title: 'Minimum Remove to Make Valid Parentheses',
      tags: ['string', 'stack'],
    } as Item;
    const example = render(<ProblemIllustration item={removeItem} input={{ s: 'a)b(c)d' }} />);
    expect(rowText(example.container, 'parentheses-input')).toBe('a)b(c)d');
    expect(rowText(example.container, 'parentheses-result')).toBe('ab(c)d');
    expect(example.getByText('1 removed')).toBeTruthy();
    expect(
      example.container
        .querySelector('[data-array-row="parentheses-input"] .problem-depiction__cell--active')
        ?.parentElement?.querySelector('.problem-depiction__value')?.textContent,
    ).toBe(')');
    example.unmount();

    const bothKinds = render(<ProblemIllustration item={removeItem} input={{ s: 'x(y))z(' }} />);
    expect(rowText(bothKinds.container, 'parentheses-result')).toBe('x(y)z');
    expect(bothKinds.getByText('2 removed')).toBeTruthy();
    bothKinds.unmount();

    const missing = render(<ProblemIllustration item={removeItem} input={{}} />);
    expect(missing.getByText('enter string s')).toBeTruthy();
    expect(missing.container.querySelectorAll('.problem-depiction__value')).toHaveLength(0);
    missing.unmount();
  });

  it('shows a valid completion while keeping the minimum-add answer numeric', () => {
    const addItem = {
      ...item,
      id: 'prep-strings-minimum-add-to-make-parentheses-valid',
      pluginId: 'prep-strings-minimum-add-to-make-parentheses-valid',
      title: 'Minimum Add to Make Parentheses Valid',
      tags: ['string'],
    } as Item;
    const orphanClose = render(<ProblemIllustration item={addItem} input={{ s: '())' }} />);
    expect(rowText(orphanClose.container, 'parentheses-input')).toBe('())');
    expect(rowText(orphanClose.container, 'parentheses-completion')).toBe('()()');
    expect(orphanClose.getByText('1 to add')).toBeTruthy();
    expect(orphanClose.getByText('one completion')).toBeTruthy();
    orphanClose.unmount();

    const leftoverOpens = render(<ProblemIllustration item={addItem} input={{ s: '(((' }} />);
    expect(rowText(leftoverOpens.container, 'parentheses-completion')).toBe('((()))');
    expect(leftoverOpens.getByText('3 to add')).toBeTruthy();
    leftoverOpens.unmount();

    const empty = render(<ProblemIllustration item={addItem} input={{ s: '' }} />);
    expect(empty.getByText('0 to add')).toBeTruthy();
    expect(empty.container.querySelectorAll('.problem-depiction__value')).toHaveLength(0);
    empty.unmount();
  });
});

describe('Word Wrap illustration', () => {
  const wordWrapItem = {
    ...item,
    id: 'prep-strings-word-wrap',
    pluginId: 'prep-strings-word-wrap',
    title: 'Word Wrap',
    tags: ['string', 'dp'],
  } as Item;

  it('shows the cheaper line breaks for the width-six counterexample', () => {
    const { container, getByText } = render(
      <ProblemIllustration item={wordWrapItem} input={'["aaa","bb","cc","ddddd"] w=6'} />,
    );
    expect(
      Array.from(
        container.querySelectorAll('[data-array-row="word-wrap-input"] .problem-depiction__value'),
      ).map((node) => node.textContent),
    ).toEqual(['aaa', 'bb', 'cc', 'ddddd']);
    expect(getByText('cost 10')).toBeTruthy();
    expect(getByText('1. aaa')).toBeTruthy();
    expect(getByText('3² = 9')).toBeTruthy();
    expect(getByText('2. bb cc')).toBeTruthy();
    expect(getByText('1² = 1')).toBeTruthy();
    expect(getByText('3. ddddd')).toBeTruthy();
    expect(getByText('last free · 0')).toBeTruthy();
  });

  it('leaves the final line free and reports an overlong word', () => {
    const free = render(
      <ProblemIllustration
        item={wordWrapItem}
        input={{ words: ['a', 'b', 'c', 'd'], maxWidth: 5 }}
      />,
    );
    expect(free.getByText('cost 0')).toBeTruthy();
    expect(free.getByText('1. a b c')).toBeTruthy();
    expect(free.getByText('2. d')).toBeTruthy();
    free.unmount();

    const impossible = render(
      <ProblemIllustration item={wordWrapItem} input={{ words: ['toolong'], maxWidth: 3 }} />,
    );
    expect(impossible.getByText('no layout')).toBeTruthy();
    expect(impossible.getByText('no layout · toolong exceeds width 3')).toBeTruthy();
    impossible.unmount();
  });
});

describe('Word Break illustration', () => {
  const wordBreakItem = {
    ...item,
    id: 'prep-strings-word-break',
    pluginId: 'prep-strings-word-break',
    title: 'Word break',
    tags: ['string', 'dp'],
  } as Item;

  it('shows the active dictionary split and reachable final cut', () => {
    const { container, getByText, unmount } = render(
      <ProblemIllustration
        item={wordBreakItem}
        input={{ s: 'rainbow', wordDict: ['rain', 'bow'] }}
      />,
    );
    const input = Array.from(
      container.querySelectorAll('[data-array-row="word-break-input"] .problem-depiction__value'),
    )
      .map((node) => node.textContent)
      .join('');
    expect(input).toBe('rainbow');
    expect(getByText('dict: rain · bow')).toBeTruthy();
    expect(getByText('dp[7] = true')).toBeTruthy();
    expect(getByText('rain | bow')).toBeTruthy();
    expect(
      Array.from(
        container.querySelectorAll(
          '[data-array-row="word-break-input"] .problem-depiction__cell--active',
        ),
      )
        .map((cell) => cell.parentElement?.querySelector('.problem-depiction__value')?.textContent)
        .join(''),
    ).toBe('bow');
    unmount();
  });

  it('distinguishes an unreachable suffix, repeated words, and missing dictionary input', () => {
    const blocked = render(
      <ProblemIllustration
        item={wordBreakItem}
        input={{ s: 'catsandog', wordDict: ['cats', 'dog', 'sand', 'and', 'cat'] }}
      />,
    );
    expect(blocked.getByText('dp[9] = false')).toBeTruthy();
    expect(blocked.getByText('furthest reachable cut 7 of 9')).toBeTruthy();
    blocked.unmount();

    const reused = render(
      <ProblemIllustration item={wordBreakItem} input={{ s: 'aaaa', wordDict: ['aa'] }} />,
    );
    expect(reused.getByText('aa | aa')).toBeTruthy();
    reused.unmount();

    const long = render(
      <ProblemIllustration item={wordBreakItem} input={{ s: 'a'.repeat(500), wordDict: ['a'] }} />,
    );
    expect(long.getByText('dp[500] = true')).toBeTruthy();
    expect(long.getByText('s · indices 493–499')).toBeTruthy();
    long.unmount();

    const missing = render(<ProblemIllustration item={wordBreakItem} input={{ s: 'rainbow' }} />);
    expect(missing.getByText('enter wordDict')).toBeTruthy();
    expect(missing.container.querySelectorAll('.problem-depiction__value')).toHaveLength(0);
    missing.unmount();
  });
});
