import { PageView } from '@/surfaces/marketing/pages/PageView';
import { LEGAL_PAGES } from './legalPages';

export function TermsPage() {
  return <PageView slug={LEGAL_PAGES.terms.slug} />;
}

export function PrivacyPage() {
  return <PageView slug={LEGAL_PAGES.privacy.slug} />;
}
