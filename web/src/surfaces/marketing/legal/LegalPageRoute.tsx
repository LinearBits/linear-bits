import { PageView } from '@/surfaces/marketing/pages/PageView';
import { LEGAL_PAGES } from './legalPages';

function LegalDocumentShell({ slug }: { slug: string }) {
  return (
    <div data-surface="legal" className="h-full w-full bg-studio text-foreground">
      <PageView slug={slug} />
    </div>
  );
}

export function TermsPage() {
  return <LegalDocumentShell slug={LEGAL_PAGES.terms.slug} />;
}

export function PrivacyPage() {
  return <LegalDocumentShell slug={LEGAL_PAGES.privacy.slug} />;
}
