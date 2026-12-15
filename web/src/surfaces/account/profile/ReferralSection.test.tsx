/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReferralStatus } from '@/platform/api/referralsApi';

const getReferralStatus = vi.fn();
const claimReferral = vi.fn();
const authState = {
  userId: 'profile-1',
  isAnonymous: false,
  loading: false,
  identityEpoch: 1,
};

vi.mock('@/platform/api/referralsApi', () => ({
  getReferralStatus: () => getReferralStatus(),
  claimReferral: (code: string) => claimReferral(code),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => authState,
}));

import { ReferralSection } from './ReferralSection';
import { resetAcquisitionCampaignForTests } from '@/lib/analytics/acquisitionCampaign';

const status: ReferralStatus = {
  code: 'ABCD2345',
  share_path: '/start?ref=ABCD2345#room',
  invited: 2,
  rewarded: 1,
  rewards_remaining: 9,
  reward_cap: 10,
  reward_window_days: 90,
};

describe('ReferralSection', () => {
  beforeEach(() => {
    window.localStorage.clear();
    resetAcquisitionCampaignForTests();
    getReferralStatus.mockReset();
    claimReferral.mockReset();
    authState.userId = 'profile-1';
    authState.isAnonymous = false;
    authState.loading = false;
  });

  afterEach(() => {
    cleanup();
  });

  it('renders the share link and the counts for a signed-in member', async () => {
    getReferralStatus.mockResolvedValue({ ok: true, status: 200, data: status });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.getByTestId('referral-link').textContent).toBe(
      'http://localhost:4321/start?ref=ABCD2345#room',
    );
    expect(screen.getByTestId('referral-counts').textContent).toContain('Friends joined2');
    expect(screen.getByTestId('referral-counts').textContent).toContain('Weeks earned1');
    expect(screen.getByTestId('referral-counts').textContent).toContain('Left this 90 days');
    expect(screen.getByRole('button', { name: 'Copy link' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Share' })).toBeTruthy();
    expect(claimReferral).not.toHaveBeenCalled();
    expect(screen.queryByTestId('referral-claimed')).toBeNull();
  });

  it('shows learner copy, not the browser error, when the status read fails offline', async () => {
    getReferralStatus.mockResolvedValue({ ok: false, status: 0, error: 'Failed to fetch' });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.queryByText(/Failed to fetch/)).toBeNull();
    expect(screen.getByText(/couldn.t reach the server/i)).toBeTruthy();
    expect(screen.queryByTestId('referral-hero')).toBeNull();
    expect(screen.queryByText(/free week/i)).toBeNull();
    expect(screen.queryByLabelText('Referral activity')).toBeNull();
  });

  it('shows the week a referee received', async () => {
    getReferralStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...status, claimed_until: '2026-10-22T12:00:00Z' },
    });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.getByTestId('referral-claimed').textContent).toMatch(/granted through .*2026/);
  });

  it('does not describe an old referral grant as still running', async () => {
    getReferralStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...status, claimed_until: '2020-10-22T12:00:00Z' },
    });
    await act(async () => {
      render(<ReferralSection />);
    });

    expect(screen.getByTestId('referral-claimed').textContent).toMatch(/granted through .*2020/);
    expect(screen.getByTestId('referral-claimed').textContent).not.toContain('runs until');
  });

  it('retries a parked code before reading the status', async () => {
    window.localStorage.setItem('linear-pad:referral', 'FRND2345');
    claimReferral.mockResolvedValue({ ok: true, status: 200, data: { ok: true } });
    getReferralStatus.mockResolvedValue({ ok: true, status: 200, data: status });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(claimReferral).toHaveBeenCalledWith('FRND2345');
    expect(window.localStorage.getItem('linear-pad:referral')).toBeNull();
    expect(getReferralStatus).toHaveBeenCalledTimes(1);
  });

  it('hides the copy and share controls while impersonating', async () => {
    getReferralStatus.mockResolvedValue({ ok: true, status: 200, data: status });
    await act(async () => {
      render(<ReferralSection readOnly />);
    });
    expect(screen.getByTestId('referral-link')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
  });

  it('uses the singular for a one-day reward window', async () => {
    getReferralStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...status, reward_window_days: 1 },
    });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.getByTestId('referral-counts').textContent).toContain('Left this 1 day');
    expect(screen.getByTestId('referral-counts').textContent).not.toContain('1 days');
  });

  const fullStatus: ReferralStatus = {
    ...status,
    invited: 4,
    rewarded: 2,
    visits: 31,
    pending: 2,
    code_disabled: false,
    program: {
      enabled: true,
      referee_reward_label: 'a free week',
      referrer_reward_label: 'a free week',
      share_message: 'Learning algorithms on LinearBits & loving it — a free week?',
      milestones: [
        { referrals: 10, reward_label: 'a free month', reached: false, awarded_at: null },
        { referrals: 3, reward_label: 'two free weeks', reached: false, awarded_at: null },
      ],
    },
    history: Array.from({ length: 7 }, (_, i) => ({
      id: `comp-${i}`,
      friend: `f${i}•••@gmail.com`,
      status:
        i === 0 ? ('activated' as const) : i === 1 ? ('revoked' as const) : ('joined' as const),
      joined_at: '2026-10-0' + ((i % 9) + 1) + 'T10:00:00Z',
      rewarded_at: i === 0 ? '2026-10-05T10:00:00Z' : null,
    })),
  };

  it('leads with the program rewards and shows visits and pending activations', async () => {
    getReferralStatus.mockResolvedValue({ ok: true, status: 200, data: fullStatus });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.getByTestId('referral-hero').textContent).toBe(
      'Give a free week, get a free week',
    );
    const counts = screen.getByTestId('referral-counts').textContent;
    expect(counts).toContain('Link visits31');
    expect(counts).toContain('Friends joined4');
    expect(counts).toContain('Pending activation2');
    expect(counts).toContain('Weeks earned2');
    expect(counts).toContain('Left this 90 days9');
    expect(window.localStorage.getItem('linear-pad:referral-own')).toBe('ABCD2345');
  });

  it('draws the milestone ladder in order and names the next unlock', async () => {
    getReferralStatus.mockResolvedValue({ ok: true, status: 200, data: fullStatus });
    await act(async () => {
      render(<ReferralSection />);
    });
    const steps = screen.getAllByTestId('referral-milestone');
    expect(steps.map((step) => step.textContent)).toEqual([
      '3 friendstwo free weeks',
      '10 friendsa free month',
    ]);
    expect(steps.map((step) => step.dataset.reached)).toEqual(['false', 'false']);
    expect(screen.getByTestId('referral-next-milestone').textContent).toBe(
      '1 more friend to unlock two free weeks',
    );
    expect(screen.getByTestId('referral-milestone-fill')).toBeTruthy();
  });

  it('marks reached milestones and celebrates the end of the ladder', async () => {
    getReferralStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        ...fullStatus,
        rewarded: 12,
        program: {
          ...fullStatus.program!,
          milestones: fullStatus.program!.milestones.map((m) => ({ ...m, reached: true })),
        },
      },
    });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.getAllByTestId('referral-milestone').map((step) => step.dataset.reached)).toEqual(
      ['true', 'true'],
    );
    expect(screen.getByTestId('referral-next-milestone').textContent).toMatch(/Every milestone/);
  });

  it('trusts the server when revoked friends inflate the rewarded count', async () => {
    // Three rewards, one on a claim revoked since: the server does not count it.
    getReferralStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...fullStatus, rewarded: 3 },
    });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.getAllByTestId('referral-milestone').map((step) => step.dataset.reached)).toEqual(
      ['false', 'false'],
    );
  });

  it('lists five invites, then reveals the rest behind Show all', async () => {
    getReferralStatus.mockResolvedValue({ ok: true, status: 200, data: fullStatus });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.getAllByTestId('referral-history-row')).toHaveLength(5);
    const first = screen.getAllByTestId('referral-history-row')[0]!;
    expect(first.textContent).toContain('f0•••@gmail.com');
    expect(within(first).getByText('Activated')).toBeTruthy();
    expect(first.textContent).toContain('Rewarded');
    expect(
      within(screen.getAllByTestId('referral-history-row')[1]!).getByText('Revoked'),
    ).toBeTruthy();

    const toggle = screen.getByRole('button', { name: /Show all 7/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(toggle);
    expect(screen.getAllByTestId('referral-history-row')).toHaveLength(7);
    expect(screen.getByRole('button', { name: /Show fewer/ }).getAttribute('aria-expanded')).toBe(
      'true',
    );
  });

  it('builds share links that carry the encoded program message and link', async () => {
    getReferralStatus.mockResolvedValue({ ok: true, status: 200, data: fullStatus });
    await act(async () => {
      render(<ReferralSection />);
    });
    const link = 'http://localhost:4321/start?ref=ABCD2345#room';
    const message = fullStatus.program!.share_message;

    const x = new URL(screen.getByRole('link', { name: 'Share on X' }).getAttribute('href')!);
    expect(x.origin + x.pathname).toBe('https://x.com/intent/post');
    expect(x.searchParams.get('text')).toBe(message);
    expect(x.searchParams.get('url')).toBe(link);

    const whatsapp = screen.getByRole('link', { name: 'Share on WhatsApp' });
    expect(whatsapp.getAttribute('href')).toContain('https://wa.me/?text=');
    expect(new URL(whatsapp.getAttribute('href')!).searchParams.get('text')).toBe(
      `${message} ${link}`,
    );
    expect(whatsapp.getAttribute('rel')).toBe('noopener noreferrer');
    expect(whatsapp.getAttribute('target')).toBe('_blank');

    const linkedin = new URL(
      screen.getByRole('link', { name: 'Share on LinkedIn' }).getAttribute('href')!,
    );
    expect(linkedin.searchParams.get('url')).toBe(link);

    const email = screen.getByRole('link', { name: 'Share on Email' }).getAttribute('href')!;
    expect(email.startsWith('mailto:?subject=')).toBe(true);
    // Mail clients read '+' literally, so the body is percent-encoded throughout.
    expect(email).not.toContain('+');
    expect(email).toContain(encodeURIComponent(`${message}\n\n${link}`));
  });

  it('explains the program behind a collapsed How it works disclosure', async () => {
    getReferralStatus.mockResolvedValue({ ok: true, status: 200, data: fullStatus });
    await act(async () => {
      render(<ReferralSection />);
    });
    const toggle = screen.getByRole('button', { name: 'How it works' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByText('Share your link')).toBeNull();
    fireEvent.click(toggle);
    expect(screen.getByText('Share your link')).toBeTruthy();
    expect(screen.getByText(/up to 10 rewards every 90 days/)).toBeTruthy();
  });

  it('says the program is paused and withholds the share controls', async () => {
    getReferralStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...fullStatus, program: { ...fullStatus.program!, enabled: false } },
    });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.getByTestId('referral-paused').textContent).toMatch(/paused/);
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
    expect(screen.queryByTestId('referral-share')).toBeNull();
    // Earned history and stats still render.
    expect(screen.getByTestId('referral-counts')).toBeTruthy();
    expect(screen.getByTestId('referral-history')).toBeTruthy();
  });

  it('says when the member code has been switched off', async () => {
    getReferralStatus.mockResolvedValue({
      ok: true,
      status: 200,
      data: { ...fullStatus, code_disabled: true },
    });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.getByTestId('referral-code-disabled')).toBeTruthy();
    expect(screen.queryByTestId('referral-link')).toBeNull();
  });

  it('renders an older API answer without the program block', async () => {
    getReferralStatus.mockResolvedValue({ ok: true, status: 200, data: status });
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.getByTestId('referral-hero').textContent).toBe(
      'Give a free week, get a free week',
    );
    expect(screen.queryByTestId('referral-milestones')).toBeNull();
    expect(screen.queryByTestId('referral-history')).toBeNull();
    expect(screen.getByTestId('referral-counts').textContent).not.toContain('Link visits');
  });

  it('does not remember the code as this browser’s own while impersonating', async () => {
    getReferralStatus.mockResolvedValue({ ok: true, status: 200, data: fullStatus });
    await act(async () => {
      render(<ReferralSection readOnly />);
    });
    expect(window.localStorage.getItem('linear-pad:referral-own')).toBeNull();
    expect(screen.queryByTestId('referral-share')).toBeNull();
  });

  it('renders nothing for a guest', async () => {
    authState.isAnonymous = true;
    await act(async () => {
      render(<ReferralSection />);
    });
    expect(screen.queryByTestId('referral-section')).toBeNull();
    expect(getReferralStatus).not.toHaveBeenCalled();
  });
});
