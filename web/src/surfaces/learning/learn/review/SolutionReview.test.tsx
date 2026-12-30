/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

const mocks = vi.hoisted(() => ({
  codeDraftsSnapshot: vi.fn(),
  useProblemStat: vi.fn(),
}));

vi.mock('@/store/persistence/codeDrafts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/persistence/codeDrafts')>()),
  codeDraftsSnapshot: mocks.codeDraftsSnapshot,
}));

vi.mock('@/store/persistence/progress', async () => {
  const actual = await vi.importActual<typeof import('@/store/persistence/progress')>(
    '@/store/persistence/progress',
  );
  return { ...actual, useProblemStat: mocks.useProblemStat };
});

import { reviewSolution } from '@/lib/codeanalysis';
import { SolutionReviewCard } from './SolutionReviewCard';
import { SolutionReviewSection } from './SolutionReviewSection';
import { isOwnWork, latestRunDraft } from './solutionReviewSource';

const NESTED = `func twoSum(nums []int, target int) []int {
	for i := 0; i < len(nums); i++ {
		for j := i + 1; j < len(nums); j++ {
			if nums[i]+nums[j] == target {
				return []int{i, j}
			}
		}
	}
	return nil
}`;

const REFERENCE = `func twoSum(nums []int, target int) []int {
	seen := make(map[int]int)
	for i, v := range nums {
		if j, ok := seen[target-v]; ok {
			return []int{j, i}
		}
		seen[v] = i
	}
	return nil
}`;

const PY_HASH = `def two_sum(nums, target):
    seen = {}
    for i, v in enumerate(nums):
        if target - v in seen:
            return [seen[target - v], i]
        seen[v] = i
    return []`;

function draftBlob(itemId: string, code: string, updatedAt = 10) {
  return { drafts: { [itemId]: { 'run:variant-0': { code, updatedAt } } } };
}

/** A buffer filed the way the Run Studio files it: `run:<language>:<method>`. */
function languageDraftBlob(itemId: string, methodKey: string, code: string) {
  return { drafts: { [itemId]: { [`run:${methodKey}`]: { code, updatedAt: 4 } } } };
}

describe('latestRunDraft', () => {
  beforeEach(() => vi.clearAllMocks());

  it('picks the most recently edited Run Studio buffer', () => {
    mocks.codeDraftsSnapshot.mockReturnValue({
      drafts: {
        'two-sum': {
          'run:variant-0': { code: 'older', updatedAt: 5 },
          'run:variant-1': { code: 'newer', updatedAt: 9 },
          go: { code: 'a recall draft, not a solution', updatedAt: 99 },
        },
      },
    });
    expect(latestRunDraft('two-sum')?.code).toBe('newer');
  });

  it('returns nothing when the learner has no buffer for the problem', () => {
    mocks.codeDraftsSnapshot.mockReturnValue({ drafts: {} });
    expect(latestRunDraft('two-sum')).toBeNull();
  });

  it('reads current Run Studio draft rows and skips recall-attempt metadata', () => {
    mocks.codeDraftsSnapshot.mockReturnValue({
      drafts: {
        'two-sum': {
          'run:go:brute': { code: 'legacy', updatedAt: 9 },
          'run-recall:go:brute': { code: NESTED, updatedAt: 10 },
          'run-recall-attempt:go:brute': { code: '{"started":true}', updatedAt: 11 },
        },
      },
    });
    expect(latestRunDraft('two-sum')).toMatchObject({ code: NESTED, language: 'go' });
  });

  it('does not resurrect the legacy buffer when the current method was cleared', () => {
    mocks.codeDraftsSnapshot.mockReturnValue({
      drafts: {
        'two-sum': {
          'run:go:brute': { code: NESTED, updatedAt: 9 },
          'run-recall:go:brute': { code: '', updatedAt: 10 },
        },
      },
    });
    expect(latestRunDraft('two-sum')).toBeNull();
  });

  it('treats the untouched reference as not the learner own work', () => {
    expect(isOwnWork(REFERENCE, REFERENCE)).toBe(false);
    expect(isOwnWork(`${REFERENCE}\n\n`, REFERENCE)).toBe(false);
    expect(isOwnWork(NESTED, REFERENCE)).toBe(true);
  });

  it('preserves indentation and spaces inside string literals when comparing source', () => {
    expect(isOwnWork('if flag:\n    log()\nreturn 0', 'if flag:\n    log()\n    return 0')).toBe(
      true,
    );
    expect(isOwnWork('return "a b"', 'return "a  b"')).toBe(true);
  });
});

describe('SolutionReviewCard', () => {
  it('names the estimate as an estimate and never as a measurement', () => {
    const review = reviewSolution({
      code: NESTED,
      language: 'go',
      targetTime: 'O(n)',
      reference: REFERENCE,
      referenceApproachLabel: 'Hash map',
    });
    render(<SolutionReviewCard review={review} runPassed />);

    expect(screen.getByText('O(n²)')).toBeTruthy();
    expect(screen.getByText(/Structural estimate/)).toBeTruthy();
    expect(screen.getByText('The estimate grows faster than the target.')).toBeTruthy();
    expect(screen.getByText('Hash map')).toBeTruthy();
    expect(screen.getByText(/Different from yours/)).toBeTruthy();
    expect(screen.getByText(/Line 4/)).toBeTruthy();
  });

  it('explains why it produced no estimate instead of showing a number', () => {
    const review = reviewSolution({
      code: `def fib(n):
    return fib(n - 1) + fib(n - 2)`,
      language: 'python',
    });
    render(<SolutionReviewCard review={review} runPassed />);

    expect(screen.getByText('Not estimated')).toBeTruthy();
    expect(screen.getByText(/recurses/)).toBeTruthy();
  });

  it('renders an empty note list as a real answer rather than filler', () => {
    const review = reviewSolution({ code: REFERENCE, language: 'go' });
    render(<SolutionReviewCard review={review} runPassed />);

    expect(screen.getByText(/Nothing specific stood out/)).toBeTruthy();
    expect(screen.queryByText(/consider edge cases/i)).toBeNull();
  });

  it('will not claim two approaches are the same family when it cannot classify one', () => {
    const review = reviewSolution({
      code: NESTED,
      language: 'go',
      reference: 'package main\n',
    });
    render(<SolutionReviewCard review={review} runPassed />);
    expect(screen.queryByText(/same family as yours/)).toBeNull();
    expect(screen.queryByText('Not classified')).toBeNull();
  });

  it('says the suite has not confirmed the solution when it has not', () => {
    const review = reviewSolution({ code: NESTED, language: 'go' });
    const { rerender } = render(<SolutionReviewCard review={review} runPassed={false} />);
    expect(screen.getByText(/Run the full test suite/)).toBeTruthy();

    rerender(<SolutionReviewCard review={review} runPassed />);
    expect(screen.queryByText(/Run the full test suite/)).toBeNull();
  });
});

describe('SolutionReviewSection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useProblemStat.mockReturnValue({
      attempts: 0,
      correct: 0,
      streak: 0,
      bestStreak: 0,
      mastered: false,
    });
  });

  it('reviews the learner buffer once they have written their own code', () => {
    mocks.codeDraftsSnapshot.mockReturnValue(draftBlob('two-sum', NESTED));
    render(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        targetTime="O(n)"
      />,
    );
    expect(screen.getByText('Solution review')).toBeTruthy();
    expect(screen.getByText('O(n²)')).toBeTruthy();
  });

  it('uses the accepted source once the suite passes', () => {
    mocks.codeDraftsSnapshot.mockReturnValue(draftBlob('two-sum', NESTED));
    const { rerender } = render(
      <SolutionReviewSection itemId="two-sum" reference={REFERENCE} language="go" />,
    );
    expect(screen.getByText(/Run the full test suite/)).toBeTruthy();

    rerender(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        verifiedCode={NESTED}
      />,
    );
    expect(screen.queryByText(/Run the full test suite/)).toBeNull();
  });

  it('stops vouching for the run once a re-read pulls in code the suite never saw', () => {
    // The host's claim is about the buffer that was on screen when the suite
    // passed. "Re-read my code" reads whatever is in the editor now, and the
    // note being suppressed is exactly the one that applies to unrun edits.
    mocks.codeDraftsSnapshot.mockReturnValue(draftBlob('two-sum', NESTED));
    render(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        verifiedCode={NESTED}
      />,
    );
    expect(screen.queryByText(/Run the full test suite/)).toBeNull();

    mocks.codeDraftsSnapshot.mockReturnValue(
      draftBlob('two-sum', `${NESTED}\n\n// tidied up after the run`, 20),
    );
    fireEvent.click(screen.getByText('Re-read my code'));
    expect(screen.getByText(/Run the full test suite/)).toBeTruthy();
    fireEvent.click(screen.getByText('Review accepted code'));
    expect(screen.getByText('This source passed the full test suite.')).toBeTruthy();
    expect(screen.queryByText('Review accepted code')).toBeNull();
  });

  it('still asks to run the draft when a different solution to the problem passed before', () => {
    mocks.useProblemStat.mockReturnValue({
      attempts: 1,
      correct: 1,
      streak: 1,
      bestStreak: 1,
      mastered: true,
      runPassed: true,
      runPassedVersion: 'v1',
    });
    mocks.codeDraftsSnapshot.mockReturnValue(draftBlob('two-sum', NESTED));
    render(<SolutionReviewSection itemId="two-sum" reference={REFERENCE} language="go" />);
    expect(screen.getByText(/Run the full test suite/)).toBeTruthy();
  });

  it('reviews the exact accepted source even if another buffer was edited more recently', () => {
    mocks.codeDraftsSnapshot.mockReturnValue(
      languageDraftBlob('two-sum', 'python:hash-map', PY_HASH),
    );
    render(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        verifiedCode={NESTED}
      />,
    );
    expect(screen.getByText('O(n²)')).toBeTruthy();
    expect(screen.queryByText(/Run the full test suite/)).toBeNull();
  });

  it('re-reads edits from the accepted method even when another buffer is newer', () => {
    mocks.codeDraftsSnapshot.mockReturnValue({
      drafts: {
        'two-sum': {
          'run:go:brute-force': { code: `${NESTED}\n// edited draft`, updatedAt: 10 },
          'run:python:hash-map': { code: PY_HASH, updatedAt: 20 },
        },
      },
    });
    render(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        verifiedCode={NESTED}
        readCurrentDraft={() => `${NESTED}\n// edited draft`}
      />,
    );
    fireEvent.click(screen.getByText('Re-read my code'));
    expect(screen.getByText('O(n²)')).toBeTruthy();
    expect(screen.getByText(/Run the full test suite/)).toBeTruthy();
  });

  it('vouches for the buffer when it is exactly the source the suite graded', () => {
    mocks.codeDraftsSnapshot.mockReturnValue(draftBlob('two-sum', NESTED));
    render(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        verifiedCode={NESTED}
      />,
    );
    expect(screen.queryByText(/Run the full test suite/)).toBeNull();
  });

  it('keeps vouching for the run when a re-read finds the same code', () => {
    mocks.codeDraftsSnapshot.mockReturnValue(draftBlob('two-sum', NESTED));
    render(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        verifiedCode={NESTED}
      />,
    );
    fireEvent.click(screen.getByText('Re-read my code'));
    expect(screen.queryByText(/Run the full test suite/)).toBeNull();
  });

  it('renders nothing when the buffer still holds the reference solution', () => {
    mocks.codeDraftsSnapshot.mockReturnValue(draftBlob('two-sum', REFERENCE));
    const { container } = render(
      <SolutionReviewSection itemId="two-sum" reference={REFERENCE} language="go" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('renders nothing offline for a problem the learner has never opened', () => {
    mocks.codeDraftsSnapshot.mockReturnValue({ drafts: {} });
    const { container } = render(
      <SolutionReviewSection itemId="two-sum" reference={REFERENCE} language="go" />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('reads the buffer in its own language, not the language of the problem reference', () => {
    mocks.codeDraftsSnapshot.mockReturnValue(
      languageDraftBlob('two-sum', 'python:hash-map', PY_HASH),
    );
    render(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        targetTime="O(n)"
      />,
    );
    // Read with Go's brace nesting this Python has no blocks at all and reports a
    // confident "O(1)" — the exact kind of wrong number this must never publish.
    expect(screen.queryByText('O(1)')).toBeNull();
    expect(screen.getAllByText('O(n)').length).toBe(2);
  });

  it('will not review an untouched reference port just because it is another language', () => {
    mocks.codeDraftsSnapshot.mockReturnValue(
      languageDraftBlob('two-sum', 'python:hash-map', PY_HASH),
    );
    const { container } = render(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        alternateReferences={[{ text: PY_HASH, lang: 'python' }]}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('will not review an untouched alternate method written in the primary language', () => {
    mocks.codeDraftsSnapshot.mockReturnValue(
      languageDraftBlob('two-sum', 'go:brute-force', NESTED),
    );
    const { container } = render(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        alternateReferences={[{ text: NESTED, lang: 'go' }]}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('does not offer a reference comparison for a draft in an unsupported reference language', () => {
    mocks.codeDraftsSnapshot.mockReturnValue(
      languageDraftBlob('two-sum', 'python:hash-map', PY_HASH),
    );
    render(
      <SolutionReviewSection
        itemId="two-sum"
        reference={REFERENCE}
        language="go"
        referenceApproachLabel="Go hash map"
      />,
    );
    expect(screen.getByText('Solution review')).toBeTruthy();
    expect(screen.queryByText('Reference approach')).toBeNull();
  });
});
