/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ProblemBookFooter } from './ProblemBookFooter';

const enterMobile = vi.fn();
let isMobile = true;
let mobileEnabled = true;

vi.mock('@/platform/config/useSiteConfigFeatures', () => ({
  useFeatureFlag: () => mobileEnabled,
}));

vi.mock('@/store/workspace', () => {
  // Built per call: the mock factory is hoisted above the mocks it closes over.
  const workspace = () => ({
    activeItemId: 'two-sum',
    openProblem: vi.fn(),
    isMobile,
    enterMobile,
  });
  return {
    useWorkspace: workspace,
    useWorkspaceNavigation: workspace,
    useWorkspaceChrome: workspace,
    useWorkspaceAppearance: workspace,
    useWorkspaceIsMobile: () => isMobile,
  };
});

vi.mock('@/surfaces/learning/learn/mobile/mobileSession', () => ({
  loadMobileSession: () => null,
}));

describe('ProblemBookFooter', () => {
  afterEach(() => {
    cleanup();
    enterMobile.mockClear();
    isMobile = true;
    mobileEnabled = true;
  });

  it('omits the footer on desktop', () => {
    isMobile = false;

    const { container } = render(<ProblemBookFooter />);
    expect(container.querySelector('.problem-book-footer')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Go to Run' })).toBeNull();
  });

  it('hosts Swipe mode return on the book footer lead', () => {
    const { container } = render(<ProblemBookFooter />);

    expect(container.querySelector('.problem-book-footer')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Go to Run' })).toBeNull();
    const swipe = screen.getByRole('button', { name: 'Swipe mode — return to swipe practice' });
    expect(swipe.className).toContain('problem-book-footer__swipe');
    fireEvent.click(swipe);
    expect(enterMobile).toHaveBeenCalled();
  });

  it('omits the mobile entry point while the mobile feature is off', () => {
    mobileEnabled = false;

    const { container } = render(<ProblemBookFooter />);
    expect(container.querySelector('.problem-book-footer')).toBeNull();
    expect(screen.queryByRole('button', { name: /Swipe mode/ })).toBeNull();
  });
});
