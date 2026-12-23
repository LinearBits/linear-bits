import { Building2Icon } from 'lucide-react';
import { defineModule } from '@linearbits/sdk';

/**
 * The LinearBits company site. The page is Learn's `/company` surface; this
 * manifest only lists it, so the ERP and the app launcher link there. Its
 * sections answer at `/company/<page>` (services, plans, faq, contact).
 */
export default defineModule({
  id: 'company',
  suite: 'kernel',
  title: 'Company site',
  description: 'The three LinearBits layers, the plans, and a way to say hello.',
  icon: Building2Icon,
  category: 'Overview',
  order: 90,
  scope: 'both',
  backendModules: [],
  pages: [{ path: '', href: '/company', title: 'Company site', icon: Building2Icon }],
});
