/** @vitest-environment happy-dom */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./companiesApi', () => ({
  fetchSeatPricing: vi.fn(),
  fetchCompanies: vi.fn(),
  saveSeatPrice: vi.fn(),
  addInvoicedCompany: vi.fn(),
  updateInvoicedCompany: vi.fn(),
  inviteCompanyOwner: vi.fn(),
}));
vi.mock('@admin/shell/console', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@admin/shell/console')>();
  return {
    ...actual,
    AdminConsoleCanvas: ({ renderPanel }: { renderPanel: (kind: string) => React.ReactNode }) => (
      <>
        {['companies', 'prices', 'invoice'].map((kind) => (
          <section key={kind} aria-label={kind}>
            {renderPanel(kind)}
          </section>
        ))}
      </>
    ),
  };
});

import {
  addInvoicedCompany,
  fetchCompanies,
  fetchSeatPricing,
  inviteCompanyOwner,
  saveSeatPrice,
} from './companiesApi';
import { ToastProvider } from '@admin/shell/ToastProvider';
import { CompaniesWorkbench } from './CompaniesWorkbench';
import { CompanyOwnerForm } from './CompanyOwnerForm';

const price = {
  interval: 'month',
  unit_cents: 1700,
  currency: 'usd',
  min_seats: 2,
  price_cap_seats: 100,
  active: false,
  stripe_price_id: '',
  updated_at: '2026-12-20T00:00:00Z',
};
const company = {
  id: 'company-1',
  name: 'Acme',
  billing_mode: 'stripe',
  status: 'active',
  active: true,
  interval: 'month',
  seats: 10,
  seats_used: 4,
  unlimited: false,
  price_cap_seats: 100,
  min_seats: 2,
  unit_cents: 1700,
  currency: 'usd',
  current_period_end: '2099-01-20T12:00:00Z',
  cancel_at_period_end: false,
  access_until: '2099-01-25T12:00:00Z',
  auto_join_domain: '',
  portal_available: true,
  owner_email: 'pat@acme.com',
  has_owner: true,
  members: 4,
  stripe_customer_id: 'cus_1',
  stripe_subscription_id: 'sub_1',
  monthly_cents: 17_000,
  created_at: '2026-12-01T00:00:00Z',
};

function open() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <CompaniesWorkbench />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('CompaniesWorkbench', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(fetchSeatPricing).mockResolvedValue({
      ok: true,
      status: 200,
      data: { stripe_ready: true, prices: [price] },
    });
    vi.mocked(fetchCompanies).mockResolvedValue({
      ok: true,
      status: 200,
      data: { companies: [company] },
    });
  });

  it('lists companies with their seats and monthly amount', async () => {
    open();
    const row = (await screen.findByText('pat@acme.com')).closest('tr')!;
    expect(within(row).getByText('4 of 10')).toBeTruthy();
    expect(within(row).getByText('$170')).toBeTruthy();
  });

  it('gives a company whose owner never joined a new one', async () => {
    vi.mocked(inviteCompanyOwner).mockResolvedValue({
      ok: true,
      status: 200,
      data: { invited: true },
    });
    const onSaved = vi.fn();
    render(
      <ToastProvider>
        <CompanyOwnerForm company={{ ...company, has_owner: false }} onSaved={onSaved} />
      </ToastProvider>,
    );
    const form = within(screen.getByRole('form', { name: 'Owner for Acme' }));
    fireEvent.change(form.getByLabelText('Owner email'), { target: { value: 'cto@acme.com' } });
    fireEvent.click(form.getByRole('button', { name: 'Make owner' }));
    expect(inviteCompanyOwner).not.toHaveBeenCalled();
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Make owner' }),
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(inviteCompanyOwner).toHaveBeenCalledWith('company-1', 'cto@acme.com');
  });

  it('marks an owner who has not joined yet', async () => {
    vi.mocked(fetchCompanies).mockResolvedValue({
      ok: true,
      status: 200,
      data: { companies: [{ ...company, has_owner: false }] },
    });
    open();
    expect(await screen.findByText('pat@acme.com (invited)')).toBeTruthy();
  });

  it('puts a price on sale only after the total is confirmed', async () => {
    vi.mocked(saveSeatPrice).mockResolvedValue({ ok: true, status: 200, data: price });
    open();
    const form = within(await screen.findByRole('form', { name: 'Monthly seat price' }));
    fireEvent.change(form.getByLabelText('Price stops rising at (people)'), {
      target: { value: '50' },
    });
    fireEvent.click(form.getByRole('checkbox', { name: 'Companies can buy this' }));
    fireEvent.click(form.getByRole('button', { name: 'Save monthly price' }));
    expect(saveSeatPrice).not.toHaveBeenCalled();
    expect(await screen.findByText(/never more than \$850/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Put on sale' }));
    await waitFor(() =>
      expect(saveSeatPrice).toHaveBeenCalledWith('month', {
        unit_cents: 1700,
        currency: 'usd',
        min_seats: 2,
        price_cap_seats: 50,
        active: true,
      }),
    );
  });

  it('adds an invoice-billed company through the end of its last day', async () => {
    vi.mocked(addInvoicedCompany).mockResolvedValue({ ok: true, status: 201, data: company });
    open();
    const form = within(
      await screen.findByRole('form', { name: 'Add a company billed by invoice' }),
    );
    fireEvent.change(form.getByLabelText('Company name'), { target: { value: 'Globex' } });
    fireEvent.change(form.getByLabelText('Owner email'), { target: { value: 'lee@globex.com' } });
    fireEvent.change(form.getByLabelText('Seats'), { target: { value: '300' } });
    fireEvent.change(form.getByLabelText('Last day'), { target: { value: '2099-03-31' } });
    fireEvent.click(form.getByRole('button', { name: 'Add company' }));
    fireEvent.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Add company' }),
    );
    await waitFor(() =>
      expect(addInvoicedCompany).toHaveBeenCalledWith({
        name: 'Globex',
        owner_email: 'lee@globex.com',
        seats: 300,
        unlimited: false,
        ends_at: '2099-03-31T23:59:59.000Z',
      }),
    );
  });
});
