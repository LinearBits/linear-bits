import { describe, expect, it } from 'vitest';
import {
  hasDuplicateQuizChoiceHeadlines,
  isCodeHeadline,
  isComplexityHeadline,
  parseQuizChoiceLabel,
  quizLabelIssues,
} from './quizChoiceFormat';

describe('parseQuizChoiceLabel', () => {
  it('splits headline and detail on em dash', () => {
    expect(parseQuizChoiceLabel('O(n!) — branching narrows each deeper row')).toEqual({
      headline: 'O(n!)',
      detail: 'branching narrows each deeper row',
    });
  });

  it('does not split formulas with spaced minus', () => {
    expect(parseQuizChoiceLabel('(i - 1) / 2')).toEqual({ headline: '(i - 1) / 2' });
  });

  it('splits when detail follows formula headline', () => {
    expect(parseQuizChoiceLabel('(i - 1) / 2 — parent index formula')).toEqual({
      headline: '(i - 1) / 2',
      detail: 'parent index formula',
    });
  });
});

describe('hasDuplicateQuizChoiceHeadlines', () => {
  it('detects choices whose em-dash headlines collide before reveal', () => {
    expect(
      hasDuplicateQuizChoiceHeadlines([
        'No — each factory call creates a fresh total for its own add',
        'Yes — nonlocal makes total global',
        'Yes — closures share captured names by default',
        'Only if both are called on the same line',
      ]),
    ).toBe(true);
  });

  it('returns false when all headlines are distinct (including case-sensitive answers)', () => {
    expect(
      hasDuplicateQuizChoiceHeadlines([
        'package main — declares an executable package',
        'import "fmt" — imports formatting helpers',
      ]),
    ).toBe(false);
    expect(hasDuplicateQuizChoiceHeadlines(['ready=true', 'ready=True', 'ready=1'])).toBe(false);
  });
});

describe('isComplexityHeadline', () => {
  it('detects Big-O', () => {
    expect(isComplexityHeadline('O(n log n)')).toBe(true);
    expect(isComplexityHeadline('Backtracking')).toBe(false);
    expect(isComplexityHeadline('O(max(m, n))')).toBe(true);
    expect(isComplexityHeadline('O(k · C(n, k))')).toBe(true);
    expect(isComplexityHeadline('O(n) then O(1)')).toBe(false);
    expect(isComplexityHeadline('O()')).toBe(false);
  });
});

describe('isCodeHeadline', () => {
  it('detects code-like headlines', () => {
    expect(isCodeHeadline('left++')).toBe(true);
    expect(isCodeHeadline('O(n)')).toBe(false);
  });
});

describe('quizLabelIssues', () => {
  it('accepts headline — detail labels', () => {
    expect(quizLabelIssues('O(n!) — branching narrows each deeper row')).toBeNull();
  });

  it('accepts a plain-sentence label with no detail clause', () => {
    expect(quizLabelIssues('O(n) time, O(1) space')).toBeNull();
    expect(quizLabelIssues('The product is 14, from the last entries 2×7')).toBeNull();
  });

  it('still caps length and rejects truncation without a detail clause', () => {
    expect(quizLabelIssues('x'.repeat(73))?.reason).toMatch(/exceeds 72/);
    expect(quizLabelIssues('Sort the inpu… then scan')?.reason).toMatch(/truncat/);
  });

  it('rejects generic filler and comma-split headlines', () => {
    expect(quizLabelIssues('Backtracking — plausible distractor')?.reason).toMatch(/generic/);
    expect(quizLabelIssues('n=0 and n=1 have — the same answer')?.reason).toMatch(/comma-split/);
    expect(quizLabelIssues('Greedy pick — wrong approach here')?.reason).toMatch(/generic/);
    expect(quizLabelIssues('To visit nodes in, — lexicographic order')?.reason).toMatch(
      /comma-split/,
    );
    expect(quizLabelIssues('`adj[pre]` appends `course`… — edge to prerequisite')?.reason).toMatch(
      /truncated/,
    );
  });
});
