import type { Company, CompanyMember, CompanyPage } from '@/platform/api/enterpriseApi';

export function testCompany(overrides: Partial<Company> = {}): Company {
  return {
    id: 'company-1',
    name: 'Acme',
    billing_mode: 'stripe',
    status: 'active',
    active: true,
    interval: 'month',
    seats: 10,
    seats_used: 3,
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
    ...overrides,
  };
}

export function testMember(overrides: Partial<CompanyMember> = {}): CompanyMember {
  return {
    profile_id: 'member-1',
    name: 'Sam Lee',
    email: 'sam@acme.com',
    role: 'member',
    has_seat: true,
    joined_at: '2026-12-01T12:00:00Z',
    ...overrides,
  };
}

export function testCompanyPage(overrides: Partial<CompanyPage> = {}): CompanyPage {
  return {
    company: testCompany(),
    company_name: 'Acme',
    role: 'owner',
    has_seat: true,
    active: true,
    members: [
      testMember({ profile_id: 'me', name: 'Pat Doe', email: 'pat@acme.com', role: 'owner' }),
      testMember(),
    ],
    invitations: [],
    joinable_domain: 'acme.com',
    ...overrides,
  };
}
