// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { reviewSolution } from '@/lib/codeanalysis';
import {
  clearProblemConfidence,
  getProblemConfidenceMap,
} from '@/store/persistence/problemConfidence';
import { SolutionReviewCard } from './SolutionReviewCard';
import { SubmissionDiffView } from '../submissions/SubmissionDiffView';

const NESTED_GO = `func twoSum(nums []int, target int) []int {
\tfor i := 0; i < len(nums); i++ {
\t\tfor j := i + 1; j < len(nums); j++ {
\t\t\tif nums[i]+nums[j] == target {
\t\t\t\treturn []int{i, j}
\t\t\t}
\t\t}
\t}
\treturn nil
}`;

const OPTIMAL_GO = `func twoSum(nums []int, target int) []int {
\tseen := make(map[int]int)
\tfor i, v := range nums {
\t\tif j, ok := seen[target-v]; ok {
\t\t\treturn []int{j, i}
\t\t}
\t\tseen[v] = i
\t}
\treturn nil
}`;

describe('Milestone 4 solution review and submission diff features', () => {
  beforeEach(() => {
    localStorage.clear();
    clearProblemConfidence('two-sum');
  });

  it('estimates auxiliary space, generates aloud defense script, and flags suboptimal code to revisit', () => {
    const review = reviewSolution({
      code: NESTED_GO,
      language: 'go',
      targetTime: 'O(n)',
      reference: OPTIMAL_GO,
    });

    expect(review.spaceComplexity).toBeTruthy();

    render(<SolutionReviewCard review={review} runPassed itemId="two-sum" />);

    expect(screen.getByText('Estimated space')).toBeTruthy();
    expect(screen.getByTestId('solution-defense-script')).toBeTruthy();
    expect(screen.getByTestId('solution-optimize-nudge')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Flag to optimize/i }));
    expect(getProblemConfidenceMap()['two-sum']?.level).toBe('revisit');
  });

  it('renders line-by-line diff stats between brute-force and optimal submissions', () => {
    render(
      <SubmissionDiffView
        baseLabel="Brute Force"
        targetLabel="Optimal Hash Map"
        baseCode={NESTED_GO}
        targetCode={OPTIMAL_GO}
      />,
    );

    const diff = screen.getByTestId('submission-diff-view');
    expect(diff.textContent).toContain('Brute Force → Optimal Hash Map');
    expect(diff.textContent).toContain('make(map[int]int)');
  });
});
