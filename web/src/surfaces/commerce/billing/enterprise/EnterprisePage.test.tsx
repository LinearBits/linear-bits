/** @vitest-environment happy-dom */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CompanyPage, EnterprisePricing } from '@/platform/api/enterpriseApi';
import { testCompany, testCompanyPage } from './companyFixtures.testSupport';

const state = vi.hoisted(() => ({
  pricing: undefined as unknown,
  company: undefined as unknown,
  profile: null as unknown,
}));
const startCompanyCheckout = vi.hoisted(() => vi.fn());
const openAuthDialog = vi.hoisted(() => vi.fn());

vi.mock('@/platform/api/queries/enterpriseQueries', () => ({
  useEnterprisePricing: () => ({
    data: state.pricing as EnterprisePricing,
    isPending: false,
    isError: false,
  }),
  useCompanyPage: () => ({ data: state.company as CompanyPage | undefined }),
}));
vi.mock('@/platform/api/enterpriseApi', () => ({ startCompanyCheckout }));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({ profile: state.profile }),
}));
vi.mock('@/platform/session/authDialogStore', () => ({ openAuthDialog }));
vi.mock('@/shell/AppHeaderContext', () => ({ useAppHeader: vi.fn() }));
vi.mock('@/hooks/useSeoRoute', () => ({ useSeoRoute: vi.fn() }));

import { EnterprisePage } from './EnterprisePage';

const month = {
  interval: 'month',
  unit_cents: 1700,
  currency: 'usd',
  min_seats: 2,
  price_cap_seats: 100,
};
const year = { ...month, interval: 'year', unit_cents: 7900 };

function typeSeats(value: string) {
  fireEvent.change(screen.getByRole('spinbutton', { name: 'How many people?' }), {
    target: { value },
  });
}

describe('EnterprisePage', () => {
  const assign = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    state.pricing = { checkout_enabled: true, prices: [month, year] };
    state.company = { ...testCompanyPage(), company: null, company_name: '', role: '' };
    state.profile = { id: 'me', email: 'pat@acme.com', is_anonymous: false };
    vi.spyOn(window.location, 'assign').mockImplementation(assign);
  });

  it('prices by person, then stops rising at the cap', () => {
    render(<EnterprisePage />);
    typeSeats('40');
    expect(screen.getByText('$680')).toBeTruthy();
    typeSeats('100');
    expect(screen.getByText('$1,700')).toBeTruthy();
    typeSeats('900');
    expect(screen.getByText('$1,700')).toBeTruthy();
    expect(screen.getByText(/This is the most you pay/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Yearly' }));
    expect(screen.getByText('$7,900')).toBeTruthy();
  });

  it('sends the typed company and seats to Stripe checkout', async () => {
    startCompanyCheckout.mockResolvedValue({
      ok: true,
      status: 200,
      data: { url: 'https://checkout.stripe.com/c/pay/cs_test', session_id: 'cs_test' },
    });
    render(<EnterprisePage />);
    typeSeats('25');
    fireEvent.change(screen.getByRole('textbox', { name: 'Company name' }), {
      target: { value: ' Acme ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith('https://checkout.stripe.com/c/pay/cs_test'),
    );
    expect(startCompanyCheckout).toHaveBeenCalledWith({
      companyName: 'Acme',
      seats: 25,
      price: month,
    });
  });

  it('never follows a checkout address that is not Stripe', async () => {
    startCompanyCheckout.mockResolvedValue({
      ok: true,
      status: 200,
      data: { url: 'https://evil.example/pay', session_id: 'x' },
    });
    render(<EnterprisePage />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Company name' }), {
      target: { value: 'Acme' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Continue to payment' }));
    expect(await screen.findByText('Checkout did not open. Nothing was charged.')).toBeTruthy();
    expect(assign).not.toHaveBeenCalled();
  });

  it('asks a guest to sign in before checkout', () => {
    state.profile = null;
    render(<EnterprisePage />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Company name' }), {
      target: { value: 'Acme' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to continue' }));
    expect(openAuthDialog).toHaveBeenCalled();
    expect(startCompanyCheckout).not.toHaveBeenCalled();
  });

  it('keeps what a guest typed until they come back signed in', () => {
    state.profile = null;
    const guest = render(<EnterprisePage />);
    fireEvent.click(screen.getByRole('radio', { name: 'Yearly' }));
    typeSeats('40');
    fireEvent.change(screen.getByRole('textbox', { name: 'Company name' }), {
      target: { value: 'Acme' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to continue' }));
    guest.unmount();

    state.profile = { id: 'me', email: 'pat@acme.com', is_anonymous: false };
    render(<EnterprisePage />);
    expect((screen.getByRole('textbox', { name: 'Company name' }) as HTMLInputElement).value).toBe(
      'Acme',
    );
    expect(screen.getByText('$3,160')).toBeTruthy();
  });

  it('shows no price and offers email while the plan is not on sale', () => {
    state.pricing = { checkout_enabled: true, prices: [] };
    render(<EnterprisePage />);
    expect(screen.getByRole('link', { name: /Email hello@linearbits\.com/ })).toBeTruthy();
    expect(screen.queryByText(/\$/)).toBeNull();
  });

  it('does not sell a second plan to a company that has one', () => {
    state.company = testCompanyPage();
    render(<EnterprisePage />);
    expect(screen.queryByRole('button', { name: 'Continue to payment' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Open your company plan' })).toBeTruthy();
  });

  it('lets an owner whose plan ended buy it again for the same company', () => {
    state.company = testCompanyPage({
      company: testCompany({ status: 'canceled', active: false }),
    });
    render(<EnterprisePage />);
    expect((screen.getByRole('textbox', { name: 'Company name' }) as HTMLInputElement).value).toBe(
      'Acme',
    );
    expect(screen.getByRole('button', { name: 'Continue to payment' })).toBeTruthy();
  });
});
