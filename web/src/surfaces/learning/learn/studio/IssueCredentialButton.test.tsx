/** @vitest-environment happy-dom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { IssueCredentialButton } from './IssueCredentialButton';

const mocks = vi.hoisted(() => ({
  issue: vi.fn(async () => ({ ok: true, status: 200, data: { publicSlug: 'slug-1' } })),
  access: { canMark: true, pending: false, requireAccount: vi.fn(() => true) },
  stat: { runPassed: true, runPassedVersion: '3' } as {
    runPassed: boolean;
    runPassedVersion?: string;
  },
}));

const flagsOff = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});
vi.mock('@linearbits/shared/api/credentialsApi', () => ({
  issueProblemCredential: mocks.issue,
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => mocks.access,
}));
vi.mock('@/shell/auth', () => ({ useAuthOptional: () => ({ isAnonymous: false }) }));
vi.mock('@/store/study', () => ({
  useProgressPort: () => ({ statFor: () => mocks.stat }),
}));
vi.mock('@linearbits/design/components', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => children,
}));

const item = { id: 'two-sum', kind: 'problem', contentVersion: '3' } as Item;

describe('IssueCredentialButton', () => {
  beforeEach(() => {
    mocks.issue.mockClear();
    mocks.access.canMark = true;
    mocks.access.pending = false;
    mocks.access.requireAccount.mockReset().mockReturnValue(true);
    mocks.stat = { runPassed: true, runPassedVersion: '3' };
    flagsOff.clear();
  });

  // The server issues on current-version evidence only, so a pass recorded
  // before the problem's content changed would be a click that always 409s.
  it('withholds the credential when the run passed on an older content version', () => {
    mocks.stat = { runPassed: true, runPassedVersion: '2' };
    const { container } = render(<IssueCredentialButton item={item} />);
    expect(container.innerHTML).toBe('');
    expect(mocks.issue).not.toHaveBeenCalled();
  });

  it('offers the credential only while credentials are switched on', () => {
    const on = render(<IssueCredentialButton item={item} />);
    expect(screen.getByRole('button', { name: /Get credential/ })).toBeTruthy();
    on.unmount();

    flagsOff.add('credentials');
    const { container } = render(<IssueCredentialButton item={item} />);
    expect(container.innerHTML).toBe('');
  });

  it('issues for a Pro member', async () => {
    render(<IssueCredentialButton item={item} />);
    const button = screen.getByRole('button', { name: /Get credential/ });
    expect(button.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(button);
    await waitFor(() =>
      expect(mocks.issue).toHaveBeenCalledWith({ subjectId: 'two-sum', contentVersion: '3' }),
    );
    expect(await screen.findByRole('button', { name: 'Copy verify link' })).toBeTruthy();
  });

  it('opens the Pro prompt instead of issuing for a Free member', () => {
    mocks.access.canMark = false;
    mocks.access.requireAccount.mockReturnValue(false);
    render(<IssueCredentialButton item={item} />);
    const button = screen.getByRole('button', { name: /Get credential.*\(locked\)$/ });
    // The credential keeps its own badge icon and carries the corner lock.
    expect(button.querySelector('svg.lucide-badge-check')).toBeTruthy();
    expect(button.querySelector('[data-pro-lock="lock"]')).toBeTruthy();
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    expect(mocks.access.requireAccount).toHaveBeenCalledTimes(1);
    expect(mocks.issue).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Get credential/ })).toBeTruthy();
  });

  it('holds the lock back while the plan is still resolving', () => {
    mocks.access.canMark = false;
    mocks.access.pending = true;
    render(<IssueCredentialButton item={item} />);
    const button = screen.getByRole('button', { name: /Get credential/ });
    expect(button.querySelector('[data-pro-lock]')).toBeNull();
  });
});
