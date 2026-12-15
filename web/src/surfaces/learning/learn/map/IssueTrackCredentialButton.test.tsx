/** @vitest-environment happy-dom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IssueTrackCredentialButton } from './IssueTrackCredentialButton';

const mocks = vi.hoisted(() => ({
  issue: vi.fn(async () => ({ ok: true, status: 200, data: { publicSlug: 'slug-1' } })),
  evidence: undefined as unknown,
  access: {
    canMark: true,
    pending: false,
    planUnresolved: false,
    requireAccount: vi.fn(() => true),
  },
}));

const flagsOff = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});
vi.mock('@linearbits/shared/api/credentialsApi', () => ({
  issueTrackCredential: mocks.issue,
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => mocks.access,
}));
vi.mock('@/shell/auth', () => ({ useAuthOptional: () => ({ isAnonymous: false }) }));
vi.mock('@/platform/api/query/accountQuery', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useAccountQuery: () => ({ data: mocks.evidence, refetch: vi.fn() }),
}));
vi.mock('@/content/catalogStore', () => ({
  useLiveCatalog: () => ({
    getItem: (id: string) => (id === 'two-sum' ? { title: 'Two Sum' } : undefined),
  }),
}));
vi.mock('@linearbits/design/components', () => ({
  Tooltip: ({ children }: { children: ReactNode }) => children,
}));

describe('IssueTrackCredentialButton', () => {
  beforeEach(() => {
    mocks.issue.mockClear();
    mocks.evidence = undefined;
    mocks.access.canMark = true;
    mocks.access.pending = false;
    mocks.access.planUnresolved = false;
    mocks.access.requireAccount.mockReset().mockReturnValue(true);
    flagsOff.clear();
  });

  it('offers the course credential only while credentials are switched on', () => {
    const on = render(<IssueTrackCredentialButton courseId="algorithms" cleared />);
    expect(screen.getByRole('button', { name: 'Get course credential' })).toBeTruthy();
    on.unmount();

    flagsOff.add('credentials');
    const { container } = render(<IssueTrackCredentialButton courseId="algorithms" cleared />);
    expect(container.innerHTML).toBe('');
  });

  it('says which items the server does not count yet instead of offering the credential', () => {
    mocks.evidence = {
      courseId: 'arrays',
      complete: false,
      items: [
        {
          itemId: 'intro',
          kind: 'reading',
          contentVersion: 'v1',
          complete: true,
          reason: 'read',
          assisted: false,
        },
        {
          itemId: 'two-sum',
          kind: 'problem',
          contentVersion: 'v2',
          complete: false,
          reason: 'needs_verified_run_or_recall',
          assisted: false,
        },
      ],
    };
    render(<IssueTrackCredentialButton courseId="arrays" cleared />);

    const status = screen.getByRole('status');
    expect(status.textContent).toContain('1 item to finish');
    expect(status.getAttribute('aria-label')).toContain(
      'Two Sum: needs a verified run or a Recall Dojo pass',
    );
    expect(screen.queryByRole('button', { name: /Get course credential/ })).toBeNull();
  });

  it('issues for a Pro member', async () => {
    render(<IssueTrackCredentialButton courseId="algorithms" cleared />);
    const button = screen.getByRole('button', { name: 'Get course credential' });
    expect(button.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(button);
    await waitFor(() => expect(mocks.issue).toHaveBeenCalledWith({ subjectId: 'algorithms' }));
    expect(await screen.findByRole('button', { name: 'Copy verify link' })).toBeTruthy();
  });

  it('opens the Pro prompt instead of issuing for a Free member', () => {
    mocks.access.canMark = false;
    mocks.access.requireAccount.mockReturnValue(false);
    render(<IssueTrackCredentialButton courseId="algorithms" cleared />);
    const button = screen.getByRole('button', { name: 'Get course credential (locked)' });
    // The credential keeps its own badge icon and carries the corner lock.
    expect(button.querySelector('svg.lucide-badge-check')).toBeTruthy();
    expect(button.querySelector('[data-pro-lock="lock"]')).toBeTruthy();
    expect((button as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(button);
    expect(mocks.access.requireAccount).toHaveBeenCalledTimes(1);
    expect(mocks.issue).not.toHaveBeenCalled();
  });

  it('holds the lock back while the plan is unresolved', () => {
    mocks.access.canMark = false;
    mocks.access.planUnresolved = true;
    render(<IssueTrackCredentialButton courseId="algorithms" cleared />);
    const button = screen.getByRole('button', { name: 'Get course credential' });
    expect(button.querySelector('[data-pro-lock]')).toBeNull();
  });
});
