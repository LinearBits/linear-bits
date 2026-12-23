import { lazy } from 'react';
import { Building2Icon } from 'lucide-react';

const CompaniesWorkbench = lazy(() =>
  import('@admin/modules/companies/CompaniesWorkbench').then((m) => ({
    default: m.CompaniesWorkbench,
  })),
);

export const companiesModule = {
  id: 'companies' as const,
  title: 'Company Plans',
  eyebrow: 'Enterprise',
  description: 'What companies pay per seat, who has a plan, and companies billed by invoice.',
  capabilities: ['Seat prices', 'Price cap', 'Company list', 'Invoice billing'],
  group: 'Customers' as const,
  resource: 'billing' as const,
  ownerOnly: true,
  icon: Building2Icon,
  path: 'companies',
  component: CompaniesWorkbench,
  accent: '#60a5fa',
};
