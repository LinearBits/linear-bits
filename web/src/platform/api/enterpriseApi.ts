/** The Enterprise plan: a company buys seats and its people get Pro (`/api/enterprise`). */
import type {
  CompanyInvitationView,
  CompanyMemberView,
  CompanyPageView,
  CompanyView,
  EnterprisePricingView,
  SeatPriceView,
} from '@linearbits/shared/api/_generated/billing';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { platformFetchResult, type PlatformResult } from './platformClient';

export type SeatPrice = SeatPriceView;
export type EnterprisePricing = EnterprisePricingView;
export type Company = CompanyView;
export type CompanyMember = CompanyMemberView;
export type CompanyInvitation = CompanyInvitationView;
export type CompanyPage = CompanyPageView;
export type CompanyInviteRole = 'member' | 'admin';

function send<T>(method: string, path: string, body?: unknown): Promise<PlatformResult<T>> {
  return platformFetchResult<T>(`/api/enterprise${path}`, {
    method,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

export function getEnterprisePricing(signal?: AbortSignal) {
  return platformFetchResult<EnterprisePricing>('/api/enterprise/pricing', {
    ...(signal ? { signal } : {}),
  });
}

export function getCompanyPage(signal?: AbortSignal) {
  return platformFetchResult<CompanyPage>('/api/enterprise/company', {
    ...(signal ? { signal } : {}),
  });
}

export function startCompanyCheckout(order: {
  companyName: string;
  seats: number;
  price: SeatPrice;
}) {
  const origin = window.location.origin;
  return send<{ url: string; session_id: string }>('POST', '/checkout', {
    company_name: order.companyName,
    seats: order.seats,
    interval: order.price.interval,
    expected_unit_cents: order.price.unit_cents,
    success_url: `${origin}${buildAppUrl('enterprise-manage', '', '?checkout=success')}`,
    cancel_url: `${origin}${buildAppUrl('enterprise', '', '?checkout=cancel')}`,
  });
}

export function updateCompany(patch: { name?: string; auto_join_domain?: string }) {
  return send<CompanyPage>('PATCH', '/company', patch);
}

export function discardCompany() {
  return send<{ ok: boolean }>('DELETE', '/company');
}

export function changeCompanySeats(seats: number) {
  return send<CompanyPage>('POST', '/company/seats', { seats });
}

export function openCompanyPortal() {
  return send<{ url: string }>('POST', '/company/portal', {
    return_url: `${window.location.origin}${buildAppUrl('enterprise-manage', '', '?billing=portal')}`,
  });
}

export function inviteToCompany(emails: string[], role: CompanyInviteRole) {
  return send<{ invited: string[] }>('POST', '/company/invitations', { emails, role });
}

export function resendCompanyInvitation(id: string) {
  return send<{ ok: boolean }>('POST', `/company/invitations/${encodeURIComponent(id)}/resend`);
}

export function revokeCompanyInvitation(id: string) {
  return send<{ ok: boolean }>('DELETE', `/company/invitations/${encodeURIComponent(id)}`);
}

export function updateCompanyMember(
  profileId: string,
  patch: { role?: 'owner' | CompanyInviteRole; has_seat?: boolean },
) {
  return send<{ ok: boolean }>('PATCH', `/company/members/${encodeURIComponent(profileId)}`, patch);
}

export interface CompanyInvite {
  company_name: string;
}

// The token goes in the body: a query string lands in proxy and access logs.
export function previewCompanyInvite(token: string) {
  return send<CompanyInvite>('POST', '/invitations/preview', { token });
}

export function acceptCompanyInvite(token: string) {
  return send<CompanyInvite>('POST', '/invitations/accept', { token });
}

export function removeCompanyMember(profileId: string) {
  return send<{ ok: boolean }>('DELETE', `/company/members/${encodeURIComponent(profileId)}`);
}
