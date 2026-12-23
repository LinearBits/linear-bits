/**
 * @vitest-environment happy-dom
 */
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { removeCoachingShare, saveCoachingShare } from '@/platform/api/coachingApi';
import { CoachingSharingSection } from './CoachingSharingSection';

const getEligibleEducators = vi.hoisted(() => vi.fn());
const getCoachingShares = vi.hoisted(() => vi.fn());

const auth = vi.hoisted(() => ({
  userId: 'user-1' as string | null,
  isAnonymous: false,
  loading: false,
  identityEpoch: 1,
}));

const personalization = vi.hoisted(() => ({
  canMark: true,
  needsSignIn: false,
  pending: false,
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({
    ...personalization,
    hideForGuest: false,
    requireAccount: () => true,
  }),
}));
vi.mock('@/surfaces/learning/learn/premium/PremiumFeatureUpsell', () => ({
  PremiumFeatureUpsell: ({ title }: { title: string }) => <p>{title}</p>,
}));
vi.mock('@/platform/api/coachingApi', () => ({
  getEligibleEducators: (...args: unknown[]) => getEligibleEducators(...args),
  getCoachingShares: (...args: unknown[]) => getCoachingShares(...args),
  removeCoachingShare: vi.fn(),
  saveCoachingShare: vi.fn(),
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => auth,
}));

describe('CoachingSharingSection', () => {
  beforeEach(() => {
    auth.userId = 'user-1';
    auth.isAnonymous = false;
    auth.loading = false;
    auth.identityEpoch = 1;
    getEligibleEducators.mockReset();
    getCoachingShares.mockReset();
    vi.mocked(saveCoachingShare).mockReset();
  });

  it('shows a signed-in Free account the Pro prompt instead of an unavailable error', async () => {
    personalization.canMark = false;
    getCoachingShares.mockResolvedValue([]);
    render(<CoachingSharingSection />);
    expect(screen.getByText('Share your learning with a coach with Pro')).toBeTruthy();
    await waitFor(() => expect(getCoachingShares).toHaveBeenCalledTimes(1));
    expect(getEligibleEducators).not.toHaveBeenCalled();
    expect(screen.queryByText('Coaches who can still see your learning')).toBeNull();
    personalization.canMark = true;
  });

  it('lets a Free account revoke a share it granted while on Pro', async () => {
    personalization.canMark = false;
    getCoachingShares.mockResolvedValue([
      { educatorId: 'coach-1', educatorName: 'Coach One', scopes: ['progress'] },
    ]);
    vi.mocked(removeCoachingShare).mockResolvedValue({ ok: true } as never);
    render(<CoachingSharingSection />);
    expect(await screen.findByText('Coach One')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Revoke all access/ }));
    await waitFor(() => expect(removeCoachingShare).toHaveBeenCalledWith('coach-1'));
    await waitFor(() => expect(screen.queryByText('Coach One')).toBeNull());
    personalization.canMark = true;
  });

  it('tells a Free account its coach access could not be verified and retries', async () => {
    personalization.canMark = false;
    getCoachingShares
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce([
        { educatorId: 'coach-1', educatorName: 'Coach One', scopes: ['notes'] },
      ]);
    render(<CoachingSharingSection />);

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Sharing settings could not be verified',
    );
    fireEvent.click(screen.getByRole('button', { name: /Retry/ }));

    expect(await screen.findByText('Coach One')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    personalization.canMark = true;
  });

  it('loads coaches once an account is present', async () => {
    getEligibleEducators.mockResolvedValue([]);
    getCoachingShares.mockResolvedValue([]);
    render(<CoachingSharingSection />);
    expect(await screen.findByText(/No eligible coaches are available/i)).toBeTruthy();
    expect(getEligibleEducators).toHaveBeenCalledTimes(1);
    expect(getCoachingShares).toHaveBeenCalledTimes(1);
  });

  it('does not fetch sharing settings when there is no account', async () => {
    auth.userId = null;
    auth.isAnonymous = true;
    render(<CoachingSharingSection />);
    expect(
      await screen.findByText(/Sign in free to manage who can see your learning evidence/i),
    ).toBeTruthy();
    expect(getEligibleEducators).not.toHaveBeenCalled();
    expect(getCoachingShares).not.toHaveBeenCalled();
  });

  it('renders orphan grants so a dropped coach can still be revoked', async () => {
    getEligibleEducators.mockResolvedValue([]);
    getCoachingShares.mockResolvedValue([
      {
        educatorId: 'coach-gone',
        educatorName: 'Ms. Rivera',
        scopes: ['progress'],
      },
    ]);
    render(<CoachingSharingSection />);
    expect(await screen.findByText('Ms. Rivera')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Revoke all access/i })).toBeTruthy();
    expect(screen.queryByText(/No eligible coaches are available/i)).toBeNull();
  });

  it('reports a failed coach list instead of claiming no coaches are eligible', async () => {
    getEligibleEducators.mockResolvedValue(null);
    getCoachingShares.mockResolvedValue([]);
    render(<CoachingSharingSection />);

    expect(await screen.findByText(/Eligible coaches could not be loaded/i)).toBeTruthy();
    expect(screen.queryByText(/No eligible coaches are available/i)).toBeNull();
  });

  it('lets a learner grant assignment and coaching-note access explicitly', async () => {
    getEligibleEducators.mockResolvedValue([{ id: 'coach-1', displayName: 'Coach One' }]);
    getCoachingShares.mockResolvedValue([]);
    vi.mocked(saveCoachingShare).mockResolvedValue({
      ok: true,
      data: { educatorId: 'coach-1', scopes: ['assignments', 'notes'] },
    } as Awaited<ReturnType<typeof saveCoachingShare>>);
    render(<CoachingSharingSection />);

    await screen.findByText('Coach One');
    fireEvent.click(screen.getByRole('checkbox', { name: /Assignments/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Coaching notes/ }));
    const coach = screen.getByRole('article', { name: 'Coach One' });
    expect(within(coach).getByText(/2 of \d+ selected/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Share selected access' }));

    await waitFor(() =>
      expect(saveCoachingShare).toHaveBeenCalledWith('coach-1', ['assignments', 'notes']),
    );
  });

  it("keeps another coach's unsaved choices when one coach is saved", async () => {
    getEligibleEducators.mockResolvedValue([
      { id: 'coach-1', displayName: 'Coach One' },
      { id: 'coach-2', displayName: 'Coach Two' },
    ]);
    getCoachingShares
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ educatorId: 'coach-1', scopes: ['progress'] }]);
    vi.mocked(saveCoachingShare).mockResolvedValue({
      ok: true,
      data: { educatorId: 'coach-1', scopes: ['progress'] },
    } as Awaited<ReturnType<typeof saveCoachingShare>>);
    render(<CoachingSharingSection />);

    await screen.findByText('Coach Two');
    const [, coachTwoReviews] = screen.getAllByRole('checkbox', { name: /Reviews/ });
    fireEvent.click(screen.getAllByRole('checkbox', { name: /Progress/ })[0]!);
    fireEvent.click(coachTwoReviews!);
    fireEvent.click(screen.getAllByRole('button', { name: 'Share selected access' })[0]!);

    await waitFor(() => expect(getCoachingShares).toHaveBeenCalledTimes(2));
    await screen.findByRole('button', { name: /Revoke all access/i });
    const reviews = screen.getAllByRole('checkbox', { name: /Reviews/ }) as HTMLInputElement[];
    expect(reviews[1]!.checked).toBe(true);
  });

  it('recovers another coach draft after a saved share cannot be refreshed', async () => {
    getEligibleEducators.mockResolvedValue([
      { id: 'coach-1', displayName: 'Coach One' },
      { id: 'coach-2', displayName: 'Coach Two' },
    ]);
    getCoachingShares
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce([
        { educatorId: 'coach-1', educatorName: 'Coach One', scopes: ['assignments'] },
      ]);
    vi.mocked(saveCoachingShare).mockResolvedValue({
      ok: true,
      data: { educatorId: 'coach-1', scopes: ['assignments'] },
    } as Awaited<ReturnType<typeof saveCoachingShare>>);

    render(<CoachingSharingSection />);
    const first = (await screen.findByText('Coach One')).closest('article')!;
    const second = screen.getByText('Coach Two').closest('article')!;
    fireEvent.click(within(first).getByRole('checkbox', { name: /Assignments/ }));
    fireEvent.click(within(second).getByRole('checkbox', { name: /Assignments/ }));
    fireEvent.click(within(first).getByRole('button', { name: 'Share selected access' }));

    expect(await screen.findByText(/Existing coach access may still be active/i)).toBeTruthy();
    expect(screen.queryByText('Coach One')).toBeNull();
    expect(screen.queryByText('Coach Two')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    const recoveredSecond = (await screen.findByText('Coach Two')).closest('article')!;
    expect(
      (within(recoveredSecond).getByRole('checkbox', { name: /Assignments/ }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(
      (
        within(recoveredSecond).getByRole('button', {
          name: 'Share selected access',
        }) as HTMLButtonElement
      ).disabled,
    ).toBe(false);
  });

  it('hides the previous account coaches and reloads when the account changes', async () => {
    getEligibleEducators
      .mockResolvedValueOnce([{ id: 'coach-1', displayName: 'Coach One' }])
      .mockResolvedValueOnce([{ id: 'coach-2', displayName: 'Coach Two' }]);
    getCoachingShares.mockResolvedValue([]);

    const view = render(<CoachingSharingSection />);
    expect(await screen.findByText('Coach One')).toBeTruthy();

    auth.userId = 'user-2';
    view.rerender(<CoachingSharingSection />);

    expect(screen.queryByText('Coach One')).toBeNull();
    expect(await screen.findByText('Coach Two')).toBeTruthy();
    expect(getEligibleEducators).toHaveBeenCalledTimes(2);
    expect(getCoachingShares).toHaveBeenCalledTimes(2);
  });

  it('reloads coaches when the same account receives a replacement session', async () => {
    getEligibleEducators
      .mockResolvedValueOnce([{ id: 'coach-1', displayName: 'Coach One' }])
      .mockResolvedValueOnce([{ id: 'coach-2', displayName: 'Coach Two' }]);
    getCoachingShares.mockResolvedValue([]);

    const view = render(<CoachingSharingSection />);
    expect(await screen.findByText('Coach One')).toBeTruthy();

    auth.identityEpoch = 2;
    view.rerender(<CoachingSharingSection />);

    expect(screen.queryByText('Coach One')).toBeNull();
    expect(await screen.findByText('Coach Two')).toBeTruthy();
    expect(getEligibleEducators).toHaveBeenCalledTimes(2);
    expect(getCoachingShares).toHaveBeenCalledTimes(2);
  });

  it('does not reveal the previous account coaches when the replacement read fails', async () => {
    getEligibleEducators
      .mockResolvedValueOnce([{ id: 'coach-1', displayName: 'Coach One' }])
      .mockResolvedValueOnce([{ id: 'coach-2', displayName: 'Coach Two' }]);
    getCoachingShares.mockResolvedValueOnce([]).mockResolvedValueOnce(null);

    const view = render(<CoachingSharingSection />);
    expect(await screen.findByText('Coach One')).toBeTruthy();

    auth.userId = 'user-2';
    view.rerender(<CoachingSharingSection />);

    expect(await screen.findByText(/Sharing settings could not be verified/i)).toBeTruthy();
    expect(screen.queryByText('Coach One')).toBeNull();
    expect(screen.queryByText('Coach Two')).toBeNull();
    expect(screen.queryByText(/No eligible coaches are available/i)).toBeNull();
  });

  it('does not fetch sharing settings for a guest session', async () => {
    auth.userId = 'guest-1';
    auth.isAnonymous = true;
    render(<CoachingSharingSection />);
    expect(
      await screen.findByText(/Sign in free to manage who can see your learning evidence/i),
    ).toBeTruthy();
    expect(getEligibleEducators).not.toHaveBeenCalled();
    expect(getCoachingShares).not.toHaveBeenCalled();
  });

  it('keeps unsaved coach choices when the session refreshes', async () => {
    getEligibleEducators.mockResolvedValue([{ id: 'coach-1', displayName: 'Coach One' }]);
    getCoachingShares.mockResolvedValue([]);
    render(<CoachingSharingSection />);
    await screen.findByText('Coach One');
    const progress = () => screen.getAllByRole('checkbox')[0] as HTMLInputElement;
    fireEvent.click(progress());
    expect(progress().checked).toBe(true);
    await act(async () => {
      currentAppRuntime().refreshAccountState();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(progress().checked).toBe(true);
  });

  it('does not list a revoked coach again on return', async () => {
    personalization.canMark = false;
    getCoachingShares.mockResolvedValueOnce([
      { educatorId: 'coach-1', educatorName: 'Coach One', scopes: ['progress'] },
    ]);
    vi.mocked(removeCoachingShare).mockResolvedValue({ ok: true } as never);
    const view = render(<CoachingSharingSection />);
    await screen.findByText('Coach One');
    fireEvent.click(screen.getByRole('button', { name: /Revoke all access/ }));
    await waitFor(() => expect(screen.queryByText('Coach One')).toBeNull());
    view.unmount();
    await new Promise((resolve) => setTimeout(resolve, 5));
    getCoachingShares.mockResolvedValue([]);
    render(<CoachingSharingSection />);
    expect(screen.queryByText('Coach One')).toBeNull();
    personalization.canMark = true;
  });
});
