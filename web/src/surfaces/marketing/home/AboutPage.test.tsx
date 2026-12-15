/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AboutPage } from './AboutPage';

const goHome = vi.fn();
const enterBrowse = vi.fn();
const enterLearn = vi.fn();
const enterPricing = vi.fn();
const mockAuth = vi.hoisted(() => ({
  configured: true,
  loading: false,
  authUnavailable: false,
  isAnonymous: true,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => mockAuth,
}));

vi.mock('@/store/workspace', () => {
  // Built per call: the mock factory is hoisted above the mocks it closes over.
  const workspace = () => ({ goHome, enterBrowse, enterLearn, enterPricing });
  return {
    useWorkspace: workspace,
    useWorkspaceNavigation: workspace,
    useWorkspaceChrome: workspace,
    useWorkspaceAppearance: workspace,
  };
});

const appHeader = vi.fn();

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: (config: unknown) => appHeader(config),
  AppHeaderActions: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe('AboutPage', () => {
  beforeEach(() => {
    mockAuth.configured = true;
    mockAuth.loading = false;
    mockAuth.authUnavailable = false;
    mockAuth.isAnonymous = true;
    goHome.mockClear();
    enterBrowse.mockClear();
    enterLearn.mockClear();
    enterPricing.mockClear();
  });

  it('shows the company profile and wires the global header back to home', () => {
    render(<AboutPage />);

    expect(screen.getByRole('region', { name: 'LinearBits company profile' })).toBeTruthy();

    expect(appHeader).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'About', backLabel: 'Back to home' }),
    );
    const { onBack } = appHeader.mock.calls[0]?.[0] ?? {};
    onBack?.();
    expect(goHome).toHaveBeenCalledOnce();
  });

  it('sends guests to the library from the Learn resource link', () => {
    render(<AboutPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore LinearBits' }));
    expect(enterBrowse).toHaveBeenCalledOnce();
    expect(enterBrowse).toHaveBeenCalledWith();
    expect(enterLearn).not.toHaveBeenCalled();
  });

  it('opens My Learning from the Learn resource link once signed in', () => {
    mockAuth.isAnonymous = false;
    render(<AboutPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Explore LinearBits' }));
    expect(enterLearn).toHaveBeenCalledOnce();
    expect(enterBrowse).not.toHaveBeenCalled();
  });

  it('sends Compare Free and Pro to pricing, not the prep-plan hub', () => {
    render(<AboutPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Compare Free and Pro' }));
    expect(enterPricing).toHaveBeenCalledOnce();
  });
});
