/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';

const { mockList, mockEnterCalendly } = vi.hoisted(() => ({
  mockList: vi.fn(),
  mockEnterCalendly: vi.fn(),
}));

vi.mock('@/platform/api/calendlyApi', () => ({ listEventTypes: mockList }));

const auth = vi.hoisted(() => ({
  userId: 'user-1' as string | null,
  isAnonymous: false,
  loading: false,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => auth,
}));

vi.mock('@/store/workspace', () => {
  const workspace = { enterCalendly: mockEnterCalendly };
  return {
    useWorkspace: () => workspace,
    useWorkspaceNavigation: () => workspace,
    useWorkspaceChrome: () => workspace,
    useWorkspaceAppearance: () => workspace,
  };
});

import { ProfileSchedulingSection } from './ProfileSchedulingSection';

function eventType(over: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'et1',
    ownerProfileId: 'o1',
    publicToken: 'tok123',
    linkEnabled: true,
    status: 'active',
    title: 'Intro call',
    description: '',
    durationMinutes: 30,
    bufferBeforeMin: 0,
    bufferAfterMin: 0,
    minNoticeMin: 240,
    maxAdvanceDays: 60,
    timezone: 'UTC',
    location: '',
    color: '',
    kind: 'meeting',
    jobId: '',
    applicationId: '',
    jobTitle: '',
    jobCompany: '',
    createdAt: '',
    updatedAt: '',
    ...over,
  };
}

describe('ProfileSchedulingSection', () => {
  beforeEach(() => {
    auth.userId = 'user-1';
    auth.isAnonymous = false;
    auth.loading = false;
    vi.clearAllMocks();
    publishAccountSession({ id: 'user-1', anonymous: false });
  });

  afterEach(() => {
    resetAccountSessionForTests();
  });

  it('shows the empty state with a setup CTA when there are no links', async () => {
    mockList.mockResolvedValue([]);
    render(<ProfileSchedulingSection />);
    expect(await screen.findByText('No booking links yet.')).toBeTruthy();
    expect(screen.getByText('Set up scheduling')).toBeTruthy();
  });

  it('shows a load failure instead of a false empty state', async () => {
    mockList.mockResolvedValue(null);
    render(<ProfileSchedulingSection />);
    expect(await screen.findByText('Couldn’t load booking links.')).toBeTruthy();
    expect(screen.queryByText('No booking links yet.')).toBeNull();
  });

  it('lists a shareable booking link with its public URL', async () => {
    mockList.mockResolvedValue([eventType()]);
    render(<ProfileSchedulingSection />);
    expect(await screen.findByText('Intro call')).toBeTruthy();
    // Duration + the real /book/{token} URL are surfaced for copying.
    expect(screen.getByText(/30 min/)).toBeTruthy();
    expect(screen.getByText(/\/book\/tok123/)).toBeTruthy();
    expect(screen.getByText('Manage scheduling')).toBeTruthy();
  });

  it('flags interview-kind links and hides disabled ones', async () => {
    mockList.mockResolvedValue([
      eventType({ id: 'et1', title: 'Screen', kind: 'interview' }),
      eventType({ id: 'et2', title: 'Hidden one', linkEnabled: false }),
    ]);
    render(<ProfileSchedulingSection />);
    expect(await screen.findByText('Screen')).toBeTruthy();
    expect(screen.getByText('Interview')).toBeTruthy();
    // A link with linkEnabled=false is not shareable, so it must not appear.
    await waitFor(() => expect(screen.queryByText('Hidden one')).toBeNull());
  });

  it('does not list event types when there is no account', async () => {
    auth.userId = null;
    auth.isAnonymous = true;
    render(<ProfileSchedulingSection />);
    expect(await screen.findByText('Sign in free to see your booking links.')).toBeTruthy();
    expect(mockList).not.toHaveBeenCalled();
    expect(screen.queryByText('No booking links yet.')).toBeNull();
  });

  it('does not list event types for a guest session', async () => {
    auth.userId = 'guest-1';
    auth.isAnonymous = true;
    render(<ProfileSchedulingSection />);
    expect(await screen.findByText('Sign in free to see your booking links.')).toBeTruthy();
    expect(mockList).not.toHaveBeenCalled();
  });

  it('re-reads the links when another account signs in under the page', async () => {
    mockList.mockResolvedValueOnce([eventType({ title: 'First account call' })]);
    const view = render(<ProfileSchedulingSection />);
    expect(await screen.findByText('First account call')).toBeTruthy();

    mockList.mockResolvedValueOnce([eventType({ id: 'et9', title: 'Second account call' })]);
    auth.userId = 'user-2';
    act(() => publishAccountSession({ id: 'user-2', anonymous: false }));
    view.rerender(<ProfileSchedulingSection />);
    expect(await screen.findByText('Second account call')).toBeTruthy();
    expect(screen.queryByText('First account call')).toBeNull();
    expect(mockList).toHaveBeenCalledTimes(2);
  });
});
