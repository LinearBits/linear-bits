// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readOverlayParam } from '@/lib/navigation/overlayRoute';
import { ProblemScratchButton } from './ProblemScratchButton';
import {
  closeQuickScratch,
  getQuickScratchState,
  isQuickScratchOpen,
  resetQuickScratchForTests,
} from '@/store/learn/quickScratchStore';
import { useQuickScratchUrlSync } from '@/surfaces/learning/learn/scratch/drawer/useQuickScratchUrlSync';

const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
}));

const savePlan = vi.hoisted(() => ({ locked: false, prompt: () => {}, planName: 'Pro' }));
vi.mock('@/surfaces/learning/learn/premium/featurePlanAccess', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/surfaces/learning/learn/premium/featurePlanAccess')>()),
  useFeaturePlanPrompt: () => savePlan,
}));

function QuickScratchUrlSync() {
  useQuickScratchUrlSync();
  return null;
}

describe('ProblemScratchButton', () => {
  beforeEach(() => {
    resetQuickScratchForTests();
    window.history.replaceState(null, '', '/learn/studio?item=two-sum');
  });

  afterEach(() => {
    cleanup();
    flags.off.clear();
    savePlan.locked = false;
    savePlan.prompt = () => {};
  });

  it('opens the pad on every plan: scratch saves in this browser without Pro', () => {
    savePlan.locked = true;
    const prompt = vi.fn();
    savePlan.prompt = prompt;
    render(<ProblemScratchButton itemId="two-sum" itemTitle="Two Sum" />);
    const button = screen.getByRole('button', { name: /Open Scratchpad for Two Sum/i });
    expect(button.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(button);
    expect(prompt).not.toHaveBeenCalled();
    expect(isQuickScratchOpen()).toBe(true);
  });

  it('draws no lock for a plan that keeps notes', () => {
    render(<ProblemScratchButton itemId="two-sum" itemTitle="Two Sum" />);
    expect(document.querySelector('[data-pro-lock]')).toBeNull();
  });

  it('renders nothing while the scratch flag is off', () => {
    flags.off.add('scratch');
    const { container } = render(<ProblemScratchButton itemId="two-sum" itemTitle="Two Sum" />);
    expect(container.innerHTML).toBe('');
  });

  it('renders the scratch button with problem context', () => {
    render(<ProblemScratchButton itemId="two-sum" itemTitle="Two Sum" />);
    const button = screen.getByRole('button', { name: /Open Scratchpad for Two Sum/i });
    expect(button).toBeTruthy();
  });

  it('opens quick scratch drawer when clicked', () => {
    render(<ProblemScratchButton itemId="two-sum" itemTitle="Two Sum" />);
    const button = screen.getByRole('button', { name: /Open Scratchpad for Two Sum/i });
    fireEvent.click(button);

    expect(isQuickScratchOpen()).toBe(true);
    const state = getQuickScratchState();
    expect(state.problemId).toBe('two-sum');
    expect(state.problemTitle).toBe('Two Sum');
  });

  it('puts the drawer it opens in the URL, and closing takes it back out', () => {
    render(
      <>
        <QuickScratchUrlSync />
        <ProblemScratchButton itemId="two-sum" itemTitle="Two Sum" />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Open Scratchpad for Two Sum/i }));
    expect(readOverlayParam('scratch')).not.toBeNull();
    expect(new URLSearchParams(location.search).get('item')).toBe('two-sum');

    act(() => closeQuickScratch());
    expect(location.search).toBe('?item=two-sum');
  });
});
