// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetProblemTagsForTests } from '@/store/persistence/problemTags';
import { ProblemTagsEditor } from './ProblemTagsEditor';

// problemMarks.test.tsx covers the provider-LESS render (link hidden); this
// file mocks the workspace to pin the positive path and the self-link guard.
const enterScratch = vi.fn();
const nav = { route: 'workspace' as string, enterScratch };
vi.mock('@/store/workspace', () => ({
  useOptionalWorkspaceNavigation: () => nav,
}));

const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
}));

afterEach(() => {
  cleanup();
  flags.off.clear();
  localStorage.clear();
  resetProblemTagsForTests();
  enterScratch.mockClear();
  nav.route = 'workspace';
});

describe('ProblemTagsEditor → My Scratch pointer', () => {
  it('links the mark moment to the pad on problem surfaces', () => {
    render(<ProblemTagsEditor itemId="two-sum-sorted" />);
    fireEvent.click(screen.getByRole('button', { name: /collected in my scratch/i }));
    expect(enterScratch).toHaveBeenCalledOnce();
  });

  it('drops the pointer while the scratch flag is off', () => {
    flags.off.add('scratch');
    render(<ProblemTagsEditor itemId="two-sum-sorted" />);
    expect(screen.queryByRole('button', { name: /collected in my scratch/i })).toBeNull();
  });

  it('never links to itself from the scratch page', () => {
    nav.route = 'scratch';
    render(<ProblemTagsEditor itemId="two-sum-sorted" />);
    expect(screen.queryByRole('button', { name: /collected in my scratch/i })).toBeNull();
  });
});
