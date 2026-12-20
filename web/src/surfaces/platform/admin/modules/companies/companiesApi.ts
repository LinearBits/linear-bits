import { platformAuthRequest } from '@linearbits/shared/api/client';
import type {
  OwnerInvitedView,
  StaffCompaniesView,
  StaffCompanyView,
  StaffPricingView,
  StaffSeatPriceView,
} from '@linearbits/shared/api/_generated/billing';

export type StaffSeatPrice = StaffSeatPriceView;
export type StaffPricing = StaffPricingView;
export type StaffCompany = StaffCompanyView;

export interface SeatPriceInput {
  unit_cents: number;
  currency: string;
  min_seats: number;
  price_cap_seats: number;
  active: boolean;
}

export interface InvoicedTerms {
  seats: number;
  unlimited: boolean;
  ends_at: string;
}

const BASE = '/api/admin/enterprise';

export async function fetchSeatPricing() {
  const res = await platformAuthRequest<StaffPricing>(`${BASE}/pricing`, { method: 'GET' });
  if (!res.ok || Array.isArray(res.data?.prices)) return res;
  return { ok: false as const, status: res.status, error: 'Could not read the seat prices' };
}

export function saveSeatPrice(interval: string, price: SeatPriceInput) {
  return platformAuthRequest<StaffSeatPrice>(`${BASE}/pricing/${encodeURIComponent(interval)}`, {
    method: 'PUT',
    body: JSON.stringify(price),
  });
}

export async function fetchCompanies() {
  const res = await platformAuthRequest<StaffCompaniesView>(`${BASE}/companies`, {
    method: 'GET',
  });
  if (!res.ok || Array.isArray(res.data?.companies)) return res;
  return { ok: false as const, status: res.status, error: 'Could not read the companies' };
}

export function addInvoicedCompany(company: InvoicedTerms & { name: string; owner_email: string }) {
  return platformAuthRequest<StaffCompany>(`${BASE}/companies`, {
    method: 'POST',
    body: JSON.stringify(company),
  });
}

export function inviteCompanyOwner(id: string, ownerEmail: string) {
  return platformAuthRequest<OwnerInvitedView>(
    `${BASE}/companies/${encodeURIComponent(id)}/owner`,
    { method: 'POST', body: JSON.stringify({ owner_email: ownerEmail }) },
  );
}

export function updateInvoicedCompany(id: string, terms: InvoicedTerms) {
  return platformAuthRequest<{ ok: boolean }>(`${BASE}/companies/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(terms),
  });
}
