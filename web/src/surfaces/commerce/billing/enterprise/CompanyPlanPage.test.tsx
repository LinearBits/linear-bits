/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompanyPage } from '@/platform/api/enterpriseApi';
import { testCompany, testCompanyPage, testMember } from './companyFixtures.testSupport';

const state = vi.hoisted(() => ({ page: null as unknown, interval: false as number | false }));
const api = vi.hoisted(() => ({
  changeCompanySeats: vi.fn(),
  inviteToCompany: vi.fn(),
  openCompanyPortal: vi.fn(),
  removeCompanyMember: vi.fn(),
  updateCompany: vi.fn(),
  updateCompanyMember: vi.fn(),
  discardCompany: vi.fn(),
  resendCompanyInvitation: vi.fn(),
  revokeCompanyInvitation: vi.fn(),
}));
const refreshOwnAccess = vi.hoisted(() => vi.fn(async () => undefined));
const refreshCompanyPage = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock('@/platform/api/enterpriseApi', () => api);
vi.mock('@/platform/api/queries/enterpriseQueries', () => ({
  useCompanyPage: (_signedIn: boolean, interval: number | false) => {
    state.interval = interval;
    return { data: state.page as CompanyPage, isPending: false, isError: false };
  },
  refreshCompanyPage,
}));
vi.mock('../checkout/useRefreshOwnAccess', () => ({
  useRefreshOwnAccess: () => refreshOwnAccess,
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: { id: 'me', is_anonymous: false } }),
}));
vi.mock('@/shell/AppHeaderContext', () => ({ useAppHeader: vi.fn() }));

import { CompanyPlanPage } from './CompanyPlanPage';

const ok = { ok: true, status: 200, data: { ok: true } };

function dialog() {
  return within(screen.queryByRole('alertdialog') ?? screen.getByRole('dialog'));
}

describe('CompanyPlanPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
    state.page = testCompanyPage();
    window.history.replaceState(null, '', '/enterprise/manage');
  });

  it('shows an admin the plan, its price and who uses it', () => {
    render(<CompanyPlanPage />);
    expect(screen.getByText(/\$170 per month · renews/)).toBeTruthy();
    expect(screen.getByText('3 of 10 seats used')).toBeTruthy();
    expect(screen.getByText('Sam Lee')).toBeTruthy();
  });

  it('says there is no limit once the company pays the maximum', () => {
    state.page = testCompanyPage({
      company: testCompany({ seats: 100, seats_used: 240, unlimited: true }),
    });
    render(<CompanyPlanPage />);
    expect(screen.getByText(/\$1,700 per month/)).toBeTruthy();
    expect(screen.getByText('240 people, no limit')).toBeTruthy();
  });

  it('asks for more seats before inviting when every seat is taken', () => {
    state.page = testCompanyPage({ company: testCompany({ seats: 3, seats_used: 3 }) });
    render(<CompanyPlanPage />);
    expect(screen.getByText(/Every seat is taken\. Add seats/)).toBeTruthy();
  });

  it('states the new price before charging for more seats', async () => {
    api.changeCompanySeats.mockResolvedValue({ ok: true, status: 200, data: testCompanyPage() });
    render(<CompanyPlanPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Change seats' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Seats' }), {
      target: { value: '20' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Review change' }));
    expect(api.changeCompanySeats).not.toHaveBeenCalled();
    expect(dialog().getByText(/\$340 per month.*charged now/)).toBeTruthy();
    fireEvent.click(dialog().getByRole('button', { name: 'Pay and add seats' }));
    await waitFor(() => expect(api.changeCompanySeats).toHaveBeenCalledWith(20));
    expect(refreshCompanyPage).toHaveBeenCalled();
  });

  it('never pays past the cap, however many seats are typed', async () => {
    api.changeCompanySeats.mockResolvedValue({ ok: true, status: 200, data: testCompanyPage() });
    render(<CompanyPlanPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Change seats' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Seats' }), {
      target: { value: '450' },
    });
    expect(screen.getByText('New price: $1,700 per month')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Review change' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Pay and add seats' }));
    await waitFor(() => expect(api.changeCompanySeats).toHaveBeenCalledWith(100));
  });

  it('will not drop below the seats people use', () => {
    render(<CompanyPlanPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Change seats' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Seats' }), {
      target: { value: '2' },
    });
    expect(screen.getByText('3 seats are in use. Remove people first.')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Review change' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('keeps a declined card on the confirmation, with the reason', async () => {
    api.changeCompanySeats.mockResolvedValue({
      ok: false,
      status: 402,
      error: 'the payment for the new seats did not go through',
    });
    render(<CompanyPlanPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Change seats' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Seats' }), {
      target: { value: '20' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Review change' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Pay and add seats' }));
    expect(
      await screen.findByText('The payment for the new seats did not go through.'),
    ).toBeTruthy();
  });

  it('invites pasted addresses and refuses a bad one before sending', async () => {
    api.inviteToCompany.mockResolvedValue({
      ok: true,
      status: 200,
      data: { invited: ['a@acme.com', 'b@acme.com'] },
    });
    render(<CompanyPlanPage />);
    const box = screen.getByRole('textbox', { name: 'Email addresses' });
    fireEvent.change(box, { target: { value: 'a@acme.com, nope' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send invitations' }));
    expect(screen.getByText('Check this address: nope')).toBeTruthy();
    expect(api.inviteToCompany).not.toHaveBeenCalled();
    fireEvent.change(box, { target: { value: 'a@acme.com\nb@acme.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send invitations' }));
    await waitFor(() =>
      expect(api.inviteToCompany).toHaveBeenCalledWith(['a@acme.com', 'b@acme.com'], 'member'),
    );
  });

  it('confirms before removing someone', async () => {
    api.removeCompanyMember.mockResolvedValue(ok);
    render(<CompanyPlanPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove Sam Lee' }));
    expect(api.removeCompanyMember).not.toHaveBeenCalled();
    fireEvent.click(dialog().getByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(api.removeCompanyMember).toHaveBeenCalledWith('member-1'));
    expect(refreshOwnAccess).not.toHaveBeenCalled();
  });

  it('hands the company over only after a confirmation', async () => {
    api.updateCompanyMember.mockResolvedValue(ok);
    render(<CompanyPlanPage />);
    fireEvent.change(screen.getByRole('combobox', { name: 'Role for Sam Lee' }), {
      target: { value: 'owner' },
    });
    expect(api.updateCompanyMember).not.toHaveBeenCalled();
    fireEvent.click(dialog().getByRole('button', { name: 'Make owner' }));
    await waitFor(() =>
      expect(api.updateCompanyMember).toHaveBeenCalledWith('member-1', { role: 'owner' }),
    );
  });

  it('does not offer ownership to an admin who is not the owner', () => {
    state.page = testCompanyPage({
      role: 'admin',
      members: [testMember({ role: 'owner' }), testMember({ profile_id: 'me', role: 'admin' })],
    });
    render(<CompanyPlanPage />);
    expect(screen.queryByRole('option', { name: 'Owner' })).toBeNull();
  });

  it('lets the owner leave once the plan has ended, and not before', async () => {
    api.removeCompanyMember.mockResolvedValue(ok);
    render(<CompanyPlanPage />);
    expect(screen.queryByRole('button', { name: 'Leave the company' })).toBeNull();
    cleanup();
    state.page = testCompanyPage({
      company: testCompany({ status: 'canceled', active: false }),
    });
    render(<CompanyPlanPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Leave the company' }));
    expect(dialog().getByText(/longest-standing admin/)).toBeTruthy();
    fireEvent.click(dialog().getByRole('button', { name: 'Leave company' }));
    await waitFor(() => expect(api.removeCompanyMember).toHaveBeenCalledWith('me'));
  });

  it('does not sell the plan again while a refunded period waits to renew', () => {
    state.page = testCompanyPage({ company: testCompany({ active: false }) });
    render(<CompanyPlanPage />);
    expect(screen.getByText('Pro is off for everyone this period')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Buy the plan again' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Change seats' })).toBeNull();
  });

  it('shows an error below the fewest seats the plan sells instead of clamping', () => {
    state.page = testCompanyPage({
      company: testCompany({ seats: 5, seats_used: 1, min_seats: 3 }),
    });
    render(<CompanyPlanPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Change seats' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Seats' }), { target: { value: '1' } });
    expect(screen.getByText('Enter at least 3 seats.')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Review change' }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('requires a whole number of seats when the seat box is empty', () => {
    render(<CompanyPlanPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Change seats' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Seats' }), { target: { value: '' } });
    expect(screen.getByText('Enter a whole number of seats.')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Review change' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('turns on joining by work email for the admin’s own domain', async () => {
    api.updateCompany.mockResolvedValue({ ok: true, status: 200, data: testCompanyPage() });
    render(<CompanyPlanPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Let @acme.com join' }));
    await waitFor(() =>
      expect(api.updateCompany).toHaveBeenCalledWith({ auto_join_domain: 'acme.com' }),
    );
  });

  it('tells a member who pays, and nothing about anyone else', async () => {
    api.removeCompanyMember.mockResolvedValue(ok);
    state.page = testCompanyPage({ company: null, role: 'member', members: [] });
    render(<CompanyPlanPage />);
    expect(screen.getByText('Acme pays for your Pro')).toBeTruthy();
    expect(screen.queryByRole('textbox', { name: 'Email addresses' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Leave company' }));
    fireEvent.click(dialog().getByRole('button', { name: 'Leave company' }));
    await waitFor(() => expect(api.removeCompanyMember).toHaveBeenCalledWith('me'));
    await waitFor(() => expect(refreshOwnAccess).toHaveBeenCalled());
  });

  it('does not tell a member the company pays once its plan is off', () => {
    state.page = testCompanyPage({ company: null, role: 'member', members: [], active: false });
    render(<CompanyPlanPage />);
    expect(screen.getByText('Acme has no active plan')).toBeTruthy();
    expect(screen.queryByText('Acme pays for your Pro')).toBeNull();
  });

  it('asks for a new card when the payment failed, and sells no seats until then', () => {
    state.page = testCompanyPage({ company: testCompany({ status: 'past_due' }) });
    render(<CompanyPlanPage />);
    expect(screen.getByText('The last payment failed')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Update payment method' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Change seats' })).toBeNull();
  });

  it('waits for the plan after checkout, then refreshes this person’s access', async () => {
    window.history.replaceState(null, '', '/enterprise/manage?checkout=success&session_id=cs_1');
    state.page = testCompanyPage({ company: testCompany({ status: 'none', active: false }) });
    const { rerender } = render(<CompanyPlanPage />);
    expect(screen.getByText(/Turning on your company plan/)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Finish payment' })).toBeNull();
    expect(window.location.search).toBe('');
    expect(state.interval).toBe(2000);
    state.page = testCompanyPage();
    rerender(<CompanyPlanPage />);
    await waitFor(() => expect(refreshOwnAccess).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/Turning on your company plan/)).toBeNull();
    expect(state.interval).toBe(false);
  });

  it('warns against paying twice when the plan is slow to turn on', () => {
    vi.useFakeTimers();
    window.history.replaceState(null, '', '/enterprise/manage?checkout=success');
    state.page = testCompanyPage({ company: testCompany({ status: 'none', active: false }) });
    render(<CompanyPlanPage />);
    act(() => void vi.advanceTimersByTime(61_000));
    expect(screen.getByText(/Do not pay again/)).toBeTruthy();
    expect(state.interval).toBe(false);
  });
});
